<!-- Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz -->
# Beerust API Reference

[简体中文](api.md) · [English](api.en.md) · [한국어](api.ko.md) · [Русский](api.ru.md) · [Deutsch](api.de.md) · [Français](api.fr.md) · [Español](api.es.md) · [Português](api.pt.md) · [हिन्दी](api.hi.md) · [العربية](api.ar.md) · [বাংলা](api.bn.md) · [Bahasa Indonesia](api.id.md) · [日本語](api.ja.md)

Back to [README](README.en.md).

This document is the API reference for the Beerust framework: usage, code examples, and interface descriptions for each module.

## Web Core (bee_router)

### Defining a Controller

```rust
use async_trait::async_trait;  // Cargo.toml: async-trait = "0.1"
use bee_rust::bee_router::context::RouterError;
use bee_rust::prelude::*;

// Define a controller
struct UserController;

#[async_trait]
impl Controller for UserController {
    async fn handle(&self, ctx: &mut Context) -> Result<(), RouterError> {
        ctx.json(&serde_json::json!({"users": []}))
    }
}
```

### Mounting a Controller

Give the router its pipeline resources with `Router::context(ContextConfig::new(cache, templates))`, then mount the controller with `ns.controller(path, ctrl)` (every HTTP method). Each request runs the full `dispatch` pipeline: session restore → filter `before` → `prepare` → `handle` → filter `after` → `finish` → session persist and `Set-Cookie`:

```rust
use std::sync::Arc;
use std::time::Duration;
use bee_cache::MemoryCache;
use bee_template::TemplateEngine;

let cache: Arc<dyn Cache> = Arc::new(MemoryCache::new());
let templates = Arc::new(TemplateEngine::new(std::path::Path::new("templates"))?);
let config = ContextConfig::new(cache, templates)
    .ttl(Duration::from_secs(3600))
    .filter(SecurityFilter::new())          // optional: run in registration order
    .cookie_options(CookieOptions {          // optional: Secure on HTTPS
        path: "/".into(),
        same_site: SameSite::Lax,
        secure: true,
    });
let app = Router::new()
    .context(config)
    .ns("/api/v1", |ns| ns.controller("/users", UserController))
    .build();
```

### Route Registration

```rust
// handlers are axum handlers — plain async fns when stateless
async fn list_users() -> &'static str { "[]" }
async fn create_user() -> &'static str { "created" }

// Route registration
let router = Router::new()
    .ns("/api/v1", |ns| {
        ns.get("/users", list_users)
          .post("/users", create_user);
    });
```

> Path syntax is axum 0.8's: dynamic segments are written `{name}` (e.g. `/users/{id}`); `:name` panics at build time (verified). The `ns` prefix is concatenated literally with the in-group path: `ns("/api/v1", …)` + `/users` → `/api/v1/users`; an empty prefix (`ns("", …)`) is legal — the in-group path is then the full path.

### Handlers with state

Handlers are axum handlers: shared state is injected through `State` and wired with `Router::with_state` (`axum` must be a direct dependency — the Cargo.toml the CLI scaffold writes already has it). Stateless routes use `build()`; as soon as a handler takes `State`, it needs `with_state` before `axum::serve`. The typical `Pool + Cache` shape:

```rust
use std::sync::Arc;
use axum::extract::State;
use bee_rust::bee_cache::MemoryCache;
use bee_rust::bee_orm::pool::sqlite::Pool;
use bee_rust::prelude::*;

#[derive(Model)]
#[bee(crate = "bee_rust::bee_orm", table = "users")]  // bee_rust-only spelling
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
    let users = User::query().all(&state.pool).await.map_err(|e| e.to_string())?;  // one query
    Ok(format!("{} users", users.len()))
}

let app = Router::new()
    .ns("/api/v1", |ns| ns.get("/users", list_users))
    .with_state(AppState { pool, cache: Arc::new(MemoryCache::new()) });
```

### Context API

**Context provides:**
- `ctx.json()` / `ctx.text()` / `ctx.html()` — response output
- `ctx.redirect()` — redirection
- `ctx.abort()` — request interruption
- `ctx.session` / `ctx.session_mut()` — session access
- `ctx.set_header()` — set a response header (name and value are validated)

