# Changelog

[简体中文](CHANGELOG.zh.md) · [English](CHANGELOG.md) · [한국어](CHANGELOG.ko.md) · [Русский](CHANGELOG.ru.md) · [Deutsch](CHANGELOG.de.md) · [Français](CHANGELOG.fr.md) · [Español](CHANGELOG.es.md) · [Português](CHANGELOG.pt.md) · [हिन्दी](CHANGELOG.hi.md) · [العربية](CHANGELOG.ar.md) · [বাংলা](CHANGELOG.bn.md) · [Bahasa Indonesia](CHANGELOG.id.md) · [日本語](CHANGELOG.ja.md)

> Versionamento: enquanto o projeto estiver em 1.x, releases menores podem incluir mudanças que quebram a API; fixe uma versão exata se você fizer match exaustivo de `OrmError`. Veja 1.3.0 e 1.6.0.

## [1.8.1] — 2026-12-28

### Corrigido
- `bee_cache`: `ProtectedCache` agora serializa gravações no cache e `invalidate(key)` por chave; a invalidação retira um singleflight em andamento e faz com que chamadores que chegam depois iniciem uma nova carga, de modo que uma gravação concorrente não consegue gravar dados obsoletos de volta e chaves não relacionadas não são mais suprimidas.
- `bee_router`: a idempotência não cacheia mais respostas com `Cache-Control: no-store` / `private` / `no-cache`, inclui `Accept` e `Content-Type` na chave de cache delimitada, remove `Age` das respostas armazenadas e rejeita entradas em cache contendo `Set-Cookie` ou `Vary`.

## [1.8.0] — 2026-12-28

### Adicionado
- `bee_cache`: `ProtectedCache` envolve `Cache` com `get_or_load(key, ttl, loader)` no estilo cache-aside — o singleflight em processo por chave coalesce cargas concorrentes (cache breakdown), valores ausentes são cacheados com um marcador negativo e `negative_ttl` configurável (padrão 30s, penetration), e os TTLs armazenados recebem jitter via `ttl_jitter` (padrão ±10%, avalanche); `invalidate(key)` limpa os dois tipos de entrada e usa uma verificação de época para que cargas concorrentes não gravem valores obsoletos. As entradas usam os namespaces de chave reservados `bee:protect:val:` / `bee:protect:neg:`; erros do backend de cache degradam para o loader.
- `bee_orm`: `CheckedConn` implementa `Db` para SQLite, PostgreSQL e MySQL, então operações de `Model` / `QuerySet` (incluindo o read-back de `create()`) rodam dentro da transação de `begin()` na mesma conexão reservada. Transações não commitadas ainda fazem rollback ao descartar `CheckedConn`: SQLite de forma síncrona, PostgreSQL e MySQL disparando um `ROLLBACK` best-effort no runtime Tokio atual (MySQL cai para o reset de check-out do pool sem runtime).
- `bee_router`: middleware opt-in de idempotência/replay — `Router::idempotency(IdempotencyConfig::new(cache))` trata `Idempotency-Key` em requisições não GET/HEAD. A chave de cache opaca inclui método, path/query, Host, Authorization, Cookie, chave e corpo da requisição; respostas `2xx` concluídas até `max_body` (padrão 1 MiB) são armazenadas por `ttl` (padrão 24h; respostas com `Set-Cookie` ou `Vary` não são cacheadas) e reproduzidas com `X-Bee-Idempotency: replayed` na retentativa. Chaves inválidas retornam 400, corpos de requisição grandes demais (padrão 2 MiB) retornam 413, duplicatas concorrentes dentro do processo retornam 409 `in-progress`; operações de cache são limitadas por `cache_timeout` (padrão 2s).

### Alterado
- `bee_orm`: `CheckedConn` do MySQL mantém a conexão atrás de um mutex assíncrono interno e serializa o read-back de inserts multi-statement e o controle de transação sob um único lock; `CheckedConn` do SQLite usa um mutex interno para implementar `Db`; os helpers de conversão do PostgreSQL foram movidos para `pool/postgres/convert.rs` (sem mudança de API).

