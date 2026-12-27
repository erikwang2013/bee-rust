<!-- Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz -->
# Referensi API Beerust

[简体中文](api.md) · [English](api.en.md) · [한국어](api.ko.md) · [Русский](api.ru.md) · [Deutsch](api.de.md) · [Français](api.fr.md) · [Español](api.es.md) · [Português](api.pt.md) · [हिन्दी](api.hi.md) · [العربية](api.ar.md) · [বাংলা](api.bn.md) · [Bahasa Indonesia](api.id.md) · [日本語](api.ja.md)

Kembali ke [README](README.id.md).

Dokumen ini adalah referensi API framework Beerust: penggunaan, contoh kode, dan penjelasan antarmuka setiap modul.

## Web Inti (bee_router)

### Mendefinisikan Controller

```rust
use async_trait::async_trait;  // di Cargo.toml: async-trait = "0.1"
use bee_rust::bee_router::context::RouterError;
use bee_rust::prelude::*;

// Mendefinisikan controller
struct UserController;

#[async_trait]
impl Controller for UserController {
    async fn handle(&self, ctx: &mut Context) -> Result<(), RouterError> {
        ctx.json(&serde_json::json!({"users": []}))
    }
}
```

### Memasang controller di router

Router menerima sumber daya pipeline lewat `Router::context(ContextConfig::new(cache, templates))`; `ns.controller(path, ctrl)` memasang controller (semua metode HTTP) dan menjalankan pemulihan sesi, filter, `prepare` / `handle` / `finish`, serta penyimpanan sesi / `Set-Cookie`. `ContextConfig` membawa TTL, filter, dan `CookieOptions` (`Secure` / `SameSite` / `Path`).

```rust
use std::sync::Arc;
use std::time::Duration;
use bee_cache::MemoryCache;
use bee_template::TemplateEngine;

let cache: Arc<dyn Cache> = Arc::new(MemoryCache::new());
let templates = Arc::new(TemplateEngine::new(std::path::Path::new("templates"))?);
let config = ContextConfig::new(cache, templates)
    .ttl(Duration::from_secs(3600))
    .filter(SecurityFilter::new())
    .cookie_options(CookieOptions { path: "/".into(), same_site: SameSite::Lax, secure: true });
let app = Router::new()
    .context(config)
    .ns("/api/v1", |ns| ns.controller("/users", UserController))
    .build();
```


### Registrasi Rute

```rust
// handler adalah handler axum — async fn biasa saat tanpa state
async fn list_users() -> &'static str { "[]" }
async fn create_user() -> &'static str { "created" }

// Registrasi rute
let router = Router::new()
    .ns("/api/v1", |ns| {
        ns.get("/users", list_users)
          .post("/users", create_user);
    });
```

> Sintaks path mengikuti axum 0.8: segmen dinamis ditulis `{name}` (mis. `/users/{id}`); `:name` panic saat build (teruji). Prefiks `ns` digabung apa adanya dengan path di grup: `ns("/api/v1", …)` + `/users` → `/api/v1/users`; prefiks kosong (`ns("", …)`) sah — path dalam grup menjadi path lengkap.

### Handler dengan state

Handler adalah handler axum: state bersama disuntik lewat `State` dan dirakit dengan `Router::with_state` (`axum` harus dependensi langsung — Cargo.toml hasil scaffold CLI sudah memuatnya). Rute tanpa state memakai `build()`; begitu handler memakai `State`, `with_state` wajib sebelum `axum::serve`. Bentuk `Pool + Cache` yang lazim:

```rust
use std::sync::Arc;
use axum::extract::State;
use bee_rust::bee_cache::MemoryCache;
use bee_rust::bee_orm::pool::sqlite::Pool;
use bee_rust::prelude::*;

#[derive(Model)]
#[bee(crate = "bee_rust::bee_orm", table = "users")]  // penulisan saat hanya bergantung pada bee_rust
struct User {
    #[bee(pk, auto)]
    id: i64,
    name: String,
}

#[derive(Clone)]
struct AppState {
    pool: Pool,
    cache: Arc<dyn Cache>,
}

async fn list_users(State(state): State<AppState>) -> Result<String, String> {
    let users = User::query().all(&state.pool).await.map_err(|e| e.to_string())?;  // satu query
    Ok(format!("{} users", users.len()))
}

let app = Router::new()
    .ns("/api/v1", |ns| ns.get("/users", list_users))
    .with_state(AppState { pool, cache: Arc::new(MemoryCache::new()) });
```

### Context API

**Context menyediakan:**
- `ctx.json()` / `ctx.text()` / `ctx.html()` — output respons
- `ctx.redirect()` — pengalihan
- `ctx.abort()` — membatalkan permintaan
- `ctx.session` — akses sesi

