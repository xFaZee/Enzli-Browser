use serde::Serialize;
use std::os::windows::process::CommandExt;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::Manager;

#[derive(Clone, Serialize, Default)]
pub struct BurnerAccount {
    pub email: String,
    pub password: String,
    pub token: String,
    pub provider: String,
    pub sid: String,
}

#[derive(Clone, Serialize)]
pub struct BurnerMessage {
    pub id: String,
    pub from: String,
    pub subject: String,
    pub intro: String,
    pub text: String,
    pub code: String,
    pub date: String,
}

pub struct BurnerState {
    pub current: Mutex<Option<BurnerAccount>>,
}

impl Default for BurnerState {
    fn default() -> Self {
        Self { current: Mutex::new(None) }
    }
}

fn run_ps(script: &str) -> Result<String, String> {
    let out = std::process::Command::new("powershell")
        .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &format!("[Console]::OutputEncoding=[Text.Encoding]::UTF8; {script}")])
        .creation_flags(0x08000000)
        .output()
        .map_err(|e| e.to_string())?;
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
        return Err(if err.is_empty() { "Ошибка сетевого запроса".into() } else { err });
    }
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

fn extract_otp_code(text: &str) -> String {
    let low = text.to_lowercase();
    let b = low.as_bytes();
    let mut found: Vec<(usize, &str)> = Vec::new();
    let mut i = 0;
    while i < b.len() {
        if !b[i].is_ascii_digit() {
            i += 1;
            continue;
        }
        let start = i;
        while i < b.len() && b[i].is_ascii_digit() {
            i += 1;
        }
        let glued = |c: &u8| c.is_ascii_alphabetic() || *c == b'#';
        if (4..=8).contains(&(i - start))
            && !(start > 0 && glued(&b[start - 1]))
            && !b.get(i).is_some_and(glued)
        {
            found.push((start, &low[start..i]));
        }
    }
    let is_year = |t: &str| t.len() == 4 && (t.starts_with("19") || t.starts_with("20"));
    let keys = ["код", "code", "otp", "pin", "пароль", "passcode"];
    let near = found.iter().find(|(pos, t)| {
        !is_year(t)
            && keys.iter().any(|k| low[..*pos].rfind(k).is_some_and(|p| pos - p <= 80))
    });
    near.or_else(|| found.iter().find(|(_, t)| !is_year(t)))
        .map(|(_, t)| t.to_string())
        .unwrap_or_default()
}

fn strip_html(html: &str) -> String {
    let mut out = String::new();
    let mut rest = html;
    while let Some(open) = rest.find('<') {
        out.push_str(&rest[..open]);
        rest = &rest[open..];
        let Some(close) = rest.find('>') else { break };
        let tag = rest[1..close].to_ascii_lowercase();
        rest = &rest[close + 1..];
        let name = tag.split_whitespace().next().unwrap_or("");
        if name == "style" || name == "script" {
            let end = format!("</{name}");
            let skip = rest.to_ascii_lowercase().find(&end).unwrap_or(rest.len());
            rest = &rest[skip..];
        } else if ["br", "br/", "/p", "/div", "/tr", "/h1", "/h2", "/li"].contains(&name) {
            out.push('\n');
        } else {
            out.push(' ');
        }
    }
    out.push_str(rest);
    let out = out
        .replace("&nbsp;", " ")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&amp;", "&");
    out.lines()
        .map(|l| l.split_whitespace().collect::<Vec<_>>().join(" "))
        .filter(|l| !l.is_empty())
        .collect::<Vec<_>>()
        .join("\n")
}

fn create_mailtm() -> Result<BurnerAccount, String> {
    let nanos = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(987654321);
    let user = format!("enzli{:x}", (nanos & 0xFFFF_FFFF) as u32);
    let pass = format!("Enzli!{:x}9", ((nanos >> 16) & 0xFFFF_FFFF) as u32);
    let api_base = concat!("https://api.mail", ".tm");
    let ps = format!(
        "$ProgressPreference='SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12;          $doms = Invoke-RestMethod -Uri '{api}/domains' -TimeoutSec 12;          $d = ($doms.'hydra:member' | Select-Object -First 1).domain;          if (-not $d) {{ throw 'Нет доменов' }};          $addr = '{user}@' + $d;          $body = @{{ address = $addr; password = '{pass}' }} | ConvertTo-Json -Compress;          $null = Invoke-RestMethod -Method Post -Uri '{api}/accounts' -ContentType 'application/json' -Body $body -TimeoutSec 12;          $tokRes = Invoke-RestMethod -Method Post -Uri '{api}/token' -ContentType 'application/json' -Body $body -TimeoutSec 12;          @{{ email = $addr; token = $tokRes.token }} | ConvertTo-Json -Compress",
        api = api_base, user = user, pass = pass
    );
    let raw = run_ps(&ps)?;
    let val: serde_json::Value = serde_json::from_str(&raw).map_err(|_| "Некорректный ответ mail.tm".to_string())?;
    let email = val.get("email").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let token = val.get("token").and_then(|v| v.as_str()).unwrap_or("").to_string();
    if email.is_empty() || token.is_empty() { return Err("Не удалось создать ящик".into()); }
    Ok(BurnerAccount { email, password: pass, token, provider: "mail.tm".into(), sid: String::new() })
}