### Limitações
- O singleflight do `ProtectedCache` e a guarda de duplicatas em voo da idempotência são locais ao processo; várias instâncias ainda podem executar o mesmo loader/requisição em paralelo a menos que coordenem com `RedisLock` ou roteamento sticky. `ProtectedCache::invalidate` não oferece ordenação de versões de cache entre processos.
- A idempotência armazena apenas respostas `2xx`, nunca respostas com `Set-Cookie` ou `Vary`; cabeçalhos hop-by-hop, `Content-Length` e `Date` são removidos e reconstruídos no replay. Apenas o cabeçalho `Idempotency-Key` é reconhecido.
- Chamadas `Db` do `CheckedConn` do SQLite continuam síncronas e podem bloquear a task async; o rollback no drop do MySQL precisa de um runtime Tokio ativo (caso contrário, o próximo reset de check-out do pool desfaz a transação).

## [1.7.1] — 2026-12-28

### Segurança
- A atualização de dependências resolve os apontamentos do `cargo audit`: `serde_json` 1.0.157, `url` 2.5.9 (`form_urlencoded` 1.2.3), `quinn-proto` 0.11.19, `quinn-udp` 0.5.16 e `rusqlite` 0.43 / `r2d2_sqlite` 0.38 / `libsqlite3-sys` 0.40 (SQLite embutido).

### Alterado
- `bee_orm`: `CheckedConn::query` do SQLite se adapta ao retorno de iterador de `column_names()` no rusqlite 0.43.
- `bee_cache`: o gatilho de limpeza do `MemoryCache` usa `is_multiple_of` (clippy).

## [1.7.0] — 2026-12-27

### Adicionado
- `bee_router`: o pipeline MVC agora pode ser montado no router — `Router::context(ContextConfig::new(cache, templates))` e `ns.controller(path, ctrl)` executam restauração de sessão, filtros, `prepare` / `handle` / `finish` e persistência de sessão / `Set-Cookie` em todos os métodos HTTP. `ContextConfig` carrega TTL, filtros e `CookieOptions` (`Secure` / `SameSite` / `Path`).
- `bee_orm`: `#[bee(index)]` / `#[bee(unique)]` emitem metadados `IndexDef` via `Model::indexes()`; `migrate` cria índices `{table}_{column}_idx` / `_uniq` (SQLite/Postgres `IF NOT EXISTS`, MySQL via `information_schema.statistics`).
- `bee_config`: o carregamento INI sobrescreve com uma seção runmode (`BEE_RUNMODE` ou `runmode` em `[default]` seleciona `[dev]` / `[prod]`); `#[config(crate = "…")]`; o código gerado usa `serde_json` reexportado.
- `bee_search`: `search_scroll` e `SearchResult::scroll_id` para cursores Elasticsearch/OpenSearch; `InfluxDB::with_token`, `Neo4j::with_basic_auth`, `ArangoDB::with_basic_auth` para servidores autenticados.
- `bee_rust`: repasse de features de todos os backends (`kv-*`, `cache-*`, `search-*`, `graph-*`, `tsdb-*`); `full` agora inclui os crates `search`, `graph` e `tsdb`.

### Segurança
- `bee_session`: chaves de sessão com namespace (`bee:sess:{id}`); `bee_router`: `is_safe_redirect_url` rejeita barras invertidas e fecha o bypass `/\evil.com`.
- `bee_orm`: `order_by` valida `column [ASC|DESC]`, `filter_contains` escapa `%`/`_`/`!` (`ESCAPE '!'`), Postgres retorna `QueryError` para tipos não suportados/falhas de decodificação em vez de `NULL`; ClickHouse escapa identificadores com backticks.

### Alterado
- Cookie de sessão expirado não persiste sessão vazia; `MemoryCache` limpa entradas expiradas a cada 256 escritas; pools SQLite de arquivo definem `busy_timeout=5s` + WAL; `QuerySet` liga `LIMIT`/`OFFSET` como parâmetros; QuestDB `write_batch` rejeita esquemas mistos; a chave do cache de resposta latency tem 128 bits; `bee_cli run --watch` mata o grupo de processos inteiro; a conexão Redis/Memcache compartilhada fica em `bee_cache::shared` (reutilizada por `bee_kv`).

### Limitações
- `SearchResult` ganhou `scroll_id`; tipos Postgres não suportados (arrays, `uuid`, …) agora dão erro; `full` inclui os crates search/graph/tsdb, mas os drivers seguem opt-in; a config lê apenas INI (sem YAML/ENV/toml).

