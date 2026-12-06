//! The protocol the machine actually speaks on TCP 222 (what EMB link uses).
//!
//! A capture of EMB link 2.4 talking to a Ricoma-class controller shows a
//! simple request/response protocol: every message is a 50-byte header (a
//! 16-bit opcode, a length, an index, a name, a transaction byte) followed by
//! the payload, and every command is its own connection.
//!
//! Only the two commands EMB link was seen to use are implemented — the design
//! list (`0x0008` → `0x0009`) and an upload in 1 KiB blocks (`0x0000` →
//! `0x0004`). Reading a design back and deleting one use commands the capture
//! does not contain, and nothing here guesses at them.

use std::io::{Read, Write};
use std::net::{Ipv4Addr, SocketAddr, TcpStream};
use std::time::Duration;

/// The port the controller answers on.
pub const PORT: u16 = 222;

const HEADER: usize = 50;
/// An upload's data per block: the capture shows 1024 bytes, then a short last block.
const BLOCK: usize = 1024;
/// The characters a name field holds, with the dot dropped: `Mountain.dst` goes
/// on as `Mountaindst`.
const NAME_FIELD: usize = 16;
const CONNECT_TIMEOUT: Duration = Duration::from_secs(6);
const IO_TIMEOUT: Duration = Duration::from_secs(10);

const OP_HELLO: u16 = 0x000c;
const OP_LIST: u16 = 0x0008;
const OP_LIST_REPLY: u16 = 0x0009;
const OP_BLOCK: u16 = 0x0000;
const OP_BLOCK_ACK: u16 = 0x0004;

/// One design stored on the machine.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Design {
    /// As the machine lists it (`noora.DST`).
    pub name: String,
    /// Its slot number on the machine, 0-based.
    pub index: u8,
    /// Bytes, as the machine reports them.
    pub size: u32,
}

/// What became of a design that was uploaded: the name the machine stored it
/// under (renamed when that name was taken), and how many blocks it took.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Sent {
    pub name: String,
    pub blocks: usize,
    pub renamed: bool,
}

/// A 50-byte request header: opcode, then `length` at byte 6, `index` at 8,
/// `name` at 13, `extra` at 29 and the transaction byte at 32 — the layout
/// every captured frame uses.
fn header(opcode: u16, length: u16, index: u32, name: &str, extra: u8, txn: u8) -> Vec<u8> {
    let mut out = vec![0u8; HEADER];
    out[0..2].copy_from_slice(&opcode.to_be_bytes());
    out[6..8].copy_from_slice(&length.to_be_bytes());
    out[8..12].copy_from_slice(&index.to_be_bytes());
    out[12] = if name.is_empty() { 0 } else { 1 };
    let bytes: Vec<u8> = name.bytes().filter(|b| *b != b'.').take(NAME_FIELD).collect();
    out[13..13 + bytes.len()].copy_from_slice(&bytes);
    out[29] = extra;
    out[32] = txn;
    out
}

/// The header of a command with nothing but its opcode and transaction byte.
fn simple(opcode: u16, txn: u8) -> Vec<u8> {
    let mut out = vec![0u8; HEADER];
    out[0..2].copy_from_slice(&opcode.to_be_bytes());
    out[12] = 1;
    out[32] = txn;
    out
}

fn connect(ip: Ipv4Addr) -> Result<TcpStream, String> {
    let stream = TcpStream::connect_timeout(&SocketAddr::from((ip, PORT)), CONNECT_TIMEOUT).map_err(|e| format!("cannot reach {ip}:{PORT}: {e}"))?;
    let _ = stream.set_read_timeout(Some(IO_TIMEOUT));
    let _ = stream.set_write_timeout(Some(IO_TIMEOUT));
    Ok(stream)
}

/// Read one header, then as many more bytes as its length field asks for.
fn reply(stream: &mut TcpStream) -> Result<Vec<u8>, String> {
    let mut head = [0u8; HEADER];
    stream.read_exact(&mut head).map_err(|e| format!("the machine did not answer: {e}"))?;
    let length = u16::from_be_bytes([head[6], head[7]]) as usize;
    let mut body = vec![0u8; length];
    if length > 0 {
        stream.read_exact(&mut body).map_err(|e| format!("the machine stopped after {} bytes: {e}", HEADER))?;
    }
    let mut out = head.to_vec();
    out.extend_from_slice(&body);
    Ok(out)
}

