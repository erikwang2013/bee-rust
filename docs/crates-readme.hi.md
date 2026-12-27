<!-- Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz -->
# BeeRust

[简体中文](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.md) · [English](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.md) · [한국어](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ko.md) · [Русский](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ru.md) · [Deutsch](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.de.md) · [Français](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.fr.md) · [Español](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.es.md) · [Português](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.pt.md) · [हिन्दी](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.hi.md) · [العربية](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ar.md) · [বাংলা](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.bn.md) · [Bahasa Indonesia](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.id.md) · [日本語](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ja.md)

Rust के लिए प्रोडक्शन-ग्रेड वेब फ़्रेमवर्क। इसका डिज़ाइन दर्शन Go के Beego से लिया गया है और Rust के trait / macro / टाइप सिस्टम में दोबारा अभिव्यक्त किया गया है।

MVC कंट्रोलर · नेमस्पेस राउटिंग · फ़िल्टर चेन · ORM · स्टोरेज इंजनों पर एकीकृत trait अमूर्तन

## इंस्टॉल

```bash
cargo add bee_rust
```

या `Cargo.toml` में लिखें：

```toml
[dependencies]
bee_rust = "1.8.1"
tokio = { version = "1", features = ["full"] }
axum = "0.8"
```

डिफ़ॉल्ट `full` feature इन्हें सक्रिय करता है: `router` + `orm` + `kv` + `config` + `logs` + `cache` + `session` + `security` + `template`।

## त्वरित शुरुआत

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

