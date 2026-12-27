<!-- Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz -->
# BeeRust

[简体中文](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.md) · [English](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.md) · [한국어](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ko.md) · [Русский](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ru.md) · [Deutsch](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.de.md) · [Français](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.fr.md) · [Español](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.es.md) · [Português](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.pt.md) · [हिन्दी](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.hi.md) · [العربية](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ar.md) · [বাংলা](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.bn.md) · [Bahasa Indonesia](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.id.md) · [日本語](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ja.md)

Rust-এর জন্য প্রোডাকশন-মানের ওয়েব ফ্রেমওয়ার্ক। এর ডিজাইন দর্শন Go-এর Beego থেকে নেওয়া, Rust-এর trait / macro / টাইপ সিস্টেমে নতুন করে প্রকাশ করা।

MVC কন্ট্রোলার · নেমস্পেস রাউটিং · ফিল্টার চেইন · ORM · স্টোরেজ ইঞ্জিনের উপর একীভূত trait বিমূর্তন

## ইনস্টল

```bash
cargo add bee_rust
```

অথবা `Cargo.toml`-এ লিখুন：

```toml
[dependencies]
bee_rust = "1.8.1"
tokio = { version = "1", features = ["full"] }
axum = "0.8"
```

ডিফল্ট `full` feature এগুলো চালু করে: `router` + `orm` + `kv` + `config` + `logs` + `cache` + `session` + `security` + `template`।

## দ্রুত শুরু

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

