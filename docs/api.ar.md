<!-- Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz -->
# Beerust مرجع API

[简体中文](api.md) · [English](api.en.md) · [한국어](api.ko.md) · [Русский](api.ru.md) · [Deutsch](api.de.md) · [Français](api.fr.md) · [Español](api.es.md) · [Português](api.pt.md) · [हिन्दी](api.hi.md) · [العربية](api.ar.md) · [বাংলা](api.bn.md) · [Bahasa Indonesia](api.id.md) · [日本語](api.ja.md)

العودة إلى [README](README.ar.md).

هذا المستند هو مرجع API لإطار Beerust: استخدام كل وحدة، وأمثلة الكود، وشرح الواجهات.

## نواة الويب (bee_router)

### تعريف متحكم

```rust
use async_trait::async_trait;  // في Cargo.toml: async-trait = "0.1"
use bee_rust::bee_router::context::RouterError;
use bee_rust::prelude::*;

// تعريف متحكم
struct UserController;

#[async_trait]
impl Controller for UserController {
    async fn handle(&self, ctx: &mut Context) -> Result<(), RouterError> {
        ctx.json(&serde_json::json!({"users": []}))
    }
}
```

### تركيب المتحكم على الموجّه

مرّر موارد الخط عبر `Router::context(ContextConfig::new(cache, templates))` ثم ركّب المتحكم بـ `ns.controller(path, ctrl)` (كل طرق HTTP)؛ ينفّذ كل طلب استعادة الجلسة والفلاتر و`prepare` / `handle` / `finish` وحفظ الجلسة و`Set-Cookie`. يحمل `ContextConfig` مدة الجلسة والفلاتر و`CookieOptions` (`Secure` / `SameSite` / `Path`).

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


### تسجيل المسارات

```rust
// المعالجات هي معالجات axum — دوال async عادية بدون حالة
async fn list_users() -> &'static str { "[]" }
async fn create_user() -> &'static str { "created" }

// تسجيل المسارات
let router = Router::new()
    .ns("/api/v1", |ns| {
        ns.get("/users", list_users)
          .post("/users", create_user);
    });
```

> صيغة المسار كما في axum 0.8: المقاطع الديناميكية تُكتب `{name}` (مثل `/users/{id}`)؛ و`:name` يُسبب panic عند البناء (مُختبر). يُدمج بادئة `ns` مع مسار المجموعة مباشرة: `ns("/api/v1", …)` + `/users` → `/api/v1/users`؛ والبادئة الفارغة (`ns("", …)`) صحيحة — فيصبح مسار المجموعة هو المسار الكامل.

### معالجات ذات حالة

المعالجات هي معالجات axum: تُحقن الحالة المشتركة عبر `State` وتُربط بـ`Router::with_state` (`axum` يجب أن تكون اعتمادًا مباشرًا — وهي موجودة في Cargo.toml الذي يولّده سكافولد CLI). المسارات بلا حالة تستخدم `build()`؛ وما إن يأخذ المعالج `State` حتى يلزم `with_state` قبل `axum::serve`. الشكل النموذجي `Pool + Cache`:

```rust
use std::sync::Arc;
use axum::extract::State;
use bee_rust::bee_cache::MemoryCache;
use bee_rust::bee_orm::pool::sqlite::Pool;
use bee_rust::prelude::*;

#[derive(Model)]
#[bee(crate = "bee_rust::bee_orm", table = "users")]  // الصيغة عند الاعتماد على bee_rust وحده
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
    let users = User::query().all(&state.pool).await.map_err(|e| e.to_string())?;  // استعلام واحد
    Ok(format!("{} users", users.len()))
}

let app = Router::new()
    .ns("/api/v1", |ns| ns.get("/users", list_users))
    .with_state(AppState { pool, cache: Arc::new(MemoryCache::new()) });
```

### Context API

**يوفر Context:**
- `ctx.json()` / `ctx.text()` / `ctx.html()` — مخرجات الاستجابة
- `ctx.redirect()` — إعادة التوجيه
- `ctx.abort()` — مقاطعة الطلب
- `ctx.session` — الوصول إلى الجلسة

### ميزانية الكمون والرجوع إلى التخزين المؤقت

