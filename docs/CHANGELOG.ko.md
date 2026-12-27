# 변경 로그 (Changelog)

[简体中文](CHANGELOG.zh.md) · [English](CHANGELOG.md) · [한국어](CHANGELOG.ko.md) · [Русский](CHANGELOG.ru.md) · [Deutsch](CHANGELOG.de.md) · [Français](CHANGELOG.fr.md) · [Español](CHANGELOG.es.md) · [Português](CHANGELOG.pt.md) · [हिन्दी](CHANGELOG.hi.md) · [العربية](CHANGELOG.ar.md) · [বাংলা](CHANGELOG.bn.md) · [Bahasa Indonesia](CHANGELOG.id.md) · [日本語](CHANGELOG.ja.md)

> 버전 관리: 프로젝트가 1.x인 동안 마이너 릴리스에 API 호환성을 깨는 변경이 포함될 수 있습니다. `OrmError`를 완전히 match한다면 정확한 버전을 고정하세요. 1.3.0 및 1.6.0을 참고하세요.

## [1.8.1] — 2026-12-28

### 수정됨
- `bee_cache`: `ProtectedCache`가 캐시 쓰기와 `invalidate(key)`를 키별로 직렬화합니다; 무효화는 진행 중인 singleflight를 퇴역시키고 그 이후 도착한 호출자가 새 로드를 시작하게 하여, 경쟁 중인 쓰기가 오래된 데이터를 되돌려 쓰지 못하게 하고 관련 없는 키가 서로 억제되지 않게 합니다.
- `bee_router`: 멱등성 미들웨어가 `Cache-Control: no-store` / `private` / `no-cache`가 있는 응답을 더 이상 캐시하지 않고, `Accept`와 `Content-Type`을 범위 지정 캐시 키에 포함하며, 저장 응답에서 `Age`를 제거하고, `Set-Cookie` 또는 `Vary`가 포함된 캐시 항목을 거부합니다.

## [1.8.0] — 2026-12-28

### 추가
- `bee_cache`: `ProtectedCache`는 `Cache`를 감싸 cache-aside `get_or_load(key, ttl, loader)`를 제공 — 키별 프로세스 내 singleflight가 동시 로드를 합쳐(cache breakdown 방지), 없는 값은 `negative_ttl`(기본 30s)로 음수 마커를 캐시하고(penetration 방지), 저장 TTL은 `ttl_jitter`(기본 ±10%)로 지터를 적용합니다(avalanche 방지). `invalidate(key)`는 두 종류의 항목을 모두 지우고 epoch 검사로 경쟁 중인 로드가 오래된 값을 저장하지 않게 합니다. 항목은 예약된 키 네임스페이스 `bee:protect:val:` / `bee:protect:neg:`를 사용하며, 캐시 백엔드 오류는 loader로 폴백합니다.
- `bee_orm`: `CheckedConn`이 SQLite, PostgreSQL, MySQL에 대해 `Db`를 구현해 `Model` / `QuerySet` 작업(`create()` 읽기 반환 포함)이 `begin()` 트랜잭션 안에서 같은 체크아웃된 연결로 실행됩니다. `CheckedConn`이 drop될 때 커밋되지 않은 트랜잭션은 여전히 롤백됩니다: SQLite는 동기식, PostgreSQL과 MySQL은 현재 Tokio runtime에서 best-effort `ROLLBACK`을 실행(MySQL은 runtime이 없으면 풀의 체크아웃 reset으로 폴백).
- `bee_router`: opt-in 멱등성/리플레이 미들웨어 — `Router::idempotency(IdempotencyConfig::new(cache))`가 비 GET/HEAD 요청의 `Idempotency-Key`를 처리합니다. 불투명 캐시 키는 메서드, path/query, Host, Authorization, Cookie, 키, 요청 본문을 포함하며, 완료된 `2xx` 응답 중 `max_body`(기본 1 MiB) 이하인 것은 `ttl`(기본 24h; `Set-Cookie` 또는 `Vary`가 있는 응답은 캐시하지 않음) 동안 저장되고 재시도 시 `X-Bee-Idempotency: replayed`와 함께 재생됩니다. 잘못된 키는 400, 초과 요청 본문(기본 2 MiB)은 413, 프로세스 내 동시 중복은 409 `in-progress`를 반환하며, 캐시 작업은 `cache_timeout`(기본 2s)으로 제한됩니다.

### 변경됨
- `bee_orm`: MySQL `CheckedConn`은 내부 async 뮤텍스 뒤에 연결을 유지하고 multi-statement insert 읽기 반환과 트랜잭션 제어를 하나의 락 아래 직렬화합니다; SQLite `CheckedConn`은 `Db` 구현을 위해 내부 뮤텍스를 사용합니다; PostgreSQL 변환 헬퍼는 `pool/postgres/convert.rs`로 이동했습니다(API 변경 없음).

