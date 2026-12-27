<!-- Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz -->
# Referência da API Beerust

[简体中文](api.md) · [English](api.en.md) · [한국어](api.ko.md) · [Русский](api.ru.md) · [Deutsch](api.de.md) · [Français](api.fr.md) · [Español](api.es.md) · [Português](api.pt.md) · [हिन्दी](api.hi.md) · [العربية](api.ar.md) · [বাংলা](api.bn.md) · [Bahasa Indonesia](api.id.md) · [日本語](api.ja.md)

Voltar ao [README](README.pt.md).

Este documento é a referência da API do framework Beerust: o uso de cada módulo, exemplos de código e descrição das interfaces.

## Núcleo Web (bee_router)

### Definindo um controlador

```rust
use async_trait::async_trait;  // Cargo.toml: async-trait = "0.1"
use bee_rust::bee_router::context::RouterError;
use bee_rust::prelude::*;

// Define um controlador
struct UserController;

#[async_trait]
impl Controller for UserController {
    async fn handle(&self, ctx: &mut Context) -> Result<(), RouterError> {
        ctx.json(&serde_json::json!({"users": []}))
    }
}
```

### Montar um controller no router

O router recebe os recursos com `Router::context(ContextConfig::new(cache, templates))`; `ns.controller(path, ctrl)` monta o controller (todos os métodos HTTP) e executa restauração de sessão, filtros, `prepare` / `handle` / `finish` e persistência de sessão / `Set-Cookie`. `ContextConfig` carrega TTL, filtros e `CookieOptions` (`Secure` / `SameSite` / `Path`).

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


### Registro de rotas

```rust
// handlers são handlers do axum — async fns simples sem estado
async fn list_users() -> &'static str { "[]" }
async fn create_user() -> &'static str { "created" }

// Registro de rotas
let router = Router::new()
    .ns("/api/v1", |ns| {
        ns.get("/users", list_users)
          .post("/users", create_user);
    });
```

> Sintaxe de rota igual à do axum 0.8: segmentos dinâmicos se escrevem `{name}` (ex.: `/users/{id}`); `:name` entra em pânico no build (verificado). O prefixo do `ns` é concatenado literalmente com o caminho do grupo: `ns("/api/v1", …)` + `/users` → `/api/v1/users`; prefixo vazio (`ns("", …)`) é válido — o caminho do grupo passa a ser o caminho completo.

### Handlers com estado

Handlers são handlers do axum: o estado compartilhado entra por `State` e é ligado com `Router::with_state` (`axum` precisa ser dependência direta — o Cargo.toml gerado pelo scaffold do CLI já a inclui). Rotas sem estado usam `build()`; assim que um handler recebe `State`, é preciso `with_state` antes de `axum::serve`. A forma típica `Pool + Cache`:

```rust
use std::sync::Arc;
use axum::extract::State;
use bee_rust::bee_cache::MemoryCache;
use bee_rust::bee_orm::pool::sqlite::Pool;
use bee_rust::prelude::*;

#[derive(Model)]
#[bee(crate = "bee_rust::bee_orm", table = "users")]  // escrita com apenas bee_rust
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
    let users = User::query().all(&state.pool).await.map_err(|e| e.to_string())?;  // uma consulta
    Ok(format!("{} users", users.len()))
}

let app = Router::new()
    .ns("/api/v1", |ns| ns.get("/users", list_users))
    .with_state(AppState { pool, cache: Arc::new(MemoryCache::new()) });
```

### API do Context

**O Context oferece:**
- `ctx.json()` / `ctx.text()` / `ctx.html()` — saída de resposta
- `ctx.redirect()` — redirecionamento
- `ctx.abort()` — interromper a requisição
- `ctx.session` — acesso à sessão

### Orçamento de latência e fallback de cache

`Router::latency` é um orçamento de latência GET/HEAD opt-in. O total padrão é **6 ms**: 4 ms para o handler mais 2 ms de reserva para o fallback de cache, deixando margem de agendamento sob a meta de P99 de 10 ms; substitua com `.deadline(10ms)`. No vencimento, ele lê o cache, reproduz uma resposta pública com `X-Bee-Cache: stale` / `Age`, ou retorna 504 `"request timed out"` + `X-Bee-Deadline: exceeded`. Métodos de escrita não estão sob este orçamento e mantêm o comportamento existente de 30 s/408.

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

