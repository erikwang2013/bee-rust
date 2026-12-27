<!-- Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz -->
# Справочник API Beerust

[简体中文](api.md) · [English](api.en.md) · [한국어](api.ko.md) · [Русский](api.ru.md) · [Deutsch](api.de.md) · [Français](api.fr.md) · [Español](api.es.md) · [Português](api.pt.md) · [हिन्दी](api.hi.md) · [العربية](api.ar.md) · [বাংলা](api.bn.md) · [Bahasa Indonesia](api.id.md) · [日本語](api.ja.md)

Назад к [README](README.ru.md).

Этот документ — справочник API фреймворка Beerust: использование модулей, примеры кода и описание интерфейсов.

## Веб-ядро (bee_router)

### Определение контроллера

```rust
use async_trait::async_trait;  // Cargo.toml: async-trait = "0.1"
use bee_rust::bee_router::context::RouterError;
use bee_rust::prelude::*;

// определяем контроллер
struct UserController;

#[async_trait]
impl Controller for UserController {
    async fn handle(&self, ctx: &mut Context) -> Result<(), RouterError> {
        ctx.json(&serde_json::json!({"users": []}))
    }
}
```

### Подключение контроллера к роутеру

Ресурсы конвейера задаются через `Router::context(ContextConfig::new(cache, templates))`; `ns.controller(path, ctrl)` подключает контроллер (все HTTP-методы) и выполняет восстановление сессии, фильтры, `prepare` / `handle` / `finish`, сохранение сессии и `Set-Cookie`. `ContextConfig` содержит TTL, фильтры и `CookieOptions` (`Secure` / `SameSite` / `Path`).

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


### Регистрация маршрутов

```rust
// обработчики — это axum-handlers: без состояния просто async fn
async fn list_users() -> &'static str { "[]" }
async fn create_user() -> &'static str { "created" }

// регистрируем маршруты
let router = Router::new()
    .ns("/api/v1", |ns| {
        ns.get("/users", list_users)
          .post("/users", create_user);
    });
```

> Синтаксис путей как в axum 0.8: динамические сегменты пишутся `{name}` (например, `/users/{id}`); `:name` паникует при сборке роутера (проверено). Префикс `ns` конкатенируется с путём группы напрямую: `ns("/api/v1", …)` + `/users` → `/api/v1/users`; пустой префикс (`ns("", …)`) допустим — тогда путь в группе и есть полный путь.

### Обработчики с состоянием

Обработчики — это axum-handlers: общее состояние внедряется через `State` и связывается `Router::with_state` (`axum` должен быть прямой зависимостью — в Cargo.toml из CLI-скаффолда он уже есть). Роуты без состояния используют `build()`; как только handler берёт `State`, перед `axum::serve` нужен `with_state`. Типичная форма `Pool + Cache`:

```rust
use std::sync::Arc;
use axum::extract::State;
use bee_rust::bee_cache::MemoryCache;
use bee_rust::bee_orm::pool::sqlite::Pool;
use bee_rust::prelude::*;

#[derive(Model)]
#[bee(crate = "bee_rust::bee_orm", table = "users")]  // вариант при зависимости только от bee_rust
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
    let users = User::query().all(&state.pool).await.map_err(|e| e.to_string())?;  // один запрос
    Ok(format!("{} users", users.len()))
}

let app = Router::new()
    .ns("/api/v1", |ns| ns.get("/users", list_users))
    .with_state(AppState { pool, cache: Arc::new(MemoryCache::new()) });
```

### Context API

**Context предоставляет:**
- `ctx.json()` / `ctx.text()` / `ctx.html()` — вывод ответа
- `ctx.redirect()` — перенаправление
- `ctx.abort()` — прерывание запроса
- `ctx.session` — доступ к сессии

### Бюджет задержки и кэш-фолбэк

