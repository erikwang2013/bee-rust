<!-- Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz -->
# Beerust API 参考

[简体中文](api.md) · [English](api.en.md) · [한국어](api.ko.md) · [Русский](api.ru.md) · [Deutsch](api.de.md) · [Français](api.fr.md) · [Español](api.es.md) · [Português](api.pt.md) · [हिन्दी](api.hi.md) · [العربية](api.ar.md) · [বাংলা](api.bn.md) · [Bahasa Indonesia](api.id.md) · [日本語](api.ja.md)

返回 [README](../README.md)。

本文档是 Beerust 框架的 API 参考：各模块的用法、代码示例与接口说明。

## Web 核心（bee_router）

### 定义控制器

```rust
use async_trait::async_trait;  // Cargo.toml：async-trait = "0.1"
use bee_rust::bee_router::context::RouterError;
use bee_rust::prelude::*;

// 定义控制器
struct UserController;

#[async_trait]
impl Controller for UserController {
    async fn handle(&self, ctx: &mut Context) -> Result<(), RouterError> {
        ctx.json(&serde_json::json!({"users": []}))
    }
}
```

### 控制器路由注册

控制器通过 `Router::context(ContextConfig::new(cache, templates))` 取得 Session 缓存与模板引擎，再用 `ns.controller(path, ctrl)` 挂载（所有 HTTP 方法），每个请求执行完整 `dispatch` 管线（Session 恢复 → Filter `before` → `prepare` → `handle` → Filter `after` → `finish` → Session 保存与 `Set-Cookie`）：

```rust
use std::sync::Arc;
use std::time::Duration;
use bee_cache::MemoryCache;
use bee_template::TemplateEngine;

let cache: Arc<dyn Cache> = Arc::new(MemoryCache::new());
let templates = Arc::new(TemplateEngine::new(std::path::Path::new("templates"))?);
let config = ContextConfig::new(cache, templates)
    .ttl(Duration::from_secs(3600))
    .filter(SecurityFilter::new())          // 可选：按注册顺序执行
    .cookie_options(CookieOptions {          // 可选：HTTPS 部署加 Secure
        path: "/".into(),
        same_site: SameSite::Lax,
        secure: true,
    });
let app = Router::new()
    .context(config)
    .ns("/api/v1", |ns| ns.controller("/users", UserController))
    .build();
```

### 路由注册

```rust
// handler 即 axum handler——无状态时就是普通 async fn
async fn list_users() -> &'static str { "[]" }
async fn create_user() -> &'static str { "created" }

// 路由注册
let router = Router::new()
    .ns("/api/v1", |ns| {
        ns.get("/users", list_users)
          .post("/users", create_user);
    });
```

> 路径语法同 axum 0.8：动态段写 `{name}`（如 `/users/{id}`）；`:name` 会在 build 时 panic（实测）。`ns` 前缀与组内路径直接拼接：`ns("/api/v1", …)` + `/users` → `/api/v1/users`；空前缀 `ns("", …)` 合法，组内路径即完整路径。

### 带状态的 handler

handler 就是 axum handler：共享状态经 `State` 注入、`Router::with_state` 装配（`axum` 需为直接依赖，CLI 脚手架生成的 Cargo.toml 已含）。无状态路由用 `build()`；handler 一旦取 `State`，必须 `with_state` 才能交给 `axum::serve`。典型的 `Pool + Cache` 形态：

```rust
use std::sync::Arc;
use axum::extract::State;
use bee_rust::bee_cache::MemoryCache;
use bee_rust::bee_orm::pool::sqlite::Pool;
use bee_rust::prelude::*;

#[derive(Model)]
#[bee(crate = "bee_rust::bee_orm", table = "users")]  // 只依赖 bee_rust 时的写法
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
    let users = User::query().all(&state.pool).await.map_err(|e| e.to_string())?;  // 一次查询
    Ok(format!("{} users", users.len()))
}

let app = Router::new()
    .ns("/api/v1", |ns| ns.get("/users", list_users))
    .with_state(AppState { pool, cache: Arc::new(MemoryCache::new()) });
```

