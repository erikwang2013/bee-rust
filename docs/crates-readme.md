<!-- Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz -->
# BeeRust

[简体中文](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.md) · [English](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.md) · [한국어](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ko.md) · [Русский](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ru.md) · [Deutsch](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.de.md) · [Français](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.fr.md) · [Español](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.es.md) · [Português](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.pt.md) · [हिन्दी](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.hi.md) · [العربية](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ar.md) · [বাংলা](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.bn.md) · [Bahasa Indonesia](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.id.md) · [日本語](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ja.md)

A production-grade web framework for Rust, with a design philosophy borrowed from Go's Beego and re-expressed through Rust's traits, macros and type system.

MVC controllers · namespaced routing · filter chains · ORM · unified trait abstractions over storage engines

## Install

```bash
cargo add bee_rust
```

Or add it to `Cargo.toml`:

```toml
[dependencies]
bee_rust = "1.8.1"
tokio = { version = "1", features = ["full"] }
axum = "0.8"
```

The default `full` feature enables `router` + `orm` + `kv` + `config` + `logs` + `cache` + `session` + `security` + `template`.

## Quick start

```rust
async fn health() -> &'static str {
    "OK"
}

#[tokio::main]
async fn main() -> bee_rust::Result<()> {
    let _log_handle = bee_rust::init()?;

    let router = bee_rust::bee_router::Router::new()
        .ns("/api/v1", |ns| ns.get("/health", health));

    let listener = tokio::net::TcpListener::bind("0.0.0.0:8080").await?;
    axum::serve(listener, router.build()).await?;
    Ok(())
}
```

```bash
cargo run
curl http://localhost:8080/api/v1/health    # OK
```

