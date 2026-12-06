//! Which networks this computer is on, and which machines answer on them.
//!
//! A sweep connects to every address of every local /24 on the few ports a
//! machine listens on. An address that accepts the connection is a machine (or,
//! on 21 and 3000, something else that will be shown and can be ignored); a
//! closed port or a silent address is not. The whole sweep runs in about the
//! time of one connect timeout because the addresses are shared out over a
//! fixed pool of threads.

use std::collections::VecDeque;
use std::io::Read;
use std::net::{IpAddr, Ipv4Addr, SocketAddr, TcpStream};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

/// How many connections are open at once. A /24 on two ports is 508 addresses;
/// two sweeps of that size should not open a thousand sockets on a small router.
const MAX_WORKERS: usize = 256;

/// How long an open port is given to volunteer a greeting. A machine that says
/// nothing is still a machine; this only keeps one silent port from holding the
/// worker that found it.
const BANNER_TIMEOUT: Duration = Duration::from_millis(120);

/// Interface names that are not the network the machine is on: virtual machines,
/// containers and tunnels all answer on addresses of their own.
const VIRTUAL: [&str; 11] = ["virtual", "vethernet", "vbox", "vmware", "hyper-v", "docker", "wsl", "tap", "tun", "loopback", "tailscale"];

/// A port that answered, and what it said first if it said anything.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Device {
    pub ip: Ipv4Addr,
    pub port: u16,
    pub banner: Option<String>,
}

/// One network to search: addresses `base.1` to `base.254` on these ports.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Target {
    pub base: [u8; 3],
    pub lasts: Vec<u8>,
    pub ports: Vec<u16>,
}

/// A network this computer has an address on.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Lan {
    pub base: [u8; 3],
    pub lasts: Vec<u8>,
    pub name: String,
}

impl Lan {
    /// `192.168.2.1-254`, for a log line or the bridge's answer.
    pub fn range(&self) -> String {
        let last = self.lasts.last().copied().unwrap_or(254);
        format!("{}.{}.{}.{}-{last}", self.base[0], self.base[1], self.base[2], self.lasts.first().copied().unwrap_or(1))
    }
}

/// Every /24 this computer has an address on, one entry per network even when
/// an adapter has two addresses in it.
pub fn local_networks() -> Vec<Lan> {
    let mut out: Vec<Lan> = Vec::new();
    let Ok(addresses) = if_addrs::get_if_addrs() else {
        return out;
    };
    for interface in addresses {
        if interface.is_loopback() {
            continue;
        }
        let IpAddr::V4(ip) = interface.ip() else {
            continue;
        };
        if ip.is_link_local() || ip.is_unspecified() {
            continue;
        }
        let name = interface.name.to_ascii_lowercase();
        if VIRTUAL.iter().any(|skip| name.contains(skip)) {
            continue;
        }
        let o = ip.octets();
        let base = [o[0], o[1], o[2]];
        if out.iter().any(|lan| lan.base == base) {
            continue;
        }
        out.push(Lan { base, lasts: (1..=254).collect(), name: interface.name.clone() });
    }
    out
}

/// The ports to try, from a list like `"9100, 515"`.
///
/// A list that holds nothing usable falls back to the two ports a machine
/// listens on, so an empty field in the interface searches rather than doing
/// nothing.
pub fn parse_ports(text: &str) -> Vec<u16> {
    let mut out: Vec<u16> = Vec::new();
    for part in text.split([',', ';', ' ', '\t', '\n']) {
        let part = part.trim();
        if part.is_empty() {
            continue;
        }
        let Ok(port) = part.parse::<u16>() else {
            continue;
        };
        if port == 0 || out.contains(&port) {
            continue;
        }
        out.push(port);
    }
    if out.is_empty() {
        return vec![9100, 515];
    }
    out
}

/// Every machine that answers, sorted by address and port, with duplicates
/// removed (two networks can reach the same machine).
pub fn scan(targets: &[Target], timeout: Duration) -> Vec<Device> {
    let mut addresses: Vec<SocketAddr> = Vec::new();
    for target in targets {
        for &last in &target.lasts {
            let ip = Ipv4Addr::new(target.base[0], target.base[1], target.base[2], last);
            for &port in &target.ports {
                addresses.push(SocketAddr::from((ip, port)));
            }
        }
    }
    addresses.sort_by_key(|a| match a.ip() {
        IpAddr::V4(v4) => (u32::from(v4), a.port()),
        IpAddr::V6(_) => (0, 0),
    });
    addresses.dedup();
    if addresses.is_empty() {
        return Vec::new();
    }

    let queue = Arc::new(Mutex::new(VecDeque::from(addresses)));
    let found: Arc<Mutex<Vec<Device>>> = Arc::new(Mutex::new(Vec::new()));
    let workers = queue.lock().map(|q| q.len()).unwrap_or(1).min(MAX_WORKERS);

    let mut handles = Vec::with_capacity(workers);
    for _ in 0..workers {
        let queue = Arc::clone(&queue);
        let found = Arc::clone(&found);
        handles.push(thread::spawn(move || loop {
            let next = queue.lock().ok().and_then(|mut q| q.pop_front());
            let Some(address) = next else {
                return;
            };
            if let Some(device) = probe(address, timeout) {
                if let Ok(mut list) = found.lock() {
                    list.push(device);
                }
            }
        }));
    }
    for handle in handles {
        let _ = handle.join();
    }

    let mut devices = found.lock().map(|list| list.clone()).unwrap_or_default();
    devices.sort_by_key(|d| (u32::from(d.ip), d.port));
    devices.dedup_by(|a, b| a.ip == b.ip && a.port == b.port);
    devices
}

/// Connect to one address and keep it when it answers.
fn probe(address: SocketAddr, timeout: Duration) -> Option<Device> {
    let mut stream = TcpStream::connect_timeout(&address, timeout).ok()?;
    let IpAddr::V4(ip) = address.ip() else {
        return None;
    };
    Some(Device { ip, port: address.port(), banner: greeting(&mut stream) })
}

/// What a machine says the moment it is connected to, if it says anything.
fn greeting(stream: &mut TcpStream) -> Option<String> {
    stream.set_read_timeout(Some(BANNER_TIMEOUT)).ok()?;
    let mut buf = [0u8; 64];
    let read = stream.read(&mut buf).ok()?;
    if read == 0 {
        return None;
    }
    let text: String = String::from_utf8_lossy(&buf[..read]).chars().filter(|c| !c.is_control()).collect();
    let text = text.trim().to_string();
    if text.is_empty() {
        None
    } else {
        Some(text)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ports_come_back_in_order_without_duplicates() {
        assert_eq!(parse_ports("9100, 515"), vec![9100, 515]);
        assert_eq!(parse_ports("9100;515 3000"), vec![9100, 515, 3000]);
        assert_eq!(parse_ports("515,515,9100"), vec![515, 9100]);
    }

    #[test]
    fn unusable_port_lists_fall_back_to_the_machine_ports() {
        assert_eq!(parse_ports(""), vec![9100, 515]);
        assert_eq!(parse_ports("0, 70000, abc"), vec![9100, 515]);
    }

    #[test]
    fn a_network_names_its_whole_range() {
        let lan = Lan { base: [192, 168, 2], lasts: (1..=254).collect(), name: "Wi-Fi".into() };
        assert_eq!(lan.range(), "192.168.2.1-254");
    }

    #[test]
    fn nothing_to_search_finds_nothing() {
        assert!(scan(&[], Duration::from_millis(5)).is_empty());
    }
}
