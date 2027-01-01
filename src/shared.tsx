import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import {
  Bookmark, Blocks, Briefcase, Code2, Compass, Download, Film, Folder, Gamepad2, GraduationCap, Heart, History, LayoutGrid, Music, Settings, ShoppingBag
} from 'lucide-react';

export const NEWTAB = 'enzli://newtab';
export const SETTINGS_URL = 'enzli://settings';
export const BOOKMARKS_URL = 'enzli://bookmarks';
export const EXTENSIONS_URL = 'enzli://extensions';
export const HISTORY_URL = 'enzli://history';
export const DOWNLOADS_URL = 'enzli://downloads';

export const ENGINES = [
  { id: 'ddg', name: 'DuckDuckGo', host: 'duckduckgo.com', path: '/', key: 'q' },
  { id: 'startpage', name: 'Startpage', host: 'startpage.com', path: '/sp/search', key: 'query' },
  { id: 'qwant', name: 'Qwant', host: 'qwant.com', path: '/', key: 'q' },
  { id: 'google', name: 'Google', host: 'google.com', path: '/search', key: 'q' },
  { id: 'yandex', name: 'Яндекс', host: 'ya.ru', path: '/search/', key: 'text' },
];


const CP1251_MAP = new Map<number, number>([
  [0x0402,0x80],[0x0403,0x81],[0x201A,0x82],[0x0453,0x83],[0x201E,0x84],[0x2026,0x85],[0x2020,0x86],[0x2021,0x87],
  [0x20AC,0x88],[0x2030,0x89],[0x0409,0x8A],[0x2039,0x8B],[0x040A,0x8C],[0x040C,0x8D],[0x040B,0x8E],[0x040F,0x8F],
  [0x0452,0x90],[0x2018,0x91],[0x2019,0x92],[0x201C,0x93],[0x201D,0x94],[0x2022,0x95],[0x2013,0x96],[0x2014,0x97],
  [0x2122,0x99],[0x0459,0x9A],[0x203A,0x9B],[0x045A,0x9C],[0x045C,0x9D],[0x045B,0x9E],[0x045F,0x9F],
  [0x00A0,0xA0],[0x040E,0xA1],[0x045E,0xA2],[0x0408,0xA3],[0x00A4,0xA4],[0x0490,0xA5],[0x00A6,0xA6],[0x00A7,0xA7],
  [0x0401,0xA8],[0x00A9,0xA9],[0x0404,0xAA],[0x00AB,0xAB],[0x00AC,0xAC],[0x00AD,0xAD],[0x00AE,0xAE],[0x0407,0xAF],
  [0x00B0,0xB0],[0x00B1,0xB1],[0x0406,0xB2],[0x0456,0xB3],[0x0491,0xB4],[0x00B5,0xB5],[0x00B6,0xB6],[0x00B7,0xB7],
  [0x0451,0xB8],[0x2116,0xB9],[0x0454,0xBA],[0x00BB,0xBB],[0x0458,0xBC],[0x0405,0xBD],[0x0455,0xBE],[0x0457,0xBF]
]);
for (let c = 0x0410; c <= 0x044F; c++) CP1251_MAP.set(c, c - 0x0410 + 0xC0);

const MOJIBAKE_RE = /\u0420[\u00a0\u0412-\u042f\u0421\u0402-\u045f]|\u0432\u0402/;

export function repairMojibake(input: string): string {
  if (!input || !MOJIBAKE_RE.test(input)) return input;
  let cur = input;
  const dec = new TextDecoder('utf-8', { fatal: true });
  for (let pass = 0; pass < 4; pass++) {
    if (!MOJIBAKE_RE.test(cur)) break;
    const bytes: number[] = [];
    let ok = true;
    for (const ch of cur) {
      const code = ch.codePointAt(0)!;
      if (code <= 0x7F) bytes.push(code);
      else if (CP1251_MAP.has(code)) bytes.push(CP1251_MAP.get(code)!);
      else { ok = false; break; }
    }
    if (!ok) break;
    try {
      const next = dec.decode(Uint8Array.from(bytes));
      if (!next || next === cur) break;
      cur = next;
    } catch {
      break;
    }
  }
  return cur;
}

