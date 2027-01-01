import { invoke } from '@tauri-apps/api/core';
import { syncActiveTheme } from './themes';

const SKIP_KEYS = new Set(['enzli.open_edit', 'enzli.history']);

export function collectAllEnzliSettings(): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k || !k.startsWith('enzli.') || SKIP_KEYS.has(k)) continue;
    const v = localStorage.getItem(k);
    if (v !== null) out[k] = v;
  }
  return out;
}

// Свои у каждого окна: не синхронизируются через settings.json
const LOCAL_KEYS = new Set(['enzli.session_tabs', 'enzli.session_idx', 'enzli.split_ratio']);

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let installed = false;
let base: Record<string, string> | null = null;
let queue: Promise<boolean> = Promise.resolve(false);

// Трёхсторонний merge: изменённое в этом окне уходит на диск, изменённое другими окнами приходит сюда
async function syncOnce(): Promise<boolean> {
  const raw = await invoke<string>('load_settings_file');
  const disk: Record<string, string> = raw && raw.trim() ? JSON.parse(raw) : {};
  const local = collectAllEnzliSettings();
  const first = base === null;
  const prev = base ?? {};
  const next: Record<string, string> = { ...disk };
  let pulled = false;
  let pushed = false;
  let zoomPulled = false;
  for (const k of new Set([...Object.keys(disk), ...Object.keys(local), ...Object.keys(prev)])) {
    if (!k.startsWith('enzli.') || SKIP_KEYS.has(k) || LOCAL_KEYS.has(k)) continue;
    const mine: string | undefined = local[k];
    const theirs: string | undefined = typeof disk[k] === 'string' ? disk[k] : undefined;
    if (!first && mine !== prev[k]) {
      if (mine === theirs) continue;
      if (mine === undefined) delete next[k];
      else next[k] = mine;
      pushed = true;
    } else if (first ? theirs !== undefined && theirs !== mine : theirs !== prev[k]) {
      if (theirs === undefined) localStorage.removeItem(k);
      else localStorage.setItem(k, theirs);
      pulled = true;
      if (k === 'enzli.ui_zoom') zoomPulled = true;
    }
  }
  if (pushed) await invoke('save_settings_file', { json: JSON.stringify(next, null, 2) });
  base = next;
  if (pulled) {
    syncActiveTheme();
    if (zoomPulled) invoke('set_ui_zoom', { zoom: Number(localStorage.getItem('enzli.ui_zoom') || '1') || 1 }).catch(() => {});
    window.dispatchEvent(new Event('enzli-ui-change'));
  }
  return pulled;
}

function sync(): Promise<boolean> {
  queue = queue.then(syncOnce).catch(() => false);
  return queue;
}

export function scheduleSettingsPersist() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { if (base) sync(); }, 250);
}

export function flushSettingsNow(): Promise<boolean> {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  return sync();
}

export function sanitizeStorageOnBoot(): void {
  const safeArray = <T>(key: string, valid: (item: any) => boolean): T[] => {
    const rawVal = localStorage.getItem(key);
    if (!rawVal) return [];
    try {
      const parsed = JSON.parse(rawVal);
      if (!Array.isArray(parsed)) {
        localStorage.setItem(key, '[]');
        return [];
      }
      const clean = parsed.filter(valid);
      if (clean.length !== parsed.length) {
        localStorage.setItem(key, JSON.stringify(clean));
      }
      return clean;
    } catch {
      localStorage.setItem(key, '[]');
      return [];
    }
  };

  const validNodes = safeArray<any>(
    'enzli.vless_nodes',
    n => n && typeof n.id === 'string' && typeof n.host === 'string' && n.host.trim().length > 0 && Number.isInteger(Number(n.port)) && Number(n.port) >= 1 && Number(n.port) <= 65535 && typeof n.raw === 'string'
  );
  safeArray<any>(
    'enzli.vless_subs',
    s => s && typeof s.id === 'string' && typeof s.url === 'string' && s.url.trim().length > 0
  );
  safeArray<any>('enzli.bookmarks', b => b && typeof b.url === 'string');
  safeArray<any>('enzli.chrome_exts', e => e && typeof e.path === 'string');
  safeArray<string>('enzli.vpn_apps', a => typeof a === 'string' && a.trim().length > 0);
  safeArray<string>('enzli.route_domains', d => typeof d === 'string' && d.trim().length > 0);

  const actId = localStorage.getItem('enzli.vless_active_id') || '';
  if (actId && validNodes.length > 0 && !validNodes.some(n => n.id === actId)) {
    localStorage.removeItem('enzli.vless_active_id');
  }
}

export function installSettingsPersistence() {
  if (installed) return;
  installed = true;
  sanitizeStorageOnBoot();
  const origSet = localStorage.setItem.bind(localStorage);
  const origRem = localStorage.removeItem.bind(localStorage);

  localStorage.setItem = (k: string, v: string) => {
    origSet(k, v);
    if (k.startsWith('enzli.') && !SKIP_KEYS.has(k)) scheduleSettingsPersist();
  };
  localStorage.removeItem = (k: string) => {
    origRem(k);
    if (k.startsWith('enzli.') && !SKIP_KEYS.has(k)) scheduleSettingsPersist();
  };
  window.addEventListener('enzli-ui-change', scheduleSettingsPersist);
  window.addEventListener('focus', () => { if (base) sync(); });
  setInterval(() => { if (base) sync(); }, 1500);
}

export function restoreSettingsFromDisk(): Promise<boolean> {
  return sync();
}

export async function exportProfileBackup(): Promise<boolean> {
  const bundle = {
    app: 'Enzli Browser',
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: collectAllEnzliSettings(),
  };
  return invoke<boolean>('export_settings_backup', { json: JSON.stringify(bundle, null, 2) });
}

export async function importProfileBackup(): Promise<boolean> {
  const raw = await invoke<string | null>('import_settings_backup');
  if (!raw) return false;
  const parsed = JSON.parse(raw);
  const map = parsed?.settings && typeof parsed.settings === 'object' ? parsed.settings : parsed;
  if (!map || typeof map !== 'object') throw new Error('Неверный формат файла бэкапа');
  for (const [k, v] of Object.entries(map)) {
    if (k.startsWith('enzli.') && typeof v === 'string') {
      localStorage.setItem(k, v);
    }
  }
  syncActiveTheme();
  const z = Number(localStorage.getItem('enzli.ui_zoom') || '1');
  invoke('set_ui_zoom', { zoom: z || 1 }).catch(() => {});
  window.dispatchEvent(new Event('enzli-ui-change'));
  scheduleSettingsPersist();
  return true;
}
