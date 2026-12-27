<!-- Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz -->
# Beerust

[简体中文](../README.md) · [English](README.en.md) · [한국어](README.ko.md) · [Русский](README.ru.md) · [Deutsch](README.de.md) · [Français](README.fr.md) · [Español](README.es.md) · [Português](README.pt.md) · [हिन्दी](README.hi.md) · [العربية](README.ar.md) · [বাংলা](README.bn.md) · [Bahasa Indonesia](README.id.md) · [日本語](README.ja.md)

Beerust एक Rust भाषा का production-grade Web फ्रेमवर्क है, जिसका डिज़ाइन दर्शन Go के Beego फ्रेमवर्क से लिया गया है, और इसे Rust के विशिष्ट trait, macro और type system के साथ पुनः व्यक्त किया गया है।

## परियोजना शुभंकर: Rusty

<img src="rusty.svg" width="360" alt="Rusty सामने से मँडराता हुआ, पंख गोलाकार फैले हुए, अगले पंजों में जंग-नारंगी टूलबॉक्स पकड़े हुए">

### चरित्र कार्ड

**नाम** Rusty (जंगी) — Rust के जंगी रंग के नाम पर, और वही जंग जो इसके काम वाले पतलून पर सनी हुई है।

**रूप**: एक रोएँदार इंजीनियर मधुमक्खी। एम्बर-सुनहरा रोआँ गोल-गोल पेट को ढँके हुए है, तीन कोयला-काली धारियाँ टेढ़ी बंधी काम वाली पट्टियों जैसी; चार पारदर्शी पंख इतने पतले कि रोशनी उनमें से छन जाए, मँडराते समय धुंधली छाया गूँजती है; संयुक्त आँखें काँच के मोतियों जैसे दो काल-पाषाण (obsidian), हर एक पर एक हाइलाइट; अगले पंजों में एक घिसकर चमकता जंग-नारंगी टूलबॉक्स — यही इसकी पराग-टोकरी है, जिसमें कभी पराग नहीं, बल्कि डिपेंडेंसीज़ भरी रहती हैं।

**व्यक्तित्व**: काम-दीवाना, हँसमुख, हल्का-सा जुनूनी-बाध्यकारी (OCD)।

- छत्ते की मरम्मत करते समय एंटीना से हर कोशिका की जाँच करता है, जैसे lint चलाने जैसी पक्की सूझबूझ
- पराग-टोकरी में डिपेंडेंसी के संस्करण कसकर लॉक रखता है, कोई उन्हें छुए तो भिड़ जाता है
- bug का पीछा करते समय हवा में स्थिर मँडराता है, पंख इतनी तेज़ी से फड़फड़ाते हैं कि केवल एक धुंधला गोला दिखता है
- नया संस्करण जारी करने के दिन छत्ते के द्वार पर मधुमक्खी का 8-आकार का झूमता नृत्य करता है

### दृश्य विशिष्टताएँ

| तत्व | विशिष्टता |
|------|------|
| मुख्य शरीर | एम्बर-सुनहरा `#F5B301`, पेट का रोआँ छोटा और घना, किनारों पर हाइलाइट की परत |
| धारियाँ | कोयला-काला `#1F1A17`, तीन, केवल पेट पर |
| पंख | पारदर्शी हल्का नीला `#CFE8F5`, 40% अपारदर्शिता, शिराएँ दिखती हैं |
| संयुक्त आँखें | गहरा भूरा-काला `#2A1E16`, अंडाकार, ऊपर-बाएँ कोने में एक हाइलाइट |
| सजावट | जंग-नारंगी `#B7410E` (टूलबॉक्स, बो-टाई), जंग का रंग इसकी पहचान है |

### भाव-चिह्न सेट