### Latency budget and cache fallback

`Router::latency` is an opt-in GET/HEAD latency budget. The default total is **6 ms**: 4 ms for the handler plus a 2 ms cache-fallback reserve, leaving scheduling headroom under the 10 ms P99 target; override with `.deadline(10ms)`. On expiry it reads the cache, replays a public response with `X-Bee-Cache: stale` / `Age`, or returns 504 `"request timed out"` + `X-Bee-Deadline: exceeded`. Write methods are not under this budget and keep the existing 30 s/408 behavior.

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

Cache contract:
- Only **GET 200** responses are stored; `Cache-Control` must contain `public` and no `private`/`no-store`/`no-cache`, there must be no `Set-Cookie` or `Vary`, and the body's `size_hint().exact()` must be ≤ 64 KiB. HEAD reuses the GET key but never stores.
- Requests with `Authorization` / `Range` / `Cache-Control: no-store` / `no-cache` bypass the cache and return 504 on timeout.
- TTL is the smaller of the configured value and the response `max-age`; writes never invalidate the cache, so responses can be stale for up to one TTL.
- A timed-out GET continues in a **bounded background task** (128 by default; `background_limit(0)` disables it) to warm the cache for the next request.
- The deadline bounds the response, not server-side work: SQLite/Postgres/MySQL/Redis work is not cancelled. Long-poll, SSE, and download routes should use a Router **without** `latency`.
- `LatencyStats::snapshot()` reports requests / timeouts / fallback hits plus P50/P99 bucket upper bounds and an exact `max_us`.

### Idempotency / replay

`Router::idempotency(IdempotencyConfig::new(cache))` is opt-in middleware for non-`GET`/`HEAD` requests that carry an `Idempotency-Key` header; requests without the header pass through. Keys are validated at the boundary: 1–128 ASCII alphanumerics or `-_.`; invalid keys return `400` without running the handler. The cache key is an opaque hash of method, path/query, `Host`, `Authorization`, `Cookie`, `Accept`, `Content-Type`, the idempotency key, and the request body.

The request body is buffered for hashing up to `max_request_body` (default 2 MiB) and handed unchanged to the handler; oversized or unreadable bodies return `413` with `x-bee-idempotency: body-too-large` without running the handler. Completed `2xx` responses with an exact-size body ≤ `max_body` (default 1 MiB) are stored for `ttl` (default 24h); responses with `Set-Cookie` or `Vary` are not cached, and responses whose `Cache-Control` contains a `no-store`, `private`, or `no-cache` directive are not cached either. Before storing, hop-by-hop headers, `Content-Length`, `Date`, and `Age` are stripped; replay rebuilds the body and headers and adds `x-bee-idempotency: replayed`. Decoding rejects cached entries containing `Set-Cookie` or `Vary` and treats them as a miss. A duplicate request for an in-flight key in the same process returns `409` with `x-bee-idempotency: in-progress`; an RAII guard releases the key on completion, panic, or drop. Cache get/set calls are bounded by `cache_timeout` (default 2s; a get timeout/error is a miss, a set timeout/error skips caching). The layer sits inside the router's 30s timeout, while `latency` remains outermost.

Config builders: `.ttl(Duration)` (≥ 1s), `.max_body(usize)`, `.max_request_body(usize)`, `.cache_timeout(Duration)` (> 0).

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

> Limitation: the duplicate in-flight guard is per-process; cross-process duplicates sharing a cache can race (use a shared lock or route by key). Only `2xx` responses without `Set-Cookie`/`Vary` or a `Cache-Control` `no-store`/`private`/`no-cache` directive are cached.

## Security Detection (`security` feature)

