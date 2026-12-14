//! The designs a machine keeps, read over its own file service.
//!
//! A machine that takes a print job on 9100 or 515 usually answers FTP on 21 as
//! well: that is where the designs in its memory are listed and fetched from,
//! and it is the only standard service that can name a file on the machine at
//! all. A maker's own utility may speak something else; FTP is the stable path,
//! which is why a machine can be read here without that utility.
//!
//! The client is deliberately small: the commands a machine's embedded server
//! implements (USER, PASS, TYPE, PASV, LIST, RETR, DELE), passive mode only, and
//! both listings such a server prints (Unix `ls -l` and DOS `dir`), because both
//! are common and neither is standardised.

use std::io::{BufRead, BufReader, Read, Write};
use std::net::{Ipv4Addr, SocketAddr, TcpStream};
use std::time::Duration;

const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);
const IO_TIMEOUT: Duration = Duration::from_secs(10);

/// The largest design this reads: a machine file is far smaller, and an endless
/// transfer must not become endless memory.
const MAX_READ: u64 = 32 * 1024 * 1024;

/// A machine's file list is a few hundred names; an endless listing must not
/// become endless memory either.
const MAX_LIST: u64 = 2 * 1024 * 1024;

/// One line of a machine's answer; a line that never ends must not grow memory.
const MAX_LINE: u64 = 8192;

/// FTP's own port, and the one a machine's file service listens on.
pub const DEFAULT_PORT: u16 = 21;

/// One entry of a machine's file list.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct MachineFile {
    pub name: String,
    pub size: u64,
    /// The date the listing showed, as the machine printed it.
    pub modified: Option<String>,
    pub is_dir: bool,
}

/// Where a machine's file service is, and what to log in with.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct FtpTarget {
    pub ip: Ipv4Addr,
    pub port: u16,
    pub user: String,
    pub password: String,
    /// The folder on the machine the designs are in.
    pub path: String,
}

impl FtpTarget {
    /// `port` 0 means FTP's own; most machines take an anonymous login, and
    /// those that do not are given a name and password afterwards.
    pub fn anonymous(ip: Ipv4Addr, port: u16) -> Self {
        Self { ip, port: if port == 0 { DEFAULT_PORT } else { port }, user: "anonymous".into(), password: "anonymous@".into(), path: "/".into() }
    }
}

/// Every design the machine keeps in the target's folder.
pub fn list(target: &FtpTarget) -> Result<Vec<MachineFile>, String> {
    let mut ftp = Ftp::connect(target)?;
    if let Err(e) = ftp.binary() {
        ftp.quit();
        return Err(e);
    }
    let dir = directory(&target.path);
    let data = match ftp.passive(target) {
        Ok(data) => data,
        Err(e) => {
            ftp.quit();
            return Err(e);
        }
    };
    let (code, text) = ftp.command(&format!("LIST {dir}"))?;
    if code >= 400 {
        ftp.quit();
        return Err(format!("the machine would not list {dir} ({code}: {})", text.trim()));
    }
    let mut raw = Vec::new();
    let mut limited = data.take(MAX_LIST + 1);
    let read = limited.read_to_end(&mut raw);
    drop(limited);
    let (code, text) = ftp.reply()?;
    ftp.quit();
    read.map_err(|e| format!("the machine stopped sending its file list: {e}"))?;
    if code >= 400 {
        return Err(format!("the machine broke off the listing ({code}: {})", text.trim()));
    }
    if raw.len() as u64 > MAX_LIST {
        return Err("the machine's file list is too long".into());
    }
    Ok(parse_listing(&String::from_utf8_lossy(&raw)))
}

/// One design, byte for byte as the machine keeps it.
pub fn read(target: &FtpTarget, name: &str) -> Result<Vec<u8>, String> {
    let name = checked_name(name)?;
    let remote = remote_path(&target.path, name);
    let mut ftp = Ftp::connect(target)?;
    if let Err(e) = ftp.binary() {
        ftp.quit();
        return Err(e);
    }
    let data = match ftp.passive(target) {
        Ok(data) => data,
        Err(e) => {
            ftp.quit();
            return Err(e);
        }
    };
    let (code, text) = ftp.command(&format!("RETR {remote}"))?;
    if code >= 400 {
        ftp.quit();
        return Err(format!("the machine would not send {name} ({code}: {})", text.trim()));
    }
    let mut raw = Vec::new();
    let read = data.take(MAX_READ + 1).read_to_end(&mut raw);
    let (code, text) = ftp.reply()?;
    ftp.quit();
    read.map_err(|e| format!("the machine stopped sending {name}: {e}"))?;
    if code >= 400 {
        return Err(format!("the machine broke off {name} ({code}: {})", text.trim()));
    }
    if raw.len() as u64 > MAX_READ {
        return Err(format!("{name} is larger than 32 MB"));
    }
    Ok(raw)
}

