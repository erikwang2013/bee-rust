<!-- Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz -->
# Beerust API 참조

[简体中文](api.md) · [English](api.en.md) · [한국어](api.ko.md) · [Русский](api.ru.md) · [Deutsch](api.de.md) · [Français](api.fr.md) · [Español](api.es.md) · [Português](api.pt.md) · [हिन्दी](api.hi.md) · [العربية](api.ar.md) · [বাংলা](api.bn.md) · [Bahasa Indonesia](api.id.md) · [日本語](api.ja.md)

[README](README.ko.md)로 돌아가기.

이 문서는 Beerust 프레임워크의 API 참조입니다: 각 모듈의 사용법, 코드 예제와 인터페이스 설명.

## Web 핵심 (bee_router)

### 컨트롤러 정의

```rust
use async_trait::async_trait;  // Cargo.toml에 async-trait = "0.1" 추가
use bee_rust::bee_router::context::RouterError;
use bee_rust::prelude::*;

// 컨트롤러 정의
struct UserController;

#[async_trait]
impl Controller for UserController {
    async fn handle(&self, ctx: &mut Context) -> Result<(), RouterError> {
        ctx.json(&serde_json::json!({"users": []}))
    }
}
```

### 라우터에 컨트롤러 마운트

`Router::context(ContextConfig::new(cache, templates))`로 파이프라인 자원을 주고 `ns.controller(path, ctrl)`로 컨트롤러를 마운트(모든 HTTP 메서드)하면 Session 복원, 필터, `prepare` / `handle` / `finish`, Session 저장 / `Set-Cookie`가 실행됩니다. `ContextConfig`는 TTL, 필터, `CookieOptions`(`Secure` / `SameSite` / `Path`)를 가집니다.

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


### 라우팅 등록

```rust
// handler는 axum handler——상태가 없으면 일반 async fn
async fn list_users() -> &'static str { "[]" }
async fn create_user() -> &'static str { "created" }

// 라우팅 등록
let router = Router::new()
    .ns("/api/v1", |ns| {
        ns.get("/users", list_users)
          .post("/users", create_user);
    });
```

> 경로 문법은 axum 0.8 기준: 동적 세그먼트는 `{name}`(예: `/users/{id}`); `:name`은 build 시 panic(실측). `ns` 접두사는 그룹 내 경로와 그대로 이어 붙습니다: `ns("/api/v1", …)` + `/users` → `/api/v1/users`; 빈 접두사(`ns("", …)`)도 유효하며 그룹 내 경로가 곧 전체 경로입니다.

### 상태가 있는 handler

handler는 axum handler입니다: 공유 상태는 `State`로 주입하고 `Router::with_state`로 조립합니다(`axum`은 직접 의존이어야 하며 CLI 스캐폴드의 Cargo.toml에 이미 포함). 상태 없는 라우트는 `build()`; handler가 `State`를 받으면 `axum::serve` 전에 `with_state`가 필요합니다. 대표적인 `Pool + Cache` 형태:

```rust
use std::sync::Arc;
use axum::extract::State;
use bee_rust::bee_cache::MemoryCache;
use bee_rust::bee_orm::pool::sqlite::Pool;
use bee_rust::prelude::*;

#[derive(Model)]
#[bee(crate = "bee_rust::bee_orm", table = "users")]  // bee_rust만 의존할 때의 표기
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
    let users = User::query().all(&state.pool).await.map_err(|e| e.to_string())?;  // 쿼리 1회
    Ok(format!("{} users", users.len()))
}

let app = Router::new()
    .ns("/api/v1", |ns| ns.get("/users", list_users))
    .with_state(AppState { pool, cache: Arc::new(MemoryCache::new()) });
```

### Context API

**Context 제공:**
- `ctx.json()` / `ctx.text()` / `ctx.html()` — 응답 출력
- `ctx.redirect()` — 리다이렉트
- `ctx.abort()` — 요청 중단
- `ctx.session` — 세션 접근

### 지연 예산 및 캐시 폴백