Attack detection powered by [security-rust](https://crates.io/crates/security-rust), covering XSS, SQL injection, command injection, SSRF, and 23 other attack types via 32 detectors:

```rust
use bee_rust::prelude::*;

let security = SecurityFilter::new();  // all 32 detectors enabled
```

Enable in `Cargo.toml`:
```toml
bee_rust = { features = ["security"] }
```

## ORM (bee_orm)

> With only `bee_rust`: add `#[bee(crate = "bee_rust::bee_orm")]` to the model (preferred), or `use bee_rust::bee_orm;` at the top of the module — the expansion emits `bee_orm::…` paths, and either one makes them resolve; other `bee_orm::` paths become `bee_rust::bee_orm::` (the examples below are written for a direct `bee_orm` dependency).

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
    let pool = Pool::connect("app.db", 8)?;      // sqlite / postgres / mysql share this shape

    // Schema — migrate::sync renders non-destructive DDL from the model metadata
    migrate::sync::<User, _>(&pool).await?;
    migrate::sync::<Post, _>(&pool).await?;

    // INSERT — insert() returns affected rows
    let user = User { id: 0, name: "alice".into(), age: Some(30), active: true, created_at: 0, deleted: false, cache: vec![] };
    user.insert(&pool).await?;

    // SELECT — chained filters plus execution: all / one / count / exists / sum / avg
    let alice = User::query().filter_eq("user_name", "alice")?.one(&pool).await?.expect("inserted above");
    let adults = User::query().filter_gt("age", 18)?.order_by("id").limit(20).all(&pool).await?;
    let total = User::query().filter_lt("age", 65)?.count(&pool).await?;
    let any = User::query().filter_contains("user_name", "a")?.exists(&pool).await?;
    let avg_age = User::query().avg(&pool, "age").await?;

    // Relations — children for has_many, belongs_to for the parent; under FK enforcement delete the child before the parent
    Post { id: 0, user_id: Some(alice.id), title: "hello".into(), deleted: false }.insert(&pool).await?;
    let posts = rel::children::<Post, User, _>(&pool, &alice).await?;
    let author = rel::belongs_to::<User, _>(&pool, alice.id).await?;
    let matching = Post::query().filter_in("title", &[Value::Text("hello".into())])?.all(&pool).await?;

    // UPDATE / DELETE — delete soft-deletes (flips the flag); with_deleted() / hard_delete() go around it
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

    // Transactions — hold a connection from `get()`; `CheckedConn` implements `Db` (sqlite calls are synchronous)
    let conn = pool.get()?;
    conn.begin()?;
    conn.execute("INSERT INTO users (user_name, active) VALUES (?, ?)", &[Value::from("carol"), Value::from(true)])?;
    conn.commit()?;

    Ok(())
}
```

> Transactions: `CheckedConn` now implements `bee_orm::Db`, so `Model` / `QuerySet` calls run on the checked-out transaction connection: `user.insert(&conn).await?`, `User::query().one(&conn).await?`, and `user.create(&conn).await?` all execute inside the transaction. Dropping a `CheckedConn` mid-transaction rolls back: SQLite runs a synchronous `ROLLBACK`; PostgreSQL and MySQL spawn a best-effort `ROLLBACK` on the current Tokio runtime (without a runtime, MySQL falls back to the pool's check-out reset); only transactions started with `begin()` are tracked. MySQL `CheckedConn` now uses an interior async mutex and serializes multi-statement operations; SQLite `CheckedConn` `Db` calls remain synchronous/blocking.

> Two write forms: `insert()` returns affected rows (`u64`); `create()` inserts and reads the row back, returning the instance with the `auto` primary key / defaults filled in (`NotFound` when the row cannot be read back) — reach for `create()` whenever the primary key is needed (see the m2m example below).

> Migrations are available: `bee_orm::migrate` (`create_table` / `add_missing_columns` / `sync`) renders dialect-aware DDL, creating tables and adding missing columns — never dropping or altering. Relation reads cover `belongs_to`, has_many (`children*`), and many-to-many (`m2m`). `#[bee(fk = …)]` emits FK DDL: postgres and sqlite (bundled build) enforce the reference, mysql can opt into table-level foreign keys (below).
>
> Indexes and unique constraints: `#[bee(index)]` / `#[bee(unique)]` on a field emit `IndexDef` metadata via `Model::indexes()`; `create_table` / `sync` / `add_missing_columns` create `{table}_{column}_idx` / `_uniq` indexes (SQLite/Postgres `IF NOT EXISTS`, MySQL via `information_schema.statistics`; columns added later are indexed by the same run).
>
> Query and read safety: `order_by` accepts only `column [ASC|DESC]` items (invalid clauses return `InvalidField` at execution); `filter_contains` escapes `%`, `_`, and `!` with `ESCAPE '!'`; execution SQL binds `LIMIT` / `OFFSET` as parameters (`to_sql()` keeps literals for debugging). SQLite file pools set a 5 s `busy_timeout` and WAL on every connection; Postgres returns `QueryError` for unsupported column types (arrays, `uuid`, …) and failed decodes instead of silently reading `NULL`.

