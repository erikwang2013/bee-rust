// Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz
//! HTTP-level tests for the opt-in idempotency/replay middleware.

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::time::Duration;

use async_trait::async_trait;
use axum::Router as AxumRouter;
use axum::body::{Body, to_bytes};
use axum::extract::State;
use axum::http::header::{SET_COOKIE, VARY};
use axum::http::{Method, Request, StatusCode};
use axum::response::{IntoResponse, Response};
use bee_cache::{Cache, CacheError, MemoryCache};
use bee_router::Router;
use bee_router::idempotency::IdempotencyConfig;
use tokio::sync::Notify;
use tower::ServiceExt;

#[derive(Clone)]
struct TestState {
    calls: Arc<AtomicUsize>,
    block: Arc<AtomicBool>,
    entered: Arc<Notify>,
    release: Arc<Notify>,
}

impl Default for TestState {
    fn default() -> Self {
        Self {
            calls: Arc::new(AtomicUsize::new(0)),
            block: Arc::new(AtomicBool::new(false)),
            entered: Arc::new(Notify::new()),
            release: Arc::new(Notify::new()),
        }
    }
}

impl TestState {
    fn calls(&self) -> usize {
        self.calls.load(Ordering::SeqCst)
    }

    fn set_block(&self, block: bool) {
        self.block.store(block, Ordering::SeqCst);
    }
}

async fn create(State(state): State<TestState>) -> Response {
    let n = state.calls.fetch_add(1, Ordering::SeqCst) + 1;
    if state.block.load(Ordering::SeqCst) {
        state.entered.notify_one();
        state.release.notified().await;
    }
    Response::builder()
        .status(StatusCode::CREATED)
        .header("content-type", "text/plain")
        .header("x-custom", "yes")
        .body(Body::from(format!("created {n}")))
        .unwrap()
}

async fn fail(State(state): State<TestState>) -> Response {
    state.calls.fetch_add(1, Ordering::SeqCst);
    Response::builder().status(StatusCode::INTERNAL_SERVER_ERROR).body(Body::from("boom")).unwrap()
}

async fn large(State(state): State<TestState>) -> Response {
    state.calls.fetch_add(1, Ordering::SeqCst);
    Response::builder().status(StatusCode::OK).body(Body::from("x".repeat(64))).unwrap()
}

async fn read(State(state): State<TestState>) -> Response {
    state.calls.fetch_add(1, Ordering::SeqCst);
    Response::builder().status(StatusCode::OK).body(Body::from("read")).unwrap()
}

async fn with_cookie(State(state): State<TestState>) -> Response {
    state.calls.fetch_add(1, Ordering::SeqCst);
    ([(SET_COOKIE, "session=abc; Path=/")], "cookie").into_response()
}

async fn with_vary(State(state): State<TestState>) -> Response {
    state.calls.fetch_add(1, Ordering::SeqCst);
    ([(VARY, "accept")], "vary").into_response()
}

async fn with_headers(State(state): State<TestState>) -> Response {
    state.calls.fetch_add(1, Ordering::SeqCst);
    Response::builder()
        .status(StatusCode::OK)
        .header("connection", "keep-alive")
        .header("content-length", "999")
        .header("content-type", "text/plain")
        .header("x-custom", "yes")
        .body(Body::from("replay-me"))
        .unwrap()
}

fn build_app(state: TestState, config: IdempotencyConfig) -> AxumRouter {
    Router::new()
        .idempotency(config)
        .ns("/api", |ns| {
            ns.post("/items", create)
                .put("/items", create)
                .post("/other", create)
                .post("/fail", fail)
                .post("/large", large)
                .post("/cookie", with_cookie)
                .post("/vary", with_vary)
                .post("/headers", with_headers)
                .get("/read", read)
        })
        .with_state(state)
}

fn app(state: TestState, cache: Arc<dyn Cache>) -> AxumRouter {
    build_app(state, IdempotencyConfig::new(cache))
}

fn cache() -> Arc<dyn Cache> {
    Arc::new(MemoryCache::new())
}

