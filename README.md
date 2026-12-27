<!-- Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz -->
# Beerust

[简体中文](README.md) · [English](docs/README.en.md) · [한국어](docs/README.ko.md) · [Русский](docs/README.ru.md) · [Deutsch](docs/README.de.md) · [Français](docs/README.fr.md) · [Español](docs/README.es.md) · [Português](docs/README.pt.md) · [हिन्दी](docs/README.hi.md) · [العربية](docs/README.ar.md) · [বাংলা](docs/README.bn.md) · [Bahasa Indonesia](docs/README.id.md) · [日本語](docs/README.ja.md)

Beerust是一个 Rust 语言的生产级 Web 框架，设计哲学源自 Go 的 Beego框架，用 Rust 惯用的 trait、macro、类型系统重新表达。

## 项目吉祥物：Rusty

<img src="docs/rusty.svg" width="360" alt="Rusty 正面悬停，翅膀展开成环，前足抱着锈橙工具盒">

### 角色卡

**名字** Rusty（锈锈）——Rust 的锈色，也是它工装裤上蹭的那点铁锈。

**形象**：一只毛茸茸的工程师蜜蜂。琥珀金的绒毛覆满圆滚滚的腹部，三道炭黑条纹像系歪了的工装背带；四片透明的翅膀薄得能透光，悬停时嗡出残影；复眼是两颗玻璃珠似的黑曜石，各有一粒高光；前足抱着一只磨得发亮的锈橙色工具盒——那是它的花粉篮，里面从来不装花粉，装的是依赖。

**性格**：工作狂，乐天派，轻度强迫症。

- 修蜂巢时用触角逐格检查，像跑 lint 一样较真
- 花粉篮里的依赖锁版本锁得死死的，谁动它跟谁急
- 追 bug 时会悬停在半空不动，翅膀快得只剩一圈虚影
- 发布新版本那天，会在蜂巢门口跳蜜蜂的 8 字摇摆舞

### 视觉规范

| 元素 | 规范 |
|------|------|
| 主体 | 琥珀金 `#F5B301`，腹部绒毛短而密，边缘一圈高光 |
| 条纹 | 炭黑 `#1F1A17`，三道，只在腹部 |
| 翅膀 | 透明浅蓝 `#CFE8F5`，40% 不透明度，画得出脉络 |
| 复眼 | 深棕黑 `#2A1E16`，椭圆，左上角一粒高光 |
| 点缀 | 锈橙 `#B7410E`（工具盒、领结），铁锈色是它的签名 |

### 表情集

| 表情 | 画面 | 什么时候 |
|------|------|---------|
| 元气满满 | `(^o^)` 绒毛炸起，翅膀高频振动 | 测试全绿的时候 |
| 悬停调试 | `o(°▽°)o` 悬在半空，只剩翅膀残影 | 追一个难缠的 bug |
| 满载而归 | `(≧▽≦)` 工具盒鼓鼓的，飞得歪歪扭扭 | 新驱动接入成功 |
| 打瞌睡 | `(-_-)zZ` 蹲在蜂巢门口，触角耷拉 | 深夜没有流量 |
| 炸毛 | `(#°益°)` 尾针竖起来 | 安全过滤器拦到攻击 |

### 招牌动作

1. **悬停调试** —— 发现 bug 就悬停在代码上方，翅膀嗡成虚影，盯着看，直到你改完。
2. **8 字摇摆舞** —— 每次发布新版本，绕着蜂巢跳一整圈，向全窝宣告"花开好了"。真蜜蜂靠这个传递花源位置，Rusty 靠这个传递 changelog。
3. **梳毛** —— 前足反复擦触角。你以为它在爱美，其实它是在检查配置有没有热更新。

### 它会出现在哪

- **Logo**：正面悬停姿势，翅膀展开成圆环，正好圈住名字。
- **404 页**：悬停在一片空花田上，迷茫地转圈——"蜜呢？"
- **CLI**：启动横幅上的一行小蜜蜂，跑测试时蹲在旁边监工。
- **发布公告**：跳 8 字舞的那一张。


