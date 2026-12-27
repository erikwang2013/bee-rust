<!-- Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz -->
# Beerust API リファレンス

[简体中文](api.md) · [English](api.en.md) · [한국어](api.ko.md) · [Русский](api.ru.md) · [Deutsch](api.de.md) · [Français](api.fr.md) · [Español](api.es.md) · [Português](api.pt.md) · [हिन्दी](api.hi.md) · [العربية](api.ar.md) · [বাংলা](api.bn.md) · [Bahasa Indonesia](api.id.md) · [日本語](api.ja.md)

README に戻る：[README](README.ja.md)。

このドキュメントは Beerust フレームワークの API リファレンスです：各モジュールの使い方、コード例、インターフェースの説明。

## Web コア（bee_router）

### コントローラの定義

```rust
use async_trait::async_trait;  // Cargo.toml に async-trait = "0.1" を追加
use bee_rust::bee_router::context::RouterError;
use bee_rust::prelude::*;

// コントローラを定義
struct UserController;

#[async_trait]
impl Controller for UserController {
    async fn handle(&self, ctx: &mut Context) -> Result<(), RouterError> {
        ctx.json(&serde_json::json!({"users": []}))
    }
}
```

### ルーターへのコントローラーマウント

`Router::context(ContextConfig::new(cache, templates))` でパイプライン資源を与え、`ns.controller(path, ctrl)` でコントローラーをマウント（全 HTTP メソッド）すると、Session 復元、フィルター、`prepare` / `handle` / `finish`、Session 保存 / `Set-Cookie` が実行されます。`ContextConfig` は TTL・フィルター・`CookieOptions`（`Secure` / `SameSite` / `Path`）を持ちます。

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


### ルートの登録

```rust
// handler は axum handler——ステートなしなら通常の async fn
async fn list_users() -> &'static str { "[]" }
async fn create_user() -> &'static str { "created" }

// ルートの登録
let router = Router::new()
    .ns("/api/v1", |ns| {
        ns.get("/users", list_users)
          .post("/users", create_user);
    });
```

> パス構文は axum 0.8 準拠：動的セグメントは `{name}`（例：`/users/{id}`）。`:name` は build 時に panic（実測）。`ns` プレフィックスはグループ内パスとそのまま連結：`ns("/api/v1", …)` + `/users` → `/api/v1/users`。空プレフィックス（`ns("", …)`）も有効で、グループ内パスがそのまま全体パスになります。

### ステート付き handler

handler は axum handler です：共有ステートは `State` で注入し `Router::with_state` で組み立てます（`axum` は直接依存が必要——CLI スキャフォールドの Cargo.toml には含まれます）。ステートなしのルートは `build()`；handler が `State` を取る場合は `axum::serve` の前に必ず `with_state`。典型的な `Pool + Cache` の形：

```rust
use std::sync::Arc;
use axum::extract::State;
use bee_rust::bee_cache::MemoryCache;
use bee_rust::bee_orm::pool::sqlite::Pool;
use bee_rust::prelude::*;

#[derive(Model)]
#[bee(crate = "bee_rust::bee_orm", table = "users")]  // bee_rust のみに依存する場合の書き方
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
    let users = User::query().all(&state.pool).await.map_err(|e| e.to_string())?;  // クエリ 1 回
    Ok(format!("{} users", users.len()))
}

let app = Router::new()
    .ns("/api/v1", |ns| ns.get("/users", list_users))
    .with_state(AppState { pool, cache: Arc::new(MemoryCache::new()) });
```

### Context API

**Context が提供するもの：**
- `ctx.json()` / `ctx.text()` / `ctx.html()` — レスポンス出力
- `ctx.redirect()` — リダイレクト
- `ctx.abort()` — リクエストの中断
- `ctx.session` — セッションへのアクセス

### レイテンシ予算とキャッシュフォールバック

