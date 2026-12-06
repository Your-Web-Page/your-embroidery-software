//! yes-link: find an embroidery machine on this network and send it a design,
//! from a terminal or as the bridge the web editor talks to.
//!
//! ```text
//! yes-link scan                                   # what answers on this network
//! yes-link send 192.168.2.46 badge.dst --port 9100
//! yes-link files 192.168.2.46                     # the designs the machine keeps
//! yes-link emb-list 192.168.2.43                  # the same, over the machine's own protocol
//! yes-link get 192.168.2.46 badge.dst badge.dst
//! yes-link serve --port 47810 --allow https://yes.example.com
//! ```

use std::net::Ipv4Addr;
use std::path::Path;
use std::process::ExitCode;
use std::time::Duration;

use yes_link::files::{self, FtpTarget};
use yes_link::{local_networks, parse_ports, protocol_for, scan, serve, BridgeOptions, Protocol, Target};

const USAGE: &str = "\
yes-link — find an embroidery machine, send it a design, and read its files

  yes-link scan [--ports 9100,515] [--timeout 250]
  yes-link send <ip> <file> [--port 9100] [--protocol raw|lpr] [--name <job>]
  yes-link emb-list <ip>                         # the designs stored on the machine (port 222)
  yes-link emb-send <ip> <file> [--name <name>]  # put a design on it the way EMB link does
  yes-link files <ip> [--port 21] [--path /] [--user <name>] [--password <word>]
  yes-link get <ip> <name> <file> [--port 21] [--path /] [--user <name>] [--password <word>]
  yes-link rm <ip> <name> [--port 21] [--path /] [--user <name>] [--password <word>]
  yes-link serve [--port 47810] [--allow <origin>]...

The bridge listens on 127.0.0.1 only. A page on localhost may use it; a page
served from somewhere else has to be named with --allow.";

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let result = match args.first().map(String::as_str) {
        Some("scan") => run_scan(&args[1..]),
        Some("send") => run_send(&args[1..]),
        Some("emb-list") => run_emb_list(&args[1..]),
        Some("emb-send") => run_emb_send(&args[1..]),
        Some("files") => run_files(&args[1..]),
        Some("get") => run_get(&args[1..]),
        Some("rm") => run_rm(&args[1..]),
        Some("serve") => run_serve(&args[1..]),
        Some("-h" | "--help" | "help") | None => {
            println!("{USAGE}");
            return ExitCode::SUCCESS;
        }
        Some(other) => Err(format!("{other} is not a command\n\n{USAGE}")),
    };
    match result {
        Ok(()) => ExitCode::SUCCESS,
        Err(message) => {
            eprintln!("yes-link: {message}");
            ExitCode::FAILURE
        }
    }
}

fn run_scan(args: &[String]) -> Result<(), String> {
    let ports = parse_ports(&flag(args, "--ports").unwrap_or_else(|| "9100,515".into()));
    let timeout = flag(args, "--timeout").and_then(|v| v.parse::<u32>().ok()).unwrap_or(250).clamp(50, 5000);
    let networks = local_networks();
    if networks.is_empty() {
        return Err("this computer is not on a network".into());
    }
    let targets: Vec<Target> = networks.iter().map(|lan| Target { base: lan.base, lasts: lan.lasts.clone(), ports: ports.clone() }).collect();
    let addresses: usize = targets.iter().map(|t| t.lasts.len()).sum();
    println!("Searching {} network(s) — {addresses} addresses × {} port(s)", networks.len(), ports.len());
    for lan in &networks {
        println!("  {} ({})", lan.range(), lan.name);
    }
    let devices = scan(&targets, Duration::from_millis(u64::from(timeout)));
    if devices.is_empty() {
        println!("No machine answered. Check it is on, and on one of these networks.");
        return Ok(());
    }
    for device in &devices {
        match &device.banner {
            Some(banner) => println!("{}:{}  {banner}", device.ip, device.port),
            None => println!("{}:{}", device.ip, device.port),
        }
    }
    println!("{} machine port(s) answered.", devices.len());
    Ok(())
}

fn run_send(args: &[String]) -> Result<(), String> {
    let positional: Vec<&String> = args.iter().filter(|a| !a.starts_with("--")).collect();
    let Some(ip_text) = positional.first() else {
        return Err("send needs a machine address and a file: yes-link send 192.168.2.46 badge.dst".into());
    };
    let Some(file) = positional.get(1) else {
        return Err("send needs a file: yes-link send 192.168.2.46 badge.dst".into());
    };
    let ip = ip_text.trim().parse().map_err(|_| format!("{ip_text} is not an address like 192.168.2.46"))?;
    let port = flag(args, "--port").and_then(|v| v.parse::<u16>().ok()).unwrap_or(9100);
    let protocol = match flag(args, "--protocol").as_deref() {
        Some("lpr") => Protocol::Lpr,
        Some("raw") | None => protocol_for(port),
        Some(other) => return Err(format!("{other} is not raw or lpr")),
    };
    let bytes = std::fs::read(file).map_err(|e| format!("{file}: {e}"))?;
    let name =
        flag(args, "--name").unwrap_or_else(|| Path::new(file).file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| "design.dst".into()));
    let sent = yes_link::send(ip, port, protocol, &name, &bytes)?;
    println!("Sent {sent} bytes to {ip}:{port} as {name}");
    Ok(())
}

