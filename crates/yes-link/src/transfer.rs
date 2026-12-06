//! Handing a machine file to a machine.
//!
//! Two ways in, both standard print paths: raw on 9100 (the bytes go down the
//! socket as they are) and LPR on 515 (RFC 1179: a queue request, a control
//! file naming the data file, then the data file). Which one a machine wants is
//! per machine, so the port decides by default and the interface can override.
//!
//! Nothing here knows what the maker's own utility sends; that protocol is not
//! recoverable from a symbol-stripped binary. These are the ports the machines
//! answer on, so these are the paths that can be tried.

use std::io::{Read, Write};
use std::net::{Ipv4Addr, SocketAddr, TcpStream};
use std::time::Duration;

const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);
const IO_TIMEOUT: Duration = Duration::from_secs(10);

/// The queue a machine's LPR port is asked for. `lp` is the default queue on
/// every LPR printer that has one.
const QUEUE: &str = "lp";

/// How a file is put on the wire.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Protocol {
    Raw,
    Lpr,
}

/// The way a port is usually driven: 515 is LPR, everything else is raw.
pub fn protocol_for(port: u16) -> Protocol {
    if port == 515 {
        Protocol::Lpr
    } else {
        Protocol::Raw
    }
}

/// Send `bytes` to a machine and report how many bytes went.
pub fn send(ip: Ipv4Addr, port: u16, protocol: Protocol, job_name: &str, bytes: &[u8]) -> Result<usize, String> {
    if bytes.is_empty() {
        return Err("the design has no bytes to send".into());
    }
    let address = SocketAddr::from((ip, port));
    let mut stream = TcpStream::connect_timeout(&address, CONNECT_TIMEOUT).map_err(|e| format!("cannot reach {ip}:{port}: {e}"))?;
    let _ = stream.set_write_timeout(Some(IO_TIMEOUT));
    let _ = stream.set_read_timeout(Some(IO_TIMEOUT));
    match protocol {
        Protocol::Raw => raw(&mut stream, bytes).map_err(|e| format!("{ip}:{port} stopped the transfer: {e}"))?,
        Protocol::Lpr => {
            lpr(&mut stream, job_name, bytes).map_err(|e| if e.starts_with("the printer") { e } else { format!("{ip}:{port} stopped the transfer: {e}") })?
        }
    }
    Ok(bytes.len())
}

/// Raw (port 9100): the file is the whole connection.
fn raw(stream: &mut TcpStream, bytes: &[u8]) -> std::io::Result<()> {
    stream.write_all(bytes)?;
    stream.flush()?;
    // Some machines wait for the end of the stream before they store the job.
    let _ = stream.shutdown(std::net::Shutdown::Write);
    Ok(())
}

/// LPR (port 515), in the order RFC 1179 asks for.
fn lpr(stream: &mut TcpStream, job_name: &str, bytes: &[u8]) -> Result<(), String> {
    let host = stream.local_addr().map(|a| a.ip().to_string()).unwrap_or_else(|_| "yes".into());
    let job = job_name_for_wire(job_name);
    let user = user_name();

    // 1. the queue to print on, and its answer
    writeln!(stream, "\x02{QUEUE}").map_err(io)?;
    stream.flush().map_err(io)?;
    acknowledge(stream, "queue request")?;

    // 2. the control file: who is printing, what it is called, and the name of
    //    the data file that follows
    let control = format!("H{host}\nP{user}\nJ{job}\nfdfA001{host}\nUdfA001{host}\nN{job}\n");
    transmit(stream, format!("cfA001{host}"), control.as_bytes())?;
    acknowledge(stream, "control file")?;

    // 3. the design itself
    transmit(stream, format!("dfA001{host}"), bytes)?;
    acknowledge(stream, "design")?;
    Ok(())
}

/// One file of an LPR job: its length and name, its bytes, and the byte that
/// ends it.
fn transmit(stream: &mut TcpStream, name: String, body: &[u8]) -> Result<(), String> {
    writeln!(stream, "\x02{} {name}", body.len()).map_err(io)?;
    stream.write_all(body).map_err(io)?;
    stream.write_all(&[0]).map_err(io)?;
    stream.flush().map_err(io)?;
    Ok(())
}

/// The printer's answer to a step: zero means go on, anything else is a refusal.
fn acknowledge(stream: &mut TcpStream, step: &str) -> Result<(), String> {
    let mut ack = [0u8; 1];
    stream.read_exact(&mut ack).map_err(|e| format!("the printer did not answer the {step}: {e}"))?;
    if ack[0] != 0 {
        return Err(format!("the printer refused the {step} (it answered {})", ack[0]));
    }
    Ok(())
}

fn io(error: std::io::Error) -> String {
    error.to_string()
}

/// A job name with nothing in it that a control file's line breaks would eat.
fn job_name_for_wire(name: &str) -> String {
    let cleaned: String = name.chars().filter(|c| c.is_ascii_graphic() || *c == ' ').take(80).collect();
    let cleaned = cleaned.trim().to_string();
    if cleaned.is_empty() {
        "design.dst".into()
    } else {
        cleaned
    }
}