fn create_guerrilla() -> Result<BurnerAccount, String> {
    let api = concat!("https://api.guerrillamail", ".com/ajax.php");
    let ps = format!(
        "$ProgressPreference='SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12;          $r = Invoke-RestMethod -Uri '{api}?f=get_email_address' -TimeoutSec 12;          @{{ email = $r.email_addr; sid = $r.sid_token }} | ConvertTo-Json -Compress",
        api = api
    );
    let raw = run_ps(&ps)?;
    let val: serde_json::Value = serde_json::from_str(&raw).map_err(|_| "Некорректный ответ GuerrillaMail".to_string())?;
    let email = val.get("email").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let sid = val.get("sid").and_then(|v| v.as_str()).unwrap_or("").to_string();
    if email.is_empty() || sid.is_empty() { return Err("Не удалось создать ящик".into()); }
    Ok(BurnerAccount { email, password: String::new(), token: String::new(), provider: "guerrillamail".into(), sid })
}

#[tauri::command]
pub fn burner_status(state: tauri::State<'_, BurnerState>) -> Option<BurnerAccount> {
    state.current.lock().unwrap().clone()
}

#[tauri::command]
pub async fn burner_generate(app: tauri::AppHandle) -> Result<BurnerAccount, String> {
    let acc = tauri::async_runtime::spawn_blocking(|| {
        create_mailtm().or_else(|_| create_guerrilla())
    })
    .await
    .map_err(|e| e.to_string())??;
    *app.state::<BurnerState>().current.lock().unwrap() = Some(acc.clone());
    Ok(acc)
}