`Router::latency` ميزانية كمون اختيارية (opt-in) لطلبات GET/HEAD. الإجمالي الافتراضي هو **6 ms**: 4 ms للمعالج زائد احتياطي 2 ms للرجوع إلى الكاش، مما يترك هامشًا للجدولة تحت هدف P99 البالغ 10 ms؛ تجاوزه بـ `.deadline(10ms)`. عند الانتهاء يقرأ الكاش، ويعيد تشغيل استجابة عامة مع `X-Bee-Cache: stale` / `Age`، أو يعيد 504 `"request timed out"` + `X-Bee-Deadline: exceeded`. طرق الكتابة ليست ضمن هذه الميزانية وتحتفظ بسلوك 30 s/408 الحالي.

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

عقد الكاش:
- تُخزَّن استجابات **GET 200** فقط؛ يجب أن يحتوي `Cache-Control` على `public` وألا يحتوي على `private`/`no-store`/`no-cache`، ويجب ألا يوجد `Set-Cookie` أو `Vary`، ويجب أن يكون `size_hint().exact()` للجسم ≤ 64 KiB. يعيد HEAD استخدام مفتاح GET لكنه لا يخزّن أبدًا.
- الطلبات التي تحمل `Authorization` / `Range` / `Cache-Control: no-store` / `no-cache` تتجاوز الكاش وتعيد 504 عند انتهاء المهلة.
- TTL هو الأصغر بين القيمة المضبوطة و`max-age` في الاستجابة؛ لا تُبطل عمليات الكتابة الكاش أبدًا، لذا قد تكون الاستجابات قديمة حتى TTL واحد.
- يستمر GET الذي انتهت مهلته في **مهمة خلفية محدودة** (128 افتراضيًا؛ `background_limit(0)` يعطّلها) لتسخين الكاش للطلب التالي.
- تحدّ المهلة الاستجابة، لا العمل على الخادم: لا يُلغى عمل SQLite/Postgres/MySQL/Redis. مسارات long-poll وSSE والتنزيل يجب أن تستخدم Router **بدون** `latency`.
- يبلّغ `LatencyStats::snapshot()` عن الطلبات / المهل المنتهية / إصابات الـfallback إضافةً إلى الحدود العليا لدلاء P50/P99 و`max_us` الدقيق.

### Idempotency / إعادة التشغيل

`Router::idempotency(IdempotencyConfig::new(cache))` برمجية وسيطة opt-in للطلبات غير `GET`/`HEAD` التي تحمل ترويسة `Idempotency-Key`؛ الطلبات التي لا تحمل الترويسة تمر كما هي. تُفحص المفاتيح عند الحدود: من 1 إلى 128 حرفًا أبجديًا رقميًا ASCII أو `-_.`؛ المفتاح غير الصالح يعيد `400` دون تشغيل المعالج. مفتاح الكاش تجزئة معتمة للطريقة والمسار/الاستعلام و`Host` و`Authorization` و`Cookie` و`Accept` و`Content-Type` ومفتاح التكرار وجسم الطلب.

يُخزَّن جسم الطلب مؤقتًا لحساب التجزئة حتى `max_request_body` (الافتراضي 2 MiB) ثم يُسلَّم للمعالج دون تغيير؛ الجسم الأكبر من الحد أو غير القابل للقراءة يعيد `413` مع `x-bee-idempotency: body-too-large` دون تشغيل المعالج. تُخزَّن استجابات `2xx` المكتملة التي لا يتجاوز حجم جسمها الدقيق `max_body` (الافتراضي 1 MiB) لمدة `ttl` (الافتراضي 24h)؛ والاستجابات التي تحتوي `Set-Cookie` أو `Vary`، وكذلك التي يحتوي `Cache-Control` فيها على توجيه `no-store` أو `private` أو `no-cache`، لا تُخزَّن. قبل التخزين تُزال ترويسات hop-by-hop و`Content-Length` و`Date` و`Age`؛ وعند الإعادة يُعاد بناء الجسم والترويسات وتُضاف `x-bee-idempotency: replayed`. ويرفض فك الترميز أي مدخل مخزّن يحتوي `Set-Cookie` أو `Vary` ويعامله كـmiss. الطلب المكرر لمفتاح قيد التنفيذ في العملية نفسها يعيد `409` مع `x-bee-idempotency: in-progress`؛ حارس RAII يحرّر المفتاح عند الاكتمال أو panic أو drop. عمليات get/set للكاش محدودة بـ `cache_timeout` (الافتراضي 2s؛ انتهاء مهلة/خطأ get = miss، انتهاء مهلة/خطأ set = تخطي التخزين). تقع الطبقة داخل مهلة 30s الخاصة بالراوتر، وتبقى `latency` في الطبقة الخارجية.

