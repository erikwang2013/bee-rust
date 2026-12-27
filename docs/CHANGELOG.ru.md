# Журнал изменений

[简体中文](CHANGELOG.zh.md) · [English](CHANGELOG.md) · [한국어](CHANGELOG.ko.md) · [Русский](CHANGELOG.ru.md) · [Deutsch](CHANGELOG.de.md) · [Français](CHANGELOG.fr.md) · [Español](CHANGELOG.es.md) · [Português](CHANGELOG.pt.md) · [हिन्दी](CHANGELOG.hi.md) · [العربية](CHANGELOG.ar.md) · [বাংলা](CHANGELOG.bn.md) · [Bahasa Indonesia](CHANGELOG.id.md) · [日本語](CHANGELOG.ja.md)

> Версионирование: пока проект 1.x, минорные релизы могут включать ломающие API изменения; закрепляйте точную версию, если делаете исчерпывающий match по `OrmError`. См. 1.3.0 и 1.6.0.

## [1.8.1] — 2026-12-28

### Исправлено
- `bee_cache`: `ProtectedCache` теперь сериализует записи в кэш и `invalidate(key)` по ключу; инвалидация выводит из строя singleflight в полёте и заставляет вызывающих, пришедших после неё, начать новую загрузку, поэтому конкурентная запись не может вернуть устаревшие данные, а посторонние ключи больше не подавляются.
- `bee_router`: идемпотентность больше не кэширует ответы с `Cache-Control: no-store` / `private` / `no-cache`, включает `Accept` и `Content-Type` в ограниченный ключ кэша, удаляет `Age` из сохранённых ответов и отвергает закэшированные записи с `Set-Cookie` или `Vary`.

## [1.8.0] — 2026-12-28

### Добавлено
- `bee_cache`: `ProtectedCache` оборачивает `Cache` и добавляет cache-aside `get_or_load(key, ttl, loader)` — внутрипроцессный singleflight по ключу объединяет параллельные загрузки (защита от cache breakdown), отсутствующие значения кэшируются с негативным маркером и настраиваемым `negative_ttl` (по умолчанию 30s, защита от penetration), а сохранённые TTL джиттерятся через `ttl_jitter` (по умолчанию ±10%, защита от avalanche); `invalidate(key)` очищает оба вида записей и использует проверку эпохи, чтобы параллельные загрузки не сохраняли устаревшие значения. Записи используют зарезервированные пространства ключей `bee:protect:val:` / `bee:protect:neg:`; ошибки кэш-бэкенда деградируют до loader.
- `bee_orm`: `CheckedConn` реализует `Db` для SQLite, PostgreSQL и MySQL, поэтому операции `Model` / `QuerySet` (включая read-back `create()`) выполняются внутри транзакции `begin()` на том же взятом соединении. Незафиксированные транзакции по-прежнему откатываются при drop `CheckedConn`: SQLite синхронно, PostgreSQL и MySQL — запуском best-effort `ROLLBACK` в текущем runtime Tokio (MySQL без runtime возвращается к reset при check-out из пула).
- `bee_router`: opt-in middleware идемпотентности/replay — `Router::idempotency(IdempotencyConfig::new(cache))` обрабатывает `Idempotency-Key` у запросов не GET/HEAD. Непрозрачный ключ кэша включает метод, path/query, Host, Authorization, Cookie, ключ и тело запроса; завершённые `2xx`-ответы до `max_body` (по умолчанию 1 MiB) сохраняются на `ttl` (по умолчанию 24h; ответы с `Set-Cookie` или `Vary` не кэшируются) и воспроизводятся при повторе с `X-Bee-Idempotency: replayed`. Неверные ключи возвращают 400, слишком большие тела запросов (по умолчанию 2 MiB) — 413, внутрипроцессные параллельные дубликаты — 409 `in-progress`; операции кэша ограничены `cache_timeout` (по умолчанию 2s).

### Изменено
- `bee_orm`: MySQL `CheckedConn` держит соединение за внутренним async-мьютексом и сериализует multi-statement insert read-back и управление транзакциями под одной блокировкой; SQLite `CheckedConn` использует внутренний мьютекс, чтобы реализовать `Db`; хелперы конвертации PostgreSQL перенесены в `pool/postgres/convert.rs` (без изменений API).

