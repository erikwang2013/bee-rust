# 更新日志

[简体中文](CHANGELOG.zh.md) · [English](CHANGELOG.md) · [한국어](CHANGELOG.ko.md) · [Русский](CHANGELOG.ru.md) · [Deutsch](CHANGELOG.de.md) · [Français](CHANGELOG.fr.md) · [Español](CHANGELOG.es.md) · [Português](CHANGELOG.pt.md) · [हिन्दी](CHANGELOG.hi.md) · [العربية](CHANGELOG.ar.md) · [বাংলা](CHANGELOG.bn.md) · [Bahasa Indonesia](CHANGELOG.id.md) · [日本語](CHANGELOG.ja.md)

> 版本策略：项目处于 1.x 期间，次版本可能包含破坏性 API 变更；如果对 `OrmError` 做穷举 match，请锁定精确版本。参见 1.3.0 与 1.6.0。

## [1.8.1] — 2026-12-28

### 修复
- `bee_cache`：`ProtectedCache` 按 key 串行化缓存写入与 `invalidate(key)`；失效会移除在途单飞，让失效后的新调用重新加载，因此与失效竞态的写入不会写回旧值，不同 key 也不再被互相抑制。
- `bee_router`：幂等中间件不再缓存带 `Cache-Control: no-store` / `private` / `no-cache` 的响应，缓存键纳入 `Accept` 与 `Content-Type`，存储响应时剥离 `Age`，并拒绝缓存中包含 `Set-Cookie` 或 `Vary` 的条目。

## [1.8.0] — 2026-12-28

### 新增
- `bee_cache`：`ProtectedCache` 包装 `Cache` 提供 cache-aside 的 `get_or_load(key, ttl, loader)`——按 key 的进程内单飞合并并发加载（防击穿），缺失值以负缓存标记写入（`negative_ttl` 默认 30s，防穿透），存储 TTL 按 `ttl_jitter` 抖动（默认 ±10%，防雪崩）；`invalidate(key)` 清理两种条目并用 epoch 校验避免与在途加载竞态写入旧值。条目使用保留键命名空间 `bee:protect:val:` / `bee:protect:neg:`；缓存后端错误会降级到 loader。
- `bee_orm`：SQLite、PostgreSQL、MySQL 的 `CheckedConn` 实现 `Db`，`Model` / `QuerySet` 操作（含 `create()` 回读）可在 `begin()` 事务中沿同一连接执行。`CheckedConn` 被丢弃时未提交事务仍会回滚：SQLite 同步回滚，PostgreSQL / MySQL 在当前 Tokio runtime 上派生尽力而为的 `ROLLBACK`（MySQL 无 runtime 时回退到连接池取出时 reset）。
- `bee_router`：可选幂等/重放中间件——`Router::idempotency(IdempotencyConfig::new(cache))` 对非 GET/HEAD 请求处理 `Idempotency-Key`。不透明缓存键包含方法、路径/查询、Host、Authorization、Cookie、幂等键与请求体；完成的 `2xx` 响应（body ≤ `max_body`，默认 1 MiB）按 `ttl`（默认 24h；含 `Set-Cookie` 或 `Vary` 的响应不缓存）保存，重试时重放并加 `X-Bee-Idempotency: replayed`。非法键返回 400，请求体超限（默认 2 MiB）返回 413，进程内并发的同键请求返回 409 `in-progress`；缓存操作受 `cache_timeout`（默认 2s）限制。

### 变更
- `bee_orm`：MySQL `CheckedConn` 用内部异步互斥锁保护连接，将多语句插入回读与事务控制串行在同一把锁下；SQLite `CheckedConn` 使用内部互斥锁以支持 `Db` 实现；PostgreSQL 转换辅助函数移到 `pool/postgres/convert.rs`（无 API 变化）。

### 限制
- `ProtectedCache` 单飞与幂等中间件的在途去重仅限单进程；多实例仍需 `RedisLock` 或粘性路由协调，否则仍可能并发执行同一加载/请求。`ProtectedCache::invalidate` 不提供跨进程缓存版本顺序。
- 幂等只缓存 `2xx` 响应，绝不缓存含 `Set-Cookie` 或 `Vary` 的响应；逐跳头、`Content-Length` 与 `Date` 在存储前剥离、重放时重建。仅识别 `Idempotency-Key` 头。
- SQLite `CheckedConn` 的 `Db` 调用仍是同步的，可能阻塞异步任务；MySQL 的 Drop 回滚需要活跃 Tokio runtime（否则由连接池下次取出时 reset 回滚）。

