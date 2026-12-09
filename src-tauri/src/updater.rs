//! Updating Yes itself: the editor checks Yes Cloud for a newer build
//! (`ui/src/lib/updateCheck.ts`) and asks; this downloads it and starts it.
//!
//! * Windows: the published build is the new `Yes.exe`. The running `.exe` is
//!   renamed out of the way, the new build takes its place, and a small helper
//!   waits for this process to end before it starts it (two copies at once
//!   would fight over the single-instance lock). Shortcuts, the taskbar pin and
//!   "Open with" keep working. Every step that can fail is undone: a build that
//!   will not go in its place leaves the old one where it was, and the app
//!   stays open with the reason. The `.old` copy is removed once the new build
//!   runs.
//! * Android: the APK is checked against the key this app was signed with (an
//!   installed app only takes an update from the same key), then Android's own
//!   installer opens and asks the user to update.
//! * macOS and Linux: the downloaded build is opened the way the system
//!   installs apps.
//!
//! Every platform shows its own prompt: nothing installs silently.

use serde::Serialize;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::Duration;
use tauri::Emitter;
use url::{Host, Url};

/// The most an update may download: a bigger file is not a build.
const MAX_DOWNLOAD: u64 = 1024 * 1024 * 1024;

/// What the editor's dialog shows while a build downloads.
#[derive(Clone, Serialize)]
struct UpdateProgress {
    downloaded: u64,
    total: u64,
}

/// Downloads wait here between being fetched and being started.
pub fn workdir() -> PathBuf {
    std::env::temp_dir().join("yes-update")
}

/// The name a release file has (scripts/release-name.mjs): the last part of
/// its address, decoded, which is what the server names the download.
///
/// A decoded name can hide another path (`%2e%2e%2f` is `../`). Only its last
/// part is kept, without characters a file name cannot hold, so a download
/// always stays in the update folder.
pub fn file_name(url: &str) -> String {
    let path = url.split('?').next().unwrap_or("");
    let last = path.rsplit('/').next().unwrap_or("");
    let decoded = percent_decode(last);
    let base = decoded.rsplit(|c| c == '/' || c == '\\').next().unwrap_or("");
    let safe: String = base.chars().filter(|c| !c.is_control() && !"<>:\"/\\|?*".contains(*c)).collect();
    let name = safe.trim();
    if name.is_empty() || name == "." || name == ".." {
        "Yes-update".to_string()
    } else {
        name.to_string()
    }
}

#[allow(dead_code)]
pub fn percent_decode(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            if let Some(hex) = bytes.get(i + 1..i + 3).and_then(|h| std::str::from_utf8(h).ok()).and_then(|h| u8::from_str_radix(h, 16).ok()) {
                out.push(hex);
                i += 3;
                continue;
            }
        }
        out.push(bytes[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// The bytes at `url` (the server answers 404 and the like as errors). Every
/// chunk read is reported to the editor, so the dialog shows the download
/// while it happens.
#[allow(dead_code)]
fn download(url: &str, app: &tauri::AppHandle) -> Result<Vec<u8>, String> {
    let response = ureq::get(url).timeout(Duration::from_secs(300)).call().map_err(|e| format!("the download failed: {e}"))?;
    let total = response.header("Content-Length").and_then(|v| v.parse::<u64>().ok()).unwrap_or(0);
    let mut reader = response.into_reader().take(MAX_DOWNLOAD + 1);
    let mut bytes = Vec::new();
    let mut buf = [0u8; 64 * 1024];
    let mut last = std::time::Instant::now();
    loop {
        let read = reader.read(&mut buf).map_err(|e| format!("the download stopped: {e}"))?;
        if read == 0 {
            break;
        }
        bytes.extend_from_slice(&buf[..read]);
        // ten updates a second is enough for a progress bar, and leaves the
        // rest of the work to the download
        if last.elapsed() >= Duration::from_millis(100) {
            let _ = app.emit("update-progress", UpdateProgress { downloaded: bytes.len() as u64, total });
            last = std::time::Instant::now();
        }
    }
    let _ = app.emit("update-progress", UpdateProgress { downloaded: bytes.len() as u64, total });
    if bytes.is_empty() {
        return Err("the download was empty".into());
    }
    if bytes.len() as u64 > MAX_DOWNLOAD {
        return Err("the update is larger than 1 GB, so it is not a build Yes can use.".into());
    }
    Ok(bytes)
}

#[cfg(not(any(target_os = "windows", target_os = "android")))]
fn copy(url: &str, into: &std::path::Path, app: &tauri::AppHandle) -> Result<(), String> {
    let bytes = download(url, app)?;
    if let Some(parent) = into.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("{}: {e}", parent.display()))?;
    }
    std::fs::write(into, &bytes).map_err(|e| format!("{}: {e}", into.display()))
}

