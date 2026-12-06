//! Finding embroidery machines on the local network, and sending one a file.
//!
//! A machine is a printer as far as this crate is concerned: it answers on 9100
//! (raw) or 515 (LPR), so a design leaves the same way a document does. The
//! desktop app calls this crate directly. The web build reaches it through
//! [`serve`], a bridge on the loopback address, because a page served from
//! somewhere else cannot open a socket into the reader's own network.

pub mod bridge;
pub mod discover;
pub mod emb;
pub mod files;
pub mod transfer;

pub use bridge::{serve, BridgeOptions};
pub use discover::{local_networks, parse_ports, scan, Device, Lan, Target};
pub use emb::Design;
pub use files::{FtpTarget, MachineFile};
pub use transfer::{protocol_for, send, Protocol};

/// The version the bridge reports, so a page can tell which build answers.
pub const VERSION: &str = env!("CARGO_PKG_VERSION");