### Many-to-many (`m2m`)

Declared at the struct level with `#[bee(m2m(Target))]`; the join table is created by `create_table` / `sync` (sync the target model first, then the declaring model):

```rust
use bee_orm::m2m;

#[derive(Model)]
#[bee(table = "users")]
#[bee(m2m(Tag))]                             // join table user_tag, columns user_id / tag_id
struct User {
    #[bee(pk, auto)]
    id: i64,
    name: String,
}

migrate::sync::<Tag, _>(&pool).await?;       // target model first
migrate::sync::<User, _>(&pool).await?;      // declaring model creates the join table

// create() inserts and reads the instance back (auto pk filled in), ready for relations
let user = User { id: 0, name: "alice".into() }.create(&pool).await?;
let tag = Tag { id: 0, name: "rust".into() }.create(&pool).await?;

m2m::attach::<User, Tag, _>(&pool, &user, &tag).await?;   // duplicate attach -> composite-PK error
let tags = m2m::related::<User, Tag, _>(&pool, &user).await?;
m2m::detach::<User, Tag, _>(&pool, &user, &tag).await?;   // idempotent: a second call returns 0 rows
```

> Name overrides: `#[bee(m2m(Tag, table = "user_tag", local = "user_id", foreign = "tag_id"))]`; join tables ride `create_table` / `sync` only — `add_missing_columns` never touches them.

### JSON columns

`serde_json::Value` fields map to sqlite `TEXT` / postgres `JSONB` / mysql `JSON`:

```rust
#[derive(Model)]
#[bee(table = "docs")]
struct Doc {
    #[bee(pk, auto)]
    id: i64,
    body: serde_json::Value,           // required
    extra: Option<serde_json::Value>,  // nullable
}
```

> NULL semantics: SQL `NULL` decodes to `None`; a stored JSON `null` document decodes to `Some(Json::Null)` — the two are different.

### MySQL table-level foreign keys (opt-in)

> MySQL 9 and MariaDB 10.11+ enforce column-level `REFERENCES`; MySQL 5.7/8.x parse and ignore it. Create referenced tables first.

```rust
use bee_orm::{MigrateOptions, migrate};

let opts = MigrateOptions { table_level_fk: true };       // mysql only
migrate::sync_with::<User, _>(&pool, opts).await?;
```

> With it on, fresh tables and newly added columns carry table-level `FOREIGN KEY` (constraint name `{table}_{column}_fk`); pre-existing orphan rows make `ADD CONSTRAINT` fail (no silent skip, and no retrofit of existing columns); on pg / sqlite the option is a no-op (inline already enforces).

### postgres TLS

```rust
use bee_orm::pool::postgres::Pool;

// connect_tls uses the bundled webpki roots; for a custom rustls config use connect_tls_with:
let pool = Pool::connect_tls_with(dsn, 8, my_rustls_config)?;
// my_rustls_config: bee_orm::rustls::ClientConfig (re-export, same version as the crate)
```

### Date and Decimal types

Date and Decimal fields are feature-gated: enable `chrono` (`NaiveDate` / `NaiveDateTime` / `DateTime<Utc>`) and `rust_decimal` (`Decimal`) on `bee_orm`; through `bee_rust` the forwarding features are `orm-chrono` / `orm-rust_decimal`.