### Anggaran latensi dan fallback cache

`Router::latency` adalah anggaran latensi GET/HEAD yang opt-in. Total default adalah **6 ms**: 4 ms untuk handler plus cadangan fallback cache 2 ms, menyisakan ruang penjadwalan di bawah target P99 10 ms; timpa dengan `.deadline(10ms)`. Saat kedaluwarsa, ia membaca cache, memutar ulang respons publik dengan `X-Bee-Cache: stale` / `Age`, atau mengembalikan 504 `"request timed out"` + `X-Bee-Deadline: exceeded`. Metode tulis tidak berada di bawah anggaran ini dan mempertahankan perilaku 30 detik/408 yang ada.

```rust
use std::sync::Arc;
use axum::http::header;
use axum::response::IntoResponse;
use bee_cache::{Cache, MemoryCache};
use bee_router::{LatencyConfig, Router};

let cache: Arc<dyn Cache> = Arc::new(MemoryCache::new());
let config = LatencyConfig::new(cache);   // optional .deadline(10ms) / .fallback_reserve(2ms)
let stats = config.stats();
let app = Router::new()
    .latency(config)
    .ns("/api", |ns| ns.get("/feed", feed));

async fn feed() -> impl IntoResponse {
    ([(header::CACHE_CONTROL, "public, max-age=30")], "payload")
}
```

Kontrak cache:
- Hanya respons **GET 200** yang disimpan; `Cache-Control` harus berisi `public` dan tidak boleh `private` / `no-store` / `no-cache`, tidak boleh ada `Set-Cookie` atau `Vary`, dan `size_hint().exact()` body harus ≤ 64 KiB. HEAD memakai ulang kunci GET tetapi tidak pernah menyimpan.
- Permintaan dengan `Authorization` / `Range` / `Cache-Control: no-store` / `no-cache` melewati cache dan mengembalikan 504 saat timeout.
- TTL adalah yang lebih kecil antara nilai yang dikonfigurasi dan `max-age` respons; penulisan tidak pernah membatalkan cache, jadi respons dapat basi hingga satu TTL.
- GET yang timeout berlanjut di **tugas latar belakang terbatas** (default 128; `background_limit(0)` menonaktifkannya) untuk memanaskan cache bagi permintaan berikutnya.
- Deadline membatasi respons, bukan pekerjaan sisi server: pekerjaan SQLite/Postgres/MySQL/Redis tidak dibatalkan. Rute long-poll, SSE, dan unduhan harus memakai Router **tanpa** `latency`.
- `LatencyStats::snapshot()` melaporkan permintaan / timeout / fallback hit plus batas atas bucket P50/P99 dan `max_us` yang eksak.

### Idempotensi / replay

`Router::idempotency(IdempotencyConfig::new(cache))` adalah middleware opt-in untuk permintaan non-`GET`/`HEAD` yang membawa header `Idempotency-Key`; permintaan tanpa header itu dilewatkan begitu saja. Key divalidasi di batas: 1–128 karakter alfanumerik ASCII atau `-_.`; key tidak valid mengembalikan `400` tanpa menjalankan handler. Key cache adalah hash buram dari method, path/query, `Host`, `Authorization`, `Cookie`, `Accept`, `Content-Type`, key idempotensi, dan body permintaan.

Body permintaan di-buffer untuk di-hash hingga `max_request_body` (default 2 MiB), lalu diteruskan tanpa diubah ke handler; body yang terlalu besar atau tidak terbaca mengembalikan `413` dengan `x-bee-idempotency: body-too-large` tanpa menjalankan handler. Respons `2xx` yang selesai dengan ukuran body eksak ≤ `max_body` (default 1 MiB) disimpan selama `ttl` (default 24h); respons dengan `Set-Cookie` atau `Vary`, serta respons yang `Cache-Control`-nya memuat direktif `no-store`, `private`, atau `no-cache`, tidak di-cache. Sebelum disimpan, header hop-by-hop, `Content-Length`, `Date`, dan `Age` dihapus; replay membangun ulang body dan header serta menambahkan `x-bee-idempotency: replayed`. Decode menolak entri cache yang berisi `Set-Cookie` atau `Vary` dan memperlakukannya sebagai miss. Permintaan duplikat untuk key yang sedang berjalan di proses yang sama mengembalikan `409` dengan `x-bee-idempotency: in-progress`; guard RAII melepaskan key saat selesai, panic, atau drop. get/set cache dibatasi oleh `cache_timeout` (default 2s; timeout/error get = miss, timeout/error set = lewati cache). Lapisan ini berada di dalam timeout 30s router, sedangkan `latency` tetap paling luar.

