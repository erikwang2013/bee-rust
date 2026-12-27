# परिवर्तन-लॉग

[简体中文](CHANGELOG.zh.md) · [English](CHANGELOG.md) · [한국어](CHANGELOG.ko.md) · [Русский](CHANGELOG.ru.md) · [Deutsch](CHANGELOG.de.md) · [Français](CHANGELOG.fr.md) · [Español](CHANGELOG.es.md) · [Português](CHANGELOG.pt.md) · [हिन्दी](CHANGELOG.hi.md) · [العربية](CHANGELOG.ar.md) · [বাংলা](CHANGELOG.bn.md) · [Bahasa Indonesia](CHANGELOG.id.md) · [日本語](CHANGELOG.ja.md)

> संस्करणन: जब तक प्रोजेक्ट 1.x है, माइनर रिलीज़ में API-तोड़ने वाले बदलाव हो सकते हैं; यदि आप `OrmError` पर exhaustive match करते हैं तो सटीक संस्करण पिन करें। 1.3.0 और 1.6.0 देखें।

## [1.8.1] — 2026-12-28

### ठीक किया गया
- `bee_cache`: `ProtectedCache` अब कैश लेखन और `invalidate(key)` को प्रति key क्रमबद्ध करता है; अमान्यकरण चल रहे singleflight को सेवानिवृत्त करता है और उसके बाद आने वाले कॉलर नया लोड शुरू करते हैं, इसलिए कोई प्रतिस्पर्धी लेखन पुराना डेटा वापस नहीं लिख सकता और असंबंधित key अब एक-दूसरे को दबाते नहीं हैं।
- `bee_router`: idempotency अब `Cache-Control: no-store` / `private` / `no-cache` वाले रिस्पॉन्स कैश नहीं करता, `Accept` और `Content-Type` को स्कोप की गई कैश key में शामिल करता है, संग्रहीत रिस्पॉन्स से `Age` हटाता है, और `Set-Cookie` या `Vary` वाली कैश प्रविष्टियाँ अस्वीकार करता है।

## [1.8.0] — 2026-12-28

### जोड़ा गया
- `bee_cache`: `ProtectedCache` `Cache` को cache-aside `get_or_load(key, ttl, loader)` के साथ लपेटता है — प्रति-key प्रोसेस-के-अंदर singleflight समवर्ती लोड को एक साथ जोड़ता है (cache breakdown), अनुपस्थित मानों को नकारात्मक मार्कर व `negative_ttl` (डिफ़ॉल्ट 30s, penetration) के साथ कैश किया जाता है, और संग्रहीत TTL में `ttl_jitter` (डिफ़ॉल्ट ±10%, avalanche) से जिटर लगता है; `invalidate(key)` दोनों प्रकार की प्रविष्टियाँ साफ़ करता है और epoch जाँच का उपयोग करता है ताकि साथ चल रहे लोड पुराने मान संग्रहीत न करें। प्रविष्टियाँ आरक्षित key नेमस्पेस `bee:protect:val:` / `bee:protect:neg:` का उपयोग करती हैं; कैश बैकएंड की त्रुटियाँ loader पर डिग्रेड होती हैं।
- `bee_orm`: `CheckedConn` SQLite, PostgreSQL और MySQL के लिए `Db` लागू करता है, इसलिए `Model` / `QuerySet` ऑपरेशन (`create()` वापस पढ़ना सहित) `begin()` ट्रांज़ैक्शन के अंदर उसी checkout किए गए कनेक्शन पर चलते हैं। `CheckedConn` के drop होने पर भी uncommitted ट्रांज़ैक्शन rollback होते हैं: SQLite समकालिक रूप से, PostgreSQL और MySQL वर्तमान Tokio runtime पर best-effort `ROLLBACK` चलाकर (runtime न होने पर MySQL पूल के checkout reset पर लौटता है)।
- `bee_router`: opt-in idempotency/replay middleware — `Router::idempotency(IdempotencyConfig::new(cache))` गैर-GET/HEAD अनुरोधों पर `Idempotency-Key` संभालता है। अपारदर्शी कैश key में method, path/query, Host, Authorization, Cookie, key और request body शामिल हैं; पूर्ण हुए `2xx` रिस्पॉन्स जो `max_body` (डिफ़ॉल्ट 1 MiB) तक हैं, `ttl` (डिफ़ॉल्ट 24h; `Set-Cookie` या `Vary` वाले रिस्पॉन्स कैश नहीं होते) के लिए संग्रहीत होते हैं और retry पर `X-Bee-Idempotency: replayed` के साथ फिर दिए जाते हैं। अमान्य key 400 देती हैं, बहुत बड़े request body (डिफ़ॉल्ट 2 MiB) 413 देते हैं, प्रोसेस के भीतर समवर्ती डुप्लिकेट 409 `in-progress` देते हैं; कैश ऑपरेशन `cache_timeout` (डिफ़ॉल्ट 2s) से बंधे हैं।

### बदला गया
- `bee_orm`: MySQL `CheckedConn` कनेक्शन को आंतरिक async mutex के पीछे रखता है और multi-statement insert read-back तथा ट्रांज़ैक्शन नियंत्रण को एक ही lock के अंतर्गत क्रमबद्ध करता है; SQLite `CheckedConn` `Db` लागू करने के लिए आंतरिक mutex का उपयोग करता है; PostgreSQL रूपांतरण helpers को `pool/postgres/convert.rs` में स्थानांतरित किया गया (कोई API परिवर्तन नहीं)।