### Context API

**Context 提供：**
- `ctx.json()` / `ctx.text()` / `ctx.html()` — 响应输出
- `ctx.redirect()` — 重定向
- `ctx.abort()` — 中断请求
- `ctx.session` / `ctx.session_mut()` — 会话访问
- `ctx.set_header()` — 设置响应头（名称与值均校验）

### 延迟预算与缓存降级

`Router::latency` 是 opt-in 的 GET/HEAD 延迟预算。默认总预算 **6ms**：handler 4ms + 2ms 缓存降级余量，为 10ms P99 目标留调度空间；可 `.deadline(10ms)` 覆盖。超时先读缓存，命中则重放公开响应并加 `X-Bee-Cache: stale` / `Age`，未命中返回 504 `"request timed out"` + `X-Bee-Deadline: exceeded`。写请求不套该预算，保持既有 30s/408。

```rust
use std::sync::Arc;
use axum::http::header;
use axum::response::IntoResponse;
use bee_cache::{Cache, MemoryCache};
use bee_router::{LatencyConfig, Router};

let cache: Arc<dyn Cache> = Arc::new(MemoryCache::new());
let config = LatencyConfig::new(cache);   // .deadline(10ms) / .fallback_reserve(2ms) 可选
let stats = config.stats();
let app = Router::new()
    .latency(config)
    .ns("/api", |ns| ns.get("/feed", feed));

async fn feed() -> impl IntoResponse {
    ([(header::CACHE_CONTROL, "public, max-age=30")], "payload")
}
```

缓存契约：
- 只写 **GET** 的 **200** 响应；要求 `Cache-Control: public`、无 `private`/`no-store`/`no-cache`、无 `Set-Cookie`、无 `Vary`，且 body 的 `size_hint().exact()` ≤ 64KiB；HEAD 复用 GET 键但不写缓存。
- 带 `Authorization` / `Range` / `Cache-Control: no-store` / `no-cache` 的请求不读不写缓存，超时直接 504。
- TTL 取配置值与响应 `max-age` 的较小值；写请求不会失效缓存，最多 stale 一个 TTL。
- 超时的 GET 会继续在**有界后台任务**（默认 128，可 `background_limit(0)` 关闭）里执行，用于给下一次请求预热缓存。
- deadline 只约束响应，不取消 SQLite/Postgres/MySQL/Redis 的服务端工作；长轮询、SSE、下载接口应使用**未启用** `latency` 的 Router。
- `LatencyStats::snapshot()` 返回 requests / timeouts / fallback 命中与 P50/P99（桶上界）；`max_us` 精确。

### 幂等 / 重放

`Router::idempotency(IdempotencyConfig::new(cache))` 是 opt-in 中间件，对携带 `Idempotency-Key` 头的非 `GET`/`HEAD` 请求生效；无该头的请求直接放行。键在边界校验：1..=128 个 ASCII 字母数字或 `-_.`；非法键返回 `400`，不执行 handler。缓存键是对 method、路径/查询串、`Host`、`Authorization`、`Cookie`、`Accept`、`Content-Type`、幂等键与请求体计算的不透明哈希。