`Router::latency` は opt-in の GET/HEAD レイテンシ予算です。既定の合計は **6 ms**：ハンドラ用の 4 ms にキャッシュフォールバック用の 2 ms のリザーブを加えたもので、10 ms P99 目標に対してスケジューリングの余裕を残します；`.deadline(10ms)` で上書きできます。期限切れ時はキャッシュを読み、`X-Bee-Cache: stale` / `Age` 付きで公開レスポンスを再生するか、504 `"request timed out"` + `X-Bee-Deadline: exceeded` を返します。書き込みメソッドはこの予算の対象外で、既存の 30 秒/408 の動作を維持します。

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

キャッシュ契約：
- 保存されるのは **GET 200** レスポンスのみです；`Cache-Control` に `public` を含み、`private` / `no-store` / `no-cache` を含まず、`Set-Cookie` も `Vary` もなく、ボディの `size_hint().exact()` が 64 KiB 以下である必要があります。HEAD は GET のキーを再利用しますが、保存はしません。
- `Authorization` / `Range` / `Cache-Control: no-store` / `no-cache` を含むリクエストはキャッシュをバイパスし、タイムアウト時は 504 を返します。
- TTL は設定値とレスポンスの `max-age` の小さい方です；書き込みがキャッシュを無効化することはないため、レスポンスは最大 1 TTL まで古い可能性があります。
- タイムアウトした GET は**上限付きバックグラウンドタスク**（既定 128；`background_limit(0)` で無効化）で継続し、次のリクエストのためにキャッシュを温めます。
- デッドラインが制限するのはレスポンスであり、サーバー側の処理ではありません：SQLite/Postgres/MySQL/Redis の処理はキャンセルされません。ロングポーリング、SSE、ダウンロードのルートは `latency` を**使わない** Router を使ってください。
- `LatencyStats::snapshot()` はリクエスト数 / タイムアウト数 / フォールバックヒットに加え、P50/P99 のバケット上限と正確な `max_us` を報告します。

### 冪等性 / リプレイ

`Router::idempotency(IdempotencyConfig::new(cache))` は `Idempotency-Key` ヘッダを持つ非 `GET`/`HEAD` リクエスト向けの opt-in ミドルウェアです。ヘッダのないリクエストはそのまま通ります。キーは境界で検証され、1〜128 文字の ASCII 英数字または `-_.` のみ有効です。不正なキーはハンドラを実行せず `400` を返します。キャッシュキーはメソッド、パス/クエリ、`Host`、`Authorization`、`Cookie`、`Accept`、`Content-Type`、冪等キー、リクエストボディから計算される不透明なハッシュです。

リクエストボディはハッシュ計算のため `max_request_body`（既定 2 MiB）までバッファされ、そのままハンドラへ渡されます。上限超過や読み取り失敗はハンドラを実行せず `413` と `x-bee-idempotency: body-too-large` を返します。完了した `2xx` レスポンスでボディの正確なサイズが `max_body`（既定 1 MiB）以下なら `ttl`（既定 24h）保存されます。`Set-Cookie` または `Vary` を含むレスポンス、および `Cache-Control` に `no-store`・`private`・`no-cache` ディレクティブを含むレスポンスはキャッシュされません。保存前に hop-by-hop ヘッダ、`Content-Length`、`Date`、`Age` を除去し、リプレイ時はボディとヘッダを再構築して `x-bee-idempotency: replayed` を付与します。デコード時は `Set-Cookie` や `Vary` を含むキャッシュエントリを拒否し、ミスとして扱います。同一プロセス内で実行中のキーに重複リクエストが来ると、`409` と `x-bee-idempotency: in-progress` を返します。RAII ガードが完了・panic・drop 時にキーを解放します。キャッシュの get/set は `cache_timeout`（既定 2s）で制限されます（get のタイムアウト/エラーはミス扱い、set のタイムアウト/エラーはキャッシュをスキップ）。このレイヤーはルーターの 30s タイムアウト内にあり、`latency` は引き続き最外層です。