`Router::latency` — опциональный бюджет задержки для GET/HEAD. Общий бюджет по умолчанию — **6 мс**: 4 мс на обработчик плюс 2 мс резерва на кэш-фолбэк, что оставляет запас на планирование в рамках цели P99 10 мс; переопределяется через `.deadline(10ms)`. По истечении срока он читает кэш, воспроизводит публичный ответ с `X-Bee-Cache: stale` / `Age` либо возвращает 504 `"request timed out"` + `X-Bee-Deadline: exceeded`. Методы записи не подпадают под этот бюджет и сохраняют прежнее поведение 30 с/408.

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

Контракт кэша:
- Сохраняются только ответы **GET 200**; `Cache-Control` должен содержать `public` и не содержать `private`/`no-store`/`no-cache`, не должно быть `Set-Cookie` и `Vary`, а `size_hint().exact()` тела должен быть ≤ 64 KiB. HEAD использует ключ GET, но никогда не сохраняет.
- Запросы с `Authorization` / `Range` / `Cache-Control: no-store` / `no-cache` обходят кэш и при таймауте возвращают 504.
- TTL — меньшее из настроенного значения и `max-age` ответа; записи никогда не инвалидируют кэш, поэтому ответы могут быть устаревшими до одного TTL.
- GET, не уложившийся в срок, продолжается в **ограниченной фоновой задаче** (по умолчанию 128; `background_limit(0)` отключает её), чтобы прогреть кэш для следующего запроса.
- Дедлайн ограничивает ответ, а не работу на сервере: работа SQLite/Postgres/MySQL/Redis не отменяется. Маршруты long-poll, SSE и загрузок должны использовать Router **без** `latency`.
- `LatencyStats::snapshot()` сообщает запросы / таймауты / попадания фолбэка, а также верхние границы бакетов P50/P99 и точный `max_us`.

### Идемпотентность / повтор (replay)

`Router::idempotency(IdempotencyConfig::new(cache))` — opt-in middleware для запросов не `GET`/`HEAD` с заголовком `Idempotency-Key`; запросы без него проходят без изменений. Ключи проверяются на границе: 1–128 ASCII-букв/цифр или `-_.`; неверный ключ возвращает `400` без выполнения handler. Ключ кэша — непрозрачный хеш метода, пути/query, `Host`, `Authorization`, `Cookie`, `Accept`, `Content-Type`, ключа идемпотентности и тела запроса.

Тело запроса буферизуется для хеширования, до `max_request_body` (по умолчанию 2 MiB), и передаётся handler без изменений; слишком большое или нечитаемое тело возвращает `413` с `x-bee-idempotency: body-too-large` без выполнения handler. Завершённые ответы `2xx` с точным размером тела ≤ `max_body` (по умолчанию 1 MiB) сохраняются на `ttl` (по умолчанию 24h); ответы с `Set-Cookie` или `Vary` не кэшируются, как и ответы с директивой `no-store`, `private` или `no-cache` в `Cache-Control`. Перед сохранением удаляются hop-by-hop заголовки, `Content-Length`, `Date` и `Age`; replay восстанавливает тело и заголовки и добавляет `x-bee-idempotency: replayed`. При декодировании записи кэша с `Set-Cookie` или `Vary` отклоняются и считаются miss. Дубликат запроса для уже выполняемого ключа в том же процессе возвращает `409` с `x-bee-idempotency: in-progress`; RAII-guard освобождает ключ при завершении, панике или drop. Операции get/set кэша ограничены `cache_timeout` (по умолчанию 2s; таймаут/ошибка get = miss, таймаут/ошибка set = пропустить кэширование). Слой находится внутри 30-секундного таймаута router, `latency` при этом остаётся самым внешним.

Конструкторы конфигурации: `.ttl(Duration)` (≥ 1s), `.max_body(usize)`, `.max_request_body(usize)`, `.cache_timeout(Duration)` (> 0).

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

