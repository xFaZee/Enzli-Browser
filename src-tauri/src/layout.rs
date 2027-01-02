use crate::{ensure_tab_wv, raise_webview_top, AppState};
use std::collections::{HashMap, HashSet};
use std::sync::Mutex;
use tauri::{Emitter, LogicalPosition, LogicalSize, Manager};

const GAP: f64 = 24.0;

#[derive(Default, Clone)]
pub struct WinLayout {
    pub left: Option<String>,
    pub right: Option<String>,
    pub ratio: f64,
    pub seq: u64,
}

#[derive(Default)]
pub struct LayoutState {
    pub windows: Mutex<HashMap<String, WinLayout>>,
    pub tab_owner: Mutex<HashMap<String, String>>,
    pub create: Mutex<()>,
    pub pop: Mutex<HashMap<String, Anchor>>,
    pub applied: Mutex<HashMap<String, (bool, i32, i32, i32, i32)>>,
}

#[derive(Clone, Copy)]
pub struct Anchor { pub x: f64, pub y: f64, pub w: f64, pub h: f64, pub right: bool }

pub fn ui_label_for(win_id: &str) -> String {
    if win_id == "main" { "ui".into() } else { format!("ui-{win_id}") }
}

fn place(app: &tauri::AppHandle, label: &str, a: Anchor) {
    let (Some(win), Some(wv)) = (app.get_window("main"), app.get_webview(label)) else { return };
    let z = crate::view::zoom(app);
    let sf = win.scale_factor().unwrap_or(1.0);
    let isz = win.inner_size().unwrap_or_default();
    let (ww, wh) = (f64::from(isz.width) / sf, f64::from(isz.height) / sf);
    let w = (a.w * z).min(ww - 16.0);
    let h = (a.h * z).min(wh - a.y * z - 8.0).max(40.0);
    let x = if a.right { ww - a.x * z } else { a.x * z };
    let _ = wv.set_zoom(z);
    let _ = wv.set_position(LogicalPosition::new(x.min(ww - w - 8.0).max(8.0), a.y * z));
    let _ = wv.set_size(LogicalSize::new(w, h));
}

#[derive(serde::Deserialize)]
pub struct Pane { pub label: String, pub url: String }