### सीमाएँ
- `ProtectedCache` singleflight और idempotency in-flight duplicate guard प्रोसेस-लोकल हैं; कई इंस्टेंस `RedisLock` या sticky routing से समन्वय किए बिना भी वही loader/अनुरोध समवर्ती रूप से चला सकते हैं। `ProtectedCache::invalidate` प्रोसेस-पार कैश वर्ज़न क्रम नहीं देता।
- Idempotency केवल `2xx` रिस्पॉन्स संग्रहीत करता है, `Set-Cookie` या `Vary` वाले रिस्पॉन्स कभी नहीं; hop-by-hop हेडर, `Content-Length` और `Date` हटाकर replay पर पुनर्निर्मित किए जाते हैं। केवल `Idempotency-Key` हेडर मान्य है।
- SQLite `CheckedConn` के `Db` कॉल समकालिक ही रहते हैं और async टास्क को ब्लॉक कर सकते हैं; MySQL का drop-rollback सक्रिय Tokio runtime चाहता है (वरना अगले पूल checkout reset द्वारा ट्रांज़ैक्शन rollback होता है)।

## [1.7.1] — 2026-12-28

### सुरक्षा
- निर्भरता रिफ्रेश `cargo audit` द्वारा चिह्नित समस्याओं को बंद करता है: `serde_json` 1.0.157, `url` 2.5.9 (`form_urlencoded` 1.2.3), `quinn-proto` 0.11.19, `quinn-udp` 0.5.16, और `rusqlite` 0.43 / `r2d2_sqlite` 0.38 / `libsqlite3-sys` 0.40 (बंडल्ड SQLite)।

### बदला गया
- `bee_orm`: SQLite का `CheckedConn::query` rusqlite 0.43 में `column_names()` के iterator रूप में लौटने के अनुरूप है।
- `bee_cache`: `MemoryCache` का sweep ट्रिगर `is_multiple_of` का उपयोग करता है (clippy)।

## [1.7.0] — 2026-12-27

### जोड़ा गया
- `bee_router`: MVC पाइपलाइन अब राउटर पर माउंट होती है — `Router::context(ContextConfig::new(cache, templates))` + `ns.controller(path, ctrl)` हर HTTP मेथड पर Session रिस्टोर, फ़िल्टर, `prepare` / `handle` / `finish` और Session सेव / `Set-Cookie` चलाते हैं। `ContextConfig` में TTL, फ़िल्टर और `CookieOptions` (`Secure` / `SameSite` / `Path`) हैं।
- `bee_orm`: `#[bee(index)]` / `#[bee(unique)]` `Model::indexes()` से `IndexDef` मेटाडेटा देते हैं; `migrate` `{table}_{column}_idx` / `_uniq` इंडेक्स बनाता है (SQLite/Postgres `IF NOT EXISTS`, MySQL `information_schema.statistics`)।
- `bee_config`: INI लोडिंग runmode सेक्शन से ओवरराइड करती है (`BEE_RUNMODE` या `[default]` का `runmode` `[dev]` / `[prod]` चुनता है); `#[config(crate = "…")]`; जनरेटेड कोड पुनः-निर्यात किए `serde_json` का उपयोग करता है।
- `bee_search`: `search_scroll` और `SearchResult::scroll_id` Elasticsearch/OpenSearch कर्सर के लिए; `InfluxDB::with_token`, `Neo4j::with_basic_auth`, `ArangoDB::with_basic_auth` प्रमाणीकृत सर्वर के लिए।
- `bee_rust`: हर स्टोरेज बैकएंड के feature पास-थ्रू (`kv-*`, `cache-*`, `search-*`, `graph-*`, `tsdb-*`); `full` में अब `search`, `graph`, `tsdb` crates शामिल हैं।

### सुरक्षा
- `bee_session`: Session कैश कुंजियों में नेमस्पेस (`bee:sess:{id}`); `bee_router`: `is_safe_redirect_url` बैकस्लैश अस्वीकार करता है और `/\evil.com` ओपन-रीडायरेक्ट बंद करता है।
- `bee_orm`: `order_by` `column [ASC|DESC]` जाँचता है, `filter_contains` `%`/`_`/`!` को एस्केप करता है (`ESCAPE '!'`), Postgres असमर्थित प्रकार/डिकोड विफलता पर `NULL` की जगह `QueryError` देता है; ClickHouse बैकटिक एस्केप करता है।

### बदला गया
- पुरानी Session कुकी अब खाली Session सेव नहीं करती; `MemoryCache` हर 256 लेखन पर समाप्त प्रविष्टियाँ साफ़ करता है; SQLite फ़ाइल पूल `busy_timeout=5s` + WAL सेट करते हैं; `QuerySet` निष्पादन SQL में `LIMIT`/`OFFSET` को पैरामीटर बांधता है; QuestDB `write_batch` मिश्रित स्कीमा अस्वीकार करता है; latency रिस्पॉन्स कैश कुंजी 128-बिट है; `bee_cli run --watch` पूरे प्रोसेस ग्रुप को समाप्त करता है; साझा Redis/Memcache कनेक्शन कोड `bee_cache::shared` में है (जिसे `bee_kv` पुनः उपयोग करता है)।

### सीमाएँ
- `SearchResult` में `scroll_id` फ़ील्ड जुड़ा; Postgres के असमर्थित प्रकार (array, `uuid`, …) अब त्रुटि देते हैं; `full` में search/graph/tsdb crates हैं पर ड्राइवर opt-in हैं; कॉन्फ़िग केवल INI पढ़ता है (YAML/ENV/toml नहीं)।

## [1.6.2] — 2026-11-04

### सुरक्षा
- `examples/shortlink`: कमिट किया गया lockfile अब `rustls` 0.23.46, `rustls-webpki` 0.103.16, `webpki-roots` 1.0.11 और `tokio` 1.54.1 पर रिज़ॉल्व होता है, जिससे 6 RUSTSEC कमज़ोरियाँ और 1 unsound चेतावनी बंद होती हैं; `cargo audit` में 0 कमज़ोरियाँ हैं।

