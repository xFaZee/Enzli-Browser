import { invoke } from '@tauri-apps/api/core';
export type AnimType = 'crt' | 'sakura' | 'matrix' | 'aura' | 'none';

export interface EnzliTheme {
  id: string;
  name: string;
  builtin?: boolean;
  accent: string;
  accent2?: string;
  bgMain: string;
  bgHeader: string;
  bgCard: string;
  bgInput: string;
  border: string;
  text: string;
  radius: '4px' | '10px' | '16px';
  glass: boolean;
  font: string;
  bgPreset: string;
  bgAccent?: string;
  appearanceSnapshot?: Record<string, string | null>;
  customBgFile?: string;
  anim?: AnimType;
  animSpeed?: number;
}

export const BUILTIN_THEMES: EnzliTheme[] = [
  { id: 'obsidian', name: 'Obsidian Void', accent: '#8b5cf6', accent2: '#22d3ee', bgMain: '#06050d', bgHeader: '#0b0916', bgCard: '#110e20', bgInput: '#1a1630', border: '#2e2750', text: '#f3f0ff', radius: '16px', font: 'font-geo', anim: 'crt', bgPreset: 'obsidian', builtin: true, glass: true, animSpeed: 1 },
  { id: 'matrix', name: 'Digital Matrix', accent: '#10b981', accent2: '#a7f3d0', bgMain: '#020806', bgHeader: '#05100b', bgCard: '#081710', bgInput: '#0d2218', border: '#155e40', text: '#ecfdf5', radius: '4px', font: 'font-code', anim: 'matrix', bgPreset: 'matrix', builtin: true, glass: true, animSpeed: 1 },
  { id: 'aurora', name: 'Nordic Aurora', accent: '#2dd4bf', accent2: '#7dd3fc', bgMain: '#050b16', bgHeader: '#081322', bgCard: '#0c1a2d', bgInput: '#12263f', border: '#22466b', text: '#eff9ff', radius: '16px', font: 'font-round', anim: 'aura', bgPreset: 'aurora', builtin: true, glass: true, animSpeed: 1 },
  { id: 'eclipse', name: 'Solar Eclipse', accent: '#f59e0b', accent2: '#fde68a', bgMain: '#0b0705', bgHeader: '#130c07', bgCard: '#1a110a', bgInput: '#261910', border: '#4d3319', text: '#fff8eb', radius: '10px', font: 'font-serif', anim: 'aura', bgPreset: 'eclipse', builtin: true, glass: true, animSpeed: 1 },
];

const SKIN = `
.enzli-skin{color:var(--text-main)}
.enzli-skin [class*="bg-[#0b0b10]"]{background-color:color-mix(in srgb,var(--bg-header) 88%,transparent)!important;backdrop-filter:blur(var(--glass-blur))}
.enzli-skin [class*="bg-[#0b0b11]"],.enzli-skin [class*="bg-[#0c0c12]"],.enzli-skin [class*="bg-[#0d0d13]"],.enzli-skin [class*="bg-[#0e0e15]"]{background-color:color-mix(in srgb,var(--bg-card) 82%,transparent)!important;backdrop-filter:blur(var(--glass-blur));border-radius:var(--radius-card)}
.enzli-skin [class*="bg-[#14141c]"],.enzli-skin [class*="bg-[#161621]"]{background-color:var(--bg-input)!important}
.enzli-skin [class*="bg-[#09090d]"],.enzli-skin [class*="bg-[#08080c]"]{background-color:var(--bg-main)!important}
.enzli-skin [class*="border-zinc-8"]{border-color:var(--border-col)!important}
.enzli-skin [class*="border-(--a)"]{box-shadow:0 0 14px color-mix(in srgb,var(--a) 30%,transparent)}
@keyframes enzliLoadSweep{0%{width:4%;transform:translateX(0)}55%{width:72%;transform:translateX(15%)}100%{width:94%;transform:translateX(6%)}}
@keyframes enzliPopIn{0%{opacity:0;transform:translateY(-4px) scale(0.97)}100%{opacity:1;transform:translateY(0) scale(1)}}
@keyframes enzliTabSlide{0%{opacity:0;transform:translateX(-6px)}100%{opacity:1;transform:translateX(0)}}
.enzli-load-bar{animation:enzliLoadSweep 1.6s cubic-bezier(0.22,1,0.36,1) forwards}
.enzli-skin button,.enzli-skin input,.enzli-skin select,.enzli-skin a{transition:background-color 150ms ease,border-color 150ms ease,color 150ms ease,transform 130ms cubic-bezier(0.22,1,0.36,1),box-shadow 180ms ease}
.enzli-skin button:not(:disabled):active{transform:scale(0.95)}
.enzli-color-drag *,.enzli-color-drag{transition:none!important}
.enzli-skin [class*="rounded-xl"][class*="shadow-2xl"]{animation:enzliPopIn 160ms cubic-bezier(0.16,1,0.3,1)}
.enzli-skin header [class*="rounded-lg"]{animation:enzliTabSlide 180ms cubic-bezier(0.16,1,0.3,1)}
`;

