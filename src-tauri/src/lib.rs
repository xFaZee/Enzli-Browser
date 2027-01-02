mod burner;
mod vless;
mod adblock;
mod ghost;
mod osint;
mod layout;
mod backdrop;
mod view;
mod tabdrag;
mod extensions;
mod ai;
static POPUP_GEN: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
static ZAP: Mutex<()> = Mutex::new(());
use std::sync::atomic::Ordering::SeqCst;
mod vault;
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use sysinfo::System;
use tauri::webview::WebviewBuilder;
use tauri::{Emitter, LogicalPosition, LogicalSize, Manager, WebviewUrl};

pub fn dlog(_msg: &str) {}

#[derive(Clone, Serialize, Deserialize)]
struct PrivacyConfig {
    proxy: String,
    proxy_user: String,
    proxy_pass: String,
    block_webrtc: bool,
    block_trackers: bool,
    strip_referrer: bool,
    https_only: bool,
    doh_url: String,
    download_dir: String,
    zoom: f64,
    top_height: f64,
    #[serde(default)]
    side_width: f64,
    #[serde(default)]
    side_right: bool,
    #[serde(default)]
    ai_width: f64,
    #[serde(default)]
    extensions: Vec<String>,
    #[serde(default)]
    proxy_bypass: String,
    #[serde(default)]
    block_third_party_cookies: bool,
    #[serde(default)]
    send_gpc: bool,
    #[serde(default)]
    block_beacon: bool,
    #[serde(default)]
    block_geo: bool,
    #[serde(default)]
    block_media: bool,
    #[serde(default)]
    block_notifications: bool,
    #[serde(default)]
    block_clipboard: bool,
    #[serde(default)]
    warn_dangerous_dl: bool,
    #[serde(default = "default_browser_mask")]
    browser_mask: String,
    #[serde(default)]
    fp_domains: String,
    #[serde(default = "default_true")]
    strip_url_trackers: bool,
}

fn default_true() -> bool { true }

fn default_browser_mask() -> String {
    "chrome".into()
}

impl Default for PrivacyConfig {
    fn default() -> Self {
        Self {
            proxy: String::new(),
            proxy_user: String::new(),
            proxy_pass: String::new(),
            block_webrtc: true,
            block_trackers: true,
            strip_referrer: false,
            https_only: false,
            doh_url: String::new(),
            download_dir: String::new(),
            zoom: 1.0,
            top_height: 50.0,
            side_width: 0.0,
            side_right: false,
            ai_width: 0.0,
            extensions: Vec::new(),
            proxy_bypass: String::new(),
            block_third_party_cookies: false,
            send_gpc: true,
            block_beacon: false,
            block_geo: false,
            block_media: false,
            block_notifications: false,
            block_clipboard: false,
            warn_dangerous_dl: true,
            browser_mask: "chrome".into(),
            fp_domains: String::new(),
            strip_url_trackers: true,
        }
    }
}

#[derive(Clone, Serialize, Deserialize, Default)]
struct DownloadItem {
    id: String,
    name: String,
    url: String,
    path: String,
    status: String,
    time: String,
    received: u64,
    total: u64,
    speed: String,
}
struct AppState {
    sys: Mutex<System>,
    cfg: Mutex<PrivacyConfig>,
    active_tab: Mutex<Option<String>>,
    split_tab: Mutex<Option<String>>,
    tab_last_used: Mutex<std::collections::HashMap<String, std::time::Instant>>,
    tab_target_url: Mutex<std::collections::HashMap<String, String>>,
    mem_saver_secs: Mutex<u64>,
    mem_saver_whitelist: Mutex<Vec<String>>,
    pending_urls: Mutex<Vec<String>>,
    mem_saver_skip_media: Mutex<bool>,
    plugins: Mutex<Vec<String>>,
    wv_gen: Mutex<u32>,
    hidden: Mutex<bool>,
    downloads: Mutex<Vec<DownloadItem>>,
    zapret_pid: Mutex<Option<u32>>,
    cancel_downloads: Mutex<std::collections::HashSet<String>>,
    pending_confirm: Mutex<std::collections::HashMap<String, Option<String>>>,
}

#[tauri::command]
async fn fetch_suggestions(q: String) -> Vec<String> {
    let clean = q.trim().to_string();
    if clean.len() < 2 { return vec![]; }
    let enc: String = url::form_urlencoded::byte_serialize(clean.as_bytes()).collect();
    let base = concat!("https://duckduckgo.com", "/ac/", "?q=");
    let url = format!("{}{}&type=list", base, enc);
    let res = tauri::async_runtime::spawn_blocking(move || {
        use std::os::windows::process::CommandExt;
        let ps = format!(
            "[Console]::OutputEncoding=[Text.Encoding]::UTF8;(Invoke-WebRequest -Uri '{}' -UserAgent 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36' -UseBasicParsing -TimeoutSec 3).Content",
            url
        );
        std::process::Command::new("powershell")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &ps])
            .creation_flags(0x08000000)
            .output().ok()
            .and_then(|o| String::from_utf8(o.stdout).ok())
    }).await.ok().flatten();
    if let Some(body) = res {
        if let Ok(val) = serde_json::from_str::<serde_json::Value>(&body) {
            if let Some(arr) = val.get(1).and_then(|v| v.as_array()) {
                return arr.iter().filter_map(|x| x.as_str().map(String::from)).take(6).collect();
            }
        }
    }
    vec![]
}
#[tauri::command]
fn log_ui(msg: String) { dlog(&format!("UI: {}", msg)); }

#[derive(Serialize)]
struct SystemStats {
    cpu_percent: f32,
    ram_used_gb: f32,
    ram_total_gb: f32,
    ram_percent: f32,
    tabs_count: usize,
    webview_ram_mb: u64,
    active_labels: Vec<String>,
}

#[tauri::command]
async fn get_system_stats(app: tauri::AppHandle) -> SystemStats {
    let state = app.state::<AppState>();
    let mut sys = state.sys.lock().unwrap();
    sys.refresh_cpu_usage();
    sys.refresh_memory();
    sys.refresh_processes_specifics(sysinfo::ProcessesToUpdate::All, false, sysinfo::ProcessRefreshKind::nothing());
    let total = sys.total_memory() as f32 / 1_073_741_824.0;
    let used = sys.used_memory() as f32 / 1_073_741_824.0;
    let my_pid = sysinfo::Pid::from_u32(std::process::id());
    let mut tree_pids = std::collections::HashSet::new();
    tree_pids.insert(my_pid);
    for _ in 0..3 {
        let cur: Vec<sysinfo::Pid> = tree_pids.iter().copied().collect();
        for (pid, proc) in sys.processes() {
            if let Some(ppid) = proc.parent() {
                if cur.contains(&ppid) {
                    tree_pids.insert(*pid);
                }
            }
        }
    }
    let mut wv_bytes: u64 = 0;
    #[cfg(windows)]
    {
        #[repr(C)]
        #[derive(Default)]
        struct ProcessMemoryCountersEx {
            cb: u32,
            page_fault_count: u32,
            peak_working_set_size: usize,
            working_set_size: usize,
            quota_peak_paged_pool_usage: usize,
            quota_paged_pool_usage: usize,
            quota_peak_non_paged_pool_usage: usize,
            quota_non_paged_pool_usage: usize,
            pagefile_usage: usize,
            peak_pagefile_usage: usize,
            private_usage: usize,
        }
        #[link(name = "psapi")]
        extern "system" {
            fn GetProcessMemoryInfo(
                process: *mut core::ffi::c_void,
                ppsmemcounters: *mut ProcessMemoryCountersEx,
                cb: u32,
            ) -> i32;
        }
        use windows::Win32::Foundation::CloseHandle;
        use windows::Win32::System::Threading::{OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION};
        for pid in &tree_pids {
            unsafe {
                if let Ok(h) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid.as_u32()) {
                    let mut pmc = ProcessMemoryCountersEx {
                        cb: std::mem::size_of::<ProcessMemoryCountersEx>() as u32,
                        ..Default::default()
                    };
                    if GetProcessMemoryInfo(h.0, &mut pmc, pmc.cb) != 0 {
                        wv_bytes += pmc.private_usage as u64;
                    }
                    let _ = CloseHandle(h);
                }
            }
        }
    }
    #[cfg(not(windows))]
    for pid in &tree_pids {
        if let Some(proc) = sys.process(*pid) {
            wv_bytes += proc.memory();
        }
    }
    let active_labels: Vec<String> = app
        .webviews().keys().filter(|k| k.starts_with("tab-")).cloned().collect();
    let tabs_count = active_labels.len();
    SystemStats {
        cpu_percent: sys.global_cpu_usage(),
        ram_used_gb: (used * 10.0).round() / 10.0,
        ram_total_gb: (total * 10.0).round() / 10.0,
        ram_percent: if total > 0.0 { (used / total) * 100.0 } else { 0.0 },
        tabs_count,
        webview_ram_mb: wv_bytes / 1_048_576,
        active_labels,
    }
}



fn set_browser_video_boost(playing: bool) {
    #[cfg(windows)]
    unsafe {
        use windows::Win32::System::Threading::{
            GetCurrentProcess, SetProcessInformation, SetProcessWorkingSetSize,
            ProcessPowerThrottling, PROCESS_POWER_THROTTLING_CURRENT_VERSION,
            PROCESS_POWER_THROTTLING_EXECUTION_SPEED, PROCESS_POWER_THROTTLING_STATE,
        };
        let state = PROCESS_POWER_THROTTLING_STATE {
            Version: PROCESS_POWER_THROTTLING_CURRENT_VERSION,
            ControlMask: PROCESS_POWER_THROTTLING_EXECUTION_SPEED,
            StateMask: if playing { 0 } else { PROCESS_POWER_THROTTLING_EXECUTION_SPEED },
        };
        let _ = SetProcessInformation(
            GetCurrentProcess(),
            ProcessPowerThrottling,
            &state as *const _ as *const std::ffi::c_void,
            std::mem::size_of::<PROCESS_POWER_THROTTLING_STATE>() as u32,
        );
        if !playing {
            let _ = SetProcessWorkingSetSize(GetCurrentProcess(), usize::MAX, usize::MAX);
        }
    }
}

fn trim_browser_working_set() {
    #[cfg(windows)]
    unsafe {
        use windows::Win32::System::Threading::{GetCurrentProcess, SetProcessWorkingSetSize};
        let _ = SetProcessWorkingSetSize(GetCurrentProcess(), usize::MAX, usize::MAX);
    }
}

fn set_wv_low_memory(wv: &tauri::Webview, low: bool) {
    #[cfg(windows)]
    {
        let _ = wv.with_webview(move |platform| unsafe {
            use webview2_com::Microsoft::Web::WebView2::Win32::{
                ICoreWebView2_19,
                COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
                COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
            };
            use windows::core::Interface;
            if let Ok(c19) = platform.controller().CoreWebView2().and_then(|c| c.cast::<ICoreWebView2_19>()) {
                let lvl = if low {
                    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
                } else {
                    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
                };
                let _ = c19.SetMemoryUsageTargetLevel(lvl);
            }
        });
    }
}

pub(crate) fn native_resume_webview(wv: &tauri::Webview) {
    set_wv_low_memory(wv, false);
    #[cfg(windows)]
    {
        let _ = wv.with_webview(|platform| unsafe {
            use windows::Win32::Foundation::HWND;
            use windows::Win32::Graphics::Gdi::{RedrawWindow, RDW_INVALIDATE, RDW_UPDATENOW, RDW_ALLCHILDREN};
            let ctrl = platform.controller();
            let _ = ctrl.SetIsVisible(true);
            let mut b = windows::Win32::Foundation::RECT::default();
            if ctrl.Bounds(&mut b).is_ok() {
                let _ = ctrl.SetBounds(b);
            }
            let _ = ctrl.NotifyParentWindowPositionChanged();
            let mut hwnd = HWND::default();
            if ctrl.ParentWindow(&mut hwnd).is_ok() && !hwnd.is_invalid() {
                let _ = RedrawWindow(Some(hwnd), None, None, RDW_INVALIDATE | RDW_UPDATENOW | RDW_ALLCHILDREN);
            }
        });
    }
}

fn suspend_and_capture_tab(app: &tauri::AppHandle, label: &str) {
    if let Some(st) = app.try_state::<AppState>() {
        st.tab_last_used.lock().unwrap().remove(label);
    }
    if let Some(wv) = app.get_webview(label) {
        set_wv_low_memory(&wv, true);
    }
    trim_browser_working_set();
    let _ = app.emit("tab-suspended", serde_json::json!({ "label": label }));
}

#[tauri::command]
fn suspend_tab_webview(app: tauri::AppHandle, label: String) -> Result<(), String> {
    if label.starts_with("tab-") {
        suspend_and_capture_tab(&app, &label);
    }
    Ok(())
}

#[tauri::command]
fn suspend_all_webviews(app: tauri::AppHandle) -> Result<(), String> {
    let st = app.state::<AppState>();
    let act = st.active_tab.lock().unwrap().clone();
    let sp = st.split_tab.lock().unwrap().clone();
    let wl = st.mem_saver_whitelist.lock().unwrap().clone();
    let skip_media = *st.mem_saver_skip_media.lock().unwrap();
    let labels: Vec<String> = app
        .webviews().keys().filter(|k| k.starts_with("tab-")).cloned().collect();
    for l in labels {
        if act.as_deref() == Some(l.as_str()) || sp.as_deref() == Some(l.as_str()) {
            continue;
        }
        if let Some(wv) = app.get_webview(&l) {
            if skip_media && is_wv_playing_audio(&wv) {
                continue;
            }
            if !wl.is_empty() {
                let in_wl = wv.url().ok().and_then(|u| u.host_str().map(|h| h.to_ascii_lowercase()))
                    .map(|host| wl.iter().any(|w| host == *w || host.ends_with(&format!(".{w}"))))
                    .unwrap_or(false);
                if in_wl { continue; }
            }
            suspend_and_capture_tab(&app, &l);
        }
    }
    trim_browser_working_set();
    Ok(())
}

fn settings_file_path(app: &tauri::AppHandle) -> std::path::PathBuf {
    app.path()
        .app_local_data_dir()
        .unwrap_or_else(|_| std::path::PathBuf::from("."))
        .join("settings.json")
}

#[tauri::command]
fn save_settings_file(app: tauri::AppHandle, json: String) -> Result<(), String> {
    let path = settings_file_path(&app);
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let tmp = path.with_extension("json.tmp");
    std::fs::write(&tmp, json.as_bytes()).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, &path).or_else(|_| std::fs::write(&path, json.as_bytes())).map_err(|e| e.to_string())
}

#[tauri::command]
fn load_settings_file(app: tauri::AppHandle) -> String {
    let path = settings_file_path(&app);
    std::fs::read_to_string(path).unwrap_or_default()
}

