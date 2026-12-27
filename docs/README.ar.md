<!-- Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz -->
# Beerust

[简体中文](../README.md) · [English](README.en.md) · [한국어](README.ko.md) · [Русский](README.ru.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Português](README.pt.md) · [हिन्दी](README.hi.md) · [العربية](README.ar.md) · [বাংলা](README.bn.md) · [Bahasa Indonesia](README.id.md) · [日本語](README.ja.md)

Beerust هو إطار ويب إنتاجي مكتوب بلغة Rust، فلسفة تصميمه مستمدة من إطار Beego بلغة Go، معاد التعبير عنها بأساليب Rust المألوفة: traits و macros وأنظمة الأنواع.

## تعويذة المشروع: Rusty

<img src="rusty.svg" width="360" alt="Rusty يطفو من الأمام، بجناحين ممدودين على شكل حلقة، يحمل صندوق أدوات برتقالي صدئ بقوائمه الأمامية">

### بطاقة الشخصية

**الاسم** Rusty (رستي) — لون صدأ Rust، وهو أيضًا الصدأ الملتصق بملابس عمله.

**المظهر**: نحلة مهندسة فروية. فرو كهرماني ذهبي يغطي بطنًا مستديرًا ممتلئًا، مع ثلاثة خطوط سوداء فحمية تشبه أحزمة ملابس عمل ملتوية؛ أربعة أجنحة شفافة رقيقة لدرجة أن الضوء يخترقها، تطن بآثار بصرية عند التحليق؛ عينان مركبتان تشبهان حبتي سبج زجاجيتين، في كل منهما لمعة؛ تحمل بقوائمها الأمامية صندوق أدوات برتقالي صدئ لامع — إنها سلة حبوب اللقاح الخاصة به، التي لا تحمل حبوب لقاح أبدًا، بل تحمل التبعيات.

**الشخصية**: مدمن عمل، متفائل، مصاب باضطراب قهري خفيف.

- عند إصلاح الخلية، يفحص خلية تلو الأخرى بقرنيه الاستشعاريين، بحرص مثل تشغيل lint
- يقفل إصدارات التبعيات في سلة حبوب اللقاح بإحكام شديد، ومن يلمسها يواجه غضبه
- عند مطاردة خطأ برمجي، يحوم في الهواء بلا حركة، وأجنحته سريعة لدرجة أنها لا تظهر إلا كظل دائري
- في يوم إصدار نسخة جديدة، يرقص رقصة النحل المتمايلة رقم 8 أمام باب الخلية

### المواصفات البصرية

| العنصر | المواصفة |
|------|------|
| الجسم | كهرماني ذهبي `#F5B301`، فراء البطن قصير وكثيف، مع دائرة لمعان على الحواف |
| الخطوط | أسود فحمي `#1F1A17`، ثلاثة خطوط على البطن فقط |
| الأجنحة | أزرق فاتح شفاف `#CFE8F5`، بشفافية 40%، تُرى فيها العروق |
| العيون المركبة | بني غامق يميل للسواد `#2A1E16`، بيضاوية، مع لمعة في الزاوية اليسرى العليا |
| اللمسات | برتقالي صدئ `#B7410E` (صندوق الأدوات، ربطة العنق)، اللون الصدئ هو توقيعه |

### مجموعة التعبيرات

| التعبير | الصورة | متى |
|------|------|---------|
| مفعم بالحيوية | `(^o^)` فراء منتفش، أجنحة تهتز بتردد عالٍ | عندما تجتاز كل الاختبارات |
| تحليق التصحيح | `o(°▽°)o` يحوم في الهواء، لا يظهر إلا ظل الأجنحة | عند مطاردة خطأ برمجي عنيد |
| عائد محمّل | `(≧▽≦)` صندوق الأدوات ممتلئ، يطير متمايلًا | عند نجاح توصيل محرك جديد |
| غفوة | `(-_-)zZ` جاثم عند باب الخلية، قرناه متدليان | في منتصف الليل دون حركة مرور |
| غضب | `(#°益°)` الإبرة الخلفية منتصبة | عندما يعترض فلتر الأمان هجومًا |