بناة الإعداد: `.ttl(Duration)` (≥ 1s)، `.max_body(usize)`، `.max_request_body(usize)`، `.cache_timeout(Duration)` (> 0).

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

> القيود: حارس الطلبات المكررة قيد التنفيذ خاص بالعملية؛ التكرارات بين عمليات تشترك في الكاش قد تتسابق (استخدم قفلًا مشتركًا أو وجّه حسب المفتاح). لا تُخزَّن إلا استجابات `2xx` الخالية من `Set-Cookie`/`Vary` ومن أي توجيه `no-store`/`private`/`no-cache` في `Cache-Control`.

## كشف الأمان (feature: `security`)

فلتر كشف الهجمات مبني على [security-rust](https://crates.io/crates/security-rust)، يغطي 32 نوعًا من الهجمات مثل XSS و SQL Injection و Command Injection و SSRF:

```rust
use bee_rust::prelude::*;

let security = SecurityFilter::new();  // تفعيل أدوات الكشف الـ 32 كلها
```

التمكين في `Cargo.toml`:
```toml
bee_rust = { features = ["security"] }
```

## ORM (bee_orm)

> عند الاعتماد على `bee_rust` وحده: أضف `#[bee(crate = "bee_rust::bee_orm")]` إلى النموذج (المفضل)، أو `use bee_rust::bee_orm;` في أعلى الوحدة — فالتوسيع يولّد مسارات `bee_orm::…` وأحدهما يكفي لحلها؛ وبقية مسارات `bee_orm::` تصير `bee_rust::bee_orm::` (الأمثلة أدناه مكتوبة لاعتماد مباشر على `bee_orm`).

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
    let pool = Pool::connect("app.db", 8)?;      // sqlite / postgres / mysql بالشكل نفسه

    // المخطط — يبني migrate::sync عبارات DDL غير مُدمِّرة من بيانات النموذج الوصفية
    migrate::sync::<User, _>(&pool).await?;
    migrate::sync::<Post, _>(&pool).await?;

    // INSERT — يعيد insert() عدد الصفوف المتأثرة
    let user = User { id: 0, name: "alice".into(), age: Some(30), active: true, created_at: 0, deleted: false, cache: vec![] };
    user.insert(&pool).await?;

    // SELECT — مرشّحات متسلسلة + تنفيذ: all / one / count / exists / sum / avg
    let alice = User::query().filter_eq("user_name", "alice")?.one(&pool).await?.expect("inserted above");
    let adults = User::query().filter_gt("age", 18)?.order_by("id").limit(20).all(&pool).await?;
    let total = User::query().filter_lt("age", 65)?.count(&pool).await?;
    let any = User::query().filter_contains("user_name", "a")?.exists(&pool).await?;
    let avg_age = User::query().avg(&pool, "age").await?;

    // العلاقات — children لـ has_many وbelongs_to للصف الأب؛ مع فرض FK احذف الابن قبل الأب
    Post { id: 0, user_id: Some(alice.id), title: "hello".into(), deleted: false }.insert(&pool).await?;
    let posts = rel::children::<Post, User, _>(&pool, &alice).await?;
    let author = rel::belongs_to::<User, _>(&pool, alice.id).await?;
    let matching = Post::query().filter_in("title", &[Value::Text("hello".into())])?.all(&pool).await?;

    // UPDATE / DELETE — الحذف عبر delete منطقي (قلب العلامة)؛ with_deleted() / hard_delete() يتجاوزانه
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

    // المعاملات — احتفظ باتصال من `get()`؛ `CheckedConn` ينفّذ `Db` (استدعاءات sqlite متزامنة)
    let conn = pool.get()?;
    conn.begin()?;
    conn.execute("INSERT INTO users (user_name, active) VALUES (?, ?)", &[Value::from("carol"), Value::from(true)])?;
    conn.commit()?;

    Ok(())
}
```

> المعاملات: `CheckedConn` الآن ينفّذ `bee_orm::Db`، لذا تعمل استدعاءات `Model` / `QuerySet` على اتصال المعاملة المأخوذ: `user.insert(&conn).await?` و`User::query().one(&conn).await?` و`user.create(&conn).await?` كلها تُنفَّذ داخل المعاملة. إسقاط `CheckedConn` أثناء المعاملة يُنتج rollback: SQLite ينفّذ `ROLLBACK` متزامنًا؛ وPostgreSQL/MySQL يطلقان `ROLLBACK` بأفضل جهد على runtime الـTokio الحالي (وبدون runtime يعود MySQL إلى إعادة الضبط عند check-out من المجمّع)؛ ولا تُتتبَّع إلا المعاملات التي بدأت بـ `begin()`. صار `CheckedConn` في MySQL يستخدم mutex غير متزامن داخليًا ويسلسل العمليات متعددة العبارات؛ وتبقى استدعاءات `Db` في `CheckedConn` الخاص بـSQLite متزامنة/حاجزة.

> صيغتان للكتابة: `insert()` يعيد عدد الصفوف المتأثرة (`u64`)، و`create()` يُدرج ثم يعيد قراءة الصف فيعيد النسخة مع مفتاح `auto` / القيم الافتراضية (`NotFound` إذا تعذّرت إعادة القراءة) — استخدم `create()` متى احتجت المفتاح (انظر مثال m2m أدناه).

> الترحيلات متاحة الآن: تولّد `bee_orm::migrate` (`create_table` / `add_missing_columns` / `sync`) عبارات DDL حسب اللهجة — إنشاء الجداول وإضافة الأعمدة الناقصة فقط، دون حذف أو تعديل. قراءة العلاقات تشمل `belongs_to` وhas_many (`children*`) وmany-to-many (`m2m`). ينتج `#[bee(fk = …)]` تعريف مفتاح أجنبي: postgres وsqlite (بناء bundled) يفرضان المرجع، ويمكن لـmysql تفعيل مفاتيح أجنبية على مستوى الجدول عبر opt-in (أدناه).
>
> الفهارس: `#[bee(index)]` / `#[bee(unique)]` ينتجان `IndexDef` عبر `Model::indexes()`؛ و`create_table` / `sync` / `add_missing_columns` ينشئان `{table}_{column}_idx` / `_uniq` (SQLite/Postgres بـ `IF NOT EXISTS`، وMySQL عبر `information_schema.statistics`).
>
> الأمان: `order_by` يتحقق من `column [ASC|DESC]`؛ و`filter_contains` يهرّب `%`/`_`/`!` (`ESCAPE '!'`)؛ والتنفيذ يربط `LIMIT`/`OFFSET`؛ وSQLite يضبط `busy_timeout=5s` + WAL؛ وPostgres يعيد `QueryError` للأنواع غير المدعومة أو فشل الفك.

