use super::*;
use std::sync::atomic::{AtomicBool, AtomicUsize};

use async_trait::async_trait;
use tokio::sync::{Barrier, Notify};

use crate::MemoryCache;

/// Records every `set` TTL; `get` always misses (or errors when `fail_get`).
struct RecordingCache {
    ttls: Mutex<Vec<(String, u64)>>,
    fail_get: AtomicBool,
}

impl RecordingCache {
    fn new() -> Self {
        Self { ttls: Mutex::new(Vec::new()), fail_get: AtomicBool::new(false) }
    }
}

#[async_trait]
impl Cache for RecordingCache {
    async fn get(&self, _key: &str) -> Result<Option<Vec<u8>>, CacheError> {
        if self.fail_get.load(Ordering::SeqCst) {
            return Err(CacheError::ConnectionError("backend down".into()));
        }
        Ok(None)
    }

    async fn set(&self, key: &str, _value: Vec<u8>, ttl: Option<u64>) -> Result<(), CacheError> {
        self.ttls.lock().unwrap().push((key.to_string(), ttl.expect("ttl is always set")));
        Ok(())
    }

    async fn delete(&self, _key: &str) -> Result<(), CacheError> {
        Err(CacheError::NotFound)
    }

    async fn incr(&self, _key: &str) -> Result<i64, CacheError> {
        Ok(1)
    }
}

/// Delegates to `MemoryCache` and notifies on every second `get` (one
/// `get_or_load` miss performs two gets: main key then negative marker).
struct ProbeCache {
    inner: MemoryCache,
    gets: AtomicUsize,
    queued: Notify,
}

#[async_trait]
impl Cache for ProbeCache {
    async fn get(&self, key: &str) -> Result<Option<Vec<u8>>, CacheError> {
        if (self.gets.fetch_add(1, Ordering::SeqCst) + 1).is_multiple_of(2) {
            self.queued.notify_one();
        }
        self.inner.get(key).await
    }

    async fn set(&self, key: &str, value: Vec<u8>, ttl: Option<u64>) -> Result<(), CacheError> {
        self.inner.set(key, value, ttl).await
    }

    async fn delete(&self, key: &str) -> Result<(), CacheError> {
        self.inner.delete(key).await
    }

    async fn incr(&self, key: &str) -> Result<i64, CacheError> {
        self.inner.incr(key).await
    }
}

async fn load_with(
    cache: &ProtectedCache,
    key: &str,
    ttl: Duration,
    calls: &Arc<AtomicUsize>,
    value: Option<&'static [u8]>,
) -> Result<Option<Vec<u8>>, CacheError> {
    let calls = Arc::clone(calls);
    cache
        .get_or_load(key, ttl, || async move {
            calls.fetch_add(1, Ordering::SeqCst);
            Ok(value.map(|v| v.to_vec()))
        })
        .await
}

#[tokio::test]
async fn concurrent_callers_coalesce_to_one_loader() {
    let cache = Arc::new(ProtectedCache::new(Arc::new(MemoryCache::new())));
    let calls = Arc::new(AtomicUsize::new(0));
    let barrier = Arc::new(Barrier::new(8));
    let ttl = Duration::from_secs(60);

    let mut handles = Vec::new();
    for _ in 0..8 {
        let (cache, calls, barrier) =
            (Arc::clone(&cache), Arc::clone(&calls), Arc::clone(&barrier));
        handles.push(tokio::spawn(async move {
            let loader = || {
                let calls = Arc::clone(&calls);
                async move {
                    calls.fetch_add(1, Ordering::SeqCst);
                    tokio::time::sleep(Duration::from_millis(100)).await;
                    Ok(Some(b"value".to_vec()))
                }
            };
            barrier.wait().await;
            cache.get_or_load("key", ttl, loader).await
        }));
    }

    for handle in handles {
        assert_eq!(handle.await.unwrap().unwrap(), Some(b"value".to_vec()));
    }
    assert_eq!(calls.load(Ordering::SeqCst), 1);
}