`Router::latency`는 opt-in GET/HEAD 지연 예산입니다. 기본 총합은 **6 ms**입니다: 핸들러용 4 ms에 캐시 폴백 예비 2 ms를 더한 것으로, 10 ms P99 목표 아래에서 스케줄링 여유를 남깁니다; `.deadline(10ms)`로 재정의합니다. 만료되면 캐시를 읽어 `X-Bee-Cache: stale` / `Age`가 포함된 공개 응답을 재생하거나 504 `"request timed out"` + `X-Bee-Deadline: exceeded`를 반환합니다. 쓰기 메서드는 이 예산에 포함되지 않으며 기존 30초/408 동작을 유지합니다.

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

캐시 계약:
- **GET 200** 응답만 저장됩니다; `Cache-Control`에 `public`이 있어야 하고 `private` / `no-store` / `no-cache`가 없어야 하며, `Set-Cookie`나 `Vary`가 없어야 하고, 본문의 `size_hint().exact()`가 64 KiB 이하여야 합니다. HEAD는 GET 키를 재사용하지만 절대 저장하지 않습니다.
- `Authorization` / `Range` / `Cache-Control: no-store` / `no-cache`가 있는 요청은 캐시를 우회하며 타임아웃 시 504를 반환합니다.
- TTL은 구성된 값과 응답 `max-age` 중 작은 쪽입니다; 쓰기는 캐시를 무효화하지 않으므로 응답은 최대 1 TTL까지 오래된 상태일 수 있습니다.
- 타임아웃된 GET은 **제한된 백그라운드 작업**(기본 128, `background_limit(0)`으로 비활성화)에서 계속되어 다음 요청을 위해 캐시를 예열합니다.
- 데드라인은 응답을 제한할 뿐 서버 측 작업을 제한하지 않습니다: SQLite/Postgres/MySQL/Redis 작업은 취소되지 않습니다. 롱폴링, SSE, 다운로드 라우트는 `latency`가 **없는** Router를 사용해야 합니다.
- `LatencyStats::snapshot()`은 요청 / 타임아웃 / 폴백 히트와 P50/P99 버킷 상한 및 정확한 `max_us`를 보고합니다.

### 멱등성 / 재생

`Router::idempotency(IdempotencyConfig::new(cache))`는 `Idempotency-Key` 헤더가 있는 비`GET`/`HEAD` 요청을 위한 opt-in 미들웨어입니다. 헤더가 없는 요청은 그대로 통과합니다. 키는 경계에서 검증되며 1~128자의 ASCII 영숫자 또는 `-_.`만 허용; 잘못된 키는 핸들러를 실행하지 않고 `400`을 반환합니다. 캐시 키는 메서드, 경로/쿼리, `Host`, `Authorization`, `Cookie`, `Accept`, `Content-Type`, 멱등 키, 요청 본문의 불투명 해시입니다.

요청 본문은 해시 계산을 위해 `max_request_body`(기본 2 MiB)까지 버퍼링된 뒤 변경 없이 핸들러에 전달됩니다. 초과하거나 읽을 수 없는 본문은 핸들러를 실행하지 않고 `413`과 `x-bee-idempotency: body-too-large`를 반환합니다. 완료된 `2xx` 응답 중 정확한 본문 크기가 `max_body`(기본 1 MiB) 이하인 것은 `ttl`(기본 24h) 동안 저장됩니다. `Set-Cookie` 또는 `Vary`가 있는 응답, 그리고 `Cache-Control`에 `no-store`·`private`·`no-cache` 지시자가 있는 응답은 캐시하지 않습니다. 저장 전에 hop-by-hop 헤더, `Content-Length`, `Date`, `Age`를 제거하고, 재생은 본문과 헤더를 재구성하며 `x-bee-idempotency: replayed`를 추가합니다. 디코딩 시 `Set-Cookie` 또는 `Vary`를 포함한 캐시 항목은 거부하고 miss로 처리합니다. 같은 프로세스에서 이미 진행 중인 키에 대한 중복 요청은 `409`와 `x-bee-idempotency: in-progress`를 반환합니다. RAII 가드가 완료·panic·drop 시 키를 해제합니다. 캐시 get/set은 `cache_timeout`(기본 2s)으로 제한됩니다(get 타임아웃/오류는 miss, set 타임아웃/오류는 캐시 생략). 이 레이어는 라우터의 30s 타임아웃 안에 있으며 `latency`는 여전히 최외곽입니다.

구성 빌더: `.ttl(Duration)`(≥1s), `.max_body(usize)`, `.max_request_body(usize)`, `.cache_timeout(Duration)`(>0).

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