### Ограничения
- Singleflight в `ProtectedCache` и guard дубликатов идемпотентности в полёте локальны для процесса; несколько экземпляров всё ещё могут одновременно выполнять один loader/запрос без координации через `RedisLock` или sticky routing. `ProtectedCache::invalidate` не обеспечивает межпроцессный порядок версий кэша.
- Идемпотентность хранит только `2xx`-ответы, никогда ответы с `Set-Cookie` или `Vary`; hop-by-hop заголовки, `Content-Length` и `Date` удаляются и пересобираются при replay. Учитывается только заголовок `Idempotency-Key`.
- Вызовы `Db` у SQLite `CheckedConn` остаются синхронными и могут блокировать async-задачу; drop-rollback MySQL требует активного runtime Tokio (иначе транзакцию откатит следующий reset при check-out из пула).

## [1.7.1] — 2026-12-28

### Безопасность
- Обновление зависимостей закрывает замечания `cargo audit`: `serde_json` 1.0.157, `url` 2.5.9 (`form_urlencoded` 1.2.3), `quinn-proto` 0.11.19, `quinn-udp` 0.5.16 и `rusqlite` 0.43 / `r2d2_sqlite` 0.38 / `libsqlite3-sys` 0.40 (встроенный SQLite).

### Изменено
- `bee_orm`: `CheckedConn::query` для SQLite адаптирован к возврату итератора из `column_names()` в rusqlite 0.43.
- `bee_cache`: триггер очистки `MemoryCache` использует `is_multiple_of` (clippy).

## [1.7.0] — 2026-12-27

### Добавлено
- `bee_router`: MVC-конвейер теперь подключается к роутеру — `Router::context(ContextConfig::new(cache, templates))` и `ns.controller(path, ctrl)` выполняют восстановление сессии, фильтры, `prepare` / `handle` / `finish`, сохранение сессии и `Set-Cookie` для всех HTTP-методов. `ContextConfig` несёт TTL, фильтры и `CookieOptions` (`Secure` / `SameSite` / `Path`).
- `bee_orm`: `#[bee(index)]` / `#[bee(unique)]` формируют `IndexDef` через `Model::indexes()`; `migrate` создаёт индексы `{table}_{column}_idx` / `_uniq` (SQLite/Postgres `IF NOT EXISTS`, MySQL — проверка `information_schema.statistics`).
- `bee_config`: загрузка INI накладывает секцию runmode (`BEE_RUNMODE` или ключ `runmode` в `[default]` выбирает `[dev]` / `[prod]`); `#[config(crate = "…")]`; сгенерированный код использует реэкспортированный `serde_json`.
- `bee_search`: `search_scroll` и `SearchResult::scroll_id` для курсоров Elasticsearch/OpenSearch; `InfluxDB::with_token`, `Neo4j::with_basic_auth`, `ArangoDB::with_basic_auth` для серверов с аутентификацией.
- `bee_rust`: проброс feature для всех хранилищ (`kv-*`, `cache-*`, `search-*`, `graph-*`, `tsdb-*`); `full` теперь включает крейты `search`, `graph` и `tsdb`.

### Безопасность
- `bee_session`: ключи сессий в пространстве имён (`bee:sess:{id}`); `bee_router`: `is_safe_redirect_url` отвергает обратные слэши, закрывая обход `/\evil.com`.
- `bee_orm`: `order_by` проверяет `column [ASC|DESC]`, `filter_contains` экранирует `%`/`_`/`!` (`ESCAPE '!'`), Postgres возвращает `QueryError` для неподдерживаемых типов/ошибок декодирования вместо `NULL`; ClickHouse экранирует идентификаторы обратными кавычками.

### Изменено
- Устаревшая cookie сессии больше не сохраняет пустую сессию; `MemoryCache` чистит просроченные записи каждые 256 записей; файловые пулы SQLite ставят `busy_timeout=5s` + WAL; `QuerySet` привязывает `LIMIT`/`OFFSET` как параметры; QuestDB `write_batch` отклоняет смешанные схемы; ключ кэша ответов latency — 128 бит; `bee_cli run --watch` убивает всю группу процессов; общий код подключения Redis/Memcache вынесен в `bee_cache::shared` (используется `bee_kv`).

### Ограничения
- `SearchResult` получил поле `scroll_id`; неподдерживаемые типы Postgres (массивы, `uuid`, …) теперь дают ошибку; `full` включает крейты search/graph/tsdb, но драйверы всё ещё opt-in; конфиг читает только INI (без YAML/ENV/toml).