fn request_with(
    method: Method,
    uri: &str,
    key: Option<&str>,
    headers: &[(&str, &str)],
    body: &str,
) -> Request<Body> {
    let mut builder = Request::builder().method(method).uri(uri);
    if let Some(key) = key {
        builder = builder.header("Idempotency-Key", key);
    }
    for (name, value) in headers {
        builder = builder.header(*name, *value);
    }
    builder.body(Body::from(body.to_owned())).unwrap()
}

fn request(method: Method, uri: &str, key: Option<&str>) -> Request<Body> {
    request_with(method, uri, key, &[], "")
}

async fn send(
    app: &AxumRouter,
    key: Option<&str>,
    headers: &[(&str, &str)],
    body: &str,
) -> Response {
    let request = request_with(Method::POST, "/api/items", key, headers, body);
    app.clone().oneshot(request).await.unwrap()
}

async fn body_string(response: Response) -> String {
    let bytes = to_bytes(response.into_body(), 128 * 1024).await.unwrap();
    String::from_utf8_lossy(&bytes).into_owned()
}

#[tokio::test]
async fn same_key_replays_without_reexecuting() {
    let state = TestState::default();
    let app = app(state.clone(), cache());

    let first =
        app.clone().oneshot(request(Method::POST, "/api/items", Some("key-1"))).await.unwrap();
    assert_eq!(first.status(), StatusCode::CREATED);
    assert_eq!(first.headers().get("x-custom").unwrap(), "yes");
    assert!(first.headers().get("x-bee-idempotency").is_none());
    assert_eq!(body_string(first).await, "created 1");
    assert_eq!(state.calls(), 1);

    let second =
        app.clone().oneshot(request(Method::POST, "/api/items", Some("key-1"))).await.unwrap();
    assert_eq!(second.status(), StatusCode::CREATED);
    assert_eq!(second.headers().get("x-custom").unwrap(), "yes");
    assert_eq!(second.headers().get("x-bee-idempotency").unwrap(), "replayed");
    assert_eq!(body_string(second).await, "created 1");
    assert_eq!(state.calls(), 1);
}

#[tokio::test]
async fn different_keys_execute_separately() {
    let state = TestState::default();
    let app = app(state.clone(), cache());

    let first =
        app.clone().oneshot(request(Method::POST, "/api/items", Some("key-a"))).await.unwrap();
    assert_eq!(body_string(first).await, "created 1");
    let second =
        app.clone().oneshot(request(Method::POST, "/api/items", Some("key-b"))).await.unwrap();
    assert!(second.headers().get("x-bee-idempotency").is_none());
    assert_eq!(body_string(second).await, "created 2");
    assert_eq!(state.calls(), 2);

    let replay =
        app.clone().oneshot(request(Method::POST, "/api/items", Some("key-a"))).await.unwrap();
    assert_eq!(replay.headers().get("x-bee-idempotency").unwrap(), "replayed");
    assert_eq!(body_string(replay).await, "created 1");
    assert_eq!(state.calls(), 2);
}

#[tokio::test]
async fn missing_header_and_get_requests_pass_through() {
    let state = TestState::default();
    let app = app(state.clone(), cache());

    let first = app.clone().oneshot(request(Method::POST, "/api/items", None)).await.unwrap();
    assert_eq!(body_string(first).await, "created 1");
    let second = app.clone().oneshot(request(Method::POST, "/api/items", None)).await.unwrap();
    assert!(second.headers().get("x-bee-idempotency").is_none());
    assert_eq!(body_string(second).await, "created 2");
    assert_eq!(state.calls(), 2);

    // GET bypasses idempotency, including invalid key validation.
    for _ in 0..2 {
        let response =
            app.clone().oneshot(request(Method::GET, "/api/read", Some("bad key"))).await.unwrap();
        assert_eq!(response.status(), StatusCode::OK);
    }
    assert_eq!(state.calls(), 4);
}