> 제한: 중복 in-flight 가드는 프로세스 단위입니다. 캐시를 공유하는 프로세스 간 중복은 경쟁할 수 있으니 공유 잠금이나 키 기반 라우팅을 사용하세요. 캐시되는 것은 `Set-Cookie`/`Vary`가 없고 `Cache-Control`에 `no-store`/`private`/`no-cache` 지시자도 없는 `2xx` 응답뿐입니다.

## 보안 감지 (`security` feature)

[security-rust](https://crates.io/crates/security-rust) 기반의 공격 감지 필터로, XSS, SQL 인젝션, 명령어 인젝션, SSRF 등 32가지 공격 유형을 다룹니다:

```rust
use bee_rust::prelude::*;

let security = SecurityFilter::new();  // 32개 탐지기 모두 켜짐
```

`Cargo.toml`에서 활성화:
```toml
bee_rust = { features = ["security"] }
```

## ORM (bee_orm)

> `bee_rust`만 의존할 때: 모델에 `#[bee(crate = "bee_rust::bee_orm")]`를 붙이거나(권장), 모듈 상단에 `use bee_rust::bee_orm;`——전개는 기본적으로 `bee_orm::…` 경로를 쓰므로 둘 중 하나면 해석됩니다. 나머지 `bee_orm::` 경로는 `bee_rust::bee_orm::`로 바꿔 읽으세요(아래 예시는 `bee_orm` 직접 의존 기준).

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
    let pool = Pool::connect("app.db", 8)?;      // sqlite / postgres / mysql은 같은 형태

    // 스키마 — migrate::sync가 모델 메타데이터로 비파괴 DDL을 생성
    migrate::sync::<User, _>(&pool).await?;
    migrate::sync::<Post, _>(&pool).await?;

    // INSERT——insert()는 영향받은 행 수를 반환
    let user = User { id: 0, name: "alice".into(), age: Some(30), active: true, created_at: 0, deleted: false, cache: vec![] };
    user.insert(&pool).await?;

    // SELECT — 체이닝 필터 + 실행: all / one / count / exists / sum / avg
    let alice = User::query().filter_eq("user_name", "alice")?.one(&pool).await?.expect("inserted above");
    let adults = User::query().filter_gt("age", 18)?.order_by("id").limit(20).all(&pool).await?;
    let total = User::query().filter_lt("age", 65)?.count(&pool).await?;
    let any = User::query().filter_contains("user_name", "a")?.exists(&pool).await?;
    let avg_age = User::query().avg(&pool, "age").await?;

    // 관계 — children은 has_many, belongs_to는 부모 행; FK 강제 시 자식을 먼저 삭제
    Post { id: 0, user_id: Some(alice.id), title: "hello".into(), deleted: false }.insert(&pool).await?;
    let posts = rel::children::<Post, User, _>(&pool, &alice).await?;
    let author = rel::belongs_to::<User, _>(&pool, alice.id).await?;
    let matching = Post::query().filter_in("title", &[Value::Text("hello".into())])?.all(&pool).await?;

    // UPDATE / DELETE — delete는 소프트 삭제(플래그 반전); with_deleted() / hard_delete()로 우회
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

    // 트랜잭션 — `get()`으로 커넥션을 보유; `CheckedConn`은 `Db`를 구현(sqlite 호출은 동기)
    let conn = pool.get()?;
    conn.begin()?;
    conn.execute("INSERT INTO users (user_name, active) VALUES (?, ?)", &[Value::from("carol"), Value::from(true)])?;
    conn.commit()?;

    Ok(())
}
```

> 트랜잭션: `CheckedConn`이 이제 `bee_orm::Db`를 구현하므로 `Model` / `QuerySet` 호출이 꺼낸 트랜잭션 커넥션 위에서 실행됩니다: `user.insert(&conn).await?`, `User::query().one(&conn).await?`, `user.create(&conn).await?` 모두 트랜잭션 안에서 실행됩니다. 트랜잭션 도중 `CheckedConn`을 drop하면 롤백됩니다: SQLite는 동기 `ROLLBACK`을 실행하고, PostgreSQL/MySQL은 현재 Tokio 런타임에서 best-effort `ROLLBACK`을 spawn합니다(런타임이 없으면 MySQL은 풀 check-out 리셋으로 폴백); `begin()`으로 시작한 트랜잭션만 추적됩니다. MySQL `CheckedConn`은 이제 내부 비동기 뮤텍스를 사용하며 다중 문장 작업을 직렬화합니다; SQLite `CheckedConn`의 `Db` 호출은 여전히 동기/블로킹입니다.

> 쓰기 두 형태: `insert()`는 영향받은 행 수(`u64`)를, `create()`는 삽입 후 행을 되읽어 `auto` 기본 키·기본값이 채워진 인스턴스를 반환합니다(되읽기 실패 시 `NotFound`)——키가 필요하면 `create()`(아래 m2m 예시).

> 마이그레이션 사용 가능: `bee_orm::migrate`(`create_table` / `add_missing_columns` / `sync`)가 방언별 DDL을 생성합니다 — 테이블 생성과 누락 컬럼 추가만 하고, 삭제나 변경은 하지 않습니다. 관계 읽기는 `belongs_to`, has_many(`children*`), many-to-many(`m2m`)를 지원합니다. `#[bee(fk = …)]`는 외래 키 DDL을 생성합니다: postgres와 sqlite(bundled 빌드)는 강제하고, mysql은 테이블 수준 외래 키를 opt-in으로 켤 수 있습니다(아래).
>
> 인덱스: `#[bee(index)]` / `#[bee(unique)]`가 `Model::indexes()`의 `IndexDef`를 생성하고 `create_table` / `sync` / `add_missing_columns`가 `{table}_{column}_idx` / `_uniq`를 생성(SQLite/Postgres `IF NOT EXISTS`, MySQL `information_schema.statistics`).
>
> 안전성: `order_by`는 `column [ASC|DESC]` 검증; `filter_contains`는 `%`/`_`/`!` 이스케이프(`ESCAPE '!'`); 실행 SQL은 `LIMIT`/`OFFSET` 바인딩; SQLite는 `busy_timeout=5s` + WAL; Postgres는 미지원 타입/디코드 실패에 `QueryError`.