```rust
use chrono::NaiveDateTime;
use rust_decimal::Decimal;

#[derive(Model)]
#[bee(table = "events")]
struct Event {
    #[bee(pk, auto)]
    id: i64,
    at: NaiveDateTime,      // NaiveDate -> Date; DateTime<Utc> -> DateTimeTz
    amount: Decimal,        // -> Decimal (same on all three backends)
}

// write: the field turns into the matching Value variant; read: the cell decodes back via serde
let at = "2026-10-06T12:00:00".parse::<NaiveDateTime>().expect("valid");
let amount = "1.50".parse::<Decimal>().expect("valid");
Event { id: 0, at, amount }.insert(&pool).await?;
let back = Event::query().all(&pool).await?;   // "1.50" round-trips to an equal value
```

> Supported: `NaiveDate` / `NaiveDateTime` / `DateTime<Utc>` / `Decimal`. Out of scope — the macro emits no SQL mapping, use the `#[bee(sql_type = "…")]` escape hatch: `NaiveTime` / `DateTime<Local>` / `FixedOffset` / bare `DateTime`, and nanosecond precision.
> Storage: sqlite is always TEXT (`typeof(col)` is `text`; Decimal too — a DECIMAL declaration gains NUMERIC affinity and swallows "1.50" into REAL 1.5); mysql uses `datetime(6)` / `timestamp(6)` with microseconds — TIMESTAMP reads back as UTC (RFC3339 with `Z`; a strict round trip requires the session time zone to be UTC), DATETIME stays naive without a suffix, dispatched by column type; pg `timestamptz` normalises to UTC.
> Precision ceiling: pg `numeric` above 29 significant digits reads back as `NULL` (the native FromSql rejects it); mysql goes through text, so excess precision errors only at decode time in your serde; for money prefer `#[bee(sql_type = Raw("decimal(12,2)"))]`.
> Compile-time contract: with the feature off, a model carrying a date field fails with E0277 (`Value: From<NaiveDate>` not satisfied) — never a silently wrong column.

### Sharding (bee_orm)

Key-required database/table sharding. `#[bee(shard_key)]` marks the routing field and the derive generates `Model::shard_key()`; `ShardedPools::for_model` routes an instance directly, while `for_key` still takes the value. The shard key must be caller-supplied before routing: `auto` / `auto_now_add` / `auto_now` fields are rejected by the macro, and `None` / `NULL` counts as no key (`for_model` returns `ShardError`). Queries must carry the shard key. Routing uses one composite index `hash % (db_shards * table_shards)`, so every database/table pair is reachable; cross-shard queries, joins, and transactions are not supported. Physical table names are validated against `[A-Za-z_][A-Za-z0-9_]*` before they are spliced into SQL. `ShardedPools::all_shards()` / `pools()` / `pool(index)` expose the underlying pools for operations and same-shard transactions; routing still requires `for_key` / `for_model`. `sync_all` migrates every pool × table shard serially; `sync_all_parallel` runs those targets concurrently (DDL already applied is not rolled back). Sharding misuse returns `OrmError::ShardError`, and `OrmError` is `#[non_exhaustive]`.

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

### Pool status and slow queries

All three backends return `PoolStatus { max_size, size, available }`; mysql exposes no statistics, so the last two are `None`. `TimedDb` wraps any `Db` and calls back when `query` / `execute` or an `insert_returning` / `insert_returning_auto` read-back takes at least the threshold; the read-back value is forwarded untouched and only measured.

```rust
use std::time::Duration;
use bee_orm::{Db, TimedDb};

let db = TimedDb::new(pool, Duration::from_millis(200), |sql, elapsed| {
    eprintln!("slow ({elapsed:?}): {sql}");
});
let rows = db.query("SELECT ...", &[]).await?;
```

## Config (bee_config)

```rust
use bee_config::{Config, ConfigSource};

#[derive(serde::Deserialize, Config)]
#[config(crate = "bee_rust::bee_config")]  // with bee_rust only; omit if bee_config is a direct dependency
struct AppConfig {
    app_name: String,
    http_port: u16,
    run_mode: String,
}

let cfg = AppConfig::load("conf/app.conf")?;
```

> INI loading: reads the `[default]` section (or top-level keys with no section header). `BEE_RUNMODE` (or the `runmode` key in `[default]`) selects a `[dev]` / `[prod]` section whose keys override `[default]`. `reload()` / `watch()` handle hot-reload.