#[tokio::test]
async fn non_2xx_responses_are_not_cached() {
    let state = TestState::default();
    let app = app(state.clone(), cache());

    for _ in 0..2 {
        let response =
            app.clone().oneshot(request(Method::POST, "/api/fail", Some("key-1"))).await.unwrap();
        assert_eq!(response.status(), StatusCode::INTERNAL_SERVER_ERROR);
        assert!(response.headers().get("x-bee-idempotency").is_none());
        assert_eq!(body_string(response).await, "boom");
    }
    assert_eq!(state.calls(), 2);
}

#[tokio::test]
async fn invalid_key_returns_400_without_running_handler() {
    let state = TestState::default();
    let app = app(state.clone(), cache());
    let long = "x".repeat(129);

    for invalid in ["", "bad key", "bad/key", long.as_str()] {
        let response =
            app.clone().oneshot(request(Method::POST, "/api/items", Some(invalid))).await.unwrap();
        assert_eq!(response.status(), StatusCode::BAD_REQUEST, "{invalid:?}");
    }
    assert_eq!(state.calls(), 0);
}

#[tokio::test]
async fn concurrent_duplicate_gets_409_until_first_completes() {
    let state = TestState::default();
    state.set_block(true);
    let app = app(state.clone(), cache());

    let first_app = app.clone();
    let first = tokio::spawn(async move {
        first_app.oneshot(request(Method::POST, "/api/items", Some("key-1"))).await.unwrap()
    });
    state.entered.notified().await;

    let second =
        app.clone().oneshot(request(Method::POST, "/api/items", Some("key-1"))).await.unwrap();
    assert_eq!(second.status(), StatusCode::CONFLICT);
    assert_eq!(second.headers().get("x-bee-idempotency").unwrap(), "in-progress");
    assert_eq!(state.calls(), 1);

    state.release.notify_one();
    let first = first.await.unwrap();
    assert_eq!(first.status(), StatusCode::CREATED);
    assert_eq!(body_string(first).await, "created 1");
    assert_eq!(state.calls(), 1);

    state.set_block(false);
    let retry =
        app.clone().oneshot(request(Method::POST, "/api/items", Some("key-1"))).await.unwrap();
    assert_eq!(retry.status(), StatusCode::CREATED);
    assert_eq!(retry.headers().get("x-bee-idempotency").unwrap(), "replayed");
    assert_eq!(body_string(retry).await, "created 1");
    assert_eq!(state.calls(), 1);
}

#[tokio::test]
async fn same_key_on_other_path_or_method_is_independent() {
    let state = TestState::default();
    let app = app(state.clone(), cache());

    let items =
        app.clone().oneshot(request(Method::POST, "/api/items", Some("key-1"))).await.unwrap();
    assert_eq!(body_string(items).await, "created 1");

    let other =
        app.clone().oneshot(request(Method::POST, "/api/other", Some("key-1"))).await.unwrap();
    assert!(other.headers().get("x-bee-idempotency").is_none());
    assert_eq!(body_string(other).await, "created 2");

    let put = app.clone().oneshot(request(Method::PUT, "/api/items", Some("key-1"))).await.unwrap();
    assert!(put.headers().get("x-bee-idempotency").is_none());
    assert_eq!(body_string(put).await, "created 3");
    assert_eq!(state.calls(), 3);

    let items_replay =
        app.clone().oneshot(request(Method::POST, "/api/items", Some("key-1"))).await.unwrap();
    assert_eq!(items_replay.headers().get("x-bee-idempotency").unwrap(), "replayed");
    assert_eq!(body_string(items_replay).await, "created 1");

    let put_replay =
        app.clone().oneshot(request(Method::PUT, "/api/items", Some("key-1"))).await.unwrap();
    assert_eq!(put_replay.headers().get("x-bee-idempotency").unwrap(), "replayed");
    assert_eq!(body_string(put_replay).await, "created 3");
    assert_eq!(state.calls(), 3);
}

