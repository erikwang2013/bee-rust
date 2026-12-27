/* Bee Rust site — curated release history (source: docs/CHANGELOG.zh.md + CHANGELOG.md) */
window.BeeChangelog = [
  {
    version: '1.8.1', date: '2026-12-28', tag: 'latest',
    zh: {
      title: '缓存失效竞态与幂等响应头',
      summary: 'bee_cache::ProtectedCache 改为按 key 串行化缓存写入与 invalidate，失效会终止在途 singleflight；bee_router 幂等中间件尊重 Cache-Control no-store/private/no-cache，缓存键纳入 Accept/Content-Type，并剥离 Age。',
      items: [
        'bee_cache：ProtectedCache 按 key 串行化缓存写入与 invalidate(key)；失效会终止在途 singleflight，让失效后的新调用重新加载，竞态写入不再写回旧值，且不同 key 不再互相抑制。',
        'bee_router：幂等中间件不再缓存带 Cache-Control no-store/private/no-cache 的响应，缓存键纳入 Accept 与 Content-Type，存储响应时剥离 Age，并拒绝缓存包含 Set-Cookie 或 Vary 的条目。',
        '测试总数更新为 539。'
      ]
    },
    en: {
      title: 'Cache invalidation races and idempotency headers',
      summary: 'bee_cache::ProtectedCache now serializes cache stores and invalidate per key, retiring in-flight singleflight on invalidation; bee_router idempotency respects Cache-Control no-store/private/no-cache, adds Accept/Content-Type to the cache key, and strips Age.',
      items: [
        'bee_cache: ProtectedCache serializes cache stores and invalidate(key) per key; invalidation retires the in-flight singleflight so later callers start a fresh load, racing stores cannot write stale data back, and unrelated keys are no longer suppressed.',
        'bee_router: idempotency no longer caches responses with Cache-Control no-store/private/no-cache, includes Accept and Content-Type in the scoped cache key, strips Age from stored responses, and rejects cached entries containing Set-Cookie or Vary.',
        'Test count updated to 539.'
      ]
    }
  },
  {
    version: '1.8.0', date: '2026-12-28', tag: 'guards',
    zh: {
      title: '缓存三防、事务连接与幂等回放',
      summary: 'bee_cache::ProtectedCache 提供 cache-aside 单飞加载、负缓存、TTL 抖动与 epoch 失效；ORM CheckedConn 实现 Db，可在 begin() 事务内执行 Model/QuerySet 并在 drop 时回滚；bee_router 新增幂等回放中间件，按 Idempotency-Key 重放 2xx 响应。',
      items: [
        'bee_cache：ProtectedCache 的 get_or_load 提供按 key 单飞（singleflight）、负缓存（默认 30s）、TTL 抖动（默认 ±10%）、invalidate epoch 失效，并保留 bee:protect: 命名空间。',
        'bee_orm：CheckedConn 实现 Db，Model/QuerySet 操作可在 begin() 事务内执行；drop 回滚——SQLite 同步，PostgreSQL/MySQL 在 Tokio 运行时尽力而为，MySQL 以连接池重置兜底；MySQL 多语句操作在单锁下串行；跨分片事务仍不支持。',
        'bee_router：Router::idempotency(IdempotencyConfig::new(cache)) 启用幂等回放中间件：按 Idempotency-Key 与 Host/Auth/Cookie/body 计算哈希作用域缓存键，2xx 响应回放，非法/冲突请求返回 400/409/413，cache_timeout 控制记录有效期。',
        '测试总数更新为 530。'
      ]
    },
    en: {
      title: 'Cache guards, transactions, and idempotency replay',
      summary: 'bee_cache::ProtectedCache adds cache-aside singleflight loading, negative caching, TTL jitter, and epoch invalidation; ORM CheckedConn implements Db so Model/QuerySet run inside begin() transactions and roll back on drop; bee_router adds idempotent replay middleware keyed by Idempotency-Key for 2xx responses.',
      items: [
        'bee_cache: ProtectedCache get_or_load provides per-key singleflight, negative caching (default 30s), TTL jitter (default ±10%), and invalidate epoch invalidation, reserving the bee:protect: namespace.',
        'bee_orm: CheckedConn implements Db so Model/QuerySet operations run inside begin() transactions; drop rolls back — synchronously on SQLite, best-effort on the Tokio runtime for PostgreSQL/MySQL, with MySQL pool reset as fallback; MySQL serializes multi-statement operations under one lock; cross-shard transactions remain unsupported.',
        'bee_router: Router::idempotency(IdempotencyConfig::new(cache)) enables idempotent replay middleware: it hashes Idempotency-Key with Host/Auth/Cookie/body into a scoped cache key, replays 2xx responses, returns 400/409/413 for invalid or conflicting requests, and bounds records with cache_timeout.',
        'Test count updated to 530.'
      ]
    }
  },
  {
    version: '1.7.1', date: '2026-12-28', tag: 'audit',
    zh: {
      title: '依赖审计刷新与 SQLite 驱动升级',
      summary: 'cargo audit 标记的 serde_json、url、quinn-proto、quinn-udp 与 rusqlite（libsqlite3-sys）升级到修复版本；SQLite 适配 rusqlite 0.43 的 column_names() 迭代器返回。',
      items: [
        '依赖刷新：serde_json 1.0.157、url 2.5.9（form_urlencoded 1.2.3）、quinn-proto 0.11.19、quinn-udp 0.5.16、rusqlite 0.43 / r2d2_sqlite 0.38 / libsqlite3-sys 0.40，关闭 cargo audit 报告的问题。',
        'bee_orm：SQLite CheckedConn::query 适配 rusqlite 0.43 的 column_names() 迭代器返回。',
        'bee_cache：MemoryCache 清理触发改用 is_multiple_of（clippy）。'
      ]
    },
    en: {
      title: 'Dependency audit refresh and SQLite driver upgrade',
      summary: 'cargo audit flagged serde_json, url, quinn-proto, quinn-udp, and rusqlite (libsqlite3-sys) are bumped to patched releases; SQLite adapts to rusqlite 0.43 iterator-returning column_names().',
      items: [
        'Dependency refresh: serde_json 1.0.157, url 2.5.9 (form_urlencoded 1.2.3), quinn-proto 0.11.19, quinn-udp 0.5.16, and rusqlite 0.43 / r2d2_sqlite 0.38 / libsqlite3-sys 0.40 close cargo audit findings.',
        'bee_orm: SQLite CheckedConn::query adapts to rusqlite 0.43 column_names() iterator return.',
        'bee_cache: MemoryCache sweep trigger uses is_multiple_of (clippy).'
      ]
    }
  },
  {
    version: '1.7.0', date: '2026-12-27', tag: 'mvc',
    zh: {
      title: 'MVC 管线接通与安全审计加固',
      summary: 'Controller/Session/Filter 管线接入路由，ORM 支持索引与唯一约束，SQLite 启用 WAL 与 busy_timeout，会话键隔离、开放重定向封堵、HTTP 驱动认证与共享 Redis/Memcache 连接层。',
      items: [
        'bee_router：Router::context(ContextConfig) + ns.controller 挂载控制器，运行完整 Session / Filter / dispatch 管线；新增 CookieOptions（Secure / SameSite / Path）与 Context::with_cookie_options。',
        'bee_orm：#[bee(index)] / #[bee(unique)] + Model::indexes()，迁移自动创建索引（SQLite/Postgres IF NOT EXISTS，MySQL 查 information_schema）；SQLite 文件池启用 busy_timeout=5s + WAL；order_by 校验、filter_contains 转义、LIMIT/OFFSET 参数绑定；Postgres 不支持列类型改为报错。',
        'bee_config：INI 支持 [default] + runmode 段覆盖与 #[config(crate = "…")]；bee_search：ES/OpenSearch scroll 分页（search_scroll / scroll_id）；InfluxDB Token 认证与 Neo4j / ArangoDB Basic 认证；bee_rust 增加 kv-* / cache-* / search-* / graph-* / tsdb-* feature 透传，full 包含 search/graph/tsdb crate。',
        '安全：Session 缓存键加 bee:sess: 命名空间；is_safe_redirect_url 拒绝反斜杠封堵 /\evil.com；ClickHouse 反引号转义；order_by / LIKE 注入面收紧；bee_cache 与 bee_kv 的 Redis/Memcache 连接层合并到 bee_cache::shared。',
        'bee_cli run --watch 使用独立进程组并杀掉整组；MemoryCache 定期清理过期条目；latency 响应缓存 key 升至 128 位；测试总数更新为 492。'
      ]
    },
    en: {
      title: 'MVC pipeline live and security hardening',
      summary: 'The Controller/Session/Filter pipeline is now wired to the router, ORM gains indexes and unique constraints, SQLite enables WAL + busy_timeout, sessions are namespaced, open redirects are closed, HTTP drivers authenticate, and Redis/Memcache plumbing is shared.',
      items: [
        'bee_router: mount controllers with Router::context(ContextConfig) + ns.controller, running the full Session / Filter / dispatch pipeline; new CookieOptions (Secure / SameSite / Path) and Context::with_cookie_options.',
        'bee_orm: #[bee(index)] / #[bee(unique)] + Model::indexes(); migrations create indexes (SQLite/Postgres IF NOT EXISTS, MySQL via information_schema); SQLite file pools enable busy_timeout=5s + WAL; order_by validation, filter_contains escaping, bound LIMIT/OFFSET; Postgres unsupported column types now error.',
        'bee_config: INI supports a [default] + runmode section overlay and #[config(crate = "…")]; bee_search: ES/OpenSearch scroll paging (search_scroll / scroll_id); InfluxDB token auth and Neo4j / ArangoDB Basic auth; bee_rust gains kv-* / cache-* / search-* / graph-* / tsdb-* pass-throughs and full includes the search/graph/tsdb crates.',
        'Security: session cache keys are namespaced (bee:sess:), is_safe_redirect_url rejects backslashes closing /\evil.com, ClickHouse escapes backticks, order_by / LIKE injection surfaces are closed; bee_cache and bee_kv share the Redis/Memcache plumbing in bee_cache::shared.',
        'bee_cli run --watch kills the whole process group; MemoryCache sweeps expired entries; the latency response-cache key is 128 bits; test count is now 492.'
      ]
    }
  },
  {
    version: '1.6.2', date: '2026-11-04', tag: 'hardening',
    zh: {
      title: '审计清零与字体授权整理',
      summary: '示例锁文件关闭 6 个 RUSTSEC 漏洞与 1 个 unsound 警告；bee_config 移除多余的 serde_json 运行时依赖；站点字体全部换成免费/开源字体，并新增 Ctrl/Cmd+K 双语搜索。',
      items: [
        'examples/shortlink：提交的锁文件升级 rustls 0.23.46、rustls-webpki 0.103.16、webpki-roots 1.0.11、tokio 1.54.1，关闭 6 个 RUSTSEC 漏洞与 1 个 unsound 警告；cargo audit 报告 0 漏洞。',
        'bee_config：serde_json 从 dependencies 移到 dev-dependencies——仅测试使用，不再进入发布依赖图。',
        '站点：字体栈只使用免费/开源字体（Noto、JetBrains Mono、DejaVu 等），移除 PingFang、Hiragino、Microsoft YaHei、SFMono、Consolas、Georgia 等商业字体回退。',
        '移除未使用的 docs/coin/ 捐赠图片与 RuFlo install.sql schema；首页与版本日志新增 Ctrl/Cmd+K 客户端双语搜索。'
      ]
    },
    en: {
      title: 'Zero audit findings and font licensing cleanup',
      summary: 'The example lockfile closes 6 RUSTSEC vulnerabilities and 1 unsound warning; bee_config drops an unused runtime serde_json dependency; site fonts are now free/open only, with a new Ctrl/Cmd+K bilingual search.',
      items: [
        'examples/shortlink: the committed lockfile upgrades rustls 0.23.46, rustls-webpki 0.103.16, webpki-roots 1.0.11, and tokio 1.54.1, closing 6 RUSTSEC vulnerabilities and 1 unsound warning; cargo audit reports 0 vulnerabilities.',
        'bee_config: serde_json moves from dependencies to dev-dependencies — it is only used by tests and no longer enters the published dependency graph.',
        'Site: font stacks now use only free/open fonts (Noto, JetBrains Mono, DejaVu, and similar); proprietary PingFang, Hiragino, Microsoft YaHei, SFMono, Consolas, and Georgia fallbacks were removed.',
        'Unused docs/coin/ donation images and the RuFlo install.sql schema were removed; the homepage and changelog gain Ctrl/Cmd+K client-side bilingual search.'
      ]
    }
  },
  {
    version: '1.6.1', date: '2026-10-26', tag: 'security',
    zh: {
      title: '依赖升级与安全审计清零',
      summary: '升级 rustls、tokio、mysql_async、redis 等依赖，关闭 7 个 RUSTSEC 漏洞与 6 个 audit warning；Sentinel master 继承首个 Sentinel URL 的 ACL / DB / 协议 / TLS；cargo audit 0/0。',
      items: [
        '依赖刷新关闭 7 个 RUSTSEC 漏洞与 6 个 audit warning：rustls 0.23.46、rustls-webpki 0.103.16、webpki-roots 1.0.11、ctutils 0.4.4、tokio 1.54.1、lru 0.18.5、yoke / yoke-derive 0.8.4。',
        'mysql_async 0.37.1 与 redis 1.6 / deadpool-redis 0.23.1 移除不再维护的 rustls-pemfile、proc-macro-error2 与旧 lru 依赖链；cargo audit 现在报告 0 漏洞、0 warning。',
        'bee_kv / bee_cache：首个 Sentinel URL 现在也为 master 连接提供 ACL 凭据、数据库、协议与 TLS（SentinelNodeConnectionInfo）；ACL 或 TLS 限制的 master 只要 Sentinel URL 带相同设置即可使用。池中连接仍只 PING 回收、不校验角色。',
        'MySQL 驱动升级到 mysql_async 0.37 行为不变，已在 MySQL 5.7.44 / 8.0.46 / 8.4.11 / 9.7.4 与 MariaDB 10.11.19 上验证。'
      ]
    },
    en: {
      title: 'Dependency refresh, zero audit findings',
      summary: 'rustls, tokio, mysql_async, redis, and more are upgraded, closing 7 RUSTSEC vulnerabilities and 6 audit warnings; the Sentinel master inherits the first Sentinel URL ACL / DB / protocol / TLS; cargo audit is 0/0.',
      items: [
        'The dependency refresh closes 7 RUSTSEC vulnerabilities and 6 audit warnings: rustls 0.23.46, rustls-webpki 0.103.16, webpki-roots 1.0.11, ctutils 0.4.4, tokio 1.54.1, lru 0.18.5, and yoke / yoke-derive 0.8.4.',
        'mysql_async 0.37.1 and redis 1.6 / deadpool-redis 0.23.1 remove the unmaintained rustls-pemfile, proc-macro-error2, and old lru chains; cargo audit now reports 0 vulnerabilities and 0 warnings.',
        'bee_kv / bee_cache: the first Sentinel URL now also supplies the master connection ACL credentials, database, protocol, and TLS (SentinelNodeConnectionInfo); an ACL-protected or TLS-only master works when its Sentinel URL carries the same settings. Pooled connections are still only PING-recycled, not role-checked.',
        'The mysql_async 0.37 driver upgrade leaves observable behavior unchanged and was verified against MySQL 5.7.44 / 8.0.46 / 8.4.11 / 9.7.4 and MariaDB 10.11.19.'
      ]
    }
  },
  {
    version: '1.6.0', date: '2026-10-25', tag: 'latency',
    zh: {
      title: '分片易用性、Redis HA 与可观测性',
      summary: 'ORM 新增 #[bee(shard_key)] / for_model / 并发迁移，统一连接池状态与慢查询计时；Redis 增加有界等待锁、TLS/ACL、Sentinel 与 Cluster 后端；CI 覆盖示例与基准。',
      items: [
        '#[bee(shard_key)] 标记路由字段，Model::shard_key 读取；ShardedPools::for_model 按实例路由，all_shards 遍历池，sync_all_parallel 并发迁移全部池 × 表分片（已执行的 DDL 不回滚）；分片键必须由调用方提供（宏拒绝 auto / auto_now_add / auto_now），NULL 键不可路由。',
        '分片错误改报 OrmError::ShardError；OrmError 标注 #[non_exhaustive]，外部 match 需要通配分支。',
        'sqlite / postgres / mysql 统一 PoolStatus / pool_status()（mysql 的 size / available 为 None）；TimedDb 上报慢查询；criterion 基准覆盖路由哈希与 QuerySet SQL 渲染。',
        'bee_kv / bee_cache：RedisLock::acquire 在上限内每 50ms 重试；RedisPoolStatus 池快照；redis-tls 支持 rediss:// 与 URL ACL；redis-sentinel / redis-cluster 新增 Sentinel 与 Cluster 后端，Cluster 的 mget / mset 拆为单键命令。',
        'Sentinel master 连接不做角色复检、也不携带 master ACL/TLS（deadpool-redis 0.18 限制）；Cluster 命令不受响应超时约束。新增 examples/sharding 与 examples/redis-lock，CI 编译示例与基准并固定 MySQL 9.7.4。',
        'bee_router：新增可选 Router::latency 延迟预算——GET/HEAD 默认 6ms 截止（其中 2ms 预留给缓存兜底，10ms P99 目标）；超时回放 public 缓存并带 X-Bee-Cache: stale，未命中返回 504，LatencyStats 暴露 P50 / P99；写请求保持 30s 超时。'
      ]
    },
    en: {
      title: 'Sharding ergonomics, Redis HA, and observability',
      summary: 'The ORM gains #[bee(shard_key)], for_model, and concurrent migration, with unified pool status and slow-query timing; Redis adds bounded lock waits, TLS/ACL, Sentinel, and Cluster backends; CI covers examples and benchmarks.',
      items: [
        '#[bee(shard_key)] marks the routing field and Model::shard_key exposes it; ShardedPools::for_model routes from an instance, all_shards iterates the pools, and sync_all_parallel migrates every pool × table shard concurrently (applied DDL is not rolled back); the shard key must be caller-supplied (the macro rejects auto / auto_now_add / auto_now), and a NULL key is not routable.',
        'Sharding failures report OrmError::ShardError; OrmError is #[non_exhaustive], so external matches need a wildcard arm.',
        'sqlite / postgres / mysql share PoolStatus / pool_status() (size / available are None on mysql); TimedDb reports slow queries; criterion benchmarks cover router hashing and QuerySet SQL rendering.',
        'bee_kv / bee_cache: RedisLock::acquire retries every 50ms within a bounded wait; RedisPoolStatus snapshots the pool; redis-tls enables rediss:// and URL ACL; redis-sentinel / redis-cluster add Sentinel and Cluster backends, with Cluster mget / mset as single-key commands.',
        'Sentinel master connections are not role-checked and carry no master ACL/TLS (deadpool-redis 0.18 limit); Cluster commands are not bounded by the response timeout. New examples/sharding and examples/redis-lock; CI compiles examples and benchmarks and pins MySQL 9.7.4.',
        'bee_router: opt-in Router::latency budget — GET/HEAD get a 6ms default deadline (2ms reserved for the cache fallback, 10ms P99 target); a timeout replays a public cached response with X-Bee-Cache: stale, a miss returns 504, and LatencyStats exposes P50 / P99; writes keep the 30s timeout.'
      ]
    }
  },
  {
    version: '1.5.0', date: '2026-10-25', tag: 'mysql',
    zh: {
      title: 'MySQL 5.7、create 快路径与 Redis 看门狗',
      summary: 'ORM 支持 MySQL 5.7 与 MariaDB 10.11，create() 在 MySQL 上跳过 catalog 探测；ShardedPools 开放池访问器；Redis 补齐状态、超时配置与锁自动续期。',
      items: [
        'MySQL 5.7 / 8.0 / 8.4 / 9.x 与 MariaDB 10.11：CI 矩阵覆盖五个服务端；MariaDB 的 JSON 实为带校验的 LONGTEXT，内联 REFERENCES 会被强制执行。',
        'bee_orm：Model::create() 在 MySQL 上按模型 AUTO_INCREMENT 元数据走快路径，跳过每次插入的 information_schema 探测；ShardedPools 新增 pools() / pool() / len() / is_empty() 访问器，作为跨分片操作与事务的逃生口。',
        'bee_kv / bee_cache：RedisOptions 统一连接池大小与响应超时（默认 30s），RedisStore / RedisCache 新增 status() 池指标。',
        'bee_kv::RedisLock：try_lock_with_watchdog 按 TTL/3 在后台续期，直到释放或丢弃；try_lock 仍不续期。',
        'CI：新增 docs 一致性检查（版本、安装片段与测试计数），在 push 与 PR 上运行。'
      ]
    },
    en: {
      title: 'MySQL 5.7, a create fast path, and a Redis watchdog',
      summary: 'The ORM adds MySQL 5.7 and MariaDB 10.11, create() skips the MySQL catalog probe, ShardedPools exposes its pools, and Redis gains status, configurable timeouts, and lock renewal.',
      items: [
        'MySQL 5.7 / 8.0 / 8.4 / 9.x and MariaDB 10.11: a five-server CI matrix; MariaDB stores JSON as validated LONGTEXT and enforces inline REFERENCES.',
        'bee_orm: Model::create() takes a fast path on MySQL when model metadata marks the pk AUTO_INCREMENT, skipping the per-insert information_schema probe; ShardedPools gains pools() / pool() / len() / is_empty() as the escape hatch for cross-shard operations and transactions.',
        'bee_kv / bee_cache: RedisOptions sets pool size and response timeout (30s default), and RedisStore / RedisCache expose status() pool metrics.',
        'bee_kv::RedisLock: try_lock_with_watchdog renews the TTL every TTL/3 in the background until release or drop; try_lock still does not renew.',
        'CI: a docs consistency gate (version, install snippets, test counts) now runs on push and pull requests.'
      ]
    }
  },
  {
    version: '1.4.0', date: '2026-10-25', tag: 'orm',
    zh: {
      title: 'MySQL 9、分库分表与 Redis 连接池',
      summary: 'ORM 打通 MySQL 8.0–9.x，新增必须带分片键的两级分片；Redis 后端换成真实连接池，并补上分布式锁。',
      items: [
        'MySQL 8.0 / 8.4 / 9.x：CI 三版本矩阵；MySQL 9 强制执行列级 REFERENCES，建表时先建被引用表。',
        'bee_orm::shard：ShardedPools / HashRouter / ShardHandle；复合哈希路由覆盖全部库×表组合；不支持跨分片查询与事务。',
        'bee_kv / bee_cache：deadpool-redis 真连接池，30 秒命令响应上限；断线自动替换，池耗尽按等待超时失败。',
        'bee_kv::RedisLock：SET NX PX 获取，Lua 比较 token 后释放；TTL 兜底，不自动续期。'
      ]
    },
    en: {
      title: 'MySQL 9, sharding, and a Redis pool',
      summary: 'The ORM now runs on MySQL 8.0–9.x, gains key-required two-level sharding, and the Redis backends move to real connection pools with a distributed lock.',
      items: [
        'MySQL 8.0 / 8.4 / 9.x: a three-version CI matrix; MySQL 9 enforces column-level REFERENCES, so referenced tables must be created first.',
        'bee_orm::shard: ShardedPools / HashRouter / ShardHandle; composite hashing reaches every database/table pair; no cross-shard queries or transactions.',
        'bee_kv / bee_cache: real deadpool-redis pools with a 30s per-command bound; killed connections are replaced, pool exhaustion waits then errors.',
        'bee_kv::RedisLock: SET NX PX acquire and Lua compare-and-delete release; TTL is the fallback, with no automatic renewal.'
      ]
    }
  },
  {
    version: '1.3.0', date: '2026-10-13', tag: 'fixes',
    zh: {
      title: '硬化与收敛',
      summary: '这一版不扩功能面，专修特性矩阵、收敛实现与依赖。每个单开后端特性都可独立编译，安全过滤器升级到 security-rust 4。',
      items: [
        'bee_tsdb / bee_graph 的共享 HTTP helper 移入各自的 crate::http，单开后端特性可独立编译。',
        'security-rust 4.0.0：32 个内置检测器，新增 format_string、log4shell、HPP、formula_injection、reDoS；检测器分强/弱档。',
        '合并重复的连接与错误映射辅助函数，移除零调用公共 API 与死依赖。',
        '弱信号（如重复查询参数）现在同样会被默认拦截；需要放行请自建 Filter 包 scanner。'
      ]
    },
    en: {
      title: 'Hardening & consolidation',
      summary: 'A release about tightening, not widening: every single-backend feature builds on its own, duplicate implementations and dead dependencies are gone, and the security filter moves to security-rust 4.',
      items: [
        'Shared HTTP helpers in bee_tsdb / bee_graph moved into each crate::http, so enabling one backend feature on its own compiles.',
        'security-rust 4.0.0: 32 built-in detectors, including new format_string, log4shell, HPP, formula_injection, and reDoS; detectors are tiered strong/weak.',
        'Duplicate connection and error-mapping helpers merged; zero-caller public APIs and dead dependencies removed.',
        'Weak signals (such as repeated query parameters) are now blocked by default; wrap SecurityFilter::scanner() in a custom Filter to let them through.'
      ]
    }
  },
  {
    version: '1.2.3', date: '2026-10-06', tag: 'fixes',
    zh: {
      title: '脚手架与文档修正',
      summary: 'CLI 不再生成无法编译的项目；API 示例、派生写法与示例项目同步修正。',
      items: [
        'bee-rust new 模板修正依赖名、async_trait 与 RouterError 路径；新增 BEE_CLI_E2E 门控的端到端 cargo check 测试。',
        'api 控制器示例改为可编译形态；补记 #[bee(crate = "...")]、{name} 路由语法与 create() 用法。',
        'shortlink 示例：500 细节走日志、URL 校验更严格、302 热路径保留 insert()。'
      ]
    },
    en: {
      title: 'Scaffold and docs fixes',
      summary: 'The CLI no longer scaffolds projects that fail to compile, and the API examples, derive spelling, and example project were corrected.',
      items: [
        'bee-rust new fixed the dependency name, async_trait, and RouterError path; a BEE_CLI_E2E-gated cargo check test now pins the scaffold end to end.',
        'The API controller example is compilable again; #[bee(crate = "...")], {name} route syntax, and create() usage are documented.',
        'shortlink: internal error details go to the log, URL validation is stricter, and the 302 hot path keeps insert().'
      ]
    }
  },
  {
    version: '1.2.2', date: '2026-10-06', tag: 'orm',
    zh: {
      title: 'create() 与派生路径',
      summary: '插入后直接拿到完整模型；派生宏可以指向任意 ORM crate 路径。',
      items: [
        'Model::create() 插入并返回完整实例，数据库分配的 auto 主键已填充（sqlite / postgres 走 RETURNING，mysql 回查）。',
        '#[bee(crate = "...")] 指定派生展开路径；只依赖 bee_rust 时写 #[bee(crate = "bee_rust::bee_orm")]。',
        '8 个带 feature 门控公共模块的 crate 补齐 docs.rs all-features = true，后端文档不再隐藏。'
      ]
    },
    en: {
      title: 'create() and crate paths',
      summary: 'Insert and get the full model back; point the derive macro at any ORM crate path.',
      items: [
        'Model::create() inserts and returns the full instance, with the database-assigned auto primary key included (RETURNING on sqlite / postgres, read-back on mysql).',
        '#[bee(crate = "...")] selects the ORM path used by the derive; with only bee_rust as a dependency, write #[bee(crate = "bee_rust::bee_orm")].',
        'Eight crates with feature-gated public modules gained docs.rs all-features = true, so backend docs are no longer invisible.'
      ]
    }
  },
  {
    version: '1.2.1', date: '2026-10-06', tag: 'orm',
    zh: {
      title: '日期、Decimal 与 CI',
      summary: 'chrono 与 rust_decimal 字段映射落地，并把三种后端的边界写清楚。',
      items: [
        'chrono / rust_decimal 字段映射 Date / DateTime / Decimal；通过 bee_rust 的 orm-chrono / orm-rust_decimal 转发。',
        'sqlite 存 TEXT；mysql 保留微秒；pg numeric 超过 29 位有效精度会读回 NULL——边界全部如实记录。',
        '无 feature 配置下 clippy --all-targets 修复；CLI migrate 端到端测试改为在线构建并接入 CI。'
      ]
    },
    en: {
      title: 'Date, Decimal, and CI',
      summary: 'chrono and rust_decimal fields land, with honest boundaries across all three backends.',
      items: [
        'chrono / rust_decimal map to Date / DateTime / Decimal; bee_rust forwards them as orm-chrono / orm-rust_decimal.',
        'sqlite stores TEXT, mysql keeps microseconds, and a pg numeric above 29 significant digits reads back NULL — boundaries are documented.',
        'Clippy --all-targets fixed in the feature-less configuration; the CLI migrate end-to-end test now builds online in CI.'
      ]
    }
  },
  {
    version: '1.2.0', date: '2026-10-06', tag: 'orm',
    zh: {
      title: 'ORM 端到端完成',
      summary: '1.2 系列把 ORM 从骨架补成可用：连接池、事务、迁移、关系、JSON、类型映射与两类缓存后端。',
      items: [
        '类型化 Value、Model 派生、CRUD 与 QuerySet 执行层（all / one / count / exists / update / delete）。',
        '三后端连接池 + 事务 + postgres TLS + 预编译语句缓存；事务中途被 drop 的连接会自动回滚。',
        '非破坏性迁移、belongs_to / has_many / m2m、JSON 列、auto_now / soft_delete 生命周期与批量插入。',
        'Redis 断线自动重连；Memcached 后端；CLI migrate init / run 落地。'
      ]
    },
    en: {
      title: 'ORM, end to end',
      summary: 'The 1.2 series turns the ORM from a skeleton into something usable: pools, transactions, migrations, relations, JSON, type mapping, and two cache backends.',
      items: [
        'Typed Value, Model derive, CRUD, and the QuerySet execution layer (all / one / count / exists / update / delete).',
        'Pools for all three backends, transactions, postgres TLS, and a prepared-statement cache; a connection dropped mid-transaction rolls back.',
        'Non-destructive migrations, belongs_to / has_many / m2m, JSON columns, auto_now / soft_delete lifecycle, and bulk inserts.',
        'Redis reconnects on demand; Memcached backends; CLI migrate init / run.'
      ]
    }
  },
  {
    version: '1.1.5', date: '2026-09-25', tag: 'docs',
    zh: {
      title: '更多 crates.io 多语言 README',
      summary: '另 11 个语言的精简版 crates.io README 上线，语言入口改指向这些短文。',
      items: [
        '新增 docs/crates-readme.{ja,ko,ru,de,fr,es,pt,hi,ar,bn,id}.md。',
        'crates.io 页面顶部的语言入口改指向精简版，不再跳到完整仓库 README。'
      ]
    },
    en: {
      title: 'More crates.io READMEs',
      summary: 'Condensed crates.io READMEs for 11 more languages; the switcher now points at them instead of the full repository READMEs.',
      items: [
        'Added docs/crates-readme.{ja,ko,ru,de,fr,es,pt,hi,ar,bn,id}.md.',
        'The crates.io language switcher now points at the condensed files, so every language gets the same short developer-facing document.'
      ]
    }
  },
  {
    version: '1.1.4', date: '2026-09-25', tag: 'docs',
    zh: {
      title: 'crates.io 页面双语',
      summary: 'crates.io 每个 crate 只能渲染一份 README，于是把英文放上半页、中文留在下半页。',
      items: [
        'docs/crates-readme.md 改为中英双语：英文在上，中文在下。',
        '国际开发者首屏即可读到英文，中文内容也不必离开同一页面。'
      ]
    },
    en: {
      title: 'Bilingual crates.io page',
      summary: 'crates.io renders one README per crate, so the page puts English first and keeps Chinese below.',
      items: [
        'docs/crates-readme.md is now bilingual: English first, Chinese below.',
        'English readers get the first screen; Chinese readers stay on the same page.'
      ]
    }
  },
  {
    version: '1.1.3', date: '2026-09-25', tag: 'docs',
    zh: {
      title: '13 语言入口与文档互链',
      summary: 'crates.io 页面新增 13 语言入口，补齐 api / changelog / contributing 的自链接与回链。',
      items: [
        'crates.io 页面新增 13 语言入口，指向仓库内各语言 README。',
        '11 个 api 译本补上指向中文原版的链接。',
        'CHANGELOG.zh.md 与 CONTRIBUTING.zh.md 补上自链接。'
      ]
    },
    en: {
      title: '13-language switcher',
      summary: 'A 13-language switcher on the crates.io page, plus missing self-links and back-links across api, changelog, and contributing docs.',
      items: [
        'The crates.io page gained a 13-language switcher linking to each repository README.',
        'Eleven api translations gained a link back to the Chinese original.',
        'CHANGELOG.zh.md and CONTRIBUTING.zh.md gained their self-links.'
      ]
    }
  },
  {
    version: '1.1.2', date: '2026-09-24', tag: 'docs',
    zh: {
      title: 'crates.io README 与发布脚本',
      summary: '为 crates.io 单独准备 README，发布脚本逐个上传 crate，并修复了主分支测试无法编译的问题。',
      items: [
        'docs/crates-readme.md：安装、可运行示例、feature 开关表与子 crate 索引。',
        'scripts/publish.sh 逐个发布，跳过已上传的 crate，并按 crates.io 的限流重试时间等待。',
        '修复测试套件编译失败、hello 示例 CARGO_BIN_EXE 名称与模板转义断言；所有 crate 补齐 readme / repository 元数据。'
      ]
    },
    en: {
      title: 'crates.io README and publish script',
      summary: 'A dedicated crates.io README, a publish script that uploads crates one by one, and fixes for a test suite that did not compile on main.',
      items: [
        'docs/crates-readme.md: install, a runnable example, a feature-flag table, and a sub-crate index.',
        'scripts/publish.sh publishes one crate at a time, skips uploaded versions, and honours crates.io retry timings.',
        'Fixed the test-suite build, the hello CARGO_BIN_EXE name, and a template-escape assertion; every crate gained readme / repository metadata.'
      ]
    }
  },
  {
    version: '1.0.6', date: '2026-08-07', tag: 'cli',
    zh: {
      title: 'CLI 真正落地',
      summary: '脚手架、代码生成、热重载运行与打包从占位变成真实实现。',
      items: [
        'bee_cli 实现 new、generate controller/model、run --watch 与 pack。',
        '新增 7 个 CLI 脚手架与代码生成单元测试。',
        'bee_rust::init() 由 logs feature 门控；修复 clippy、rustfmt 与 rustdoc 文件名冲突。'
      ]
    },
    en: {
      title: 'The CLI becomes real',
      summary: 'Scaffolding, code generation, hot-reload run, and packing move from placeholders to real implementations.',
      items: [
        'bee_cli implements new, generate controller/model, run --watch, and pack.',
        'Seven new unit tests cover scaffolding and code generation.',
        'bee_rust::init() is now gated behind the logs feature; clippy, rustfmt, and a rustdoc filename collision were fixed.'
      ]
    }
  },
  {
    version: '1.0.4', date: '2026-07-29', tag: 'security',
    zh: {
      title: '安全过滤器',
      summary: '基于 security-rust 的攻击检测过滤器加入 Web 核心，XSS、SQL 注入、命令注入与路径穿越一行开启。',
      items: [
        '新增 SecurityFilter，覆盖 XSS、SQL 注入、命令注入与路径穿越。',
        'bee_rust 与 bee_router 增加 security feature 标志。',
        'bee_template 适配 Rust 2024 edition 的 Tera 原始标识符语法；README 加入打赏支持区块。'
      ]
    },
    en: {
      title: 'Security filter',
      summary: 'A security-rust attack-detection filter joins the web core: XSS, SQL injection, command injection, and path traversal behind one line.',
      items: [
        'Added SecurityFilter with XSS, SQL injection, command injection, and path traversal coverage.',
        'The security feature flag lands in bee_rust and bee_router.',
        'bee_template adapted to Tera raw identifiers under Rust 2024; the README gained a support section.'
      ]
    }
  },
  {
    version: '1.0.3', date: '2026-07-29', tag: 'foundation',
    zh: {
      title: '初始工作区',
      summary: '13 个 crate 的工作区、MVC 路由、ORM 骨架与 KV/Cache trait 抽象一起出现。',
      items: [
        '包含 13 个 crate 的初始工作区结构。',
        '带 Controller trait 与 Router 的 MVC 路由。',
        '带 QuerySet 构建器与 Model 派生宏的 ORM。',
        '带 Redis 与 Memory 后端的 KV/Cache trait 抽象。'
      ]
    },
    en: {
      title: 'Initial workspace',
      summary: 'A 13-crate workspace, MVC routing, the ORM skeleton, and KV/cache trait abstractions arrive together.',
      items: [
        'The initial workspace with 13 crates.',
        'MVC routing with the Controller trait and Router.',
        'An ORM with the QuerySet builder and the Model derive macro.',
        'KV/cache trait abstractions with Redis and Memory backends.'
      ]
    }
  }
];