## [1.7.1] — 2026-12-28

### 安全
- 依赖刷新关闭 `cargo audit` 报告的问题：`serde_json` 1.0.157、`url` 2.5.9（`form_urlencoded` 1.2.3）、`quinn-proto` 0.11.19、`quinn-udp` 0.5.16，以及 `rusqlite` 0.43 / `r2d2_sqlite` 0.38 / `libsqlite3-sys` 0.40（内置 SQLite）。

### 变更
- `bee_orm`：SQLite `CheckedConn::query` 适配 rusqlite 0.43 的 `column_names()` 迭代器返回值。
- `bee_cache`：`MemoryCache` 清理触发改用 `is_multiple_of`（clippy）。

## [1.7.0] — 2026-12-27

### 新增
- `bee_router`：MVC 管线可直接挂载到路由——`Router::context(ContextConfig::new(cache, templates))` + `ns.controller(path, ctrl)` 为任意 HTTP 方法运行 Session 恢复、过滤器、`prepare` / `handle` / `finish` 与 Session 保存 / `Set-Cookie`；`ContextConfig` 携带 TTL、过滤器与 `CookieOptions`（`Secure` / `SameSite` / `Path`），`Context::with_cookie_options` 供手工调用 `dispatch` 时使用。
- `bee_orm`：`#[bee(index)]` / `#[bee(unique)]` 通过 `Model::indexes()` 输出 `IndexDef` 元数据，`migrate::create_table` / `sync` / `add_missing_columns` 创建 `{table}_{column}_idx` / `_uniq` 索引（SQLite / Postgres 用 `IF NOT EXISTS`，MySQL 查 `information_schema.statistics`；后补列在同一次运行中建索引）。
- `bee_config`：INI 加载按 runmode 段覆盖——`BEE_RUNMODE`（或 `[default]` 的 `runmode` 键）选中 `[dev]` / `[prod]` 段覆盖 `[default]`；新增 `#[config(crate = "…")]`，派生代码经重导出使用 `serde_json`，无需直接依赖。
- `bee_search`：`SearchEngine::search_scroll(index, query, keep_alive)` 与 `SearchResult::scroll_id` 暴露 Elasticsearch / OpenSearch 滚动游标（初始 `?scroll=` 请求、解析 `_scroll_id`、`scroll()` 续期）。
- `bee_tsdb` / `bee_graph`：`InfluxDB::with_token` 发送 `Authorization: Token …`；`Neo4j::with_basic_auth` 与 `ArangoDB::with_basic_auth` 发送 HTTP Basic 认证。
- `bee_rust`：为每个存储后端增加 feature 透传（`kv-redis*`、`kv-memcached`、`cache-redis*`、`cache-memcache`、`search-*`、`graph-*`、`tsdb-*`）；`full` 现包含 `search` / `graph` / `tsdb` crate。

### 安全
- `bee_session`：Session 缓存键加命名空间（`bee:sess:{id}`），Cookie 值不再能指向应用或响应缓存条目。
- `bee_router`：`is_safe_redirect_url` 拒绝反斜杠，封堵 `/\evil.com` 开放重定向绕过。
- `bee_orm`：`QuerySet::order_by` 校验 `column [ASC|DESC]` 并拒绝原始 SQL；`filter_contains` 转义 `%` / `_` / `!`（`ESCAPE '!'`）；Postgres 不支持的类型或解码失败返回 `QueryError` 而非静默读成 `NULL`。
- `bee_search`：ClickHouse 反引号转义文档 key 与索引名。
- `bee_tsdb` / `bee_graph`：认证服务器现在可访问（`InfluxDB` Token、`Neo4j` / `ArangoDB` Basic 认证）。

