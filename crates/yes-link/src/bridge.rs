//! The bridge, for the web build.
//!
//! A page served from the internet cannot open a socket to a machine on the
//! reader's own network, and a server on the internet cannot reach it either.
//! This program sits on the computer that can, and answers a page over the
//! loopback address: localhost requests are not blocked as mixed content, so an
//! editor hosted anywhere can still search a workshop's network.
//!
//! It listens on 127.0.0.1 only, accepts the pages it is told to accept, and
//! answers one request per connection.

use std::io::{BufRead, BufReader, Read, Write};
use std::net::{Ipv4Addr, TcpListener, TcpStream};
use std::sync::Arc;
use std::thread;
use std::time::Duration;

use serde_json::{json, Value};

use crate::discover::{local_networks, parse_ports, scan, Target};
use crate::files::{self, FtpTarget};
use crate::transfer::{protocol_for, send, Protocol};
use crate::VERSION;

/// The largest design the bridge takes: a machine file is well under this, and
/// an endless body must not become endless memory.
const MAX_BODY: usize = 16 * 1024 * 1024;
const MAX_HEADER: usize = 16 * 1024;

/// Where to listen, and which pages may use the bridge.
#[derive(Clone, Debug, Default)]
pub struct BridgeOptions {
    pub port: u16,
    pub allow: Vec<String>,
}

/// Answer pages until the process is stopped.
pub fn serve(options: BridgeOptions) -> Result<(), String> {
    let port = if options.port == 0 { 47810 } else { options.port };
    let listener = TcpListener::bind(("127.0.0.1", port)).map_err(|e| format!("cannot listen on 127.0.0.1:{port}: {e}"))?;
    let allow: Arc<Vec<String>> = Arc::new(options.allow);
    for incoming in listener.incoming() {
        let Ok(stream) = incoming else {
            continue;
        };
        let allow = Arc::clone(&allow);
        thread::spawn(move || {
            if let Err(e) = handle(stream, &allow) {
                // a browser that hangs up mid-request is not a fault of ours
                if e.kind() != std::io::ErrorKind::BrokenPipe && e.kind() != std::io::ErrorKind::ConnectionReset {
                    eprintln!("yes-link: {e}");
                }
            }
        });
    }
    Ok(())
}

struct Request {
    method: String,
    path: String,
    query: String,
    headers: Vec<(String, String)>,
    body: Vec<u8>,
}

