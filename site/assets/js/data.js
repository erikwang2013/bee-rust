/* Bee Rust site — pet expressions + feature evolution milestones */
window.BeeData = {
  pets: [
    { file: 'smile',      zh: { name: '笑',     scene: '测试全绿的时候' },       en: { name: 'Smile',      scene: 'when the tests are green' } },
    { file: 'joy',        zh: { name: '欢乐',   scene: '新版本发布' },           en: { name: 'Joy',        scene: 'release day' } },
    { file: 'cry',        zh: { name: '哭',     scene: '迁移把列删了' },         en: { name: 'Cry',        scene: 'a migration dropped a column' } },
    { file: 'depressed',  zh: { name: '沮丧',   scene: '又遇到 flaky test' },    en: { name: 'Depressed',  scene: 'another flaky test' } },
    { file: 'terrified',  zh: { name: '惊恐',   scene: '依赖大版本升级' },       en: { name: 'Terrified',  scene: 'a major dependency bump' } },
    { file: 'angry',      zh: { name: '愤怒',   scene: '有人改了锁文件' },       en: { name: 'Angry',      scene: 'someone touched the lockfile' } },
    { file: 'coquettish', zh: { name: '撒娇',   scene: '想要一个新 feature' },   en: { name: 'Coquettish', scene: 'asking for a new feature' } },
    { file: 'cute',       zh: { name: '卖萌',   scene: '文档写完了' },           en: { name: 'Cute',       scene: 'the docs are done' } },
    { file: 'pleasing',   zh: { name: '讨好',   scene: 'code review 通过' },     en: { name: 'Pleasing',   scene: 'code review approved' } },
    { file: 'knocking',   zh: { name: '敲打',   scene: '等 CI 跑完' },           en: { name: 'Knocking',   scene: 'waiting for CI' } },
    { file: 'facepalm',   zh: { name: '捂脸',   scene: '忘了开 --features' },    en: { name: 'Facepalm',   scene: 'forgot the feature flag' } },
    { file: 'tongue',     zh: { name: '吐舌头', scene: 'bug 是你自己写的' },     en: { name: 'Tongue out', scene: 'the bug was yours all along' } }
  ],
  milestones: [
    {
      version: '1.0', date: '2026-07', pet: 'smile',
      zh: { title: '地基成形', desc: '13 个 crate 的工作区、MVC 路由、Controller、QuerySet、KV/Cache trait 与安全过滤器落地。' },
      en: { title: 'Foundation', desc: 'A 13-crate workspace, MVC routing, Controller, QuerySet, KV/cache traits, and the security filter.' }
    },
    {
      version: '1.1', date: '2026-09', pet: 'cute',
      zh: { title: '文档与国际化', desc: '13 语言 README、crates.io 专用页、中英双语页面与各语言文档互链。' },
      en: { title: 'Docs and i18n', desc: 'A 13-language README, a dedicated crates.io page, bilingual docs, and cross-links between translations.' }
    },
    {
      version: '1.2', date: '2026-10', pet: 'joy',
      zh: { title: 'ORM 拼图完成', desc: 'CRUD、三后端连接池、事务、迁移、关系、JSON、chrono/Decimal、Redis/Memcached 与 migrate CLI。' },
      en: { title: 'ORM complete', desc: 'CRUD, three backends with pools, transactions, migrations, relations, JSON columns, chrono/Decimal, Redis/Memcached, and the migrate CLI.' }
    },
    {
      version: '1.3', date: '2026-10', pet: 'knocking',
      zh: { title: '硬化与收敛', desc: '单后端特性矩阵修复、security-rust 4（32 个检测器）、重复实现合并与死依赖清理。' },
      en: { title: 'Hardening', desc: 'Single-backend feature matrix fixed, security-rust 4 with 32 detectors, duplicate implementations merged, dead dependencies removed.' }
    },
    {
      version: '1.4', date: '2026-10', pet: 'joy',
      zh: { title: '分片与 Redis 连接池', desc: 'ShardedPools + HashRouter 分库分表、真实 Redis deadpool 连接池与 RedisLock 分布式锁。' },
      en: { title: 'Sharding and Redis pools', desc: 'ShardedPools + HashRouter for databases and tables, a real deadpool Redis pool, and the RedisLock distributed lock.' }
    },
    {
      version: '1.5', date: '2026-10', pet: 'knocking',
      zh: { title: 'MySQL 兼容矩阵', desc: 'MySQL 5.7 / 8.0 / 8.4 / 9.x 与 MariaDB 10.11+ 集成测试，Model::create 回读加速。' },
      en: { title: 'MySQL compatibility matrix', desc: 'Integration tests across MySQL 5.7 / 8.0 / 8.4 / 9.x and MariaDB 10.11+, plus a faster Model::create read-back.' }
    },
    {
      version: '1.6', date: '2026-10', pet: 'cute',
      zh: { title: '延迟预算与 Redis HA', desc: 'Router::latency 6ms GET/HEAD 预算与过期缓存兜底，分片易用性、Redis Sentinel / Cluster 后端与连接池观测。' },
      en: { title: 'Latency budget and Redis HA', desc: 'Router::latency 6ms GET/HEAD budget with stale-cache fallback, sharding ergonomics, Redis Sentinel / Cluster backends, and pool observability.' }
    },
    {
      version: '1.7', date: '2026-12', pet: 'smile',
      zh: { title: 'MVC 管线与安全加固', desc: '控制器/过滤器/Session 管线接入路由，ORM 索引/唯一约束，SQLite WAL，会话键隔离、开放重定向封堵、HTTP 驱动认证与共享 Redis/Memcache 连接层。' },
      en: { title: 'MVC pipeline and hardening', desc: 'Controller/Filter/Session pipeline wired to the router, ORM indexes and unique constraints, SQLite WAL, session key isolation, open-redirect fix, HTTP driver auth, and shared Redis/Memcache plumbing.' }
    },
    {
      version: '1.8', date: '2026-12', pet: 'joy',
      zh: { title: '缓存三防、事务与幂等', desc: 'ProtectedCache 单飞/负缓存/TTL 抖动/按 key 串行化失效（终止在途 singleflight），CheckedConn 实现 Db 并支持事务内查询与 drop 回滚，bee_router 幂等回放中间件。' },
      en: { title: 'Cache guards, transactions, and idempotency', desc: 'ProtectedCache singleflight/negative cache/TTL jitter/per-key serialized invalidation (retires in-flight singleflight), CheckedConn implements Db with in-transaction queries and drop rollback, and bee_router idempotent replay middleware.' }
    }
  ]
};