| भाव | चित्र | कब |
|------|------|---------|
| ऊर्जा से भरपूर | `(^o^)` रोआँ खड़ा, पंख तेज़ आवृत्ति से काँपते | जब सभी परीक्षण पास होते हैं |
| मँडरा-डिबगिंग | `o(°▽°)o` हवा में मँडराता, केवल पंखों की धुंधली छाया | जब किसी पेचीदा bug का पीछा कर रहा हो |
| भरपूर वापसी | `(≧▽≦)` टूलबॉक्स उभरा हुआ, टेढ़ा-मेढ़ा उड़ता | जब नया ड्राइवर सफलतापूर्वक जुड़ता है |
| ऊँघना | `(-_-)zZ` छत्ते के द्वार पर बैठा, एंटीना झुके हुए | देर रात जब कोई ट्रैफ़िक नहीं होता |
| भड़कना | `(#°益°)` डंक खड़ा | जब सुरक्षा फ़िल्टर किसी हमले को रोकता है |

### विशिष्ट हरकतें

1. **मँडरा-डिबगिंग** — bug मिलते ही कोड के ऊपर मँडराता है, पंख गूँजती हुई धुंधली छाया बन जाती हैं, और तब तक घूरता रहता है जब तक तुम ठीक न कर दो।
2. **8-आकार का झूमता नृत्य** — हर नए संस्करण के जारी होने पर छत्ते के चारों ओर पूरा चक्कर लगाकर नाचता है, पूरे छत्ते को घोषित करता है "फूल खिल गए हैं"। असली मधुमक्खियाँ इससे फूलों के स्रोत की स्थिति बताती हैं, Rusty इससे changelog पहुँचाता है।
3. **संवारना** — अगले पंजों से बार-बार एंटीना साफ़ करता है। तुम सोचते हो यह सज-धज रहा है, असल में यह जाँच रहा है कि कॉन्फ़िगरेशन का हॉट-अपडेट हुआ या नहीं।

### यह कहाँ-कहाँ दिखाई देगा

- **Logo**: सामने से मँडराती मुद्रा, पंख गोलाकार फैले, बिल्कुल नाम को घेरते हुए।
- **404 पेज**: एक खाली फूलों के खेत पर मँडराता, हैरानी से चक्कर लगाता — "शहद कहाँ है?"
- **CLI**: स्टार्टअप बैनर पर एक छोटी मधुमक्खी, परीक्षण चलते समय पास बैठकर निगरानी करती।
- **रिलीज़ घोषणा**: वह तस्वीर जिसमें वह 8-आकार का नृत्य कर रहा है।

## डिज़ाइन लक्ष्य

| लक्ष्य | मानदंड |
|------|------|
| **डेवलपर अनुभव** | `bee-rust new` से पहली रिक्वेस्ट तक < 30 सेकंड |
| **प्रदर्शन** | कंट्रोलर परत का ओवरहेड < 5% (नंगे axum की तुलना में), P99 रूटिंग विलंबता < 100µs |
| **संकलन गति** | मेटा crate का पूर्ण संकलन < 60s (release), वृद्धिशील संकलन < 5s |
| **बाइनरी आकार** | न्यूनतम ऐप (केवल router) < 5MB (strip + LTO) |
| **सुरक्षा** | 0 unsafe बिज़नेस कोड; सभी FFI अलग `*-sys` crates में लिपटे हुए |
| **अनुकूलता** | Rust 1.80+ MSRV, stable का अनुसरण करता है |

## डिज़ाइन सिद्धांत

1. **Beego का दर्शन, Rust की अभिव्यक्ति** — MVC, नेमस्पेस, फ़िल्टर चेन, trait + macro से लागू
2. **क्रमिक वृद्धि** — न्यूनतम कोर केवल axum + tokio पर निर्भर, बाकी सब feature gate
3. **स्पष्टता, अंतर्निहितता से बेहतर** — रूट रजिस्ट्रेशन, मॉडल मैपिंग, मिडलवेयर क्रम — सब कोड में स्पष्ट घोषित
4. **शून्य-लागत अमूर्तता** — trait स्थिर डिस्पैच, macro संकलन-समय विस्तार, कोई वर्चुअल फ़ंक्शन ओवरहेड नहीं
5. **स्टोरेज इंजन स्वतंत्रता** — हर इंजन का trait अलग से बदला जा सकता है, ऊपरी बिज़नेस पर कोई असर नहीं
6. **अंतर्निहित अवलोकनीयता** — tracing + metrics पूरे फ्रेमवर्क में फैले, संरचित लॉग डिफ़ॉल्ट रूप से चालू

