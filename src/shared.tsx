import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import {
  Bookmark, Blocks, Compass, Download, History, Settings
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
export interface Tab { id: string; title: string; url: string; }
export const isWeb = (u: string) => /^https?:\/\//i.test(u);