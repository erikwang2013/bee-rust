<!-- Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz -->
# BeeRust

[简体中文](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.md) · [English](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.md) · [한국어](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ko.md) · [Русский](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ru.md) · [Deutsch](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.de.md) · [Français](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.fr.md) · [Español](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.es.md) · [Português](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.pt.md) · [हिन्दी](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.hi.md) · [العربية](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ar.md) · [বাংলা](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.bn.md) · [Bahasa Indonesia](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.id.md) · [日本語](https://github.com/erikwang2013/bee-rust/blob/main/docs/crates-readme.ja.md)

Um framework web de nível de produção para Rust. Sua filosofia de design vem do Beego (Go), reexpressa com os traits, macros e o sistema de tipos do Rust.

Controladores MVC · roteamento por namespace · cadeias de filtros · ORM · abstrações de trait unificadas sobre engines de armazenamento

## Instalação

```bash
cargo add bee_rust
```

Ou adicione ao `Cargo.toml`：

```toml
[dependencies]
bee_rust = "1.8.1"
tokio = { version = "1", features = ["full"] }
axum = "0.8"
```

A feature `full` padrão ativa `router` + `orm` + `kv` + `config` + `logs` + `cache` + `session` + `security` + `template`.

## Início rápido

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

Há um projeto totalmente executável em [examples/hello](https://github.com/erikwang2013/bee-rust/tree/main/examples/hello) (coberto por testes E2E).

## Feature flags

`search`, `graph` e `tsdb` fazem parte do conjunto `full` padrão; seus drivers de armazenamento continuam ativados por feature.

| Feature | O que inclui | Descrição |
|---------|-----------|-------|
| `full` *(padrão)* | router, orm, kv, config, logs, cache, session, security, template, search, graph, tsdb | tudo em um |
| `router` | bee_router, bee_session, bee_template, bee_config, bee_logs | Núcleo Web: roteamento + controladores + cadeia de filtros + replay idempotente |
| `orm` | bee_orm, bee_config, bee_cache | `#[derive(Model)]` + QuerySet + CRUD + pool + transações + migrações + relações |
| `orm-sqlite` / `orm-postgres` / `orm-postgres-tls` / `orm-mysql` | bee_orm backend | encaminha um backend do `bee_orm` através do `bee_rust` (fora do `full`) |
| `orm-chrono` / `orm-rust_decimal` | bee_orm type mapping | encaminha os tipos de campo `chrono` / `rust_decimal` através do `bee_rust` (fora do `full`) |
| `kv` | bee_kv | Abstração de KV |
| `cache` | bee_cache, bee_config | Abstração de cache + `ProtectedCache` (singleflight, cache negativo, jitter de TTL) |
| `session` | bee_session, bee_cache | sessões (Memory/Redis implementado; Cookie/Database planejados) |
| `config` | bee_config | INI + recarga a quente |
| `logs` | bee_logs | logs por nível + tracing |
| `template` | bee_template | templates tera |
| `security` | bee_router/security | 32 filtros de detecção de ataques |
| `search` | bee_search | Elasticsearch / OpenSearch / ClickHouse |
| `graph` | bee_graph | Neo4j / NebulaGraph / ArangoDB |
| `tsdb` | bee_tsdb | InfluxDB / Apache IoTDB / QuestDB |

Núcleo mínimo (sem ORM nem drivers de banco)：

```toml
bee_rust = { version = "1.8.1", default-features = false, features = ["router", "logs", "config"] }
```

## Sub-crates

O framework é um conjunto de crates usáveis de forma independente; `bee_rust` é o ponto de entrada único que os reexporta sob demanda.

| Crate | Função | Equivalente no Beego |
|-------|--------------|-------------------|
| `bee_rust` | meta-crate, ponto de entrada único | — |
| `bee_router` | roteamento + controladores + `Context` + filtros + montagem de controladores (`Router::context` / `ns.controller`) + opções de cookie + orçamento de latência GET/HEAD opt-in + middleware de replay idempotente (`Router::idempotency(IdempotencyConfig::new(cache))`: `Idempotency-Key`, chave de cache com escopo e hash incluindo Host/Auth/Cookie/Accept/Content-Type/body, replay 2xx (ignora `Cache-Control` no-store/private/no-cache e remove `Age`), 400/409/413, `cache_timeout`) | `server/web`, `context` |
| `bee_orm` | ORM + QuerySet + CRUD + pool de conexões + status do pool / medição de consultas lentas + migrações não destrutivas + relações belongs_to/has_many + sharding com chave obrigatória com `#[bee(shard_key)]` / sincronização paralela + `CheckedConn` implementa `Db` (operações de Model/QuerySet dentro de transações `begin()`; drop reverte: SQLite síncrono, PG/MySQL best-effort no runtime Tokio, fallback de reset do pool MySQL); MySQL serializa operações multi-instrução sob um único lock | `client/orm` |
| `bee_config` | configuração + recarga a quente | `client/config` |
| `bee_logs` | logs | `logs` |
| `bee_cache` | abstração de cache + `ProtectedCache` cache-aside `get_or_load` com singleflight por chave, cache negativo (30s padrão), jitter de TTL (±10% padrão), `invalidate` serializado por chave (aposenta o singleflight em andamento em vez da época), namespaces `bee:protect:` reservados | `client/cache` |
| `bee_session` | gerenciamento de sessão (Memory/Redis implementado; Cookie/Database planejado) | `server/web/session` |
| `bee_template` | renderização de templates | — (estendido) |
| `bee_kv` | abstração de KV/cache + pool Redis real e lock + status / timeout configurável / watchdog / acquire com espera limitada / TLS·ACL / Sentinel·Cluster | `client/cache` (estendido) |
| `bee_search` | engines de busca / análise | — (novo) |
| `bee_graph` | bancos de dados de grafo | — (novo) |
| `bee_tsdb` | bancos de dados de séries temporais | — (novo) |
| `bee_cli` | scaffolding / geração de código / runner de dev | `bee` ferramenta |

Eles também podem ser usados separadamente — por exemplo, apenas um cliente Elasticsearch：

```toml
bee_search = { version = "1.8.1", features = ["elasticsearch"] }
```

## Bancos de dados suportados

| Tipo | Bancos de dados | Crate | Feature |
|------|-----------|-------|---------|
| Relacionais | SQLite / PostgreSQL / MySQL 5.7–9.x / MariaDB 10.11+ / TiDB | `bee_orm` | `sqlite` / `postgres` / `postgres-tls` / `mysql` |
| KV / cache | Redis (TLS / ACL / Sentinel / Cluster) / Memcached | `bee_kv` · `bee_cache` | `redis` / `redis-tls` / `redis-sentinel` / `redis-cluster` / `memcached` / `memcache` |
| Busca / análise | Elasticsearch / OpenSearch / ClickHouse | `bee_search` | `elasticsearch` / `opensearch` / `clickhouse` |
| Grafo | Neo4j / NebulaGraph / ArangoDB | `bee_graph` | `neo4j` / `nebulagraph` / `arangodb` |
| Séries temporais | InfluxDB / Apache IoTDB / QuestDB | `bee_tsdb` | `influxdb` / `iotdb` / `questdb` |

## Requisitos

- Rust 1.80+ (MSRV)
- edition 2024

## Links

- **Documentação da API**: [docs.rs/bee_rust](https://docs.rs/bee_rust)
- **Repositório**: [github.com/erikwang2013/bee-rust](https://github.com/erikwang2013/bee-rust)
- **Referência completa da API (13 idiomas)**: [docs/](https://github.com/erikwang2013/bee-rust/tree/main/docs)

## Licença

Apache-2.0
