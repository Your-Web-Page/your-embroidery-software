//! Which key an APK is signed with, read from the file itself: the APK signing
//! block's v2 signer names the app's certificate, and Android only installs an
//! update whose new APK carries a certificate from the same signer. The updater
//! compares that certificate's fingerprint with the one the app running now was
//! signed with, so a build from another key is refused with an explanation
//! instead of Android's generic "app not installed".
//!
//! Kept apart from the updater so the tests run on every platform.

/// The certificate of the APK's first v2 signer, or None when the APK has no
/// signing block (Android's v1-only APKs, which cannot be read without ASN.1).
#[cfg_attr(not(target_os = "android"), allow(dead_code))]
pub fn fingerprint(apk: &[u8]) -> Option<Vec<u8>> {
    signed_by(signing_block(apk)?)
}

/// The fingerprint from a signing block's pairs (what `fingerprint` reads out of an APK).
fn signed_by(mut rest: &[u8]) -> Option<Vec<u8>> {
    // each pair: a 64-bit length counting its id and value, then the id, then the value
    while rest.len() >= 12 {
        let length = u64::from_le_bytes(rest.get(..8)?.try_into().ok()?) as usize;
        let id = u32::from_le_bytes(rest.get(8..12)?.try_into().ok()?);
        let value = rest.get(8..8 + length)?;
        if id == 0x7109_870a {
            // v2 value: the signers (how many, then one signer: signed data,
            // signatures, public key), and the signed data holds the certificates
            let signers = signers(value)?;
            let signer = item(signers)?;
            let signed = item(signer)?;
            // the signed data: the digests' sequence, then the certificates' sequence
            let certificates = item(item(signed)?)?;
            return item(certificates).map(|certificate| sha256(certificate));
        }
        rest = rest.get(8 + length..)?;
    }
    None
}

/// The signing block's pairs (between the two sizes and "APK Sig Block 42").
#[cfg_attr(not(any(target_os = "android", test)), allow(dead_code))]
fn signing_block(apk: &[u8]) -> Option<&[u8]> {
    // the end of central directory record sits in the file's last 64 KiB, at the end
    let from = apk.len().saturating_sub(65_557);
    let eocd = (from..=apk.len().saturating_sub(4)).rev().find(|&at| apk.get(at..at + 4) == Some(b"PK\x05\x06"))?;
    // the central directory starts where the signing block ends
    let directory = u32::from_le_bytes(apk.get(eocd + 16..eocd + 20)?.try_into().ok()?) as usize;
    let pairs = directory.checked_sub(32)?;
    if apk.get(pairs..pairs + 16)? != b"APK Sig Block 42" {
        return None;
    }
    let size = u64::from_le_bytes(apk.get(pairs.checked_sub(8)?..pairs)?.try_into().ok()?) as usize;
    // the size counts both 8-byte size fields, so the block starts one field's worth above
    let start = pairs.checked_sub(size.checked_sub(8)?)?;
    // and its pairs follow that first size field; the second size and the magic close it
    apk.get(start + 8..pairs)
}

/// The rest of a length-prefixed sequence after its count (signers are counted).
#[cfg_attr(not(any(target_os = "android", test)), allow(dead_code))]
fn signers(value: &[u8]) -> Option<&[u8]> {
    item(value)?.get(4..)
}

/// A u32-length-prefixed item (what follows it in the sequence is not read here).
#[cfg_attr(not(any(target_os = "android", test)), allow(dead_code))]
fn item(bytes: &[u8]) -> Option<&[u8]> {
    let length = u32::from_le_bytes(bytes.get(..4)?.try_into().ok()?) as usize;
    bytes.get(4..4 + length)
}

#[cfg_attr(not(any(target_os = "android", test)), allow(dead_code))]
fn sha256(bytes: &[u8]) -> Vec<u8> {
    const K: [u32; 64] = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
        0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
        0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
        0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    let mut h: [u32; 8] = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    let mut message = bytes.to_vec();
    let bits = (bytes.len() as u64) * 8;
    message.push(0x80);
    while message.len() % 64 != 56 {
        message.push(0);
    }
    message.extend_from_slice(&bits.to_be_bytes());
    for chunk in message.chunks(64) {
        let mut w = [0u32; 64];
        for (i, word) in chunk.chunks(4).enumerate() {
            w[i] = u32::from_be_bytes([word[0], word[1], word[2], word[3]]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16].wrapping_add(s0).wrapping_add(w[i - 7]).wrapping_add(s1);
        }
        let mut v = h;
        for i in 0..64 {
            let s1 = v[4].rotate_right(6) ^ v[4].rotate_right(11) ^ v[4].rotate_right(25);
            let ch = (v[4] & v[5]) ^ (!v[4] & v[6]);
            let t1 = v[7].wrapping_add(s1).wrapping_add(ch).wrapping_add(K[i]).wrapping_add(w[i]);
            let s0 = v[0].rotate_right(2) ^ v[0].rotate_right(13) ^ v[0].rotate_right(22);
            let maj = (v[0] & v[1]) ^ (v[0] & v[2]) ^ (v[1] & v[2]);
            let t2 = s0.wrapping_add(maj);
            v = [t1.wrapping_add(t2), v[0], v[1], v[2], v[3].wrapping_add(t1), v[4], v[5], v[6]];
        }
        for i in 0..8 {
            h[i] = h[i].wrapping_add(v[i]);
        }
    }
    h.iter().flat_map(|word| word.to_be_bytes()).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_apk_without_a_signing_block_has_no_key() {
        assert!(fingerprint(b"PK\x05\x06not really a zip").is_none());
        assert!(fingerprint(b"").is_none());
    }

    #[test]
    fn sha256_matches_known_digests() {
        let hex = |bytes: Vec<u8>| bytes.iter().map(|b| format!("{b:02x}")).collect::<String>();
        assert_eq!(hex(sha256(b"abc")), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
        assert_eq!(hex(sha256(b"")), "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    }
}
