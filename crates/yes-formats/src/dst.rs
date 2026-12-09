//! Tajima DST reader/writer.
//!
//! Ported from pystitch, Ink/Stitch's embroidery file library (MIT, Copyright (c) 2018 Tatarize
//! and the Ink/Stitch contributors)
//! (`DstWriter.py`, `DstReader.py`).
//!
//! DST stores 3-byte records with balanced-ternary deltas in 0.1 mm, y up.
//! There is no trim command: trims are written as a jump sequence
//! (+2,+2), (-4,-4), (+2,+2) and recognised on read as three consecutive jumps.

use crate::cmd;
use crate::encoder::{check_count, check_extent, encode, Cmd, EncodeSettings, Encoded, Rec};
use crate::io::ByteWriter;
use crate::raw::RawPattern;
use crate::{Error, Pattern, Stitch, Thread, WriteOptions};

pub(crate) const SETTINGS: EncodeSettings = EncodeSettings { max_stitch: 121, max_jump: 121, full_jump: true };
const HEADER_SIZE: usize = 512;
/// Number of jumps a trim is written as (pystitch `trim_at`).
const TRIM_AT: usize = 3;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Kind {
    Stitch,
    Jump,
    ColorChange,
    End,
}

/// Encodes one record. `dx`, `dy` are in 0.1 mm with y **down**; the y flip happens here.
/// Values outside ±121 cannot be represented and are clamped.
pub(crate) fn encode_record(dx: i32, dy: i32, kind: Kind) -> [u8; 3] {
    let mut x = dx.clamp(-121, 121);
    let mut y = (-dy).clamp(-121, 121);
    let (mut b0, mut b1, mut b2) = (0u8, 0u8, 0u8);
    match kind {
        Kind::ColorChange => return [0, 0, 0b1100_0011],
        Kind::End => return [0, 0, 0b1111_0011],
        Kind::Jump => b2 |= 1 << 7,
        Kind::Stitch => {}
    }
    b2 |= 0b11;
    // (threshold, weight, byte index, bit for positive, bit for negative)
    let x_digits: [(i32, usize, u8, u8); 5] = [(81, 2, 2, 3), (27, 1, 2, 3), (9, 0, 2, 3), (3, 1, 0, 1), (1, 0, 0, 1)];
    let y_digits: [(i32, usize, u8, u8); 5] = [(81, 2, 5, 4), (27, 1, 5, 4), (9, 0, 5, 4), (3, 1, 7, 6), (1, 0, 7, 6)];
    let bytes = [&mut b0, &mut b1, &mut b2];
    for &(w, bi, pos, neg) in &x_digits {
        let half = w / 2;
        if x > half {
            *bytes[bi] |= 1 << pos;
            x -= w;
        }
        if x < -half {
            *bytes[bi] |= 1 << neg;
            x += w;
        }
    }
    for &(w, bi, pos, neg) in &y_digits {
        let half = w / 2;
        if y > half {
            *bytes[bi] |= 1 << pos;
            y -= w;
        }
        if y < -half {
            *bytes[bi] |= 1 << neg;
            y += w;
        }
    }
    debug_assert!(x == 0 && y == 0);
    [b0, b1, b2]
}

fn bit(b: u8, pos: u32) -> i32 {
    ((b >> pos) & 1) as i32
}

/// Decodes the x delta (0.1 mm).
pub(crate) fn decode_dx(b0: u8, b1: u8, b2: u8) -> i32 {
    81 * (bit(b2, 2) - bit(b2, 3)) + 27 * (bit(b1, 2) - bit(b1, 3)) + 9 * (bit(b0, 2) - bit(b0, 3)) + 3 * (bit(b1, 0) - bit(b1, 1)) + (bit(b0, 0) - bit(b0, 1))
}

/// Decodes the y delta (0.1 mm), already flipped to y down.
pub(crate) fn decode_dy(b0: u8, b1: u8, b2: u8) -> i32 {
    let y = 81 * (bit(b2, 5) - bit(b2, 4))
        + 27 * (bit(b1, 5) - bit(b1, 4))
        + 9 * (bit(b0, 5) - bit(b0, 4))
        + 3 * (bit(b1, 7) - bit(b1, 6))
        + (bit(b0, 7) - bit(b0, 6));
    -y
}

/// Header-safe label: ASCII printable only, at most 16 characters.
fn label(name: &str) -> String {
    let n: String = name.chars().filter(|c| c.is_ascii() && !c.is_ascii_control()).take(16).collect();
    if n.trim().is_empty() {
        "Untitled".into()
    } else {
        n
    }
}

