use serde::{Deserialize, Serialize};
use serde_json::json;
use std::os::windows::process::CommandExt;
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager};

const CREATE_NO_WINDOW: u32 = 0x08000000;

#[derive(Serialize, Deserialize, Clone)]
pub struct AiMessage {
    pub role: String,
    pub content: String,
}

#[derive(Deserialize)]
pub struct AiChatRequest {
    pub messages: Vec<AiMessage>,
    pub page_title: Option<String>,
    pub page_url: Option<String>,
    pub page_text: Option<String>,
    pub tabs_summary: Option<String>,
    pub provider_preset: Option<String>,
    pub api_url: String,
    pub api_key: String,
    pub model: String,
}

fn normalize_endpoint(preset: &str, raw: &str) -> String {
    let u = raw.trim().trim_end_matches('/');
    if !u.is_empty() {
        if u.ends_with("/v1") || u.ends_with("/openai") {
            return format!("{}/chat/completions", u);
        }
        return u.to_string();
    }
    match preset {
        "gigachat" => "https://sberbank.ru".into(),
        "deepseek" => "https://deepseek.com".into(),
        _ => "https://huggingface.co".into(),
    }
}

fn run_curl(args: &[String], proxy: Option<&str>) -> Result<(u16, String), String> {
    let mut cmd = Command::new("curl.exe");
    cmd.creation_flags(CREATE_NO_WINDOW)
        .arg("-sS").arg("-L").arg("-k")
        .arg("--max-time").arg("40")
        .arg("-w").arg("\n__HTTP_CODE__:%{http_code}");

    if let Some(px) = proxy {
        let p = px.trim();
        if !p.is_empty() { cmd.arg("--proxy").arg(p).arg("--noproxy").arg("127.0.0.1,localhost"); }
    }
    for a in args { cmd.arg(a); }

    let out = cmd.output().map_err(|e| format!("Ошибка запуска curl: {}", e))?;
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
        return Err(if err.is_empty() { "Сетевая ошибка при обращении к API".into() } else { err });
    }
    let full = String::from_utf8_lossy(&out.stdout).to_string();
    if let Some(idx) = full.rfind("\n__HTTP_CODE__:") {
        let body = full[..idx].to_string();
        let code = full[idx + 15..].trim().parse::<u16>().unwrap_or(0);
        return Ok((code, body));
    }
    Ok((200, full))
}

fn get_gigachat_bearer(auth_key: &str, proxy: Option<&str>) -> Result<String, String> {
    let k = auth_key.trim();
    if k.starts_with("eyJ") { return Ok(k.to_string()); }
    let nanos = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(123456789);
    let rquid = format!("{:08x}-{:04x}-4{:03x}-8{:03x}-{:012x}", (nanos & 0xffff_ffff) as u32, ((nanos >> 32) & 0xffff) as u16, ((nanos >> 48) & 0x0fff) as u16, ((nanos >> 60) & 0x0fff) as u16, (nanos & 0xffff_ffff_ffff) as u64);
    let args = vec![
        "-X".into(), "POST".into(),
        "-H".into(), "Content-Type: application/x-www-form-urlencoded".into(),
        "-H".into(), "Accept: application/json".into(),
        "-H".into(), format!("RqUID: {}", rquid),
        "-H".into(), format!("Authorization: Basic {}", k),
        "--data-raw".into(), "scope=GIGACHAT_API_PERS".into(),
        "https://sberbank.ru".into(),
    ];
    let (code, body) = run_curl(&args, proxy)?;
    if let Ok(v) = serde_json::from_str::<serde_json::Value>(&body) {
        if let Some(tok) = v.get("access_token").and_then(|x| x.as_str()) { return Ok(tok.to_string()); }
        if let Some(msg) = v.get("message").and_then(|x| x.as_str()) { return Err(format!("GigaChat OAuth ({}): {}", code, msg)); }
    }
    Err(format!("Не удалось получить токен GigaChat (HTTP {})", code))
}
fn extract_reply(code: u16, raw: &str) -> Result<String, String> {
    if let Ok(v) = serde_json::from_str::<serde_json::Value>(raw) {
        if let Some(err_msg) = v.pointer("/error/message").and_then(|x| x.as_str()) {
            return Err(format!("HTTP {}: {}", code, err_msg));
        }
        if let Some(err_str) = v.get("error").and_then(|x| x.as_str()) {
            return Err(format!("HTTP {}: {}", code, err_str));
        }
        if let Some(msg_str) = v.get("message").and_then(|x| x.as_str()) {
            if code >= 400 { return Err(format!("HTTP {}: {}", code, msg_str)); }
        }
        if let Some(content) = v.pointer("/choices/0/message/content").and_then(|x| x.as_str()) {
            return Ok(content.trim().to_string());
        }
    }
    let trimmed = raw.trim();
    if code >= 400 {
        let short: String = trimmed.chars().take(180).collect();
        return Err(if short.is_empty() { format!("API вернул HTTP {}", code) } else { format!("HTTP {}: {}", code, short) });
    }
    if trimmed.is_empty() { return Err(format!("Пустой ответ от API (HTTP {})", code)); }
    if trimmed.starts_with("<!DOCTYPE") || trimmed.starts_with("<html") {
        return Err("API вернул HTML вместо JSON (проверьте Endpoint URL)".into());
    }
    Ok(trimmed.to_string())
}