> Ограничение: защита от дубликатов в процессе действует только внутри процесса; дубликаты между процессами с общим кэшем могут гоняться (используйте общую блокировку или маршрутизацию по ключу). Кэшируются только ответы `2xx` без `Set-Cookie`/`Vary` и без директивы `no-store`/`private`/`no-cache` в `Cache-Control`.

## Обнаружение атак (feature `security`)

Фильтр обнаружения атак на основе [security-rust](https://crates.io/crates/security-rust), покрывает 32 типов атак: XSS, SQL-инъекции, инъекции команд, SSRF и другие:

```rust
use bee_rust::prelude::*;

let security = SecurityFilter::new();  // все 32 детекторов включены
```

Включите в `Cargo.toml`:
```toml
bee_rust = { features = ["security"] }
```

## ORM (bee_orm)

> Если зависимость только `bee_rust`: добавьте модели `#[bee(crate = "bee_rust::bee_orm")]` (предпочтительно) либо `use bee_rust::bee_orm;` в начале модуля — раскрытие порождает пути `bee_orm::…`, и любого из двух достаточно; остальные пути `bee_orm::` заменяются на `bee_rust::bee_orm::` (примеры ниже написаны для прямой зависимости от `bee_orm`).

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
    let pool = Pool::connect("app.db", 8)?;      // sqlite / postgres / mysql имеют одинаковую форму

    // Схема — migrate::sync генерирует неразрушающий DDL из метаданных модели
    migrate::sync::<User, _>(&pool).await?;
    migrate::sync::<Post, _>(&pool).await?;

    // INSERT — insert() возвращает число затронутых строк
    let user = User { id: 0, name: "alice".into(), age: Some(30), active: true, created_at: 0, deleted: false, cache: vec![] };
    user.insert(&pool).await?;

    // SELECT — цепочные фильтры + выполнение: all / one / count / exists / sum / avg
    let alice = User::query().filter_eq("user_name", "alice")?.one(&pool).await?.expect("inserted above");
    let adults = User::query().filter_gt("age", 18)?.order_by("id").limit(20).all(&pool).await?;
    let total = User::query().filter_lt("age", 65)?.count(&pool).await?;
    let any = User::query().filter_contains("user_name", "a")?.exists(&pool).await?;
    let avg_age = User::query().avg(&pool, "age").await?;

    // Связи — children для has_many, belongs_to для родителя; при включённом FK сначала удалите потомка, затем родителя
    Post { id: 0, user_id: Some(alice.id), title: "hello".into(), deleted: false }.insert(&pool).await?;
    let posts = rel::children::<Post, User, _>(&pool, &alice).await?;
    let author = rel::belongs_to::<User, _>(&pool, alice.id).await?;
    let matching = Post::query().filter_in("title", &[Value::Text("hello".into())])?.all(&pool).await?;

    // UPDATE / DELETE — delete мягко удаляет (переключает флаг); with_deleted() / hard_delete() обходят это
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

    // Транзакции — держите соединение из `get()`; `CheckedConn` реализует `Db` (вызовы sqlite синхронны)
    let conn = pool.get()?;
    conn.begin()?;
    conn.execute("INSERT INTO users (user_name, active) VALUES (?, ?)", &[Value::from("carol"), Value::from(true)])?;
    conn.commit()?;

    Ok(())
}
```

> Транзакции: `CheckedConn` теперь реализует `bee_orm::Db`, поэтому вызовы `Model` / `QuerySet` выполняются на выданном транзакционном соединении: `user.insert(&conn).await?`, `User::query().one(&conn).await?` и `user.create(&conn).await?` идут внутри транзакции. Drop `CheckedConn` посреди транзакции откатывает её: SQLite выполняет синхронный `ROLLBACK`; PostgreSQL и MySQL запускают best-effort `ROLLBACK` в текущем Tokio runtime (без runtime MySQL полагается на сброс при check-out из пула); отслеживаются только транзакции, начатые через `begin()`. `CheckedConn` MySQL теперь использует внутренний асинхронный мьютекс и сериализует многооператорные вызовы; `Db`-вызовы `CheckedConn` в SQLite по-прежнему синхронные/блокирующие.

> Две формы записи: `insert()` возвращает число затронутых строк (`u64`); `create()` вставляет и перечитывает строку, возвращая экземпляр с заполненным `auto`-ключом / значениями по умолчанию (`NotFound`, если строку перечитать не удалось) — берите `create()`, когда нужен ключ (см. пример m2m ниже).

> Миграции доступны: `bee_orm::migrate` (`create_table` / `add_missing_columns` / `sync`) генерирует DDL под каждый диалект — создаёт таблицы и добавляет недостающие колонки, никогда не удаляя и не изменяя их. Чтение связей покрывает `belongs_to`, has_many (`children*`) и many-to-many (`m2m`). `#[bee(fk = …)]` генерирует DDL внешнего ключа: postgres и sqlite (bundled-сборка) обеспечивают соблюдение ссылки, а mysql может включить внешние ключи на уровне таблицы через opt-in (ниже).
>
> Индексы: `#[bee(index)]` / `#[bee(unique)]` формируют `IndexDef` через `Model::indexes()`; `create_table` / `sync` / `add_missing_columns` создают `{table}_{column}_idx` / `_uniq` (SQLite/Postgres `IF NOT EXISTS`, MySQL `information_schema.statistics`).
>
> Безопасность: `order_by` проверяет `column [ASC|DESC]`; `filter_contains` экранирует `%`/`_`/`!` (`ESCAPE '!'`); выполнение связывает `LIMIT`/`OFFSET`; SQLite задаёт `busy_timeout=5s` + WAL; Postgres возвращает `QueryError` для неподдерживаемых типов/ошибок декодирования.

