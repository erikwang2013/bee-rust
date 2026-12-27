# Changelog

[简体中文](CHANGELOG.zh.md) · [English](CHANGELOG.md) · [한국어](CHANGELOG.ko.md) · [Русский](CHANGELOG.ru.md) · [Deutsch](CHANGELOG.de.md) · [Français](CHANGELOG.fr.md) · [Español](CHANGELOG.es.md) · [Português](CHANGELOG.pt.md) · [हिन्दी](CHANGELOG.hi.md) · [العربية](CHANGELOG.ar.md) · [বাংলা](CHANGELOG.bn.md) · [Bahasa Indonesia](CHANGELOG.id.md) · [日本語](CHANGELOG.ja.md)

> Versioning: while the project is 1.x, minor releases may include API-breaking changes; pin an exact version if you match `OrmError` exhaustively. See 1.3.0 and 1.6.0.

## [1.8.1] — 2026-12-28

### Fixed
- `bee_cache`: `ProtectedCache` now serializes cache stores and `invalidate(key)` per key; invalidation retires an in-flight singleflight and makes callers arriving after it start a fresh load, so a racing store cannot write stale data back and unrelated keys are no longer suppressed.
- `bee_router`: idempotency no longer caches responses carrying `Cache-Control: no-store` / `private` / `no-cache`, includes `Accept` and `Content-Type` in the scoped cache key, strips `Age` from stored responses, and rejects cached entries containing `Set-Cookie` or `Vary`.

## [1.8.0] — 2026-12-28