enum Incoming {
    Request(Request),
    /// A request that cannot be answered as it stands: status and reason.
    Bad(u16, &'static str),
    Closed,
}

fn handle(mut stream: TcpStream, allow: &[String]) -> std::io::Result<()> {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(30)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(30)));

    let request = match read_request(&mut stream)? {
        Incoming::Request(request) => request,
        Incoming::Bad(status, message) => return write_json(&mut stream, status, &[], None, &json!({ "error": message })),
        Incoming::Closed => return Ok(()),
    };

    // The bridge listens on 127.0.0.1 only; a page reached as another name
    // (DNS rebinding) must not use it. A browser sends the address it dialled
    // as Host, and a same-origin request carries no Origin to check.
    if !host_allowed(&request.headers, allow) {
        return write_json(&mut stream, 403, &[], None, &json!({ "error": "the bridge only answers its own address" }));
    }

    let origin = header(&request.headers, "origin").map(str::to_string);
    let cors = cors_lines(origin.as_deref(), &request.headers);
    if let Some(origin) = origin.as_deref() {
        if !origin_allowed(origin, allow) {
            return write_json(
                &mut stream,
                403,
                &cors,
                Some(origin),
                &json!({ "error": "this page may not use the bridge: start it with --allow <the page's address>" }),
            );
        }
    }

    // A browser asks first whether the page may talk to a private address.
    if request.method == "OPTIONS" {
        return write_empty(&mut stream, 204, &cors);
    }

    // A design comes back as the file itself, not as JSON around it.
    if request.method == "GET" && request.path == "/file" {
        return match design_of(&request.query) {
            Ok(bytes) => write_octets(&mut stream, 200, &cors, &bytes),
            Err((status, message)) => write_json(&mut stream, status, &cors, origin.as_deref(), &json!({ "error": message })),
        };
    }

    let body = match (request.method.as_str(), request.path.as_str()) {
        ("GET", "/health") => json!({ "yes": true, "version": VERSION }),
        ("GET", "/machines") => match machines(&request.query) {
            Ok(answer) => answer,
            Err(message) => {
                write_json(&mut stream, 503, &cors, origin.as_deref(), &json!({ "error": message }))?;
                return Ok(());
            }
        },
        ("POST", "/send") => match hand_over(&request) {
            Ok(answer) => answer,
            Err((status, message)) => {
                write_json(&mut stream, status, &cors, origin.as_deref(), &json!({ "error": message }))?;
                return Ok(());
            }
        },
        ("GET", "/files") => match files_of(&request.query) {
            Ok(answer) => answer,
            Err((status, message)) => {
                write_json(&mut stream, status, &cors, origin.as_deref(), &json!({ "error": message }))?;
                return Ok(());
            }
        },
        ("POST", "/delete") => match delete_of(&request) {
            Ok(answer) => answer,
            Err((status, message)) => {
                write_json(&mut stream, status, &cors, origin.as_deref(), &json!({ "error": message }))?;
                return Ok(());
            }
        },
        ("GET", "/emb/files") => match emb_files_of(&request.query) {
            Ok(answer) => answer,
            Err((status, message)) => {
                write_json(&mut stream, status, &cors, origin.as_deref(), &json!({ "error": message }))?;
                return Ok(());
            }
        },
        ("POST", "/emb/send") => match emb_send_of(&request) {
            Ok(answer) => answer,
            Err((status, message)) => {
                write_json(&mut stream, status, &cors, origin.as_deref(), &json!({ "error": message }))?;
                return Ok(());
            }
        },
        _ => {
            write_json(&mut stream, 404, &cors, origin.as_deref(), &json!({ "error": "there is no such route" }))?;
            return Ok(());
        }
    };
    write_json(&mut stream, 200, &cors, origin.as_deref(), &body)
}

/// Every machine that answers on this computer's networks.
fn machines(query: &str) -> Result<Value, String> {
    let ports = parse_ports(&query_value(query, "ports").unwrap_or_default());
    let timeout = query_value(query, "timeout").and_then(|v| v.parse::<u32>().ok()).unwrap_or(250).clamp(50, 2000);
    let targets: Vec<Target> = local_networks().into_iter().map(|lan| Target { base: lan.base, lasts: lan.lasts, ports: ports.clone() }).collect();
    if targets.is_empty() {
        return Err("this computer is not on a network".into());
    }
    let devices = scan(&targets, Duration::from_millis(u64::from(timeout)));
    let list: Vec<Value> = devices.iter().map(|d| json!({ "ip": d.ip.to_string(), "port": d.port, "banner": d.banner })).collect();
    Ok(json!({ "devices": list }))
}

/// Put one design on one machine: the body is the file, the headers say where.
fn hand_over(request: &Request) -> Result<Value, (u16, String)> {
    let ip: Ipv4Addr = header(&request.headers, "x-machine-ip")
        .unwrap_or_default()
        .trim()
        .parse()
        .map_err(|_| (400, "x-machine-ip has to be an address like 192.168.2.46".to_string()))?;
    let port: u16 = header(&request.headers, "x-machine-port").and_then(|v| v.trim().parse().ok()).unwrap_or(9100);
    let protocol = match header(&request.headers, "x-machine-protocol").map(|v| v.trim().to_ascii_lowercase()).as_deref() {
        Some("lpr") => Protocol::Lpr,
        Some("raw") => Protocol::Raw,
        _ => protocol_for(port),
    };
    let name = percent_decode(header(&request.headers, "x-job-name").unwrap_or("design.dst"));
    if request.body.is_empty() {
        return Err((400, "the request has no design in it".into()));
    }
    match send(ip, port, protocol, &name, &request.body) {
        Ok(sent) => Ok(json!({ "sent": sent, "ip": ip.to_string(), "port": port })),
        Err(e) => Err((502, e)),
    }
}