### 다대다(`m2m`)

구조체 수준에서 `#[bee(m2m(Target))]`로 선언; 조인 테이블은 `create_table` / `sync`가 만듭니다(대상 모델 먼저, 그다음 선언 모델):

```rust
use bee_orm::m2m;

#[derive(Model)]
#[bee(table = "users")]
#[bee(m2m(Tag))]                             // 조인 테이블 user_tag, 컬럼 user_id / tag_id
struct User {
    #[bee(pk, auto)]
    id: i64,
    name: String,
}

migrate::sync::<Tag, _>(&pool).await?;       // 대상 모델 먼저
migrate::sync::<User, _>(&pool).await?;      // 선언 모델이 조인 테이블 생성

// create()는 삽입 후 인스턴스를 되읽음(auto pk 채워짐)——바로 관계 조작 가능
let user = User { id: 0, name: "alice".into() }.create(&pool).await?;
let tag = Tag { id: 0, name: "rust".into() }.create(&pool).await?;

m2m::attach::<User, Tag, _>(&pool, &user, &tag).await?;   // 중복 attach -> 복합 PK 오류
let tags = m2m::related::<User, Tag, _>(&pool, &user).await?;
m2m::detach::<User, Tag, _>(&pool, &user, &tag).await?;   // 멱등: 두 번째 호출은 0행
```

> 이름 재정의: `#[bee(m2m(Tag, table = "user_tag", local = "user_id", foreign = "tag_id"))]`; 조인 테이블은 `create_table` / `sync`로만 생성되며 `add_missing_columns`는 건드리지 않습니다.

### JSON 컬럼

`serde_json::Value` 필드는 sqlite `TEXT` / postgres `JSONB` / mysql `JSON`에 매핑됩니다:

```rust
#[derive(Model)]
#[bee(table = "docs")]
struct Doc {
    #[bee(pk, auto)]
    id: i64,
    body: serde_json::Value,           // 필수
    extra: Option<serde_json::Value>,  // nullable
}
```

> NULL 의미론: SQL `NULL`은 `None`으로, 저장된 JSON `null` 문서는 `Some(Json::Null)`로 디코딩됩니다 — 둘은 다릅니다.

### MySQL 테이블 수준 외래 키(opt-in)

