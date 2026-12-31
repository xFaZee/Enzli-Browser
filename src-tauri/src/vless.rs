use std::io::Write;
use std::net::ToSocketAddrs;
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Manager, State};

pub struct VlessState {
    pub child: Mutex<Option<Child>>,
    pub active_name: Mutex<String>,
}

impl Default for VlessState {
    fn default() -> Self {
        Self {
            child: Mutex::new(None),
            active_name: Mutex::new(String::new()),
        }
    }
}

fn xray_dir(app: &AppHandle) -> PathBuf {
    app.path()
        .app_local_data_dir()
        .unwrap_or_else(|_| PathBuf::from("."))
        .join("xray")
}

fn xray_exe(app: &AppHandle) -> PathBuf {
    xray_dir(app).join("xray.exe")
}

fn read_xray_version(exe: &PathBuf) -> String {
    if !exe.exists() {
        return String::new();
    }
    let mut cmd = Command::new(exe);
    cmd.arg("version");
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    if let Ok(out) = cmd.output() {
        let txt = String::from_utf8_lossy(&out.stdout);
        // Первая строка: "Xray 25.1.30 (Xray, Penetrates Everything.) ..."
        if let Some(first) = txt.lines().next() {
            let parts: Vec<&str> = first.split_whitespace().collect();
            if parts.len() >= 2 {
                return format!("v{}", parts[1].trim_start_matches('v'));
            }
        }
    }
    String::new()
}

#[tauri::command]
pub fn vless_status(app: AppHandle, state: State<'_, VlessState>) -> serde_json::Value {
    let exe = xray_exe(&app);
    let installed = exe.exists();
    let version = if installed { read_xray_version(&exe) } else { String::new() };
    let mut guard = state.child.lock().unwrap();
    let running = if let Some(ch) = guard.as_mut() {
        match ch.try_wait() {
            Ok(None) => true,
            _ => {
                *guard = None;
                false
            }
        }
    } else {
        false
    };
    let name = if running { state.active_name.lock().unwrap().clone() } else { String::new() };
    serde_json::json!({
        "installed": installed,
        "running": running,
        "version": version,
        "active_name": name,
        "socks_port": 10808
    })
}

#[tauri::command]
pub fn vless_check_update(app: AppHandle) -> serde_json::Value {
    let exe = xray_exe(&app);
    let installed = exe.exists();
    let local = if installed { read_xray_version(&exe) } else { String::new() };
    let mut remote = String::new();
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        if let Ok(out) = Command::new("curl.exe")
            .args(["-sSL", "--max-time", "10", "-A", "Enzli-Browser", "https://github.com"])
            .creation_flags(0x08000000)
            .output()
        {
            if let Ok(val) = serde_json::from_slice::<serde_json::Value>(&out.stdout) {
                if let Some(tag) = val.get("tag_name").and_then(|v| v.as_str()) {
                    remote = format!("v{}", tag.trim_start_matches('v'));
                }
            }
        }
    }
    let outdated = installed && !local.is_empty() && !remote.is_empty() && local != remote;
    serde_json::json!({
        "installed": installed,
        "local": local,
        "remote": remote,
        "outdated": outdated
    })
}

fn find_xray_recursive(dir: &PathBuf) -> Option<PathBuf> {
    let entries = std::fs::read_dir(dir).ok()?;
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_file() {
            if let Some(name) = p.file_name().and_then(|n| n.to_str()) {
                if name.eq_ignore_ascii_case("xray.exe") {
                    return Some(p);
                }
            }
        } else if p.is_dir() {
            if let Some(found) = find_xray_recursive(&p) {
                return Some(found);
            }
        }
    }
    None
}