export function formatDisplayUrl(rawUrl: string): string {
  const clean = repairMojibake(rawUrl || '');
  if (!clean || clean === NEWTAB || clean.startsWith('enzli://')) return clean;
  try {
    return decodeURI(clean);
  } catch {
    return clean;
  }
}

export function isInternalUrl(url: string): boolean {
  return url.startsWith('enzli://');
}

export function isSearchInput(raw: string): boolean {
  const v = raw.trim();
  if (!v || v === NEWTAB || v.startsWith('enzli://')) return false;
  if (/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(v)) return false;
  if (!v.includes(' ') && (v.includes('.') || v.startsWith('localhost'))) {
    return false;
  }
  return true;
}

export function buildSearchUrl(query: string): string {
  const id = localStorage.getItem('enzli.engine') || 'ddg';
  const enc = encodeURIComponent(query);
  if (id === 'custom') {
    const tpl = (localStorage.getItem('enzli.custom_search') || '').trim();
    if (tpl) {
      if (tpl.includes('%s')) return tpl.replace(/%s/g, enc);
      const sep = tpl.includes('?') ? '&q=' : '?q=';
      return `${tpl}${sep}${enc}`;
    }
  }
  const e = ENGINES.find(x => x.id === id) ?? ENGINES[0];
  const u = new URL(`https://${e.host}${e.path}`);
  u.searchParams.set(e.key, query);
  return u.toString();
}

export function cleanTrackingUrl(rawUrl: string): string {
  if (localStorage.getItem('enzli.strip_utm') !== '1') return rawUrl;
  try {
    const u = new URL(rawUrl);
    const bad = ['yclid', 'gclid', 'fbclid', '_openstat', 'mc_eid', 'igshid', 'ysclid'];
    for (const k of [...u.searchParams.keys()]) {
      if (k.toLowerCase().startsWith('utm_') || bad.includes(k.toLowerCase())) {
        u.searchParams.delete(k);
      }
    }
    return u.toString();
  } catch {
    return rawUrl;
  }
}

export function toUrl(raw: string): string {
  const value = raw.trim();
  if (!value || value === NEWTAB) return NEWTAB;
  if (value.startsWith('enzli://')) return value.toLowerCase();
  if (/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(value)) return cleanTrackingUrl(value);
  if (!value.includes(' ') && (value.includes('.') || value.startsWith('localhost'))) {
    return cleanTrackingUrl(`https://${value}`);
  }
  return buildSearchUrl(value);
}

export function hostOf(url: string): string {
  if (url === SETTINGS_URL) return 'Настройки';
  if (url === BOOKMARKS_URL) return 'Закладки';
  if (url === EXTENSIONS_URL) return 'Расширения';
  if (url === HISTORY_URL) return 'История';
  if (url === DOWNLOADS_URL) return 'Загрузки';
  try { return new URL(url).hostname; } catch { return ''; }
}



const icoMem: Record<string, string> = (() => {
  try { return JSON.parse(localStorage.getItem('enzli.ico_cache') || '{}'); }
  catch { return {}; }
})();

const ddgIco = (h: string) => {
  const u = new URL('https://duckduckgo.com');
  u.pathname = '/ip3/' + encodeURIComponent(h) + '.ico';
  return u.toString();
};

const googleIco = (h: string) => {
  const u = new URL('https://google.com');
  u.pathname = '/s2/favicons';
  u.searchParams.set('domain', h);
  u.searchParams.set('sz', '64');
  return u.toString();
};

export function EnzliShieldLogo({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 1024 1024" className={className} fill="currentColor">
      <path d="M210 128h604c34 0 56 26 56 60v130H436c-34 0-62 24-62 54s28 54 62 54h434v136H436c-34 0-62 24-62 54s28 54 62 54h404c-48 130-164 236-306 290-14 5-30 5-44 0-198-76-336-248-336-454V188c0-34 22-60 56-60z" />
    </svg>
  );
}

