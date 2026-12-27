<!-- Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz -->
# BeeRust

[简体中文](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.md) · [English](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.md) · [한국어](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ko.md) · [Русский](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ru.md) · [Deutsch](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.de.md) · [Français](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.fr.md) · [Español](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.es.md) · [Português](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.pt.md) · [हिन्दी](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.hi.md) · [العربية](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ar.md) · [বাংলা](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.bn.md) · [Bahasa Indonesia](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.id.md) · [日本語](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ja.md)

Un framework web de nivel producción para Rust. Su filosofía de diseño proviene de Beego (Go), reexpresada con los traits, macros y el sistema de tipos de Rust.

Controladores MVC · enrutado por namespace · cadenas de filtros · ORM · abstracciones de trait unificadas sobre motores de almacenamiento

## Instalación

```bash
cargo add bee_rust
```

O añádelo al `Cargo.toml`：

```toml
[dependencies]
bee_rust = "1.8.1"
tokio = { version = "1", features = ["full"] }
axum = "0.8"
```

La feature `full` por defecto activa `router` + `orm` + `kv` + `config` + `logs` + `cache` + `session` + `security` + `template`.

## Inicio rápido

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

Hay un proyecto completamente ejecutable en [examples/hello](https://github.com/erikwang2013/bee-rust/tree/main/examples/hello) (cubierto por tests E2E).

## Feature flags

`search`, `graph` y `tsdb` forman parte del conjunto `full` por defecto; sus drivers de almacenamiento se siguen activando por feature.

| Feature | Lo que incluye | Descripción |
|---------|-----------|-------|
| `full` *(por defecto)* | router, orm, kv, config, logs, cache, session, security, template, search, graph, tsdb | todo en uno |
| `router` | bee_router, bee_session, bee_template, bee_config, bee_logs | Núcleo Web: enrutado + controladores + cadena de filtros + replay idempotente |
| `orm` | bee_orm, bee_config, bee_cache | `#[derive(Model)]` + QuerySet + CRUD + pooling + transacciones + migraciones + relaciones |
| `orm-sqlite` / `orm-postgres` / `orm-postgres-tls` / `orm-mysql` | bee_orm backend | reenvía un backend de `bee_orm` a través de `bee_rust` (no está en `full`) |
| `orm-chrono` / `orm-rust_decimal` | bee_orm type mapping | reenvía los tipos de campo `chrono` / `rust_decimal` a través de `bee_rust` (no está en `full`) |
| `kv` | bee_kv | Abstracción KV |
| `cache` | bee_cache, bee_config | Abstracción de caché + `ProtectedCache` (singleflight, caché negativa, jitter de TTL) |
| `session` | bee_session, bee_cache | sesiones (Memory/Redis implementado; Cookie/Database planificados) |
| `config` | bee_config | INI + recarga en caliente |
| `logs` | bee_logs | logging por niveles + tracing |
| `template` | bee_template | plantillas tera |
| `security` | bee_router/security | 32 filtros de detección de ataques |
| `search` | bee_search | Elasticsearch / OpenSearch / ClickHouse |
| `graph` | bee_graph | Neo4j / NebulaGraph / ArangoDB |
| `tsdb` | bee_tsdb | InfluxDB / Apache IoTDB / QuestDB |

Núcleo mínimo (sin ORM ni drivers de base de datos)：

```toml
bee_rust = { version = "1.8.1", default-features = false, features = ["router", "logs", "config"] }
```

## Sub-crates

El framework es un conjunto de crates usables de forma independiente; `bee_rust` es el punto de entrada único que los reexporta según demanda.

| Crate | Función | Equivalente en Beego |
|-------|--------------|-------------------|
| `bee_rust` | meta-crate, punto de entrada único | — |
| `bee_router` | enrutado + controladores + `Context` + filtros + montaje de controladores (`Router::context` / `ns.controller`) + opciones de cookie + presupuesto de latencia opt-in para GET/HEAD + middleware de replay idempotente (`Router::idempotency(IdempotencyConfig::new(cache))`: `Idempotency-Key`, clave de caché con ámbito y hash que incluye Host/Auth/Cookie/Accept/Content-Type/body, replay 2xx (omite `Cache-Control` no-store/private/no-cache y elimina `Age`), 400/409/413, `cache_timeout`) | `server/web`, `context` |
| `bee_orm` | ORM + QuerySet + CRUD + pooling + estado del pool / medición de consultas lentas + migraciones no destructivas + relaciones belongs_to/has_many + sharding con clave obligatoria con `#[bee(shard_key)]` / sincronización en paralelo + `CheckedConn` implementa `Db` (operaciones de Model/QuerySet dentro de transacciones `begin()`; drop revierte: SQLite síncrono, PG/MySQL best-effort en el runtime de Tokio, respaldo con reset del pool en MySQL); MySQL serializa operaciones multi-sentencia bajo un solo lock | `client/orm` |
| `bee_config` | configuración + recarga en caliente | `client/config` |
| `bee_logs` | logging | `logs` |
| `bee_cache` | abstracción de caché + `ProtectedCache` cache-aside `get_or_load` con singleflight por clave, caché negativa (30s por defecto), jitter de TTL (±10% por defecto), `invalidate` serializado por clave (retira el singleflight en curso en lugar de la época), espacios de nombres `bee:protect:` reservados | `client/cache` |
| `bee_session` | gestión de sesiones (Memory/Redis implementado; Cookie/Database planificado) | `server/web/session` |
| `bee_template` | renderizado de plantillas | — (ampliado) |
| `bee_kv` | abstracción KV/caché + pool Redis real y lock + status / timeout configurable / watchdog / adquisición con espera acotada / TLS·ACL / Sentinel·Cluster | `client/cache` (ampliado) |
| `bee_search` | motores de búsqueda / analítica | — (nuevo) |
| `bee_graph` | bases de datos de grafos | — (nuevo) |
| `bee_tsdb` | bases de datos de series temporales | — (nuevo) |
| `bee_cli` | scaffolding / generación de código / runner de desarrollo | `bee` herramienta |

También pueden usarse por separado; por ejemplo, solo un cliente de Elasticsearch：

```toml
bee_search = { version = "1.8.1", features = ["elasticsearch"] }
```

## Bases de datos compatibles

| Tipo | Bases de datos | Crate | Feature |
|------|-----------|-------|---------|
| Relacionales | SQLite / PostgreSQL / MySQL 5.7–9.x / MariaDB 10.11+ / TiDB | `bee_orm` | `sqlite` / `postgres` / `postgres-tls` / `mysql` |
| KV / caché | Redis (TLS / ACL / Sentinel / Cluster) / Memcached | `bee_kv` · `bee_cache` | `redis` / `redis-tls` / `redis-sentinel` / `redis-cluster` / `memcached` / `memcache` |
| Búsqueda / analítica | Elasticsearch / OpenSearch / ClickHouse | `bee_search` | `elasticsearch` / `opensearch` / `clickhouse` |
| Grafos | Neo4j / NebulaGraph / ArangoDB | `bee_graph` | `neo4j` / `nebulagraph` / `arangodb` |
| Series temporales | InfluxDB / Apache IoTDB / QuestDB | `bee_tsdb` | `influxdb` / `iotdb` / `questdb` |

## Requisitos

- Rust 1.80+ (MSRV)
- edition 2024

## Enlaces

- **Documentación de la API**: [docs.rs/bee_rust](https://docs.rs/bee_rust)
- **Repositorio**: [github.com/erikwang2013/bee-rust](https://github.com/erikwang2013/bee-rust)
- **Referencia completa de la API (13 idiomas)**: [docs/](https://github.com/erikwang2013/bee-rust/tree/main/docs)

## Licencia

Apache-2.0