### 제한 사항
- `ProtectedCache`의 singleflight와 멱등성 미들웨어의 in-flight 중복 가드는 프로세스 로컬입니다; 여러 인스턴스는 `RedisLock`이나 sticky routing으로 조정하지 않으면 같은 loader/요청을 여전히 동시에 실행할 수 있습니다. `ProtectedCache::invalidate`는 프로세스 간 캐시 버전 순서를 제공하지 않습니다.
- 멱등성은 `2xx` 응답만 저장하며 `Set-Cookie`나 `Vary`가 있는 응답은 절대 저장하지 않습니다; hop-by-hop 헤더, `Content-Length`, `Date`는 제거되고 재생 시 재구성됩니다. `Idempotency-Key` 헤더만 인식합니다.
- SQLite `CheckedConn`의 `Db` 호출은 동기식으로 남아 async 작업을 블록할 수 있습니다; MySQL의 drop 롤백은 활성 Tokio runtime이 필요합니다(없으면 풀의 다음 체크아웃 reset이 트랜잭션을 롤백).

## [1.7.1] — 2026-12-28

### 보안
- 의존성 갱신으로 `cargo audit`가 지적한 문제를 해결: `serde_json` 1.0.157, `url` 2.5.9(`form_urlencoded` 1.2.3), `quinn-proto` 0.11.19, `quinn-udp` 0.5.16, `rusqlite` 0.43 / `r2d2_sqlite` 0.38 / `libsqlite3-sys` 0.40(번들 SQLite).

### 변경됨
- `bee_orm`: SQLite `CheckedConn::query`가 rusqlite 0.43에서 반복자를 반환하는 `column_names()`에 맞춰 조정됩니다.
- `bee_cache`: `MemoryCache` 정리 트리거가 `is_multiple_of`를 사용합니다(clippy).

## [1.7.0] — 2026-12-27

### 추가
- `bee_router`: MVC 파이프라인을 라우터에 연결 — `Router::context(ContextConfig::new(cache, templates))` + `ns.controller(path, ctrl)`가 모든 HTTP 메서드에서 Session 복원, 필터, `prepare` / `handle` / `finish`, Session 저장 / `Set-Cookie`를 실행. `ContextConfig`는 TTL, 필터, `CookieOptions`(`Secure` / `SameSite` / `Path`)를 가집니다.
- `bee_orm`: `#[bee(index)]` / `#[bee(unique)]`가 `Model::indexes()`의 `IndexDef` 메타데이터를 생성하고 `migrate`가 `{table}_{column}_idx` / `_uniq` 인덱스를 생성(SQLite/Postgres는 `IF NOT EXISTS`, MySQL은 `information_schema.statistics` 확인).
- `bee_config`: INI runmode 섹션 오버레이(`BEE_RUNMODE` 또는 `[default]`의 `runmode`가 `[dev]`/`[prod]` 선택), `#[config(crate = "…")]`, 생성 코드는 재엑스포트된 `serde_json` 사용.
- `bee_search`: `search_scroll`과 `SearchResult::scroll_id`로 Elasticsearch/OpenSearch 스크롤 커서 지원; `InfluxDB::with_token`, `Neo4j::with_basic_auth`, `ArangoDB::with_basic_auth` 추가.
- `bee_rust`: 모든 스토리지 백엔드 feature 전달(`kv-*` / `cache-*` / `search-*` / `graph-*` / `tsdb-*`); `full`에 `search`/`graph`/`tsdb` crate 포함.

### 보안
- `bee_session`: Session 캐시 키를 `bee:sess:{id}`로 네임스페이스화; `bee_router`: `is_safe_redirect_url`이 백슬래시를 거부해 `/\evil.com` 오픈 리다이렉트 차단.
- `bee_orm`: `order_by`의 `column [ASC|DESC]` 검증, `filter_contains` LIKE 이스케이프(`ESCAPE '!'`), Postgres 미지원 타입/디코드 실패는 `QueryError` 반환; ClickHouse 백틱 이스케이프.

### 변경됨
- 만료된 Session Cookie는 빈 Session을 저장하지 않음; `MemoryCache`는 256회 쓰기마다 만료 항목 정리; SQLite 파일 풀은 `busy_timeout=5s` + WAL 설정; `QuerySet`은 실행 SQL에서 `LIMIT`/`OFFSET`을 바인딩; QuestDB `write_batch`는 혼합 스키마 거부; 레이턴시 응답 캐시 키 128비트; `bee_cli run --watch`는 전체 프로세스 그룹 종료; `bee_cache`/`bee_kv` Redis/Memcache 연결 코드를 `bee_cache::shared`로 통합.

### 제한 사항
- `SearchResult`에 `scroll_id` 필드 추가(구조체 리터럴 수정 필요); Postgres 배열·`uuid` 등은 읽기 오류; `full`은 search/graph/tsdb crate 포함하나 드라이버는 feature별 활성화; 설정은 INI만 지원(YAML/ENV/toml 미구현).

## [1.6.2] — 2026-11-04