## [1.6.2] — 2026-11-04

### Segurança
- `examples/shortlink`: o lockfile versionado agora resolve `rustls` 0.23.46, `rustls-webpki` 0.103.16, `webpki-roots` 1.0.11 e `tokio` 1.54.1, fechando 6 vulnerabilidades RUSTSEC e 1 aviso de código não seguro; `cargo audit` reporta 0 vulnerabilidades.

### Alterado
- `bee_config`: `serde_json` passou de dependências para dependências de desenvolvimento — é usado apenas pelos testes e não entra mais no grafo de dependências publicado.
- Site: as pilhas de fontes agora usam apenas fontes livres/open source (Noto, JetBrains Mono, DejaVu e similares); os fallbacks proprietários PingFang, Hiragino, Microsoft YaHei, SFMono, Consolas e Georgia foram removidos.

### Removido
- Imagens de doação `docs/coin/` não utilizadas e o schema RuFlo `install.sql`; nenhum deles é referenciado em código, documentação ou CI.

### Site
- Busca bilíngue no lado do cliente com `Ctrl/Cmd+K` na página inicial e no changelog.

## [1.6.1] — 2026-10-26

### Segurança
- A atualização de dependências fecha 7 vulnerabilidades RUSTSEC e 6 avisos de auditoria. `rustls` 0.23.46, `rustls-webpki` 0.103.16, `webpki-roots` 1.0.11, `ctutils` 0.4.4, `tokio` 1.54.1, `lru` 0.18.5 e `yoke` / `yoke-derive` 0.8.4 substituem as versões afetadas; `mysql_async` 0.37.1 e `redis` 1.6 / `deadpool-redis` 0.23.1 removem as cadeias sem manutenção `rustls-pemfile`, `proc-macro-error2` e o `lru` antigo. O `cargo audit` agora reporta 0 vulnerabilidades e 0 avisos.

### Alterado
- `bee_kv` / `bee_cache`: a primeira URL Sentinel agora também fornece as credenciais ACL, o banco de dados, o protocolo e TLS da conexão ao master via `SentinelNodeConnectionInfo`; um master protegido por ACL ou somente TLS funciona quando sua URL Sentinel carrega os mesmos ajustes. As conexões do pool continuam apenas recicladas por PING, sem verificação de papel.
- A atualização do driver MySQL para `mysql_async` 0.37 mantém o comportamento observável inalterado e foi verificada com MySQL 5.7.44 / 8.0.46 / 8.4.11 / 9.7.4 e MariaDB 10.11.19.

## [1.6.0] — 2026-10-25

### Adicionado
- `bee_orm`: ergonomia de sharding — `#[bee(shard_key)]` marca o campo de roteamento (no máximo um; rejeitado em campos `ignore` e em campos `auto` / `auto_now_add` / `auto_now` atribuídos pelo banco de dados, porque o roteamento ocorre antes do insert), `Model::shard_key()` o expõe (`None` / `NULL` não é roteável), e `ShardedPools::for_model` roteia uma instância sem repetir a chave. `ShardedPools::all_shards()` itera os pools configurados, e `sync_all_parallel` migra cada pool × shard de tabela concorrentemente (DDL já aplicado não é revertido).
- `bee_orm`: `OrmError::ShardError` separa uso incorreto de sharding de falhas de consulta; `OrmError` agora é `#[non_exhaustive]` — matches externos precisam de um braço coringa.
- `bee_orm`: `PoolStatus` entre backends com `pool_status()` nos pools sqlite, postgres e mysql (`size` / `available` são `None` no mysql, que não expõe estatísticas), além de `TimedDb` para callbacks de consultas lentas. Benchmarks Criterion cobrem o hashing do router e a renderização SQL do QuerySet.
- `bee_kv` / `bee_cache`: `RedisLock::acquire(key, ttl, wait)` tenta novamente o lock no máximo a cada 50ms até a espera limitada expirar; `RedisPoolStatus` / `pool_status()` fornecem um snapshot de pool próprio do crate; a feature `redis-tls` habilita conexões `rediss://` e as credenciais ACL viajam na URL.
- `bee_kv` / `bee_cache`: stores/caches Sentinel (`RedisSentinelStore`, `RedisSentinelCache`) e stores/caches Cluster (`RedisClusterStore`, `RedisClusterCache`) atrás das features `redis-sentinel` / `redis-cluster`; `mget` / `mset` de cluster rodam como comandos de chave única para evitar `CROSSSLOT`.
- `examples/sharding` e `examples/redis-lock`; a CI compila ambos os exemplos e os benchmarks, fixa MySQL 9.7.4 e mantém o job MariaDB.
- `bee_router`: orçamento de latência opt-in para GET/HEAD com fallback para cache obsoleto — `Router::latency(LatencyConfig::new(cache))` usa 6 ms totais por padrão (4 ms de handler + 2 ms de reserva), armazena respostas GET 200 públicas de até 64 KiB e as reproduz no timeout (`X-Bee-Cache: stale`, `Age`) ou retorna 504. GETs que estouram o tempo continuam em uma tarefa de fundo limitada para aquecer o cache, e `LatencyStats` expõe contadores e P50/P99 aproximados. Métodos de escrita mantêm o comportamento de 30 s/408.