## [1.6.2] — 2026-11-04

### Безопасность
- `examples/shortlink`: зафиксированный lockfile теперь разрешает `rustls` 0.23.46, `rustls-webpki` 0.103.16, `webpki-roots` 1.0.11 и `tokio` 1.54.1, закрывая 6 уязвимостей RUSTSEC и 1 предупреждение об unsound; `cargo audit` сообщает 0 уязвимостей.

### Изменено
- `bee_config`: `serde_json` перенесён из зависимостей в dev-зависимости — он используется только тестами и больше не входит в опубликованный граф зависимостей.
- Сайт: стеки шрифтов теперь используют только свободные/открытые шрифты (Noto, JetBrains Mono, DejaVu и подобные); проприетарные запасные PingFang, Hiragino, Microsoft YaHei, SFMono, Consolas и Georgia удалены.

### Удалено
- Неиспользуемые изображения донатов `docs/coin/` и схема RuFlo `install.sql`; на них нет ссылок в коде, документации и CI.

### Сайт
- Клиентский двуязычный поиск по `Ctrl/Cmd+K` на главной странице и в журнале версий.

## [1.6.1] — 2026-10-26

### Безопасность
- Обновление зависимостей закрывает 7 уязвимостей RUSTSEC и 6 предупреждений аудита. `rustls` 0.23.46, `rustls-webpki` 0.103.16, `webpki-roots` 1.0.11, `ctutils` 0.4.4, `tokio` 1.54.1, `lru` 0.18.5 и `yoke` / `yoke-derive` 0.8.4 заменяют затронутые версии; `mysql_async` 0.37.1 и `redis` 1.6 / `deadpool-redis` 0.23.1 удаляют неподдерживаемые цепочки `rustls-pemfile`, `proc-macro-error2` и старый `lru`. `cargo audit` теперь сообщает 0 уязвимостей и 0 предупреждений.

### Изменено
- `bee_kv` / `bee_cache`: первый URL Sentinel теперь также передаёт ACL-учётные данные, базу данных, протокол и TLS соединения с мастером через `SentinelNodeConnectionInfo`; мастер с ACL или только TLS работает, если его Sentinel-URL содержит те же настройки. Соединения в пуле по-прежнему только перерабатываются через PING, без проверки роли.
- Обновление драйвера MySQL до `mysql_async` 0.37 не меняет наблюдаемое поведение и проверено на MySQL 5.7.44 / 8.0.46 / 8.4.11 / 9.7.4 и MariaDB 10.11.19.

## [1.6.0] — 2026-10-25

### Добавлено
- `bee_orm`: эргономика шардинга — `#[bee(shard_key)]` помечает поле маршрутизации (не более одного; отклоняется на `ignore`-полях и на назначаемых базой данных полях `auto` / `auto_now_add` / `auto_now`, поскольку маршрутизация происходит до insert), `Model::shard_key()` раскрывает его (`None` / `NULL` не маршрутизируется), а `ShardedPools::for_model` маршрутизирует экземпляр, не повторяя ключ. `ShardedPools::all_shards()` перебирает настроенные пулы, а `sync_all_parallel` параллельно мигрирует каждый пул × табличный шард (уже применённый DDL не откатывается).
- `bee_orm`: `OrmError::ShardError` отделяет неправильное использование шардинга от ошибок запросов; `OrmError` теперь `#[non_exhaustive]` — внешним match нужна ветка с wildcard.
- `bee_orm`: межбэкендный `PoolStatus` с `pool_status()` для пулов sqlite, postgres и mysql (`size` / `available` равны `None` на mysql, который не предоставляет статистику), плюс `TimedDb` для колбэков медленных запросов. Бенчмарки Criterion покрывают хеширование роутера и рендеринг SQL в QuerySet.
- `bee_kv` / `bee_cache`: `RedisLock::acquire(key, ttl, wait)` повторяет попытку захвата не чаще чем каждые 50ms до истечения ограниченного ожидания; `RedisPoolStatus` / `pool_status()` дают собственный снимок пула крейта; фича `redis-tls` включает соединения `rediss://`, а ACL-учётные данные передаются в URL.
- `bee_kv` / `bee_cache`: Sentinel-хранилища/кеши (`RedisSentinelStore`, `RedisSentinelCache`) и Cluster-хранилища/кеши (`RedisClusterStore`, `RedisClusterCache`) за фичами `redis-sentinel` / `redis-cluster`; кластерные `mget` / `mset` выполняются как одноключевые команды, чтобы избежать `CROSSSLOT`.
- `examples/sharding` и `examples/redis-lock`; CI компилирует оба примера и бенчмарки, закрепляет MySQL 9.7.4 и сохраняет job MariaDB.
- `bee_router`: опциональный бюджет задержки GET/HEAD с откатом на устаревший кэш — `Router::latency(LatencyConfig::new(cache))` по умолчанию использует 6 ms суммарно (4 ms на обработчик + 2 ms резерва), кэширует публичные ответы GET 200 до 64 KiB и воспроизводит их при таймауте (`X-Bee-Cache: stale`, `Age`) либо возвращает 504. GET-запросы с истёкшим временем продолжаются в ограниченной фоновой задаче для прогрева кэша, а `LatencyStats` предоставляет счётчики и приблизительные P50/P99. Методы записи сохраняют поведение 30 s/408.