### الحركات المميزة

1. **تحليق التصحيح** — عند اكتشاف خطأ برمجي، يحوم فوق الكود، جناحاه يطنان كظل، ويحدق حتى تنتهي من التعديل.
2. **رقصة الـ 8 المتمايلة** — في كل إصدار جديد، يطوف حول الخلية دورة كاملة، معلنًا للخلية كلها "الأزهار تفتحت". ينقل النحل الحقيقي بهذا مواقع مصادر الرحيق، وRusty ينقل بهذا سجل التغييرات.
3. **تمشيط الفراء** — يمسح قرنيه بقوائمه الأمامية مرارًا. تظن أنه يعتني بمظهره، لكنه في الحقيقة يتحقق مما إذا كان التكوين حُدّث ساخنًا.

### أين سيظهر

- **الشعار**: وضعية التحليق الأمامية، أجنحة ممدودة على شكل حلقة تحيط بالاسم تمامًا.
- **صفحة 404**: يحوم فوق حقل أزهار فارغ، يدور في حيرة — "أين العسل؟"
- **CLI**: نحلة صغيرة في لافتة الإقلاع، تجلس بجانبه تراقب أثناء تشغيل الاختبارات.
- **إعلانات الإصدار**: صورة رقصة الـ 8.

## أهداف التصميم

| الهدف | المؤشر |
|------|------|
| **تجربة التطوير** | من `bee-rust new` إلى أول طلب < 30 ثانية |
| **الأداء** | حمل طبقة المتحكم < 5% (مقارنة بـ axum عارية)، زمن استجابة توجيه P99 < 100µs |
| **سرعة الترجمة** | ترجمة كاملة للـ meta crate < 60s (release)، ترجمة تزايدية < 5s |
| **حجم الثنائي** | أصغر تطبيق (router فقط) < 5MB (strip + LTO) |
| **الأمان** | 0 كود unsafe في منطق الأعمال؛ كل FFI مغلف في crates مستقلة `*-sys` |
| **التوافق** | Rust 1.80+ كحد أدنى، متابعة stable |

## مبادئ التصميم

1. **فلسفة Beego، تعبير Rust** — MVC ومساحات الأسماء وسلسلة الفلاتر، منفذة عبر trait + macro
2. **تحسين تدريجي** — النواة الأصغر تعتمد فقط على axum + tokio، والباقي كله خلف feature gates
3. **الصريح أفضل من الضمني** — تسجيل المسارات، تعيين النماذج، ترتيب الوسائط، كلها معلنة صراحة في الكود
4. **تجريدات صفرية التكلفة** — توزيع ثابت عبر traits، توسيع macros في زمن الترجمة، دون حمل افتراضية إضافي
5. **استقلالية محركات التخزين** — كل محرك يمكن استبدال تنفيذه عبر trait بشكل منفصل دون التأثير على الأعمال العلوية
6. **مراقبة مدمجة** — نقاط قياس tracing + metrics تغطي الإطار كله، وتسجيل هيكلي مفعل افتراضيًا

## التصميم المعماري

### طوبولوجيا Crate

```
bee_rust/           # meta crate، re-export + feature flags
bee_router/         # التوجيه + المتحكم + Context + سلسلة الفلاتر
bee_orm/            # ORM — Model trait + QuerySet
bee_kv/             # تجريد موحد KV/Cache — Redis، Memcached
bee_search/         # محرك بحث/تحليل — Elasticsearch + OpenSearch + ClickHouse
bee_graph/          # قاعدة بيانات رسومية — Neo4j + NebulaGraph + ArangoDB
bee_tsdb/           # قاعدة بيانات سلاسل زمنية — InfluxDB + Apache IoTDB + QuestDB
bee_config/         # إدارة التكوين — INI + تحديث ساخن
bee_cache/          # تجريد التخزين المؤقت — Memory، Redis، Memcache
bee_session/        # الجلسات — خلفيات Memory، Redis (مطبَّق) / Cookie، Database (مخطط لها)
bee_logs/           # السجلات — سجلات متعددة المستويات + تكامل tracing
bee_template/       # تقديم القوالب — مبني على tera
bee_cli/            # CLI — سقالات/توليد كود/تشغيل تطويري/تغليف (migrate init/run مضمّن)
```

