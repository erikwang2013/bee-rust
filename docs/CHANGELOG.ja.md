# 変更履歴

[简体中文](CHANGELOG.zh.md) · [English](CHANGELOG.md) · [한국어](CHANGELOG.ko.md) · [Русский](CHANGELOG.ru.md) · [Deutsch](CHANGELOG.de.md) · [Français](CHANGELOG.fr.md) · [Español](CHANGELOG.es.md) · [Português](CHANGELOG.pt.md) · [हिन्दी](CHANGELOG.hi.md) · [العربية](CHANGELOG.ar.md) · [বাংলা](CHANGELOG.bn.md) · [Bahasa Indonesia](CHANGELOG.id.md) · [日本語](CHANGELOG.ja.md)

> バージョニング: プロジェクトが 1.x の間、マイナーリリースに API 破壊的変更が含まれる場合があります。`OrmError` を網羅的に match する場合は正確なバージョンを固定してください。1.3.0 と 1.6.0 を参照。

## [1.8.1] — 2026-12-28

### 修正
- `bee_cache`: `ProtectedCache` がキャッシュの書き込みと `invalidate(key)` をキーごとに直列化するようにしました；インバリデーションは実行中の singleflight を退役させ、その後に到着した呼び出しは新しいロードを開始するため、競合する書き込みが古いデータを書き戻すことはなくなり、無関係なキー同士が相互に抑制されることもなくなりました。
- `bee_router`: 冪等性ミドルウェアは `Cache-Control: no-store` / `private` / `no-cache` を持つレスポンスをキャッシュしなくなり、`Accept` と `Content-Type` をスコープ付きキャッシュキーに含め、保存レスポンスから `Age` を除去し、`Set-Cookie` または `Vary` を含むキャッシュエントリを拒否します。

## [1.8.0] — 2026-12-28

### 追加
- `bee_cache`: `ProtectedCache` は `Cache` をラップし、cache-aside の `get_or_load(key, ttl, loader)` を提供 — キーごとのプロセス内 singleflight が並行ロードを集約（cache breakdown 対策）、存在しない値は `negative_ttl`（デフォルト 30s）で負のマーカーとしてキャッシュ（penetration 対策）、保存 TTL は `ttl_jitter`（デフォルト ±10%）でジッターを付与（avalanche 対策）；`invalidate(key)` は両方のエントリを削除し、epoch チェックにより競合中のロードが古い値を保存しないようにします。エントリは予約済みキー名前空間 `bee:protect:val:` / `bee:protect:neg:` を使用；キャッシュバックエンドのエラーは loader へフォールバックします。
- `bee_orm`: `CheckedConn` が SQLite・PostgreSQL・MySQL で `Db` を実装し、`Model` / `QuerySet` の操作（`create()` の読み戻しを含む）が `begin()` トランザクション内で同じチェックアウト済み接続上で実行されます。`CheckedConn` を drop した際も未コミットトランザクションはロールバックされます：SQLite は同期的、PostgreSQL・MySQL は現在の Tokio runtime 上で best-effort の `ROLLBACK` を起動（MySQL は runtime がない場合プールのチェックアウトリセットにフォールバック）。
- `bee_router`: opt-in の冪等性/リプレイミドルウェア — `Router::idempotency(IdempotencyConfig::new(cache))` が非 GET/HEAD リクエストの `Idempotency-Key` を処理します。不透明なキャッシュキーはメソッド・path/query・Host・Authorization・Cookie・キー・リクエストボディを含み、完了した `2xx` レスポンスのうち `max_body`（デフォルト 1 MiB）以内のものは `ttl`（デフォルト 24h；`Set-Cookie` や `Vary` を含むレスポンスはキャッシュしない）で保存され、リトライ時に `X-Bee-Idempotency: replayed` を付けて再生されます。不正なキーは 400、過大なリクエストボディ（デフォルト 2 MiB）は 413、プロセス内の並行重複は 409 `in-progress` を返します；キャッシュ操作は `cache_timeout`（デフォルト 2s）で制限されます。

### 変更
- `bee_orm`: MySQL `CheckedConn` は接続を内部の非同期ミューテックスで保持し、複数ステートメントの insert 読み戻しとトランザクション制御を同じロック下で直列化；SQLite `CheckedConn` は `Db` を実装するため内部ミューテックスを使用；PostgreSQL の変換ヘルパーを `pool/postgres/convert.rs` に移動（API 変更なし）。