設定ビルダー：`.ttl(Duration)`（1s 以上）、`.max_body(usize)`、`.max_request_body(usize)`、`.cache_timeout(Duration)`（0 より大きい）。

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

> 制限：重複実行中のガードはプロセス単位です。キャッシュを共有する複数プロセス間の重複は競合し得ます（共有ロックかキーによるルーティングを使用）。キャッシュされるのは `Set-Cookie`/`Vary` がなく、`Cache-Control` に `no-store`/`private`/`no-cache` ディレクティブもない `2xx` レスポンスのみです。

## セキュリティ検知（`security` feature）

[security-rust](https://crates.io/crates/security-rust) に基づく攻撃検知フィルタ。XSS、SQL インジェクション、コマンドインジェクション、SSRF など 32 種類の攻撃タイプをカバーします：

```rust
use bee_rust::prelude::*;

let security = SecurityFilter::new();  // 32 個の検出器をすべて有効化
```

`Cargo.toml` で有効化：
```toml
bee_rust = { features = ["security"] }
```

## ORM（bee_orm）

> `bee_rust` のみに依存する場合：モデルに `#[bee(crate = "bee_rust::bee_orm")]` を付ける（推奨）か、モジュール先頭で `use bee_rust::bee_orm;`——展開は既定で `bee_orm::…` パスを出力するため、どちらかで解決できます。他の `bee_orm::` パスは `bee_rust::bee_orm::` に置き換え（以下は `bee_orm` 直接依存の書き方）。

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
    let pool = Pool::connect("app.db", 8)?;      // sqlite / postgres / mysql は同じ形

    // スキーマ — migrate::sync がモデルメタデータから非破壊 DDL を生成
    migrate::sync::<User, _>(&pool).await?;
    migrate::sync::<Post, _>(&pool).await?;

    // INSERT——insert() は影響行数を返す
    let user = User { id: 0, name: "alice".into(), age: Some(30), active: true, created_at: 0, deleted: false, cache: vec![] };
    user.insert(&pool).await?;

    // SELECT — チェーン式フィルタ + 実行：all / one / count / exists / sum / avg
    let alice = User::query().filter_eq("user_name", "alice")?.one(&pool).await?.expect("inserted above");
    let adults = User::query().filter_gt("age", 18)?.order_by("id").limit(20).all(&pool).await?;
    let total = User::query().filter_lt("age", 65)?.count(&pool).await?;
    let any = User::query().filter_contains("user_name", "a")?.exists(&pool).await?;
    let avg_age = User::query().avg(&pool, "age").await?;

    // リレーション — children が has_many、belongs_to が親行；FK 強制時は子を先に削除
    Post { id: 0, user_id: Some(alice.id), title: "hello".into(), deleted: false }.insert(&pool).await?;
    let posts = rel::children::<Post, User, _>(&pool, &alice).await?;
    let author = rel::belongs_to::<User, _>(&pool, alice.id).await?;
    let matching = Post::query().filter_in("title", &[Value::Text("hello".into())])?.all(&pool).await?;

    // UPDATE / DELETE — delete はソフト削除（フラグ反転）。with_deleted() / hard_delete() で回避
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

    // トランザクション — `get()` で接続を保持；`CheckedConn` は `Db` を実装（sqlite 呼び出しは同期）
    let conn = pool.get()?;
    conn.begin()?;
    conn.execute("INSERT INTO users (user_name, active) VALUES (?, ?)", &[Value::from("carol"), Value::from(true)])?;
    conn.commit()?;

    Ok(())
}
```

> トランザクション：`CheckedConn` は `bee_orm::Db` を実装するようになったため、`Model` / `QuerySet` 呼び出しは取り出したトランザクション接続上で実行されます：`user.insert(&conn).await?`、`User::query().one(&conn).await?`、`user.create(&conn).await?` はいずれもトランザクション内で実行されます。トランザクション途中で `CheckedConn` を drop するとロールバックされます：SQLite は同期的に `ROLLBACK` を実行；PostgreSQL/MySQL は現在の Tokio ランタイム上でベストエフォートの `ROLLBACK` を spawn します（ランタイムがない場合、MySQL はプールの check-out 時リセットにフォールバック）；トラッキング対象は `begin()` で開始したトランザクションのみです。MySQL の `CheckedConn` は内部の非同期ミューテックスを使用し複数文の操作を直列化します；SQLite の `CheckedConn` の `Db` 呼び出しは引き続き同期・ブロッキングです。

> 書き込みは 2 形態：`insert()` は影響行数（`u64`）を返し、`create()` は挿入して行を読み直し、`auto` 主キー / 既定値が入ったインスタンスを返します（読み直せない場合は `NotFound`）——主キーが必要な場面は `create()` を（下の m2m 例）。

> マイグレーションが利用可能に：`bee_orm::migrate`（`create_table` / `add_missing_columns` / `sync`）が方言ごとの DDL を生成——テーブル作成と不足カラムの追加のみで、削除・変更は行いません。リレーション読み取りは `belongs_to`、has_many（`children*`）、many-to-many（`m2m`）に対応。`#[bee(fk = …)]` は外部キー DDL を生成します：postgres と sqlite（bundled ビルド）は強制、mysql はテーブルレベルの外部キーを opt-in で有効化できます（下記）。
>
> インデックス: `#[bee(index)]` / `#[bee(unique)]` が `Model::indexes()` の `IndexDef` を生成し、`create_table` / `sync` / `add_missing_columns` が `{table}_{column}_idx` / `_uniq` を作成（SQLite/Postgres `IF NOT EXISTS`、MySQL `information_schema.statistics`）。
>
> 安全性: `order_by` は `column [ASC|DESC]` を検証；`filter_contains` は `%`/`_`/`!` をエスケープ（`ESCAPE '!'`）；実行 SQL は `LIMIT`/`OFFSET` をパラメータ化；SQLite は `busy_timeout=5s` + WAL；Postgres は未対応型/デコード失敗を `QueryError` に。