### متعدد إلى متعدد (`m2m`)

يُعلَن على مستوى البنية بـ `#[bee(m2m(Target))]`؛ يُنشئ `create_table` / `sync` جدول الربط (زامن نموذج الهدف أولاً ثم المعلِن):

```rust
use bee_orm::m2m;

#[derive(Model)]
#[bee(table = "users")]
#[bee(m2m(Tag))]                             // جدول الربط user_tag، الأعمدة user_id / tag_id
struct User {
    #[bee(pk, auto)]
    id: i64,
    name: String,
}

migrate::sync::<Tag, _>(&pool).await?;       // نموذج الهدف أولاً
migrate::sync::<User, _>(&pool).await?;      // النموذج المعلن ينشئ جدول الربط

// create() يُدرج ويعيد قراءة النسخة (مفتاح auto معبأ) — جاهزة للعلاقات
let user = User { id: 0, name: "alice".into() }.create(&pool).await?;
let tag = Tag { id: 0, name: "rust".into() }.create(&pool).await?;

m2m::attach::<User, Tag, _>(&pool, &user, &tag).await?;   // attach مكرر -> خطأ المفتاح المركب
let tags = m2m::related::<User, Tag, _>(&pool, &user).await?;
m2m::detach::<User, Tag, _>(&pool, &user, &tag).await?;   // عديم الأثر: النداء الثاني يعيد 0 صفوف
```

> إعادة التسمية: `#[bee(m2m(Tag, table = "user_tag", local = "user_id", foreign = "tag_id"))]`؛ جداول الربط تُنشأ فقط عبر `create_table` / `sync` — و`add_missing_columns` لا يمسها.

### أعمدة JSON

تُعيَّن حقول `serde_json::Value` إلى sqlite `TEXT` / postgres `JSONB` / mysql `JSON`:

```rust
#[derive(Model)]
#[bee(table = "docs")]
struct Doc {
    #[bee(pk, auto)]
    id: i64,
    body: serde_json::Value,           // مطلوب
    extra: Option<serde_json::Value>,  // nullable
}
```

> دلالات NULL: يُفكَّر SQL `NULL` إلى `None`، أما مستند JSON `null` المخزَّن فيُفك إلى `Some(Json::Null)` — وهما مختلفان.