#[tokio::test]
async fn negative_cache_avoids_repeated_loads_until_expiry() {
    let cache =
        ProtectedCache::new(Arc::new(MemoryCache::new())).negative_ttl(Duration::from_secs(1));
    let calls = Arc::new(AtomicUsize::new(0));
    let ttl = Duration::from_secs(60);

    assert_eq!(load_with(&cache, "missing", ttl, &calls, None).await.unwrap(), None);
    assert_eq!(load_with(&cache, "missing", ttl, &calls, None).await.unwrap(), None);
    assert_eq!(calls.load(Ordering::SeqCst), 1);

    tokio::time::sleep(Duration::from_millis(1100)).await;
    assert_eq!(load_with(&cache, "missing", ttl, &calls, None).await.unwrap(), None);
    assert_eq!(calls.load(Ordering::SeqCst), 2);
}

#[tokio::test]
async fn loader_error_is_not_cached_and_propagates_to_waiters() {
    let cache = Arc::new(ProtectedCache::new(Arc::new(MemoryCache::new())));
    let calls = Arc::new(AtomicUsize::new(0));
    let barrier = Arc::new(Barrier::new(4));
    let ttl = Duration::from_secs(60);

    let mut handles = Vec::new();
    for _ in 0..4 {
        let (cache, calls, barrier) =
            (Arc::clone(&cache), Arc::clone(&calls), Arc::clone(&barrier));
        handles.push(tokio::spawn(async move {
            let loader = || {
                let calls = Arc::clone(&calls);
                async move {
                    calls.fetch_add(1, Ordering::SeqCst);
                    tokio::time::sleep(Duration::from_millis(50)).await;
                    Err::<Option<Vec<u8>>, _>(CacheError::ConnectionError("db down".into()))
                }
            };
            barrier.wait().await;
            cache.get_or_load("key", ttl, loader).await
        }));
    }

    for handle in handles {
        assert!(matches!(handle.await.unwrap(), Err(CacheError::ConnectionError(_))));
    }
    assert_eq!(calls.load(Ordering::SeqCst), 1);

    // Loader error was not cached: the next call retries and succeeds.
    let result = load_with(&cache, "key", ttl, &calls, Some(b"ok")).await;
    assert_eq!(result.unwrap(), Some(b"ok".to_vec()));
    assert_eq!(calls.load(Ordering::SeqCst), 2);
}

#[tokio::test]
async fn ttl_jitter_stays_within_bounds_and_varies_both_ways() {
    let recorder = Arc::new(RecordingCache::new());
    let cache = ProtectedCache::new(recorder.clone());
    let calls = Arc::new(AtomicUsize::new(0));
    let ttl = Duration::from_secs(100);

    for i in 0..100 {
        let key = format!("jitter-{i}");
        assert!(load_with(&cache, &key, ttl, &calls, Some(b"x")).await.is_ok());
    }

    let ttls = recorder.ttls.lock().unwrap();
    assert_eq!(ttls.len(), 100);
    let (mut below, mut above) = (false, false);
    for (key, secs) in ttls.iter() {
        assert!(key.starts_with(VALUE_KEY_PREFIX) && key.contains("jitter-"));
        assert!((90..=110).contains(secs), "ttl {secs} outside ±10% of 100");
        below |= *secs < 100;
        above |= *secs > 100;
    }
    assert!(below && above, "jitter should produce values on both sides");
    assert_eq!(jittered_ttl(ttl, 0.0), 100);
    for _ in 0..50 {
        assert!(jittered_ttl(Duration::from_secs(1), 1.0) >= 1);
    }
}

#[test]
fn rejects_invalid_config() {
    let base = || ProtectedCache::new(Arc::new(MemoryCache::new()));
    assert!(std::panic::catch_unwind(|| base().negative_ttl(Duration::ZERO)).is_err());
    assert!(std::panic::catch_unwind(|| base().ttl_jitter(1.1)).is_err());
    assert!(std::panic::catch_unwind(|| base().ttl_jitter(f64::NAN)).is_err());
}