> MySQL 9와 MariaDB 10.11+는 컬럼 수준 `REFERENCES`를 강제합니다. MySQL 5.7/8.x는 파싱 후 무시합니다. 참조 대상 테이블을 먼저 생성하세요.

```rust
use bee_orm::{MigrateOptions, migrate};

let opts = MigrateOptions { table_level_fk: true };       // mysql 전용
migrate::sync_with::<User, _>(&pool, opts).await?;
```

> 켜면 새 테이블과 추가된 컬럼에 테이블 수준 `FOREIGN KEY`가 붙습니다(제약 이름 `{table}_{column}_fk`); 기존의 고아 행이 있으면 `ADD CONSTRAINT`가 실패합니다(조용한 건너뜀 없음, 기존 컬럼 retrofit 없음); pg / sqlite에서는 이 옵션이 무효입니다(inline이 이미 강제).

### postgres TLS

```rust
use bee_orm::pool::postgres::Pool;

// connect_tls는 내장 webpki 루트 사용; 사용자 정의 rustls 설정은 connect_tls_with:
let pool = Pool::connect_tls_with(dsn, 8, my_rustls_config)?;
// my_rustls_config: bee_orm::rustls::ClientConfig(재수출, crate와 같은 버전)
```

### 날짜 및 Decimal 타입

날짜와 Decimal 필드는 feature로 제어합니다: `bee_orm`에서 `chrono`(`NaiveDate` / `NaiveDateTime` / `DateTime<Utc>`)와 `rust_decimal`(`Decimal`)을 켜고, `bee_rust` 경유 시 전달 feature는 `orm-chrono` / `orm-rust_decimal`입니다.

```rust
use chrono::NaiveDateTime;
use rust_decimal::Decimal;

#[derive(Model)]
#[bee(table = "events")]
struct Event {
    #[bee(pk, auto)]
    id: i64,
    at: NaiveDateTime,      // NaiveDate -> Date, DateTime<Utc> -> DateTimeTz
    amount: Decimal,        // -> Decimal (세 백엔드 동일)
}

// 쓰기: 필드가 대응 Value 변형으로; 읽기: 셀이 serde로 복원
let at = "2026-10-06T12:00:00".parse::<NaiveDateTime>().expect("valid");
let amount = "1.50".parse::<Decimal>().expect("valid");
Event { id: 0, at, amount }.insert(&pool).await?;
let back = Event::query().all(&pool).await?;   // "1.50"은 같은 값으로 왕복
```

> 지원: `NaiveDate` / `NaiveDateTime` / `DateTime<Utc>` / `Decimal`. 범위 밖 — 매크로가 SQL 매핑을 내지 않으므로 `#[bee(sql_type = "…")]` 탈출구를 쓰세요: `NaiveTime` / `DateTime<Local>` / `FixedOffset` / 순수 `DateTime`, 나노초 정밀도.
> 저장: sqlite는 항상 TEXT (`typeof(col)`는 `text`; Decimal도 동일 — DECIMAL 선언은 NUMERIC 친화도를 얻어 "1.50"을 REAL 1.5로 삼킵니다); mysql은 `datetime(6)` / `timestamp(6)` 마이크로초 — TIMESTAMP는 UTC로 읽힘(RFC3339 `Z`; 엄격한 왕복은 세션 타임존 UTC 전제), DATETIME은 naive로 접미사 없음, 열 타입으로 분기; pg `timestamptz`는 UTC로 정규화.
> 정밀도 상한: pg `numeric`은 유효 자릿수 29를 넘으면 `NULL`로 읽힘(네이티브 FromSql 거부); mysql은 텍스트 경로라 초과분은 디코드 시 serde에서 오류; 금액에는 `#[bee(sql_type = Raw("decimal(12,2)"))]` 권장.
> 컴파일 계약: feature가 꺼져 있으면 날짜 필드 모델은 E0277(`Value: From<NaiveDate>` 불충족)로 실패 — 조용히 잘못된 열이 되지 않습니다.

### 샤딩 (bee_orm)