Contrato do cache:
- Apenas respostas **GET 200** são armazenadas; `Cache-Control` deve conter `public` e nenhum `private`/`no-store`/`no-cache`, não deve haver `Set-Cookie` nem `Vary`, e o `size_hint().exact()` do corpo deve ser ≤ 64 KiB. HEAD reutiliza a chave GET, mas nunca armazena.
- Requisições com `Authorization` / `Range` / `Cache-Control: no-store` / `no-cache` ignoram o cache e retornam 504 no timeout.
- O TTL é o menor entre o valor configurado e o `max-age` da resposta; escritas nunca invalidam o cache, então as respostas podem ficar desatualizadas por até um TTL.
- Um GET que expira continua em uma **tarefa de fundo limitada** (128 por padrão; `background_limit(0)` a desativa) para aquecer o cache para a próxima requisição.
- O deadline limita a resposta, não o trabalho no servidor: trabalho em SQLite/Postgres/MySQL/Redis não é cancelado. Rotas de long-poll, SSE e download devem usar um Router **sem** `latency`.
- `LatencyStats::snapshot()` relata requisições / timeouts / hits de fallback, além dos limites superiores dos buckets P50/P99 e do `max_us` exato.

### Idempotência / replay

`Router::idempotency(IdempotencyConfig::new(cache))` é um middleware opt-in para requisições que não são `GET`/`HEAD` e trazem o cabeçalho `Idempotency-Key`; requisições sem esse cabeçalho passam direto. As chaves são validadas na fronteira: 1–128 caracteres ASCII alfanuméricos ou `-_.`; chaves inválidas retornam `400` sem executar o handler. A chave de cache é um hash opaco de método, caminho/query, `Host`, `Authorization`, `Cookie`, `Accept`, `Content-Type`, da chave de idempotência e do corpo da requisição.

O corpo da requisição é bufferizado para o hash, até `max_request_body` (2 MiB por padrão), e então entregue inalterado ao handler; corpos grandes demais ou ilegíveis retornam `413` com `x-bee-idempotency: body-too-large` sem executar o handler. Respostas `2xx` concluídas com tamanho exato do corpo ≤ `max_body` (1 MiB por padrão) são armazenadas por `ttl` (24h por padrão); respostas com `Set-Cookie` ou `Vary` não são cacheadas, nem aquelas cujo `Cache-Control` contém uma diretiva `no-store`, `private` ou `no-cache`. Antes de armazenar, cabeçalhos hop-by-hop, `Content-Length`, `Date` e `Age` são removidos; o replay reconstrói o corpo e os cabeçalhos e adiciona `x-bee-idempotency: replayed`. A decodificação rejeita entradas cacheadas contendo `Set-Cookie` ou `Vary` e as trata como miss. Uma requisição duplicada para uma chave em andamento no mesmo processo retorna `409` com `x-bee-idempotency: in-progress`; um guard RAII libera a chave ao concluir, em pânico ou ao fazer drop. get/set do cache são limitados por `cache_timeout` (2s por padrão; timeout/erro de get = miss, timeout/erro de set = pula o cache). A camada fica dentro do timeout de 30s do router, enquanto `latency` permanece na camada mais externa.

Builders de configuração: `.ttl(Duration)` (≥ 1s), `.max_body(usize)`, `.max_request_body(usize)`, `.cache_timeout(Duration)` (> 0).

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

> Limitação: a proteção contra duplicatas em andamento é por processo; duplicatas entre processos que compartilham cache podem competir (use um lock compartilhado ou roteie pela chave). Apenas respostas `2xx` sem `Set-Cookie`/`Vary` nem diretiva `no-store`/`private`/`no-cache` em `Cache-Control` são cacheadas.

## Detecção de segurança (feature `security`)

