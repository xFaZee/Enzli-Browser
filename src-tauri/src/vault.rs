use serde::{Deserialize, Serialize};
use std::collections::hash_map::DefaultHasher;
use std::hash::{Hash, Hasher};
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VaultAccount {
    pub id: String, pub service: String, pub name: String, pub domain: String,
    pub login_url: String, pub username: String, pub password: String,
    pub note: String, pub protected: bool, pub updated_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
struct VaultDisk { pin_hash: Option<String>, accounts: Vec<VaultAccount> }

pub struct VaultState {
    pub unlocked: Mutex<bool>, pub pin: Mutex<String>,
    pub accounts: Mutex<Vec<VaultAccount>>, pub pin_hash: Mutex<Option<String>>,
}

impl Default for VaultState {
    fn default() -> Self {
        let disk = load_disk_raw();
        let has_pin = disk.pin_hash.is_some();
        Self { unlocked: Mutex::new(!has_pin), pin: Mutex::new(String::new()), accounts: Mutex::new(if has_pin { Vec::new() } else { disk.accounts }), pin_hash: Mutex::new(disk.pin_hash) }
    }
}

fn vault_file_path() -> PathBuf {
    let base = std::env::var("LOCALAPPDATA").unwrap_or_else(|_| ".".into());
    let dir = PathBuf::from(base).join("EnzliBrowser").join("SecureVault");
    let _ = std::fs::create_dir_all(&dir);
    dir.join("vault.enc")
}

fn hash_pin(pin: &str) -> String {
    let (mut h1, mut h2) = (DefaultHasher::new(), DefaultHasher::new());
    "ENZLI_VAULT_SALT_V1".hash(&mut h1); pin.hash(&mut h1);
    pin.hash(&mut h2); "ENZLI_VAULT_PEPPER_2026".hash(&mut h2);
    format!("{:016x}{:016x}", h1.finish(), h2.finish())
}

fn xor_stream(data: &[u8], pin: &str) -> Vec<u8> {
    if pin.is_empty() { return data.to_vec(); }
    let mut out = Vec::with_capacity(data.len());
    let mut state: u64 = 0x9E3779B97F4A7C15;
    for b in pin.as_bytes() { state = state.wrapping_mul(6364136223846793005).wrapping_add(*b as u64); }
    for (i, &byte) in data.iter().enumerate() {
        state ^= state << 13; state ^= state >> 7; state ^= state << 17;
        out.push(byte ^ (((state >> ((i % 8) * 8)) & 0xFF) as u8));
    }
    out
}

#[cfg(windows)]
fn dpapi_protect(plain: &[u8]) -> Result<Vec<u8>, String> {
    use windows::Win32::Foundation::{LocalFree, HLOCAL};
    use windows::Win32::Security::Cryptography::{CryptProtectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB};
    unsafe {
        let mut ib = CRYPT_INTEGER_BLOB { cbData: plain.len() as u32, pbData: plain.as_ptr() as *mut u8 };
        let mut ob = CRYPT_INTEGER_BLOB::default();
        CryptProtectData(&mut ib, None, None, None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut ob).map_err(|e| format!("DPAPI: {e}"))?;
        let s = std::slice::from_raw_parts(ob.pbData, ob.cbData as usize).to_vec();
        let _ = LocalFree(Some(HLOCAL(ob.pbData as _))); Ok(s)
    }
}

#[cfg(windows)]
fn dpapi_unprotect(cipher: &[u8]) -> Result<Vec<u8>, String> {
    use windows::Win32::Foundation::{LocalFree, HLOCAL};
    use windows::Win32::Security::Cryptography::{CryptUnprotectData, CRYPTPROTECT_UI_FORBIDDEN, CRYPT_INTEGER_BLOB};
    unsafe {
        let mut ib = CRYPT_INTEGER_BLOB { cbData: cipher.len() as u32, pbData: cipher.as_ptr() as *mut u8 };
        let mut ob = CRYPT_INTEGER_BLOB::default();
        CryptUnprotectData(&mut ib, None, None, None, None, CRYPTPROTECT_UI_FORBIDDEN, &mut ob).map_err(|e| format!("DPAPI: {e}"))?;
        let s = std::slice::from_raw_parts(ob.pbData, ob.cbData as usize).to_vec();
        let _ = LocalFree(Some(HLOCAL(ob.pbData as _))); Ok(s)
    }
}

#[cfg(not(windows))]
fn dpapi_protect(plain: &[u8]) -> Result<Vec<u8>, String> { Ok(plain.to_vec()) }
#[cfg(not(windows))]
fn dpapi_unprotect(cipher: &[u8]) -> Result<Vec<u8>, String> { Ok(cipher.to_vec()) }

fn load_disk_raw() -> VaultDisk {
    let Ok(bytes) = std::fs::read(vault_file_path()) else { return VaultDisk::default(); };
    let Ok(dec) = dpapi_unprotect(&bytes) else { return VaultDisk::default(); };
    serde_json::from_slice(&dec).unwrap_or_default()
}

fn save_disk_encrypted(pin_hash: Option<String>, accounts: &[VaultAccount], pin: &str) -> Result<(), String> {
    let mut masked = accounts.to_vec();
    for acc in &mut masked {
        if !pin.is_empty() { acc.password = xor_stream(acc.password.as_bytes(), pin).iter().map(|b| format!("{:02x}", b)).collect(); }
    }
    let json = serde_json::to_vec(&VaultDisk { pin_hash, accounts: masked }).map_err(|e| e.to_string())?;
    std::fs::write(vault_file_path(), dpapi_protect(&json)?).map_err(|e| e.to_string())
}

fn decode_accounts(mut list: Vec<VaultAccount>, pin: &str) -> Vec<VaultAccount> {
    if pin.is_empty() { return list; }
    for acc in &mut list {
        if acc.password.len() % 2 == 0 && acc.password.chars().all(|c| c.is_ascii_hexdigit()) {
            let bytes: Vec<u8> = (0..acc.password.len()).step_by(2).filter_map(|i| u8::from_str_radix(&acc.password[i..i+2], 16).ok()).collect();
            if let Ok(s) = String::from_utf8(xor_stream(&bytes, pin)) { acc.password = s; }
        }
    }
    list
}
#[derive(Serialize)]
pub struct VaultPublicAccount {
    pub id: String, pub service: String, pub name: String, pub domain: String,
    pub login_url: String, pub username: String, pub has_password: bool,
    pub note: String, pub protected: bool, pub updated_at: u64,
}

#[derive(Serialize)]
pub struct VaultOverview { pub unlocked: bool, pub has_pin: bool, pub accounts: Vec<VaultPublicAccount> }

#[tauri::command]
pub fn vault_get_overview(state: tauri::State<VaultState>) -> VaultOverview {
    let unlocked = *state.unlocked.lock().unwrap();
    let has_pin = state.pin_hash.lock().unwrap().is_some();
    let accounts = if unlocked {
        state.accounts.lock().unwrap().iter().map(|a| VaultPublicAccount {
            id: a.id.clone(), service: a.service.clone(), name: a.name.clone(), domain: a.domain.clone(),
            login_url: a.login_url.clone(), username: a.username.clone(), has_password: !a.password.is_empty(),
            note: a.note.clone(), protected: a.protected, updated_at: a.updated_at,
        }).collect()
    } else { Vec::new() };
    VaultOverview { unlocked, has_pin, accounts }
}

#[tauri::command]
pub fn vault_set_pin(pin: String, state: tauri::State<VaultState>) -> Result<(), String> {
    let clean = pin.trim().to_string();
    let new_hash = if clean.is_empty() { None } else { Some(hash_pin(&clean)) };
    save_disk_encrypted(new_hash.clone(), &state.accounts.lock().unwrap(), &clean)?;
    *state.pin_hash.lock().unwrap() = new_hash; *state.pin.lock().unwrap() = clean; *state.unlocked.lock().unwrap() = true;
    Ok(())
}

#[tauri::command]
pub fn vault_unlock(pin: String, state: tauri::State<VaultState>) -> Result<bool, String> {
    let clean = pin.trim().to_string();
    let disk = load_disk_raw();
    if let Some(ref exp) = disk.pin_hash { if &hash_pin(&clean) != exp { return Ok(false); } }
    *state.accounts.lock().unwrap() = decode_accounts(disk.accounts, &clean);
    *state.pin.lock().unwrap() = clean; *state.unlocked.lock().unwrap() = true;
    Ok(true)
}

#[tauri::command]
pub fn vault_lock(state: tauri::State<VaultState>) {
    if state.pin_hash.lock().unwrap().is_some() {
        *state.unlocked.lock().unwrap() = false;
        state.accounts.lock().unwrap().clear();
        state.pin.lock().unwrap().clear();
    }
}

#[tauri::command]
pub fn vault_save_account(acc: VaultAccount, state: tauri::State<VaultState>) -> Result<(), String> {
    if !*state.unlocked.lock().unwrap() { return Err("Сейф заблокирован".into()); }
    let mut list = state.accounts.lock().unwrap();
    if let Some(ex) = list.iter_mut().find(|x| x.id == acc.id) {
        let keep_pw = if acc.password.is_empty() { ex.password.clone() } else { acc.password.clone() };
        *ex = VaultAccount { password: keep_pw, ..acc };
    } else { list.insert(0, acc); }
    save_disk_encrypted(state.pin_hash.lock().unwrap().clone(), &list, &state.pin.lock().unwrap())
}

#[tauri::command]
pub fn vault_delete_account(id: String, state: tauri::State<VaultState>) -> Result<(), String> {
    if !*state.unlocked.lock().unwrap() { return Err("Сейф заблокирован".into()); }
    let mut list = state.accounts.lock().unwrap();
    list.retain(|x| x.id != id);
    save_disk_encrypted(state.pin_hash.lock().unwrap().clone(), &list, &state.pin.lock().unwrap())
}

#[tauri::command]
pub fn vault_autofill_tab(app: AppHandle, tab_id: String, account_id: String, state: tauri::State<VaultState>) -> Result<(), String> {
    if !*state.unlocked.lock().unwrap() { return Err("Сейф заблокирован".into()); }
    let acc = state.accounts.lock().unwrap().iter().find(|x| x.id == account_id).cloned().ok_or("Не найден")?;
    let Some(wv) = app.get_webview(&tab_id) else { return Err("Вкладка не найдена".into()); };
    let u_json = serde_json::to_string(&acc.username).unwrap_or_else(|_| "\"\"".into());
    let p_json = serde_json::to_string(&acc.password).unwrap_or_else(|_| "\"\"".into());
    let js = format!("(()=>{{const u={u},p={p};const setV=(el,v)=>{{if(!el||!v)return;el.focus();const d=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value');if(d&&d.set)d.set.call(el,v);else el.value=v;el.dispatchEvent(new Event('input',{{bubbles:true}}));el.dispatchEvent(new Event('change',{{bubbles:true}}));}};const inps=[...document.querySelectorAll('input')].filter(x=>x.offsetParent!==null);const pw=inps.find(x=>x.type==='password');const usr=inps.find(x=>x!==pw&&/email|text|tel/i.test(x.type));setV(usr,u);setV(pw,p);}})();", u = u_json, p = p_json);
    wv.eval(&js).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn vault_wipe_domain_session(_app: AppHandle, _domain: String) -> Result<(), String> { Ok(()) }

#[tauri::command]
pub fn vault_report_detected_session(service: String, name: String, domain: String, login_url: String, username: String, state: tauri::State<VaultState>) -> Result<(), String> {
    let cu = username.trim().to_string();
    if cu.is_empty() || !*state.unlocked.lock().unwrap() { return Ok(()); }
    let mut list = state.accounts.lock().unwrap();
    if !list.iter().any(|x| x.domain == domain && x.username == cu) {
        let next_id = list.len() + 1; list.insert(0, VaultAccount { id: format!("auto-{}-{}", service, next_id), service, name, domain, login_url, username: cu, password: String::new(), note: "Активная сессия".into(), protected: true, updated_at: 0 });
    }
    save_disk_encrypted(state.pin_hash.lock().unwrap().clone(), &list, &state.pin.lock().unwrap())
}

#[tauri::command]
pub fn vault_scan_active_sessions(app: AppHandle, state: tauri::State<VaultState>) -> Result<usize, String> {
    if !*state.unlocked.lock().unwrap() { return Ok(0); }
    let mut c = 0usize;
    for (lbl, wv) in app.webviews() {
        if lbl.starts_with("tab-") {
            if let Ok(u) = wv.url() {
                let h = u.host_str().unwrap_or("").to_lowercase();
                if h.contains("github.com") { let _ = vault_report_detected_session("github".into(), "GitHub".into(), h, "https://github.com".into(), "Авторизован".into(), state.clone()); c += 1; }
                else if h.contains("google.com") { let _ = vault_report_detected_session("google".into(), "Google".into(), h, "https://google.com".into(), "Авторизован".into(), state.clone()); c += 1; }
            }
        }
    }
    Ok(c)
}
fn sha1_digest(data: &[u8]) -> [u8; 20] {
    let mut h: [u32; 5] = [0x67452301, 0xEFCDAB89, 0x98BADCFE, 0x10325476, 0xC3D2E1F0];
    let mut msg = data.to_vec(); let bl = (data.len() as u64) * 8; msg.push(0x80);
    while (msg.len() % 64) != 56 { msg.push(0); }
    msg.extend_from_slice(&bl.to_be_bytes());
    for chunk in msg.chunks_exact(64) {
        let mut w = [0u32; 80];
        for i in 0..16 { w[i] = u32::from_be_bytes([chunk[i*4], chunk[i*4+1], chunk[i*4+2], chunk[i*4+3]]); }
        for i in 16..80 { w[i] = (w[i-3] ^ w[i-8] ^ w[i-14] ^ w[i-16]).rotate_left(1); }
        let (mut a, mut b, mut c, mut d, mut e) = (h[0], h[1], h[2], h[3], h[4]);
        for i in 0..80 {
            let (f, k) = match i { 0..=19 => ((b & c) | ((!b) & d), 0x5A827999), 20..=39 => (b ^ c ^ d, 0x6ED9EBA1), 40..=59 => ((b & c) | (b & d) | (c & d), 0x8F1BBCDC), _ => (b ^ c ^ d, 0xCA62C1D6) };
            let t = a.rotate_left(5).wrapping_add(f).wrapping_add(e).wrapping_add(k).wrapping_add(w[i]);
            e = d; d = c; c = b.rotate_left(30); b = a; a = t;
        }
        h[0] = h[0].wrapping_add(a); h[1] = h[1].wrapping_add(b); h[2] = h[2].wrapping_add(c); h[3] = h[3].wrapping_add(d); h[4] = h[4].wrapping_add(e);
    }
    let mut out = [0u8; 20];
    for i in 0..5 { out[i*4..i*4+4].copy_from_slice(&h[i].to_be_bytes()); }
    out
}

fn hmac_sha1(key: &[u8], msg: &[u8]) -> [u8; 20] {
    let mut k = [0u8; 64];
    if key.len() > 64 { k[..20].copy_from_slice(&sha1_digest(key)); } else { k[..key.len()].copy_from_slice(key); }
    let (mut ipad, mut opad) = ([0x36u8; 64], [0x5cu8; 64]);
    for i in 0..64 { ipad[i] ^= k[i]; opad[i] ^= k[i]; }
    let mut inner = Vec::with_capacity(64 + msg.len()); inner.extend_from_slice(&ipad); inner.extend_from_slice(msg);
    let ih = sha1_digest(&inner);
    let mut outer = Vec::with_capacity(84); outer.extend_from_slice(&opad); outer.extend_from_slice(&ih);
    sha1_digest(&outer)
}

fn base32_decode(s: &str) -> Vec<u8> {
    const ALPHA: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    let (mut bits, mut bc, mut out) = (0u32, 0u8, Vec::new());
    for ch in s.trim().to_uppercase().bytes() {
        if ch == b'=' || ch == b' ' { continue; }
        let Some(v) = ALPHA.iter().position(|&c| c == ch) else { continue; };
        bits = (bits << 5) | (v as u32); bc += 5;
        if bc >= 8 { bc -= 8; out.push(((bits >> bc) & 0xFF) as u8); }
    }
    out
}

fn verify_totp_code(secret_b32: &str, code: &str) -> bool {
    let clean: String = code.chars().filter(|c| c.is_ascii_digit()).collect();
    if clean.len() != 6 { return false; }
    let key = base32_decode(secret_b32);
    if key.is_empty() { return false; }
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    for delta in -4i64..=4i64 {
        let ctr = ((now / 30) as i64 + delta).max(0) as u64;
        let mac = hmac_sha1(&key, &ctr.to_be_bytes());
        let off = (mac[19] & 0x0f) as usize;
        let bin = ((mac[off] as u32 & 0x7f) << 24) | ((mac[off+1] as u32) << 16) | ((mac[off+2] as u32) << 8) | (mac[off+3] as u32);
        if format!("{:06}", bin % 1_000_000) == clean { return true; }
    }
    false
}

#[tauri::command]
pub fn cloud_generate_totp_secret() -> String {
    const ALPHA: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    let mut seed = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_nanos() as u64).unwrap_or(0x123456789ABCDEF0) ^ (std::process::id() as u64);
    let mut out = String::with_capacity(32);
    for _ in 0..32 { seed ^= seed << 13; seed ^= seed >> 7; seed ^= seed << 17; out.push(ALPHA[(seed as usize) % 32] as char); }
    out
}

#[tauri::command]
pub fn cloud_bind_totp(secret: String, code: String, state: tauri::State<VaultState>) -> Result<bool, String> {
    let cs = secret.trim().to_uppercase();
    if !verify_totp_code(&cs, &code) { return Ok(false); }
    let marker = Some(format!("TOTP:{}", cs));
    save_disk_encrypted(marker.clone(), &state.accounts.lock().unwrap(), &cs)?;
    *state.pin_hash.lock().unwrap() = marker; *state.pin.lock().unwrap() = cs; *state.unlocked.lock().unwrap() = true;
    Ok(true)
}

#[tauri::command]
pub fn cloud_unlock_totp(code: String, state: tauri::State<VaultState>) -> Result<bool, String> {
    let disk = load_disk_raw();
    let Some(ref mk) = disk.pin_hash else { return Ok(false); };
    let sec = mk.strip_prefix("TOTP:").unwrap_or("");
    if !verify_totp_code(sec, &code) { return Ok(false); }
    *state.accounts.lock().unwrap() = decode_accounts(disk.accounts, sec);
    *state.pin.lock().unwrap() = sec.to_string(); *state.unlocked.lock().unwrap() = true;
    Ok(true)
}

#[tauri::command]
pub fn cloud_export_bundle(state: tauri::State<VaultState>) -> Result<String, String> {
    if !*state.unlocked.lock().unwrap() { return Err("Облако заблокировано".into()); }
    let sec = state.pin.lock().unwrap().clone();
    let mut accs = state.accounts.lock().unwrap().clone();
    for a in &mut accs { a.password = xor_stream(a.password.as_bytes(), &sec).iter().map(|b| format!("{:02x}", b)).collect(); }
    Ok(serde_json::json!({ "v": 1, "enc": "TOTP-XOR-DPAPI", "accounts": accs }).to_string())
}

#[tauri::command]
pub fn cloud_import_bundle(bundle: String, state: tauri::State<VaultState>) -> Result<usize, String> {
    if !*state.unlocked.lock().unwrap() { return Err("Облако заблокировано".into()); }
    let v: serde_json::Value = serde_json::from_str(&bundle).map_err(|e| format!("Неверный формат: {e}"))?;
    let raw_accs: Vec<VaultAccount> = serde_json::from_value(v["accounts"].clone()).map_err(|e| e.to_string())?;
    let sec = state.pin.lock().unwrap().clone();
    let decoded = decode_accounts(raw_accs, &sec);
    let mut list = state.accounts.lock().unwrap();
    let mut added = 0usize;
    for item in decoded {
        if !list.iter().any(|x| x.domain == item.domain && x.username == item.username) { list.push(item); added += 1; }
    }
    save_disk_encrypted(state.pin_hash.lock().unwrap().clone(), &list, &sec)?;
    Ok(added)
}
#[allow(dead_code)] pub(crate) fn b64_encode(bytes: &[u8]) -> String {
    const TBL: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity((bytes.len() + 2) / 3 * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TBL[((n >> 18) & 63) as usize] as char);
        out.push(TBL[((n >> 12) & 63) as usize] as char);
        out.push(if chunk.len() > 1 { TBL[((n >> 6) & 63) as usize] as char } else { '=' });
        out.push(if chunk.len() > 2 { TBL[(n & 63) as usize] as char } else { '=' });
    }
    out
}