### Alterado
- `OrmError` é `#[non_exhaustive]` e falhas de sharding agora reportam `ShardError` em vez de `QueryError`; matches a jusante precisam de um braço coringa.

### Limitações
- Sentinel: as conexões ao master do pool são recicladas por `PING`, sem verificação de papel, então após um failover um master rebaixado que continue acessível pode servir conexões obsoletas. Via `Config::from_urls` do `deadpool-redis` 0.18 a conexão ao master também não recebe credenciais ACL nem TLS (as credenciais/TLS das URLs Sentinel valem apenas para os Sentinels); um master protegido por ACL ou somente TLS deve conectar diretamente.
- Cluster: os comandos não são limitados por `RedisOptions::response_timeout` — `deadpool-redis` 0.18 não expõe setter; checkout, create e recycle mantêm seus limites de 30s / 5s / 5s.
- Orçamento de latência: apenas GET/HEAD. O prazo limita a resposta, não o trabalho no servidor — consultas bloqueantes do SQLite não podem ser canceladas e comandos Postgres/MySQL/Redis continuam. Respostas em cache são somente públicas e podem ficar obsoletas até o TTL; escritas nunca invalidam o cache; apenas corpos de tamanho exato ≤64 KiB são cacheados; `MemoryCache` não tem limite. Rotas GET de long-poll/streaming devem usar um Router sem `latency`.

## [1.5.0] — 2026-10-25

### Adicionado
- `bee_orm`: suporte a MySQL 5.7 e MariaDB 10.11+ — a matriz de CI agora cobre 5.7 / 8.0 / 8.4 / 9.x mais um job de MariaDB; os testes de integração reconhecem o fornecedor (MariaDB reporta JSON como LONGTEXT e aplica `REFERENCES` no nível da coluna; MySQL 5.7/8.x analisa e ignora).
- `bee_orm`: `Model::create` no MySQL agora usa os metadados `columns()` do modelo para pular a sondagem de `information_schema` a cada insert; modelos escritos à mão sem metadados mantêm a sondagem antiga. A dica é autoritativa — divergência entre schema e modelo não é suportada.
- `bee_orm::shard`: `ShardedPools::{pools, pool, len, is_empty}` expõem os shards configurados para operações; `ShardHandle` repassa a dica de auto-incremento.
- `bee_kv` / `bee_cache`: métricas de pool `status()`; `RedisOptions` público (`max_size`, `response_timeout`) com `with_options`; `RedisLock::try_lock_with_watchdog` renova o TTL até release/drop (o TTL do watchdog deve ser >= 30ms).
- Interno: um gate de CI de consistência de documentação (`scripts/check-docs.sh`), um script de renderização de prévia social e os fixtures de teste compartilhados extraídos de `tests/mod.rs`.

## [1.4.0] — 2026-10-25

### Adicionado
- `bee_orm`: compatibilidade com MySQL 8.0 / 8.4 / 9.x, verificada por uma matriz de CI. MySQL 9 aplica `REFERENCES` no nível da coluna (8.0/8.4 analisam e ignoram); crie primeiro as tabelas referenciadas.
- `bee_orm`: `shard::{ShardedPools, HashRouter, ShardRouter}` — sharding hash com chave obrigatória para bancos e tabelas; sem consultas ou transações entre shards.
- `bee_kv` / `bee_cache`: pool de conexões Redis real (`deadpool-redis`) e `bee_kv::RedisLock` (`SET NX PX` + liberação Lua).