/// Delete one design from the machine.
pub fn remove(target: &FtpTarget, name: &str) -> Result<(), String> {
    let name = checked_name(name)?;
    let remote = remote_path(&target.path, name);
    let mut ftp = Ftp::connect(target)?;
    let (code, text) = ftp.command(&format!("DELE {remote}"))?;
    ftp.quit();
    expect(code, &text, &format!("remove {name}"))
}

/// The folder to name on the machine: `/` when nothing was given, and absolute
/// either way, so the machine never reads a folder relative to its own start.
fn directory(path: &str) -> String {
    let path = path.trim().trim_end_matches('/');
    if path.is_empty() {
        return "/".into();
    }
    if path.starts_with('/') {
        path.to_string()
    } else {
        format!("/{path}")
    }
}

fn remote_path(dir: &str, name: &str) -> String {
    let dir = directory(dir);
    if dir == "/" {
        format!("/{name}")
    } else {
        format!("{dir}/{name}")
    }
}

/// A name the machine listed is joined onto the machine's folder: nothing in it
/// may walk out of that folder, so a listing can never be turned into a request
/// for something else on the machine.
fn checked_name(name: &str) -> Result<&str, String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("no design was named".into());
    }
    if name.contains('/') || name.contains('\\') || name.contains("..") || name.starts_with('.') {
        return Err(format!("{name} is not a design on the machine"));
    }
    Ok(name)
}

fn expect(code: u16, text: &str, what: &str) -> Result<(), String> {
    if code >= 400 {
        return Err(format!("the machine refused to {what} ({code}: {})", text.trim()));
    }
    Ok(())
}

/// One conversation with a machine's file service, over its one control
/// connection: every command is answered before the next may be sent.
struct Ftp {
    control: TcpStream,
    reader: BufReader<TcpStream>,
}

impl Ftp {
    fn connect(target: &FtpTarget) -> Result<Self, String> {
        let address = SocketAddr::from((target.ip, target.port));
        let control = TcpStream::connect_timeout(&address, CONNECT_TIMEOUT).map_err(|e| format!("cannot reach {}:{}: {e}", target.ip, target.port))?;
        let _ = control.set_read_timeout(Some(IO_TIMEOUT));
        let _ = control.set_write_timeout(Some(IO_TIMEOUT));
        let reader = BufReader::new(control.try_clone().map_err(|e| format!("cannot use the connection: {e}"))?);
        let mut ftp = Self { control, reader };
        let (code, text) = ftp.reply()?;
        if code != 220 {
            return Err(format!("{}:{} is not a file service ({code}: {})", target.ip, target.port, text.trim()));
        }
        ftp.login(target)?;
        Ok(ftp)
    }

    fn login(&mut self, target: &FtpTarget) -> Result<(), String> {
        let user = if target.user.trim().is_empty() { "anonymous" } else { target.user.trim() };
        let (code, text) = self.command(&format!("USER {user}"))?;
        if code == 230 {
            return Ok(());
        }
        if code != 331 {
            return Err(refused_login(code, &text));
        }
        let password = if target.password.is_empty() { "anonymous@" } else { target.password.as_str() };
        let (code, text) = self.command(&format!("PASS {password}"))?;
        if code == 230 || code == 202 {
            Ok(())
        } else {
            Err(refused_login(code, &text))
        }
    }

    fn binary(&mut self) -> Result<(), String> {
        let (code, text) = self.command("TYPE I")?;
        expect(code, &text, "switch to a binary transfer")
    }

