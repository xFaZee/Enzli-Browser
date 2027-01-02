use std::sync::Mutex;
use tauri::{Emitter, Manager};

#[derive(Default)]
pub struct View(Mutex<S>);
#[derive(Default)]
struct S { f11: bool, tab: Option<String>, saved: Option<(isize, Rect)>, target: Option<Rect>, zoom: f64 }
type Rect = (i32, i32, i32, i32);

pub fn zoom(app: &tauri::AppHandle) -> f64 {
    let z = app.state::<View>().0.lock().unwrap().zoom;
    if z == 0.0 { 1.0 } else { z }
}

pub fn full(app: &tauri::AppHandle) -> (bool, Option<String>) {
    let v = app.state::<View>();
    let s = v.0.lock().unwrap();
    (s.f11 || s.tab.is_some(), s.tab.clone())
}

fn hwnd(win: &tauri::Window) -> Option<windows::Win32::Foundation::HWND> {
    win.hwnd().ok().map(|h| windows::Win32::Foundation::HWND(h.0 as _))
}

fn move_window(win: &tauri::Window, r: Rect) {
    use windows::Win32::UI::WindowsAndMessaging::{SetWindowPos, HWND_TOP, SWP_FRAMECHANGED};
    let Some(h) = hwnd(win) else { return };
    unsafe { let _ = SetWindowPos(h, Some(HWND_TOP), r.0, r.1, r.2, r.3, SWP_FRAMECHANGED); }
}

fn cover(win: &tauri::Window, m: Rect) {
    move_window(win, m);
    if let (Ok(p), Ok(s)) = (win.inner_position(), win.inner_size()) {
        let (l, t) = (p.x - m.0, p.y - m.1);
        let (r, b) = (m.2 - l - s.width as i32, m.3 - t - s.height as i32);
        if (l, t, r, b) != (0, 0, 0, 0) { move_window(win, (m.0 - l, m.1 - t, m.2 + l + r, m.3 + t + b)); }
    }
}

fn fullscreen(app: &tauri::AppHandle, change: impl FnOnce(&mut S)) {
    use windows::Win32::UI::WindowsAndMessaging::{GetWindowLongPtrW, SetWindowLongPtrW, GWL_STYLE, WS_MAXIMIZE, WS_THICKFRAME};
    let Some(win) = app.get_window("main") else { return };
    let Some(h) = hwnd(&win) else { return };
    let (was, now) = {
        let v = app.state::<View>();
        let mut s = v.0.lock().unwrap();
        let was = s.f11 || s.tab.is_some();
        change(&mut s);
        (was, s.f11 || s.tab.is_some())
    };
    if !was && now {
        let monitor = win.current_monitor().ok().flatten().map(|m| (m.position().x, m.position().y, m.size().width as i32, m.size().height as i32));
        let rect = win.outer_position().ok().zip(win.outer_size().ok()).map(|(p, s)| (p.x, p.y, s.width as i32, s.height as i32));
        if let (Some(m), Some(r)) = (monitor, rect) {
            let style = unsafe { GetWindowLongPtrW(h, GWL_STYLE) };
            {
                let v = app.state::<View>();
                let mut s = v.0.lock().unwrap();
                s.saved = Some((style, r));
                s.target = Some(m);
            }
            unsafe { SetWindowLongPtrW(h, GWL_STYLE, style & !((WS_MAXIMIZE.0 | WS_THICKFRAME.0) as isize)); }
            cover(&win, m);
        }
    } else if was && !now {
        let saved = {
            let v = app.state::<View>();
            let mut s = v.0.lock().unwrap();
            s.target = None;
            s.saved.take()
        };
        if let Some((style, r)) = saved {
            use windows::Win32::Graphics::Gdi::{GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST};
            use windows::Win32::UI::WindowsAndMessaging::{ShowWindow, SW_MAXIMIZE, SW_RESTORE};
            let was_max = (style & (WS_MAXIMIZE.0 as isize)) != 0;
            unsafe { SetWindowLongPtrW(h, GWL_STYLE, style & !(WS_MAXIMIZE.0 as isize)); }
            if was_max {
                let mut mi = MONITORINFO { cbSize: std::mem::size_of::<MONITORINFO>() as u32, ..Default::default() };
                let mon = unsafe { MonitorFromWindow(h, MONITOR_DEFAULTTONEAREST) };
                if unsafe { GetMonitorInfoW(mon, &mut mi) }.as_bool() {
                    let wr = (
                        mi.rcWork.left,
                        mi.rcWork.top,
                        mi.rcWork.right - mi.rcWork.left,
                        mi.rcWork.bottom - mi.rcWork.top,
                    );
                    unsafe { let _ = ShowWindow(h, SW_MAXIMIZE); }
                    cover(&win, wr);
                } else {
                    unsafe { let _ = ShowWindow(h, SW_MAXIMIZE); }
                    move_window(&win, r);
                }
            } else {
                unsafe { let _ = ShowWindow(h, SW_RESTORE); }
                move_window(&win, r);
            }
        }
    }
    let _ = app.emit("fullscreen", now);
    crate::layout::apply(app);
    if was != now { settle(app); }
}

