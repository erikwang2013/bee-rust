# Changelog

[简体中文](CHANGELOG.zh.md) · [English](CHANGELOG.md) · [한국어](CHANGELOG.ko.md) · [Русский](CHANGELOG.ru.md) · [Deutsch](CHANGELOG.de.md) · [Français](CHANGELOG.fr.md) · [Español](CHANGELOG.es.md) · [Português](CHANGELOG.pt.md) · [हिन्दी](CHANGELOG.hi.md) · [العربية](CHANGELOG.ar.md) · [বাংলা](CHANGELOG.bn.md) · [Bahasa Indonesia](CHANGELOG.id.md) · [日本語](CHANGELOG.ja.md)

> Versionierung: Solange das Projekt 1.x ist, können Minor-Releases API-brechende Änderungen enthalten; pinnen Sie eine exakte Version, wenn Sie `OrmError` erschöpfend matchen. Siehe 1.3.0 und 1.6.0.

## [1.8.1] — 2026-12-28

### Behoben
- `bee_cache`: `ProtectedCache` serialisiert jetzt Cache-Schreibvorgänge und `invalidate(key)` pro Key; eine Invalidierung beendet ein laufendes Singleflight und sorgt dafür, dass danach eintreffende Aufrufer einen frischen Ladevorgang starten, sodass eine konkurrierende Speicherung keine veralteten Daten zurückschreiben kann und unabhängige Keys nicht mehr unterdrückt werden.
- `bee_router`: Die Idempotenz-Middleware cached keine Antworten mit `Cache-Control: no-store` / `private` / `no-cache` mehr, nimmt `Accept` und `Content-Type` in den abgegrenzten Cache-Key auf, entfernt `Age` aus gespeicherten Antworten und lehnt gecachte Einträge mit `Set-Cookie` oder `Vary` ab.

## [1.8.0] — 2026-12-28

### Neu hinzugefügt
- `bee_cache`: `ProtectedCache` umschließt `Cache` mit cache-aside `get_or_load(key, ttl, loader)` — Singleflight pro Key innerhalb des Prozesses fasst parallele Ladevorgänge zusammen (Cache-Breakdown), fehlende Werte werden unter einer Negativ-Markierung mit konfigurierbarem `negative_ttl` zwischengespeichert (Standard 30s, Penetration), und gespeicherte TTLs werden per `ttl_jitter` verjittert (Standard ±10 %, Avalanche); `invalidate(key)` löscht beide Eintragsarten und nutzt eine Epoch-Prüfung, damit parallel laufende Ladevorgänge keine veralteten Werte speichern. Einträge nutzen die reservierten Key-Namespaces `bee:protect:val:` / `bee:protect:neg:`; Fehler des Cache-Backends degradieren zum Loader.
- `bee_orm`: `CheckedConn` implementiert `Db` für SQLite, PostgreSQL und MySQL, sodass `Model`- / `QuerySet`-Operationen (inklusive `create()`-Read-back) innerhalb der `begin()`-Transaktion auf derselben ausgecheckten Verbindung laufen. Nicht committete Transaktionen werden beim Droppen von `CheckedConn` weiterhin zurückgerollt: SQLite synchron, PostgreSQL und MySQL durch ein best-effort `ROLLBACK` auf der aktuellen Tokio-Runtime (MySQL fällt ohne Runtime auf das Check-out-Reset des Pools zurück).
- `bee_router`: Opt-in-Idempotenz-/Replay-Middleware — `Router::idempotency(IdempotencyConfig::new(cache))` behandelt `Idempotency-Key` bei Nicht-GET/HEAD-Anfragen. Der opake Cache-Key umfasst Methode, Pfad/Query, Host, Authorization, Cookie, Key und Request-Body; abgeschlossene `2xx`-Antworten bis `max_body` (Standard 1 MiB) werden für `ttl` (Standard 24h; Antworten mit `Set-Cookie` oder `Vary` werden nicht gecacht) gespeichert und bei Wiederholung mit `X-Bee-Idempotency: replayed` erneut ausgeliefert. Ungültige Keys liefern 400, zu große Request-Bodies (Standard 2 MiB) liefern 413, parallele Duplikate im Prozess liefern 409 `in-progress`; Cache-Operationen sind durch `cache_timeout` (Standard 2s) begrenzt.

### Geändert
- `bee_orm`: MySQL `CheckedConn` hält die Verbindung hinter einem internen Async-Mutex und serialisiert Multi-Statement-Insert-Read-back und Transaktionssteuerung unter einer Sperre; SQLite `CheckedConn` nutzt einen internen Mutex, um `Db` implementieren zu können; die PostgreSQL-Konvertierungshelfer wurden nach `pool/postgres/convert.rs` verschoben (keine API-Änderung).