fn user_name() -> String {
    ["USERNAME", "USER", "LOGNAME"].iter().find_map(|k| std::env::var(k).ok()).map(|v| job_name_for_wire(&v)).unwrap_or_else(|| "yes".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::{BufRead, BufReader};
    use std::net::TcpListener;
    use std::thread;

    /// The ports the machine listens on decide how it is driven.
    #[test]
    fn the_port_picks_the_protocol() {
        assert_eq!(protocol_for(515), Protocol::Lpr);
        assert_eq!(protocol_for(9100), Protocol::Raw);
        assert_eq!(protocol_for(3000), Protocol::Raw);
    }

    /// The bytes on 9100 are the file and nothing else.
    #[test]
    fn raw_sends_the_file_as_it_is() {
        let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let port = listener.local_addr().unwrap().port();
        let server = thread::spawn(move || {
            let (mut socket, _) = listener.accept().unwrap();
            let mut received = Vec::new();
            socket.read_to_end(&mut received).unwrap();
            received
        });
        let sent = send(Ipv4Addr::LOCALHOST, port, Protocol::Raw, "badge.dst", b"DST\x1a\x00\x03").unwrap();
        assert_eq!(sent, 6);
        assert_eq!(server.join().unwrap(), b"DST\x1a\x00\x03");
    }

    /// The LPR job is a queue request, a control file and the design, each
    /// answered by the printer. Real machines check this framing, so the test
    /// checks it byte for byte.
    #[test]
    fn lpr_sends_queue_control_file_then_design() {
        let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let port = listener.local_addr().unwrap().port();
        let design = b"DST\x1a\x00\x03\x00\x01";

        let server = thread::spawn(move || {
            let (mut socket, _) = listener.accept().unwrap();
            socket.set_read_timeout(Some(Duration::from_secs(5))).unwrap();

            // the queue request, and its ack
            let mut line = String::new();
            BufReader::new(&socket).read_line(&mut line).unwrap();
            assert_eq!(line, "\u{2}lp\n");
            socket.write_all(&[0]).unwrap();

            // the control file, checked line by line
            let (name, control) = read_file_of_job(&mut socket);
            assert!(name.starts_with("cfA001"), "{name}");
            let text = String::from_utf8(control).unwrap();
            let lines: Vec<&str> = text.lines().collect();
            assert_eq!(lines.len(), 6, "{text}");
            assert!(lines[0].starts_with('H'), "{text}");
            assert!(lines[1].starts_with("Pyes") || lines[1].starts_with('P'), "{text}");
            assert_eq!(lines[2], "Jbadge.dst");
            assert!(lines[3].starts_with("fdfA001"), "{text}");
            assert!(lines[4].starts_with("UdfA001"), "{text}");
            assert_eq!(lines[5], "Nbadge.dst");
            socket.write_all(&[0]).unwrap();

            // the design, under the name the control file gave
            let (name, data) = read_file_of_job(&mut socket);
            assert!(name.starts_with("dfA001"), "{name}");
            // the control file names the data file with an `f` in front
            assert_eq!(lines[3], format!("f{name}"), "{text}");
            assert_eq!(data, design.to_vec());
            socket.write_all(&[0]).unwrap();
        });

        let sent = send(Ipv4Addr::LOCALHOST, port, Protocol::Lpr, "badge.dst", design).unwrap();
        assert_eq!(sent, design.len());
        server.join().unwrap();
    }

    /// Reads `\x02<length> <name>\n`, then that many bytes, then the \0 that
    /// ends the file.
    fn read_file_of_job(socket: &mut TcpStream) -> (String, Vec<u8>) {
        let mut head = Vec::new();
        let mut byte = [0u8; 1];
        while socket.read_exact(&mut byte).is_ok() {
            if byte[0] == b'\n' {
                break;
            }
            head.push(byte[0]);
        }
        assert_eq!(head.first(), Some(&2), "a file header starts with a 2");
        let text = String::from_utf8(head[1..].to_vec()).unwrap();
        let (length, name) = text.split_once(' ').unwrap();
        let length: usize = length.parse().unwrap();
        let mut body = vec![0u8; length];
        socket.read_exact(&mut body).unwrap();
        let mut end = [0u8; 1];
        socket.read_exact(&mut end).unwrap();
        assert_eq!(end[0], 0, "a file ends with a zero byte");
        (name.to_string(), body)
    }

    /// A refusal is reported, not ignored.
    #[test]
    fn a_refused_step_is_an_error() {
        let listener = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let port = listener.local_addr().unwrap().port();
        thread::spawn(move || {
            let (mut socket, _) = listener.accept().unwrap();
            let mut line = String::new();
            BufReader::new(&socket).read_line(&mut line).unwrap();
            socket.write_all(&[1]).unwrap();
        });
        let error = send(Ipv4Addr::LOCALHOST, port, Protocol::Lpr, "badge.dst", b"DST").unwrap_err();
        assert!(error.contains("refused"), "{error}");
    }

    /// A job name cannot break out of its control-file line.
    #[test]
    fn a_job_name_keeps_to_one_line() {
        assert_eq!(job_name_for_wire("badge\nNbad\n"), "badgeNbad");
        assert_eq!(job_name_for_wire("   "), "design.dst");
    }
}