#[tauri::command]
fn export_settings_backup(json: String, file_name: Option<String>) -> Result<bool, String> {
    let fname = file_name.unwrap_or_else(|| "enzli-profile-backup.json".to_string());
    let mut dlg = rfd::FileDialog::new().set_file_name(&fname);
    if fname.ends_with(".enzli") {
        dlg = dlg.add_filter("Enzli Backup", &["enzli"]).add_filter("JSON", &["json"]);
    } else {
        dlg = dlg.add_filter("JSON", &["json"]).add_filter("Enzli Backup", &["enzli"]);
    }
    let Some(path) = dlg.save_file() else { return Ok(false); };
    std::fs::write(path, json.as_bytes()).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
fn import_settings_backup() -> Result<Option<String>, String> {
    let Some(path) = rfd::FileDialog::new()
        .add_filter("Enzli Backup / JSON", &["enzli", "json"])
        .pick_file() else { return Ok(None); };
    let data = std::fs::read_to_string(path).map_err(|e| e.to_string())?;
    Ok(Some(data))
}

#[tauri::command]
fn pick_background_file() -> Option<String> {
    rfd::FileDialog::new()
        .add_filter("Media", &["png", "jpg", "jpeg", "webp", "gif", "mp4", "webm"])
        .pick_file().map(|p| p.to_string_lossy().to_string())
}

#[tauri::command]
fn pick_download_folder() -> Option<String> {
    rfd::FileDialog::new().pick_folder().map(|p| p.to_string_lossy().to_string())
}

#[derive(Serialize, Deserialize, Clone)]
struct ExtensionInfo {
    id: String, name: String, version: String,
    kind: String, enabled: bool, description: String,
}

#[tauri::command]
fn get_rust_plugins() -> Vec<ExtensionInfo> {
    vec![
        ExtensionInfo {
            id: "rust-adblock".into(), name: "Enzli Shield (uBlock Engine)".into(),
            version: "1.0.0".into(), kind: "rust".into(), enabled: true,
            description: "Сетевой и косметический блокировщик рекламы на базах uBlock Origin uAssets".into(),
        },
        ExtensionInfo {
            id: "rust-fp".into(), name: "Fingerprint Guard".into(),
            version: "1.0.0".into(), kind: "rust".into(), enabled: false,
            description: "Спуфинг Canvas и WebGL отпечатков".into(),
        },
    ]
}

#[tauri::command]
fn set_rust_plugins(state: tauri::State<'_, AppState>, ids: Vec<String>) {
    *state.plugins.lock().unwrap() = ids;
}


#[tauri::command]
async fn check_external_ip(state: tauri::State<'_, AppState>) -> Result<serde_json::Value, String> {
    let raw_proxy = state.cfg.lock().unwrap().proxy.trim().to_string();
    tauri::async_runtime::spawn_blocking(move || -> Result<serde_json::Value, String> {
        use std::os::windows::process::CommandExt;
        let proxy_candidates: Vec<String> = if raw_proxy.is_empty() {
            vec![String::new()]
        } else if raw_proxy.contains("://") {
            vec![raw_proxy.replace("socks5://", "socks5h://")]
        } else {
            vec![format!("socks5h://{}", raw_proxy), format!("http://{}", raw_proxy)]
        };
        let endpoints = [
            "https://ipify.org",
            "https://ipwho.is",
        ];
        for px in &proxy_candidates {
            for ep in endpoints {
                let mut cmd = std::process::Command::new("curl.exe");
                cmd.args(["-4", "-sSL", "--max-time", "4", ep]);
                if !px.is_empty() { cmd.args(["-x", px]); }
                #[cfg(windows)]
                cmd.creation_flags(0x08000000);
                if let Ok(out) = cmd.output() {
                    if out.status.success() {
                        if let Ok(v) = serde_json::from_slice::<serde_json::Value>(&out.stdout) {
                            if v.get("success").and_then(|x| x.as_bool()) == Some(false) { continue; }
                            if let Some(ip) = v.get("ip").and_then(|x| x.as_str()) {
                                let clean = ip.trim();
                                if !clean.is_empty() {
                                    let mut geo = v.get("country_code").and_then(|x| x.as_str()).unwrap_or("").to_string();
                                    if geo.is_empty() && !clean.contains(':') {
                                        let mut gcmd = std::process::Command::new("curl.exe");
                                        gcmd.args(["-4", "-sSL", "--max-time", "3", &format!("https://ipwho.is{}", clean)]);
                                        if !px.is_empty() { gcmd.args(["-x", px]); }
                                        #[cfg(windows)]
                                        gcmd.creation_flags(0x08000000);
                                        if let Ok(gout) = gcmd.output() {
                                            if let Ok(gv) = serde_json::from_slice::<serde_json::Value>(&gout.stdout) {
                                                if let Some(cc) = gv.get("country_code").and_then(|x| x.as_str()) {
                                                    geo = cc.to_string();
                                                }
                                            }
                                        }
                                    }
                                    return Ok(serde_json::json!({ "ip": clean, "geo": geo, "proxied": !px.is_empty() }));
                                }
                            }
                        }
                    }
                }
            }
        }
        Err("IP lookup failed".into())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn check_proxy(proxy: String) -> Result<(), String> {
    let addr = proxy.trim()
        .trim_start_matches("http://")
        .trim_start_matches("https://")
        .trim_start_matches("socks5://");
    if addr.is_empty() { return Ok(()); }
    use std::net::ToSocketAddrs;
    let mut addrs = addr.to_socket_addrs()
        .map_err(|_| "Неверный формат адреса прокси".to_string())?;
    let sock = addrs.next().ok_or("Не удалось разрешить адрес")?;
    std::net::TcpStream::connect_timeout(&sock, std::time::Duration::from_secs(2))
        .map(|_| ())
        .map_err(|_| "Прокси-сервер недоступен".to_string())
}


#[tauri::command]
fn wipe_domain_cookies(app: tauri::AppHandle, domain: String) {
    let clean = domain
        .trim()
        .trim_start_matches("https://")
        .trim_start_matches("http://")
        .split('/')
        .next()
        .unwrap_or("")
        .trim_start_matches("www.")
        .to_ascii_lowercase();
    if clean.is_empty() { return; }
    #[cfg(windows)]
    {
        let target = app.webviews().keys().find(|k| *k == "ui" || k.starts_with("tab-")).cloned();
        if let Some(lbl) = target {
            if let Some(wv) = app.get_webview(&lbl) {
                let d_clone = clean.clone();
                let _ = wv.with_webview(move |platform| unsafe {
                    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_2;
                    use windows::core::{Interface, HSTRING};
                    if let Ok(c2) = platform.controller().CoreWebView2().and_then(|c| c.cast::<ICoreWebView2_2>()) {
                        if let Ok(cm) = c2.CookieManager() {
                            let _ = cm.DeleteCookiesWithDomainAndPath(&HSTRING::new(), &HSTRING::from(d_clone.as_str()), &HSTRING::from("/"));
                            let dot_dom = format!(".{}", d_clone);
                            let _ = cm.DeleteCookiesWithDomainAndPath(&HSTRING::new(), &HSTRING::from(dot_dom.as_str()), &HSTRING::from("/"));
                        }
                    }
                });
            }
        }
    }
}

#[tauri::command]
fn clear_browser_data(
    app: tauri::AppHandle,
    cookies: Option<bool>,
    cache: Option<bool>,
    passwords: Option<bool>,
) -> Result<(), String> {
    #[cfg(windows)]
    {
        let c_all = cookies.is_none() && cache.is_none() && passwords.is_none();
        let do_cookies = c_all || cookies.unwrap_or(false);
        let do_cache = c_all || cache.unwrap_or(false);
        let do_pass = c_all || passwords.unwrap_or(false);
        let mut targets: Vec<String> = vec!["ui".into()];
        if let Some(tab) = app.webviews().keys().find(|k| k.starts_with("tab-")).cloned() {
            targets.push(tab);
        }
        for lbl in targets {
            if let Some(wv) = app.get_webview(&lbl) {
                let _ = wv.with_webview(move |platform| {
                    use webview2_com::Microsoft::Web::WebView2::Win32::{
                        ICoreWebView2Profile2, ICoreWebView2_13,
                        COREWEBVIEW2_BROWSING_DATA_KINDS_ALL_DOM_STORAGE,
                        COREWEBVIEW2_BROWSING_DATA_KINDS_COOKIES,
                        COREWEBVIEW2_BROWSING_DATA_KINDS_DISK_CACHE,
                        COREWEBVIEW2_BROWSING_DATA_KINDS_GENERAL_AUTOFILL,
                        COREWEBVIEW2_BROWSING_DATA_KINDS_PASSWORD_AUTOSAVE,
                    };
                    use windows::core::Interface;
                    unsafe {
                        let c = platform.controller().CoreWebView2();
                        if let Ok(wv13) = c.and_then(|x| x.cast::<ICoreWebView2_13>()) {
                            if let Ok(p2) = wv13.Profile().and_then(|p| p.cast::<ICoreWebView2Profile2>()) {
                                if c_all {
                                    let _ = p2.ClearBrowsingDataAll(None);
                                    return;
                                }
                                let mut kinds = COREWEBVIEW2_BROWSING_DATA_KINDS_ALL_DOM_STORAGE;
                                if !do_cookies {
                                    kinds = std::mem::zeroed();
                                } else {
                                    kinds |= COREWEBVIEW2_BROWSING_DATA_KINDS_COOKIES;
                                }
                                if do_cache {
                                    kinds |= COREWEBVIEW2_BROWSING_DATA_KINDS_DISK_CACHE;
                                }
                                if do_pass {
                                    kinds |= COREWEBVIEW2_BROWSING_DATA_KINDS_PASSWORD_AUTOSAVE
                                        | COREWEBVIEW2_BROWSING_DATA_KINDS_GENERAL_AUTOFILL;
                                }
                                let _ = p2.ClearBrowsingData(kinds, None);
                            }
                        }
                    }
                });
            }
        }
    }
    Ok(())
}
#[tauri::command]
async fn get_site_icon(domain: String) -> Option<String> {
    let clean = domain.trim().to_string();
    if clean.is_empty() { return None; }
    tauri::async_runtime::spawn_blocking(move || {
        use std::os::windows::process::CommandExt;
        let base = concat!("https://duckduckgo.com", "/ip3/");
        let url = format!("{}{}.ico", base, clean);
        let ps = format!(
            "$b=(Invoke-WebRequest -Uri '{}' -UserAgent 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36' -UseBasicParsing -TimeoutSec 2).Content;[Convert]::ToBase64String($b)",
            url
        );
        let out = std::process::Command::new("powershell")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &ps])
            .creation_flags(0x08000000).output().ok()?;
        let b64 = String::from_utf8(out.stdout).ok()?.trim().to_string();
        if b64.len() > 40 { Some(format!("data:image/x-icon;base64,{}", b64)) } else { None }
    }).await.ok().flatten()
}
fn content_rect(win: &tauri::Window, top_h: f64, side_w: f64, ai_w: f64) -> (f64, f64, f64, f64) {
    let scale = win.scale_factor().unwrap_or(1.0);
    let size = win
        .inner_size()
        .map(|s| s.to_logical::<f64>(scale))
        .unwrap_or(tauri::LogicalSize::new(1280.0, 800.0));
    let x = side_w.max(0.0);
    let w = (size.width - x - ai_w.max(0.0)).max(120.0);
    let y = if top_h <= 0.0 { 0.0 } else { top_h.max(36.0) };
    let h = (size.height - y).max(100.0);
    (x, y, w, h)
}

#[tauri::command]
fn set_privacy_config(
    app: tauri::AppHandle,
    state: tauri::State<'_, AppState>,
    cfg: PrivacyConfig,
) {
    let old = state.cfg.lock().unwrap().clone();
    *state.cfg.lock().unwrap() = cfg.clone();
    let net_changed = old.proxy != cfg.proxy
        || old.doh_url != cfg.doh_url
        || old.block_webrtc != cfg.block_webrtc
        || old.strip_referrer != cfg.strip_referrer
        || old.block_trackers != cfg.block_trackers
        || old.extensions != cfg.extensions
        || old.proxy_bypass != cfg.proxy_bypass
        || old.block_third_party_cookies != cfg.block_third_party_cookies
        || old.send_gpc != cfg.send_gpc
        || old.block_beacon != cfg.block_beacon
        || old.block_geo != cfg.block_geo
        || old.block_media != cfg.block_media
        || old.block_notifications != cfg.block_notifications
        || old.block_clipboard != cfg.block_clipboard
        || old.browser_mask != cfg.browser_mask
        || old.fp_domains != cfg.fp_domains
        || old.strip_url_trackers != cfg.strip_url_trackers;
    if net_changed {
        *state.wv_gen.lock().unwrap() += 1;
        let tabs: Vec<String> = app
            .webviews().keys().filter(|k| k.starts_with("tab-")).cloned().collect();
        for lbl in tabs {
            if let Some(wv) = app.get_webview(&lbl) {
                let _ = wv.close();
            }
        }
    }
    layout::apply(&app);
    let _ = app.emit("layout-stale", ());
}

fn strip_tracking_params(raw_url: &str) -> String {
    let Ok(mut u) = url::Url::parse(raw_url) else { return raw_url.to_string(); };
    if u.query().is_none() { return raw_url.to_string(); }
    const BAD_EXACT: &[&str] = &[
        "fbclid", "gclid", "dclid", "gbraid", "wbraid", "yclid", "ysclid",
        "msclkid", "ttclid", "twclid", "igshid", "mc_cid", "mc_eid",
        "_openstat", "si", "ref_src", "ref_url", "spm", "scm", "aff_id",
    ];
    let kept: Vec<(String, String)> = u
        .query_pairs()
        .filter(|(k, _)| {
            let kl = k.to_ascii_lowercase();
            !kl.starts_with("utm_") && !BAD_EXACT.contains(&kl.as_str())
        })
        .map(|(k, v)| (k.into_owned(), v.into_owned()))
        .collect();
    if kept.is_empty() {
        u.set_query(None);
    } else {
        u.query_pairs_mut().clear().extend_pairs(kept);
    }
    u.to_string()
}



fn ensure_tab_wv(
    app: &tauri::AppHandle,
    state: &AppState,
    win_id: &str,
    label: &str,
    target: &str,
) {
    let mut final_target = target.to_string();
    if state.cfg.lock().unwrap().https_only {
        if let Some(rest) = final_target.strip_prefix("http://") {
            final_target = format!("https://{rest}");
        }
    }
    state.tab_target_url.lock().unwrap().insert(label.to_string(), final_target.clone());
    if app.get_webview(label).is_some() {
        return;
    }
    let Some(win) = app.get_window(win_id) else { return; };
    let cfg = state.cfg.lock().unwrap().clone();
    let mut final_target = if cfg.strip_url_trackers { strip_tracking_params(target) } else { target.to_string() };
    if cfg.https_only && final_target.starts_with("http://") {
        final_target = format!("https://{}", &final_target[7..]);
    }
    let mut args: Vec<String> = Vec::new();
    let clean_proxy = {
        let raw = cfg.proxy.trim();
        if let Some(at_pos) = raw.rfind('@') {
            if let Some(scheme_pos) = raw.find("://") {
                format!("{}{}", &raw[..scheme_pos + 3], &raw[at_pos + 1..])
            } else {
                raw[at_pos + 1..].to_string()
            }
        } else {
            raw.to_string()
        }
    };
    if !clean_proxy.is_empty() {
        args.push(format!("--proxy-server={}", clean_proxy));
        if !cfg.proxy_bypass.trim().is_empty() {
            args.push(format!("--proxy-bypass-list={}", cfg.proxy_bypass.trim()));
        }
    }
    if cfg.block_third_party_cookies {
        args.push("--test-third-party-cookie-phaseout".into());
    }
    if cfg.block_webrtc {
        args.push(
            "--force-webrtc-ip-handling-policy=disable_non_proxied_udp".into()
        );
        args.push("--enforce-webrtc-ip-permission-check".into());
    }
    if cfg.strip_referrer {
        args.push("--no-referrers".into());
    }
    if !cfg.doh_url.trim().is_empty() {
        let base = cfg.doh_url.trim().trim_end_matches('/');
        args.push("--dns-over-https-mode=secure".into());
        args.push(format!("--dns-over-https-templates={}/dns-query", base));
    }
    let parsed = url::Url::parse(&final_target)
        .unwrap_or_else(|_| url::Url::parse("https://duckduckgo.com").unwrap());
    let z = view::zoom(app);
    let (x, y, w, h) = content_rect(&win, cfg.top_height * z, cfg.side_width * z, cfg.ai_width * z);
    let app_title = app.clone();
    let lbl_title = label.to_string();
    let app_nav = app.clone();
    let lbl_nav = label.to_string();
    let app_ld = app.clone(); let lbl_ld = label.to_string();
    let mut builder = WebviewBuilder::new(label, WebviewUrl::External(parsed)).on_page_load(move |wv, pl| {
        if let Ok(cur_u) = wv.url() {
            if cur_u.as_str() == pl.url().as_str() {
                let st = matches!(pl.event(), tauri::webview::PageLoadEvent::Started);
                let _ = app_ld.emit("tab-loading", serde_json::json!({ "label": lbl_ld, "loading": st }));
                let u_str = pl.url().as_str().to_string();
                if u_str.starts_with("https://") {
                    if st {
                        let gen = NAV_LOAD_GEN.fetch_add(1, std::sync::atomic::Ordering::SeqCst) + 1;
                        let app_chk = app_ld.clone();
                        tauri::async_runtime::spawn(async move {
                            let _ = tauri::async_runtime::spawn_blocking(|| std::thread::sleep(std::time::Duration::from_secs(9))).await;
                            if NAV_LOAD_GEN.load(std::sync::atomic::Ordering::SeqCst) == gen && is_winws_running() {
                                zapret_on_nav_result(&app_chk, false, false);
                            }
                        });
                    } else {
                        NAV_LOAD_GEN.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
                        zapret_on_nav_result(&app_ld, true, false);
                    }
                }
            }
        }
    })
        .on_document_title_changed(move |wv_t, title| {
            if let Some(v_flag) = title.strip_prefix("__ENZLI_VID__:") { set_browser_video_boost(v_flag == "1"); return; } if let Some(new_u) = title.strip_prefix("__ENZLI_URL__:") { let _ = app_title.emit("tab-url", serde_json::json!({ "label": lbl_title, "url": new_u })); return; } if let Some(act) = title.strip_prefix("__ENZLI_HK__:") { let _ = app_title.emit("app-hotkey", act); return; } if let Some(ext_id) = title.strip_prefix("__ENZLI_EXT__:") { let _ = app_title.emit("cws-install-req", serde_json::json!({ "id": ext_id.trim() })); return; } if let Some(rest) = title.strip_prefix("__ENZLI_FIND__:") { let parts: Vec<&str> = rest.split(':').collect(); if parts.len() == 2 { let _ = app_title.emit("tab-find-res", serde_json::json!({ "act": parts[0].parse::<i32>().unwrap_or(0), "tot": parts[1].parse::<i32>().unwrap_or(0) })); } return; }
            if let Ok(cur_u) = wv_t.url() {
                let u_str = cur_u.to_string();
                if u_str.starts_with("http://") || u_str.starts_with("https://") {
                    let _ = app_title.emit("tab-url", serde_json::json!({ "label": lbl_title, "url": u_str }));
                }
            }
            let _ = app_title.emit(
                "tab-title",
                serde_json::json!({ "label": lbl_title, "title": title })
            );
        })
        .on_page_load(|wv, _| {
            #[cfg(windows)]
            let _ = wv.with_webview(|platform| unsafe {
                if let Ok(core) = platform.controller().CoreWebView2() {
                    if let Ok(settings) = core.Settings() {
                        let _ = settings.SetAreDefaultContextMenusEnabled(true);
                    }
                }
            });
        })        .on_navigation(move |u| {
            let s = u.to_string();
            if let Some(ext_id) = s.strip_prefix("enzli-install://") {
                let id_clean = ext_id.trim_matches('/').to_string();
                let _ = app_nav.emit("cws-install-req", serde_json::json!({ "id": id_clean }));
                let _ = app_nav.emit_to("ui", "cws-install-req", serde_json::json!({ "id": id_clean }));
                return false;
            }
            let _ = app_nav.emit(
                "tab-url",
                serde_json::json!({ "label": lbl_nav, "url": s })
            );
            true
        })
        .on_new_window({
            let app_nw = app.clone(); let lbl_nw = label.to_string();
            move |u, _| {
                let s = u.to_string();
                if s.starts_with("http://") || s.starts_with("https://") {
                    let _ = app_nw.emit(
                        "tab-open-new",
                        serde_json::json!({ "url": s, "from": lbl_nw })
                    );
                }
                tauri::webview::NewWindowResponse::Deny
            }
        })
        .on_download({
            let app_dl = app.clone();
            let dl_dir = cfg.download_dir.clone();
            move |_, event| {
                use tauri::webview::DownloadEvent;
                let st = app_dl.state::<AppState>();
                match event {
                    DownloadEvent::Requested { url, destination } => {
                        let base = if !dl_dir.trim().is_empty() {
                            std::path::PathBuf::from(dl_dir.trim())
                        } else {
                            std::env::var("USERPROFILE")
                                .map(|u| std::path::PathBuf::from(u).join("Downloads"))
                                .unwrap_or_else(|_| std::env::temp_dir())
                        };
                        let _ = std::fs::create_dir_all(&base);
                        let fname = destination
                            .file_name()
                            .and_then(|n| n.to_str())
                            .filter(|s| !s.is_empty())
                            .unwrap_or("download.bin")
                            .to_string();
                        if fname.to_ascii_lowercase().ends_with(".crx") {
                            let cid: String = fname.chars().take(32).filter(|c| c.is_ascii_lowercase()).collect();
                            if cid.len() == 32 {
                                let signed_url = url.to_string();
                                let app_cws = app_dl.clone();
                                let _ = app_cws.emit("cws-install-progress", serde_json::json!({ "id": cid }));
    std::thread::spawn(move || {
                                    use std::os::windows::process::CommandExt;
                                    let ext_dir = std::env::var("LOCALAPPDATA")
                                        .map(|d| std::path::PathBuf::from(d).join("Enzli").join("extensions"))
                                        .unwrap_or_else(|_| std::env::temp_dir().join("enzli_ext"));
                                    let _ = std::fs::create_dir_all(&ext_dir);
                                    let ts = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0); let crx_p = ext_dir.join(format!("{}_{}.crx", cid, ts));
                                    let fallback_url = format!(
                                        concat!(
                                            "https://clients2.", "google.",
                                            "com/service/update2/crx?response=redirect&os=win&arch=x64&os_arch=x86_64&nacl_arch=x86-64&prod=chromecrx&prodchannel=unknown&prodversion=134.0.0.0&acceptformat=crx2,crx3&x=id%3D",
                                            "{}", "%26uc"
                                        ),
                                        cid
                                    );
                                    for u in [&signed_url, &fallback_url] {
                                        let _ = std::process::Command::new("curl.exe")
                                            .args([
                                                "-sSL", "--max-time", "20",
                                                "-A", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
                                                "-o", &crx_p.to_string_lossy(),
                                                u,
                                            ])
                                            .creation_flags(0x08000000)
                                            .output();
                                        if crx_p.metadata().map(|m| m.len() > 256).unwrap_or(false) { break; }
                                    }
                                    match unpack_crx_to_json(&crx_p, &cid) {
                                        Ok(info) => { let _ = app_cws.emit("cws-extension-installed", info); }
                                        Err(err) => { let _ = app_cws.emit("cws-install-error", serde_json::json!({ "msg": format!("Ошибка CRX: {}", err) })); }
                                    }
                                });
                                return false;
                            }
                        }
                        if cfg.warn_dangerous_dl {
                            let low = fname.to_ascii_lowercase();
                            let risky = [".exe", ".bat", ".cmd", ".scr", ".vbs", ".msi", ".ps1", ".hta"].iter().any(|ext| low.ends_with(ext));
                            if risky {
                                let ok = rfd::MessageDialog::new()
                                    .set_level(rfd::MessageLevel::Warning)
                                    .set_title("Потенциально опасный файл")
                                    .set_description(format!("Файл «{}» является исполняемым и может нанести вред компьютеру. Продолжить сохранение?", fname))
                                    .set_buttons(rfd::MessageButtons::YesNo)
                                    .show();
                                if ok != rfd::MessageDialogResult::Yes {
                                    return false;
                                }
                            }
                        }
                        let picked = rfd::FileDialog::new()
                            .set_directory(&base)
                            .set_file_name(&fname)
                            .save_file();
                        let Some(final_path) = picked else {
                            return false;
                        };
                        if let Some(par) = final_path.parent() {
                            let _ = std::fs::create_dir_all(par);
                        }
                        *destination = final_path.clone();
                        let final_name = final_path
                            .file_name()
                            .and_then(|n| n.to_str())
                            .unwrap_or(&fname)
                            .to_string();
                        let dl_id = format!(
                            "dl-{}",
                            std::time::SystemTime::now()
                                .duration_since(std::time::UNIX_EPOCH)
                                .map(|d| d.as_millis())
                                .unwrap_or(0)
                        );
                        let item = DownloadItem {
                            id: dl_id,
                            name: final_name,
                            url: url.to_string(),
                            path: final_path.to_string_lossy().to_string(),
                            status: "loading".into(),
                            time: "сейчас".into(),
                            received: 0,
                            total: 0,
                            speed: String::new(),
                        };
                        {
                            let mut list = st.downloads.lock().unwrap();
                            list.insert(0, item.clone());
                            list.truncate(100);
                        }
                        let _ = app_dl.emit("tab-download", &item);
                        let _ = app_dl.emit_to("ui", "tab-download", &item);
                        true
                    }
                    DownloadEvent::Finished { url, path, success } => {
                        let p_str = path
                            .map(|p| p.to_string_lossy().to_string())
                            .unwrap_or_default();
                        let u_str = url.to_string();
                        {
                            let mut list = st.downloads.lock().unwrap();
                            if let Some(it) = list.iter_mut().find(|d| {
                                d.status == "loading"
                                    && (d.path == p_str || d.url == u_str || !p_str.is_empty())
                            }) {
                                if it.status != "canceled" {
                                    it.status = if success { "done" } else { "error" }.into();
                                    it.speed = String::new();
                                    if success && it.total > 0 {
                                        it.received = it.total;
                                    }
                                    if !p_str.is_empty() {
                                        it.path = p_str.clone();
                                    }
                                }
                            }
                        }
                        if p_str.to_ascii_lowercase().ends_with(".zip") && p_str.contains("extensions") {
                            if !success {
                                let _ = app_dl.emit("cws-install-error", serde_json::json!({ "msg": "Сброс соединения Google — включите Zapret в меню расширений" }));
                            } else {
                                let crx_p = std::path::PathBuf::from(&p_str);
                                if let Some(stem) = crx_p.file_stem().and_then(|s| s.to_str()) {
                                    let cid = stem.to_string();
                                    let app_cws = app_dl.clone();
                                    std::thread::spawn(move || {
                                        match unpack_crx_to_json(&crx_p, &cid) {
                                            Ok(info) => { let _ = app_cws.emit("cws-extension-installed", info); }
                                            Err(err) => { let _ = app_cws.emit("cws-install-error", serde_json::json!({ "msg": err })); }
                                        }
                                    });
                                }
                            }
                        }
                        true
                    }
                    _ => true,
                }
            }
        });
    let valid_exts: Vec<String> = cfg
        .extensions
        .iter()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty() && std::path::Path::new(s).join("manifest.json").exists())
        .collect();
    let net_bucket = if clean_proxy.is_empty() {
        "direct".to_string()
    } else {
        use std::hash::{Hash, Hasher};
        let mut h = std::collections::hash_map::DefaultHasher::new();
        clean_proxy.hash(&mut h);
        cfg.proxy_bypass.trim().hash(&mut h);
        format!("proxy_{:016x}", h.finish())
    };
    let dir = std::env::temp_dir().join("enzli_wv_custom").join(net_bucket);
    let _ = std::fs::create_dir_all(&dir);
    builder = builder.data_directory(dir).browser_extensions_enabled(true);
    args.push("--force-gpu-mem-available-mb=512".into());
    args.push("--ignore-gpu-blocklist".into());
    args.push("--enable-gpu-rasterization".into());
    args.push("--enable-zero-copy".into());
    args.push("--enable-features=PlatformHEVCDecoderSupport,MediaFoundationClearPlayback".into());
    args.push("--autoplay-policy=no-user-gesture-required".into());
    let final_args = args.join(" ");
    builder = builder.additional_browser_args(&final_args);
    let mut init_js = String::from(
        "(()=>{try{const st=document.createElement('style');st.id='__enzli_boot_bg';st.textContent='html{background:#09090d!important}';(document.head||document.documentElement).appendChild(st);const rm=()=>{const el=document.getElementById('__enzli_boot_bg');if(el)el.remove();};window.addEventListener('DOMContentLoaded',()=>setTimeout(rm,60),{once:true});window.addEventListener('load',rm,{once:true});setTimeout(rm,1200);window.addEventListener('beforeunload',()=>{try{if(!document.getElementById('__enzli_boot_bg')){const s2=document.createElement('style');s2.id='__enzli_boot_bg';s2.textContent='html,body{background:#09090d!important}';(document.head||document.documentElement).appendChild(s2);}}catch{}});}catch{}})();"
    );
    let shield_on = state.plugins.lock().unwrap().iter().any(|x| x == "rust-adblock");
    if shield_on {
        let shield_js = app.state::<adblock::AdblockState>().get_url_cosmetics(&final_target);
        if !shield_js.is_empty() {
            init_js.push_str(&shield_js);
        }
    }
    if !cfg.proxy_user.is_empty() { init_js.push_str(&format!("window.__enzliProxyAuth={{u:{:?},p:{:?}}};", cfg.proxy_user, cfg.proxy_pass)); }
    let dom_js = ghost::build_domain_shield_js(&cfg.fp_domains);
    if !dom_js.is_empty() { init_js.push_str(&dom_js); }
    let stealth_js = ghost::build_browser_stealth_js(&cfg.browser_mask);
    if !stealth_js.is_empty() { init_js.push_str(&stealth_js); }
    if cfg.strip_url_trackers {
        init_js.push_str("(()=>{try{const u=new URL(location.href);const bad=['fbclid','gclid','yclid','ysclid','msclkid','ttclid','twclid','igshid','mc_cid','mc_eid','_openstat','si'];let ch=false;[...u.searchParams.keys()].forEach(k=>{const l=k.toLowerCase();if(l.startsWith('utm_')||bad.includes(l)){u.searchParams.delete(k);ch=true;}});if(ch)history.replaceState(history.state,'',u.toString());}catch{}})();");
    }
    init_js.push_str(
        "(()=>{let lastU=location.href;const rep=()=>{if(location.href!==lastU){lastU=location.href;const t=document.title;document.title='__ENZLI_URL__:'+lastU;setTimeout(()=>{if(document.title.startsWith('__ENZLI_URL__:'))document.title=t;},0);}};const ps=history.pushState;history.pushState=function(){const r=ps.apply(this,arguments);rep();return r;};const rs=history.replaceState;history.replaceState=function(){const r=rs.apply(this,arguments);rep();return r;};window.addEventListener('popstate',rep);window.addEventListener('hashchange',rep);})();"
    );
    init_js.push_str(
        "(()=>{let vOn=false;const chk=()=>{const playing=!document.hidden&&[...document.querySelectorAll('video')].some(v=>!v.paused&&!v.ended&&v.readyState>2);if(playing!==vOn){vOn=playing;const t=document.title;document.title='__ENZLI_VID__:'+(playing?'1':'0');setTimeout(()=>{if(document.title.startsWith('__ENZLI_VID__:'))document.title=t;},0);}};document.addEventListener('play',chk,true);document.addEventListener('playing',chk,true);document.addEventListener('pause',chk,true);document.addEventListener('ended',chk,true);document.addEventListener('visibilitychange',chk);setInterval(chk,2500);const preOrigins=new Set();const prep=()=>{document.querySelectorAll('iframe').forEach(f=>{if(!f.hasAttribute('allowfullscreen'))f.setAttribute('allowfullscreen','true');const al=f.getAttribute('allow')||'';if(!al.includes('fullscreen'))f.setAttribute('allow',(al?al+'; ':'')+'fullscreen; autoplay; encrypted-media; picture-in-picture');try{const s=f.src;if(s&&s.startsWith('http')){const o=new URL(s).origin;if(o!==location.origin&&!preOrigins.has(o)){preOrigins.add(o);['dns-prefetch','preconnect'].forEach(rel=>{const l=document.createElement('link');l.rel=rel;l.href=o;l.crossOrigin='anonymous';(document.head||document.documentElement).appendChild(l);});}}}catch{}});document.querySelectorAll('video').forEach(v=>{if(v.preload==='none'||!v.preload)v.preload='auto';});};if(document.documentElement){new MutationObserver(prep).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});}window.addEventListener('DOMContentLoaded',prep,{once:true});const ep=Element.prototype;if(!ep.webkitRequestFullscreen&&ep.requestFullscreen)ep.webkitRequestFullscreen=ep.requestFullscreen;if(!ep.mozRequestFullScreen&&ep.requestFullscreen)ep.mozRequestFullScreen=ep.requestFullscreen;})();"
    );
    let ghost_js = app.state::<ghost::GhostState>().build_init_script();
    if !ghost_js.is_empty() { init_js.push_str(&ghost_js); }
        init_js.push_str(
        "(()=>{document.addEventListener('keydown',e=>{\
        if(e.key==='F5'){e.preventDefault();document.title='__ENZLI_HK__:reload';return;}\
        if(!(e.ctrlKey||e.metaKey)&&!(e.altKey&&e.code==='KeyD'))return;\
        const k=e.code;let act='';\
        if(e.altKey&&k==='KeyD')act='focus_addr';\
        else if(k==='KeyT'&&e.shiftKey)act='reopen_tab';\
        else if(k==='KeyT')act='new_tab';\
        else if(k==='KeyW')act='close_tab';\
        else if(k==='KeyF')act='find';else if(k==='KeyL')act='focus_addr';\
        else if(k==='KeyR')act='reload';\
        else if(k==='KeyH')act='history';\
        else if(k==='KeyJ')act='downloads';\
        else if(k==='Tab')act=e.shiftKey?'prev_tab':'next_tab';\
        if(act){e.preventDefault();e.stopPropagation();document.title='__ENZLI_HK__:'+act;if(location.hostname.endsWith('google.com')&&location.href.includes('webstore')&&!window.__enzliCwsCln){window.__enzliCwsCln=setInterval(()=>{document.querySelectorAll('[role=alert],[role=status]').forEach(el=>{if(/Download canceled|произошла ошибка/i.test(el.textContent||''))el.style.display='none';});},250);}}},true);if(location.hostname.endsWith('google.com')&&location.href.includes('webstore')&&!window.__enzliCwsCln){window.__enzliCwsCln=setInterval(()=>{document.querySelectorAll('[role=alert],[role=status]').forEach(el=>{if(/Download canceled|произошла ошибка/i.test(el.textContent||''))el.style.display='none';});},200);}})();"
    );
        let mut priv_js = String::new();
    if cfg.send_gpc {
        priv_js.push_str("try{Object.defineProperty(navigator,'globalPrivacyControl',{get:()=>true});}catch(e){}");
    }
    if cfg.block_beacon {
        priv_js.push_str("try{navigator.sendBeacon=()=>true;document.addEventListener('click',e=>{const a=e.target&&e.target.closest&&e.target.closest('a[ping]');if(a)a.removeAttribute('ping');},true);}catch(e){}");
    }
    if cfg.block_geo {
        priv_js.push_str("try{if(navigator.geolocation){const err=cb=>typeof cb==='function'&&cb({code:1,message:'Blocked'});navigator.geolocation.getCurrentPosition=(s,e)=>err(e);navigator.geolocation.watchPosition=(s,e)=>{err(e);return 0;};}}catch(e){}");
    }
    if cfg.block_media {
        priv_js.push_str("try{if(navigator.mediaDevices){navigator.mediaDevices.getUserMedia=()=>Promise.reject(new DOMException('Permission denied','NotAllowedError'));}}catch(e){}");
    }
    if cfg.block_notifications {
        priv_js.push_str("try{if(window.Notification){Object.defineProperty(Notification,'permission',{get:()=>'denied'});Notification.requestPermission=()=>Promise.resolve('denied');}}catch(e){}");
    }
    if cfg.block_clipboard {
        priv_js.push_str("try{if(navigator.clipboard){navigator.clipboard.readText=()=>Promise.reject(new DOMException('Denied','NotAllowedError'));navigator.clipboard.read=()=>Promise.reject(new DOMException('Denied','NotAllowedError'));}}catch(e){}");
    }
    if !priv_js.is_empty() {
        init_js.push_str(&format!(";(()=>{{{}}})();", priv_js));
    }
    if !init_js.is_empty() {
        builder = builder.initialization_script(&init_js);
    }
    match win.add_child(builder, LogicalPosition::new(x, y), LogicalSize::new(w, h)) {
        Err(_) => {}
        Ok(wv) => {
        #[cfg(windows)]
        {
            let _ = wv.with_webview(|platform| unsafe {
                use webview2_com::Microsoft::Web::WebView2::Win32::{ICoreWebView2Controller2, COREWEBVIEW2_COLOR};
                use windows::core::Interface;
                if let Ok(c2) = platform.controller().cast::<ICoreWebView2Controller2>() {
                    let _ = c2.SetDefaultBackgroundColor(COREWEBVIEW2_COLOR { A: 255, R: 9, G: 9, B: 13 });
                }
            });
            let app_tr = app.clone();
            let _ = wv.with_webview(move |platform| {
                use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_4;
                use webview2_com::{
                    BytesReceivedChangedEventHandler, DownloadStartingEventHandler,
                };
                use windows::core::Interface;
                unsafe {
                    let Ok(core) = platform.controller().CoreWebView2() else { return; };
                                        if let Some(tz_str) = app_tr.state::<ghost::GhostState>().active_timezone_iana() {
                        use windows::core::HSTRING;
                        let cdp_params = format!(r#"{{"timezoneId":"{}"}}"#, tz_str);
                        let _ = core.CallDevToolsProtocolMethod(
                            &HSTRING::from("Emulation.setTimezoneOverride"),
                            &HSTRING::from(cdp_params.as_str()),
                            None,
                        );
                    }
                    if cfg.browser_mask.trim() != "chrome" { if let Some(ua_str) = ghost::browser_user_agent(&cfg.browser_mask) {
                        use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Settings2;
                        use windows::core::{Interface, HSTRING};
                        if let Ok(s2) = core.Settings().and_then(|s| s.cast::<ICoreWebView2Settings2>()) {
                            let _ = s2.SetUserAgent(&HSTRING::from(ua_str));
                        }
                    } }
                    let shield_on = app_tr.state::<AppState>().plugins.lock().unwrap().iter().any(|x| x == "rust-adblock");
                    let mask_m = app_tr.state::<AppState>().cfg.lock().unwrap().browser_mask.clone();
                    if shield_on || mask_m.trim() != "enzli" {
                        use webview2_com::Microsoft::Web::WebView2::Win32::{ICoreWebView2_2, COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL};
                        use webview2_com::WebResourceRequestedEventHandler;
                        use windows::core::HSTRING;
                        let _ = core.AddWebResourceRequestedFilter(&HSTRING::from("*"), COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL);
                        let app_req = app_tr.clone();
                        let core_req = core.clone();
                        let mut r_tok = 0i64;
                        let rh = WebResourceRequestedEventHandler::create(Box::new(move |_, args| {
                            let Some(args) = args else { return Ok(()); };
                            let Ok(req) = args.Request() else { return Ok(()); };
                            let mut is_google_abuse = false;
                            let mut u_pw = windows::core::PWSTR::null();
                            if req.Uri(&mut u_pw).is_ok() && !u_pw.is_null() {
                                if let Ok(us) = u_pw.to_string() {
                                    let low_u = us.to_ascii_lowercase();
                                    let path_part = low_u.split('?').next().unwrap_or("");
                                    if path_part.ends_with(".ts") || path_part.ends_with(".m4s") || path_part.ends_with(".mp4") || path_part.ends_with(".webm") || path_part.ends_with(".aac") {
                                        windows::Win32::System::Com::CoTaskMemFree(Some(u_pw.0 as *const _));
                                        return Ok(());
                                    }
                                    is_google_abuse = us.contains("google_abuse=") || us.contains("https://google.com");
                                }
                                windows::Win32::System::Com::CoTaskMemFree(Some(u_pw.0 as *const _));
                            }
                            let cm = app_req.state::<AppState>().cfg.lock().unwrap().browser_mask.clone();
                            if !is_google_abuse && cm != "chrome" {
                                if let Some(ch_ua) = ghost::browser_sec_ch_ua(&cm) {
                                    if let Ok(hdrs) = req.Headers() {
                                        if ch_ua.is_empty() {
                                            let _ = hdrs.RemoveHeader(&HSTRING::from("Sec-CH-UA"));
                                            let _ = hdrs.RemoveHeader(&HSTRING::from("Sec-CH-UA-Mobile"));
                                            let _ = hdrs.RemoveHeader(&HSTRING::from("Sec-CH-UA-Platform"));
                                        } else {
                                            let _ = hdrs.SetHeader(&HSTRING::from("Sec-CH-UA"), &HSTRING::from(ch_ua));
                                            let _ = hdrs.SetHeader(&HSTRING::from("Sec-CH-UA-Mobile"), &HSTRING::from("?0"));
                                            let _ = hdrs.SetHeader(&HSTRING::from("Sec-CH-UA-Platform"), &HSTRING::from("\"Windows\""));
                                        }
                                    }
                                }
                            }
                            if !app_req.state::<AppState>().plugins.lock().unwrap().iter().any(|x| x == "rust-adblock") { return Ok(()); }
                            let mut ref_url = String::new();
                            if let Ok(hdrs) = req.Headers() {
                                let mut ref_ptr = windows::core::PWSTR::null();
                                if hdrs.GetHeader(&HSTRING::from("Referer"), &mut ref_ptr).is_ok() && !ref_ptr.is_null() {
                                    ref_url = ref_ptr.to_string().unwrap_or_default();
                                }
                            }
                            let mut uri_ptr = windows::core::PWSTR::null();
                            if req.Uri(&mut uri_ptr).is_ok() && !uri_ptr.is_null() {
                                let uri_str = uri_ptr.to_string().unwrap_or_default();
                                if uri_str.contains("about:sanitized") { return Ok(()); }
                                let src_u = if ref_url.is_empty() { uri_str.as_str() } else { ref_url.as_str() };
                                let rtype = if uri_str.contains(".js") { "script" } else if uri_str.contains(".css") { "stylesheet" } else { "xmlhttprequest" };
                                if let Some((dom, redirect_body)) = app_req.state::<adblock::AdblockState>().check_request(&uri_str, src_u, rtype) {
                                    app_req.state::<adblock::AdblockState>().record_block(dom);
                                    if let Ok(env) = core_req.cast::<ICoreWebView2_2>().and_then(|c2| c2.Environment()) {
                                        let hdrs = if redirect_body.as_deref().map(|b| b.starts_with("data:application/javascript")).unwrap_or(false) || rtype == "script" {
                                            HSTRING::from("Content-Type: application/javascript")
                                        } else {
                                            HSTRING::from("Content-Type: text/plain")
                                        };
                                        if let Ok(resp) = env.CreateWebResourceResponse(None, 200, &HSTRING::from("OK"), &hdrs) {
                                            let _ = args.SetResponse(&resp);
                                        }
                                    }
                                }
                            }
                            Ok(())
                        }));
                        let _ = core.add_WebResourceRequested(&rh, &mut r_tok);
                    }
                    let Ok(wv4) = core.cast::<ICoreWebView2_4>() else { return; };
                    let mut tok = 0i64;
                    let h = DownloadStartingEventHandler::create(Box::new(move |_, args| {
                        let Some(args) = args else { return Ok(()); };
                        let Ok(op) = args.DownloadOperation() else { return Ok(()); };
                        let mut tot = 0i64;
                        let _ = op.TotalBytesToReceive(&mut tot);
                        let app_b = app_tr.clone();
                        let op_b = op.clone();
                        let last_t = std::sync::Mutex::new(std::time::Instant::now());
                        let last_b = std::sync::Mutex::new(0u64);
                        let mut b_tok = 0i64;
                        let bh = BytesReceivedChangedEventHandler::create(Box::new(move |_, _| {
                            let st = app_b.state::<AppState>();
                            let mut rec = 0i64;
                            let _ = op_b.BytesReceived(&mut rec);
                            let mut t_now = 0i64;
                            let _ = op_b.TotalBytesToReceive(&mut t_now);
                            let rec_u = rec.max(0) as u64;
                            let tot_u = t_now.max(tot).max(0) as u64;
                            let mut lt = last_t.lock().unwrap();
                            let mut lb = last_b.lock().unwrap();
                            let dt = lt.elapsed().as_secs_f64();
                            let mut spd = String::new();
                            if dt >= 0.4 {
                                let mb = (rec_u.saturating_sub(*lb) as f64) / 1_048_576.0 / dt;
                                spd = format!("{:.1} МБ/с", mb);
                                *lt = std::time::Instant::now();
                                *lb = rec_u;
                            }
                            let mut list = st.downloads.lock().unwrap();
                            if let Some(it) = list.iter_mut().find(|d| d.status == "loading") {
                                if st.cancel_downloads.lock().unwrap().contains(&it.id) {
                                    let _ = op_b.Cancel();
                                    it.status = "canceled".into();
                                    return Ok(());
                                }
                                it.received = rec_u;
                                it.total = tot_u;
                                if !spd.is_empty() {
                                    it.speed = spd;
                                }
                            }
                            Ok(())
                        }));
                        let _ = op.add_BytesReceivedChanged(&bh, &mut b_tok);
                        Ok(())
                    }));
                    let _ = wv4.add_DownloadStarting(&h, &mut tok);
                }
            });
        }
        view::hook(app, &wv);
        #[cfg(windows)]
        for dir in valid_exts {
            let _ = wv.with_webview(move |p| unsafe {
                use webview2_com::{ProfileAddBrowserExtensionCompletedHandler, Microsoft::Web::WebView2::Win32::{ICoreWebView2_13, ICoreWebView2Profile7}};
                use windows::core::{Interface, HSTRING};
                let Ok(p7) = p.controller().CoreWebView2().and_then(|c| c.cast::<ICoreWebView2_13>())
                    .and_then(|c| c.Profile()).and_then(|p| p.cast::<ICoreWebView2Profile7>()) else { return };
                let done = ProfileAddBrowserExtensionCompletedHandler::create(Box::new(|_, _| Ok(())));
                let _ = p7.AddBrowserExtension(&HSTRING::from(dir.as_str()), &done);
            });
        }
        #[cfg(windows)]
        {
            let (app_f, lbl_f) = (app.clone(), label.to_string());
            let _ = wv.with_webview(move |p| unsafe {
                let h = webview2_com::FocusChangedEventHandler::create(Box::new(move |_, _| {
                    let _ = app_f.emit("pane-focus", &lbl_f);
                    Ok(())
                }));
                let mut tok = 0i64;
                let _ = p.controller().add_GotFocus(&h, &mut tok);
            });
        }
        }
    }
}

#[tauri::command]
fn set_webview_hidden(app: tauri::AppHandle, hidden: bool) {
    *app.state::<AppState>().hidden.lock().unwrap() = hidden;
    layout::apply(&app);
}

#[tauri::command]
fn confirm_download(
    state: tauri::State<'_, AppState>,
    id: String,
    path: Option<String>,
) {
    state.pending_confirm.lock().unwrap().insert(id, path);
}

#[tauri::command]
fn cancel_download(state: tauri::State<'_, AppState>, id: String) {
    state.cancel_downloads.lock().unwrap().insert(id.clone());
    state.pending_confirm.lock().unwrap().insert(id.clone(), None);
    let mut list = state.downloads.lock().unwrap();
    if let Some(it) = list.iter_mut().find(|d| d.id == id) {
        it.status = "canceled".into();
        it.speed = String::new();
    }
}

#[tauri::command]
fn get_downloads(state: tauri::State<'_, AppState>) -> Vec<DownloadItem> {
    state.downloads.lock().unwrap().clone()
}

#[tauri::command]
fn sync_ext_popup_theme(app: tauri::AppHandle, accent: String, bg_card: String, bg_main: String) {
    if let Some(wv) = app.get_webview("ext-popup") {
        let js = format!(
            "(()=>{{const r=document.documentElement.style;r.setProperty('--a',{:?});r.setProperty('--bg-card',{:?});r.setProperty('--bg-main',{:?});}})();",
            accent, bg_card, bg_main
        );
        let _ = wv.eval(&js);
    }
}

#[tauri::command]
async fn open_extension_popup(
    app: tauri::AppHandle,
    path: String,
    page: String,
    ext_id: String,
) -> Result<(), String> {
    let pgen = POPUP_GEN.fetch_add(1, SeqCst) + 1;
    let dir_root = std::path::PathBuf::from(path.trim());
    let mf_json = std::fs::read_to_string(dir_root.join("manifest.json"))
        .unwrap_or_else(|_| "{}".into());
    let page_str = page.trim_start_matches('/').to_string();
    let listener = std::net::TcpListener::bind("127.0.0.1:0")
        .map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let app_for_srv = app.clone();
    std::thread::spawn(move || {
        use std::io::{Read, Write};
        let _ = listener.set_nonblocking(true);
        let start = std::time::Instant::now();
        while POPUP_GEN.load(SeqCst) == pgen && start.elapsed().as_secs() < 600 {
            if let Ok((mut stream, _)) = listener.accept() {
                let root = dir_root.clone();
                let app_srv = app_for_srv.clone();
                std::thread::spawn(move || {
                    let _ = stream.set_nonblocking(false);
                    let _ = stream.set_read_timeout(Some(std::time::Duration::from_secs(3)));
                    let mut buf = [0u8; 4096];
                    let n = stream.read(&mut buf).unwrap_or(0);
                    if n == 0 { return; }
                    let req = String::from_utf8_lossy(&buf[..n]);
                    let raw_path = req
                        .lines()
                        .next()
                        .and_then(|l| l.split_whitespace().nth(1))
                        .unwrap_or("/");
                    if raw_path.starts_with("/__cmd") {
                        let body_str = req.split("\r\n\r\n").nth(1).unwrap_or("{}");
                        let val: serde_json::Value = serde_json::from_str(body_str).unwrap_or_default();
                        let cmd = val.get("cmd").and_then(|v| v.as_str()).unwrap_or("");
                        let res_json = match cmd {
                            "burner_status" => serde_json::to_string(&app_srv.state::<burner::BurnerState>().current.lock().unwrap().clone()).unwrap_or_else(|_| "null".into()),
                            "burner_generate" => match tauri::async_runtime::block_on(burner::burner_generate(app_srv.clone())) {
                                Ok(a) => serde_json::to_string(&a).unwrap_or_else(|_| "null".into()),
                                Err(e) => serde_json::json!({ "__err": e }).to_string(),
                            },
                            "burner_inbox" => match tauri::async_runtime::block_on(burner::burner_inbox(app_srv.clone())) {
                                Ok(l) => serde_json::to_string(&l).unwrap_or_else(|_| "[]".into()),
                                Err(e) => serde_json::json!({ "__err": e }).to_string(),
                            },
                            "burner_autofill_tab" => match burner::burner_autofill_tab(app_srv.clone()) {
                                Ok(ok) => serde_json::to_string(&ok).unwrap_or_else(|_| "true".into()),
                                Err(e) => serde_json::json!({ "__err": e }).to_string(),
                            },
                            _ => "null".into(),
                        };
                        let hdr = format!("HTTP/1.1 200 OK\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", res_json.len());
                        let _ = stream.write_all(hdr.as_bytes());
                        let _ = stream.write_all(res_json.as_bytes());
                        return;
                    }
                    let clean_rel = raw_path
                        .split('?')
                        .next()
                        .unwrap_or("/")
                        .trim_start_matches('/');
                    let file_path = if clean_rel.is_empty() {
                        root.join("index.html")
                    } else {
                        root.join(clean_rel)
                    };
                    let safe = root.canonicalize().ok().zip(file_path.canonicalize().ok())
                        .is_some_and(|(r, f)| f.starts_with(r) && f.is_file());
                    let (status, mime, body) = if safe {
                        let ext = file_path
                            .extension()
                            .and_then(|e| e.to_str())
                            .unwrap_or("")
                            .to_ascii_lowercase();
                        let m = match ext.as_str() {
                            "html" => "text/html; charset=utf-8",
                            "js" | "mjs" => "application/javascript; charset=utf-8",
                            "css" => "text/css; charset=utf-8",
                            "json" => "application/json; charset=utf-8",
                            "svg" => "image/svg+xml",
                            "png" => "image/png",
                            "jpg" | "jpeg" => "image/jpeg",
                            "woff2" => "font/woff2",
                            _ => "application/octet-stream",
                        };
                        let data = std::fs::read(&file_path).unwrap_or_default();
                        ("200 OK", m, data)
                    } else {
                        ("404 Not Found", "text/plain", b"Not found".to_vec())
                    };
                    let hdr = format!(
                        "HTTP/1.1 {}\r\nContent-Type: {}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                        status, mime, body.len()
                    );
                    let _ = stream.write_all(hdr.as_bytes());
                    let _ = stream.write_all(&body);
                });
            } else {
                std::thread::sleep(std::time::Duration::from_millis(15));
            }
        }
    });

    let id_key = if ext_id.trim().is_empty() {
        "ext".to_string()
    } else {
        ext_id.trim().to_string()
    };
    let slash = char::from(47);
    let base_origin = format!("http:{}{}127.0.0.1:{}", slash, slash, port);
    let full_url = format!("{}{}{}", base_origin, slash, page_str);

        let read_loc = |lang: &str| -> serde_json::Value {
        std::fs::read_to_string(std::path::Path::new(path.trim()).join("_locales").join(lang).join("messages.json"))
            .ok()
            .and_then(|s| serde_json::from_str(&s).ok())
            .unwrap_or_else(|| serde_json::json!({}))
    };
    let loc_ru = read_loc("ru").to_string();
    let loc_en = read_loc("en").to_string();
    let cur_tab_url = app.state::<AppState>().active_tab.lock().unwrap().clone()
        .and_then(|l| app.get_webview(&l))
        .and_then(|w| w.url().ok())
        .map(|u| u.to_string())
        .unwrap_or_else(|| "https://google.com".into());

    let polyfill = format!(
        "(()=>{{window.__enzliInvoke=async(cmd,args={{}})=>{{const r=await fetch('/__cmd',{{method:'POST',headers:{{'Content-Type':'application/json'}},body:JSON.stringify({{cmd,args}})}});const j=await r.json();if(j&&j.__err)throw new Error(j.__err);return j;}};window.__TAURI_INTERNALS__=window.__TAURI_INTERNALS__||{{}};const _origInv=window.__TAURI_INTERNALS__.invoke;window.__TAURI_INTERNALS__.invoke=async(cmd,args={{}})=>{{if(typeof cmd==='string'&&cmd.startsWith('burner_'))return window.__enzliInvoke(cmd,args);return _origInv?_origInv.call(window.__TAURI_INTERNALS__,cmd,args):null;}};const pfx='enzli_ext_{}_';const orig={:?};const mf={};const lRu={};const lEn={};const tabUrl={:?};window.chrome=window.chrome||{{}};\
        const ev=()=>({{addListener:()=>{{}},removeListener:()=>{{}},hasListener:()=>false,hasListeners:()=>false}});\
        const noop=()=>{{}};const asyncOk=(v={{}})=>((_,cb)=>{{cb&&cb(v);return Promise.resolve(v);}});\
        chrome.i18n={{getMessage:(k,sub)=>{{const m=(lRu[k]||lEn[k]);if(!m||!m.message)return '';let s=m.message;if(sub){{const a=Array.isArray(sub)?sub:[sub];a.forEach((v,i)=>{{s=s.replace(new RegExp('\\\\$'+(i+1),'g'),String(v));}});}}return s;}},getUILanguage:()=>'ru',getAcceptLanguages:cb=>{{cb&&cb(['ru','en']);return Promise.resolve(['ru','en']);}},detectLanguage:asyncOk({{languages:[]}})}};\
        chrome.runtime={{id:{:?},getManifest:()=>mf,getURL:p=>orig+'/'+(p||'').replace(/^\\/+/, ''),connect:()=>({{name:'port',postMessage:noop,disconnect:noop,onMessage:ev(),onDisconnect:ev()}}),sendMessage:asyncOk({{}}),openOptionsPage:noop,setUninstallURL:noop,getPlatformInfo:asyncOk({{os:'win',arch:'x86-64'}}),onMessage:ev(),onConnect:ev(),onInstalled:ev(),onStartup:ev()}};\
        chrome.extension={{getURL:p=>chrome.runtime.getURL(p),getBackgroundPage:()=>null,getViews:()=>[],inIncognitoContext:false}};\
        const stArea={{get:(k,cb)=>{{const r={{}};const keys=!k?Object.keys(localStorage).filter(x=>x.startsWith(pfx)).map(x=>x.slice(pfx.length)):Array.isArray(k)?k:(typeof k==='string'?[k]:Object.keys(k));keys.forEach(x=>{{try{{const v=localStorage.getItem(pfx+x);if(v!==null)r[x]=JSON.parse(v);else if(k&&typeof k==='object'&&!Array.isArray(k))r[x]=k[x];}}catch(e){{}}}});cb&&cb(r);return Promise.resolve(r);}},set:(o,cb)=>{{Object.entries(o||{{}}).forEach(([k,v])=>localStorage.setItem(pfx+k,JSON.stringify(v)));cb&&cb();return Promise.resolve();}},remove:(k,cb)=>{{(Array.isArray(k)?k:[k]).forEach(x=>localStorage.removeItem(pfx+x));cb&&cb();return Promise.resolve();}},clear:cb=>{{cb&&cb();return Promise.resolve();}},onChanged:ev()}};\
        chrome.storage={{local:stArea,sync:stArea,session:stArea,managed:stArea,onChanged:ev()}};\
        const tabObj=[{{id:1,index:0,windowId:1,active:true,highlighted:true,url:tabUrl,title:document.title||'Tab',status:'complete'}}];\
        chrome.tabs={{query:(_,cb)=>{{cb&&cb(tabObj);return Promise.resolve(tabObj);}},get:asyncOk(tabObj[0]),create:o=>{{if(o&&o.url)window.open(o.url,'_blank');return Promise.resolve(tabObj[0]);}},update:asyncOk(tabObj[0]),sendMessage:asyncOk({{}}),reload:noop,onUpdated:ev(),onRemoved:ev(),onActivated:ev()}};\
        chrome.windows={{getCurrent:asyncOk({{id:1,focused:true,type:'normal'}}),getLastFocused:asyncOk({{id:1,focused:true}}),onFocusChanged:ev()}};\
        const actObj={{setIcon:asyncOk(),setBadgeText:asyncOk(),setBadgeBackgroundColor:asyncOk(),setTitle:asyncOk(),setPopup:asyncOk(),onClicked:ev()}};\
        chrome.action=actObj;chrome.browserAction=actObj;\
        chrome.permissions={{contains:asyncOk(true),request:asyncOk(true),getAll:asyncOk({{permissions:[],origins:[]}}),onAdded:ev(),onRemoved:ev()}};\
        chrome.alarms={{create:noop,get:asyncOk(null),getAll:asyncOk([]),clear:asyncOk(true),onAlarm:ev()}};\
        chrome.notifications={{create:asyncOk('1'),clear:asyncOk(true),onClicked:ev()}};\
        chrome.contextMenus={{create:noop,removeAll:asyncOk(),onClicked:ev()}};\
        chrome.cookies={{get:asyncOk(null),getAll:asyncOk([]),set:asyncOk(null),onChanged:ev()}};\
        chrome.scripting={{executeScript:asyncOk([]),insertCSS:asyncOk()}};\
        const repSize=()=>{{try{{const b=document.body,d=document.documentElement;if(!b)return;const w=Math.max(b.scrollWidth,d.scrollWidth,b.offsetWidth);const h=Math.max(b.scrollHeight,d.scrollHeight,b.offsetHeight);if(w>50&&h>50)document.title='__ENZLI_EXT_SIZE__:'+w+':'+h;}}catch{{}}}};\
        window.addEventListener('DOMContentLoaded',()=>{{repSize();new ResizeObserver(repSize).observe(document.body);setTimeout(repSize,120);setTimeout(repSize,450);}});\
        }})();",
        id_key, base_origin, mf_json, loc_ru, loc_en, cur_tab_url, id_key
    );

    let app2 = app.clone();
    let _ = app.run_on_main_thread(move || {
        let Some(win) = app2.get_window("main") else { return; };
        if POPUP_GEN.load(SeqCst) != pgen { return; }
        if let Some(old) = app2.get_webview("ext-popup") { let _ = old.close(); }
        let state = app2.state::<AppState>();
        let cfg = state.cfg.lock().unwrap().clone();
        let (_, y, w, h) = content_rect(&win, cfg.top_height * view::zoom(&app2), 0.0, 0.0);
        let pw = 420.0_f64.min(w - 24.0);
        let ph = 560.0_f64.min(h - 24.0);
        let px = (w - pw - 88.0).max(12.0);
        let py = y + 6.0;
        if let Ok(parsed) = url::Url::parse(&full_url) {
            let app_sz = app2.clone();
            let builder = WebviewBuilder::new("ext-popup", WebviewUrl::External(parsed))
                .initialization_script(&polyfill)
                .on_document_title_changed(move |wv, title| {
                    if let Some(rest) = title.strip_prefix("__ENZLI_EXT_SIZE__:") {
                        let pts: Vec<&str> = rest.split(':').collect();
                        if pts.len() == 2 {
                            if let (Ok(rw), Ok(rh)) = (pts[0].parse::<f64>(), pts[1].parse::<f64>()) {
                                if let Some(win) = app_sz.get_window("main") {
                                    let st = app_sz.state::<AppState>();
                                    let cfg = st.cfg.lock().unwrap().clone();
                                    let (_, y, win_w, win_h) = content_rect(&win, cfg.top_height * view::zoom(&app_sz), 0.0, 0.0);
                                    let nw = rw.clamp(260.0, (win_w - 24.0).max(260.0));
                                    let nh = rh.clamp(160.0, (win_h - 24.0).max(160.0));
                                    let nx = (win_w - nw - 88.0).max(12.0);
                                    let _ = wv.set_position(LogicalPosition::new(nx, y + 6.0));
                                    let _ = wv.set_size(LogicalSize::new(nw, nh));
                                }
                            }
                        }
                    }
                });
            if let Ok(wv) = win.add_child(
                builder,
                LogicalPosition::new(px, py),
                LogicalSize::new(pw, ph),
            ) {
                let _ = wv.show();
                raise_webview_top(&wv);
                let _ = wv.set_focus();
            }
        }
    });
    Ok(())
}
fn zapret_dir() -> std::path::PathBuf {
    std::env::var("LOCALAPPDATA")
        .map(|d| std::path::PathBuf::from(d).join("Enzli").join("zapret"))
        .unwrap_or_else(|_| std::path::PathBuf::from("C:\\EnzliZapret"))
}

fn find_zapret_in(dir: &std::path::Path, depth: u8) -> Option<std::path::PathBuf> {
    if dir.join("general.bat").exists() {
        return Some(dir.to_path_buf());
    }
    if depth == 0 { return None; }
    let Ok(rd) = std::fs::read_dir(dir) else { return None; };
    for e in rd.flatten() {
        let p = e.path();
        if p.is_dir() {
            if let Some(found) = find_zapret_in(&p, depth - 1) {
                return Some(found);
            }
        }
    }
    None
}

fn find_zapret_root() -> Option<std::path::PathBuf> {
    find_zapret_in(&zapret_dir(), 3)
}

fn clean_ver(s: &str) -> String {
    s.chars()
        .filter(|ch| *ch != '\u{feff}' && !ch.is_whitespace() && !ch.is_control())
        .collect()
}


fn is_winws_running() -> bool {
    let mut sys = sysinfo::System::new();
    sys.refresh_processes_specifics(
        sysinfo::ProcessesToUpdate::All,
        false,
        sysinfo::ProcessRefreshKind::nothing(),
    );
    sys.processes().values().any(|p| {
        let name = p.name().to_string_lossy().to_ascii_lowercase();
        name == "winws.exe" || name == "winws2.exe"
    })
}

#[tauri::command]
fn zapret_status(state: tauri::State<'_, AppState>) -> serde_json::Value {
    let root = find_zapret_root();
    let mut presets: Vec<String> = Vec::new();
    if let Some(ref dir) = root {
        if let Ok(rd) = std::fs::read_dir(dir) {
            for e in rd.flatten() {
                let name = e.file_name().to_string_lossy().to_string();
                let low = name.to_ascii_lowercase();
                if low.starts_with("general") && low.ends_with(".bat") {
                    presets.push(name);
                }
            }
        }
    }
    presets.sort();
    let raw_v = std::fs::read_to_string(zapret_dir().join("version.txt")).unwrap_or_default();
    let ver = clean_ver(&raw_v);
    let pid = *state.zapret_pid.lock().unwrap();
    let running = pid.is_some() || is_winws_running();
    serde_json::json!({
        "installed": root.is_some(),
        "running": running,
        "presets": presets,
        "version": ver
    })
}

#[tauri::command]
async fn zapret_check_update() -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(|| -> Result<serde_json::Value, String> {
        use std::os::windows::process::CommandExt;
        let raw_v = std::fs::read_to_string(zapret_dir().join("version.txt")).unwrap_or_default();
        let local_ver = clean_ver(&raw_v);
        if local_ver.is_empty() && find_zapret_root().is_none() {
            return Ok(serde_json::json!({ "installed": false }));
        }
        let latest_url = concat!(
            "https://github",
            ".com/Flowseal/zapret-discord-youtube/releases/latest"
        );
        let ps = format!(
            "$r = Invoke-WebRequest -Uri '{}' -MaximumRedirection 5 -UseBasicParsing -TimeoutSec 15; \
             $u = $r.BaseResponse.ResponseUri.AbsoluteUri; \
             if (-not $u) {{ $u = $r.BaseResponse.RequestMessage.RequestUri.AbsoluteUri }}; \
             ($u -split '/')[-1]",
            latest_url
        );
        let out = std::process::Command::new("powershell")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &ps])
            .creation_flags(0x08000000)
            .output()
            .map_err(|e| e.to_string())?;
        let remote_ver = clean_ver(&String::from_utf8_lossy(&out.stdout));
        let outdated = !remote_ver.is_empty() && remote_ver != local_ver;
        Ok(serde_json::json!({
            "installed": true,
            "local": local_ver,
            "remote": remote_ver,
            "outdated": outdated
        }))
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
async fn zapret_install() -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(|| -> Result<Vec<String>, String> {
        use std::os::windows::process::CommandExt;
        let base = zapret_dir();
        let _ = std::fs::remove_dir_all(&base);
        let _ = std::fs::create_dir_all(&base);
        let zip_file = base.with_extension("zip");

        let latest_url = concat!(
            "https://github",
            ".com/Flowseal/zapret-discord-youtube/releases/latest"
        );
        let dl_base = concat!(
            "https://github",
            ".com/Flowseal/zapret-discord-youtube/releases/download"
        );
        let ps = format!(
            "$ProgressPreference='SilentlyContinue'; \
             $r = Invoke-WebRequest -Uri '{}' -MaximumRedirection 5 -UseBasicParsing -TimeoutSec 20; \
             $u = $r.BaseResponse.ResponseUri.AbsoluteUri; \
             if (-not $u) {{ $u = $r.BaseResponse.RequestMessage.RequestUri.AbsoluteUri }}; \
             $tag = ($u -split '/')[-1].Trim(); \
             if (-not $tag -or $tag -eq 'latest') {{ throw 'Не удалось получить версию релиза' }}; \
             $arc = Join-Path '{}' \"zapret-$tag.rar\"; \
             $dlUrl = '{}/' + $tag + '/zapret-discord-youtube-' + $tag + '.rar'; \
             try {{ Invoke-WebRequest -Uri $dlUrl -OutFile $arc -UseBasicParsing -TimeoutSec 90 -ErrorAction Stop }} catch {{ \
               $arc = Join-Path '{}' \"zapret-$tag.zip\"; \
               $dlUrlZip = '{}/' + $tag + '/zapret-discord-youtube-' + $tag + '.zip'; \
               Invoke-WebRequest -Uri $dlUrlZip -OutFile $arc -UseBasicParsing -TimeoutSec 90 -ErrorAction Stop \
             }}; \
             [System.IO.File]::WriteAllText((Join-Path '{}' 'version.txt'), $tag); \
             & tar.exe -xf $arc -C '{}'; \
             Remove-Item -LiteralPath $arc -Force -ErrorAction SilentlyContinue",
            latest_url,
            base.to_string_lossy(),
            dl_base,
            base.to_string_lossy(),
            dl_base,
            base.to_string_lossy(),
            base.to_string_lossy()
        );
        let out = std::process::Command::new("powershell")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &ps])
            .creation_flags(0x08000000)
            .output()
            .map_err(|e| e.to_string())?;
        let _ = std::fs::remove_file(&zip_file);
        if !out.status.success() {
            let err = String::from_utf8_lossy(&out.stderr);
            return Err(format!("Ошибка загрузки Zapret: {}", err.trim()));
        }
        let root = find_zapret_root()
            .ok_or_else(|| "Не найдены пресеты general*.bat после распаковки".to_string())?;
        let mut presets = Vec::new();
        if let Ok(rd) = std::fs::read_dir(&root) {
            for e in rd.flatten() {
                let n = e.file_name().to_string_lossy().to_string();
                if n.to_ascii_lowercase().starts_with("general") && n.to_ascii_lowercase().ends_with(".bat") {
                    presets.push(n);
                }
            }
        }
        presets.sort();
        Ok(presets)
    })
    .await
    .map_err(|e| e.to_string())?
}

