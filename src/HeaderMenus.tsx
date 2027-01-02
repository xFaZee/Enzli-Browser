import { getAllThemes } from './themes';
import React, { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { emit, listen } from '@tauri-apps/api/event';
import {
  Bookmark, Bot, ChevronDown, ChevronRight, Download, Globe2, Play, Power, Search,
  Folder, FolderPlus, Puzzle, X
} from 'lucide-react';
import {
  BOOKMARKS_URL, DOWNLOADS_URL, EXTENSIONS_URL, SETTINGS_URL,
  NEWTAB, Favicon, Tab, loadJson, renderFolderGlyph, saveJson
} from './shared';
import { SavedSubscription, VlessNode, buildBypassString, buildXrayConfig, formatSubUserinfo, pingNodesBatch, setCachedVlessNodes, sourceOf } from './vless';
import { flushSettingsNow } from './settingsStore';

const fmtB = (b: number) => {
  if (!b || b <= 0) return '';
  if (b < 1048576) return `${(b / 1024).toFixed(0)} КБ`;
  if (b < 1073741824) return `${(b / 1048576).toFixed(1)} МБ`;
  return `${(b / 1073741824).toFixed(2)} ГБ`;
};

export function BookmarksPanel({ onClose, onOpenUrl }: { onClose: () => void; onOpenUrl: (u: string) => void }) {
  const [bms, setBms] = useState<any[]>(() => loadJson('enzli.bookmarks', []));
  const [folders, setFolders] = useState<string[]>(() => loadJson('enzli.bm_folders', []));
  const [openF, setOpenF] = useState<Record<string, boolean>>({});
  const [addingF, setAddingF] = useState(false);
  const [fName, setFName] = useState('');
  const [dragUrl, setDragUrl] = useState<string | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number; title: string } | null>(null);
  const [overFld, setOverFld] = useState<string | null>(null);

  useEffect(() => {
    const reload = () => {
      setBms(loadJson('enzli.bookmarks', []));
      setFolders(loadJson('enzli.bm_folders', []));
    };
    const un = listen('overlay-header-popup', reload);
    window.addEventListener('storage', reload);
    return () => { un.then(f => f()); window.removeEventListener('storage', reload); };
  }, []);

  const moveBm = (u: string, fld: string) => {
    const next = bms.map((b: any) => (b.url === u ? { ...b, folder: fld } : b));
    setBms(next); saveJson('enzli.bookmarks', next);
    if (fld) setOpenF(p => ({ ...p, [fld]: true }));
    setDragUrl(null); setDragPos(null); setOverFld(null);
  };

  useEffect(() => {
    if (!dragUrl) return;
    const onM = (e: MouseEvent) => setDragPos(p => (p ? { ...p, x: e.clientX, y: e.clientY } : null));
    const onU = () => {
      if (dragUrl && overFld !== null) moveBm(dragUrl, overFld === '__root__' ? '' : overFld);
      setDragUrl(null); setDragPos(null); setOverFld(null);
    };
    window.addEventListener('mousemove', onM);
    window.addEventListener('mouseup', onU);
    return () => { window.removeEventListener('mousemove', onM); window.removeEventListener('mouseup', onU); };
  }, [dragUrl, overFld]);

  const addFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const n = fName.trim();
    if (!n) return;
    if (!folders.includes(n)) {
      const next = [...folders, n];
      setFolders(next); saveJson('enzli.bm_folders', next);
    }
    setOpenF(p => ({ ...p, [n]: true }));
    setFName(''); setAddingF(false);
  };

  const delFolder = (n: string) => {
    const nf = folders.filter(f => f !== n);
    setFolders(nf); saveJson('enzli.bm_folders', nf);
    const nb = bms.map((b: any) => (b.folder === n ? { ...b, folder: '' } : b));
    setBms(nb); saveJson('enzli.bookmarks', nb);
  };

  const delBm = (u: string) => {
    const next = bms.filter((b: any) => b.url !== u);
    setBms(next); saveJson('enzli.bookmarks', next);
  };

  return (
    <div className="enzli-pop-in w-full h-full rounded-xl bg-[#0d0d13] border border-(--a)/45 shadow-[0_14px_38px_rgba(0,0,0,0.75),0_0_22px_color-mix(in_srgb,var(--a)_20%,transparent)] overflow-hidden flex flex-col relative">
      <div className="px-3 py-2 border-b border-zinc-800/80 flex items-center justify-between gap-2 shrink-0">
        <span className="text-[11px] font-medium text-zinc-200">Закладки ({bms.length})</span>
        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => setAddingF(v => !v)} className="h-6 px-2 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] text-zinc-200 flex items-center gap-1 cursor-pointer">
            <FolderPlus className="w-3 h-3 text-(--a)" /> Папка
          </button>
          <button type="button" onClick={() => { onClose(); onOpenUrl(BOOKMARKS_URL); }} className="h-6 px-2 rounded border border-zinc-800 text-[10px] text-zinc-400 hover:text-white cursor-pointer">Все</button>
        </div>
      </div>
      {addingF && (
        <form onSubmit={addFolder} className="p-2 bg-(--bg-main)/90 border-b border-zinc-800/80 flex gap-1.5 shrink-0">
          <input autoFocus value={fName} onChange={e => setFName(e.target.value)} placeholder="Имя папки..." className="flex-1 h-7 px-2 rounded bg-[#14141c] border border-zinc-800 text-xs text-white outline-none" />
          <button type="submit" className="h-7 px-2.5 rounded bg-(--a) text-black font-medium text-[11px] cursor-pointer">ОК</button>
        </form>
      )}
      <div onMouseOver={e => { if (dragUrl && !(e.target as HTMLElement).closest('[data-bm-folder]')) setOverFld('__root__'); }} className="flex-1 overflow-y-auto divide-y divide-zinc-800/50 select-none">
        {dragUrl && (
          <div onMouseEnter={() => setOverFld('__root__')} onMouseUp={() => moveBm(dragUrl, '')}
            className={`px-3 py-1.5 text-[11px] text-center border-b border-dashed ${overFld === '__root__' ? 'bg-(--a)/25 border-(--a) text-white' : 'border-zinc-700 text-zinc-400'}`}>
            Перетащите сюда, чтобы вынести из папки
          </div>
        )}
        {folders.map(f => {
          const items = bms.filter((b: any) => b.folder === f);
          const isO = openF[f] ?? true;
          return (
            <div key={f} data-bm-folder={f} onMouseEnter={e => { if (dragUrl) { e.stopPropagation(); setOverFld(f); } }} onMouseUp={e => { if (dragUrl) { e.stopPropagation(); moveBm(dragUrl, f); } }} className={dragUrl && overFld === f ? 'bg-(--a)/25 ring-1 ring-inset ring-(--a)' : 'bg-[#0b0b10]'}>
              <div className="flex items-center justify-between px-3 py-1.5 hover:bg-zinc-900/80 gap-1">
                <button type="button" onClick={() => setOpenF(p => ({ ...p, [f]: !isO }))} className="flex items-center gap-1.5 text-xs text-zinc-200 font-medium flex-1 text-left cursor-pointer min-w-0">
                  {isO ? <ChevronDown className="w-3 h-3 shrink-0" /> : <ChevronRight className="w-3 h-3 shrink-0" />}
                  <Folder className="w-3.5 h-3.5 text-(--a) shrink-0" />
                  <span className="truncate">{f}</span>
                  <span className="text-[10px] text-zinc-500">({items.length})</span>
                </button>
                <button type="button" onClick={() => delFolder(f)} className="text-zinc-600 hover:text-red-400 p-0.5 cursor-pointer"><X className="w-3 h-3" /></button>
              </div>
              {isO && (
                <div className="pl-5 pr-2 pb-1 space-y-0.5">
                  {items.map((b: any, i: number) => (
                    <div key={b.id || i} onMouseDown={e => { if (e.button === 0) { e.preventDefault(); setDragUrl(b.url); setDragPos({ x: e.clientX, y: e.clientY, title: b.title || b.url }); } }} className="flex items-center justify-between gap-2 px-2 py-1 rounded hover:bg-zinc-800/70 cursor-grab">
                      <button type="button" onClick={() => { if (!dragPos) { onClose(); onOpenUrl(b.url); } }} className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer">
                        <Favicon url={b.url} className="w-3.5 h-3.5 shrink-0" />
                        <span className="text-xs text-zinc-300 truncate">{b.title || b.url}</span>
                      </button>
                      <button type="button" onMouseDown={e => e.stopPropagation()} onClick={() => delBm(b.url)} className="text-zinc-600 hover:text-red-400 p-0.5 shrink-0"><X className="w-3 h-3" /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
        {bms.filter((b: any) => !b.folder || !folders.includes(b.folder)).map((b: any, i: number) => (
          <div key={b.id || i} onMouseDown={e => { if (e.button === 0) { e.preventDefault(); setDragUrl(b.url); setDragPos({ x: e.clientX, y: e.clientY, title: b.title || b.url }); } }} className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-zinc-900/70 cursor-grab">
            <button type="button" onClick={() => { if (!dragPos) { onClose(); onOpenUrl(b.url); } }} className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer">
              <Favicon url={b.url} className="w-3.5 h-3.5 shrink-0" />
              <span className="text-xs text-zinc-200 truncate">{b.title || b.url}</span>
            </button>
            <button type="button" onMouseDown={e => e.stopPropagation()} onClick={() => delBm(b.url)} className="text-zinc-600 hover:text-red-400 p-0.5 shrink-0"><X className="w-3 h-3" /></button>
          </div>
        ))}
      </div>
      {dragPos && (
        <div style={{ left: dragPos.x + 12, top: dragPos.y + 12 }} className="fixed pointer-events-none z-[9999] px-2.5 py-1 rounded-md bg-(--a) text-black text-[11px] font-medium shadow-xl max-w-[200px] truncate">
          {dragPos.title}
        </div>
      )}
    </div>
  );
}

export function BookmarksDropdown({ openMenu, onToggle }: { openMenu: boolean; onToggle: (rect: DOMRect) => void }) {
  return (
    <button
      type="button"
      onClick={e => onToggle(e.currentTarget.getBoundingClientRect())}
      title="Закладки"
      className={`w-7 h-7 rounded flex items-center justify-center cursor-pointer ${openMenu ? 'bg-(--a)/20 text-white border border-(--a)/60' : 'text-zinc-400 hover:bg-zinc-800/80 hover:text-white'}`}
    >
      <Bookmark className="w-3.5 h-3.5" />
    </button>
  );
}
export function DownloadsPanel({ onCloseAll, onOpenUrl }: { onCloseAll: () => void; onOpenUrl: (u: string) => void }) {
  const [dls, setDls] = useState<any[]>(() => loadJson('enzli.downloads', []));
  useEffect(() => {
    const iv = setInterval(() => {
      invoke<any[]>('get_downloads').then(l => { if (Array.isArray(l)) { setDls(l); saveJson('enzli.downloads', l); } }).catch(() => {});
    }, 800);
    return () => clearInterval(iv);
  }, []);
  return (
    <div className="enzli-pop-in w-full h-full rounded-xl bg-[#0d0d13] border border-(--a)/45 shadow-[0_14px_38px_rgba(0,0,0,0.75),0_0_22px_color-mix(in_srgb,var(--a)_20%,transparent)] overflow-hidden flex flex-col">
      <div className="px-3 py-2 border-b border-zinc-800/80 flex items-center justify-between shrink-0">
        <span className="text-[11px] font-medium text-zinc-200">Загрузки ({dls.length})</span>
        <button type="button" onClick={() => { onCloseAll(); onOpenUrl(DOWNLOADS_URL); }} className="h-6 px-2 rounded border border-zinc-800 text-[10px] text-zinc-400 hover:text-white cursor-pointer">Все загрузки</button>
      </div>
      <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/60">
        {dls.length === 0 ? <div className="px-3 py-6 text-center text-xs text-zinc-500">Загрузок пока нет</div> : dls.slice(0, 15).map((d: any) => {
          const pct = d.total > 0 ? Math.min(100, Math.round((d.received / d.total) * 100)) : 0;
          return (
            <div key={d.id} className="px-3 py-2.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs text-zinc-200 truncate">{d.name}</div>
                <div className="flex items-center gap-1 shrink-0">
                  {d.status === 'loading' ? <button type="button" onClick={() => invoke('cancel_download', { id: d.id }).catch(() => {})} className="h-5 px-2 rounded bg-red-500/20 text-[10px] text-red-300 cursor-pointer">Отмена</button>
                  : d.path && d.status === 'done' ? <button type="button" onClick={() => invoke('open_path_in_explorer', { path: d.path }).catch(() => {})} className="h-5 px-2 rounded bg-zinc-800 text-[10px] text-zinc-200 cursor-pointer">В папке</button> : null}
                  <button type="button" onClick={() => { invoke('remove_download_item', { id: d.id }).catch(() => {}); const n = dls.filter((x: any) => x.id !== d.id); setDls(n); saveJson('enzli.downloads', n); }} className="text-zinc-500 hover:text-red-400 p-0.5"><X className="w-3 h-3" /></button>
                </div>
              </div>
              {d.status === 'loading' && <div className="w-full h-1.5 rounded-full bg-zinc-800"><div style={{ width: `${d.total > 0 ? pct : 35}%` }} className="h-full bg-(--a) rounded-full" /></div>}
              <div className="flex justify-between text-[10px] text-zinc-400">
                <span>{d.status === 'loading' ? `${pct}% · ${fmtB(d.received)} / ${fmtB(d.total)}` : d.status === 'canceled' ? 'Отменено' : `Готово · ${fmtB(d.total)}`}</span>
                <span>{d.status === 'loading' && d.speed ? d.speed : d.time}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
export function ExtensionsPanelPopup({ activeUrl = '', onCloseAll, onOpenUrl, onSetExtPopup }: { activeUrl?: string; onCloseAll: () => void; onOpenUrl: (u: string) => void; onSetExtPopup: (n: string) => void }) {
  const [exts, setExts] = useState<any[]>(() => loadJson('enzli.chrome_exts', []));
  const [zap, setZap] = useState<{ installed: boolean; running: boolean; presets: string[]; version?: string }>({ installed: false, running: false, presets: [], version: '' });
  const [zapPreset, setZapPreset] = useState(() => localStorage.getItem('enzli.zapret_preset') || 'general.bat');
  const [zapBusy, setZapBusy] = useState(false);
  const [zapExcl, setZapExcl] = useState(() => localStorage.getItem('enzli.zapret_exclude') === '1');
  const [shield, setShield] = useState<any>({ enabled: true, rules_count: 0, blocked_total: 0, whitelist: [] });
  const [shieldBusy, setShieldBusy] = useState(false);
  const [curUrl, setCurUrl] = useState(activeUrl);
  const [recon, setRecon] = useState<any>(null);
  const [reconBusy, setReconBusy] = useState(false);
  const [ghost, setGhost] = useState<any>({ enabled: false, persona: 'Ghost #0001' });
  const [burner, setBurner] = useState<any>(null);


  useEffect(() => {
    const refresh = (payload?: any) => { if (activeUrl) setCurUrl(activeUrl);
      if (payload?.activeUrl) setCurUrl(payload.activeUrl);
      setExts(loadJson('enzli.chrome_exts', []));
      setZapExcl(localStorage.getItem('enzli.zapret_exclude') === '1');
      invoke<any>('zapret_status').then(s => { if (s) setZap(s); }).catch(() => {});
      invoke<any>('shield_stats').then(s => { if (s) setShield(s); }).catch(() => {});
      invoke<any>('ghost_status').then(g => { if (g) setGhost(g); }).catch(() => {});
      invoke<any>('burner_status').then(b => { if (b) setBurner(b); }).catch(() => {});
    };
    refresh();
    const un = listen<any>('overlay-header-popup', e => refresh(e.payload));
    return () => { un.then(f => f()); };
  }, []);

  const shownExts = exts.filter((x: any) => x.pinned !== false);
  return (
    <div className="enzli-pop-in w-full h-full rounded-xl bg-[#0d0d13] border border-(--a)/45 shadow-[0_14px_38px_rgba(0,0,0,0.75),0_0_22px_color-mix(in_srgb,var(--a)_20%,transparent)] overflow-hidden flex flex-col">
      <div className="px-3 py-2 border-b border-zinc-800/80 flex items-center justify-between shrink-0">
        <span className="text-[11px] font-medium text-zinc-200">Расширения ({exts.length})</span>
        <button type="button" onClick={() => { onCloseAll(); onOpenUrl(EXTENSIONS_URL); }} className="h-6 px-2 rounded border border-zinc-800 text-[10px] text-zinc-400 hover:text-white cursor-pointer">Управление</button>
      </div>
      <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/60">
                        
        {localStorage.getItem('enzli.pin_ai') === '1' && (
          <div className="p-3 bg-(--bg-card)/90 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-medium text-zinc-100">Enzli <span className="text-(--a)">AI Core</span></div>
              <div className="text-[10px] text-zinc-400 truncate">Пересказ, перевод, поиск и расчёты</div>
            </div>
            <button
              type="button"
              onClick={() => {
                onCloseAll();
                const next = localStorage.getItem('enzli.ai_open') === '1' ? '0' : '1';
                localStorage.setItem('enzli.ai_open', next);
                window.dispatchEvent(new Event('enzli-ui-change'));
              }}
              className="h-7 px-2.5 rounded-lg bg-(--a) text-black font-semibold text-[11px] cursor-pointer shrink-0"
            >
              Чат
            </button>
          </div>
        )}

        {localStorage.getItem('enzli.pin_burner') === '1' && (
          <div className="p-3 bg-(--bg-card)/90 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-medium text-zinc-100">Enzli <span className="text-(--a)">Burner Mail</span></div>
              <div className="text-[10px] text-zinc-400 truncate font-mono">{burner?.email || 'Временная почта и коды'}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                onCloseAll();
                const tid = localStorage.getItem('enzli.theme_id') || 'obsidian';
                const th = getAllThemes().find(t => t.id === tid) || getAllThemes()[0];
                const accent = localStorage.getItem('enzli.accent') || th?.accent || '#8b5cf6';
                const bgCard = th?.bgCard || '#110e20';
                const bgMain = th?.bgMain || '#06050d';
                invoke('open_burner_popup', { accent, bgCard, bgMain }).catch(() => {});
                onSetExtPopup('Enzli Burner Mail');
              }}
              className="text-[10px] px-2.5 py-1 rounded bg-(--a)/15 text-(--a) border border-(--a)/30 hover:bg-(--a) hover:text-black font-medium shrink-0 cursor-pointer transition-colors"
            >
              Открыть
            </button>
          </div>
        )}
        {localStorage.getItem('enzli.pin_ghost') === '1' && (
          <div className="p-3 bg-(--bg-card)/90 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-medium text-zinc-100">Ghost <span className="text-(--a)">Identity</span></div>
              <div className="text-[10px] text-zinc-400 truncate font-mono">{ghost.enabled ? ghost.persona : 'Спуфинг отпечатков выкл'}</div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  const next = await invoke<any>('ghost_toggle', { enabled: !ghost.enabled }).catch(() => null);
                  if (next) setGhost(next);
                }}
                className={`h-6 px-2 rounded text-[10px] font-medium cursor-pointer ${ghost.enabled ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50' : 'bg-zinc-800 text-zinc-400'}`}
              >
                {ghost.enabled ? 'Вкл' : 'Выкл'}
              </button>
              <button
                type="button"
                title="Сменить личность (Canvas/WebGL/UA)"
                onClick={async () => {
                  const next = await invoke<any>('ghost_rotate').catch(() => null);
                  if (next) setGhost(next);
                }}
                className="h-6 px-2 rounded bg-(--a) text-black font-medium text-[10px] cursor-pointer"
              >
                Маска
              </button>
            </div>
          </div>
        )}
        {localStorage.getItem('enzli.pin_osint') === '1' && (
          <div className="p-3 bg-(--bg-card)/90 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-medium text-zinc-100">OSINT & Recon <span className="text-(--a)">Radar</span></div>
                <div className="text-[10px] text-zinc-400 truncate">{curUrl.startsWith('http') ? curUrl : 'Откройте любой сайт'}</div>
              </div>
              <button
                type="button"
                disabled={reconBusy || !curUrl.startsWith('http')}
                onClick={async () => {
                  setReconBusy(true);
                  try {
                    const r = await invoke<any>('osint_scan_url', { url: curUrl });
                    setRecon(r);
                  } catch {}
                  setReconBusy(false);
                }}
                className="h-6 px-2.5 rounded bg-(--a) text-black font-medium text-[10px] shrink-0 cursor-pointer disabled:opacity-40"
              >
                {reconBusy ? 'Скан...' : 'Пробить'}
              </button>
            </div>
            {recon && (
              <div className="p-2 rounded bg-[#08080c] border border-zinc-800 space-y-1 text-[10px] font-mono">
                <div className="flex justify-between"><span className="text-zinc-500">IP:</span><span className="text-emerald-300">{recon.ips?.[0] || '—'} ({recon.ping_ms}ms)</span></div>
                <div className="flex justify-between"><span className="text-zinc-500">GEO/ASN:</span><span className="text-zinc-200 truncate max-w-[175px]">{[recon.country, recon.isp].filter(Boolean).join(' · ') || '—'}</span></div>
                <div className="flex justify-between"><span className="text-zinc-500">STACK/WAF:</span><span className="text-(--a)">{[recon.waf_cdn, recon.server, recon.powered_by].filter(Boolean).join(' / ') || 'Скрыто'}</span></div>
                <div className="flex justify-between"><span className="text-zinc-500">SEC GRADE:</span><span className={recon.sec_grade === 'A+' || recon.sec_grade === 'B' ? 'text-emerald-400' : 'text-amber-400'}>{recon.sec_grade} ({(recon.sec_headers || []).join(', ') || 'Нет'})</span></div>
                {recon.dns_ns?.length > 0 && <div className="text-zinc-400 truncate">NS: {recon.dns_ns.join(', ')}</div>}
                {recon.dns_mx?.length > 0 && <div className="text-zinc-400 truncate">MX: {recon.dns_mx.join(', ')}</div>}
              </div>
            )}
          </div>
        )}
        {localStorage.getItem('enzli.pin_shield') !== '0' && (() => {
          let curHost = '';
          try { if (curUrl.startsWith('http')) curHost = new URL(curUrl).hostname.replace(/^www\./, '').toLowerCase(); } catch {}
          const isPaused = !!curHost && (shield.whitelist || []).some((d: string) => curHost === d || curHost.endsWith('.' + d));
          return (
            <div className="p-3 bg-(--bg-card)/90 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-zinc-100">Enzli Shield <span className="text-(--a)">uBlock</span></div>
                  <div className="text-[10px] text-zinc-400">Блок: <span className="text-white font-mono">{shield.blocked_total}</span> · Правил: <span className="font-mono">{shield.rules_count}</span></div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button type="button" onClick={async () => { const next = !shield.enabled; await invoke('shield_toggle', { enabled: next }).catch(() => {}); localStorage.setItem('enzli.shield_on', next ? '1' : '0'); const s = await invoke<any>('shield_stats').catch(() => null); if (s) setShield(s); }} className={`h-6 px-2 rounded text-[10px] font-medium cursor-pointer ${shield.enabled ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50' : 'bg-zinc-800 text-zinc-400'}`}>{shield.enabled ? 'Вкл' : 'Выкл'}</button>
                  <button type="button" disabled={shieldBusy} onClick={async () => { setShieldBusy(true); await invoke('shield_update_uassets').catch(() => {}); const s = await invoke<any>('shield_stats').catch(() => null); if (s) setShield(s); setShieldBusy(false); }} className="h-6 px-2 rounded bg-(--a) text-black font-medium text-[10px] cursor-pointer">{shieldBusy ? '...' : 'uAssets'}</button>
                </div>
              </div>
              {curHost && (
                <button
                  type="button"
                  onClick={async () => {
                    const wl = await invoke<string[]>('shield_toggle_whitelist', { domain: curHost }).catch(() => null);
                    if (wl) setShield((prev: any) => ({ ...prev, whitelist: wl }));
                  }}
                  className={`w-full h-6 px-2 rounded border text-[10px] flex items-center justify-between cursor-pointer ${isPaused ? 'border-amber-500/50 bg-amber-500/15 text-amber-200' : 'border-zinc-800 bg-[#08080c] text-zinc-300 hover:border-zinc-600'}`}
                >
                  <span className="truncate font-mono">{curHost}</span>
                  <span className="shrink-0 font-medium">{isPaused ? 'Включить защиту' : 'Пауза на сайте'}</span>
                </button>
              )}
            </div>
          );
        })()}
        {localStorage.getItem('enzli.pin_zapret') !== '0' && (
          <div className="p-3 bg-(--bg-card)/90 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-medium text-zinc-100">Zapret Bypass {zap.version && <span className="text-(--a)">v{zap.version}</span>}</div>
                <div className="text-[10px] text-zinc-400">DPI Bypass · <span className="text-zinc-300">{zapExcl ? 'Только браузер' : 'Весь ПК'}</span></div>
              </div>
              {!zap.installed ? (
                <button type="button" disabled={zapBusy} onClick={async () => { setZapBusy(true); const l = await invoke<string[]>('zapret_install').catch(() => []); setZap({ installed: l.length > 0, running: false, presets: l }); setZapBusy(false); }} className="h-6 px-2.5 rounded bg-(--a) text-black font-medium text-[10px] cursor-pointer">{zapBusy ? '...' : 'Установить'}</button>
              ) : (
                <button type="button" onClick={async () => { if (zap.running) { await invoke('zapret_stop'); setZap(z => ({ ...z, running: false })); } else { await invoke('zapret_start', { preset: zapPreset }); setZap(z => ({ ...z, running: true })); } }} className={`h-6 px-2.5 rounded text-[10px] font-medium cursor-pointer ${zap.running ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/50' : 'bg-zinc-800 text-zinc-200'}`}>{zap.running ? 'Активен' : 'Запустить'}</button>
              )}
            </div>
            {zap.installed && zap.presets.length > 0 && (
              <div className="flex gap-1.5">
                <select value={zapPreset} onChange={e => { setZapPreset(e.target.value); localStorage.setItem('enzli.zapret_preset', e.target.value); }} className="w-full h-7 px-2 rounded bg-[#14141c] border border-zinc-800 text-[11px] text-zinc-200 outline-none">
                  {zap.presets.map(pr => <option key={pr} value={pr}>{pr}</option>)}
                </select>
                <button type="button" disabled={zapBusy} onClick={async () => { setZapBusy(true); try { const r = await invoke<any>('zapret_auto_select'); if (r?.preset) { setZapPreset(r.preset); localStorage.setItem('enzli.zapret_preset', r.preset); setZap(z => ({ ...z, running: true })); } } catch {} setZapBusy(false); }} className="h-7 px-2 rounded bg-(--a) text-black font-medium text-[10px] shrink-0 cursor-pointer">{zapBusy ? '...' : 'Авто'}</button>
              </div>
            )}
            {zap.installed && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={zapBusy}
                  onClick={async () => {
                    const next = !zapExcl;
                    setZapExcl(next);
                    localStorage.setItem('enzli.zapret_exclude', next ? '1' : '0');
                    setZapBusy(true);
                    await invoke('zapret_set_exclude', { enabled: next, preset: zapPreset }).catch(() => {});
                    setZapBusy(false);
                  }}
                  className={`flex-1 h-6 px-2 rounded border text-[10px] cursor-pointer ${zapExcl ? 'border-(--a)/50 bg-(--a)/15 text-(--a)' : 'border-zinc-800 bg-[#08080c] text-zinc-300'}`}
                >
                  {zapExcl ? 'Только браузер' : 'Весь ПК'}
                </button>
                <button
                  type="button"
                  disabled={zapBusy}
                  onClick={async () => {
                    setZapBusy(true);
                    try {
                      await invoke('zapret_stop');
                      await invoke('zapret_start', { preset: zapPreset });
                      setZap(z => ({ ...z, running: true }));
                    } catch {}
                    setZapBusy(false);
                  }}
                  className="h-6 px-2 rounded border border-zinc-800 bg-[#08080c] hover:border-(--a) text-[10px] text-zinc-300 shrink-0 cursor-pointer"
                >
                  Переподключить
                </button>
              </div>
            )}
          </div>
        )}
        <div className="px-3 py-1.5 bg-(--bg-main)/90 text-[10px] uppercase tracking-wider text-zinc-500">Сторонние ({shownExts.length})</div>
        {shownExts.length === 0 ? <div className="px-3 py-4 text-center text-xs text-zinc-500">Нет закреплённых</div> : shownExts.map((x: any) => (
          <button key={x.id || x.path} type="button" onClick={async () => { onCloseAll(); let pg = x.popup || ''; if (!pg && x.path) pg = (await invoke<string | null>('get_extension_popup', { path: x.path }).catch(() => null)) || ''; if (x.path && pg) { invoke('open_extension_popup', { path: x.path, page: pg.replace(/^\/+/, ''), extId: x.id || '' }).catch(() => {}); onSetExtPopup(x.name); } else onOpenUrl(EXTENSIONS_URL); }} className="w-full px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-zinc-900/80 text-left cursor-pointer">
            <div className="min-w-0 flex-1"><div className="text-xs text-zinc-200 truncate">{x.name}</div><div className="text-[10px] text-zinc-500">v{x.version || '1.0'}</div></div>
            <span className="text-[10px] px-2 py-0.5 rounded bg-(--a)/15 text-(--a) border border-(--a)/30 shrink-0">Открыть</span>
          </button>
        ))}
      </div>
    </div>
  );
}
export function TabsPanelPopup({ tabs, folders = [], activeId, onCloseAll, onAddTab, onSelectTab, onCloseTab }: any) {
  const [localTabs, setLocalTabs] = useState<Tab[]>(() => (Array.isArray(tabs) ? tabs : []));
  const [localFolders, setLocalFolders] = useState<any[]>(() => (Array.isArray(folders) ? folders : []));
  const [openFolders, setOpenFolders] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    (Array.isArray(folders) ? folders : []).forEach((f: any) => { init[f.id] = true; });
    return init;
  });
  const [dragTabId, setDragTabId] = useState<string | null>(null);
  const [dragPos, setDragPos] = useState<{ x: number; y: number; title: string } | null>(null);
  const [overTarget, setOverTarget] = useState<string | null>(null);

  useEffect(() => {
    setLocalTabs(Array.isArray(tabs) ? tabs : []);
  }, [tabs]);

  useEffect(() => {
    setLocalFolders(Array.isArray(folders) ? folders : []);
    setOpenFolders(prev => {
      const next = { ...prev };
      (Array.isArray(folders) ? folders : []).forEach((f: any) => {
        if (next[f.id] === undefined) next[f.id] = true;
      });
      return next;
    });
  }, [folders]);

  const moveTabToFolder = (tabId: string, folderId: string) => {
    setLocalTabs(prev => prev.map(t => (t.id === tabId ? { ...t, folderId: folderId || undefined } : t)));
    emit('popup-action', { act: 'folder_act', val: { op: 'assign', tabId, folderId, keepOpen: true } }).catch(() => {});
  };

  const startDragTab = (e: React.PointerEvent, tab: Tab) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    const sx = e.clientX, sy = e.clientY;
    let dragging = false;
    let curOver: string | null = null;
    const onMove = (ev: PointerEvent) => {
      if (!(ev.buttons & 1)) { stop(); return; }
      if (!dragging && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 6) {
        dragging = true;
        setDragTabId(tab.id);
      }
      if (dragging) {
        setDragPos({ x: ev.clientX, y: ev.clientY, title: tab.title || 'Новая вкладка' });
        const els = Array.from(document.querySelectorAll<HTMLElement>('[data-drop-folder]'));
        const hit = els.find(el => {
          const r = el.getBoundingClientRect();
          return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom;
        });
        curOver = hit?.dataset.dropFolder ?? null;
        setOverTarget(curOver);
      }
    };
    const stop = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      if (dragging) {
        if (curOver !== null) {
          moveTabToFolder(tab.id, curOver === '__none__' ? '' : curOver);
        }
        setDragTabId(null);
        setDragPos(null);
        setOverTarget(null);
      } else {
        onSelectTab(tab.id);
        onCloseAll();
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
  };

  const validFolderIds = new Set(localFolders.map((f: any) => f.id));
  const looseTabs = localTabs.filter(t => !t.folderId || !validFolderIds.has(t.folderId));

  const renderTabRow = (t: Tab, indent = false) => (
    <div
      key={t.id}
      data-drop-folder={t.folderId && t.id !== dragTabId ? t.folderId : undefined}
      onPointerDown={e => startDragTab(e, t)}
      className={`flex items-center justify-between gap-2 ${indent ? 'pl-6 pr-3' : 'px-3'} py-1.5 text-xs cursor-pointer select-none transition ${dragTabId === t.id ? 'opacity-45' : ''} ${t.id === activeId ? 'bg-(--a)/15 text-white' : 'text-zinc-300 hover:bg-zinc-800/80'}`}
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <Favicon url={t.url} className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate">{t.title || 'Новая вкладка'}</span>
      </div>
      <button
        type="button"
        onMouseDown={e => { e.preventDefault(); e.stopPropagation(); }}
        onClick={e => {
          e.stopPropagation();
          setLocalTabs(prev => prev.filter(x => x.id !== t.id));
          onCloseTab(t.id);
        }}
        className="text-zinc-500 hover:text-red-400 p-0.5 cursor-pointer"
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  );

  return (
    <div className="enzli-pop-in w-full h-full rounded-xl bg-[#0d0d13] border border-(--a)/45 shadow-[0_14px_38px_rgba(0,0,0,0.75),0_0_22px_color-mix(in_srgb,var(--a)_20%,transparent)] overflow-hidden flex flex-col relative">
      <div className="px-3 py-2 border-b border-zinc-800/80 flex items-center justify-between shrink-0">
        <span className="text-[11px] font-medium text-zinc-300">
          Вкладки ({localTabs.length}){localFolders.length > 0 ? ` · Папок: ${localFolders.length}` : ''}
        </span>
        <button type="button" onClick={() => { onCloseAll(); onAddTab(NEWTAB); }} className="text-[10px] px-2 py-0.5 rounded bg-(--a) text-black font-medium cursor-pointer">+ Новая</button>
      </div>

      <div className="flex-1 overflow-y-auto flex flex-col divide-y divide-zinc-800/60">
        {localFolders.map((fld: any) => {
          const fTabs = localTabs.filter(t => t.folderId === fld.id);
          const isOpen = openFolders[fld.id] !== false;
          const isOver = overTarget === fld.id;
          return (
            <div
              key={fld.id}
              style={{ borderLeftWidth: '3px', borderLeftColor: fld.color }}
              className="bg-[#0b0b11] shrink-0"
            >
              <div
                data-drop-folder={fld.id}
                onClick={() => setOpenFolders(p => ({ ...p, [fld.id]: !isOpen }))}
                className={`px-2.5 py-1.5 flex items-center justify-between gap-2 cursor-pointer transition-colors ${isOver ? 'bg-(--a)/25 ring-1 ring-inset ring-white/70' : 'hover:bg-zinc-800/70'}`}
              >
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  {isOpen ? <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />}
                  {renderFolderGlyph(fld.icon, fld.color, fTabs)}
                  <span className="text-[11px] font-semibold text-zinc-100 truncate">{fld.name}</span>
                  <span className="text-[10px] font-mono text-zinc-400 shrink-0">({fTabs.length})</span>
                </div>
                <button
                  type="button"
                  title="Новая вкладка в папке"
                  onClick={e => {
                    e.stopPropagation();
                    emit('popup-action', { act: 'folder_act', val: { op: 'add_in_folder', folderId: fld.id, keepOpen: true } }).catch(() => {});
                  }}
                  className="px-1.5 py-0.5 rounded bg-zinc-800/90 hover:bg-(--a) hover:text-black text-[10px] text-zinc-300 cursor-pointer shrink-0"
                >
                  +
                </button>
              </div>
              {isOpen && (
                <div className="divide-y divide-zinc-800/40 bg-[#0d0d14]/70">
                  {fTabs.map(t => renderTabRow(t, true))}
                </div>
              )}
            </div>
          );
        })}

        <div
          data-drop-folder="__none__"
          className={`flex-1 min-h-[72px] divide-y divide-zinc-800/60 transition-colors ${overTarget === '__none__' ? 'bg-(--a)/15 ring-1 ring-inset ring-(--a)/60' : ''}`}
        >
          {localFolders.length > 0 && (
            <div className="px-3 py-1.5 text-[10px] uppercase tracking-wider text-zinc-500 bg-[#09090e]">
              {dragTabId ? 'Отпустите здесь, чтобы убрать из папки' : `Без папки (${looseTabs.length})`}
            </div>
          )}
          {looseTabs.map(t => renderTabRow(t, false))}
        </div>
      </div>

      {dragPos && (
        <div
          style={{ left: dragPos.x + 10, top: dragPos.y + 10, zIndex: 99 }}
          className="fixed pointer-events-none px-2 py-1 rounded-md bg-[#161622] border border-(--a) text-[10.5px] text-white shadow-xl max-w-[180px] truncate"
        >
          {dragPos.title}
        </div>
      )}
    </div>
  );
}

export function VpnPanelPopup({ onCloseAll, onOpenUrl, onSyncMain }: { onCloseAll: () => void; onOpenUrl: (u: string) => void; onSyncMain: () => void }) {
  const [nodes, setNodes] = useState<VlessNode[]>(() => {
    try { return JSON.parse(localStorage.getItem('enzli.vless_nodes') || '[]'); } catch { return []; }
  });
  const [subs, setSubs] = useState<SavedSubscription[]>(() => {
    try { return JSON.parse(localStorage.getItem('enzli.vless_subs') || '[]'); } catch { return []; }
  });
  const [activeId, setActiveId] = useState(() => localStorage.getItem('enzli.vless_active_id') || '');
  const [running, setRunning] = useState(false);
  const [svcTab, setSvcTab] = useState<'v2ray' | 'happ'>(() => (localStorage.getItem('enzli.proxy_service') === 'happ' ? 'happ' : 'v2ray'));
  const [subFilter, setSubFilter] = useState('all');
  const [pinging, setPinging] = useState(false);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [connectingId, setConnectingId] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const lockPickRef = React.useRef<{ id: string; until: number }>({ id: '', until: 0 });

  const reload = () => {
    try { setNodes(JSON.parse(localStorage.getItem('enzli.vless_nodes') || '[]')); } catch {}
    try { setSubs(JSON.parse(localStorage.getItem('enzli.vless_subs') || '[]')); } catch {}
    if (Date.now() > lockPickRef.current.until) {
      setActiveId(localStorage.getItem('enzli.vless_active_id') || '');
    }
    invoke<any>('vless_status').then(s => {
      if (!s) return;
      const on = Boolean(s.running);
      if (Date.now() > lockPickRef.current.until || on) {
        setRunning(on);
      }
      if (!on && Date.now() > lockPickRef.current.until && localStorage.getItem('enzli.proxy_service') !== 'socks') {
        localStorage.setItem('enzli.proxy_on', '0');
      }
    }).catch(() => {});
  };

  useEffect(() => {
    reload();
    const un1 = listen('overlay-header-popup', reload);
    const un2 = listen('vpn-state-changed', reload);
    return () => { un1.then(f => f()); un2.then(f => f()); };
  }, []);

  const connectNode = async (node: VlessNode) => {
    if (busy) return;
    setBusy(true);
    setConnectingId(node.id);
    setErrMsg('');
    lockPickRef.current = { id: node.id, until: Date.now() + 1800 };
    setActiveId(node.id);
    try {
      const appMode = (localStorage.getItem('enzli.vpn_app_mode') as any) || 'all';
      const apps = (() => { try { return JSON.parse(localStorage.getItem('enzli.vpn_apps') || '[]'); } catch { return []; } })();
      const routeMode = localStorage.getItem('enzli.route_mode') || 'ru';
      const customDomains = (() => { try { return JSON.parse(localStorage.getItem('enzli.route_domains') || '[]'); } catch { return []; } })();
      const makeCfg = (noInsecure: boolean) => buildXrayConfig(node, 10808, { httpPort: 10809, appMode, apps, routeMode, customDomains, noInsecure });
      const first = makeCfg(false);
      try {
        await invoke('vless_start', { configJson: first, name: node.name });
      } catch (e) {
        if (!first.includes('"allowInsecure"')) throw e;
        await invoke('vless_start', { configJson: makeCfg(true), name: node.name });
      }
      const svc = sourceOf(node);
      localStorage.setItem('enzli.vless_active_id', node.id);
      localStorage.setItem('enzli.proxy_on', '1');
      localStorage.setItem('enzli.proxy_service', svc);
      localStorage.setItem('enzli.proxy_tab', svc);
      lockPickRef.current = { id: node.id, until: Date.now() + 1800 };
      setActiveId(node.id);
      setRunning(true);
      if (localStorage.getItem('enzli.vpn_system_wide') === '1') {
        await invoke('set_system_vpn_proxy', { enabled: true, httpPort: 10809, bypass: buildBypassString(routeMode, customDomains) }).catch(() => {});
      }
      await flushSettingsNow();
      emit('vpn-state-changed').catch(() => {});
      onSyncMain();
    } catch (e: any) {
      lockPickRef.current = { id: '', until: 0 };
      setErrMsg(String(e));
    }
    setConnectingId('');
    setBusy(false);
  };

  const stopVpn = async () => {
    if (busy) return;
    setBusy(true);
    setErrMsg('');
    await invoke('vless_stop').catch(() => {});
    await invoke('set_system_vpn_proxy', { enabled: false, httpPort: 10809, bypass: '' }).catch(() => {});
    localStorage.setItem('enzli.proxy_on', '0');
    setRunning(false);
    await flushSettingsNow();
    emit('vpn-state-changed').catch(() => {});
    onSyncMain();
    setBusy(false);
  };

  const runPopupPing = async (autoConnectBest = false) => {
    if (busy || pinging) return;
    const scope = nodes.filter(n => sourceOf(n) === svcTab && (subFilter === 'all' ? true : n.subId === subFilter));
    if (!scope.length) {
      setErrMsg('Нет серверов для проверки пинга');
      return;
    }
    setPinging(true);
    setErrMsg('');
    try {
      const pinged = await pingNodesBatch(
        scope,
        (host, port) => invoke<number>('ping_tcp', { host, port }),
        (partial) => {
          const map = new Map(partial.map(x => [x.id, x]));
          setNodes(prev => prev.map(n => map.get(n.id) || n));
        }
      );
      const map = new Map(pinged.map(x => [x.id, x]));
      const mergedAll = nodes.map(n => map.get(n.id) || n);
      setNodes(mergedAll);
      setCachedVlessNodes(mergedAll);
      await flushSettingsNow();
      if (autoConnectBest) {
        const alive = pinged.filter(n => typeof n.ping === 'number' && n.ping > 0).sort((a, b) => (a.ping || 9999) - (b.ping || 9999));
        if (!alive.length) {
          setErrMsg('Ни один сервер не ответил на TCP-пинг');
        } else {
          setPinging(false);
          await connectNode(alive[0]);
          return;
        }
      }
    } catch (e: any) {
      setErrMsg(String(e));
    }
    setPinging(false);
  };

  const svcNodes = nodes.filter(n => sourceOf(n) === svcTab);
  const svcSubs = subs.filter(s => sourceOf(s) === svcTab);
  const selectedSubObj = subFilter !== 'all' ? svcSubs.find(s => s.id === subFilter) : (svcSubs.length === 1 ? svcSubs[0] : undefined);
  const subUsageText = formatSubUserinfo(selectedSubObj?.userinfo);

  const filtered = svcNodes
    .filter(n => (subFilter === 'all' ? true : n.subId === subFilter))
    .filter(n => !q.trim() || n.name.toLowerCase().includes(q.trim().toLowerCase()) || n.host.toLowerCase().includes(q.trim().toLowerCase()))
    .slice(0, 45);

  const curNode = nodes.find(x => x.id === activeId);
  return (
    <div className="enzli-pop-in w-full h-full rounded-xl bg-[#0d0d13] border border-(--a)/45 shadow-[0_14px_38px_rgba(0,0,0,0.75),0_0_22px_color-mix(in_srgb,var(--a)_20%,transparent)] overflow-hidden flex flex-col">
      <div className="px-3 py-2 border-b border-zinc-800/80 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <Globe2 className="w-3.5 h-3.5 text-(--a) shrink-0" />
          <span className="text-[11px] font-semibold text-zinc-100 truncate">VPN Туннель</span>
          <span className={`px-1.5 py-0.5 rounded text-[9.5px] font-medium ${running ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-800 text-zinc-400'}`}>
            {running ? 'Вкл' : 'Выкл'}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {running ? (
            <button type="button" disabled={busy} onClick={stopVpn} className="h-6 px-2 rounded bg-red-500/20 border border-red-500/40 text-[10px] text-red-300 flex items-center gap-1 cursor-pointer">
              <Power className="w-2.5 h-2.5" /> Стоп
            </button>
          ) : curNode ? (
            <button type="button" disabled={busy} onClick={() => connectNode(curNode)} className="h-6 px-2 rounded bg-(--a) text-black font-semibold text-[10px] flex items-center gap-1 cursor-pointer">
              <Play className="w-2.5 h-2.5" /> Вкл
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => { localStorage.setItem('enzli.settings_sec', 'privacy'); onCloseAll(); onOpenUrl(SETTINGS_URL); }}
            className="h-6 px-2 rounded border border-zinc-800 text-[10px] text-zinc-400 hover:text-white cursor-pointer"
          >
            Настройки
          </button>
        </div>
      </div>

      {errMsg && <div className="px-3 py-1.5 bg-red-500/15 border-b border-red-500/30 text-[10.5px] text-red-300 truncate">{errMsg}</div>}
      {running && curNode && (
        <div className="px-3 py-1.5 bg-(--a)/12 border-b border-(--a)/30 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="text-[9.5px] uppercase tracking-wider text-(--a) font-semibold">● Активный сервер</div>
            <div className="text-[11px] font-medium text-white truncate">{curNode.name}</div>
          </div>
          <div className="flex items-center gap-1 shrink-0"><span className="px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[9px] text-zinc-300">{sourceOf(curNode) === 'happ' ? 'Happ' : 'v2rayN'}</span><span className="text-[9.5px] font-mono text-zinc-400 uppercase">{curNode.proto}</span></div>
        </div>
      )}

      <div className="p-2 border-b border-zinc-800/70 space-y-1.5 shrink-0">
        <div className="flex items-center justify-between gap-1.5">
          <div className="grid grid-cols-2 gap-1 flex-1 bg-[#08080c] p-0.5 rounded-lg border border-zinc-800/80">
            {[
              { id: 'v2ray', l: `v2rayN (${nodes.filter(n => sourceOf(n) === 'v2ray').length})` },
              { id: 'happ', l: `Happ (${nodes.filter(n => sourceOf(n) === 'happ').length})` },
            ].map(t => (
              <button
                key={t.id}
                type="button"
                onClick={() => { setSvcTab(t.id as any); setSubFilter('all'); }}
                className={`h-5.5 rounded text-[10px] cursor-pointer transition ${svcTab === t.id ? 'bg-(--a) text-black font-semibold' : 'text-zinc-400 hover:text-zinc-200'}`}
              >
                {t.l}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={busy || pinging || svcNodes.length === 0}
            onClick={() => runPopupPing(true)}
            title="Пропинговать серверы и подключиться к самому быстрому"
            className="h-6 px-2 rounded bg-emerald-500/15 border border-emerald-500/35 hover:bg-emerald-500/25 text-[10px] text-emerald-300 font-medium cursor-pointer disabled:opacity-40 shrink-0"
          >
            {pinging ? 'Пинг...' : '⚡ Автовыбор'}
          </button>
          <button
            type="button"
            disabled={busy || pinging || svcNodes.length === 0}
            onClick={() => runPopupPing(false)}
            title="Обновить TCP-пинг серверов"
            className="h-6 px-2 rounded bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-[10px] text-zinc-300 cursor-pointer disabled:opacity-40 shrink-0"
          >
            Пинг
          </button>
        </div>
        {subUsageText && (
          <div className="px-2 py-1 rounded bg-[#08080c] border border-zinc-800/80 text-[10px] text-zinc-300 flex items-center justify-between gap-2">
            <span className="truncate">{selectedSubObj?.name || 'Подписка'}</span>
            <span className="text-(--a) font-medium shrink-0">{subUsageText}</span>
          </div>
        )}
        {svcSubs.length > 0 && (
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setSubFilter('all')}
              className={`h-5 px-2 rounded text-[10px] cursor-pointer ${subFilter === 'all' ? 'bg-(--a) text-black font-semibold' : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'}`}
            >
              Все ({svcNodes.length})
            </button>
            {svcSubs.map(s => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSubFilter(s.id)}
                className={`h-5 px-2 rounded text-[10px] max-w-[120px] truncate cursor-pointer ${subFilter === s.id ? 'bg-(--a) text-black font-semibold' : 'bg-zinc-900 text-zinc-300 hover:text-white'}`}
              >
                {s.name}
              </button>
            ))}
          </div>
        )}
        <div className="relative">
          <Search className="w-3 h-3 text-zinc-500 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Поиск сервера или страны..."
            className="w-full h-6.5 pl-6.5 pr-2 rounded bg-[#08080c] border border-zinc-800 focus:border-(--a) text-[11px] text-zinc-100 outline-none"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-zinc-800/50">
        {filtered.map(n => {
          const isSel = activeId === n.id;
          const isAct = running && isSel;
          return (
            <button
              key={n.id}
              type="button"
              disabled={busy}
              onClick={() => connectNode(n)}
              className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer transition ${isSel ? 'bg-(--a)/15 text-white' : 'hover:bg-zinc-900/80 text-zinc-300'}`}
            >
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-medium truncate">{n.name}</div>
                <div className="text-[9.5px] text-zinc-500 truncate uppercase">{n.proto} · {n.host}:{n.port}</div>
              </div>
              {typeof n.ping === 'number' && n.ping > 0 && (
                <span className="text-[9.5px] font-mono text-emerald-400 shrink-0">{n.ping}ms</span>
              )}
              <span className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 ${connectingId === n.id ? 'bg-amber-400 text-black' : isAct ? 'bg-emerald-400 text-black' : isSel ? 'bg-(--a)/25 border border-(--a) text-white' : 'bg-(--a) text-black'}`}>
                {connectingId === n.id ? '...' : isAct ? 'Вкл' : isSel ? 'Вкл' : 'Выбрать'}
              </span>
            </button>
          );
        })}
        {filtered.length === 0 && (
          <div className="px-3 py-6 text-center text-[11px] text-zinc-500">Серверы не найдены</div>
        )}
      </div>
    </div>
  );
}

export function RightHeaderMenus({
  dls, tabs, showCountBtn, dlMenu, extMenu, vpnMenu, vpnVisible, vpnActive, tabsMenu, extPopupUrl,
  onToggleDl, onToggleExt, onToggleVpn, onToggleTabs,
  order, btnCls = 'w-7 h-7', iconCls = 'w-3.5 h-3.5', countH = 'h-7'
}: any) {
  const items: { id: string; on: boolean }[] = Array.isArray(order) && order.length > 0
    ? order
    : [
        { id: 'dl', on: true },
        { id: 'vpn', on: true },
        { id: 'ext', on: true },
        { id: 'tabs', on: showCountBtn !== false },
      ];

  return (
    <>
      {items.map(it => {
        if (!it.on) return null;
        if (it.id === 'dl') {
          return (
            <button key="dl" type="button" onClick={e => onToggleDl(e.currentTarget.getBoundingClientRect())} title="Загрузки" className={`${btnCls} rounded flex items-center justify-center relative cursor-pointer ${dlMenu ? 'bg-(--a)/20 text-white border border-(--a)/60' : 'text-zinc-400 hover:bg-zinc-800/80 hover:text-white'}`}>
              <Download className={iconCls} />
              {dls.some((d: any) => d.status === 'loading') && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-(--a) animate-ping" />}
            </button>
          );
        }
        if (it.id === 'vpn' && vpnVisible) {
          return (
            <button
              key="vpn"
              type="button"
              onClick={e => onToggleVpn(e.currentTarget.getBoundingClientRect())}
              title={vpnActive ? 'VPN Туннель активен · Выбрать сервер' : 'VPN Туннель · Выбрать сервер'}
              className={`${btnCls} rounded flex items-center justify-center relative cursor-pointer ${vpnMenu ? 'bg-(--a)/20 text-white border border-(--a)/60' : vpnActive ? 'bg-(--a)/15 text-(--a) border border-(--a)/45 hover:bg-(--a)/25' : 'text-zinc-400 hover:bg-zinc-800/80 hover:text-white'}`}
            >
              <Globe2 className={iconCls} />
              {vpnActive && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400" />}
            </button>
          );
        }
        if (it.id === 'ext' && localStorage.getItem('enzli.pin_ai') === '1') {
          const aiIsOpen = localStorage.getItem('enzli.ai_open') === '1';
          return (
            <React.Fragment key="ext-ai">
              <button
                type="button"
                onClick={() => {
                  const next = localStorage.getItem('enzli.ai_open') === '1' ? '0' : '1';
                  localStorage.setItem('enzli.ai_open', next);
                  window.dispatchEvent(new Event('enzli-ui-change'));
                }}
                title="Enzli AI Core"
                className={`${btnCls} rounded flex items-center justify-center cursor-pointer ${aiIsOpen ? 'bg-(--a)/20 text-white border border-(--a)/60' : 'text-zinc-400 hover:bg-zinc-800/80 hover:text-white'}`}
              >
                <Bot className={iconCls} />
              </button>
              <button key="ext" type="button" onClick={e => onToggleExt(e.currentTarget.getBoundingClientRect())} title="Расширения" className={`${btnCls} rounded flex items-center justify-center cursor-pointer ${extMenu || extPopupUrl ? 'bg-(--a)/20 text-white border border-(--a)/60' : 'text-zinc-400 hover:bg-zinc-800/80 hover:text-white'}`}>
                <Puzzle className={iconCls} />
              </button>
            </React.Fragment>
          );
        }
        if (it.id === 'ext') {
          return (
            <button key="ext" type="button" onClick={e => onToggleExt(e.currentTarget.getBoundingClientRect())} title="Расширения" className={`${btnCls} rounded flex items-center justify-center cursor-pointer ${extMenu || extPopupUrl ? 'bg-(--a)/20 text-white border border-(--a)/60' : 'text-zinc-400 hover:bg-zinc-800/80 hover:text-white'}`}>
              <Puzzle className={iconCls} />
            </button>
          );
        }
        if (it.id === 'tabs' && showCountBtn) {
          return (
            <button key="tabs" type="button" onClick={e => onToggleTabs(e.currentTarget.getBoundingClientRect())} className={`${countH} px-2 rounded border text-[11px] cursor-pointer ${tabsMenu ? 'bg-(--a)/20 border-(--a) text-white' : 'bg-zinc-900 border-zinc-800 text-zinc-300'}`}>{tabs.length}</button>
          );
        }
        return null;
      })}
    </>
  );
}