### مخطط معماري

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

### تبعيات Crate

```
bee_config (بلا تبعيات)
bee_logs   (بلا تبعيات)
bee_cache  → bee_config
bee_kv     → bee_config
bee_session → bee_cache, bee_config
bee_template (بلا تبعيات)
bee_orm    → bee_config, bee_cache
bee_search → bee_config
bee_graph  → bee_config
bee_tsdb   → bee_config
bee_router → bee_session, bee_template, bee_config, bee_logs
bee_cli    → bee_router, bee_orm
bee_rust   → جميع الـ crates أعلاه (re-export)
```

### قواعد البيانات المدعومة

| الفئة | قاعدة البيانات | الـ Crate المقابل | Feature Flag |
|------|--------|-----------|-------------|
| **علائقية** | SQLite | `bee_orm` | `sqlite` (bee_rust: `orm-sqlite`) |
| | PostgreSQL | `bee_orm` | `postgres` / `postgres-tls` (bee_rust: `orm-postgres` / `orm-postgres-tls`) |
| | MySQL 5.7 / 8.0 / 8.4 / 9.x · MariaDB 10.11+ | `bee_orm` | `mysql` (bee_rust: `orm-mysql`) |
| | TiDB | `bee_orm` | `mysql` |
| **أنواع الحقول** | التاريخ / Decimal | `bee_orm` | `chrono` / `rust_decimal` (bee_rust: `orm-chrono` / `orm-rust_decimal`) |
| **KV / تخزين مؤقت** | Redis | `bee_kv` / `bee_cache` | `redis` / `redis-tls` / `redis-sentinel` / `redis-cluster` |
| | Memcached | `bee_kv` / `bee_cache` | `memcached` / `memcache` |
| **بحث / تحليل** | Elasticsearch | `bee_search` | `elasticsearch` |
| | OpenSearch | `bee_search` | `opensearch` |
| | ClickHouse | `bee_search` | `clickhouse` |
| **قاعدة بيانات رسومية** | Neo4j | `bee_graph` | `neo4j` |
| | NebulaGraph | `bee_graph` | `nebulagraph` |
| | ArangoDB | `bee_graph` | `arangodb` |
| **سلاسل زمنية** | InfluxDB | `bee_tsdb` | `influxdb` |
| | Apache IoTDB | `bee_tsdb` | `iotdb` |
| | QuestDB | `bee_tsdb` | `questdb` |

### سلسلة فلاتر الطلبات

```
طلب → [SecurityFilter كشف الهجمات] → [استعادة الجلسة] → [التحقق من المعاملات] → [خطاف prepare] → [معالجة handle] → [خطاف finish] → استجابة
                  ↓ أي مرحلة يمكن أن تنقطع (مشابه لـ Abort في Beego)
```

## مقدمة الميزات

نظرة عامة على الميزات أدناه، وللتفاصيل عن كل وحدة وأمثلة الكود وشرح الـ API، انظر [مرجع API](api.ar.md).

### نواة الويب (bee_router)

متحكم MVC: `Controller` trait + `Context`، يدعم مساحات أسماء المسارات، وتسجيل طرق RESTful، وسلسلة فلاتر الطلبات.