### Einschränkungen
- `ProtectedCache`-Singleflight und der In-Flight-Duplikatschutz der Idempotenz gelten nur pro Prozess; mehrere Instanzen können denselben Loader/dieselbe Anfrage weiterhin parallel ausführen, sofern nicht über `RedisLock` oder Sticky Routing koordiniert. `ProtectedCache::invalidate` bietet keine prozessübergreifende Cache-Versionsordnung.
- Die Idempotenz speichert nur `2xx`-Antworten, nie Antworten mit `Set-Cookie` oder `Vary`; Hop-by-Hop-Header, `Content-Length` und `Date` werden entfernt und beim Replay neu aufgebaut. Nur der Header `Idempotency-Key` wird berücksichtigt.
- SQLite `CheckedConn`-Aufrufe über `Db` bleiben synchron und können die Async-Task blockieren; das Drop-Rollback von MySQL benötigt eine laufende Tokio-Runtime (sonst rollt das nächste Check-out-Reset des Pools die Transaktion zurück).

## [1.7.1] — 2026-12-28

### Sicherheit
- Abhängigkeits-Refresh schließt die von `cargo audit` gemeldeten Probleme: `serde_json` 1.0.157, `url` 2.5.9 (`form_urlencoded` 1.2.3), `quinn-proto` 0.11.19, `quinn-udp` 0.5.16 sowie `rusqlite` 0.43 / `r2d2_sqlite` 0.38 / `libsqlite3-sys` 0.40 (gebündeltes SQLite).

### Geändert
- `bee_orm`: SQLite `CheckedConn::query` passt sich an die Iterator-Rückgabe von `column_names()` in rusqlite 0.43 an.
- `bee_cache`: Der `MemoryCache`-Sweep-Trigger nutzt `is_multiple_of` (clippy).

## [1.7.0] — 2026-12-27

### Neu hinzugefügt
- `bee_router`: Die MVC-Pipeline lässt sich jetzt am Router mounten — `Router::context(ContextConfig::new(cache, templates))` plus `ns.controller(path, ctrl)` führt Session-Wiederherstellung, Filter, `prepare` / `handle` / `finish` sowie Session-Speichern / `Set-Cookie` für jede HTTP-Methode aus. `ContextConfig` trägt TTL, Filter und `CookieOptions` (`Secure` / `SameSite` / `Path`).
- `bee_orm`: `#[bee(index)]` und `#[bee(unique)]` erzeugen `IndexDef`-Metadaten über `Model::indexes()`; `migrate` legt `{table}_{column}_idx` / `_uniq`-Indizes an (SQLite/Postgres `IF NOT EXISTS`, MySQL über `information_schema.statistics`).
- `bee_config`: INI-Laden überschreibt mit einem Runmode-Abschnitt — `BEE_RUNMODE` (oder `runmode` in `[default]`) wählt `[dev]` / `[prod]`; `#[config(crate = "…")]` löst den Derive über einen Re-Export auf; generierter Code nutzt ein re-exportiertes `serde_json`.
- `bee_search`: `SearchEngine::search_scroll` und `SearchResult::scroll_id` für Elasticsearch/OpenSearch-Scroll-Cursor; `InfluxDB::with_token`, `Neo4j::with_basic_auth`, `ArangoDB::with_basic_auth` für authentifizierte Server.
- `bee_rust`: Feature-Durchreichungen für alle Speicher-Backends (`kv-*`, `cache-*`, `search-*`, `graph-*`, `tsdb-*`); `full` enthält jetzt die Crates `search`, `graph` und `tsdb`.

### Sicherheit
- `bee_session`: Session-Cache-Keys sind mit `bee:sess:{id}` namespaced; `bee_router`: `is_safe_redirect_url` lehnt Backslashes ab und schließt die `/\evil.com`-Open-Redirect-Lücke.
- `bee_orm`: `order_by` validiert `column [ASC|DESC]`, `filter_contains` escaped `%`/`_`/`!` (`ESCAPE '!'`), Postgres meldet nicht unterstützte Typen/Dekodierfehler als `QueryError` statt `NULL`; ClickHouse escaped Bezeichner mit Backticks.

### Geändert
- Abgelaufene Session-Cookies speichern keine leere Session mehr; `MemoryCache` räumt abgelaufene Einträge alle 256 Schreibvorgänge auf; SQLite-Dateipools setzen `busy_timeout=5s` + WAL; `QuerySet` bindet `LIMIT`/`OFFSET` als Parameter; QuestDB `write_batch` lehnt gemischte Schemata ab; der Latency-Response-Cache-Key ist 128 Bit; `bee_cli run --watch` beendet die gesamte Prozessgruppe; gemeinsame Redis/Memcache-Verbindungslogik liegt in `bee_cache::shared` (`bee_kv` nutzt sie mit).

### Einschränkungen
- `SearchResult` hat ein neues Feld `scroll_id`; Postgres-Arrays/`uuid` & Co. liefern jetzt Lesefehler; `full` enthält die search/graph/tsdb-Crates, Treiber bleiben opt-in; Config unterstützt nur INI (kein YAML/ENV/toml).

## [1.6.2] — 2026-11-04