### Изменено
- `OrmError` теперь `#[non_exhaustive]`, а ошибки шардинга сообщают `ShardError` вместо `QueryError`; match в нижестоящем коде требует ветки с wildcard.

### Ограничения
- Sentinel: соединения с мастером в пуле перерабатываются через `PING`, без проверки роли, поэтому после failover пониженный мастер, остающийся доступным, может обслуживать устаревшие соединения. Через `Config::from_urls` из `deadpool-redis` 0.18 соединение с мастером также не получает ACL-учётных данных и TLS (учётные данные/TLS из Sentinel-URL применяются только к Sentinel); мастер с ACL или только TLS нужно подключать напрямую.
- Cluster: команды не ограничены `RedisOptions::response_timeout` — `deadpool-redis` 0.18 не предоставляет сеттера; checkout, create и recycle сохраняют свои пределы 30s / 5s / 5s.
- Бюджет задержки: только GET/HEAD. Дедлайн ограничивает ответ, а не серверную работу — блокирующие запросы SQLite нельзя отменить, а команды Postgres/MySQL/Redis продолжаются. Кэшированные ответы только публичные и могут устаревать до TTL; записи никогда не инвалидируют кэш; кэшируются только тела точного размера ≤64 KiB; `MemoryCache` не ограничен. Для long-poll/streaming GET-маршрутов следует использовать Router без `latency`.

## [1.5.0] — 2026-10-25

### Добавлено
- `bee_orm`: поддержка MySQL 5.7 и MariaDB 10.11+ — матрица CI теперь покрывает 5.7 / 8.0 / 8.4 / 9.x плюс job с MariaDB; интеграционные тесты учитывают вендора (MariaDB возвращает JSON как LONGTEXT и применяет `REFERENCES` на уровне столбца; MySQL 5.7/8.x разбирают его и игнорируют).
- `bee_orm`: `Model::create` в MySQL теперь использует метаданные `columns()` модели, чтобы пропустить проверку `information_schema` при каждом insert; написанные вручную модели без метаданных сохраняют старую проверку. Эта подсказка авторитетна — расхождение схемы и модели не поддерживается.
- `bee_orm::shard`: `ShardedPools::{pools, pool, len, is_empty}` раскрывают настроенные шарды для эксплуатации; `ShardHandle` передаёт подсказку об автоинкременте.
- `bee_kv` / `bee_cache`: метрики пула `status()`; публичный `RedisOptions` (`max_size`, `response_timeout`) с `with_options`; `RedisLock::try_lock_with_watchdog` продлевает TTL до release/drop (TTL watchdog должен быть не меньше 30ms).
- Внутреннее: CI-гейт согласованности документации (`scripts/check-docs.sh`), скрипт рендеринга соцпревью и общие тестовые фикстуры, вынесенные из `tests/mod.rs`.

## [1.4.0] — 2026-10-25

### Добавлено
- `bee_orm`: совместимость с MySQL 8.0 / 8.4 / 9.x, проверенная матрицей CI. MySQL 9 применяет `REFERENCES` на уровне столбца (8.0/8.4 разбирают и игнорируют его); сначала создавайте ссылочные таблицы.
- `bee_orm`: `shard::{ShardedPools, HashRouter, ShardRouter}` — шардирование баз и таблиц по хешу с обязательным ключом; межшардовые запросы и транзакции не поддерживаются.
- `bee_kv` / `bee_cache`: настоящий пул соединений Redis (`deadpool-redis`) и `bee_kv::RedisLock` (`SET NX PX` + освобождение через Lua).