Filtro de detecção de ataques baseado em [security-rust](https://crates.io/crates/security-rust), cobrindo 32 tipos de ataque, incluindo XSS, injeção de SQL, injeção de comandos e SSRF:

```rust
use bee_rust::prelude::*;

let security = SecurityFilter::new();  // todos os 32 detectores ativados
```

Habilite no `Cargo.toml`:
```toml
bee_rust = { features = ["security"] }
```

## ORM (bee_orm)

> Com apenas `bee_rust`: adicione `#[bee(crate = "bee_rust::bee_orm")]` ao modelo (preferido), ou `use bee_rust::bee_orm;` no topo do módulo — a expansão emite caminhos `bee_orm::…`, e qualquer um dos dois os resolve; os demais caminhos `bee_orm::` viram `bee_rust::bee_orm::` (os exemplos abaixo assumem dependência direta do `bee_orm`).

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
    let pool = Pool::connect("app.db", 8)?;      // sqlite / postgres / mysql têm a mesma forma

    // Esquema — migrate::sync gera DDL não destrutivo a partir dos metadados do modelo
    migrate::sync::<User, _>(&pool).await?;
    migrate::sync::<Post, _>(&pool).await?;

    // INSERT — insert() retorna as linhas afetadas
    let user = User { id: 0, name: "alice".into(), age: Some(30), active: true, created_at: 0, deleted: false, cache: vec![] };
    user.insert(&pool).await?;

    // SELECT — filtros encadeados + execução: all / one / count / exists / sum / avg
    let alice = User::query().filter_eq("user_name", "alice")?.one(&pool).await?.expect("inserted above");
    let adults = User::query().filter_gt("age", 18)?.order_by("id").limit(20).all(&pool).await?;
    let total = User::query().filter_lt("age", 65)?.count(&pool).await?;
    let any = User::query().filter_contains("user_name", "a")?.exists(&pool).await?;
    let avg_age = User::query().avg(&pool, "age").await?;

    // Relações — children para has_many, belongs_to para o pai; com FK aplicada, exclua o filho antes do pai
    Post { id: 0, user_id: Some(alice.id), title: "hello".into(), deleted: false }.insert(&pool).await?;
    let posts = rel::children::<Post, User, _>(&pool, &alice).await?;
    let author = rel::belongs_to::<User, _>(&pool, alice.id).await?;
    let matching = Post::query().filter_in("title", &[Value::Text("hello".into())])?.all(&pool).await?;

    // UPDATE / DELETE — delete é lógico (inverte a flag); with_deleted() / hard_delete() contornam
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

    // Transações — mantenha uma conexão de `get()`; `CheckedConn` implementa `Db` (chamadas do sqlite são síncronas)
    let conn = pool.get()?;
    conn.begin()?;
    conn.execute("INSERT INTO users (user_name, active) VALUES (?, ?)", &[Value::from("carol"), Value::from(true)])?;
    conn.commit()?;

    Ok(())
}
```

> Transações: `CheckedConn` agora implementa `bee_orm::Db`, então chamadas de `Model` / `QuerySet` rodam na conexão transacional obtida: `user.insert(&conn).await?`, `User::query().one(&conn).await?` e `user.create(&conn).await?` executam dentro da transação. Fazer drop de um `CheckedConn` no meio da transação reverte: SQLite executa um `ROLLBACK` síncrono; PostgreSQL e MySQL disparam um `ROLLBACK` best-effort no runtime Tokio atual (sem runtime, o MySQL recorre ao reset do pool no check-out); apenas transações iniciadas com `begin()` são rastreadas. O `CheckedConn` do MySQL agora usa um mutex assíncrono interno e serializa operações com múltiplas instruções; chamadas `Db` do `CheckedConn` do SQLite continuam síncronas/bloqueantes.

> Duas formas de escrita: `insert()` retorna linhas afetadas (`u64`); `create()` insere e relê a linha, devolvendo a instância com a chave `auto` / padrões já preenchidos (`NotFound` quando não dá para reler) — use `create()` sempre que precisar da chave (veja o exemplo m2m abaixo).

> As migrações já estão disponíveis: `bee_orm::migrate` (`create_table` / `add_missing_columns` / `sync`) gera o DDL conforme o dialeto — cria tabelas e adiciona colunas ausentes, nunca remove nem altera. As leituras de relações cobrem `belongs_to`, has_many (`children*`) e many-to-many (`m2m`). `#[bee(fk = …)]` emite DDL de chave estrangeira: postgres e sqlite (build bundled) aplicam a referência, e o mysql pode ativar chaves estrangeiras em nível de tabela via opt-in (abaixo).
>
> Índices: `#[bee(index)]` / `#[bee(unique)]` emitem `IndexDef` via `Model::indexes()`; `create_table` / `sync` / `add_missing_columns` criam `{table}_{column}_idx` / `_uniq` (SQLite/Postgres `IF NOT EXISTS`, MySQL `information_schema.statistics`).
>
> Segurança: `order_by` valida `column [ASC|DESC]`; `filter_contains` escapa `%`/`_`/`!` (`ESCAPE '!'`); a execução liga `LIMIT`/`OFFSET`; SQLite define `busy_timeout=5s` + WAL; Postgres retorna `QueryError` para tipos não suportados/falhas de decodificação.