<!-- pet-expressions:start -->
## 项目宠物表情形态 · Rusty

<table align="center">
<tr><td align="center"><img src="docs/pet-expressions/smile.svg" width="88" alt="笑"><br><b>笑</b><br><code>:emoji-smile:</code></td><td align="center"><img src="docs/pet-expressions/joy.svg" width="88" alt="欢乐"><br><b>欢乐</b><br><code>:emoji-joy:</code></td><td align="center"><img src="docs/pet-expressions/cry.svg" width="88" alt="哭"><br><b>哭</b><br><code>:emoji-cry:</code></td><td align="center"><img src="docs/pet-expressions/depressed.svg" width="88" alt="沮丧"><br><b>沮丧</b><br><code>:emoji-depressed:</code></td><td align="center"><img src="docs/pet-expressions/terrified.svg" width="88" alt="惊恐"><br><b>惊恐</b><br><code>:emoji-terrified:</code></td><td align="center"><img src="docs/pet-expressions/angry.svg" width="88" alt="愤怒"><br><b>愤怒</b><br><code>:emoji-angry:</code></td></tr>
<tr><td align="center"><img src="docs/pet-expressions/coquettish.svg" width="88" alt="撒娇"><br><b>撒娇</b><br><code>:emoji-coquettish:</code></td><td align="center"><img src="docs/pet-expressions/cute.svg" width="88" alt="卖萌"><br><b>卖萌</b><br><code>:emoji-cute:</code></td><td align="center"><img src="docs/pet-expressions/pleasing.svg" width="88" alt="讨好"><br><b>讨好</b><br><code>:emoji-pleasing:</code></td><td align="center"><img src="docs/pet-expressions/knocking.svg" width="88" alt="敲打"><br><b>敲打</b><br><code>:emoji-knocking:</code></td><td align="center"><img src="docs/pet-expressions/facepalm.svg" width="88" alt="捂脸"><br><b>捂脸</b><br><code>:emoji-facepalm:</code></td><td align="center"><img src="docs/pet-expressions/tongue.svg" width="88" alt="吐舌头"><br><b>吐舌头</b><br><code>:emoji-tongue:</code></td></tr>
</table>

> 12 种彩色动态形态：笑 / 欢乐 / 哭 / 沮丧 / 惊恐 / 愤怒 / 撒娇 / 卖萌 / 讨好 / 敲打 / 捂脸 / 吐舌头。每个 SVG 自带表情、情绪特效与整体动效，并遵循 `prefers-reduced-motion`。
<!-- pet-expressions:end -->

<!-- assets-license:start -->
## 视觉资产授权 / Visual Assets License

本项目的项目宠物、图片、图标、表情（包括 `docs/pet-expressions/` 等目录下的
SVG / PNG）**不是开源资产**，版权归作者所有。未经书面许可不得复制、修改、再分发或
用于商业用途；商业使用需取得商业授权，联系 **erik@erik.xyz**。详见
[ASSETS-LICENSE.md](ASSETS-LICENSE.md)。

> 代码部分仍遵循仓库原有 `LICENSE`；第三方素材（如明确标注的 Go Gopher 等）仍遵循其原许可证。
<!-- assets-license:end -->


## 设计目标

| 目标 | 指标 |
|------|------|
| **开发体验** | 从 `bee-rust new` 到首请求 < 30 秒 |
| **性能** | 控制器层开销 < 5%（对比裸 axum），P99 路由延迟 < 100µs |
| **编译速度** | 元 crate 全量编译 < 60s（release），增量编译 < 5s |
| **二进制体积** | 最小应用（仅 router）< 5MB（strip + LTO） |
| **安全性** | 0 unsafe 业务代码；所有 FFI 封装在独立 `*-sys` crate |
| **兼容性** | Rust 1.80+ MSRV，跟踪 stable |

## 设计原则