### Many-to-many (`m2m`)

Объявляется на уровне структуры: `#[bee(m2m(Target))]`; таблицу связей создаёт `create_table` / `sync` (сначала синхронизируйте целевую модель, затем объявляющую):

```rust
use bee_orm::m2m;

#[derive(Model)]
#[bee(table = "users")]
#[bee(m2m(Tag))]                             // таблица связей user_tag, колонки user_id / tag_id
struct User {
    #[bee(pk, auto)]
    id: i64,
    name: String,
}

migrate::sync::<Tag, _>(&pool).await?;       // сначала целевая модель
migrate::sync::<User, _>(&pool).await?;      // объявляющая модель создаёт таблицу связей

// create() вставляет и перечитывает экземпляр (auto-pk заполнен) — можно работать со связями
let user = User { id: 0, name: "alice".into() }.create(&pool).await?;
let tag = Tag { id: 0, name: "rust".into() }.create(&pool).await?;

m2m::attach::<User, Tag, _>(&pool, &user, &tag).await?;   // повторный attach -> ошибка составного PK
let tags = m2m::related::<User, Tag, _>(&pool, &user).await?;
m2m::detach::<User, Tag, _>(&pool, &user, &tag).await?;   // идемпотентно: второй вызов вернёт 0 строк
```

> Переименования: `#[bee(m2m(Tag, table = "user_tag", local = "user_id", foreign = "tag_id"))]`; таблицы связей создаются только через `create_table` / `sync` — `add_missing_columns` их не трогает.

### JSON-колонки

Поля `serde_json::Value` отображаются в sqlite `TEXT` / postgres `JSONB` / mysql `JSON`:

```rust
#[derive(Model)]
#[bee(table = "docs")]
struct Doc {
    #[bee(pk, auto)]
    id: i64,
    body: serde_json::Value,           // обязательное
    extra: Option<serde_json::Value>,  // nullable
}
```

> Семантика NULL: SQL `NULL` декодируется в `None`; сохранённый JSON-документ `null` — в `Some(Json::Null)`; это разные вещи.

