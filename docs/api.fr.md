<!-- Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz -->
# Référence API Beerust

[简体中文](api.md) · [English](api.en.md) · [한국어](api.ko.md) · [Русский](api.ru.md) · [Deutsch](api.de.md) · [Français](api.fr.md) · [Español](api.es.md) · [Português](api.pt.md) · [हिन्दी](api.hi.md) · [العربية](api.ar.md) · [বাংলা](api.bn.md) · [Bahasa Indonesia](api.id.md) · [日本語](api.ja.md)

Retour au [README](README.fr.md)。

Ce document est la référence API du framework Beerust : usages de chaque module, exemples de code et description des interfaces.

## Cœur Web (bee_router)

### Définir un contrôleur

```rust
use async_trait::async_trait;  // Cargo.toml : async-trait = "0.1"
use bee_rust::bee_router::context::RouterError;
use bee_rust::prelude::*;

// Définition du contrôleur
struct UserController;

#[async_trait]
impl Controller for UserController {
    async fn handle(&self, ctx: &mut Context) -> Result<(), RouterError> {
        ctx.json(&serde_json::json!({"users": []}))
    }
}
```

### Monter un contrôleur sur le routeur

Le routeur reçoit ses ressources via `Router::context(ContextConfig::new(cache, templates))` ; `ns.controller(path, ctrl)` monte le contrôleur (toutes méthodes HTTP) et exécute restauration de session, filtres, `prepare` / `handle` / `finish`, puis persistance de session / `Set-Cookie`. `ContextConfig` porte TTL, filtres et `CookieOptions` (`Secure` / `SameSite` / `Path`).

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


### Enregistrement des routes

```rust
// les handlers sont des handlers axum — de simples async fns sans état
async fn list_users() -> &'static str { "[]" }
async fn create_user() -> &'static str { "created" }

// Enregistrement des routes
let router = Router::new()
    .ns("/api/v1", |ns| {
        ns.get("/users", list_users)
          .post("/users", create_user);
    });
```

> Syntaxe de chemin identique à axum 0.8 : les segments dynamiques s'écrivent `{name}` (ex. `/users/{id}`) ; `:name` panique au build (vérifié). Le préfixe `ns` est concaténé tel quel au chemin du groupe : `ns("/api/v1", …)` + `/users` → `/api/v1/users` ; un préfixe vide (`ns("", …)`) est valide — le chemin du groupe est alors le chemin complet.

### Handlers avec état