### Many-to-many (`m2m`)

Declarado no nível do struct com `#[bee(m2m(Target))]`; a tabela de junção é criada por `create_table` / `sync` (sincronize primeiro o modelo alvo, depois o declarante):

```rust
use bee_orm::m2m;

#[derive(Model)]
#[bee(table = "users")]
#[bee(m2m(Tag))]                             // tabela de junção user_tag, colunas user_id / tag_id
struct User {
    #[bee(pk, auto)]
    id: i64,
    name: String,
}

migrate::sync::<Tag, _>(&pool).await?;       // primeiro o modelo alvo
migrate::sync::<User, _>(&pool).await?;      // o declarante cria a tabela de junção

// create() insere e relê a instância (pk auto preenchida), pronta para relações
let user = User { id: 0, name: "alice".into() }.create(&pool).await?;
let tag = Tag { id: 0, name: "rust".into() }.create(&pool).await?;

m2m::attach::<User, Tag, _>(&pool, &user, &tag).await?;   // attach duplicado -> erro de PK composta
let tags = m2m::related::<User, Tag, _>(&pool, &user).await?;
m2m::detach::<User, Tag, _>(&pool, &user, &tag).await?;   // idempotente: a segunda chamada retorna 0 linhas
```

> Renomeações: `#[bee(m2m(Tag, table = "user_tag", local = "user_id", foreign = "tag_id"))]`; as tabelas de junção só são criadas por `create_table` / `sync` — `add_missing_columns` nunca as toca.

### Colunas JSON

Campos `serde_json::Value` mapeiam para sqlite `TEXT` / postgres `JSONB` / mysql `JSON`:

```rust
#[derive(Model)]
#[bee(table = "docs")]
struct Doc {
    #[bee(pk, auto)]
    id: i64,
    body: serde_json::Value,           // obrigatório
    extra: Option<serde_json::Value>,  // nullable
}
```

> Semântica de NULL: SQL `NULL` decodifica para `None`; um documento JSON `null` armazenado decodifica para `Some(Json::Null)` — os dois são diferentes.

### Chaves estrangeiras em nível de tabela no MySQL (opt-in)

> MySQL 9 e MariaDB 10.11+ aplicam `REFERENCES` no nível da coluna; MySQL 5.7/8.x analisam e ignoram. Crie primeiro as tabelas referenciadas.

```rust
use bee_orm::{MigrateOptions, migrate};

let opts = MigrateOptions { table_level_fk: true };       // apenas mysql
migrate::sync_with::<User, _>(&pool, opts).await?;
```

> Ativada, tabelas novas e colunas adicionadas carregam `FOREIGN KEY` em nível de tabela (nome da constraint `{table}_{column}_fk`); linhas órfãs preexistentes fazem `ADD CONSTRAINT` falhar (sem omissão silenciosa e sem retrofit de colunas existentes); em pg / sqlite a opção é inócua (inline já aplica).

### postgres TLS

```rust
use bee_orm::pool::postgres::Pool;

// connect_tls usa as raízes webpki embutidas; para uma config rustls própria, connect_tls_with:
let pool = Pool::connect_tls_with(dsn, 8, my_rustls_config)?;
// my_rustls_config: bee_orm::rustls::ClientConfig (reexportado, mesma versão da crate)
```

### Tipos data e Decimal

Campos de data e Decimal são gateados por feature: ative `chrono` (`NaiveDate` / `NaiveDateTime` / `DateTime<Utc>`) e `rust_decimal` (`Decimal`) no `bee_orm`; via `bee_rust` os features de encaminhamento são `orm-chrono` / `orm-rust_decimal`.

```rust
use chrono::NaiveDateTime;
use rust_decimal::Decimal;

#[derive(Model)]
#[bee(table = "events")]
struct Event {
    #[bee(pk, auto)]
    id: i64,
    at: NaiveDateTime,      // NaiveDate -> Date; DateTime<Utc> -> DateTimeTz
    amount: Decimal,        // -> Decimal (igual nos três backends)
}

// escrita: o campo vira a variante Value correspondente; leitura: a célula decodifica via serde
let at = "2026-10-06T12:00:00".parse::<NaiveDateTime>().expect("valid");
let amount = "1.50".parse::<Decimal>().expect("valid");
Event { id: 0, at, amount }.insert(&pool).await?;
let back = Event::query().all(&pool).await?;   // "1.50" volta com valor igual
```