### Внешние ключи на уровне таблицы в MySQL (opt-in)

> MySQL 9 и MariaDB 10.11+ применяют `REFERENCES` на уровне столбца; MySQL 5.7/8.x разбирают его и игнорируют. Сначала создавайте ссылочные таблицы.

```rust
use bee_orm::{MigrateOptions, migrate};

let opts = MigrateOptions { table_level_fk: true };       // только mysql
migrate::sync_with::<User, _>(&pool, opts).await?;
```

> При включении новые таблицы и добавленные колонки получают `FOREIGN KEY` уровня таблицы (имя ограничения `{table}_{column}_fk`); уже существующие «осиротевшие» строки приводят к ошибке `ADD CONSTRAINT` (без тихого пропуска и без retrofit существующих колонок); на pg / sqlite опция ничего не делает (inline уже обеспечивает).

### postgres TLS

```rust
use bee_orm::pool::postgres::Pool;

// connect_tls использует встроенные корни webpki; для своей конфигурации rustls — connect_tls_with:
let pool = Pool::connect_tls_with(dsn, 8, my_rustls_config)?;
// my_rustls_config: bee_orm::rustls::ClientConfig (реэкспорт, та же версия, что у crate)
```

### Типы даты и Decimal

Поля даты и Decimal включаются feature: включите `chrono` (`NaiveDate` / `NaiveDateTime` / `DateTime<Utc>`) и `rust_decimal` (`Decimal`) у `bee_orm`; через `bee_rust` пробрасывающие feature — `orm-chrono` / `orm-rust_decimal`.

```rust
use chrono::NaiveDateTime;
use rust_decimal::Decimal;

#[derive(Model)]
#[bee(table = "events")]
struct Event {
    #[bee(pk, auto)]
    id: i64,
    at: NaiveDateTime,      // NaiveDate -> Date; DateTime<Utc> -> DateTimeTz
    amount: Decimal,        // -> Decimal (одинаково на всех трёх бэкендах)
}

// запись: поле превращается в нужный вариант Value; чтение: ячейка декодируется через serde
let at = "2026-10-06T12:00:00".parse::<NaiveDateTime>().expect("valid");
let amount = "1.50".parse::<Decimal>().expect("valid");
Event { id: 0, at, amount }.insert(&pool).await?;
let back = Event::query().all(&pool).await?;   // "1.50" возвращается численно равным
```

> Поддержка: `NaiveDate` / `NaiveDateTime` / `DateTime<Utc>` / `Decimal`. Вне области — макрос не выдаёт SQL-отображение, используйте `#[bee(sql_type = "…")]`: `NaiveTime` / `DateTime<Local>` / `FixedOffset` / голый `DateTime` и наносекундная точность.
> Хранение: sqlite всегда TEXT (`typeof(col)` = `text`; Decimal тоже — объявление DECIMAL дало бы NUMERIC-аффинность и превратило "1.50" в REAL 1.5); mysql — `datetime(6)` / `timestamp(6)` с микросекундами: TIMESTAMP читается как UTC (RFC3339 с `Z`; строгий round trip требует сессионной зоны UTC), DATETIME остаётся naive без суффикса, разбор по типу колонки; pg `timestamptz` нормализуется в UTC.
> Потолок точности: в pg `numeric` свыше 29 значащих цифр читается как `NULL` (нативный FromSql отклоняет); в mysql всё идёт текстом — избыточная точность падает только на декодировании в вашем serde; для денег лучше `#[bee(sql_type = Raw("decimal(12,2)"))]`.
> Контракт компиляции: с выключенным feature модель с полем даты падает с E0277 (`Value: From<NaiveDate>` не выполнен) — никакой тихо неверной колонки.

### Шардирование (bee_orm)