সম্পূর্ণ চালানোর যোগ্য প্রকল্প আছে [examples/hello](https://github.com/erikwang2013/bee-rust/tree/main/examples/hello)-তে (E2E টেস্ট সহ)।

## feature ফ্ল্যাগ

`search`, `graph` ও `tsdb` এখন ডিফল্ট `full` সেটের অংশ; তাদের স্টোরেজ ড্রাইভার এখনও feature অনুযায়ী চালু করতে হবে।

| Feature | যা যুক্ত করে | বিবরণ |
|---------|-----------|-------|
| `full` *(ডিফল্ট)* | router, orm, kv, config, logs, cache, session, security, template, search, graph, tsdb | সব একসাথে |
| `router` | bee_router, bee_session, bee_template, bee_config, bee_logs | Web কোর: রাউটিং + কন্ট্রোলার + ফিল্টার চেইন + idempotent রিপ্লে |
| `orm` | bee_orm, bee_config, bee_cache | `#[derive(Model)]` + QuerySet + CRUD + পুল + ট্রানজ্যাকশন + মাইগ্রেশন + রিলেশন |
| `orm-sqlite` / `orm-postgres` / `orm-postgres-tls` / `orm-mysql` | bee_orm backend | `bee_rust`-এর মাধ্যমে `bee_orm` ব্যাকএন্ড ফরওয়ার্ড করে (`full`-এ নেই) |
| `orm-chrono` / `orm-rust_decimal` | bee_orm type mapping | `bee_rust`-এর মাধ্যমে `chrono` / `rust_decimal` ফিল্ড প্রকার ফরওয়ার্ড করে (`full`-এ নেই) |
| `kv` | bee_kv | KV বিমূর্তন |
| `cache` | bee_cache, bee_config | ক্যাশে বিমূর্তন + `ProtectedCache` (singleflight, নেগেটিভ ক্যাশে, TTL জিটার) |
| `session` | bee_session, bee_cache | সেশন (Memory/Redis বাস্তবায়িত; Cookie/Database পরিকল্পনাধীন) |
| `config` | bee_config | INI + হট রিলোড |
| `logs` | bee_logs | স্তরভিত্তিক লগিং + tracing |
| `template` | bee_template | tera টেমপ্লেট |
| `security` | bee_router/security | ২৭ ধরনের আক্রমণ শনাক্তকরণ ফিল্টার |
| `search` | bee_search | Elasticsearch / OpenSearch / ClickHouse |
| `graph` | bee_graph | Neo4j / NebulaGraph / ArangoDB |
| `tsdb` | bee_tsdb | InfluxDB / Apache IoTDB / QuestDB |

সর্বনিম্ন কোর (ORM ও ডেটাবেস ড্রাইভার ছাড়া)：

```toml
bee_rust = { version = "1.8.1", default-features = false, features = ["router", "logs", "config"] }
```

## সাব-ক্রেট

এই ফ্রেমওয়ার্ক স্বতন্ত্রভাবে ব্যবহারযোগ্য ক্রেটের সমষ্টি; `bee_rust` হলো একক প্রবেশবিন্দু যা প্রয়োজন অনুযায়ী এগুলো re-export করে।

| Crate | কাজ | Beego-তে সমতুল্য |
|-------|--------------|-------------------|
| `bee_rust` | মেটা ক্রেট, একক প্রবেশবিন্দু | — |
| `bee_router` | রাউটিং + কন্ট্রোলার + `Context` + ফিল্টার + কন্ট্রোলার মাউন্টিং (`Router::context` / `ns.controller`) + কুকি অপশন + opt-in GET/HEAD লেটেন্সি বাজেট + idempotent রিপ্লে মিডলওয়্যার (`Router::idempotency(IdempotencyConfig::new(cache))`: `Idempotency-Key`, Host/Auth/Cookie/Accept/Content-Type/body সহ হ্যাশড স্কোপড ক্যাশে কী, 2xx রিপ্লে (`Cache-Control` no-store/private/no-cache বাদ দিয়ে এবং `Age` ছাঁটাই), 400/409/413, `cache_timeout`) | `server/web`, `context` |
| `bee_orm` | ORM + QuerySet + CRUD + কানেকশন পুলিং + পুল স্ট্যাটাস / ধীর-কোয়েরি টাইমিং + অবিনাশী মাইগ্রেশন + belongs_to/has_many রিলেশন + `#[bee(shard_key)]` সহ key-required শার্ডিং / সমান্তরাল sync + `CheckedConn` `Db` বাস্তবায়ন করে (`begin()` ট্রানজ্যাকশনের ভেতরে Model/QuerySet অপারেশন; drop-এ রোলব্যাক: SQLite সিঙ্ক, PG/MySQL Tokio রানটাইমে best-effort, MySQL পুল-রিসেট ফলব্যাক); MySQL একাধিক স্টেটমেন্ট অপারেশন একটি লকের অধীনে সিরিয়াল করে | `client/orm` |
| `bee_config` | কনফিগ + হট রিলোড | `client/config` |
| `bee_logs` | লগিং | `logs` |
| `bee_cache` | ক্যাশে বিমূর্তন + `ProtectedCache` cache-aside `get_or_load` (কী-ভিত্তিক singleflight, নেগেটিভ ক্যাশিং ডিফল্ট 30s, TTL জিটার ডিফল্ট ±10%, কী-ভিত্তিক সিরিয়াল `invalidate` (চলমান singleflight অবসর দেয়, epoch-এর পরিবর্তে), সংরক্ষিত `bee:protect:` নেমস্পেস) | `client/cache` |
| `bee_session` | সেশন ব্যবস্থাপনা (Memory/Redis বাস্তবায়িত; Cookie/Database পরিকল্পনাধীন) | `server/web/session` |
| `bee_template` | টেমপ্লেট রেন্ডারিং | — (বর্ধিত) |
| `bee_kv` | KV/ক্যাশে বিমূর্তন + প্রকৃত Redis পুল ও লক + status / কনফিগারযোগ্য টাইমআউট / watchdog / সীমিত-অপেক্ষার acquire / TLS·ACL / Sentinel·Cluster | `client/cache` (বর্ধিত) |
| `bee_search` | সার্চ / অ্যানালিটিক্স ইঞ্জিন | — (নতুন) |
| `bee_graph` | গ্রাফ ডেটাবেস | — (নতুন) |
| `bee_tsdb` | টাইম-সিরিজ ডেটাবেস | — (নতুন) |
| `bee_cli` | স্ক্যাফোল্ডিং / কোড জেনারেশন / ডেভ রানার | `bee` টুল |

এগুলো আলাদাভাবেও নির্ভরতা করা যায় — যেমন শুধু একটি Elasticsearch ক্লায়েন্ট：

```toml
bee_search = { version = "1.8.1", features = ["elasticsearch"] }
```

## সমর্থিত ডেটাবেস

| ধরন | ডেটাবেস | Crate | Feature |
|------|-----------|-------|---------|
| রিলেশনাল | SQLite / PostgreSQL / MySQL 5.7–9.x / MariaDB 10.11+ / TiDB | `bee_orm` | `sqlite` / `postgres` / `postgres-tls` / `mysql` |
| KV / ক্যাশে | Redis (TLS / ACL / Sentinel / Cluster) / Memcached | `bee_kv` · `bee_cache` | `redis` / `redis-tls` / `redis-sentinel` / `redis-cluster` / `memcached` / `memcache` |
| সার্চ / অ্যানালিটিক্স | Elasticsearch / OpenSearch / ClickHouse | `bee_search` | `elasticsearch` / `opensearch` / `clickhouse` |
| গ্রাফ | Neo4j / NebulaGraph / ArangoDB | `bee_graph` | `neo4j` / `nebulagraph` / `arangodb` |
| টাইম-সিরিজ | InfluxDB / Apache IoTDB / QuestDB | `bee_tsdb` | `influxdb` / `iotdb` / `questdb` |

## প্রয়োজনীয়তা

- Rust 1.80+ (MSRV)
- edition 2024

## লিঙ্ক

- **API ডকুমেন্টেশন**: [docs.rs/bee_rust](https://docs.rs/bee_rust)
- **রিপোজিটরি**: [github.com/erikwang2013/bee-rust](https://github.com/erikwang2013/bee-rust)
- **সম্পূর্ণ API রেফারেন্স (১৩ ভাষা)**: [docs/](https://github.com/erikwang2013/bee-rust/tree/main/docs)

## লাইসেন্স

Apache-2.0