### مفاتيح أجنبية على مستوى الجدول في MySQL (opt-in)

> يفرض MySQL 9 وMariaDB 10.11+ `REFERENCES` على مستوى العمود؛ بينما MySQL 5.7/8.x يحلّله ويتجاهله. أنشئ الجداول المُشار إليها أولًا.

```rust
use bee_orm::{MigrateOptions, migrate};

let opts = MigrateOptions { table_level_fk: true };       // mysql فقط
migrate::sync_with::<User, _>(&pool, opts).await?;
```

> عند التفعيل تحمل الجداول الجديدة والأعمدة المضافة `FOREIGN KEY` على مستوى الجدول (اسم القيد `{table}_{column}_fk`)؛ الصفوف اليتيمة الموجودة مسبقًا تُفشل `ADD CONSTRAINT` (دون تخطٍّ صامت ودون retrofit للأعمدة الحالية)؛ في pg / sqlite هذا الخيار بلا أثر (inline يفرضه بالفعل).

### postgres TLS

```rust
use bee_orm::pool::postgres::Pool;

// connect_tls يستخدم جذور webpki المضمّنة؛ لإعداد rustls مخصص استخدم connect_tls_with:
let pool = Pool::connect_tls_with(dsn, 8, my_rustls_config)?;
// my_rustls_config: bee_orm::rustls::ClientConfig (معاد تصديره، نفس إصدار الـcrate)
```

### أنواع التاريخ و Decimal

حقول التاريخ و Decimal محكومة بـ feature: فعِّل `chrono` (`NaiveDate` / `NaiveDateTime` / `DateTime<Utc>`) و`rust_decimal` (`Decimal`) في `bee_orm`؛ وعبر `bee_rust` فميزات التمرير هي `orm-chrono` / `orm-rust_decimal`.

```rust
use chrono::NaiveDateTime;
use rust_decimal::Decimal;

#[derive(Model)]
#[bee(table = "events")]
struct Event {
    #[bee(pk, auto)]
    id: i64,
    at: NaiveDateTime,      // NaiveDate -> Date و‏DateTime<Utc> -> DateTimeTz
    amount: Decimal,        // -> Decimal (متطابق على الواجهات الثلاث)
}

// الكتابة: يتحول الحقل إلى متغير Value المناسب؛ القراءة: تُفكَّك الخلية عبر serde
let at = "2026-10-06T12:00:00".parse::<NaiveDateTime>().expect("valid");
let amount = "1.50".parse::<Decimal>().expect("valid");
Event { id: 0, at, amount }.insert(&pool).await?;
let back = Event::query().all(&pool).await?;   // "1.50" يعود بقيمة مساوية
```

> المدعوم: `NaiveDate` / `NaiveDateTime` / `DateTime<Utc>` / `Decimal`. خارج النطاق — الماكرو لا يولّد تعيين SQL، استخدم `#[bee(sql_type = "…")]`: `NaiveTime` / `DateTime<Local>` / `FixedOffset` / `DateTime` المجرد، ودقة النانوثانية.
> التخزين: sqlite دائمًا TEXT (`typeof(col)` تساوي `text`؛ وDecimal كذلك — إعلان DECIMAL يمنح ألفة NUMERIC فيبتلع "1.50" ليصبح REAL 1.5)؛ mysql يستخدم `datetime(6)` / `timestamp(6)` بميكروثوانٍ — TIMESTAMP يُقرأ كـ UTC (RFC3339 مع `Z`؛ والذهاب والإياب الصارم يتطلب منطقة زمنية للجلسة UTC)، وDATETIME يبقى naive بلا لاحقة، والتوزيع حسب نوع العمود؛ وpg `timestamptz` يُطبَّع إلى UTC.
> سقف الدقة: في pg يُقرأ `numeric` فوق 29 رقمًا معنويًا كـ `NULL` (يرفضه FromSql الأصلي)؛ وفي mysql يمر النص، والزيادة تفشل عند فك الترميز في serde لديك؛ للمبالغ يُفضَّل `#[bee(sql_type = Raw("decimal(12,2)"))]`.
> عقد الترجمة: مع إيقاف feature يفشل نموذج يحمل حقل تاريخ بـ E0277 (`Value: From<NaiveDate>` غير متحقق) — لا عمود خاطئ بصمت.

### التقسيم (bee_orm)

