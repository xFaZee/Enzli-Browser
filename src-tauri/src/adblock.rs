use tauri::{Emitter, Manager};
use serde::Serialize;
use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::Mutex;
use adblock::Engine;
use adblock::lists::{FilterSet, ParseOptions};
use adblock::request::Request;

pub struct AdblockState {
    pub enabled: Mutex<bool>,
    pub engine: Mutex<Engine>,
    pub whitelist: Mutex<HashSet<String>>,
    pub blocked_total: Mutex<u64>,
    pub recent_blocked: Mutex<Vec<String>>,
    pub rules_count: Mutex<usize>,
    pub security_rules_count: Mutex<usize>,
    pub updated_at: Mutex<String>,
}

impl Default for AdblockState {
    fn default() -> Self {
        let s = Self {
            enabled: Mutex::new(true),
            engine: Mutex::new(Engine::default()),
            whitelist: Mutex::new(HashSet::new()),
            blocked_total: Mutex::new(0),
            recent_blocked: Mutex::new(Vec::new()),
            rules_count: Mutex::new(0),
            security_rules_count: Mutex::new(0),
            updated_at: Mutex::new("Brave adblock-rust Engine".into()),
        };
        s.load_whitelist();
        s.reload_engine();
        s
    }
}

fn adb_dir() -> PathBuf {
    std::env::var("LOCALAPPDATA")
        .map(|d| PathBuf::from(d).join("Enzli").join("adblock"))
        .unwrap_or_else(|_| std::env::temp_dir().join("enzli_adblock"))
}

fn normalize_host(input: &str) -> String {
    let low = input.trim().to_ascii_lowercase();
    let no_scheme = low.split("://").last().unwrap_or(&low);
    no_scheme.split('/').next().unwrap_or("").split(':').next().unwrap_or("").trim_start_matches("www.").to_string()
}

impl AdblockState {
    pub fn load_whitelist(&self) {
        if let Ok(raw) = std::fs::read_to_string(adb_dir().join("whitelist.json")) {
            if let Ok(list) = serde_json::from_str::<Vec<String>>(&raw) {
                *self.whitelist.lock().unwrap() = list.into_iter().collect();
            }
        }
    }

    pub fn save_whitelist(&self) {
        let dir = adb_dir();
        let _ = std::fs::create_dir_all(&dir);
        let list: Vec<String> = self.whitelist.lock().unwrap().iter().cloned().collect();
        if let Ok(json) = serde_json::to_string_pretty(&list) {
            let _ = std::fs::write(dir.join("whitelist.json"), json);
        }
    }

    pub fn is_whitelisted_host(&self, host: &str) -> bool {
        let wl = self.whitelist.lock().unwrap();
        let mut cur = host;
        loop {
            if wl.contains(cur) { return true; }
            match cur.find('.') {
                Some(idx) => cur = &cur[idx + 1..],
                None => break,
            }
        }
        false
    }

    fn filters_last_updated_str(dir: &std::path::Path) -> String {
    if let Ok(meta) = std::fs::metadata(dir.join("filters.txt")) {
        if let Ok(mod_time) = meta.modified() {
            if let Ok(elapsed) = mod_time.elapsed() {
                let mins = elapsed.as_secs() / 60;
                if mins < 1 { return "\u{0442}\u{043e}\u{043b}\u{044c}\u{043a}\u{043e} \u{0447}\u{0442}\u{043e}".into(); }
                if mins < 60 { return format!("{} \u{043c}\u{0438}\u{043d}. \u{043d}\u{0430}\u{0437}\u{0430}\u{0434}", mins); }
                let hours = mins / 60;
                if hours < 24 { return format!("{} \u{0447}. \u{043d}\u{0430}\u{0437}\u{0430}\u{0434}", hours); }
                return format!("{} \u{0434}\u{043d}. \u{043d}\u{0430}\u{0437}\u{0430}\u{0434}", hours / 24);
            }
        }
    }
    "\u{0432}\u{0441}\u{0442}\u{0440}\u{043e}\u{0435}\u{043d}\u{043d}\u{0430}\u{044f}".into()
}