Les handlers sont des handlers axum : l'état partagé s'injecte via `State` et se câble avec `Router::with_state` (`axum` doit être une dépendance directe — le Cargo.toml généré par le scaffold CLI l'inclut déjà). Les routes sans état utilisent `build()` ; dès qu'un handler prend `State`, il faut `with_state` avant `axum::serve`. La forme typique `Pool + Cache` :

```rust
use std::sync::Arc;
use axum::extract::State;
use bee_rust::bee_cache::MemoryCache;
use bee_rust::bee_orm::pool::sqlite::Pool;
use bee_rust::prelude::*;

#[derive(Model)]
#[bee(crate = "bee_rust::bee_orm", table = "users")]  // écriture avec bee_rust seul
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
    let users = User::query().all(&state.pool).await.map_err(|e| e.to_string())?;  // une requête
    Ok(format!("{} users", users.len()))
}

let app = Router::new()
    .ns("/api/v1", |ns| ns.get("/users", list_users))
    .with_state(AppState { pool, cache: Arc::new(MemoryCache::new()) });
```

### API de Context

**Context fournit :**
- `ctx.json()` / `ctx.text()` / `ctx.html()` — sortie de réponse
- `ctx.redirect()` — redirection
- `ctx.abort()` — interruption de la requête
- `ctx.session` — accès à la session

### Budget de latence et repli sur cache

`Router::latency` est un budget de latence opt-in pour GET/HEAD. Le total par défaut est de **6 ms** : 4 ms pour le handler plus une réserve de 2 ms pour le repli sur cache, ce qui laisse une marge d'ordonnancement sous l'objectif P99 de 10 ms ; modifiable avec `.deadline(10ms)`. À l'expiration, il lit le cache, rejoue une réponse publique avec `X-Bee-Cache: stale` / `Age`, ou renvoie 504 `"request timed out"` + `X-Bee-Deadline: exceeded`. Les méthodes d'écriture ne relèvent pas de ce budget et conservent le comportement existant 30 s/408.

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

Contrat de cache :
- Seules les réponses **GET 200** sont stockées ; `Cache-Control` doit contenir `public` et aucun `private`/`no-store`/`no-cache`, il ne doit y avoir ni `Set-Cookie` ni `Vary`, et `size_hint().exact()` du corps doit être ≤ 64 KiB. HEAD réutilise la clé GET mais ne stocke jamais.
- Les requêtes avec `Authorization` / `Range` / `Cache-Control: no-store` / `no-cache` contournent le cache et renvoient 504 en cas d'expiration.
- Le TTL est le plus petit entre la valeur configurée et le `max-age` de la réponse ; les écritures n'invalident jamais le cache, donc les réponses peuvent être périmées jusqu'à un TTL.
- Un GET dont le délai expire continue dans une **tâche d'arrière-plan bornée** (128 par défaut ; `background_limit(0)` la désactive) pour préchauffer le cache de la requête suivante.
- Le délai borne la réponse, pas le travail côté serveur : le travail SQLite/Postgres/MySQL/Redis n'est pas annulé. Les routes long-poll, SSE et de téléchargement doivent utiliser un Router **sans** `latency`.
- `LatencyStats::snapshot()` rapporte requêtes / timeouts / hits de repli ainsi que les bornes supérieures des buckets P50/P99 et un `max_us` exact.

### Idempotence / rejeu

`Router::idempotency(IdempotencyConfig::new(cache))` est un middleware opt-in pour les requêtes non `GET`/`HEAD` portant un en-tête `Idempotency-Key` ; les requêtes sans cet en-tête passent telles quelles. Les clés sont validées à la frontière : 1 à 128 caractères ASCII alphanumériques ou `-_.` ; les clés invalides renvoient `400` sans exécuter le handler. La clé de cache est un hachage opaque de la méthode, du chemin/query, de `Host`, `Authorization`, `Cookie`, `Accept`, `Content-Type`, de la clé d'idempotence et du corps de la requête.

Le corps de la requête est mis en tampon pour le hachage, jusqu'à `max_request_body` (2 Mio par défaut), puis transmis inchangé au handler ; un corps trop grand ou illisible renvoie `413` avec `x-bee-idempotency: body-too-large` sans exécuter le handler. Les réponses `2xx` terminées dont la taille exacte du corps est ≤ `max_body` (1 Mio par défaut) sont stockées pour `ttl` (24h par défaut) ; les réponses avec `Set-Cookie` ou `Vary` ne sont pas mises en cache, pas plus que celles dont le `Cache-Control` contient une directive `no-store`, `private` ou `no-cache`. Avant stockage, les en-têtes hop-by-hop, `Content-Length`, `Date` et `Age` sont retirés ; le rejeu reconstruit le corps et les en-têtes et ajoute `x-bee-idempotency: replayed`. Le décodage rejette les entrées en cache contenant `Set-Cookie` ou `Vary` et les traite comme un miss. Une requête en double pour une clé en cours dans le même processus renvoie `409` avec `x-bee-idempotency: in-progress` ; une garde RAII libère la clé à la fin, au panic ou au drop. Les get/set du cache sont bornés par `cache_timeout` (2s par défaut ; timeout/erreur de get = miss, timeout/erreur de set = pas de mise en cache). La couche se place à l'intérieur du timeout de 30s du routeur, `latency` reste la plus externe.

Constructeurs de configuration : `.ttl(Duration)` (≥ 1s), `.max_body(usize)`, `.max_request_body(usize)`, `.cache_timeout(Duration)` (> 0).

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

> Limite : la garde anti-doublon est par processus ; les doublons entre processus partageant un cache peuvent entrer en course (utilisez un verrou partagé ou un routage par clé). Seules les réponses `2xx` sans `Set-Cookie`/`Vary` ni directive `no-store`/`private`/`no-cache` dans `Cache-Control` sont mises en cache.

## Détection de sécurité (feature `security`)

Un filtre de détection d'attaques basé sur [security-rust](https://crates.io/crates/security-rust), couvrant 32 types d'attaques dont XSS, injection SQL, injection de commandes et SSRF :

```rust
use bee_rust::prelude::*;

let security = SecurityFilter::new();  // les 32 détecteurs sont tous activés
```

Pour l'activer dans `Cargo.toml` :
```toml
bee_rust = { features = ["security"] }
```

## ORM (bee_orm)

> Avec seulement `bee_rust` : ajoutez `#[bee(crate = "bee_rust::bee_orm")]` au modèle (préféré), ou `use bee_rust::bee_orm;` en tête de module — l'expansion émet des chemins `bee_orm::…`, l'un ou l'autre les fait résoudre ; les autres chemins `bee_orm::` deviennent `bee_rust::bee_orm::` (les exemples ci-dessous supposent une dépendance directe à `bee_orm`).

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
    let pool = Pool::connect("app.db", 8)?;      // sqlite / postgres / mysql partagent la même forme

    // Schéma — migrate::sync génère un DDL non destructif à partir des métadonnées du modèle
    migrate::sync::<User, _>(&pool).await?;
    migrate::sync::<Post, _>(&pool).await?;

    // INSERT — insert() renvoie les lignes affectées
    let user = User { id: 0, name: "alice".into(), age: Some(30), active: true, created_at: 0, deleted: false, cache: vec![] };
    user.insert(&pool).await?;

    // SELECT — filtres chaînés + exécution : all / one / count / exists / sum / avg
    let alice = User::query().filter_eq("user_name", "alice")?.one(&pool).await?.expect("inserted above");
    let adults = User::query().filter_gt("age", 18)?.order_by("id").limit(20).all(&pool).await?;
    let total = User::query().filter_lt("age", 65)?.count(&pool).await?;
    let any = User::query().filter_contains("user_name", "a")?.exists(&pool).await?;
    let avg_age = User::query().avg(&pool, "age").await?;

    // Relations — children pour has_many, belongs_to pour le parent ; sous contrainte FK, supprimez l'enfant avant le parent
    Post { id: 0, user_id: Some(alice.id), title: "hello".into(), deleted: false }.insert(&pool).await?;
    let posts = rel::children::<Post, User, _>(&pool, &alice).await?;
    let author = rel::belongs_to::<User, _>(&pool, alice.id).await?;
    let matching = Post::query().filter_in("title", &[Value::Text("hello".into())])?.all(&pool).await?;

    // UPDATE / DELETE — delete est logique (bascule le drapeau) ; with_deleted() / hard_delete() le contournent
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

    // Transactions — gardez une connexion issue de `get()` ; `CheckedConn` implémente `Db` (les appels sqlite sont synchrones)
    let conn = pool.get()?;
    conn.begin()?;
    conn.execute("INSERT INTO users (user_name, active) VALUES (?, ?)", &[Value::from("carol"), Value::from(true)])?;
    conn.commit()?;

    Ok(())
}
```

> Transactions : `CheckedConn` implémente désormais `bee_orm::Db`, donc les appels `Model` / `QuerySet` s'exécutent sur la connexion transactionnelle extraite : `user.insert(&conn).await?`, `User::query().one(&conn).await?` et `user.create(&conn).await?` s'exécutent tous dans la transaction. Un `CheckedConn` droppé en pleine transaction est annulé : SQLite exécute un `ROLLBACK` synchrone ; PostgreSQL et MySQL lancent un `ROLLBACK` best-effort sur le runtime Tokio courant (sans runtime, MySQL retombe sur le reset du pool au check-out) ; seules les transactions ouvertes par `begin()` sont suivies. Le `CheckedConn` MySQL utilise désormais un mutex asynchrone interne et sérialise les opérations multi-instructions ; les appels `Db` du `CheckedConn` SQLite restent synchrones/bloquants.

> Deux formes d'écriture : `insert()` renvoie les lignes affectées (`u64`) ; `create()` insère et relit la ligne, renvoyant l'instance avec clé primaire `auto` / valeurs par défaut remplies (`NotFound` si la relecture échoue) — utilisez `create()` dès que la clé est nécessaire (voir l'exemple m2m ci-dessous).

> Les migrations sont disponibles : `bee_orm::migrate` (`create_table` / `add_missing_columns` / `sync`) génère le DDL selon le dialecte — création de tables et ajout des colonnes manquantes, jamais de suppression ni de modification. Les lectures de relations couvrent `belongs_to`, has_many (`children*`) et many-to-many (`m2m`). `#[bee(fk = …)]` émet le DDL de clé étrangère : postgres et sqlite (build bundled) font respecter la référence, mysql peut activer les clés étrangères au niveau table via opt-in (ci-dessous).
>
> Index : `#[bee(index)]` / `#[bee(unique)]` émettent `IndexDef` via `Model::indexes()` ; `create_table` / `sync` / `add_missing_columns` créent `{table}_{column}_idx` / `_uniq` (SQLite/Postgres `IF NOT EXISTS`, MySQL `information_schema.statistics`).
>
> Sécurité : `order_by` valide `column [ASC|DESC]` ; `filter_contains` échappe `%`/`_`/`!` (`ESCAPE '!'`) ; l'exécution lie `LIMIT`/`OFFSET` ; SQLite règle `busy_timeout=5s` + WAL ; Postgres renvoie `QueryError` pour types non supportés/décodages ratés.