### 变更
- `bee_router`：过期 Session Cookie 不再持久化空 Session（写入数据前不写缓存也不发 `Set-Cookie`）；`MemoryCache` 每 256 次写入清理过期条目。
- `bee_orm`：SQLite 文件库每连接设置 `busy_timeout=5s` + `journal_mode=WAL`；`QuerySet` 执行 SQL 将 `LIMIT` / `OFFSET` 绑定为参数（Postgres 预编译缓存有界；`to_sql()` 保留字面量）。
- `bee_tsdb` / `bee_router`：QuestDB `write_batch` 拒绝混合 measurement / 列集合而非静默丢字段；latency 响应缓存键升为 128 位。
- `bee_cli`：`run --watch` 使用独立进程组并杀掉整组，旧应用不再占住端口。
- `bee_cache` / `bee_kv`：共享 Redis / Sentinel / Cluster 连接池与 Memcache 辅助函数集中到 `bee_cache::shared`；`bee_kv` 在 `redis` / `memcached` feature 下复用。

### 移除
- 删除 `bee_kv` 中重复的 Redis / Memcache 连接代码（改由 `bee_cache::shared` 提供）及其重复测试。

### 限制
- `SearchResult` 新增 `scroll_id` 字段——结构体字面量需补该字段。
- Postgres 数组、`uuid` 等不支持列类型现在读取出错而非返回 `NULL`，需在 SQL 中显式转换。
- `full` 包含 search / graph / tsdb crate，但存储驱动仍需单独开启。
- 配置仅支持 INI（`[default]` + 一个 runmode 段）；YAML / ENV / toml 从未实现。

## [1.6.2] — 2026-11-04

### 安全
- `examples/shortlink`：提交的锁文件现在解析到 `rustls` 0.23.46、`rustls-webpki` 0.103.16、`webpki-roots` 1.0.11 与 `tokio` 1.54.1，关闭 6 个 RUSTSEC 漏洞与 1 个 unsound 警告；`cargo audit` 报告 0 漏洞。

### 变更
- `bee_config`：`serde_json` 从 `[dependencies]` 移到 `[dev-dependencies]`——它仅被测试使用，不再进入发布依赖图。
- 站点：字体栈只使用免费/开源字体（Noto、JetBrains Mono、DejaVu 等）；移除了商业字体 PingFang、Hiragino、Microsoft YaHei、SFMono、Consolas 与 Georgia 回退项。

### 移除
- 未使用的 `docs/coin/` 捐赠图片与 RuFlo `install.sql` schema；代码、文档与 CI 均无引用。

### 站点
- 首页与版本日志新增 `Ctrl/Cmd+K` 客户端双语搜索。

## [1.6.1] — 2026-10-26

### 安全
- 依赖刷新关闭了 7 个 RUSTSEC 漏洞与 6 个 audit warning。`rustls` 0.23.46、`rustls-webpki` 0.103.16、`webpki-roots` 1.0.11、`ctutils` 0.4.4、`tokio` 1.54.1、`lru` 0.18.5、`yoke` / `yoke-derive` 0.8.4 替换受影响版本；`mysql_async` 0.37.1 与 `redis` 1.6 / `deadpool-redis` 0.23.1 移除了不再维护的 `rustls-pemfile`、`proc-macro-error2` 和旧 `lru` 依赖链。`cargo audit` 现在报告 0 漏洞、0 warning。

### 变更
- `bee_kv` / `bee_cache`：首个 Sentinel URL 现在同时为 master 连接提供 ACL 凭据、数据库、协议与 TLS（`SentinelNodeConnectionInfo`）；当 Sentinel URL 携带相同设置时，受 ACL 保护或仅允许 TLS 的 master 可直接使用。池中连接仍只 PING 回收、不校验角色。
- MySQL 驱动升级到 `mysql_async` 0.37 后行为不变，已在 MySQL 5.7.44 / 8.0.46 / 8.4.11 / 9.7.4 与 MariaDB 10.11.19 上验证。

## [1.6.0] — 2026-10-25

