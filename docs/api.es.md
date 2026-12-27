<!-- Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz -->
# Referencia de la API de Beerust

[简体中文](api.md) · [English](api.en.md) · [한국어](api.ko.md) · [Русский](api.ru.md) · [Deutsch](api.de.md) · [Français](api.fr.md) · [Español](api.es.md) · [Português](api.pt.md) · [हिन्दी](api.hi.md) · [العربية](api.ar.md) · [বাংলা](api.bn.md) · [Bahasa Indonesia](api.id.md) · [日本語](api.ja.md)

Volver al [README](README.es.md).

Este documento es la referencia de la API del framework Beerust: el uso de cada módulo, los ejemplos de código y la descripción de las interfaces.

## Núcleo web (bee_router)

### Definir un controlador

```rust
use async_trait::async_trait;  // Cargo.toml: async-trait = "0.1"
use bee_rust::bee_router::context::RouterError;
use bee_rust::prelude::*;

// Definir el controlador
struct UserController;

#[async_trait]
impl Controller for UserController {
    async fn handle(&self, ctx: &mut Context) -> Result<(), RouterError> {
        ctx.json(&serde_json::json!({"users": []}))
    }
}
```

### Montar un controlador en el router

El router recibe sus recursos con `Router::context(ContextConfig::new(cache, templates))`; `ns.controller(path, ctrl)` monta el controlador (todos los métodos HTTP) y ejecuta restauración de sesión, filtros, `prepare` / `handle` / `finish` y guardado de sesión / `Set-Cookie`. `ContextConfig` lleva TTL, filtros y `CookieOptions` (`Secure` / `SameSite` / `Path`).

```rust
use std::sync::Arc;
use std::time::Duration;
use bee_cache::MemoryCache;
use bee_template::TemplateEngine;

let cache: Arc<dyn Cache> = Arc::new(MemoryCache::new());
let templates = Arc::new(TemplateEngine::new(std::path::Path::new("templates"))?);
let config = ContextConfig::new(cache, templates)
    .ttl(Duration::from_secs(3600))
    .filter(SecurityFilter::new())
    .cookie_options(CookieOptions { path: "/".into(), same_site: SameSite::Lax, secure: true });
let app = Router::new()
    .context(config)
    .ns("/api/v1", |ns| ns.controller("/users", UserController))
    .build();
```


### Registro de rutas

```rust
// los handlers son handlers de axum — async fns simples sin estado
async fn list_users() -> &'static str { "[]" }
async fn create_user() -> &'static str { "created" }

// Registro de rutas
let router = Router::new()
    .ns("/api/v1", |ns| {
        ns.get("/users", list_users)
          .post("/users", create_user);
    });
```

> Sintaxis de rutas igual que axum 0.8: los segmentos dinámicos se escriben `{name}` (p. ej. `/users/{id}`); `:name` entra en pánico al construir el router (verificado). El prefijo de `ns` se concatena tal cual con la ruta del grupo: `ns("/api/v1", …)` + `/users` → `/api/v1/users`; un prefijo vacío (`ns("", …)`) es válido — la ruta del grupo es entonces la ruta completa.

### Handlers con estado

Los handlers son handlers de axum: el estado compartido se inyecta con `State` y se conecta con `Router::with_state` (`axum` debe ser dependencia directa — el Cargo.toml que genera el scaffold del CLI ya la incluye). Las rutas sin estado usan `build()`; en cuanto un handler toma `State`, hace falta `with_state` antes de `axum::serve`. La forma típica `Pool + Cache`:

```rust
use std::sync::Arc;
use axum::extract::State;
use bee_rust::bee_cache::MemoryCache;
use bee_rust::bee_orm::pool::sqlite::Pool;
use bee_rust::prelude::*;

#[derive(Model)]
#[bee(crate = "bee_rust::bee_orm", table = "users")]  // escritura con solo bee_rust
struct User {
    #[bee(pk, auto)]
    id: i64,
    name: String,
}

#[derive(Clone)]
struct AppState {
    pool: Pool,
    cache: Arc<dyn Cache>,
}

async fn list_users(State(state): State<AppState>) -> Result<String, String> {
    let users = User::query().all(&state.pool).await.map_err(|e| e.to_string())?;  // una consulta
    Ok(format!("{} users", users.len()))
}

let app = Router::new()
    .ns("/api/v1", |ns| ns.get("/users", list_users))
    .with_state(AppState { pool, cache: Arc::new(MemoryCache::new()) });
```

### API de Context

