<!-- Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz -->
# BeeRust

[简体中文](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.md) · [English](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.md) · [한국어](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ko.md) · [Русский](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ru.md) · [Deutsch](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.de.md) · [Français](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.fr.md) · [Español](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.es.md) · [Português](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.pt.md) · [हिन्दी](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.hi.md) · [العربية](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ar.md) · [বাংলা](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.bn.md) · [Bahasa Indonesia](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.id.md) · [日本語](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ja.md)

Framework web kelas produksi untuk Rust. Filosofi desainnya diambil dari Beego (Go), diekspresikan ulang lewat trait, macro, dan sistem tipe Rust.

Controller MVC · routing namespace · rantai filter · ORM · abstraksi trait terpadu atas engine penyimpanan

## Instalasi

```bash
cargo add bee_rust
```

Atau tuliskan di `Cargo.toml`：

```toml
[dependencies]
bee_rust = "1.8.1"
tokio = { version = "1", features = ["full"] }
axum = "0.8"
```

Feature `full` bawaan mengaktifkan `router` + `orm` + `kv` + `config` + `logs` + `cache` + `session` + `security` + `template`.

## Mulai cepat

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

Proyek yang benar-benar bisa dijalankan ada di [examples/hello](https://github.com/erikwang2013/bee-rust/tree/main/examples/hello) (dengan tes E2E).

## Feature flag

`search`, `graph`, dan `tsdb` kini bagian dari set `full` bawaan; driver penyimpanannya tetap diaktifkan per feature.

| Feature | Yang disertakan | Keterangan |
|---------|-----------|-------|
| `full` *(bawaan)* | router, orm, kv, config, logs, cache, session, security, template, search, graph, tsdb | semuanya sekaligus |
| `router` | bee_router, bee_session, bee_template, bee_config, bee_logs | Inti Web: routing + controller + rantai filter + replay idempoten |
| `orm` | bee_orm, bee_config, bee_cache | `#[derive(Model)]` + QuerySet + CRUD + pooling + transaksi + migrasi + relasi |
| `orm-sqlite` / `orm-postgres` / `orm-postgres-tls` / `orm-mysql` | bee_orm backend | meneruskan backend `bee_orm` melalui `bee_rust` (tidak termasuk `full`) |
| `orm-chrono` / `orm-rust_decimal` | bee_orm type mapping | meneruskan tipe field `chrono` / `rust_decimal` melalui `bee_rust` (tidak termasuk `full`) |
| `kv` | bee_kv | Abstraksi KV |
| `cache` | bee_cache, bee_config | Abstraksi cache + `ProtectedCache` (singleflight, negative cache, jitter TTL) |
| `session` | bee_session, bee_cache | sesi (Memory/Redis diimplementasikan; Cookie/Database direncanakan) |
| `config` | bee_config | INI + hot reload |
| `logs` | bee_logs | logging bertingkat + tracing |
| `template` | bee_template | template tera |
| `security` | bee_router/security | 32 filter pendeteksi serangan |
| `search` | bee_search | Elasticsearch / OpenSearch / ClickHouse |
| `graph` | bee_graph | Neo4j / NebulaGraph / ArangoDB |
| `tsdb` | bee_tsdb | InfluxDB / Apache IoTDB / QuestDB |

Inti minimal (tanpa ORM dan driver basis data)：

```toml
bee_rust = { version = "1.8.1", default-features = false, features = ["router", "logs", "config"] }
```

## Sub-crate

Framework ini terdiri dari crate yang bisa dipakai secara mandiri; `bee_rust` adalah satu-satunya pintu masuk yang mengekspor ulang sesuai kebutuhan.

| Crate | Fungsi | Padanan di Beego |
|-------|--------------|-------------------|
| `bee_rust` | meta crate, pintu masuk tunggal | — |
| `bee_router` | routing + controller + `Context` + filter + pemasangan controller (`Router::context` / `ns.controller`) + opsi cookie + anggaran latensi GET/HEAD opt-in + middleware replay idempoten (`Router::idempotency(IdempotencyConfig::new(cache))`: `Idempotency-Key`, kunci cache ter-hash berlingkup termasuk Host/Auth/Cookie/Accept/Content-Type/body, replay 2xx (melewati `Cache-Control` no-store/private/no-cache dan menghapus `Age`), 400/409/413, `cache_timeout`) | `server/web`, `context` |
| `bee_orm` | ORM + QuerySet + CRUD + connection pooling + status pool / pengukuran kueri lambat + migrasi non-destruktif + relasi belongs_to/has_many + sharding wajib kunci dengan `#[bee(shard_key)]` / sinkronisasi paralel + `CheckedConn` mengimplementasikan `Db` (operasi Model/QuerySet di dalam transaksi `begin()`; drop melakukan rollback: SQLite sinkron, PG/MySQL best-effort di runtime Tokio, fallback reset pool MySQL); MySQL menyerialkan operasi multi-pernyataan di bawah satu lock | `client/orm` |
| `bee_config` | konfigurasi + hot reload | `client/config` |
| `bee_logs` | logging | `logs` |
| `bee_cache` | abstraksi cache + `ProtectedCache` cache-aside `get_or_load` dengan singleflight per kunci, negative caching (default 30s), jitter TTL (default ±10%), `invalidate` terserialisasi per kunci (menghentikan singleflight yang berjalan alih-alih epoch), namespace `bee:protect:` yang dicadangkan | `client/cache` |
| `bee_session` | manajemen sesi (Memory/Redis diimplementasikan; Cookie/Database direncanakan) | `server/web/session` |
| `bee_template` | render template | — (diperluas) |
| `bee_kv` | abstraksi KV/cache + pool Redis nyata & lock + status / timeout yang dapat dikonfigurasi / watchdog / acquire dengan penantian terbatas / TLS·ACL / Sentinel·Cluster | `client/cache` (diperluas) |
| `bee_search` | engine pencarian / analitik | — (baru) |
| `bee_graph` | basis data graf | — (baru) |
| `bee_tsdb` | basis data time-series | — (baru) |
| `bee_cli` | scaffolding / codegen / dev runner | `bee` alat |

Mereka juga bisa dijadikan dependensi terpisah — misalnya hanya klien Elasticsearch：

```toml
bee_search = { version = "1.8.1", features = ["elasticsearch"] }
```

## Basis data yang didukung

| Jenis | Basis data | Crate | Feature |
|------|-----------|-------|---------|
| Relasional | SQLite / PostgreSQL / MySQL 5.7–9.x / MariaDB 10.11+ / TiDB | `bee_orm` | `sqlite` / `postgres` / `postgres-tls` / `mysql` |
| KV / cache | Redis (TLS / ACL / Sentinel / Cluster) / Memcached | `bee_kv` · `bee_cache` | `redis` / `redis-tls` / `redis-sentinel` / `redis-cluster` / `memcached` / `memcache` |
| Pencarian / analitik | Elasticsearch / OpenSearch / ClickHouse | `bee_search` | `elasticsearch` / `opensearch` / `clickhouse` |
| Graf | Neo4j / NebulaGraph / ArangoDB | `bee_graph` | `neo4j` / `nebulagraph` / `arangodb` |
| Time-series | InfluxDB / Apache IoTDB / QuestDB | `bee_tsdb` | `influxdb` / `iotdb` / `questdb` |

## Persyaratan

- Rust 1.80+ (MSRV)
- edition 2024

## Tautan

- **Dokumentasi API**: [docs.rs/bee_rust](https://docs.rs/bee_rust)
- **Repositori**: [github.com/erikwang2013/bee-rust](https://github.com/erikwang2013/bee-rust)
- **Referensi API lengkap (13 bahasa)**: [docs/](https://github.com/erikwang2013/bee-rust/tree/main/docs)

## Lisensi

Apache-2.0