### 多対多（`m2m`）

構造体レベルで `#[bee(m2m(Target))]` を宣言；join テーブルは `create_table` / `sync` が作成します（先に対象モデル、次に宣言側を同期）：

```rust
use bee_orm::m2m;

#[derive(Model)]
#[bee(table = "users")]
#[bee(m2m(Tag))]                             // join テーブル user_tag、列 user_id / tag_id
struct User {
    #[bee(pk, auto)]
    id: i64,
    name: String,
}

migrate::sync::<Tag, _>(&pool).await?;       // まず対象モデル
migrate::sync::<User, _>(&pool).await?;      // 宣言側が join テーブルを作成

// create() は挿入してインスタンスを読み直す（auto 主キー入り）——そのままリレーション操作へ
let user = User { id: 0, name: "alice".into() }.create(&pool).await?;
let tag = Tag { id: 0, name: "rust".into() }.create(&pool).await?;

m2m::attach::<User, Tag, _>(&pool, &user, &tag).await?;   // attach 重複 -> 複合主キーエラー
let tags = m2m::related::<User, Tag, _>(&pool, &user).await?;
m2m::detach::<User, Tag, _>(&pool, &user, &tag).await?;   // 冪等：2 回目の呼び出しは 0 行
```

> 名称の上書き：`#[bee(m2m(Tag, table = "user_tag", local = "user_id", foreign = "tag_id"))]`；join テーブルは `create_table` / `sync` でのみ作成され、`add_missing_columns` は触れません。

### JSON 列

`serde_json::Value` フィールドは sqlite `TEXT` / postgres `JSONB` / mysql `JSON` にマップされます：

```rust
#[derive(Model)]
#[bee(table = "docs")]
struct Doc {
    #[bee(pk, auto)]
    id: i64,
    body: serde_json::Value,           // 必須
    extra: Option<serde_json::Value>,  // nullable
}
```

> NULL の意味論：SQL `NULL` は `None` に、保存された JSON `null` ドキュメントは `Some(Json::Null)` にデコードされます——両者は異なります。