pub fn apply_win(app: &tauri::AppHandle, win_id: &str) {
    let st = app.state::<AppState>();
    let Some(win) = app.get_window(win_id) else { return };
    let (left, right, ratio) = {
        let l = app.state::<LayoutState>();
        let map = l.windows.lock().unwrap();
        let c = map.get(win_id).cloned().unwrap_or_default();
        (c.left, c.right, if c.ratio == 0.0 { 0.5 } else { c.ratio })
    };
    let (fs, fs_tab) = if win_id == "main" { crate::view::full(app) } else { (false, None) };
    let z = crate::view::zoom(app);
    let (cfg_top, cfg_side, cfg_side_right, cfg_ai) = {
        let c = st.cfg.lock().unwrap();
        (c.top_height, c.side_width, c.side_right, c.ai_width)
    };
    let top = if fs { 0.0 } else { cfg_top * z };
    let side_w = if fs || win_id != "main" { 0.0 } else { cfg_side.max(0.0) * z };
    let ai_w = if fs || win_id != "main" { 0.0 } else { cfg_ai.max(0.0) * z };
    let hidden = if win_id == "main" { *st.hidden.lock().unwrap() } else { false };
    let sf = win.scale_factor().unwrap_or(1.0);
    let isz = win.inner_size().unwrap_or_default();
    let total_w = f64::from(isz.width) / sf;
    let total_h = f64::from(isz.height) / sf;
    let base_x = if cfg_side_right { 0.0 } else { side_w };
    let w = (total_w - side_w - ai_w).max(120.0);
    let y = top;
    let h = (total_h - top).max(0.0);

    let split = right.as_ref().is_some_and(|r| !r.is_empty()) && fs_tab.is_none();
    let ui_h = total_h;

    let ui_lbl = ui_label_for(win_id);
    if let Some(ui) = app.get_webview(&ui_lbl) {
        let _ = ui.set_position(LogicalPosition::new(0.0, 0.0));
        let _ = ui.set_size(LogicalSize::new(total_w, ui_h));
        let _ = ui.show();
    }

    let gap = GAP * z;
    let lw = if split { w * ratio.clamp(0.25, 0.75) - gap / 2.0 } else { w };
    let inset = if split && !fs { 3.0 * z } else { 0.0 };

    let layout_st = app.state::<LayoutState>();
    let owners = layout_st.tab_owner.lock().unwrap().clone();
    let mut applied_map = layout_st.applied.lock().unwrap();
    let mut alive = HashSet::new();

    for (label, wv) in app.webviews() {
        if !label.starts_with("tab-") { continue; }
        alive.insert(label.clone());
        let owner = owners.get(&label).map(|s| s.as_str()).unwrap_or("main");
        if owner != win_id { continue; }

        let rect = if hidden { None }
            else if let Some(t) = &fs_tab { (t == &label).then_some((0.0, total_w)) }
            else if left.as_deref() == Some(label.as_str()) { Some((base_x, lw)) }
            else if right.as_deref() == Some(label.as_str()) { Some((base_x + lw + gap, w - lw - gap)) }
            else { None };

        let sig = if let Some((x, pw)) = rect {
            (true, (x * 10.0) as i32, ((y + inset) * 10.0) as i32, (pw * 10.0) as i32, ((h - inset) * 10.0) as i32)
        } else {
            (false, 0, 0, 0, 0)
        };
        if applied_map.get(&label) == Some(&sig) { continue; }
        applied_map.insert(label.clone(), sig);

        if let Some((x, pw)) = rect {
            crate::native_resume_webview(&wv);
            let _ = wv.set_position(LogicalPosition::new(x, y + inset));
            let _ = wv.set_size(LogicalSize::new(pw, h - inset));
            let _ = wv.show();
        } else {
            let _ = wv.hide();
        }
    }
    applied_map.retain(|k, _| alive.contains(k));
    drop(applied_map);

    if win_id == "main" {
        let open: Vec<_> = layout_st.pop.lock().unwrap().clone().into_iter().collect();
        for (label, a) in open { place(app, &label, a); }
        for label in ["find-bar", "header-popup"] {
            if let Some(wv) = app.get_webview(label) { raise_webview_top(&wv); }
        }
    }
}

pub fn apply(app: &tauri::AppHandle) {
    let win_ids: Vec<String> = app.windows().keys().cloned().collect();
    for wid in win_ids { apply_win(app, &wid); }
}

#[tauri::command]
pub async fn set_layout(app: tauri::AppHandle, win_id: Option<String>, left: Option<Pane>, right: Option<Pane>, ratio: f64, seq: u64) {
    let wid = win_id.unwrap_or_else(|| "main".into());
    let l = app.state::<LayoutState>();
    let st = app.state::<AppState>();
    let web = |p: &Option<Pane>| p.as_ref().filter(|p| p.url.starts_with("http://") || p.url.starts_with("https://")).map(|p| p.label.clone());
    {
        let mut map = l.windows.lock().unwrap();
        let prev_seq = map.get(&wid).map(|c| c.seq).unwrap_or(0);
        if seq != 0 && seq < prev_seq { return; }
        let empty_right = right.as_ref().map(|_| String::new());
        let c = WinLayout { left: web(&left), right: web(&right).or(empty_right), ratio, seq };
        if wid == "main" {
            *st.active_tab.lock().unwrap() = c.left.clone();
            *st.split_tab.lock().unwrap() = c.right.clone();
        }
        map.insert(wid.clone(), c);
    }
    {
        let _guard = l.create.lock().unwrap();
        for p in [&left, &right].into_iter().flatten() {
            if !(p.url.starts_with("http://") || p.url.starts_with("https://")) {
                st.tab_target_url.lock().unwrap().remove(&p.label);
            }
            if web(&left).as_ref() == Some(&p.label) || web(&right).as_ref() == Some(&p.label) {
                l.tab_owner.lock().unwrap().insert(p.label.clone(), wid.clone());
                st.tab_last_used.lock().unwrap().insert(p.label.clone(), std::time::Instant::now());
                ensure_tab_wv(&app, &st, &wid, &p.label, &p.url);
                if let Some(wv) = app.get_webview(&p.label) { crate::native_resume_webview(&wv); }
            }
        }
    }
    if wid == "main" { crate::view::retain(&app, &[web(&left), web(&right)]); }
    apply_win(&app, &wid);
}