## [1.3.0] — 2026-10-13

### Исправлено
- `bee_tsdb` / `bee_graph`: включение одной бэкенд-фичи в отдельности не компилировалось — общий хелпер `http_client` жил внутри фича-гейтнутых модулей `influxdb` / `neo4j`, поэтому сборка только с `iotdb` / `questdb` / `arangodb` / `nebulagraph` падала на unresolved import; теперь он живёт в `crate::http` соответствующего крейта (cfg ровно по тем бэкендам, что им пользуются), и каждая одиночная бэкенд-фича собирается сама по себе — матрица фич прогнана по пунктам повторно
- `bee_router`: опциональная фича `security` переведена на **security-rust 4.0.0** — `Scanner` / `DetectionResult` / `AttackCategory` / `Severity` сохраняют форму 1.x, изменений в исходниках bee_router не потребовалось; возможностей стало больше: встроенных детекторов 32 (новые: `format_string`, `log4shell`, HPP, `formula_injection`, reDoS), детекторы разделены на сильные/слабые (слабые сигналы фиксированы на `Severity::Low`), добавлен `Scanner::assess`. Фильтр по-прежнему блокирует при любом попадании, поэтому **слабые сигналы (например, повторяющийся параметр запроса) теперь тоже блокируются** — точки инъекции своего scanner больше нет; чтобы пропускать их, соберите собственный `Filter` вокруг `SecurityFilter::scanner()`. В графе зависимостей вместо «1.x рядом с 4.x» остался один security-rust 4.0.0; документация синхронизирована
- объединены дубли: в `bee_tsdb` / `bee_graph` / `bee_search` осталось по одной копии хелперов подключения и маппинга ошибок (имя бэкенда теперь передаёт вызывающий, тексты ошибок не изменились; `aggregation_fn` переехал в lib `bee_tsdb`), `backtick` / `esc` из `bee_graph` сведены в его модуль `http`, в `bee_orm` выделены `dedup_pk_values` / `index_rows_by` и построение внешнего ключа в `migrate`, `bee_session::refresh` переиспользует `load`, а `watch_path` в `bee_config` вобрал оставшийся путь вызова `wait_for_change`; сообщения об ошибках `bee_search` вернули имя бэкенда, тестовый стаб `bee_kv` стал приватным для своих тестов
- удалён публичный API (отсюда минорная версия): `Context::set_params` / `param`, `SecurityFilter::with_scanner`, `Traversal::edge_labels` → `edge_label: Option<String>` (все три бэкенда и так брали только первую метку — поведение не изменилось), `GraphError::EdgeNotFound`, `ConfigError::ParseError` / `TypeMismatch`, `bee_config::watch_path_timeout` и `bee_logs::Logger::async_` (переключатель, который `init()` никогда не читал) — у всех ноль вызовов
- удалены мёртвые зависимости: `bee_router` (`tracing` / `http` / `bee_config` / `bee_logs`), `bee_session` (`async-trait`), `bee_config_macro` (`proc-macro2`) и дубли `dev`-`serde` в `bee_tsdb` / `bee_graph` / `bee_search`

## [1.2.3] — 2026-10-06

### Исправлено
- `bee_cli`: скаффолд больше не генерирует некомпилируемые проекты — шаблон `new` указывал пакет, который не резолвится (`bee-rust`; публикуется как `bee_rust`), а в шаблоне контроллера не хватало `#[async_trait]` и использовался приватный корневой путь `RouterError`; новый тест под гейтом `BEE_CLI_E2E` создаёт проект и прогоняет `cargo check` от начала до конца
- документация: пример контроллера в api приведён к компилируемому виду (собственная зависимость `async-trait`, `bee_rust::bee_router::context::RouterError`); задокументированы написание `#[bee(crate = "bee_rust::bee_orm")]` для проектов только с `bee_rust`, синтаксис маршрутов `{name}` с правилом пустого префикса `ns` и использование `create()`; исправлен корейский фрагмент в бенгальском api-документе
- `examples/shortlink`: детали внутренних ошибок уходят в лог, а не в тело ответа, валидация URL отклоняет пустой хост и управляющие символы, а `create_link` / `add_tag` теперь используют `Model::create()` (вставка `Click` на горячем пути 302 остаётся `insert()`)