key-required 데이터베이스/테이블 샤딩. `#[bee(shard_key)]`는 라우팅 필드를 표시하고 derive가 `Model::shard_key()`를 생성합니다; `ShardedPools::for_model`은 인스턴스를 직접 라우팅하고, `for_key`는 여전히 값을 받습니다. 쿼리에는 샤드 키가 있어야 합니다. 샤드 키는 라우팅 전에 호출자가 제공해야 합니다: `auto` / `auto_now_add` / `auto_now` 필드는 매크로에서 거부되며, `None` / `NULL`은 키 없음으로 간주됩니다(`for_model`은 `ShardError`를 반환합니다). 라우팅은 단일 복합 인덱스 `hash % (db_shards * table_shards)`를 사용하므로 모든 데이터베이스/테이블 쌍에 도달할 수 있습니다; 크로스 샤드 쿼리, JOIN, 트랜잭션은 지원하지 않습니다. 물리 테이블 이름은 SQL에 삽입되기 전에 `[A-Za-z_][A-Za-z0-9_]*`로 검증됩니다. `ShardedPools::all_shards()` / `pools()` / `pool(index)`는 기본 풀을 운영과 동일 샤드 트랜잭션용으로 노출합니다; 라우팅은 여전히 `for_key` / `for_model`을 거쳐야 합니다. `sync_all`은 모든 풀 × 테이블 샤드를 직렬로 마이그레이션합니다; `sync_all_parallel`은 해당 대상들을 동시에 실행합니다(이미 적용된 DDL은 롤백되지 않습니다). 샤딩 오용은 `OrmError::ShardError`를 반환하며, `OrmError`는 `#[non_exhaustive]`입니다.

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

### 풀 상태와 슬로우 쿼리

세 백엔드 모두 `PoolStatus { max_size, size, available }`를 반환합니다; mysql은 통계를 노출하지 않으므로 뒤의 두 값은 `None`입니다. `TimedDb`는 모든 `Db`를 감싸고 `query` / `execute` 또는 `insert_returning` / `insert_returning_auto` 읽기 반환이 임계값 이상 걸릴 때 콜백합니다; 읽기 반환 값은 그대로 전달되며 측정만 됩니다.

```rust
use std::time::Duration;
use bee_orm::{Db, TimedDb};

let db = TimedDb::new(pool, Duration::from_millis(200), |sql, elapsed| {
    eprintln!("slow ({elapsed:?}): {sql}");
});
let rows = db.query("SELECT ...", &[]).await?;
```

## 설정 관리 (bee_config)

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

> INI 로딩은 `[default]`를 읽고 `BEE_RUNMODE` 또는 `[default]`의 `runmode`가 선택한 섹션(`[dev]` / `[prod]`)으로 덮어씁니다; `#[config(crate = "…")]`는 재엑스포트 경로를 해석합니다.

## 스토리지 엔진

**KV/Cache:**
```rust
let kv = RedisStore::new("redis://localhost:6379").await?;
kv.set("key", "value").await?;
kv.expire("key", 60).await?;
let val = kv.get("key").await?;

// 대기 시간이 제한된 분산 락; watchdog 변형은 TTL을 갱신합니다
let lock = kv.lock();
if let Some(guard) = lock.acquire("job", Duration::from_secs(10), Duration::from_secs(2)).await? {
    // ... work ...
    guard.release().await?;
}

// TLS / ACL: 자격 증명과 스킴은 URL에 있습니다(feature `redis-tls`)
let kv = RedisStore::new("rediss://user:pass@redis.example:6380").await?;

// Sentinel / Cluster(feature `redis-sentinel` / `redis-cluster`)
use bee_kv::{RedisSentinelStore, RedisClusterStore};
let kv = RedisSentinelStore::new("mymaster", &["redis://127.0.0.1:26379"], 16).await?;
let kv = RedisClusterStore::new(&["redis://127.0.0.1:7000"], 16).await?;

// memcached 백엔드(feature `memcached`)
let kv = MemcacheStore::new("127.0.0.1:11211")?;
```

