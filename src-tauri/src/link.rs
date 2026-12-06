//! Finding an embroidery machine on this computer's network, sending it a
//! design, and reading the designs it keeps.
//!
//! The web build reaches the same functions through the `yes-link` bridge; the
//! desktop app calls them in process, because a desktop app can open a socket
//! to the workshop's network itself.

use std::net::Ipv4Addr;
use std::time::Duration;

use serde::Serialize;
use yes_link::files::{self, FtpTarget};
use yes_link::{parse_ports, protocol_for, scan, send, Protocol, Target};

/// What the editor shows for one answering port: the address, the port, and
/// whatever the machine said when it was connected to.
#[derive(Serialize)]
pub struct DeviceDto {
    pub ip: String,
    pub port: u16,
    pub banner: Option<String>,
}

/// Every machine that answers on this computer's networks.
#[tauri::command]
pub fn machine_scan(ports: Option<String>, timeout_ms: Option<u32>) -> Result<Vec<DeviceDto>, String> {
    let ports = parse_ports(ports.as_deref().unwrap_or_default());
    let networks = yes_link::local_networks();
    if networks.is_empty() {
        return Err("This computer is not on a network.".into());
    }
    let targets: Vec<Target> = networks.into_iter().map(|lan| Target { base: lan.base, lasts: lan.lasts, ports: ports.clone() }).collect();
    let timeout = Duration::from_millis(u64::from(timeout_ms.unwrap_or(250).clamp(50, 2000)));
    Ok(scan(&targets, timeout).into_iter().map(|device| DeviceDto { ip: device.ip.to_string(), port: device.port, banner: device.banner }).collect())
}

/// One design the machine keeps: what it is called, how big it is, and whether
/// it is a folder.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileDto {
    pub name: String,
    pub size: u64,
    pub modified: Option<String>,
    pub is_dir: bool,
}

/// Where the machine's file service is: port 0 is FTP's own, no name is an
/// anonymous login, and no folder is the machine's root.
fn file_target(ip: &str, port: Option<u16>, path: Option<String>, user: Option<String>, password: Option<String>) -> Result<FtpTarget, String> {
    let ip: Ipv4Addr = ip.trim().parse().map_err(|_| format!("{ip} is not an address like 192.168.2.46"))?;
    let mut target = FtpTarget::anonymous(ip, port.unwrap_or(0));
    if let Some(path) = path.map(|p| p.trim().to_string()).filter(|p| !p.is_empty()) {
        target.path = path;
    }
    if let Some(user) = user.map(|u| u.trim().to_string()).filter(|u| !u.is_empty()) {
        target.user = user;
    }
    if let Some(password) = password.filter(|p| !p.is_empty()) {
        target.password = password;
    }
    Ok(target)
}

/// The designs the machine keeps in its folder.
#[tauri::command]
pub fn machine_files(ip: String, port: Option<u16>, path: Option<String>, user: Option<String>, password: Option<String>) -> Result<Vec<FileDto>, String> {
    let target = file_target(&ip, port, path, user, password)?;
    let files = files::list(&target)?;
    Ok(files.into_iter().map(|file| FileDto { name: file.name, size: file.size, modified: file.modified, is_dir: file.is_dir }).collect())
}

/// One design as the machine keeps it. The bytes go back as they are, not as a
/// JSON list of numbers, so a half-megabyte design stays small on the way.
#[tauri::command]
pub fn machine_file_read(
    ip: String,
    port: Option<u16>,
    path: Option<String>,
    name: String,
    user: Option<String>,
    password: Option<String>,
) -> Result<tauri::ipc::Response, String> {
    let target = file_target(&ip, port, path, user, password)?;
    files::read(&target, &name).map(tauri::ipc::Response::new)
}

/// Remove one design from the machine.
#[tauri::command]
pub fn machine_file_delete(
    ip: String,
    port: Option<u16>,
    path: Option<String>,
    name: String,
    user: Option<String>,
    password: Option<String>,
) -> Result<(), String> {
    let target = file_target(&ip, port, path, user, password)?;
    files::remove(&target, &name)
}

/// One design the machine stores: its name, its slot and its size.
#[derive(Serialize)]
pub struct EmbDesignDto {
    pub name: String,
    pub index: u8,
    pub size: u32,
}

/// What the machine did with an uploaded design: the name it went on under
/// (renamed when that name was taken), and how many blocks it took.
#[derive(Serialize)]
pub struct EmbSentDto {
    pub name: String,
    pub blocks: usize,
    pub renamed: bool,
}

/// The designs the machine lists over its own protocol (port 222). This is all
/// that protocol can do besides accepting a new design: a machine cannot be
/// asked for a design back, or to delete one.
#[tauri::command]
pub fn machine_emb_list(ip: String) -> Result<Vec<EmbDesignDto>, String> {
    let ip: Ipv4Addr = ip.trim().parse().map_err(|_| format!("{ip} is not an address like 192.168.2.43"))?;
    Ok(yes_link::emb::list(ip)?.into_iter().map(|design| EmbDesignDto { name: design.name, index: design.index, size: design.size }).collect())
}

/// Put one design on the machine, under a free name when the machine already
/// has that one.
#[tauri::command]
pub fn machine_emb_send(ip: String, name: String, bytes: Vec<u8>) -> Result<EmbSentDto, String> {
    let ip: Ipv4Addr = ip.trim().parse().map_err(|_| format!("{ip} is not an address like 192.168.2.43"))?;
    let sent = yes_link::emb::send_unique(ip, &name, &bytes)?;
    Ok(EmbSentDto { name: sent.name, blocks: sent.blocks, renamed: sent.renamed })
}

/// Send one design to one machine, and report the bytes that went.
#[tauri::command]
pub fn machine_send(ip: String, port: u16, protocol: String, name: String, bytes: Vec<u8>) -> Result<usize, String> {
    let ip: Ipv4Addr = ip.trim().parse().map_err(|_| format!("{ip} is not an address like 192.168.2.46"))?;
    let protocol = match protocol.trim().to_ascii_lowercase().as_str() {
        "raw" => Protocol::Raw,
        "lpr" => Protocol::Lpr,
        "" => protocol_for(port),
        other => return Err(format!("{other} is not raw or lpr")),
    };
    send(ip, port, protocol, &name, &bytes)
}