### बदला गया
- `bee_config`: `serde_json` को dependencies से dev-dependencies में ले जाया गया — यह केवल टेस्ट में उपयोग होता है और अब प्रकाशित निर्भरता ग्राफ़ में नहीं आता।
- साइट: फ़ॉन्ट स्टैक अब केवल मुफ़्त/ओपन-सोर्स फ़ॉन्ट (Noto, JetBrains Mono, DejaVu आदि) उपयोग करते हैं; मालिकाना PingFang, Hiragino, Microsoft YaHei, SFMono, Consolas और Georgia fallback हटा दिए गए।

### हटाया गया
- अप्रयुक्त `docs/coin/` दान चित्र और RuFlo `install.sql` स्कीमा हटाए गए; कोड, दस्तावेज़ या CI में इनका कोई संदर्भ नहीं है।

### साइट
- होमपेज और चेंजलॉग पर `Ctrl/Cmd+K` क्लाइंट-साइड द्विभाषी खोज जोड़ी गई।

## [1.6.1] — 2026-10-26

### सुरक्षा
- निर्भरता ताज़ा करने से 7 RUSTSEC कमज़ोरियाँ और 6 ऑडिट चेतावनियाँ बंद होती हैं। `rustls` 0.23.46, `rustls-webpki` 0.103.16, `webpki-roots` 1.0.11, `ctutils` 0.4.4, `tokio` 1.54.1, `lru` 0.18.5, और `yoke` / `yoke-derive` 0.8.4 प्रभावित संस्करणों का स्थान लेते हैं; `mysql_async` 0.37.1 और `redis` 1.6 / `deadpool-redis` 0.23.1 अनुरक्षण-रहित `rustls-pemfile`, `proc-macro-error2` और पुरानी `lru` श्रृंखलाओं को हटा देते हैं। `cargo audit` अब 0 कमज़ोरियाँ और 0 चेतावनियाँ रिपोर्ट करता है।

### बदला गया
- `bee_kv` / `bee_cache`: पहला Sentinel URL अब `SentinelNodeConnectionInfo` के माध्यम से मास्टर कनेक्शन के ACL क्रेडेंशियल, डेटाबेस, प्रोटोकॉल और TLS भी प्रदान करता है; ACL-संरक्षित या केवल-TLS मास्टर तब काम करता है जब उसका Sentinel URL वही सेटिंग्स ले जाता है। पूल किए गए कनेक्शन अब भी केवल PING से रीसायकल होते हैं, भूमिका-जाँच नहीं होती।
- MySQL ड्राइवर को `mysql_async` 0.37 पर अपग्रेड करने से देखने योग्य व्यवहार अपरिवर्तित रहता है और इसे MySQL 5.7.44 / 8.0.46 / 8.4.11 / 9.7.4 तथा MariaDB 10.11.19 पर सत्यापित किया गया।

## [1.6.0] — 2026-10-25

### जोड़ा गया
- `bee_orm`: शार्डिंग में सहजता — `#[bee(shard_key)]` राउटिंग फ़ील्ड को चिह्नित करता है (अधिकतम एक; `ignore` किए गए और डेटाबेस-द्वारा निर्धारित `auto` / `auto_now_add` / `auto_now` फ़ील्ड पर अस्वीकृत, क्योंकि राउटिंग insert से पहले होती है), `Model::shard_key()` उसे उजागर करता है (`None` / `NULL` राउट करने योग्य नहीं है), और `ShardedPools::for_model` कुंजी दोहराए बिना किसी इंस्टेंस को राउट करता है। `ShardedPools::all_shards()` कॉन्फ़िगर किए गए पूल्स पर पुनरावृत्ति करता है, और `sync_all_parallel` प्रत्येक पूल × टेबल शार्ड को समवर्ती रूप से माइग्रेट करता है (पहले से लागू DDL रोलबैक नहीं होता)।
- `bee_orm`: `OrmError::ShardError` शार्डिंग के दुरुपयोग को क्वेरी विफलताओं से अलग करता है; `OrmError` अब `#[non_exhaustive]` है — बाहरी match के लिए wildcard arm आवश्यक है।
- `bee_orm`: क्रॉस-बैकएंड `PoolStatus` के साथ sqlite, postgres और mysql पूल्स पर `pool_status()` (mysql पर `size` / `available` `None` हैं, क्योंकि वह कोई आँकड़े उजागर नहीं करता), और धीमी क्वेरी कॉलबैक के लिए `TimedDb`। Criterion बेंचमार्क राउटर हैशिंग और QuerySet SQL रेंडरिंग को कवर करते हैं।
- `bee_kv` / `bee_cache`: `RedisLock::acquire(key, ttl, wait)` सीमित प्रतीक्षा समाप्त होने तक अधिकतम हर 50ms पर लॉक पुनः प्रयास करता है; `RedisPoolStatus` / `pool_status()` crate-स्वामित्व वाला पूल स्नैपशॉट देते हैं; `redis-tls` feature `rediss://` कनेक्शन सक्षम करता है और ACL क्रेडेंशियल URL में जाते हैं।
- `bee_kv` / `bee_cache`: `redis-sentinel` / `redis-cluster` features के पीछे Sentinel स्टोर/कैश (`RedisSentinelStore`, `RedisSentinelCache`) और Cluster स्टोर/कैश (`RedisClusterStore`, `RedisClusterCache`); `CROSSSLOT` से बचने के लिए क्लस्टर `mget` / `mset` एकल-कुंजी कमांड के रूप में चलते हैं।
- `examples/sharding` और `examples/redis-lock`; CI दोनों उदाहरणों और बेंचमार्क को कंपाइल करता है, MySQL 9.7.4 पिन करता है, और MariaDB job बनाए रखता है।
- `bee_router`: GET/HEAD के लिए opt-in विलंबता बजट, पुराने कैश फ़ॉलबैक के साथ — `Router::latency(LatencyConfig::new(cache))` डिफ़ॉल्ट रूप से कुल 6 ms उपयोग करता है (4 ms हैंडलर + 2 ms आरक्षित), 64 KiB तक की सार्वजनिक GET 200 प्रतिक्रियाएँ कैश करता है, और टाइमआउट पर उन्हें फिर से परोसता है (`X-Bee-Cache: stale`, `Age`) या 504 लौटाता है। टाइमआउट हुए GET कैश गर्म करने के लिए एक सीमित पृष्ठभूमि कार्य में जारी रहते हैं, और `LatencyStats` काउंटर तथा अनुमानित P50/P99 उजागर करता है। राइट मेथड 30 s/408 व्यवहार बनाए रखते हैं।