/// The name of the file this process runs from (`Yes.exe`).
#[allow(dead_code)]
fn own_name() -> String {
    std::env::current_exe().ok().and_then(|p| p.file_name().map(|n| n.to_string_lossy().into_owned())).unwrap_or_else(|| "Yes.exe".into())
}

/// A Windows program starts with "MZ" (its DOS header). A web page from a
/// proxy, an error page or any other file must never replace Yes.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
fn is_windows_app(bytes: &[u8]) -> bool {
    bytes.len() > 2 && bytes.starts_with(b"MZ")
}

/// Whether the update's address may be used: https anywhere, plain http only
/// on this computer or the workshop's own network (a self-hosted Yes without
/// TLS). Anything else could be changed in transit.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
pub fn update_url_allowed(url: &str) -> bool {
    // A backslash is read as a path separator by some URL parsers and as part
    // of the host by others: refuse it, so http://evil.example\@127.0.0.1
    // cannot pass as this computer. No real download address needs one.
    if url.contains('\\') {
        return false;
    }
    let Ok(parsed) = Url::parse(url) else {
        return false;
    };
    // a user name or password in the address is never part of Yes's download
    if !parsed.username().is_empty() || parsed.password().is_some() {
        return false;
    }
    match parsed.scheme() {
        "https" => true,
        // Plain http only for this computer or the workshop's own network.
        // The parsed host is the one the downloader uses, not a string split.
        "http" => match parsed.host() {
            Some(Host::Domain(host)) => private_host(host),
            Some(Host::Ipv4(ip)) => ip.is_private() || ip.is_loopback() || ip.is_link_local(),
            Some(Host::Ipv6(ip)) => ip.is_loopback(),
            None => false,
        },
        _ => false,
    }
}

/// This computer, a name on the local network, or a private IPv4 address.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
fn private_host(host: &str) -> bool {
    let host = host.trim_end_matches('.').to_ascii_lowercase();
    if host == "localhost" || host == "::1" || host.ends_with(".local") {
        return true;
    }
    let octets: Vec<u8> = host.split('.').map(|part| part.parse::<u8>().unwrap_or(255)).collect();
    if octets.len() != 4 {
        return false;
    }
    matches!(octets[0], 10 | 127)
        || (octets[0] == 192 && octets[1] == 168)
        || (octets[0] == 172 && (16..=31).contains(&octets[1]))
        || (octets[0] == 169 && octets[1] == 254)
}

/// The helper that starts the new build once this process has let go of the
/// single-instance lock. It keeps the old build until the new one is seen to
/// run, and if the new one will not start, puts the old one back and opens it.
/// It also removes the `.old` copy and itself.
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
fn restart_script(exe: &Path, pid: u32, backup: &Path) -> String {
    format!(
        "@echo off\r\n\
         setlocal\r\n\
         set \"EXE={exe}\"\r\n\
         set \"BAK={backup}\"\r\n\
         powershell -NoProfile -WindowStyle Hidden -Command \"Wait-Process -Id {pid} -Timeout 120 -ErrorAction SilentlyContinue\"\r\n\
         powershell -NoProfile -WindowStyle Hidden -Command \"$ok = $false; try {{ $p = Start-Process -FilePath $env:EXE -WorkingDirectory (Split-Path -Parent $env:EXE) -PassThru -ErrorAction Stop; Start-Sleep -Seconds 8; $ok = -not $p.HasExited }} catch {{}}; if ($ok) {{ Remove-Item -Force -LiteralPath $env:BAK -ErrorAction SilentlyContinue }} else {{ $start = $env:BAK; try {{ Move-Item -Force -LiteralPath $env:BAK -Destination $env:EXE -ErrorAction Stop; $start = $env:EXE }} catch {{}}; Start-Process -FilePath $start -WorkingDirectory (Split-Path -Parent $start) }}\"\r\n\
         del \"%~f0\" >nul 2>&1\r\n",
        exe = exe.display(),
        backup = backup.display(),
    )
}