pub(crate) fn header(e: &Encoded) -> Vec<u8> {
    let (min_x, min_y, max_x, max_y) = e.bounds();
    let mut h = String::new();
    h += &format!("LA:{:<16}\r", label(&e.name));
    h += &format!("ST:{:>7}\r", e.recs.len());
    // colour changes and stops (pystitch)
    h += &format!("CO:{:>3}\r", e.count(Cmd::ColorChange) + e.count(Cmd::Stop));
    // pystitch writes abs() of the y-down bounds for +Y/-Y.
    // The four extents are distances from the origin, not absolute bounds:
    // a design wholly left of the origin has -X but +X is zero (pystitch's
    // abs() writes a positive +X there, which some machine screens reject).
    h += &format!("+X:{:>5}\r", max_x.max(0));
    h += &format!("-X:{:>5}\r", min_x.min(0).abs());
    h += &format!("+Y:{:>5}\r", max_y.max(0));
    h += &format!("-Y:{:>5}\r", min_y.min(0).abs());
    let (ax, ay) = e.recs.last().map_or((0, 0), |r| (r.x, -r.y));
    h += &format!("AX:{}{:>5}\r", if ax >= 0 { '+' } else { '-' }, ax.abs());
    h += &format!("AY:{}{:>5}\r", if ay >= 0 { '+' } else { '-' }, ay.abs());
    h += &format!("MX:+{:>5}\r", 0);
    h += &format!("MY:+{:>5}\r", 0);
    h += &format!("PD:{:>6}\r", "******");
    let mut out = h.into_bytes();
    out.push(0x1A);
    if out.len() < HEADER_SIZE {
        out.fill(b' ', HEADER_SIZE - out.len());
    }
    out.truncate(HEADER_SIZE);
    out
}

/// The DST / TBF header's fixed-width text fields (`ST:%7d`, `CO:%3d`, `+X:%5d`, …):
/// a wider number would shift every later field.
pub(crate) fn check_header(format: &str, e: &Encoded, color_changes: usize) -> Result<(), Error> {
    check_count(format, e.recs.len(), 9_999_999, "stitch records")?;
    check_count(format, color_changes, 999, "colour changes and stops")?;
    let (min_x, min_y, max_x, max_y) = e.bounds();
    // AX / AY (the last position) lie within the bounds.
    check_extent(format, &[min_x, min_y, max_x, max_y], -99_999, 99_999)
}

pub(crate) fn write(p: &Pattern, opts: &WriteOptions) -> Result<Vec<u8>, Error> {
    let encoded = encode(p, SETTINGS, opts.long_stitch_as_jumps);
    let trim = trim_offsets(opts);
    // Header counts and extents describe the records the machine will read.
    // A logical trim is one record in the encoder but becomes a run of jump
    // records here, so expand every trim before writing the header.
    let mut recs = Vec::with_capacity(encoded.recs.len() + trim.len());
    let (mut xx, mut yy) = (0i32, 0i32);
    for r in &encoded.recs {
        if r.cmd == Cmd::Trim {
            for &(dx, dy) in &trim {
                xx += dx;
                yy += dy;
                recs.push(Rec { x: xx, y: yy, cmd: Cmd::Jump });
            }
        } else {
            recs.push(*r);
            xx = r.x;
            yy = r.y;
        }
    }
    let e = Encoded { recs, threads: encoded.threads, name: encoded.name };
    check_header("DST", &e, e.count(Cmd::ColorChange) + e.count(Cmd::Stop))?;
    let mut out = header(&e);
    let (mut xx, mut yy) = (0i32, 0i32);
    for r in &e.recs {
        let dx = r.x - xx;
        let dy = r.y - yy;
        xx = r.x;
        yy = r.y;
        match r.cmd {
            Cmd::Stitch => out.extend_from_slice(&encode_record(dx, dy, Kind::Stitch)),
            Cmd::Jump => out.extend_from_slice(&encode_record(dx, dy, Kind::Jump)),
            Cmd::ColorChange | Cmd::Stop => out.extend_from_slice(&encode_record(0, 0, Kind::ColorChange)),
            Cmd::End => out.extend_from_slice(&encode_record(0, 0, Kind::End)),
            // Trims were expanded into jump records above, for the header.
            Cmd::Trim => unreachable!("DST trims are expanded before writing"),
        }
    }
    if opts.dst_terminator {
        out.push(0x1A);
    }
    if opts.dst_pad {
        while !out.len().is_multiple_of(512) {
            out.push(0);
        }
    }
    Ok(out)
}