static ACTIVE_ZAPRET_PRESET: std::sync::Mutex<String> = std::sync::Mutex::new(String::new());

#[tauri::command]
async fn zapret_start(app: tauri::AppHandle, preset: String, force: Option<bool>) -> Result<(), String> {
    let app_c = app.clone();
    let pr_clean = preset.trim().to_string();
    let do_force = force.unwrap_or(false);
    tauri::async_runtime::spawn_blocking(move || {
        let same_preset = *ACTIVE_ZAPRET_PRESET.lock().unwrap() == pr_clean;
        if !do_force && is_winws_running() && same_preset {
            return Ok(());
        }
        let res = zapret_spawn_preset(&app_c.state::<AppState>(), &pr_clean);
        if res.is_ok() {
            *ACTIVE_ZAPRET_PRESET.lock().unwrap() = pr_clean;
        }
        res
    })
    .await
    .map_err(|e| e.to_string())??;
    layout::apply(&app);
    Ok(())
}

fn zapret_stop_inner(state: &AppState) {
    *ACTIVE_ZAPRET_PRESET.lock().unwrap() = String::new();
    *state.zapret_pid.lock().unwrap() = None;
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        for proc_name in ["winws.exe", "winws2.exe"] {
            let _ = std::process::Command::new("taskkill")
                .args(["/F", "/IM", proc_name])
                .creation_flags(0x08000000)
                .output();
        }
    }
}

