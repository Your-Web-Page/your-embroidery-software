//! Tauri shell. The editor UI and the WebAssembly engine are shared with the
//! browser build; native code adds file dialogs and filesystem access, the
//! files Yes is opened with, and one window at a time.

use std::io::Read;
use std::sync::Mutex;

// the APK signing block (its tests run on every platform, its use on Android)
mod apkkey;
mod link;
mod safe_write;
mod updater;

/// The running app, for the commands that need its path or its opener.
static APP: std::sync::OnceLock<tauri::AppHandle> = std::sync::OnceLock::new();

/// Starts a published build of Yes, downloaded from `url` (an https address on
/// the Yes Cloud server): see the updater's notes. On Windows the app closes
/// and the new build opens where it was; elsewhere the system's installer
/// opens and asks. Returns where the downloaded file was kept.
#[tauri::command]
async fn install_update(app: tauri::AppHandle, url: String) -> Result<String, String> {
    // https anywhere; a self-hosted Yes on this computer or the workshop's own
    // network may be plain http (there is no certificate to have there)
    if !updater::update_url_allowed(&url) {
        return Err("An update comes from the app's server over https or from this workshop's network.".into());
    }
    tauri::async_runtime::spawn_blocking(move || updater::install(&url, &app)).await.map_err(|e| format!("the update stopped: {e}"))?
}

/// Bytes of a font file on the app's server. The build inside the app has only
/// the small font folders (scripts/strip-fonts.mjs): the Windows and Google
/// folders are read from the server through this command, so the webview's
/// cross-origin rules do not apply. Only /fonts/ paths are read.
#[tauri::command]
fn get_url(url: String) -> Result<tauri::ipc::Response, String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("a font file comes from an http or https address".into());
    }
    if !url.contains("/fonts/") {
        return Err("only a font file is read here".into());
    }
    let resp = ureq::get(&url).timeout(std::time::Duration::from_secs(30)).call().map_err(|e| format!("{url}: {e}"))?;
    if resp.status() != 200 {
        return Err(format!("{url}: {}", resp.status()));
    }
    let mut bytes = Vec::new();
    resp.into_reader().take(64 * 1024 * 1024).read_to_end(&mut bytes).map_err(|e| format!("{url}: {e}"))?;
    Ok(tauri::ipc::Response::new(bytes))
}

/// The file name the update will be saved as, so the editor can say which build.
#[tauri::command]
fn update_file_name(url: String) -> String {
    updater::file_name(&url)
}

/// Files waiting to be opened by the editor: the ones Yes was started
/// with ("Open with Yes" or a double-click on Windows and Linux), and on
/// macOS the ones the system hands over, at launch or while it runs.
struct OpenQueue(Mutex<Vec<String>>);

/// Takes the files waiting to be opened (each one is returned once).
#[tauri::command]
fn startup_files(queue: tauri::State<OpenQueue>) -> Vec<String> {
    std::mem::take(&mut *queue.0.lock().unwrap())
}

/// Saves a file the user chose (the bytes are the request body, the name is in
/// the `path` header): written next to it first, then put in its place, so a
/// save that is cut off never leaves a half-written file.
#[tauri::command]
fn save_file(request: tauri::ipc::Request<'_>) -> Result<(), String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err("save_file: the file's bytes are missing".into());
    };
    let path = request.headers().get("path").and_then(|v| v.to_str().ok()).and_then(safe_write::decode_path).ok_or("save_file: no file name")?;
    safe_write::write_replacing(std::path::Path::new(&path), bytes).map_err(|e| format!("{path}: {e}"))
}

/// The files among command-line arguments (a file name that isn't valid
/// Unicode is passed on as well as it can be, rather than stopping the start).
/// `cwd`: the folder relative names are in, when it isn't this process's own
/// (a second launch hands its arguments to the running Yes).
fn files_in<I: IntoIterator<Item = std::ffi::OsString>>(args: I, cwd: Option<&std::path::Path>) -> Vec<String> {
    args.into_iter()
        .skip(1)
        .filter(|a| !a.to_string_lossy().starts_with('-'))
        .map(|a| match cwd {
            Some(dir) => dir.join(&a),
            None => std::path::PathBuf::from(a),
        })
        .filter(|p| p.is_file())
        .map(|p| p.to_string_lossy().into_owned())
        .collect()
}

fn launch_files() -> Vec<String> {
    files_in(std::env::args_os(), None)
}

/// Brings the window to the front once it is focused or has just started (and
/// on every launch while one runs, through the single-instance plugin above).
/// A window that starts behind other windows keeps the page as it was first
/// painted: icons drawn as squares, labels overlapping, and the right of the
/// window unpainted when the frame that painted came before the window was its
/// final size.
#[cfg(desktop)]
fn raise_window(w: &tauri::WebviewWindow) {
    let _ = w.unminimize();
    let _ = w.set_focus();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    // one Yes at a time: a file opened while it runs goes to the open window
    // (two windows would share, and overwrite, one autosave). The plugin is
    // desktop-only — it does not exist on Android or iOS — and runs first so
    // nothing else touches a second launch's state
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
        use tauri::{Emitter, Manager};
        // relative names are in the second launch's folder, not ours
        // (joining keeps an absolute name as it is)
        let paths = files_in(argv.into_iter().map(std::ffi::OsString::from), Some(std::path::Path::new(&cwd)));
        if !paths.is_empty() {
            app.state::<OpenQueue>().0.lock().unwrap().extend(paths);
            let _ = app.emit("open-files", ());
        }
        if let Some(w) = app.get_webview_window("main") {
            let _ = w.unminimize();
            let _ = w.set_focus();
        }
    }));
    let app = builder
        .manage(OpenQueue(Mutex::new(launch_files())))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .setup(|_app| {
            // raising the window is a desktop concern; on mobile there is no
            // other window to come out from behind
            #[cfg(desktop)]
            {
                use tauri::Manager;
                if let Some(w) = _app.get_webview_window("main") {
                    raise_window(&w);
                }
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            startup_files,
            save_file,
            get_url,
            install_update,
            update_file_name,
            link::machine_scan,
            link::machine_send,
            link::machine_files,
            link::machine_file_read,
            link::machine_file_delete,
            link::machine_emb_list,
            link::machine_emb_send
        ])
        .build(tauri::generate_context!())
        .expect("error while running Yes");
    let _ = APP.set(app.handle().clone());
    app.run(|_app, _event| {
        // macOS (and mobile) pass opened files as an event, not as arguments
        #[cfg(any(target_os = "macos", target_os = "ios", target_os = "android"))]
        if let tauri::RunEvent::Opened { urls } = _event {
            use tauri::{Emitter, Manager};
            let paths: Vec<String> = urls.iter().filter_map(|u| u.to_file_path().ok()).map(|p| p.to_string_lossy().into_owned()).collect();
            if !paths.is_empty() {
                _app.state::<OpenQueue>().0.lock().unwrap().extend(paths);
                let _ = _app.emit("open-files", ());
            }
        }
    });
}