### 制限
- `ProtectedCache` の singleflight と冪等性ミドルウェアの in-flight 重複ガードはプロセスローカルです；複数インスタンスは `RedisLock` や sticky routing で調整しない限り同じ loader/リクエストを並行実行できます。`ProtectedCache::invalidate` はプロセス間のキャッシュバージョン順序を提供しません。
- 冪等性は `2xx` レスポンスのみ保存し、`Set-Cookie` や `Vary` を含むレスポンスは保存しません；hop-by-hop ヘッダー、`Content-Length`、`Date` は除去して再生時に再構築します。`Idempotency-Key` ヘッダーのみを認識します。
- SQLite `CheckedConn` の `Db` 呼び出しは同期的なままで async タスクをブロックする可能性があります；MySQL の drop ロールバックにはアクティブな Tokio runtime が必要です（ない場合はプールの次回チェックアウトリセットでロールバック）。

## [1.7.1] — 2026-12-28

### セキュリティ
- 依存関係の更新により `cargo audit` が指摘した問題を解消: `serde_json` 1.0.157、`url` 2.5.9（`form_urlencoded` 1.2.3）、`quinn-proto` 0.11.19、`quinn-udp` 0.5.16、`rusqlite` 0.43 / `r2d2_sqlite` 0.38 / `libsqlite3-sys` 0.40（同梱 SQLite）。

### 変更
- `bee_orm`: SQLite の `CheckedConn::query` を rusqlite 0.43 でイテレータを返す `column_names()` に合わせました。
- `bee_cache`: `MemoryCache` のスイープ契機が `is_multiple_of` を使用（clippy）。

## [1.7.0] — 2026-12-27

### 追加
- `bee_router`: MVC パイプラインをルーターに接続 — `Router::context(ContextConfig::new(cache, templates))` と `ns.controller(path, ctrl)` が全 HTTP メソッドで Session 復元、フィルター、`prepare` / `handle` / `finish`、Session 保存 / `Set-Cookie` を実行。`ContextConfig` に TTL・フィルター・`CookieOptions`（`Secure` / `SameSite` / `Path`）。
- `bee_orm`: `#[bee(index)]` / `#[bee(unique)]` が `Model::indexes()` の `IndexDef` を生成し、`migrate` が `{table}_{column}_idx` / `_uniq` インデックスを作成（SQLite/Postgres は `IF NOT EXISTS`、MySQL は `information_schema.statistics` で確認）。
- `bee_config`: INI の runmode セクション上書き（`BEE_RUNMODE` または `[default]` の `runmode` が `[dev]`/`[prod]` を選択）と `#[config(crate = "…")]`；生成コードは再エクスポートされた `serde_json` を使用。
- `bee_search`: `search_scroll` と `SearchResult::scroll_id` で Elasticsearch/OpenSearch のスクロールカーソルに対応；`InfluxDB::with_token`、`Neo4j::with_basic_auth`、`ArangoDB::with_basic_auth` を追加。
- `bee_rust`: 全ストレージバックエンドの feature 転送（`kv-*` / `cache-*` / `search-*` / `graph-*` / `tsdb-*`）を追加；`full` に `search` / `graph` / `tsdb` クレートを含めた。

### セキュリティ
- `bee_session`: Session キャッシュキーを `bee:sess:{id}` に名前空間化；`bee_router`: `is_safe_redirect_url` がバックスラッシュを拒否し `/\evil.com` オープンリダイレクトを封鎖。
- `bee_orm`: `order_by` の `column [ASC|DESC]` 検証、`filter_contains` の LIKE エスケープ（`ESCAPE '!'`）、Postgres の未対応型・デコード失敗は `QueryError` に；ClickHouse のバッククォートエスケープ。

### 変更
- 期限切れ Session Cookie は空 Session を保存しない；`MemoryCache` は 256 回書き込みごとに期限切れを掃除；SQLite ファイルプールは `busy_timeout=5s` + WAL を設定；`QuerySet` は実行 SQL で `LIMIT`/`OFFSET` をパラメータ化；QuestDB `write_batch` は混在スキーマを拒否；レイテンシ応答キャッシュキーを 128 ビット化；`bee_cli run --watch` はプロセスグループ全体を終了；`bee_cache` と `bee_kv` の Redis/Memcache 接続処理を `bee_cache::shared` に統合。

### 制限
- `SearchResult` に `scroll_id` を追加（構造体リテラルの更新が必要）；Postgres の配列・`uuid` などは読み取りエラーに；`full` は search/graph/tsdb クレートを含むがドライバーは feature ごとに有効化；設定は INI のみ（YAML/ENV/toml は未実装）。