पूरी तरह चलने योग्य प्रोजेक्ट [examples/hello](https://github.com/erikwang2013/bee-rust/tree/main/examples/hello) में है (E2E टेस्ट सहित)।

## Feature फ़्लैग

`search`, `graph` और `tsdb` डिफ़ॉल्ट `full` सेट का हिस्सा हैं; उनके स्टोरेज ड्राइवर अभी भी feature के अनुसार सक्षम होते हैं।

| Feature | क्या जोड़ता है | विवरण |
|---------|-----------|-------|
| `full` *(डिफ़ॉल्ट)* | router, orm, kv, config, logs, cache, session, security, template, search, graph, tsdb | सब कुछ एक साथ |
| `router` | bee_router, bee_session, bee_template, bee_config, bee_logs | Web कोर: राउटिंग + कंट्रोलर + फ़िल्टर चेन + इडेम्पोटेंट रीप्ले |
| `orm` | bee_orm, bee_config, bee_cache | `#[derive(Model)]` + QuerySet + CRUD + पूल + ट्रांज़ैक्शन + माइग्रेशन + संबंध |
| `orm-sqlite` / `orm-postgres` / `orm-postgres-tls` / `orm-mysql` | bee_orm backend | `bee_rust` के माध्यम से `bee_orm` बैकएंड अग्रेषित करें (`full` में नहीं) |
| `orm-chrono` / `orm-rust_decimal` | bee_orm type mapping | `bee_rust` के माध्यम से `chrono` / `rust_decimal` फ़ील्ड प्रकार अग्रेषित करें (`full` में नहीं) |
| `kv` | bee_kv | KV अमूर्तन |
| `cache` | bee_cache, bee_config | कैश अमूर्तन + `ProtectedCache` (singleflight, नेगेटिव कैश, TTL जिटर) |
| `session` | bee_session, bee_cache | सेशन (Memory/Redis लागू; Cookie/Database योजनाबद्ध) |
| `config` | bee_config | INI + हॉट रीलोड |
| `logs` | bee_logs | स्तर-आधारित लॉगिंग + tracing |
| `template` | bee_template | tera टेम्पलेट |
| `security` | bee_router/security | 32 प्रकार के आक्रमण-पहचान फ़िल्टर |
| `search` | bee_search | Elasticsearch / OpenSearch / ClickHouse |
| `graph` | bee_graph | Neo4j / NebulaGraph / ArangoDB |
| `tsdb` | bee_tsdb | InfluxDB / Apache IoTDB / QuestDB |

न्यूनतम कोर (ORM और डेटाबेस ड्राइवर के बिना)：

```toml
bee_rust = { version = "1.8.1", default-features = false, features = ["router", "logs", "config"] }
```

## सब-क्रेट

यह फ़्रेमवर्क स्वतंत्र रूप से प्रयोग होने योग्य क्रेट्स का समूह है; `bee_rust` वह एकल प्रवेश बिंदु है जो इन्हें आवश्यकता अनुसार re-export करता है।

| Crate | कार्य | Beego में समतुल्य |
|-------|--------------|-------------------|
| `bee_rust` | मेटा क्रेट, एकल प्रवेश बिंदु | — |
| `bee_router` | राउटिंग + कंट्रोलर + `Context` + फ़िल्टर + कंट्रोलर माउंटिंग (`Router::context` / `ns.controller`) + कुकी विकल्प + opt-in GET/HEAD लेटेंसी बजट + इडेम्पोटेंट रीप्ले मिडलवेयर (`Router::idempotency(IdempotencyConfig::new(cache))`: `Idempotency-Key`, Host/Auth/Cookie/Accept/Content-Type/body सहित हैश्ड स्कोप्ड कैश कुंजी, 2xx रीप्ले (`Cache-Control` no-store/private/no-cache छोड़कर और `Age` हटाकर), 400/409/413, `cache_timeout`) | `server/web`, `context` |
| `bee_orm` | ORM + QuerySet + CRUD + कनेक्शन पूलिंग + पूल स्थिति / धीमी-क्वेरी टाइमिंग + गैर-विनाशकारी माइग्रेशन + belongs_to/has_many संबंध + `#[bee(shard_key)]` के साथ key-required शार्डिंग / समानांतर sync + `CheckedConn` `Db` लागू करता है (`begin()` ट्रांज़ैक्शन के अंदर Model/QuerySet ऑपरेशन; drop पर रोलबैक: SQLite सिंक, PG/MySQL Tokio रनटाइम पर best-effort, MySQL पूल-रीसेट फ़ॉलबैक); MySQL बहु-स्टेटमेंट ऑपरेशन को एक लॉक के तहत क्रमबद्ध करता है | `client/orm` |
| `bee_config` | कॉन्फ़िग + हॉट रीलोड | `client/config` |
| `bee_logs` | लॉगिंग | `logs` |
| `bee_cache` | कैश अमूर्तन + `ProtectedCache` cache-aside `get_or_load` (प्रति-कुंजी singleflight, नेगेटिव कैशिंग डिफ़ॉल्ट 30s, TTL जिटर डिफ़ॉल्ट ±10%, प्रति-कुंजी क्रमबद्ध `invalidate` (epoch के बजाय चालू singleflight को सेवानिवृत्त करता है), आरक्षित `bee:protect:` नेमस्पेस) | `client/cache` |
| `bee_session` | सेशन प्रबंधन (Memory/Redis लागू; Cookie/Database योजनाबद्ध) | `server/web/session` |
| `bee_template` | टेम्पलेट रेंडरिंग | — (विस्तारित) |
| `bee_kv` | KV/कैश अमूर्तन + वास्तविक Redis पूल और लॉक + status / कॉन्फ़िगर करने योग्य टाइमआउट / watchdog / सीमित-प्रतीक्षा acquire / TLS·ACL / Sentinel·Cluster | `client/cache` (विस्तारित) |
| `bee_search` | खोज / विश्लेषण इंजन | — (नया) |
| `bee_graph` | ग्राफ़ डेटाबेस | — (नया) |
| `bee_tsdb` | टाइम-सीरीज़ डेटाबेस | — (नया) |
| `bee_cli` | स्कैफ़ोल्डिंग / कोड जनरेशन / डेव रनर | `bee` टूल |

इन्हें अलग-अलग भी निर्भरता बनाया जा सकता है — जैसे केवल Elasticsearch क्लाइंट：

```toml
bee_search = { version = "1.8.1", features = ["elasticsearch"] }
```

## समर्थित डेटाबेस

| प्रकार | डेटाबेस | Crate | Feature |
|------|-----------|-------|---------|
| रिलेशनल | SQLite / PostgreSQL / MySQL 5.7–9.x / MariaDB 10.11+ / TiDB | `bee_orm` | `sqlite` / `postgres` / `postgres-tls` / `mysql` |
| KV / कैश | Redis (TLS / ACL / Sentinel / Cluster) / Memcached | `bee_kv` · `bee_cache` | `redis` / `redis-tls` / `redis-sentinel` / `redis-cluster` / `memcached` / `memcache` |
| खोज / विश्लेषण | Elasticsearch / OpenSearch / ClickHouse | `bee_search` | `elasticsearch` / `opensearch` / `clickhouse` |
| ग्राफ़ | Neo4j / NebulaGraph / ArangoDB | `bee_graph` | `neo4j` / `nebulagraph` / `arangodb` |
| टाइम-सीरीज़ | InfluxDB / Apache IoTDB / QuestDB | `bee_tsdb` | `influxdb` / `iotdb` / `questdb` |

## आवश्यकताएँ

- Rust 1.80+ (MSRV)
- edition 2024

## लिंक

- **API दस्तावेज़**: [docs.rs/bee_rust](https://docs.rs/bee_rust)
- **रिपॉज़िटरी**: [github.com/erikwang2013/bee-rust](https://github.com/erikwang2013/bee-rust)
- **पूर्ण API संदर्भ (13 भाषाएँ)**: [docs/](https://github.com/erikwang2013/bee-rust/tree/main/docs)

## लाइसेंस

Apache-2.0