1. **Beego 哲学，Rust 表达** — MVC、命名空间、过滤器链，用 trait + macro 实现
2. **渐进增强** — 最小核心只依赖 axum + tokio，其他全部 feature gate
3. **显式优于隐式** — 路由注册、模型映射、中间件顺序全部代码显式声明
4. **零成本抽象** — trait 静态分发，macro 编译期展开，不引入虚函数开销
5. **存储引擎独立性** — 每个引擎 trait 可单独替换实现，不影响上层业务
6. **观测性内置** — tracing + metrics 埋点全框架覆盖，结构化日志默认开启

## 架构设计

### Crate 拓扑

```
bee_rust/           # 元 crate，re-export + feature flags
bee_router/         # 路由 + 控制器 + Context + 过滤器链
bee_orm/            # ORM — Model trait + QuerySet
bee_kv/             # KV/Cache 统一抽象 — Redis、Memcached
bee_search/         # 搜索/分析引擎 — Elasticsearch + OpenSearch + ClickHouse
bee_graph/          # 图数据库 — Neo4j + NebulaGraph + ArangoDB
bee_tsdb/           # 时序数据库 — InfluxDB + Apache IoTDB + QuestDB
bee_config/         # 配置管理 — INI（[default] + runmode 段覆盖）+ 热更新
bee_cache/          # 缓存抽象 — Memory、Redis、Memcache
bee_session/        # Session — Memory、Redis（已实现） / Cookie、Database（规划中） 后端
bee_logs/           # 日志 — 多级日志 + tracing 集成
bee_template/       # 模板渲染 — 基于 tera
bee_cli/            # CLI — 脚手架/代码生成/开发运行/打包（含 migrate init/run）
```

### 架构图

```
                          ┌───────────────────────┐
                          │  bee_rust  (meta)      │
                          │  re-export + features  │
                          └───────────┬───────────┘
                                      │
              ┌───────────────────────┼───────────────────────┐
              │                       │                       │
     ┌────────▼────────┐    ┌────────▼────────┐    ┌────────▼────────┐
     │    Web Layer     │    │   Data Layer    │    │   Tool Layer    │
     └────────┬────────┘    └────────┬────────┘    └────────┬────────┘
              │                       │                       │
  ┌───────────┼───────────┐  ┌───────┼───────┐  ┌───────────┼───────────┐
  │ bee_router            │  │ bee_orm        │  │ bee_cli               │
  │  - route register     │  │  - Model/Query  │  │  - scaffolding        │
  │  - controller trait   │  │  - QuerySet    │  │  - hot reload          │
  │  - filter chain       │  │  - Connection   │  │  - code generation    │
  │  - param extract      │  │                 │  │                       │
  ├────────────────────────┤  ├────────────────┤  ├───────────────────────┤
  │ bee_template           │  │ bee_config     │  │ bee_logs              │
  │  - template render     │  │  - INI         │  │  - multi-level log    │
  │  - HTML/JSON           │  │  - hot reload   │  │  - tracing integrate  │
  ├────────────────────────┤  ├────────────────┤  └───────────────────────┘
  │ bee_session            │  │ bee_cache      │
  │  - session management  │  │  - cache trait  │
  │  - Memory/Redis        │  │  - Mem/Redis    │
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

### Crate 依赖关系

```
bee_config (无依赖)
bee_logs   (无依赖)
bee_cache  → bee_config
bee_kv     → bee_config
bee_session → bee_cache, bee_config
bee_template (无依赖)
bee_orm    → bee_config, bee_cache
bee_search → bee_config
bee_graph  → bee_config
bee_tsdb   → bee_config
bee_router → bee_session, bee_template, bee_config, bee_logs
bee_cli    → bee_router, bee_orm
bee_rust   → 全部上述 crate (re-export)
```

### 支持的数据库

| 类别 | 数据库 | 对应 Crate | Feature Flag |
|------|--------|-----------|-------------|
| **关系型** | SQLite | `bee_orm` | `sqlite`（bee_rust：`orm-sqlite`） |
| | PostgreSQL | `bee_orm` | `postgres` / `postgres-tls`（bee_rust：`orm-postgres` / `orm-postgres-tls`） |
| | MySQL 5.7 / 8.0 / 8.4 / 9.x · MariaDB 10.11+ | `bee_orm` | `mysql`（bee_rust：`orm-mysql`） |
| | TiDB | `bee_orm` | `mysql` |
| **字段类型** | 日期 / Decimal | `bee_orm` | `chrono` / `rust_decimal`（bee_rust：`orm-chrono` / `orm-rust_decimal`） |
| **KV / 缓存** | Redis | `bee_kv` / `bee_cache` | `redis` / `redis-tls` / `redis-sentinel` / `redis-cluster` |
| | Memcached | `bee_kv` / `bee_cache` | `memcached` / `memcache` |
| **搜索 / 分析** | Elasticsearch | `bee_search` | `elasticsearch` |
| | OpenSearch | `bee_search` | `opensearch` |
| | ClickHouse | `bee_search` | `clickhouse` |
| **图数据库** | Neo4j | `bee_graph` | `neo4j` |
| | NebulaGraph | `bee_graph` | `nebulagraph` |
| | ArangoDB | `bee_graph` | `arangodb` |
| **时序数据库** | InfluxDB | `bee_tsdb` | `influxdb` |
| | Apache IoTDB | `bee_tsdb` | `iotdb` |
| | QuestDB | `bee_tsdb` | `questdb` |

### 请求过滤器链

```
请求 → [SecurityFilter 攻击检测] → [Session 恢复] → [参数验证] → [prepare 钩子] → [handle 处理] → [finish 钩子] → 响应
                  ↓ 任何环节可中断（类似 Beego 的 Abort）