    /// The connection a listing or a design comes down. The machine names its
    /// own address and port in the answer, which is where the data is opened.
    fn passive(&mut self, target: &FtpTarget) -> Result<TcpStream, String> {
        let (code, text) = self.command("PASV")?;
        if code != 227 {
            return Err(format!("the machine would not open a data connection ({code}: {})", text.trim()));
        }
        let numbers = passive_numbers(&text).ok_or_else(|| format!("the machine's data address is not one: {}", text.trim()))?;
        let port = numbers[4] * 256 + numbers[5];
        if port == 0 {
            return Err("the machine offered port 0 for its data connection".into());
        }
        // A server behind a router sometimes names 0.0.0.0: the machine's own
        // address is the one that answers.
        let ip = if numbers[0] == 0 { target.ip } else { Ipv4Addr::new(numbers[0] as u8, numbers[1] as u8, numbers[2] as u8, numbers[3] as u8) };
        let data = TcpStream::connect_timeout(&SocketAddr::from((ip, port)), CONNECT_TIMEOUT)
            .map_err(|e| format!("cannot open the machine's data connection: {e}"))?;
        let _ = data.set_read_timeout(Some(IO_TIMEOUT));
        let _ = data.set_write_timeout(Some(IO_TIMEOUT));
        Ok(data)
    }

    fn command(&mut self, text: &str) -> Result<(u16, String), String> {
        let line = single_line(text);
        self.control.write_all(format!("{line}\r\n").as_bytes()).map_err(|e| format!("the machine did not take the command: {e}"))?;
        self.control.flush().map_err(|e| format!("the machine did not take the command: {e}"))?;
        self.reply()
    }

    fn reply(&mut self) -> Result<(u16, String), String> {
        let mut text = String::new();
        let mut code = 0u16;
        let mut lines = 0usize;
        loop {
            lines += 1;
            // a machine that never ends its multi-line answer must not grow the string without bound
            if lines > 64 || text.len() > 8192 {
                return Err("the machine's answer is too long".into());
            }
            let line = self.line()?;
            if line.len() < 3 {
                return Err(format!("the machine said something that is not an answer: {line}"));
            }
            let this: u16 = line[..3].parse().map_err(|_| format!("the machine said something that is not an answer: {line}"))?;
            if code != 0 && this != code {
                return Err(format!("the machine changed its answer midway: {line}"));
            }
            code = this;
            let rest = &line[3..];
            if !text.is_empty() {
                text.push('\n');
            }
            text.push_str(rest.trim_start_matches([' ', '-']));
            // `220-text` is one line of several, ended by `220 text`.
            if !rest.starts_with('-') {
                return Ok((code, text));
            }
        }
    }

    fn line(&mut self) -> Result<String, String> {
        let mut line = String::new();
        let read = (&mut self.reader).take(MAX_LINE + 1).read_line(&mut line).map_err(|e| format!("the machine did not answer: {e}"))?;
        if read == 0 {
            return Err("the machine closed the connection".into());
        }
        if line.len() as u64 > MAX_LINE {
            return Err("the machine's answer is too long".into());
        }
        Ok(line.trim_end_matches(['\r', '\n']).to_string())
    }

    fn quit(&mut self) {
        let _ = self.command("QUIT");
    }
}

/// A command cannot break out of its own line, whatever a log-in name holds.
fn single_line(text: &str) -> String {
    text.chars().filter(|c| *c != '\r' && *c != '\n').collect()
}

fn refused_login(code: u16, text: &str) -> String {
    format!("the machine refused the login ({code}: {})", text.trim())
}

/// `227 Entering Passive Mode (192,168,2,46,8,1)` → the six numbers.
fn passive_numbers(text: &str) -> Option<Vec<u16>> {
    let (_, after) = text.split_once('(')?;
    let inside = after.split(')').next()?;
    let numbers: Vec<u16> = inside.split(',').filter_map(|n| n.trim().parse().ok()).collect();
    (numbers.len() == 6).then_some(numbers)
}

/// The files of a listing, from either form a machine's server prints. A line
/// that makes no sense is skipped: one odd entry must not hide the rest.
fn parse_listing(text: &str) -> Vec<MachineFile> {
    let mut out = Vec::new();
    for line in text.lines() {
        let Some(file) = parse_line(line) else {
            continue;
        };
        if file.name.is_empty() || file.name == "." || file.name == ".." {
            continue;
        }
        out.push(file);
    }
    out
}

fn parse_line(line: &str) -> Option<MachineFile> {
    let line = line.trim_end();
    if line.is_empty() || line.starts_with("total ") {
        return None;
    }
    parse_unix(line).or_else(|| parse_dos(line))
}