/// Downloads the build at `url` and starts it in place of this one; returns
/// where the file was kept. On Windows the swap happens before this process
/// ends, so anything that goes wrong can still leave the old build in place
/// and the app open.
#[cfg(target_os = "windows")]
pub fn install(url: &str, app: &tauri::AppHandle) -> Result<String, String> {
    use std::os::windows::process::CommandExt;
    use std::process::{Command, Stdio};

    let current = std::env::current_exe().map_err(|e| format!("{e}"))?;
    let folder = current.parent().ok_or("Yes does not know which folder it runs from.")?.to_path_buf();
    let name = own_name();
    let bytes = download(url, app)?;
    if !is_windows_app(&bytes) {
        return Err("The server sent a file that is not a Windows app (it may be a web page from a proxy). Yes was not changed.".into());
    }
    // The new build is written beside the old one first: the folder must be
    // writable, and a rename on the same drive is immediate.
    let incoming = folder.join(format!(".{name}.new"));
    std::fs::write(&incoming, &bytes).map_err(|e| {
        let _ = std::fs::remove_file(&incoming);
        format!("Yes cannot write to {}: {e}. The update was not installed.", folder.display())
    })?;
    let backup = folder.join(format!("{name}.old"));
    // a backup from an earlier update is not running now
    if backup.exists() {
        let _ = std::fs::remove_file(&backup);
    }
    // The running build can be renamed, not replaced: move it aside first, and
    // put it back if the new one will not go in its place.
    std::fs::rename(&current, &backup).map_err(|e| {
        let _ = std::fs::remove_file(&incoming);
        format!("Yes could not move its old build aside: {e}. The update was not installed.")
    })?;
    if let Err(e) = std::fs::rename(&incoming, &current) {
        let _ = std::fs::rename(&backup, &current);
        let _ = std::fs::remove_file(&incoming);
        return Err(format!("the new build could not be put in place: {e}. The old build is back."));
    }
    // The helper waits for this process to end, then starts the new build; the
    // old copy is no longer locked once this process is gone.
    let script = workdir().join("restart.cmd");
    let text = restart_script(&current, std::process::id(), &backup);
    let helper = std::fs::create_dir_all(workdir())
        .map_err(|e| format!("{}: {e}", workdir().display()))
        .and_then(|()| std::fs::write(&script, text).map_err(|e| format!("{}: {e}", script.display())));
    if let Err(e) = helper {
        // nothing was started: put the old build back
        let _ = std::fs::rename(&current, &incoming);
        let _ = std::fs::rename(&backup, &current);
        let _ = std::fs::remove_file(&incoming);
        return Err(format!("{e}. The update was not installed."));
    }
    if let Err(e) = Command::new("cmd")
        .arg("/c")
        .arg(&script)
        .creation_flags(0x0800_0000) // CREATE_NO_WINDOW
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
    {
        let _ = std::fs::remove_file(&script);
        let _ = std::fs::rename(&current, &incoming);
        let _ = std::fs::rename(&backup, &current);
        let _ = std::fs::remove_file(&incoming);
        return Err(format!("the new build could not be started: {e}. The old build is back."));
    }
    std::process::exit(0);
}

/// Opens the APK's page in Android's browser, which downloads it and hands it to
/// the system's installer when it is opened.
///
/// Android allows installing an APK only from an app the user has allowed it
/// for, and a web view such as this app's can never be: an APK opened here
/// would be refused. The browser is the app that can, and opening the build's
/// address there lets it download the file with the standard name and ask to
/// install it. Android itself refuses a build signed with another key.
#[cfg(target_os = "android")]
pub fn install(url: &str, _app: &tauri::AppHandle) -> Result<String, String> {
    use tauri_plugin_opener::OpenerExt;
    let ctx = crate::APP.get().ok_or("the app is not running")?;
    ctx.opener().open_url(url.to_string(), None::<&str>).map_err(|e| format!("Android could not open the download: {e}"))?;
    Ok(file_name(url))
}