```

## 功能介绍

功能概览见下，各模块的详细用法、代码示例与 API 说明见 [API 参考](docs/api.md)。

### Web 核心（bee_router）

MVC 控制器：`Controller` trait + `Context`，支持路由命名空间、RESTful 方法注册、请求过滤器链。

- 响应输出：`ctx.json()` / `ctx.text()` / `ctx.html()`
- 重定向 / 中断：`ctx.redirect()` / `ctx.abort()`
- 会话访问：`ctx.session` / `ctx.session_mut()`；cookie 属性经 `ContextConfig::cookie_options`（`Secure` / `SameSite` / `Path`）配置
- 控制器挂载：`Router::context(ContextConfig::new(cache, templates))` 后由 `ns.controller("/path", MyController)` 注册，自动运行 Session + Filter + `dispatch` 管线（详见 API 参考）
- 延迟预算（opt-in）：`Router::latency(LatencyConfig::new(cache))` 为 GET/HEAD 设置默认 6ms 总预算（4ms handler + 2ms 缓存降级），公开响应可缓存并在超时后以 `X-Bee-Cache: stale` 降级；无缓存返回 504。写请求保持 30s；`LatencyStats` 提供 P50/P99。
- 幂等重放（opt-in）：`Router::idempotency(IdempotencyConfig::new(cache))` 对非 GET/HEAD 请求要求 `Idempotency-Key`（1–128 位 ASCII 字母数字或 `-_.`，非法返回 400）；哈希后的键按 method / path / `Host` / `Authorization` / `Cookie` / `Accept` / `Content-Type` / body 限定作用域，已完成的 2xx 响应（≤ 1 MiB）以 `X-Bee-Idempotency: replayed` 重放并在重放时剥离 `Age`，`Cache-Control` 含 `no-store` / `private` / `no-cache` 的响应不缓存，超大请求体返回 413，进程内重复请求返回 409 `in-progress`；缓存读写超时 2s。

### 安全检测（`security` feature）

基于 [security-rust](https://crates.io/crates/security-rust) 的攻击检测过滤器，覆盖 XSS、SQL 注入、命令注入、SSRF 等 32 种攻击类型，一行开启：

```rust
let security = SecurityFilter::new();  // 32 个检测器全开
```

### ORM（bee_orm）

`#[derive(Model)]` 派生宏（支持 `#[bee(table / column / pk / auto / ignore / auto_now_add / soft_delete / shard_key / index / unique)]`）+ QuerySet 链式查询与执行（`all` / `one` / `count` / `exists` / `update` / `delete` / `filter_in`，聚合 `sum` / `avg` / `min` / `max`）+ 非破坏性迁移（`migrate::create_table` / `add_missing_columns` / `sync`，`#[bee(unique)]` / `#[bee(index)]` 自动建索引）+ 关系查询（`belongs_to` / has_many `children*` / 多对多 `m2m`）+ JSON 列（`serde_json::Value`）+ 三后端连接池（含事务与超时控制），支持 SQLite、PostgreSQL、MySQL、TiDB；分库分表（`ShardedPools` + `HashRouter`，`#[bee(shard_key)]` / `for_model` 直接按实例路由，分片键必须由调用方提供——不能是自动/时间戳字段，NULL 不可路由；查询必须带分片键，不支持跨分片查询/事务）。支持 MySQL 5.7–9.x 与 MariaDB 10.11+；`sync_all_parallel` 并发迁移所有分片，`all_shards()` / `pools()` 暴露连接池供运维使用。统一 `PoolStatus` / `pool_status()` 与慢查询包装器 `TimedDb`；分片错误单独归入 `OrmError::ShardError`，`OrmError` 为 `#[non_exhaustive]`。`CheckedConn` 实现了 `Db`，`Model` / `QuerySet` 操作（含 `create()` 回读）可在同一连接上的 `begin()` 事务内执行；连接被丢弃或出错时回滚（SQLite 同步，PostgreSQL/MySQL 在 Tokio 运行时上尽力回滚，MySQL 无运行时则退回连接池取连接时的 reset），MySQL 多语句插入/事务操作在同一把锁下串行化。