## Storage Engines

**KV/Cache:**
```rust
let kv = RedisStore::new("redis://localhost:6379").await?;
kv.set("key", "value").await?;
kv.expire("key", 60).await?;
let val = kv.get("key").await?;

// bounded-wait distributed lock; the watchdog variant renews the TTL
let lock = kv.lock();
if let Some(guard) = lock.acquire("job", Duration::from_secs(10), Duration::from_secs(2)).await? {
    // ... work ...
    guard.release().await?;
}

// TLS / ACL: credentials and scheme live in the URL (feature `redis-tls`)
let kv = RedisStore::new("rediss://user:pass@redis.example:6380").await?;

// Sentinel / Cluster (features `redis-sentinel` / `redis-cluster`)
use bee_kv::{RedisSentinelStore, RedisClusterStore};
let kv = RedisSentinelStore::new("mymaster", &["redis://127.0.0.1:26379"], 16).await?;
let kv = RedisClusterStore::new(&["redis://127.0.0.1:7000"], 16).await?;

// memcached backend (feature `memcached`)
let kv = MemcacheStore::new("127.0.0.1:11211")?;
```

> `RedisStore` holds a `deadpool-redis` pool: a killed connection is replaced on the next checkout (recycle PING); every command is bounded at 30 seconds, and an exhausted pool waits up to 30 seconds before failing. `bee_kv::RedisLock` provides `SET NX PX` acquisition and Lua compare-and-delete release; `acquire(key, ttl, wait)` retries at most every 50ms until the bounded wait expires, and `try_lock_with_watchdog` renews the TTL every TTL/3 in the background. `RedisOptions` sets the pool size and response timeout, and `status()` / `RedisPoolStatus` read the pool snapshot. `redis-tls` enables `rediss://` with ACL credentials in the URL (`redis://user:pass@host`).
>
> Sentinel / Cluster: `redis-sentinel` provides `RedisSentinelStore` / `RedisSentinelCache`; `redis-cluster` provides `RedisClusterStore` / `RedisClusterCache`. The first Sentinel URL also supplies the master connection's ACL credentials, database, protocol, and TLS; pooled connections are PING-recycled without a role check, so after a failover a still-reachable old master may keep serving. Cluster `mget` / `mset` are sequential single-key commands (avoiding `CROSSSLOT`), and cluster commands are not bounded by `response_timeout`.
>
> memcached: `incr` creates the counter first (0 when absent) and then applies the delta; counters are unsigned, so decrementing floors at 0 (Redis goes negative); `expire(≤0)` deletes the key.

**Cache backends (bee_cache):**
```rust
use bee_cache::{Cache, RedisCache};

let cache = RedisCache::new("redis://localhost:6379").await?;  // feature `redis`
cache.set("k", b"v".to_vec(), Some(60)).await?;
let v = cache.get("k").await?;
```

> `MemcacheCache` (feature `memcache`) has the same interface; TTL `Some(0)` goes through `DEL` on the Redis backend (`SET … EX 0` is rejected), and is treated as a delete on memcached too (there 0 means never expire); `incr` on a non-numeric value is a serialization error.

### ProtectedCache / cache protections

`bee_cache::ProtectedCache` wraps any `Cache` with cache-aside protection: `ProtectedCache::new(cache)`, `.negative_ttl(Duration)` defaults to 30s (> 0), and `.ttl_jitter(f64)` defaults to 0.10 (0.0–1.0).

`get_or_load(key, ttl, loader)` takes a loader returning `Future<Output = Result<Option<Vec<u8>>, CacheError>>`. A per-key in-process singleflight (cache breakdown) runs one loader for concurrent callers of the same key; `Ok(None)` stores a negative marker for `negative_ttl` (cache penetration); positive and negative TTLs get ± jitter (cache avalanche); cache errors degrade to the loader (get errors are misses, set/delete errors are ignored). Cancelling the leader wakes waiters and clears the in-flight slot; `Err` is not cached and propagates to leader and waiters.

