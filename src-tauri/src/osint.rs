use serde::Serialize;
use std::net::ToSocketAddrs;
use std::time::{Duration, Instant};

#[derive(Serialize, Default)]
pub struct OsintReport {
    pub domain: String,
    pub ips: Vec<String>,
    pub country: String,
    pub city: String,
    pub isp: String,
    pub asn: String,
    pub ping_ms: u64,
    pub server: String,
    pub waf_cdn: String,
    pub powered_by: String,
    pub sec_grade: String,
    pub sec_headers: Vec<String>,
    pub missing_headers: Vec<String>,
    pub dns_mx: Vec<String>,
    pub dns_txt: Vec<String>,
    pub dns_ns: Vec<String>,
}

fn doh_records(domain: &str, rtype: &str) -> Vec<String> {
    use std::os::windows::process::CommandExt;
    let url = format!(
        concat!("https://cloudflare-dns", ".com/dns-query?name={}&type={}"),
        domain, rtype
    );
    let out = std::process::Command::new("curl.exe")
        .args(["-sSL", "--max-time", "4", "-H", "Accept: application/dns-json", &url])
        .creation_flags(0x08000000)
        .output()
        .ok();
    let Some(o) = out else { return vec![]; };
    let Ok(val) = serde_json::from_slice::<serde_json::Value>(&o.stdout) else { return vec![]; };
    val.get("Answer")
        .and_then(|a| a.as_array())
        .map(|arr| {
            arr.iter()
                .filter_map(|x| x.get("data").and_then(|d| d.as_str()).map(|s| s.trim_matches('"').to_string()))
                .take(4)
                .collect()
        })
        .unwrap_or_default()
}

#[tauri::command]
pub async fn osint_scan_url(url: String) -> Result<OsintReport, String> {
    let clean = url.trim().to_string();
    let after = clean.split("://").nth(1).unwrap_or(&clean);
    let host = after
        .split('/')
        .next()
        .unwrap_or("")
        .split(':')
        .next()
        .unwrap_or("")
        .trim()
        .to_ascii_lowercase();
    if host.is_empty() || !host.contains('.') {
        return Err("Откройте веб-сайт для сканирования".into());
    }

    tauri::async_runtime::spawn_blocking(move || -> Result<OsintReport, String> {
        use std::os::windows::process::CommandExt;
        let mut rep = OsintReport {
            domain: host.clone(),
            ..Default::default()
        };

        let t0 = Instant::now();
        if let Ok(addrs) = (host.as_str(), 443).to_socket_addrs() {
            for a in addrs {
                let ip_s = a.ip().to_string();
                if !rep.ips.contains(&ip_s) {
                    rep.ips.push(ip_s);
                }
            }
        }
        rep.ping_ms = t0.elapsed().as_millis() as u64;

        if let Some(first_ip) = rep.ips.first() {
            let geo_url = format!(concat!("http://ip-api", ".com/json/{}?fields=country,city,isp,as"), first_ip);
            if let Ok(o) = std::process::Command::new("curl.exe")
                .args(["-sSL", "--max-time", "3", &geo_url])
                .creation_flags(0x08000000)
                .output()
            {
                if let Ok(v) = serde_json::from_slice::<serde_json::Value>(&o.stdout) {
                    rep.country = v.get("country").and_then(|x| x.as_str()).unwrap_or("").into();
                    rep.city = v.get("city").and_then(|x| x.as_str()).unwrap_or("").into();
                    rep.isp = v.get("isp").and_then(|x| x.as_str()).unwrap_or("").into();
                    rep.asn = v.get("as").and_then(|x| x.as_str()).unwrap_or("").into();
                }
            }
        }

        let target_https = format!("https://{}", host);
        if let Ok(o) = std::process::Command::new("curl.exe")
            .args([
                "-sSIL", "--max-time", "5",
                "-A", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36",
                &target_https,
            ])
            .creation_flags(0x08000000)
            .output()
        {
            let hdr_txt = String::from_utf8_lossy(&o.stdout);
            for line in hdr_txt.lines() {
                if let Some((k, v)) = line.split_once(':') {
                    let kl = k.trim().to_ascii_lowercase();
                    let vt = v.trim().to_string();
                    match kl.as_str() {
                        "server" => rep.server = vt,
                        "x-powered-by" => rep.powered_by = vt,
                        "cf-ray" => rep.waf_cdn = "Cloudflare".into(),
                        "x-amz-cf-id" | "x-amz-cf-pop" => rep.waf_cdn = "AWS CloudFront".into(),
                        "x-vercel-id" => rep.waf_cdn = "Vercel Edge".into(),
                        "x-ddos-protection" => rep.waf_cdn = "DDoS-Guard".into(),
                        "strict-transport-security" => if !rep.sec_headers.contains(&"HSTS".into()) { rep.sec_headers.push("HSTS".into()); },
                        "content-security-policy" => if !rep.sec_headers.contains(&"CSP".into()) { rep.sec_headers.push("CSP".into()); },
                        "x-frame-options" => if !rep.sec_headers.contains(&"X-Frame".into()) { rep.sec_headers.push("X-Frame".into()); },
                        "x-content-type-options" => if !rep.sec_headers.contains(&"NoSniff".into()) { rep.sec_headers.push("NoSniff".into()); },
                        _ => {}
                    }
                }
            }
            if rep.waf_cdn.is_empty() && rep.server.to_ascii_lowercase().contains("cloudflare") {
                rep.waf_cdn = "Cloudflare".into();
            }
        }

        for req_h in ["HSTS", "CSP", "X-Frame", "NoSniff"] {
            if !rep.sec_headers.iter().any(|x| x == req_h) {
                rep.missing_headers.push(req_h.into());
            }
        }
        rep.sec_grade = match rep.sec_headers.len() {
            4 => "A+".into(),
            3 => "B".into(),
            2 => "C".into(),
            _ => "D".into(),
        };

        rep.dns_mx = doh_records(&host, "MX");
        rep.dns_txt = doh_records(&host, "TXT");
        rep.dns_ns = doh_records(&host, "NS");

        let _ = Duration::from_millis(1);
        Ok(rep)
    })
    .await
    .map_err(|e| e.to_string())?
}