### 新增
- `bee_orm`：分片易用性——`#[bee(shard_key)]` 标记路由字段（最多一个；不允许放在 `ignore` 字段或 `auto` / `auto_now_add` / `auto_now` 这类数据库赋值字段上，因为路由发生在 insert 之前），`Model::shard_key()` 读取它（`None` / `NULL` 不可路由），`ShardedPools::for_model` 直接按实例路由而无需重复传键。`ShardedPools::all_shards()` 遍历已配置的连接池，`sync_all_parallel` 并发迁移全部「池 × 表分片」目标（已执行的 DDL 不会回滚）。
- `bee_orm`：用 `OrmError::ShardError` 区分分片误用与查询失败；`OrmError` 现在标注 `#[non_exhaustive]`——外部 match 需要通配分支。
- `bee_orm`：跨后端统一的 `PoolStatus`，sqlite / postgres / mysql 连接池均提供 `pool_status()`（mysql 不暴露统计，`size` / `available` 为 `None`）；新增 `TimedDb` 包装器上报慢查询。criterion 基准覆盖路由哈希与 QuerySet SQL 渲染。
- `bee_kv` / `bee_cache`：`RedisLock::acquire(key, ttl, wait)` 在上限内每 50ms 重试一次；`RedisPoolStatus` / `pool_status()` 提供 crate 自有的池快照；`redis-tls` feature 支持 `rediss://` 连接，ACL 凭据随 URL 传入。
- `bee_kv` / `bee_cache`：`redis-sentinel` / `redis-cluster` feature 新增 Sentinel 存储/缓存（`RedisSentinelStore`、`RedisSentinelCache`）与 Cluster 存储/缓存（`RedisClusterStore`、`RedisClusterCache`）；Cluster 的 `mget` / `mset` 拆成单键命令，避免 `CROSSSLOT`。
- 新增 `examples/sharding` 与 `examples/redis-lock`；CI 会编译两个示例与基准，MySQL 矩阵固定 9.7.4，并保留 MariaDB job。
- `bee_router`：opt-in 的 GET/HEAD 延迟预算与缓存降级——`Router::latency(LatencyConfig::new(cache))` 默认总预算 6ms（4ms handler + 2ms 预留），缓存 ≤64KiB 的 public GET 200 响应，超时后重放（`X-Bee-Cache: stale`、`Age`）或返回 504；超时 GET 会在有界后台任务中继续执行以预热缓存；`LatencyStats` 提供计数与近似 P50/P99。写请求保持 30s/408。

### 变更
- `OrmError` 标注 `#[non_exhaustive]`，分片失败改报 `ShardError`（原为 `QueryError`）；下游 match 需要补通配分支。

### 限制
- Sentinel：池中到 master 的连接只用 `PING` 回收，不校验角色，因此故障转移后若旧 master 仍以副本身份可连，连接池可能继续使用旧连接。受 `deadpool-redis` 0.18 的 `Config::from_urls` 限制，master 连接也不会带上 Sentinel URL 中的 ACL 凭据或 TLS（那些只作用于 Sentinel 节点）；受 ACL 保护或仅允许 TLS 的 master 需直连。
- Cluster：命令不受 `RedisOptions::response_timeout` 限制——`deadpool-redis` 0.18 没有暴露该设置；checkout / create / recycle 仍分别有 30s / 5s / 5s 上限。
- 延迟预算：仅 GET/HEAD。deadline 只约束响应，不取消服务端工作——SQLite 阻塞查询无法中止，Postgres/MySQL/Redis 命令会继续执行。缓存只接受 public 响应，TTL 内可能 stale，写请求不会失效缓存；仅缓存 exact-size ≤64KiB 的 body；`MemoryCache` 无容量上限。长轮询/流式 GET 应使用未启用 `latency` 的 Router。

## [1.5.0] — 2026-10-25

### 新增
- `bee_orm`：支持 MySQL 5.7 与 MariaDB 10.11+——CI 矩阵覆盖 5.7 / 8.0 / 8.4 / 9.x，并新增 MariaDB job；集成测试按服务端识别差异（MariaDB 的 JSON 报告为 LONGTEXT，且强制执行列级 `REFERENCES`；MySQL 5.7/8.x 解析后忽略）。
- `bee_orm`：MySQL 上的 `Model::create` 现在用模型的 `columns()` 元数据跳过每次 insert 的 `information_schema` 探测；没有元数据的手写模型保留旧探测。该提示是权威的——schema 与模型漂移不支持。
- `bee_orm::shard`：`ShardedPools::{pools, pool, len, is_empty}` 暴露已配置的分片，便于运维；`ShardHandle` 转发自增提示。
- `bee_kv` / `bee_cache`：`status()` 池指标；公开 `RedisOptions`（`max_size`、`response_timeout`）与 `with_options`；`RedisLock::try_lock_with_watchdog` 自动续期到 release/drop（watchdog TTL 至少 30ms）。
- 内部：文档一致性 CI（`scripts/check-docs.sh`）、社交预览生成脚本、测试夹具从 `tests/mod.rs` 拆出。