#[tauri::command]
pub async fn burner_inbox(app: tauri::AppHandle) -> Result<Vec<BurnerMessage>, String> {
    let acc = app.state::<BurnerState>().current.lock().unwrap().clone()
        .ok_or_else(|| "Сначала создайте временный ящик".to_string())?;

    tauri::async_runtime::spawn_blocking(move || -> Result<Vec<BurnerMessage>, String> {
        let mut out = Vec::new();
        if acc.provider == "mail.tm" {
            let api = concat!("https://api.mail", ".tm");
            let ps = format!(
                "$ProgressPreference='SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12;                  $h = @{{ Authorization = 'Bearer {tok}' }};                  $list = Invoke-RestMethod -Uri '{api}/messages' -Headers $h -TimeoutSec 12;                  $items = @();                  foreach ($m in ($list.'hydra:member' | Select-Object -First 8)) {{                      $full = Invoke-RestMethod -Uri ('{api}/messages/' + $m.id) -Headers $h -TimeoutSec 10;                      $items += @{{ id = [string]$m.id; from = [string]$m.from.address; subject = [string]$m.subject; intro = [string]$m.intro; text = [string]($full.text -join ''); date = [string]$m.createdAt }};                  }};                  ConvertTo-Json -InputObject @($items) -Compress",
                api = api, tok = acc.token
            );
            let raw = run_ps(&ps)?;
            let arr: Vec<serde_json::Value> = serde_json::from_str(&raw).unwrap_or_default();
            for v in arr {
                let subj = v.get("subject").and_then(|x| x.as_str()).unwrap_or("(Без темы)").to_string();
                let intro = v.get("intro").and_then(|x| x.as_str()).unwrap_or("").to_string();
                let text = v.get("text").and_then(|x| x.as_str()).filter(|s| !s.is_empty()).unwrap_or(&intro).to_string();
                let code = extract_otp_code(&format!("{} {}", subj, text));
                out.push(BurnerMessage {
                    id: v.get("id").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                    from: v.get("from").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                    subject: subj, intro, text, code,
                    date: v.get("date").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                });
            }
        } else {
            let api = concat!("https://api.guerrillamail", ".com/ajax.php");
            let ps = format!(
                "$ProgressPreference='SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12;                  $r = Invoke-RestMethod -Uri '{api}?f=get_email_list&offset=0&sid_token={sid}' -TimeoutSec 12;                  $items = @();                  foreach ($m in ($r.list | Select-Object -First 8)) {{                      $full = Invoke-RestMethod -Uri ('{api}?f=fetch_email&email_id=' + $m.mail_id + '&sid_token={sid}') -TimeoutSec 10;                      $items += @{{ id = [string]$m.mail_id; from = [string]$m.mail_from; subject = [string]$m.mail_subject; intro = [string]$m.mail_excerpt; text = [string]$full.mail_body; date = [string]$m.mail_date }};                  }};                  ConvertTo-Json -InputObject @($items) -Compress",
                api = api, sid = acc.sid
            );
            let raw = run_ps(&ps)?;
            let arr: Vec<serde_json::Value> = serde_json::from_str(&raw).unwrap_or_default();
            for v in arr {
                let subj = v.get("subject").and_then(|x| x.as_str()).unwrap_or("(Без темы)").to_string();
                let intro = v.get("intro").and_then(|x| x.as_str()).unwrap_or("").to_string();
                let text = strip_html(v.get("text").and_then(|x| x.as_str()).filter(|s| !s.is_empty()).unwrap_or(&intro));
                let code = extract_otp_code(&format!("{} {}", subj, text));
                out.push(BurnerMessage {
                    id: v.get("id").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                    from: v.get("from").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                    subject: subj, intro, text, code,
                    date: v.get("date").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                });
            }
        }
        Ok(out)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn burner_autofill_tab(app: tauri::AppHandle) -> Result<bool, String> {
    let email = app.state::<BurnerState>().current.lock().unwrap().as_ref().map(|a| a.email.clone())
        .ok_or_else(|| "Сначала создайте временный ящик".to_string())?;
    let active_lbl = app.state::<crate::AppState>().active_tab.lock().unwrap().clone()
        .ok_or_else(|| "Нет активной веб-вкладки".to_string())?;
    let wv = app.get_webview(&active_lbl).ok_or_else(|| "Вкладка не найдена".to_string())?;
    let email_json = serde_json::to_string(&email).unwrap_or_default();
    let js = format!(
        r#"(()=>{{
            const val={em};
            const inputs=[...document.querySelectorAll('input')].filter(el=>el.offsetParent!==null&&!el.disabled&&!el.readOnly);
            const target=inputs.find(el=>el.type==='email'||/mail|e-mail|почт/i.test((el.name||'')+' '+(el.id||'')+' '+(el.placeholder||'')+' '+(el.autocomplete||'')))||inputs.find(el=>el.type==='text');
            if(!target)return;
            target.focus();
            const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value')?.set;
            if(setter)setter.call(target,val);else target.value=val;
            target.dispatchEvent(new Event('input',{{bubbles:true}}));
            target.dispatchEvent(new Event('change',{{bubbles:true}}));
        }})();"#,
        em = email_json
    );
    wv.eval(&js).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
pub async fn open_burner_popup(
    app: tauri::AppHandle,
    a: Option<String>,
    c: Option<String>,
    m: Option<String>,
) -> Result<(), String> {
    let dir = std::env::var("LOCALAPPDATA")
        .map(|d| std::path::PathBuf::from(d).join("Enzli").join("builtin").join("burner"))
        .unwrap_or_else(|_| std::env::temp_dir().join("enzli_builtin_burner"));
    let _ = std::fs::create_dir_all(&dir);
    let mf = r#"{"manifest_version":3,"name":"Enzli Burner Mail","version":"1.0","action":{"default_popup":"popup.html"}}"#;
    let _ = std::fs::write(dir.join("manifest.json"), mf);
    let html_path = dir.join("popup.html");
    let _ = std::fs::write(&html_path, include_str!("burner_popup.html"));
    let query: Vec<String> = [("a", a), ("c", c), ("m", m)]
        .into_iter()
        .filter_map(|(k, v)| v.map(|v| format!("{k}={}", v.trim().replace('#', "%23"))))
        .collect();
    let page = format!("popup.html?{}", query.join("&"));
    crate::open_extension_popup(app, dir.to_string_lossy().to_string(), page, "enzli-burner".into()).await
}
