use tauri::{Emitter, Manager};
use serde::Serialize;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Clone, Serialize)]
pub struct GhostProfile {
    pub enabled: bool,
    pub persona: String,
    pub seed: u32,
    pub webgl_vendor: String,
    pub webgl_renderer: String,
    pub platform: String,
    pub cores: u8,
    pub memory: u8,
    pub screen: String,
    pub user_agent: String,
    pub geo_preset: String,
    pub geo_label: String,
}

pub struct GhostState {
    pub profile: Mutex<GhostProfile>,
}

const GPUS: &[(&str, &str, &str, &str, &str)] = &[
    ("Google Inc. (NVIDIA)", "ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Direct3D11 vs_5_0 ps_5_0, D3D11)", "Win32", "1920x1080", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36"),
    ("Google Inc. (NVIDIA)", "ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Ti Direct3D11 vs_5_0 ps_5_0, D3D11)", "Win32", "2560x1440", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/133.0.0.0 Safari/537.36"),
    ("Google Inc. (AMD)", "ANGLE (AMD, AMD Radeon RX 7800 XT Direct3D11 vs_5_0 ps_5_0, D3D11)", "Win32", "2560x1440", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36"),
    ("Google Inc. (Intel)", "ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)", "Win32", "1366x768", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36"),
    ("Apple Inc.", "Apple M3 Pro", "MacIntel", "2560x1600", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36"),
];


fn geo_info(preset: &str) -> (&'static str, &'static str, i32, f64, f64, &'static str, &'static str) {
    match preset.trim().to_ascii_lowercase().as_str() {
        "fi" => ("fi", "Хельсинки, Финляндия (UTC+2)", -120, 60.1699, 24.9384, "GMT+0200", "Eastern European Standard Time"),
        "se" => ("se", "Стокгольм, Швеция (UTC+1)", -60, 59.3293, 18.0686, "GMT+0100", "Central European Standard Time"),
        "ee" => ("ee", "Таллин, Эстония (UTC+2)", -120, 59.4370, 24.7536, "GMT+0200", "Eastern European Standard Time"),
        "lv" => ("lv", "Рига, Латвия (UTC+2)", -120, 56.9496, 24.1052, "GMT+0200", "Eastern European Standard Time"),
        "us" => ("us", "Нью-Йорк, США (UTC-5)", 300, 40.7128, -74.0060, "GMT-0500", "Eastern Standard Time"),
        "gb" | "uk" => ("gb", "Лондон, Великобритания (UTC+0)", 0, 51.5074, -0.1278, "GMT+0000", "Greenwich Mean Time"),
        "fr" => ("fr", "Париж, Франция (UTC+1)", -60, 48.8566, 2.3522, "GMT+0100", "Central European Standard Time"),
        "ch" => ("ch", "Цюрих, Швейцария (UTC+1)", -60, 47.3769, 8.5417, "GMT+0100", "Central European Standard Time"),
        "tr" => ("tr", "Стамбул, Турция (UTC+3)", -180, 41.0082, 28.9784, "GMT+0300", "Turkey Standard Time"),
        "jp" => ("jp", "Токио, Япония (UTC+9)", -540, 35.6762, 139.6503, "GMT+0900", "Tokyo Standard Time"),
        "sg" => ("sg", "Сингапур (UTC+8)", -480, 1.3521, 103.8198, "GMT+0800", "Singapore Standard Time"),
        "kz" => ("kz", "Алматы, Казахстан (UTC+5)", -300, 43.2220, 76.8512, "GMT+0500", "Almaty Standard Time"),
        "am" => ("am", "Ереван, Армения (UTC+4)", -240, 40.1792, 44.4991, "GMT+0400", "Armenia Standard Time"),
        "kg" => ("kg", "Бишкек, Кыргызстан (UTC+6)", -360, 42.8746, 74.5698, "GMT+0600", "Kyrgyzstan Time"),
        "de" => ("de", "Франкфурт, Германия (UTC+1)", -60, 50.1109, 8.6821, "GMT+0100", "Central European Standard Time"),
        "nl" => ("nl", "Амстердам, Нидерланды (UTC+1)", -60, 52.3676, 4.9041, "GMT+0100", "Central European Standard Time"),
        "pl" => ("pl", "Варшава, Польша (UTC+1)", -60, 52.2297, 21.0122, "GMT+0100", "Central European Standard Time"),
        _ => ("auto", "Системная геопозиция", 9999, 0.0, 0.0, "", ""),
    }
}

fn geo_tz_iana(preset: &str) -> &'static str {
    match preset.trim().to_ascii_lowercase().as_str() {
        "fi" => "Europe/Helsinki",
        "se" => "Europe/Stockholm",
        "ee" => "Europe/Tallinn",
        "lv" => "Europe/Riga",
        "us" => "America/New_York",
        "gb" | "uk" => "Europe/London",
        "fr" => "Europe/Paris",
        "ch" => "Europe/Zurich",
        "tr" => "Europe/Istanbul",
        "jp" => "Asia/Tokyo",
        "sg" => "Asia/Singapore",
        "kz" => "Asia/Almaty",
        "am" => "Asia/Yerevan",
        "kg" => "Asia/Bishkek",
        "de" => "Europe/Berlin",
        "nl" => "Europe/Amsterdam",
        "pl" => "Europe/Warsaw",
        _ => "",
    }
}

fn gen_profile(enabled: bool, geo_preset: &str) -> GhostProfile {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos() as u64)
        .unwrap_or(1234567);
    let seed = ((nanos ^ (nanos >> 17)) & 0xFFFF_FFFF) as u32 | 1;
    let idx = (seed as usize) % GPUS.len();
    let (vendor, renderer, plat, scr, ua) = GPUS[idx];
    let cores_list = [4u8, 8, 12, 16];
    let mem_list = [8u8, 16, 32];
    let cores = cores_list[((seed >> 3) as usize) % cores_list.len()];
    let memory = mem_list[((seed >> 6) as usize) % mem_list.len()];
    let short_gpu = if renderer.contains("4070") {
        "RTX 4070"
    } else if renderer.contains("3060") {
        "RTX 3060 Ti"
    } else if renderer.contains("7800") {
        "RX 7800 XT"
    } else if renderer.contains("M3") {
        "Apple M3"
    } else {
        "Intel Iris Xe"
    };
    GhostProfile {
        enabled,
        persona: format!("Ghost #{:04X} · {} · {}C", (seed & 0xFFFF), short_gpu, cores),
        seed,
        webgl_vendor: vendor.into(),
        webgl_renderer: renderer.into(),
        platform: plat.into(),
        cores,
        memory,
        screen: scr.into(),
        user_agent: ua.into(),
        geo_preset: geo_info(geo_preset).0.into(),
        geo_label: geo_info(geo_preset).1.into(),
    }
}

impl Default for GhostState {
    fn default() -> Self {
        Self {
            profile: Mutex::new(gen_profile(false, "auto")),
        }
    }
}

impl GhostState {
    pub fn active_timezone_iana(&self) -> Option<&'static str> {
        let p = self.profile.lock().unwrap();
        if !p.enabled { return None; }
        let tz = geo_tz_iana(&p.geo_preset);
        if tz.is_empty() { None } else { Some(tz) }
    }

    pub fn build_init_script(&self) -> String {
        let p = self.profile.lock().unwrap().clone();
        if !p.enabled {
            return String::new();
        }
        let (gp, _, tz_off, lat, lon, gmt_str, tz_name) = geo_info(&p.geo_preset);
        let tz_iana = geo_tz_iana(gp);
        let geo_js = if gp == "auto" {
            String::new()
        } else {
            format!(
                r#"try{{
                    const TZ={tz:?},OFF={off},LAT={lat},LON={lon},GMT={gmt:?},TZN={tzn:?};
                    const OrigDTF=Intl.DateTimeFormat;
                    const wrapDTF=function(loc,opts){{
                        const nextOpts={{...(opts||{{}}),timeZone:(opts&&opts.timeZone)||TZ}};
                        return new OrigDTF(loc,nextOpts);
                    }};
                    wrapDTF.prototype=OrigDTF.prototype;
                    wrapDTF.supportedLocalesOf=OrigDTF.supportedLocalesOf;
                    Intl.DateTimeFormat=wrapDTF;
                    const origResolved=OrigDTF.prototype.resolvedOptions;
                    OrigDTF.prototype.resolvedOptions=function(){{
                        const r=origResolved.apply(this,arguments);
                        r.timeZone=TZ;
                        return r;
                    }};
                    Date.prototype.getTimezoneOffset=function(){{return OFF;}};
                    const origToStr=Date.prototype.toString;
                    const origTimeStr=Date.prototype.toTimeString;
                    const shiftDate=(d)=>new Date(d.getTime()-(OFF+d.getTimezoneOffset())*60000);
                    Date.prototype.toString=function(){{
                        const s=origToStr.call(shiftDate(this));
                        return s.replace(/GMT[+-]d{{4}}s*([^)]*)/,GMT+' ('+TZN+')');
                    }};
                    Date.prototype.toTimeString=function(){{
                        const s=origTimeStr.call(shiftDate(this));
                        return s.replace(/GMT[+-]d{{4}}s*([^)]*)/,GMT+' ('+TZN+')');
                    }};
                    const origLocStr=Date.prototype.toLocaleString;
                    const origLocDate=Date.prototype.toLocaleDateString;
                    const origLocTime=Date.prototype.toLocaleTimeString;
                    Date.prototype.toLocaleString=function(l,o){{return origLocStr.call(this,l,{{...(o||{{}}),timeZone:(o&&o.timeZone)||TZ}});}};
                    Date.prototype.toLocaleDateString=function(l,o){{return origLocDate.call(this,l,{{...(o||{{}}),timeZone:(o&&o.timeZone)||TZ}});}};
                    Date.prototype.toLocaleTimeString=function(l,o){{return origLocTime.call(this,l,{{...(o||{{}}),timeZone:(o&&o.timeZone)||TZ}});}};
                    if(navigator.geolocation){{
                        const mkPos=()=>({{coords:{{latitude:LAT+((SEED%19)-9)*1e-4,longitude:LON+((SEED%23)-11)*1e-4,accuracy:18,altitude:null,altitudeAccuracy:null,heading:null,speed:null}},timestamp:Date.now()}});
                        navigator.geolocation.getCurrentPosition=(ok)=>setTimeout(()=>ok&&ok(mkPos()),35);
                        navigator.geolocation.watchPosition=(ok)=>{{setTimeout(()=>ok&&ok(mkPos()),35);return 1;}};
                    }}
                }}catch{{}}"#,
                tz = tz_iana,
                off = tz_off,
                lat = lat,
                lon = lon,
                gmt = gmt_str,
                tzn = tz_name
            )
        };
        let mut parts = p.screen.split('x');
        let sw: u32 = parts.next().and_then(|s| s.parse().ok()).unwrap_or(1920);
        let sh: u32 = parts.next().and_then(|s| s.parse().ok()).unwrap_or(1080);
        format!(
            r#"(()=>{{
                const SEED={seed},VEND={vend:?},REND={rend:?},PLAT={plat:?},CORES={cores},MEM={mem},UA={ua:?},SW={sw},SH={sh};
                const def=(o,k,v)=>{{try{{Object.defineProperty(o,k,{{get:()=>v,configurable:true}});}}catch{{}}}};
                def(navigator,'userAgent',UA);
                def(navigator,'platform',PLAT);
                def(navigator,'hardwareConcurrency',CORES);
                def(navigator,'deviceMemory',MEM);
                def(navigator,'webdriver',false);
                def(screen,'width',SW);def(screen,'height',SH);
                def(screen,'availWidth',SW);def(screen,'availHeight',SH-40);
                const glHook=(proto)=>{{if(!proto||!proto.getParameter)return;const orig=proto.getParameter;proto.getParameter=function(p){{if(p===37445)return VEND;if(p===37446)return REND;return orig.apply(this,arguments);}};}};
                glHook(window.WebGLRenderingContext&&WebGLRenderingContext.prototype);
                glHook(window.WebGL2RenderingContext&&WebGL2RenderingContext.prototype);
                if(window.HTMLCanvasElement){{
                    const origUrl=HTMLCanvasElement.prototype.toDataURL;
                    HTMLCanvasElement.prototype.toDataURL=function(){{
                        try{{const ctx=this.getContext('2d');if(ctx&&this.width>0&&this.height>0){{const d=ctx.getImageData(0,0,1,1);d.data[0]=(d.data[0]+(SEED&3))&255;ctx.putImageData(d,0,0);}}}}catch{{}}
                        return origUrl.apply(this,arguments);
                    }};
                }}
                {geo_js}
                if(window.AudioBuffer&&AudioBuffer.prototype.getChannelData){{
                    const origAud=AudioBuffer.prototype.getChannelData;
                    AudioBuffer.prototype.getChannelData=function(){{
                        const arr=origAud.apply(this,arguments);
                        if(arr&&arr.length>0)arr[0]+=((SEED%97)-48)*1e-7;
                        return arr;
                    }};
                }}
            }})();"#,
            seed = p.seed,
            vend = p.webgl_vendor,
            rend = p.webgl_renderer,
            plat = p.platform,
            cores = p.cores,
            mem = p.memory,
            ua = p.user_agent,
            sw = sw,
            sh = sh,
            geo_js = geo_js
        )
    }
}