### Many-to-many (`m2m`)

Déclaré au niveau du struct avec `#[bee(m2m(Target))]` ; la table de jointure est créée par `create_table` / `sync` (synchronisez d'abord le modèle cible, puis le déclarant) :

```rust
use bee_orm::m2m;

#[derive(Model)]
#[bee(table = "users")]
#[bee(m2m(Tag))]                             // table de jointure user_tag, colonnes user_id / tag_id
struct User {
    #[bee(pk, auto)]
    id: i64,
    name: String,
}

migrate::sync::<Tag, _>(&pool).await?;       // le modèle cible d'abord
migrate::sync::<User, _>(&pool).await?;      // le déclarant crée la table de jointure

// create() insère et relit l'instance (clé auto remplie), prête pour les relations
let user = User { id: 0, name: "alice".into() }.create(&pool).await?;
let tag = Tag { id: 0, name: "rust".into() }.create(&pool).await?;

m2m::attach::<User, Tag, _>(&pool, &user, &tag).await?;   // attach en double -> erreur de PK composite
let tags = m2m::related::<User, Tag, _>(&pool, &user).await?;
m2m::detach::<User, Tag, _>(&pool, &user, &tag).await?;   // idempotent : un second appel renvoie 0 ligne
```

> Renommages : `#[bee(m2m(Tag, table = "user_tag", local = "user_id", foreign = "tag_id"))]` ; les tables de jointure ne sont créées que par `create_table` / `sync` — `add_missing_columns` n'y touche jamais.

### Colonnes JSON

Les champs `serde_json::Value` deviennent sqlite `TEXT` / postgres `JSONB` / mysql `JSON` :

```rust
#[derive(Model)]
#[bee(table = "docs")]
struct Doc {
    #[bee(pk, auto)]
    id: i64,
    body: serde_json::Value,           // obligatoire
    extra: Option<serde_json::Value>,  // nullable
}
```

> Sémantique NULL : SQL `NULL` se décode en `None` ; un document JSON `null` stocké en `Some(Json::Null)` — les deux diffèrent.

### Clés étrangères au niveau table sous MySQL (opt-in)

> MySQL 9 et MariaDB 10.11+ appliquent `REFERENCES` au niveau des colonnes ; MySQL 5.7/8.x l'analysent et l'ignorent. Créez d'abord les tables référencées.

```rust
use bee_orm::{MigrateOptions, migrate};

let opts = MigrateOptions { table_level_fk: true };       // mysql uniquement
migrate::sync_with::<User, _>(&pool, opts).await?;
```

> Activée, les tables neuves et les colonnes ajoutées portent une `FOREIGN KEY` au niveau table (nom de contrainte `{table}_{column}_fk`) ; des lignes orphelines préexistantes font échouer `ADD CONSTRAINT` (pas d'omission silencieuse, pas de retrofit des colonnes existantes) ; sous pg / sqlite l'option est sans effet (inline l'applique déjà).

### postgres TLS

```rust
use bee_orm::pool::postgres::Pool;

// connect_tls utilise les racines webpki embarquées ; pour une config rustls maison, connect_tls_with :
let pool = Pool::connect_tls_with(dsn, 8, my_rustls_config)?;
// my_rustls_config: bee_orm::rustls::ClientConfig (réexporté, même version que la crate)
```

### Types date et Decimal

Les champs date et Decimal sont conditionnés par feature : activez `chrono` (`NaiveDate` / `NaiveDateTime` / `DateTime<Utc>`) et `rust_decimal` (`Decimal`) sur `bee_orm` ; via `bee_rust`, les features de transmission sont `orm-chrono` / `orm-rust_decimal`.

```rust
use chrono::NaiveDateTime;
use rust_decimal::Decimal;

#[derive(Model)]
#[bee(table = "events")]
struct Event {
    #[bee(pk, auto)]
    id: i64,
    at: NaiveDateTime,      // NaiveDate -> Date ; DateTime<Utc> -> DateTimeTz
    amount: Decimal,        // -> Decimal (identique sur les trois backends)
}

// écriture : le champ devient la variante Value correspondante ; lecture : la cellule redécode via serde
let at = "2026-10-06T12:00:00".parse::<NaiveDateTime>().expect("valid");
let amount = "1.50".parse::<Decimal>().expect("valid");
Event { id: 0, at, amount }.insert(&pool).await?;
let back = Event::query().all(&pool).await?;   // « 1.50 » revient à une valeur égale
```

> Pris en charge : `NaiveDate` / `NaiveDateTime` / `DateTime<Utc>` / `Decimal`. Hors périmètre — la macro n'émet aucun mapping SQL, passez par `#[bee(sql_type = "…")]` : `NaiveTime` / `DateTime<Local>` / `FixedOffset` / `DateTime` nu, et la précision nanoseconde.
> Stockage : sqlite toujours TEXT (`typeof(col)` vaut `text` ; Decimal aussi — déclarer DECIMAL donnerait l'affinité NUMERIC et avalerait « 1.50 » en REAL 1.5) ; mysql utilise `datetime(6)` / `timestamp(6)` à la microseconde — TIMESTAMP se relit en UTC (RFC3339 avec `Z` ; l'aller-retour strict exige un fuseau de session UTC), DATETIME reste naïf sans suffixe, dispatch par type de colonne ; pg `timestamptz` normalise en UTC.
> Plafond de précision : côté pg, un `numeric` au-delà de 29 chiffres significatifs se relit en `NULL` (le FromSql natif refuse) ; côté mysql tout passe par du texte, l'excès n'échoue qu'au décodage dans votre serde ; pour l'argent, préférez `#[bee(sql_type = Raw("decimal(12,2)"))]`.
> Contrat à la compilation : feature éteinte, un modèle avec un champ date échoue en E0277 (`Value: From<NaiveDate>` non satisfait) — jamais une colonne silencieusement fausse.

### Sharding (bee_orm)

Sharding base/table à clé obligatoire. `#[bee(shard_key)]` marque le champ de routage et le derive génère `Model::shard_key()` ; `ShardedPools::for_model` route une instance directement, tandis que `for_key` prend toujours la valeur. Les requêtes doivent porter la clé de shard. La clé de shard doit être fournie par l'appelant avant le routage : les champs `auto` / `auto_now_add` / `auto_now` sont rejetés par la macro, et `None` / `NULL` compte comme absence de clé (`for_model` renvoie `ShardError`). Le routage utilise un index composite `hash % (db_shards * table_shards)`, donc chaque paire base/table est atteignable ; les requêtes, JOIN et transactions inter-shards ne sont pas pris en charge. Les noms physiques de tables sont validés contre `[A-Za-z_][A-Za-z0-9_]*` avant d'être insérés dans le SQL. `ShardedPools::all_shards()` / `pools()` / `pool(index)` exposent les pools sous-jacents pour l'exploitation et les transactions au sein d'un même shard ; le routage passe toujours par `for_key` / `for_model`. `sync_all` migre chaque pool × shard de table en série ; `sync_all_parallel` exécute ces cibles en parallèle (le DDL déjà appliqué n'est pas annulé). Une mauvaise utilisation du sharding renvoie `OrmError::ShardError`, et `OrmError` est `#[non_exhaustive]`.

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

### État du pool et requêtes lentes

Les trois backends renvoient `PoolStatus { max_size, size, available }` ; mysql n'expose aucune statistique, donc les deux derniers valent `None`. `TimedDb` enveloppe n'importe quel `Db` et rappelle lorsqu'un appel `query` / `execute` ou une lecture `insert_returning` / `insert_returning_auto` atteint au moins le seuil ; la valeur lue est transmise telle quelle et seule sa durée est mesurée.

```rust
use std::time::Duration;
use bee_orm::{Db, TimedDb};

let db = TimedDb::new(pool, Duration::from_millis(200), |sql, elapsed| {
    eprintln!("slow ({elapsed:?}): {sql}");
});
let rows = db.query("SELECT ...", &[]).await?;
```

## Gestion de configuration (bee_config)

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

> Le chargement INI lit `[default]` et applique la section choisie par `BEE_RUNMODE` ou `runmode` dans `[default]` (`[dev]` / `[prod]`) ; `#[config(crate = "…")]` résout le derive via un ré-export.

## Moteurs de stockage

**KV/Cache :**
```rust
let kv = RedisStore::new("redis://localhost:6379").await?;
kv.set("key", "value").await?;
kv.expire("key", 60).await?;
let val = kv.get("key").await?;

// verrou distribué à attente bornée ; la variante watchdog renouvelle le TTL
let lock = kv.lock();
if let Some(guard) = lock.acquire("job", Duration::from_secs(10), Duration::from_secs(2)).await? {
    // ... work ...
    guard.release().await?;
}

// TLS / ACL : identifiants et schéma dans l'URL (feature `redis-tls`)
let kv = RedisStore::new("rediss://user:pass@redis.example:6380").await?;

// Sentinel / Cluster (features `redis-sentinel` / `redis-cluster`)
use bee_kv::{RedisSentinelStore, RedisClusterStore};
let kv = RedisSentinelStore::new("mymaster", &["redis://127.0.0.1:26379"], 16).await?;
let kv = RedisClusterStore::new(&["redis://127.0.0.1:7000"], 16).await?;

// backend memcached (feature `memcached`)
let kv = MemcacheStore::new("127.0.0.1:11211")?;
```

> `RedisStore` détient un pool `deadpool-redis` : une connexion tuée est remplacée au checkout suivant (PING de recyclage) ; chaque commande est limitée à 30 secondes, et un pool épuisé attend jusqu'à 30 secondes avant d'échouer. `bee_kv::RedisLock` fournit l'acquisition `SET NX PX` et la libération Lua compare-and-delete ; `acquire(key, ttl, wait)` réessaie au plus toutes les 50 ms jusqu'à l'expiration de l'attente bornée, et `try_lock_with_watchdog` renouvelle le TTL toutes les TTL/3 en arrière-plan. `RedisOptions` règle la taille du pool et le timeout de réponse, et `status()` / `RedisPoolStatus` lisent l'instantané du pool. `redis-tls` active `rediss://` avec des identifiants ACL dans l'URL (`redis://user:pass@host`).
>
> Sentinel / Cluster : `redis-sentinel` fournit `RedisSentinelStore` / `RedisSentinelCache` ; `redis-cluster` fournit `RedisClusterStore` / `RedisClusterCache`. La première URL Sentinel fournit aussi les identifiants ACL, la base de données, le protocole et TLS de la connexion au master ; les connexions du pool sont recyclées par PING sans vérification du rôle, donc après un failover un ancien master encore joignable peut continuer à servir. `mget` / `mset` en Cluster sont des commandes séquentielles à clé unique (pour éviter `CROSSSLOT`), et les commandes cluster ne sont pas bornées par `response_timeout`.
>
> memcached : `incr` crée d'abord le compteur (0 s'il est absent) puis applique le delta ; les compteurs sont non signés, donc décrémenter reste à 0 (Redis passe en négatif) ; `expire(≤0)` supprime la clé.

**Backends de cache (bee_cache) :**
```rust
use bee_cache::{Cache, RedisCache};

let cache = RedisCache::new("redis://localhost:6379").await?;  // feature `redis`
cache.set("k", b"v".to_vec(), Some(60)).await?;
let v = cache.get("k").await?;
```

> `MemcacheCache` (feature `memcache`) expose la même interface ; le TTL `Some(0)` passe par `DEL` côté Redis (`SET … EX 0` est refusé) et vaut aussi suppression côté memcached (là, 0 signifie ne jamais expirer) ; `incr` sur une valeur non numérique est une erreur de sérialisation.

### ProtectedCache / protections de cache

`bee_cache::ProtectedCache` enveloppe tout `Cache` avec une protection cache-aside : `ProtectedCache::new(cache)`, `.negative_ttl(Duration)` vaut 30s par défaut (> 0), `.ttl_jitter(f64)` vaut 0.10 par défaut (0.0–1.0).

`get_or_load(key, ttl, loader)` attend un loader renvoyant `Future<Output = Result<Option<Vec<u8>>, CacheError>>`. Un singleflight par clé dans le processus (anti-breakdown) fait tourner un seul loader pour les appelants concurrents d'une même clé ; `Ok(None)` enregistre un marqueur négatif pour `negative_ttl` (anti-penetration) ; les TTL positifs et négatifs reçoivent un jitter ± (anti-avalanche) ; les erreurs de cache dégradent vers le loader (les erreurs de get = miss, les erreurs de set/delete sont ignorées). L'annulation du leader réveille les attendeurs et libère le slot en vol ; `Err` n'est pas mis en cache et se propage au leader et aux attendeurs.

Les écritures de cache et `invalidate(key)` sont sérialisées par clé (verrous asynchrones striés) ; `invalidate(key)` supprime la valeur et le marqueur négatif (ignore `NotFound`, propage les autres erreurs) et met hors service le singleflight en cours pour la clé, de sorte que les attendeurs réessaient et que les appelants arrivés après l'invalidation chargent à nouveau. Un store concurrent ne peut pas réécrire de données périmées, et les autres clés ne sont pas affectées.

Espaces de noms réservés : `bee:protect:val:<key>` / `bee:protect:neg:<key>` (les utilisateurs bruts du cache, les sessions et latency ne sont pas affectés).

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

> Limite : le singleflight et l'état de sérialisation par clé sont par processus ; entre instances, utilisez `RedisLock` ou un routage collant.

**Moteur de recherche (implémenté, opt-in) :**
```rust
use bee_search::SearchEngine;
use bee_search::elasticsearch::Elasticsearch;   // nécessite la feature `elasticsearch`
let engine = Elasticsearch::new("http://localhost:9200");   // constructeur synchrone (sans `?`)
let result = engine.search("my_index", serde_json::json!({"query": {"match_all": {}}})).await?;
let page = engine.search_scroll("my_index", serde_json::json!({"query": {"match_all": {}}}), "5m").await?;
if let Some(scroll_id) = page.scroll_id {
    let next = engine.scroll(scroll_id).await?;
}
```

> Les autres drivers fonctionnent de la même façon et sont opt-in eux aussi : `opensearch`, `clickhouse` (features de même nom). `search_scroll` / `scroll` sont pris en charge par Elasticsearch et OpenSearch ; ClickHouse n'a pas de curseur scroll.

**Base de données graphe (implémentée, opt-in) :**
```rust
use bee_graph::{GraphDB, Vertex};
use bee_graph::neo4j::Neo4j;   // nécessite la feature `neo4j`
let db = Neo4j::new("http://localhost:7474")
    .with_basic_auth("neo4j", "password");   // constructeur synchrone (sans `?`)
let v = db.add_vertex(Vertex {
    id: "p1".into(),
    label: "Person".into(),
    properties: [("name".to_string(), serde_json::json!("Alice"))].into_iter().collect(),
}).await?;
```

> Les autres drivers fonctionnent de la même façon et sont opt-in eux aussi : `nebulagraph`, `arangodb` (features de même nom). Neo4j et ArangoDB prennent en charge `.with_basic_auth(user, pass)` pour les serveurs authentifiés.

**Séries temporelles (implémentées, opt-in) :**
```rust
use bee_tsdb::{Point, TimeSeriesDB};
use bee_tsdb::influxdb::InfluxDB;   // nécessite la feature `influxdb`
let tsdb = InfluxDB::new("http://localhost:8086")
    .with_token("my-api-token");   // constructeur synchrone (sans `?`)
tsdb.write_point(Point {
    measurement: "cpu".into(),
    tags: [("host".to_string(), "srv1".to_string())].into_iter().collect(),
    fields: [("value".to_string(), serde_json::json!(0.85))].into_iter().collect(),
    timestamp: chrono::Utc::now(),
}).await?;
```

> Les autres drivers fonctionnent de la même façon et sont opt-in eux aussi : `iotdb`, `questdb` (features de même nom). `InfluxDB` envoie le jeton API v2 via `.with_token(token)` ; QuestDB `write_batch` exige un même measurement/ensemble de colonnes par lot (`WriteError` sinon).

## Session

```rust
let cache = Arc::new(MemoryCache::new());
let mut session = Session::new(cache, Duration::from_secs(3600));
session.set("user_id", &"123")?;
let uid: String = session.get("user_id")?.unwrap();
```

> Le backend est n'importe quel cache implémentant `bee_cache::Cache` : `MemoryCache` / `RedisCache` / `MemcacheCache`.

## Journalisation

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

## Outil CLI

```bash
# Crée un projet (génère un scaffolding exécutable : Cargo.toml + src/main.rs)
bee-rust new my-app

# Génération de code
bee-rust generate controller user
bee-rust generate model user --fields "name:string,age:int"

# Exécution de développement (--watch surveille src/ et redémarre automatiquement)
bee-rust run
bee-rust run --watch

# Empaquetage et déploiement (cargo build --release + copie dans dist/)
bee-rust pack

# Migration de base de données (génère le point d'entrée dans votre crate puis l'exécute)
bee-rust migrate init    # crée src/bin/bee_migrate.rs (refuse d'écraser un fichier existant)
bee-rust migrate run     # cargo run --bin bee_migrate
```

> Note : le paramètre `pack --target` est une interface réservée ; le processus d'empaquetage actuel ne distingue pas les plateformes cibles.