## आर्किटेक्चर डिज़ाइन

### Crate टोपोलॉजी

```
bee_rust/           # मेटा crate, re-export + feature flags
bee_router/         # रूटिंग + कंट्रोलर + Context + फ़िल्टर चेन
bee_orm/            # ORM — Model trait + QuerySet
bee_kv/             # KV/Cache एकीकृत अमूर्तता — Redis / Memcached
bee_search/         # खोज/विश्लेषण इंजन — Elasticsearch + OpenSearch + ClickHouse
bee_graph/          # ग्राफ़ डेटाबेस — Neo4j + NebulaGraph + ArangoDB
bee_tsdb/           # टाइम-सीरीज़ डेटाबेस — InfluxDB + Apache IoTDB + QuestDB
bee_config/         # कॉन्फ़िगरेशन प्रबंधन — INI + हॉट-अपडेट
bee_cache/          # कैश अमूर्तता — Memory / Redis / Memcache
bee_session/        # Session — Memory, Redis (लागू) / Cookie, Database (योजनाबद्ध) बैकएंड
bee_logs/           # लॉगिंग — बहु-स्तरीय लॉग + tracing एकीकरण
bee_template/       # टेम्पलेट रेंडरिंग — tera पर आधारित
bee_cli/            # CLI — स्कैफोल्डिंग/कोड जनरेशन/डेव रन/पैकेजिंग (migrate init/run शामिल)
```

### आर्किटेक्चर आरेख

```
                          ┌───────────────────────┐
                          │  bee_rust  (meta)      │
                          │  re-export + features  │
                          └───────────┬───────────┘
                                      │
              ┌───────────────────────┼───────────────────────┐
              │                       │                       │
     ┌────────▼────────┐    ┌────────▼────────┐    ┌────────▼────────┐
     │    Web Layer     │    │   Data Layer    │    │   Tool Layer    │
     └────────┬────────┘    └────────┬────────┘    └────────┬────────┘
              │                       │                       │
  ┌───────────┼───────────┐  ┌───────┼───────┐  ┌───────────┼───────────┐
  │ bee_router            │  │ bee_orm        │  │ bee_cli               │
  │  - route register     │  │  - Model/Query  │  │  - scaffolding        │
  │  - controller trait   │  │  - QuerySet    │  │  - hot reload          │
  │  - filter chain       │  │  - Connection   │  │  - code generation    │
  │  - param extract      │  │                 │  │                       │
  ├────────────────────────┤  ├────────────────┤  ├───────────────────────┤
  │ bee_template           │  │ bee_config     │  │ bee_logs              │
  │  - template render     │  │  - INI         │  │  - multi-level log    │
  │  - HTML/JSON           │  │  - hot reload   │  │  - tracing integrate  │
  ├────────────────────────┤  ├────────────────┤  └───────────────────────┘
  │ bee_session            │  │ bee_cache      │
  │  - session management  │  │  - cache trait  │
  │  - Memory/Redis        │  │  - Mem/Redis    │
  └────────────────────────┘  └────────────────┘

  ┌─────────────────────────────────────────────────────────┐
  │                   Storage Engine Layer                   │
  ├──────────────────┬──────────────────────────────────────┤
  │ bee_kv           │  Redis / Memcached                   │
  │ bee_search       │  Elasticsearch + OpenSearch + ClickHouse │
  │ bee_graph        │  Neo4j + NebulaGraph + ArangoDB      │
  │ bee_tsdb         │  InfluxDB + Apache IoTDB + QuestDB   │
  └──────────────────┴──────────────────────────────────────┘
```

### Crate निर्भरताएँ

```
bee_config (कोई निर्भरता नहीं)
bee_logs   (कोई निर्भरता नहीं)
bee_cache  → bee_config
bee_kv     → bee_config
bee_session → bee_cache, bee_config
bee_template (कोई निर्भरता नहीं)
bee_orm    → bee_config, bee_cache
bee_search → bee_config
bee_graph  → bee_config
bee_tsdb   → bee_config
bee_router → bee_session, bee_template, bee_config, bee_logs
bee_cli    → bee_router, bee_orm
bee_rust   → उपरोक्त सभी crates (re-export)
```