**`Context` proporciona:**
- `ctx.json()` / `ctx.text()` / `ctx.html()` — salida de respuestas
- `ctx.redirect()` — redirección
- `ctx.abort()` — interrumpe la petición
- `ctx.session` — acceso a la sesión

### Presupuesto de latencia y fallback de caché

`Router::latency` es un presupuesto de latencia opt-in para GET/HEAD. El total por defecto es **6 ms**: 4 ms para el handler más una reserva de 2 ms para el fallback de caché, lo que deja margen de planificación bajo el objetivo P99 de 10 ms; se sobrescribe con `.deadline(10ms)`. Al expirar lee la caché, reproduce una respuesta pública con `X-Bee-Cache: stale` / `Age`, o devuelve 504 `"request timed out"` + `X-Bee-Deadline: exceeded`. Los métodos de escritura no están bajo este presupuesto y mantienen el comportamiento existente de 30 s/408.

```rust
use std::sync::Arc;
use axum::http::header;
use axum::response::IntoResponse;
use bee_cache::{Cache, MemoryCache};
use bee_router::{LatencyConfig, Router};

let cache: Arc<dyn Cache> = Arc::new(MemoryCache::new());
let config = LatencyConfig::new(cache);   // optional .deadline(10ms) / .fallback_reserve(2ms)
let stats = config.stats();
let app = Router::new()
    .latency(config)
    .ns("/api", |ns| ns.get("/feed", feed));

async fn feed() -> impl IntoResponse {
    ([(header::CACHE_CONTROL, "public, max-age=30")], "payload")
}
```

Contrato de caché:
- Solo se almacenan respuestas **GET 200**; `Cache-Control` debe contener `public` y ningún `private`/`no-store`/`no-cache`, no debe haber `Set-Cookie` ni `Vary`, y `size_hint().exact()` del cuerpo debe ser ≤ 64 KiB. HEAD reutiliza la clave GET pero nunca almacena.
- Las peticiones con `Authorization` / `Range` / `Cache-Control: no-store` / `no-cache` omiten la caché y devuelven 504 al agotarse el tiempo.
- El TTL es el menor entre el valor configurado y el `max-age` de la respuesta; las escrituras nunca invalidan la caché, así que las respuestas pueden quedar obsoletas hasta un TTL.
- Un GET que agota su plazo continúa en una **tarea en segundo plano acotada** (128 por defecto; `background_limit(0)` la desactiva) para calentar la caché de la siguiente petición.
- El plazo limita la respuesta, no el trabajo del servidor: el trabajo de SQLite/Postgres/MySQL/Redis no se cancela. Las rutas long-poll, SSE y de descarga deben usar un Router **sin** `latency`.
- `LatencyStats::snapshot()` informa de peticiones / timeouts / aciertos de fallback, además de los límites superiores de los buckets P50/P99 y un `max_us` exacto.

### Idempotencia / replay

`Router::idempotency(IdempotencyConfig::new(cache))` es un middleware opt-in para peticiones no `GET`/`HEAD` que llevan la cabecera `Idempotency-Key`; las peticiones sin esa cabecera pasan sin más. Las claves se validan en la frontera: 1–128 caracteres ASCII alfanuméricos o `-_.`; las claves inválidas devuelven `400` sin ejecutar el handler. La clave de caché es un hash opaco de método, ruta/query, `Host`, `Authorization`, `Cookie`, `Accept`, `Content-Type`, la clave de idempotencia y el cuerpo de la petición.

El cuerpo de la petición se almacena en búfer para calcular el hash, hasta `max_request_body` (2 MiB por defecto), y se entrega sin cambios al handler; los cuerpos demasiado grandes o ilegibles devuelven `413` con `x-bee-idempotency: body-too-large` sin ejecutar el handler. Las respuestas `2xx` completadas con tamaño exacto del cuerpo ≤ `max_body` (1 MiB por defecto) se guardan durante `ttl` (24h por defecto); las respuestas con `Set-Cookie` o `Vary` no se cachean, ni tampoco las que tienen una directiva `no-store`, `private` o `no-cache` en `Cache-Control`. Antes de guardar se eliminan las cabeceras hop-by-hop, `Content-Length`, `Date` y `Age`; el replay reconstruye el cuerpo y las cabeceras y añade `x-bee-idempotency: replayed`. La decodificación rechaza las entradas cacheadas que contienen `Set-Cookie` o `Vary` y las trata como miss. Una petición duplicada para una clave en curso en el mismo proceso devuelve `409` con `x-bee-idempotency: in-progress`; un guard RAII libera la clave al completarse, en pánico o al hacer drop. Las operaciones get/set de caché se limitan con `cache_timeout` (2s por defecto; timeout/error de get = miss, timeout/error de set = omitir caché). La capa queda dentro del timeout de 30s del router, mientras que `latency` sigue siendo la más externa.