/// The jump offsets of one trim, in 0.1 mm, for the selected machine profile.
fn trim_offsets(opts: &WriteOptions) -> Vec<(i32, i32)> {
    let n = opts.dst_trim_jumps.clamp(3, 9) | 1;
    let step = (opts.dst_trim_size * 10.0).round().clamp(1.0, 20.0) as i32;
    (0..n)
        .map(|k| {
            let edge = k == 0 || k == n - 1;
            let mag = if edge { step } else { step * 2 };
            let sign = if k % 2 == 0 { 1 } else { -1 };
            (mag * sign, mag * sign)
        })
        .collect()
}

fn parse_hex(s: &str) -> Option<[u8; 3]> {
    let h = s.trim().trim_start_matches('#');
    if h.len() < 6 || !h.is_ascii() {
        return None;
    }
    let v = u32::from_str_radix(&h[..6], 16).ok()?;
    Some([(v >> 16) as u8, (v >> 8) as u8, v as u8])
}

pub(crate) fn read(bytes: &[u8]) -> Result<Pattern, Error> {
    if bytes.len() < 3 {
        return Err(Error::Malformed("DST file too short".into()));
    }
    let mut raw = RawPattern::new();
    read_header(bytes, &mut raw);
    read_stitches(bytes.get(body_start(bytes)..).unwrap_or(&[]), &mut raw);
    Ok(raw.finish())
}

/// A normal DST has a 512-byte header. A damaged file may have been truncated
/// at the header terminator, with its records immediately after that byte; use
/// the first record boundary after a short header's terminator when there is
/// one, so the reader can still salvage the stitches.
fn body_start(bytes: &[u8]) -> usize {
    if bytes.len() >= HEADER_SIZE {
        return HEADER_SIZE;
    }
    bytes.iter().position(|&b| b == 0x1A).map_or(HEADER_SIZE, |at| at + 1)
}

/// Every 3-byte record exactly as the file stores it, in millimetres. Unlike
/// [`read`], a trim run is not folded into a logical trim command: this is what
/// the compare view needs to show two files whose trim profiles differ.
pub fn raw_records(bytes: &[u8]) -> Vec<Stitch> {
    let body = bytes.get(body_start(bytes)..).unwrap_or(&[]);
    let (mut x, mut y) = (0i32, 0i32);
    let mut out = Vec::with_capacity(body.len() / 3);
    for rec in body.as_chunks::<3>().0 {
        let (b0, b1, b2) = (rec[0], rec[1], rec[2]);
        if b2 & 0b1111_0011 == 0b1111_0011 {
            out.push(Stitch::new(x as f64 / 10.0, y as f64 / 10.0, cmd::END));
            break;
        }
        x += decode_dx(b0, b1, b2);
        y += decode_dy(b0, b1, b2);
        let flags = if b2 & 0b1100_0011 == 0b1100_0011 {
            cmd::COLOR_CHANGE
        } else if b2 & 0b1000_0011 == 0b1000_0011 {
            cmd::JUMP
        } else {
            0
        };
        out.push(Stitch::new(x as f64 / 10.0, y as f64 / 10.0, flags));
    }
    out
}

/// The fixed-width fields of a DST header, as read. A field is `None` when
/// the header does not carry it (a short or damaged header).
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DstHeader {
    pub label: String,
    pub stitch_count: Option<i32>,
    pub color_changes: Option<i32>,
    pub plus_x: Option<i32>,
    pub minus_x: Option<i32>,
    pub plus_y: Option<i32>,
    pub minus_y: Option<i32>,
    pub ax: Option<i32>,
    pub ay: Option<i32>,
}

/// What a DST file says about itself and what its records actually contain.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DstInspection {
    pub header: DstHeader,
    pub header_bytes: usize,
    /// Three-byte records before the end record (the end record included).
    pub actual_records: usize,
    pub color_changes: usize,
    pub has_end: bool,
    /// Bytes after the end record (padding, a Wilcom terminator, or damage).
    pub trailing_bytes: usize,
    pub actual_min_x: i32,
    pub actual_min_y: i32,
    pub actual_max_x: i32,
    pub actual_max_y: i32,
    pub warnings: Vec<String>,
}

fn header_value(line: &str) -> Option<(&str, &str)> {
    let line = line.trim();
    if line.len() < 3 || !line.is_char_boundary(2) || !line.is_char_boundary(3) {
        return None;
    }
    Some((line[..2].trim(), line[3..].trim()))
}

fn header_number(line: &str) -> Option<i32> {
    let s = line.trim();
    let (sign, rest) = match s.strip_prefix('-') {
        Some(rest) => (-1, rest),
        None => (1, s.strip_prefix('+').unwrap_or(s)),
    };
    let digits: String = rest.chars().filter(|c| c.is_ascii_digit()).collect();
    digits.parse::<i32>().ok().map(|n| n * sign)
}