请求体会被缓冲以计算哈希，上限 `max_request_body`（默认 2 MiB），随后原样交给 handler；超限或读取失败返回 `413` 并带 `x-bee-idempotency: body-too-large`，不执行 handler。完成的 `2xx` 响应且精确长度 body ≤ `max_body`（默认 1 MiB）会按 `ttl`（默认 24h）存储；带 `Set-Cookie` 或 `Vary` 的响应不缓存；`Cache-Control` 含 `no-store`、`private` 或 `no-cache` 指令的响应同样不缓存。存储前剥离 hop-by-hop 头、`Content-Length`、`Date` 与 `Age`；重放时重建 body 与 headers 并附加 `x-bee-idempotency: replayed`。解码时会拒绝包含 `Set-Cookie` 或 `Vary` 的缓存条目，按 miss 处理。同进程内重复的 in-flight 键返回 `409` 并带 `x-bee-idempotency: in-progress`；RAII guard 在完成、panic 或 drop 时释放键。缓存 get/set 受 `cache_timeout`（默认 2s）约束（get 超时/出错按 miss，set 超时/出错跳过缓存）。该层位于 router 的 30s 超时之内，`latency` 仍在最外层。

配置构造器：`.ttl(Duration)`（≥1s）、`.max_body(usize)`、`.max_request_body(usize)`、`.cache_timeout(Duration)`（>0）。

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

> 限制：重复请求的 in-flight 保护是进程内的；跨进程共享缓存时可能竞态（需共享锁或按 key 路由）。仅缓存无 `Set-Cookie`/`Vary` 且 `Cache-Control` 不含 `no-store`/`private`/`no-cache` 指令的 `2xx` 响应。

## 安全检测（`security` feature）

基于 [security-rust](https://crates.io/crates/security-rust) 的攻击检测过滤器，覆盖 XSS、SQL 注入、命令注入、SSRF 等 32 种攻击类型：

```rust
use bee_rust::prelude::*;

let security = SecurityFilter::new();  // 32 个检测器全开
```

在 `Cargo.toml` 中启用：
```toml
bee_rust = { features = ["security"] }
```

## ORM（bee_orm）

> 只依赖 `bee_rust` 时：给模型加 `#[bee(crate = "bee_rust::bee_orm")]`（首选），或在模块顶部 `use bee_rust::bee_orm;`——派生展开默认写 `bee_orm::…` 路径，有其一即可解析；其余 `bee_orm::` 路径改走 `bee_rust::bee_orm::`（下文示例按直接依赖 `bee_orm` 书写）。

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
    let pool = Pool::connect("app.db", 8)?;      // sqlite / postgres / mysql 接口同形

    // 建表——migrate::sync 按模型元数据生成非破坏性 DDL
    migrate::sync::<User, _>(&pool).await?;
    migrate::sync::<Post, _>(&pool).await?;

    // 插入——insert() 返回受影响行数
    let user = User { id: 0, name: "alice".into(), age: Some(30), active: true, created_at: 0, deleted: false, cache: vec![] };
    user.insert(&pool).await?;

    // 查询——链式过滤 + 执行：all / one / count / exists / sum / avg
    let alice = User::query().filter_eq("user_name", "alice")?.one(&pool).await?.expect("inserted above");
    let adults = User::query().filter_gt("age", 18)?.order_by("id").limit(20).all(&pool).await?;
    let total = User::query().filter_lt("age", 65)?.count(&pool).await?;
    let any = User::query().filter_contains("user_name", "a")?.exists(&pool).await?;
    let avg_age = User::query().avg(&pool, "age").await?;

    // 关系——children 取 has_many，belongs_to 取父行；FK 强制下先删子行再删父行
    Post { id: 0, user_id: Some(alice.id), title: "hello".into(), deleted: false }.insert(&pool).await?;
    let posts = rel::children::<Post, User, _>(&pool, &alice).await?;
    let author = rel::belongs_to::<User, _>(&pool, alice.id).await?;
    let matching = Post::query().filter_in("title", &[Value::Text("hello".into())])?.all(&pool).await?;

    // 更新 / 删除——delete 为软删除（翻转标记），with_deleted() / hard_delete() 可绕过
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

    // 事务——先 get() 取出连接；CheckedConn 实现了 Db（sqlite 调用仍为同步阻塞）
    let conn = pool.get()?;
    conn.begin()?;
    conn.execute("INSERT INTO users (user_name, active) VALUES (?, ?)", &[Value::from("carol"), Value::from(true)])?;
    conn.commit()?;

    Ok(())
}
```

> 事务：`CheckedConn` 现已实现 `bee_orm::Db`，因此 `Model` / `QuerySet` 调用可直接运行在取出的连接上：`user.insert(&conn).await?`、`User::query().one(&conn).await?`、`user.create(&conn).await?` 均在事务内执行。事务中途 drop `CheckedConn` 会回滚：SQLite 同步执行 `ROLLBACK`；PostgreSQL/MySQL 在当前 Tokio runtime 上 spawn 一次尽力而为的 `ROLLBACK`（无 runtime 时 MySQL 回退到连接池 checkout 时的 reset）；仅跟踪由 `begin()` 开启的事务。MySQL `CheckedConn` 现使用内部异步互斥锁并串行化多语句操作；SQLite `CheckedConn` 的 `Db` 调用仍为同步阻塞。

> 写入两式：`insert()` 返回受影响行数（`u64`）；`create()` 插入并回读，返回填充了 auto 主键 / 默认值的实例（读不回时报 `NotFound`）——需要主键时直接用 `create()`（见下方 m2m 示例）。

> 迁移可用：`bee_orm::migrate`（`create_table` / `add_missing_columns` / `sync`）按方言生成 DDL，只建表与补列，绝不删改。关系读取覆盖 `belongs_to`、has_many（`children*`）与多对多（`m2m`）；`#[bee(fk = …)]` 生成 FK DDL：postgres 与 sqlite（bundled 构建）强制外键，mysql 可用表级外键 opt-in 开启（见下）。
>
> 索引与唯一约束：字段上加 `#[bee(index)]` / `#[bee(unique)]`，派生宏通过 `Model::indexes()` 输出 `IndexDef`，`create_table` / `sync` / `add_missing_columns` 创建 `{table}_{column}_idx` / `_uniq`（SQLite / Postgres 用 `IF NOT EXISTS`，MySQL 查 `information_schema.statistics`；后补的列在同一次迁移中建索引）。
>
> 查询与读取安全：`order_by` 只接受 `column [ASC|DESC]` 列表（非法子句在执行时返回 `InvalidField`）；`filter_contains` 会转义 `%` / `_` / `!` 并使用 `ESCAPE '!'`；执行 SQL 中 `LIMIT` / `OFFSET` 绑定为参数（调试用的 `to_sql()` 仍输出字面量）。SQLite 文件库每连接设置 5s `busy_timeout` 与 WAL；Postgres 遇到不支持的列类型（数组、`uuid` 等）或解码失败会返回 `QueryError`，不再静默读成 `NULL`。