Cache stores and `invalidate(key)` are serialized per key (striped async locks); `invalidate(key)` deletes the value and negative marker (ignoring `NotFound`, propagating other errors) and retires the in-flight singleflight for the key, so waiters retry and callers arriving after invalidation start a fresh load. A racing store cannot write stale data back, and unrelated keys are not suppressed.

Reserved entry key namespaces: `bee:protect:val:<key>` / `bee:protect:neg:<key>` (raw cache users, sessions, and latency are unaffected).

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

> Limitation: singleflight and per-key serialization state are per-process; across instances use `RedisLock` or sticky routing.

**Search Engine (implemented, opt-in):**
```rust
use bee_search::SearchEngine;
use bee_search::elasticsearch::Elasticsearch;   // requires feature `elasticsearch`
let engine = Elasticsearch::new("http://localhost:9200");   // sync constructor (no `?`)
let result = engine.search("my_index", serde_json::json!({"query": {"match_all": {}}})).await?;

// Scroll paging: returns a result carrying scroll_id, then advance with scroll()
let page = engine.search_scroll("my_index", serde_json::json!({"query": {"match_all": {}}}), "5m").await?;
if let Some(scroll_id) = page.scroll_id {
    let next = engine.scroll(scroll_id).await?;
}
```

> The other drivers work the same way and are opt-in, too: `opensearch`, `clickhouse` (features of the same name). `search_scroll` / `scroll` are supported by Elasticsearch and OpenSearch; ClickHouse has no scroll cursor.

**Graph Database (implemented, opt-in):**
```rust
use bee_graph::{GraphDB, Vertex};
use bee_graph::neo4j::Neo4j;   // requires feature `neo4j`
let db = Neo4j::new("http://localhost:7474")   // sync constructor (no `?`)
    .with_basic_auth("neo4j", "password");      // for authenticated servers; ArangoDB has the same method
let v = db.add_vertex(Vertex {
    id: "p1".into(),
    label: "Person".into(),
    properties: [("name".to_string(), serde_json::json!("Alice"))].into_iter().collect(),
}).await?;
```

> The other drivers work the same way and are opt-in, too: `nebulagraph`, `arangodb` (features of the same name).

**Time Series Database (implemented, opt-in):**
```rust
use bee_tsdb::{Point, TimeSeriesDB};
use bee_tsdb::influxdb::InfluxDB;   // requires feature `influxdb`
let tsdb = InfluxDB::new("http://localhost:8086")   // sync constructor (no `?`)
    .with_token("my-api-token");                    // InfluxDB v2 API token
tsdb.write_point(Point {
    measurement: "cpu".into(),
    tags: [("host".to_string(), "srv1".to_string())].into_iter().collect(),
    fields: [("value".to_string(), serde_json::json!(0.85))].into_iter().collect(),
    timestamp: chrono::Utc::now(),
}).await?;
```

> The other drivers work the same way and are opt-in, too: `iotdb`, `questdb` (features of the same name). QuestDB `write_batch` requires one measurement and column set per batch and returns `WriteError` otherwise.

## Session

```rust
let cache = Arc::new(MemoryCache::new());
let mut session = Session::new(cache, Duration::from_secs(3600));
session.set("user_id", &"123")?;
let uid: String = session.get("user_id")?.unwrap();
```

> The backend is any cache implementing `bee_cache::Cache`: `MemoryCache` / `RedisCache` / `MemcacheCache`.

## Logging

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

## CLI Tool

```bash
# Scaffold a runnable project (Cargo.toml + src/main.rs)
bee-rust new my-app

# Code generation
bee-rust generate controller user
bee-rust generate model user --fields "name:string,age:int"

# Dev server (--watch restarts on src/ changes)
bee-rust run
bee-rust run --watch

# Packaging (cargo build --release + copy to dist/)
bee-rust pack

# Database migrations (scaffold the entrypoint in your crate and run it)
bee-rust migrate init    # creates src/bin/bee_migrate.rs (refuses to overwrite an existing file)
bee-rust migrate run     # cargo run --bin bee_migrate
```

> Note: `pack --target` is a reserved argument; packaging does not currently
> distinguish target platforms.
