//! Updating Yes itself: the editor checks Yes Cloud for a newer build
//! (`ui/src/lib/updateCheck.ts`) and asks; this downloads it and starts it.
//!
//! * Windows: the published build is the new `Yes.exe`. A running .exe cannot
//!   be replaced, so the app exits and a short script puts the new copy in the
//!   old one's place and starts it; shortcuts, the taskbar pin and "Open with"
//!   keep working. A build that will not go in its place leaves the old one
//!   where it was, and the app starts from there.
//! * Android: the APK is checked against the key this app was signed with (an
//!   installed app only takes an update from the same key), then Android's own
//!   installer opens and asks the user to update.
//! * macOS and Linux: the downloaded build is opened the way the system
//!   installs apps.
//!
//! Every platform shows its own prompt: nothing installs silently.

use std::io::Read;
use std::path::PathBuf;
use std::time::Duration;

/// Downloads wait here between being fetched and being started.
pub fn workdir() -> PathBuf {
    std::env::temp_dir().join("yes-update")
}

/// The name a release file has (scripts/release-name.mjs): the last part of
/// its address, decoded, which is what the server names the download.
pub fn file_name(url: &str) -> String {
    let path = url.split('?').next().unwrap_or("");
    let last = path.rsplit('/').next().unwrap_or("");
    let decoded = percent_decode(last);
    if decoded.is_empty() {
        "Yes-update".to_string()
    } else {
        decoded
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

fn copy(url: &str, into: &std::path::Path) -> Result<(), String> {
    let response = ureq::get(url).timeout(Duration::from_secs(300)).call().map_err(|e| format!("the download failed: {e}"))?;
    if let Some(parent) = into.parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("{}: {e}", parent.display()))?;
    }
    let mut bytes = Vec::new();
    response.into_reader().take(1024 * 1024 * 1024).read_to_end(&mut bytes).map_err(|e| format!("the download stopped: {e}"))?;
    if bytes.is_empty() {
        return Err("the download was empty".into());
    }
    std::fs::write(into, &bytes).map_err(|e| format!("{}: {e}", into.display()))
}

/// The name of the file this process runs from (`Yes.exe`).
#[allow(dead_code)]
fn own_name() -> String {
    std::env::current_exe().ok().and_then(|p| p.file_name().map(|n| n.to_string_lossy().into_owned())).unwrap_or_else(|| "Yes.exe".into())
}

/// Downloads the build at `url` and starts it in place of this one; returns
/// where the file was kept.
#[cfg(target_os = "windows")]
pub fn install(url: &str) -> Result<String, String> {
    use std::os::windows::process::CommandExt;
    use std::process::{Command, Stdio};

    let current = std::env::current_exe().map_err(|e| format!("{e}"))?;
    let dir = workdir();
    let target = dir.join(file_name(url));
    copy(url, &target)?;

    // Runs once this process has let go of the .exe (boot.tsx has written the
    // autosave before the window closes): it waits for the lock, puts the new
    // build in the old one's place, and starts it. The old build is kept as
    // *.old until the new one is in place, and put back if it will not go there.
    let script = dir.join("install.cmd");
    let text = format!(
        "@echo off\r\n\
         setlocal\r\n\
         set \"EXE={exe}\"\r\n\
         set \"BAK=%EXE%.old\"\r\n\
         set \"NEW={new}\"\r\n\
         set /a tries=0\r\n\
         :wait\r\n\
         set /a tries+=1\r\n\
         if not exist \"%EXE%\" goto ready\r\n\
         ren \"%EXE%\" \"{name}.old\" >nul 2>&1\r\n\
         if errorlevel 1 goto busy\r\n\
         goto ready\r\n\
         :busy\r\n\
         if %tries% geq 120 goto giveup\r\n\
         ping -n 2 127.0.0.1 >nul\r\n\
         goto wait\r\n\
         :ready\r\n\
         del /q \"%BAK%\" >nul 2>&1\r\n\
         copy /y \"%NEW%\" \"%EXE%\" >nul 2>&1\r\n\
         if errorlevel 1 goto restore\r\n\
         del /q \"%NEW%\" >nul 2>&1\r\n\
         start \"\" \"%EXE%\"\r\n\
         goto giveup\r\n\
         :restore\r\n\
         if exist \"%BAK%\" ren \"%BAK%\" \"{name}\" >nul 2>&1\r\n\
         :giveup\r\n\
         del \"%~f0\" >nul 2>&1\r\n",
        exe = current.display(),
        new = target.display(),
        name = own_name()
    );
    std::fs::write(&script, text).map_err(|e| format!("{}: {e}", script.display()))?;

    Command::new("cmd")
        .arg("/c")
        .arg(&script)
        .creation_flags(0x0800_0000) // CREATE_NO_WINDOW
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|e| format!("the new build could not be started: {e}"))?;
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
pub fn install(url: &str) -> Result<String, String> {
    use tauri_plugin_opener::OpenerExt;
    let ctx = crate::APP.get().ok_or("the app is not running")?;
    ctx.opener().open_url(url.to_string(), None::<&str>).map_err(|e| format!("Android could not open the download: {e}"))?;
    Ok(file_name(url))
}

/// Opens the build the way this system installs apps.
#[cfg(not(any(target_os = "windows", target_os = "android")))]
pub fn install(url: &str) -> Result<String, String> {
    use std::process::Command;
    let file = workdir().join(file_name(url));
    copy(url, &file)?;
    Command::new("open").arg(&file).spawn().or_else(|_| Command::new("xdg-open").arg(&file).spawn()).map_err(|e| format!("{e}"))?;
    Ok(file.display().to_string())
}