/// Opens the build the way this system installs apps.
#[cfg(not(any(target_os = "windows", target_os = "android")))]
pub fn install(url: &str, app: &tauri::AppHandle) -> Result<String, String> {
    use std::process::Command;
    let file = workdir().join(file_name(url));
    copy(url, &file, app)?;
    Command::new("open").arg(&file).spawn().or_else(|_| Command::new("xdg-open").arg(&file).spawn()).map_err(|e| format!("{e}"))?;
    Ok(file.display().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_private_http_addresses_are_allowed() {
        assert!(update_url_allowed("https://embroidery.yourwebpage.ca/payload/releases/file/Yes.exe"));
        assert!(update_url_allowed("http://localhost:8080/x.exe"));
        assert!(update_url_allowed("http://127.0.0.1:8080/x.exe"));
        assert!(update_url_allowed("http://192.168.2.46/x.exe"));
        assert!(update_url_allowed("http://10.0.0.5/x.exe"));
        assert!(update_url_allowed("http://172.16.0.9/x.exe"));
        assert!(update_url_allowed("http://172.31.255.1/x.exe"));
        assert!(update_url_allowed("http://workshop.local/x.exe"));
        assert!(update_url_allowed("http://[::1]:8080/x.exe"));
        assert!(!update_url_allowed("http://example.com/x.exe"));
        assert!(!update_url_allowed("http://172.32.0.1/x.exe"));
        assert!(!update_url_allowed("http://evil.example\\@127.0.0.1/x.exe"));
        assert!(!update_url_allowed("http://user:secret@127.0.0.1/x.exe"));
        assert!(!update_url_allowed("ftp://example.com/x.exe"));
        assert!(!update_url_allowed("file:///C:/Yes.exe"));
    }

    #[test]
    fn an_update_file_name_stays_in_the_update_folder() {
        assert_eq!(file_name("https://host/Yes-0.3.7-windows-x64.exe"), "Yes-0.3.7-windows-x64.exe");
        assert_eq!(file_name("https://host/Yes.exe?token=abc"), "Yes.exe");
        assert_eq!(file_name("https://host/%2e%2e%2f%2e%2e%2fevil.exe"), "evil.exe");
        assert_eq!(file_name("https://host/a%5C..%5Cevil.exe"), "evil.exe");
        assert_eq!(file_name("https://host/%2e%2e"), "Yes-update");
        assert_eq!(file_name("https://host/..%2f"), "Yes-update");
        assert_eq!(file_name("https://host/"), "Yes-update");
        let escaped = file_name("https://host/..%2f..%2fevil.exe");
        assert!(!escaped.contains('/') && !escaped.contains('\\'), "{escaped}");
    }

    #[test]
    fn a_windows_app_is_recognised_by_its_header() {
        assert!(is_windows_app(b"MZ\x90\x00"));
        assert!(!is_windows_app(b"<!doctype html><h1>Sign in</h1>"));
        assert!(!is_windows_app(b"MZ"));
        assert!(!is_windows_app(b""));
    }

    #[test]
    fn the_restart_helper_waits_for_this_process_and_cleans_up() {
        let script = restart_script(Path::new("C:\\Apps\\Yes\\Yes.exe"), 4242, Path::new("C:\\Apps\\Yes\\Yes.exe.old"));
        assert!(script.contains("Wait-Process -Id 4242"));
        assert!(script.contains("Start-Process -FilePath $env:EXE"));
        assert!(script.contains("Start-Sleep -Seconds 8"));
        assert!(script.contains("Move-Item -Force"));
        // the old build is kept until the new one is seen running
        assert!(!script.contains("del /q \"%BAK%\""));
        // the new build is put in place before the helper runs: it must not move files
        assert!(!script.contains("copy "));
        assert!(!script.contains("ren "));
    }

    /// Runs the real helper with two harmless system programs in place of Yes:
    /// the "new build" exits at once, so the helper must restore the "old" one.
    #[cfg(target_os = "windows")]
    #[test]
    fn the_restart_helper_puts_the_old_build_back_when_the_new_one_exits() {
        use std::os::windows::process::CommandExt;
        use std::process::{Command, Stdio};

        let system = std::env::var("SystemRoot").unwrap_or_else(|_| "C:\\Windows".into());
        let new_app = Path::new(&system).join("System32").join("where.exe");
        let old_app = Path::new(&system).join("System32").join("whoami.exe");
        if !new_app.is_file() || !old_app.is_file() {
            return;
        }
        let dir = std::env::temp_dir().join(format!("yes-update-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let exe = dir.join("Yes.exe");
        let backup = dir.join("Yes.exe.old");
        std::fs::copy(&new_app, &exe).unwrap();
        std::fs::copy(&old_app, &backup).unwrap();
        // a process that lives long enough for the helper's Wait-Process to return
        let mut waiter = Command::new("ping").args(["-n", "3", "127.0.0.1"]).stdout(Stdio::null()).spawn().unwrap();
        let script = dir.join("restart.cmd");
        std::fs::write(&script, restart_script(&exe, waiter.id(), &backup)).unwrap();
        let _ = Command::new("cmd").arg("/c").arg(&script).creation_flags(0x0800_0000).status();
        let _ = waiter.wait();
        assert_eq!(std::fs::read(&exe).unwrap(), std::fs::read(&old_app).unwrap(), "the old build was not put back");
        assert!(!backup.exists(), "the helper left the old build beside the app");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