> Suportado: `NaiveDate` / `NaiveDateTime` / `DateTime<Utc>` / `Decimal`. Fora do escopo — a macro não emite mapeamento SQL, use a saída `#[bee(sql_type = "…")]`: `NaiveTime` / `DateTime<Local>` / `FixedOffset` / `DateTime` puro, e precisão de nanossegundos.
> Armazenamento: sqlite sempre TEXT (`typeof(col)` é `text`; Decimal também — declarar DECIMAL daria afinidade NUMERIC e engoliria "1.50" como REAL 1.5); mysql usa `datetime(6)` / `timestamp(6)` com microssegundos — TIMESTAMP volta como UTC (RFC3339 com `Z`; o round trip estrito exige fuso da sessão em UTC), DATETIME segue naive sem sufixo, despachados por tipo de coluna; pg `timestamptz` normaliza para UTC.
> Teto de precisão: no pg, `numeric` acima de 29 dígitos significativos volta como `NULL` (o FromSql nativo recusa); no mysql vai por texto, o excesso só falha na decodificação no seu serde; para dinheiro prefira `#[bee(sql_type = Raw("decimal(12,2)"))]`.
> Contrato de compilação: com a feature desligada, um modelo com campo de data falha com E0277 (`Value: From<NaiveDate>` não satisfeito) — nunca uma coluna silenciosamente errada.

### Sharding (bee_orm)

Sharding de banco/tabela com chave obrigatória. `#[bee(shard_key)]` marca o campo de roteamento e a derive gera `Model::shard_key()`; `ShardedPools::for_model` roteia uma instância diretamente, enquanto `for_key` continua recebendo o valor. As consultas devem levar a chave de shard. A chave de shard deve ser fornecida pelo chamador antes do roteamento: campos `auto` / `auto_now_add` / `auto_now` são rejeitados pela macro, e `None` / `NULL` conta como ausência de chave (`for_model` retorna `ShardError`). O roteamento usa um índice composto `hash % (db_shards * table_shards)`, então todos os pares banco/tabela são alcançáveis; consultas, JOINs e transações entre shards não são suportados. Nomes físicos de tabela são validados contra `[A-Za-z_][A-Za-z0-9_]*` antes de serem inseridos no SQL. `ShardedPools::all_shards()` / `pools()` / `pool(index)` expõem os pools subjacentes para operações e transações no mesmo shard; o roteamento continua exigindo `for_key` / `for_model`. `sync_all` migra cada pool × shard de tabela serialmente; `sync_all_parallel` executa esses alvos concorrentemente (DDL já aplicado não é revertido). O uso indevido de sharding retorna `OrmError::ShardError`, e `OrmError` é `#[non_exhaustive]`.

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

### Status do pool e consultas lentas

Os três backends retornam `PoolStatus { max_size, size, available }`; o mysql não expõe estatísticas, então os dois últimos são `None`. `TimedDb` envolve qualquer `Db` e chama de volta quando `query` / `execute` ou uma leitura de retorno `insert_returning` / `insert_returning_auto` leva pelo menos o limite; o valor da leitura de retorno é repassado intacto e apenas cronometrado.

```rust
use std::time::Duration;
use bee_orm::{Db, TimedDb};

let db = TimedDb::new(pool, Duration::from_millis(200), |sql, elapsed| {
    eprintln!("slow ({elapsed:?}): {sql}");
});
let rows = db.query("SELECT ...", &[]).await?;
```

## Gerenciamento de configuração (bee_config)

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

> O carregamento INI lê `[default]` e sobrepõe com a seção escolhida por `BEE_RUNMODE` ou `runmode` em `[default]` (`[dev]` / `[prod]`); `#[config(crate = "…")]` resolve o derive via reexportação.

## Mecanismos de armazenamento