## [1.2.2] — 2026-10-06

### Добавлено
- `bee_orm`: `Model::create() -> Result<Self>` — вставляет и возвращает полный экземпляр, включая назначенный базой первичный ключ (`INSERT … RETURNING *` в sqlite / postgres, `LAST_INSERT_ID()` + перечитывание в mysql); поведение `insert()` не изменилось — по-прежнему возвращает число затронутых строк
- `bee_orm`: атрибут `#[bee(crate = "…")]` — задаёт путь к крейту ORM для раскрытия derive (например, `#[bee(crate = "bee_rust::bee_orm")]`, когда зависимость — только метакрейт `bee_rust`); без атрибута раскрытие остаётся побайтово прежним
- конфигурация сборки docs.rs дополнена для восьми крейтов с публичными модулями под feature (`all-features = true`) — документация backend-feature и таблица атрибутов derive ранее не отображались на docs.rs

## [1.2.1] — 2026-10-06

### Добавлено
- `bee_orm`: типизированные поля даты и Decimal за opt-in feature — `chrono` (`NaiveDate` / `NaiveDateTime` / `DateTime<Utc>`) и `rust_decimal` (`Decimal`) отображаются в SQL-типы `Date` / `DateTime` / `DateTimeTz` / `Decimal` на всех трёх бэкендах; `bee_rust` пробрасывает их как `orm-chrono` / `orm-rust_decimal` (не в `full`)
- `bee_orm`: честные границы этих типов — sqlite хранит как TEXT (`typeof` = `text`; объявление DECIMAL дало бы NUMERIC-аффинность и молча превратило `"1.50"` в REAL 1.5), mysql сохраняет микросекунды `datetime(6)` / `timestamp(6)` (TIMESTAMP читается как UTC, DATETIME остаётся naive), а pg `numeric` свыше 29 значащих цифр читается как `NULL`; `NaiveTime` / `DateTime<Local>` / `FixedOffset` и наносекунды вне области и требуют `#[bee(sql_type = "…")]`, а с выключенным feature модель не компилируется (E0277)

### Исправлено
- `bee_orm`: подсказка об отсутствующей m2m-связи теперь пишет ident типа (`#[bee(m2m(Author))]`), а не имя таблицы — совет компилируется и для переименованной таблицы
- CI: в `rust-toolchain` добавлен явный вход `toolchain: stable`; два тестовых файла, ломавших `clippy --all-targets` без feature, получили файловые cfg-гейты (bee_cache / bee_kv), а m2m-doctest `bee_orm` стал независим от бэкенда; сквозной тест CLI `migrate` теперь собирает scratch-крейт онлайн (офлайн проходил лишь на тёплом локальном кэше) и запускается в CI через `BEE_CLI_E2E=1`

## [1.2.0] — 2026-10-06