/// Parse a DST header and compare it with the record body. Never fails: a
/// short header, a missing end record, trailing bytes and a record count that
/// disagrees with the header are reported in `warnings` so a reader can open
/// the file and let the user decide what to keep.
pub fn inspect(bytes: &[u8]) -> DstInspection {
    let header_bytes = bytes.len().min(HEADER_SIZE);
    let mut header = DstHeader {
        label: String::new(),
        stitch_count: None,
        color_changes: None,
        plus_x: None,
        minus_x: None,
        plus_y: None,
        minus_y: None,
        ax: None,
        ay: None,
    };
    for line in bytes[..header_bytes].split(|&b| b == b'\r' || b == b'\n') {
        let Ok(line) = std::str::from_utf8(line) else { continue };
        let Some((key, value)) = header_value(line) else { continue };
        match key {
            "LA" => header.label = value.to_string(),
            "ST" => header.stitch_count = header_number(value),
            "CO" => header.color_changes = header_number(value),
            "+X" => header.plus_x = header_number(value),
            "-X" => header.minus_x = header_number(value),
            "+Y" => header.plus_y = header_number(value),
            "-Y" => header.minus_y = header_number(value),
            "AX" => header.ax = header_number(value),
            "AY" => header.ay = header_number(value),
            _ => {}
        }
    }
    let body = bytes.get(HEADER_SIZE..).unwrap_or(&[]);
    let full_records = body.len() / 3;
    let (mut x, mut y) = (0i32, 0i32);
    let (mut min_x, mut min_y, mut max_x, mut max_y) = (0i32, 0i32, 0i32, 0i32);
    let mut color_changes = 0usize;
    let mut end_at = None;
    for i in 0..full_records {
        let (b0, b1, b2) = (body[i * 3], body[i * 3 + 1], body[i * 3 + 2]);
        if b2 & 0b1111_0011 == 0b1111_0011 {
            end_at = Some(i);
            break;
        }
        x += decode_dx(b0, b1, b2);
        y += decode_dy(b0, b1, b2);
        min_x = min_x.min(x);
        min_y = min_y.min(y);
        max_x = max_x.max(x);
        max_y = max_y.max(y);
        if b2 & 0b1111_0011 == 0b1100_0011 {
            color_changes += 1;
        }
    }
    let actual_records = end_at.map_or(full_records, |n| n + 1);
    let trailing_bytes = if let Some(n) = end_at { body.len().saturating_sub((n + 1) * 3) } else { body.len() % 3 };
    let mut warnings = Vec::new();
    if header_bytes < HEADER_SIZE {
        warnings.push(format!("Header is truncated to {} bytes, not the DST's {}", header_bytes, HEADER_SIZE));
    }
    if end_at.is_none() && (full_records > 0 || header_bytes >= HEADER_SIZE) {
        warnings.push("No end-of-file record; the reader stops after the last complete record".into());
    }
    if end_at.is_none() && body.len() % 3 != 0 {
        warnings.push(format!("Stitch data has {} trailing byte{} that do not form a record", body.len() % 3, if body.len() % 3 == 1 { "" } else { "s" }));
    }
    if let Some(n) = header.stitch_count {
        if n as usize != actual_records {
            warnings.push(format!("Header ST says {n} records; {actual_records} were found before the end record"));
        }
    }
    if let Some(n) = header.color_changes {
        if n as usize != color_changes {
            warnings.push(format!("Header CO says {n} colour changes; {color_changes} were found"));
        }
    }
    for (name, declared, actual) in [
        ("+X", header.plus_x, max_x.max(0)),
        ("-X", header.minus_x, min_x.min(0).abs()),
        ("+Y", header.plus_y, max_y.max(0)),
        ("-Y", header.minus_y, min_y.min(0).abs()),
    ] {
        if let Some(n) = declared {
            if n != actual {
                warnings.push(format!("Header {name} says {n}; the records reach {actual}"));
            }
        }
    }
    if trailing_bytes > 0 {
        let tail = &body[body.len().saturating_sub(trailing_bytes)..];
        if tail.iter().any(|&b| b != 0 && b != b' ' && b != 0x1A) {
            warnings.push(format!("{trailing_bytes} trailing byte{} after the end record", if trailing_bytes == 1 { "" } else { "s" }));
        }
    }
    DstInspection {
        header,
        header_bytes,
        actual_records,
        color_changes,
        has_end: end_at.is_some(),
        trailing_bytes,
        actual_min_x: min_x,
        actual_min_y: min_y,
        actual_max_x: max_x,
        actual_max_y: max_y,
        warnings,
    }
}