### Sicherheit
- `examples/shortlink`: Die eingecheckte Lockdatei löst jetzt `rustls` 0.23.46, `rustls-webpki` 0.103.16, `webpki-roots` 1.0.11 und `tokio` 1.54.1 auf und schließt 6 RUSTSEC-Schwachstellen sowie 1 Unsound-Warnung; `cargo audit` meldet 0 Schwachstellen.

### Geändert
- `bee_config`: `serde_json` wurde von den Abhängigkeiten zu den Dev-Abhängigkeiten verschoben — es wird nur von den Tests genutzt und ist nicht mehr Teil des veröffentlichten Abhängigkeitsgraphen.
- Website: Die Font-Stacks verwenden nur noch freie/Open-Source-Schriften (Noto, JetBrains Mono, DejaVu und ähnliche); die proprietären Fallbacks PingFang, Hiragino, Microsoft YaHei, SFMono, Consolas und Georgia wurden entfernt.

### Entfernt
- Ungenutzte `docs/coin/`-Spendenbilder und das RuFlo-`install.sql`-Schema; weder Code noch Dokumentation oder CI referenzieren sie.

### Website
- Clientseitige zweisprachige Suche mit `Ctrl/Cmd+K` auf Startseite und Changelog.

## [1.6.1] — 2026-10-26

### Sicherheit
- Die Abhängigkeitsaktualisierung schließt 7 RUSTSEC-Schwachstellen und 6 Audit-Warnungen. `rustls` 0.23.46, `rustls-webpki` 0.103.16, `webpki-roots` 1.0.11, `ctutils` 0.4.4, `tokio` 1.54.1, `lru` 0.18.5 und `yoke` / `yoke-derive` 0.8.4 ersetzen die betroffenen Versionen; `mysql_async` 0.37.1 und `redis` 1.6 / `deadpool-redis` 0.23.1 entfernen die nicht mehr gepflegten Ketten `rustls-pemfile`, `proc-macro-error2` und altes `lru`. `cargo audit` meldet jetzt 0 Schwachstellen und 0 Warnungen.

### Geändert
- `bee_kv` / `bee_cache`: Die erste Sentinel-URL liefert jetzt auch ACL-Anmeldedaten, Datenbank, Protokoll und TLS der Master-Verbindung über `SentinelNodeConnectionInfo`; ein ACL-geschützter oder rein TLS-basierter Master funktioniert, wenn seine Sentinel-URL dieselben Einstellungen trägt. Gepoolte Verbindungen werden weiterhin nur per PING recycelt, nicht auf ihre Rolle geprüft.
- Das MySQL-Treiber-Upgrade auf `mysql_async` 0.37 lässt das beobachtbare Verhalten unverändert und wurde gegen MySQL 5.7.44 / 8.0.46 / 8.4.11 / 9.7.4 und MariaDB 10.11.19 verifiziert.

## [1.6.0] — 2026-10-25

### Neu hinzugefügt
- `bee_orm`: Sharding-Ergonomie — `#[bee(shard_key)]` markiert das Routing-Feld (höchstens eines; abgelehnt auf `ignore`-Feldern und datenbankseitig zugewiesenen `auto` / `auto_now_add` / `auto_now`-Feldern, da das Routing vor dem Insert erfolgt), `Model::shard_key()` legt es offen (`None` / `NULL` ist nicht routbar), und `ShardedPools::for_model` routet eine Instanz, ohne den Schlüssel zu wiederholen. `ShardedPools::all_shards()` iteriert über die konfigurierten Pools, und `sync_all_parallel` migriert jeden Pool × Tabellen-Shard gleichzeitig (bereits angewendetes DDL wird nicht zurückgerollt).
- `bee_orm`: `OrmError::ShardError` trennt Sharding-Missbrauch von Abfragefehlern; `OrmError` ist jetzt `#[non_exhaustive]` — externe Matches brauchen einen Wildcard-Arm.
- `bee_orm`: backendübergreifender `PoolStatus` mit `pool_status()` auf den sqlite-, postgres- und mysql-Pools (`size` / `available` sind auf mysql `None`, das keine Statistiken bereitstellt), plus `TimedDb` für Slow-Query-Callbacks. Criterion-Benchmarks decken Router-Hashing und QuerySet-SQL-Rendering ab.
- `bee_kv` / `bee_cache`: `RedisLock::acquire(key, ttl, wait)` wiederholt den Lock-Versuch höchstens alle 50ms, bis die begrenzte Wartezeit abläuft; `RedisPoolStatus` / `pool_status()` liefern einen crate-eigenen Pool-Schnappschuss; das Feature `redis-tls` ermöglicht `rediss://`-Verbindungen und ACL-Anmeldedaten wandern in der URL.
- `bee_kv` / `bee_cache`: Sentinel-Stores/Caches (`RedisSentinelStore`, `RedisSentinelCache`) und Cluster-Stores/Caches (`RedisClusterStore`, `RedisClusterCache`) hinter den Features `redis-sentinel` / `redis-cluster`; Cluster-`mget` / `mset` laufen als Single-Key-Befehle, um `CROSSSLOT` zu vermeiden.
- `examples/sharding` und `examples/redis-lock`; CI kompiliert beide Beispiele und die Benchmarks, pinnt MySQL 9.7.4 und behält den MariaDB-Job.
- `bee_router`: opt-in Latenzbudget für GET/HEAD mit Stale-Cache-Fallback — `Router::latency(LatencyConfig::new(cache))` nutzt standardmäßig 6 ms gesamt (4 ms Handler + 2 ms Reserve), cached öffentliche GET-200-Antworten bis 64 KiB und spielt sie bei Timeout erneut aus (`X-Bee-Cache: stale`, `Age`) oder liefert 504. Zeitüberschreitende GETs laufen in einer begrenzten Hintergrundaufgabe weiter, um den Cache zu wärmen, und `LatencyStats` stellt Zähler sowie ungefähre P50/P99 bereit. Schreibmethoden behalten das 30 s/408-Verhalten.