## [1.3.0] — 2026-10-13

### Corrigido
- `bee_tsdb` / `bee_graph`: ativar uma única feature de backend não compilava — o helper compartilhado `http_client` morava dentro dos módulos `influxdb` / `neo4j` (sob gate de feature), então uma build só com `iotdb` / `questdb` / `arangodb` / `nebulagraph` falhava com unresolved import; agora ele mora no `crate::http` de cada crate (com cfg apenas sobre os backends que o usam), e cada feature de backend isolada compila sozinha — a matriz de features foi repassada item a item
- `bee_router`: a feature opcional `security` migra para **security-rust 4.0.0** — `Scanner` / `DetectionResult` / `AttackCategory` / `Severity` mantêm a forma do 1.x, sem mudança de código no bee_router; a superfície de capacidade cresce: 32 detectores embutidos (novos: `format_string`, `log4shell`, HPP, `formula_injection`, reDoS), os detectores agora são graduados em forte/fraco (sinais fracos fixados em `Severity::Low`) e `Scanner::assess` foi adicionado. O filtro continua bloqueando a qualquer detecção, então **sinais fracos (ex.: parâmetro de consulta repetido) agora também são bloqueados** — não há mais ponto de injeção de scanner próprio; para liberá-los, construa seu próprio `Filter` em torno de `SecurityFilter::scanner()`. O grafo de dependências passa de "1.x junto com 4.x" para uma única security-rust 4.0.0; documentação sincronizada
- duplicações mescladas: `bee_tsdb` / `bee_graph` / `bee_search` mantêm uma só cópia dos helpers de conexão e mapeamento de erros (o nome do backend agora é passado pelo chamador, textos de erro inalterados; `aggregation_fn` vai para a lib do `bee_tsdb`), `backtick` / `esc` do `bee_graph` juntam-se ao seu módulo `http`, o `bee_orm` extrai `dedup_pk_values` / `index_rows_by` e a cláusula de chave estrangeira do `migrate`, `bee_session::refresh` reutiliza `load`, e `watch_path` do `bee_config` absorve o caminho de chamada restante de `wait_for_change`; mensagens de erro do `bee_search` recuperam o nome do backend, e o stub de teste do `bee_kv` passa a ser privado dos seus testes
- API pública removida (daí a versão minor): `Context::set_params` / `param`, `SecurityFilter::with_scanner`, `Traversal::edge_labels` → `edge_label: Option<String>` (os três backends já usavam só a primeira etiqueta — comportamento inalterado), `GraphError::EdgeNotFound`, `ConfigError::ParseError` / `TypeMismatch`, `bee_config::watch_path_timeout` e `bee_logs::Logger::async_` (um interruptor que `init()` nunca lia) — todas sem chamadas
- dependências mortas removidas: `bee_router` (`tracing` / `http` / `bee_config` / `bee_logs`), `bee_session` (`async-trait`), `bee_config_macro` (`proc-macro2`) e os `dev` `serde` duplicados em `bee_tsdb` / `bee_graph` / `bee_search`

## [1.2.3] — 2026-10-06

### Corrigido
- `bee_cli`: o scaffold não gera mais projetos que não compilam — o template do `new` nomeava um pacote que não resolve (`bee-rust`; publicado como `bee_rust`) e o template de controller não tinha `#[async_trait]` e usava o caminho raiz privado de `RouterError`; um novo teste com gate `BEE_CLI_E2E` gera um projeto e roda `cargo check` de ponta a ponta
- docs: o exemplo de controller da api está na forma compilável (dependência própria `async-trait`, `bee_rust::bee_router::context::RouterError`); ficam documentados o uso de `#[bee(crate = "bee_rust::bee_orm")]` para projetos só com `bee_rust`, a sintaxe de rota `{name}` com a regra do prefixo vazio de `ns` e o uso de `create()`; um fragmento em coreano no doc api em bengali foi corrigido
- `examples/shortlink`: detalhes de erro interno vão para o log em vez do corpo da resposta, a validação de URL rejeita host vazio e caracteres de controle, e `create_link` / `add_tag` agora usam `Model::create()` (o insert de `Click` no caminho quente 302 continua `insert()`)