## [1.6.2] — 2026-11-04

### セキュリティ
- `examples/shortlink`: コミット済みの lockfile が `rustls` 0.23.46、`rustls-webpki` 0.103.16、`webpki-roots` 1.0.11、`tokio` 1.54.1 を解決し、6 件の RUSTSEC 脆弱性と 1 件の unsound 警告を解消しました。`cargo audit` の脆弱性は 0 件です。

### 変更
- `bee_config`: `serde_json` を通常の依存関係から開発用依存関係へ移動しました。テストでのみ使用され、公開される依存グラフには含まれません。
- サイト: フォントスタックを無料/オープンソースフォント(Noto、JetBrains Mono、DejaVu など)のみに変更しました。プロプライエタリな PingFang、Hiragino、Microsoft YaHei、SFMono、Consolas、Georgia のフォールバックを削除しました。

### 削除
- 未使用の `docs/coin/` 支援画像と RuFlo `install.sql` スキーマを削除しました。コード、ドキュメント、CI のいずれからも参照されていません。

### サイト
- トップページと変更履歴に `Ctrl/Cmd+K` のクライアントサイド二言語検索を追加しました。

## [1.6.1] — 2026-10-26

### セキュリティ
- 依存関係の更新により、7 件の RUSTSEC 脆弱性と 6 件の監査警告を解消しました。`rustls` 0.23.46、`rustls-webpki` 0.103.16、`webpki-roots` 1.0.11、`ctutils` 0.4.4、`tokio` 1.54.1、`lru` 0.18.5、`yoke` / `yoke-derive` 0.8.4 が影響を受けたバージョンを置き換えます。`mysql_async` 0.37.1 と `redis` 1.6 / `deadpool-redis` 0.23.1 は、メンテナンスされていない `rustls-pemfile`、`proc-macro-error2`、古い `lru` の連鎖を除去します。`cargo audit` は現在 0 件の脆弱性と 0 件の警告を報告します。

### 変更
- `bee_kv` / `bee_cache`: 最初の Sentinel URL が `SentinelNodeConnectionInfo` 経由でマスター接続の ACL 認証情報、データベース、プロトコル、TLS も供給するようになりました。ACL で保護されたマスターや TLS 専用のマスターは、その Sentinel URL が同じ設定を持てば動作します。プールされた接続は引き続き PING によるリサイクルのみで、ロールチェックは行いません。
- MySQL ドライバを `mysql_async` 0.37 へ更新しても観測可能な挙動は変わらず、MySQL 5.7.44 / 8.0.46 / 8.4.11 / 9.7.4 と MariaDB 10.11.19 で検証済みです。

## [1.6.0] — 2026-10-25

### 追加
- `bee_orm`: シャーディングの使い勝手 — `#[bee(shard_key)]` がルーティングフィールドを指定し（最大 1 つ。`ignore` フィールドおよびデータベースが割り当てる `auto` / `auto_now_add` / `auto_now` フィールドでは拒否されます。ルーティングは insert より前に行われるためです）、`Model::shard_key()` がそれを公開し（`None` / `NULL` はルーティング不可）、`ShardedPools::for_model` はキーを繰り返さずにインスタンスをルーティングします。`ShardedPools::all_shards()` は設定済みのプールを反復し、`sync_all_parallel` はすべてのプール × テーブルシャードを並行してマイグレーションします（適用済みの DDL はロールバックされません）。
- `bee_orm`: `OrmError::ShardError` がシャーディングの誤用とクエリ失敗を分離します。`OrmError` は `#[non_exhaustive]` になったため、外部の match にはワイルドカードのアームが必要です。
- `bee_orm`: バックエンド横断の `PoolStatus` と、sqlite / postgres / mysql プールの `pool_status()`（mysql では統計を公開しないため `size` / `available` は `None`）、さらにスロークエリのコールバック用 `TimedDb`。Criterion ベンチマークがルーターハッシュと QuerySet の SQL レンダリングをカバーします。
- `bee_kv` / `bee_cache`: `RedisLock::acquire(key, ttl, wait)` は上限付きの待機が切れるまで最大 50ms 間隔でロックを再試行します。`RedisPoolStatus` / `pool_status()` はクレート所有のプールスナップショットを提供します。`redis-tls` feature が `rediss://` 接続を有効にし、ACL 認証情報は URL で渡されます。
- `bee_kv` / `bee_cache`: `redis-sentinel` / `redis-cluster` feature による Sentinel ストア/キャッシュ（`RedisSentinelStore`、`RedisSentinelCache`）と Cluster ストア/キャッシュ（`RedisClusterStore`、`RedisClusterCache`）。クラスタの `mget` / `mset` は `CROSSSLOT` を避けるため単一キーコマンドとして実行されます。
- `examples/sharding` と `examples/redis-lock`。CI は両方の example とベンチマークをコンパイルし、MySQL 9.7.4 を固定し、MariaDB ジョブを維持します。
- `bee_router`: stale キャッシュへのフォールバック付き、オプトインの GET/HEAD レイテンシバジェット — `Router::latency(LatencyConfig::new(cache))` は既定で合計 6 ms（ハンドラ 4 ms + 予備 2 ms）を使い、公開 GET 200 レスポンスを最大 64 KiB までキャッシュし、タイムアウト時にそれらを再送するか（`X-Bee-Cache: stale`、`Age`）504 を返します。タイムアウトした GET はキャッシュを温めるため、上限付きのバックグラウンドタスクで継続し、`LatencyStats` がカウンターと概算 P50/P99 を公開します。書き込みメソッドは 30 s/408 の挙動を維持します。

