<!-- Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz -->
# Beerust

[简体中文](../README.md) · [English](README.en.md) · [한국어](README.ko.md) · [Русский](README.ru.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Português](README.pt.md) · [हिन्दी](README.hi.md) · [العربية](README.ar.md) · [বাংলা](README.bn.md) · [Bahasa Indonesia](README.id.md) · [日本語](README.ja.md)

Beerust is a production-grade web framework for Rust, inspired by Go's [Beego](https://github.com/beego/beego) framework and reimagined with Rust-idiomatic traits, macros, and type system.

## Design Goals

| Goal | Target |
|------|--------|
| **Developer Experience** | `Beerust new` to first request < 30 seconds |
| **Performance** | Controller overhead < 5% (vs bare axum), P99 routing < 100µs |
| **Compile Speed** | Full workspace < 60s (release), incremental < 5s |
| **Binary Size** | Minimal app (router only) < 5MB (strip + LTO) |
| **Safety** | Zero unsafe in business code; FFI isolated in `*-sys` crates |
| **Compatibility** | Rust 1.80+ MSRV, tracks stable |

## Design Principles

1. **Beego philosophy, Rust expression** — MVC, namespaces, filter chains via trait + macro
2. **Progressive enhancement** — Minimal core depends only on axum + tokio; everything else is feature-gated
3. **Explicit over implicit** — Route registration, model mapping, middleware ordering all explicitly declared in code
4. **Zero-cost abstraction** — Static dispatch via traits, compile-time macro expansion, no virtual call overhead
5. **Storage engine independence** — Each engine trait is independently swappable without affecting business logic
6. **Observability built-in** — tracing + metrics instrumentation across the framework; structured logging by default

## Architecture

### Crate Topology

```
bee_rust/           # Meta crate, re-export + feature flags
bee_router/         # Routing + Controller + Context + Filter chain
bee_orm/            # ORM — Model trait + QuerySet
bee_kv/             # Unified KV/Cache — Redis / Memcached
bee_search/         # Search/Analytics — Elasticsearch + OpenSearch + ClickHouse
bee_graph/          # Graph DB — Neo4j + NebulaGraph + ArangoDB
bee_tsdb/           # Time Series — InfluxDB + Apache IoTDB + QuestDB
bee_config/         # Config — INI ([default] + runmode section overlay) + hot-reload
bee_cache/          # Cache abstraction — Memory / Redis / Memcache
bee_session/        # Session — Memory, Redis (implemented) / Cookie, Database (planned) backends
bee_logs/           # Logging — multi-level + tracing integration
bee_template/       # Template rendering — tera-based
bee_cli/            # CLI — scaffolding/codegen/dev-run/pack (migrate init/run included)
```

### Architecture Diagram

```
                          ┌───────────────────────┐
                          │  bee_rust  (meta)      │
                          │  re-export + features  │
                          └───────────┬───────────┘
                                      │
              ┌───────────────────────┼───────────────────────┐
              │                       │                       │
     ┌────────▼────────┐    ┌────────▼────────┐    ┌────────▼────────┐
     │    Web Tier      │    │   Data Tier     │    │   Tool Tier     │
     └────────┬────────┘    └────────┬────────┘    └────────┬────────┘
              │                       │                       │
  ┌───────────┼───────────┐  ┌───────┼───────┐  ┌───────────┼───────────┐
  │ bee_router            │  │ bee_orm        │  │ bee_cli               │
  │  - routes             │  │  - Model/Query  │  │  - scaffolding        │
  │  - controller trait   │  │  - QuerySet    │  │  - hot reload          │
  │  - filter chain       │  │  - Connection   │  │  - codegen            │
  ├────────────────────────┤  ├────────────────┤  ├───────────────────────┤
  │ bee_template           │  │ bee_config     │  │ bee_logs              │
  ├────────────────────────┤  ├────────────────┤  └───────────────────────┘
  │ bee_session            │  │ bee_cache      │
  └────────────────────────┘  └────────────────┘

  ┌─────────────────────────────────────────────────────────┐
  │                   Storage Engine Layer                   │
  ├──────────────────┬──────────────────────────────────────┤
  │ bee_kv           │  Redis / Memcached                   │
  │ bee_search       │  Elasticsearch + OpenSearch + ClickHouse │
  │ bee_graph        │  Neo4j + NebulaGraph + ArangoDB      │
  │ bee_tsdb         │  InfluxDB + Apache IoTDB + QuestDB   │
  └──────────────────┴──────────────────────────────────────┘
```