/// `-rw-r--r-- 1 owner group 1234 Jan  1 12:00 badge.dst`
fn parse_unix(line: &str) -> Option<MachineFile> {
    let bytes = line.as_bytes();
    if bytes.len() < 11 || !matches!(bytes[0], b'-' | b'd' | b'l') {
        return None;
    }
    if !bytes[1..10].iter().all(|b| b"rwxstST-".contains(b)) {
        return None;
    }
    let mut parts = line.split_whitespace();
    let perms = parts.next()?;
    let _links = parts.next()?;
    let _owner = parts.next()?;
    let _group = parts.next()?;
    let size = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    let month = parts.next()?;
    let day = parts.next()?;
    let time = parts.next()?;
    let name = parts.collect::<Vec<_>>().join(" ");
    // a link prints the file it points at after an arrow, which is not its name
    let name = match name.split_once(" -> ") {
        Some((name, _)) => name.to_string(),
        None => name,
    };
    let name = name.trim_end_matches('/').to_string();
    if name.is_empty() {
        return None;
    }
    Some(MachineFile { name, size, modified: Some(format!("{month} {day} {time}")), is_dir: perms.starts_with('d') })
}

/// `01-01-25  12:00PM       <DIR>          designs`
fn parse_dos(line: &str) -> Option<MachineFile> {
    let mut parts = line.split_whitespace();
    let date = parts.next()?;
    let time = parts.next()?;
    if !date.contains('-') && !date.contains('/') {
        return None;
    }
    let rest: Vec<&str> = parts.collect();
    if rest.is_empty() {
        return None;
    }
    if let Some(at) = rest.iter().position(|p| p.eq_ignore_ascii_case("<DIR>")) {
        let name = rest[at + 1..].join(" ");
        if name.is_empty() {
            return None;
        }
        return Some(MachineFile { name, size: 0, modified: Some(format!("{date} {time}")), is_dir: true });
    }
    let size = rest[0].parse().ok()?;
    let name = rest[1..].join(" ");
    if name.is_empty() {
        return None;
    }
    Some(MachineFile { name, size, modified: Some(format!("{date} {time}")), is_dir: false })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;
    use std::thread;

    const LISTING: &str = "drwxr-xr-x    2 root root       4096 Jan  1 12:00 designs\r\n-rw-r--r--    1 root root       1234 Jan  2 09:30 badge.dst\r\n";

    /// A machine that answers as an FTP server: login, passive mode, and one
    /// file to list, read and delete. `login` is the answer to USER, so 530 is a
    /// machine that refuses the log-in.
    fn fake_machine(login: u16, listing: &'static str, design: &'static [u8]) -> (u16, thread::JoinHandle<Vec<String>>) {
        let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let port = listener.local_addr().unwrap().port();
        let handle = thread::spawn(move || {
            let (control, _) = listener.accept().unwrap();
            let mut writer = control.try_clone().unwrap();
            let mut reader = BufReader::new(control);
            writer.write_all(b"220 fake machine\r\n").unwrap();
            let mut commands = Vec::new();
            let mut data: Option<TcpListener> = None;
            loop {
                let mut line = String::new();
                if reader.read_line(&mut line).unwrap() == 0 {
                    break;
                }
                let command = line.trim_end().to_string();
                commands.push(command.clone());
                let verb = command.split_whitespace().next().unwrap_or_default().to_ascii_uppercase();
                match verb.as_str() {
                    "USER" => writer.write_all(format!("{login} user\r\n").as_bytes()).unwrap(),
                    "PASS" => writer.write_all(b"230 logged in\r\n").unwrap(),
                    "TYPE" => writer.write_all(b"200 binary\r\n").unwrap(),
                    "PASV" => {
                        let socket = TcpListener::bind(("127.0.0.1", 0)).unwrap();
                        let p = socket.local_addr().unwrap().port();
                        writer.write_all(format!("227 Entering Passive Mode (127,0,0,1,{},{})\r\n", p / 256, p % 256).as_bytes()).unwrap();
                        data = Some(socket);
                    }
                    "LIST" | "RETR" => {
                        let (mut conn, _) = data.take().unwrap().accept().unwrap();
                        writer.write_all(b"150 here it comes\r\n").unwrap();
                        if verb == "LIST" {
                            conn.write_all(listing.as_bytes()).unwrap();
                        } else {
                            conn.write_all(design).unwrap();
                        }
                        drop(conn);
                        writer.write_all(b"226 done\r\n").unwrap();
                    }
                    "DELE" => writer.write_all(b"250 gone\r\n").unwrap(),
                    "QUIT" => {
                        let _ = writer.write_all(b"221 bye\r\n");
                        break;
                    }
                    _ => writer.write_all(b"502 no such command\r\n").unwrap(),
                }
            }
            commands
        });
        (port, handle)
    }

    #[test]
    fn a_machine_lists_its_designs() {
        let (port, server) = fake_machine(331, LISTING, b"");
        let files = list(&FtpTarget::anonymous(Ipv4Addr::LOCALHOST, port)).unwrap();
        assert_eq!(files.len(), 2);
        assert!(files[0].is_dir);
        assert_eq!(files[0].name, "designs");
        assert_eq!(files[1].name, "badge.dst");
        assert_eq!(files[1].size, 1234);
        assert!(!files[1].is_dir);
        server.join().unwrap();
    }

    #[test]
    fn a_design_comes_down_as_it_is_kept() {
        let design = b"DST\x1a\x00\x03\x00\x01";
        let (port, server) = fake_machine(331, LISTING, design);
        let target = FtpTarget::anonymous(Ipv4Addr::LOCALHOST, port);
        assert_eq!(read(&target, "badge.dst").unwrap(), design.to_vec());
        let commands = server.join().unwrap();
        assert!(commands.contains(&"RETR /badge.dst".to_string()), "{commands:?}");
    }

    #[test]
    fn a_design_is_deleted() {
        let (port, server) = fake_machine(331, LISTING, b"");
        let target = FtpTarget::anonymous(Ipv4Addr::LOCALHOST, port);
        remove(&target, "badge.dst").unwrap();
        let commands = server.join().unwrap();
        assert!(commands.contains(&"DELE /badge.dst".to_string()), "{commands:?}");
    }

    #[test]
    fn a_refused_login_is_reported() {
        let (port, server) = fake_machine(530, LISTING, b"");
        let error = list(&FtpTarget::anonymous(Ipv4Addr::LOCALHOST, port)).unwrap_err();
        assert!(error.contains("refused the login (530"), "{error}");
        server.join().unwrap();
    }

    #[test]
    fn a_name_cannot_walk_out_of_the_machines_folder() {
        let target = FtpTarget::anonymous(Ipv4Addr::LOCALHOST, 1);
        for name in ["../secret.dst", "designs/badge.dst", "..", "", " "] {
            assert!(checked_name(name).is_err(), "{name:?} was accepted");
        }
        assert!(read(&target, "../secret.dst").unwrap_err().contains("not a design"));
        assert!(remove(&target, "a/b.dst").unwrap_err().contains("not a design"));
    }

    #[test]
    fn the_folder_a_target_names_is_used() {
        assert_eq!(directory(""), "/");
        assert_eq!(directory("/"), "/");
        assert_eq!(directory("designs/"), "/designs");
        assert_eq!(remote_path("/", "badge.dst"), "/badge.dst");
        assert_eq!(remote_path("designs/", "badge.dst"), "/designs/badge.dst");
    }

    #[test]
    fn a_dos_listing_is_read_too() {
        let files = parse_listing("01-01-25  12:00PM       <DIR>          designs\r\n01-02-25  09:30AM                 1234 badge.dst\r\n");
        assert_eq!(files.len(), 2);
        assert!(files[0].is_dir);
        assert_eq!(files[0].name, "designs");
        assert_eq!(files[1].name, "badge.dst");
        assert_eq!(files[1].size, 1234);
        assert!(!files[1].is_dir);
    }

    #[test]
    fn a_line_that_is_not_a_file_is_skipped() {
        let files = parse_listing("total 8\nsomething else entirely\n-rw-r--r-- 1 root root 3 Jan  1 12:00 badge.dst\n");
        assert_eq!(files.len(), 1);
        assert_eq!(files[0].name, "badge.dst");
    }

    #[test]
    fn a_passive_answer_names_the_data_connection() {
        assert_eq!(passive_numbers("Entering Passive Mode (192,168,2,46,8,1)"), Some(vec![192, 168, 2, 46, 8, 1]));
        assert_eq!(passive_numbers("no address here"), None);
    }
}