### 変更
- `OrmError` は `#[non_exhaustive]` になり、シャーディングの失敗は `QueryError` ではなく `ShardError` を報告します。下流の match にはワイルドカードのアームが必要です。

### 制限
- Sentinel: プールされたマスター接続は `PING` でリサイクルされるだけでロールチェックは行われないため、フェイルオーバー後、到達可能なままの降格マスターが古い接続を提供する可能性があります。`deadpool-redis` 0.18 の `Config::from_urls` 経由では、マスター接続に ACL 認証情報と TLS も渡りません（Sentinel URL の認証情報/TLS は Sentinel にのみ適用されます）。ACL で保護されたマスターや TLS 専用のマスターは直接接続する必要があります。
- Cluster: コマンドは `RedisOptions::response_timeout` で制限されません — `deadpool-redis` 0.18 に setter がありません。checkout、create、recycle はそれぞれ 30s / 5s / 5s の制限を維持します。
- レイテンシバジェット: GET/HEAD のみ。期限が制限するのはレスポンスであり、サーバー側の処理ではありません — SQLite のブロッキングクエリはキャンセルできず、Postgres/MySQL/Redis のコマンドは継続します。キャッシュされるレスポンスは公開のみで、TTL まで古い可能性があります。書き込みがキャッシュを無効化することはありません。キャッシュされるのは正確なサイズが ≤64 KiB のボディのみです。`MemoryCache` は無制限です。long-poll/streaming GET ルートは `latency` なしの Router を使うべきです。

## [1.5.0] — 2026-10-25

### 追加
- `bee_orm`: MySQL 5.7 と MariaDB 10.11+ のサポート — CI マトリクスは 5.7 / 8.0 / 8.4 / 9.x に加えて MariaDB ジョブをカバーします。統合テストはサーバーのベンダーを判別します（MariaDB は JSON を LONGTEXT として報告し、カラムレベルの `REFERENCES` を強制します。MySQL 5.7/8.x は解析して無視します）。
- `bee_orm`: MySQL の `Model::create` はモデルの `columns()` メタデータを使い、insert ごとの `information_schema` プローブを省略するようになりました。メタデータを持たない手書きモデルは従来のプローブを維持します。このヒントは権威的です — schema とモデルのドリフトはサポート対象外です。
- `bee_orm::shard`: `ShardedPools::{pools, pool, len, is_empty}` が設定済みのシャードを運用向けに公開します。`ShardHandle` は自動インクリメントのヒントを転送します。
- `bee_kv` / `bee_cache`: `status()` によるプールメトリクス。`with_options` 付きの公開 `RedisOptions`（`max_size`、`response_timeout`）。`RedisLock::try_lock_with_watchdog` は release/drop まで TTL を更新します（watchdog TTL は 30ms 以上が必要）。
- 内部: ドキュメント整合性の CI ゲート（`scripts/check-docs.sh`）、ソーシャルプレビューのレンダースクリプト、`tests/mod.rs` から分離した共有テストフィクスチャ。

## [1.4.0] — 2026-10-25