Шардирование баз/таблиц с обязательным ключом. `#[bee(shard_key)]` помечает поле маршрутизации, и derive генерирует `Model::shard_key()`; `ShardedPools::for_model` маршрутизирует экземпляр напрямую, а `for_key` по-прежнему принимает значение. Запросы должны содержать ключ шарда. Ключ шарда должен предоставляться вызывающим кодом до маршрутизации: поля `auto` / `auto_now_add` / `auto_now` отклоняются макросом, а `None` / `NULL` считается отсутствием ключа (`for_model` возвращает `ShardError`). Маршрутизация использует один составной индекс `hash % (db_shards * table_shards)`, поэтому достижима каждая пара база/таблица; межшардовые запросы, JOIN и транзакции не поддерживаются. Физические имена таблиц проверяются по `[A-Za-z_][A-Za-z0-9_]*` перед подстановкой в SQL. `ShardedPools::all_shards()` / `pools()` / `pool(index)` раскрывают базовые пулы для эксплуатации и транзакций в пределах одного шарда; маршрутизация по-прежнему требует `for_key` / `for_model`. `sync_all` мигрирует каждый пул × шард таблицы последовательно; `sync_all_parallel` выполняет эти цели параллельно (уже применённый DDL не откатывается). Неправильное использование шардирования возвращает `OrmError::ShardError`, а `OrmError` — `#[non_exhaustive]`.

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

### Состояние пула и медленные запросы

Все три бэкенда возвращают `PoolStatus { max_size, size, available }`; mysql не предоставляет статистику, поэтому последние два поля — `None`. `TimedDb` оборачивает любой `Db` и вызывает колбэк, когда `query` / `execute` или чтение результата `insert_returning` / `insert_returning_auto` занимает не меньше порога; значение чтения передаётся без изменений и только замеряется.

```rust
use std::time::Duration;
use bee_orm::{Db, TimedDb};

let db = TimedDb::new(pool, Duration::from_millis(200), |sql, elapsed| {
    eprintln!("slow ({elapsed:?}): {sql}");
});
let rows = db.query("SELECT ...", &[]).await?;
```

## Управление конфигурацией (bee_config)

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

> Загрузка INI читает `[default]` и накладывает секцию, выбранную `BEE_RUNMODE` или ключом `runmode` в `[default]` (`[dev]` / `[prod]`); `#[config(crate = "…")]` разрешает пути derive через реэкспорт.

## Движки хранения

**KV/Кэш:**
```rust
let kv = RedisStore::new("redis://localhost:6379").await?;
kv.set("key", "value").await?;
kv.expire("key", 60).await?;
let val = kv.get("key").await?;

// распределённая блокировка с ограниченным ожиданием; вариант с watchdog продлевает TTL
let lock = kv.lock();
if let Some(guard) = lock.acquire("job", Duration::from_secs(10), Duration::from_secs(2)).await? {
    // ... work ...
    guard.release().await?;
}

// TLS / ACL: учётные данные и схема задаются в URL (feature `redis-tls`)
let kv = RedisStore::new("rediss://user:pass@redis.example:6380").await?;

// Sentinel / Cluster (features `redis-sentinel` / `redis-cluster`)
use bee_kv::{RedisSentinelStore, RedisClusterStore};
let kv = RedisSentinelStore::new("mymaster", &["redis://127.0.0.1:26379"], 16).await?;
let kv = RedisClusterStore::new(&["redis://127.0.0.1:7000"], 16).await?;

// бэкенд memcached (feature `memcached`)
let kv = MemcacheStore::new("127.0.0.1:11211")?;
```