## [1.2.2] — 2026-10-06

### Adicionado
- `bee_orm`: `Model::create() -> Result<Self>` — insere e devolve a instância completa, com a chave primária atribuída pelo banco já preenchida (`INSERT … RETURNING *` no sqlite / postgres, `LAST_INSERT_ID()` + releitura no mysql); `insert()` não muda e continua devolvendo linhas afetadas
- `bee_orm`: o atributo `#[bee(crate = "…")]` — aponta a derive para o caminho do crate ORM (ex.: `#[bee(crate = "bee_rust::bee_orm")]` quando só o metacrate `bee_rust` é dependência); omiti-lo mantém a expansão byte a byte idêntica
- configuração de build do docs.rs completada para os oito crates com módulos públicos atrás de feature (`all-features = true`) — a documentação de features de backend e a tabela de atributos da derive estavam invisíveis no docs.rs

## [1.2.1] — 2026-10-06

### Adicionado
- `bee_orm`: campos de data e Decimal atrás de features opt-in — `chrono` (`NaiveDate` / `NaiveDateTime` / `DateTime<Utc>`) e `rust_decimal` (`Decimal`) mapeiam para os tipos SQL `Date` / `DateTime` / `DateTimeTz` / `Decimal` nos três backends; o `bee_rust` encaminha como `orm-chrono` / `orm-rust_decimal` (fora do `full`)
- `bee_orm`: limites honestos desses tipos — sqlite guarda como TEXT (`typeof` = `text`; declarar DECIMAL daria afinidade NUMERIC e viraria `"1.50"` em REAL 1.5 sem aviso), mysql mantém microssegundos em `datetime(6)` / `timestamp(6)` (TIMESTAMP volta como UTC, DATETIME segue naive) e no pg um `numeric` acima de 29 dígitos significativos volta `NULL`; `NaiveTime` / `DateTime<Local>` / `FixedOffset` / nanossegundos ficam fora e exigem `#[bee(sql_type = "…")]`, e com a feature desligada o modelo não compila (E0277)

### Corrigido
- `bee_orm`: o aviso de relação m2m ausente agora escreve o ident do tipo (`#[bee(m2m(Author))]`) em vez do nome da tabela — a sugestão compila mesmo com a tabela renomeada
- CI: `rust-toolchain` ganhou o input explícito `toolchain: stable`; os dois arquivos de teste que quebravam `clippy --all-targets` sem features receberam gates cfg de arquivo (bee_cache / bee_kv) e o doctest m2m do `bee_orm` ficou agnóstico de backend; o teste ponta a ponta de `migrate` do CLI agora compila o crate scratch online (offline só passava com cache local quente) e roda no CI via `BEE_CLI_E2E=1`

## [1.2.0] — 2026-10-06