### 追加
- `bee_orm`: MySQL 8.0 / 8.4 / 9.x 対応。CI マトリクスで検証済み。MySQL 9 はカラムレベルの `REFERENCES` を強制します（8.0/8.4 は解析して無視）。参照先テーブルを先に作成してください。
- `bee_orm`: `shard::{ShardedPools, HashRouter, ShardRouter}` — データベース/テーブルの key-required ハッシュシャーディング。クロスシャードのクエリやトランザクションはありません。
- `bee_kv` / `bee_cache`: 実際の Redis コネクションプール（`deadpool-redis`）と `bee_kv::RedisLock`（`SET NX PX` + Lua 解放）。

## [1.3.0] — 2026-10-13

### 修正
- `bee_tsdb` / `bee_graph`：バックエンド特性を単独で有効にするとコンパイルできませんでした——共有の `http_client` ヘルパーが特性ゲートされた `influxdb` / `neo4j` モジュール内に置かれていたため、`iotdb` / `questdb` / `arangodb` / `nebulagraph` だけを有効にすると unresolved import になっていました。各クレート自身の `crate::http`（実際に使うバックエンドのみの `cfg` ゲート付き）へ移設し、単一バックエンド特性はそれぞれ単独でコンパイル可能に——特性マトリクスは項目ごとに再実行して確認済み
- `bee_router`：オプションの `security` 特性を **security-rust 4.0.0** へ移行——`Scanner` / `DetectionResult` / `AttackCategory` / `Severity` は 1.x と同形のため、bee_router 側のソース変更はゼロ。能力面は拡大し、内蔵検出器は 32 個に（新規：`format_string`、`log4shell`、HPP、`formula_injection`、reDoS）、検出器は強/弱の二段階に（弱シグナルは `Severity::Low` に固定）、`Scanner::assess` も追加。フィルターは従来どおり「ヒットがあれば遮断」で判定するため、**弱シグナル（例：クエリパラメータの重複）も遮断対象になります**——カスタム scanner を注入する入口はなくなったため、通したい場合は `SecurityFilter::scanner()` を使って独自の `Filter` を実装してください。依存グラフは「1.x + 4.x の併存」から 4.0.0 一つに収束。ドキュメントも同期
- 重複実装の統合：`bee_tsdb` / `bee_graph` / `bee_search` の接続・エラーマッピングのヘルパーを各 1 つに（バックエンド名は呼び出し側が渡す形に変更。エラーメッセージは不変。`aggregation_fn` は `bee_tsdb` の lib へ）、`bee_graph` の `backtick` / `esc` を `http` モジュールに集約、`bee_orm` は `dedup_pk_values` / `index_rows_by` と `migrate` の外部キー句を抽出、`bee_session::refresh` は `load` を再利用、`bee_config` の `watch_path` は残っていた `wait_for_change` 呼び出し経路を吸収。`bee_search` のエラーメッセージはバックエンド名を取り戻し、`bee_kv` のテストスタブはテストモジュール内に非公開化
- 公開 API の削除（このためマイナーバージョン）：`Context::set_params` / `param`、`SecurityFilter::with_scanner`、`Traversal::edge_labels` → `edge_label: Option<String>`（3 バックエンドは元々先頭のラベルのみ参照——挙動は不変）、`GraphError::EdgeNotFound`、`ConfigError::ParseError` / `TypeMismatch`、`bee_config::watch_path_timeout`、`bee_logs::Logger::async_`（`init()` が読まない偽スイッチ）——いずれも呼び出し元ゼロ
- 死んだ依存の削除：`bee_router`（`tracing` / `http` / `bee_config` / `bee_logs`）、`bee_session`（`async-trait`）、`bee_config_macro`（`proc-macro2`）、および `bee_tsdb` / `bee_graph` / `bee_search` で [dependencies] と重複していた dev `serde`

## [1.2.3] — 2026-10-06

### 修正
- `bee_cli`：スキャフォールドがコンパイルできないプロジェクトを生成しなくなりました——`new` テンプレートの依存名の誤り（`bee-rust` は解決不可。公開名は `bee_rust`）と、コントローラテンプレートの `#[async_trait]` 欠落・私有の `RouterError` ルートパスを修正。新たに `BEE_CLI_E2E` ゲートのテストがプロジェクト生成 → `cargo check` をエンドツーエンドで検証
- ドキュメント：api のコントローラ例をコンパイル可能な形に修正（`async-trait` 依存を自前で持ち、`bee_rust::bee_router::context::RouterError` を使用）。`bee_rust` のみに依存する場合の `#[bee(crate = "bee_rust::bee_orm")]` の書き方、`{name}` ルート構文と `ns` の空プレフィックス規則、`create()` の用法を追記。ベンガル語 api ドキュメントに混入していた韓国語の断片を修正
- `examples/shortlink`：内部エラーの詳細はログへ（レスポンスは汎用文言のみ）、URL 検証は空ホストと制御文字を拒否、`create_link` / `add_tag` を `Model::create()` に変更（302 ホットパスの `Click` 挿入は `insert()` のまま）