- مخرجات الاستجابة: `ctx.json()` / `ctx.text()` / `ctx.html()`
- إعادة التوجيه / المقاطعة: `ctx.redirect()` / `ctx.abort()`
- الجلسة والمعاملات: `ctx.session` / `ctx.session_mut()`
- ميزانية الكمون (اختيارية): يمنح `Router::latency(LatencyConfig::new(cache))` طلبات GET/HEAD ميزانية إجمالية افتراضية قدرها 6 ms (4 ms للمعالج + 2 ms احتياطي للرجوع إلى التخزين المؤقت)؛ تُخزَّن الاستجابات العامة مؤقتًا وتُعاد عند انتهاء المهلة مع `X-Bee-Cache: stale`، وإلا يُرجع الطلب 504. تحتفظ عمليات الكتابة بمهلة 30 s؛ ويكشف `LatencyStats` عن P50/P99.
- إعادة التشغيل المتطابقة (idempotent، اختيارية): يتطلّب `Router::idempotency(IdempotencyConfig::new(cache))` وجود `Idempotency-Key` في الطلبات غير GET/HEAD (من 1 إلى 128 حرفًا أبجديًا رقميًا ASCII أو `-_.`، وإلا يُرجع 400)؛ يُقيَّد المفتاح المُجزَّأ (hashed) بالطريقة والمسار و`Host` و`Authorization` و`Cookie` و`Accept` و`Content-Type` والجسم؛ تُعاد الاستجابات 2xx المكتملة (≤ 1 MiB) مع `X-Bee-Idempotency: replayed` مع إزالة `Age` عند الإعادة، ولا تُخزَّن مؤقتًا الاستجابات التي يحتوي `Cache-Control` فيها على `no-store` / `private` / `no-cache`؛ وتُرجع أجسام الطلبات الأكبر من الحد 413، والطلب المكرر قيد التنفيذ 409 `in-progress`؛ ومهلة إدخال/إخراج التخزين المؤقت 2 s.

### كشف الأمان (feature: `security`)