> `RedisStore` держит пул `deadpool-redis`: убитое соединение заменяется при следующем checkout (recycle PING); каждая команда ограничена 30 секундами, а исчерпанный пул ждёт до 30 секунд перед ошибкой. `bee_kv::RedisLock` обеспечивает захват `SET NX PX` и освобождение через Lua compare-and-delete; `acquire(key, ttl, wait)` повторяет попытки не чаще чем каждые 50ms до истечения ограниченного ожидания, а `try_lock_with_watchdog` продлевает TTL каждые TTL/3 в фоне. `RedisOptions` задаёт размер пула и таймаут ответа, а `status()` / `RedisPoolStatus` читают снимок пула. `redis-tls` включает `rediss://` с ACL-учётными данными в URL (`redis://user:pass@host`).
>
> Sentinel / Cluster: `redis-sentinel` предоставляет `RedisSentinelStore` / `RedisSentinelCache`; `redis-cluster` — `RedisClusterStore` / `RedisClusterCache`. Первый URL Sentinel также предоставляет ACL-учётные данные, базу данных, протокол и TLS для соединения с мастером; пуловые соединения переиспользуются через PING без проверки роли, поэтому после failover по-прежнему доступный старый мастер может продолжать обслуживать запросы. `mget` / `mset` в Cluster — последовательные одноключевые команды (во избежание `CROSSSLOT`), а команды кластера не ограничены `response_timeout`.
>
> memcached: `incr` сначала создаёт счётчик (0, если его нет), затем применяет дельту; счётчики беззнаковые, поэтому декремент упирается в 0 (в Redis уходит в минус); `expire(≤0)` равносилен удалению.

**Бэкенды кэша (bee_cache):**
```rust
use bee_cache::{Cache, RedisCache};

let cache = RedisCache::new("redis://localhost:6379").await?;  // feature `redis`
cache.set("k", b"v".to_vec(), Some(60)).await?;
let v = cache.get("k").await?;
```

> У `MemcacheCache` (feature `memcache`) тот же интерфейс; TTL `Some(0)` в Redis-бэкенде идёт через `DEL` (`SET … EX 0` сервер отвергает), а в memcached трактуется как удаление (там 0 означает «никогда не истекает»); `incr` по нечисловому значению — ошибка сериализации.

### ProtectedCache / три защиты кэша

`bee_cache::ProtectedCache` оборачивает любой `Cache` защитой cache-aside: `ProtectedCache::new(cache)`, `.negative_ttl(Duration)` по умолчанию 30s (> 0), `.ttl_jitter(f64)` по умолчанию 0.10 (0.0–1.0).

`get_or_load(key, ttl, loader)` принимает loader, возвращающий `Future<Output = Result<Option<Vec<u8>>, CacheError>>`. Singleflight по ключу в процессе (защита от breakdown) выполняет один loader для одновременных вызовов одного ключа; `Ok(None)` сохраняет негативный маркер на `negative_ttl` (защита от penetration); положительные и отрицательные TTL получают ± jitter (защита от avalanche); ошибки кэша деградируют к loader (ошибки get = miss, ошибки set/delete игнорируются). Отмена лидера будит ожидающих и очищает in-flight слот; `Err` не кэшируется и передаётся лидеру и ожидающим.

Записи в кэш и `invalidate(key)` сериализуются по ключу (полосовые асинхронные блокировки); `invalidate(key)` удаляет значение и негативный маркер (игнорирует `NotFound`, остальные ошибки пробрасывает) и выводит из строя текущий singleflight ключа, так что ожидающие повторяют попытку, а новые вызовы после инвалидации загружают заново. Гоняющаяся запись не может вернуть устаревшие данные, а посторонние ключи не подавляются.

Зарезервированные пространства ключей: `bee:protect:val:<key>` / `bee:protect:neg:<key>` (обычные пользователи кэша, сессии и latency не затронуты).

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

> Ограничение: singleflight и состояние сериализации по ключам локальны для процесса; между инстансами используйте `RedisLock` или sticky-маршрутизацию.