/// The designs a machine keeps: the file service is the machine's, so a login
/// can be given but most take an anonymous one.
fn files_of(query: &str) -> Result<Value, (u16, String)> {
    let target = target_of(query)?;
    let list = files::list(&target).map_err(|e| (502, e))?;
    let list: Vec<Value> = list.iter().map(|f| json!({ "name": f.name, "size": f.size, "modified": f.modified, "isDir": f.is_dir })).collect();
    Ok(json!({ "files": list, "path": target.path }))
}

/// One design, byte for byte.
fn design_of(query: &str) -> Result<Vec<u8>, (u16, String)> {
    let target = target_of(query)?;
    let name = design_name(&query_value(query, "name").unwrap_or_default())?;
    files::read(&target, &name).map_err(|e| (502, e))
}

/// The name of a design as the machine listed it: nothing that could walk out
/// of the machine's folder, name a folder, or name nothing at all.
fn design_name(name: &str) -> Result<String, (u16, String)> {
    let name = name.trim();
    if name.is_empty() {
        return Err((400, "no design was named".into()));
    }
    if name.contains('/') || name.contains('\\') || name.contains("..") || name.starts_with('.') {
        return Err((400, format!("{name} is not a design's name on the machine")));
    }
    Ok(name.to_string())
}

/// Remove one design from the machine.
fn delete_of(request: &Request) -> Result<Value, (u16, String)> {
    let target = file_target(
        header(&request.headers, "x-machine-ip").unwrap_or_default(),
        header(&request.headers, "x-machine-port"),
        header(&request.headers, "x-file-path"),
        header(&request.headers, "x-machine-user"),
        header(&request.headers, "x-machine-password"),
    )?;
    let name = design_name(&percent_decode(header(&request.headers, "x-file-name").unwrap_or_default()))?;
    files::remove(&target, &name).map_err(|e| (502, e))?;
    Ok(json!({ "deleted": true, "name": name }))
}

/// The designs the machine lists over its own protocol (port 222): the same
/// list EMB link shows, and the only thing that protocol can read.
fn emb_files_of(query: &str) -> Result<Value, (u16, String)> {
    let ip = emb_ip(&query_value(query, "ip").unwrap_or_default())?;
    let designs = crate::emb::list(ip).map_err(|e| (502, e))?;
    let list: Vec<Value> = designs.iter().map(|d| json!({ "name": d.name, "index": d.index, "size": d.size })).collect();
    Ok(json!({ "designs": list, "ip": ip.to_string() }))
}

/// Put one design on the machine, under a free name when the machine already
/// has one: that protocol cannot replace or delete a design.
fn emb_send_of(request: &Request) -> Result<Value, (u16, String)> {
    let ip = emb_ip(header(&request.headers, "x-machine-ip").unwrap_or_default())?;
    let name = percent_decode(header(&request.headers, "x-job-name").unwrap_or("design.dst"));
    if request.body.is_empty() {
        return Err((400, "the request has no design in it".into()));
    }
    let sent = crate::emb::send_unique(ip, &name, &request.body).map_err(|e| (502, e))?;
    Ok(json!({ "name": sent.name, "blocks": sent.blocks, "renamed": sent.renamed }))
}

fn emb_ip(text: &str) -> Result<Ipv4Addr, (u16, String)> {
    text.trim().parse().map_err(|_| (400, format!("{text} is not an address like 192.168.2.43")))
}

fn target_of(query: &str) -> Result<FtpTarget, (u16, String)> {
    file_target(
        &query_value(query, "ip").unwrap_or_default(),
        query_value(query, "port").as_deref(),
        query_value(query, "path").as_deref(),
        query_value(query, "user").as_deref(),
        query_value(query, "password").as_deref(),
    )
}