### Geändert
- `OrmError` ist `#[non_exhaustive]`, und Sharding-Fehler melden jetzt `ShardError` statt `QueryError`; nachgelagerte Matches brauchen einen Wildcard-Arm.

### Einschränkungen
- Sentinel: gepoolte Master-Verbindungen werden per `PING` recycelt, nicht auf ihre Rolle geprüft, sodass nach einem Failover ein degradierter Master, der erreichbar bleibt, veraltete Verbindungen bedienen kann. Über `Config::from_urls` von `deadpool-redis` 0.18 bekommt die Master-Verbindung außerdem keine ACL-Anmeldedaten und kein TLS (Anmeldedaten/TLS der Sentinel-URLs gelten nur für die Sentinels); ein ACL-geschützter oder rein TLS-basierter Master muss direkt verbunden werden.
- Cluster: Befehle werden nicht durch `RedisOptions::response_timeout` begrenzt — `deadpool-redis` 0.18 bietet keinen Setter; Checkout, Create und Recycle behalten ihre Grenzen von 30s / 5s / 5s.
- Latenzbudget: nur GET/HEAD. Die Frist begrenzt die Antwort, nicht die serverseitige Arbeit — blockierende SQLite-Abfragen lassen sich nicht abbrechen, und Postgres/MySQL/Redis-Befehle laufen weiter. Gecachte Antworten sind nur öffentlich und können bis zur TTL veraltet sein; Schreibvorgänge invalidieren den Cache nie; nur exakt große Bodies ≤64 KiB werden gecacht; `MemoryCache` ist unbegrenzt. Long-Poll-/Streaming-GET-Routen sollten einen Router ohne `latency` verwenden.

## [1.5.0] — 2026-10-25

### Neu hinzugefügt
- `bee_orm`: Unterstützung für MySQL 5.7 und MariaDB 10.11+ — die CI-Matrix deckt jetzt 5.7 / 8.0 / 8.4 / 9.x plus einen MariaDB-Job ab; Integrationstests berücksichtigen den Vendor (MariaDB meldet JSON als LONGTEXT und erzwingt spaltenweises `REFERENCES`; MySQL 5.7/8.x parsen und ignorieren es).
- `bee_orm`: `Model::create` nutzt unter MySQL jetzt die `columns()`-Metadaten des Modells, um die `information_schema`-Sonde pro Insert zu überspringen; handgeschriebene Modelle ohne Metadaten behalten die alte Sonde. Der Hinweis ist maßgeblich — Schema-/Modell-Drift wird nicht unterstützt.
- `bee_orm::shard`: `ShardedPools::{pools, pool, len, is_empty}` legen die konfigurierten Shards für den Betrieb offen; `ShardHandle` reicht den Auto-Increment-Hinweis weiter.
- `bee_kv` / `bee_cache`: `status()`-Pool-Metriken; öffentliche `RedisOptions` (`max_size`, `response_timeout`) mit `with_options`; `RedisLock::try_lock_with_watchdog` verlängert die TTL bis Release/Drop (Watchdog-TTL mindestens 30ms).
- Intern: ein CI-Gate für Dokumentationskonsistenz (`scripts/check-docs.sh`), ein Social-Preview-Render-Skript und die aus `tests/mod.rs` ausgelagerten gemeinsamen Test-Fixtures.

## [1.4.0] — 2026-10-25

### Neu hinzugefügt
- `bee_orm`: MySQL 8.0 / 8.4 / 9.x-Kompatibilität, durch eine CI-Matrix verifiziert. MySQL 9 erzwingt spaltenweises `REFERENCES` (8.0/8.4 parsen und ignorieren es); referenzierte Tabellen zuerst anlegen.
- `bee_orm`: `shard::{ShardedPools, HashRouter, ShardRouter}` — schlüsselpflichtiges Hash-Sharding für Datenbanken und Tabellen; keine Abfragen oder Transaktionen über mehrere Shards.
- `bee_kv` / `bee_cache`: echter Redis-Verbindungspool (`deadpool-redis`) und `bee_kv::RedisLock` (`SET NX PX` + Lua-Freigabe).

