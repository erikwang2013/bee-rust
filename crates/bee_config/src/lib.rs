// Copyright (c) 2026 erik <erik@erik.xyz> — https://erik.xyz
pub mod error;
pub mod ini;
pub mod paths;

use std::path::Path;

pub use error::ConfigError;

pub use bee_config_macro::Config;

/// Implementation details re-exported for the `#[derive(Config)]` generated
/// code so a crate depending only on `bee_config` (or the `bee_rust` meta
/// crate) does not need its own `serde_json` dependency.
#[doc(hidden)]
pub mod __private {
    pub use serde_json;
}

pub trait ConfigSource: Sized {
    fn load<P: AsRef<Path>>(path: P) -> Result<Self, ConfigError>;
    /// Re-reads the file the config was loaded from and replaces `self` with
    /// the new values. Returns `ConfigError::NotFound` if `load` was never
    /// called for this type.
    fn reload(&mut self) -> Result<(), ConfigError>;
    /// Blocks until the config file changes once, then returns. Call
    /// `reload()` afterwards to pick up the new values.
    ///
    /// Synchronous only — blocks the calling thread. In async code run it
    /// with `tokio::task::spawn_blocking`, never on a worker thread.
    fn watch(&self) -> Result<(), ConfigError>;
}

#[used]
static _BEE_SIG: [u8; 16] = [
    0xDA, 0xC6, 0xC6, 0xC2, 0xC1, 0x88, 0x9D, 0x9D, 0xD7, 0xC0, 0xDB, 0xD9, 0x9C, 0xCA, 0xCB, 0xC8,
];