### Dependency Graph

```
bee_config (no deps)
bee_logs   (no deps)
bee_cache  → bee_config
bee_kv     → bee_config
bee_session → bee_cache, bee_config
bee_template (no deps)
bee_orm    → bee_config, bee_cache
bee_search → bee_config
bee_graph  → bee_config
bee_tsdb   → bee_config
bee_router → bee_session, bee_template, bee_config, bee_logs
bee_cli    → bee_router, bee_orm
bee_rust   → all above (re-export)
```

### Supported Databases

| Category | Database | Crate | Feature Flag |
|----------|---------|-------|-------------|
| **Relational** | SQLite | `bee_orm` | `sqlite` (bee_rust: `orm-sqlite`) |
| | PostgreSQL | `bee_orm` | `postgres` / `postgres-tls` (bee_rust: `orm-postgres` / `orm-postgres-tls`) |
| | MySQL 5.7 / 8.0 / 8.4 / 9.x · MariaDB 10.11+ | `bee_orm` | `mysql` (bee_rust: `orm-mysql`) |
| | TiDB | `bee_orm` | `mysql` |
| **Field types** | Date / Decimal | `bee_orm` | `chrono` / `rust_decimal` (bee_rust: `orm-chrono` / `orm-rust_decimal`) |
| **KV / Cache** | Redis | `bee_kv` / `bee_cache` | `redis` / `redis-tls` / `redis-sentinel` / `redis-cluster` |
| | Memcached | `bee_kv` / `bee_cache` | `memcached` / `memcache` |
| **Search / Analytics** | Elasticsearch | `bee_search` | `elasticsearch` |
| | OpenSearch | `bee_search` | `opensearch` |
| | ClickHouse | `bee_search` | `clickhouse` |
| **Graph** | Neo4j | `bee_graph` | `neo4j` |
| | NebulaGraph | `bee_graph` | `nebulagraph` |
| | ArangoDB | `bee_graph` | `arangodb` |
| **Time Series** | InfluxDB | `bee_tsdb` | `influxdb` |
| | Apache IoTDB | `bee_tsdb` | `iotdb` |
| | QuestDB | `bee_tsdb` | `questdb` |

### Request Filter Chain

```
Request → [SecurityFilter Attack Detection] → [Session Restore] → [Validation] → [prepare hook] → [handle] → [finish hook] → Response
                  ↓ Interruptible at any stage (Beego-style Abort)
```

## Features

For detailed usage, code examples, and API reference, see the [API Reference](api.en.md).

### Web Core (bee_router)

MVC controllers: `Controller` trait + `Context`, with route namespaces, RESTful method registration, and a request filter chain.

- Response output: `ctx.json()` / `ctx.text()` / `ctx.html()`
- Redirect / abort: `ctx.redirect()` / `ctx.abort()`
- Session access: `ctx.session` / `ctx.session_mut()`; cookie attributes via `ContextConfig::cookie_options` (`Secure` / `SameSite` / `Path`)
- Controller mounting: `Router::context(ContextConfig::new(cache, templates))`, then `ns.controller("/path", MyController)` runs the full Session + Filter + `dispatch` pipeline (see the API reference)
- Latency budget (opt-in): `Router::latency(LatencyConfig::new(cache))` gives GET/HEAD a default 6 ms total budget (4 ms handler + 2 ms cache-fallback reserve); public responses are cached and replayed on timeout with `X-Bee-Cache: stale`, or the request returns 504. Writes keep the 30 s timeout; `LatencyStats` exposes P50/P99.
- Idempotent replay (opt-in): `Router::idempotency(IdempotencyConfig::new(cache))` requires an `Idempotency-Key` on non-GET/HEAD requests (1–128 ASCII alphanumerics or `-_.`, otherwise 400); the hashed key is scoped by method, path, `Host`, `Authorization`, `Cookie`, `Accept`, `Content-Type`, and body; completed 2xx responses (≤ 1 MiB) replay with `X-Bee-Idempotency: replayed`, with `Age` stripped on replay; responses whose `Cache-Control` contains `no-store` / `private` / `no-cache` are not cached; oversized request bodies return 413, and an in-process duplicate returns 409 `in-progress`; cache I/O is bounded by a 2 s timeout.