## [1.4.0] — 2026-10-25

### 新增
- `bee_orm`：兼容 MySQL 8.0 / 8.4 / 9.x，由 CI 矩阵验证。MySQL 9 强制执行列级 `REFERENCES`（8.0/8.4 解析后忽略），建表时先建被引用表。
- `bee_orm`：`shard::{ShardedPools, HashRouter, ShardRouter}`——数据库与表两级 key-required 哈希分片；不支持跨分片查询/事务。
- `bee_kv` / `bee_cache`：Redis 真实连接池（`deadpool-redis`）与 `bee_kv::RedisLock`（`SET NX PX` + Lua 释放）。

## [1.3.0] — 2026-10-13

### 修复
- `bee_tsdb` / `bee_graph`：单独启用某一个后端特性时编译不过——共享的 `http_client` 辅助函数原本住在特性门控的 `influxdb` / `neo4j` 模块里，只开 `iotdb` / `questdb` / `arangodb` / `nebulagraph` 时会 unresolved import；现已抽到各自 crate 的 `crate::http`（按实际使用它的后端做 `cfg` 门控），每个单开后端特性均可独立编译——特性矩阵已逐项重跑通过
- `bee_router`：可选 `security` 特性迁移到 **security-rust 4.0.0**——`Scanner` / `DetectionResult` / `AttackCategory` / `Severity` 与 1.x 同形，bee_router 侧零源码改动；能力面扩大：内建检测器 32 个（新增 `format_string`、`log4shell`、HPP、`formula_injection`、reDoS），检测器改为强/弱分档（弱信号固定为 `Severity::Low`），新增 `Scanner::assess`。过滤器仍按「有命中即拦」决策，**弱信号（如重复查询参数）现在同样会被拦截**——已无注入自定义 scanner 的入口，需放行请自建 Filter 包 `SecurityFilter::scanner()`；依赖图里由「1.x + 4.x 并存」收敛为单独一份 4.0.0；文档同步
- 重复实现合并：`bee_tsdb` / `bee_graph` / `bee_search` 各自的连接与错误映射辅助函数只留一份（后端名改由调用点传入，报错文案不变；`aggregation_fn` 挪到 `bee_tsdb` 的 lib）、`bee_graph` 的 `backtick` / `esc` 归入其 `http` 模块、`bee_orm` 抽出 `dedup_pk_values` / `index_rows_by` 与 `migrate` 的外键子句、`bee_session::refresh` 改为复用 `load`、`bee_config` 的 `watch_path` 收编剩余的 `wait_for_change` 调用路径；`bee_search` 的报错找回后端名；`bee_kv` 的测试 stub 收为测试模块私有
- 公开 API 移除（故此版走次版本位）：`Context::set_params` / `param`、`SecurityFilter::with_scanner`、`Traversal::edge_labels` → `edge_label: Option<String>`（三个后端本就只取首个标签，行为不变）、`GraphError::EdgeNotFound`、`ConfigError::ParseError` / `TypeMismatch`、`bee_config::watch_path_timeout`、`bee_logs::Logger::async_`（`init()` 从未读取的假开关）——全部零调用
- 僵尸依赖移除：`bee_router`（`tracing` / `http` / `bee_config` / `bee_logs`）、`bee_session`（`async-trait`）、`bee_config_macro`（`proc-macro2`），以及 `bee_tsdb` / `bee_graph` / `bee_search` 中与 [dependencies] 重复的 dev `serde`

## [1.2.3] — 2026-10-06