**KV/Cache:**
```rust
let kv = RedisStore::new("redis://localhost:6379").await?;
kv.set("key", "value").await?;
kv.expire("key", 60).await?;
let val = kv.get("key").await?;

// trava distribuída com espera limitada; a variante watchdog renova o TTL
let lock = kv.lock();
if let Some(guard) = lock.acquire("job", Duration::from_secs(10), Duration::from_secs(2)).await? {
    // ... work ...
    guard.release().await?;
}

// TLS / ACL: credenciais e esquema ficam na URL (feature `redis-tls`)
let kv = RedisStore::new("rediss://user:pass@redis.example:6380").await?;

// Sentinel / Cluster (features `redis-sentinel` / `redis-cluster`)
use bee_kv::{RedisSentinelStore, RedisClusterStore};
let kv = RedisSentinelStore::new("mymaster", &["redis://127.0.0.1:26379"], 16).await?;
let kv = RedisClusterStore::new(&["redis://127.0.0.1:7000"], 16).await?;

// backend memcached (feature `memcached`)
let kv = MemcacheStore::new("127.0.0.1:11211")?;
```

> `RedisStore` mantém um pool `deadpool-redis`: uma conexão morta é substituída no próximo checkout (PING de reciclagem); cada comando é limitado a 30 segundos, e um pool esgotado espera até 30 segundos antes de falhar. `bee_kv::RedisLock` oferece aquisição `SET NX PX` e liberação Lua compare-and-delete; `acquire(key, ttl, wait)` tenta novamente no máximo a cada 50ms até a espera limitada expirar, e `try_lock_with_watchdog` renova o TTL a cada TTL/3 em segundo plano. `RedisOptions` define o tamanho do pool e o timeout de resposta, e `status()` / `RedisPoolStatus` leem o snapshot do pool. `redis-tls` habilita `rediss://` com credenciais ACL na URL (`redis://user:pass@host`).
>
> Sentinel / Cluster: `redis-sentinel` fornece `RedisSentinelStore` / `RedisSentinelCache`; `redis-cluster` fornece `RedisClusterStore` / `RedisClusterCache`. A primeira URL do Sentinel também fornece as credenciais ACL, o banco de dados, o protocolo e o TLS da conexão com o master; conexões do pool são recicladas por PING sem verificação de papel, então após um failover um antigo master ainda acessível pode continuar atendendo. `mget` / `mset` do Cluster são comandos sequenciais de chave única (evitando `CROSSSLOT`), e os comandos de cluster não são limitados por `response_timeout`.
>
> memcached: `incr` cria o contador primeiro (0 se ausente) e então aplica o delta; contadores são sem sinal, então decrementar fica em 0 (no Redis vai a negativo); `expire(≤0)` equivale a excluir.

**Backends de cache (bee_cache):**
```rust
use bee_cache::{Cache, RedisCache};

let cache = RedisCache::new("redis://localhost:6379").await?;  // feature `redis`
cache.set("k", b"v".to_vec(), Some(60)).await?;
let v = cache.get("k").await?;
```

> `MemcacheCache` (feature `memcache`) tem a mesma interface; TTL `Some(0)` passa por `DEL` no backend Redis (`SET … EX 0` é rejeitado) e também é tratado como exclusão no memcached (lá 0 significa nunca expirar); `incr` em valor não numérico é erro de serialização.

### ProtectedCache / proteções de cache

`bee_cache::ProtectedCache` envolve qualquer `Cache` com proteção cache-aside: `ProtectedCache::new(cache)`, `.negative_ttl(Duration)` padrão 30s (> 0), `.ttl_jitter(f64)` padrão 0.10 (0.0–1.0).

`get_or_load(key, ttl, loader)` recebe um loader que retorna `Future<Output = Result<Option<Vec<u8>>, CacheError>>`. Um singleflight por chave no processo (anti-breakdown) executa um único loader para chamadores concorrentes da mesma chave; `Ok(None)` armazena um marcador negativo por `negative_ttl` (anti-penetration); TTLs positivos e negativos recebem jitter ± (anti-avalanche); erros de cache degradam para o loader (erros de get = miss, erros de set/delete são ignorados). Cancelar o líder acorda os esperadores e limpa o slot em andamento; `Err` não é cacheado e se propaga para líder e esperadores.

Gravações no cache e `invalidate(key)` são serializadas por chave (locks assíncronos listrados); `invalidate(key)` apaga o valor e o marcador negativo (ignora `NotFound`, propaga outros erros) e aposenta o singleflight em andamento da chave, fazendo os esperadores tentarem novamente e os chamadores após a invalidação recarregarem. Uma gravação concorrente não consegue regravar dados obsoletos, e chaves não relacionadas não são suprimidas.