### बदला गया
- `OrmError` अब `#[non_exhaustive]` है और शार्डिंग विफलताएँ अब `QueryError` के बजाय `ShardError` रिपोर्ट करती हैं; डाउनस्ट्रीम match के लिए wildcard arm आवश्यक है।

### सीमाएँ
- Sentinel: पूल किए गए मास्टर कनेक्शन `PING` से रीसायकल होते हैं, भूमिका-जाँच नहीं होती, इसलिए failover के बाद पदावनत मास्टर जो पहुँच-योग्य रहता है, पुराने कनेक्शन परोस सकता है। `deadpool-redis` 0.18 के `Config::from_urls` के ज़रिए मास्टर कनेक्शन को ACL क्रेडेंशियल या TLS भी नहीं मिलते (Sentinel URL के क्रेडेंशियल/TLS केवल Sentinels पर लागू होते हैं); ACL-संरक्षित या केवल-TLS मास्टर को सीधे कनेक्ट करना होगा।
- Cluster: कमांड `RedisOptions::response_timeout` से सीमित नहीं होते — `deadpool-redis` 0.18 कोई setter उजागर नहीं करता; checkout, create और recycle अपनी 30s / 5s / 5s सीमाएँ बनाए रखते हैं।
- विलंबता बजट: केवल GET/HEAD। समय-सीमा प्रतिक्रिया को सीमित करती है, सर्वर-साइड कार्य को नहीं — SQLite की ब्लॉकिंग क्वेरी रद्द नहीं की जा सकतीं और Postgres/MySQL/Redis कमांड चलते रहते हैं। कैश की गई प्रतिक्रियाएँ केवल सार्वजनिक हैं और TTL तक पुरानी हो सकती हैं; राइट कैश को कभी अमान्य नहीं करते; केवल सटीक आकार के ≤64 KiB बॉडी कैश होते हैं; `MemoryCache` असीमित है। long-poll/streaming GET रूट्स को `latency` के बिना Router उपयोग करना चाहिए।

## [1.5.0] — 2026-10-25

### जोड़ा गया
- `bee_orm`: MySQL 5.7 और MariaDB 10.11+ का समर्थन — CI मैट्रिक्स अब 5.7 / 8.0 / 8.4 / 9.x के साथ-साथ एक MariaDB job भी कवर करता है; इंटीग्रेशन टेस्ट सर्वर विक्रेता को पहचानते हैं (MariaDB JSON को LONGTEXT के रूप में रिपोर्ट करता है और कॉलम-स्तरीय `REFERENCES` लागू करता है; MySQL 5.7/8.x इसे पार्स करके अनदेखा करते हैं)।
- `bee_orm`: MySQL पर `Model::create` अब मॉडल के `columns()` मेटाडेटा का उपयोग करके प्रत्येक insert की `information_schema` जाँच छोड़ता है; मेटाडेटा-रहित हस्तलिखित मॉडल पुरानी जाँच रखते हैं। यह संकेत आधिकारिक है — schema और मॉडल का बदलाव समर्थित नहीं है।
- `bee_orm::shard`: `ShardedPools::{pools, pool, len, is_empty}` कॉन्फ़िगर किए गए शार्ड्स को संचालन के लिए उजागर करते हैं; `ShardHandle` ऑटो-इंक्रीमेंट संकेत आगे भेजता है।
- `bee_kv` / `bee_cache`: `status()` पूल मेट्रिक्स; `with_options` के साथ सार्वजनिक `RedisOptions` (`max_size`, `response_timeout`); `RedisLock::try_lock_with_watchdog` release/drop तक TTL का नवीनीकरण करता है (watchdog TTL कम से कम 30ms होना चाहिए)।
- आंतरिक: एक दस्तावेज़-संगति CI गेट (`scripts/check-docs.sh`), एक सोशल-प्रीव्यू रेंडर स्क्रिप्ट, और `tests/mod.rs` से अलग किए गए साझा टेस्ट फ़िक्सचर।

## [1.4.0] — 2026-10-25

### जोड़ा गया
- `bee_orm`: MySQL 8.0 / 8.4 / 9.x संगतता, CI मैट्रिक्स द्वारा सत्यापित। MySQL 9 कॉलम-स्तरीय `REFERENCES` लागू करता है (8.0/8.4 इसे पार्स करके अनदेखा करते हैं); पहले संदर्भित टेबल बनाएं।
- `bee_orm`: `shard::{ShardedPools, HashRouter, ShardRouter}` — डेटाबेस और टेबल के लिए key-required हैश शार्डिंग; क्रॉस-शार्ड क्वेरी/ट्रांजैक्शन नहीं।
- `bee_kv` / `bee_cache`: वास्तविक Redis कनेक्शन पूल (`deadpool-redis`) और `bee_kv::RedisLock` (`SET NX PX` + Lua रिलीज़)।

## [1.3.0] — 2026-10-13

