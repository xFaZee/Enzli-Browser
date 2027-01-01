#![allow(dead_code)]
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

pub const ZERO_TELEMETRY_ARGS: &str = concat!(
    "--disable-breakpad --disable-crash-reporter ",
    "--disable-domain-reliability --disable-component-update ",
    "--disable-background-networking --disable-sync ",
    "--disable-client-side-phishing-detection ",
    "--disable-default-apps --no-pings ",
    "--disable-features=msSmartScreenProtection,msEdgeTelemetry,AutofillServerCommunication,OptimizationHints"
);

pub fn build_browser_args(proxy: &str, block_webrtc: bool, doh_url: &str) -> String {
    let mut args = ZERO_TELEMETRY_ARGS.to_string();
    let p = proxy.trim();
    if !p.is_empty() { args.push_str(&format!(" --proxy-server={p}")); }
    if block_webrtc { args.push_str(" --force-webrtc-ip-handling-policy=disable_non_proxied_udp"); }
    let d = doh_url.trim();
    if !d.is_empty() { args.push_str(&format!(" --dns-over-https-mode=secure --dns-over-https-templates={d}")); }
    args
}

#[derive(Clone, Serialize, Deserialize)]
pub struct ExtensionInfo { pub id: String, pub name: String, pub version: String, pub kind: String, pub enabled: bool, pub description: String }

pub fn builtin_rust_plugins() -> Vec<ExtensionInfo> {
    vec![
        ExtensionInfo { id: "rust-cosmetic-adblock".into(), name: "Enzli Ad-Shield (Rust)".into(), version: "0.2.0".into(), kind: "rust".into(), enabled: false, description: "Нативный Rust-фильтр рекламы, трекеров и cookie-окон".into() },
        ExtensionInfo { id: "rust-force-dark".into(), name: "Obsidian Dark Reader (Rust)".into(), version: "0.2.0".into(), kind: "rust".into(), enabled: false, description: "Глубокая тёмная тема для светлых сайтов без белых рамок".into() },
    ]
}

pub fn rust_injection_script(active_ids: &[String], block_trackers: bool, strip_referrer: bool) -> String {
    let mut js = String::new();
    if strip_referrer {
        js.push_str(r#"(()=>{try{Object.defineProperty(document,'referrer',{get:()=>''});}catch(_){}})();"#);
    }
    if block_trackers || active_ids.iter().any(|id| id == "rust-cosmetic-adblock") {
        js.push_str(r#"(()=>{const s=document.createElement('style');s.textContent='[id*="ad-"],[class*="ad-banner"],[class*="adsbox"],[id*="cookie"],[class*="cookie-banner"],[class*="consent"],iframe[src*="doubleclick"],iframe[src*="googlesyndication"],iframe[src*="mc.yandex.ru"]{display:none!important}';document.documentElement.appendChild(s);})();"#);
    }
    if active_ids.iter().any(|id| id == "rust-force-dark") {
        js.push_str(r#"(()=>{const s=document.createElement('style');s.textContent=':root{color-scheme:dark!important}html,body,header,footer,nav,main,aside,section,article,div[role="navigation"],div[role="contentinfo"]{background-color:#09090c!important;color:#e4e4e7!important;border-color:#27272a!important}input,select,button{background-color:#16161f!important;color:#f4f4f5!important;border-color:#27272a!important}textarea{background-color:transparent!important;color:#f4f4f5!important;border:none!important;box-shadow:none!important}a{color:#818cf8!important}';document.documentElement.appendChild(s);})();"#);
    }
    js
}
#[tauri::command]
pub async fn pick_chrome_extension_folder(app: AppHandle) -> Result<Option<ExtensionInfo>, String> {
    let Some(handle) = rfd::AsyncFileDialog::new().set_title("Выберите папку Chrome-расширения (manifest.json)").pick_folder().await else { return Ok(None); };
    let path = handle.path().to_path_buf();
    let raw = std::fs::read_to_string(path.join("manifest.json")).map_err(|_| "Не найден manifest.json".to_string())?;
    let json: serde_json::Value = serde_json::from_str(&raw).map_err(|e| e.to_string())?;
    let path_str = path.to_string_lossy().to_string();
    #[cfg(windows)]
    if let Some(ui) = app.get_webview("ui") {
        let p_clone = path_str.clone();
        let _ = ui.with_webview(move |platform| {
            use webview2_com::Microsoft::Web::WebView2::Win32::{ICoreWebView2Profile7, ICoreWebView2_13};
            use windows::core::{HSTRING, Interface};
            unsafe {
                if let Ok(wv13) = platform.controller().CoreWebView2().and_then(|c| c.cast::<ICoreWebView2_13>()) {
                    if let Ok(profile7) = wv13.Profile().and_then(|p| p.cast::<ICoreWebView2Profile7>()) {
                        let _ = profile7.AddBrowserExtension(&HSTRING::from(p_clone), None);
                    }
                }
            }
        });
    }
    Ok(Some(ExtensionInfo { id: path_str, name: json["name"].as_str().unwrap_or("Chrome Extension").into(), version: json["version"].as_str().unwrap_or("1.0").into(), kind: "chrome".into(), enabled: true, description: json["description"].as_str().unwrap_or("Распакованное расширение Chromium").into() }))
}