تقسيم قواعد/جداول يتطلّب مفتاحًا. يحدّد `#[bee(shard_key)]` حقل التوجيه وتولّد الـderive الدالة `Model::shard_key()`؛ يوجّه `ShardedPools::for_model` نسخة مباشرةً، بينما لا يزال `for_key` يأخذ القيمة. يجب أن تحمل الاستعلامات مفتاح التقسيم. يجب أن يوفّر المستدعي مفتاح التقسيم قبل التوجيه: ترفض الماكرو الحقول `auto` / `auto_now_add` / `auto_now`، و`None` / `NULL` يُعدّ عدم وجود مفتاح (تُعيد `for_model` الخطأ `ShardError`). يستخدم التوجيه فهرسًا مركبًا واحدًا `hash % (db_shards * table_shards)`، لذا كل زوج قاعدة/جدول قابل للوصول؛ لا تُدعم الاستعلامات أو JOIN أو المعاملات عبر التقسيمات. تُتحقَّق أسماء الجداول الفيزيائية مقابل `[A-Za-z_][A-Za-z0-9_]*` قبل إدراجها في SQL. تكشف `ShardedPools::all_shards()` / `pools()` / `pool(index)` التجمّعات الأساسية للعمليات والمعاملات داخل التقسيم نفسه؛ ولا يزال التوجيه يتطلّب `for_key` / `for_model`. يهاجر `sync_all` كل pool × table shard تسلسليًا؛ ويشغّل `sync_all_parallel` تلك الأهداف بالتزامن (لا يُتراجَع عن DDL المطبَّق مسبقًا). إساءة استخدام التقسيم تعيد `OrmError::ShardError`، و`OrmError` هو `#[non_exhaustive]`.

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

### حالة التجمّع والاستعلامات البطيئة

تعيد الخلفيات الثلاث `PoolStatus { max_size, size, available }`؛ لا يكشف mysql أي إحصاءات، لذا الحقلان الأخيران `None`. يغلّف `TimedDb` أي `Db` ويستدعي callback عندما يستغرق `query` / `execute` أو read-back من `insert_returning` / `insert_returning_auto` الحدَّ على الأقل؛ تُمرَّر قيمة الـread-back دون تغيير ويُقاس وقتها فقط.

```rust
use std::time::Duration;
use bee_orm::{Db, TimedDb};

let db = TimedDb::new(pool, Duration::from_millis(200), |sql, elapsed| {
    eprintln!("slow ({elapsed:?}): {sql}");
});
let rows = db.query("SELECT ...", &[]).await?;
```

## إدارة التكوين (bee_config)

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

> تحميل INI يقرأ `[default]` ويطبق القسم الذي يختاره `BEE_RUNMODE` أو `runmode` في `[default]` (`[dev]` / `[prod]`)؛ و`#[config(crate = "…")]` يحل مسار الاشتقاق عبر إعادة التصدير.

## محركات التخزين

**KV/Cache:**
```rust
let kv = RedisStore::new("redis://localhost:6379").await?;
kv.set("key", "value").await?;
kv.expire("key", 60).await?;
let val = kv.get("key").await?;

// قفل موزَّع بانتظار محدود؛ نسخة watchdog تجدّد TTL
let lock = kv.lock();
if let Some(guard) = lock.acquire("job", Duration::from_secs(10), Duration::from_secs(2)).await? {
    // ... work ...
    guard.release().await?;
}

// TLS / ACL: بيانات الاعتماد والمخطط في URL (feature `redis-tls`)
let kv = RedisStore::new("rediss://user:pass@redis.example:6380").await?;

// Sentinel / Cluster (features `redis-sentinel` / `redis-cluster`)
use bee_kv::{RedisSentinelStore, RedisClusterStore};
let kv = RedisSentinelStore::new("mymaster", &["redis://127.0.0.1:26379"], 16).await?;
let kv = RedisClusterStore::new(&["redis://127.0.0.1:7000"], 16).await?;

// خلفية memcached (feature `memcached`)
let kv = MemcacheStore::new("127.0.0.1:11211")?;
```