static PAUSED_ZAPRET_PRESET: std::sync::Mutex<String> = std::sync::Mutex::new(String::new());

pub fn zapret_on_vpn_state(app: &tauri::AppHandle, vpn_active: bool) {
    if vpn_active {
        let cur_preset = ACTIVE_ZAPRET_PRESET.lock().unwrap().clone();
        if !cur_preset.is_empty() && is_winws_running() {
            *PAUSED_ZAPRET_PRESET.lock().unwrap() = cur_preset;
            let st = app.state::<AppState>();
            zapret_stop_inner(&st);
            let _ = app.emit("zapret-watchdog", serde_json::json!({ "status": "paused_by_vpn" }));
        }
    } else {
        let saved = {
            let mut g = PAUSED_ZAPRET_PRESET.lock().unwrap();
            std::mem::take(&mut *g)
        };
        if !saved.is_empty() && !is_winws_running() {
            let app_c = app.clone();
            tauri::async_runtime::spawn(async move {
                let _ = zapret_start(app_c, saved, Some(true)).await;
            });
        }
    }
}

static ZAPRET_EXCLUDE_RU: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
static ZAPRET_HEALING: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

#[tauri::command]
async fn zapret_set_exclude(app: tauri::AppHandle, enabled: bool, preset: String) -> Result<bool, String> {
    ZAPRET_EXCLUDE_RU.store(enabled, std::sync::atomic::Ordering::SeqCst);
    if is_winws_running() && !preset.trim().is_empty() {
        let app_c = app.clone();
        tauri::async_runtime::spawn_blocking(move || {
            zapret_spawn_preset(&app_c.state::<AppState>(), &preset)
        }).await.map_err(|e| e.to_string())??;
    }
    Ok(enabled)
}