> `RedisStore`는 `deadpool-redis` 풀을 보유합니다: 끊긴 연결은 다음 checkout에서 교체되고(recycle PING), 각 명령은 30초로 제한되며, 풀이 고갈되면 최대 30초 대기 후 실패합니다. `bee_kv::RedisLock`은 `SET NX PX` 획득과 Lua compare-and-delete 해제를 제공합니다; `acquire(key, ttl, wait)`는 제한된 대기가 만료될 때까지 최대 50ms 간격으로 재시도하고, `try_lock_with_watchdog`는 백그라운드에서 TTL/3마다 TTL을 갱신합니다. `RedisOptions`는 풀 크기와 응답 타임아웃을 설정하고, `status()` / `RedisPoolStatus`는 풀 스냅샷을 읽습니다. `redis-tls`는 URL에 ACL 자격 증명이 포함된 `rediss://`를 활성화합니다(`redis://user:pass@host`).
>
> Sentinel / Cluster: `redis-sentinel`은 `RedisSentinelStore` / `RedisSentinelCache`를 제공하고, `redis-cluster`는 `RedisClusterStore` / `RedisClusterCache`를 제공합니다. 첫 번째 Sentinel URL은 마스터 연결의 ACL 자격 증명, 데이터베이스, 프로토콜, TLS도 제공합니다; 풀링된 연결은 역할 확인 없이 PING으로 재활용되므로, 페일오버 후에도 여전히 도달 가능한 이전 마스터가 계속 서비스할 수 있습니다. Cluster의 `mget` / `mset`은 순차적 단일 키 명령이며(`CROSSSLOT` 회피), 클러스터 명령은 `response_timeout`으로 제한되지 않습니다.
>
> memcached: `incr`은 먼저 카운터를 만들고(없으면 0) 그다음 증감합니다; 카운터는 부호 없음이라 감소는 0에서 멈춥니다(Redis는 음수로 내려갑니다); `expire(≤0)`은 삭제와 같습니다.

**캐시 백엔드(bee_cache):**
```rust
use bee_cache::{Cache, RedisCache};

let cache = RedisCache::new("redis://localhost:6379").await?;  // feature `redis`
cache.set("k", b"v".to_vec(), Some(60)).await?;
let v = cache.get("k").await?;
```

> `MemcacheCache`(feature `memcache`)는 같은 인터페이스; TTL `Some(0)`은 Redis 백엔드에서 `DEL`로 처리되고(`SET … EX 0`은 거부됨), memcached에서도 삭제로 취급됩니다(거기서 0은 만료 없음을 뜻합니다); 비숫자 값에 대한 `incr`은 직렬화 오류입니다.

### ProtectedCache / 캐시 삼중 방어

`bee_cache::ProtectedCache`는 모든 `Cache`를 cache-aside 보호로 감쌉니다: `ProtectedCache::new(cache)`, `.negative_ttl(Duration)` 기본 30s(>0), `.ttl_jitter(f64)` 기본 0.10(0.0~1.0).

`get_or_load(key, ttl, loader)`의 loader는 `Future<Output = Result<Option<Vec<u8>>, CacheError>>`를 반환합니다. 키별 프로세스 내 singleflight(breakdown 방어)로 같은 키의 동시 호출자는 하나의 loader 실행을 공유합니다; `Ok(None)`은 `negative_ttl` 동안 네거티브 마커를 저장(penetration 방어); 양수·음수 TTL에 ± jitter 적용(avalanche 방어); 캐시 오류는 loader로 저하됩니다(get 오류는 miss, set/delete 오류는 무시). 리더 취소는 대기자를 깨우고 in-flight 슬롯을 비웁니다; `Err`는 캐시되지 않으며 리더와 대기자 모두에게 전파됩니다.

캐시 저장과 `invalidate(key)`는 키별로 직렬화됩니다(스트라이프 비동기 잠금); `invalidate(key)`는 값과 네거티브 마커를 삭제하고(`NotFound`는 무시, 다른 오류는 전파) 해당 키의 진행 중 singleflight를 퇴역시켜 대기자가 재시도하고 무효화 후 새로 도착한 호출자가 새로 로드하게 합니다. 경쟁 중인 저장은 오래된 데이터를 되쓰지 못하며, 무관한 키는 억제되지 않습니다.

예약된 키 네임스페이스: `bee:protect:val:<key>` / `bee:protect:neg:<key>`(원시 캐시 사용자, Session, latency는 영향 없음).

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

> 제한: singleflight와 키별 직렬화 상태는 프로세스 단위입니다. 인스턴스 간에는 `RedisLock` 또는 스티키 라우팅을 사용하세요.