#[tokio::test]
async fn cancellation_wakes_waiters_and_next_caller_retries() {
    let cache = Arc::new(ProtectedCache::new(Arc::new(MemoryCache::new())));
    let started = Arc::new(Notify::new());

    let leader = tokio::spawn({
        let (cache, started) = (Arc::clone(&cache), Arc::clone(&started));
        async move {
            cache
                .get_or_load("slow", Duration::from_secs(60), || async move {
                    started.notify_one();
                    tokio::time::sleep(Duration::from_secs(60)).await;
                    Ok(Some(b"late".to_vec()))
                })
                .await
        }
    });
    started.notified().await;

    let waiter = tokio::spawn({
        let cache = Arc::clone(&cache);
        async move {
            cache
                .get_or_load("slow", Duration::from_secs(60), || async {
                    Ok(Some(b"retried".to_vec()))
                })
                .await
        }
    });
    // Let the waiter join the in-flight leader before cancelling it.
    tokio::time::sleep(Duration::from_millis(50)).await;
    leader.abort();
    assert!(leader.await.unwrap_err().is_cancelled());

    let result = tokio::time::timeout(Duration::from_secs(2), waiter).await.unwrap();
    assert_eq!(result.unwrap().unwrap(), Some(b"retried".to_vec()));

    let cached = cache
        .get_or_load("slow", Duration::from_secs(60), || async {
            unreachable!("loader must not run; value was cached by the retried waiter")
        })
        .await;
    assert_eq!(cached.unwrap(), Some(b"retried".to_vec()));
}

#[tokio::test]
async fn queued_waiter_retries_after_cancelled_flight() {
    let probe = Arc::new(ProbeCache {
        inner: MemoryCache::new(),
        gets: AtomicUsize::new(0),
        queued: Notify::new(),
    });
    let cache = Arc::new(ProtectedCache::new(probe.clone()));
    let flight = match cache.claim("key") {
        Slot::Leader(flight) => flight,
        Slot::Waiter(_) => panic!("expected fresh slot"),
    };
    let guard = LeaderGuard { cache: &cache, key: "key", flight, finished: false };

    let waiter = tokio::spawn({
        let cache = Arc::clone(&cache);
        async move {
            cache
                .get_or_load("key", Duration::from_secs(60), || async {
                    Ok(Some(b"retried".to_vec()))
                })
                .await
        }
    });
    // Once the second get fires, the waiter is about to await the in-flight slot.
    probe.queued.notified().await;
    tokio::task::yield_now().await;
    // Dropping the leader guard cancels the flight while the waiter is queued on it.
    drop(guard);

    let result = tokio::time::timeout(Duration::from_secs(2), waiter).await.unwrap();
    assert_eq!(result.unwrap().unwrap(), Some(b"retried".to_vec()));
}

#[tokio::test]
async fn invalidate_clears_positive_value_and_negative_marker() {
    let cache = ProtectedCache::new(Arc::new(MemoryCache::new()));
    let calls = Arc::new(AtomicUsize::new(0));
    let ttl = Duration::from_secs(60);

    assert_eq!(
        load_with(&cache, "pos", ttl, &calls, Some(b"v")).await.unwrap(),
        Some(b"v".to_vec())
    );
    cache.invalidate("pos").await.unwrap();
    assert_eq!(
        load_with(&cache, "pos", ttl, &calls, Some(b"v2")).await.unwrap(),
        Some(b"v2".to_vec())
    );
    assert_eq!(calls.load(Ordering::SeqCst), 2);

    assert_eq!(load_with(&cache, "neg", ttl, &calls, None).await.unwrap(), None);
    assert_eq!(load_with(&cache, "neg", ttl, &calls, None).await.unwrap(), None);
    assert_eq!(calls.load(Ordering::SeqCst), 3);
    cache.invalidate("neg").await.unwrap();
    assert_eq!(load_with(&cache, "neg", ttl, &calls, None).await.unwrap(), None);
    assert_eq!(calls.load(Ordering::SeqCst), 4);

    // NotFound is ignored: invalidating an empty key succeeds.
    cache.invalidate("never-set").await.unwrap();
}

#[tokio::test]
async fn cache_backend_get_error_falls_back_to_loader() {
    let recorder = Arc::new(RecordingCache::new());
    recorder.fail_get.store(true, Ordering::SeqCst);
    let cache = ProtectedCache::new(recorder.clone());
    let calls = Arc::new(AtomicUsize::new(0));
    let result = load_with(&cache, "key", Duration::from_secs(60), &calls, Some(b"loaded")).await;
    assert_eq!(result.unwrap(), Some(b"loaded".to_vec()));
    assert_eq!(calls.load(Ordering::SeqCst), 1);
}