/// The designs the machine itself lists, over its own protocol on port 222.
fn run_emb_list(args: &[String]) -> Result<(), String> {
    let Some(ip_text) = args.first() else {
        return Err("emb-list needs the machine's address: yes-link emb-list 192.168.2.43".into());
    };
    let ip: Ipv4Addr = ip_text.trim().parse().map_err(|_| format!("{ip_text} is not an address like 192.168.2.43"))?;
    let designs = yes_link::emb::list(ip)?;
    if designs.is_empty() {
        println!("Nothing is stored on {ip}.");
        return Ok(());
    }
    for design in &designs {
        println!("{:>3}  {:>9}  {}", design.index, design.size, design.name);
    }
    println!("{} design(s) on {ip}", designs.len());
    Ok(())
}

/// Put one design on the machine, the way EMB link does.
fn run_emb_send(args: &[String]) -> Result<(), String> {
    let positional: Vec<&String> = args.iter().filter(|a| !a.starts_with("--")).collect();
    let Some(ip_text) = positional.first() else {
        return Err("emb-send needs a machine and a file: yes-link emb-send 192.168.2.43 badge.dst".into());
    };
    let Some(file) = positional.get(1) else {
        return Err("emb-send needs a file: yes-link emb-send 192.168.2.43 badge.dst".into());
    };
    let ip: Ipv4Addr = ip_text.trim().parse().map_err(|_| format!("{ip_text} is not an address like 192.168.2.43"))?;
    let bytes = std::fs::read(file).map_err(|e| format!("{file}: {e}"))?;
    let name =
        flag(args, "--name").unwrap_or_else(|| Path::new(file).file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| "design.dst".into()));
    let sent = yes_link::emb::send_unique(ip, &name, &bytes)?;
    if sent.renamed {
        println!("The machine already had {name}, so it went on as {}.", sent.name);
    }
    println!("Sent {} ({} bytes, {} block(s)) to {ip}", sent.name, bytes.len(), sent.blocks);
    Ok(())
}

fn run_files(args: &[String]) -> Result<(), String> {
    let Some(ip) = positional(args, 0) else {
        return Err("files needs a machine address: yes-link files 192.168.2.46".into());
    };
    let target = ftp_target(ip, args)?;
    let list = files::list(&target)?;
    if list.is_empty() {
        println!("{} has no designs in {}", target.ip, target.path);
        return Ok(());
    }
    for file in &list {
        let kind = if file.is_dir { "dir " } else { "    " };
        let when = file.modified.as_deref().unwrap_or("");
        println!("{kind}{:>8}  {when:<14}  {}", file.size, file.name);
    }
    println!("{} entr{} in {}", list.len(), if list.len() == 1 { "y" } else { "ies" }, target.path);
    Ok(())
}

fn run_get(args: &[String]) -> Result<(), String> {
    let Some(ip) = positional(args, 0) else {
        return Err("get needs a machine address: yes-link get 192.168.2.46 badge.dst badge.dst".into());
    };
    let Some(name) = positional(args, 1) else {
        return Err("get needs the design's name on the machine: yes-link get 192.168.2.46 badge.dst badge.dst".into());
    };
    let Some(file) = positional(args, 2) else {
        return Err("get needs the file to save it as: yes-link get 192.168.2.46 badge.dst badge.dst".into());
    };
    let target = ftp_target(ip, args)?;
    let bytes = files::read(&target, name)?;
    std::fs::write(file, &bytes).map_err(|e| format!("{file}: {e}"))?;
    println!("Saved {name} from {} as {file} ({} bytes)", target.ip, bytes.len());
    Ok(())
}

fn run_rm(args: &[String]) -> Result<(), String> {
    let Some(ip) = positional(args, 0) else {
        return Err("rm needs a machine address: yes-link rm 192.168.2.46 badge.dst".into());
    };
    let Some(name) = positional(args, 1) else {
        return Err("rm needs the design's name on the machine: yes-link rm 192.168.2.46 badge.dst".into());
    };
    let target = ftp_target(ip, args)?;
    files::remove(&target, name)?;
    println!("Removed {name} from {} ({})", target.ip, target.path);
    Ok(())
}

/// Where the machine's file service is, from the flags that name it.
fn ftp_target(ip: &str, args: &[String]) -> Result<FtpTarget, String> {
    let ip: Ipv4Addr = ip.trim().parse().map_err(|_| format!("{ip} is not an address like 192.168.2.46"))?;
    let port = flag(args, "--port").and_then(|v| v.parse::<u16>().ok()).unwrap_or(0);
    let mut target = FtpTarget::anonymous(ip, port);
    if let Some(path) = flag(args, "--path") {
        target.path = path;
    }
    if let Some(user) = flag(args, "--user") {
        target.user = user;
    }
    if let Some(password) = flag(args, "--password") {
        target.password = password;
    }
    Ok(target)
}

fn run_serve(args: &[String]) -> Result<(), String> {
    let port = flag(args, "--port").and_then(|v| v.parse::<u16>().ok()).unwrap_or(47810);
    let allow = values(args, "--allow");
    println!("yes-link: bridge on http://127.0.0.1:{port}");
    println!("  pages allowed: localhost, tauri://localhost{}", if allow.is_empty() { String::new() } else { format!(", {}", allow.join(", ")) });
    serve(BridgeOptions { port, allow })
}

/// The argument at `index` that is not part of a flag.
fn positional(args: &[String], index: usize) -> Option<&String> {
    args.iter().filter(|a| !a.starts_with("--")).nth(index)
}

/// The value after `--flag`, when it is given.
fn flag(args: &[String], name: &str) -> Option<String> {
    args.iter().position(|a| a == name).and_then(|i| args.get(i + 1)).cloned()
}

/// Every value of a flag that may be given more than once.
fn values(args: &[String], name: &str) -> Vec<String> {
    args.iter().enumerate().filter(|(_, a)| *a == name).filter_map(|(i, _)| args.get(i + 1).cloned()).collect()
}