### 보안
- `examples/shortlink`: 커밋된 lockfile이 이제 `rustls` 0.23.46, `rustls-webpki` 0.103.16, `webpki-roots` 1.0.11, `tokio` 1.54.1을 사용해 6개의 RUSTSEC 취약점과 1개의 unsound 경고를 해결합니다. `cargo audit` 결과 취약점 0건입니다.

### 변경됨
- `bee_config`: `serde_json`을 일반 의존성에서 개발 의존성으로 이동했습니다. 테스트에서만 사용하며 게시되는 의존성 그래프에는 더 이상 포함되지 않습니다.
- 사이트: 폰트 스택이 무료/오픈 소스 폰트(Noto, JetBrains Mono, DejaVu 등)만 사용하도록 변경했습니다. 독점 폰트 PingFang, Hiragino, Microsoft YaHei, SFMono, Consolas, Georgia 폴백은 제거했습니다.

### 제거됨
- 사용하지 않는 `docs/coin/` 후원 이미지와 RuFlo `install.sql` 스키마를 제거했습니다. 코드, 문서, CI 어디에서도 참조하지 않습니다.

### 사이트
- 홈페이지와 변경 로그에 `Ctrl/Cmd+K` 클라이언트 사이드 이중 언어 검색을 추가했습니다.

## [1.6.1] — 2026-10-26

### 보안
- 의존성 갱신으로 RUSTSEC 취약점 7건과 감사 경고 6건이 해소되었습니다. `rustls` 0.23.46, `rustls-webpki` 0.103.16, `webpki-roots` 1.0.11, `ctutils` 0.4.4, `tokio` 1.54.1, `lru` 0.18.5, `yoke` / `yoke-derive` 0.8.4가 영향을 받은 버전을 대체합니다. `mysql_async` 0.37.1과 `redis` 1.6 / `deadpool-redis` 0.23.1은 유지보수되지 않는 `rustls-pemfile`, `proc-macro-error2`, 구버전 `lru` 체인을 제거합니다. `cargo audit`는 이제 취약점 0건, 경고 0건을 보고합니다.

### 변경됨
- `bee_kv` / `bee_cache`: 이제 첫 번째 Sentinel URL이 `SentinelNodeConnectionInfo`를 통해 마스터 연결의 ACL 자격 증명, 데이터베이스, 프로토콜, TLS도 제공합니다. ACL로 보호되거나 TLS 전용인 마스터는 해당 Sentinel URL이 같은 설정을 담고 있으면 동작합니다. 풀링된 연결은 여전히 PING으로만 재활용되며 역할 검사는 하지 않습니다.
- MySQL 드라이버를 `mysql_async` 0.37로 업그레이드해도 관찰 가능한 동작은 변하지 않으며, MySQL 5.7.44 / 8.0.46 / 8.4.11 / 9.7.4와 MariaDB 10.11.19에서 검증했습니다.

## [1.6.0] — 2026-10-25

### 추가됨
- `bee_orm`: 샤딩 사용성 — `#[bee(shard_key)]`가 라우팅 필드를 지정하고(최대 하나; `ignore` 필드와 데이터베이스가 할당하는 `auto` / `auto_now_add` / `auto_now` 필드에서는 거부됨, 라우팅이 insert 전에 일어나기 때문), `Model::shard_key()`가 이를 노출하며(`None` / `NULL`은 라우팅할 수 없음), `ShardedPools::for_model`은 키를 반복하지 않고 인스턴스를 라우팅합니다. `ShardedPools::all_shards()`는 구성된 풀을 순회하고, `sync_all_parallel`은 모든 풀 × 테이블 샤드를 동시에 마이그레이션합니다(이미 적용된 DDL은 롤백되지 않음).
- `bee_orm`: `OrmError::ShardError`가 샤딩 오용과 쿼리 실패를 분리합니다. `OrmError`는 이제 `#[non_exhaustive]`이므로 외부 match에는 와일드카드 암이 필요합니다.
- `bee_orm`: 백엔드 공통 `PoolStatus`와 sqlite, postgres, mysql 풀의 `pool_status()`(mysql에서는 통계를 노출하지 않아 `size` / `available`이 `None`), 그리고 슬로우 쿼리 콜백용 `TimedDb`. Criterion 벤치마크가 라우터 해싱과 QuerySet SQL 렌더링을 다룹니다.
- `bee_kv` / `bee_cache`: `RedisLock::acquire(key, ttl, wait)`는 제한된 대기가 만료될 때까지 최대 50ms 간격으로 락을 재시도합니다. `RedisPoolStatus` / `pool_status()`는 크레이트 소유의 풀 스냅샷을 제공합니다. `redis-tls` feature가 `rediss://` 연결을 활성화하고 ACL 자격 증명은 URL로 전달됩니다.
- `bee_kv` / `bee_cache`: `redis-sentinel` / `redis-cluster` feature 뒤의 Sentinel 스토어/캐시(`RedisSentinelStore`, `RedisSentinelCache`)와 Cluster 스토어/캐시(`RedisClusterStore`, `RedisClusterCache`). 클러스터 `mget` / `mset`은 `CROSSSLOT`을 피하기 위해 단일 키 명령으로 실행됩니다.
- `examples/sharding` 및 `examples/redis-lock`; CI는 두 예제와 벤치마크를 컴파일하고, MySQL 9.7.4를 고정하며, MariaDB job을 유지합니다.
- `bee_router`: stale 캐시 폴백을 갖춘 opt-in GET/HEAD 지연 예산 — `Router::latency(LatencyConfig::new(cache))`는 기본적으로 총 6 ms(핸들러 4 ms + 예비 2 ms)를 사용하고, 공개 GET 200 응답을 최대 64 KiB까지 캐시하며, 타임아웃 시 이를 재생하거나(`X-Bee-Cache: stale`, `Age`) 504를 반환합니다. 타임아웃된 GET은 캐시를 데우기 위해 제한된 백그라운드 작업에서 계속되고, `LatencyStats`는 카운터와 대략적인 P50/P99를 노출합니다. 쓰기 메서드는 30 s/408 동작을 유지합니다.

