use std::sync::atomic::{AtomicBool, Ordering::SeqCst};
use std::time::Duration;

pub type Hwnd = isize;

#[repr(C)]
#[derive(Clone, Copy, Default, PartialEq)]
struct Point { x: i32, y: i32 }

#[repr(C)]
#[derive(Clone, Copy, Default)]
struct Rect { left: i32, top: i32, right: i32, bottom: i32 }

#[link(name = "user32")]
extern "system" {
    fn GetCursorPos(p: *mut Point) -> i32;
    fn GetAsyncKeyState(key: i32) -> i16;
    fn GetSystemMetrics(index: i32) -> i32;
    fn SetWindowPos(h: Hwnd, after: Hwnd, x: i32, y: i32, cx: i32, cy: i32, flags: u32) -> i32;
    fn GetWindowRect(h: Hwnd, r: *mut Rect) -> i32;
    fn ClientToScreen(h: Hwnd, p: *mut Point) -> i32;
    fn ScreenToClient(h: Hwnd, p: *mut Point) -> i32;
    fn GetTopWindow(h: Hwnd) -> Hwnd;
    fn GetWindow(h: Hwnd, cmd: u32) -> Hwnd;
    fn IsWindowVisible(h: Hwnd) -> i32;
    fn IsIconic(h: Hwnd) -> i32;
    fn GetWindowLongW(h: Hwnd, index: i32) -> i32;
    fn SetPropW(h: Hwnd, name: *const u16, data: isize) -> i32;
    fn GetPropW(h: Hwnd, name: *const u16) -> isize;
    fn GetDpiForWindow(h: Hwnd) -> u32;
    fn GetWindowThreadProcessId(h: Hwnd, pid: *mut u32) -> u32;
    fn AllowSetForegroundWindow(pid: u32) -> i32;
}

#[link(name = "dwmapi")]
extern "system" {
    fn DwmSetWindowAttribute(h: Hwnd, attr: u32, value: *const i32, size: u32) -> i32;
    fn DwmGetWindowAttribute(h: Hwnd, attr: u32, value: *mut i32, size: u32) -> i32;
}

static ACTIVE: AtomicBool = AtomicBool::new(false);

fn prop_name() -> Vec<u16> {
    "EnzliPort\0".encode_utf16().collect()
}

pub fn register(hwnd: Hwnd, port: u16) {
    let name = prop_name();
    unsafe { SetPropW(hwnd, name.as_ptr(), port as isize); }
}

pub fn allow_foreground(pid: u32) {
    unsafe { AllowSetForegroundWindow(pid); }
}

fn top_windows() -> impl Iterator<Item = Hwnd> {
    let first = unsafe { GetTopWindow(0) };
    std::iter::successors(Some(first).filter(|h| *h != 0), |&h| {
        Some(unsafe { GetWindow(h, 2) }).filter(|n| *n != 0)
    })
    .take(4096)
}

fn window_pid(h: Hwnd) -> u32 {
    let mut pid = 0;
    unsafe { GetWindowThreadProcessId(h, &mut pid); }
    pid
}

pub fn other_instance_exists() -> bool {
    let name = prop_name();
    let me = std::process::id();
    top_windows().any(|h| unsafe { GetPropW(h, name.as_ptr()) } != 0 && window_pid(h) != me)
}

fn cursor() -> Point {
    let mut p = Point::default();
    unsafe { GetCursorPos(&mut p); }
    p
}

fn button_down() -> bool {
    unsafe {
        let key = if GetSystemMetrics(23) != 0 { 2 } else { 1 };
        GetAsyncKeyState(key) < 0
    }
}

fn set_cloak(h: Hwnd, on: bool) {
    let v = i32::from(on);
    unsafe { DwmSetWindowAttribute(h, 13, &v, 4); }
}

fn target_at(p: Point, skip: Hwnd) -> Option<(Hwnd, u16)> {
    let name = prop_name();
    for h in top_windows() {
        if h == skip {
            continue;
        }
        unsafe {
            let mut cloaked = 0;
            DwmGetWindowAttribute(h, 14, &mut cloaked, 4);
            if IsWindowVisible(h) == 0 || IsIconic(h) != 0 || cloaked != 0 || GetWindowLongW(h, -20) & 0x20 != 0 {
                continue;
            }
            let mut r = Rect::default();
            if GetWindowRect(h, &mut r) == 0 || p.x < r.left || p.x >= r.right || p.y < r.top || p.y >= r.bottom {
                continue;
            }
            let port = GetPropW(h, name.as_ptr());
            let strip = (64 * GetDpiForWindow(h) / 96) as i32;
            return (port != 0 && p.y < r.top + strip).then_some((h, port as u16));
        }
    }
    None
}

pub fn place_under_cursor(h: Hwnd, grab: (i32, i32)) {
    let p = cursor();
    let mut r = Rect::default();
    let mut origin = Point::default();
    unsafe {
        GetWindowRect(h, &mut r);
        ClientToScreen(h, &mut origin);
        let x = p.x - grab.0 - (origin.x - r.left);
        let y = p.y - grab.1 - (origin.y - r.top);
        SetWindowPos(h, -1, x, y, 0, 0, 0x0001 | 0x0010 | 0x4000);
    }
}

fn send(port: u16, msg: &serde_json::Value) -> bool {
    std::net::UdpSocket::bind("127.0.0.1:0")
        .and_then(|s| s.send_to(msg.to_string().as_bytes(), ("127.0.0.1", port)))
        .is_ok()
}

fn client_x(h: Hwnd, p: Point) -> i32 {
    let mut c = p;
    unsafe { ScreenToClient(h, &mut c); }
    c.x
}

/// follow: смещение захвата для окна без системного цикла перемещения; tab: (url, title), если окно можно влить.
pub fn start(app: tauri::AppHandle, hwnd: Hwnd, follow: Option<(i32, i32)>, tab: Option<(String, String)>) {
    if ACTIVE.swap(true, SeqCst) {
        return;
    }
    let origin = cursor();
    std::thread::spawn(move || {
        let mut moved = follow.is_some();
        let mut hover: Option<(Hwnd, u16)> = None;
        let mut last = origin;
        loop {
            let down = button_down();
            let p = cursor();
            moved |= (p.x - origin.x).abs() + (p.y - origin.y).abs() > 8;
            if let Some(grab) = follow {
                if p != last {
                    place_under_cursor(hwnd, grab);
                }
            }
            let target = if moved && tab.is_some() { target_at(p, hwnd) } else { None };
            let changed = target != hover;
            if changed {
                if let Some((_, port)) = hover {
                    send(port, &serde_json::json!({ "t": "leave" }));
                }
                set_cloak(hwnd, target.is_some());
            }
            if let Some((h, port)) = target {
                if down && (changed || p != last) {
                    send(port, &serde_json::json!({ "t": "hover", "x": client_x(h, p) }));
                }
            }
            hover = target;
            last = p;
            if !down {
                break;
            }
            std::thread::sleep(Duration::from_millis(8));
        }
        if follow.is_some() {
            unsafe { SetWindowPos(hwnd, -2, 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010 | 0x4000); }
        }
        if let (Some((h, port)), Some((url, title))) = (hover, tab) {
            allow_foreground(window_pid(h));
            let msg = serde_json::json!({ "t": "drop", "url": url, "title": title, "x": client_x(h, last) });
            if send(port, &msg) {
                app.exit(0);
            } else {
                set_cloak(hwnd, false);
            }
        }
        ACTIVE.store(false, SeqCst);
    });
}