### Security Detection (`security` feature)

Attack detection powered by [security-rust](https://crates.io/crates/security-rust), covering XSS, SQL injection, command injection, SSRF, and 32 other attack types via 32 detectors — enabled with one line:

```rust
let security = SecurityFilter::new();  // all 32 detectors enabled
```

### ORM (bee_orm)

`#[derive(Model)]` derive macro (with `#[bee(table / column / pk / auto / ignore / auto_now_add / soft_delete / shard_key / index / unique)]`) + QuerySet chained queries and execution (`all` / `one` / `count` / `exists` / `update` / `delete` / `filter_in`, aggregates `sum` / `avg` / `min` / `max`) + non-destructive migrations (`migrate::create_table` / `add_missing_columns` / `sync`, with `#[bee(unique)]` / `#[bee(index)]` creating indexes) + relation reads (`belongs_to` / has_many `children*` / many-to-many `m2m`) + JSON columns (`serde_json::Value`) + connection pools for all three backends (transactions and timeouts included), supporting SQLite, PostgreSQL, MySQL, and TiDB; key-required sharding (`ShardedPools` + `HashRouter` — `#[bee(shard_key)]` / `for_model` route straight from an instance; the shard key must be caller-supplied — never an auto/timestamp field — and NULL is not routable; every query must carry a shard key, no cross-shard queries or transactions). MySQL 5.7–9.x and MariaDB 10.11+ are supported; `sync_all_parallel` migrates every shard concurrently, and `all_shards()` / `pools()` expose the configured pools for operations. A shared `PoolStatus` / `pool_status()` and the `TimedDb` slow-query wrapper cover all backends; sharding failures have their own `OrmError::ShardError`, and `OrmError` is `#[non_exhaustive]`. `CheckedConn` implements `Db`, so `Model` / `QuerySet` operations (including `create()`'s read-back) run inside a `begin()` transaction on the same connection; dropping or erroring rolls back (SQLite synchronously, PostgreSQL/MySQL best-effort on the Tokio runtime, with MySQL falling back to the pool's check-out reset without a runtime), and MySQL multi-statement insert/transaction operations serialize under one lock.

### Config (bee_config)

`#[derive(Config)]` derive macro: INI loading (`[default]` section; a `BEE_RUNMODE` env var or the `runmode` key in `[default]` selects a `[dev]`/`[prod]` section whose keys override `[default]`) and hot-reload; with `bee_rust` only, use `#[config(crate = "bee_rust::bee_config")]`.

### Storage Engines

Unified trait abstractions for KV / Cache (Redis / Memcached), Search (Elasticsearch / OpenSearch / ClickHouse), Graph (Neo4j / NebulaGraph / ArangoDB), and Time Series (InfluxDB / IoTDB / QuestDB), with drivers compiled behind feature gates. The Redis backends use a real connection pool (`deadpool-redis`), and `bee_kv::RedisLock` provides a distributed lock (`SET NX PX` acquire + Lua release, bounded `acquire` waiting, and `try_lock_with_watchdog` auto-renewal). Redis pools expose `status()` / `RedisPoolStatus` and `RedisOptions` with a configurable response timeout; `redis-tls` enables `rediss://` and ACL credentials in the URL; `redis-sentinel` / `redis-cluster` add Sentinel and Cluster KV/cache backends; the shared pool plumbing and Memcache helpers live in `bee_cache::shared`. The first Sentinel URL also supplies the master connection's ACL credentials, database, protocol, and TLS; pooled connections are still PING-recycled without a role check, so a demoted old master that stays reachable may keep serving. Cluster commands are not bounded by the response timeout. Search ships ES/OS scroll paging (`search_scroll` / `scroll_id`); InfluxDB supports `.with_token()`, and Neo4j / ArangoDB support `.with_basic_auth()`. `bee_cache::ProtectedCache` adds cache-aside `get_or_load(key, ttl, loader)` with per-key in-process singleflight (guarding against breakdown), negative caching (`negative_ttl`, default 30 s, guarding against penetration), TTL jitter (`ttl_jitter`, default ±10%, guarding against avalanche), and `invalidate(key)`, which serializes per key with cache stores, retires any in-flight singleflight, and makes post-invalidation callers reload fresh while unrelated keys are unaffected; it reserves the `bee:protect:val:` / `bee:protect:neg:` namespaces. Singleflight is process-local — use `RedisLock` across instances.

### Session, Logging, Templates

- Session: Memory, Redis (implemented) / Cookie, Database (planned)
- Logging: multi-level logging + tracing integration
- Templates: tera-based rendering

### CLI Tool

```bash
bee-rust new my-app            # Scaffold a runnable project
bee-rust generate controller user
bee-rust run --watch           # Dev server with hot reload
bee-rust pack                  # Packaging for deployment
```

## Getting Started

### Prerequisites

- Rust 1.80+
- Cargo

### Install

```bash
git clone https://github.com/erikwang2013/bee-rust.git
cd bee-rust
cargo build --workspace
cargo test --workspace
```

### Quick Start

```bash
cargo run -p bee_cli -- new hello
cd hello
cargo run
```

### Use as Dependency

```toml
[dependencies]
bee_rust = { version = "1.8.1", features = ["full"] }
```

## Tech Stack

| Layer | Technology |
|-------|-----------|
| HTTP Base | axum 0.8 + tower 0.5 |
| Async Runtime | tokio 1.x |
| Serialization | serde + serde_json |
| Template Engine | tera 1.x |
| Logging | tracing + tracing-subscriber |
| CLI | clap 4 |
| Config Parsing | toml / serde_yaml / custom INI |
| Error Handling | thiserror |
| Proc Macros | syn + quote + proc-macro2 |

## Design Patterns

| Pattern | Usage |
|---------|-------|
| **Builder** | Logger, Router, QuerySet |
| **Trait Abstraction** | Cache, KvStore, SearchEngine, GraphDB, TimeSeriesDB |
| **Derive Macros** | `#[derive(Model)]`, `#[derive(Config)]` |
| **Feature Gates** | Driver implementations compiled on demand |
| **Filter Chain** | Request filter chain, mirrors Beego Filter |

## Crate Index

| Crate | Purpose | Beego Equivalent |
|-------|---------|-----------------|
| `bee_rust` | Meta crate, unified entry | — |
| `bee_router` | Routing + Controller + Context + Filter + Cache-Control-aware idempotent replay | `server/web`, `context` |
| `bee_orm` | ORM + QuerySet + sharding ergonomics + pool observability + transactional CheckedConn | `client/orm` |
| `bee_kv` | Unified KV/Cache + Redis pool/lock/TLS/HA | `client/cache` (extended) |
| `bee_search` | Search/Analytics engine | — (new) |
| `bee_graph` | Graph database | — (new) |
| `bee_tsdb` | Time series database | — (new) |
| `bee_config` | Config + hot-reload | `client/config` |
| `bee_cache` | Cache abstraction + ProtectedCache (singleflight / negative caching / jitter / per-key serialized invalidation) | `client/cache` |
| `bee_session` | session management (Memory/Redis implemented; Cookie/Database planned) | `server/web/session` |
| `bee_logs` | Logging | `logs` |
| `bee_template` | Template rendering | — (enhanced) |
| `bee_cli` | CLI tooling | `bee` tool |

## Test Coverage

539 tests passing across all crates:

| Crate | Tests |
|-------|-------|
| bee_config | 10 |
| bee_cache | 42 |
| bee_template | 2 |
| bee_logs | 3 |
| bee_kv | 37 |
| bee_search | 23 |
| bee_graph | 21 |
| bee_tsdb | 21 |
| bee_orm | 231 |
| bee_orm_macro | 27 |
| bee_session | 3 |
| bee_router | 88 |
| bee_cli | 31 |

## Support

If this project helps you, feel free to scan the QR codes below to show your support. Thank you!

**WeChat Pay**

<img src="weixinpay.png" width="160" height="175" alt="WeChat Pay">

**Alipay**

<img src="alipay.png" width="160" height="175" alt="Alipay">

## License

Apache-2.0