### 多对多（`m2m`）

结构体级 `#[bee(m2m(Target))]` 声明；join 表随 `create_table` / `sync` 自动创建（先同步目标模型，再同步声明方）：

```rust
use bee_orm::m2m;

#[derive(Model)]
#[bee(table = "users")]
#[bee(m2m(Tag))]                             // join 表 user_tag，列 user_id / tag_id
struct User {
    #[bee(pk, auto)]
    id: i64,
    name: String,
}

migrate::sync::<Tag, _>(&pool).await?;       // 目标模型先建
migrate::sync::<User, _>(&pool).await?;      // 声明方创建 join 表

// create() 插入并回读实例（auto 主键已填充），直接读写关联
let user = User { id: 0, name: "alice".into() }.create(&pool).await?;
let tag = Tag { id: 0, name: "rust".into() }.create(&pool).await?;

m2m::attach::<User, Tag, _>(&pool, &user, &tag).await?;   // 重复 attach → 复合主键错误
let tags = m2m::related::<User, Tag, _>(&pool, &user).await?;
m2m::detach::<User, Tag, _>(&pool, &user, &tag).await?;   // 幂等：再次调用返回 0 行
```

> 覆盖命名：`#[bee(m2m(Tag, table = "user_tag", local = "user_id", foreign = "tag_id"))]`；join 表只随 `create_table` / `sync` 创建，`add_missing_columns` 不触碰。