### MySQL テーブルレベルの外部キー（opt-in）

> MySQL 9 と MariaDB 10.11+ はカラムレベルの `REFERENCES` を強制します。MySQL 5.7/8.x は解析して無視します。参照先テーブルを先に作成してください。

```rust
use bee_orm::{MigrateOptions, migrate};

let opts = MigrateOptions { table_level_fk: true };       // mysql のみ
migrate::sync_with::<User, _>(&pool, opts).await?;
```

> 有効にすると新規テーブルと追加カラムにテーブルレベルの `FOREIGN KEY` が付きます（制約名 `{table}_{column}_fk`）；既存の孤児行があると `ADD CONSTRAINT` が失敗します（黙ってスキップせず、既存カラムの retrofit も行いません）；pg / sqlite ではこのオプションは無効です（inline が既に強制）。

### postgres TLS

```rust
use bee_orm::pool::postgres::Pool;

// connect_tls は同梱の webpki ルートを使用；独自の rustls 設定には connect_tls_with：
let pool = Pool::connect_tls_with(dsn, 8, my_rustls_config)?;
// my_rustls_config: bee_orm::rustls::ClientConfig（再エクスポート、crate と同じバージョン）
```

### 日付と Decimal 型

日付と Decimal フィールドは feature で制御します：`bee_orm` で `chrono`（`NaiveDate` / `NaiveDateTime` / `DateTime<Utc>`）と `rust_decimal`（`Decimal`）を有効化；`bee_rust` 経由では転送 feature `orm-chrono` / `orm-rust_decimal` が対応します。

```rust
use chrono::NaiveDateTime;
use rust_decimal::Decimal;

#[derive(Model)]
#[bee(table = "events")]
struct Event {
    #[bee(pk, auto)]
    id: i64,
    at: NaiveDateTime,      // NaiveDate -> Date、DateTime<Utc> -> DateTimeTz
    amount: Decimal,        // -> Decimal（3 バックエンド共通）
}

// 書き込み：フィールドは対応する Value 変体に；読み込み：セルは serde で復元
let at = "2026-10-06T12:00:00".parse::<NaiveDateTime>().expect("valid");
let amount = "1.50".parse::<Decimal>().expect("valid");
Event { id: 0, at, amount }.insert(&pool).await?;
let back = Event::query().all(&pool).await?;   // 「1.50」は数値として等しく往復
```

> 対応：`NaiveDate` / `NaiveDateTime` / `DateTime<Utc>` / `Decimal`。範囲外——マクロは SQL マッピングを出しません。`#[bee(sql_type = "…")]` が逃げ道です：`NaiveTime` / `DateTime<Local>` / `FixedOffset` / 素の `DateTime`、およびナノ秒精度。
> 保存形式：sqlite は常に TEXT（`typeof(col)` は `text`。Decimal も同様——DECIMAL 宣言は NUMERIC アフィニティになり「1.50」を REAL 1.5 に吞みます）；mysql は `datetime(6)` / `timestamp(6)` でマイクロ秒保持——TIMESTAMP は UTC として読み戻し（RFC3339 の `Z` 付き。厳密な往復にはセッションタイムゾーン UTC が前提）、DATETIME は naive のまま接尾辞なし、列型で分派；pg の `timestamptz` は UTC に正規化。
> 精度の天井：pg の `numeric` は有効桁 29 を超えると `NULL` で読み戻り（ネイティブ FromSql が拒否）；mysql はテキスト経由なので超過分はデコード時に serde でエラー；金額には `#[bee(sql_type = Raw("decimal(12,2)"))]` を推奨。
> コンパイル時契約：feature を切ると日付フィールドのモデルは E0277（`Value: From<NaiveDate>` 未充足）で失敗——黙って誤った列にはなりません。

### シャーディング（bee_orm）