### 修复
- `bee_cli`：脚手架不再生成无法编译的项目——`new` 模板依赖名笔误（`bee-rust` 无法解析，发布名为 `bee_rust`）、控制器模板缺 `#[async_trait]` 且用了私有的 `RouterError` 根路径；新增 `BEE_CLI_E2E` 门控测试：真实生成项目并 `cargo check` 端到端钉住
- 文档：api 控制器示例修为可编译形态（自带 `async-trait` 依赖、`bee_rust::bee_router::context::RouterError`）；补记只依赖 `bee_rust` 时的 `#[bee(crate = "bee_rust::bee_orm")]` 写法、`{name}` 路由语法与 `ns` 空前缀规则、`create()` 用法；修复孟加拉语 api 文档中混入的一处韩文片段
- `examples/shortlink`：500 细节改走日志（响应体只留泛化信息）、URL 校验拒空 authority 与控制字符、`create_link` / `add_tag` 改用 `Model::create()`（302 热路径的 Click 插入保留 `insert()`）

## [1.2.2] — 2026-10-06

### 新增
- `bee_orm`：`Model::create() -> Result<Self>`——插入并返回完整实例，数据库分配的 auto 主键已填充（sqlite / postgres 走 `INSERT … RETURNING *`，mysql 走 `LAST_INSERT_ID()` + 回查）；`insert()` 语义不变，仍返回受影响行数
- `bee_orm`：`#[bee(crate = "…")]` 属性——指定派生展开所用的 ORM 路径（只依赖 `bee_rust` 元 crate 时写 `#[bee(crate = "bee_rust::bee_orm")]`）；省略时展开逐字节不变
- 8 个带 feature 门控公共模块的 crate 补齐 docs.rs 构建配置（`all-features = true`）——后端 feature 的文档页与 derive 属性表此前在 docs.rs 上不可见

## [1.2.1] — 2026-10-06

### 新增
- `bee_orm`：opt-in feature 门控的日期 / Decimal 字段——`chrono`（`NaiveDate` / `NaiveDateTime` / `DateTime<Utc>`）与 `rust_decimal`（`Decimal`）在三后端映射为 `Date` / `DateTime` / `DateTimeTz` / `Decimal` SQL 类型；`bee_rust` 以 `orm-chrono` / `orm-rust_decimal` 转发（不在 `full` 内）
- `bee_orm`：上述类型的语义边界如实记录——sqlite 一律 TEXT 存储（`typeof` = `text`；声明 DECIMAL 会得到 NUMERIC 亲和并把 `"1.50"` 静默变成 REAL 1.5），mysql 保持 `datetime(6)` / `timestamp(6)` 微秒（TIMESTAMP 读回为 UTC，DATETIME 保持 naive），pg `numeric` 超 29 位有效精度读回 `NULL`；`NaiveTime` / `DateTime<Local>` / `FixedOffset` 与纳秒精度属范围外，需 `#[bee(sql_type = "…")]`；feature 关闭时该模型报 E0277 编译错

### 修复
- `bee_orm`：多对多缺失关系提示改为按目标**类型名**拼写（`#[bee(m2m(Author))]`），不再拼表名——改过名的表也能直接复制使用
- CI：`rust-toolchain` 补显式 `toolchain: stable` 输入；无 feature 配置下 `clippy --all-targets` 失败的两个测试文件加了文件级 cfg 门（bee_cache / bee_kv），`bee_orm` 的 m2m doctest 改为后端无关；CLI `migrate` 端到端测试的内层构建改为在线（离线只在热本地缓存下通过），并以 `BEE_CLI_E2E=1` 接入 CI

## [1.2.0] — 2026-10-06