### 변경됨
- `OrmError`가 `#[non_exhaustive]`이고 샤딩 실패는 이제 `QueryError` 대신 `ShardError`를 보고합니다. 하위 match에는 와일드카드 암이 필요합니다.

### 제한 사항
- Sentinel: 풀링된 마스터 연결은 역할 검사 없이 `PING`으로 재활용되므로, failover 후에도 계속 도달 가능한 강등된 마스터가 오래된 연결을 제공할 수 있습니다. `deadpool-redis` 0.18의 `Config::from_urls`를 통해서는 마스터 연결에 ACL 자격 증명과 TLS도 전달되지 않습니다(Sentinel URL의 자격 증명/TLS는 Sentinel에만 적용됨). ACL로 보호되거나 TLS 전용인 마스터는 직접 연결해야 합니다.
- Cluster: 명령은 `RedisOptions::response_timeout`으로 제한되지 않습니다 — `deadpool-redis` 0.18에는 setter가 없습니다. checkout, create, recycle은 각각 30s / 5s / 5s 제한을 유지합니다.
- 지연 예산: GET/HEAD 전용. 데드라인은 응답을 제한할 뿐 서버 측 작업을 제한하지 않습니다 — SQLite의 블로킹 쿼리는 취소할 수 없고 Postgres/MySQL/Redis 명령은 계속됩니다. 캐시된 응답은 공개 응답만 해당하며 TTL까지 오래된 상태일 수 있습니다. 쓰기는 캐시를 무효화하지 않습니다. 정확한 크기가 ≤64 KiB인 본문만 캐시되며, `MemoryCache`는 무제한입니다. long-poll/streaming GET 라우트는 `latency` 없는 Router를 사용해야 합니다.

## [1.5.0] — 2026-10-25

### 추가됨
- `bee_orm`: MySQL 5.7 및 MariaDB 10.11+ 지원 — CI 매트릭스가 이제 5.7 / 8.0 / 8.4 / 9.x와 MariaDB job을 포함합니다. 통합 테스트는 서버 벤더를 인식합니다(MariaDB는 JSON을 LONGTEXT로 보고하고 컬럼 수준 `REFERENCES`를 강제하며, MySQL 5.7/8.x는 파싱 후 무시합니다).
- `bee_orm`: MySQL에서 `Model::create`는 이제 모델의 `columns()` 메타데이터를 사용해 insert마다의 `information_schema` 탐색을 생략합니다. 메타데이터가 없는 수작성 모델은 이전 탐색을 유지합니다. 이 힌트는 권위 있으며 — schema와 모델의 드리프트는 지원하지 않습니다.
- `bee_orm::shard`: `ShardedPools::{pools, pool, len, is_empty}`가 구성된 샤드를 운영용으로 노출합니다. `ShardHandle`은 자동 증가 힌트를 전달합니다.
- `bee_kv` / `bee_cache`: `status()` 풀 지표; `with_options`와 함께 공개 `RedisOptions`(`max_size`, `response_timeout`); `RedisLock::try_lock_with_watchdog`는 release/drop까지 TTL을 자동 갱신합니다(watchdog TTL은 최소 30ms).
- 내부: 문서 일관성 CI 게이트(`scripts/check-docs.sh`), 소셜 프리뷰 렌더 스크립트, `tests/mod.rs`에서 분리된 공용 테스트 픽스처.

## [1.4.0] — 2026-10-25

### 추가됨
- `bee_orm`: MySQL 8.0 / 8.4 / 9.x 호환, CI 매트릭스로 검증. MySQL 9는 컬럼 수준 `REFERENCES`를 강제합니다(8.0/8.4는 파싱 후 무시). 참조 대상 테이블을 먼저 생성하세요.
- `bee_orm`: `shard::{ShardedPools, HashRouter, ShardRouter}` — 데이터베이스/테이블용 key-required 해시 샤딩; 크로스 샤드 쿼리/트랜잭션은 없습니다.
- `bee_kv` / `bee_cache`: 실제 Redis 커넥션 풀(`deadpool-redis`)과 `bee_kv::RedisLock`(`SET NX PX` + Lua 해제).