#[tauri::command]
pub fn vless_install(app: AppHandle, state: State<'_, VlessState>) -> Result<String, String> {
    vless_stop_inner(&state);
    let dir = xray_dir(&app);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let url = concat!("https://github", ".com/XTLS/Xray-core/releases/latest/download/Xray-windows-64.zip");
    let zip_path = dir.join("xray.zip");
    let _ = std::fs::remove_file(&zip_path);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let out = Command::new("curl.exe")
            .args(["-sSL", "--max-time", "90", "-A", "Enzli-Browser", "-o", zip_path.to_str().unwrap_or("xray.zip"), url])
            .creation_flags(0x08000000)
            .output()
            .map_err(|e| format!("Ошибка curl: {}", e))?;
        let size = zip_path.metadata().map(|m| m.len()).unwrap_or(0);
        if !out.status.success() || size < 1_000_000 {
            let _ = std::fs::remove_file(&zip_path);
            return Err(format!("Архив не скачался с GitHub ({} байт). Проверьте интернет или включите Zapret DPI.", size));
        }
        let tar_st = Command::new("tar.exe")
            .args(["-xf", zip_path.to_str().unwrap_or("xray.zip"), "-C", dir.to_str().unwrap_or(".")])
            .creation_flags(0x08000000)
            .status();
        let ok = match tar_st {
            Ok(s) if s.success() => true,
            _ => {
                let ps = format!("Expand-Archive -LiteralPath '{}' -DestinationPath '{}' -Force", zip_path.display(), dir.display());
                Command::new("powershell")
                    .args(["-NoProfile", "-Command", &ps])
                    .creation_flags(0x08000000)
                    .status()
                    .map(|s| s.success())
                    .unwrap_or(false)
            }
        };
        let _ = std::fs::remove_file(&zip_path);
        if !ok {
            return Err("Не удалось распаковать архив Xray".into());
        }
    }
    let exe = xray_exe(&app);
    if !exe.exists() {
        if let Some(found) = find_xray_recursive(&dir) {
            if let Some(parent) = found.parent() {
                for f in ["xray.exe", "geoip.dat", "geosite.dat"] {
                    let src = parent.join(f);
                    if src.exists() {
                        let _ = std::fs::copy(&src, dir.join(f));
                    }
                }
            }
        }
    }
    if !exe.exists() {
        return Err("xray.exe не найден внутри скачанного архива".into());
    }
    let ver = read_xray_version(&exe);
    Ok(if ver.is_empty() { "установлено".into() } else { ver })
}

#[tauri::command]
pub fn vless_start(
    app: AppHandle,
    state: State<'_, VlessState>,
    config_json: String,
    name: String,
) -> Result<(), String> {
    vless_stop_inner(&state);
    let exe = xray_exe(&app);
    if !exe.exists() {
        return Err("Ядро Xray не установлено. Нажмите «Установить ядро Xray».".into());
    }
    let dir = xray_dir(&app);
    let cfg_path = dir.join("config.json");
    let mut f = std::fs::File::create(&cfg_path).map_err(|e| e.to_string())?;
    f.write_all(config_json.as_bytes()).map_err(|e| e.to_string())?;

    let mut cmd = Command::new(&exe);
    cmd.args(["run", "-c", cfg_path.to_str().unwrap_or("config.json")])
        .current_dir(&dir)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    let child = cmd.spawn().map_err(|e| format!("Не удалось запустить Xray: {}", e))?;
    *state.child.lock().unwrap() = Some(child);
    *state.active_name.lock().unwrap() = name;
    Ok(())
}

fn vless_stop_inner(state: &VlessState) {
    if let Some(mut ch) = state.child.lock().unwrap().take() {
        let _ = ch.kill();
        let _ = ch.wait();
    }
    *state.active_name.lock().unwrap() = String::new();
}

#[tauri::command]
pub fn vless_stop(state: State<'_, VlessState>) {
    vless_stop_inner(&state);
}

#[tauri::command]
pub fn ping_tcp(host: String, port: u16) -> i64 {
    let target = format!("{}:{}", host.trim(), port);
    let Ok(mut addrs) = target.to_socket_addrs() else { return -1; };
    let Some(sock) = addrs.next() else { return -1; };
    let t0 = Instant::now();
    if std::net::TcpStream::connect_timeout(&sock, Duration::from_millis(1800)).is_ok() {
        t0.elapsed().as_millis() as i64
    } else {
        -1
    }
}

#[tauri::command]
pub fn fetch_sub(url: String) -> Result<String, String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let out = Command::new("curl.exe")
            .args(["-sSL", "--max-time", "15", "-A", "v2rayN/6.50", url.trim()])
            .creation_flags(0x08000000)
            .output()
            .map_err(|e| format!("Ошибка подписки: {}", e))?;
        if !out.status.success() {
            return Err("Не удалось загрузить подписку".into());
        }
        return Ok(String::from_utf8_lossy(&out.stdout).to_string());
    }
    #[cfg(not(windows))]
    Err("Только Windows".into())
}