#[tokio::test]
async fn body_over_max_body_is_not_cached() {
    let state = TestState::default();
    let app = build_app(state.clone(), IdempotencyConfig::new(cache()).max_body(8));

    let first =
        app.clone().oneshot(request(Method::POST, "/api/large", Some("key-1"))).await.unwrap();
    assert_eq!(body_string(first).await.len(), 64);
    let second =
        app.clone().oneshot(request(Method::POST, "/api/large", Some("key-1"))).await.unwrap();
    assert!(second.headers().get("x-bee-idempotency").is_none());
    assert_eq!(body_string(second).await.len(), 64);
    assert_eq!(state.calls(), 2);
}

#[tokio::test]
async fn dropped_in_flight_request_releases_guard() {
    let state = TestState::default();
    state.set_block(true);
    let app = app(state.clone(), cache());

    let timed = tokio::time::timeout(
        Duration::from_millis(50),
        app.clone().oneshot(request(Method::POST, "/api/items", Some("drop-key"))),
    )
    .await;
    assert!(timed.is_err());
    assert_eq!(state.calls(), 1);

    state.set_block(false);
    let retry =
        app.clone().oneshot(request(Method::POST, "/api/items", Some("drop-key"))).await.unwrap();
    assert_eq!(retry.status(), StatusCode::CREATED);
    assert!(retry.headers().get("x-bee-idempotency").is_none());
    assert_eq!(body_string(retry).await, "created 2");
    assert_eq!(state.calls(), 2);
}

macro_rules! dead_cache {
    ($ty:ident, $get:expr, $set:expr) => {
        #[async_trait]
        impl Cache for $ty {
            async fn get(&self, _k: &str) -> Result<Option<Vec<u8>>, CacheError> {
                $get
            }
            async fn set(&self, _k: &str, _v: Vec<u8>, _t: Option<u64>) -> Result<(), CacheError> {
                $set
            }
            async fn delete(&self, _k: &str) -> Result<(), CacheError> {
                Err(CacheError::NotFound)
            }
            async fn incr(&self, _k: &str) -> Result<i64, CacheError> {
                Err(CacheError::NotFound)
            }
        }
    };
}

struct FailingCache;
dead_cache!(
    FailingCache,
    Err(CacheError::ConnectionError("down".into())),
    Err(CacheError::ConnectionError("down".into()))
);

#[tokio::test]
async fn cache_errors_degrade_to_passthrough() {
    let state = TestState::default();
    let app = app(state.clone(), Arc::new(FailingCache));

    let first =
        app.clone().oneshot(request(Method::POST, "/api/items", Some("key-1"))).await.unwrap();
    assert_eq!(first.status(), StatusCode::CREATED);
    assert_eq!(body_string(first).await, "created 1");
    let second =
        app.clone().oneshot(request(Method::POST, "/api/items", Some("key-1"))).await.unwrap();
    assert_eq!(second.status(), StatusCode::CREATED);
    assert_eq!(body_string(second).await, "created 2");
    assert_eq!(state.calls(), 2);
}

#[tokio::test]
async fn identity_headers_and_body_scope_the_key() {
    let state = TestState::default();
    let app = app(state.clone(), cache());

    let first = send(&app, Some("k"), &[("cookie", "a=1")], "").await;
    assert_eq!(body_string(first).await, "created 1");
    let other = send(&app, Some("k"), &[("cookie", "a=2")], "").await;
    assert!(other.headers().get("x-bee-idempotency").is_none());
    assert_eq!(body_string(other).await, "created 2");
    let replay = send(&app, Some("k"), &[("cookie", "a=1")], "").await;
    assert_eq!(replay.headers().get("x-bee-idempotency").unwrap(), "replayed");
    assert_eq!(body_string(replay).await, "created 1");
    let auth_a = send(&app, Some("k"), &[("authorization", "Bearer a")], "").await;
    assert_eq!(body_string(auth_a).await, "created 3");
    let auth_b = send(&app, Some("k"), &[("authorization", "Bearer b")], "").await;
    assert!(auth_b.headers().get("x-bee-idempotency").is_none());
    assert_eq!(body_string(auth_b).await, "created 4");
    let body_a = send(&app, Some("k"), &[], "one").await;
    assert_eq!(body_string(body_a).await, "created 5");
    let body_b = send(&app, Some("k"), &[], "two").await;
    assert!(body_b.headers().get("x-bee-idempotency").is_none());
    assert_eq!(body_string(body_b).await, "created 6");
    let body_replay = send(&app, Some("k"), &[], "one").await;
    assert_eq!(body_replay.headers().get("x-bee-idempotency").unwrap(), "replayed");
    assert_eq!(body_string(body_replay).await, "created 5");
    assert_eq!(state.calls(), 6);
}