### Добавлено
- `bee_orm`: ORM теперь работает от начала до конца — типизированные параметры `Value` (Null / Bool / Int / Float / Text / Bytes), `#[derive(Model)]` с `#[bee(table / column / pk / auto / ignore)]`, `insert` / `update` / `delete` у модели и выполнение QuerySet (`all` / `one` / `count` / `exists` / `update` / `delete`)
- `bee_orm`: пулы соединений для всех трёх бэкендов (`pool::{sqlite, postgres, mysql}::Pool`) — `connect(dsn, max_size)`, `get()` → `CheckedConn`, `query` / `execute`, `status()` и транзакции через `begin` / `commit` / `rollback`; соединение, брошенное посреди транзакции, откатывается в sqlite и postgres
- `bee_orm`: новый feature `postgres-tls` (PostgreSQL поверх TLS, встроенные корни Mozilla) и укрепление пулов — таймауты 30 с на ожидание / 10 с на создание и кэш подготовленных выражений в postgres-пуле
- `bee_orm`: жизненный цикл модели — метки времени `#[bee(auto_now_add)]` / `#[bee(auto_now)]`, мягкое удаление `#[bee(soft_delete)]` (delete переключает флаг; `with_deleted()` / `hard_delete()` его обходят), хуки (before/after для insert/update/delete), `Model::insert_many` (пакеты по 999 параметров, без транзакции), а также `QuerySet::filter_in` и агрегаты `sum` / `avg` / `min` / `max`
- `bee_orm`: неразрушающие миграции — `migrate::{create_table, add_missing_columns, sync}` генерируют DDL под диалект (sqlite `AUTOINCREMENT` / postgres `IDENTITY` / mysql `AUTO_INCREMENT`): создают таблицы и добавляют недостающие колонки, никогда не удаляя и не изменяя
- `bee_orm`: связи по внешнему ключу — `#[bee(fk = Target)]` (вместе с `#[bee(sql_type = "…")]`) генерирует DDL внешнего ключа, а `rel::{fk_column_to, belongs_to, children, children_for}` читают связи; соблюдение зависит от бэкенда: postgres и sqlite (bundled-сборка) его обеспечивают, mysql игнорирует inline `REFERENCES` (пробел для round 5+)
- `bee_orm`: связи many-to-many — `#[bee(m2m(Target))]` объявляет связь, `m2m::{attach, detach, related, related_for, related_ids}` читают и пишут её, а `create_table` / `sync` создают таблицу связей (`add_missing_columns` её не трогает)
- `bee_orm`: JSON-колонки — поля `serde_json::Value` отображаются на `TEXT` / `JSONB` / `JSON` в зависимости от бэкенда, с честной семантикой NULL: SQL `NULL` → `None`, сохранённый JSON-документ `null` → `Some(Json::Null)`
- `bee_orm`: внешние ключи на уровне таблицы в MySQL (opt-in) — `MigrateOptions { table_level_fk }` с `sync_with` / `create_table_with` / `add_missing_columns_with`; по умолчанию выключено, а существующие «осиротевшие» строки приводят к ошибке `ADD CONSTRAINT`, а не к тихому пропуску
- `bee_orm`: `Pool::connect_tls_with` для своей `rustls::ClientConfig` плюс реэкспорт `bee_orm::rustls`, чтобы версии всегда совпадали; `connect_tls` по-прежнему использует встроенные корни webpki
- `bee_rust`: четыре пробрасывающих feature — `orm-sqlite` / `orm-postgres` / `orm-postgres-tls` / `orm-mysql` пробрасывают бэкенд `bee_orm` через `bee_rust` (ни один не входит в `full`)
- `bee_cli`: `bee-rust migrate init` создаёт `src/bin/bee_migrate.rs` (существующий файл не перезаписывается), `bee-rust migrate run` запускает его через `cargo run --bin bee_migrate`
- `bee_kv` / `bee_cache`: Redis-бэкенды переживают разрыв соединения — внутренний `ConnectionManager` переподключается по требованию (без фонового потока) с экспоненциальным backoff и джиттером (команда на разрыве падает, следующая ждёт нового соединения)
- `bee_kv` / `bee_cache`: бэкенды memcached (`MemcacheStore` в bee_kv, `MemcacheCache` в bee_cache); `incr` создаёт счётчик до дельты, беззнаковые счётчики упираются в 0, а TTL 0 удаляет ключ

### Изменено
- Миграции и связи bee_orm (включая many-to-many), подкоманда `bee-rust migrate`, Redis- / Memcached-бэкенды и пробрасывающие ORM-feature `bee_rust` больше не помечены в документации как планируемые
- драйверы поиска / графов / временных рядов больше не помечены в документации как планируемые или как trait-stub, а как реализованные (opt-in feature); старые примеры исправлены (несуществующие имена типов `ElasticsearchEngine` / `Neo4jDB`, ошибочная схема `bolt://`)

## [1.1.5] — 2026-09-25

### Добавлено
- Сокращённые README для crates.io ещё на 11 языках: `docs/crates-readme.{ja,ko,ru,de,fr,es,pt,hi,ar,bn,id}.md`. Переключатель языков на странице crates.io теперь ведёт на них, а не на полные README репозитория, — на любом языке читатель получает один и тот же короткий документ для разработчика.

## [1.1.4] — 2026-09-25

### Изменено
- Страница на crates.io (`docs/crates-readme.md`) стала двуязычной: английский сверху, китайский ниже. crates.io отображает только один README на крейт и не умеет переключать язык на странице, поэтому английский теперь виден сразу, а китайский текст остаётся на той же странице.

## [1.1.3] — 2026-09-25

### Добавлено
- На страницу crates.io (`docs/crates-readme.md`) добавлен переключатель на 13 языков со ссылками на README в репозитории