function injectSkin() {
  if (document.getElementById('enzli-skin-css')) return;
  const el = document.createElement('style');
  el.id = 'enzli-skin-css';
  el.textContent = SKIN;
  document.head.appendChild(el);
}

export function loadCustomThemes(): EnzliTheme[] {
  try {
    const arr = JSON.parse(localStorage.getItem('enzli.custom_themes') || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}

export function saveCustomThemes(list: EnzliTheme[]) {
  localStorage.setItem('enzli.custom_themes', JSON.stringify(list));
}

export function loadBuiltinOverrides(): Record<string, Partial<EnzliTheme>> {
  try {
    const obj = JSON.parse(localStorage.getItem('enzli.builtin_overrides') || '{}');
    return obj && typeof obj === 'object' ? obj : {};
  } catch { return {}; }
}

export function saveBuiltinOverride(id: string, patch: Partial<EnzliTheme>) {
  const cur = loadBuiltinOverrides();
  cur[id] = { ...(cur[id] || {}), ...patch };
  localStorage.setItem('enzli.builtin_overrides', JSON.stringify(cur));
}

export function resetBuiltinOverride(id: string) {
  const cur = loadBuiltinOverrides();
  delete cur[id];
  localStorage.setItem('enzli.builtin_overrides', JSON.stringify(cur));
}

export function getAllThemes(): EnzliTheme[] {
  const ov = loadBuiltinOverrides();
  const builtins = BUILTIN_THEMES.map(t => (ov[t.id] ? { ...t, ...ov[t.id], id: t.id, builtin: true } : t));
  return [...builtins, ...loadCustomThemes()];
}

const APPEARANCE_KEYS = [
  'enzli.font',
  'enzli.accent',
  'enzli.bg',
  'enzli.bg_file',
  'enzli.bg_accent',
  'enzli.wp_cfg',
  'enzli.settings_menu_cfg',
  'enzli.header_h',
  'enzli.compact',
  'enzli.tab_width',
  'enzli.tab_close',
  'enzli.addr_width',
  'enzli.addr_progress',
  'enzli.home_btn',
  'enzli.bm_btn',
  'enzli.cnt_btn',
  'enzli.ntp_clock',
  'enzli.ntp_search',
  'enzli.ntp_stats',
  'enzli.ntp_tiles',
  'enzli.ntp_layout',
  'enzli.ui_zoom',
];

export function captureAppearanceSnapshot(): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (const k of APPEARANCE_KEYS) {
    out[k] = localStorage.getItem(k);
  }
  return out;
}

// Отсутствующий ключ равен значению по умолчанию, история файлов обоев не считается изменением
const SIG_DEFAULTS: Record<string, string> = {
  'enzli.compact': '0', 'enzli.tab_width': 'normal', 'enzli.tab_close': 'always', 'enzli.addr_width': 'normal',
  'enzli.addr_progress': '1', 'enzli.home_btn': '1', 'enzli.bm_btn': '1', 'enzli.cnt_btn': '1',
  'enzli.ntp_clock': '1', 'enzli.ntp_search': '1', 'enzli.ntp_stats': '1', 'enzli.ntp_tiles': '1', 'enzli.ui_zoom': '1',
};

export function appearanceSig(): string {
  const snap = captureAppearanceSnapshot();
  for (const k of APPEARANCE_KEYS) snap[k] = snap[k] || SIG_DEFAULTS[k] || '';
  snap['enzli.header_h'] = snap['enzli.header_h'] || (snap['enzli.compact'] === '1' ? '40' : '50');
  try {
    const wp = JSON.parse(snap['enzli.wp_cfg'] || '{}');
    delete wp.recentFiles;
    snap['enzli.wp_cfg'] = JSON.stringify(wp);
  } catch {}
  return JSON.stringify(snap);
}

export function markAppearanceSaved(): string {
  const sig = appearanceSig();
  localStorage.setItem('enzli.theme_sig', sig);
  return sig;
}

export function applyTheme(theme: EnzliTheme, syncStorage = true) {
  injectSkin();
  const r = document.documentElement.style;
  r.setProperty('--a', theme.accent);
  r.setProperty('--a2', theme.accent2 || theme.accent);
  r.setProperty('--bg-main', theme.bgMain);
  r.setProperty('--bg-header', theme.bgHeader);
  r.setProperty('--bg-card', theme.bgCard);
  r.setProperty('--bg-input', theme.bgInput);
  r.setProperty('--border-col', theme.border);
  r.setProperty('--text-main', theme.text);
  invoke('sync_ext_popup_theme', { accent: theme.accent, bgCard: theme.bgCard, bgMain: theme.bgMain }).catch(() => {});
  r.setProperty('--radius-card', theme.radius);
  r.setProperty('--glass-blur', theme.glass ? '12px' : '0px');
  document.body.classList.add('enzli-skin');
  document.body.classList.remove('font-tech', 'font-geo', 'font-serif', 'font-code', 'font-round');
  if (theme.font) document.body.classList.add(theme.font);

  if (syncStorage) {
    let prevWp: any = null;
    try { prevWp = JSON.parse(localStorage.getItem('enzli.wp_cfg') || 'null'); } catch {}
    if (theme.appearanceSnapshot) {
      for (const k of APPEARANCE_KEYS) {
        const v = theme.appearanceSnapshot[k];
        if (v === null || v === undefined) localStorage.removeItem(k);
        else localStorage.setItem(k, v);
      }
    } else {
      for (const k of APPEARANCE_KEYS) {
        localStorage.removeItem(k);
      }
    }
    if (prevWp && typeof prevWp === 'object') {
      try {
        const curWp = JSON.parse(localStorage.getItem('enzli.wp_cfg') || '{}');
        localStorage.setItem('enzli.wp_cfg', JSON.stringify({
          ...curWp,
          applyToSettings: prevWp.applyToSettings,
          dimming: prevWp.dimming,
          blur: prevWp.blur,
          fit: prevWp.fit,
          speed: prevWp.speed,
          autoPause: prevWp.autoPause,
          parallax: prevWp.parallax,
          nightDimming: prevWp.nightDimming,
          recentFiles: prevWp.recentFiles || curWp.recentFiles || [],
        }));
      } catch {}
    }
    localStorage.setItem('enzli.theme_id', theme.id);
    localStorage.setItem('enzli.accent', theme.accent);
    localStorage.setItem('enzli.font', theme.font);
    localStorage.setItem('enzli.bg', theme.bgPreset || 'obsidian');
    localStorage.setItem('enzli.bg_file', theme.customBgFile || '');
    localStorage.setItem('enzli.bg_accent', theme.bgAccent || '');
    try {
      const wp = JSON.parse(localStorage.getItem('enzli.wp_cfg') || '{}');
      wp.mode = theme.bgPreset || 'obsidian';
      wp.customFile = theme.customBgFile || '';
      localStorage.setItem('enzli.wp_cfg', JSON.stringify(wp));
    } catch {}
    markAppearanceSaved();
    window.dispatchEvent(new Event('enzli-ui-change'));
  }
}

export function syncActiveTheme() {
  const id = localStorage.getItem('enzli.theme_id') || 'obsidian';
  const all = getAllThemes();
  const live = (window as any).__enzliLiveTheme as EnzliTheme | undefined;
  const found = live || all.find(t => t.id === id) || all[0];
  const merged: EnzliTheme = {
    ...found,
    accent: found.accent,
    font: found.font,
    bgPreset: found.bgPreset,
    anim: (localStorage.getItem('enzli.anim') as AnimType) || found.anim || 'crt',
    animSpeed: Number(localStorage.getItem('enzli.anim_speed') || found.animSpeed || 1),
  };
  applyTheme(merged, false);
}
export function saveSnapshotToActiveTheme() {
  const id = localStorage.getItem('enzli.theme_id') || 'obsidian';
  const snap = captureAppearanceSnapshot();
  const bg = localStorage.getItem('enzli.bg') || 'obsidian';
  const bgFile = localStorage.getItem('enzli.bg_file') || '';
  const bgAcc = localStorage.getItem('enzli.bg_accent') || '';
  const acc = localStorage.getItem('enzli.accent') || '#7c3aed';
  const fnt = localStorage.getItem('enzli.font') || '';

  if (id.startsWith('custom-')) {
    const list = loadCustomThemes();
    const next = list.map(t =>
      t.id === id
        ? { ...t, accent: acc, font: fnt, bgPreset: bg, customBgFile: bgFile, bgAccent: bgAcc, appearanceSnapshot: snap }
        : t
    );
    saveCustomThemes(next);
  } else {
    const all = getAllThemes();
    const cur = all.find(t => t.id === id) || BUILTIN_THEMES[0];
    saveBuiltinOverride(id, {
      ...cur,
      id,
      builtin: true,
      accent: acc,
      font: fnt,
      bgPreset: bg,
      customBgFile: bgFile,
      bgAccent: bgAcc,
      appearanceSnapshot: snap,
    });
  }
  markAppearanceSaved();
}