### JSON 列

`serde_json::Value` 字段映射为 sqlite `TEXT` / postgres `JSONB` / mysql `JSON`：

```rust
#[derive(Model)]
#[bee(table = "docs")]
struct Doc {
    #[bee(pk, auto)]
    id: i64,
    body: serde_json::Value,           // 必填
    extra: Option<serde_json::Value>,  // 可空
}
```

> NULL 语义：SQL `NULL` 解码为 `None`；存储过的 JSON `null` 文档解码为 `Some(Json::Null)`——二者不同。

### mysql 表级外键（opt-in）

> MySQL 9 与 MariaDB 10.11+ 强制执行列级 `REFERENCES`；MySQL 5.7/8.x 解析后忽略。建表时先建被引用表。

```rust
use bee_orm::{MigrateOptions, migrate};

let opts = MigrateOptions { table_level_fk: true };       // 仅 mysql 生效
migrate::sync_with::<User, _>(&pool, opts).await?;
```

> 开启后新建表与新增列携带表级 `FOREIGN KEY`（约束名 `{table}_{column}_fk`）；已有孤儿数据会让 `ADD CONSTRAINT` 报错（不静默跳过，也不 retrofit 既有列）；pg / sqlite 下该选项为无操作（inline 已强制）。

### postgres TLS

```rust
use bee_orm::pool::postgres::Pool;

// connect_tls 使用内置 webpki 根；自定义 rustls 配置用 connect_tls_with：
let pool = Pool::connect_tls_with(dsn, 8, my_rustls_config)?;
// my_rustls_config: bee_orm::rustls::ClientConfig（重导出，版本与 crate 一致）
```

### 日期与 Decimal 类型

日期与 Decimal 字段按 feature 门控：`bee_orm` 开 `chrono`（`NaiveDate` / `NaiveDateTime` / `DateTime<Utc>`）与 `rust_decimal`（`Decimal`）；经 `bee_rust` 使用时对应转发 feature `orm-chrono` / `orm-rust_decimal`。

```rust
use chrono::NaiveDateTime;
use rust_decimal::Decimal;

#[derive(Model)]
#[bee(table = "events")]
struct Event {
    #[bee(pk, auto)]
    id: i64,
    at: NaiveDateTime,      // NaiveDate -> Date；DateTime<Utc> -> DateTimeTz
    amount: Decimal,        // -> Decimal（三后端一致）
}

// 写：字段值转成对应 Value 变体；读：单元格按 serde 形解码回字段类型
let at = "2026-10-06T12:00:00".parse::<NaiveDateTime>().expect("valid");
let amount = "1.50".parse::<Decimal>().expect("valid");
Event { id: 0, at, amount }.insert(&pool).await?;
let back = Event::query().all(&pool).await?;   // "1.50" 往返数值仍相等
```

> 支持面：`NaiveDate` / `NaiveDateTime` / `DateTime<Utc>` / `Decimal`；范围外（宏不给 SQL 映射，需 `#[bee(sql_type = "…")]` 逃生舱）：`NaiveTime` / `DateTime<Local>` / `FixedOffset` / 裸 `DateTime`，以及纳秒精度。
> 存储口径：sqlite 一律 TEXT（`typeof(col)` 为 `text`；Decimal 也存文本——声明 DECIMAL 会得到 NUMERIC 亲和，把 "1.50" 吞成 REAL 1.5）；mysql `datetime(6)` / `timestamp(6)` 带微秒，TIMESTAMP 读回按 UTC（RFC3339 带 `Z`，严格往返要求会话时区为 UTC），DATETIME 保持 naive 无后缀，两者按列型分派；pg `timestamptz` 归一 UTC。
> 精度天花板：pg `numeric` 超 29 位有效精度读回 `NULL`（原生 FromSql 拒绝）；mysql 走文本，超精度到解码时才由用户 serde 报错；钱型建议 `#[bee(sql_type = Raw("decimal(12,2)"))]`。
> 编译期契约：feature 关闭时带日期字段的模型报 E0277（`Value: From<NaiveDate>` 不满足），不会静默落错列。