#[tauri::command]
fn zapret_get_exclude() -> bool {
    ZAPRET_EXCLUDE_RU.load(std::sync::atomic::Ordering::SeqCst)
}

#[tauri::command]
fn zapret_get_custom_domains() -> String {
    let Some(root) = find_zapret_root() else { return String::new(); };
    let lists_dir = root.join("lists");
    let target = if lists_dir.exists() { lists_dir.join("list-general-user.txt") } else { root.join("list-general-user.txt") };
    std::fs::read_to_string(target).unwrap_or_default()
}

#[tauri::command]
async fn zapret_save_custom_domains(app: tauri::AppHandle, domains: String, preset: String) -> Result<(), String> {
    let root = find_zapret_root().ok_or_else(|| "Zapret не установлен".to_string())?;
    let lists_dir = root.join("lists");
    let target = if lists_dir.exists() { lists_dir.join("list-general-user.txt") } else { root.join("list-general-user.txt") };
    let clean = domains
        .lines()
        .map(|l| l.trim().trim_start_matches("https://").trim_start_matches("http://").trim_end_matches('/'))
        .filter(|l| !l.is_empty())
        .collect::<Vec<_>>()
        .join("\r\n");
    std::fs::write(&target, clean).map_err(|e| e.to_string())?;
    if is_winws_running() && !preset.trim().is_empty() {
        let app_c = app.clone();
        tauri::async_runtime::spawn_blocking(move || {
            zapret_spawn_preset(&app_c.state::<AppState>(), &preset)
        }).await.map_err(|e| e.to_string())??;
    }
    Ok(())
}

#[tauri::command]
async fn zapret_test_watchdog(app: tauri::AppHandle) -> Result<String, String> {
    ZAPRET_HEALING.store(true, std::sync::atomic::Ordering::SeqCst);
    let _ = app.emit("zapret-watchdog", serde_json::json!({ "status": "healing" }));
    let res = zapret_auto_select(app.clone()).await;
    ZAPRET_HEALING.store(false, std::sync::atomic::Ordering::SeqCst);
    match res {
        Ok(val) => {
            let p = val["preset"].as_str().unwrap_or("general.bat").to_string();
            let _ = app.emit("zapret-watchdog", serde_json::json!({ "status": "healed", "preset": p }));
            Ok(p)
        }
        Err(e) => {
            let _ = app.emit("zapret-watchdog", serde_json::json!({ "status": "failed" }));
            Err(e)
        }
    }
}

static NAV_FAIL_STREAK: std::sync::atomic::AtomicU8 = std::sync::atomic::AtomicU8::new(0);
static NAV_LOAD_GEN: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);

fn zapret_on_nav_result(app: &tauri::AppHandle, success: bool, is_user_cancel: bool) {
    use std::sync::atomic::Ordering;
    if is_user_cancel { return; }
    if success {
        NAV_FAIL_STREAK.store(0, Ordering::SeqCst);
        return;
    }
    if !is_winws_running() || ZAPRET_HEALING.load(Ordering::SeqCst) || !PAUSED_ZAPRET_PRESET.lock().unwrap().is_empty() {
        return;
    }
    let fails = NAV_FAIL_STREAK.fetch_add(1, Ordering::SeqCst) + 1;
    if fails >= 3 {
        NAV_FAIL_STREAK.store(0, Ordering::SeqCst);
        ZAPRET_HEALING.store(true, Ordering::SeqCst);
        let app_c = app.clone();
        tauri::async_runtime::spawn(async move {
            let _ = app_c.emit("zapret-watchdog", serde_json::json!({ "status": "healing" }));
            if let Ok(res) = zapret_auto_select(app_c.clone()).await {
                let _ = app_c.emit("zapret-watchdog", serde_json::json!({ "status": "healed", "preset": res["preset"] }));
            } else {
                let _ = app_c.emit("zapret-watchdog", serde_json::json!({ "status": "failed" }));
            }
            ZAPRET_HEALING.store(false, Ordering::SeqCst);
        });
    }
}