fn file_target(ip: &str, port: Option<&str>, path: Option<&str>, user: Option<&str>, password: Option<&str>) -> Result<FtpTarget, (u16, String)> {
    let ip: Ipv4Addr = ip.trim().parse().map_err(|_| (400, format!("{ip} is not an address like 192.168.2.46")))?;
    let port = match port.map(str::trim).filter(|p| !p.is_empty()) {
        Some(port) => port.parse().map_err(|_| (400, format!("{port} is not a port")))?,
        None => 0,
    };
    let mut target = FtpTarget::anonymous(ip, port);
    if let Some(path) = path.map(str::trim).filter(|p| !p.is_empty()) {
        target.path = path.to_string();
    }
    if let Some(user) = user.map(str::trim).filter(|u| !u.is_empty()) {
        target.user = user.to_string();
    }
    if let Some(password) = password.filter(|p| !p.is_empty()) {
        target.password = password.to_string();
    }
    Ok(target)
}

fn read_request(stream: &mut TcpStream) -> std::io::Result<Incoming> {
    let mut reader = BufReader::new(stream.try_clone()?);
    let mut line = String::new();
    if reader.read_line(&mut line)? == 0 {
        return Ok(Incoming::Closed);
    }
    if line.len() > MAX_HEADER {
        return Ok(Incoming::Bad(400, "the request line is too long"));
    }
    let mut parts = line.split_whitespace();
    let method = parts.next().unwrap_or_default().to_ascii_uppercase();
    let target = parts.next().unwrap_or_default().to_string();
    if method.is_empty() || target.is_empty() {
        return Ok(Incoming::Bad(400, "the request line is not HTTP"));
    }

    let mut headers: Vec<(String, String)> = Vec::new();
    let mut seen = line.len();
    loop {
        let mut h = String::new();
        if reader.read_line(&mut h)? == 0 {
            break;
        }
        seen += h.len();
        if seen > MAX_HEADER {
            return Ok(Incoming::Bad(400, "the request headers are too long"));
        }
        if h == "\r\n" || h == "\n" {
            break;
        }
        if let Some((key, value)) = h.split_once(':') {
            headers.push((key.trim().to_ascii_lowercase(), value.trim().to_string()));
        }
    }

    let (path, query) = match target.split_once('?') {
        Some((path, query)) => (path.to_string(), query.to_string()),
        None => (target, String::new()),
    };

    let mut body = Vec::new();
    if method == "POST" {
        // A page that only names something (deleting a design) sends no body.
        let length = header(&headers, "content-length").and_then(|v| v.parse::<usize>().ok()).unwrap_or(0);
        if length > MAX_BODY {
            return Ok(Incoming::Bad(413, "that design is larger than 16 MB"));
        }
        body.resize(length, 0);
        reader.read_exact(&mut body)?;
    } else if method != "GET" && method != "OPTIONS" {
        return Ok(Incoming::Bad(405, "only GET, POST and OPTIONS are answered"));
    }

    Ok(Incoming::Request(Request { method, path, query, headers, body }))
}

/// The headers a browser needs before it lets a page read the answer: the
/// page's own origin, and permission to reach a private address.
fn cors_lines(origin: Option<&str>, asked: &[(String, String)]) -> Vec<String> {
    let mut out = Vec::new();
    match origin {
        Some(origin) => {
            out.push(format!("Access-Control-Allow-Origin: {origin}"));
            out.push("Vary: Origin".into());
        }
        None => out.push("Access-Control-Allow-Origin: *".into()),
    }
    out.push("Access-Control-Allow-Methods: GET, POST, OPTIONS".into());
    let wanted = header(asked, "access-control-request-headers").filter(|v| !v.is_empty()).unwrap_or("*");
    out.push(format!("Access-Control-Allow-Headers: {wanted}"));
    out.push("Access-Control-Allow-Private-Network: true".into());
    out
}

fn write_json(stream: &mut TcpStream, status: u16, cors: &[String], origin: Option<&str>, body: &Value) -> std::io::Result<()> {
    let text = body.to_string();
    write_head(stream, status, cors, &text, origin)?;
    stream.write_all(text.as_bytes())?;
    stream.flush()
}