> يحتفظ `RedisStore` بتجمّع `deadpool-redis`: تُستبدل الاتصال المقتول عند checkout التالي (recycle PING)؛ كل أمر محدود بـ 30 ثانية، وتنتظر المجموعة المستنفدة حتى 30 ثانية قبل الفشل. يوفّر `bee_kv::RedisLock` الحصول عبر `SET NX PX` والتحرير بـ Lua compare-and-delete؛ يعيد `acquire(key, ttl, wait)` المحاولة كل 50ms على الأكثر حتى تنتهي مدة الانتظار المحدودة، ويجدّد `try_lock_with_watchdog` مدة TTL كل TTL/3 في الخلفية. يضبط `RedisOptions` حجم التجمّع ومهلة الاستجابة، ويقرأ `status()` / `RedisPoolStatus` لقطة التجمّع. يفعّل `redis-tls` المخطط `rediss://` مع بيانات ACL في URL (`redis://user:pass@host`).
>
> Sentinel / Cluster: يوفّر `redis-sentinel` كائنَي `RedisSentinelStore` / `RedisSentinelCache`؛ ويوفّر `redis-cluster` كائنَي `RedisClusterStore` / `RedisClusterCache`. يوفّر أول URL لـ Sentinel أيضًا بيانات ACL وقاعدة البيانات والبروتوكول وTLS لاتصال master؛ تُعاد دورة اتصالات التجمّع بـ PING دون فحص الدور، لذا بعد failover قد يظل master قديم ما زال قابلًا للوصول يخدم. أوامر `mget` / `mset` في Cluster هي أوامر تسلسلية أحادية المفتاح (لتجنّب `CROSSSLOT`)، وأوامر Cluster غير محدودة بـ `response_timeout`.
>
> memcached: ينشئ `incr` العدّاد أولاً (0 إن لم يوجد) ثم يطبّق الفرق؛ العدّادات غير موقّعة لذا يتوقف التنقيص عند 0 (في Redis ينزل إلى السالب)؛ `expire(≤0)` يعادل الحذف.

**خلفيات التخزين المؤقت (bee_cache):**
```rust
use bee_cache::{Cache, RedisCache};

let cache = RedisCache::new("redis://localhost:6379").await?;  // feature `redis`
cache.set("k", b"v".to_vec(), Some(60)).await?;
let v = cache.get("k").await?;
```

> `MemcacheCache` (feature `memcache`) له الواجهة نفسها؛ TTL `Some(0)` يمر عبر `DEL` في خلفية Redis (رفض `SET … EX 0`)، ويُعامل أيضًا كحذف في memcached (حيث 0 تعني عدم الانتهاء أبدًا)؛ و`incr` على قيمة غير رقمية خطأ تسلسل.

### ProtectedCache / حمايات الكاش الثلاث

`bee_cache::ProtectedCache` يغلّف أي `Cache` بحماية cache-aside: `ProtectedCache::new(cache)`، و`.negative_ttl(Duration)` افتراضي 30s (> 0)، و`.ttl_jitter(f64)` افتراضي 0.10 (0.0–1.0).

`get_or_load(key, ttl, loader)` يتلقى loader يعيد `Future<Output = Result<Option<Vec<u8>>, CacheError>>`. singleflight لكل مفتاح داخل العملية (منع الانهيار breakdown) يشغّل loader واحدًا للمتصلين المتزامنين على المفتاح نفسه؛ و`Ok(None)` يخزّن علامة سلبية لمدة `negative_ttl` (منع الاختراق penetration)؛ وتُضاف jitter ± إلى TTL الموجب والسالب (منع الانهيار المتزامن avalanche)؛ وأخطاء الكاش تهبط إلى الـloader (أخطاء get = miss، وأخطاء set/delete تُتجاهل). إلغاء القائد يوقظ المنتظرين ويمسح خانة in-flight؛ و`Err` لا يُخزَّن ويُمرَّر إلى القائد والمنتظرين.

تُسلسَل كتابات الكاش و`invalidate(key)` لكل مفتاح (أقفال async مخططة)؛ يحذف `invalidate(key)` القيمة والعلامة السلبية (يتجاهل `NotFound` ويمرّر الأخطاء الأخرى) ويُخرج singleflight الجاري للمفتاح من الخدمة، فيعيد المنتظرون المحاولة ويعيد المتصلون الواصلون بعد الإبطال التحميل من جديد. لا تستطيع الكتابة المتسابقة إعادة كتابة بيانات قديمة، ولا تتأثر المفاتيح غير ذات الصلة.

نطاقات مفاتيح محجوزة: `bee:protect:val:<key>` / `bee:protect:neg:<key>` (مستخدمو الكاش الخام والجلسات وlatency غير متأثرين).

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

> القيود: حالة singleflight والتسلسل لكل مفتاح خاصة بالعملية؛ عبر النسخ استخدم `RedisLock` أو التوجيه اللاصق.

