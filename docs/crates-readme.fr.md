<!-- Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz -->
# BeeRust

[简体中文](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.md) · [English](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.md) · [한국어](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ko.md) · [Русский](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ru.md) · [Deutsch](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.de.md) · [Français](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.fr.md) · [Español](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.es.md) · [Português](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.pt.md) · [हिन्दी](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.hi.md) · [العربية](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ar.md) · [বাংলা](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.bn.md) · [Bahasa Indonesia](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.id.md) · [日本語](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ja.md)

Un framework web de niveau production pour Rust. Sa philosophie de conception vient de Beego (Go), réexprimée avec les traits, les macros et le système de types de Rust.

Contrôleurs MVC · routage par namespace · chaînes de filtres · ORM · abstractions de trait unifiées sur les moteurs de stockage

## Installation

```bash
cargo add bee_rust
```

Ou dans le `Cargo.toml`：

```toml
[dependencies]
bee_rust = "1.8.1"
tokio = { version = "1", features = ["full"] }
axum = "0.8"
```

La feature `full` par défaut active `router` + `orm` + `kv` + `config` + `logs` + `cache` + `session` + `security` + `template`.

## Démarrage rapide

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

Un projet entièrement exécutable se trouve dans [examples/hello](https://github.com/erikwang2013/bee-rust/tree/main/examples/hello) (couvert par des tests E2E).

## Feature flags

`search`, `graph` et `tsdb` font partie de l'ensemble `full` par défaut ; leurs pilotes de stockage restent activés par feature.

| Feature | Ce que ça tire | Description |
|---------|-----------|-------|
| `full` *(défaut)* | router, orm, kv, config, logs, cache, session, security, template, search, graph, tsdb | tout-en-un |
| `router` | bee_router, bee_session, bee_template, bee_config, bee_logs | Cœur Web : routage + contrôleurs + chaîne de filtres + replay idempotent |
| `orm` | bee_orm, bee_config, bee_cache | `#[derive(Model)]` + QuerySet + CRUD + pooling + transactions + migrations + relations |
| `orm-sqlite` / `orm-postgres` / `orm-postgres-tls` / `orm-mysql` | bee_orm backend | transmet un backend `bee_orm` via `bee_rust` (hors `full`) |
| `orm-chrono` / `orm-rust_decimal` | bee_orm type mapping | transmet les types de champs `chrono` / `rust_decimal` via `bee_rust` (hors `full`) |
| `kv` | bee_kv | Abstraction KV |
| `cache` | bee_cache, bee_config | Abstraction de cache + `ProtectedCache` (singleflight, cache négatif, jitter TTL) |
| `session` | bee_session, bee_cache | sessions (Memory/Redis implémenté ; Cookie/Database prévus) |
| `config` | bee_config | INI + rechargement à chaud |
| `logs` | bee_logs | journalisation par niveau + tracing |
| `template` | bee_template | templates tera |
| `security` | bee_router/security | 32 filtres de détection d'attaques |
| `search` | bee_search | Elasticsearch / OpenSearch / ClickHouse |
| `graph` | bee_graph | Neo4j / NebulaGraph / ArangoDB |
| `tsdb` | bee_tsdb | InfluxDB / Apache IoTDB / QuestDB |

Cœur minimal (sans ORM ni pilotes de base de données)：

```toml
bee_rust = { version = "1.8.1", default-features = false, features = ["router", "logs", "config"] }
```

## Sous-crates

Le framework est un ensemble de crates utilisables indépendamment ; `bee_rust` est le point d'entrée unique qui les réexporte à la demande.

| Crate | Rôle | Équivalent Beego |
|-------|--------------|-------------------|
| `bee_rust` | méta-crate, point d'entrée unique | — |
| `bee_router` | routage + contrôleurs + `Context` + filtres + montage de contrôleurs (`Router::context` / `ns.controller`) + options de cookie + budget de latence opt-in pour GET/HEAD + middleware de replay idempotent (`Router::idempotency(IdempotencyConfig::new(cache))` : `Idempotency-Key`, clé de cache hachée et portée incluant Host/Auth/Cookie/Accept/Content-Type/body, replay 2xx (ignore `Cache-Control` no-store/private/no-cache et retire `Age`), 400/409/413, `cache_timeout`) | `server/web`, `context` |
| `bee_orm` | ORM + QuerySet + CRUD + pooling + état du pool / mesure des requêtes lentes + migrations non destructives + relations belongs_to/has_many + sharding à clé obligatoire avec `#[bee(shard_key)]` / synchronisation parallèle + `CheckedConn` implémente `Db` (opérations Model/QuerySet dans les transactions `begin()` ; drop annule : SQLite synchrone, PG/MySQL best-effort sur le runtime Tokio, repli par reset du pool MySQL) ; MySQL sérialise les opérations multi-instructions sous un même verrou | `client/orm` |
| `bee_config` | configuration + rechargement à chaud | `client/config` |
| `bee_logs` | journalisation | `logs` |
| `bee_cache` | abstraction de cache + `ProtectedCache` cache-aside `get_or_load` avec singleflight par clé, cache négatif (30s par défaut), jitter TTL (±10 % par défaut), `invalidate` sérialisé par clé (retire le singleflight en cours au lieu de l'époque), espaces de noms `bee:protect:` réservés | `client/cache` |
| `bee_session` | gestion de session (Memory/Redis implémenté ; Cookie/Database prévus) | `server/web/session` |
| `bee_template` | rendu de templates | — (étendu) |
| `bee_kv` | abstraction KV/cache + pool Redis réel et verrou + status / timeout configurable / watchdog / acquisition à attente bornée / TLS·ACL / Sentinel·Cluster | `client/cache` (étendu) |
| `bee_search` | moteurs de recherche / analyse | — (nouveau) |
| `bee_graph` | bases de données graphe | — (nouveau) |
| `bee_tsdb` | bases de données temporelles | — (nouveau) |
| `bee_cli` | scaffolding / génération de code / runner de dev | `bee` outil |

Ils peuvent aussi être dépendus séparément — par exemple, juste un client Elasticsearch：

```toml
bee_search = { version = "1.8.1", features = ["elasticsearch"] }
```

## Bases de données prises en charge

| Type | Bases de données | Crate | Feature |
|------|-----------|-------|---------|
| Relationnelles | SQLite / PostgreSQL / MySQL 5.7–9.x / MariaDB 10.11+ / TiDB | `bee_orm` | `sqlite` / `postgres` / `postgres-tls` / `mysql` |
| KV / cache | Redis (TLS / ACL / Sentinel / Cluster) / Memcached | `bee_kv` · `bee_cache` | `redis` / `redis-tls` / `redis-sentinel` / `redis-cluster` / `memcached` / `memcache` |
| Recherche / analyse | Elasticsearch / OpenSearch / ClickHouse | `bee_search` | `elasticsearch` / `opensearch` / `clickhouse` |
| Graphe | Neo4j / NebulaGraph / ArangoDB | `bee_graph` | `neo4j` / `nebulagraph` / `arangodb` |
| Temporelles | InfluxDB / Apache IoTDB / QuestDB | `bee_tsdb` | `influxdb` / `iotdb` / `questdb` |

## Prérequis

- Rust 1.80+ (MSRV)
- edition 2024

## Liens

- **Documentation API**: [docs.rs/bee_rust](https://docs.rs/bee_rust)
- **Dépôt**: [github.com/erikwang2013/bee-rust](https://github.com/erikwang2013/bee-rust)
- **Référence API complète (13 langues)**: [docs/](https://github.com/erikwang2013/bee-rust/tree/main/docs)

## Licence

Apache-2.0