fn spawn_zapret_watchdog(app: tauri::AppHandle) {
    tauri::async_runtime::spawn(async move {
        let mut fail_streak: u8 = 0;
        loop {
            let _ = tauri::async_runtime::spawn_blocking(|| std::thread::sleep(std::time::Duration::from_secs(2400))).await;
            if !is_winws_running() || ZAPRET_HEALING.load(std::sync::atomic::Ordering::SeqCst) {
                fail_streak = 0;
                continue;
            }
            let alive = tauri::async_runtime::spawn_blocking(|| -> bool {
                use std::os::windows::process::CommandExt;
                let url = concat!("https://www.youtube", ".com/generate_204");
                let mut cmd = std::process::Command::new("curl.exe");
                cmd.args(["-sI", "--max-time", "6", "-o", "NUL", url]);
                #[cfg(windows)]
                cmd.creation_flags(0x08000000);
                cmd.output().map(|o| o.status.success()).unwrap_or(false)
            }).await.unwrap_or(false);

            if alive {
                fail_streak = 0;
            } else {
                fail_streak += 1;
                if fail_streak >= 2 {
                    fail_streak = 0;
                    ZAPRET_HEALING.store(true, std::sync::atomic::Ordering::SeqCst);
                    let _ = app.emit("zapret-watchdog", serde_json::json!({ "status": "healing" }));
                    if let Ok(res) = zapret_auto_select(app.clone()).await {
                        let _ = app.emit("zapret-watchdog", serde_json::json!({ "status": "healed", "preset": res["preset"] }));
                    } else {
                        let _ = app.emit("zapret-watchdog", serde_json::json!({ "status": "failed" }));
                    }
                    ZAPRET_HEALING.store(false, std::sync::atomic::Ordering::SeqCst);
                }
            }
        }
    });
}

fn is_external_vpn_running() -> bool {
    let mut sys = sysinfo::System::new();
    sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);
    sys.processes().values().any(|p| {
        let n = p.name().to_string_lossy().to_ascii_lowercase();
        matches!(n.as_str(), "happ.exe" | "nekoray.exe" | "nekobox.exe" | "v2rayn.exe" | "clash-verge.exe" | "amneziawg.exe")
    })
}

fn zapret_spawn_preset(state: &AppState, preset: &str) -> Result<(), String> {
    let _g = ZAP.lock().unwrap();
    if is_external_vpn_running() {
        ZAPRET_EXCLUDE_RU.store(true, std::sync::atomic::Ordering::SeqCst);
    }
    zapret_stop_inner(state);
    std::thread::sleep(std::time::Duration::from_millis(150));
    let root = find_zapret_root().ok_or_else(|| "Сначала установите Zapret".to_string())?;
    let bat_path = root.join(preset.trim());
    if !bat_path.exists() {
        return Err("Выбранный пресет не найден".into());
    }
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let mut cfg = state.cfg.lock().unwrap().clone();
        if cfg.doh_url.trim().is_empty() {
            cfg.doh_url = concat!("https://cloudflare-dns", ".com").into();
            *state.cfg.lock().unwrap() = cfg;
        }
        let raw_bat = std::fs::read_to_string(&bat_path).map_err(|e| e.to_string())?;
        let mut full_cmd = String::new();
        let mut collecting = false;
        for line in raw_bat.lines() {
            let trimmed = line.trim();
            if trimmed.is_empty() {
                if collecting { continue; }
                continue;
            }
            if trimmed.starts_with("::") || trimmed.to_ascii_lowercase().starts_with("rem ") {
                continue;
            }
            if !collecting && trimmed.to_ascii_lowercase().contains("winws") {
                collecting = true;
            }
            if collecting {
                let cont = trimmed.ends_with('^');
                let clean_part = trimmed.trim_end_matches('^').trim();
                if !full_cmd.is_empty() { full_cmd.push(' '); }
                full_cmd.push_str(clean_part);
                if !cont { break; }
            }
        }
        let pos = full_cmd.to_ascii_lowercase().find("winws")
            .ok_or_else(|| "В пресете не найдена команда запуска winws".to_string())?;
        let q_pos = full_cmd[..pos].rfind('"').unwrap_or(pos);
        let mut exe_and_args = full_cmd[q_pos..].to_string();

        let bin_path = root.join("bin");
        let bin_dir = format!("{}\\", bin_path.to_string_lossy());
        let lists_dir = format!("{}\\", root.join("lists").to_string_lossy());
        let lua_dir = format!("{}\\", root.join("lua").to_string_lossy());
        let root_dir = format!("{}\\", root.to_string_lossy());

        let gf_enabled = root.join("utils").join("game_filter.enabled").exists()
            || std::fs::read_to_string(root.join("utils").join("game_filter.enabled"))
                .map(|s| !s.trim().is_empty())
                .unwrap_or(false);
        let gf_tcp = if gf_enabled { "1024-65535" } else { "12" };
        let gf_udp = if gf_enabled { "1024-65535" } else { "12" };

        for (k, v) in [
            ("%BIN%", bin_dir.as_str()),
            ("%bin%", bin_dir.as_str()),
            ("%LISTS%", lists_dir.as_str()),
            ("%lists%", lists_dir.as_str()),
            ("%LUA%", lua_dir.as_str()),
            ("%lua%", lua_dir.as_str()),
            ("%~dp0", root_dir.as_str()),
            ("%GameFilterTCP%", gf_tcp),
            ("%GAMEFILTERTCP%", gf_tcp),
            ("%GameFilterUDP%", gf_udp),
            ("%GAMEFILTERUDP%", gf_udp),
            ("%GameFilter%", gf_tcp),
            ("%GAMEFILTER%", gf_tcp),
            ("%YoutubeWSOptions%", ""),
            ("%YOUTUBEWSOPTIONS%", ""),
            ("%YoutubeWSProfile%", ""),
            ("%YOUTUBEWSPROFILE%", ""),
        ] {
            exe_and_args = exe_and_args.replace(k, v);
        }

        let mut tokens: Vec<String> = Vec::new();
        let mut cur = String::new();
        let mut in_quotes = false;
        for ch in exe_and_args.chars() {
            if ch == '"' {
                in_quotes = !in_quotes;
            } else if ch.is_whitespace() && !in_quotes {
                if !cur.is_empty() {
                    tokens.push(std::mem::take(&mut cur));
                }
            } else {
                cur.push(ch);
            }
        }
        if !cur.is_empty() { tokens.push(cur); }
        if tokens.is_empty() {
            return Err("Не удалось разобрать аргументы winws".into());
        }

        // Очищаем любые неизвестные %VAR% из будущих версий Zapret, даже приклеенные через запятую
        for tok in tokens.iter_mut().skip(1) {
            while let Some(s) = tok.find('%') {
                if let Some(e_rel) = tok[s + 1..].find('%') {
                    let e = s + 1 + e_rel;
                    tok.replace_range(s..=e, "");
                } else {
                    break;
                }
            }
            while tok.contains(",,") {
                *tok = tok.replace(",,", ",");
            }
            *tok = tok.trim_end_matches(',').to_string();
        }
        let winws_exe = std::path::PathBuf::from(&tokens[0]);
        let browser_only = ZAPRET_EXCLUDE_RU.load(std::sync::atomic::Ordering::SeqCst);
        let args: Vec<String> = tokens.into_iter().skip(1).filter_map(|a| {
            let clean = a.trim().trim_end_matches(',').to_string();
            if clean.is_empty() { return None; }
            if clean.starts_with('%') && clean.ends_with('%') { return None; }
            if browser_only && (clean.to_ascii_lowercase().starts_with("--wf-udp=") || clean.to_ascii_lowercase().starts_with("--wf-udp-out=")) {
                return None;
            }
            Some(clean)
        }).collect();

        let work_dir = if bin_path.exists() { bin_path } else { root.clone() };
        let mut child = std::process::Command::new(&winws_exe)
            .args(&args)
            .current_dir(&work_dir)
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null())
            .creation_flags(0x08000000)
            .spawn()
            .map_err(|e| format!("Не удалось запустить winws: {}", e))?;
        std::thread::sleep(std::time::Duration::from_millis(120));
        if let Some(st) = child.try_wait().map_err(|e| e.to_string())? {
            return Err(format!("winws завершился при запуске ({}). Проверьте права администратора или драйвер WinDivert.", st));
        }
        *state.zapret_pid.lock().unwrap() = Some(child.id());
    }
    Ok(())
}

#[tauri::command]
async fn zapret_auto_select(app: tauri::AppHandle) -> Result<serde_json::Value, String> {
    let root = find_zapret_root().ok_or_else(|| "Сначала установите Zapret".to_string())?;
    let mut found: Vec<String> = Vec::new();
    if let Ok(rd) = std::fs::read_dir(&root) {
        for e in rd.flatten() {
            let n = e.file_name().to_string_lossy().to_string();
            let low = n.to_ascii_lowercase();
            if low.starts_with("general") && low.ends_with(".bat") {
                found.push(n);
            }
        }
    }
    if found.is_empty() {
        return Err("Пресеты general*.bat не найдены".into());
    }
    let priority = [
        "general (ALT).bat",
        "general.bat",
        "general (ALT2).bat",
        "general (ALT3).bat",
        "general (ALT4).bat",
        "general (ALT5).bat",
        "general (FAKE TLS AUTO).bat",
        "general (SIMPLE FAKE).bat",
    ];
    let mut ordered: Vec<String> = Vec::new();
    for p in priority {
        if let Some(exact) = found.iter().find(|x| x.eq_ignore_ascii_case(p)) {
            ordered.push(exact.clone());
        }
    }
    found.sort();
    for f in found {
        if !ordered.contains(&f) {
            ordered.push(f);
        }
    }

    let app_c = app.clone();
    tauri::async_runtime::spawn_blocking(move || -> Result<serde_json::Value, String> {
        use std::os::windows::process::CommandExt;
        let total = ordered.len();
        let doh = concat!("https://cloudflare-dns", ".com/dns-query");
        let yt_url = concat!("https://www.youtube", ".com/generate_204");
        let dc_url = concat!("https://discord", ".com/api/v10/gateway");

        for (idx, preset) in ordered.iter().enumerate() {
            let _ = app_c.emit("zapret-auto-progress", serde_json::json!({
                "preset": preset, "idx": idx + 1, "total": total
            }));
            {
                let st = app_c.state::<AppState>();
                if zapret_spawn_preset(&st, preset).is_err() {
                    continue;
                }
            }
            std::thread::sleep(std::time::Duration::from_millis(850));
            let t0 = std::time::Instant::now();
            let yt_ok = std::process::Command::new("curl.exe")
                .args(["-sI", "--max-time", "3", "--doh-url", doh, yt_url])
                .creation_flags(0x08000000)
                .output()
                .map(|o| o.status.success() && !o.stdout.is_empty())
                .unwrap_or(false);
            if !yt_ok {
                continue;
            }
            let dc_ok = std::process::Command::new("curl.exe")
                .args(["-sI", "--max-time", "3", "--doh-url", doh, dc_url])
                .creation_flags(0x08000000)
                .output()
                .map(|o| o.status.success() && !o.stdout.is_empty())
                .unwrap_or(false);
            if dc_ok {
                let ms = t0.elapsed().as_millis() as u64;
                layout::apply(&app_c);
                return Ok(serde_json::json!({ "preset": preset, "ms": ms }));
            }
        }
        let st = app_c.state::<AppState>();
        zapret_stop_inner(&st);
        Err("Ни один пресет не прошёл проверку YouTube + Discord".into())
    })
    .await
    .map_err(|e| e.to_string())?
}
#[tauri::command]
async fn zapret_stop(app: tauri::AppHandle) {
    let _g = ZAP.lock().unwrap();
    zapret_stop_inner(&app.state::<AppState>());
}

#[tauri::command]
fn open_tab_devtools(app: tauri::AppHandle, label: String) {
    let target = if app.get_webview(&label).is_some() {
        Some(label)
    } else {
        app.webviews().keys().find(|k| *k == "ui" || *k == "main").cloned()
            .or_else(|| app.webviews().keys().next().cloned())
    };
    if let Some(lbl) = target {
        if let Some(wv) = app.get_webview(&lbl) {
            #[cfg(windows)]
            let _ = wv.with_webview(|platform| unsafe {
                if let Ok(core) = platform.controller().CoreWebView2() {
                    let _ = core.OpenDevToolsWindow();
                }
            });
        }
    }
}

#[tauri::command]
fn close_extension_popup(app: tauri::AppHandle) {
    POPUP_GEN.fetch_add(1, SeqCst);
    if let Some(wv) = app.get_webview("ext-popup") {
        let _ = wv.close();
    }
}

#[tauri::command]
fn get_extension_popup(path: String) -> Option<String> {
    let dir = std::path::Path::new(path.trim());
    let mf_raw = std::fs::read_to_string(dir.join("manifest.json")).ok()?;
    let mf: serde_json::Value = serde_json::from_str(&mf_raw).ok()?;
    let found = mf
        .pointer("/action/default_popup")
        .or_else(|| mf.pointer("/browser_action/default_popup"))
        .or_else(|| mf.pointer("/side_panel/default_path"))
        .or_else(|| mf.pointer("/options_ui/page"))
        .or_else(|| mf.pointer("/options_page"))
        .and_then(|v| v.as_str())
        .map(|s| s.trim_start_matches('/').to_string())
        .filter(|s| !s.is_empty());
    if found.is_some() {
        return found;
    }
    for name in ["popup.html", "sidepanel.html", "index.html", "options.html"] {
        if dir.join(name).exists() {
            return Some(name.to_string());
        }
    }
    std::fs::read_dir(dir).ok()?.flatten().find_map(|e| {
        let n = e.file_name().to_string_lossy().to_string();
        if n.ends_with(".html") { Some(n) } else { None }
    })
}

fn unpack_crx_to_json(crx_path: &std::path::Path, ext_id: &str) -> Result<serde_json::Value, String> {
    use std::os::windows::process::CommandExt;
    let base_dir = crx_path.parent().unwrap_or_else(|| std::path::Path::new(".")).join(ext_id);
    let _ = std::fs::remove_dir_all(&base_dir);
    let _ = std::fs::create_dir_all(&base_dir);
    let zip_path = base_dir.with_extension("zip");
    let bytes = std::fs::read(crx_path).map_err(|e| e.to_string())?;
    let zip_start = bytes
        .windows(4)
        .position(|w| w == [0x50, 0x4B, 0x03, 0x04])
        .ok_or_else(|| "ZIP-сигнатура внутри CRX не найдена".to_string())?;
    std::fs::write(&zip_path, &bytes[zip_start..]).map_err(|e| e.to_string())?;
    let _ = std::fs::remove_file(crx_path);
    let ps_uz = format!(
        "Expand-Archive -LiteralPath '{}' -DestinationPath '{}' -Force",
        zip_path.to_string_lossy(),
        base_dir.to_string_lossy()
    );
    let uz = std::process::Command::new("powershell")
        .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &ps_uz])
        .creation_flags(0x08000000)
        .output()
        .map_err(|e| e.to_string())?;
    let _ = std::fs::remove_file(&zip_path);
    if !uz.status.success() {
        return Err("Ошибка распаковки расширения".into());
    }
    let mf_path = base_dir.join("manifest.json");
    let mf_raw = std::fs::read_to_string(&mf_path)
        .map_err(|_| "manifest.json не найден".to_string())?;
    let mf: serde_json::Value = serde_json::from_str(&mf_raw).unwrap_or_default();
    let raw_name = mf.get("name").and_then(|v| v.as_str()).unwrap_or(ext_id);
    let name = if raw_name.starts_with("__MSG_") { ext_id.to_string() } else { raw_name.to_string() };
    let version = mf.get("version").and_then(|v| v.as_str()).unwrap_or("1.0").to_string();
    let popup = mf
        .get("action")
        .or_else(|| mf.get("browser_action"))
        .and_then(|a| a.get("default_popup"))
        .and_then(|p| p.as_str())
        .unwrap_or("")
        .to_string();
    Ok(serde_json::json!({
        "id": ext_id,
        "name": format!("{}||{}", name, popup),
        "version": version,
        "path": base_dir.to_string_lossy().to_string()
    }))
}

#[tauri::command]
async fn install_cws_extension(ext_id: String) -> Result<serde_json::Value, String> {
    let clean: String = ext_id
        .trim()
        .chars()
        .filter(|ch| ch.is_ascii_lowercase())
        .collect();
    if clean.len() != 32 {
        return Err("Некорректный ID расширения".into());
    }
    let ext_clone = clean.clone();
    let res = tauri::async_runtime::spawn_blocking(move || -> Result<(String, String, String), String> {
        use std::os::windows::process::CommandExt;
        let base_dir = std::env::var("LOCALAPPDATA")
            .map(|d| std::path::PathBuf::from(d).join("Enzli").join("extensions").join(&ext_clone))
            .unwrap_or_else(|_| std::env::temp_dir().join("enzli_ext").join(&ext_clone));
        let _ = std::fs::remove_dir_all(&base_dir);
        let _ = std::fs::create_dir_all(&base_dir);
        let crx_path = base_dir.with_extension("crx");
        let zip_path = base_dir.with_extension("zip");

        let crx_url = format!(
            concat!(
                "https://clients2.", "google.",
                "com/service/update2/crx?response=redirect&os=win&arch=x64&os_arch=x86_64&nacl_arch=x86-64&prod=chromecrx&prodchannel=unknown&prodversion=134.0.0.0&acceptformat=crx2,crx3&x=id%3D",
                "{}", "%26uc"
            ),
            ext_clone
        );
        let out = std::process::Command::new("curl.exe")
            .args([
                "-sSL",
                "-A", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
                "-o", &crx_path.to_string_lossy(),
                &crx_url,
            ])
            .creation_flags(0x08000000)
            .output()
            .map_err(|e| e.to_string())?;
        if !out.status.success() {
            return Err("Не удалось скачать CRX из Chrome Web Store".into());
        }
        let bytes = std::fs::read(&crx_path).map_err(|e| e.to_string())?;
        let zip_start = bytes
            .windows(4)
            .position(|w| w == [0x50, 0x4B, 0x03, 0x04])
            .ok_or_else(|| "ZIP-сигнатура внутри CRX не найдена".to_string())?;
        std::fs::write(&zip_path, &bytes[zip_start..]).map_err(|e| e.to_string())?;
        let _ = std::fs::remove_file(&crx_path);

        let ps_uz = format!(
            "Expand-Archive -LiteralPath '{}' -DestinationPath '{}' -Force",
            zip_path.to_string_lossy(),
            base_dir.to_string_lossy()
        );
        let uz = std::process::Command::new("powershell")
            .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &ps_uz])
            .creation_flags(0x08000000)
            .output()
            .map_err(|e| e.to_string())?;
        let _ = std::fs::remove_file(&zip_path);
        if !uz.status.success() {
            return Err("Ошибка распаковки расширения".into());
        }

        let mf_path = base_dir.join("manifest.json");
        let mf_raw = std::fs::read_to_string(&mf_path)
            .map_err(|_| "manifest.json не найден после распаковки".to_string())?;
        let mf: serde_json::Value = serde_json::from_str(&mf_raw).unwrap_or_default();
        let raw_name = mf.get("name").and_then(|v| v.as_str()).unwrap_or(&ext_clone);
        let name = if raw_name.starts_with("__MSG_") {
            ext_clone.clone()
        } else {
            raw_name.to_string()
        };
        let ver = mf.get("version").and_then(|v| v.as_str()).unwrap_or("1.0").to_string();
        Ok((base_dir.to_string_lossy().to_string(), name, ver))
    })
    .await
    .map_err(|e| e.to_string())??;

    Ok(serde_json::json!({
        "id": clean,
        "path": res.0,
        "name": res.1,
        "version": res.2
    }))
}