fn settle(app: &tauri::AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        for ms in [100, 400] {
            std::thread::sleep(std::time::Duration::from_millis(ms));
            let a = app.clone();
            let _ = app.run_on_main_thread(move || {
                let target = a.state::<View>().0.lock().unwrap().target;
                if let (Some(win), Some(t)) = (a.get_window("main"), target) { cover(&win, t); }
                crate::layout::apply(&a);
            });
        }
    });
}

pub fn retain(app: &tauri::AppHandle, visible: &[Option<String>]) {
    if let Some(t) = full(app).1 {
        if !visible.iter().flatten().any(|l| *l == t) { later(app, |a| fullscreen(&a, |s| s.tab = None)); }
    }
}

#[tauri::command]
pub fn set_ui_zoom(app: tauri::AppHandle, zoom: f64) {
    let z = (zoom.clamp(0.8, 1.5) * 20.0).round() / 20.0;
    app.state::<View>().0.lock().unwrap().zoom = z;
    for l in ["ui", "header-popup", "find-bar"] {
        if let Some(wv) = app.get_webview(l) { let _ = wv.set_zoom(z); }
    }
    crate::layout::apply(&app);
    let _ = app.emit("ui-zoom", z);
}

fn later(app: &tauri::AppHandle, f: impl FnOnce(tauri::AppHandle) + Send + 'static) {
    let a = app.clone();
    tauri::async_runtime::spawn(async move {
        let b = a.clone();
        let _ = a.run_on_main_thread(move || f(b));
    });
}

pub fn hook(app: &tauri::AppHandle, wv: &tauri::Webview) {
    let (app, label) = (app.clone(), wv.label().to_string());
    let _ = wv.with_webview(move |p| unsafe {
        use webview2_com::{AcceleratorKeyPressedEventHandler, ContainsFullScreenElementChangedEventHandler};
        use webview2_com::Microsoft::Web::WebView2::Win32::*;
        let c = p.controller();
        let mut tok = 0i64;

        let a = app.clone();
        let keys = AcceleratorKeyPressedEventHandler::create(Box::new(move |_, args| {
            let Some(args) = args else { return Ok(()) };
            let (mut kind, mut vk) = (COREWEBVIEW2_KEY_EVENT_KIND::default(), 0u32);
            args.KeyEventKind(&mut kind)?;
            args.VirtualKey(&mut vk)?;
            if kind != COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN { return Ok(()); }
            if vk == 0x1B && full(&a).0 {
                later(&a, |a| fullscreen(&a, |s| s.f11 = false));
            }
            if vk == 0x46 {
                use windows::Win32::UI::Input::KeyboardAndMouse::{GetKeyState, VK_CONTROL, VK_MENU};
                if (GetKeyState(VK_CONTROL.0 as i32) as i16) < 0 && (GetKeyState(VK_MENU.0 as i32) as i16) >= 0 {
                    let _ = a.emit("app-hotkey", "find");
                    return args.SetHandled(true);
                }
            }
            if vk != 0x7A { return Ok(()); }
            later(&a, |a| fullscreen(&a, |s| s.f11 = !s.f11));
            args.SetHandled(true)
        }));
        let _ = c.add_AcceleratorKeyPressed(&keys, &mut tok);

        let Ok(core) = c.CoreWebView2() else { return };

        if label.starts_with("tab-") {
            if let Ok(settings) = core.Settings() { let _ = settings.SetIsZoomControlEnabled(true); }
        }

        let fs = ContainsFullScreenElementChangedEventHandler::create(Box::new(move |s, _| {
            let Some(s) = s else { return Ok(()) };
            let mut on = Default::default();
            s.ContainsFullScreenElement(&mut on)?;
            let (on, l) = (on.as_bool(), label.clone());
            later(&app, move |a| {
                fullscreen(&a, |st| {
                    if on {
                        st.tab = Some(l);
                    } else if st.tab.as_deref() == Some(l.as_str()) {
                        st.tab = None;
                        st.f11 = false;
                    }
                });
                crate::layout::apply(&a);
            });
            Ok(())
        }));
        let _ = core.add_ContainsFullScreenElementChanged(&fs, &mut tok);
    });
}