Constructores de configuración: `.ttl(Duration)` (≥ 1s), `.max_body(usize)`, `.max_request_body(usize)`, `.cache_timeout(Duration)` (> 0).

```rust
use std::sync::Arc;
use std::time::Duration;
use bee_cache::{Cache, MemoryCache};
use bee_router::{IdempotencyConfig, Router};

let cache: Arc<dyn Cache> = Arc::new(MemoryCache::new());
let config = IdempotencyConfig::new(cache)
    .ttl(Duration::from_secs(3600))
    .max_body(512 * 1024)
    .max_request_body(1024 * 1024)
    .cache_timeout(Duration::from_millis(500));
let app = Router::new()
    .idempotency(config)
    .ns("/api", |ns| ns.post("/orders", create_order));
```

> Limitación: la protección contra duplicados en curso es por proceso; los duplicados entre procesos que comparten caché pueden competir (use un bloqueo compartido o enrute por clave). Solo se cachean las respuestas `2xx` sin `Set-Cookie`/`Vary` ni una directiva `no-store`/`private`/`no-cache` en `Cache-Control`.

## Detección de seguridad (feature `security`)

Filtro de detección de ataques basado en [security-rust](https://crates.io/crates/security-rust) que cubre 32 tipos de ataques, como XSS, inyección SQL, inyección de comandos y SSRF:

```rust
use bee_rust::prelude::*;

let security = SecurityFilter::new();  // Los 32 detectores activados
```

Para activarlo en `Cargo.toml`:
```toml
bee_rust = { features = ["security"] }
```

## ORM (bee_orm)

> Con solo `bee_rust`: añade `#[bee(crate = "bee_rust::bee_orm")]` al modelo (preferido), o `use bee_rust::bee_orm;` al inicio del módulo — la expansión emite rutas `bee_orm::…` y cualquiera de las dos las resuelve; el resto de rutas `bee_orm::` pasan a `bee_rust::bee_orm::` (los ejemplos de abajo están escritos para dependencia directa de `bee_orm`).

```rust
use bee_orm::pool::sqlite::Pool;
use bee_orm::{Model, Value, migrate, rel};

#[derive(Model)]
#[bee(table = "users")]
struct User {
    #[bee(pk, auto)]
    id: i64,
    #[bee(column = "user_name")]
    name: String,
    age: Option<i32>,
    active: bool,
    #[bee(auto_now_add)]
    created_at: i64,
    #[bee(soft_delete)]
    deleted: bool,
    #[bee(ignore)]
    cache: Vec<u8>,
}

#[derive(Model)]
#[bee(table = "posts")]
struct Post {
    #[bee(pk, auto)]
    id: i64,
    #[bee(fk = User)]
    user_id: Option<i64>,
    title: String,
    #[bee(soft_delete)]
    deleted: bool,
}

async fn demo() -> Result<(), bee_orm::OrmError> {
    let pool = Pool::connect("app.db", 8)?;      // sqlite / postgres / mysql comparten la misma forma

    // Esquema — migrate::sync genera DDL no destructivo a partir de los metadatos del modelo
    migrate::sync::<User, _>(&pool).await?;
    migrate::sync::<Post, _>(&pool).await?;

    // INSERT — insert() devuelve las filas afectadas
    let user = User { id: 0, name: "alice".into(), age: Some(30), active: true, created_at: 0, deleted: false, cache: vec![] };
    user.insert(&pool).await?;

    // SELECT — filtros encadenados + ejecución: all / one / count / exists / sum / avg
    let alice = User::query().filter_eq("user_name", "alice")?.one(&pool).await?.expect("inserted above");
    let adults = User::query().filter_gt("age", 18)?.order_by("id").limit(20).all(&pool).await?;
    let total = User::query().filter_lt("age", 65)?.count(&pool).await?;
    let any = User::query().filter_contains("user_name", "a")?.exists(&pool).await?;
    let avg_age = User::query().avg(&pool, "age").await?;

    // Relaciones — children para has_many, belongs_to para el padre; con FK activo, borra el hijo antes que el padre
    Post { id: 0, user_id: Some(alice.id), title: "hello".into(), deleted: false }.insert(&pool).await?;
    let posts = rel::children::<Post, User, _>(&pool, &alice).await?;
    let author = rel::belongs_to::<User, _>(&pool, alice.id).await?;
    let matching = Post::query().filter_in("title", &[Value::Text("hello".into())])?.all(&pool).await?;

    // UPDATE / DELETE — delete es lógico (cambia la marca); with_deleted() / hard_delete() lo eluden
    Post::query().filter_eq("title", "hello")?.hard_delete(&pool).await?;
    if let Some(mut u) = author {
        u.age = Some(31);
        u.update(&pool).await?;
        u.delete(&pool).await?;
        let live = User::query().count(&pool).await?;
        let every = User::query().with_deleted().count(&pool).await?;
        u.hard_delete(&pool).await?;
    }
    User::query().filter_eq("user_name", "bob")?.update(&pool, &[("user_name", "bobby".into())]).await?;

    // Transacciones — retén una conexión de `get()`; `CheckedConn` implementa `Db` (las llamadas de sqlite son síncronas)
    let conn = pool.get()?;
    conn.begin()?;
    conn.execute("INSERT INTO users (user_name, active) VALUES (?, ?)", &[Value::from("carol"), Value::from(true)])?;
    conn.commit()?;

    Ok(())
}
```

> Transacciones: `CheckedConn` ahora implementa `bee_orm::Db`, así que las llamadas de `Model` / `QuerySet` se ejecutan sobre la conexión transaccional extraída: `user.insert(&conn).await?`, `User::query().one(&conn).await?` y `user.create(&conn).await?` se ejecutan dentro de la transacción. Hacer drop de un `CheckedConn` a mitad de transacción revierte: SQLite ejecuta un `ROLLBACK` síncrono; PostgreSQL y MySQL lanzan un `ROLLBACK` best-effort en el runtime de Tokio actual (sin runtime, MySQL recurre al reset del pool al hacer check-out); solo se rastrean las transacciones iniciadas con `begin()`. El `CheckedConn` de MySQL ahora usa un mutex asíncrono interno y serializa operaciones de varias sentencias; las llamadas `Db` del `CheckedConn` de SQLite siguen siendo síncronas/bloqueantes.

> Dos formas de escritura: `insert()` devuelve filas afectadas (`u64`); `create()` inserta y relee la fila, devolviendo la instancia con la clave `auto` / los valores por defecto ya rellenos (`NotFound` si no se puede releer) — usa `create()` siempre que necesites la clave (ver el ejemplo m2m abajo).

> Las migraciones ya están disponibles: `bee_orm::migrate` (`create_table` / `add_missing_columns` / `sync`) genera el DDL según el dialecto — crea tablas y añade columnas faltantes, nunca elimina ni modifica. Las lecturas de relaciones cubren `belongs_to`, has_many (`children*`) y many-to-many (`m2m`). `#[bee(fk = …)]` emite DDL de clave foránea: postgres y sqlite (build bundled) hacen cumplir la referencia, y mysql puede activar claves foráneas a nivel de tabla con opt-in (ver abajo).
>
> Índices: `#[bee(index)]` / `#[bee(unique)]` generan `IndexDef` vía `Model::indexes()`; `create_table` / `sync` / `add_missing_columns` crean `{table}_{column}_idx` / `_uniq` (SQLite/Postgres `IF NOT EXISTS`, MySQL `information_schema.statistics`).
>
> Seguridad: `order_by` valida `column [ASC|DESC]`; `filter_contains` escapa `%`/`_`/`!` (`ESCAPE '!'`); la ejecución enlaza `LIMIT`/`OFFSET`; SQLite fija `busy_timeout=5s` + WAL; Postgres devuelve `QueryError` en tipos no soportados o errores de decodificación.

### Many-to-many (`m2m`)

Se declara a nivel de struct con `#[bee(m2m(Target))]`; la tabla puente la crea `create_table` / `sync` (sincroniza primero el modelo destino y después el declarante):

```rust
use bee_orm::m2m;

#[derive(Model)]
#[bee(table = "users")]
#[bee(m2m(Tag))]                             // tabla puente user_tag, columnas user_id / tag_id
struct User {
    #[bee(pk, auto)]
    id: i64,
    name: String,
}

migrate::sync::<Tag, _>(&pool).await?;       // primero el modelo destino
migrate::sync::<User, _>(&pool).await?;      // el declarante crea la tabla puente

// create() inserta y relee la instancia (pk auto rellena), lista para relaciones
let user = User { id: 0, name: "alice".into() }.create(&pool).await?;
let tag = Tag { id: 0, name: "rust".into() }.create(&pool).await?;

m2m::attach::<User, Tag, _>(&pool, &user, &tag).await?;   // attach duplicado -> error de PK compuesta
let tags = m2m::related::<User, Tag, _>(&pool, &user).await?;
m2m::detach::<User, Tag, _>(&pool, &user, &tag).await?;   // idempotente: una segunda llamada devuelve 0 filas
```

> Renombrados: `#[bee(m2m(Tag, table = "user_tag", local = "user_id", foreign = "tag_id"))]`; las tablas puente solo se crean con `create_table` / `sync` — `add_missing_columns` nunca las toca.

### Columnas JSON

Los campos `serde_json::Value` se mapean a sqlite `TEXT` / postgres `JSONB` / mysql `JSON`:

```rust
#[derive(Model)]
#[bee(table = "docs")]
struct Doc {
    #[bee(pk, auto)]
    id: i64,
    body: serde_json::Value,           // obligatorio
    extra: Option<serde_json::Value>,  // nullable
}
```

> Semántica de NULL: SQL `NULL` se decodifica como `None`; un documento JSON `null` almacenado como `Some(Json::Null)` — no son lo mismo.

### Claves foráneas a nivel de tabla en MySQL (opt-in)

> MySQL 9 y MariaDB 10.11+ aplican `REFERENCES` a nivel de columna; MySQL 5.7/8.x lo analizan y lo ignoran. Crea primero las tablas referenciadas.

```rust
use bee_orm::{MigrateOptions, migrate};

let opts = MigrateOptions { table_level_fk: true };       // solo mysql
migrate::sync_with::<User, _>(&pool, opts).await?;
```

> Activado, las tablas nuevas y las columnas añadidas llevan `FOREIGN KEY` a nivel de tabla (nombre de constraint `{table}_{column}_fk`); filas huérfanas preexistentes hacen fallar `ADD CONSTRAINT` (sin omisión silenciosa y sin retrofit de columnas existentes); en pg / sqlite la opción no hace nada (inline ya la aplica).

### postgres TLS

```rust
use bee_orm::pool::postgres::Pool;

// connect_tls usa las raíces webpki incluidas; para una configuración rustls propia, connect_tls_with:
let pool = Pool::connect_tls_with(dsn, 8, my_rustls_config)?;
// my_rustls_config: bee_orm::rustls::ClientConfig (reexportado, misma versión que la crate)
```

### Tipos fecha y Decimal

Los campos de fecha y Decimal están gateados por feature: activa `chrono` (`NaiveDate` / `NaiveDateTime` / `DateTime<Utc>`) y `rust_decimal` (`Decimal`) en `bee_orm`; a través de `bee_rust` los features de reenvío son `orm-chrono` / `orm-rust_decimal`.

```rust
use chrono::NaiveDateTime;
use rust_decimal::Decimal;

#[derive(Model)]
#[bee(table = "events")]
struct Event {
    #[bee(pk, auto)]
    id: i64,
    at: NaiveDateTime,      // NaiveDate -> Date; DateTime<Utc> -> DateTimeTz
    amount: Decimal,        // -> Decimal (igual en los tres backends)
}

// escritura: el campo se vuelve la variante Value correspondiente; lectura: la celda decodifica vía serde
let at = "2026-10-06T12:00:00".parse::<NaiveDateTime>().expect("valid");
let amount = "1.50".parse::<Decimal>().expect("valid");
Event { id: 0, at, amount }.insert(&pool).await?;
let back = Event::query().all(&pool).await?;   // "1.50" vuelve con igual valor
```

> Soportado: `NaiveDate` / `NaiveDateTime` / `DateTime<Utc>` / `Decimal`. Fuera de alcance — la macro no emite mapeo SQL, usa la vía de escape `#[bee(sql_type = "…")]`: `NaiveTime` / `DateTime<Local>` / `FixedOffset` / `DateTime` desnudo, y precisión de nanosegundos.
> Almacenamiento: sqlite siempre TEXT (`typeof(col)` es `text`; Decimal también — declarar DECIMAL daría afinidad NUMERIC y se tragaría "1.50" como REAL 1.5); mysql usa `datetime(6)` / `timestamp(6)` con microsegundos — TIMESTAMP se lee como UTC (RFC3339 con `Z`; el viaje estricto exige zona horaria de sesión UTC), DATETIME sigue naive sin sufijo, despachados por tipo de columna; pg `timestamptz` normaliza a UTC.
> Techo de precisión: en pg, `numeric` con más de 29 dígitos significativos se lee como `NULL` (el FromSql nativo lo rechaza); en mysql va por texto, la precisión sobrante falla recién al decodificar en tu serde; para dinero mejor `#[bee(sql_type = Raw("decimal(12,2)"))]`.
> Contrato en compilación: con el feature apagado, un modelo con campo de fecha falla con E0277 (`Value: From<NaiveDate>` no satisfecho) — nunca una columna silenciosamente incorrecta.

### Sharding (bee_orm)

Sharding de base/tabla con clave obligatoria. `#[bee(shard_key)]` marca el campo de enrutamiento y el derive genera `Model::shard_key()`; `ShardedPools::for_model` enruta una instancia directamente, mientras que `for_key` sigue tomando el valor. Las consultas deben llevar la clave de shard. El llamador debe proporcionar la clave de shard antes del enrutamiento: el macro rechaza los campos `auto` / `auto_now_add` / `auto_now`, y `None` / `NULL` cuenta como ausencia de clave (`for_model` devuelve `ShardError`). El enrutamiento usa un índice compuesto `hash % (db_shards * table_shards)`, por lo que todos los pares base/tabla son alcanzables; no se admiten consultas, JOIN ni transacciones entre shards. Los nombres físicos de tabla se validan contra `[A-Za-z_][A-Za-z0-9_]*` antes de insertarlos en SQL. `ShardedPools::all_shards()` / `pools()` / `pool(index)` exponen los pools subyacentes para operaciones y transacciones dentro del mismo shard; el enrutamiento sigue requiriendo `for_key` / `for_model`. `sync_all` migra cada pool × shard de tabla en serie; `sync_all_parallel` ejecuta esos destinos en paralelo (el DDL ya aplicado no se revierte). El uso indebido del sharding devuelve `OrmError::ShardError`, y `OrmError` es `#[non_exhaustive]`.

```rust
use std::sync::Arc;
use bee_orm::shard::{HashRouter, ShardedPools};

#[derive(Model)]
#[bee(table = "users")]
struct User {
    #[bee(pk, auto)]
    id: i64,
    #[bee(shard_key)]
    tenant_id: i64,
    name: String,
}

let shards = ShardedPools::new(vec![pool0, pool1], Arc::new(HashRouter::new(2, 4)?))?;
let user = User { id: 0, tenant_id: 42, name: "alice".into() };
let db = shards.for_model(&user)?;                  // routed by #[bee(shard_key)]
let users = User::query().filter_eq("tenant_id", 42)?.all(&db).await?;
shards.sync_all::<User>(Default::default()).await?; // create every physical table
```

### Estado del pool y consultas lentas

Los tres backends devuelven `PoolStatus { max_size, size, available }`; mysql no expone estadísticas, así que los dos últimos son `None`. `TimedDb` envuelve cualquier `Db` y llama de vuelta cuando `query` / `execute` o un read-back de `insert_returning` / `insert_returning_auto` tarda al menos el umbral; el valor del read-back se reenvía intacto y solo se mide.

```rust
use std::time::Duration;
use bee_orm::{Db, TimedDb};

let db = TimedDb::new(pool, Duration::from_millis(200), |sql, elapsed| {
    eprintln!("slow ({elapsed:?}): {sql}");
});
let rows = db.query("SELECT ...", &[]).await?;
```

## Gestión de configuración (bee_config)

```rust
use bee_config::{Config, ConfigSource};

#[derive(serde::Deserialize, Config)]
#[config(crate = "bee_rust::bee_config")]  // omit if bee_config is a direct dependency
struct AppConfig {
    app_name: String,
    http_port: u16,
    run_mode: String,
}

let cfg = AppConfig::load("conf/app.conf")?;
```

> La carga INI lee `[default]` y superpone la sección elegida por `BEE_RUNMODE` o `runmode` en `[default]` (`[dev]` / `[prod]`); `#[config(crate = "…")]` resuelve el derive por un reexport.

## Motores de almacenamiento

**KV/Caché:**
```rust
let kv = RedisStore::new("redis://localhost:6379").await?;
kv.set("key", "value").await?;
kv.expire("key", 60).await?;
let val = kv.get("key").await?;

// lock distribuido con espera acotada; la variante watchdog renueva el TTL
let lock = kv.lock();
if let Some(guard) = lock.acquire("job", Duration::from_secs(10), Duration::from_secs(2)).await? {
    // ... work ...
    guard.release().await?;
}

// TLS / ACL: las credenciales y el esquema viven en la URL (feature `redis-tls`)
let kv = RedisStore::new("rediss://user:pass@redis.example:6380").await?;

// Sentinel / Cluster (features `redis-sentinel` / `redis-cluster`)
use bee_kv::{RedisSentinelStore, RedisClusterStore};
let kv = RedisSentinelStore::new("mymaster", &["redis://127.0.0.1:26379"], 16).await?;
let kv = RedisClusterStore::new(&["redis://127.0.0.1:7000"], 16).await?;

// backend memcached (feature `memcached`)
let kv = MemcacheStore::new("127.0.0.1:11211")?;
```

> `RedisStore` mantiene un pool `deadpool-redis`: una conexión eliminada se reemplaza en el siguiente checkout (PING de reciclaje); cada comando está limitado a 30 segundos, y un pool agotado espera hasta 30 segundos antes de fallar. `bee_kv::RedisLock` ofrece adquisición con `SET NX PX` y liberación Lua compare-and-delete; `acquire(key, ttl, wait)` reintenta como máximo cada 50 ms hasta que expire la espera acotada, y `try_lock_with_watchdog` renueva el TTL cada TTL/3 en segundo plano. `RedisOptions` fija el tamaño del pool y el timeout de respuesta, y `status()` / `RedisPoolStatus` leen la instantánea del pool. `redis-tls` habilita `rediss://` con credenciales ACL en la URL (`redis://user:pass@host`).
>
> Sentinel / Cluster: `redis-sentinel` proporciona `RedisSentinelStore` / `RedisSentinelCache`; `redis-cluster` proporciona `RedisClusterStore` / `RedisClusterCache`. La primera URL de Sentinel también proporciona las credenciales ACL, la base de datos, el protocolo y TLS de la conexión al master; las conexiones del pool se reciclan con PING sin comprobar el rol, así que tras un failover un master antiguo aún alcanzable puede seguir sirviendo. `mget` / `mset` en Cluster son comandos secuenciales de una sola clave (para evitar `CROSSSLOT`), y los comandos de cluster no están limitados por `response_timeout`.
>
> memcached: `incr` crea primero el contador (0 si no existe) y luego aplica el delta; los contadores no tienen signo, así que decrementar se queda en 0 (Redis baja a negativo); `expire(≤0)` equivale a borrar.

**Backends de caché (bee_cache):**
```rust
use bee_cache::{Cache, RedisCache};

let cache = RedisCache::new("redis://localhost:6379").await?;  // feature `redis`
cache.set("k", b"v".to_vec(), Some(60)).await?;
let v = cache.get("k").await?;
```

> `MemcacheCache` (feature `memcache`) tiene la misma interfaz; el TTL `Some(0)` pasa por `DEL` en el backend Redis (`SET … EX 0` se rechaza) y también se trata como borrado en memcached (allí 0 significa no expirar nunca); `incr` sobre un valor no numérico es un error de serialización.

### ProtectedCache / protecciones de caché

`bee_cache::ProtectedCache` envuelve cualquier `Cache` con protección cache-aside: `ProtectedCache::new(cache)`, `.negative_ttl(Duration)` por defecto 30s (> 0), `.ttl_jitter(f64)` por defecto 0.10 (0.0–1.0).

`get_or_load(key, ttl, loader)` recibe un loader que devuelve `Future<Output = Result<Option<Vec<u8>>, CacheError>>`. Un singleflight por clave dentro del proceso (anti-breakdown) ejecuta un solo loader para llamadores concurrentes de la misma clave; `Ok(None)` guarda un marcador negativo durante `negative_ttl` (anti-penetration); los TTL positivos y negativos reciben jitter ± (anti-avalanche); los errores de caché degradan al loader (errores de get = miss, errores de set/delete se ignoran). Cancelar al líder despierta a los esperadores y limpia el slot en vuelo; `Err` no se cachea y se propaga al líder y a los esperadores.

Los stores de caché y `invalidate(key)` se serializan por clave (bloqueos asíncronos con franjas); `invalidate(key)` borra el valor y el marcador negativo (ignora `NotFound`, propaga otros errores) y retira el singleflight en vuelo de la clave, de modo que los esperadores reintentan y los llamadores que llegan tras la invalidación recargan de nuevo. Un store en carrera no puede reescribir datos obsoletos, y las claves no relacionadas no se ven suprimidas.

Espacios de nombres reservados: `bee:protect:val:<key>` / `bee:protect:neg:<key>` (los usuarios directos de la caché, las sesiones y latency no se ven afectados).

```rust
use std::sync::Arc;
use std::time::Duration;
use bee_cache::{Cache, MemoryCache, ProtectedCache};

let cache: Arc<dyn Cache> = Arc::new(MemoryCache::new());
let protected = ProtectedCache::new(cache)
    .negative_ttl(Duration::from_secs(30))
    .ttl_jitter(0.10);
let value = protected
    .get_or_load("user:42", Duration::from_secs(60), || async {
        Ok(Some(b"alice".to_vec()))
    })
    .await?;
protected.invalidate("user:42").await?;
```

> Limitación: el singleflight y el estado de serialización por clave son por proceso; entre instancias use `RedisLock` o enrutamiento pegajoso.

**Motor de búsqueda (implementado, opt-in):**
```rust
use bee_search::SearchEngine;
use bee_search::elasticsearch::Elasticsearch;   // requiere feature `elasticsearch`
let engine = Elasticsearch::new("http://localhost:9200");   // constructor síncrono (sin `?`)
let result = engine.search("my_index", serde_json::json!({"query": {"match_all": {}}})).await?;
let page = engine.search_scroll("my_index", serde_json::json!({"query": {"match_all": {}}}), "5m").await?;
if let Some(scroll_id) = page.scroll_id {
    let next = engine.scroll(scroll_id).await?;
}
```

> Los demás drivers funcionan igual y también son opt-in: `opensearch`, `clickhouse` (features del mismo nombre). `search_scroll` / `scroll` están soportados por Elasticsearch y OpenSearch; ClickHouse no tiene cursor scroll.

**Base de datos de grafos (implementada, opt-in):**
```rust
use bee_graph::{GraphDB, Vertex};
use bee_graph::neo4j::Neo4j;   // requiere feature `neo4j`
let db = Neo4j::new("http://localhost:7474")
    .with_basic_auth("neo4j", "password");   // constructor síncrono (sin `?`)
let v = db.add_vertex(Vertex {
    id: "p1".into(),
    label: "Person".into(),
    properties: [("name".to_string(), serde_json::json!("Alice"))].into_iter().collect(),
}).await?;
```

> Los demás drivers funcionan igual y también son opt-in: `nebulagraph`, `arangodb` (features del mismo nombre). Neo4j y ArangoDB admiten `.with_basic_auth(user, pass)` para servidores autenticados.

**Base de datos de series temporales (implementada, opt-in):**
```rust
use bee_tsdb::{Point, TimeSeriesDB};
use bee_tsdb::influxdb::InfluxDB;   // requiere feature `influxdb`
let tsdb = InfluxDB::new("http://localhost:8086")
    .with_token("my-api-token");   // constructor síncrono (sin `?`)
tsdb.write_point(Point {
    measurement: "cpu".into(),
    tags: [("host".to_string(), "srv1".to_string())].into_iter().collect(),
    fields: [("value".to_string(), serde_json::json!(0.85))].into_iter().collect(),
    timestamp: chrono::Utc::now(),
}).await?;
```

> Los demás drivers funcionan igual y también son opt-in: `iotdb`, `questdb` (features del mismo nombre). `InfluxDB` envía el token API v2 con `.with_token(token)`; QuestDB `write_batch` exige un mismo measurement/conjunto de columnas por lote (`WriteError` si no).

## Session

```rust
let cache = Arc::new(MemoryCache::new());
let mut session = Session::new(cache, Duration::from_secs(3600));
session.set("user_id", &"123")?;
let uid: String = session.get("user_id")?.unwrap();
```

> El backend es cualquier caché que implemente `bee_cache::Cache`: `MemoryCache` / `RedisCache` / `MemcacheCache`.

## Registros

```rust
Logger::new()
    .level(Level::INFO)
    .output(Output::MultiFile("logs/"))
    .init()?;
```

## Plantillas

```rust
let engine = TemplateEngine::new("views/")?;
let result = engine.render("hello.html", &context! { name: &"World" })?;
// → "Hello, World!"
```

## Herramientas CLI

```bash
# Crea un proyecto (genera un andamiaje ejecutable: Cargo.toml + src/main.rs)
bee-rust new my-app

# Genera código
bee-rust generate controller user
bee-rust generate model user --fields "name:string,age:int"

# Ejecución en desarrollo (--watch observa src/ y reinicia automáticamente ante cambios)
bee-rust run
bee-rust run --watch

# Empaquetado y despliegue (cargo build --release + copia a dist/)
bee-rust pack

# Migración de base de datos (genera el punto de entrada en tu crate y lo ejecuta)
bee-rust migrate init    # crea src/bin/bee_migrate.rs (se niega a sobrescribir un archivo existente)
bee-rust migrate run     # cargo run --bin bee_migrate
```

> Nota: el parámetro `pack --target` es una interfaz reservada; el proceso de empaquetado actual no distingue plataformas de destino.