### ठीक किया गया
- `bee_tsdb` / `bee_graph`: अकेले किसी एक backend feature को चालू करने पर कंपाइल नहीं होता था — साझा `http_client` हेल्पर feature-गेटेड `influxdb` / `neo4j` मॉड्यूल के अंदर रहता था, इसलिए केवल `iotdb` / `questdb` / `arangodb` / `nebulagraph` के साथ बिल्ड unresolved import पर गिरता था; अब यह हर crate के अपने `crate::http` में है (cfg ठीक उन्हीं backend पर जो इसे इस्तेमाल करते हैं), और हर एकल-backend feature अकेले कंपाइल होती है — feature मैट्रिक्स एक-एक करके दोबारा चलाया गया
- `bee_router`: वैकल्पिक `security` feature अब **security-rust 4.0.0** पर — `Scanner` / `DetectionResult` / `AttackCategory` / `Severity` का आकार 1.x जैसा ही है, bee_router के सोर्स में कोई बदलाव नहीं चाहिए; क्षमता-सतह बढ़ी है: अंतर्निहित डिटेक्टर 32 (नए: `format_string`, `log4shell`, HPP, `formula_injection`, reDoS), डिटेक्टर अब मज़बूत/कमज़ोर श्रेणियों में (कमज़ोर सिग्नल `Severity::Low` पर तय), और नया `Scanner::assess`। फ़िल्टर अब भी "कोई भी हिट मिले तो रोकें" पर फैसला करता है, इसलिए **कमज़ोर सिग्नल (जैसे दोहराया गया query पैरामीटर) भी अब रोके जाएंगे** — कस्टम scanner डालने का रास्ता अब नहीं है; इन्हें जाने देना हो तो `SecurityFilter::scanner()` के इर्द-गिर्द अपना `Filter` बनाइए। निर्भरता ग्राफ़ में "1.x + 4.x" की जगह अब एक ही security-rust 4.0.0 है; दस्तावेज़ भी अद्यतन
- दोहराव समाहित: `bee_tsdb` / `bee_graph` / `bee_search` में कनेक्शन व error-mapping हेल्पर की एक-एक ही प्रति रही (backend का नाम अब कॉलर देता है, त्रुटि-संदेश अपरिवर्तित; `aggregation_fn` `bee_tsdb` की lib में गया), `bee_graph` के `backtick` / `esc` उसके `http` मॉड्यूल में आ गए, `bee_orm` ने `dedup_pk_values` / `index_rows_by` और `migrate` का foreign-key खंड निकाला, `bee_session::refresh` अब `load` का पुनरुपयोग करता है, और `bee_config` के `watch_path` ने बची हुई `wait_for_change` कॉल-पथ समेट ली; `bee_search` के त्रुटि-संदेशों में backend का नाम वापस आया, और `bee_kv` का टेस्ट stub अब उसके टेस्टों तक ही सीमित है
- सार्वजनिक API हटाए गए (इसीलिए माइनर वर्शन): `Context::set_params` / `param`, `SecurityFilter::with_scanner`, `Traversal::edge_labels` → `edge_label: Option<String>` (तीनों backend पहले से केवल पहला label लेते थे — व्यवहार अपरिवर्तित), `GraphError::EdgeNotFound`, `ConfigError::ParseError` / `TypeMismatch`, `bee_config::watch_path_timeout`, और `bee_logs::Logger::async_` (ऐसा स्विच जिसे `init()` कभी पढ़ता ही नहीं था) — सभी के शून्य कॉलर
- मृत निर्भरताएँ हटीं: `bee_router` (`tracing` / `http` / `bee_config` / `bee_logs`), `bee_session` (`async-trait`), `bee_config_macro` (`proc-macro2`), और `bee_tsdb` / `bee_graph` / `bee_search` में [dependencies] से दोहराए dev `serde`

## [1.2.3] — 2026-10-06

### ठीक किया गया
- `bee_cli`: स्कैफ़ोल्ड अब ऐसे प्रोजेक्ट नहीं बनाता जो कंपाइल न हों — `new` टेम्पलेट में पैकेज का नाम गलत था (`bee-rust`, जो रिज़ॉल्व नहीं होता; प्रकाशित नाम `bee_rust`) और कंट्रोलर टेम्पलेट में `#[async_trait]` नहीं था तथा निजी `RouterError` रूट पथ इस्तेमाल हो रहा था; नया `BEE_CLI_E2E`-गेटेड टेस्ट प्रोजेक्ट बनाकर उस पर `cargo check` चलाकर इसे शुरू से अंत तक पिन करता है
- दस्तावेज़: api का कंट्रोलर उदाहरण अब कंपाइल-योग्य रूप में है (अपनी `async-trait` निर्भरता, `bee_rust::bee_router::context::RouterError`); केवल `bee_rust` पर निर्भर प्रोजेक्ट के लिए `#[bee(crate = "bee_rust::bee_orm")]` लिखावट, `{name}` रूट सिंटैक्स के साथ `ns` खाली-प्रीफ़िक्स नियम, और `create()` का उपयोग दर्ज किया गया; बंगाली api दस्तावेज़ में घुसे एक कोरियाई अंश को ठीक किया गया
- `examples/shortlink`: आंतरिक त्रुटि विवरण अब लॉग में जाते हैं (प्रतिक्रिया में सामान्य संदेश), URL सत्यापन खाली होस्ट और नियंत्रण अक्षर अस्वीकार करता है, और `create_link` / `add_tag` अब `Model::create()` उपयोग करते हैं (302 हॉट पाथ का `Click` इंसर्ट `insert()` ही रहता है)

## [1.2.2] — 2026-10-06