## [1.2.2] — 2026-10-06

### 追加
- `bee_orm`：`Model::create() -> Result<Self>`——挿入して完全なインスタンスを返す（データベースが割り当てた主キー入り。sqlite / postgres は `INSERT … RETURNING *`、mysql は `LAST_INSERT_ID()` + 読み直し）；`insert()` は変更なしで影響行数を返す
- `bee_orm`：`#[bee(crate = "…")]` 属性——derive が使う ORM クレートのパスを指定（`bee_rust` メタクレートだけに依存する場合は `#[bee(crate = "bee_rust::bee_orm")]`）。省略時の展開はバイト単位で不変
- feature で公開モジュールが切り替わる 8 つのクレートに docs.rs ビルド設定（`all-features = true`）を追加——バックエンド feature のドキュメントページと derive 属性表は docs.rs 上で見えていませんでした

## [1.2.1] — 2026-10-06

### 追加
- `bee_orm`：opt-in feature で制御する日付 / Decimal フィールド——`chrono`（`NaiveDate` / `NaiveDateTime` / `DateTime<Utc>`）と `rust_decimal`（`Decimal`）が三バックエンドで `Date` / `DateTime` / `DateTimeTz` / `Decimal` SQL 型にマップ；`bee_rust` は `orm-chrono` / `orm-rust_decimal` で転送（`full` には含まれない）
- `bee_orm`：これらの型の正直な境界——sqlite は TEXT 保存（`typeof` = `text`。DECIMAL 宣言は NUMERIC アフィニティを得て `"1.50"` を黙って REAL 1.5 にします）、mysql は `datetime(6)` / `timestamp(6)` のマイクロ秒を保持（TIMESTAMP は UTC として読み戻し、DATETIME は naive のまま）、pg `numeric` は有効桁 29 超で `NULL` の読み戻し；`NaiveTime` / `DateTime<Local>` / `FixedOffset` / ナノ秒は範囲外で `#[bee(sql_type = "…")]` が必要、feature を切るとモデルはコンパイル不可（E0277）

### 修正
- `bee_orm`：m2m の関係未宣言ヒントは表名ではなく型 ident（`#[bee(m2m(Author))]`）を綴るようになり、改名した表でもそのままコンパイルできます
- CI：`rust-toolchain` に明示的な `toolchain: stable` 入力を追加；feature なし構成で `clippy --all-targets` を壊していた 2 つのテストファイルにファイル単位 cfg ゲート（bee_cache / bee_kv）、`bee_orm` の m2m doctest はバックエンド非依存に；CLI `migrate` の E2E テストは内側ビルドをオンライン化（オフラインは温まったローカルキャッシュでのみ通っていました）し、`BEE_CLI_E2E=1` で CI に接続

## [1.2.0] — 2026-10-06