#[allow(dead_code)] pub fn capture_tab_and_hide<F: FnOnce() + Send + 'static>(app: &AppHandle, tab_label: &str, after_hide: F) {
    #[cfg(windows)]
    if let Some(wv) = app.get_webview(tab_label) {
        let app_c = app.clone();
        let once = std::sync::Arc::new(Mutex::new(Some(after_hide)));
        let once_cb = once.clone();
        let _ = wv.with_webview(move |platform| unsafe {
            use webview2_com::Microsoft::Web::WebView2::Win32::COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_JPEG;
            use webview2_com::CapturePreviewCompletedHandler;
            use windows::Win32::System::Com::StructuredStorage::{CreateStreamOnHGlobal, GetHGlobalFromStream};
            use windows::Win32::System::Memory::{GlobalLock, GlobalSize, GlobalUnlock};
            use windows::Win32::Foundation::HGLOBAL;
            use tauri::Emitter;
            if let Ok(core) = platform.controller().CoreWebView2() {
                if let Ok(stream) = CreateStreamOnHGlobal(HGLOBAL::default(), true) {
                    let st_c = stream.clone();
                    let handler = CapturePreviewCompletedHandler::create(Box::new(move |res| { let once = once_cb.clone();
                        if res.is_ok() {
                            if let Ok(hg) = GetHGlobalFromStream(&st_c) {
                                let sz = GlobalSize(hg);
                                let ptr = GlobalLock(hg);
                                if !ptr.is_null() && sz > 0 {
                                    let slice = std::slice::from_raw_parts(ptr as *const u8, sz);
                                    let data_url = format!("data:image/jpeg;base64,{}", b64_encode(slice));
                                    let _ = GlobalUnlock(hg);
                                    let _ = app_c.emit("tab-preview", data_url);
                                }
                            }
                        }
                        if let Some(cb) = once.lock().unwrap().take() { cb(); }
                        Ok(())
                    }));
                    if core.CapturePreview(COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_JPEG, &stream, &handler).is_ok() {
                        return;
                    }
                }
            }
            if let Some(cb) = once.lock().unwrap().take() { cb(); }
        });
        return;
    }
    after_hide();
}