### Adicionado
- `bee_orm`: o ORM agora executa de ponta a ponta — parâmetros tipados `Value` (Null / Bool / Int / Float / Text / Bytes), `#[derive(Model)]` com `#[bee(table / column / pk / auto / ignore)]`, `insert` / `update` / `delete` no modelo e execução do QuerySet (`all` / `one` / `count` / `exists` / `update` / `delete`)
- `bee_orm`: pools de conexões para os três backends (`pool::{sqlite, postgres, mysql}::Pool`) — `connect(dsn, max_size)`, `get()` → `CheckedConn`, `query` / `execute`, `status()` e transações via `begin` / `commit` / `rollback`; uma conexão descartada no meio da transação é revertida no sqlite e no postgres
- `bee_orm`: nova feature `postgres-tls` (PostgreSQL via TLS, raízes Mozilla embutidas) e pools reforçados — timeouts de 30 s / 10 s e cache de instruções preparadas no pool postgres
- `bee_orm`: ciclo de vida do modelo — carimbos de tempo com `#[bee(auto_now_add)]` / `#[bee(auto_now)]`, exclusão lógica com `#[bee(soft_delete)]` (delete inverte a flag; `with_deleted()` / `hard_delete()` a contornam), hooks (before/after de insert/update/delete), `Model::insert_many` (lotes de 999 parâmetros, não transacional) e `QuerySet::filter_in` com agregados `sum` / `avg` / `min` / `max`
- `bee_orm`: migrações não destrutivas — `migrate::{create_table, add_missing_columns, sync}` geram DDL conforme o dialeto (sqlite `AUTOINCREMENT` / postgres `IDENTITY` / mysql `AUTO_INCREMENT`), criando tabelas e adicionando colunas ausentes sem nunca remover nem alterar
- `bee_orm`: relações por chave estrangeira — `#[bee(fk = Target)]` (com `#[bee(sql_type = "…")]`) emite DDL de FK e `rel::{fk_column_to, belongs_to, children, children_for}` as leem; a aplicação depende do backend: postgres e sqlite (build bundled) aplicam a referência, mysql ignora `REFERENCES` inline (lacuna para o round 5+)
- `bee_orm`: relações many-to-many — `#[bee(m2m(Target))]` declara a relação, `m2m::{attach, detach, related, related_for, related_ids}` a leem e escrevem, e `create_table` / `sync` criam a tabela de junção (`add_missing_columns` nunca a toca)
- `bee_orm`: colunas JSON — campos `serde_json::Value` mapeiam para `TEXT` / `JSONB` / `JSON` conforme o backend, com semântica de NULL honesta: SQL `NULL` → `None`, um documento JSON `null` armazenado → `Some(Json::Null)`
- `bee_orm`: chaves estrangeiras em nível de tabela no MySQL (opt-in) — `MigrateOptions { table_level_fk }` com `sync_with` / `create_table_with` / `add_missing_columns_with`; desligadas por padrão, e linhas órfãs preexistentes fazem `ADD CONSTRAINT` falhar em vez de serem omitidas em silêncio
- `bee_orm`: `Pool::connect_tls_with` para uma `rustls::ClientConfig` própria, mais um reexport de `bee_orm::rustls` para a versão sempre bater; `connect_tls` mantém as raízes webpki embutidas
- `bee_rust`: quatro features de encaminhamento — `orm-sqlite` / `orm-postgres` / `orm-postgres-tls` / `orm-mysql` encaminham um backend do `bee_orm` através do `bee_rust` (nenhuma está em `full`)
- `bee_cli`: `bee-rust migrate init` gera `src/bin/bee_migrate.rs` (recusa sobrescrever um arquivo existente) e `bee-rust migrate run` o executa via `cargo run --bin bee_migrate`
- `bee_kv` / `bee_cache`: os backends Redis sobrevivem a conexões derrubadas — o `ConnectionManager` por baixo reconecta sob demanda (sem thread em segundo plano) com backoff exponencial e jitter (o comando que esbarra na queda falha; o próximo espera a conexão nova)
- `bee_kv` / `bee_cache`: backends memcached (`MemcacheStore` no bee_kv, `MemcacheCache` no bee_cache); `incr` cria o contador antes do delta, contadores sem sinal param em 0, e TTL 0 exclui a chave

### Alterado
- As migrações e relações do bee_orm (incluindo many-to-many), o subcomando `bee-rust migrate`, os backends Redis / Memcached e as features de encaminhamento ORM do `bee_rust` deixaram de ser marcados como planejados na documentação
- os drivers de busca / grafos / séries temporais deixaram de ser marcados nos docs como planejados ou como stub de trait, passando a implementados (features opt-in); os exemplos antigos foram corrigidos (nomes de tipos inexistentes `ElasticsearchEngine` / `Neo4jDB`, esquema `bolt://` incorreto)

## [1.1.5] — 2026-09-25

### Adicionado
- READMEs condensados para o crates.io em mais 11 idiomas: `docs/crates-readme.{ja,ko,ru,de,fr,es,pt,hi,ar,bn,id}.md`. O seletor de idioma da página do crates.io agora aponta para esses arquivos em vez dos READMEs completos do repositório, então cada idioma recebe o mesmo documento curto voltado ao desenvolvedor.

## [1.1.4] — 2026-09-25

### Alterado
- A página do crates.io (`docs/crates-readme.md`) agora é bilíngue: inglês em cima, chinês abaixo. O crates.io renderiza apenas um README por crate e não oferece seletor de idioma na página, então o inglês fica na primeira tela e o texto em chinês permanece na mesma página.

## [1.1.3] — 2026-09-25

### Adicionado
- A página do crates.io (`docs/crates-readme.md`) agora traz um seletor de 13 idiomas que aponta para os READMEs do repositório