export function Favicon({
  url, className = 'w-4 h-4'
}: { url: string; className?: string }) {
  const host = hostOf(url);
  const [src, setSrc] = useState<string>(() => (host ? icoMem[host] || '' : ''));
  const [step, setStep] = useState(0);

  useEffect(() => {
    setStep(0);
    if (!host) { setSrc(''); return; }
    if (icoMem[host]) { setSrc(icoMem[host]); return; }
    let dead = false;
    invoke<string | null>('get_site_icon', { domain: host })
      .then(data => {
        if (dead) return;
        if (data) {
          icoMem[host] = data;
          try { localStorage.setItem('enzli.ico_cache', JSON.stringify(icoMem)); }
          catch {}
          setSrc(data);
        } else {
          setSrc(ddgIco(host));
        }
      })
      .catch(() => { if (!dead) setSrc(ddgIco(host)); });
    return () => { dead = true; };
  }, [host]);

  if (url === NEWTAB) return <EnzliShieldLogo className={`${className} text-(--a)`} />;
  if (url === SETTINGS_URL) return <Settings className={`${className} text-(--a)`} />;
  if (url === BOOKMARKS_URL) return <Bookmark className={`${className} text-(--a)`} />;
  if (url === EXTENSIONS_URL) return <Blocks className={`${className} text-(--a)`} />;
  if (url === HISTORY_URL) return <History className={`${className} text-(--a)`} />;
  if (url === DOWNLOADS_URL) return <Download className={`${className} text-(--a)`} />;
  if (!host || step >= 2 || !src) {
    return <Compass className={`${className} text-zinc-400`} />;
  }
  return (
    <img
      src={src} alt=""
      onError={() => {
        if (step === 0) { setStep(1); setSrc(googleIco(host)); }
        else { setStep(2); }
      }}
      className={`${className} rounded-xs object-contain`}
    />
  );
}



export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function saveJson(key: string, val: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}
export function ObsidianShard({ active }: { active: boolean }) {
  return (
    <EnzliShieldLogo className={`w-3.5 h-3.5 transition ${active ? 'text-(--a)' : 'text-zinc-400 opacity-75'}`} />
  );
}
export interface TabFolder {
  id: string;
  name: string;
  color: string;
  collapsed?: boolean;
  icon?: string;
}

export const FOLDER_COLORS = [
  { id: 'accent', hex: 'var(--a)', label: 'Акцент' },
  { id: 'emerald', hex: '#10b981', label: 'Изумруд' },
  { id: 'sky', hex: '#38bdf8', label: 'Небо' },
  { id: 'amber', hex: '#f59e0b', label: 'Янтарь' },
  { id: 'rose', hex: '#f43f5e', label: 'Роза' },
  { id: 'violet', hex: '#a855f7', label: 'Фиолет' },
];

export interface Tab { id: string; title: string; url: string; folderId?: string; }
export const isWeb = (u: string) => /^https?:\/\//i.test(u);
export const FOLDER_ICON_LIST = [
  { id: 'grid', label: 'Сетка сайтов', Icon: LayoutGrid },
  { id: 'folder', label: 'Папка', Icon: Folder },
  { id: 'film', label: 'Кино и видео', Icon: Film },
  { id: 'work', label: 'Работа', Icon: Briefcase },
  { id: 'game', label: 'Игры', Icon: Gamepad2 },
  { id: 'music', label: 'Музыка', Icon: Music },
  { id: 'study', label: 'Учёба', Icon: GraduationCap },
  { id: 'code', label: 'Разработка', Icon: Code2 },
  { id: 'shop', label: 'Покупки', Icon: ShoppingBag },
  { id: 'fav', label: 'Важное', Icon: Heart },
];

export function renderFolderGlyph(iconId: string | undefined, color: string, folderTabs: Tab[]) {
  const id = iconId || 'grid';
  if (id === 'grid') {
    return (
      <div className="w-3.5 h-3.5 grid grid-cols-2 gap-[1px] rounded-[3px] overflow-hidden bg-black/40 p-[1px] shrink-0">
        {folderTabs.slice(0, 4).map(ft => (
          <Favicon key={ft.id} url={ft.url} className="w-full h-full" />
        ))}
      </div>
    );
  }
  const found = FOLDER_ICON_LIST.find(x => x.id === id) || FOLDER_ICON_LIST[1];
  const Ic = found.Icon;
  return <Ic className="w-3.5 h-3.5 shrink-0" style={{ color }} />;
}
