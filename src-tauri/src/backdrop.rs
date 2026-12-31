fn hex(c: &str) -> bool {
    c.len() == 7 && c.starts_with('#') && c[1..].bytes().all(|b| b.is_ascii_hexdigit())
}

fn ridge(d: &str, fill: &str, drift: u32) -> String {
    format!(r##"<path d="{d}" fill="{fill}"><animateTransform attributeName="transform" type="translate" values="-8 0;8 0;-8 0" dur="{drift}s" repeatCount="indefinite"/></path>"##)
}

#[tauri::command]
pub fn render_theme_backdrop(preset: String, accent: String) -> String {
    let a = if hex(&accent) { accent } else { "#8b5cf6".into() };
    let (base, deep, b) = match preset.trim() {
        "matrix" => ("#020806", "#052e1c", "#a7f3d0"),
        "aurora" => ("#050b16", "#0b2a45", "#7dd3fc"),
        "eclipse" => ("#0b0705", "#3a1a05", "#fde68a"),
        "cybergrid" => ("#090612", "#261042", "#f472b6"),
        "nebula" => ("#060712", "#1e1b4b", "#c084fc"),
        _ => ("#06050d", "#1d1145", "#22d3ee"),
    };
    let scene = match preset.trim() {
        "matrix" => format!(
            r##"<g stroke="{a}" fill="none" opacity=".35"><path d="M960 620L-600 1100M960 620L0 1100M960 620L520 1100M960 620V1100M960 620L1400 1100M960 620L1920 1100M960 620L2520 1100M0 620H1920M0 660H1920M0 730H1920M0 840H1920M0 990H1920"/></g><g fill="none" stroke="{a}" filter="url(#g)"><path d="M960 130L1190 265V530L960 665L730 530V265Z" stroke-width="2"/><circle cx="960" cy="398" r="330" stroke-dasharray="4 18" opacity=".6"/><path d="M0 250H300L400 350H620M1920 250H1620L1520 350H1300" stroke-width="2"/></g>"##
        ),
        "aurora" => format!(
            r##"<g fill="none" filter="url(#f)" stroke-linecap="round"><path d="M-100 420Q380 80 860 330T2020 160" stroke="{a}" stroke-width="130" opacity=".55"><animate attributeName="opacity" values=".35;.7;.35" dur="11s" repeatCount="indefinite"/></path><path d="M-100 540Q520 260 1040 450T2020 330" stroke="{b}" stroke-width="70" opacity=".4"/><path d="M200 250Q700 40 1200 220T1900 60" stroke="#a78bfa" stroke-width="45" opacity=".35"/></g>{}{}{}"##,
            ridge("M-40 820L260 590L450 730L760 500L1060 770L1380 560L1660 740L1960 620V1100H-40Z", "#0b1d30", 38),
            ridge("M-40 900L220 760L520 880L860 720L1200 890L1560 750L1960 880V1100H-40Z", "#071321", 28),
            ridge("M-40 1000Q480 900 960 990T1960 960V1100H-40Z", "#030812", 20),
        ),
        "eclipse" => format!(
            r##"<circle cx="960" cy="380" r="235" fill="{a}" filter="url(#f)"><animate attributeName="r" values="225;252;225" dur="9s" repeatCount="indefinite"/></circle><circle cx="960" cy="380" r="204" fill="{b}" filter="url(#g)"/><circle cx="974" cy="372" r="200" fill="{base}"/><g fill="none" stroke="{b}" opacity=".3"><circle cx="960" cy="380" r="300" stroke-dasharray="2 12"/><circle cx="960" cy="380" r="420"/><ellipse cx="960" cy="380" rx="720" ry="150" transform="rotate(-12 960 380)"/></g>{}{}"##,
            ridge("M-40 900Q500 760 960 860T1960 800V1100H-40Z", "#1a0d06", 30),
            ridge("M-40 1000Q600 900 1100 980T1960 930V1100H-40Z", "#070403", 21),
        ),
        "cybergrid" => format!(
            r##"<circle cx="960" cy="480" r="240" fill="{a}" opacity=".75" filter="url(#f)"/><circle cx="960" cy="480" r="195" fill="{b}" opacity=".85"/><rect x="0" y="560" width="1920" height="520" fill="#07050f"/><g stroke="{a}" fill="none" opacity=".65" stroke-width="2"><path d="M0 560H1920M0 610H1920M0 680H1920M0 780H1920M0 910H1920M960 560L-200 1080M960 560L320 1080M960 560L700 1080M960 560V1080M960 560L1220 1080M960 560L1600 1080M960 560L2120 1080"/></g>"##
        ),
        "nebula" => format!(
            r##"<g filter="url(#f)"><ellipse cx="680" cy="440" rx="540" ry="260" transform="rotate(-18 680 440)" fill="{a}" opacity=".55"/><ellipse cx="1220" cy="600" rx="580" ry="290" transform="rotate(22 1220 600)" fill="{b}" opacity=".45"/><circle cx="960" cy="520" r="260" fill="{a}" opacity=".4"/></g>"##
        ),
        _ => format!(
            r##"<g transform="rotate(-16 1280 420)"><ellipse cx="1280" cy="420" rx="520" ry="96" fill="none" stroke="{a}" stroke-width="44" filter="url(#f)"/><circle cx="1280" cy="420" r="170" fill="#020105" stroke="{b}" stroke-width="3" filter="url(#g)"/><path d="M760 420a520 96 0 0 0 1040 0" fill="none" stroke="{a}" stroke-width="12" filter="url(#g)"/><ellipse cx="1280" cy="420" rx="660" ry="140" fill="none" stroke="{b}" stroke-dasharray="3 14" opacity=".5"><animate attributeName="stroke-dashoffset" values="0;170" dur="14s" repeatCount="indefinite"/></ellipse></g>{}{}"##,
            ridge("M-40 960L300 830L620 940L1000 870L1400 990L1960 880V1100H-40Z", "#0d0920", 32),
            ridge("M-40 1030Q600 940 1200 1020T1960 990V1100H-40Z", "#04030a", 22),
        ),
    };
    let svg = format!(
        r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice"><defs><radialGradient id="s" cx=".66" cy=".32" r=".8"><stop stop-color="{deep}"/><stop offset="1" stop-color="{base}"/></radialGradient><radialGradient id="h"><stop stop-color="{a}" stop-opacity=".35"/><stop offset="1" stop-color="{a}" stop-opacity="0"/></radialGradient><filter id="g" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6" result="x"/><feMerge><feMergeNode in="x"/><feMergeNode in="SourceGraphic"/></feMerge></filter><filter id="f" x="-50%" y="-80%" width="200%" height="260%"><feGaussianBlur stdDeviation="34"/></filter><pattern id="p" width="190" height="170" patternUnits="userSpaceOnUse"><g fill="#fff"><circle cx="20" cy="30" r="1.4" opacity=".7"/><circle cx="130" cy="70" r=".9" opacity=".5"/><circle cx="80" cy="140" r="1.1" opacity=".4"/></g></pattern></defs><rect width="1920" height="1080" fill="url(#s)"/><rect width="1920" height="700" fill="url(#p)"/><ellipse cx="420" cy="260" rx="700" ry="420" fill="url(#h)"/>{scene}</svg>"##
    );
    let enc: String = svg.bytes().map(|c| match c {
        b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => (c as char).to_string(),
        _ => format!("%{c:02X}"),
    }).collect();
    format!("data:image/svg+xml;utf8,{enc}")
}