### 分库分表（bee_orm）

必须带分片键的库/表两级分片。`#[bee(shard_key)]` 标记路由字段，派生宏生成 `Model::shard_key()`；`ShardedPools::for_model` 直接按实例路由，`for_key` 仍可按值路由。分片键必须由调用方在路由前提供：`auto` / `auto_now_add` / `auto_now` 字段会被宏拒绝，`None` / `NULL` 视为无键（`for_model` 返回 `ShardError`）。查询必须带分片键。路由使用复合序号 `hash % (db_shards * table_shards)`，所有库×表组合都可达；不支持跨分片查询、JOIN 与事务。物理表名在拼进 SQL 前按 `[A-Za-z_][A-Za-z0-9_]*` 校验。`ShardedPools::all_shards()` / `pools()` / `pool(index)` 暴露底层连接池，供运维与同分片事务使用；路由仍必须走 `for_key` / `for_model`。`sync_all` 串行迁移全部「池 × 表分片」，`sync_all_parallel` 并发执行（已应用的 DDL 不回滚）；分片误用统一返回 `OrmError::ShardError`，`OrmError` 为 `#[non_exhaustive]`。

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

### 连接池观测与慢查询

三个后端统一返回 `PoolStatus { max_size, size, available }`；mysql 不暴露统计，后两项为 `None`。`TimedDb` 包装任意 `Db`，对 `query` / `execute` 及 `insert_returning` / `insert_returning_auto` 回读中超过阈值的调用触发回调（读回值原样转发，只计时）。

```rust
use std::time::Duration;
use bee_orm::{Db, TimedDb};

let db = TimedDb::new(pool, Duration::from_millis(200), |sql, elapsed| {
    eprintln!("slow ({elapsed:?}): {sql}");
});
let rows = db.query("SELECT ...", &[]).await?;
```

## 配置管理（bee_config）

```rust
use bee_config::{Config, ConfigSource};

#[derive(serde::Deserialize, Config)]
#[config(crate = "bee_rust::bee_config")]  // 只依赖 bee_rust 时的写法；直接依赖 bee_config 可省略
struct AppConfig {
    app_name: String,
    http_port: u16,
    run_mode: String,
}

let cfg = AppConfig::load("conf/app.conf")?;
```

> 加载 INI：读取 `[default]` 段（或没有段头的顶层键）；`BEE_RUNMODE` 环境变量优先，否则取 `[default]` 里的 `runmode` 值，命中的 `[dev]` / `[prod]` 等同名段覆盖 `[default]` 的同名键。`reload()` / `watch()` 支持热更新。

## 存储引擎

**KV/Cache：**
```rust
let kv = RedisStore::new("redis://localhost:6379").await?;
kv.set("key", "value").await?;
kv.expire("key", 60).await?;
let val = kv.get("key").await?;

// 有界等待的分布式锁；watchdog 版本自动续期
let lock = kv.lock();
if let Some(guard) = lock.acquire("job", Duration::from_secs(10), Duration::from_secs(2)).await? {
    // ... work ...
    guard.release().await?;
}

// TLS / ACL：凭据与 scheme 都在 URL 里（feature `redis-tls`）
let kv = RedisStore::new("rediss://user:pass@redis.example:6380").await?;

// Sentinel / Cluster（feature `redis-sentinel` / `redis-cluster`）
use bee_kv::{RedisSentinelStore, RedisClusterStore};
let kv = RedisSentinelStore::new("mymaster", &["redis://127.0.0.1:26379"], 16).await?;
let kv = RedisClusterStore::new(&["redis://127.0.0.1:7000"], 16).await?;

// memcached 后端（feature `memcached`）
let kv = MemcacheStore::new("127.0.0.1:11211")?;
```