#[tauri::command]
pub fn ghost_status(state: tauri::State<'_, GhostState>) -> GhostProfile {
    state.profile.lock().unwrap().clone()
}


fn reset_tabs_for_ghost(app: &tauri::AppHandle) {
    let tabs: Vec<String> = app
        .webviews()
        .keys()
        .filter(|k| k.starts_with("tab-"))
        .cloned()
        .collect();
    for lbl in tabs {
        if let Some(wv) = app.get_webview(&lbl) {
            let _ = wv.close();
        }
    }
    let _ = app.emit("layout-stale", ());
}

#[tauri::command]
pub fn ghost_toggle(app: tauri::AppHandle, state: tauri::State<'_, GhostState>, enabled: bool) -> GhostProfile {
    let res = {
        let mut p = state.profile.lock().unwrap();
        p.enabled = enabled;
        p.clone()
    };
    reset_tabs_for_ghost(&app);
    res
}

#[tauri::command]
pub fn ghost_rotate(app: tauri::AppHandle, state: tauri::State<'_, GhostState>) -> GhostProfile {
    let next = {
        let mut p = state.profile.lock().unwrap();
        let cur_geo = p.geo_preset.clone();
        let nx = gen_profile(true, &cur_geo);
        *p = nx.clone();
        nx
    };
    reset_tabs_for_ghost(&app);
    next
}