key-required なデータベース/テーブルシャーディング。`#[bee(shard_key)]` はルーティングフィールドをマークし、derive が `Model::shard_key()` を生成します；`ShardedPools::for_model` はインスタンスを直接ルーティングし、`for_key` は引き続き値を受け取ります。クエリにはシャードキーが必要です。シャードキーはルーティング前に呼び出し側が指定する必要があります：`auto` / `auto_now_add` / `auto_now` フィールドはマクロに拒否され、`None` / `NULL` はキーなしと見なされます（`for_model` は `ShardError` を返します）。ルーティングは単一の複合インデックス `hash % (db_shards * table_shards)` を使うため、すべてのデータベース/テーブルの組に到達できます；クロスシャードのクエリ、JOIN、トランザクションはサポートしません。物理テーブル名は SQL に埋め込む前に `[A-Za-z_][A-Za-z0-9_]*` で検証されます。`ShardedPools::all_shards()` / `pools()` / `pool(index)` は基盤となるプールを運用および同一シャード内トランザクション向けに公開します；ルーティングには引き続き `for_key` / `for_model` が必要です。`sync_all` はすべてのプール × テーブルシャードを直列にマイグレーションします；`sync_all_parallel` はそれらのターゲットを並行実行します（適用済みの DDL はロールバックされません）。シャーディングの誤用は `OrmError::ShardError` を返し、`OrmError` は `#[non_exhaustive]` です。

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

### プール状態とスロークエリ

3 つのバックエンドはすべて `PoolStatus { max_size, size, available }` を返します；mysql は統計を公開しないため、後ろの 2 つは `None` です。`TimedDb` は任意の `Db` をラップし、`query` / `execute` または `insert_returning` / `insert_returning_auto` の読み戻しがしきい値以上かかったときにコールバックします；読み戻しの値はそのまま転送され、計測のみ行われます。

```rust
use std::time::Duration;
use bee_orm::{Db, TimedDb};

let db = TimedDb::new(pool, Duration::from_millis(200), |sql, elapsed| {
    eprintln!("slow ({elapsed:?}): {sql}");
});
let rows = db.query("SELECT ...", &[]).await?;
```

## 設定管理（bee_config）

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

> INI 読み込みは `[default]` を読み、`BEE_RUNMODE` または `[default]` の `runmode` が選ぶセクション（`[dev]` / `[prod]`）で上書きします；`#[config(crate = "…")]` で再エクスポート経由のパスを解決できます。

## ストレージエンジン

**KV/Cache：**
```rust
let kv = RedisStore::new("redis://localhost:6379").await?;
kv.set("key", "value").await?;
kv.expire("key", 60).await?;
let val = kv.get("key").await?;

// 上限付き待機の分散ロック；watchdog 版は TTL を更新します
let lock = kv.lock();
if let Some(guard) = lock.acquire("job", Duration::from_secs(10), Duration::from_secs(2)).await? {
    // ... work ...
    guard.release().await?;
}

// TLS / ACL：認証情報とスキームは URL に含まれます（feature `redis-tls`）
let kv = RedisStore::new("rediss://user:pass@redis.example:6380").await?;

// Sentinel / Cluster（features `redis-sentinel` / `redis-cluster`）
use bee_kv::{RedisSentinelStore, RedisClusterStore};
let kv = RedisSentinelStore::new("mymaster", &["redis://127.0.0.1:26379"], 16).await?;
let kv = RedisClusterStore::new(&["redis://127.0.0.1:7000"], 16).await?;

// memcached バックエンド（feature `memcached`）
let kv = MemcacheStore::new("127.0.0.1:11211")?;
```

