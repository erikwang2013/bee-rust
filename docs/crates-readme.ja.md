<!-- Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz -->
# BeeRust

[简体中文](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.md) · [English](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.md) · [한국어](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ko.md) · [Русский](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ru.md) · [Deutsch](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.de.md) · [Français](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.fr.md) · [Español](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.es.md) · [Português](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.pt.md) · [हिन्दी](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.hi.md) · [العربية](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ar.md) · [বাংলা](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.bn.md) · [Bahasa Indonesia](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.id.md) · [日本語](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ja.md)

Rust 製の本番向け Web フレームワーク。Go の Beego の設計哲学を、Rust らしい trait / macro / 型システムで表現し直したものです。

MVC コントローラ · 名前空間ルーティング · フィルタチェーン · ORM · ストレージエンジンの統一 trait 抽象

## インストール

```bash
cargo add bee_rust
```

または `Cargo.toml` に記述：

```toml
[dependencies]
bee_rust = "1.8.1"
tokio = { version = "1", features = ["full"] }
axum = "0.8"
```

既定の `full` feature は `router` + `orm` + `kv` + `config` + `logs` + `cache` + `session` + `security` + `template` を有効にします。

## クイックスタート

```rust
async fn health() -> &'static str {
    "OK"
}

#[tokio::main]
async fn main() -> bee_rust::Result<()> {
    let _log_handle = bee_rust::init()?;

    let router = bee_rust::bee_router::Router::new()
        .ns("/api/v1", |ns| ns.get("/health", health));

    let listener = tokio::net::TcpListener::bind("0.0.0.0:8080").await?;
    axum::serve(listener, router.build()).await?;
    Ok(())
}
```

```bash
cargo run
curl http://localhost:8080/api/v1/health    # OK
```