#[tauri::command]
pub async fn navigate_tab_webview(app: tauri::AppHandle, label: String, mut url: String) {
    if app.state::<AppState>().cfg.lock().unwrap().https_only {
        if let Some(rest) = url.strip_prefix("http://") { url = format!("https://{rest}"); }
    }
    let Ok(u) = url::Url::parse(&url) else { return; };
    app.state::<AppState>().tab_target_url.lock().unwrap().insert(label.clone(), url.clone());
    for _ in 0..15 {
        if let Some(wv) = app.get_webview(&label) {
            let _ = wv.navigate(u);
            return;
        }
        let _ = tauri::async_runtime::spawn_blocking(|| std::thread::sleep(std::time::Duration::from_millis(25))).await;
    }
}

#[tauri::command]
pub async fn split_drag(app: tauri::AppHandle, win_id: Option<String>) {
    let wid = win_id.unwrap_or_else(|| "main".into());
    let _ = tauri::async_runtime::spawn_blocking(move || {
        use windows::Win32::Foundation::POINT;
        use windows::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_LBUTTON, VK_RBUTTON};
        use windows::Win32::UI::WindowsAndMessaging::{GetCursorPos, GetSystemMetrics, SM_SWAPBUTTON};
        let Some(win) = app.get_window(&wid) else { return };
        let key = if unsafe { GetSystemMetrics(SM_SWAPBUTTON) } != 0 { VK_RBUTTON } else { VK_LBUTTON };
        while unsafe { GetAsyncKeyState(key.0 as i32) } < 0 {
            let mut p = POINT::default();
            if unsafe { GetCursorPos(&mut p) }.is_err() { break; }
            let (Ok(pos), Ok(size)) = (win.inner_position(), win.inner_size()) else { break };
            let ratio = (f64::from(p.x - pos.x) / f64::from(size.width.max(1))).clamp(0.25, 0.75);
            let changed = {
                let l = app.state::<LayoutState>();
                let mut map = l.windows.lock().unwrap();
                let c = map.entry(wid.clone()).or_default();
                let changed = (c.ratio - ratio).abs() > 0.001;
                c.ratio = ratio;
                changed
            };
            if changed {
                apply_win(&app, &wid);
                let _ = app.emit("split-ratio", serde_json::json!({ "win": wid, "ratio": ratio }));
            }
            std::thread::sleep(std::time::Duration::from_millis(12));
        }
    }).await;
}

#[tauri::command]
pub async fn overlay(app: tauri::AppHandle, label: String, show: bool, activate: bool, x: f64, y: f64, w: f64, h: f64, data: serde_json::Value) {
    let Some(wv) = app.get_webview(&label) else { return };
    if !show {
        app.state::<LayoutState>().pop.lock().unwrap().remove(&label);
        let _ = wv.hide();
        return;
    }
    let Some(win) = app.get_window("main") else { return };
    let sf = win.scale_factor().unwrap_or(1.0);
    let isz = win.inner_size().unwrap_or_default();
    let cw = (f64::from(isz.width) / sf) / crate::view::zoom(&app);
    let right = x + w / 2.0 > cw / 2.0;
    let a = Anchor { x: if right { cw - x } else { x }, y, w, h, right };
    app.state::<LayoutState>().pop.lock().unwrap().insert(label.clone(), a);
    place(&app, &label, a);
    if activate {
        let _ = wv.show();
        let _ = wv.set_focus();
    }
    let _ = wv.with_webview(|p| unsafe {
        use windows::Win32::Foundation::HWND;
        use windows::Win32::UI::WindowsAndMessaging::{SetWindowPos, HWND_TOP, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW};
        let c = p.controller();
        let _ = c.SetIsVisible(true);
        let mut hwnd = HWND::default();
        if c.ParentWindow(&mut hwnd).is_ok() {
            let _ = SetWindowPos(hwnd, Some(HWND_TOP), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW);
        }
    });
    let _ = app.emit_to(label.as_str(), &format!("overlay-{label}"), data);
}