**Поисковый движок (реализован, opt-in):**
```rust
use bee_search::SearchEngine;
use bee_search::elasticsearch::Elasticsearch;   // требует feature `elasticsearch`
let engine = Elasticsearch::new("http://localhost:9200");   // синхронный конструктор (без `?`)
let result = engine.search("my_index", serde_json::json!({"query": {"match_all": {}}})).await?;
let page = engine.search_scroll("my_index", serde_json::json!({"query": {"match_all": {}}}), "5m").await?;
if let Some(scroll_id) = page.scroll_id {
    let next = engine.scroll(scroll_id).await?;
}
```

> Остальные драйверы работают так же и тоже opt-in: `opensearch`, `clickhouse` (одноимённые feature). `search_scroll` / `scroll` поддерживаются Elasticsearch и OpenSearch; в ClickHouse курсора прокрутки нет.

**Графовая БД (реализована, opt-in):**
```rust
use bee_graph::{GraphDB, Vertex};
use bee_graph::neo4j::Neo4j;   // требует feature `neo4j`
let db = Neo4j::new("http://localhost:7474")
    .with_basic_auth("neo4j", "password");   // синхронный конструктор (без `?`)
let v = db.add_vertex(Vertex {
    id: "p1".into(),
    label: "Person".into(),
    properties: [("name".to_string(), serde_json::json!("Alice"))].into_iter().collect(),
}).await?;
```

> Остальные драйверы работают так же и тоже opt-in: `nebulagraph`, `arangodb` (одноимённые feature). Neo4j и ArangoDB поддерживают `.with_basic_auth(user, pass)` для серверов с аутентификацией.

**БД временных рядов (реализована, opt-in):**
```rust
use bee_tsdb::{Point, TimeSeriesDB};
use bee_tsdb::influxdb::InfluxDB;   // требует feature `influxdb`
let tsdb = InfluxDB::new("http://localhost:8086")
    .with_token("my-api-token");   // синхронный конструктор (без `?`)
tsdb.write_point(Point {
    measurement: "cpu".into(),
    tags: [("host".to_string(), "srv1".to_string())].into_iter().collect(),
    fields: [("value".to_string(), serde_json::json!(0.85))].into_iter().collect(),
    timestamp: chrono::Utc::now(),
}).await?;
```

> Остальные драйверы работают так же и тоже opt-in: `iotdb`, `questdb` (одноимённые feature). `InfluxDB` передаёт API-токен v2 через `.with_token(token)`; QuestDB `write_batch` требует одинаковые measurement/колонки в пакете (`WriteError` иначе).

## Session

```rust
let cache = Arc::new(MemoryCache::new());
let mut session = Session::new(cache, Duration::from_secs(3600));
session.set("user_id", &"123")?;
let uid: String = session.get("user_id")?.unwrap();
```

> Бэкенд — любой кэш, реализующий `bee_cache::Cache`: `MemoryCache` / `RedisCache` / `MemcacheCache`.

## Логирование

```rust
Logger::new()
    .level(Level::INFO)
    .output(Output::MultiFile("logs/"))
    .init()?;
```

## Шаблоны

```rust
let engine = TemplateEngine::new("views/")?;
let result = engine.render("hello.html", &context! { name: &"World" })?;
// → "Hello, World!"
```

## Инструменты CLI

```bash
# создание проекта (генерирует рабочий скаффолд: Cargo.toml + src/main.rs)
bee-rust new my-app

# генерация кода
bee-rust generate controller user
bee-rust generate model user --fields "name:string,age:int"

# запуск в разработке (--watch следит за изменениями в src/ и перезапускает автоматически)
bee-rust run
bee-rust run --watch

# упаковка для развёртывания (cargo build --release + копирование в dist/)
bee-rust pack

# Миграции базы данных (генерирует точку входа в вашем crate и запускает её)
bee-rust migrate init    # создаёт src/bin/bee_migrate.rs (существующий файл не перезаписывается)
bee-rust migrate run     # cargo run --bin bee_migrate
```

> Примечание: параметр `pack --target` — зарезервированный интерфейс; сейчас процесс упаковки не различает целевые платформы.