/// Every design the machine has stored.
pub fn list(ip: Ipv4Addr) -> Result<Vec<Design>, String> {
    let mut stream = connect(ip)?;
    stream.write_all(&simple(OP_HELLO, 1)).map_err(|e| format!("the machine did not take the request: {e}"))?;
    stream.write_all(&simple(OP_LIST, 2)).map_err(|e| format!("the machine did not take the request: {e}"))?;
    stream.flush().map_err(|e| format!("the machine did not take the request: {e}"))?;
    let answer = reply(&mut stream)?;
    let opcode = u16::from_be_bytes([answer[0], answer[1]]);
    if opcode != OP_LIST_REPLY {
        return Err(format!("the machine answered 0x{opcode:04x} instead of its design list"));
    }
    Ok(parse_listing(&answer))
}

/// The entries of a `0x0009` answer: a header, then 20 bytes each — a 16-byte
/// name (NUL-padded, its last byte the slot number) and a 16-bit size.
fn parse_listing(answer: &[u8]) -> Vec<Design> {
    if answer.len() < HEADER + 2 {
        return Vec::new();
    }
    let count = answer[14] as usize;
    let body = &answer[HEADER..];
    let mut out = Vec::new();
    for slot in 0..count {
        let start = slot * 20;
        let Some(entry) = body.get(start..start + 20) else {
            break;
        };
        let name: String = entry[..16].iter().take_while(|b| **b != 0).map(|b| *b as char).collect();
        if name.trim().is_empty() {
            continue;
        }
        let size = u16::from_be_bytes([entry[16], entry[17]]) as u32;
        out.push(Design { name: name.trim().to_string(), index: slot as u8, size });
    }
    out
}

/// Send one design, in 1 KiB blocks, each block its own connection, each acked
/// by the machine. Returns the number of blocks it accepted.
pub fn send(ip: Ipv4Addr, name: &str, bytes: &[u8]) -> Result<usize, String> {
    if bytes.is_empty() {
        return Err("the design has no bytes to send".into());
    }
    if bytes.len() > u16::MAX as usize {
        return Err(format!("{} bytes is more than this machine takes in one design", bytes.len()));
    }
    let blocks = bytes.len().div_ceil(BLOCK);
    let mut txn: u8 = 0x2a;
    for (n, chunk) in bytes.chunks(BLOCK).enumerate() {
        let index = (n + 1) as u32;
        let mut frame = header(OP_BLOCK, bytes.len() as u16, index, name, 0x04, txn);
        frame.extend_from_slice(chunk);
        let mut stream = connect(ip)?;
        stream.write_all(&frame).map_err(|e| format!("the machine stopped taking the design at block {index}: {e}"))?;
        stream.flush().map_err(|e| format!("the machine stopped taking the design at block {index}: {e}"))?;
        let answer = reply(&mut stream)?;
        let opcode = u16::from_be_bytes([answer[0], answer[1]]);
        if opcode != OP_BLOCK_ACK || u32::from_be_bytes([answer[8], answer[9], answer[10], answer[11]]) != index {
            return Err(format!("the machine refused block {index} of {blocks} (it answered 0x{opcode:04x})"));
        }
        txn = txn.wrapping_add(1);
    }
    Ok(blocks)
}

/// The name a design goes on under when the machine already holds one like it:
/// `badge.dst`, then `badge_2.dst`, `badge_3.dst` …
///
/// EMB link can only list and upload, so a clash is settled by a new name
/// rather than an overwrite — the machine has no command to replace or delete.
/// The name field holds 16 characters with the dot dropped, so the stem gives
/// way to the suffix and the extension is kept.
pub fn unique_name(existing: &[Design], wanted: &str) -> String {
    let (stem, ext) = split_name(wanted);
    // The machine compares what its 16-character field holds, so a name longer
    // than the field is a clash with the name it is cut down to.
    let taken: Vec<String> = existing.iter().map(|design| field(&design.name)).collect();
    let room = NAME_FIELD.saturating_sub(ext.chars().count());
    let wanted = if ext.is_empty() { stem.clone() } else { format!("{stem}.{ext}") };
    for attempt in 1..=9999 {
        let name = if attempt == 1 {
            wanted.clone()
        } else {
            let suffix = format!("_{attempt}");
            let keep = room.saturating_sub(suffix.chars().count()).max(1);
            let base: String = stem.chars().take(keep).collect();
            if ext.is_empty() {
                format!("{base}{suffix}")
            } else {
                format!("{base}{suffix}.{ext}")
            }
        };
        if !taken.contains(&field(&name)) {
            return name;
        }
    }
    format!("{stem}.{ext}")
}

/// Send a design, under a free name when the machine already has that one.
pub fn send_unique(ip: Ipv4Addr, name: &str, bytes: &[u8]) -> Result<Sent, String> {
    let designs = list(ip)?;
    let chosen = unique_name(&designs, name);
    let renamed = field(&chosen) != field(name);
    let blocks = send(ip, &chosen, bytes)?;
    Ok(Sent { name: chosen, blocks, renamed })
}