/// pystitch `dst_read_header`: name and `TC` thread lines of the 512-byte header
/// (also used by DSB and DSZ).
pub(crate) fn read_header(bytes: &[u8], raw: &mut RawPattern) {
    let header = &bytes[..bytes.len().min(HEADER_SIZE)];
    for line in header.split(|&b| b == b'\r' || b == b'\n') {
        let Ok(line) = std::str::from_utf8(line) else {
            continue;
        };
        let line = line.trim();
        if line.len() <= 3 || !line.is_char_boundary(2) || !line.is_char_boundary(3) {
            continue;
        }
        let (prefix, value) = (line[..2].trim(), line[3..].trim());
        match prefix {
            "LA" => raw.name = value.to_string(),
            "TC" => {
                let parts: Vec<&str> = value.split(',').map(str::trim).collect();
                if let Some(rgb) = parts.first().and_then(|h| parse_hex(h)) {
                    raw.threads.push(Thread {
                        rgb,
                        name: parts.get(1).unwrap_or(&"").to_string(),
                        code: parts.get(2).unwrap_or(&"").to_string(),
                        brand: String::new(),
                    });
                }
            }
            _ => {}
        }
    }
}

/// pystitch `dst_read_stitches`: the 3-byte records of `body`, then jump runs become trims
/// (also used by TAP and EXY).
pub(crate) fn read_stitches(body: &[u8], raw: &mut RawPattern) {
    let mut sequin_mode = false;
    for rec in body.as_chunks::<3>().0 {
        let (b0, b1, b2) = (rec[0], rec[1], rec[2]);
        let dx = decode_dx(b0, b1, b2);
        let dy = decode_dy(b0, b1, b2);
        if b2 & 0b1111_0011 == 0b1111_0011 {
            break;
        } else if b2 & 0b1100_0011 == 0b1100_0011 {
            raw.color_change();
            if dx != 0 || dy != 0 {
                raw.jump(dx, dy);
            }
        } else if b2 & 0b0100_0011 == 0b0100_0011 {
            // Sequin mode toggle: no sequin support, keep the displacement.
            sequin_mode = !sequin_mode;
            if dx != 0 || dy != 0 {
                raw.jump(dx, dy);
            }
        } else if b2 & 0b1000_0011 == 0b1000_0011 {
            if sequin_mode {
                raw.stitch(dx, dy); // sequin eject is a penetration
            } else {
                raw.jump(dx, dy);
            }
        } else {
            raw.stitch(dx, dy);
        }
    }
    // A trim is any run of jumps that returns to where it started. The standard
    // run is three jumps, but a profile may write five or seven; recognising
    // the net-zero run keeps a trim at the very end of a design from being
    // clipped away before the reader turns jumps into a trim command.
    mark_net_zero_trim_runs(raw);
    raw.interpolate_trims(Some(TRIM_AT), None, true);
}