## [1.3.0] — 2026-10-13

### 수정됨
- `bee_tsdb` / `bee_graph`: 백엔드 특성을 하나만 켜면 컴파일되지 않던 문제 — 공유 `http_client` 헬퍼가 특성 게이트된 `influxdb` / `neo4j` 모듈 안에 있어, `iotdb` / `questdb` / `arangodb` / `nebulagraph`만 켠 빌드가 unresolved import로 실패했습니다. 이제 각 크레이트의 `crate::http`에 있고(실제로 쓰는 백엔드에 대한 `cfg` 게이트), 단일 백엔드 특성 각각이 독립적으로 컴파일됩니다 — 특성 매트릭스를 항목별로 다시 실행해 확인했습니다
- `bee_router`: 선택 `security` 특성을 **security-rust 4.0.0**으로 이전 — `Scanner` / `DetectionResult` / `AttackCategory` / `Severity`는 1.x와 형태가 같아 bee_router 쪽 소스 변경이 없었습니다. 능력면은 확대: 내장 탐지기 32개(신규: `format_string`, `log4shell`, HPP, `formula_injection`, reDoS), 탐지기가 강/약 2단계로(약한 신호는 `Severity::Low` 고정), `Scanner::assess` 추가. 필터는 여전히 "적중이 있으면 차단"으로 판단하므로 **약한 신호(예: 중복 쿼리 파라미터)도 이제 차단됩니다** — 커스텀 scanner를 주입할 입구가 더 이상 없으니, 통과시키려면 `SecurityFilter::scanner()`를 감싼 자체 `Filter`를 구현하십시오. 의존성 그래프는 "1.x + 4.x 병존"에서 4.0.0 한 벌로 정리. 문서 동기화
- 중복 구현 통합: `bee_tsdb` / `bee_graph` / `bee_search`의 연결·오류 매핑 헬퍼를 각각 한 벌로(백엔드 이름은 호출부가 전달, 오류 문구 불변; `aggregation_fn`은 `bee_tsdb` lib로), `bee_graph`의 `backtick` / `esc`를 `http` 모듈로 통합, `bee_orm`은 `dedup_pk_values` / `index_rows_by`와 `migrate` 외래 키 절을 추출, `bee_session::refresh`는 `load` 재사용, `bee_config`의 `watch_path`는 남아 있던 `wait_for_change` 호출 경로를 흡수. `bee_search` 오류 메시지는 백엔드 이름을 되찾았고, `bee_kv` 테스트 스텁은 테스트 모듈 전용이 됨
- 공개 API 제거(그래서 마이너 버전): `Context::set_params` / `param`, `SecurityFilter::with_scanner`, `Traversal::edge_labels` → `edge_label: Option<String>`(세 백엔드 모두 처음부터 첫 레이블만 사용 — 동작 불변), `GraphError::EdgeNotFound`, `ConfigError::ParseError` / `TypeMismatch`, `bee_config::watch_path_timeout`, `bee_logs::Logger::async_`(`init()`이 읽지 않는 가짜 스위치) — 모두 호출자 0
- 죽은 의존성 제거: `bee_router`(`tracing` / `http` / `bee_config` / `bee_logs`), `bee_session`(`async-trait`), `bee_config_macro`(`proc-macro2`), 그리고 `bee_tsdb` / `bee_graph` / `bee_search`의 [dependencies]와 중복된 dev `serde`

## [1.2.3] — 2026-10-06

### 수정됨
- `bee_cli`: 스캐폴드가 컴파일되지 않는 프로젝트를 더 이상 생성하지 않습니다 — `new` 템플릿의 의존 이름 오타(`bee-rust`는 해석 불가, 실제 발행명 `bee_rust`)와 컨트롤러 템플릿의 `#[async_trait]` 누락·비공개 `RouterError` 루트 경로를 수정했고, 새 `BEE_CLI_E2E` 게이트 테스트가 프로젝트 생성 → `cargo check`를 종단 간 검증합니다
- 문서: api 컨트롤러 예제를 컴파일 가능한 형태로 수정(자체 `async-trait` 의존성, `bee_rust::bee_router::context::RouterError`); `bee_rust`만 의존할 때의 `#[bee(crate = "bee_rust::bee_orm")]` 표기, `{name}` 경로 문법과 `ns` 빈 접두사 규칙, `create()` 사용법을 문서화; 벵골어 api 문서에 섞여 있던 한국어 조각을 수정
- `examples/shortlink`: 내부 오류 상세는 로그로(응답 본문은 일반 메시지), URL 검증은 빈 호스트와 제어 문자를 거부, `create_link` / `add_tag`는 이제 `Model::create()` 사용(302 핫 패스의 `Click` 삽입은 `insert()` 유지)