### जोड़ा गया
- `bee_orm`: `Model::create() -> Result<Self>` — इंसर्ट करके पूरा इंस्टेंस लौटाता है, डेटाबेस द्वारा दी गई प्राइमरी कुंजी सहित (sqlite / postgres में `INSERT … RETURNING *`, mysql में `LAST_INSERT_ID()` + दोबारा पढ़ना); `insert()` अपरिवर्तित है और प्रभावित पंक्तियाँ लौटाता रहता है
- `bee_orm`: `#[bee(crate = "…")]` विशेषता — derive के लिए ORM क्रेट का पथ निर्दिष्ट करें (केवल `bee_rust` मेटा-क्रेट पर निर्भर हों तो `#[bee(crate = "bee_rust::bee_orm")]`); न देने पर विस्तार बाइट-दर-बाइट वही रहता है
- feature-नियंत्रित सार्वजनिक मॉड्यूल वाले आठ crates में docs.rs बिल्ड कॉन्फ़िगरेशन पूरा किया (`all-features = true`) — बैकएंड feature के दस्तावेज़ पृष्ठ और derive विशेषता सारणी docs.rs पर पहले नहीं दिखती थीं

## [1.2.1] — 2026-10-06

### जोड़ा गया
- `bee_orm`: opt-in features के पीछे टाइप्ड दिनांक / Decimal फ़ील्ड — `chrono` (`NaiveDate` / `NaiveDateTime` / `DateTime<Utc>`) और `rust_decimal` (`Decimal`) तीनों बैकएंड पर `Date` / `DateTime` / `DateTimeTz` / `Decimal` SQL प्रकारों में मैप होते हैं; `bee_rust` इन्हें `orm-chrono` / `orm-rust_decimal` के रूप में अग्रेषित करता है (`full` में नहीं)
- `bee_orm`: इन प्रकारों की स्पष्ट सीमाएँ — sqlite TEXT में रखता है (`typeof` = `text`; DECIMAL घोषित करने पर NUMERIC एफ़िनिटी मिलती और `"1.50"` चुपचाप REAL 1.5 बन जाता), mysql `datetime(6)` / `timestamp(6)` का माइक्रोसेकंड रखता है (TIMESTAMP UTC के रूप में पढ़ा जाता है, DATETIME naive रहता है), और pg `numeric` 29 सार्थक अंकों से ऊपर `NULL` पढ़ा जाता है; `NaiveTime` / `DateTime<Local>` / `FixedOffset` / नैनोसेकंड दायरे से बाहर हैं और `#[bee(sql_type = "…")]` चाहिए, और feature बंद होने पर मॉडल कंपाइल नहीं होता (E0277)

### ठीक किया गया
- `bee_orm`: m2m संबंध-अनुपस्थिति का संकेत अब टेबल नाम की जगह टाइप ident (`#[bee(m2m(Author))]`) लिखता है, इसलिए नाम बदली टेबल पर भी सुझाव कंपाइल होता है
- CI: `rust-toolchain` में स्पष्ट `toolchain: stable` इनपुट जोड़ा गया; बिना features में `clippy --all-targets` तोड़ने वाली दो टेस्ट फ़ाइलों को फ़ाइल-स्तरीय cfg गेट मिले (bee_cache / bee_kv) और `bee_orm` का m2m doctest बैकएंड-निरपेक्ष बना; CLI `migrate` का एंड-टू-एंड टेस्ट अब अपना scratch crate ऑनलाइन बनाता है (ऑफ़लाइन केवल गर्म लोकल कैश पर चलता था) और CI में `BEE_CLI_E2E=1` से जुड़ा

## [1.2.0] — 2026-10-06