### Corrigido
- `docs/api.*`: 11 traduções não tinham link para o original em chinês (`api.md`)
- `docs/CHANGELOG.zh.md` e `docs/CONTRIBUTING.zh.md` eram os únicos arquivos da sua família sem link para si mesmos

## [1.1.2] — 2026-09-24

### Adicionado
- `docs/crates-readme.md`: um README dedicado às páginas do crates.io — instalação, exemplo executável (retirado de `examples/hello`, coberto pelos seus testes E2E), tabela de feature flags e índice de sub-crates
- `scripts/publish.sh`: publica os crates do workspace um a um, ignora os já enviados e, em caso de limitação de taxa, aguarda o horário de nova tentativa devolvido pelo crates.io

### Corrigido
- A suíte de testes não compilava (`cargo test --workspace` falhava na main): no teste de integração do `bee_router` faltava `Serialize` em `Submit` (devolvido como resposta `Json`), faltava `Router::build()` em dois helpers e faltava `&` em oito chamadas a `status_line`
- Os testes do exemplo `hello` referenciavam um nome `CARGO_BIN_EXE` incorreto — o target binário mantém o hífen (`CARGO_BIN_EXE_hello-bee`)
- O teste de autoescape de template do `hello` verificava `&#39;` enquanto o tera emite `&#x27;`; o comportamento de escape em si estava correto
- Lints do Clippy `manual_split_once` e `manual_range_contains` no `bee_cli`; um import não utilizado no teste de integração do `bee_router`

### Alterado
- Todos os crates agora trazem metadados `readme` e `repository` — antes nenhuma página do crates.io renderizava um README e seis crates não tinham `repository`
- `examples/hello` está marcado com `publish = false`: permanece no workspace como harness de testes E2E, mas já não é publicado no crates.io

## [1.0.6] — 2026-08-07

### Adicionado
- Implementações reais do `bee_cli`: `new` (scaffolding de projetos), `generate controller/model`, `run` com hot reload via `--watch`, `pack` (build de release + cópia para `dist/`)
- Testes unitários da CLI para scaffolding e geração de código (7 novos testes)

### Corrigido
- `bee_rust::init()` agora fica atrás da feature `logs` — builds com features reduzidas (ex.: `--no-default-features --features kv`) voltam a compilar
- Lint `unnecessary_map_or` do Clippy em `bee_kv::InMemoryKvStore::exists`
- `rustfmt.toml` removeu opções exclusivas do nightly que eram silenciosamente ignoradas no stable; o workspace agora passa em `cargo fmt --all --check`
- `doc = false` no binário `bee_cli` para eliminar a colisão do nome do arquivo de saída do rustdoc com o `bee_rust`
- A porta do exemplo `hello` agora é configurável pela variável de ambiente `PORT`

### Alterado
- `bee-rust migrate` reporta "not implemented" e sai com código de erro diferente de zero (planejado)
- README / README.en atualizados para descrever o comportamento real da CLI

## [1.0.4] — 2026-07-29

### Adicionado
- Filtro de detecção de ataques de segurança via `security-rust` (27 detectores)
- `SecurityFilter` com cobertura para XSS, injeção de SQL, injeção de comandos e path traversal
- Feature flag `security` em `bee_rust` e `bee_router`

### Alterado
- README atualizado com a documentação do recurso de segurança
- README atualizado com a seção de apoio por pagamento (WeChat Pay / Alipay)

### Corrigido
- Sintaxe de identificador raw do Tera em `bee_template` para a edição 2024 do Rust

## [1.0.3] — 2026-07-29

### Adicionado
- Estrutura inicial do workspace com 13 crates
- Roteamento MVC com o trait `Controller` e o `Router`
- ORM com o builder `QuerySet` e a macro derivada `Model`
- Abstração de trait KV/Cache com os backends Redis e Memory
- Gerenciamento de sessão com os backends Memory/Redis
- Gerenciamento de configuração com suporte a INI/YAML/ENV e hot reload
- Renderização de templates via Tera
- Logs com integração com tracing
- Scaffolding de CLI e geração de código
- Stubs de traits para os mecanismos de busca, grafos e séries temporais (drivers planejados)

[1.0.4]: https://github.com/erikwang2013/bee-rust/compare/v1.0.3...v1.0.4
[1.0.3]: https://github.com/erikwang2013/bee-rust/releases/tag/v1.0.3