## [1.2.2] — 2026-10-06

### 추가됨
- `bee_orm`: `Model::create() -> Result<Self>` — 삽입 후 데이터베이스가 할당한 기본 키가 채워진 완전한 인스턴스를 반환(sqlite / postgres는 `INSERT … RETURNING *`, mysql은 `LAST_INSERT_ID()` + 재조회); `insert()`는 그대로이며 영향받은 행 수를 반환
- `bee_orm`: `#[bee(crate = "…")]` 속성 — derive가 사용할 ORM 크레이트 경로를 지정(`bee_rust` 메타 크레이트만 의존할 때 `#[bee(crate = "bee_rust::bee_orm")]`); 생략 시 전개는 바이트 단위로 동일
- feature로 공개 모듈이 갈리는 8개 크레이트에 docs.rs 빌드 설정(`all-features = true`) 보강 — 백엔드 feature 문서 페이지와 derive 속성 표가 docs.rs에서 보이지 않던 문제 해결

## [1.2.1] — 2026-10-06

### 추가됨
- `bee_orm`: opt-in feature로 제어하는 날짜 / Decimal 필드 — `chrono`(`NaiveDate` / `NaiveDateTime` / `DateTime<Utc>`)와 `rust_decimal`(`Decimal`)이 세 백엔드에서 `Date` / `DateTime` / `DateTimeTz` / `Decimal` SQL 타입으로 매핑; `bee_rust`는 `orm-chrono` / `orm-rust_decimal`로 전달(`full` 미포함)
- `bee_orm`: 이 타입들의 솔직한 경계 — sqlite는 TEXT 저장 (`typeof` = `text`; DECIMAL 선언은 NUMERIC 친화도를 얻어 `"1.50"`을 조용히 REAL 1.5로 만듭니다), mysql은 `datetime(6)` / `timestamp(6)` 마이크로초 유지(TIMESTAMP는 UTC로 읽고 DATETIME은 naive 유지), pg `numeric`은 유효 자릿수 29 초과 시 `NULL`로 읽힘; `NaiveTime` / `DateTime<Local>` / `FixedOffset` / 나노초는 범위 밖이라 `#[bee(sql_type = "…")]` 필요, feature를 끄면 모델이 컴파일되지 않음(E0277)

### 수정됨
- `bee_orm`: m2m 관계 미선언 힌트가 이제 테이블 이름이 아닌 타입 ident(`#[bee(m2m(Author))]`)를 쓰므로 이름이 바뀐 테이블에서도 그대로 컴파일됩니다
- CI: `rust-toolchain`에 명시적 `toolchain: stable` 입력 추가; feature 없는 구성에서 `clippy --all-targets`를 깨뜨리던 테스트 파일 두 개에 파일 단위 cfg 게이트(bee_cache / bee_kv), `bee_orm` m2m doctest는 백엔드 비의존으로 변경; CLI `migrate` E2E 테스트는 내부 빌드를 온라인으로(오프라인은 따뜻한 로컬 캐시에서만 통과) 바꾸고 `BEE_CLI_E2E=1`로 CI에 연결

## [1.2.0] — 2026-10-06