## [1.3.0] — 2026-10-13

### Behoben
- `bee_tsdb` / `bee_graph`: eine einzelne Backend-Feature allein ließ sich nicht kompilieren — der gemeinsame `http_client`-Helfer lag in den feature-gated Modulen `influxdb` / `neo4j`, sodass ein Build nur mit `iotdb` / `questdb` / `arangodb` / `nebulagraph` an einem unresolved import scheiterte; er liegt jetzt im jeweiligen `crate::http` der Crate (gegated über genau die Backends, die ihn nutzen), und jede Einzel-Backend-Feature kompiliert für sich — die Feature-Matrix wurde Punkt für Punkt erneut durchlaufen
- `bee_router`: die optionale `security`-Feature wechselt auf **security-rust 4.0.0** — `Scanner` / `DetectionResult` / `AttackCategory` / `Severity` behalten die 1.x-Form, am bee_router-Quellcode war nichts zu ändern; die Fähigkeiten wachsen: 32 eingebaute Detektoren (neu: `format_string`, `log4shell`, HPP, `formula_injection`, reDoS), Detektoren nun in stark/schwach gestuft (schwache Signale fest auf `Severity::Low`), neu `Scanner::assess`. Der Filter blockt weiterhin bei jedem Treffer, daher werden **nun auch schwache Signale (z. B. ein wiederholter Query-Parameter) blockiert** — einen Injektionspunkt für einen eigenen Scanner gibt es nicht mehr; wer sie durchlassen will, baut einen eigenen `Filter` um `SecurityFilter::scanner()`. Im Abhängigkeitsgraph steht statt „1.x neben 4.x“ nur noch ein security-rust 4.0.0; die Doku wurde angeglichen
- Duplikate zusammengeführt: `bee_tsdb` / `bee_graph` / `bee_search` halten je nur noch eine Kopie der Verbindungs- und Fehlerabbildungs-Helfer (Backend-Name kommt jetzt vom Aufrufer, Fehlertexte unverändert; `aggregation_fn` zog in die lib von `bee_tsdb`), `backtick` / `esc` aus `bee_graph` liegen in dessen `http`-Modul, `bee_orm` extrahiert `dedup_pk_values` / `index_rows_by` und die Fremdschlüssel-Klausel in `migrate`, `bee_session::refresh` nutzt `load` wieder, und `watch_path` in `bee_config` absorbierte den verbliebenen `wait_for_change`-Aufrufpfad; `bee_search`-Fehlermeldungen tragen wieder den Backend-Namen, der Test-Stub von `bee_kv` ist nun privat für seine Tests
- öffentliche API entfernt (daher die Minor-Version): `Context::set_params` / `param`, `SecurityFilter::with_scanner`, `Traversal::edge_labels` → `edge_label: Option<String>` (alle drei Backends nahmen ohnehin nur das erste Label — Verhalten unverändert), `GraphError::EdgeNotFound`, `ConfigError::ParseError` / `TypeMismatch`, `bee_config::watch_path_timeout` und `bee_logs::Logger::async_` (ein Schalter, den `init()` nie gelesen hat) — alle ohne Aufrufer
- tote Abhängigkeiten entfernt: `bee_router` (`tracing` / `http` / `bee_config` / `bee_logs`), `bee_session` (`async-trait`), `bee_config_macro` (`proc-macro2`) sowie die doppelten `dev`-`serde`-Einträge in `bee_tsdb` / `bee_graph` / `bee_search`

## [1.2.3] — 2026-10-06

### Behoben
- `bee_cli`: das Scaffold erzeugt keine nicht kompilierbaren Projekte mehr — die `new`-Vorlage nannte ein Paket, das sich nicht auflösen lässt (`bee-rust`; veröffentlicht als `bee_rust`), und der Controller-Vorlage fehlte `#[async_trait]`, außerdem nutzte sie den privaten `RouterError`-Wurzelpfad; ein neuer `BEE_CLI_E2E`-gated Test scaffoldet ein Projekt und `cargo check`t es Ende-zu-Ende
- Doku: das api-Controller-Beispiel liegt jetzt in kompilierbarer Form vor (eigene `async-trait`-Abhängigkeit, `bee_rust::bee_router::context::RouterError`); dokumentiert sind außerdem die Schreibweise `#[bee(crate = "bee_rust::bee_orm")]` für reine `bee_rust`-Projekte, die `{name}`-Routensyntax mit der `ns`-Leerpräfix-Regel und die `create()`-Verwendung; im bengalischen api-Dokument wurde ein koreanisches Fragment entfernt
- `examples/shortlink`: interne Fehlerdetails gehen ins Log statt in den Response-Body, die URL-Validierung lehnt leere Host-Teile und Steuerzeichen ab, und `create_link` / `add_tag` nutzen jetzt `Model::create()` (der `Click`-Insert im 302-Hot-Path bleibt `insert()`)