### 新增
- `bee_orm`：ORM 端到端可用——类型化 `Value` 绑定参数（Null / Bool / Int / Float / Text / Bytes）、`#[derive(Model)]` 支持 `#[bee(table / column / pk / auto / ignore)]`、模型 `insert` / `update` / `delete`，以及 `QuerySet` 执行层（`all` / `one` / `count` / `exists` / `update` / `delete`）
- `bee_orm`：三后端连接池（`pool::{sqlite, postgres, mysql}::Pool`）——`connect(dsn, max_size)`、`get()` → `CheckedConn`、`query` / `execute`、`status()`，事务用 `begin` / `commit` / `rollback`；事务中途被 drop 的连接在 sqlite 与 postgres 上自动回滚
- `bee_orm`：新增 `postgres-tls` feature（PostgreSQL TLS，内置 Mozilla 根证书）；postgres 池加固——30s 等待 / 10s 建连超时与预编译语句缓存
- `bee_orm`：模型生命周期增强——`#[bee(auto_now_add)]` / `#[bee(auto_now)]` 自动时间戳、`#[bee(soft_delete)]` 软删除（delete 改为翻转标记，`with_deleted()` / `hard_delete()` 可绕过）、insert/update/delete 钩子、`Model::insert_many` 批量插入（999 参数分批，非事务），以及 `QuerySet::filter_in` 与 `sum` / `avg` / `min` / `max` 聚合
- `bee_orm`：非破坏性迁移——`migrate::{create_table, add_missing_columns, sync}` 按方言生成 DDL（sqlite `AUTOINCREMENT` / postgres `IDENTITY` / mysql `AUTO_INCREMENT`），只建表与补列，绝不删除或修改既有列
- `bee_orm`：外键关系——`#[bee(fk = Target)]`（配合 `#[bee(sql_type = "…")]`）生成 FK DDL，`rel::{fk_column_to, belongs_to, children, children_for}` 提供读取；强制力因后端而异：postgres 与 sqlite（bundled 构建）强制，mysql 忽略 inline `REFERENCES`（round 5+ 的 gap）
- `bee_orm`：多对多关系——`#[bee(m2m(Target))]` 声明关系，`m2m::{attach, detach, related, related_for, related_ids}` 读写，join 表由 `create_table` / `sync` 自动创建（`add_missing_columns` 不触碰）
- `bee_orm`：JSON 列——`serde_json::Value` 字段按后端映射为 `TEXT` / `JSONB` / `JSON`；NULL 语义诚实：SQL `NULL` 解码为 `None`，存储的 JSON `null` 文档解码为 `Some(Json::Null)`
- `bee_orm`：MySQL 表级外键 opt-in——`MigrateOptions { table_level_fk }` 配合 `sync_with` / `create_table_with` / `add_missing_columns_with`；默认关闭，已有孤儿数据会让 `ADD CONSTRAINT` 报错而非静默跳过
- `bee_orm`：`Pool::connect_tls_with` 支持自定义 `rustls::ClientConfig`，并重导出 `bee_orm::rustls` 保证版本一致；`connect_tls` 仍用内置 webpki 根证书
- `bee_rust`：四个转发 feature——`orm-sqlite` / `orm-postgres` / `orm-postgres-tls` / `orm-mysql` 通过 `bee_rust` 转发对应 `bee_orm` 后端（均不在 `full` 内）
- `bee_cli`：`bee-rust migrate init` 生成 `src/bin/bee_migrate.rs`（已存在则拒绝覆盖），`bee-rust migrate run` 通过 `cargo run --bin bee_migrate` 执行
- `bee_kv` / `bee_cache`：Redis 后端断线可恢复——底层 `ConnectionManager` 按需重连（无后台线程），指数退避 + 抖动（撞上断线的那条命令报错，下一条自动等待新连接）
- `bee_kv` / `bee_cache`：memcached 后端（bee_kv 的 `MemcacheStore`、bee_cache 的 `MemcacheCache`）；`incr` 先建计数器再增减，无符号计数器在 0 封底，TTL 0 等价删除

### 变更
- bee_orm 的迁移、关系（含多对多）、`bee-rust migrate` 子命令、Redis / Memcached 后端与 `bee_rust` 的 ORM 转发 feature，在文档中均不再标注为「计划中」
- 文档中 search / graph / tsdb 驱动不再标注为「计划中 / trait stub」，而是已实现（opt-in feature）；同时修正了旧示例的类型名与连接方式（`ElasticsearchEngine` / `Neo4jDB` 并不存在、`bolt://` 写错）

## [1.1.5] — 2026-09-25

### 新增

- 另 11 个语言的精简版 crates.io README：`docs/crates-readme.{ja,ko,ru,de,fr,es,pt,hi,ar,bn,id}.md`。crates.io 页面顶部的语言入口改指向这些文件，不再指向完整版仓库 README——各语言读者拿到的都是同一份面向开发者的短文。

## [1.1.4] — 2026-09-25

### 变更