Namespaces reservados: `bee:protect:val:<key>` / `bee:protect:neg:<key>` (usuários diretos do cache, sessões e latency não são afetados).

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

> Limitação: o singleflight e o estado de serialização por chave são por processo; entre instâncias use `RedisLock` ou roteamento sticky.

**Mecanismo de busca (implementado, opt-in):**
```rust
use bee_search::SearchEngine;
use bee_search::elasticsearch::Elasticsearch;   // requer a feature `elasticsearch`
let engine = Elasticsearch::new("http://localhost:9200");   // construtor síncrono (sem `?`)
let result = engine.search("my_index", serde_json::json!({"query": {"match_all": {}}})).await?;
let page = engine.search_scroll("my_index", serde_json::json!({"query": {"match_all": {}}}), "5m").await?;
if let Some(scroll_id) = page.scroll_id {
    let next = engine.scroll(scroll_id).await?;
}
```

> Os demais drivers funcionam igual e também são opt-in: `opensearch`, `clickhouse` (features de mesmo nome). `search_scroll` / `scroll` são suportados por Elasticsearch e OpenSearch; ClickHouse não tem cursor de scroll.

**Banco de dados de grafos (implementado, opt-in):**
```rust
use bee_graph::{GraphDB, Vertex};
use bee_graph::neo4j::Neo4j;   // requer a feature `neo4j`
let db = Neo4j::new("http://localhost:7474")
    .with_basic_auth("neo4j", "password");   // construtor síncrono (sem `?`)
let v = db.add_vertex(Vertex {
    id: "p1".into(),
    label: "Person".into(),
    properties: [("name".to_string(), serde_json::json!("Alice"))].into_iter().collect(),
}).await?;
```

> Os demais drivers funcionam igual e também são opt-in: `nebulagraph`, `arangodb` (features de mesmo nome). Neo4j e ArangoDB suportam `.with_basic_auth(user, pass)` para servidores autenticados.

**Banco de dados de séries temporais (implementado, opt-in):**
```rust
use bee_tsdb::{Point, TimeSeriesDB};
use bee_tsdb::influxdb::InfluxDB;   // requer a feature `influxdb`
let tsdb = InfluxDB::new("http://localhost:8086")
    .with_token("my-api-token");   // construtor síncrono (sem `?`)
tsdb.write_point(Point {
    measurement: "cpu".into(),
    tags: [("host".to_string(), "srv1".to_string())].into_iter().collect(),
    fields: [("value".to_string(), serde_json::json!(0.85))].into_iter().collect(),
    timestamp: chrono::Utc::now(),
}).await?;
```

> Os demais drivers funcionam igual e também são opt-in: `iotdb`, `questdb` (features de mesmo nome). `InfluxDB` envia o token da API v2 com `.with_token(token)`; QuestDB `write_batch` exige mesmo measurement/conjunto de colunas por lote (`WriteError` caso contrário).

## Session

```rust
let cache = Arc::new(MemoryCache::new());
let mut session = Session::new(cache, Duration::from_secs(3600));
session.set("user_id", &"123")?;
let uid: String = session.get("user_id")?.unwrap();
```

> O backend é qualquer cache que implemente `bee_cache::Cache`: `MemoryCache` / `RedisCache` / `MemcacheCache`.

## Logs

```rust
Logger::new()
    .level(Level::INFO)
    .output(Output::MultiFile("logs/"))
    .init()?;
```

## Templates

```rust
let engine = TemplateEngine::new("views/")?;
let result = engine.render("hello.html", &context! { name: &"World" })?;
// → "Hello, World!"
```

## Ferramenta CLI

```bash
# Cria um projeto (gera um scaffolding executável: Cargo.toml + src/main.rs)
bee-rust new my-app

# Gera código
bee-rust generate controller user
bee-rust generate model user --fields "name:string,age:int"

# Execução de desenvolvimento (--watch monitora mudanças em src/ e reinicia automaticamente)
bee-rust run
bee-rust run --watch

# Empacotamento para implantação (cargo build --release + cópia para dist/)
bee-rust pack

# Migração de banco de dados (gera o ponto de entrada na sua crate e o executa)
bee-rust migrate init    # cria src/bin/bee_migrate.rs (recusa sobrescrever um arquivo existente)
bee-rust migrate run     # cargo run --bin bee_migrate
```

> Nota: o parâmetro `pack --target` é uma interface reservada; o processo de empacotamento atual não distingue a plataforma de destino.