> `RedisStore` 持有 `deadpool-redis` 连接池：被杀的连接会在下次 checkout 时替换（recycle PING）；每条命令有 30 秒上限，池耗尽最多等待 30 秒后失败。`bee_kv::RedisLock` 提供 `SET NX PX` 获取与 Lua 比较删除释放；`acquire(key, ttl, wait)` 在上限内每 50ms 重试，`try_lock_with_watchdog` 在后台按 TTL/3 自动续期。`RedisOptions` 配置池大小与响应超时，`status()` / `RedisPoolStatus` 读取池快照。`redis-tls` 支持 `rediss://`，ACL 凭据放在 URL（`redis://user:pass@host`）。
>
> Sentinel / Cluster：`redis-sentinel` 提供 `RedisSentinelStore` / `RedisSentinelCache`，`redis-cluster` 提供 `RedisClusterStore` / `RedisClusterCache`。首个 Sentinel URL 同时为 Sentinel 节点和 master 连接提供 ACL 凭据、数据库、协议与 TLS；池中连接仅 PING 回收、不校验角色，故障转移后旧 master 若仍可连可能继续被使用。Cluster 的 `mget` / `mset` 为顺序单键命令（避免 `CROSSSLOT`），且命令不受 `response_timeout` 限制。
>
> memcached：`incr` 先建计数器（缺键为 0）再增减；计数器无符号，减到 0 封底（Redis 可为负）；`expire(≤0)` 等价删除。

**缓存后端（bee_cache）：**
```rust
use bee_cache::{Cache, RedisCache};

let cache = RedisCache::new("redis://localhost:6379").await?;  // feature `redis`
cache.set("k", b"v".to_vec(), Some(60)).await?;
let v = cache.get("k").await?;
```

> `MemcacheCache`（feature `memcache`）接口相同；TTL `Some(0)` 在 Redis 后端走 `DEL`（`SET … EX 0` 会被拒绝），memcached 后端同样按删除处理（其 0 表示永不过期）；`incr` 对非数值报序列化错误。

### ProtectedCache / 缓存三防

`bee_cache::ProtectedCache` 为任意 `Cache` 提供 cache-aside 保护：`ProtectedCache::new(cache)`，`.negative_ttl(Duration)` 默认 30s（>0），`.ttl_jitter(f64)` 默认 0.10（0.0–1.0）。

`get_or_load(key, ttl, loader)` 的 loader 返回 `Future<Output = Result<Option<Vec<u8>>, CacheError>>`。按 key 的进程内 singleflight（防击穿）让同 key 并发调用只跑一次 loader 并共享结果；`Ok(None)` 写入 `negative_ttl` 的负标记（防穿透）；正/负 TTL 加 ± jitter（防雪崩）；缓存错误降级到 loader（get 出错按 miss，set/delete 出错忽略）。取消 leader 会唤醒等待者并清理 in-flight 槽位；`Err` 不缓存并同时传播给 leader 与等待者。

缓存写入与 `invalidate(key)` 按 key 串行化（分段异步锁）；`invalidate(key)` 删除值与负标记（忽略 `NotFound`，其余错误向上传播）并令 key 的 in-flight singleflight 退役，使等待者重试、失效后的新调用重新加载。竞态中的写入不会把陈旧数据写回，其他无关 key 也不受影响。

保留的条目键空间为 `bee:protect:val:<key>` / `bee:protect:neg:<key>`（原生缓存的使用方、Session 与 latency 不受影响）。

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

> 限制：singleflight 与按 key 串行化状态均为进程内；多实例部署请用 `RedisLock` 或粘性路由。