### 配置管理（bee_config）

`#[derive(Config)]` 派生宏：INI 加载（`[default]` 段，`BEE_RUNMODE` 或 `[default]` 里的 `runmode` 选中的 `[dev]`/`[prod]` 段覆盖同名键）+ 热更新；只依赖 `bee_rust` 时用 `#[config(crate = "bee_rust::bee_config")]`。

### 存储引擎

KV / Cache（Redis / Memcached）、搜索引擎（Elasticsearch / OpenSearch / ClickHouse）、图数据库（Neo4j / NebulaGraph / ArangoDB）、时序数据库（InfluxDB / IoTDB / QuestDB）统一 trait 抽象，驱动按 feature gate 编译；Redis 后端使用真实连接池（`deadpool-redis`），并提供分布式锁 `bee_kv::RedisLock`（`SET NX PX` 获取 + Lua 释放、`acquire` 有界等待、`try_lock_with_watchdog` 自动续期）。Redis 池提供 `status()` / `RedisPoolStatus`、可配置响应超时的 `RedisOptions`，`redis-tls` 支持 `rediss://` 与 URL 内的 ACL 凭据；`redis-sentinel` / `redis-cluster` 分别提供 Sentinel 与 Cluster 的 KV/缓存后端；连接池与 Memcache 辅助实现由 `bee_cache::shared` 统一提供。Sentinel 的首个 Sentinel URL 同时为 master 连接提供 ACL 凭据、数据库、协议与 TLS；池中连接仍只 PING 回收、不校验角色，故障转移后旧 master 若仍可连可能继续被使用。Cluster 命令不受响应超时约束。搜索引擎支持 ES/OS 滚动分页（`search_scroll` / `scroll_id`）；InfluxDB 支持 `.with_token()`，Neo4j / ArangoDB 支持 `.with_basic_auth()`。缓存侧新增 `bee_cache::ProtectedCache`：cache-aside `get_or_load(key, ttl, loader)` 带按键的进程内 singleflight（防击穿）、负缓存（`negative_ttl` 默认 30s，防穿透）、TTL 抖动（`ttl_jitter` 默认 ±10%，防雪崩）与 `invalidate(key)`：按 key 与缓存写入串行化，使在途 singleflight 退役，并让失效后的调用方重新加载最新数据，互不相关的 key 不受影响；保留 `bee:protect:val:` / `bee:protect:neg:` 命名空间；singleflight 仅在进程内生效，跨实例请使用 `RedisLock`。