### 추가됨
- `bee_orm`: ORM이 엔드투엔드로 동작합니다 — 타입화된 `Value` 파라미터(Null / Bool / Int / Float / Text / Bytes), `#[bee(table / column / pk / auto / ignore)]`를 지원하는 `#[derive(Model)]`, 모델의 `insert` / `update` / `delete`, 그리고 `QuerySet` 실행(`all` / `one` / `count` / `exists` / `update` / `delete`)
- `bee_orm`: 세 백엔드 모두 커넥션 풀 제공(`pool::{sqlite, postgres, mysql}::Pool`) — `connect(dsn, max_size)`, `get()` → `CheckedConn`, `query` / `execute`, `status()`, `begin` / `commit` / `rollback` 트랜잭션; 트랜잭션 도중 버려진 커넥션은 sqlite와 postgres에서 롤백됩니다
- `bee_orm`: 새 feature `postgres-tls`(TLS 기반 PostgreSQL, Mozilla 루트 인증서 내장)와 풀 강화 — 30초 대기 / 10초 생성 타임아웃, postgres 풀의 프리페어드 스테이트먼트 캐시
- `bee_orm`: 모델 라이프사이클 — `#[bee(auto_now_add)]` / `#[bee(auto_now)]` 자동 타임스탬프, `#[bee(soft_delete)]` 소프트 삭제(delete가 플래그를 뒤집고 `with_deleted()` / `hard_delete()`로 우회), insert/update/delete 훅, `Model::insert_many`(999 파라미터 단위 분할, 비트랜잭션), 그리고 `QuerySet::filter_in`과 `sum` / `avg` / `min` / `max` 집계
- `bee_orm`: 비파괴 마이그레이션 — `migrate::{create_table, add_missing_columns, sync}`가 방언별 DDL(sqlite `AUTOINCREMENT` / postgres `IDENTITY` / mysql `AUTO_INCREMENT`)을 생성해 테이블 생성과 누락 컬럼 추가만 하고 삭제나 변경은 하지 않습니다
- `bee_orm`: 외래 키 관계 — `#[bee(fk = Target)]`(`#[bee(sql_type = "…")]`와 함께)가 FK DDL을 생성하고 `rel::{fk_column_to, belongs_to, children, children_for}`로 읽습니다. 강제 여부는 백엔드에 따라 다릅니다: postgres와 sqlite(bundled 빌드)는 강제하고, mysql은 inline `REFERENCES`를 무시합니다(round 5+의 gap)
- `bee_orm`: 다대다 관계 — `#[bee(m2m(Target))]`가 관계를 선언하고 `m2m::{attach, detach, related, related_for, related_ids}`가 읽고 쓰며, 조인 테이블은 `create_table` / `sync`가 생성합니다(`add_missing_columns`는 건드리지 않음)
- `bee_orm`: JSON 컬럼 — `serde_json::Value` 필드는 백엔드별로 `TEXT` / `JSONB` / `JSON`에 매핑되며 NULL 의미론은 정직합니다: SQL `NULL` → `None`, 저장된 JSON `null` 문서 → `Some(Json::Null)`
- `bee_orm`: MySQL 테이블 수준 외래 키 opt-in — `MigrateOptions { table_level_fk }`와 `sync_with` / `create_table_with` / `add_missing_columns_with`; 기본은 꺼짐이며, 기존 고아 행은 조용히 건너뛰지 않고 `ADD CONSTRAINT`를 실패시킵니다
- `bee_orm`: 사용자 정의 `rustls::ClientConfig`를 위한 `Pool::connect_tls_with`와 버전 일치를 보장하는 `bee_orm::rustls` 재수출; `connect_tls`는 내장 webpki 루트 유지
- `bee_rust`: 네 가지 전달 feature — `orm-sqlite` / `orm-postgres` / `orm-postgres-tls` / `orm-mysql`이 `bee_rust`를 통해 `bee_orm` 백엔드를 전달합니다(모두 `full`에 미포함)
- `bee_cli`: `bee-rust migrate init`이 `src/bin/bee_migrate.rs`를 생성하고(기존 파일은 덮어쓰지 않음), `bee-rust migrate run`이 `cargo run --bin bee_migrate`로 실행합니다
- `bee_kv` / `bee_cache`: Redis 백엔드는 끊긴 연결에서 복구됩니다 — 내부 `ConnectionManager`가 필요할 때(백그라운드 스레드 없이) 지수 백오프와 지터로 재연결(끊김에 걸린 명령은 오류, 다음 명령은 대기)
- `bee_kv` / `bee_cache`: memcached 백엔드(bee_kv의 `MemcacheStore`, bee_cache의 `MemcacheCache`); `incr`은 델타 전에 카운터를 만들고, 부호 없는 카운터는 0에서 멈추며, TTL 0은 키를 삭제합니다

### 변경됨
- bee_orm의 마이그레이션, 관계(many-to-many 포함), `bee-rust migrate` 하위 명령, Redis / Memcached 백엔드, `bee_rust`의 ORM 전달 feature는 문서에서 더 이상 '계획 중'으로 표기되지 않습니다
- 문서에서 search / graph / tsdb 드라이버를 '계획 중 / trait 스텁'에서 구현 완료(opt-in feature)로 바꾸고, 예전 예제의 타입 이름과 연결 방식도 수정(존재하지 않는 `ElasticsearchEngine` / `Neo4jDB`, 잘못된 `bolt://`)

## [1.1.5] — 2026-09-25

### 추가됨
- 나머지 11개 언어의 축약형 crates.io README: `docs/crates-readme.{ja,ko,ru,de,fr,es,pt,hi,ar,bn,id}.md`. crates.io 페이지 상단의 언어 전환이 이제 저장소의 전체 README 대신 이 파일들을 가리키므로, 어느 언어든 동일한 개발자용 요약 문서를 받습니다.

## [1.1.4] — 2026-09-25

### 변경됨
- crates.io 페이지(`docs/crates-readme.md`)를 중영 이중 언어로 변경: 영어가 위, 중국어가 아래. crates.io는 크레이트당 README를 하나만 렌더링하고 페이지 내 언어 전환도 지원하지 않으므로, 영어를 첫 화면에 두면서 중국어도 같은 페이지에 유지합니다.

## [1.1.3] — 2026-09-25

### 추가됨
- crates.io 페이지(`docs/crates-readme.md`)에 13개 언어 전환 링크 추가(저장소의 각 언어 README로 연결)