### 追加
- `bee_orm`：ORM がエンドツーエンドで動作——型付き `Value` パラメータ（Null / Bool / Int / Float / Text / Bytes）、`#[bee(table / column / pk / auto / ignore)]` 対応の `#[derive(Model)]`、モデルの `insert` / `update` / `delete`、そして `QuerySet` の実行（`all` / `one` / `count` / `exists` / `update` / `delete`）
- `bee_orm`：3 バックエンドすべてのコネクションプール（`pool::{sqlite, postgres, mysql}::Pool`）——`connect(dsn, max_size)`、`get()` → `CheckedConn`、`query` / `execute`、`status()`、`begin` / `commit` / `rollback` によるトランザクション。トランザクション途中で破棄された接続は sqlite と postgres でロールバックされます
- `bee_orm`：新 feature `postgres-tls`（TLS 経由の PostgreSQL、Mozilla ルート証明書同梱）とプールの強化——30 秒待機 / 10 秒作成のタイムアウトと、postgres プールのプリペアドステートメントキャッシュ
- `bee_orm`：モデルのライフサイクル——`#[bee(auto_now_add)]` / `#[bee(auto_now)]` による自動タイムスタンプ、`#[bee(soft_delete)]` によるソフト削除（delete はフラグを反転、`with_deleted()` / `hard_delete()` で回避可）、insert/update/delete フック、`Model::insert_many`（999 パラメータ単位の分割、非トランザクション）、そして `QuerySet::filter_in` と `sum` / `avg` / `min` / `max` 集計
- `bee_orm`：非破壊マイグレーション——`migrate::{create_table, add_missing_columns, sync}` が方言別 DDL（sqlite `AUTOINCREMENT` / postgres `IDENTITY` / mysql `AUTO_INCREMENT`）を生成し、テーブル作成と不足カラムの追加のみを行い、削除や変更はしません
- `bee_orm`：外部キーによるリレーション——`#[bee(fk = Target)]`（`#[bee(sql_type = "…")]` と併用）が FK DDL を生成し、`rel::{fk_column_to, belongs_to, children, children_for}` で読み取れます。強制はバックエンド依存：postgres と sqlite（bundled ビルド）は強制し、mysql は inline `REFERENCES` を無視します（round 5+ のギャップ）
- `bee_orm`：多対多リレーション——`#[bee(m2m(Target))]` で宣言し、`m2m::{attach, detach, related, related_for, related_ids}` で読み書き。join テーブルは `create_table` / `sync` が自動生成（`add_missing_columns` は触れません）
- `bee_orm`：JSON 列——`serde_json::Value` フィールドはバックエンドごとに `TEXT` / `JSONB` / `JSON` へマップ。NULL の意味論は正直：SQL `NULL` → `None`、保存された JSON `null` ドキュメント → `Some(Json::Null)`
- `bee_orm`：MySQL テーブルレベルの外部キー opt-in——`MigrateOptions { table_level_fk }` と `sync_with` / `create_table_with` / `add_missing_columns_with`；既定はオフで、既存の孤児行は黙ってスキップされず `ADD CONSTRAINT` が失敗します
- `bee_orm`：`Pool::connect_tls_with` で独自の `rustls::ClientConfig` を指定可能。`bee_orm::rustls` を再エクスポートしバージョン一致を保証（`connect_tls` は同梱 webpki ルートのまま）
- `bee_rust`：4 つの転送 feature——`orm-sqlite` / `orm-postgres` / `orm-postgres-tls` / `orm-mysql` が `bee_rust` 経由で `bee_orm` バックエンドを転送（いずれも `full` に含まれません）
- `bee_cli`：`bee-rust migrate init` が `src/bin/bee_migrate.rs` を生成（既存ファイルは上書きしません）、`bee-rust migrate run` が `cargo run --bin bee_migrate` で実行
- `bee_kv` / `bee_cache`：Redis バックエンドは切断から復帰——`ConnectionManager` がオンデマンドで（バックグラウンドスレッドなし）指数バックオフとジッター付きで再接続（切断に当たったコマンドはエラー、次は新しい接続を待機）
- `bee_kv` / `bee_cache`：memcached バックエンド（bee_kv の `MemcacheStore`、bee_cache の `MemcacheCache`）；`incr` はカウンタを先に作成してから増減、符号なしカウンタは 0 で止まり、TTL 0 は削除

### 変更
- bee_orm のマイグレーション、リレーション（many-to-many を含む）、`bee-rust migrate` サブコマンド、Redis / Memcached バックエンド、`bee_rust` の ORM 転送 feature は、ドキュメント上もはや「計画中」ではありません
- ドキュメント上、search / graph / tsdb ドライバは「計画中 / trait のスタブ」から実装済み（opt-in feature）へ改め、旧例の型名と接続方式も修正（存在しない `ElasticsearchEngine` / `Neo4jDB`、誤った `bolt://`）

## [1.1.5] — 2026-09-25

### 追加
- 残り 11 言語の簡易版 crates.io README：`docs/crates-readme.{ja,ko,ru,de,fr,es,pt,hi,ar,bn,id}.md`。crates.io ページ上部の言語切り替えは、リポジトリの完全版 README ではなくこれらのファイルを指すようになり、どの言語でも同じ開発者向けの短い文書が得られます。

## [1.1.4] — 2026-09-25

### 変更
- crates.io ページ（`docs/crates-readme.md`）を中英二言語に変更：英語が上、中国語が下。crates.io は 1 クレートにつき 1 つの README しか描画できず、ページ内の言語切り替えもないため、英語を最初の画面に置きつつ中国語も同じページに残しています。

## [1.1.3] — 2026-09-25

### 追加
- crates.io ページ（`docs/crates-readme.md`）に 13 言語の切り替えリンクを追加（リポジトリ内の各言語 README へ）