### Session、日志、模板

- Session：Memory、Redis（已实现）/ Cookie、Database（规划中）
- 日志：多级日志 + tracing 集成
- 模板：基于 tera 渲染

### CLI 工具

```bash
bee-rust new my-app            # 创建项目脚手架
bee-rust generate controller user
bee-rust run --watch           # 开发运行（热重载）
bee-rust pack                  # 打包部署
```

## 使用步骤

### 环境要求

- Rust 1.80+
- Cargo

### 安装

```bash
# 克隆项目
git clone https://github.com/erikwang2013/bee-rust.git
cd bee-rust

# 编译
cargo build --workspace

# 运行测试
cargo test --workspace
```

### 快速开始

```bash
# 使用 CLI 创建新项目
cargo run -p bee_cli -- new hello
cd hello

# 运行开发服务器
cargo run
```

### 在项目中使用

```toml
[dependencies]
bee_rust = { version = "1.8.1", features = ["full"] }
```

`full` 包含核心 crate 与安全过滤；存储后端按需用透传 feature 开启，例如
`features = ["kv-redis", "cache-redis", "orm-postgres", "search-elasticsearch", "graph-neo4j", "tsdb-influxdb"]`（完整列表见 `crates/bee_rust/Cargo.toml`）。

## 技术说明

### 技术栈

| 层 | 技术 |
|----|------|
| HTTP 基座 | axum 0.8 + tower 0.5 |
| 异步运行时 | tokio 1.x |
| 序列化 | serde + serde_json |
| 模板引擎 | tera 1.x |
| 日志底层 | tracing + tracing-subscriber |
| CLI | clap 4 |
| 配置解析 | 自研 INI（`[default]` + runmode 段覆盖） |
| 错误处理 | thiserror |
| 过程宏 | syn + quote + proc-macro2 |

### 设计模式

| 模式 | 应用 |
|------|------|
| **Builder** | Logger, Router, QuerySet |
| **Trait 抽象** | Cache, KvStore, SearchEngine, GraphDB, TimeSeriesDB |
| **派生宏** | `#[derive(Model)]`, `#[derive(Config)]` |
| **Feature Gate** | 驱动实现按需编译（redis, memcached, elasticsearch 等） |
| **Filter Chain** | 请求过滤器链，对标 Beego Filter |

### Crate 清单

| Crate | 功能 | 对标 Beego |
|-------|------|-----------|
| `bee_rust` | 元 crate，统一入口 | — |
| `bee_router` | 路由 + 控制器 + Context + 过滤器 + 幂等重放（遵守 Cache-Control） | `server/web`, `context` |
| `bee_orm` | ORM + QuerySet + 分片易用性 + 连接池观测 + 事务 CheckedConn | `client/orm` |
| `bee_kv` | KV/Cache 统一抽象 + Redis 池/锁/TLS/HA | `client/cache`（扩展） |
| `bee_search` | 搜索/分析引擎 | —（新增） |
| `bee_graph` | 图数据库 | —（新增） |
| `bee_tsdb` | 时序数据库 | —（新增） |
| `bee_config` | 配置管理 + 热更新 | `client/config` |
| `bee_cache` | 缓存抽象 + ProtectedCache（singleflight / 负缓存 / TTL 抖动 / 按 key 串行失效） | `client/cache` |
| `bee_session` | Session 管理（Memory/Redis 已实现；Cookie/Database 规划中） | `server/web/session` |
| `bee_logs` | 日志 | `logs` |
| `bee_template` | 模板渲染 | —（增强） |
| `bee_cli` | CLI 工具 | `bee` 工具 |

### 测试覆盖

全仓 539 个测试通过：

| Crate | 测试数 |
|-------|--------|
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

## 欢迎支持

如果这个项目对你有帮助，欢迎扫描二维码打赏支持，谢谢！

**微信支付**

<img src="docs/weixinpay.png" width="160" height="175" alt="微信支付">

**支付宝**

<img src="docs/alipay.png" width="160" height="175" alt="支付宝">

### 许可证

Apache-2.0
