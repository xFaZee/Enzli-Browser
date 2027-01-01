import { ErrorBoundary } from './ErrorBoundary';
import { subscribeUpdate } from './updater';
import { CloudVaultPanel } from './CloudVaultPanel';
import React, { useEffect, useState } from 'react';
import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { ThemeCanvas } from './ThemeCanvas';
import { getEffectiveDimming, loadWallpaperCfg } from './wallpaperCfg';
import { Info, Bookmark, Blocks, Download, Eye, FolderOpen, History, Home, Keyboard, Cloud, Search, Shield, Trash2 } from 'lucide-react';
import { BOOKMARKS_URL, DOWNLOADS_URL, EXTENSIONS_URL, HISTORY_URL, Favicon, loadJson, saveJson } from './shared';
import { ExtensionsPanel } from './ExtensionsPanel';
import { SettingsPanel } from './SettingsPanel';
import { HotkeysSettingsCard } from './HotkeysSettingsCard';
import { DEFAULT_MENU_ITEMS, loadSettingsMenuCfg } from './settingsMenuCfg';

export function pushHistory(title: string, url: string) {
  if (!url || url.startsWith('enzli://')) return;
  const prev = loadJson<any[]>('enzli.history', []);
  const next = [{ title: title || url, url, ts: Date.now() }, ...prev.filter(x => x.url !== url)].slice(0, 300);
  saveJson('enzli.history', next);
}

export function updateHistoryTitle(url: string, title: string) {
  if (!url || !title || url.startsWith('enzli://')) return;
  const prev = loadJson<any[]>('enzli.history', []);
  const next = prev.map(x => (x.url === url ? { ...x, title } : x));
  saveJson('enzli.history', next);
}