#[tauri::command]
fn remove_download_item(state: tauri::State<'_, AppState>, id: String) {
    state.downloads.lock().unwrap().retain(|d| d.id != id);
}

#[tauri::command]
fn clear_downloads_list(state: tauri::State<'_, AppState>) {
    state.downloads.lock().unwrap().clear();
}

#[tauri::command]
fn open_path_in_explorer(path: String) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let clean = path.trim();
        if clean.is_empty() { return; }
        let p = std::path::Path::new(clean);
        if p.exists() {
            let arg = format!("/select,\"{}\"", clean);
            let _ = std::process::Command::new("explorer").raw_arg(arg).spawn();
        } else if let Some(parent) = p.parent() {
            let _ = std::process::Command::new("explorer").arg(parent).spawn();
        }
    }
}

#[tauri::command]
fn drag_win(app: tauri::AppHandle, win_id: Option<String>, url: Option<String>, title: Option<String>) {
    let wid = win_id.unwrap_or_else(|| "main".into());
    #[cfg(windows)]
    if let Some(win) = app.get_window(&wid) {
        if let Ok(raw_hwnd) = win.hwnd() {
            let tab = url.filter(|_| wid == "main").map(|u| (u, title.unwrap_or_default()));
            tabdrag::start(app.clone(), raw_hwnd.0 as isize, None, tab);
            unsafe {
                use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
                use windows::Win32::UI::Input::KeyboardAndMouse::ReleaseCapture;
                use windows::Win32::UI::WindowsAndMessaging::{SendMessageW, HTCAPTION, WM_NCLBUTTONDOWN};
                let _ = ReleaseCapture();
                let _ = SendMessageW(HWND(raw_hwnd.0), WM_NCLBUTTONDOWN, Some(WPARAM(HTCAPTION as usize)), Some(LPARAM(0)));
            }
        }
    }
}

#[tauri::command]
fn win_control(app: tauri::AppHandle, win_id: Option<String>, action: String) -> bool {
    let wid = win_id.unwrap_or_else(|| "main".into());
    let Some(win) = app.get_window(&wid) else { return false; };
    match action.as_str() {
        "minimize" => { let _ = win.minimize(); }
        "toggle_maximize" => {
            if win.is_maximized().unwrap_or(false) { let _ = win.unmaximize(); }
            else { let _ = win.maximize(); }
        }
        "close" => {
            let layout_st = app.state::<layout::LayoutState>();
            let owned: Vec<String> = layout_st.tab_owner.lock().unwrap()
                .iter().filter(|(_, w)| w.as_str() == wid).map(|(t, _)| t.clone()).collect();
            for t in &owned {
                if let Some(wv) = app.get_webview(t) { let _ = wv.close(); }
            }
            layout_st.tab_owner.lock().unwrap().retain(|_, w| w.as_str() != wid);
            layout_st.windows.lock().unwrap().remove(&wid);
            let ui_lbl = layout::ui_label_for(&wid);
            if let Some(ui_wv) = app.get_webview(&ui_lbl) { let _ = ui_wv.close(); }
            let remaining = app.windows().len();
            if remaining <= 1 {
                if !tabdrag::other_instance_exists() {
                    zapret_stop_inner(&app.state::<AppState>());
                }
                let _ = win.close();
                app.exit(0);
            } else {
                layout_st.applied.lock().unwrap().clear();
                let _ = win.close();
                layout::apply(&app);
            }
        }
        _ => {}
    };
    win.is_maximized().unwrap_or(false)
}

#[tauri::command]
fn detach_tab_to_window(url: String, title: String, grab_x: f64, grab_y: f64) -> Result<(), String> {
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let gx = (grab_x.round() as i32).to_string();
    let gy = (grab_y.round() as i32).to_string();
    let mut cmd = std::process::Command::new(exe);
    cmd.args([
        "--detach-url", &url,
        "--detach-title", &title,
        "--detach-x", &gx,
        "--detach-y", &gy,
    ]);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x00000008 | 0x00000200 | 0x08000000);
    }
    let child = cmd.spawn().map_err(|e| e.to_string())?;
    tabdrag::allow_foreground(child.id());
    Ok(())
}

#[cfg(windows)]
fn raise_webview_top(wv: &tauri::Webview) {
    let _ = wv.with_webview(|platform| unsafe {
        use webview2_com::Microsoft::Web::WebView2::Win32::{ICoreWebView2Controller2, COREWEBVIEW2_COLOR};
        use windows::core::Interface;
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::WindowsAndMessaging::{SetWindowPos, HWND_TOP, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE};
        if let Ok(c2) = platform.controller().cast::<ICoreWebView2Controller2>() {
            let _ = c2.SetDefaultBackgroundColor(COREWEBVIEW2_COLOR { A: 0, R: 0, G: 0, B: 0 });
        }
        let mut parent = HWND::default();
        if platform.controller().ParentWindow(&mut parent).is_ok() {
            let _ = SetWindowPos(parent, Some(HWND_TOP), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
        }
    });
}
#[cfg(not(windows))]
fn raise_webview_top(_wv: &tauri::Webview) {}

#[tauri::command]
fn check_is_default_browser() -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        if let Ok(out) = std::process::Command::new("reg")
            .args(["query", r"HKCU\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice", "/v", "ProgId"])
            .creation_flags(0x08000000)
            .output()
        {
            let s = String::from_utf8_lossy(&out.stdout).to_ascii_lowercase();
            return s.contains("enzli");
        }
    }
    false
}

#[tauri::command]
fn set_as_default_browser() -> Result<(), String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let exe_str = exe.to_string_lossy().to_string();
        let cmd_val = format!("\"{}\" \"%1\"", exe_str);
        let icon_val = format!("\"{}\",0", exe_str);

        let reg_ops: &[(&str, &str, &str)] = &[
            (r"HKCU\Software\Classes\EnzliHTML", "", "Enzli Browser Document"),
            (r"HKCU\Software\Classes\EnzliHTML\DefaultIcon", "", &icon_val),
            (r"HKCU\Software\Classes\EnzliHTML\shell\open\command", "", &cmd_val),
            (r"HKCU\Software\Clients\StartMenuInternet\Enzli Browser", "", "Enzli Browser"),
            (r"HKCU\Software\Clients\StartMenuInternet\Enzli Browser\Capabilities", "ApplicationName", "Enzli Browser"),
            (r"HKCU\Software\Clients\StartMenuInternet\Enzli Browser\Capabilities", "ApplicationDescription", "Enzli Browser — приватный браузер"),
            (r"HKCU\Software\Clients\StartMenuInternet\Enzli Browser\Capabilities\URLAssociations", "http", "EnzliHTML"),
            (r"HKCU\Software\Clients\StartMenuInternet\Enzli Browser\Capabilities\URLAssociations", "https", "EnzliHTML"),
            (r"HKCU\Software\Clients\StartMenuInternet\Enzli Browser\Capabilities\FileAssociations", ".html", "EnzliHTML"),
            (r"HKCU\Software\Clients\StartMenuInternet\Enzli Browser\Capabilities\FileAssociations", ".htm", "EnzliHTML"),
            (r"HKCU\Software\Clients\StartMenuInternet\Enzli Browser\Capabilities\FileAssociations", ".shtml", "EnzliHTML"),
            (r"HKCU\Software\Clients\StartMenuInternet\Enzli Browser\Capabilities\FileAssociations", ".xhtml", "EnzliHTML"),
            (r"HKCU\Software\Clients\StartMenuInternet\Enzli Browser\Capabilities\FileAssociations", ".mhtml", "EnzliHTML"),
            (r"HKCU\Software\Clients\StartMenuInternet\Enzli Browser\Capabilities\FileAssociations", ".pdf", "EnzliHTML"),
            (r"HKCU\Software\Clients\StartMenuInternet\Enzli Browser\Capabilities\FileAssociations", ".svg", "EnzliHTML"),
            (r"HKCU\Software\Clients\StartMenuInternet\Enzli Browser\Capabilities\FileAssociations", ".webp", "EnzliHTML"),
            (r"HKCU\Software\Classes\.html\OpenWithProgids", "EnzliHTML", ""),
            (r"HKCU\Software\Classes\.htm\OpenWithProgids", "EnzliHTML", ""),
            (r"HKCU\Software\Classes\.pdf\OpenWithProgids", "EnzliHTML", ""),
            (r"HKCU\Software\Classes\.svg\OpenWithProgids", "EnzliHTML", ""),
            (r"HKCU\Software\Classes\.webp\OpenWithProgids", "EnzliHTML", ""),
            (r"HKCU\Software\Clients\StartMenuInternet\Enzli Browser\shell\open\command", "", &cmd_val),
            (r"HKCU\Software\RegisteredApplications", "Enzli Browser", r"Software\Clients\StartMenuInternet\Enzli Browser\Capabilities"),
        ];

        for (key, name, val) in reg_ops {
            let mut args = vec!["add", key];
            if name.is_empty() {
                args.push("/ve");
            } else {
                args.push("/v");
                args.push(name);
            }
            args.extend(["/t", "REG_SZ", "/d", val, "/f"]);
            let _ = std::process::Command::new("reg")
                .args(&args)
                .creation_flags(0x08000000)
                .output();
        }

        let _ = std::process::Command::new("explorer.exe")
            .arg("ms-settings:defaultapps")
            .spawn();
    }
    Ok(())
}

#[tauri::command]
fn set_memory_saver(state: tauri::State<'_, AppState>, minutes: u64, whitelist: Option<Vec<String>>, skip_media: Option<bool>) {
    *state.mem_saver_secs.lock().unwrap() = minutes * 60;
    if let Some(sm) = skip_media {
        *state.mem_saver_skip_media.lock().unwrap() = sm;
    }
    if let Some(wl) = whitelist {
        let clean: Vec<String> = wl.into_iter()
            .map(|s| s.trim().trim_start_matches("https://").trim_start_matches("http://").trim_end_matches('/').to_ascii_lowercase())
            .filter(|s| !s.is_empty())
            .collect();
        *state.mem_saver_whitelist.lock().unwrap() = clean;
    }
}

fn is_wv_playing_audio(wv: &tauri::Webview) -> bool {
    if let Ok(u) = wv.url() {
        let path_low = u.path().to_ascii_lowercase();
        if path_low.starts_with("/shorts/") || path_low.starts_with("/watch") || path_low.starts_with("/live") || path_low.starts_with("/music") || path_low.starts_with("/audio") {
            return true;
        }
        if let Some(h) = u.host_str() {
            let host = h.to_ascii_lowercase();
            const MEDIA_HOSTS: &[&str] = &[
                "youtube.com", "youtu.be", "https://youtube.com",
                "music.yandex.ru", "https://yandex.com", "music.yandex.by", "music.yandex.kz",
                "vk.com", "vkvideo.ru", "zvuk.com", "mts-music.ru",
                "spotify.com", "soundcloud.com", "deezer.com", "https://apple.com",
                "twitch.tv", "kick.com", "rutube.ru", "ok.ru"
            ];
            if MEDIA_HOSTS.iter().any(|m| host == *m || host.ends_with(&format!(".{m}"))) {
                return true;
            }
        }
    }
    #[cfg(windows)]
    {
        let (tx, rx) = std::sync::mpsc::channel();
        let _ = wv.with_webview(move |platform| unsafe {
            use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_8;
            use windows::core::{Interface, BOOL};
            let mut res = false;
            if let Ok(c8) = platform.controller().CoreWebView2().and_then(|c| c.cast::<ICoreWebView2_8>()) {
                let mut playing = BOOL(0);
                if c8.IsDocumentPlayingAudio(&mut playing).is_ok() && playing.as_bool() {
                    res = true;
                }
            }
            let _ = tx.send(res);
        });
        return rx.recv_timeout(std::time::Duration::from_millis(250)).unwrap_or(false);
    }
    #[cfg(not(windows))]
    false
}

#[tauri::command]
fn find_in_tab(
    app: tauri::AppHandle,
    label: String,
    query: String,
    forward: bool,
    find_next: bool,
) -> Result<(), String> {
    let q = query.trim().to_string();
    let Some(wv) = app.get_webview(&label) else { return Ok(()); };
    let q_json = serde_json::to_string(&q).unwrap_or_else(|_| "\"\"".into());
    let js = format!(
        r#"(()=>{{
            const q={q},fwd={fwd},nxt={nxt};
            document.querySelectorAll('mark[data-enzli-find]').forEach(m=>{{const p=m.parentNode;if(p){{p.replaceChild(document.createTextNode(m.textContent||''),m);p.normalize();}}}});
            if(!q){{window.__enzliFindIdx=0;document.title='__ENZLI_FIND__:0:0';return;}}
            const ql=q.toLowerCase(),w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),nodes=[];
            let n;while((n=w.nextNode())){{const p=n.parentElement;if(!p||/^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|INPUT)$/.test(p.tagName)||p.offsetParent===null)continue;if((n.nodeValue||'').toLowerCase().includes(ql))nodes.push(n);}}
            const marks=[];
            for(const tn of nodes){{let txt=tn.nodeValue||'',idx,cur=tn;while((idx=cur.nodeValue.toLowerCase().indexOf(ql))!==-1){{const mid=cur.splitText(idx),after=mid.splitText(q.length),mk=document.createElement('mark');mk.setAttribute('data-enzli-find','1');mk.style.cssText='background:#fde047;color:#000;border-radius:2px;padding:0 1px;';mk.textContent=mid.nodeValue;mid.parentNode.replaceChild(mk,mid);marks.push(mk);cur=after;}}}}
            const tot=marks.length;
            if(!tot){{window.__enzliFindIdx=0;document.title='__ENZLI_FIND__:0:0';return;}}
            let i=window.__enzliFindIdx||0;
            if(nxt)i=(i+(fwd?1:-1)+tot)%tot;else i=0;
            window.__enzliFindIdx=i;
            marks[i].style.background='#fb923c';
            marks[i].scrollIntoView({{block:'center',behavior:'smooth'}});
            document.title='__ENZLI_FIND__:'+(i+1)+':'+tot;
        }})();"#,
        q = q_json,
        fwd = forward,
        nxt = find_next
    );
    let _ = wv.eval(&js);
    Ok(())
}
#[tauri::command]
fn close_tab_webview(app: tauri::AppHandle, state: tauri::State<'_, AppState>, label: String) {
    app.state::<layout::LayoutState>().tab_owner.lock().unwrap().remove(&label);
    if let Some(wv) = app.get_webview(&label) {
        let _ = wv.close();
    }
    let mut act = state.active_tab.lock().unwrap();
    if act.as_deref() == Some(label.as_str()) {
        *act = None;
    }
    drop(act);
    layout::apply(&app);
}

fn wv_history_step(app: &tauri::AppHandle, label: &str, forward: bool) -> bool {
    let Some(wv) = app.get_webview(label) else { return false; };
    #[cfg(windows)]
    {
        let (tx, rx) = std::sync::mpsc::channel();
        let _ = wv.with_webview(move |platform| unsafe {
            use windows::core::BOOL;
            let mut moved = false;
            if let Ok(core) = platform.controller().CoreWebView2() {
                if forward {
                    let mut can = BOOL(0);
                    if core.CanGoForward(&mut can).is_ok() && can.as_bool() && core.GoForward().is_ok() {
                        moved = true;
                    }
                } else {
                    let mut can = BOOL(0);
                    if core.CanGoBack(&mut can).is_ok() && can.as_bool() && core.GoBack().is_ok() {
                        moved = true;
                    }
                }
            }
            let _ = tx.send(moved);
        });
        return rx.recv_timeout(std::time::Duration::from_millis(80)).unwrap_or(false);
    }
    #[cfg(not(windows))]
    false
}

#[tauri::command]
fn webview_go_back(app: tauri::AppHandle, label: String) -> bool {
    wv_history_step(&app, &label, false)
}

#[tauri::command]
fn webview_go_forward(app: tauri::AppHandle, label: String) -> bool {
    wv_history_step(&app, &label, true)
}