> `RedisStore` は `deadpool-redis` プールを保持します：切断された接続は次回 checkout 時に交換され（recycle PING）、各コマンドは 30 秒で制限され、プール枯渇時は最大 30 秒待ってから失敗します。`bee_kv::RedisLock` は `SET NX PX` 取得と Lua compare-and-delete 解放を提供します；`acquire(key, ttl, wait)` は上限付き待機が尽きるまで最大 50ms 間隔で再試行し、`try_lock_with_watchdog` はバックグラウンドで TTL/3 ごとに TTL を更新します。`RedisOptions` はプールサイズと応答タイムアウトを設定し、`status()` / `RedisPoolStatus` はプールのスナップショットを読み取ります。`redis-tls` は URL に ACL 認証情報を含む `rediss://` を有効にします（`redis://user:pass@host`）。
>
> Sentinel / Cluster：`redis-sentinel` は `RedisSentinelStore` / `RedisSentinelCache` を提供し、`redis-cluster` は `RedisClusterStore` / `RedisClusterCache` を提供します。最初の Sentinel URL はマスター接続の ACL 認証情報、データベース、プロトコル、TLS も提供します；プールされた接続はロールチェックなしで PING リサイクルされるため、フェイルオーバー後に依然到達可能な旧マスターがサービスを続ける可能性があります。Cluster の `mget` / `mset` は順次の単一キーコマンドです（`CROSSSLOT` を回避）。また、クラスタのコマンドは `response_timeout` で制限されません。
>
> memcached：`incr` はまずカウンタを作成し（無ければ 0）、その後で増減します；カウンタは符号なしで、減算は 0 で止まります（Redis は負になります）；`expire(≤0)` は削除と同じです。

**キャッシュバックエンド（bee_cache）：**
```rust
use bee_cache::{Cache, RedisCache};

let cache = RedisCache::new("redis://localhost:6379").await?;  // feature `redis`
cache.set("k", b"v".to_vec(), Some(60)).await?;
let v = cache.get("k").await?;
```

> `MemcacheCache`（feature `memcache`）は同じインターフェース；TTL `Some(0)` は Redis バックエンドでは `DEL` を通ります（`SET … EX 0` は拒否されます）、memcached でも削除として扱われます（そちらでは 0 は無期限を意味します）；非数値への `incr` はシリアライズエラーです。

### ProtectedCache / キャッシュ三対策

`bee_cache::ProtectedCache` は任意の `Cache` を cache-aside 保護でラップします：`ProtectedCache::new(cache)`、`.negative_ttl(Duration)` は既定 30s（> 0）、`.ttl_jitter(f64)` は既定 0.10（0.0〜1.0）。

`get_or_load(key, ttl, loader)` の loader は `Future<Output = Result<Option<Vec<u8>>, CacheError>>` を返します。キーごとのプロセス内 singleflight（breakdown 対策）により同一キーの同時呼び出しは 1 回の loader 実行を共有します；`Ok(None)` は `negative_ttl` のネガティブマーカーを保存（penetration 対策）；正・負 TTL には ± jitter を付与（avalanche 対策）；キャッシュエラーは loader へフォールバックします（get エラーはミス、set/delete エラーは無視）。リーダーのキャンセルは待機者を起こし in-flight スロットを解放します；`Err` はキャッシュされず、リーダーと待機者の両方に伝播します。

キャッシュへの保存と `invalidate(key)` はキーごとに直列化されます（ストライプ化された非同期ロック）；`invalidate(key)` は値とネガティブマーカーを削除し（`NotFound` は無視、その他のエラーは伝播）、そのキーの進行中 singleflight を退役させるため、待機者は再試行し、無効化後に到着した呼び出しは新たにロードします。競合する保存が古いデータを書き戻すことはなく、無関係なキーは抑制されません。

予約キー名前空間：`bee:protect:val:<key>` / `bee:protect:neg:<key>`（生キャッシュの利用者、Session、latency には影響しません）。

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

> 制限：singleflight とキーごとの直列化状態はプロセス単位です。複数インスタンスでは `RedisLock` かスティッキールーティングを使用してください。