### 수정됨
- `docs/api.*`: 11개 번역본에 중국어 원본(`api.md`)으로 가는 링크가 누락되어 있었음
- `docs/CHANGELOG.zh.md`와 `docs/CONTRIBUTING.zh.md`는 각 문서군에서 유일하게 자기 링크가 없는 파일이었음

## [1.1.2] — 2026-09-24

### 추가됨
- `docs/crates-readme.md`: crates.io 페이지 전용 README — 설치, 실행 가능한 예제(`examples/hello`에서 가져옴, 해당 E2E 테스트로 검증), feature 플래그 표, 서브 크레이트 목록
- `scripts/publish.sh`: 워크스페이스 크레이트를 하나씩 배포하고, 이미 업로드된 것은 건너뛰며, 속도 제한 시 crates.io가 반환한 재시도 시각까지 대기

### 수정됨
- 테스트 스위트가 컴파일되지 않았음(`cargo test --workspace`가 main에서 실패): `bee_router` 통합 테스트에서 `Submit`에 `Serialize` 누락(이는 `Json` 응답으로 반환됨), 두 헬퍼에 `Router::build()` 누락, 8곳의 `status_line` 호출에 `&` 누락
- `hello` 예제 테스트가 잘못된 `CARGO_BIN_EXE` 이름을 참조 — 바이너리 타깃은 하이픈을 유지함(`CARGO_BIN_EXE_hello-bee`)
- `hello` 템플릿 자동 이스케이프 테스트가 `&#39;`를 검증했으나 tera는 `&#x27;`를 출력함. 이스케이프 동작 자체는 정상이었음
- `bee_cli`의 Clippy `manual_split_once` / `manual_range_contains` lint, `bee_router` 통합 테스트의 미사용 import

### 변경됨
- 모든 크레이트가 이제 `readme`와 `repository` 메타데이터를 가짐 — 이전에는 crates.io 페이지에 README가 렌더링되지 않았고 6개 크레이트는 `repository`가 아예 없었음
- `examples/hello`를 `publish = false`로 표시: E2E 테스트 하네스로서 워크스페이스에는 남지만 crates.io에는 더 이상 배포되지 않음

## [1.0.6] — 2026-08-07

### 추가됨
- `bee_cli` 실제 구현: `new` (프로젝트 스캐폴딩), `generate controller/model`, `--watch` 핫 리로드가 포함된 `run`, `pack` (release 빌드 + `dist/`로 복사)
- 스캐폴딩 및 코드 생성을 위한 CLI 단위 테스트 (신규 테스트 7개)

### 수정됨
- `bee_rust::init()`이 이제 `logs` feature 뒤로 게이트됨 — 축소된 feature 빌드 (예: `--no-default-features --features kv`)가 다시 컴파일됨
- `bee_kv::InMemoryKvStore::exists`의 Clippy `unnecessary_map_or` 린트
- `rustfmt.toml`에서 stable에서 조용히 무시되던 nightly 전용 옵션 제거; 이제 워크스페이스가 `cargo fmt --all --check`를 통과함
- `bee_cli` 바이너리에 `doc = false`를 적용하여 `bee_rust`와의 rustdoc 출력 파일명 충돌 제거
- `hello` 예제의 포트를 이제 `PORT` 환경 변수로 설정 가능

### 변경됨
- `bee-rust migrate`가 "not implemented"를 보고하고 0이 아닌 코드로 종료함 (계획됨)
- 실제 CLI 동작을 설명하도록 README / README.en 업데이트

## [1.0.4] — 2026-07-29

### 추가됨
- `security-rust`를 통한 보안 공격 감지 필터 (탐지기 27개)
- XSS, SQL 인젝션, 명령어 인젝션, 경로 탐색을 다루는 `SecurityFilter`
- `bee_rust`와 `bee_router`의 `security` feature 플래그

### 변경됨
- 보안 feature 문서를 포함하도록 README 업데이트
- 결제 지원 섹션 (WeChat Pay / Alipay)을 포함하도록 README 업데이트

### 수정됨
- Rust 2024 에디션을 위한 `bee_template` Tera 원시 식별자(raw identifier) 구문

## [1.0.3] — 2026-07-29

### 추가됨
- 13개 crate로 구성된 초기 워크스페이스 구조
- `Controller` trait과 `Router`를 사용한 MVC 라우팅
- `QuerySet` 빌더와 `Model` 파생 매크로를 사용한 ORM
- Redis 및 Memory 백엔드를 지원하는 KV/Cache trait 추상화
- Memory/Redis 백엔드를 지원하는 Session 관리
- INI/YAML/ENV 지원 및 핫 리로드가 포함된 설정 관리
- Tera를 통한 템플릿 렌더링
- tracing 통합 로깅
- CLI 스캐폴딩 및 코드 생성
- 검색, 그래프, 시계열 엔진 trait 스텁 (드라이버는 계획 중)

[1.0.4]: https://github.com/erikwang2013/bee-rust/compare/v1.0.3...v1.0.4
[1.0.3]: https://github.com/erikwang2013/bee-rust/releases/tag/v1.0.3