### 修正
- `docs/api.*`：11 の翻訳に中国語原版（`api.md`）へのリンクが欠けていた
- `docs/CHANGELOG.zh.md` と `docs/CONTRIBUTING.zh.md` は、それぞれのドキュメント群で唯一セルフリンクを持たないファイルだった

## [1.1.2] — 2026-09-24

### 追加
- `docs/crates-readme.md`：crates.io ページ専用の README——インストール、実行可能なサンプル（`examples/hello` から取得、E2E テストでカバー）、feature フラグ表、サブクレート一覧
- `scripts/publish.sh`：ワークスペースのクレートを 1 つずつ公開し、アップロード済みのものはスキップ、レート制限時は crates.io が返す再試行時刻まで待機

### 修正
- テストスイートがコンパイルできなかった（`cargo test --workspace` が main で失敗）：`bee_router` の統合テストで `Submit` に `Serialize` が欠落（`Json` レスポンスとして返すため）、2 つのヘルパーに `Router::build()` が欠落、8 箇所の `status_line` 呼び出しに `&` が欠落
- `hello` サンプルのテストが誤った `CARGO_BIN_EXE` 名を参照——バイナリターゲットはハイフンを保持する（`CARGO_BIN_EXE_hello-bee`）
- `hello` のテンプレート自動エスケープテストが `&#39;` を検証していたが、tera は `&#x27;` を出力する。エスケープ動作自体は正しかった
- `bee_cli` の Clippy `manual_split_once` / `manual_range_contains` lint、`bee_router` 統合テストの未使用 import

### 変更
- すべてのクレートが `readme` と `repository` メタデータを持つように——以前は crates.io ページに README が表示されず、6 つのクレートは `repository` を完全に欠いていた
- `examples/hello` を `publish = false` に設定：E2E テストハーネスとしてワークスペースに残るが、crates.io には公開されない

## [1.0.6] — 2026-08-07

### 追加
- `bee_cli` の実装：`new`（プロジェクトのスキャフォールディング）、`generate controller/model`、`--watch` によるホットリロード付き `run`、`pack`（release ビルド + `dist/` へのコピー）
- スキャフォールディングとコード生成の CLI ユニットテスト（新規 7 テスト）

### 修正
- `bee_rust::init()` を `logs` feature の背後にゲート——feature を絞ったビルド（例：`--no-default-features --features kv`）が再びコンパイル可能に
- `bee_kv::InMemoryKvStore::exists` の Clippy `unnecessary_map_or` lint
- `rustfmt.toml` から stable で黙って無視されていた nightly 専用オプションを削除。ワークスペースは `cargo fmt --all --check` をパスするように
- `bee_cli` バイナリに `doc = false` を設定し、`bee_rust` との rustdoc 出力ファイル名の衝突を解消
- `hello` サンプルのポートが `PORT` 環境変数で設定可能に

### 変更
- `bee-rust migrate` が「未実装」を報告し、非ゼロで終了するように（計画中）
- README / README.en を実際の CLI の動作に合わせて更新

## [1.0.4] — 2026-07-29

### 追加
- `security-rust` によるセキュリティ攻撃検知フィルタ（27 検出器）
- XSS、SQL インジェクション、コマンドインジェクション、パストラバーサルをカバーする `SecurityFilter`
- `bee_rust` と `bee_router` に `security` feature フラグ

### 変更
- README にセキュリティ feature のドキュメントを追加
- README に投げ銭サポートのセクションを追加（WeChat Pay / Alipay）

### 修正
- Rust 2024 edition 向けの `bee_template` の Tera 生識別子構文

## [1.0.3] — 2026-07-29

### 追加
- 13 個の crate からなる初期ワークスペース構造
- `Controller` trait と `Router` による MVC ルーティング
- `QuerySet` ビルダーと `Model` 派生マクロを備えた ORM
- Redis と Memory バックエンドを備えた KV/Cache の trait 抽象
- Memory/Redis バックエンドによるセッション管理
- INI/YAML/ENV 対応とホットリロードを備えた設定管理
- Tera によるテンプレートレンダリング
- tracing 統合によるログ
- CLI のスキャフォールディングとコード生成
- 検索、グラフ、時系列エンジンの trait スタブ（ドライバは計画中）

[1.0.4]: https://github.com/erikwang2013/bee-rust/compare/v1.0.3...v1.0.4
[1.0.3]: https://github.com/erikwang2013/bee-rust/releases/tag/v1.0.3