fn mark_net_zero_trim_runs(raw: &mut RawPattern) {
    let mut i = 0usize;
    while i < raw.recs.len() {
        if raw.recs[i].cmd != Cmd::Jump {
            i += 1;
            continue;
        }
        let start = i;
        let (px, py) = if start == 0 { (0, 0) } else { (raw.recs[start - 1].x, raw.recs[start - 1].y) };
        while i < raw.recs.len() && raw.recs[i].cmd == Cmd::Jump {
            i += 1;
        }
        let count = i - start;
        let (x, y) = (raw.recs[i - 1].x - px, raw.recs[i - 1].y - py);
        if count >= TRIM_AT && x == 0 && y == 0 && (start == 0 || raw.recs[start - 1].cmd != Cmd::Trim) {
            raw.recs.insert(start, Rec { x: px, y: py, cmd: Cmd::Trim });
            i += 1;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{cmd, Stitch};

    #[test]
    fn ternary_encoding_known_values() {
        // Values derived by hand from pystitch's DstWriter.encode_record.
        assert_eq!(encode_record(1, 0, Kind::Stitch), [0x01, 0x00, 0x03]);
        assert_eq!(encode_record(-1, 0, Kind::Stitch), [0x02, 0x00, 0x03]);
        // y down +1 is y up -1: b0 bit 6.
        assert_eq!(encode_record(0, 1, Kind::Stitch), [0x40, 0x00, 0x03]);
        assert_eq!(encode_record(13, 0, Kind::Stitch), [0x05, 0x01, 0x03]);
        assert_eq!(encode_record(121, 0, Kind::Stitch), [0x05, 0x05, 0x07]);
        assert_eq!(encode_record(-121, 0, Kind::Stitch), [0x0A, 0x0A, 0x0B]);
        // y down -50 => y up +50 = 81 - 27 - 3 - 1.
        assert_eq!(encode_record(0, -50, Kind::Stitch), [0x40, 0x50, 0x23]);
        assert_eq!(encode_record(0, 0, Kind::Jump), [0x00, 0x00, 0x83]);
        assert_eq!(encode_record(2, -2, Kind::Jump), [0x42, 0x81, 0x83]);
        assert_eq!(encode_record(0, 0, Kind::ColorChange), [0x00, 0x00, 0xC3]);
        assert_eq!(encode_record(0, 0, Kind::End), [0x00, 0x00, 0xF3]);
    }

    #[test]
    fn ternary_roundtrip_all_deltas() {
        for dx in -121..=121 {
            for dy in [-121, -77, -40, -13, -4, -1, 0, 1, 5, 14, 41, 100, 121] {
                let b = encode_record(dx, dy, Kind::Stitch);
                assert_eq!(decode_dx(b[0], b[1], b[2]), dx);
                assert_eq!(decode_dy(b[0], b[1], b[2]), dy);
                let b = encode_record(dy, dx, Kind::Jump);
                assert_eq!(decode_dx(b[0], b[1], b[2]), dy);
                assert_eq!(decode_dy(b[0], b[1], b[2]), dx);
                assert_eq!(b[2] & 0x83, 0x83);
            }
        }
    }

    #[test]
    fn header_fields() {
        let p = Pattern {
            stitches: vec![
                Stitch::new(-5.0, -3.0, 0),
                Stitch::new(5.0, -3.0, 0),
                Stitch::new(5.0, 4.0, 0),
                Stitch::new(5.0, 4.0, cmd::COLOR_CHANGE),
                Stitch::new(-2.0, 4.0, 0),
                Stitch::new(-2.0, 4.0, cmd::END),
            ],
            threads: vec![],
            name: "Test design".into(),
        };
        let bytes = write(&p, &WriteOptions::default()).unwrap();
        assert_eq!(bytes.len() % 3, 512 % 3);
        let h = &bytes[..512];
        let text = String::from_utf8_lossy(h);
        let lines: Vec<&str> = text.split('\r').collect();
        assert_eq!(lines[0], "LA:Test design     ");
        // records (Ink/Stitch's full jump: a jump to the exact point before the
        // first stitch of a block): jump(-50,-30), stitch(0,0), stitch(100,0),
        // stitch(0,70), color change, jump(-70,0), stitch(0,0), end => 8.
        assert_eq!(lines[1], "ST:      8");
        assert_eq!(lines[2], "CO:  1");
        assert_eq!(lines[3], "+X:   50");
        assert_eq!(lines[4], "-X:   50");
        assert_eq!(lines[5], "+Y:   40");
        assert_eq!(lines[6], "-Y:   30");
        assert_eq!(lines[7], "AX:-   20");
        assert_eq!(lines[8], "AY:-   40");
        assert_eq!(lines[9], "MX:+    0");
        assert_eq!(lines[10], "MY:+    0");
        assert_eq!(lines[11], "PD:******");
        assert_eq!(lines[12].as_bytes()[0], 0x1A);
        assert!(h[h.iter().position(|&b| b == 0x1A).unwrap() + 1..].iter().all(|&b| b == b' '));
        assert_eq!(&bytes[bytes.len() - 3..], &[0, 0, 0xF3]);
    }

    #[test]
    fn header_label_is_exactly_sixteen_characters() {
        let p = Pattern { stitches: vec![Stitch::new(0.0, 0.0, 0)], name: "A badge with a much longer name".into(), ..Default::default() };
        let bytes = write(&p, &WriteOptions::default()).unwrap();
        let text = String::from_utf8_lossy(&bytes[..20]);
        assert_eq!(text, "LA:A badge with a m\r");
        assert_eq!(&bytes[3..19], b"A badge with a m");
        assert_eq!(bytes[19], b'\r');
    }

    #[test]
    fn raw_records_keep_the_trim_jump_run() {
        let p = Pattern {
            stitches: vec![Stitch::new(0.0, 0.0, 0), Stitch::new(5.0, 0.0, 0), Stitch::new(5.0, 0.0, cmd::TRIM), Stitch::new(10.0, 0.0, 0)],
            ..Default::default()
        };
        let bytes = write(&p, &WriteOptions::default()).unwrap();
        let raw = raw_records(&bytes);
        let jumps = raw.iter().filter(|s| s.flags & cmd::JUMP != 0).count();
        assert!(jumps >= 3, "the standard trim profile stays its raw jump records; got {jumps}");
        assert!(raw.iter().all(|s| s.flags & cmd::TRIM == 0), "raw records only carry DST's real commands");
    }

    #[test]
    fn header_only_file_reports_its_counts_and_missing_end() {
        let p = Pattern { stitches: vec![Stitch::new(1.0, 1.0, 0)], ..Default::default() };
        let bytes = write(&p, &WriteOptions::default()).unwrap();
        let report = inspect(&bytes[..HEADER_SIZE]);
        assert!(!report.has_end);
        assert!(report.warnings.iter().any(|w| w.contains("Header ST says")), "{:?}", report.warnings);
        assert!(report.warnings.iter().any(|w| w.contains("No end-of-file record")), "{:?}", report.warnings);
    }

    #[test]
    fn reader_salvages_records_after_a_truncated_header_terminator() {
        let p = Pattern { stitches: vec![Stitch::new(0.0, 0.0, 0), Stitch::new(2.0, 0.0, 0)], ..Default::default() };
        let bytes = write(&p, &WriteOptions::default()).unwrap();
        let cut = bytes.iter().position(|&b| b == 0x1A).unwrap() + 1;
        let mut damaged = bytes[..cut].to_vec();
        damaged.extend_from_slice(&bytes[HEADER_SIZE..]);
        let read_back = read(&damaged).unwrap();
        assert_eq!(read_back.stitches.len(), p.stitches.len() + 1, "the end record is present");
        assert!(read_back.stitches.iter().any(|s| (s.x - 2.0).abs() < 1e-9));
    }

    #[test]
    fn trim_is_three_jumps() {
        let p = Pattern {
            stitches: vec![
                Stitch::new(0.0, 0.0, 0),
                Stitch::new(1.0, 0.0, 0),
                Stitch::new(1.0, 0.0, cmd::TRIM),
                Stitch::new(3.0, 0.0, cmd::JUMP),
                Stitch::new(3.0, 0.0, 0),
            ],
            ..Default::default()
        };
        let bytes = write(&p, &WriteOptions::default()).unwrap();
        let body = &bytes[512..];
        // stitch(0,0), stitch(10,0), 3 trim jumps, jump(20,0), stitch(0,0), end
        assert_eq!(body.len(), 8 * 3);
        assert_eq!(&body[6..9], &encode_record(2, 2, Kind::Jump));
        assert_eq!(&body[9..12], &encode_record(-4, -4, Kind::Jump));
        assert_eq!(&body[12..15], &encode_record(2, 2, Kind::Jump));
        let back = read(&bytes).unwrap();
        let flags: Vec<u8> = back.stitches.iter().map(|s| s.flags).collect();
        assert_eq!(flags, vec![0, 0, cmd::TRIM, cmd::JUMP, 0, cmd::END]);
        let report = inspect(&bytes);
        assert_eq!(report.header.stitch_count, Some(report.actual_records as i32));
        assert!(report.warnings.is_empty(), "{:?}", report.warnings);
    }

    #[test]
    fn header_extents_are_distances_not_absolute_bounds() {
        let p = Pattern { stitches: vec![Stitch::new(-10.0, -5.0, 0), Stitch::new(-2.0, -1.0, 0)], ..Default::default() };
        let bytes = write(&p, &WriteOptions::default()).unwrap();
        let text = String::from_utf8_lossy(&bytes[..512]);
        assert!(text.contains("+X:    0"), "{text}");
        assert!(text.contains("-X:  100"), "{text}");
        assert!(text.contains("+Y:    0"), "{text}");
        assert!(text.contains("-Y:   50"), "{text}");
    }

    #[test]
    fn full_record_round_trip_is_stable() {
        let p = Pattern {
            stitches: vec![Stitch::new(0.0, 0.0, 0), Stitch::new(1.0, 0.0, 0), Stitch::new(1.0, 0.0, cmd::COLOR_CHANGE), Stitch::new(2.0, 0.0, 0)],
            threads: vec![Thread::from_rgb([1, 2, 3]), Thread::from_rgb([4, 5, 6])],
            name: "Round trip".into(),
        };
        let first = read(&write(&p, &WriteOptions::default()).unwrap()).unwrap();
        let second = read(&write(&first, &WriteOptions::default()).unwrap()).unwrap();
        assert_eq!(first, second);
        assert_eq!(first.stitches.iter().filter(|s| s.is_penetration()).count(), 3);
    }

    #[test]
    fn configurable_trim_profile_and_reader() {
        let p = Pattern {
            stitches: vec![Stitch::new(0.0, 0.0, 0), Stitch::new(5.0, 0.0, 0), Stitch::new(5.0, 0.0, cmd::TRIM), Stitch::new(10.0, 0.0, 0)],
            ..Default::default()
        };
        let opts = WriteOptions { dst_trim_jumps: 5, dst_trim_size: 0.6, ..Default::default() };
        let bytes = write(&p, &opts).unwrap();
        let body = &bytes[512..];
        let jumps = body.as_chunks::<3>().0.iter().filter(|r| r[2] & 0x83 == 0x83 && r[2] != 0xF3).count();
        assert_eq!(jumps, 6); // five trim jumps plus the jump to the next stitch run
        let back = read(&bytes).unwrap();
        assert!(back.stitches.iter().any(|s| s.flags & cmd::TRIM != 0));
    }

    #[test]
    fn command_records_are_written_at_the_needle_position() {
        let p = Pattern {
            stitches: vec![Stitch::new(0.0, 0.0, 0), Stitch::new(5.0, 5.0, 0), Stitch::new(50.0, 50.0, cmd::TRIM), Stitch::new(5.5, 5.5, 0)],
            ..Default::default()
        };
        let bytes = write(&p, &WriteOptions::default()).unwrap();
        let back = read(&bytes).unwrap();
        let trim = back.stitches.iter().find(|s| s.flags & cmd::TRIM != 0).unwrap();
        assert!((trim.x - 5.0).abs() < 1e-9 && (trim.y - 5.0).abs() < 1e-9, "a trim stays at the needle, not its stored coordinates: {trim:?}");
    }

    #[test]
    fn terminator_and_padding_are_reported_as_tolerated_trailing_data() {
        let p = Pattern { stitches: vec![Stitch::new(0.0, 0.0, 0)], ..Default::default() };
        let opts = WriteOptions { dst_terminator: true, dst_pad: true, ..Default::default() };
        let bytes = write(&p, &opts).unwrap();
        assert_eq!(bytes.len() % 512, 0);
        assert_eq!(bytes[512 + 3 + 3], 0x1A);
        let report = inspect(&bytes);
        assert!(report.has_end);
        assert!(report.warnings.is_empty(), "{:?}", report.warnings);
    }

    #[test]
    fn inspection_tolerates_missing_end_truncated_header_and_odd_bytes() {
        let p = Pattern { stitches: vec![Stitch::new(0.0, 0.0, 0), Stitch::new(2.0, 0.0, 0)], ..Default::default() };
        let bytes = write(&p, &WriteOptions::default()).unwrap();
        let missing_end = &bytes[..bytes.len() - 3];
        let report = inspect(missing_end);
        assert!(!report.has_end);
        assert!(report.warnings.iter().any(|w| w.contains("No end-of-file")));

        let short = &bytes[..100];
        let report = inspect(short);
        assert_eq!(report.header_bytes, 100);
        assert!(report.warnings.iter().any(|w| w.contains("truncated")));

        let mut odd = bytes.clone();
        odd.push(0x42);
        let report = inspect(&odd);
        assert!(report.warnings.iter().any(|w| w.contains("trailing byte")));
    }

    #[test]
    fn reader_tolerates_damaged_files() {
        let p = Pattern { stitches: vec![Stitch::new(0.0, 0.0, 0), Stitch::new(2.0, 0.0, 0)], ..Default::default() };
        let bytes = write(&p, &WriteOptions::default()).unwrap();
        // A truncated header still leaves readable records if a body is present.
        let short = &bytes[..100];
        assert!(read(short).is_ok());
        // A missing end record is finished at the last complete record.
        let missing_end = &bytes[..bytes.len() - 3];
        let read_back = read(missing_end).unwrap();
        assert!(read_back.stitches.last().is_some_and(|s| s.flags & cmd::END != 0));
        // A final partial record is ignored rather than failing the whole file.
        let mut odd = bytes.clone();
        odd.push(0x42);
        assert_eq!(read(&odd).unwrap(), read(&bytes).unwrap());
    }

    #[test]
    fn inspection_compares_header_with_records() {
        let p = Pattern { stitches: vec![Stitch::new(0.0, 0.0, 0), Stitch::new(2.0, 0.0, 0)], ..Default::default() };
        let mut bytes = write(&p, &WriteOptions::default()).unwrap();
        let header = String::from_utf8_lossy(&bytes[..512]).to_string();
        let changed = header.replace("ST:      3", "ST:      9").replace("CO:  0", "CO:  1");
        bytes[..512].copy_from_slice(changed.as_bytes());
        let report = inspect(&bytes);
        assert!(report.warnings.iter().any(|w| w.contains("Header ST")));
        assert!(report.warnings.iter().any(|w| w.contains("Header CO")));
    }
}