### समर्थित डेटाबेस

| श्रेणी | डेटाबेस | संबंधित Crate | Feature Flag |
|------|--------|-----------|-------------|
| **रिलेशनल** | SQLite | `bee_orm` | `sqlite` (bee_rust: `orm-sqlite`) |
| | PostgreSQL | `bee_orm` | `postgres` / `postgres-tls` (bee_rust: `orm-postgres` / `orm-postgres-tls`) |
| | MySQL 5.7 / 8.0 / 8.4 / 9.x · MariaDB 10.11+ | `bee_orm` | `mysql` (bee_rust: `orm-mysql`) |
| | TiDB | `bee_orm` | `mysql` |
| **फ़ील्ड प्रकार** | दिनांक / Decimal | `bee_orm` | `chrono` / `rust_decimal` (bee_rust: `orm-chrono` / `orm-rust_decimal`) |
| **KV / कैश** | Redis | `bee_kv` / `bee_cache` | `redis` / `redis-tls` / `redis-sentinel` / `redis-cluster` |
| | Memcached | `bee_kv` / `bee_cache` | `memcached` / `memcache` |
| **खोज / विश्लेषण** | Elasticsearch | `bee_search` | `elasticsearch` |
| | OpenSearch | `bee_search` | `opensearch` |
| | ClickHouse | `bee_search` | `clickhouse` |
| **ग्राफ़ डेटाबेस** | Neo4j | `bee_graph` | `neo4j` |
| | NebulaGraph | `bee_graph` | `nebulagraph` |
| | ArangoDB | `bee_graph` | `arangodb` |
| **टाइम-सीरीज़ डेटाबेस** | InfluxDB | `bee_tsdb` | `influxdb` |
| | Apache IoTDB | `bee_tsdb` | `iotdb` |
| | QuestDB | `bee_tsdb` | `questdb` |

### अनुरोध फ़िल्टर चेन

```
अनुरोध → [SecurityFilter हमला-पता लगाना] → [Session पुनर्स्थापना] → [पैरामीटर सत्यापन] → [prepare हुक] → [handle प्रोसेसिंग] → [finish हुक] → प्रतिक्रिया
                  ↓ कोई भी चरण बाधित हो सकता है (Beego के Abort के समान)
```

## फ़ीचर परिचय

फ़ीचर अवलोकन नीचे दिया गया है; प्रत्येक मॉड्यूल के विस्तृत उपयोग, कोड उदाहरण और API विवरण के लिए [API संदर्भ](api.hi.md) देखें।

### Web कोर (bee_router)

MVC कंट्रोलर: `Controller` trait + `Context`, रूट नेमस्पेस, RESTful विधि रजिस्ट्रेशन और अनुरोध फ़िल्टर चेन का समर्थन करता है।

- प्रतिक्रिया आउटपुट: `ctx.json()` / `ctx.text()` / `ctx.html()`
- रीडायरेक्ट / रोकना: `ctx.redirect()` / `ctx.abort()`
- सत्र और पैरामीटर: `ctx.session` / `ctx.session_mut()`
- लेटेंसी बजट (वैकल्पिक): `Router::latency(LatencyConfig::new(cache))` GET/HEAD को डिफ़ॉल्ट 6 ms का कुल बजट देता है (4 ms हैंडलर + 2 ms कैश-फ़ॉलबैक आरक्षित); सार्वजनिक प्रतिक्रियाएँ कैश की जाती हैं और टाइमआउट पर `X-Bee-Cache: stale` के साथ दोबारा भेजी जाती हैं, अन्यथा अनुरोध 504 लौटाता है। लिखने के संचालन 30 s टाइमआउट बनाए रखते हैं; `LatencyStats` P50/P99 उजागर करता है।
- इडेम्पोटेंट रीप्ले (वैकल्पिक): `Router::idempotency(IdempotencyConfig::new(cache))` गैर-GET/HEAD अनुरोधों पर `Idempotency-Key` की माँग करता है (1–128 ASCII अल्फ़ान्यूमेरिक या `-_.`, अन्यथा 400); हैश की गई कुंजी का स्कोप method, path, `Host`, `Authorization`, `Cookie`, `Accept`, `Content-Type` और body से तय होता है; पूर्ण 2xx प्रतिक्रियाएँ (≤ 1 MiB) `X-Bee-Idempotency: replayed` के साथ दोबारा भेजी जाती हैं और दोबारा भेजते समय `Age` हटा दिया जाता है; जिन प्रतिक्रियाओं के `Cache-Control` में `no-store` / `private` / `no-cache` होता है वे कैश नहीं की जातीं; बड़े अनुरोध body पर 413, और प्रक्रिया के भीतर चल रहे डुप्लिकेट पर 409 `in-progress`; कैश I/O की टाइमआउट सीमा 2 s है।