#[tokio::test]
async fn set_cookie_and_vary_responses_are_not_cached() {
    let state = TestState::default();
    let app = app(state.clone(), cache());
    for uri in ["/api/cookie", "/api/vary"] {
        for _ in 0..2 {
            let response =
                app.clone().oneshot(request(Method::POST, uri, Some("k"))).await.unwrap();
            assert_eq!(response.status(), StatusCode::OK);
            assert!(response.headers().get("x-bee-idempotency").is_none(), "{uri}");
        }
    }
    assert_eq!(state.calls(), 4);
}

#[tokio::test]
async fn hop_by_hop_headers_are_stripped_on_replay() {
    let state = TestState::default();
    let app = app(state.clone(), cache());
    let first =
        app.clone().oneshot(request(Method::POST, "/api/headers", Some("k"))).await.unwrap();
    assert_eq!(first.headers().get("content-length").unwrap(), "999");
    assert_eq!(body_string(first).await, "replay-me");
    let replay =
        app.clone().oneshot(request(Method::POST, "/api/headers", Some("k"))).await.unwrap();
    assert_eq!(replay.headers().get("x-bee-idempotency").unwrap(), "replayed");
    assert_eq!(replay.headers().get("x-custom").unwrap(), "yes");
    assert_eq!(replay.headers().get("content-type").unwrap(), "text/plain");
    assert!(replay.headers().get("connection").is_none());
    // Stale handler length is stripped; axum recomputes it from the stored body.
    assert_eq!(replay.headers().get("content-length").unwrap(), "9");
    assert!(replay.headers().get("date").is_none());
    assert_eq!(body_string(replay).await, "replay-me");
    assert_eq!(state.calls(), 1);
}

#[tokio::test]
async fn request_body_over_limit_returns_413() {
    let state = TestState::default();
    let app = build_app(state.clone(), IdempotencyConfig::new(cache()).max_request_body(8));
    let request = request_with(Method::POST, "/api/items", Some("k"), &[], "123456789");
    let response = app.clone().oneshot(request).await.unwrap();
    assert_eq!(response.status(), StatusCode::PAYLOAD_TOO_LARGE);
    assert_eq!(response.headers().get("x-bee-idempotency").unwrap(), "body-too-large");
    assert_eq!(state.calls(), 0);

    let ok = send(&app, Some("k"), &[], "12345678").await;
    assert_eq!(ok.status(), StatusCode::CREATED);
    assert_eq!(state.calls(), 1);
}

struct HangingCache;
dead_cache!(HangingCache, std::future::pending().await, std::future::pending().await);

#[tokio::test]
async fn cache_timeout_degrades_and_releases_guard() {
    let state = TestState::default();
    let config =
        IdempotencyConfig::new(Arc::new(HangingCache)).cache_timeout(Duration::from_millis(20));
    let app = build_app(state.clone(), config);
    for expected in ["created 1", "created 2"] {
        let call = app.clone().oneshot(request(Method::POST, "/api/items", Some("k")));
        let response = tokio::time::timeout(Duration::from_secs(2), call)
            .await
            .expect("cache timeout should bound cache I/O")
            .unwrap();
        assert_eq!(response.status(), StatusCode::CREATED);
        assert_eq!(body_string(response).await, expected);
    }
    assert_eq!(state.calls(), 2);
}