### जोड़ा गया
- `bee_orm`: ORM अब शुरू से अंत तक चलता है — टाइप्ड `Value` पैरामीटर (Null / Bool / Int / Float / Text / Bytes), `#[bee(table / column / pk / auto / ignore)]` के साथ `#[derive(Model)]`, मॉडल पर `insert` / `update` / `delete`, और `QuerySet` निष्पादन (`all` / `one` / `count` / `exists` / `update` / `delete`)
- `bee_orm`: तीनों बैकएंड के लिए कनेक्शन पूल (`pool::{sqlite, postgres, mysql}::Pool`) — `connect(dsn, max_size)`, `get()` → `CheckedConn`, `query` / `execute`, `status()`, और `begin` / `commit` / `rollback` से ट्रांज़ैक्शन; ट्रांज़ैक्शन के बीच छोड़ा गया कनेक्शन sqlite और postgres पर रोलबैक हो जाता है
- `bee_orm`: नया `postgres-tls` फ़ीचर (TLS पर PostgreSQL, अंतर्निहित Mozilla रूट) और पूल सुदृढ़ीकरण — 30 सेकंड प्रतीक्षा / 10 सेकंड निर्माण टाइमआउट और postgres पूल में प्रीपेयर्ड-स्टेटमेंट कैश
- `bee_orm`: मॉडल जीवनचक्र — `#[bee(auto_now_add)]` / `#[bee(auto_now)]` स्वतः टाइमस्टैम्प, `#[bee(soft_delete)]` सॉफ़्ट डिलीट (delete फ़्लैग पलट देता है; `with_deleted()` / `hard_delete()` इसे बायपास करते हैं), insert/update/delete हुक, `Model::insert_many` (999 पैरामीटर के बैच, गैर-ट्रांज़ैक्शनल), और `QuerySet::filter_in` तथा `sum` / `avg` / `min` / `max` एग्रीगेट
- `bee_orm`: गैर-विनाशकारी माइग्रेशन — `migrate::{create_table, add_missing_columns, sync}` डायलेक्ट के अनुसार DDL (sqlite `AUTOINCREMENT` / postgres `IDENTITY` / mysql `AUTO_INCREMENT`) बनाते हैं: तालिकाएँ बनाते और छूटे कॉलम जोड़ते हैं, कभी हटाते या बदलते नहीं
- `bee_orm`: विदेशी-कुंजी संबंध — `#[bee(fk = Target)]` (`#[bee(sql_type = "…")]` के साथ) FK DDL बनाता है और `rel::{fk_column_to, belongs_to, children, children_for}` उन्हें पढ़ते हैं; प्रवर्तन बैकएंड पर निर्भर है: postgres और sqlite (bundled बिल्ड) लागू करते हैं, mysql inline `REFERENCES` को अनदेखा करता है (round 5+ का अंतराल)
- `bee_orm`: अनेक-से-अनेक संबंध — `#[bee(m2m(Target))]` संबंध घोषित करता है, `m2m::{attach, detach, related, related_for, related_ids}` पढ़ते-लिखते हैं, और join टेबल `create_table` / `sync` बनाते हैं (`add_missing_columns` उसे नहीं छूता)
- `bee_orm`: JSON कॉलम — `serde_json::Value` फ़ील्ड बैकएंड के अनुसार `TEXT` / `JSONB` / `JSON` में मैप होते हैं, ईमानदार NULL अर्थशास्त्र के साथ: SQL `NULL` → `None`, सहेजा गया JSON `null` दस्तावेज़ → `Some(Json::Null)`
- `bee_orm`: MySQL टेबल-स्तरीय फ़ॉरेन की (opt-in) — `MigrateOptions { table_level_fk }` के साथ `sync_with` / `create_table_with` / `add_missing_columns_with`; डिफ़ॉल्ट बंद, और पहले से मौजूद अनाथ पंक्तियाँ चुपचाप छोड़े जाने के बजाय `ADD CONSTRAINT` विफल करती हैं
- `bee_orm`: कस्टम `rustls::ClientConfig` के लिए `Pool::connect_tls_with`, साथ में `bee_orm::rustls` पुनः-निर्यात ताकि संस्करण हमेशा मेल खाए; `connect_tls` बंडल किए webpki रूट रखता है
- `bee_rust`: चार अग्रेषण feature — `orm-sqlite` / `orm-postgres` / `orm-postgres-tls` / `orm-mysql` `bee_rust` के माध्यम से `bee_orm` बैकएंड अग्रेषित करते हैं (कोई भी `full` में नहीं)
- `bee_cli`: `bee-rust migrate init` `src/bin/bee_migrate.rs` बनाता है (मौजूद फ़ाइल ओवरराइट नहीं करता), `bee-rust migrate run` उसे `cargo run --bin bee_migrate` से चलाता है
- `bee_kv` / `bee_cache`: Redis बैकएंड टूटे कनेक्शन से उबरते हैं — भीतरी `ConnectionManager` मांग पर (पृष्ठभूमि थ्रेड के बिना) घातांकीय बैकऑफ़ और जिटर के साथ पुनः जुड़ता है (टूटन पर पड़ने वाला कमांड विफल, अगला नए कनेक्शन की प्रतीक्षा करता है)
- `bee_kv` / `bee_cache`: memcached बैकएंड (bee_kv में `MemcacheStore`, bee_cache में `MemcacheCache`); `incr` डेल्टा से पहले काउंटर बनाता है, अहस्ताक्षरित काउंटर 0 पर रुकते हैं, और TTL 0 कुंजी हटा देता है

### बदला गया
- दस्तावेज़ों में bee_orm के माइग्रेशन, संबंध (many-to-many सहित), `bee-rust migrate` सबकमांड, Redis / Memcached बैकएंड और `bee_rust` की ORM अग्रेषण feature अब योजनाबद्ध नहीं हैं
- दस्तावेज़ों में search / graph / tsdb ड्राइवर अब योजनाबद्ध या trait-stub के बजाय कार्यान्वित (opt-in feature) के रूप में दर्ज हैं, और पुराने उदाहरणों के टाइप नाम व कनेक्शन तरीका सुधारे गए (न मौजूद `ElasticsearchEngine` / `Neo4jDB`, गलत `bolt://`)

## [1.1.5] — 2026-09-25

### जोड़ा गया
- 11 और भाषाओं के लिए संक्षिप्त crates.io README: `docs/crates-readme.{ja,ko,ru,de,fr,es,pt,hi,ar,bn,id}.md`। crates.io पृष्ठ का भाषा स्विचर अब रिपॉज़िटरी के पूर्ण README के बजाय इन फ़ाइलों की ओर इंगित करता है, इसलिए हर भाषा को वही संक्षिप्त डेवलपर-केंद्रित दस्तावेज़ मिलता है।

## [1.1.4] — 2026-09-25

### बदला गया
- crates.io पृष्ठ (`docs/crates-readme.md`) अब द्विभाषी है: ऊपर अंग्रेज़ी, नीचे चीनी। crates.io प्रति क्रेट केवल एक README रेंडर करता है और पृष्ठ के भीतर भाषा चयन की सुविधा नहीं देता, इसलिए अंग्रेज़ी पहली स्क्रीन पर आ गई है और चीनी पाठ उसी पृष्ठ पर बना हुआ है।

## [1.1.3] — 2026-09-25

### जोड़ा गया
- crates.io पृष्ठ (`docs/crates-readme.md`) में अब 13 भाषाओं का स्विचर जोड़ा गया है, जो रिपॉज़िटरी के README से जोड़ता है

### ठीक किया गया
- `docs/api.*`: 11 अनुवादों में चीनी मूल (`api.md`) का लिंक अनुपस्थित था
- `docs/CHANGELOG.zh.md` और `docs/CONTRIBUTING.zh.md` अपने-अपने समूह में एकमात्र ऐसी फ़ाइलें थीं जिनमें स्व-लिंक नहीं था

## [1.1.2] — 2026-09-24