    pub fn reload_engine(&self) {
        let mut filter_set = FilterSet::new(false);
        let base_list = [
            "||doubleclick.net^",
            "||googlesyndication.com^",
            "||googleadservices.com^",
            "||an.yandex.ru^",
            "||mc.yandex.ru^",
            "||ads.adfox.ru^",
            "||awaps.yandex.ru^",
            "||yabs.yandex.ru^",
            "||music.yandex.ru/api/*/promo",
            "||music.yandex.ru/api/*/ads",
            "music.yandex.ru##[data-testid*='promo'], [data-testid*='adv'], [class*='AdvBanner'], [class*='PlusBanner']",
        ].join("\n");
        let mut total_lines = base_list.lines().count();
        filter_set.add_filter_list(base_list, ParseOptions::default());

        let dir = adb_dir();
        if let Ok(rd) = std::fs::read_dir(&dir) {
            for ent in rd.flatten() {
                if ent.file_name().to_string_lossy().ends_with(".txt") {
                    if let Ok(txt) = std::fs::read_to_string(ent.path()) {
                        total_lines += txt.lines().count();
                        filter_set.add_filter_list(txt, ParseOptions::default());
                    }
                }
            }
        }
        let eng = Engine::new_with_filter_set(filter_set);
        *self.engine.lock().unwrap() = eng;
        *self.rules_count.lock().unwrap() = total_lines;
        let badware_len = std::fs::read_to_string(dir.join("badware.txt")).map(|s| s.lines().filter(|l| !l.trim().is_empty() && !l.starts_with('!')).count()).unwrap_or(0);
        let nocoin_len = std::fs::read_to_string(dir.join("nocoin.txt")).map(|s| s.lines().filter(|l| !l.trim().is_empty() && !l.starts_with('!')).count()).unwrap_or(0);
        *self.security_rules_count.lock().unwrap() = badware_len + nocoin_len;
        *self.updated_at.lock().unwrap() = Self::filters_last_updated_str(&dir);
    }

    pub fn check_request(&self, url: &str, source_url: &str, req_type: &str) -> Option<(String, Option<String>)> {
        if !*self.enabled.lock().unwrap() { return None; }
        let src_host = normalize_host(source_url);
        if !src_host.is_empty() && self.is_whitelisted_host(&src_host) {
            return None;
        }
        let req = Request::new(url, source_url, req_type, "").ok()?;
        let eng = self.engine.lock().unwrap();
        let res = eng.check_network_request(&req);
        if res.filter.is_some() {
            let host = normalize_host(url);
            return Some((host, res.redirect));
        }
        None
    }

    pub fn get_url_cosmetics(&self, url: &str) -> String {
        if !*self.enabled.lock().unwrap() { return String::new(); }
        let host = normalize_host(url);
        if !host.is_empty() && self.is_whitelisted_host(&host) {
            return String::new();
        }
        let eng = self.engine.lock().unwrap();
        let cos = eng.url_cosmetic_resources(url);
        let mut css_parts: Vec<String> = Vec::new();
        if !cos.hide_selectors.is_empty() {
            let joined = cos.hide_selectors.into_iter().collect::<Vec<_>>().join(",");
            css_parts.push(format!("{}{{display:none!important}}", joined));
        }
        let css_str = css_parts.join("\n");
        let css_json = serde_json::to_string(&css_str).unwrap_or_else(|_| "\"\"".into());
        format!(
            "(()=>{{try{{const s=document.createElement('style');s.textContent={};(document.head||document.documentElement).appendChild(s);{}}}catch(e){{}}}})();",
            css_json, cos.injected_script
        )
    }

    pub fn record_block(&self, domain: String) {
        *self.blocked_total.lock().unwrap() += 1;
        let mut rec = self.recent_blocked.lock().unwrap();
        if rec.first().map(|s| s != &domain).unwrap_or(true) {
            rec.insert(0, domain);
            rec.truncate(20);
        }
    }
}

#[derive(Serialize)]
pub struct ShieldStats {
    pub enabled: bool,
    pub rules_count: usize,
    pub security_rules_count: usize,
    pub blocked_total: u64,
    pub recent_blocked: Vec<String>,
    pub whitelist: Vec<String>,
    pub updated_at: String,
}

#[tauri::command]
pub fn shield_stats(state: tauri::State<'_, AdblockState>) -> ShieldStats {
    let mut wl: Vec<String> = state.whitelist.lock().unwrap().iter().cloned().collect();
    wl.sort();
    ShieldStats {
        enabled: *state.enabled.lock().unwrap(),
        rules_count: *state.rules_count.lock().unwrap(),
        security_rules_count: *state.security_rules_count.lock().unwrap(),
        blocked_total: *state.blocked_total.lock().unwrap(),
        recent_blocked: state.recent_blocked.lock().unwrap().clone(),
        whitelist: wl,
        updated_at: state.updated_at.lock().unwrap().clone(),
    }
}

#[tauri::command]
pub fn shield_get_whitelist(state: tauri::State<'_, AdblockState>) -> Vec<String> {
    let mut wl: Vec<String> = state.whitelist.lock().unwrap().iter().cloned().collect();
    wl.sort();
    wl
}

#[tauri::command]
pub fn shield_toggle_whitelist(state: tauri::State<'_, AdblockState>, domain: String) -> Vec<String> {
    let clean = normalize_host(&domain);
    if !clean.is_empty() {
        let mut wl = state.whitelist.lock().unwrap();
        if wl.contains(&clean) { wl.remove(&clean); } else { wl.insert(clean); }
    }
    state.save_whitelist();
    let mut res: Vec<String> = state.whitelist.lock().unwrap().iter().cloned().collect();
    res.sort();
    res
}

static UPDATING_FILTERS: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