فلتر كشف الهجمات مبني على [security-rust](https://crates.io/crates/security-rust)، يغطي 32 نوعًا من الهجمات مثل XSS و SQL Injection و Command Injection و SSRF، يُفعّل بسطر واحد:

```rust
let security = SecurityFilter::new();  // تفعيل أدوات الكشف الـ 32 كلها
```

### ORM (bee_orm)

ماكرو الاشتقاق `#[derive(Model)]` (بدعم `#[bee(table / column / pk / auto / ignore / auto_now_add / soft_delete / shard_key)]`) + استعلامات QuerySet المتسلسلة وتنفيذها (`all` / `one` / `count` / `exists` / `update` / `delete` / `filter_in`، وتجميعات `sum` / `avg` / `min` / `max`) + ترحيلات غير مُدمِّرة (`migrate::create_table` / `add_missing_columns` / `sync`) + قراءة العلاقات (`belongs_to` / has_many `children*` / many-to-many `m2m`) + أعمدة JSON (`serde_json::Value`) + تجمّع اتصالات للخلفيات الثلاث (مع المعاملات والمهلات)، يدعم SQLite و PostgreSQL و MySQL و TiDB؛ تقسيم للقواعد/الجداول يتطلّب مفتاح تقسيم (`ShardedPools` + `HashRouter` — `#[bee(shard_key)]` / `for_model` يوجّهان مباشرة من نسخة؛ ويجب أن يوفّر المستدعي مفتاح التقسيم — وليس حقل auto/طابع زمني أبدًا — ولا يمكن توجيه NULL؛ ويجب أن تحمل كل استعلام مفتاح تقسيم، ولا تُدعم الاستعلامات أو المعاملات عبر التقسيمات). يُدعم MySQL 5.7–9.x وMariaDB 10.11+؛ ويُرحّل `sync_all_parallel` جميع التقسيمات بالتوازي، بينما يكشف `all_shards()` / `pools()` التجمّعات المهيّأة للعمليات. يغطّي `PoolStatus` / `pool_status()` المشترك و`TimedDb` لالتفاف الاستعلامات البطيئة جميع الخلفيات؛ ولأخطاء التقسيم خطأ خاص `OrmError::ShardError`، و`OrmError` معلَّم بـ `#[non_exhaustive]`. `CheckedConn` ينفّذ `Db`، لذا تعمل عمليات `Model` / `QuerySet` (بما في ذلك إعادة القراءة بعد `create()`) داخل معاملة `begin()` على الاتصال نفسه؛ وعند الإسقاط أو الخطأ يحدث التراجع (rollback) (متزامن في SQLite، وبأفضل جهد على وقت تشغيل Tokio في PostgreSQL/MySQL، مع رجوع MySQL إلى إعادة الضبط عند سحب الاتصال من التجمّع دون وقت تشغيل)، وتُسلسَل عمليات الإدراج/المعاملات متعددة العبارات في MySQL تحت قفل واحد.

### إدارة التكوين (bee_config)

ماكرو الاشتقاق `#[derive(Config)]`، يدعم تحميل INI والتحديث الساخن.

### محركات التخزين

تجريدات موحدة عبر traits لـ KV / Cache (Redis / Memcached)، ومحركات البحث (Elasticsearch / OpenSearch / ClickHouse)، وقواعد البيانات الرسومية (Neo4j / NebulaGraph / ArangoDB)، وقواعد بيانات السلاسل الزمنية (InfluxDB / IoTDB / QuestDB)، تُترجم برامج التشغيل حسب feature gates. تستخدم خلفيات Redis تجمّع اتصالات حقيقيًا (`deadpool-redis`)، ويوفّر `bee_kv::RedisLock` قفلًا موزّعًا (حجز `SET NX PX` + تحرير بـ Lua، وانتظار محدود في `acquire`، وتجديد تلقائي عبر `try_lock_with_watchdog`). تكشف تجمّعات Redis عن `status()` / `RedisPoolStatus` و`RedisOptions` بمهلة استجابة قابلة للضبط؛ ويفعّل `redis-tls` بروتوكول `rediss://` وبيانات ACL في الرابط؛ ويضيف `redis-sentinel` / `redis-cluster` خلفيات KV/تخزين مؤقت لكل من Sentinel وCluster. كما يوفّر أول رابط Sentinel بيانات ACL وقاعدة البيانات والبروتوكول وTLS الخاصة باتصال master؛ ولا تزال الاتصالات المجمّعة تُعاد دورتها عبر PING دون فحص الدور، لذا قد يواصل master قديم مخفَّض ما دام قابلاً للوصول تقديم الخدمة. وأوامر Cluster غير مقيّدة بمهلة الاستجابة. يضيف `bee_cache::ProtectedCache` إلى طبقة التخزين المؤقت `get_or_load(key, ttl, loader)` بنمط cache-aside مع singleflight لكل مفتاح داخل العملية (للحماية من الانهيار breakdown)، وتخزينًا سلبيًا (`negative_ttl`، الافتراضي 30 s، للحماية من الاختراق penetration)، وتذبذبًا في TTL (`ttl_jitter`، الافتراضي ±10%، للحماية من الانهيار الجماعي avalanche)، و`invalidate(key)` الذي يُسلسَل لكل مفتاح مع عمليات الكتابة في التخزين المؤقت، ويُنهي أي singleflight قيد التنفيذ، ويجعل المستدعين بعد الإبطال يعيدون التحميل ببيانات حديثة دون التأثير على المفاتيح غير ذات الصلة؛ ويحجز مساحتي الأسماء `bee:protect:val:` / `bee:protect:neg:`. يعمل singleflight داخل العملية فقط — استخدم `RedisLock` عبر المثيلات.

### الجلسات والسجلات والقوالب

- الجلسات: Memory، Redis (مطبَّق) / Cookie، Database (مخطط لها)
- السجلات: سجلات متعددة المستويات + تكامل tracing
- القوالب: تقديم مبني على tera

### أدوات CLI

```bash
bee-rust new my-app            # إنشاء سقالات المشروع
bee-rust generate controller user
bee-rust run --watch           # تشغيل تطويري (إعادة تحميل ساخنة)
bee-rust pack                  # تغليف ونشر
```

## خطوات الاستخدام

### متطلبات البيئة

- Rust 1.80+
- Cargo

### التثبيت

```bash
# استنساخ المشروع
git clone https://github.com/erikwang2013/bee-rust.git
cd bee-rust

# الترجمة
cargo build --workspace

# تشغيل الاختبارات
cargo test --workspace
```

### بداية سريعة

```bash
# إنشاء مشروع جديد باستخدام CLI
cargo run -p bee_cli -- new hello
cd hello

# تشغيل خادم التطوير
cargo run
```

### الاستخدام في مشروعك

```toml
[dependencies]
bee_rust = { version = "1.8.1", features = ["full"] }
```

## ملاحظات تقنية

### المكدس التقني

| الطبقة | التقنية |
|----|------|
| قاعدة HTTP | axum 0.8 + tower 0.5 |
| وقت تشغيل غير متزامن | tokio 1.x |
| التسلسل | serde + serde_json |
| محرك القوالب | tera 1.x |
| أساس السجلات | tracing + tracing-subscriber |
| CLI | clap 4 |
| تحليل التكوين | toml / serde_yaml / INI مخصص |
| معالجة الأخطاء | thiserror |
| ماكرو الإجراءات | syn + quote + proc-macro2 |

### أنماط التصميم

| النمط | التطبيق |
|------|------|
| **Builder** | Logger, Router, QuerySet |
| **تجريد Trait** | Cache, KvStore, SearchEngine, GraphDB, TimeSeriesDB |
| **ماكرو اشتقاق** | `#[derive(Model)]`, `#[derive(Config)]` |
| **Feature Gate** | ترجمة التطبيقات حسب الحاجة (redis, memcached, elasticsearch ...) |
| **سلسلة الفلاتر** | سلسلة فلاتر الطلبات، مقابل Beego Filter |

### قائمة Crate

| Crate | الوظيفة | مقابل Beego |
|-------|------|-----------|
| `bee_rust` | meta crate، مدخل موحد | — |
| `bee_router` | توجيه + متحكم + Context + فلاتر + إعادة تشغيل متطابقة (تراعي Cache-Control) | `server/web`, `context` |
| `bee_orm` | ORM + QuerySet + CheckedConn معاملاتي | `client/orm` |
| `bee_kv` | تجريد موحد KV/Cache | `client/cache` (موسع) |
| `bee_search` | محرك بحث/تحليل | — (جديد) |
| `bee_graph` | قاعدة بيانات رسومية | — (جديد) |
| `bee_tsdb` | قاعدة بيانات سلاسل زمنية | — (جديد) |
| `bee_config` | إدارة التكوين + تحديث ساخن | `client/config` |
| `bee_cache` | تجريد التخزين المؤقت + ProtectedCache (singleflight / تخزين سلبي / تذبذب / إبطال متسلسل لكل مفتاح) | `client/cache` |
| `bee_session` | إدارة الجلسات (Memory/Redis مطبَّق؛ Cookie/Database مخطط لها) | `server/web/session` |
| `bee_logs` | السجلات | `logs` |
| `bee_template` | تقديم القوالب | — (مُحسّن) |
| `bee_cli` | أدوات CLI | أداة `bee` |

### تغطية الاختبارات

539 اختبارًا ناجحًا في المستودع كله:

| Crate | عدد الاختبارات |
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

## نداء دعم

إذا كان هذا المشروع مفيدًا لك، فمرحبًا بك في مسح رمز الاستجابة السريعة للتبرع والدعم، شكرًا!

**WeChat Pay**

<img src="weixinpay.png" width="160" height="175" alt="WeChat Pay">

**Alipay**

<img src="alipay.png" width="160" height="175" alt="Alipay">

### الترخيص

Apache-2.0