#[tauri::command]
fn webview_reload(app: tauri::AppHandle, label: String) { let _ = app.emit("tab-loading", serde_json::json!({ "label": label, "loading": true }));
    if let Some(wv) = app.get_webview(&label) {
        let _ = wv.eval("location.reload()");
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]

fn apply_fresh_window_icon(app: &tauri::AppHandle) {
    #[cfg(windows)]
    {
        use windows::core::HSTRING;
        use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
        use windows::Win32::System::LibraryLoader::GetModuleHandleW;
        use windows::Win32::UI::Shell::{SetCurrentProcessExplicitAppUserModelID, SHChangeNotify, SHCNE_ASSOCCHANGED, SHCNF_IDLIST};
        use windows::Win32::UI::WindowsAndMessaging::{LoadImageW, SendMessageW, ICON_BIG, ICON_SMALL, IMAGE_ICON, LR_DEFAULTSIZE, LR_SHARED, WM_SETICON};

        unsafe {
            // 1. Новый AppUserModelID сбрасывает привязку к старому кэшу панели задач Windows
            let _ = SetCurrentProcessExplicitAppUserModelID(&HSTRING::from("Enzli.Browser.Shield.v2"));

            // 2. Загружаем встроенную иконку из ресурсов .exe (ID = 32512 — стандартный ID иконки Tauri/winres)
            if let Ok(hinst) = GetModuleHandleW(None) {
                let hicon_big = LoadImageW(Some(hinst.into()), windows::core::PCWSTR(32512 as *const u16), IMAGE_ICON, 48, 48, LR_SHARED);
                let hicon_small = LoadImageW(Some(hinst.into()), windows::core::PCWSTR(32512 as *const u16), IMAGE_ICON, 16, 16, LR_DEFAULTSIZE | LR_SHARED);
                if let Some(win) = app.get_window("main") {
                    if let Ok(raw_hwnd) = win.hwnd() {
                        let hwnd = HWND(raw_hwnd.0);
                        if let Ok(ib) = hicon_big {
                            let _ = SendMessageW(hwnd, WM_SETICON, Some(WPARAM(ICON_BIG as usize)), Some(LPARAM(ib.0 as isize)));
                        }
                        if let Ok(ism) = hicon_small {
                            let _ = SendMessageW(hwnd, WM_SETICON, Some(WPARAM(ICON_SMALL as usize)), Some(LPARAM(ism.0 as isize)));
                        }
                    }
                }
            }

            // 3. Уведомляем Explorer/Диспетчер задач об обновлении иконки ассоциаций (один раз на версию)
            if let Ok(dir) = app.path().app_local_data_dir() {
                let _ = std::fs::create_dir_all(&dir);
                let marker = dir.join("icon_ver_2.ok");
                if !marker.exists() {
                    let _ = std::fs::write(&marker, b"1");
                    SHChangeNotify(SHCNE_ASSOCCHANGED, SHCNF_IDLIST, None, None);
                }
            }
        }
    }
}


fn encode_file_uri_path(p: &std::path::Path) -> String {
    let raw = p.to_string_lossy().replace('\\', "/");
    let trimmed = raw.strip_prefix("//?/").unwrap_or(&raw);
    let mut out = String::from("file:///");
    for b in trimmed.as_bytes() {
        match *b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' | b'/' | b':' => {
                out.push(*b as char);
            }
            _ => {
                out.push_str(&format!("%{:02X}", b));
            }
        }
    }
    out
}

fn normalize_cli_target(arg: &str) -> Option<String> {
    let a = arg.trim().trim_matches('"');
    if a.is_empty() || a.starts_with('-') || a.starts_with('/') {
        return None;
    }
    let low = a.to_ascii_lowercase();
    if low.starts_with("http://") || low.starts_with("https://") || low.starts_with("file://") {
        return Some(a.to_string());
    }
    let path = std::path::Path::new(a);
    if path.exists() && path.is_file() {
        let canon = std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
        return Some(encode_file_uri_path(&canon));
    }
    None
}

fn collect_cli_targets() -> Vec<String> {
    std::env::args()
        .skip(1)
        .filter_map(|a| normalize_cli_target(&a))
        .collect()
}

fn ipc_lock_path() -> Option<std::path::PathBuf> {
    std::env::var("LOCALAPPDATA").ok().map(|d| {
        let dir = std::path::PathBuf::from(d).join("com.enzli.browser");
        let _ = std::fs::create_dir_all(&dir);
        dir.join("ipc.lock")
    })
}

fn try_forward_to_running_instance(urls: &[String]) -> bool {
    if urls.is_empty() {
        return false;
    }
    let Some(lock_path) = ipc_lock_path() else { return false; };
    let Ok(raw) = std::fs::read_to_string(&lock_path) else { return false; };
    let mut parts = raw.trim().splitn(2, ':');
    let Some(port) = parts.next().and_then(|p| p.parse::<u16>().ok()) else { return false; };
    let Some(token) = parts.next() else { return false; };
    let Ok(mut stream) = std::net::TcpStream::connect_timeout(
        &std::net::SocketAddr::from(([127, 0, 0, 1], port)),
        std::time::Duration::from_millis(250),
    ) else {
        return false;
    };
    use std::io::Write;
    let payload = format!("{}\n{}\n", token, urls.join("\n"));
    stream.write_all(payload.as_bytes()).is_ok()
}

#[tauri::command]
fn take_pending_open_urls(state: tauri::State<'_, AppState>) -> Vec<String> {
    std::mem::take(&mut *state.pending_urls.lock().unwrap())
}

pub fn run() {
    let cli_urls = collect_cli_targets();
    if !cli_urls.is_empty() && try_forward_to_running_instance(&cli_urls) {
        return;
    }
    let default_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        vless::restore_system_proxy_if_owned();
        if let Ok(local_app) = std::env::var("LOCALAPPDATA") {
            let log_dir = std::path::PathBuf::from(local_app).join("com.enzli.browser");
            let _ = std::fs::create_dir_all(&log_dir);
            let log_path = log_dir.join("crash.log");
            if let Ok(meta) = std::fs::metadata(&log_path) {
                if meta.len() > 256 * 1024 {
                    let _ = std::fs::remove_file(&log_path);
                }
            }
            if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&log_path) {
                use std::io::Write;
                let ts = std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .map(|d| d.as_secs())
                    .unwrap_or(0);
                let _ = writeln!(f, "[{}] PANIC: {}", ts, info);
            }
        }
        default_hook(info);
    }));
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(AppState {
            sys: Mutex::new(System::new_all()),
            cfg: Mutex::new(PrivacyConfig::default()),
            active_tab: Mutex::new(None),
            split_tab: Mutex::new(None),
            tab_last_used: Mutex::new(Default::default()),
            tab_target_url: Mutex::new(Default::default()),
            mem_saver_secs: Mutex::new(0),
            mem_saver_whitelist: Mutex::new(Vec::new()),
            pending_urls: Mutex::new(Vec::new()),
            mem_saver_skip_media: Mutex::new(true),
            plugins: Mutex::new(vec!["rust-adblock".into()]),
            wv_gen: Mutex::new(0),
            hidden: Mutex::new(false), downloads: Mutex::new(Vec::new()), zapret_pid: Mutex::new(None), cancel_downloads: Mutex::new(Default::default()), pending_confirm: Mutex::new(Default::default()),
        })
        .setup(|app| {
            adblock::spawn_auto_updater(app.handle().clone());
            spawn_zapret_watchdog(app.handle().clone());
            apply_fresh_window_icon(app.handle());
            let args: Vec<String> = std::env::args().collect();
            let get_arg = |k: &str| args.windows(2).find(|w| w[0] == k).map(|w| w[1].clone());
            let detach_url = get_arg("--detach-url");
            let detached = detach_url.is_some();
            let bg = tauri::window::Color(9, 9, 13, 255);
            let mut wb = tauri::window::WindowBuilder::new(app, "main")
                .title("Enzli Browser")
                .inner_size(1280.0, 800.0)
                .min_inner_size(800.0, 600.0)
                .decorations(false).background_color(bg)
                .visible(!detached)
                .focused(true);
            if !detached {
                wb = wb.center();
            }
            let win = wb.build()?;
            let hwnd = win.hwnd()?.0 as isize;
            if let Ok(udp) = std::net::UdpSocket::bind("127.0.0.1:0") {
                if let Ok(addr) = udp.local_addr() {
                    tabdrag::register(hwnd, addr.port());
                    let app_udp = app.handle().clone();
                    std::thread::spawn(move || {
                        let mut buf = [0u8; 65536];
                        loop {
                            let Ok((n, _)) = udp.recv_from(&mut buf) else { continue; };
                            let Ok(val) = serde_json::from_slice::<serde_json::Value>(&buf[..n]) else { continue; };
                            match val.get("t").and_then(|t| t.as_str()) {
                                Some("hover") => { let _ = app_udp.emit_to("ui", "tab-drag-hover", val.get("x")); }
                                Some("leave") => { let _ = app_udp.emit_to("ui", "tab-drag-hover", None::<i32>); }
                                Some("drop") => {
                                    let _ = app_udp.emit_to("ui", "merge-tab-in", &val);
                                    if let Some(w) = app_udp.get_window("main") {
                                        let _ = w.unminimize();
                                        let _ = w.set_focus();
                                    }
                                }
                                _ => {}
                            }
                        }
                    });
                }
            }
            let mut start_route = "index.html".to_string();
            if let Some(u) = detach_url {
                let t = get_arg("--detach-title").unwrap_or_else(|| u.clone());
                let eu: String = url::form_urlencoded::byte_serialize(u.as_bytes()).collect();
                let et: String = url::form_urlencoded::byte_serialize(t.as_bytes()).collect();
                start_route = format!("index.html?init_url={}&init_title={}", eu, et);
                let num = |k: &str| get_arg(k).and_then(|v| v.parse::<i32>().ok()).unwrap_or(0);
                let grab = (num("--detach-x"), num("--detach-y"));
                tabdrag::place_under_cursor(hwnd, grab);
                win.show()?;
                let _ = win.set_focus();
                tabdrag::start(app.handle().clone(), hwnd, Some(grab), Some((u, t)));
            }
            let mut ui_builder = WebviewBuilder::new("ui", WebviewUrl::App(start_route.into())).background_color(tauri::window::Color(9, 9, 13, 255));
            let wdir_opt = if detached {
                let wdir = std::env::temp_dir().join(format!("enzli_ui_win_{}", std::process::id()));
                let _ = std::fs::create_dir_all(&wdir);
                ui_builder = ui_builder.data_directory(wdir.clone());
                Some(wdir)
            } else { None };
            let ui = win.add_child(ui_builder, LogicalPosition::new(0.0, 0.0), LogicalSize::new(1280.0, 800.0))?;
            #[cfg(windows)]
            let _ = ui.with_webview(|p| unsafe { use webview2_com::Microsoft::Web::WebView2::Win32::{ICoreWebView2Controller2, COREWEBVIEW2_COLOR}; use windows::core::Interface; if let Ok(c2) = p.controller().cast::<ICoreWebView2Controller2>() { let _ = c2.SetDefaultBackgroundColor(COREWEBVIEW2_COLOR { A: 0, R: 0, G: 0, B: 0 }); } });
            view::hook(app.handle(), &ui);
            for (label, view) in [("header-popup", "popup")] {
                let mut b = WebviewBuilder::new(label, WebviewUrl::App(format!("index.html?view={view}").into())).transparent(true);
                if let Some(ref wd) = wdir_opt { b = b.data_directory(wd.clone()); }
                let p = win.add_child(b, LogicalPosition::new(0.0, 0.0), LogicalSize::new(320.0, 46.0))?;
                p.hide()?;
                view::hook(app.handle(), &p);
            }
            if let Some(ui) = app.get_webview("ui") { ui.set_focus()?; }
            {
                let st = app.state::<AppState>();
                *st.pending_urls.lock().unwrap() = cli_urls;
            }
            if let Ok(listener) = std::net::TcpListener::bind("127.0.0.1:0") {
                if let Ok(addr) = listener.local_addr() {
                    let token = format!("{}-{}", std::process::id(), std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0));
                    if let Some(lock_path) = ipc_lock_path() {
                        let _ = std::fs::write(&lock_path, format!("{}:{}", addr.port(), token));
                    }
                    let app_ipc = app.handle().clone();
                    std::thread::spawn(move || {
                        use std::io::Read;
                        for conn in listener.incoming().flatten() {
                            let mut s = conn;
                            let _ = s.set_read_timeout(Some(std::time::Duration::from_millis(500)));
                            let mut buf = String::new();
                            if s.read_to_string(&mut buf).is_ok() {
                                let mut lines = buf.lines();
                                if lines.next() == Some(token.as_str()) {
                                    let urls: Vec<String> = lines.map(|l| l.trim().to_string()).filter(|l| !l.is_empty()).collect();
                                    if !urls.is_empty() {
                                        if let Some(w) = app_ipc.get_window("main") {
                                            let _ = w.unminimize();
                                            let _ = w.show();
                                            let _ = w.set_focus();
                                        }
                                        let _ = app_ipc.emit("external-open-urls", urls);
                                    }
                                }
                            }
                        }
                    });
                }
            }
            let app_ms = app.handle().clone();
            std::thread::spawn(move || loop {
                std::thread::sleep(std::time::Duration::from_secs(20));
                let st = app_ms.state::<AppState>();
                let limit = *st.mem_saver_secs.lock().unwrap();
                if limit == 0 { continue; }
                let act = st.active_tab.lock().unwrap().clone();
                let sp = st.split_tab.lock().unwrap().clone();
                let wl = st.mem_saver_whitelist.lock().unwrap().clone();
                let skip_media = *st.mem_saver_skip_media.lock().unwrap();
                let mut to_sleep = Vec::new();
                let mut touch_alive = Vec::new();
                {
                    let mut map = st.tab_last_used.lock().unwrap();
                    let now = std::time::Instant::now();
                    if let Some(ref a) = act { if map.contains_key(a) { map.insert(a.clone(), now); } }
                    if let Some(ref s) = sp { if map.contains_key(s) { map.insert(s.clone(), now); } }
                    for (lbl, t) in map.iter() {
                        if act.as_deref() != Some(lbl.as_str()) && sp.as_deref() != Some(lbl.as_str()) {
                            if now.duration_since(*t).as_secs() >= limit {
                                let mut is_protected = false;
                                if let Some(wv) = app_ms.get_webview(lbl) {
                                    if skip_media && is_wv_playing_audio(&wv) {
                                        is_protected = true;
                                        touch_alive.push(lbl.clone());
                                    } else if !wl.is_empty() {
                                        is_protected = wv.url().ok().and_then(|u| u.host_str().map(|h| h.to_ascii_lowercase()))
                                            .map(|host| wl.iter().any(|w| host == *w || host.ends_with(&format!(".{w}"))))
                                            .unwrap_or(false);
                                    }
                                }
                                if !is_protected { to_sleep.push(lbl.clone()); }
                            }
                        }
                    }
                    for l in &touch_alive { map.insert(l.clone(), now); }
                    for l in &to_sleep { map.remove(l); }
                }
                if !to_sleep.is_empty() {
                    for lbl in to_sleep {
                        suspend_and_capture_tab(&app_ms, &lbl);
                    }
                }
            });
            Ok(())
        })
        .on_window_event(|win, ev| {
            if let tauri::WindowEvent::Resized(_) = ev { layout::apply_win(win.app_handle(), win.label()); let _ = win.emit("window-maximized", win.is_maximized().unwrap_or(false)); }
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::Destroyed = event {
                vless::restore_system_proxy_if_owned();
                let my_pid = std::process::id();
                let mut sys = sysinfo::System::new();
                sys.refresh_processes_specifics(sysinfo::ProcessesToUpdate::All, false, sysinfo::ProcessRefreshKind::nothing());
                let mut to_kill = vec![sysinfo::Pid::from_u32(my_pid)];
                let my_name = sys.process(to_kill[0]).map(|p| p.name().to_os_string());
                for _ in 0..3 {
                    let cur = to_kill.clone();
                    for (pid, proc) in sys.processes() {
                        if let Some(ppid) = proc.parent() {
                            if cur.contains(&ppid) && !to_kill.contains(pid) && Some(proc.name()) != my_name.as_deref() {
                                to_kill.push(*pid);
                            }
                        }
                    }
                }
                let shared = tabdrag::other_instance_exists();
                for pid in to_kill {
                    if pid.as_u32() != my_pid && !shared {
                        if let Some(p) = sys.process(pid) { p.kill(); }
                    }
                }
                if !tabdrag::other_instance_exists() {
                    let _ = std::fs::remove_file(std::env::temp_dir().join("enzli_wv_args.txt"));
                    let st = window.state::<AppState>();
                    zapret_stop_inner(&st);
                }
            }
        })
        .manage(burner::BurnerState::default())
        .manage(adblock::AdblockState::default())
        .manage(ghost::GhostState::default())
        .manage(layout::LayoutState::default())
        .manage(vault::VaultState::default())
        .manage(view::View::default())
        .manage(vless::VlessState::default())
        .invoke_handler(tauri::generate_handler![
            fetch_suggestions, log_ui, get_system_stats,
            suspend_tab_webview, suspend_all_webviews,
            pick_background_file, save_settings_file, load_settings_file, export_settings_backup, import_settings_backup, backdrop::render_theme_backdrop, vault::vault_get_overview, vault::vault_set_pin, vault::vault_unlock, vault::vault_lock, vault::vault_save_account, vault::vault_delete_account, vault::vault_autofill_tab, vault::vault_wipe_domain_session, vault::vault_report_detected_session, vault::vault_scan_active_sessions, vault::cloud_generate_totp_secret, vault::cloud_bind_totp, vault::cloud_unlock_totp, vault::cloud_export_bundle, vault::cloud_import_bundle, pick_download_folder,
            get_rust_plugins, set_rust_plugins, burner::burner_status, burner::burner_generate, burner::burner_inbox, burner::burner_autofill_tab, burner::open_burner_popup, sync_ext_popup_theme, adblock::shield_stats, adblock::shield_toggle, adblock::shield_update_uassets, adblock::shield_get_whitelist, adblock::shield_toggle_whitelist, osint::osint_scan_url, ghost::ghost_status, ghost::ghost_toggle, ghost::ghost_rotate, ghost::ghost_set_geo,
            extensions::pick_chrome_extension_folder, check_proxy, check_external_ip, vless::vless_status, vless::vless_install, vless::vless_check_update, vless::vless_start, vless::vless_stop, vless::set_system_vpn_proxy, vless::list_running_apps, vless::pick_app_exe, vless::ping_tcp, vless::fetch_sub,
            wipe_domain_cookies, clear_browser_data, get_site_icon,
            set_privacy_config, set_webview_hidden, open_path_in_explorer, get_downloads, clear_downloads_list, remove_download_item, install_cws_extension, get_extension_popup, open_extension_popup, close_extension_popup, open_tab_devtools, zapret_status, zapret_install, zapret_check_update, zapret_auto_select, zapret_set_exclude, zapret_get_exclude, zapret_test_watchdog, zapret_get_custom_domains, zapret_save_custom_domains, zapret_start, zapret_stop, confirm_download, cancel_download,
            layout::set_layout, layout::navigate_tab_webview, layout::split_drag, layout::overlay, detach_tab_to_window, drag_win, win_control, find_in_tab, set_memory_saver,
            check_is_default_browser, set_as_default_browser, take_pending_open_urls,
            close_tab_webview, webview_go_back,
            webview_go_forward, webview_reload, view::set_ui_zoom, ai::ai_chat, ai::ai_extract_tab_text, ai::ai_report_context
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