/// `C:\x\badge.dst` is the caller's business: only the stem and extension count.
fn split_name(name: &str) -> (String, String) {
    let name = name.trim().rsplit(['/', '\\']).next().unwrap_or(name).trim();
    match name.rsplit_once('.') {
        Some((stem, ext)) if !stem.is_empty() && !ext.is_empty() => (stem.to_string(), ext.to_string()),
        _ => (name.to_string(), String::new()),
    }
}

/// How a machine name is compared: the dot the field drops, the case a machine
/// may store differently, and stray spaces do not make two designs different.
fn normalize(name: &str) -> String {
    name.chars().filter(|c| *c != '.' && !c.is_whitespace()).flat_map(char::to_lowercase).collect()
}

/// The name as the machine stores it: no dot, sixteen characters at most.
fn field(name: &str) -> String {
    normalize(name).chars().take(NAME_FIELD).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The list request is the 50-byte frame the capture shows.
    #[test]
    fn the_list_request_is_the_captured_frame() {
        assert_eq!(
            simple(OP_LIST, 2),
            vec![
                0x00, 0x08, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
                0, 0, 0, 0
            ]
        );
    }

    /// An upload block carries the whole design's length, its block number and
    /// the name without the dot, as EMB link sends them.
    #[test]
    fn an_upload_block_matches_the_captured_header() {
        let f = header(OP_BLOCK, 39580, 1, "Mountain.dst", 0x04, 0x2a);
        assert_eq!(f.len(), HEADER);
        assert_eq!(&f[0..2], &[0x00, 0x00]);
        assert_eq!(u16::from_be_bytes([f[6], f[7]]), 39580);
        assert_eq!(u32::from_be_bytes([f[8], f[9], f[10], f[11]]), 1);
        assert_eq!(f[12], 1);
        assert_eq!(&f[13..24], b"Mountaindst");
        assert_eq!(f[29], 0x04);
        assert_eq!(f[32], 0x2a);
    }

    /// The listing answer parses to the names, slots and sizes the machine sent.
    #[test]
    fn a_listing_answer_reads_back() {
        let mut answer = vec![0u8; HEADER];
        answer[0..2].copy_from_slice(&OP_LIST_REPLY.to_be_bytes());
        answer[6..8].copy_from_slice(&40u16.to_be_bytes());
        answer[14] = 2;
        let mut body = vec![0u8; 40];
        body[..9].copy_from_slice(b"noora.DST");
        body[16..18].copy_from_slice(&2973u16.to_be_bytes());
        body[20..23].copy_from_slice(b"new");
        body[36..38].copy_from_slice(&12617u16.to_be_bytes());
        answer.extend_from_slice(&body);
        let designs = parse_listing(&answer);
        assert_eq!(designs.len(), 2);
        assert_eq!(designs[0], Design { name: "noora.DST".into(), index: 0, size: 2973 });
        assert_eq!(designs[1], Design { name: "new".into(), index: 1, size: 12617 });
    }

    /// A name longer than the field, or with a dot, still fits the frame.
    #[test]
    fn a_long_name_is_cut_to_the_field() {
        let f = header(OP_BLOCK, 10, 1, "a.very.long.design.name.dst", 0x04, 1);
        assert_eq!(f.len(), HEADER);
        assert_eq!(&f[13..29], b"averylongdesignn");
    }

    fn design(name: &str) -> Design {
        Design { name: name.into(), index: 0, size: 1 }
    }

    /// A free name is used as it is.
    #[test]
    fn a_name_that_is_free_goes_on_as_it_is() {
        assert_eq!(unique_name(&[], "badge.dst"), "badge.dst");
        assert_eq!(unique_name(&[design("noora.DST")], "badge.dst"), "badge.dst");
    }

    /// A name the machine already holds gets the next free number instead.
    #[test]
    fn a_taken_name_is_numbered() {
        let machine = [design("badge.dst")];
        assert_eq!(unique_name(&machine, "badge.dst"), "badge_2.dst");
        let machine = [design("badge.dst"), design("badge_2.dst")];
        assert_eq!(unique_name(&machine, "badge.dst"), "badge_3.dst");
    }

    /// The machine's names are compared the way the machine stores them.
    #[test]
    fn a_name_is_compared_without_its_dot_or_case() {
        let machine = [design("Mountain.DST")];
        assert_eq!(unique_name(&machine, "mountain.dst"), "mountain_2.dst");
    }

    /// The name has to survive the 16-character field with the dot dropped.
    #[test]
    fn a_long_name_is_shortened_to_fit_the_field() {
        let machine = [design("averylongdesign.dst")];
        let name = unique_name(&machine, "averylongdesign.dst");
        assert_eq!(name, "averylongde_2.dst");
        assert!(name.replace('.', "").chars().count() <= 16, "{name}");
    }
}