#[tokio::test]
async fn invalidate_during_load_prevents_stale_store() {
    let cache = Arc::new(ProtectedCache::new(Arc::new(MemoryCache::new())));
    let started = Arc::new(Notify::new());
    let release = Arc::new(Notify::new());
    let calls = Arc::new(AtomicUsize::new(0));
    let ttl = Duration::from_secs(60);

    let leader = tokio::spawn({
        let (cache, started, release, calls) =
            (Arc::clone(&cache), Arc::clone(&started), Arc::clone(&release), Arc::clone(&calls));
        async move {
            cache
                .get_or_load("key", ttl, || async move {
                    calls.fetch_add(1, Ordering::SeqCst);
                    started.notify_one();
                    release.notified().await;
                    Ok(Some(b"stale".to_vec()))
                })
                .await
        }
    });
    started.notified().await;
    cache.invalidate("key").await.unwrap();
    release.notify_one();

    assert_eq!(leader.await.unwrap().unwrap(), Some(b"stale".to_vec()));
    assert_eq!(calls.load(Ordering::SeqCst), 1);

    // Stale value was not stored: the next call reloads fresh.
    assert_eq!(
        load_with(&cache, "key", ttl, &calls, Some(b"fresh")).await.unwrap(),
        Some(b"fresh".to_vec())
    );
    assert_eq!(calls.load(Ordering::SeqCst), 2);

    // The fresh value is cached and served without the loader.
    let cached = cache
        .get_or_load("key", ttl, || async { unreachable!("fresh value must be cached") })
        .await;
    assert_eq!(cached.unwrap(), Some(b"fresh".to_vec()));
}

#[tokio::test]
async fn invalidate_during_load_skips_negative_marker() {
    let cache = Arc::new(ProtectedCache::new(Arc::new(MemoryCache::new())));
    let started = Arc::new(Notify::new());
    let release = Arc::new(Notify::new());
    let calls = Arc::new(AtomicUsize::new(0));
    let ttl = Duration::from_secs(60);

    let leader = tokio::spawn({
        let (cache, started, release, calls) =
            (Arc::clone(&cache), Arc::clone(&started), Arc::clone(&release), Arc::clone(&calls));
        async move {
            cache
                .get_or_load("missing", ttl, || async move {
                    calls.fetch_add(1, Ordering::SeqCst);
                    started.notify_one();
                    release.notified().await;
                    Ok(None)
                })
                .await
        }
    });
    started.notified().await;
    cache.invalidate("missing").await.unwrap();
    release.notify_one();

    assert_eq!(leader.await.unwrap().unwrap(), None);
    assert_eq!(calls.load(Ordering::SeqCst), 1);

    // No stale negative marker: the next call must hit the loader again.
    assert_eq!(load_with(&cache, "missing", ttl, &calls, None).await.unwrap(), None);
    assert_eq!(calls.load(Ordering::SeqCst), 2);
}

#[tokio::test]
async fn namespaced_keys_do_not_collide_with_marker_like_user_keys() {
    let cache = ProtectedCache::new(Arc::new(MemoryCache::new()));
    let calls = Arc::new(AtomicUsize::new(0));
    let ttl = Duration::from_secs(60);
    let tricky = "foo:__bee_neg__";

    // A marker-like user key behaves as a normal cached value.
    assert_eq!(
        load_with(&cache, tricky, ttl, &calls, Some(b"legit")).await.unwrap(),
        Some(b"legit".to_vec())
    );
    assert_eq!(
        load_with(&cache, tricky, ttl, &calls, Some(b"other")).await.unwrap(),
        Some(b"legit".to_vec())
    );
    assert_eq!(calls.load(Ordering::SeqCst), 1);

    // Negative marker for "foo" neither shadows nor is cleared by the tricky key.
    assert_eq!(load_with(&cache, "foo", ttl, &calls, None).await.unwrap(), None);
    assert_eq!(calls.load(Ordering::SeqCst), 2);
    assert_eq!(
        load_with(&cache, tricky, ttl, &calls, Some(b"other")).await.unwrap(),
        Some(b"legit".to_vec())
    );
    assert_eq!(calls.load(Ordering::SeqCst), 2);

    // Invalidating "foo" leaves the tricky key cached; invalidating it clears it.
    cache.invalidate("foo").await.unwrap();
    assert_eq!(
        load_with(&cache, tricky, ttl, &calls, Some(b"other")).await.unwrap(),
        Some(b"legit".to_vec())
    );
    assert_eq!(calls.load(Ordering::SeqCst), 2);
    cache.invalidate(tricky).await.unwrap();
    assert_eq!(
        load_with(&cache, tricky, ttl, &calls, Some(b"other")).await.unwrap(),
        Some(b"other".to_vec())
    );
    assert_eq!(calls.load(Ordering::SeqCst), 3);
}