Builder konfigurasi: `.ttl(Duration)` (≥ 1s), `.max_body(usize)`, `.max_request_body(usize)`, `.cache_timeout(Duration)` (> 0).

```rust
use std::sync::Arc;
use std::time::Duration;
use bee_cache::{Cache, MemoryCache};
use bee_router::{IdempotencyConfig, Router};

let cache: Arc<dyn Cache> = Arc::new(MemoryCache::new());
let config = IdempotencyConfig::new(cache)
    .ttl(Duration::from_secs(3600))
    .max_body(512 * 1024)
    .max_request_body(1024 * 1024)
    .cache_timeout(Duration::from_millis(500));
let app = Router::new()
    .idempotency(config)
    .ns("/api", |ns| ns.post("/orders", create_order));
```

> Batasan: guard duplikat in-flight bersifat per-proses; duplikat lintas proses yang berbagi cache bisa balapan (gunakan lock bersama atau routing berdasarkan key). Hanya respons `2xx` tanpa `Set-Cookie`/`Vary` dan tanpa direktif `no-store`/`private`/`no-cache` di `Cache-Control` yang di-cache.

## Deteksi Keamanan (fitur `security`)

Filter deteksi serangan berbasis [security-rust](https://crates.io/crates/security-rust), mencakup 32 jenis serangan seperti XSS, injeksi SQL, injeksi perintah, SSRF:

```rust
use bee_rust::prelude::*;

let security = SecurityFilter::new();  // 32 detektor semuanya aktif
```

Aktifkan di `Cargo.toml`:
```toml
bee_rust = { features = ["security"] }
```

## ORM (bee_orm)

> Bila hanya bergantung pada `bee_rust`: tambahkan `#[bee(crate = "bee_rust::bee_orm")]` pada model (disarankan), atau `use bee_rust::bee_orm;` di awal modul — ekspansi menulis path `bee_orm::…` secara bawaan dan salah satu dari keduanya membuatnya resolve; path `bee_orm::` lainnya menjadi `bee_rust::bee_orm::` (contoh di bawah ditulis untuk dependensi langsung `bee_orm`).

```rust
use bee_orm::pool::sqlite::Pool;
use bee_orm::{Model, Value, migrate, rel};

#[derive(Model)]
#[bee(table = "users")]
struct User {
    #[bee(pk, auto)]
    id: i64,
    #[bee(column = "user_name")]
    name: String,
    age: Option<i32>,
    active: bool,
    #[bee(auto_now_add)]
    created_at: i64,
    #[bee(soft_delete)]
    deleted: bool,
    #[bee(ignore)]
    cache: Vec<u8>,
}

#[derive(Model)]
#[bee(table = "posts")]
struct Post {
    #[bee(pk, auto)]
    id: i64,
    #[bee(fk = User)]
    user_id: Option<i64>,
    title: String,
    #[bee(soft_delete)]
    deleted: bool,
}

async fn demo() -> Result<(), bee_orm::OrmError> {
    let pool = Pool::connect("app.db", 8)?;      // sqlite / postgres / mysql berbagi bentuk yang sama

    // Skema — migrate::sync menghasilkan DDL non-destruktif dari metadata model
    migrate::sync::<User, _>(&pool).await?;
    migrate::sync::<Post, _>(&pool).await?;

    // INSERT — insert() mengembalikan jumlah baris terpengaruh
    let user = User { id: 0, name: "alice".into(), age: Some(30), active: true, created_at: 0, deleted: false, cache: vec![] };
    user.insert(&pool).await?;

    // SELECT — filter berantai + eksekusi: all / one / count / exists / sum / avg
    let alice = User::query().filter_eq("user_name", "alice")?.one(&pool).await?.expect("inserted above");
    let adults = User::query().filter_gt("age", 18)?.order_by("id").limit(20).all(&pool).await?;
    let total = User::query().filter_lt("age", 65)?.count(&pool).await?;
    let any = User::query().filter_contains("user_name", "a")?.exists(&pool).await?;
    let avg_age = User::query().avg(&pool, "age").await?;

    // Relasi — children untuk has_many, belongs_to untuk induk; dengan FK aktif, hapus anak sebelum induk
    Post { id: 0, user_id: Some(alice.id), title: "hello".into(), deleted: false }.insert(&pool).await?;
    let posts = rel::children::<Post, User, _>(&pool, &alice).await?;
    let author = rel::belongs_to::<User, _>(&pool, alice.id).await?;
    let matching = Post::query().filter_in("title", &[Value::Text("hello".into())])?.all(&pool).await?;

    // UPDATE / DELETE — delete adalah soft delete (membalik flag); with_deleted() / hard_delete() melewatinya
    Post::query().filter_eq("title", "hello")?.hard_delete(&pool).await?;
    if let Some(mut u) = author {
        u.age = Some(31);
        u.update(&pool).await?;
        u.delete(&pool).await?;
        let live = User::query().count(&pool).await?;
        let every = User::query().with_deleted().count(&pool).await?;
        u.hard_delete(&pool).await?;
    }
    User::query().filter_eq("user_name", "bob")?.update(&pool, &[("user_name", "bobby".into())]).await?;

    // Transaksi — pegang koneksi dari `get()`; `CheckedConn` mengimplementasikan `Db` (panggilan sqlite bersifat sinkron)
    let conn = pool.get()?;
    conn.begin()?;
    conn.execute("INSERT INTO users (user_name, active) VALUES (?, ?)", &[Value::from("carol"), Value::from(true)])?;
    conn.commit()?;

    Ok(())
}
```

> Transaksi: `CheckedConn` kini mengimplementasikan `bee_orm::Db`, sehingga panggilan `Model` / `QuerySet` berjalan pada koneksi transaksi yang diambil: `user.insert(&conn).await?`, `User::query().one(&conn).await?`, dan `user.create(&conn).await?` semuanya berjalan di dalam transaksi. Drop `CheckedConn` di tengah transaksi akan rollback: SQLite menjalankan `ROLLBACK` sinkron; PostgreSQL dan MySQL men-spawn `ROLLBACK` best-effort pada runtime Tokio saat ini (tanpa runtime, MySQL jatuh ke reset check-out pool); hanya transaksi yang dimulai dengan `begin()` yang dilacak. `CheckedConn` MySQL kini memakai mutex async internal dan menyerialkan operasi multi-statement; panggilan `Db` `CheckedConn` SQLite tetap sinkron/blocking.

> Dua bentuk tulis: `insert()` mengembalikan baris terpengaruh (`u64`); `create()` menyisipkan lalu membaca ulang baris dan mengembalikan instance dengan primary key `auto` / nilai bawaan terisi (`NotFound` bila gagal dibaca ulang) — pakai `create()` begitu butuh primary key (lihat contoh m2m di bawah).

> Migrasi kini tersedia: `bee_orm::migrate` (`create_table` / `add_missing_columns` / `sync`) menghasilkan DDL sesuai dialek — membuat tabel dan menambah kolom yang belum ada, tidak pernah menghapus atau mengubah. Pembacaan relasi mencakup `belongs_to`, has_many (`children*`), dan many-to-many (`m2m`). `#[bee(fk = …)]` menghasilkan DDL kunci asing: postgres dan sqlite (build bundled) menegakkan referensi, dan mysql dapat mengaktifkan kunci asing tingkat tabel lewat opt-in (di bawah).
>
> Indeks: `#[bee(index)]` / `#[bee(unique)]` menghasilkan `IndexDef` via `Model::indexes()`; `create_table` / `sync` / `add_missing_columns` membuat `{table}_{column}_idx` / `_uniq` (SQLite/Postgres `IF NOT EXISTS`, MySQL `information_schema.statistics`).
>
> Keamanan: `order_by` memvalidasi `column [ASC|DESC]`; `filter_contains` meng-escape `%`/`_`/`!` (`ESCAPE '!'`); eksekusi mengikat `LIMIT`/`OFFSET`; SQLite memasang `busy_timeout=5s` + WAL; Postgres mengembalikan `QueryError` untuk tipe tak didukung/decode gagal.

### Banyak-ke-banyak (`m2m`)

Dideklarasikan di tingkat struct dengan `#[bee(m2m(Target))]`; tabel join dibuat oleh `create_table` / `sync` (sinkronkan model target dulu, lalu model pendeklarasi):

```rust
use bee_orm::m2m;

#[derive(Model)]
#[bee(table = "users")]
#[bee(m2m(Tag))]                             // tabel join user_tag, kolom user_id / tag_id
struct User {
    #[bee(pk, auto)]
    id: i64,
    name: String,
}

migrate::sync::<Tag, _>(&pool).await?;       // model target dulu
migrate::sync::<User, _>(&pool).await?;      // model pendeklarasi membuat tabel join

// create() menyisipkan dan membaca ulang instance (pk auto terisi) — siap untuk relasi
let user = User { id: 0, name: "alice".into() }.create(&pool).await?;
let tag = Tag { id: 0, name: "rust".into() }.create(&pool).await?;

m2m::attach::<User, Tag, _>(&pool, &user, &tag).await?;   // attach duplikat -> error PK komposit
let tags = m2m::related::<User, Tag, _>(&pool, &user).await?;
m2m::detach::<User, Tag, _>(&pool, &user, &tag).await?;   // idempoten: panggilan kedua mengembalikan 0 baris
```

> Penggantian nama: `#[bee(m2m(Tag, table = "user_tag", local = "user_id", foreign = "tag_id"))]`; tabel join hanya dibuat oleh `create_table` / `sync` — `add_missing_columns` tidak menyentuhnya.

### Kolom JSON

Field `serde_json::Value` dipetakan ke sqlite `TEXT` / postgres `JSONB` / mysql `JSON`:

```rust
#[derive(Model)]
#[bee(table = "docs")]
struct Doc {
    #[bee(pk, auto)]
    id: i64,
    body: serde_json::Value,           // wajib
    extra: Option<serde_json::Value>,  // nullable
}
```

> Semantik NULL: SQL `NULL` didekode menjadi `None`; dokumen JSON `null` yang tersimpan menjadi `Some(Json::Null)` — keduanya berbeda.

### Kunci asing tingkat tabel MySQL (opt-in)

> MySQL 9 dan MariaDB 10.11+ menegakkan `REFERENCES` tingkat kolom; MySQL 5.7/8.x mem-parse dan mengabaikannya. Buat tabel yang direferensikan terlebih dahulu.

```rust
use bee_orm::{MigrateOptions, migrate};

let opts = MigrateOptions { table_level_fk: true };       // hanya mysql
migrate::sync_with::<User, _>(&pool, opts).await?;
```

> Jika aktif, tabel baru dan kolom yang ditambahkan membawa `FOREIGN KEY` tingkat tabel (nama constraint `{table}_{column}_fk`); baris yatim yang sudah ada membuat `ADD CONSTRAINT` gagal (tanpa lewati senyap, tanpa retrofit kolom yang ada); di pg / sqlite opsi ini tanpa efek (inline sudah menegakkan).

### postgres TLS

```rust
use bee_orm::pool::postgres::Pool;

// connect_tls memakai root webpki bawaan; untuk konfigurasi rustls kustom gunakan connect_tls_with:
let pool = Pool::connect_tls_with(dsn, 8, my_rustls_config)?;
// my_rustls_config: bee_orm::rustls::ClientConfig (reekspor, versi sama dengan crate)
```

### Tipe tanggal dan Decimal

Field tanggal dan Decimal digate oleh feature: aktifkan `chrono` (`NaiveDate` / `NaiveDateTime` / `DateTime<Utc>`) dan `rust_decimal` (`Decimal`) di `bee_orm`; lewat `bee_rust`, feature penerusnya `orm-chrono` / `orm-rust_decimal`.

```rust
use chrono::NaiveDateTime;
use rust_decimal::Decimal;

#[derive(Model)]
#[bee(table = "events")]
struct Event {
    #[bee(pk, auto)]
    id: i64,
    at: NaiveDateTime,      // NaiveDate -> Date; DateTime<Utc> -> DateTimeTz
    amount: Decimal,        // -> Decimal (sama di ketiga backend)
}

// tulis: field menjadi varian Value yang sesuai; baca: sel didekode lewat serde
let at = "2026-10-06T12:00:00".parse::<NaiveDateTime>().expect("valid");
let amount = "1.50".parse::<Decimal>().expect("valid");
Event { id: 0, at, amount }.insert(&pool).await?;
let back = Event::query().all(&pool).await?;   // "1.50" kembali dengan nilai yang sama
```

> Didukung: `NaiveDate` / `NaiveDateTime` / `DateTime<Utc>` / `Decimal`. Di luar cakupan — makro tidak memetakan SQL, pakai pintu keluar `#[bee(sql_type = "…")]`: `NaiveTime` / `DateTime<Local>` / `FixedOffset` / `DateTime` telanjang, dan presisi nanodetik.
> Penyimpanan: sqlite selalu TEXT (`typeof(col)` bernilai `text`; Decimal juga — deklarasi DECIMAL akan memberi afinitas NUMERIC dan menelan "1.50" jadi REAL 1.5); mysql memakai `datetime(6)` / `timestamp(6)` bermikrodetik — TIMESTAMP dibaca sebagai UTC (RFC3339 dengan `Z`; perjalanan bolak-balik ketat butuh zona waktu sesi UTC), DATETIME tetap naive tanpa akhiran, dikirim berdasarkan tipe kolom; pg `timestamptz` dinormalkan ke UTC.
> Batas presisi: di pg, `numeric` di atas 29 digit signifikan dibaca `NULL` (FromSql natif menolak); di mysql lewat teks, kelebihan presisi baru gagal saat decode di serde Anda; untuk uang pilih `#[bee(sql_type = Raw("decimal(12,2)"))]`.
> Kontrak kompilasi: dengan feature mati, model berfield tanggal gagal dengan E0277 (`Value: From<NaiveDate>` tidak terpenuhi) — tidak pernah kolom yang diam-diam salah.

### Sharding (bee_orm)

Sharding basis data/tabel wajib kunci. `#[bee(shard_key)]` menandai field perutean dan derive menghasilkan `Model::shard_key()`; `ShardedPools::for_model` merutekan instance secara langsung, sedangkan `for_key` tetap menerima nilai. Kueri harus membawa kunci shard. Kunci shard harus disediakan oleh pemanggil sebelum perutean: field `auto` / `auto_now_add` / `auto_now` ditolak oleh macro, dan `None` / `NULL` dianggap tanpa kunci (`for_model` mengembalikan `ShardError`). Routing memakai satu indeks komposit `hash % (db_shards * table_shards)`, sehingga setiap pasangan basis data/tabel dapat dijangkau; kueri, JOIN, dan transaksi lintas shard tidak didukung. Nama tabel fisik divalidasi terhadap `[A-Za-z_][A-Za-z0-9_]*` sebelum dimasukkan ke SQL. `ShardedPools::all_shards()` / `pools()` / `pool(index)` mengekspos pool yang mendasari untuk operasi dan transaksi dalam shard yang sama; perutean tetap memerlukan `for_key` / `for_model`. `sync_all` memigrasikan setiap pool × shard tabel secara serial; `sync_all_parallel` menjalankan target tersebut secara bersamaan (DDL yang sudah diterapkan tidak di-rollback). Penyalahgunaan sharding mengembalikan `OrmError::ShardError`, dan `OrmError` adalah `#[non_exhaustive]`.

```rust
use std::sync::Arc;
use bee_orm::shard::{HashRouter, ShardedPools};

#[derive(Model)]
#[bee(table = "users")]
struct User {
    #[bee(pk, auto)]
    id: i64,
    #[bee(shard_key)]
    tenant_id: i64,
    name: String,
}

let shards = ShardedPools::new(vec![pool0, pool1], Arc::new(HashRouter::new(2, 4)?))?;
let user = User { id: 0, tenant_id: 42, name: "alice".into() };
let db = shards.for_model(&user)?;                  // routed by #[bee(shard_key)]
let users = User::query().filter_eq("tenant_id", 42)?.all(&db).await?;
shards.sync_all::<User>(Default::default()).await?; // create every physical table
```

### Status pool dan kueri lambat

Ketiga backend mengembalikan `PoolStatus { max_size, size, available }`; mysql tidak mengekspos statistik, sehingga dua yang terakhir adalah `None`. `TimedDb` membungkus `Db` apa pun dan memanggil balik ketika `query` / `execute` atau pembacaan balik `insert_returning` / `insert_returning_auto` memakan waktu setidaknya ambang batas; nilai pembacaan balik diteruskan apa adanya dan hanya diukur.

```rust
use std::time::Duration;
use bee_orm::{Db, TimedDb};

let db = TimedDb::new(pool, Duration::from_millis(200), |sql, elapsed| {
    eprintln!("slow ({elapsed:?}): {sql}");
});
let rows = db.query("SELECT ...", &[]).await?;
```

## Manajemen Konfigurasi (bee_config)

```rust
use bee_config::{Config, ConfigSource};

#[derive(serde::Deserialize, Config)]
#[config(crate = "bee_rust::bee_config")]  // omit if bee_config is a direct dependency
struct AppConfig {
    app_name: String,
    http_port: u16,
    run_mode: String,
}

let cfg = AppConfig::load("conf/app.conf")?;
```

> Pemuatan INI membaca `[default]` dan menimpa dengan seksi yang dipilih `BEE_RUNMODE` atau `runmode` di `[default]` (`[dev]` / `[prod]`); `#[config(crate = "…")]` menyelesaikan derive lewat ekspor ulang.

## Mesin Penyimpanan

**KV/Cache:**
```rust
let kv = RedisStore::new("redis://localhost:6379").await?;
kv.set("key", "value").await?;
kv.expire("key", 60).await?;
let val = kv.get("key").await?;

// kunci terdistribusi dengan penantian terbatas; varian watchdog memperbarui TTL
let lock = kv.lock();
if let Some(guard) = lock.acquire("job", Duration::from_secs(10), Duration::from_secs(2)).await? {
    // ... work ...
    guard.release().await?;
}

// TLS / ACL: kredensial dan skema ada di URL (feature `redis-tls`)
let kv = RedisStore::new("rediss://user:pass@redis.example:6380").await?;

// Sentinel / Cluster (fitur `redis-sentinel` / `redis-cluster`)
use bee_kv::{RedisSentinelStore, RedisClusterStore};
let kv = RedisSentinelStore::new("mymaster", &["redis://127.0.0.1:26379"], 16).await?;
let kv = RedisClusterStore::new(&["redis://127.0.0.1:7000"], 16).await?;

// backend memcached (feature `memcached`)
let kv = MemcacheStore::new("127.0.0.1:11211")?;
```

> `RedisStore` memegang pool `deadpool-redis`: koneksi yang mati diganti pada checkout berikutnya (recycle PING); setiap perintah dibatasi 30 detik, dan pool yang habis menunggu hingga 30 detik sebelum gagal. `bee_kv::RedisLock` menyediakan akuisisi `SET NX PX` dan pelepasan Lua compare-and-delete; `acquire(key, ttl, wait)` mencoba ulang paling sering setiap 50ms hingga penantian terbatas berakhir, dan `try_lock_with_watchdog` memperbarui TTL setiap TTL/3 di latar belakang. `RedisOptions` mengatur ukuran pool dan timeout respons, dan `status()` / `RedisPoolStatus` membaca snapshot pool. `redis-tls` mengaktifkan `rediss://` dengan kredensial ACL di URL (`redis://user:pass@host`).
>
> Sentinel / Cluster: `redis-sentinel` menyediakan `RedisSentinelStore` / `RedisSentinelCache`; `redis-cluster` menyediakan `RedisClusterStore` / `RedisClusterCache`. URL Sentinel pertama juga memasok kredensial ACL, basis data, protokol, dan TLS untuk koneksi master; koneksi yang dipool didaur ulang dengan PING tanpa pemeriksaan peran, sehingga setelah failover master lama yang masih dapat dijangkau mungkin terus melayani. `mget` / `mset` Cluster adalah perintah single-key berurutan (menghindari `CROSSSLOT`), dan perintah cluster tidak dibatasi oleh `response_timeout`.
>
> memcached: `incr` membuat counter dulu (0 jika belum ada) lalu menerapkan delta; counter tak bertanda, jadi pengurangan berhenti di 0 (Redis turun ke negatif); `expire(≤0)` sama dengan menghapus.

**Backend cache (bee_cache):**
```rust
use bee_cache::{Cache, RedisCache};

let cache = RedisCache::new("redis://localhost:6379").await?;  // feature `redis`
cache.set("k", b"v".to_vec(), Some(60)).await?;
let v = cache.get("k").await?;
```

> `MemcacheCache` (feature `memcache`) berbagi antarmuka yang sama; TTL `Some(0)` lewat `DEL` di backend Redis (`SET … EX 0` ditolak), dan diperlakukan sebagai hapus juga di memcached (di sana 0 berarti tidak pernah kedaluwarsa); `incr` pada nilai non-numerik adalah error serialisasi.

### ProtectedCache / tiga proteksi cache

`bee_cache::ProtectedCache` membungkus `Cache` apa pun dengan proteksi cache-aside: `ProtectedCache::new(cache)`, `.negative_ttl(Duration)` default 30s (> 0), `.ttl_jitter(f64)` default 0.10 (0.0–1.0).

`get_or_load(key, ttl, loader)` memakai loader yang mengembalikan `Future<Output = Result<Option<Vec<u8>>, CacheError>>`. Singleflight per-key dalam proses (anti-breakdown) menjalankan satu loader untuk pemanggil bersamaan dengan key yang sama; `Ok(None)` menyimpan penanda negatif selama `negative_ttl` (anti-penetration); TTL positif dan negatif diberi jitter ± (anti-avalanche); error cache turun ke loader (error get = miss, error set/delete diabaikan). Pembatalan leader membangunkan penunggu dan membersihkan slot in-flight; `Err` tidak di-cache dan diteruskan ke leader dan penunggu.

Penyimpanan cache dan `invalidate(key)` diserialkan per-key (async lock berjalur); `invalidate(key)` menghapus nilai dan penanda negatif (mengabaikan `NotFound`, meneruskan error lain) dan memensiunkan singleflight yang sedang berjalan untuk key itu, sehingga penunggu mencoba ulang dan pemanggil yang datang setelah invalidasi memuat ulang. Penyimpanan yang balapan tidak dapat menulis balik data basi, dan key lain yang tidak terkait tidak ditekan.

Namespace key yang dicadangkan: `bee:protect:val:<key>` / `bee:protect:neg:<key>` (pengguna cache mentah, sesi, dan latency tidak terpengaruh).

```rust
use std::sync::Arc;
use std::time::Duration;
use bee_cache::{Cache, MemoryCache, ProtectedCache};

let cache: Arc<dyn Cache> = Arc::new(MemoryCache::new());
let protected = ProtectedCache::new(cache)
    .negative_ttl(Duration::from_secs(30))
    .ttl_jitter(0.10);
let value = protected
    .get_or_load("user:42", Duration::from_secs(60), || async {
        Ok(Some(b"alice".to_vec()))
    })
    .await?;
protected.invalidate("user:42").await?;
```

> Batasan: singleflight dan state serialisasi per-key bersifat per-proses; antar-instans gunakan `RedisLock` atau routing sticky.

**Mesin pencarian (terimplementasi, opt-in):**
```rust
use bee_search::SearchEngine;
use bee_search::elasticsearch::Elasticsearch;   // memerlukan feature `elasticsearch`
let engine = Elasticsearch::new("http://localhost:9200");   // konstruktor sinkron (tanpa `?`)
let result = engine.search("my_index", serde_json::json!({"query": {"match_all": {}}})).await?;
let page = engine.search_scroll("my_index", serde_json::json!({"query": {"match_all": {}}}), "5m").await?;
if let Some(scroll_id) = page.scroll_id {
    let next = engine.scroll(scroll_id).await?;
}
```

> Driver lain bekerja dengan cara yang sama dan juga opt-in: `opensearch`, `clickhouse` (feature dengan nama sama). `search_scroll` / `scroll` didukung Elasticsearch dan OpenSearch; ClickHouse tidak punya kursor scroll.

**Basis data graf (terimplementasi, opt-in):**
```rust
use bee_graph::{GraphDB, Vertex};
use bee_graph::neo4j::Neo4j;   // memerlukan feature `neo4j`
let db = Neo4j::new("http://localhost:7474")
    .with_basic_auth("neo4j", "password");   // konstruktor sinkron (tanpa `?`)
let v = db.add_vertex(Vertex {
    id: "p1".into(),
    label: "Person".into(),
    properties: [("name".to_string(), serde_json::json!("Alice"))].into_iter().collect(),
}).await?;
```

> Driver lain bekerja dengan cara yang sama dan juga opt-in: `nebulagraph`, `arangodb` (feature dengan nama sama). Neo4j dan ArangoDB mendukung `.with_basic_auth(user, pass)` untuk server terautentikasi.

**Basis data deret waktu (terimplementasi, opt-in):**
```rust
use bee_tsdb::{Point, TimeSeriesDB};
use bee_tsdb::influxdb::InfluxDB;   // memerlukan feature `influxdb`
let tsdb = InfluxDB::new("http://localhost:8086")
    .with_token("my-api-token");   // konstruktor sinkron (tanpa `?`)
tsdb.write_point(Point {
    measurement: "cpu".into(),
    tags: [("host".to_string(), "srv1".to_string())].into_iter().collect(),
    fields: [("value".to_string(), serde_json::json!(0.85))].into_iter().collect(),
    timestamp: chrono::Utc::now(),
}).await?;
```

> Driver lain bekerja dengan cara yang sama dan juga opt-in: `iotdb`, `questdb` (feature dengan nama sama). `InfluxDB` mengirim token API v2 lewat `.with_token(token)`; QuestDB `write_batch` mensyaratkan measurement/kumpulan kolom sama per batch (`WriteError` jika tidak).

## Session

```rust
let cache = Arc::new(MemoryCache::new());
let mut session = Session::new(cache, Duration::from_secs(3600));
session.set("user_id", &"123")?;
let uid: String = session.get("user_id")?.unwrap();
```

> Backend-nya adalah cache apa pun yang mengimplementasikan `bee_cache::Cache`: `MemoryCache` / `RedisCache` / `MemcacheCache`.

## Logging

```rust
Logger::new()
    .level(Level::INFO)
    .output(Output::MultiFile("logs/"))
    .init()?;
```

## Template

```rust
let engine = TemplateEngine::new("views/")?;
let result = engine.render("hello.html", &context! { name: &"World" })?;
// → "Hello, World!"
```

## Alat CLI

```bash
# Buat proyek (menghasilkan scaffolding yang dapat dijalankan: Cargo.toml + src/main.rs)
bee-rust new my-app

# Generasi kode
bee-rust generate controller user
bee-rust generate model user --fields "name:string,age:int"

# Run development (--watch memantau perubahan di src/ dan restart otomatis)
bee-rust run
bee-rust run --watch

# Paket untuk deployment (cargo build --release + salin ke dist/)
bee-rust pack

# Migrasi basis data (membuat titik masuk di crate Anda lalu menjalankannya)
bee-rust migrate init    # membuat src/bin/bee_migrate.rs (menolak menimpa file yang ada)
bee-rust migrate run     # cargo run --bin bee_migrate
```

> Catatan: parameter `pack --target` adalah antarmuka cadangan; proses pengemasan saat ini tidak membedakan platform target.