## [1.2.2] — 2026-10-06

### Neu hinzugefügt
- `bee_orm`: `Model::create() -> Result<Self>` — fügt ein und liefert die vollständige Instanz zurück, inklusive des von der Datenbank vergebenen Primärschlüssels (`INSERT … RETURNING *` bei sqlite / postgres, `LAST_INSERT_ID()` + Rücklesen bei mysql); `insert()` bleibt unverändert und liefert weiterhin die betroffenen Zeilen
- `bee_orm`: das Attribut `#[bee(crate = "…")]` — zeigt dem Derive den Pfad zum ORM-Crate (z. B. `#[bee(crate = "bee_rust::bee_orm")]`, wenn nur das Metacrate `bee_rust` eine Abhängigkeit ist); ohne Angabe bleibt die Expansion byte-identisch
- docs.rs-Build-Konfiguration für die acht Crates mit feature-gesteuerten öffentlichen Modulen vervollständigt (`all-features = true`) — Backend-Feature-Doku und die Derive-Attributtabelle waren auf docs.rs bisher unsichtbar

## [1.2.1] — 2026-10-06

### Neu hinzugefügt
- `bee_orm`: typisierte Datums-/Decimal-Felder hinter Opt-in-Features — `chrono` (`NaiveDate` / `NaiveDateTime` / `DateTime<Utc>`) und `rust_decimal` (`Decimal`) bilden auf die SQL-Typen `Date` / `DateTime` / `DateTimeTz` / `Decimal` in allen drei Backends ab; `bee_rust` leitet sie als `orm-chrono` / `orm-rust_decimal` weiter (nicht in `full`)
- `bee_orm`: ehrliche Grenzen dieser Typen — sqlite speichert als TEXT (`typeof` = `text`; eine DECIMAL-Deklaration bekäme NUMERIC-Affinität und machte `"1.50"` still zu REAL 1.5), mysql behält Mikrosekunden in `datetime(6)` / `timestamp(6)` (TIMESTAMP liest als UTC, DATETIME bleibt naiv), und ein pg `numeric` über 29 signifikante Stellen liest als `NULL`; `NaiveTime` / `DateTime<Local>` / `FixedOffset` / Nanosekunden sind außerhalb des Umfangs und brauchen `#[bee(sql_type = "…")]`, und ohne Feature kompiliert das Modell nicht (E0277)

### Behoben
- `bee_orm`: der m2m-Hinweis bei fehlender Beziehung nennt jetzt den Typ-Ident (`#[bee(m2m(Author))]`) statt des Tabellennamens — der Vorschlag kompiliert auch bei umbenannter Tabelle
- CI: `rust-toolchain` erhielt den expliziten `toolchain: stable`-Input; die zwei Testdateien, die ohne Features `clippy --all-targets` brachen, bekamen Datei-Cfg-Gates (bee_cache / bee_kv) und der `bee_orm`-m2m-Doctest wurde backend-agnostisch; der CLI-`migrate`-End-to-End-Test baut sein Scratch-Crate jetzt online (offline klappte nur mit warmem lokalem Cache) und läuft in CI über `BEE_CLI_E2E=1`

## [1.2.0] — 2026-10-06