### Added
- `bee_cache`: `ProtectedCache` wraps `Cache` with cache-aside `get_or_load(key, ttl, loader)` — per-key in-process singleflight coalesces concurrent loads (cache breakdown), missing values are cached under a negative marker with configurable `negative_ttl` (default 30s, penetration), and stored TTLs are jittered by `ttl_jitter` (default ±10%, avalanche); `invalidate(key)` clears both entries and uses an epoch check so loads racing with it do not store stale values. Entries use reserved `bee:protect:val:` / `bee:protect:neg:` key namespaces; cache backend errors degrade to the loader.
- `bee_orm`: `CheckedConn` implements `Db` for SQLite, PostgreSQL, and MySQL, so `Model` / `QuerySet` operations (including `create()` read-back) run inside the `begin()` transaction on the same checked-out connection. Uncommitted transactions still roll back when a `CheckedConn` is dropped: SQLite synchronously, PostgreSQL and MySQL by spawning a best-effort `ROLLBACK` on the current Tokio runtime (MySQL falls back to the pool's check-out reset without a runtime).
- `bee_router`: opt-in idempotency/replay middleware — `Router::idempotency(IdempotencyConfig::new(cache))` handles `Idempotency-Key` on non-GET/HEAD requests. The opaque cache key scopes method, path/query, Host, Authorization, Cookie, key, and request body; completed `2xx` responses up to `max_body` (default 1 MiB) are stored for `ttl` (default 24h; responses with `Set-Cookie` or `Vary` are not cached) and replayed with `X-Bee-Idempotency: replayed` on retry. Invalid keys return 400, oversized request bodies (default 2 MiB) return 413, in-process concurrent duplicates return 409 `in-progress`; cache operations are bounded by `cache_timeout` (default 2s).

### Changed
- `bee_orm`: MySQL `CheckedConn` keeps the connection behind an internal async mutex and serializes multi-statement insert read-back and transaction control under one lock; SQLite `CheckedConn` uses an internal mutex so it can implement `Db`; PostgreSQL conversion helpers moved to `pool/postgres/convert.rs` (no API change).

### Limitations
- `ProtectedCache` singleflight and the idempotency in-flight duplicate guard are process-local; multiple instances can still run the same loader/request concurrently unless coordinated with `RedisLock` or sticky routing. `ProtectedCache::invalidate` does not provide cross-process cache-version ordering.
- Idempotency stores only `2xx` responses, never responses with `Set-Cookie` or `Vary`; hop-by-hop headers, `Content-Length`, and `Date` are stripped and rebuilt on replay. Only the `Idempotency-Key` header is honored.
- SQLite `CheckedConn` `Db` calls remain synchronous and may block the async task; MySQL drop-rollback needs a live Tokio runtime (otherwise the transaction is rolled back by the pool's next check-out reset).

## [1.7.1] — 2026-12-28

### Security
- Dependency refresh closes `cargo audit` findings: `serde_json` 1.0.157, `url` 2.5.9 (`form_urlencoded` 1.2.3), `quinn-proto` 0.11.19, `quinn-udp` 0.5.16, and `rusqlite` 0.43 / `r2d2_sqlite` 0.38 / `libsqlite3-sys` 0.40 (bundled SQLite).

### Changed
- `bee_orm`: SQLite `CheckedConn::query` adapts to rusqlite 0.43's iterator-returning `column_names()`.
- `bee_cache`: the `MemoryCache` sweep trigger uses `is_multiple_of` (clippy).

## [1.7.0] — 2026-12-27

### Added
- `bee_router`: the MVC pipeline is now mountable on the router — `Router::context(ContextConfig::new(cache, templates))` plus `ns.controller(path, ctrl)` runs session restore, filters, `prepare` / `handle` / `finish`, and session persist / `Set-Cookie` for every HTTP method. `ContextConfig` carries the session TTL, filters and `CookieOptions` (`Secure` / `SameSite` / `Path`); `Context::with_cookie_options` configures cookie attributes when `dispatch` is driven directly.
- `bee_orm`: `#[bee(index)]` and `#[bee(unique)]` emit `IndexDef` metadata through `Model::indexes()`; `migrate::create_table` / `sync` / `add_missing_columns` create `{table}_{column}_idx` / `_uniq` indexes (SQLite/Postgres `IF NOT EXISTS`, MySQL checked via `information_schema.statistics`; columns added later are indexed by the same run).
- `bee_config`: INI loading overlays a runmode section — `BEE_RUNMODE` (or the `runmode` key in `[default]`) selects `[dev]` / `[prod]` and overrides `[default]` keys; `#[config(crate = "…")]` resolves the derive through a re-exported path; generated code uses a re-exported `serde_json` so no direct dependency is required.
- `bee_search`: `SearchEngine::search_scroll(index, query, keep_alive)` and `SearchResult::scroll_id` expose Elasticsearch / OpenSearch scroll cursors (initial `?scroll=` request, `_scroll_id` parsing, keep-alive on `scroll()`).
- `bee_tsdb` / `bee_graph`: `InfluxDB::with_token` sends `Authorization: Token …`; `Neo4j::with_basic_auth` and `ArangoDB::with_basic_auth` send HTTP Basic auth.
- `bee_rust`: feature pass-throughs for every storage backend (`kv-redis*`, `kv-memcached`, `cache-redis*`, `cache-memcache`, `search-*`, `graph-*`, `tsdb-*`); `full` now includes the `search`, `graph` and `tsdb` crates.

### Security
- `bee_session`: session cache keys are namespaced (`bee:sess:{id}`); a cookie value can no longer address application or response-cache entries.
- `bee_router`: `is_safe_redirect_url` rejects backslashes, closing the `/\evil.com` open-redirect bypass.
- `bee_orm`: `QuerySet::order_by` validates `column [ASC|DESC]` items and returns `InvalidField` for raw SQL; `filter_contains` escapes `%`, `_` and `!` (`ESCAPE '!'`); Postgres unsupported column types and failed decodes return `QueryError` instead of silently reading `NULL`.
- `bee_search`: ClickHouse escapes document keys and index names inside backticks.
- `bee_tsdb` / `bee_graph`: authenticated servers are now reachable (`InfluxDB` token, `Neo4j` / `ArangoDB` Basic auth).

### Changed
- `bee_router`: stale session cookies no longer persist an empty session (no cache entry and no `Set-Cookie` until data is written); `MemoryCache` sweeps expired entries every 256 writes.
- `bee_orm`: SQLite file pools set `busy_timeout=5s` and `journal_mode=WAL` on every connection; `QuerySet` binds `LIMIT` / `OFFSET` as parameters in execution SQL (bounded Postgres prepared-statement cache; `to_sql()` keeps literals).
- `bee_tsdb` / `bee_router`: QuestDB `write_batch` rejects mixed measurement / column sets instead of silently dropping fields; the latency response-cache key is 128 bits (two independent mixes).
- `bee_cli`: `run --watch` restarts in an isolated process group and kills the whole group, so the old app no longer keeps the port bound.
- `bee_cache` / `bee_kv`: shared Redis / Sentinel / Cluster pool plumbing and Memcache helpers live once in `bee_cache::shared`; `bee_kv` reuses it under its `redis` / `memcached` features.

### Removed
- Dead duplicate Redis / Memcache plumbing in `bee_kv` (same helpers now come from `bee_cache::shared`), along with their duplicated tests.

### Limitations
- `SearchResult` gained a `scroll_id` field — struct literals need the new field.
- Postgres columns with unsupported types (arrays, `uuid`, …) error on read instead of returning `NULL`; cast them in SQL.
- `full` includes the search / graph / tsdb crates; their storage drivers remain opt-in.
- Config loads INI only (`[default]` + one runmode section); YAML / ENV / toml were never implemented.

## [1.6.2] — 2026-11-04

### Security
- `examples/shortlink`: the committed lockfile now resolves `rustls` 0.23.46, `rustls-webpki` 0.103.16, `webpki-roots` 1.0.11, and `tokio` 1.54.1, closing 6 RUSTSEC vulnerabilities and 1 unsound warning; `cargo audit` reports 0 vulnerabilities.

### Changed
- `bee_config`: `serde_json` moved from dependencies to dev-dependencies — it is only used by the test suite and no longer enters the published dependency graph.
- Site: font stacks now use only free/open fonts (Noto, JetBrains Mono, DejaVu, and similar); the proprietary PingFang, Hiragino, Microsoft YaHei, SFMono, Consolas, and Georgia fallbacks were removed.

### Removed
- Unused `docs/coin/` donation images and the RuFlo `install.sql` schema; neither had references in code, docs, or CI.

### Site
- Client-side bilingual search with `Ctrl/Cmd+K` across the homepage and changelog.

## [1.6.1] — 2026-10-26

### Security
- Dependency refresh closes 7 RUSTSEC vulnerabilities and 6 audit warnings. `rustls` 0.23.46, `rustls-webpki` 0.103.16, `webpki-roots` 1.0.11, `ctutils` 0.4.4, `tokio` 1.54.1, `lru` 0.18.5, and `yoke` / `yoke-derive` 0.8.4 replace the affected versions; `mysql_async` 0.37.1 and `redis` 1.6 / `deadpool-redis` 0.23.1 remove the unmaintained `rustls-pemfile`, `proc-macro-error2`, and old `lru` chains. `cargo audit` now reports 0 vulnerabilities and 0 warnings.

### Changed
- `bee_kv` / `bee_cache`: the first Sentinel URL now also supplies the master connection's ACL credentials, database, protocol, and TLS through `SentinelNodeConnectionInfo`; an ACL-protected or TLS-only master works when its Sentinel URL carries the same settings. Pooled connections are still only PING-recycled, not role-checked.
- The MySQL driver upgrade to `mysql_async` 0.37 leaves observable behavior unchanged and was verified against MySQL 5.7.44 / 8.0.46 / 8.4.11 / 9.7.4 and MariaDB 10.11.19.

## [1.6.0] — 2026-10-25

### Added
- `bee_orm`: sharding ergonomics — `#[bee(shard_key)]` marks the routing field (at most one; rejected on `ignore`d and database-assigned `auto` / `auto_now_add` / `auto_now` fields, because routing happens before insert), `Model::shard_key()` exposes it (`None` / `NULL` is not routable), and `ShardedPools::for_model` routes an instance without repeating the key. `ShardedPools::all_shards()` iterates the configured pools, and `sync_all_parallel` migrates every pool × table shard concurrently (DDL already applied is not rolled back).
- `bee_orm`: `OrmError::ShardError` separates sharding misuse from query failures; `OrmError` is now `#[non_exhaustive]` — external matches need a wildcard arm.
- `bee_orm`: cross-backend `PoolStatus` with `pool_status()` on the sqlite, postgres and mysql pools (`size` / `available` are `None` on mysql, which exposes no stats), plus `TimedDb` for slow-query callbacks. Criterion benchmarks cover router hashing and QuerySet SQL rendering.
- `bee_kv` / `bee_cache`: `RedisLock::acquire(key, ttl, wait)` retries the lock at most every 50ms until the bounded wait expires; `RedisPoolStatus` / `pool_status()` give a crate-owned pool snapshot; the `redis-tls` feature enables `rediss://` connections and ACL credentials travel in the URL.
- `bee_kv` / `bee_cache`: Sentinel stores/caches (`RedisSentinelStore`, `RedisSentinelCache`) and Cluster stores/caches (`RedisClusterStore`, `RedisClusterCache`) behind the `redis-sentinel` / `redis-cluster` features; cluster `mget` / `mset` run as single-key commands to avoid `CROSSSLOT`.
- `examples/sharding` and `examples/redis-lock`; CI compiles both examples and the benchmarks, pins MySQL 9.7.4, and keeps the MariaDB job.
- `bee_router`: opt-in GET/HEAD latency budget with stale-cache fallback — `Router::latency(LatencyConfig::new(cache))` uses a 6 ms total default (4 ms handler + 2 ms reserve), caches public GET 200 responses up to 64 KiB, and replays them on timeout (`X-Bee-Cache: stale`, `Age`) or returns 504. Timed-out GETs continue in a bounded background task to warm the cache, and `LatencyStats` exposes counters plus approximate P50/P99. Write methods keep the 30 s/408 behavior.

### Changed
- `OrmError` is `#[non_exhaustive]` and sharding failures now report `ShardError` instead of `QueryError`; downstream matches need a wildcard arm.

### Limitations
- Sentinel: pooled master connections are `PING`-recycled, not role-checked, so after a failover a demoted master that stays reachable can serve stale connections. Through `deadpool-redis` 0.18's `Config::from_urls` the master connection also gets no ACL credentials or TLS (the Sentinel URLs' credentials/TLS apply to the Sentinels only); an ACL-protected or TLS-only master must connect directly.
- Cluster: commands are not bounded by `RedisOptions::response_timeout` — `deadpool-redis` 0.18 exposes no setter; checkout, create, and recycle retain their 30s / 5s / 5s bounds.
- Latency budget: GET/HEAD only. The deadline bounds the response, not server-side work — SQLite blocking queries cannot be cancelled and Postgres/MySQL/Redis commands continue. Cached responses are public-only and may be stale up to the TTL; writes never invalidate the cache; only exact-size bodies ≤64 KiB are cached; `MemoryCache` is unbounded. Long-poll/streaming GET routes should use a Router without `latency`.

## [1.5.0] — 2026-10-25

### Added
- `bee_orm`: MySQL 5.7 and MariaDB 10.11+ support — the CI matrix now covers 5.7 / 8.0 / 8.4 / 9.x plus a MariaDB job; integration tests are vendor-aware (MariaDB reports JSON as LONGTEXT and enforces column-level `REFERENCES`; MySQL 5.7/8.x parse and ignore it).
- `bee_orm`: `Model::create` on MySQL now uses the model's `columns()` metadata to skip the per-insert `information_schema` probe; hand-written models without metadata keep the old probe. The hint is authoritative — schema/model drift is unsupported.
- `bee_orm::shard`: `ShardedPools::{pools, pool, len, is_empty}` expose the configured shards for operations; `ShardHandle` forwards the auto-increment hint.
- `bee_kv` / `bee_cache`: `status()` pool metrics; public `RedisOptions` (`max_size`, `response_timeout`) with `with_options`; `RedisLock::try_lock_with_watchdog` renews the TTL until release/drop (watchdog TTL must be >= 30ms).
- Internal: a docs-consistency CI gate (`scripts/check-docs.sh`), a social-preview render script, and the shared test fixtures split out of `tests/mod.rs`.

## [1.4.0] — 2026-10-25

### Added
- `bee_orm`: MySQL 8.0 / 8.4 / 9.x compatibility, verified by a CI matrix. MySQL 9 enforces column-level `REFERENCES` (8.0/8.4 parse and ignore it); create referenced tables before referencing ones.
- `bee_orm`: `shard::{ShardedPools, HashRouter, ShardRouter}` — key-required hash sharding for databases and tables; no cross-shard queries or transactions.
- `bee_kv` / `bee_cache`: real Redis connection pool (`deadpool-redis`) and `bee_kv::RedisLock` (`SET NX PX` + Lua release).

## [1.3.0] — 2026-10-13

### Fixed
- `bee_tsdb` / `bee_graph`: enabling one backend feature on its own did not compile — the shared `http_client` helper lived inside the feature-gated `influxdb` / `neo4j` modules, so a build with only `iotdb` / `questdb` / `arangodb` / `nebulagraph` hit an unresolved import; it now lives in each crate's own `crate::http` (gated over exactly the backends that use it), and every single-backend feature builds on its own — the feature matrix was re-run item by item
- `bee_router`: the optional `security` feature moved to **security-rust 4.0.0** — `Scanner` / `DetectionResult` / `AttackCategory` / `Severity` keep the 1.x shape, so no source change was needed on the bee_router side; the capability surface grew: 32 built-in detectors (new: `format_string`, `log4shell`, HPP, `formula_injection`, reDoS), detectors are now tiered strong/weak (weak signals are fixed at `Severity::Low`), and `Scanner::assess` was added. The filter still decides "block on any hit", so **weak signals (e.g. a repeated query parameter) are now blocked as well** — there is no longer an injection point for a custom scanner; to let them through, build your own `Filter` around `SecurityFilter::scanner()`. The dependency graph now carries a single security-rust 4.0.0 instead of 1.x alongside 4.x; the docs were updated to match
- duplicates merged: `bee_tsdb` / `bee_graph` / `bee_search` each keep one copy of the connection and error-mapping helpers (the backend name is now passed by the caller, error texts unchanged; `aggregation_fn` moved to `bee_tsdb`'s lib), `bee_graph`'s `backtick` / `esc` joined its `http` module, `bee_orm` extracted `dedup_pk_values` / `index_rows_by` and the `migrate` foreign-key clause, `bee_session::refresh` now reuses `load`, and `bee_config`'s `watch_path` absorbed the remaining `wait_for_change` call path; `bee_search` error messages regain the backend name, and `bee_kv`'s test stub is now private to its tests
- public API removed (hence the minor version): `Context::set_params` / `param`, `SecurityFilter::with_scanner`, `Traversal::edge_labels` → `edge_label: Option<String>` (all three backends already took only the first label — behavior unchanged), `GraphError::EdgeNotFound`, `ConfigError::ParseError` / `TypeMismatch`, `bee_config::watch_path_timeout`, and `bee_logs::Logger::async_` (a switch `init()` never read) — all of them with zero callers
- dead dependencies removed: `bee_router` (`tracing` / `http` / `bee_config` / `bee_logs`), `bee_session` (`async-trait`), `bee_config_macro` (`proc-macro2`), and the duplicate `dev` `serde` in `bee_tsdb` / `bee_graph` / `bee_search`

## [1.2.3] — 2026-10-06

### Fixed
- `bee_cli`: the scaffold no longer generates projects that fail to compile — the `new` template named a package that does not resolve (`bee-rust`; it is published as `bee_rust`) and the controller template was missing `#[async_trait]` and used the private `RouterError` root path; a new `BEE_CLI_E2E`-gated test scaffolds a project and `cargo check`s it end to end
- docs: the api controller example is now in its compiling form (own `async-trait` dependency, `bee_rust::bee_router::context::RouterError`); the `#[bee(crate = "bee_rust::bee_orm")]` spelling for `bee_rust`-only projects, the `{name}` route syntax with the `ns` empty-prefix rule, and `create()` usage are documented; one Korean fragment in the Bengali api doc was fixed
- `examples/shortlink`: internal error details go to the log instead of the response body, URL validation rejects empty host parts and control characters, and `create_link` / `add_tag` use the new `Model::create()` (the `Click` insert on the 302 hot path keeps `insert()`)

## [1.2.2] — 2026-10-06

### Added
- `bee_orm`: `Model::create() -> Result<Self>` — insert and get the full instance back, database-assigned primary key included (`INSERT … RETURNING *` on sqlite / postgres, `LAST_INSERT_ID()` + read-back on mysql); `insert()` is unchanged and still returns affected rows
- `bee_orm`: the `#[bee(crate = "…")]` attribute — point the derive at the ORM crate path (e.g. `#[bee(crate = "bee_rust::bee_orm")]` when only the `bee_rust` meta crate is a dependency); omitting it keeps the expansion byte-identical
- docs.rs build config completed for the eight crates with feature-gated public modules (`all-features = true`) — backend feature docs and the derive attribute table were previously invisible on docs.rs

## [1.2.1] — 2026-10-06

### Added
- `bee_orm`: typed date/time and decimal fields behind opt-in features — `chrono` (`NaiveDate` / `NaiveDateTime` / `DateTime<Utc>`) and `rust_decimal` (`Decimal`) map to the `Date` / `DateTime` / `DateTimeTz` / `Decimal` SQL types on all three backends; `bee_rust` forwards them as `orm-chrono` / `orm-rust_decimal` (not in `full`)
- `bee_orm`: honest boundaries for those types — sqlite stores them as TEXT (`typeof` = `text`; a DECIMAL declaration would gain NUMERIC affinity and silently turn `"1.50"` into REAL 1.5), mysql keeps microseconds in `datetime(6)` / `timestamp(6)` (TIMESTAMP reads back as UTC, DATETIME stays naive), and a pg `numeric` above 29 significant digits reads back as `NULL`; `NaiveTime` / `DateTime<Local>` / `FixedOffset` / nanoseconds are out of scope and need `#[bee(sql_type = "…")]`, and with the feature off the model fails to compile (E0277)

### Fixed
- `bee_orm`: the many-to-many missing-relation hint now spells the target type ident (`#[bee(m2m(Author))]`) instead of the table name, so the suggestion still compiles for a renamed table
- CI: `rust-toolchain` gained the explicit `toolchain: stable` input; the two test files that broke `clippy --all-targets` in the feature-less configuration got file-level cfg gates (bee_cache / bee_kv) and the `bee_orm` m2m doctest became backend-agnostic; the CLI `migrate` end-to-end test now builds its scratch crate online (offline only passed on a warm local cache) and runs in CI via `BEE_CLI_E2E=1`

## [1.2.0] — 2026-10-06

### Added
- `bee_orm`: the ORM now runs end to end — typed `Value` bind parameters (Null / Bool / Int / Float / Text / Bytes), `#[derive(Model)]` with `#[bee(table / column / pk / auto / ignore)]`, model `insert` / `update` / `delete`, and `QuerySet` execution (`all` / `one` / `count` / `exists` / `update` / `delete`)
- `bee_orm`: connection pools for all three backends (`pool::{sqlite, postgres, mysql}::Pool`) — `connect(dsn, max_size)`, `get()` → `CheckedConn`, `query` / `execute`, `status()`, and transactions via `begin` / `commit` / `rollback`; a connection dropped mid-transaction is rolled back on sqlite and postgres
- `bee_orm`: new `postgres-tls` feature (PostgreSQL over TLS with bundled Mozilla roots) and pool hardening — 30 s wait / 10 s create timeouts plus a prepared-statement cache on the postgres pool
- `bee_orm`: model lifecycle — `#[bee(auto_now_add)]` / `#[bee(auto_now)]` timestamps, `#[bee(soft_delete)]` (delete flips the flag; `with_deleted()` / `hard_delete()` escape it), lifecycle hooks (before/after insert/update/delete), `Model::insert_many` (999-parameter chunks, not transactional) and `QuerySet::filter_in` plus `sum` / `avg` / `min` / `max` aggregates
- `bee_orm`: non-destructive migrations — `migrate::{create_table, add_missing_columns, sync}` render dialect-aware DDL (sqlite `AUTOINCREMENT` / postgres `IDENTITY` / mysql `AUTO_INCREMENT`), adding tables and missing columns but never dropping or altering
- `bee_orm`: foreign-key relations — `#[bee(fk = Target)]` (with `#[bee(sql_type = "…")]`) emits FK DDL, and `rel::{fk_column_to, belongs_to, children, children_for}` read them; enforcement follows the backend: postgres and sqlite (bundled build) enforce the reference, mysql ignores inline `REFERENCES` (a gap for round 5+)
- `bee_orm`: many-to-many relations — `#[bee(m2m(Target))]` declares the relation, `m2m::{attach, detach, related, related_for, related_ids}` read and write it, and `create_table` / `sync` create the join table (`add_missing_columns` never touches it)
- `bee_orm`: JSON columns — `serde_json::Value` fields map to `TEXT` / `JSONB` / `JSON` per backend, with honest NULL semantics: SQL `NULL` decodes to `None`, a stored JSON `null` document to `Some(Json::Null)`
- `bee_orm`: opt-in MySQL table-level foreign keys — `MigrateOptions { table_level_fk }` with `sync_with` / `create_table_with` / `add_missing_columns_with`; off by default, and pre-existing orphan rows make `ADD CONSTRAINT` fail instead of being skipped silently
- `bee_orm`: `Pool::connect_tls_with` for a custom `rustls::ClientConfig`, plus a `bee_orm::rustls` re-export so the config version always matches; `connect_tls` keeps the bundled webpki roots
- `bee_rust`: four forwarding features — `orm-sqlite` / `orm-postgres` / `orm-postgres-tls` / `orm-mysql` forward a `bee_orm` backend through `bee_rust` (none of them are in `full`)
- `bee_cli`: `bee-rust migrate init` scaffolds `src/bin/bee_migrate.rs` (refuses to overwrite an existing file) and `bee-rust migrate run` executes it via `cargo run --bin bee_migrate`
- `bee_kv` / `bee_cache`: the Redis backends survive dropped connections — the underlying `ConnectionManager` reconnects on demand (no background thread) with exponential backoff and jitter (the command that hits the break errors; the next one waits for the fresh connection)
- `bee_kv` / `bee_cache`: memcached backends (`MemcacheStore` in bee_kv, `MemcacheCache` in bee_cache); `incr` creates the counter before applying the delta, unsigned counters floor at 0, and TTL 0 deletes the key

### Changed
- bee_orm migrations, relations (including many-to-many), the `bee-rust migrate` CLI subcommand, the Redis / Memcached backends, and the `bee_rust` ORM forwarding features are no longer marked as planned in the docs
- the search / graph / tsdb drivers are no longer marked in the docs as planned or as a trait stub, but as implemented (opt-in features); the old examples were corrected (nonexistent `ElasticsearchEngine` / `Neo4jDB` type names, wrong `bolt://` scheme)

## [1.1.5] — 2026-09-25

### Added
- Condensed crates.io READMEs for 11 more languages: `docs/crates-readme.{ja,ko,ru,de,fr,es,pt,hi,ar,bn,id}.md`. The language switcher on the crates.io page now points at these instead of the full repository READMEs, so every language gets the same short developer-facing document.

## [1.1.4] — 2026-09-25

### Changed
- The crates.io page (`docs/crates-readme.md`) is now bilingual: English first, Chinese below. crates.io renders only one README per crate and has no in-page language switch, so this puts English on the first screen while keeping the Chinese text on the same page.

## [1.1.3] — 2026-09-25

### Added
- The crates.io page (`docs/crates-readme.md`) now carries a 13-language switcher linking to the repository READMEs

### Fixed
- `docs/api.*`: 11 translations were missing the link to the Chinese original (`api.md`)
- `docs/CHANGELOG.zh.md` and `docs/CONTRIBUTING.zh.md` were the only files in their families without a self-link

## [1.1.2] — 2026-09-24

### Added
- `docs/crates-readme.md`: a dedicated README for the crates.io pages — install, a runnable example (taken from `examples/hello`, which is covered by its E2E tests), a feature-flag table, and a sub-crate index
- `scripts/publish.sh`: publishes workspace crates one by one, skips anything already uploaded, and honours the retry time crates.io returns when rate limiting

### Fixed
- Test suite did not compile (`cargo test --workspace` failed on main): the `bee_router` integration test was missing `Serialize` on `Submit` (it is returned as a `Json` response), `Router::build()` on two helpers, and `&` on eight `status_line` calls
- `hello` example tests referenced the wrong `CARGO_BIN_EXE` name — the binary target keeps its hyphen (`CARGO_BIN_EXE_hello-bee`)
- `hello` template autoescape test asserted `&#39;` while tera emits `&#x27;`; the escaping behaviour itself was correct
- Clippy `manual_split_once` and `manual_range_contains` lints in `bee_cli`; an unused import in `bee_router`'s integration test

### Changed
- All crates now carry `readme` and `repository` metadata — previously no crates.io page rendered a README and six crates lacked `repository` entirely
- `examples/hello` is marked `publish = false`: it stays in the workspace as the E2E test harness but is no longer published to crates.io

## [1.0.6] — 2026-08-07

### Added
- `bee_cli` real implementations: `new` (project scaffolding), `generate controller/model`, `run` with `--watch` hot reload, `pack` (release build + copy to `dist/`)
- CLI unit tests for scaffolding and code generation (7 new tests)

### Fixed
- `bee_rust::init()` now gated behind the `logs` feature — reduced feature builds (e.g. `--no-default-features --features kv`) compile again
- Clippy `unnecessary_map_or` lint in `bee_kv::InMemoryKvStore::exists`
- `rustfmt.toml` removed nightly-only options that were silently ignored on stable; workspace now passes `cargo fmt --all --check`
- `bee_cli` binary `doc = false` to remove rustdoc output filename collision with `bee_rust`
- `hello` example port is now configurable via `PORT` env var

### Changed
- `bee-rust migrate` reports "not implemented" and exits non-zero (planned)
- README / README.en updated to describe actual CLI behavior

## [1.0.4] — 2026-07-29

### Added
- Security attack detection filter via `security-rust` (27 detectors)
- `SecurityFilter` with XSS, SQL injection, command injection, path traversal coverage
- `security` feature flag in `bee_rust` and `bee_router`

### Changed
- Updated README with security feature documentation
- Updated README with payment support section (WeChat Pay / Alipay)

### Fixed
- `bee_template` Tera raw identifier syntax for Rust 2024 edition

## [1.0.3] — 2026-07-29

### Added
- Initial workspace structure with 13 crates
- MVC routing with `Controller` trait and `Router`
- ORM with `QuerySet` builder and `Model` derive macro
- KV/Cache trait abstraction with Redis and Memory backends
- Session management with Memory/Redis backends
- Config management with INI/YAML/ENV support and hot-reload
- Template rendering via Tera
- Logging with tracing integration
- CLI scaffolding and code generation
- Search, Graph, Time-series engine trait stubs (drivers planned)

[1.0.4]: https://github.com/erikwang2013/bee-rust/compare/v1.0.3...v1.0.4
[1.0.3]: https://github.com/erikwang2013/bee-rust/releases/tag/v1.0.3