完全に動作するプロジェクトは [examples/hello](https://github.com/erikwang2013/bee-rust/tree/main/examples/hello) にあります（E2E テスト付き）。

## Feature フラグ

`search`、`graph`、`tsdb` はデフォルトの `full` セットに含まれます。各ストレージドライバーは引き続き feature ごとに有効化します。

| Feature | 読み込まれるもの | 説明 |
|---------|-----------|-------|
| `full` *(既定)* | router, orm, kv, config, logs, cache, session, security, template, search, graph, tsdb | オールインワン |
| `router` | bee_router, bee_session, bee_template, bee_config, bee_logs | Web コア：ルーティング + コントローラ + フィルタチェーン + 冪等リプレイ |
| `orm` | bee_orm, bee_config, bee_cache | `#[derive(Model)]` + QuerySet + CRUD + プール + トランザクション + マイグレーション + リレーション |
| `orm-sqlite` / `orm-postgres` / `orm-postgres-tls` / `orm-mysql` | bee_orm backend | `bee_rust` 経由で `bee_orm` バックエンドを転送（`full` には含まれない） |
| `orm-chrono` / `orm-rust_decimal` | bee_orm type mapping | `chrono` / `rust_decimal` フィールド型を `bee_rust` 経由で転送（`full` には含まれない） |
| `kv` | bee_kv | KV 抽象 |
| `cache` | bee_cache, bee_config | キャッシュ抽象 + `ProtectedCache`（singleflight、ネガティブキャッシュ、TTL ジッター） |
| `session` | bee_session, bee_cache | セッション（Memory/Redis 実装済み、Cookie/Database 計画中） |
| `config` | bee_config | INI + ホットリロード |
| `logs` | bee_logs | レベル別ログ + tracing |
| `template` | bee_template | tera テンプレート |
| `security` | bee_router/security | 32 種の攻撃検知フィルタ |
| `search` | bee_search | Elasticsearch / OpenSearch / ClickHouse |
| `graph` | bee_graph | Neo4j / NebulaGraph / ArangoDB |
| `tsdb` | bee_tsdb | InfluxDB / Apache IoTDB / QuestDB |

最小構成（ORM もデータベースドライバも不要）：

```toml
bee_rust = { version = "1.8.1", default-features = false, features = ["router", "logs", "config"] }
```

## サブクレート

本フレームワークは独立して使えるクレート群で構成され、`bee_rust` はそれらを必要に応じて再エクスポートする単一の入口です。

| Crate | 機能 | Beego 対応 |
|-------|--------------|-------------------|
| `bee_rust` | メタクレート、単一の入口 | — |
| `bee_router` | ルーティング + コントローラ + `Context` + フィルタ + コントローラマウント（`Router::context` / `ns.controller`）+ Cookie オプション + opt-in GET/HEAD レイテンシ予算 + 冪等リプレイミドルウェア（`Router::idempotency(IdempotencyConfig::new(cache))`：`Idempotency-Key`、Host/Auth/Cookie/Accept/Content-Type/body を含むハッシュ化スコープ付きキャッシュキー、2xx リプレイ（`Cache-Control` no-store/private/no-cache はスキップし `Age` は除去）、400/409/413、`cache_timeout`） | `server/web`, `context` |
| `bee_orm` | ORM + QuerySet + CRUD + コネクションプール + プール状態 / スロークエリ計測 + 非破壊マイグレーション + belongs_to/has_many リレーション + `#[bee(shard_key)]` / 並行同期による key-required シャーディング + `CheckedConn` が `Db` を実装（`begin()` トランザクション内で Model/QuerySet 操作を実行、drop でロールバック：SQLite は同期、PG/MySQL は Tokio ランタイム上でベストエフォート、MySQL はプールリセットでフォールバック）；MySQL は複数ステートメント操作を単一ロックで直列化 | `client/orm` |
| `bee_config` | 設定 + ホットリロード | `client/config` |
| `bee_logs` | ログ | `logs` |
| `bee_cache` | キャッシュ抽象 + `ProtectedCache` cache-aside `get_or_load`（キー単位の singleflight、ネガティブキャッシュ既定 30s、TTL ジッター既定 ±10%、キー単位で直列化される `invalidate`（エポックの代わりに実行中の singleflight を終了）、予約済み `bee:protect:` 名前空間） | `client/cache` |
| `bee_session` | セッション管理 （Memory/Redis 実装済み、Cookie/Database 計画中） | `server/web/session` |
| `bee_template` | テンプレートレンダリング | — （拡張） |
| `bee_kv` | KV/キャッシュ抽象 + 実 Redis プール & ロック + status / 設定可能なタイムアウト / watchdog / 上限付き acquire / TLS·ACL / Sentinel·Cluster | `client/cache` （拡張） |
| `bee_search` | 検索 / 分析エンジン | — （新規） |
| `bee_graph` | グラフデータベース | — （新規） |
| `bee_tsdb` | 時系列データベース | — （新規） |
| `bee_cli` | スキャフォールディング / コード生成 / 開発ランナー | `bee` ツール |

これらは個別に依存することもできます。たとえば Elasticsearch クライアントだけを使う場合：

```toml
bee_search = { version = "1.8.1", features = ["elasticsearch"] }
```

## 対応データベース

| 種別 | データベース | Crate | Feature |
|------|-----------|-------|---------|
| リレーショナル | SQLite / PostgreSQL / MySQL 5.7–9.x / MariaDB 10.11+ / TiDB | `bee_orm` | `sqlite` / `postgres` / `postgres-tls` / `mysql` |
| KV / キャッシュ | Redis（TLS / ACL / Sentinel / Cluster）/ Memcached | `bee_kv` · `bee_cache` | `redis` / `redis-tls` / `redis-sentinel` / `redis-cluster` / `memcached` / `memcache` |
| 検索 / 分析 | Elasticsearch / OpenSearch / ClickHouse | `bee_search` | `elasticsearch` / `opensearch` / `clickhouse` |
| グラフ | Neo4j / NebulaGraph / ArangoDB | `bee_graph` | `neo4j` / `nebulagraph` / `arangodb` |
| 時系列 | InfluxDB / Apache IoTDB / QuestDB | `bee_tsdb` | `influxdb` / `iotdb` / `questdb` |

## 動作環境

- Rust 1.80+ (MSRV)
- edition 2024

## リンク

- **API ドキュメント**: [docs.rs/bee_rust](https://docs.rs/bee_rust)
- **リポジトリ**: [github.com/erikwang2013/bee-rust](https://github.com/erikwang2013/bee-rust)
- **完全な API リファレンス（13 言語）**: [docs/](https://github.com/erikwang2013/bee-rust/tree/main/docs)

## ライセンス

Apache-2.0