### Neu hinzugefügt
- `bee_orm`: Das ORM läuft jetzt durchgängig — typisierte `Value`-Parameter (Null / Bool / Int / Float / Text / Bytes), `#[derive(Model)]` mit `#[bee(table / column / pk / auto / ignore)]`, `insert` / `update` / `delete` am Modell und `QuerySet`-Ausführung (`all` / `one` / `count` / `exists` / `update` / `delete`)
- `bee_orm`: Verbindungspools für alle drei Backends (`pool::{sqlite, postgres, mysql}::Pool`) — `connect(dsn, max_size)`, `get()` → `CheckedConn`, `query` / `execute`, `status()` und Transaktionen über `begin` / `commit` / `rollback`; eine mitten in der Transaktion verworfene Verbindung wird bei sqlite und postgres zurückgerollt
- `bee_orm`: neues Feature `postgres-tls` (PostgreSQL über TLS, gebündelte Mozilla-Roots) und gehärtete Pools — 30 s Warte- / 10 s Aufbau-Timeout sowie ein Prepared-Statement-Cache im postgres-Pool
- `bee_orm`: Modell-Lebenszyklus — Zeitstempel über `#[bee(auto_now_add)]` / `#[bee(auto_now)]`, Soft-Delete über `#[bee(soft_delete)]` (delete setzt die Markierung; `with_deleted()` / `hard_delete()` umgehen sie), Lifecycle-Hooks (before/after für insert/update/delete), `Model::insert_many` (Chunks zu 999 Parametern, nicht transaktional) sowie `QuerySet::filter_in` und Aggregate `sum` / `avg` / `min` / `max`
- `bee_orm`: nicht-destruktive Migrationen — `migrate::{create_table, add_missing_columns, sync}` erzeugen dialektgerechtes DDL (sqlite `AUTOINCREMENT` / postgres `IDENTITY` / mysql `AUTO_INCREMENT`) und legen Tabellen sowie fehlende Spalten an, ohne je zu löschen oder zu ändern
- `bee_orm`: Fremdschlüssel-Beziehungen — `#[bee(fk = Target)]` (mit `#[bee(sql_type = "…")]`) erzeugt FK-DDL, `rel::{fk_column_to, belongs_to, children, children_for}` lesen sie; die Durchsetzung hängt vom Backend ab: postgres und sqlite (bundled-Build) erzwingen die Referenz, mysql ignoriert inline `REFERENCES` (Lücke für round 5+)
- `bee_orm`: Many-to-many-Beziehungen — `#[bee(m2m(Target))]` deklariert die Beziehung, `m2m::{attach, detach, related, related_for, related_ids}` lesen und schreiben sie, und `create_table` / `sync` legen die Join-Tabelle an (`add_missing_columns` rührt sie nie an)
- `bee_orm`: JSON-Spalten — `serde_json::Value`-Felder werden je Backend auf `TEXT` / `JSONB` / `JSON` abgebildet, mit ehrlicher NULL-Semantik: SQL `NULL` → `None`, ein gespeichertes JSON-`null`-Dokument → `Some(Json::Null)`
- `bee_orm`: opt-in Tabellen-Fremdschlüssel für MySQL — `MigrateOptions { table_level_fk }` mit `sync_with` / `create_table_with` / `add_missing_columns_with`; standardmäßig aus, und vorhandene verwaiste Zeilen lassen `ADD CONSTRAINT` scheitern statt still übersprungen zu werden
- `bee_orm`: `Pool::connect_tls_with` für eine eigene `rustls::ClientConfig`, dazu ein `bee_orm::rustls`-Re-Export, damit die Version immer passt; `connect_tls` behält die gebündelten webpki-Roots
- `bee_rust`: vier Weiterleitungs-Features — `orm-sqlite` / `orm-postgres` / `orm-postgres-tls` / `orm-mysql` reichen ein `bee_orm`-Backend über `bee_rust` durch (keines davon in `full`)
- `bee_cli`: `bee-rust migrate init` erzeugt `src/bin/bee_migrate.rs` (überschreibt eine vorhandene Datei nicht), `bee-rust migrate run` führt sie per `cargo run --bin bee_migrate` aus
- `bee_kv` / `bee_cache`: Die Redis-Backends überstehen abgerissene Verbindungen — der zugrunde liegende `ConnectionManager` verbindet bei Bedarf neu (kein Hintergrund-Thread) mit exponentiellem Backoff und Jitter (der Befehl am Bruch schlägt fehl, der nächste wartet auf die frische Verbindung)
- `bee_kv` / `bee_cache`: memcached-Backends (`MemcacheStore` in bee_kv, `MemcacheCache` in bee_cache); `incr` legt den Zähler vor dem Delta an, vorzeichenlose Zähler bleiben bei 0 stehen, TTL 0 löscht den Schlüssel

### Geändert
- bee_orm-Migrationen, -Beziehungen (inklusive many-to-many), der `bee-rust migrate`-Unterbefehl, die Redis- / Memcached-Backends und die ORM-Weiterleitungs-Features von `bee_rust` sind in den Docs nicht mehr als geplant markiert
- die Treiber für Suche / Graph / Zeitreihen sind in den Docs nicht mehr als geplant bzw. Trait-Stub markiert, sondern als implementiert (opt-in-Features); die alten Beispiele wurden korrigiert (nicht existierende Typnamen `ElasticsearchEngine` / `Neo4jDB`, falsches `bolt://`)

## [1.1.5] — 2026-09-25

### Neu hinzugefügt
- Gekürzte crates.io-READMEs für 11 weitere Sprachen: `docs/crates-readme.{ja,ko,ru,de,fr,es,pt,hi,ar,bn,id}.md`. Die Sprachauswahl auf der crates.io-Seite verweist nun auf diese statt auf die vollständigen READMEs des Repositories — jede Sprache erhält dasselbe kurze, entwicklerorientierte Dokument.

## [1.1.4] — 2026-09-25

### Geändert
- Die crates.io-Seite (`docs/crates-readme.md`) ist jetzt zweisprachig: Englisch oben, Chinesisch darunter. crates.io rendert nur ein README pro Crate und bietet keinen Sprachumschalter auf der Seite, daher steht Englisch nun auf dem ersten Bildschirm, während der chinesische Text auf derselben Seite bleibt.

## [1.1.3] — 2026-09-25

### Neu hinzugefügt
- Die crates.io-Seite (`docs/crates-readme.md`) enthält jetzt eine Sprachauswahl für 13 Sprachen mit Links zu den READMEs im Repository

### Behoben
- `docs/api.*`: In 11 Übersetzungen fehlte der Link zum chinesischen Original (`api.md`)
- `docs/CHANGELOG.zh.md` und `docs/CONTRIBUTING.zh.md` waren die einzigen Dateien ihrer Familien ohne Selbstlink