A complete runnable project lives in [examples/hello](https://github.com/erikwang2013/bee-rust/tree/main/examples/hello) (covered by end-to-end tests).

## Feature flags

`search`, `graph` and `tsdb` are part of the default `full` crate set; their storage drivers are still enabled per feature.

| Feature | Pulls in | Notes |
|---------|----------|-------|
| `full` *(default)* | router, orm, kv, config, logs, cache, session, security, template, search, graph, tsdb | everything |
| `router` | bee_router, bee_session, bee_template, bee_config, bee_logs | Web core: routing + controllers + filter chain + idempotent replay |
| `orm` | bee_orm, bee_config, bee_cache | `#[derive(Model)]` + QuerySet + CRUD + pooling + transactions + migrations + relations |
| `orm-sqlite` / `orm-postgres` / `orm-postgres-tls` / `orm-mysql` | bee_orm backend | forward a `bee_orm` backend through `bee_rust` (not in `full`) |
| `orm-chrono` / `orm-rust_decimal` | bee_orm type mapping | forward `chrono` / `rust_decimal` field types through `bee_rust` (not in `full`) |
| `kv-redis*` / `kv-memcached` | KV storage drivers | forward `bee_kv`'s `redis*` / `memcached` features through `bee_rust` (not in `full`) |
| `cache-redis*` / `cache-memcache` | cache storage drivers | forward `bee_cache`'s `redis*` / `memcache` features through `bee_rust` (not in `full`) |
| `search-elasticsearch` / `search-opensearch` / `search-clickhouse` | search drivers | forward `bee_search` features through `bee_rust` (not in `full`) |
| `graph-neo4j` / `graph-nebulagraph` / `graph-arangodb` | graph drivers | forward `bee_graph` features through `bee_rust` (not in `full`) |
| `tsdb-influxdb` / `tsdb-iotdb` / `tsdb-questdb` | time-series drivers | forward `bee_tsdb` features through `bee_rust` (not in `full`) |
| `kv` | bee_kv | KV abstraction |
| `cache` | bee_cache, bee_config | cache abstraction + `ProtectedCache` (singleflight, negative cache, TTL jitter) |
| `session` | bee_session, bee_cache | sessions (Memory/Redis implemented; Cookie/Database planned) |
| `config` | bee_config | INI (`[default]` + runmode section overlay) + hot reload |
| `logs` | bee_logs | levelled logging + tracing |
| `template` | bee_template | tera templates |
| `security` | bee_router/security | 32 attack-detection filters |
| `search` | bee_search | Elasticsearch / OpenSearch / ClickHouse |
| `graph` | bee_graph | Neo4j / NebulaGraph / ArangoDB |
| `tsdb` | bee_tsdb | InfluxDB / Apache IoTDB / QuestDB |

Minimal core (no ORM, no database drivers):

```toml
bee_rust = { version = "1.8.1", default-features = false, features = ["router", "logs", "config"] }
```

## Sub-crates

The framework is a set of independently usable crates; `bee_rust` is the single entry point that re-exports them on demand.

| Crate | What it does | Beego counterpart |
|-------|--------------|-------------------|
| `bee_rust` | meta crate, single entry point | — |
| `bee_router` | routing + controllers + `Context` + filters + controller mounting (`Router::context` / `ns.controller`) + cookie options + opt-in GET/HEAD latency budget + idempotent replay middleware (`Router::idempotency(IdempotencyConfig::new(cache))`: `Idempotency-Key`, hashed scoped cache key incl. Host/Auth/Cookie/Accept/Content-Type/body, 2xx replay skipping `Cache-Control` no-store/private/no-cache and stripping `Age`, 400/409/413, `cache_timeout`) | `server/web`, `context` |
| `bee_orm` | ORM + QuerySet + CRUD + pooling + pool status / slow-query timing + non-destructive migrations + `#[bee(index)]` / `#[bee(unique)]` + belongs_to/has_many relations + key-required sharding with `#[bee(shard_key)]` / parallel sync + `CheckedConn` implements `Db` (Model/QuerySet ops inside `begin()` transactions; drop rolls back: SQLite sync, PG/MySQL best-effort on Tokio runtime, MySQL pool-reset fallback); MySQL serializes multi-statement ops under one lock | `client/orm` |
| `bee_config` | config (INI `[default]` + runmode section overlay) + hot reload | `client/config` |
| `bee_logs` | logging | `logs` |
| `bee_cache` | cache abstraction + `ProtectedCache` cache-aside `get_or_load` with per-key singleflight, negative caching (default 30s), TTL jitter (default ±10%), per-key serialized `invalidate` (retires in-flight singleflight, replacing epoch), reserved `bee:protect:` namespaces | `client/cache` |
| `bee_session` | session management (Memory/Redis implemented; Cookie/Database planned) | `server/web/session` |
| `bee_template` | template rendering | — (enhanced) |
| `bee_kv` | KV/cache abstraction + real Redis pool & lock + status / configurable timeout / watchdog / bounded acquire / TLS·ACL / Sentinel·Cluster | `client/cache` (extended) |
| `bee_search` | search / analytics engines | — (new) |
| `bee_graph` | graph databases | — (new) |
| `bee_tsdb` | time-series databases | — (new) |
| `bee_cli` | scaffolding / codegen / dev runner | `bee` tool |

They can also be depended on directly — for example, just an Elasticsearch client:

```toml
bee_search = { version = "1.8.1", features = ["elasticsearch"] }
```

## Supported databases

| Kind | Databases | Crate | Feature |
|------|-----------|-------|---------|
| Relational | SQLite / PostgreSQL / MySQL 5.7–9.x / MariaDB 10.11+ / TiDB | `bee_orm` | `sqlite` / `postgres` / `postgres-tls` / `mysql` |
| KV / cache | Redis (TLS / ACL / Sentinel / Cluster) / Memcached | `bee_kv` · `bee_cache` | `redis` / `redis-tls` / `redis-sentinel` / `redis-cluster` / `memcached` / `memcache` |
| Search / analytics | Elasticsearch / OpenSearch / ClickHouse | `bee_search` | `elasticsearch` / `opensearch` / `clickhouse` |
| Graph | Neo4j / NebulaGraph / ArangoDB | `bee_graph` | `neo4j` / `nebulagraph` / `arangodb` |
| Time series | InfluxDB / Apache IoTDB / QuestDB | `bee_tsdb` | `influxdb` / `iotdb` / `questdb` |

## Requirements

- Rust 1.80+ (MSRV)
- edition 2024

## Links

- **API docs**: [docs.rs/bee_rust](https://docs.rs/bee_rust)
- **Repository**: [github.com/erikwang2013/bee-rust](https://github.com/erikwang2013/bee-rust)
- **Full API reference** (13 languages): [docs/](https://github.com/erikwang2013/bee-rust/tree/main/docs)

---

# BeeRust（中文）

Rust 生产级 Web 框架，设计哲学源自 Go 的 Beego，用 Rust 惯用的 trait / macro / 类型系统重新表达。

MVC 控制器 · 命名空间路由 · 过滤器链 · ORM · 多存储引擎统一 trait 抽象

## 安装

```bash
cargo add bee_rust
```

或写入 `Cargo.toml`：

```toml
[dependencies]
bee_rust = "1.8.1"
tokio = { version = "1", features = ["full"] }
axum = "0.8"
```

默认启用 `full` feature（`router` + `orm` + `kv` + `config` + `logs` + `cache` + `session` + `security` + `template`）。

## 快速开始

```rust
async fn health() -> &'static str {
    "OK"
}

#[tokio::main]
async fn main() -> bee_rust::Result<()> {
    let _log_handle = bee_rust::init()?;

    let router = bee_rust::bee_router::Router::new()
        .ns("/api/v1", |ns| ns.get("/health", health));

    let listener = tokio::net::TcpListener::bind("0.0.0.0:8080").await?;
    axum::serve(listener, router.build()).await?;
    Ok(())
}
```

```bash
cargo run
curl http://localhost:8080/api/v1/health    # OK
```

完整可运行项目见 [examples/hello](https://github.com/erikwang2013/bee-rust/tree/main/examples/hello)（含端到端测试）。

## Feature 开关

`search`、`graph`、`tsdb` 已包含在默认 `full` 的 crate 集合中；各存储驱动仍需按需开启。

| Feature | 拉起的子 crate | 说明 |
|---------|---------------|------|
| `full` *(默认)* | router, orm, kv, config, logs, cache, session, security, template, search, graph, tsdb | 一站式 |
| `router` | bee_router, bee_session, bee_template, bee_config, bee_logs | Web 核心：路由 + 控制器 + 过滤器链 + 幂等回放 |
| `orm` | bee_orm, bee_config, bee_cache | `#[derive(Model)]` + QuerySet + CRUD + 连接池 + 事务 + 迁移 + 关系 |
| `orm-sqlite` / `orm-postgres` / `orm-postgres-tls` / `orm-mysql` | bee_orm 后端 | 通过 `bee_rust` 转发对应 `bee_orm` 后端（不在 `full` 内） |
| `orm-chrono` / `orm-rust_decimal` | bee_orm 类型映射 | 通过 `bee_rust` 转发 `chrono` / `rust_decimal` 字段类型（不在 `full` 内） |
| `kv-redis*` / `kv-memcached` | KV 存储驱动 | 通过 `bee_rust` 转发 `bee_kv` 的 `redis*` / `memcached` feature（不在 `full` 内） |
| `cache-redis*` / `cache-memcache` | 缓存存储驱动 | 通过 `bee_rust` 转发 `bee_cache` 的 `redis*` / `memcache` feature（不在 `full` 内） |
| `search-elasticsearch` / `search-opensearch` / `search-clickhouse` | 搜索驱动 | 通过 `bee_rust` 转发 `bee_search` feature（不在 `full` 内） |
| `graph-neo4j` / `graph-nebulagraph` / `graph-arangodb` | 图数据库驱动 | 通过 `bee_rust` 转发 `bee_graph` feature（不在 `full` 内） |
| `tsdb-influxdb` / `tsdb-iotdb` / `tsdb-questdb` | 时序数据库驱动 | 通过 `bee_rust` 转发 `bee_tsdb` feature（不在 `full` 内） |
| `kv` | bee_kv | KV 统一抽象 |
| `cache` | bee_cache, bee_config | 缓存抽象 + `ProtectedCache`（单飞、负缓存、TTL 抖动） |
| `session` | bee_session, bee_cache | Session（Memory/Redis 已实现；Cookie/Database 规划中） |
| `config` | bee_config | INI（`[default]` + runmode 段覆盖）+ 热更新 |
| `logs` | bee_logs | 多级日志 + tracing |
| `template` | bee_template | tera 模板渲染 |
| `security` | bee_router/security | 32 种攻击检测过滤器 |
| `search` | bee_search | Elasticsearch / OpenSearch / ClickHouse |
| `graph` | bee_graph | Neo4j / NebulaGraph / ArangoDB |
| `tsdb` | bee_tsdb | InfluxDB / Apache IoTDB / QuestDB |

只想要最小核心（不拖 ORM、数据库驱动）：

```toml
bee_rust = { version = "1.8.1", default-features = false, features = ["router", "logs", "config"] }
```

## 子 Crate

本框架由多个可独立使用的 crate 组成，`bee_rust` 是统一入口，按需 re-export。

| Crate | 功能 | 对标 Beego |
|-------|------|-----------|
| `bee_rust` | 元 crate，统一入口 | — |
| `bee_router` | 路由 + 控制器 + Context + 过滤器 + 控制器挂载（`Router::context` / `ns.controller`）+ Cookie 选项 + opt-in GET/HEAD 延迟预算 + 幂等回放中间件（`Router::idempotency(IdempotencyConfig::new(cache))`：`Idempotency-Key`、包含 Host/Auth/Cookie/Accept/Content-Type/body 的哈希作用域缓存键、2xx 回放（跳过 `Cache-Control` no-store/private/no-cache 并剥离 `Age`）、400/409/413、`cache_timeout`） | `server/web`, `context` |
| `bee_orm` | ORM + QuerySet + CRUD + 连接池 + 非破坏性迁移 + `#[bee(index)]` / `#[bee(unique)]` + belongs_to/has_many 关系 + 必须带分片键的分片 + `CheckedConn` 实现 `Db`（在 `begin()` 事务内执行 Model/QuerySet 操作；drop 回滚：SQLite 同步，PG/MySQL 在 Tokio 运行时尽力而为，MySQL 连接池重置兜底）；MySQL 多语句操作在单锁下串行 | `client/orm` |
| `bee_config` | 配置管理（INI `[default]` + runmode 段覆盖）+ 热更新 | `client/config` |
| `bee_logs` | 日志 | `logs` |
| `bee_cache` | 缓存抽象 + `ProtectedCache` cache-aside `get_or_load`（按 key 单飞、负缓存默认 30s、TTL 抖动默认 ±10%、按 key 串行化的 `invalidate`（终止在途 singleflight，取代 epoch）、保留 `bee:protect:` 命名空间） | `client/cache` |
| `bee_session` | Session 管理（Memory/Redis 已实现；Cookie/Database 规划中） | `server/web/session` |
| `bee_template` | 模板渲染 | —（增强） |
| `bee_kv` | KV/Cache 统一抽象 + 真实 Redis 连接池与锁 + status / 可配置超时 / watchdog | `client/cache`（扩展） |
| `bee_search` | 搜索/分析引擎 | —（新增） |
| `bee_graph` | 图数据库 | —（新增） |
| `bee_tsdb` | 时序数据库 | —（新增） |
| `bee_cli` | 脚手架 / 代码生成 / 开发运行 | `bee` 工具 |

这些 crate 也可以单独依赖，例如只用一个 ES 客户端：

```toml
bee_search = { version = "1.8.1", features = ["elasticsearch"] }
```

## 支持的数据库

| 类别 | 数据库 | Crate | Feature |
|------|--------|-------|---------|
| 关系型 | SQLite / PostgreSQL / MySQL 5.7–9.x / MariaDB 10.11+ / TiDB | `bee_orm` | `sqlite` / `postgres` / `postgres-tls` / `mysql` |
| KV / 缓存 | Redis / Memcached | `bee_kv` · `bee_cache` | `redis` / `memcached` / `memcache` |
| 搜索 / 分析 | Elasticsearch / OpenSearch / ClickHouse | `bee_search` | `elasticsearch` / `opensearch` / `clickhouse` |
| 图数据库 | Neo4j / NebulaGraph / ArangoDB | `bee_graph` | `neo4j` / `nebulagraph` / `arangodb` |
| 时序数据库 | InfluxDB / Apache IoTDB / QuestDB | `bee_tsdb` | `influxdb` / `iotdb` / `questdb` |

## 环境要求

- Rust 1.80+（MSRV）
- edition 2024

## 链接

- **API 文档**：[docs.rs/bee_rust](https://docs.rs/bee_rust)
- **仓库**：[github.com/erikwang2013/bee-rust](https://github.com/erikwang2013/bee-rust)
- **完整 API 参考**（13 语言）：[docs/](https://github.com/erikwang2013/bee-rust/tree/main/docs)

## 许可证 / License

Apache-2.0