fn download_filters_atomic(app: &tauri::AppHandle, dir: &std::path::Path) -> bool {
    use std::sync::atomic::Ordering;
    if UPDATING_FILTERS.compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst).is_err() {
        return false;
    }
    let files = [
        ("filters.txt", concat!("https://raw.githubusercontent", ".com/uBlockOrigin/uAssets/master/filters/filters.txt")),
        ("privacy.txt", concat!("https://raw.githubusercontent", ".com/uBlockOrigin/uAssets/master/filters/privacy.txt")),
        ("unbreak.txt", concat!("https://raw.githubusercontent", ".com/uBlockOrigin/uAssets/master/filters/unbreak.txt")),
        ("quick-fixes.txt", concat!("https://raw.githubusercontent", ".com/uBlockOrigin/uAssets/master/filters/quick-fixes.txt")),
        ("badware.txt", concat!("https://raw.githubusercontent", ".com/uBlockOrigin/uAssets/master/filters/badware.txt")),
        ("ruadlist.txt", concat!("https://easylist-downloads.adblockplus", ".org/advblock+cssfixes.txt")),
        ("adguard-ru.txt", concat!("https://filters.adtidy", ".org/extension/ublock/filters/1.txt")),
        ("nocoin.txt", concat!("https://raw.githubusercontent", ".com/hoshsadiq/adblock-nocoin-list/master/hosts.txt")),
    ];
    let _ = std::fs::create_dir_all(dir);
    let mut updated_any = false;
    let total = files.len();
    #[cfg(windows)]
    use std::os::windows::process::CommandExt;

    for (idx, (fname, url)) in files.iter().enumerate() {
        let _ = app.emit("shield-update-progress", serde_json::json!({
            "stage": "downloading",
            "file": fname,
            "idx": idx + 1,
            "total": total
        }));
        let tmp_p = dir.join(format!("{}.tmp", fname));
        let out_p = dir.join(fname);
        let mut cmd = std::process::Command::new("curl.exe");
        cmd.args(["-fsSL", "--max-time", "20", "-o", &tmp_p.to_string_lossy(), url]);
        #[cfg(windows)]
        cmd.creation_flags(0x08000000);

        if cmd.output().map(|o| o.status.success()).unwrap_or(false) {
            if std::fs::metadata(&tmp_p).map(|m| m.len() > 1000).unwrap_or(false) {
                if std::fs::rename(&tmp_p, &out_p).is_ok() {
                    updated_any = true;
                }
            }
        }
        let _ = std::fs::remove_file(&tmp_p);
    }
    let _ = app.emit("shield-update-progress", serde_json::json!({ "stage": "compiling" }));
    UPDATING_FILTERS.store(false, Ordering::SeqCst);
    updated_any
}

pub fn spawn_auto_updater(app: tauri::AppHandle) {
    tauri::async_runtime::spawn(async move {
        let _ = tauri::async_runtime::spawn_blocking(|| std::thread::sleep(std::time::Duration::from_secs(8))).await;
        let dir = adb_dir();
        let needs_update = match std::fs::metadata(dir.join("filters.txt")).and_then(|m| m.modified()) {
            Ok(mod_time) => mod_time.elapsed().map(|d| d.as_secs() > 86_400).unwrap_or(true),
            Err(_) => true,
        };
        if !needs_update { return; }

        let d_clone = dir.clone();
        let app_clone = app.clone();
        let ok = tauri::async_runtime::spawn_blocking(move || download_filters_atomic(&app_clone, &d_clone))
            .await
            .unwrap_or(false);

        if ok {
            let st = app.state::<AdblockState>();
            st.reload_engine();
            *st.updated_at.lock().unwrap() = "?????? ???".into();
        }
        let _ = app.emit("shield-update-progress", serde_json::json!({ "stage": "done" }));
    });
}

#[tauri::command]
pub async fn shield_update_uassets(app: tauri::AppHandle) -> Result<usize, String> {
    let dir = adb_dir();
    let app_clone = app.clone();
    tauri::async_runtime::spawn_blocking(move || download_filters_atomic(&app_clone, &dir))
        .await
        .map_err(|e| e.to_string())?;

    let st = app.state::<AdblockState>();
    st.reload_engine();
    let cnt = *st.rules_count.lock().unwrap();
    *st.updated_at.lock().unwrap() = "?????? ???".into();
    let _ = app.emit("shield-update-progress", serde_json::json!({ "stage": "done" }));
    Ok(cnt)
}

#[tauri::command]
pub fn shield_toggle(app: tauri::AppHandle, state: tauri::State<'_, AdblockState>, enabled: bool) {
    *state.enabled.lock().unwrap() = enabled;
    let st = app.state::<crate::AppState>();
    let mut p = st.plugins.lock().unwrap();
    if enabled {
        if !p.iter().any(|x| x == "rust-adblock") { p.push("rust-adblock".into()); }
    } else {
        p.retain(|x| x != "rust-adblock");
    }
}