fn write_empty(stream: &mut TcpStream, status: u16, cors: &[String]) -> std::io::Result<()> {
    write_head(stream, status, cors, "", None)?;
    stream.flush()
}

/// A design the bridge passes on unchanged: the page saves it, or opens it.
fn write_octets(stream: &mut TcpStream, status: u16, cors: &[String], body: &[u8]) -> std::io::Result<()> {
    let mut head = format!("HTTP/1.1 {status} {}\r\n", reason(status));
    head.push_str("Content-Type: application/octet-stream\r\n");
    head.push_str(&format!("Content-Length: {}\r\n", body.len()));
    head.push_str("Cache-Control: no-store\r\nConnection: close\r\n");
    for line in cors {
        head.push_str(line);
        head.push_str("\r\n");
    }
    head.push_str("\r\n");
    stream.write_all(head.as_bytes())?;
    stream.write_all(body)?;
    stream.flush()
}

fn write_head(stream: &mut TcpStream, status: u16, cors: &[String], body: &str, _origin: Option<&str>) -> std::io::Result<()> {
    let mut head = format!("HTTP/1.1 {status} {}\r\n", reason(status));
    head.push_str("Content-Type: application/json\r\n");
    head.push_str(&format!("Content-Length: {}\r\n", body.len()));
    head.push_str("Cache-Control: no-store\r\nConnection: close\r\n");
    for line in cors {
        head.push_str(line);
        head.push_str("\r\n");
    }
    head.push_str("\r\n");
    stream.write_all(head.as_bytes())
}

fn reason(status: u16) -> &'static str {
    match status {
        200 => "OK",
        204 => "No Content",
        400 => "Bad Request",
        403 => "Forbidden",
        404 => "Not Found",
        405 => "Method Not Allowed",
        411 => "Length Required",
        413 => "Payload Too Large",
        502 => "Bad Gateway",
        503 => "Service Unavailable",
        _ => "OK",
    }
}

fn header<'a>(headers: &'a [(String, String)], name: &str) -> Option<&'a str> {
    headers.iter().find(|(key, _)| key == name).map(|(_, value)| value.as_str())
}

/// A page at localhost, on the desktop shell's own origin, or one the bridge was
/// started for: nothing else in a browser may print on this machine.
fn origin_allowed(origin: &str, allow: &[String]) -> bool {
    let origin = origin.trim().trim_end_matches('/');
    if let Some(rest) = origin.strip_prefix("http://").or_else(|| origin.strip_prefix("https://")) {
        let authority = rest.split('/').next().unwrap_or(rest);
        let host = authority.rsplit_once(':').map(|(host, _)| host).unwrap_or(authority);
        if matches!(host, "localhost" | "127.0.0.1" | "[::1]" | "::1") {
            return true;
        }
    }
    if origin == "tauri://localhost" {
        return true;
    }
    allow.iter().any(|allowed| allowed.trim().trim_end_matches('/') == origin)
}

/// The Host header names the address the page dialled. Only this computer, or
/// a host the bridge was started for, may be named: a page at evil.com that
/// resolves to 127.0.0.1 sends its own name here.
fn host_allowed(headers: &[(String, String)], allow: &[String]) -> bool {
    let Some(host) = header(headers, "host") else {
        return true; // HTTP/1.0 without a Host header: not a browser
    };
    let host = host.trim();
    let name =
        if let Some(rest) = host.strip_prefix('[') { rest.split(']').next().unwrap_or(rest) } else { host.rsplit_once(':').map(|(h, _)| h).unwrap_or(host) };
    if matches!(name, "localhost" | "127.0.0.1" | "::1") {
        return true;
    }
    allow.iter().any(|allowed| {
        let allowed = allowed.trim().trim_end_matches('/');
        let rest = allowed.strip_prefix("http://").or_else(|| allowed.strip_prefix("https://")).unwrap_or(allowed);
        let authority = rest.split('/').next().unwrap_or(rest);
        authority.eq_ignore_ascii_case(host)
    })
}