**搜索引擎（已实现，opt-in）：**
```rust
use bee_search::SearchEngine;
use bee_search::elasticsearch::Elasticsearch;   // 需启用 feature `elasticsearch`
let engine = Elasticsearch::new("http://localhost:9200");   // 同步构造（无 `?`）
let result = engine.search("my_index", serde_json::json!({"query": {"match_all": {}}})).await?;

// 滚动分页：返回带 scroll_id 的结果，再用 scroll() 翻页
let page = engine.search_scroll("my_index", serde_json::json!({"query": {"match_all": {}}}), "5m").await?;
if let Some(scroll_id) = page.scroll_id {
    let next = engine.scroll(scroll_id).await?;
}
```

> 其余驱动写法相同，均须按需启用：`opensearch`, `clickhouse`（feature 同名）。`search_scroll` / `scroll` 适用于 Elasticsearch 与 OpenSearch；ClickHouse 无滚动游标。

**图数据库（已实现，opt-in）：**
```rust
use bee_graph::{GraphDB, Vertex};
use bee_graph::neo4j::Neo4j;   // 需启用 feature `neo4j`
let db = Neo4j::new("http://localhost:7474")   // 同步构造（无 `?`）
    .with_basic_auth("neo4j", "password");      // 标准认证服务器；ArangoDB 同名方法
let v = db.add_vertex(Vertex {
    id: "p1".into(),
    label: "Person".into(),
    properties: [("name".to_string(), serde_json::json!("Alice"))].into_iter().collect(),
}).await?;
```

> 其余驱动写法相同，均须按需启用：`nebulagraph`, `arangodb`（feature 同名）。

**时序数据库（已实现，opt-in）：**
```rust
use bee_tsdb::{Point, TimeSeriesDB};
use bee_tsdb::influxdb::InfluxDB;   // 需启用 feature `influxdb`
let tsdb = InfluxDB::new("http://localhost:8086")   // 同步构造（无 `?`）
    .with_token("my-api-token");                    // InfluxDB v2 API Token
tsdb.write_point(Point {
    measurement: "cpu".into(),
    tags: [("host".to_string(), "srv1".to_string())].into_iter().collect(),
    fields: [("value".to_string(), serde_json::json!(0.85))].into_iter().collect(),
    timestamp: chrono::Utc::now(),
}).await?;
```

> 其余驱动写法相同，均须按需启用：`iotdb`, `questdb`（feature 同名）。QuestDB `write_batch` 要求批次内 measurement 与列集合一致，不一致时返回 `WriteError`。

## Session

```rust
let cache = Arc::new(MemoryCache::new());
let mut session = Session::new(cache, Duration::from_secs(3600));
session.set("user_id", &"123")?;
let uid: String = session.get("user_id")?.unwrap();
```

> 后端由实现了 `bee_cache::Cache` 的任意缓存提供：`MemoryCache` / `RedisCache` / `MemcacheCache`。

## 日志

```rust
Logger::new()
    .level(Level::INFO)
    .output(Output::MultiFile("logs/"))
    .init()?;
```

## 模板

```rust
let engine = TemplateEngine::new("views/")?;
let result = engine.render("hello.html", &context! { name: &"World" })?;
// → "Hello, World!"
```

## CLI 工具

```bash
# 创建项目（生成可运行的脚手架：Cargo.toml + src/main.rs）
bee-rust new my-app

# 生成代码
bee-rust generate controller user
bee-rust generate model user --fields "name:string,age:int"

# 开发运行（--watch 监听 src/ 变化自动重启）
bee-rust run
bee-rust run --watch

# 打包部署（cargo build --release + 复制到 dist/）
bee-rust pack

# 数据库迁移（在目标 crate 生成迁移入口并运行）
bee-rust migrate init    # 生成 src/bin/bee_migrate.rs（已存在则拒绝，不覆盖）
bee-rust migrate run     # cargo run --bin bee_migrate
```

> 说明：`pack --target` 参数为预留接口，当前打包流程不区分目标平台。