export default function InternalPages({ url, onOpen }: { url: string; onOpen: (u: string) => void }) {
  const getSec = (u: string) => (u === DOWNLOADS_URL || u === HISTORY_URL || u === BOOKMARKS_URL || u === EXTENSIONS_URL) ? u : (localStorage.getItem('enzli.settings_sec') || 'startup');
  const [sec, setSec] = useState(() => getSec(url));
  const [dls, setDls] = useState<any[]>([]);
  const [hist, setHist] = useState<any[]>(() => loadJson('enzli.history', []));
  const [bms, setBms] = useState<any[]>(() => loadJson('enzli.bookmarks', []));

  useEffect(() => { setSec(getSec(url)); }, [url]);
  useEffect(() => {
    if (sec !== DOWNLOADS_URL) return;
    const load = () => invoke<any[]>('get_downloads').then(d => { if (Array.isArray(d)) setDls(d); }).catch(() => {});
    load();
    const id = setInterval(load, 800);
    return () => clearInterval(id);
  }, [sec]);

  const [menuCfg, setMenuCfg] = useState(loadSettingsMenuCfg);
  const [wpCfg, setWpCfg] = useState(loadWallpaperCfg);
  const [accentCol, setAccentCol] = useState(() => localStorage.getItem('enzli.accent') || '#7c3aed');
  const [bgAccentCol, setBgAccentCol] = useState(() => localStorage.getItem('enzli.bg_accent') || '');
  const [menuQuery, setMenuQuery] = useState('');
  const [hasUpdate, setHasUpdate] = useState(false);
  const [updVer, setUpdVer] = useState('');
  useEffect(() => subscribeUpdate(u => { const avail = u.status === 'available' || u.status === 'downloading'; setHasUpdate(avail); if (u.version) setUpdVer(u.version); }), []);
  useEffect(() => {
    const onCh = () => { const nextSec = localStorage.getItem('enzli.settings_sec'); if (nextSec && nextSec !== sec) setSec(nextSec); setMenuCfg(loadSettingsMenuCfg()); setWpCfg(loadWallpaperCfg()); setAccentCol(localStorage.getItem('enzli.accent') || '#7c3aed'); setBgAccentCol(localStorage.getItem('enzli.bg_accent') || ''); };
    window.addEventListener('enzli-ui-change', onCh);
    return () => window.removeEventListener('enzli-ui-change', onCh);
  }, []);

  const iconMap: Record<string, any> = {
    about: Info, startup: Home, search: Search, privacy: Shield, cloud: Cloud, appearance: Eye, hotkeys: Keyboard,
    [DOWNLOADS_URL]: Download, [HISTORY_URL]: History, [BOOKMARKS_URL]: Bookmark, [EXTENSIONS_URL]: Blocks,
  };

  const qLow = menuQuery.trim().toLowerCase();
  const visibleMenu = menuCfg.order
    .filter(id => !menuCfg.hidden.includes(id))
    .map(id => DEFAULT_MENU_ITEMS.find(x => x.id === id))
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .filter(x => !qLow || x.label.toLowerCase().includes(qLow) || x.keywords.includes(qLow));

  const isTabs = menuCfg.layout === 'tabs';
  const isMini = menuCfg.layout === 'mini';
  const isCard = menuCfg.layout === 'card';
  const padCls = menuCfg.density === 'compact' ? 'px-2.5 py-1.5' : menuCfg.density === 'spacious' ? 'px-3.5 py-2.5' : 'px-3 py-2';

  const getBtnCls = (active: boolean) => {
    if (!active) return 'text-zinc-400 hover:bg-zinc-900/80 hover:text-zinc-200 border border-transparent';
    if (menuCfg.activeStyle === 'solid') return 'bg-(--a) text-black font-semibold border border-(--a)';
    if (menuCfg.activeStyle === 'bar') return isTabs
      ? 'text-white font-medium border-b-2 border-(--a) rounded-none bg-(--a)/10'
      : 'text-white font-medium border-l-2 border-(--a) rounded-r-lg rounded-l-none bg-(--a)/10';
    if (menuCfg.activeStyle === 'minimal') return 'text-(--a) font-semibold border border-transparent bg-transparent';
    return 'bg-(--a)/15 text-white border border-(--a)/40';
  };

  const navWrapCls = isTabs
    ? `w-full flex flex-col gap-2.5 ${menuCfg.sticky ? 'sticky top-0 z-20 py-2' : ''} ${menuCfg.glass ? 'bg-[#0c0c12]/80 backdrop-blur-md border border-zinc-800 rounded-xl p-3' : ''}`
    : `${isMini ? 'w-14 items-center' : 'w-54'} shrink-0 flex flex-col gap-1 ${menuCfg.sticky ? 'sticky top-0 self-start z-20' : ''} ${isCard || menuCfg.glass ? 'bg-[#0c0c12]/85 backdrop-blur-md border border-zinc-800 rounded-xl p-2.5 shadow-xl' : ''}`;

  return (
    <div className="relative w-full h-full overflow-y-auto bg-[#09090d] text-zinc-100 p-6">
      {wpCfg.applyToSettings && (() => {
        const ext = wpCfg.customFile.split('.').pop()?.toLowerCase() || '';
        const isVid = wpCfg.mode === 'custom' && ['mp4', 'webm', 'mov'].includes(ext);
        const src = wpCfg.mode === 'custom' && wpCfg.customFile ? convertFileSrc(wpCfg.customFile) : '';
        const fitCls = wpCfg.fit === 'contain' ? 'object-contain' : wpCfg.fit === 'fill' ? 'object-fill' : 'object-cover';
        return (
          <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
            <div style={{ filter: wpCfg.blur > 0 ? `blur(${wpCfg.blur}px)` : undefined }} className="absolute inset-0">
              {wpCfg.mode === 'custom' && src ? (
                isVid
                  ? <video src={src} autoPlay loop muted playsInline className={`w-full h-full ${fitCls}`} />
                  : <img src={src} alt="" className={`w-full h-full ${fitCls}`} />
              ) : (
                <ThemeCanvas preset={wpCfg.mode} accent={bgAccentCol || accentCol} speed={wpCfg.speed} />
              )}
            </div>
            <div style={{ backgroundColor: `rgba(9, 9, 13, ${Math.max(45, getEffectiveDimming(wpCfg)) / 100})` }} className="absolute inset-0" />
          </div>
        );
      })()}
      <div className={`relative z-10 max-w-6xl mx-auto flex ${isTabs ? 'flex-col gap-5' : 'gap-6'}`}>
        <aside className={navWrapCls}>
          {menuCfg.showHeader && !isMini && (
            <div className="text-xs font-semibold uppercase tracking-wider text-zinc-500 px-3 pb-1">Enzli Browser</div>
          )}
          {menuCfg.showSearch && !isMini && (
            <div className="px-1 pb-1">
              <input
                value={menuQuery}
                onChange={e => setMenuQuery(e.target.value)}
                placeholder="Поиск по меню..."
                className="w-full h-7 px-2.5 rounded-lg bg-[#08080c] border border-zinc-800 focus:border-(--a) text-xs text-zinc-100 outline-none"
              />
            </div>
          )}
          <div className={isTabs ? 'flex flex-wrap items-center gap-1.5' : 'flex flex-col gap-1 w-full'}>
            {visibleMenu.map((m, idx) => {
              const Icon = iconMap[m.id] || Eye;
              const prevGroup = idx > 0 ? visibleMenu[idx - 1].group : m.group;
              const needDiv = menuCfg.showDividers && idx > 0 && prevGroup !== m.group;
              const act = sec === m.id;
              return (
                <React.Fragment key={m.id}>
                  {needDiv && (isTabs ? <span className="h-4 w-px bg-zinc-800 mx-1" /> : <div className="my-1 border-t border-zinc-800/80" />)}
                  <button
                    type="button"
                    title={isMini ? m.label : undefined}
                    onClick={() => { setSec(m.id); localStorage.setItem('enzli.settings_sec', m.id); }}
                    className={`${isTabs ? '' : 'w-full'} flex items-center ${isMini ? 'justify-center px-2 py-2.5' : `gap-2.5 ${padCls}`} rounded-lg text-xs cursor-pointer transition ${getBtnCls(act)}`}
                  >
                    {(menuCfg.showIcons || isMini) && <Icon className={`w-3.5 h-3.5 shrink-0 ${act && menuCfg.activeStyle === 'solid' ? 'text-black' : 'text-(--a)'}`} />}
                    {!isMini && <span className="truncate">{m.label}</span>}
                  </button>
                </React.Fragment>
              );
            })}
          </div>
          <div className={isTabs ? 'flex items-center' : 'mt-auto pt-3 border-t border-zinc-800/60 w-full'}>
            <button
              type="button"
              title="О браузере и обновления"
              onClick={() => { setSec('about'); localStorage.setItem('enzli.settings_sec', 'about'); }}
              className={`${isTabs ? '' : 'w-full'} flex items-center ${isMini ? 'justify-center px-2 py-2.5' : `gap-2.5 ${padCls}`} rounded-lg text-xs cursor-pointer transition-all ${
                hasUpdate
                  ? 'opacity-100 bg-emerald-500/15 border border-emerald-500/45 text-emerald-200 shadow-[0_0_16px_rgba(16,185,129,0.18)]'
                  : sec === 'about'
                    ? 'opacity-100 bg-[#161621] text-white border border-(--a)/45'
                    : 'opacity-50 hover:opacity-95 text-zinc-400 hover:bg-zinc-900/70'
              }`}
            >
              <div className="relative shrink-0">
                <Info className={`w-3.5 h-3.5 ${hasUpdate ? 'text-emerald-400' : 'text-(--a)'}`} />
                {hasUpdate && <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-400 animate-ping" />}
              </div>
              {!isMini && (
                <span className="truncate flex-1 text-left">
                  {hasUpdate ? `Обновление v${updVer}` : 'О браузере'}
                </span>
              )}
              {!isMini && hasUpdate && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/25 text-[10px] font-semibold text-emerald-300 shrink-0">NEW</span>
              )}
            </button>
          </div>
        </aside>

        <section className="flex-1 min-w-0">
          {sec === DOWNLOADS_URL && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Загрузки ({dls.length})</h2>
                {dls.length > 0 && <button type="button" onClick={() => { invoke('clear_downloads_list').catch(() => {}); setDls([]); }} className="text-xs text-zinc-400 hover:text-red-400 cursor-pointer">Очистить список</button>}
              </div>
              {dls.length === 0 ? <div className="p-8 text-center text-xs text-zinc-500 rounded-lg bg-[#0c0c12] border border-zinc-800">Загрузок пока нет</div> : dls.map(d => (
                <div key={d.id} className="p-3 rounded-lg bg-[#0c0c12] border border-zinc-800 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-white truncate">{d.name}</div>
                    <div className="text-[11px] text-zinc-400">{d.status === 'done' ? 'Завершено' : d.status === 'cancelled' ? 'Отменено' : `${d.percent || 0}% · ${d.speed || ''}`}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {d.status === 'loading' && <button type="button" onClick={() => invoke('cancel_download', { id: d.id }).catch(() => {})} className="h-7 px-2.5 rounded border border-red-500/40 text-[11px] text-red-300 cursor-pointer">Отмена</button>}
                    {d.path && <button type="button" onClick={() => invoke('open_path_in_explorer', { path: d.path }).catch(() => {})} className="h-7 px-2.5 rounded border border-zinc-700 text-[11px] text-zinc-200 flex items-center gap-1 cursor-pointer"><FolderOpen className="w-3.5 h-3.5" /> Папка</button>}
                    <button type="button" onClick={() => { invoke('remove_download_item', { id: d.id }).catch(() => {}); setDls(prev => prev.filter(x => x.id !== d.id)); }} className="text-zinc-500 hover:text-red-400 p-1 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {sec === HISTORY_URL && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">История ({hist.length})</h2>
                {hist.length > 0 && <button type="button" onClick={() => { setHist([]); saveJson('enzli.history', []); }} className="text-xs text-zinc-400 hover:text-red-400 cursor-pointer">Очистить историю</button>}
              </div>
              {hist.length === 0 ? <div className="p-8 text-center text-xs text-zinc-500 rounded-lg bg-[#0c0c12] border border-zinc-800">История пуста</div> : hist.map((h, i) => (
                <div key={i} onClick={() => onOpen(h.url)} className="p-3 rounded-lg bg-[#0c0c12] border border-zinc-800 hover:border-zinc-700 flex items-center gap-3 cursor-pointer">
                  <Favicon url={h.url} />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-white truncate">{h.title || h.url}</div>
                    <div className="text-[11px] text-zinc-500 truncate">{h.url}</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {sec === BOOKMARKS_URL && (
            <div className="space-y-3">
              <h2 className="text-sm font-semibold">Закладки ({bms.length})</h2>
              {bms.length === 0 ? <div className="p-8 text-center text-xs text-zinc-500 rounded-lg bg-[#0c0c12] border border-zinc-800">Закладок нет</div> : bms.map(b => (
                <div key={b.url} className="p-3 rounded-lg bg-[#0c0c12] border border-zinc-800 flex items-center justify-between gap-3">
                  <div onClick={() => onOpen(b.url)} className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                    <Favicon url={b.url} />
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white truncate">{b.title || b.url}</div>
                      <div className="text-[11px] text-zinc-500 truncate">{b.url}</div>
                    </div>
                  </div>
                  <button type="button" onClick={() => { const next = bms.filter(x => x.url !== b.url); setBms(next); saveJson('enzli.bookmarks', next); window.dispatchEvent(new Event('enzli-ui-change')); }} className="text-zinc-500 hover:text-red-400 p-1 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              ))}
            </div>
          )}

          {sec === EXTENSIONS_URL && <ExtensionsPanel />}
          {sec === 'cloud' && <CloudVaultPanel onOpen={onOpen} />}
          {sec === 'hotkeys' && <HotkeysSettingsCard />}
          {(sec === 'about' || sec === 'startup' || sec === 'search' || sec === 'privacy' || sec === 'appearance') && <ErrorBoundary name="Настройки" resetKeys={['enzli.vless_nodes', 'enzli.vless_subs']}><SettingsPanel sec={sec} onOpen={onOpen} /></ErrorBoundary>}
        </section>
      </div>
    </div>
  );
}