fn query_value(query: &str, name: &str) -> Option<String> {
    query.split('&').find_map(|pair| {
        let (key, value) = pair.split_once('=')?;
        if percent_decode(key) == name {
            Some(percent_decode(value))
        } else {
            None
        }
    })
}

fn percent_decode(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' && i + 2 < bytes.len() {
            if let (Some(high), Some(low)) = (hex(bytes[i + 1]), hex(bytes[i + 2])) {
                out.push(high * 16 + low);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

fn hex(byte: u8) -> Option<u8> {
    match byte {
        b'0'..=b'9' => Some(byte - b'0'),
        b'a'..=b'f' => Some(byte - b'a' + 10),
        b'A'..=b'F' => Some(byte - b'A' + 10),
        _ => None,
    }
}

/// Percent-decode the job name: the browser encodes it so a name with a space
/// or an accent survives a header.
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_page_at_localhost_may_use_the_bridge() {
        assert!(origin_allowed("http://localhost:1420", &[]));
        assert!(origin_allowed("https://127.0.0.1:8443", &[]));
        assert!(origin_allowed("tauri://localhost", &[]));
        assert!(!origin_allowed("https://example.com", &[]));
    }

    #[test]
    fn a_page_reached_by_another_name_may_not_use_the_bridge() {
        let host = |value: &str| vec![("host".to_string(), value.to_string())];
        assert!(host_allowed(&host("127.0.0.1:8787"), &[]));
        assert!(host_allowed(&host("localhost:8787"), &[]));
        assert!(host_allowed(&host("[::1]:8787"), &[]));
        assert!(!host_allowed(&host("evil.example:8787"), &[]));
        let allow = vec!["https://yes.example.com".to_string()];
        assert!(host_allowed(&host("yes.example.com"), &allow));
    }

    #[test]
    fn a_page_named_on_the_command_line_may_use_it_too() {
        let allow = vec!["https://yes.example.com".to_string()];
        assert!(origin_allowed("https://yes.example.com", &allow));
        assert!(origin_allowed("https://yes.example.com/", &allow));
        assert!(!origin_allowed("https://not-yes.example.com", &allow));
    }

    #[test]
    fn a_query_value_is_read_back_decoded() {
        assert_eq!(query_value("ports=9100%2C515&timeout=250", "ports").as_deref(), Some("9100,515"));
        assert_eq!(query_value("timeout=250", "ports"), None);
    }

    #[test]
    fn a_job_name_with_spaces_survives_the_header() {
        assert_eq!(percent_decode("my%20badge.dst"), "my badge.dst");
        assert_eq!(percent_decode("plain.dst"), "plain.dst");
        assert_eq!(percent_decode("100%"), "100%");
    }

    /// A page asks for one design by the name the machine listed.
    #[test]
    fn a_design_name_cannot_leave_the_machines_folder() {
        assert_eq!(design_name(" badge.dst ").unwrap(), "badge.dst");
        assert!(design_name("").is_err());
        assert!(design_name("   ").is_err());
        assert!(design_name("../secret.dst").is_err());
        assert!(design_name("designs/badge.dst").is_err());
    }

    /// A file service is FTP unless the page says otherwise, and anonymous
    /// unless the machine is given a login.
    #[test]
    fn a_file_service_takes_the_defaults() {
        let target = file_target("192.168.2.46", None, None, None, None).unwrap();
        assert_eq!(target.port, 21);
        assert_eq!(target.path, "/");
        assert_eq!(target.user, "anonymous");
        let target = file_target("192.168.2.46", Some("2121"), Some("designs"), Some("emb"), Some("secret")).unwrap();
        assert_eq!(target.port, 2121);
        assert_eq!(target.path, "designs");
        assert_eq!(target.user, "emb");
        assert_eq!(target.password, "secret");
        assert!(file_target("nope", None, None, None, None).is_err());
    }
}