**محرك البحث (مُنفَّذ، opt-in):**
```rust
use bee_search::SearchEngine;
use bee_search::elasticsearch::Elasticsearch;   // يتطلب feature `elasticsearch`
let engine = Elasticsearch::new("http://localhost:9200");   // إنشاء متزامن (بدون `?`)
let result = engine.search("my_index", serde_json::json!({"query": {"match_all": {}}})).await?;
let page = engine.search_scroll("my_index", serde_json::json!({"query": {"match_all": {}}}), "5m").await?;
if let Some(scroll_id) = page.scroll_id {
    let next = engine.scroll(scroll_id).await?;
}
```

> بقية المشغلات تعمل بالطريقة نفسها وهي opt-in أيضًا: `opensearch`, `clickhouse` (feature بالأسماء نفسها). `search_scroll` / `scroll` مدعومان في Elasticsearch وOpenSearch؛ ولا يوجد مؤشر تمرير في ClickHouse.

**قاعدة البيانات الرسومية (مُنفَّذة، opt-in):**
```rust
use bee_graph::{GraphDB, Vertex};
use bee_graph::neo4j::Neo4j;   // يتطلب feature `neo4j`
let db = Neo4j::new("http://localhost:7474")
    .with_basic_auth("neo4j", "password");   // إنشاء متزامن (بدون `?`)
let v = db.add_vertex(Vertex {
    id: "p1".into(),
    label: "Person".into(),
    properties: [("name".to_string(), serde_json::json!("Alice"))].into_iter().collect(),
}).await?;
```

> بقية المشغلات تعمل بالطريقة نفسها وهي opt-in أيضًا: `nebulagraph`, `arangodb` (feature بالأسماء نفسها). Neo4j وArangoDB يدعمان `.with_basic_auth(user, pass)` للخوادم التي تتطلب مصادقة.

**قاعدة بيانات السلاسل الزمنية (مُنفَّذة، opt-in):**
```rust
use bee_tsdb::{Point, TimeSeriesDB};
use bee_tsdb::influxdb::InfluxDB;   // يتطلب feature `influxdb`
let tsdb = InfluxDB::new("http://localhost:8086")
    .with_token("my-api-token");   // إنشاء متزامن (بدون `?`)
tsdb.write_point(Point {
    measurement: "cpu".into(),
    tags: [("host".to_string(), "srv1".to_string())].into_iter().collect(),
    fields: [("value".to_string(), serde_json::json!(0.85))].into_iter().collect(),
    timestamp: chrono::Utc::now(),
}).await?;
```

> بقية المشغلات تعمل بالطريقة نفسها وهي opt-in أيضًا: `iotdb`, `questdb` (feature بالأسماء نفسها). `InfluxDB` يرسل رمز API v2 عبر `.with_token(token)`؛ وQuestDB `write_batch` يتطلب measurement/أعمدة موحدة في الدفعة (`WriteError` وإلا).

## الجلسات

```rust
let cache = Arc::new(MemoryCache::new());
let mut session = Session::new(cache, Duration::from_secs(3600));
session.set("user_id", &"123")?;
let uid: String = session.get("user_id")?.unwrap();
```

> الخلفية أي ذاكرة مؤقتة تُنفِّذ `bee_cache::Cache`: `MemoryCache` / `RedisCache` / `MemcacheCache`.

## السجلات

```rust
Logger::new()
    .level(Level::INFO)
    .output(Output::MultiFile("logs/"))
    .init()?;
```

## القوالب

```rust
let engine = TemplateEngine::new("views/")?;
let result = engine.render("hello.html", &context! { name: &"World" })?;
// → "Hello, World!"
```

## أدوات CLI

```bash
# إنشاء مشروع (يولد سقالة قابلة للتشغيل: Cargo.toml + src/main.rs)
bee-rust new my-app

# توليد الكود
bee-rust generate controller user
bee-rust generate model user --fields "name:string,age:int"

# تشغيل تطويري (--watch يراقب تغييرات src/ ويعيد التشغيل تلقائيًا)
bee-rust run
bee-rust run --watch

# تغليف ونشر (cargo build --release + نسخ إلى dist/)
bee-rust pack

# ترحيل قاعدة البيانات (يولّد نقطة الدخول في الـcrate ثم يشغّلها)
bee-rust migrate init    # ينشئ src/bin/bee_migrate.rs (لا يستبدل ملفًا موجودًا)
bee-rust migrate run     # cargo run --bin bee_migrate
```

> ملاحظة: معامل `pack --target` واجهة محجوزة، وعملية التغليف الحالية لا تفرق منصات الهدف.