### सुरक्षा जाँच (`security` feature)

[security-rust](https://crates.io/crates/security-rust) पर आधारित हमला-पता लगाने वाला फ़िल्टर, जो XSS, SQL इंजेक्शन, कमांड इंजेक्शन, SSRF आदि 32 प्रकार के हमलों को कवर करता है, एक पंक्ति में चालू:

```rust
let security = SecurityFilter::new();  // सभी 32 डिटेक्टर चालू
```

### ORM (bee_orm)

`#[derive(Model)]` डिराइव मैक्रो (`#[bee(table / column / pk / auto / ignore / auto_now_add / soft_delete / shard_key)]` सहित) + QuerySet चेन क्वेरी और निष्पादन (`all` / `one` / `count` / `exists` / `update` / `delete` / `filter_in`, एग्रीगेट `sum` / `avg` / `min` / `max`) + गैर-विनाशकारी माइग्रेशन (`migrate::create_table` / `add_missing_columns` / `sync`) + संबंध पढ़ना (`belongs_to` / has_many `children*` / many-to-many `m2m`) + JSON कॉलम (`serde_json::Value`) + तीनों बैकएंड के लिए कनेक्शन पूल (ट्रांज़ैक्शन और टाइमआउट सहित), SQLite, PostgreSQL, MySQL, TiDB का समर्थन करता है; key-required डेटाबेस/टेबल शार्डिंग (`ShardedPools` + `HashRouter` — `#[bee(shard_key)]` / `for_model` सीधे इंस्टेंस से रूट करते हैं; शार्ड कुंजी कॉलर द्वारा दी जानी चाहिए — कभी भी auto/टाइमस्टैम्प फ़ील्ड नहीं — और NULL रूट करने योग्य नहीं है; हर क्वेरी में शार्ड कुंजी होनी चाहिए, क्रॉस-शार्ड क्वेरी या ट्रांजैक्शन समर्थित नहीं हैं)। MySQL 5.7–9.x और MariaDB 10.11+ समर्थित हैं; `sync_all_parallel` सभी शार्ड को समवर्ती रूप से माइग्रेट करता है, और `all_shards()` / `pools()` संचालन के लिए कॉन्फ़िगर किए गए पूल उजागर करते हैं। साझा `PoolStatus` / `pool_status()` और धीमी क्वेरी के लिए `TimedDb` रैपर सभी बैकएंड पर लागू होते हैं; शार्डिंग विफलताओं का अपना `OrmError::ShardError` है, और `OrmError` `#[non_exhaustive]` है। `CheckedConn` `Db` लागू करता है, इसलिए `Model` / `QuerySet` संचालन (जिसमें `create()` के बाद की रीड-बैक भी शामिल है) उसी कनेक्शन पर `begin()` ट्रांज़ैक्शन के भीतर चलते हैं; ड्रॉप होने या त्रुटि पर रोलबैक होता है (SQLite में सिंक्रोनस, PostgreSQL/MySQL में Tokio रनटाइम पर best-effort, और रनटाइम न होने पर MySQL पूल चेक-आउट रीसेट पर वापस आता है), और MySQL की बहु-स्टेटमेंट insert/ट्रांज़ैक्शन प्रक्रियाएँ एक ही लॉक के नीचे क्रमबद्ध होती हैं।

### कॉन्फ़िगरेशन प्रबंधन (bee_config)

`#[derive(Config)]` डिराइव मैक्रो, INI लोडिंग और हॉट-अपडेट का समर्थन करता है।

### स्टोरेज इंजन

KV / Cache (Redis / Memcached), खोज इंजन (Elasticsearch / OpenSearch / ClickHouse), ग्राफ़ डेटाबेस (Neo4j / NebulaGraph / ArangoDB), टाइम-सीरीज़ डेटाबेस (InfluxDB / IoTDB / QuestDB) के लिए एकीकृत trait अमूर्तता, ड्राइवर feature gate के पीछे संकलित होते हैं। Redis बैकएंड वास्तविक कनेक्शन पूल (`deadpool-redis`) का उपयोग करते हैं, और `bee_kv::RedisLock` वितरित लॉक प्रदान करता है (`SET NX PX` अधिग्रहण + Lua रिलीज़, सीमित `acquire` प्रतीक्षा, और `try_lock_with_watchdog` स्वतः नवीनीकरण)। Redis पूल `status()` / `RedisPoolStatus` और कॉन्फ़िगर करने योग्य प्रतिक्रिया टाइमआउट वाला `RedisOptions` उजागर करते हैं; `redis-tls` `rediss://` और URL में ACL क्रेडेंशियल सक्षम करता है; `redis-sentinel` / `redis-cluster` Sentinel और Cluster KV/कैश बैकएंड जोड़ते हैं। पहला Sentinel URL master कनेक्शन के ACL क्रेडेंशियल, डेटाबेस, प्रोटोकॉल और TLS भी प्रदान करता है; पूल किए गए कनेक्शन अब भी भूमिका जाँच के बिना PING द्वारा पुनर्चक्रित होते हैं, इसलिए पदावनत पुराना master यदि पहुँच योग्य रहता है तो सेवा देता रह सकता है। Cluster कमांड प्रतिक्रिया टाइमआउट से सीमित नहीं हैं। `bee_cache::ProtectedCache` कैश में cache-aside `get_or_load(key, ttl, loader)` जोड़ता है — प्रति-कुंजी प्रक्रिया-स्थानीय singleflight (breakdown से सुरक्षा), नेगेटिव कैशिंग (`negative_ttl`, डिफ़ॉल्ट 30 s, penetration से सुरक्षा), TTL जिटर (`ttl_jitter`, डिफ़ॉल्ट ±10%, avalanche से सुरक्षा) और प्रति-कुंजी कैश लेखन के साथ क्रमबद्ध `invalidate(key)`, जो चल रहे किसी भी singleflight को समाप्त करता है और अमान्यकरण के बाद कॉलर को ताज़ा डेटा दोबारा लोड कराता है, जबकि असंबंधित कुंजियाँ अप्रभावित रहती हैं; यह `bee:protect:val:` / `bee:protect:neg:` नेमस्पेस आरक्षित रखता है। singleflight केवल प्रक्रिया के भीतर है — कई इंस्टेंस के लिए `RedisLock` उपयोग करें।

### Session, लॉग, टेम्पलेट

- Session: Memory, Redis (लागू) / Cookie, Database (योजनाबद्ध)
- लॉग: बहु-स्तरीय लॉग + tracing एकीकरण
- टेम्पलेट: tera पर आधारित रेंडरिंग

### CLI उपकरण

```bash
bee-rust new my-app            # प्रोजेक्ट स्कैफोल्ड बनाएँ
bee-rust generate controller user
bee-rust run --watch           # डेव रन (हॉट रीलोड)
bee-rust pack                  # पैकेज और डिप्लॉय
```

## उपयोग के चरण

### पर्यावरण आवश्यकताएँ

- Rust 1.80+
- Cargo

### स्थापना

```bash
# प्रोजेक्ट क्लोन करें
git clone https://github.com/erikwang2013/bee-rust.git
cd bee-rust

# संकलन करें
cargo build --workspace

# परीक्षण चलाएँ
cargo test --workspace
```

### त्वरित आरंभ

```bash
# CLI से नया प्रोजेक्ट बनाएँ
cargo run -p bee_cli -- new hello
cd hello

# डेवलपमेंट सर्वर चलाएँ
cargo run
```

### प्रोजेक्ट में उपयोग

```toml
[dependencies]
bee_rust = { version = "1.8.1", features = ["full"] }
```

## तकनीकी विवरण

### तकनीकी स्टैक

| परत | तकनीक |
|----|------|
| HTTP आधार | axum 0.8 + tower 0.5 |
| एसिंक रनटाइम | tokio 1.x |
| सीरियलाइज़ेशन | serde + serde_json |
| टेम्पलेट इंजन | tera 1.x |
| लॉगिंग आधार | tracing + tracing-subscriber |
| CLI | clap 4 |
| कॉन्फ़िगरेशन पार्सिंग | toml / serde_yaml / स्व-निर्मित INI |
| एरर हैंडलिंग | thiserror |
| प्रोसीजर मैक्रो | syn + quote + proc-macro2 |

### डिज़ाइन पैटर्न

| पैटर्न | अनुप्रयोग |
|------|------|
| **Builder** | Logger, Router, QuerySet |
| **Trait अमूर्तता** | Cache, KvStore, SearchEngine, GraphDB, TimeSeriesDB |
| **डिराइव मैक्रो** | `#[derive(Model)]`, `#[derive(Config)]` |
| **Feature Gate** | ड्राइवर कार्यान्वयन आवश्यकतानुसार संकलित (redis, memcached, elasticsearch आदि) |
| **Filter Chain** | अनुरोध फ़िल्टर चेन, Beego Filter के समकक्ष |

### Crate सूची

| Crate | कार्य | Beego समकक्ष |
|-------|------|-----------|
| `bee_rust` | मेटा crate, एकीकृत प्रवेश बिंदु | — |
| `bee_router` | रूटिंग + कंट्रोलर + Context + फ़िल्टर + इडेम्पोटेंट रीप्ले (Cache-Control के अनुरूप) | `server/web`, `context` |
| `bee_orm` | ORM + QuerySet + ट्रांज़ैक्शनल CheckedConn | `client/orm` |
| `bee_kv` | KV/Cache एकीकृत अमूर्तता | `client/cache` (विस्तारित) |
| `bee_search` | खोज/विश्लेषण इंजन | — (नया) |
| `bee_graph` | ग्राफ़ डेटाबेस | — (नया) |
| `bee_tsdb` | टाइम-सीरीज़ डेटाबेस | — (नया) |
| `bee_config` | कॉन्फ़िगरेशन प्रबंधन + हॉट-अपडेट | `client/config` |
| `bee_cache` | कैश अमूर्तता + ProtectedCache (singleflight / नेगेटिव कैश / जिटर / प्रति-कुंजी क्रमबद्ध अमान्यकरण) | `client/cache` |
| `bee_session` | Session प्रबंधन (Memory/Redis लागू; Cookie/Database योजनाबद्ध) | `server/web/session` |
| `bee_logs` | लॉगिंग | `logs` |
| `bee_template` | टेम्पलेट रेंडरिंग | — (वर्धित) |
| `bee_cli` | CLI उपकरण | `bee` उपकरण |

### परीक्षण कवरेज

पूरे रिपॉज़िटरी में 539 परीक्षण पास:

| Crate | परीक्षण संख्या |
|-------|--------|
| bee_config | 10 |
| bee_cache | 42 |
| bee_template | 2 |
| bee_logs | 3 |
| bee_kv | 37 |
| bee_search | 23 |
| bee_graph | 21 |
| bee_tsdb | 21 |
| bee_orm | 231 |
| bee_orm_macro | 27 |
| bee_session | 3 |
| bee_router | 88 |
| bee_cli | 31 |

## समर्थन का स्वागत है

अगर यह प्रोजेक्ट आपके काम आया है, तो क्यूआर कोड स्कैन करके दान के रूप में समर्थन करने का स्वागत है, धन्यवाद!

**WeChat Pay**

<img src="weixinpay.png" width="160" height="175" alt="WeChat Pay">

**Alipay**

<img src="alipay.png" width="160" height="175" alt="Alipay">

### लाइसेंस

Apache-2.0