#[tauri::command]
pub async fn ai_chat(app: AppHandle, req: AiChatRequest) -> Result<String, String> {
    let key = req.api_key.trim().to_string();
    if key.is_empty() {
        return Err("API-ключ не указан. Подключите нейросеть в настройках помощника.".into());
    }

    let proxy = {
        let st = app.state::<crate::AppState>();
        let c = st.cfg.lock().unwrap();
        if c.proxy.trim().is_empty() { None } else { Some(c.proxy.clone()) }
    };

    tauri::async_runtime::spawn_blocking(move || {
        let preset = req.provider_preset.as_deref().unwrap_or("hf");
        let endpoint = normalize_endpoint(preset, &req.api_url);
        let model = if req.model.trim().is_empty() {
            match preset {
                "gigachat" => "GigaChat".to_string(),
                "deepseek" => "deepseek-chat".to_string(),
                _ => "Qwen/Qwen2.5-7B-Instruct".to_string(),
            }
        } else {
            req.model.trim().to_string()
        };

        let bearer = if preset == "gigachat" || endpoint.contains("sberbank.ru") {
            get_gigachat_bearer(&key, proxy.as_deref())?
        } else {
            key
        };

        let mut sys = String::from(
            "Ты ИИ-помощник браузера Enzli. Отвечай кратко по-русски. Для управления браузером вставляй в ответ команды (без кликов):\n\
            [[OPEN:https://url]] — открыть сайт\n\
            [[SEARCH:запрос]] — поиск в интернете\n\
            [[NAV:back|forward|reload|newtab|close]] — управление вкладкой\n\
            [[INTERNAL:settings|history|downloads|bookmarks|extensions]] — разделы браузера\n\
            [[BOOKMARK]] — добавить текущую страницу в закладки\n\
            [[FIND:текст]] — найти текст на странице\n\
            [[GROUP:Имя|#7c3aed|id1,id2]] — сгруппировать вкладки в папку"
        );

        if let Some(tabs_info) = req.tabs_summary.as_deref() {
            if !tabs_info.trim().is_empty() {
                sys.push_str(&format!("\nВкладки: {}", tabs_info.trim()));
            }
        }
        if let Some(url) = req.page_url.as_deref() {
            if !url.trim().is_empty() && !url.starts_with("enzli://") {
                sys.push_str(&format!("\nТекущая: {} ({})", req.page_title.as_deref().unwrap_or(""), url));
                if let Some(txt) = req.page_text.as_deref() {
                    let clean: String = txt.trim().chars().take(7500).collect();
                    if !clean.is_empty() { sys.push_str(&format!("\nТекст:\n{}", clean)); }
                }
            }
        }

        let mut msgs = vec![json!({ "role": "system", "content": sys })];
        for m in req.messages.iter().rev().take(8).rev() {
            msgs.push(json!({ "role": m.role, "content": m.content }));
        }

        let payload = json!({
            "model": model,
            "messages": msgs,
            "temperature": 0.5,
            "stream": false,
        }).to_string();

        let tmp_dir = std::env::temp_dir();
        let req_path = tmp_dir.join(format!("enzli_ai_req_{}.json", std::process::id()));
        let _ = std::fs::write(&req_path, payload.as_bytes());

        let args = vec![
            "-X".into(), "POST".into(),
            "-H".into(), "Content-Type: application/json".into(),
            "-H".into(), "Accept: application/json".into(),
            "-H".into(), format!("Authorization: Bearer {}", bearer),
            "--data-binary".into(), format!("@{}", req_path.to_string_lossy()),
            endpoint,
        ];

        let res = run_curl(&args, proxy.as_deref());
        let _ = std::fs::remove_file(&req_path);
        let (code, raw) = res?;
        extract_reply(code, &raw)
    })
    .await
    .map_err(|e| format!("Ошибка потока ИИ: {}", e))?
}

#[tauri::command]
pub fn ai_extract_tab_text(app: AppHandle, label: String) -> Result<(), String> {
    let Some(wv) = app.get_webview(&label) else {
        let _ = app.emit("ai-page-context", serde_json::json!({ "text": "" }));
        return Ok(());
    };
    let js = r#"
      (() => {
        try {
          const sel = (window.getSelection ? String(window.getSelection()) : '').trim();
          const bodyTxt = (document.body && document.body.innerText ? document.body.innerText : '')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 7200);
          const combined = sel ? ('Выделено:\n' + sel + '\n\nСтраница:\n' + bodyTxt) : bodyTxt;
          if (window.__TAURI_INTERNALS__ && window.__TAURI_INTERNALS__.invoke) {
            window.__TAURI_INTERNALS__.invoke('ai_report_context', { text: combined }).catch(() => {});
          }
        } catch {}
      })();
    "#;
    let _ = wv.eval(js);
    Ok(())
}

#[tauri::command]
pub fn ai_report_context(app: AppHandle, text: String) {
    let _ = app.emit("ai-page-context", serde_json::json!({ "text": text }));
}