### Исправлено
- `docs/api.*`: в 11 переводах отсутствовала ссылка на китайский оригинал (`api.md`)
- `docs/CHANGELOG.zh.md` и `docs/CONTRIBUTING.zh.md` были единственными файлами в своих наборах без ссылки на себя

## [1.1.2] — 2026-09-24

### Добавлено
- `docs/crates-readme.md`: отдельный README для страниц на crates.io — установка, рабочий пример (взят из `examples/hello`, покрыт его E2E-тестами), таблица feature-флагов и список подкрейтов
- `scripts/publish.sh`: публикует крейты воркспейса по одному, пропускает уже загруженные и при ограничении частоты ждёт время повторной попытки, возвращённое crates.io

### Исправлено
- Набор тестов не компилировался (`cargo test --workspace` падал на main): в интеграционном тесте `bee_router` у `Submit` отсутствовал `Serialize` (он возвращается как `Json`-ответ), у двух хелперов отсутствовал `Router::build()`, в восьми вызовах `status_line` отсутствовал `&`
- Тесты примера `hello` ссылались на неверное имя `CARGO_BIN_EXE` — цель-бинарник сохраняет дефис (`CARGO_BIN_EXE_hello-bee`)
- Тест автоэкранирования шаблонов в `hello` проверял `&#39;`, тогда как tera выводит `&#x27;`; само экранирование было корректным
- Линты Clippy `manual_split_once` и `manual_range_contains` в `bee_cli`; неиспользуемый импорт в интеграционном тесте `bee_router`

### Изменено
- Все крейты теперь содержат метаданные `readme` и `repository` — ранее ни одна страница на crates.io не отображала README, а у шести крейтов вообще не было `repository`
- `examples/hello` помечен `publish = false`: остаётся в воркспейсе как основа E2E-тестов, но больше не публикуется на crates.io

## [1.0.6] — 2026-08-07

### Добавлено
- Реальные реализации `bee_cli`: `new` (скаффолдинг проекта), `generate controller/model`, `run` с горячей перезагрузкой `--watch`, `pack` (сборка release + копирование в `dist/`)
- Модульные тесты CLI для скаффолдинга и генерации кода (7 новых тестов)

### Исправлено
- `bee_rust::init()` теперь за флагом `logs` — сборки с сокращёнными features (например, `--no-default-features --features kv`) снова компилируются
- Линт Clippy `unnecessary_map_or` в `bee_kv::InMemoryKvStore::exists`
- Из `rustfmt.toml` убраны опции только для nightly, которые молча игнорировались на stable; воркспейс теперь проходит `cargo fmt --all --check`
- У бинарника `bee_cli` выставлен `doc = false`, чтобы устранить коллизию имён файлов вывода rustdoc с `bee_rust`
- Порт примера `hello` теперь настраивается через переменную окружения `PORT`

### Изменено
- `bee-rust migrate` сообщает «не реализовано» и завершается с ненулевым кодом (в планах)
- README / README.en обновлены: описано фактическое поведение CLI

## [1.0.4] — 2026-07-29

### Добавлено
- Фильтр обнаружения атак через `security-rust` (27 детекторов)
- `SecurityFilter` с покрытием XSS, SQL-инъекций, инъекций команд, обхода пути
- Флаг `security` в `bee_rust` и `bee_router`

### Изменено
- README обновлён: добавлена документация по feature `security`
- README обновлён: добавлен раздел поддержки проекта (WeChat Pay / Alipay)

### Исправлено
- Синтаксис «сырых» идентификаторов Tera в `bee_template` для Rust 2024 edition

## [1.0.3] — 2026-07-29

### Добавлено
- Начальная структура воркспейса из 13 crate
- MVC-маршрутизация с trait `Controller` и `Router`
- ORM с билдером `QuerySet` и производным макросом `Model`
- Trait-абстракция KV/кэша с бэкендами Redis и Memory
- Управление сессиями с бэкендами Memory/Redis
- Управление конфигурацией с поддержкой INI/YAML/ENV и горячей перезагрузкой
- Рендеринг шаблонов через Tera
- Логирование с интеграцией tracing
- Скаффолдинг и генерация кода в CLI
- Trait-stub движков поиска, графов и временных рядов (драйверы в планах)

[1.0.4]: https://github.com/erikwang2013/bee-rust/compare/v1.0.3...v1.0.4
[1.0.3]: https://github.com/erikwang2013/bee-rust/releases/tag/v1.0.3