## [1.1.2] — 2026-09-24

### Neu hinzugefügt
- `docs/crates-readme.md`: ein eigenes README für die crates.io-Seiten — Installation, ein lauffähiges Beispiel (aus `examples/hello`, durch dessen E2E-Tests abgedeckt), eine Feature-Flag-Tabelle und eine Übersicht der Sub-Crates
- `scripts/publish.sh`: veröffentlicht die Crates des Workspace einzeln, überspringt bereits hochgeladene und wartet bei Ratenbegrenzung auf die von crates.io zurückgegebene Wiederholungszeit

### Behoben
- Die Testsuite ließ sich nicht kompilieren (`cargo test --workspace` schlug auf main fehl): Im Integrationstest von `bee_router` fehlte `Serialize` bei `Submit` (wird als `Json`-Antwort zurückgegeben), `Router::build()` bei zwei Hilfsfunktionen und `&` bei acht `status_line`-Aufrufen
- Die Tests des `hello`-Beispiels verwiesen auf den falschen `CARGO_BIN_EXE`-Namen — das Binary-Target behält seinen Bindestrich (`CARGO_BIN_EXE_hello-bee`)
- Der Autoescape-Test des `hello`-Templates prüfte auf `&#39;`, während tera `&#x27;` ausgibt; das Escaping-Verhalten selbst war korrekt
- Clippy-Lints `manual_split_once` und `manual_range_contains` in `bee_cli`; ein ungenutzter Import im Integrationstest von `bee_router`

### Geändert
- Alle Crates tragen jetzt `readme`- und `repository`-Metadaten — zuvor rendierte keine crates.io-Seite ein README, und sechs Crates fehlte `repository` vollständig
- `examples/hello` ist mit `publish = false` markiert: bleibt als E2E-Test-Harness im Workspace, wird aber nicht mehr auf crates.io veröffentlicht

## [1.0.6] — 2026-08-07

### Neu hinzugefügt
- `bee_cli` echte Implementierungen: `new` (Projekt-Scaffolding), `generate controller/model`, `run` mit `--watch`-Hot-Reload, `pack` (Release-Build + Kopieren nach `dist/`)
- CLI-Unit-Tests für Scaffolding und Codegenerierung (7 neue Tests)

### Behoben
- `bee_rust::init()` ist jetzt hinter dem `logs`-Feature abgesperrt — reduzierte Feature-Builds (z. B. `--no-default-features --features kv`) kompilieren wieder
- Clippy-Lint `unnecessary_map_or` in `bee_kv::InMemoryKvStore::exists`
- `rustfmt.toml`: nur-Nightly-Optionen entfernt, die auf stable stillschweigend ignoriert wurden; der Workspace besteht jetzt `cargo fmt --all --check`
- `bee_cli`-Binary mit `doc = false`, um die Kollision der rustdoc-Ausgabedatei mit `bee_rust` zu beheben
- Der Port des `hello`-Beispiels ist jetzt über die Umgebungsvariable `PORT` konfigurierbar

### Geändert
- `bee-rust migrate` meldet „nicht implementiert" und endet mit einem Exit-Code ungleich null (geplant)
- README / README.en aktualisiert, um das tatsächliche CLI-Verhalten zu beschreiben

## [1.0.4] — 2026-07-29

### Neu hinzugefügt
- Sicherheitsfilter zur Angriffserkennung über `security-rust` (27 Detektoren)
- `SecurityFilter` mit Abdeckung von XSS, SQL-Injection, Command-Injection und Path-Traversal
- `security`-Feature-Flag in `bee_rust` und `bee_router`

### Geändert
- README um die Dokumentation des Sicherheitsfeatures erweitert
- README um einen Abschnitt zur Zahlungsunterstützung erweitert (WeChat Pay / Alipay)

### Behoben
- Tera-Syntax für rohe Bezeichner in `bee_template` für die Rust-2024-Edition

## [1.0.3] — 2026-07-29

### Neu hinzugefügt
- Initiale Workspace-Struktur mit 13 Crates
- MVC-Routing mit `Controller`-Trait und `Router`
- ORM mit `QuerySet`-Builder und `Model`-Derivierungsmakro
- Trait-Abstraktion für KV/Cache mit Redis- und Memory-Backends
- Session-Verwaltung mit Memory/Redis-Backends
- Konfigurationsverwaltung mit INI/YAML/ENV-Unterstützung und Hot-Reload
- Template-Rendering über Tera
- Logging mit tracing-Integration
- CLI-Scaffolding und Codegenerierung
- Trait-Stubs für Such-, Graph- und Zeitreihen-Engines (Treiber geplant)

[1.0.4]: https://github.com/erikwang2013/bee-rust/compare/v1.0.3...v1.0.4
[1.0.3]: https://github.com/erikwang2013/bee-rust/releases/tag/v1.0.3