**검색 엔진 (구현 완료, opt-in):**
```rust
use bee_search::SearchEngine;
use bee_search::elasticsearch::Elasticsearch;   // feature `elasticsearch` 필요
let engine = Elasticsearch::new("http://localhost:9200");   // 동기 생성자 (`?` 불필요)
let result = engine.search("my_index", serde_json::json!({"query": {"match_all": {}}})).await?;
let page = engine.search_scroll("my_index", serde_json::json!({"query": {"match_all": {}}}), "5m").await?;
if let Some(scroll_id) = page.scroll_id {
    let next = engine.scroll(scroll_id).await?;
}
```

> 나머지 드라이버도 사용법이 같고 모두 opt-in입니다: `opensearch`, `clickhouse`(동일한 이름의 feature). `search_scroll` / `scroll`은 Elasticsearch/OpenSearch에서 지원; ClickHouse에는 스크롤 커서가 없습니다.

**그래프 데이터베이스 (구현 완료, opt-in):**
```rust
use bee_graph::{GraphDB, Vertex};
use bee_graph::neo4j::Neo4j;   // feature `neo4j` 필요
let db = Neo4j::new("http://localhost:7474")
    .with_basic_auth("neo4j", "password");   // 동기 생성자 (`?` 불필요)
let v = db.add_vertex(Vertex {
    id: "p1".into(),
    label: "Person".into(),
    properties: [("name".to_string(), serde_json::json!("Alice"))].into_iter().collect(),
}).await?;
```

> 나머지 드라이버도 사용법이 같고 모두 opt-in입니다: `nebulagraph`, `arangodb`(동일한 이름의 feature). Neo4j/ArangoDB는 인증 서버를 위해 `.with_basic_auth(user, pass)`를 지원합니다.

**시계열 데이터베이스 (구현 완료, opt-in):**
```rust
use bee_tsdb::{Point, TimeSeriesDB};
use bee_tsdb::influxdb::InfluxDB;   // feature `influxdb` 필요
let tsdb = InfluxDB::new("http://localhost:8086")
    .with_token("my-api-token");   // 동기 생성자 (`?` 불필요)
tsdb.write_point(Point {
    measurement: "cpu".into(),
    tags: [("host".to_string(), "srv1".to_string())].into_iter().collect(),
    fields: [("value".to_string(), serde_json::json!(0.85))].into_iter().collect(),
    timestamp: chrono::Utc::now(),
}).await?;
```

> 나머지 드라이버도 사용법이 같고 모두 opt-in입니다: `iotdb`, `questdb`(동일한 이름의 feature). `InfluxDB`는 `.with_token(token)`으로 v2 API 토큰을 전송; QuestDB `write_batch`는 배치 내 measurement/열 집합이 같아야 합니다(아니면 `WriteError`).

## Session

```rust
let cache = Arc::new(MemoryCache::new());
let mut session = Session::new(cache, Duration::from_secs(3600));
session.set("user_id", &"123")?;
let uid: String = session.get("user_id")?.unwrap();
```

> 백엔드는 `bee_cache::Cache`를 구현한 임의의 캐시입니다: `MemoryCache` / `RedisCache` / `MemcacheCache`.

## 로그

```rust
Logger::new()
    .level(Level::INFO)
    .output(Output::MultiFile("logs/"))
    .init()?;
```

## 템플릿

```rust
let engine = TemplateEngine::new("views/")?;
let result = engine.render("hello.html", &context! { name: &"World" })?;
// → "Hello, World!"
```

## CLI 도구

```bash
# 프로젝트 생성 (실행 가능한 스캐폴딩 생성: Cargo.toml + src/main.rs)
bee-rust new my-app

# 코드 생성
bee-rust generate controller user
bee-rust generate model user --fields "name:string,age:int"

# 개발 실행 (--watch는 src/ 변경을 감지해 자동 재시작)
bee-rust run
bee-rust run --watch

# 패키징 배포 (cargo build --release + dist/로 복사)
bee-rust pack

# 데이터베이스 마이그레이션 (대상 crate에 진입점을 생성하고 실행)
bee-rust migrate init    # src/bin/bee_migrate.rs 생성 (기존 파일은 덮어쓰지 않음)
bee-rust migrate run     # cargo run --bin bee_migrate
```

> 참고: `pack --target` 파라미터는 예약된 인터페이스이며, 현재 패키징 프로세스는 대상 플랫폼을 구분하지 않습니다.