### जोड़ा गया
- `docs/crates-readme.md`: crates.io पृष्ठों के लिए समर्पित README — इंस्टॉल, चलाने योग्य उदाहरण (`examples/hello` से लिया गया, जिसके E2E टेस्ट इसे कवर करते हैं), feature फ़्लैग तालिका और सब-क्रेट सूची
- `scripts/publish.sh`: वर्कस्पेस के क्रेट एक-एक करके प्रकाशित करता है, पहले से अपलोड किए गए को छोड़ देता है, और रेट लिमिट होने पर crates.io द्वारा लौटाए गए पुनःप्रयास समय तक प्रतीक्षा करता है

### ठीक किया गया
- टेस्ट सूट कंपाइल नहीं होता था (main पर `cargo test --workspace` विफल): `bee_router` के इंटीग्रेशन टेस्ट में `Submit` पर `Serialize` अनुपस्थित था (यह `Json` प्रतिक्रिया के रूप में लौटाया जाता है), दो हेल्पर पर `Router::build()` अनुपस्थित था, और आठ `status_line` कॉल में `&` अनुपस्थित था
- `hello` उदाहरण के टेस्ट गलत `CARGO_BIN_EXE` नाम का संदर्भ दे रहे थे — बाइनरी टारगेट अपना हाइफ़न रखता है (`CARGO_BIN_EXE_hello-bee`)
- `hello` का टेम्पलेट ऑटोएस्केप टेस्ट `&#39;` जाँच रहा था जबकि tera `&#x27;` उत्पन्न करता है; एस्केपिंग व्यवहार स्वयं सही था
- `bee_cli` में Clippy `manual_split_once` और `manual_range_contains` लिंट; `bee_router` के इंटीग्रेशन टेस्ट में अप्रयुक्त import

### बदला गया
- अब सभी क्रेट में `readme` और `repository` मेटाडेटा है — पहले किसी भी crates.io पृष्ठ पर README रेंडर नहीं होता था और छह क्रेट में `repository` पूरी तरह अनुपस्थित था
- `examples/hello` को `publish = false` चिह्नित किया गया: यह E2E टेस्ट हार्नेस के रूप में वर्कस्पेस में रहता है, पर crates.io पर प्रकाशित नहीं होता

## [1.0.6] — 2026-08-07

### जोड़ा गया
- `bee_cli` के वास्तविक कार्यान्वयन: `new` (प्रोजेक्ट स्कैफोल्डिंग), `generate controller/model`, `--watch` हॉट रीलोड के साथ `run`, `pack` (release बिल्ड + `dist/` में कॉपी)
- स्कैफोल्डिंग और कोड जनरेशन के लिए CLI यूनिट परीक्षण (7 नए परीक्षण)

### ठीक किया गया
- `bee_rust::init()` अब `logs` feature के पीछे गेट किया गया — घटे हुए feature बिल्ड (जैसे `--no-default-features --features kv`) फिर से संकलित होते हैं
- `bee_kv::InMemoryKvStore::exists` में Clippy `unnecessary_map_or` लिंट
- `rustfmt.toml` से केवल-nightly विकल्प हटाए गए जो stable पर चुपचाप अनदेखा किए जाते थे; वर्कस्पेस अब `cargo fmt --all --check` पास करता है
- `bee_cli` बाइनरी पर `doc = false` ताकि `bee_rust` के साथ rustdoc आउटपुट फ़ाइलनाम टकराव दूर हो
- `hello` उदाहरण का पोर्ट अब `PORT` env var से कॉन्फ़िगर किया जा सकता है

### बदला गया
- `bee-rust migrate` "not implemented" रिपोर्ट करता है और गैर-शून्य कोड के साथ बाहर निकलता है (योजनाबद्ध)
- README / README.en को वास्तविक CLI व्यवहार बताने के लिए अद्यतन किया गया

## [1.0.4] — 2026-07-29

### जोड़ा गया
- `security-rust` के माध्यम से सुरक्षा हमला-पता लगाने वाला फ़िल्टर (27 डिटेक्टर)
- XSS, SQL इंजेक्शन, कमांड इंजेक्शन, पाथ ट्रैवर्सल कवरेज के साथ `SecurityFilter`
- `bee_rust` और `bee_router` में `security` feature flag

### बदला गया
- सुरक्षा feature दस्तावेज़ीकरण के साथ README अद्यतन
- भुगतान समर्थन अनुभाग (WeChat Pay / Alipay) के साथ README अद्यतन

### ठीक किया गया
- Rust 2024 edition के लिए `bee_template` Tera रॉ आइडेंटिफ़ायर सिंटैक्स

## [1.0.3] — 2026-07-29

### जोड़ा गया
- 13 crates के साथ प्रारंभिक वर्कस्पेस संरचना
- `Controller` trait और `Router` के साथ MVC रूटिंग
- `QuerySet` बिल्डर और `Model` डिराइव मैक्रो के साथ ORM
- Redis और Memory बैकएंड के साथ KV/Cache trait अमूर्तता
- Memory/Redis बैकएंड के साथ सत्र प्रबंधन
- INI/YAML/ENV समर्थन और हॉट-रीलोड के साथ कॉन्फ़िगरेशन प्रबंधन
- Tera के माध्यम से टेम्पलेट रेंडरिंग
- tracing एकीकरण के साथ लॉगिंग
- CLI स्कैफोल्डिंग और कोड जनरेशन
- खोज, ग्राफ़, टाइम-सीरीज़ इंजन trait stubs (ड्राइवर योजनाबद्ध)

[1.0.4]: https://github.com/erikwang2013/bee-rust/compare/v1.0.3...v1.0.4
[1.0.3]: https://github.com/erikwang2013/bee-rust/releases/tag/v1.0.3