#[tauri::command]
pub fn ghost_set_geo(app: tauri::AppHandle, state: tauri::State<'_, GhostState>, preset: String) -> GhostProfile {
    let res = {
        let mut p = state.profile.lock().unwrap();
        let (code, lbl, _, _, _, _, _) = geo_info(&preset);
        p.geo_preset = code.into();
        p.geo_label = lbl.into();
        p.clone()
    };
    reset_tabs_for_ghost(&app);
    res
}

pub fn browser_user_agent(mask: &str) -> Option<&'static str> {
    match mask.trim() {
        "enzli" => Some("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36 EnzliBrowser/0.1.0"),
        "edge" => Some("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36 Edg/134.0.0.0"),
        "yandex" => Some("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 YaBrowser/25.2.0.0 Yowser/2.5 Safari/537.36"),
        _ => Some("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36"),
    }
}

pub fn browser_sec_ch_ua(_mask: &str) -> Option<&'static str> {
    None
}

pub fn build_browser_stealth_js(_mask: &str) -> String {
    String::new()
}

pub fn build_domain_shield_js(domains_csv: &str) -> String {
    let list: Vec<String> = domains_csv
        .split([',', ';', '\n', ' '])
        .map(|s| s.trim().trim_start_matches("https://").trim_start_matches("http://").trim_start_matches("www.").trim_end_matches('/').to_ascii_lowercase())
        .filter(|s| !s.is_empty())
        .collect();
    if list.is_empty() {
        return String::new();
    }
    let json_list = serde_json::to_string(&list).unwrap_or_else(|_| "[]".into());
    format!(
        r#"(()=>{{
            const DOMS={doms};
            const h=(location.hostname||'').toLowerCase().replace(/^www./,'');
            if(!h||!DOMS.some(d=>h===d||h.endsWith('.'+d)))return;
            const seed=(Date.now()^(Math.random()*1e9|0))>>>0;
            try{{
                const origUrl=HTMLCanvasElement.prototype.toDataURL;
                HTMLCanvasElement.prototype.toDataURL=function(){{
                    try{{const c=this.getContext('2d');if(c&&this.width>0&&this.height>0){{const d=c.getImageData(0,0,1,1);d.data[0]=(d.data[0]+(seed&3)+1)&255;c.putImageData(d,0,0);}}}}catch{{}}
                    return origUrl.apply(this,arguments);
                }};
            }}catch{{}}
            try{{
                const glH=(pr)=>{{if(!pr||!pr.getParameter)return;const o=pr.getParameter;pr.getParameter=function(p){{if(p===37445)return 'Google Inc. (NVIDIA)';if(p===37446)return 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)';return o.apply(this,arguments);}};}};
                glH(window.WebGLRenderingContext&&WebGLRenderingContext.prototype);
                glH(window.WebGL2RenderingContext&&WebGL2RenderingContext.prototype);
            }}catch{{}}
            try{{
                if(window.RTCPeerConnection){{
                    const OrigRTC=window.RTCPeerConnection;
                    window.RTCPeerConnection=function(cfg,c){{
                        const next={{...(cfg||{{}}),iceTransportPolicy:'relay'}};
                        return new OrigRTC(next,c);
                    }};
                    window.RTCPeerConnection.prototype=OrigRTC.prototype;
                }}
            }}catch{{}}
        }})();"#,
        doms = json_list
    )
}