- crates.io 页面（`docs/crates-readme.md`）改为中英双语：英文在上、中文在下。crates.io 每个 crate 只能渲染一份 README，也不支持站内切语言，这样国际开发者首屏即可读到英文，中文内容也不必离开同一页面。

## [1.1.3] — 2026-09-25

### 新增

- crates.io 页面（`docs/crates-readme.md`）新增 13 语言入口，指向仓库内的各语言 README

### 修复

- `docs/api.*`：11 个译本缺少指向中文原版 `api.md` 的链接
- `docs/CHANGELOG.zh.md` 与 `docs/CONTRIBUTING.zh.md` 是各自文档族中唯一没有自链接的文件

## [1.1.2] — 2026-09-24

### 新增

- `docs/crates-readme.md`：crates.io 页面专用 README——安装、可运行示例（取自 `examples/hello`，由其 E2E 测试覆盖）、feature 开关表、子 crate 一览
- `scripts/publish.sh`：逐个发布工作区 crate，跳过已上传的，并在被限流时按 crates.io 返回的重试时间等待

### 修复

- 测试套件无法编译（`cargo test --workspace` 在 main 上失败）：`bee_router` 集成测试中 `Submit` 缺少 `Serialize`（该结构体作为 `Json` 响应返回）、两个辅助函数缺少 `Router::build()`、8 处 `status_line` 调用缺少 `&`
- `hello` 示例测试引用了错误的 `CARGO_BIN_EXE` 名称——二进制 target 保留连字符（`CARGO_BIN_EXE_hello-bee`）
- `hello` 模板自动转义测试断言 `&#39;`，而 tera 实际输出 `&#x27;`；转义行为本身是正确的
- `bee_cli` 中的 Clippy `manual_split_once` 与 `manual_range_contains` lint；`bee_router` 集成测试中未使用的 import

### 变更

- 所有 crate 现已带有 `readme` 与 `repository` 元数据——此前 crates.io 页面均不渲染 README，且有 6 个 crate 完全缺少 `repository`
- `examples/hello` 标记 `publish = false`：它作为 E2E 测试载体保留在工作区内，但不再发布到 crates.io

## [1.0.6] — 2026-08-07

### 新增

- `bee_cli` 真实实现：`new`（项目脚手架）、`generate controller/model`、带 `--watch` 热重载的 `run`、`pack`（release 构建 + 复制到 `dist/`）
- CLI 脚手架与代码生成的单元测试（新增 7 个测试）

### 修复

- `bee_rust::init()` 现由 `logs` feature 门控——精简 feature 构建（如 `--no-default-features --features kv`）重新可编译
- 修复 `bee_kv::InMemoryKvStore::exists` 中的 Clippy `unnecessary_map_or` 警告
- 移除 `rustfmt.toml` 中在 stable 上被静默忽略的 nightly-only 选项；工作区现可通过 `cargo fmt --all --check`
- `bee_cli` 二进制设置 `doc = false`，消除与 `bee_rust` 的 rustdoc 输出文件名冲突
- `hello` 示例端口现可通过 `PORT` 环境变量配置

### 变更

- `bee-rust migrate` 报告"未实现"并以非零码退出（规划中）
- README / README.en 更新为描述真实的 CLI 行为

## [1.0.4] — 2026-07-29

### 新增

- 基于 `security-rust` 的安全攻击检测过滤器（27 个检测器）
- `SecurityFilter`，覆盖 XSS、SQL 注入、命令注入、路径穿越
- `bee_rust` 与 `bee_router` 中的 `security` feature 标志

### 变更

- 更新 README，加入安全特性文档
- 更新 README，加入打赏支持区块（微信支付 / 支付宝）

### 修复

- `bee_template` 适配 Rust 2024 edition 的 Tera 原始标识符语法

## [1.0.3] — 2026-07-29

### 新增

- 包含 13 个 crate 的初始工作区结构
- 带 `Controller` trait 与 `Router` 的 MVC 路由
- 带 `QuerySet` 构建器与 `Model` 派生宏的 ORM
- 带 Redis 与 Memory 后端的 KV/Cache trait 抽象

[1.0.4]: https://github.com/erikwang2013/bee-rust/compare/v1.0.3...v1.0.4
[1.0.3]: https://github.com/erikwang2013/bee-rust/releases/tag/v1.0.3