**検索エンジン（実装済み、opt-in）：**
```rust
use bee_search::SearchEngine;
use bee_search::elasticsearch::Elasticsearch;   // feature `elasticsearch` が必要
let engine = Elasticsearch::new("http://localhost:9200");   // 同期コンストラクタ（`?` 不要）
let result = engine.search("my_index", serde_json::json!({"query": {"match_all": {}}})).await?;
let page = engine.search_scroll("my_index", serde_json::json!({"query": {"match_all": {}}}), "5m").await?;
if let Some(scroll_id) = page.scroll_id {
    let next = engine.scroll(scroll_id).await?;
}
```

> ほかのドライバも同じ書き方で、いずれも opt-in です：`opensearch`, `clickhouse`（同名 feature）。 `search_scroll` / `scroll` は Elasticsearch / OpenSearch で利用可能；ClickHouse にスクロールカーソルはありません。

**グラフデータベース（実装済み、opt-in）：**
```rust
use bee_graph::{GraphDB, Vertex};
use bee_graph::neo4j::Neo4j;   // feature `neo4j` が必要
let db = Neo4j::new("http://localhost:7474")
    .with_basic_auth("neo4j", "password");   // 同期コンストラクタ（`?` 不要）
let v = db.add_vertex(Vertex {
    id: "p1".into(),
    label: "Person".into(),
    properties: [("name".to_string(), serde_json::json!("Alice"))].into_iter().collect(),
}).await?;
```

> ほかのドライバも同じ書き方で、いずれも opt-in です：`nebulagraph`, `arangodb`（同名 feature）。 Neo4j / ArangoDB は認証サーバー向けに `.with_basic_auth(user, pass)` をサポートします。

**時系列データベース（実装済み、opt-in）：**
```rust
use bee_tsdb::{Point, TimeSeriesDB};
use bee_tsdb::influxdb::InfluxDB;   // feature `influxdb` が必要
let tsdb = InfluxDB::new("http://localhost:8086")
    .with_token("my-api-token");   // 同期コンストラクタ（`?` 不要）
tsdb.write_point(Point {
    measurement: "cpu".into(),
    tags: [("host".to_string(), "srv1".to_string())].into_iter().collect(),
    fields: [("value".to_string(), serde_json::json!(0.85))].into_iter().collect(),
    timestamp: chrono::Utc::now(),
}).await?;
```

> ほかのドライバも同じ書き方で、いずれも opt-in です：`iotdb`, `questdb`（同名 feature）。 `InfluxDB` は `.with_token(token)` で v2 API トークンを送信；QuestDB `write_batch` はバッチ内の measurement/列集合の一致を要求します（不一致は `WriteError`）。

## Session

```rust
let cache = Arc::new(MemoryCache::new());
let mut session = Session::new(cache, Duration::from_secs(3600));
session.set("user_id", &"123")?;
let uid: String = session.get("user_id")?.unwrap();
```

> バックエンドは `bee_cache::Cache` を実装した任意のキャッシュです：`MemoryCache` / `RedisCache` / `MemcacheCache`。

## ログ

```rust
Logger::new()
    .level(Level::INFO)
    .output(Output::MultiFile("logs/"))
    .init()?;
```

## テンプレート

```rust
let engine = TemplateEngine::new("views/")?;
let result = engine.render("hello.html", &context! { name: &"World" })?;
// → "Hello, World!"
```

## CLI ツール

```bash
# プロジェクトを作成（実行可能なスキャフォールディングを生成：Cargo.toml + src/main.rs）
bee-rust new my-app

# コードを生成
bee-rust generate controller user
bee-rust generate model user --fields "name:string,age:int"

# 開発実行（--watch は src/ の変更を監視して自動再起動）
bee-rust run
bee-rust run --watch

# パッケージングしてデプロイ（cargo build --release + dist/ にコピー）
bee-rust pack

# データベースマイグレーション（対象クレートにエントリーポイントを生成して実行）
bee-rust migrate init    # src/bin/bee_migrate.rs を生成（既存ファイルは上書きしません）
bee-rust migrate run     # cargo run --bin bee_migrate
```

> 注記：`pack --target` パラメータは予約済みのインターフェースで、現在のパッケージング処理はターゲットプラットフォームを区別しません。
