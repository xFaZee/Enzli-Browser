import { DEFAULT_NAV_ITEMS, DEFAULT_RIGHT_ITEMS, loadOrderList } from './HeaderBarCard';
import { ErrorBoundary } from './ErrorBoundary';
import { flushSettingsNow, installSettingsPersistence, restoreSettingsFromDisk } from './settingsStore';
import { buildXrayConfig, VlessNode, sourceOf } from './vless';
import { syncActiveTheme } from './themes';
import { checkAppUpdate, subscribeUpdate, UpdateState } from './updater';
import { CommandPalette } from './CommandPalette';
import { loadHotkeys, matchesHotkey } from './hotkeysCfg';
import { buildBypassString } from './vless';
import React, { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { emit, listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { Briefcase, ChevronDown, Code2, Film, Folder, FolderOpen, Gamepad2, GraduationCap, Heart, LayoutGrid, Moon, Music, ShoppingBag, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Copy, Home, Minus, Plus, RotateCw, Search, ArrowLeftRight, Columns2, Settings, Square, X, Shield, Globe2 } from 'lucide-react';
import NewTabPage from './NewTabPage';
import InternalPages, { pushHistory, updateHistoryTitle } from './InternalPages';
import { BookmarksDropdown, BookmarksPanel, DownloadsPanel, ExtensionsPanelPopup, RightHeaderMenus, TabsPanelPopup, VpnPanelPopup } from './HeaderMenus';
import { AiBrowserAction, AiCopilotPanel } from './AiCopilotPanel';
import {
  NEWTAB, SETTINGS_URL, FOLDER_COLORS, FOLDER_ICON_LIST, Favicon, ObsidianShard, Tab, TabFolder, renderFolderGlyph,
  formatDisplayUrl, isSearchInput, isWeb, loadJson, repairMojibake, saveJson, toUrl
} from './shared';

const appWindow = getCurrentWindow();
const WIN_ID = new URLSearchParams(window.location.search).get('win') || 'main';
type Snap = { url: string; title: string };

const getExtPaths = (): string[] => {
  try {
    const arr = JSON.parse(localStorage.getItem('enzli.chrome_exts') || '[]');
    return Array.isArray(arr) ? arr.filter((x: any) => x?.enabled !== false && x?.path).map((x: any) => x.path) : [];
  } catch { return []; }
};

function readPrivacyCfg(topH: number) {
  const proxyOn = localStorage.getItem('enzli.proxy_on') === '1';
  const proxyTab = localStorage.getItem('enzli.proxy_tab') || 'vless';
  const activeProxy = !proxyOn ? '' : proxyTab === 'vless' ? 'socks5://127.0.0.1:10808' : (localStorage.getItem('enzli.proxy') || '');
  const arr = JSON.parse(localStorage.getItem('enzli.chrome_exts') || '[]');
  const extPaths = Array.isArray(arr) ? arr.filter((x: any) => x?.enabled !== false && x?.path).map((x: any) => x.path) : [];
  return {
    proxy: activeProxy,
    proxy_user: localStorage.getItem('enzli.p_user') || '',
    proxy_pass: localStorage.getItem('enzli.p_pass') || '',
    block_webrtc: localStorage.getItem('enzli.webrtc') !== '0',
    block_trackers: localStorage.getItem('enzli.trackers') !== '0',
    strip_referrer: localStorage.getItem('enzli.referrer') === '1',
    https_only: localStorage.getItem('enzli.https') === '1',
    doh_url: localStorage.getItem('enzli.doh') || '',
    top_height: (localStorage.getItem('enzli.header_layout') || 'classic') === 'two_row' ? (Number(localStorage.getItem('enzli.header_h') || '50') === 40 ? 72 : Number(localStorage.getItem('enzli.header_h') || '50') === 58 ? 86 : 76) : Number(localStorage.getItem('enzli.header_h') || (localStorage.getItem('enzli.compact') === '1' ? '40' : '50')),
    side_width: (localStorage.getItem('enzli.header_layout') || 'classic') === 'sidebar' ? 46 : 0,
    side_right: false,
    ai_width: localStorage.getItem('enzli.ai_open') === '1' ? 350 : 0,
    download_dir: localStorage.getItem('enzli.dl_dir') || '',
    extensions: extPaths,
    zoom: 1,
    proxy_bypass: localStorage.getItem('enzli.proxy_bypass') || '',
    block_third_party_cookies: localStorage.getItem('enzli.block_3p_cookies') === '1',
    send_gpc: localStorage.getItem('enzli.send_gpc') !== '0',
    block_beacon: localStorage.getItem('enzli.block_beacon') === '1',
    block_geo: localStorage.getItem('enzli.block_geo') === '1',
    block_media: localStorage.getItem('enzli.block_media') === '1',
    block_notifications: localStorage.getItem('enzli.block_notif') === '1',
    block_clipboard: localStorage.getItem('enzli.block_clip') === '1',
    warn_dangerous_dl: localStorage.getItem('enzli.warn_danger_dl') !== '0',
          browser_mask: localStorage.getItem('enzli.browser_mask') || 'chrome',
          fp_domains: localStorage.getItem('enzli.fp_domains') || '',
          strip_url_trackers: localStorage.getItem('enzli.strip_url_trackers') !== '0',
  };
}

function initSession(): { tabs: Tab[]; activeId: string; lazySleep: Record<string, boolean> } {
  const params = new URLSearchParams(window.location.search);
  const initUrl = params.get('init_url');
  if (initUrl) {
    const id = `tab-${Date.now()}-1`;
    return { tabs: [{ id, title: params.get('init_title') || initUrl, url: initUrl }], activeId: id, lazySleep: {} };
  }
  const base = Date.now();
  const mode = localStorage.getItem('enzli.startup_mode') || 'newtab';
  let fb: Tab[] = [{ id: `tab-${base}-1`, title: 'Новая вкладка', url: NEWTAB }];
  if (mode === 'blank') {
    fb = [{ id: `tab-${base}-1`, title: 'Пустая страница', url: 'about:blank' }];
  } else if (mode === 'urls') {
    try {
      const urls = JSON.parse(localStorage.getItem('enzli.startup_urls') || '[]');
      if (Array.isArray(urls) && urls.length > 0) {
        fb = urls.map((u: string, i: number) => ({ id: `tab-${base}-${i + 1}`, title: u, url: String(u) }));
      }
    } catch {}
  }
  const hasSavedFolders = (() => { try { return JSON.parse(localStorage.getItem('enzli.tab_folders') || '[]').length > 0; } catch { return false; } })();
  if (localStorage.getItem('enzli.restore') !== '1' && !hasSavedFolders) return { tabs: fb, activeId: fb[0].id, lazySleep: {} };
  try {
    const saved = JSON.parse(localStorage.getItem('enzli.session_tabs') || '[]');
    if (Array.isArray(saved) && saved.length > 0) {
      const restored: Tab[] = saved.map((t: any, i: number) => ({
        id: `tab-${base}-${i + 1}`, title: repairMojibake(String(t.title || 'Новая вкладка')), url: repairMojibake(String(t.url || NEWTAB)), folderId: typeof t.folderId === 'string' && t.folderId ? t.folderId : undefined
      }));
      const idx = Number(localStorage.getItem('enzli.session_idx') || '0');
      const actTab = restored[idx] || restored[0];
      const lazySleep: Record<string, boolean> = {};
      if ((localStorage.getItem('enzli.restore_mode') || 'lazy') === 'lazy') {
        restored.forEach(t => { if (t.id !== actTab.id && isWeb(t.url)) lazySleep[t.id] = true; });
      }
      return { tabs: restored, activeId: actTab.id, lazySleep };
    }
  } catch {}
  return { tabs: fb, activeId: fb[0].id, lazySleep: {} };
}

function NativeFindBar() {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<[number, number]>([0, 0]);
  const target = React.useRef('');
  const input = React.useRef<HTMLInputElement>(null);
  useEffect(() => {
    document.documentElement.style.backgroundColor = 'transparent';
    document.body.style.backgroundColor = 'transparent';
    syncActiveTheme();
    const un = listen<any>('tab-find-res', e => { if (e.payload) setRes([e.payload.act || 0, e.payload.tot || 0]); });
    const unShow = listen<string>('overlay-find-bar', e => { syncActiveTheme(); target.current = e.payload; setQ(''); setRes([0, 0]); input.current?.select(); input.current?.focus(); });
    const onBlur = () => close();
    window.addEventListener('blur', onBlur);
    return () => { un.then(f => f()); unShow.then(f => f()); window.removeEventListener('blur', onBlur); };
  }, []);
  const run = (val: string, forward = true, findNext = false) => {
    setQ(val);
    if (!val) setRes([0, 0]);
    const tabId = target.current;
    invoke('find_in_tab', { label: tabId, query: val, forward, findNext }).catch(() => {});
  };
  const close = () => {
    run('');
    invoke('overlay', { label: 'find-bar', show: false, activate: false, x: 0, y: 0, w: 0, h: 0, data: null }).catch(() => {});
  };

  return (
    <div className="w-full h-full flex items-center gap-1.5 px-3 rounded-xl bg-(--bg-card)/95 backdrop-blur-md border border-(--a)/70 shadow-[0_14px_34px_rgba(0,0,0,0.78),0_0_20px_color-mix(in_srgb,var(--a)_24%,transparent)] text-zinc-100 select-none">
      <Search className="w-3.5 h-3.5 text-(--a) shrink-0" />
      <input
        ref={input}
        value={q}
        onChange={e => run(e.target.value, true, false)}
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); run(q, !e.shiftKey, true); }
          if (e.key === 'Escape') { e.preventDefault(); close(); }
        }}
        placeholder="Найти на странице..."
        className="flex-1 bg-transparent text-xs text-white placeholder:text-zinc-500 outline-none min-w-0"
      />
      {q && (
        <span className={`text-[10px] font-mono font-medium px-1.5 py-0.5 rounded shrink-0 ${res[1] > 0 ? 'bg-(--a)/15 text-(--a) border border-(--a)/40' : 'bg-red-500/15 text-red-300 border border-red-500/30'}`}>
          {res[0]}/{res[1]}
        </span>
      )}
      <div className="h-3.5 w-px bg-zinc-800 mx-0.5 shrink-0" />
      <button type="button" onClick={() => run(q, false, true)} className="p-1 rounded-md hover:bg-(--a)/20 text-zinc-300 hover:text-(--a) cursor-pointer"><ArrowUp className="w-3.5 h-3.5" /></button>
      <button type="button" onClick={() => run(q, true, true)} className="p-1 rounded-md hover:bg-(--a)/20 text-zinc-300 hover:text-(--a) cursor-pointer"><ArrowDown className="w-3.5 h-3.5" /></button>
      <button type="button" onClick={close} className="p-1 rounded-md hover:bg-red-500/20 text-zinc-400 hover:text-red-300 cursor-pointer"><X className="w-3.5 h-3.5" /></button>
    </div>
  );
}
function NativeHeaderPopup() {
  const [st, setSt] = useState<any>({ mode: '' });
  const [vis, setVis] = useState(false);
  const [iconMenuOpen, setIconMenuOpen] = useState(false);
  const mode = React.useRef('');
  const isPeeking = React.useRef(false);
  const send = (act: string, val?: any) => {
    if (act === 'close') setVis(false);
    emit('popup-action', { act, val }).catch(() => {});
  };
  useEffect(() => {
    document.documentElement.style.backgroundColor = 'transparent';
    document.body.style.backgroundColor = 'transparent';
    syncActiveTheme(); 
    const un = listen<any>('overlay-header-popup', e => {
      mode.current = e.payload.mode;
      isPeeking.current = e.payload.mode === 'tab_ctx' && e.payload.ctx?.kind === 'folder_peek';
      syncActiveTheme(); 
      setVis(false);
      setIconMenuOpen(false);
      setSt({ ...e.payload, ts: Date.now() });
      requestAnimationFrame(() => requestAnimationFrame(() => setVis(true)));
    });
    const onBlur = () => { if (mode.current !== 'hints' && !isPeeking.current) send('close'); };
    window.addEventListener('blur', onBlur);
    return () => { un.then(f => f()); window.removeEventListener('blur', onBlur); };
  }, []);
  const close = () => send('close');
  let body: React.ReactNode = null;
  if (st.mode === 'bm') body = <BookmarksPanel onClose={close} onOpenUrl={u => send('open', u)} />;
  else if (st.mode === 'dl') body = <DownloadsPanel onCloseAll={close} onOpenUrl={u => send('open', u)} />;
  else if (st.mode === 'vpn') body = <ErrorBoundary name="VPN Попап" resetKeys={['enzli.vless_nodes', 'enzli.vless_subs']}><VpnPanelPopup onCloseAll={close} onOpenUrl={u => send('open', u)} onSyncMain={() => send('vpn_sync')} /></ErrorBoundary>;
  else if (st.mode === 'ext') body = <ExtensionsPanelPopup activeUrl={st.activeUrl || (st.tabs?.find((t: any) => t.id === st.activeId)?.url) || ''} onCloseAll={close} onOpenUrl={u => send('open', u)} onSetExtPopup={n => send('ext_popup', n)} />;
  else if (st.mode === 'tabs') body = <TabsPanelPopup tabs={st.tabs || []} folders={st.folders || []} activeId={st.activeId || ''} onCloseAll={close} onAddTab={(u: string) => send('add_tab', u)} onSelectTab={(id: string) => send('select_tab', id)} onCloseTab={(id: string) => send('close_tab', id)} />;
  else if (st.mode === 'tab_ctx') {
    const ctx = st.ctx || {};
    const allTabs: Tab[] = st.tabs || [];
    const allFolders: TabFolder[] = st.folders || [];
    const targetTab = ctx.tabId ? allTabs.find(x => x.id === ctx.tabId) : undefined;
    const targetFld = ctx.folderId ? allFolders.find(f => f.id === ctx.folderId) : undefined;
    const fldTabs = targetFld ? allTabs.filter(x => x.folderId === targetFld.id) : [];

    body = (
      <div className="w-full max-h-full rounded-xl bg-[#0d0d14] border border-(--a)/45 shadow-[0_14px_38px_rgba(0,0,0,0.82)] overflow-y-auto py-1.5 px-1 text-xs text-zinc-200 space-y-0.5">
        {ctx.kind === 'folder_peek' && targetFld && (
          <>
            <div className="px-2.5 py-1 flex items-center justify-between gap-2 border-b border-zinc-800/80 mb-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: targetFld.color }} />
                <span className="font-semibold text-white truncate">{targetFld.name}</span>
                <span className="text-[10px] text-zinc-400">({fldTabs.length})</span>
              </div>
              <button
                type="button"
                onClick={() => send('folder_act', { op: 'toggle_collapse', folderId: targetFld.id })}
                className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] text-zinc-200 cursor-pointer shrink-0"
              >
                В шапку
              </button>
            </div>
            {fldTabs.map(ft => (
              <div
                key={ft.id}
                onClick={() => send('folder_act', { op: 'select_tab', tabId: ft.id })}
                className={`px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 cursor-pointer ${ft.id === st.activeId ? 'bg-(--a)/20 text-white' : 'hover:bg-zinc-800/80 text-zinc-300'}`}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <Favicon url={ft.url} className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate text-[11px]">{ft.title || 'Новая вкладка'}</span>
                </div>
                <button
                  type="button"
                  onPointerDown={e => e.stopPropagation()}
                  onClick={e => {
                    e.stopPropagation();
                    const nextTabs = (st.tabs || []).filter((x: any) => x.id !== ft.id);
                    const leftInFld = nextTabs.filter((x: any) => x.folderId === targetFld.id);
                    if (leftInFld.length === 0) {
                      isPeeking.current = false;
                      send('folder_act', { op: 'close_tab', tabId: ft.id, keepOpen: false });
                    } else {
                      setSt((prev: any) => ({ ...prev, tabs: nextTabs }));
                      emit('popup-action', { act: 'folder_act', val: { op: 'close_tab', tabId: ft.id, keepOpen: true } }).catch(() => {});
                    }
                  }}
                  className="p-0.5 rounded hover:bg-red-500/25 text-zinc-500 hover:text-red-300 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => send('folder_act', { op: 'add_in_folder', folderId: targetFld.id })}
              className="w-full mt-1 px-2.5 py-1.5 rounded-lg bg-(--a)/15 hover:bg-(--a)/25 text-(--a) font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Новая вкладка в папке</span>
            </button>
          </>
        )}

        {ctx.kind === 'tab' && targetTab && (
          <>
            <button
              type="button"
              onClick={() => send('folder_act', { op: 'create_with_tab', tabId: targetTab.id })}
              className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-800/90 flex items-center gap-2 cursor-pointer"
            >
              <Folder className="w-3.5 h-3.5 text-(--a)" />
              <span>Новая папка с вкладкой</span>
            </button>
            {allFolders.map(f => (
              <button
                key={f.id}
                type="button"
                onClick={() => send('folder_act', { op: 'assign', tabId: targetTab.id, folderId: f.id })}
                className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-800/90 flex items-center gap-2 cursor-pointer"
              >
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: f.color }} />
                <span className="truncate">В папку «{f.name}»</span>
              </button>
            ))}
            {targetTab.folderId && (
              <button
                type="button"
                onClick={() => send('folder_act', { op: 'assign', tabId: targetTab.id, folderId: '' })}
                className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-800/90 text-amber-300 cursor-pointer"
              >
                Убрать из папки
              </button>
            )}
            <div className="my-1 border-t border-zinc-800" />
            <button
              type="button"
              onClick={() => send('folder_act', { op: 'sleep_tab', tabId: targetTab.id })}
              className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-800/90 flex items-center gap-2 text-zinc-300 cursor-pointer"
            >
              <Moon className="w-3.5 h-3.5 text-(--a)" />
              <span>Усыпить вкладку</span>
            </button>
            <button
              type="button"
              onClick={() => send('folder_act', { op: 'close_tab', tabId: targetTab.id })}
              className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-red-500/20 text-red-300 cursor-pointer"
            >
              Закрыть вкладку
            </button>
          </>
        )}

        {ctx.kind === 'folder' && targetFld && (
          <>
            <button
              type="button"
              onClick={() => send('folder_act', { op: 'add_in_folder', folderId: targetFld.id })}
              className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-800/90 flex items-center gap-2 text-(--a) font-medium cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Новая вкладка в папке</span>
            </button>
            <button
              type="button"
              onClick={() => send('folder_act', { op: 'rename_prompt', folderId: targetFld.id })}
              className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-800/90 cursor-pointer"
            >
              Переименовать папку
            </button>
            <div className="px-2.5 py-1.5 flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1">
                {FOLDER_COLORS.map(c => (
                  <button
                    key={c.id}
                    type="button"
                    title={c.label}
                    onClick={() => send('folder_act', { op: 'recolor', folderId: targetFld.id, color: c.hex })}
                    style={{ backgroundColor: c.hex }}
                    className={`w-3.5 h-3.5 rounded-full cursor-pointer border ${targetFld.color === c.hex ? 'border-white scale-110' : 'border-transparent opacity-80 hover:opacity-100'}`}
                  />
                ))}
              </div>
              <div className="h-3.5 w-px bg-zinc-800 shrink-0" />
              <button
                type="button"
                title="Выбрать иконку папки (Кино, Работа, Игры и др.)"
                onClick={() => setIconMenuOpen(o => !o)}
                className="h-6 px-2 rounded bg-zinc-900 border border-zinc-800 hover:border-zinc-600 text-[10.5px] text-zinc-200 flex items-center gap-1 cursor-pointer shrink-0"
              >
                {(() => {
                  const curIc = FOLDER_ICON_LIST.find(x => x.id === (targetFld.icon || 'grid')) || FOLDER_ICON_LIST[0];
                  const CurGlyph = curIc.Icon;
                  return <CurGlyph className="w-3 h-3" style={{ color: targetFld.color }} />;
                })()}
                <ChevronDown className={`w-3 h-3 text-zinc-400 transition-transform ${iconMenuOpen ? 'rotate-180' : ''}`} />
              </button>
            </div>
            {iconMenuOpen && (
              <div className="mx-1.5 mb-1 p-1.5 rounded-lg bg-[#09090f] border border-zinc-800 grid grid-cols-2 gap-1">
                {FOLDER_ICON_LIST.map(ic => {
                  const Ic = ic.Icon;
                  const isSel = (targetFld.icon || 'grid') === ic.id;
                  return (
                    <button
                      key={ic.id}
                      type="button"
                      onClick={() => send('folder_act', { op: 'reicon', folderId: targetFld.id, icon: ic.id })}
                      className={`px-2 py-1 rounded text-left text-[10.5px] flex items-center gap-1.5 cursor-pointer transition ${isSel ? 'bg-(--a) text-black font-semibold' : 'text-zinc-300 hover:bg-zinc-800/90'}`}
                    >
                      <Ic className="w-3 h-3 shrink-0" />
                      <span className="truncate">{ic.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
            <div className="my-1 border-t border-zinc-800" />
            <button
              type="button"
              onClick={() => send('folder_act', { op: 'ungroup', folderId: targetFld.id })}
              className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-zinc-800/90 text-zinc-300 cursor-pointer"
            >
              Разгруппировать вкладки
            </button>
            <button
              type="button"
              onClick={() => send('folder_act', { op: 'close_folder', folderId: targetFld.id })}
              className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-red-500/20 text-red-300 cursor-pointer"
            >
              Закрыть все вкладки папки
            </button>
          </>
        )}
      </div>
    );
  }
  else if (st.mode === 'hints') {
    body = (
      <div className="w-full h-full rounded-xl bg-[#0d0d13] border border-(--a)/45 shadow-[0_14px_38px_rgba(0,0,0,0.75)] overflow-hidden py-1">
        {(st.hints || []).map((h: string, i: number) => (
          <button key={h} type="button" onMouseDown={e => { e.preventDefault(); send('open', h); }} className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs text-left cursor-pointer ${i === st.idx ? 'bg-(--a)/25 text-white' : 'text-zinc-200 hover:bg-zinc-800/80'}`}>
            <Search className="w-3 h-3 text-zinc-500 shrink-0" />
            <span className="truncate">{h}</span>
          </button>
        ))}
      </div>
    );
  }
  return (
    <div
      style={{
        opacity: vis ? 1 : 0,
        transform: vis ? 'translateY(0px) scale(1)' : 'translateY(-10px) scale(0.96)',
        transition: isPeeking.current && vis ? 'none' : 'opacity 200ms cubic-bezier(0.16, 1, 0.3, 1), transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
      }}
      className="w-full h-full bg-transparent"
    >
      {body}
    </div>
  );
}
export default function App() {
  
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('view') === 'popup') {
    return <NativeHeaderPopup />;
  }
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('view') === 'find') {
    return <NativeFindBar />;
  }
  const [boot] = useState(initSession);
  const [tabs, setTabs] = useState<Tab[]>(boot.tabs);
  const tabsRef = React.useRef<Tab[]>(tabs);
  tabsRef.current = tabs;
  const [activeId, setActiveId] = useState(boot.activeId);
  const [addr, setAddr] = useState('');
  const [focused, setFocused] = useState(false);
  const [hintIdx, setHintIdx] = useState(-1);
  const [hints, setHints] = useState<string[]>([]);
  const [menu, setMenu] = useState<'' | 'bm' | 'dl' | 'ext' | 'vpn' | 'tabs' | 'tab_ctx'>('');
  const [extPopupUrl, setExtPopupUrl] = useState<string | null>(null);
  const [extNotice, setExtNotice] = useState('');
  const [updState, setUpdState] = useState<UpdateState | null>(null);
  const [bms, setBms] = useState<any[]>(() => loadJson('enzli.bookmarks', []));
  const [dls, setDls] = useState<any[]>(() => loadJson('enzli.downloads', []));
  const [exts, setExts] = useState<any[]>(() => loadJson('enzli.chrome_exts', []));
  const [maximized, setMaximized] = useState(false);
  const [compact, setCompact] = useState(() => localStorage.getItem('enzli.compact') === '1');
  const [headerH, setHeaderH] = useState(() => Number(localStorage.getItem('enzli.header_h') || (localStorage.getItem('enzli.compact') === '1' ? '40' : '50')));
  const [tabWidth, setTabWidth] = useState(() => localStorage.getItem('enzli.tab_width') || 'normal');
  const [tabClose, setTabClose] = useState(() => localStorage.getItem('enzli.tab_close') || 'always');
  const [sbBadge, setSbBadge] = useState(() => localStorage.getItem('enzli.sidebar_folder_badge') !== '0');
  const [sbAddPos, setSbAddPos] = useState(() => localStorage.getItem('enzli.sidebar_add_pos') || 'top');
  const [tabSleepIcon, setTabSleepIcon] = useState(() => localStorage.getItem('enzli.tab_sleep_icon') || 'always');
  const [addrWidth, setAddrWidth] = useState(() => localStorage.getItem('enzli.addr_width') || 'normal');
  const [addrShape, setAddrShape] = useState(() => localStorage.getItem('enzli.addr_shape') || 'rounded');
  const [headerPreset, setHeaderPreset] = useState(() => localStorage.getItem('enzli.header_preset') || 'enzli');
  const [headerLayout, setHeaderLayout] = useState(() => (localStorage.getItem('enzli.header_layout') === 'island' ? 'classic' : localStorage.getItem('enzli.header_layout') || 'classic'));
  const sidebarWidth = 46;
  const [headerBtnSize, setHeaderBtnSize] = useState(() => localStorage.getItem('enzli.header_btn_size') || 'm');
  const [navOrder, setNavOrder] = useState(() => loadOrderList('enzli.nav_order', DEFAULT_NAV_ITEMS));
  const [rightOrder, setRightOrder] = useState(() => loadOrderList('enzli.right_order', DEFAULT_RIGHT_ITEMS));
  const [addrProg, setAddrProg] = useState(() => localStorage.getItem('enzli.addr_progress') !== '0');
  const [showHomeBtn, setShowHomeBtn] = useState(() => localStorage.getItem('enzli.home_btn') !== '0');
  const [showBmBtn, setShowBmBtn] = useState(() => localStorage.getItem('enzli.bm_btn') !== '0');
  const [showCountBtn, setShowCountBtn] = useState(() => localStorage.getItem('enzli.cnt_btn') !== '0');
  const [splitId, setSplitId] = useState<string | null>(null);
  const [splitRatio, setSplitRatio] = useState(0.5);
  const wasDraggedRef = React.useRef(false);
  const [dropIdx, setDropIdx] = useState<number | null>(null);
  const dropIndexAt = (physX: number) => {
    const x = physX / window.devicePixelRatio;
    const els = Array.from(document.querySelectorAll<HTMLElement>('[data-tab-id]'));
    const i = els.findIndex(el => { const r = el.getBoundingClientRect(); return x < r.left + r.width / 2; });
    return i < 0 ? els.length : i;
  };
  const [folders, setFolders] = useState<TabFolder[]>(() => {
    try {
      const arr = JSON.parse(localStorage.getItem('enzli.tab_folders') || '[]');
      return Array.isArray(arr) ? arr.filter((f: any) => f && typeof f.id === 'string' && typeof f.name === 'string') : [];
    } catch { return []; }
  });
  const [tabCtx, setTabCtx] = useState<{ x: number; y: number; tabId?: string; folderId?: string } | null>(null);
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const hydratedRef = React.useRef(false);

  useEffect(() => {
    if (WIN_ID !== 'main' || !hydratedRef.current) return;
    const usedIds = new Set(tabs.map(t => t.folderId).filter(Boolean));
    const cleaned = folders.filter(f => usedIds.has(f.id));
    if (cleaned.length !== folders.length) {
      setFolders(cleaned);
      return;
    }
    try {
      localStorage.setItem('enzli.tab_folders', JSON.stringify(folders));
      localStorage.setItem('enzli.session_tabs', JSON.stringify(tabs.map(t => ({ title: t.title, url: t.url, folderId: t.folderId }))));
      flushSettingsNow();
    } catch {}
  }, [folders, tabs]);

  useEffect(() => {
    if (!tabCtx) return;
    const closeCtx = () => setTabCtx(null);
    window.addEventListener('pointerdown', closeCtx);
    return () => window.removeEventListener('pointerdown', closeCtx);
  }, [tabCtx]);

  const createFolderWithTab = (tabId: string) => {
    const fid = `fld-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const color = FOLDER_COLORS[folders.length % FOLDER_COLORS.length].hex;
    const nf: TabFolder = { id: fid, name: 'Папка', color, collapsed: true };
    setFolders(prev => [...prev, nf]);
    setTabs(prev => prev.map(t => (t.id === tabId ? { ...t, folderId: fid } : t)));
    setRenamingFolderId(fid);
    setRenameDraft('Папка');
  };

  const assignTabToFolder = (tabId: string, folderId?: string) => {
    setTabs(prev => {
      const moving = prev.find(t => t.id === tabId);
      if (!moving) return prev;
      const updated: Tab = { ...moving, folderId };
      if (!folderId) {
        return prev.map(t => (t.id === tabId ? updated : t));
      }
      const without = prev.filter(t => t.id !== tabId);
      let lastIdx = -1;
      without.forEach((x, idx) => { if (x.folderId === folderId) lastIdx = idx; });
      if (lastIdx >= 0) {
        without.splice(lastIdx + 1, 0, updated);
        return without;
      }
      return prev.map(t => (t.id === tabId ? updated : t));
    });

  };

  const toggleFolderCollapse = (folderId: string) => {
    setFolders(prev => prev.map(f => (f.id === folderId ? { ...f, collapsed: !f.collapsed } : f)));
  };

  const ungroupFolder = (folderId: string) => {
    setTabs(prev => prev.map(t => (t.folderId === folderId ? { ...t, folderId: undefined } : t)));
    setFolders(prev => prev.filter(f => f.id !== folderId));
  };

  const closeFolderTabs = (folderId: string) => {
    const victims = tabs.filter(t => t.folderId === folderId).map(t => t.id);
    victims.forEach(id => closeTab(id));
    setFolders(prev => prev.filter(f => f.id !== folderId));
  };

  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [sleepingIds, setSleepingIds] = useState<Record<string, boolean>>(() => boot.lazySleep || {});
  const [loadingTabs, setLoadingTabs] = useState<Record<string, boolean>>({});
  const loadTimers = React.useRef<Record<string, any>>({});
  const loadStart = React.useRef<Record<string, number>>({});
  const setTabLoading = (id: string, val: boolean) => {
    if (loadTimers.current[id]) { clearTimeout(loadTimers.current[id]); delete loadTimers.current[id]; }
    if (val) {
      loadStart.current[id] = Date.now();
      setLoadingTabs(p => ({ ...p, [id]: true }));
      loadTimers.current[id] = setTimeout(() => {
        setLoadingTabs(p => ({ ...p, [id]: false }));
      }, 1500);
    } else {
      const elapsed = Date.now() - (loadStart.current[id] || 0);
      const wait = Math.max(0, 950 - elapsed);
      loadTimers.current[id] = setTimeout(() => {
        setLoadingTabs(p => ({ ...p, [id]: false }));
      }, wait);
    }
  };
    const [suggestOn, setSuggestOn] = useState(() => localStorage.getItem('enzli.suggest') !== '0');

  const cur = tabs.find(t => t.id === activeId) || tabs[0];
  const [pane, setPane] = useState<'l' | 'r'>('l');
  const [stale, setStale] = useState(0);
  const seq = React.useRef(Date.now());
  const [fs, setFs] = useState(false);
  useEffect(() => {
    invoke('set_ui_zoom', { zoom: Number(localStorage.getItem('enzli.ui_zoom') || '1') }).catch(() => {});
    const uf = listen<boolean>('fullscreen', e => setFs(e.payload));
    const uz = listen<number>('ui-zoom', e => { localStorage.setItem('enzli.ui_zoom', String(e.payload)); window.dispatchEvent(new CustomEvent('enzli-zoom', { detail: e.payload })); });
    return () => { uf.then(f => f()); uz.then(f => f()); };
  }, []);
  const splitTab = splitId && splitId !== cur.id ? tabs.find(t => t.id === splitId) || null : null;

  const act = pane === 'r' && splitTab ? splitTab : cur;
  useEffect(() => { setExtPopupUrl(null); invoke('close_extension_popup').catch(() => {}); }, [act.id]);

  useEffect(() => {
    invoke('set_layout', {
      winId: WIN_ID,
      left: { label: cur.id, url: cur.url },
      right: splitTab ? { label: splitTab.id, url: splitTab.url } : null,
      ratio: splitRatio,
      seq: ++seq.current,
    }).catch(() => {});
  }, [cur.id, cur.url, splitTab?.id, splitTab?.url, stale]);

  useEffect(() => {
    localStorage.setItem('enzli.split_ratio', String(splitRatio));
  }, [splitRatio]);

  useEffect(() => {
    const u1 = listen<any>('split-ratio', e => { const p = e.payload; if (typeof p === 'number') setSplitRatio(p); else if (p && (!p.win || p.win === WIN_ID)) setSplitRatio(p.ratio); });
    const u2 = listen('layout-stale', () => setStale(n => n + 1));
    const u3 = listen<string>('pane-focus', e => {
      setPane(e.payload === splitTab?.id ? 'r' : 'l');
      addrInputRef.current?.blur();
      if (menuRef.current !== 'tab_ctx') closeAllOverlays();
    });
    return () => { [u1, u2, u3].forEach(u => u.then(f => f())); };
  }, [splitTab?.id, extPopupUrl]);

  const toggleSplit = () => {
    if (splitTab) { setSplitId(null); return; }
    const other = tabs.find(t => t.id !== cur.id);
    if (other) { setSplitId(other.id); return; }
    const nid = `tab-${Date.now()}`;
    setTabs(prev => [...prev, { id: nid, title: 'Новая вкладка', url: NEWTAB }]);
    setSplitId(nid);
  };
  const bookmarked = isWeb(act.url) && bms.some((b: any) => b.url === act.url);
  const showHints = focused && hints.length > 0;
  const dropAny = showHints || menu !== '' || Boolean(extPopupUrl);  const cwsBusyRef = React.useRef<Record<string, boolean>>({});
  const runCwsInstall = async (id: string) => {
    const clean = id.trim();
    if (!clean || cwsBusyRef.current[clean]) return;
    cwsBusyRef.current[clean] = true;
    setExtNotice(`Установка (${clean.slice(0, 8)}...)`);
    try {
      const info = await invoke<any>('install_cws_extension', { extId: clean });
      const [realName, popupPath] = String(info.name || info.id).split('||');
      const prev = loadJson('enzli.chrome_exts', []);
      const next = [{
        id: info.id, name: realName || info.id, popup: popupPath || '',
        version: info.version || '1.0', path: info.path, enabled: true
      }, ...prev.filter((x: any) => x.id !== info.id)];
      saveJson('enzli.chrome_exts', next);
      setExts(next);
      setExtNotice(`Установлено: ${realName || info.id}`);
      setMenu('ext');
      setTimeout(() => setExtNotice(''), 4000);
    } catch (err: any) {
      setExtNotice(`Ошибка: ${String(err)}`);
      setTimeout(() => setExtNotice(''), 4500);
    } finally { delete cwsBusyRef.current[clean]; }
  };

  useEffect(() => {
    const syncUi = () => {
      syncActiveTheme(); 
      document.body.classList.remove('font-tech', 'font-geo', 'font-serif', 'font-code', 'font-round');
      const fCls = localStorage.getItem('enzli.font') || '';
      if (fCls) document.body.classList.add(fCls);
      setCompact(localStorage.getItem('enzli.compact') === '1');
      setShowHomeBtn(localStorage.getItem('enzli.home_btn') !== '0');
      setShowBmBtn(localStorage.getItem('enzli.bm_btn') !== '0');
      setShowCountBtn(localStorage.getItem('enzli.cnt_btn') !== '0');
      setHeaderH(Number(localStorage.getItem('enzli.header_h') || (localStorage.getItem('enzli.compact') === '1' ? '40' : '50')));
      setTabWidth(localStorage.getItem('enzli.tab_width') || 'normal');
      setTabClose(localStorage.getItem('enzli.tab_close') || 'always');
      setSbBadge(localStorage.getItem('enzli.sidebar_folder_badge') !== '0');
      setSbAddPos(localStorage.getItem('enzli.sidebar_add_pos') || 'top');
      const nextAi = localStorage.getItem('enzli.ai_open') === '1';
      setAiOpen(nextAi);
      invoke('set_privacy_config', {
        cfg: {
          ...readPrivacyCfg(Number(localStorage.getItem('enzli.header_h') || (localStorage.getItem('enzli.compact') === '1' ? '40' : '50'))),
          ai_width: nextAi ? 350 : 0,
        },
      }).catch(() => {}); setTabSleepIcon(localStorage.getItem('enzli.tab_sleep_icon') || 'always');
      setAddrWidth(localStorage.getItem('enzli.addr_width') || 'normal');
      setAddrShape(localStorage.getItem('enzli.addr_shape') || 'rounded');
      setHeaderPreset(localStorage.getItem('enzli.header_preset') || 'enzli');
      setHeaderLayout(localStorage.getItem('enzli.header_layout') || 'classic');
      setHeaderBtnSize(localStorage.getItem('enzli.header_btn_size') || 'm');
      setNavOrder(loadOrderList('enzli.nav_order', DEFAULT_NAV_ITEMS));
      setRightOrder(loadOrderList('enzli.right_order', DEFAULT_RIGHT_ITEMS));
      setAddrProg(localStorage.getItem('enzli.addr_progress') !== '0');
      setSuggestOn(localStorage.getItem('enzli.suggest') !== '0');
      setBms(loadJson('enzli.bookmarks', []));
      setExts(loadJson('enzli.chrome_exts', []));
    };
    installSettingsPersistence();
    restoreSettingsFromDisk().then(restored => {
      hydratedRef.current = true;
      if (restored) {
        syncUi();
        if (WIN_ID === 'main') {
          try {
            const diskFolders = JSON.parse(localStorage.getItem('enzli.tab_folders') || '[]');
            const diskTabs = JSON.parse(localStorage.getItem('enzli.session_tabs') || '[]');
            if (Array.isArray(diskFolders) && diskFolders.length > 0 && Array.isArray(diskTabs) && diskTabs.length > 0) {
              const base = Date.now();
              const rebuilt: Tab[] = diskTabs.map((t: any, i: number) => ({
                id: `tab-${base}-${i + 1}`,
                title: repairMojibake(String(t.title || 'Новая вкладка')),
                url: repairMojibake(String(t.url || NEWTAB)),
                folderId: typeof t.folderId === 'string' && t.folderId ? t.folderId : undefined,
              }));
              setFolders(diskFolders);
              setTabs(rebuilt);
              const idx = Number(localStorage.getItem('enzli.session_idx') || '0');
              setActiveId((rebuilt[idx] || rebuilt[0]).id);
            }
          } catch {}
        }
        invoke('set_privacy_config', { cfg: readPrivacyCfg(Number(localStorage.getItem('enzli.header_h') || (localStorage.getItem('enzli.compact') === '1' ? '40' : '50'))) }).catch(() => {});
      }
    });
    syncUi();
    invoke('set_privacy_config', {
      cfg: {
        proxy: localStorage.getItem('enzli.proxy') || '',
        proxy_user: localStorage.getItem('enzli.p_user') || '',
        proxy_pass: localStorage.getItem('enzli.p_pass') || '',
        block_webrtc: localStorage.getItem('enzli.webrtc') !== '0',
        block_trackers: localStorage.getItem('enzli.trackers') !== '0',
        strip_referrer: localStorage.getItem('enzli.referrer') === '1',
        https_only: localStorage.getItem('enzli.https') === '1',
        doh_url: localStorage.getItem('enzli.doh') || '',
        download_dir: localStorage.getItem('enzli.dl_dir') || '',
        zoom: 1,
        top_height: (localStorage.getItem('enzli.header_layout') || 'classic') === 'two_row' ? (Number(localStorage.getItem('enzli.header_h') || '50') === 40 ? 72 : Number(localStorage.getItem('enzli.header_h') || '50') === 58 ? 86 : 76) : Number(localStorage.getItem('enzli.header_h') || (localStorage.getItem('enzli.compact') === '1' ? '40' : '50')),
        side_width: (localStorage.getItem('enzli.header_layout') || 'classic') === 'sidebar' ? 46 : 0,
        extensions: getExtPaths()
      }
    }).catch(() => {});
    const runZapretAuto = async (force = false) => {
      if (localStorage.getItem('enzli.zapret_autostart') !== '1') return;
      const excl = localStorage.getItem('enzli.zapret_exclude') === '1';
      const pr = localStorage.getItem('enzli.zapret_preset') || 'general.bat';
      await invoke('zapret_set_exclude', { enabled: excl, preset: pr }).catch(() => {});
      await invoke('zapret_start', { preset: pr, force }).catch(() => {});
    };
    runZapretAuto(true);
    let lastAutoSig = `${localStorage.getItem('enzli.zapret_autostart')}|${localStorage.getItem('enzli.zapret_preset')}|${localStorage.getItem('enzli.zapret_exclude')}`;
    const onHydratedZap = () => {
      const sig = `${localStorage.getItem('enzli.zapret_autostart')}|${localStorage.getItem('enzli.zapret_preset')}|${localStorage.getItem('enzli.zapret_exclude')}`;
      if (sig !== lastAutoSig) {
        lastAutoSig = sig;
        runZapretAuto(true);
      }
    };
    window.addEventListener('enzli-ui-change', onHydratedZap);
    invoke<any>('zapret_check_update')
      .then(res => {
        if (!res?.installed) return;
        const note = res.outdated
          ? `Устарело (${res.local || '?'} в†’ ${res.remote})`
          : res.remote
            ? `Последняя версия (${res.remote})`
            : res.local
              ? `Последняя версия (${res.local})`
              : '';
        if (note) localStorage.setItem('enzli.zapret_update_state', note);
      })
      .catch(() => {});
    const unUpd = subscribeUpdate(setUpdState);
    const updTimer = setTimeout(() => { if (localStorage.getItem('enzli.auto_update') !== '0') checkAppUpdate(true); }, 4000);
    window.addEventListener('enzli-ui-change', syncUi);
    return () => { clearTimeout(updTimer); unUpd(); window.removeEventListener('enzli-ui-change', syncUi); };
  }, []);

  useEffect(() => {
    let last = '';
    const id = setInterval(() => {
      invoke<any[]>('get_downloads')
        .then(list => { const v = JSON.stringify(list); if (Array.isArray(list) && v !== last) { last = v; setDls(list); saveJson('enzli.downloads', list); } })
        .catch(() => {});
    }, 900);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const uLoad = listen<any>('tab-loading', e => { if (e.payload?.label && tabsRef.current.some(x => x.id === e.payload.label)) setTabLoading(e.payload.label, Boolean(e.payload.loading)); });
    const u1 = listen<any>('tab-url', e => {
      setTabs(ts => ts.map(t => (t.id === e.payload.label && !t.url.startsWith('enzli://') ? { ...t, url: repairMojibake(String(e.payload.url || '')) } : t)));
      pushHistory('', e.payload.url);
    });
    const u2 = listen<any>('tab-title', e => {
      const label = e.payload?.label; const title = typeof e.payload?.title === 'string' ? repairMojibake(e.payload.title) : e.payload?.title;
      if (typeof title === 'string' && title.startsWith('__ENZLI_URL__:')) return;
      if (typeof title === 'string' && title.startsWith('__ENZLI_EXT__:')) {
        runCwsInstall(title.slice(14));
        return;
      }
      setTabs(ts => ts.map(t => {
        if (t.id !== label || t.url.startsWith('enzli://')) return t;
        updateHistoryTitle(t.url, title);
        return { ...t, title };
      }));
    });
    const u3 = listen<any>('tab-open-new', e => { const from = e.payload?.from; if (e.payload?.url && (!from || tabsRef.current.some(x => x.id === from))) addTab(e.payload.url); });
    const uHover = listen<number | null>('tab-drag-hover', e => setDropIdx(e.payload === null ? null : dropIndexAt(e.payload)));
    const uMerge = listen<{ url?: string; title?: string; x: number }>('merge-tab-in', e => {
      const { url, title, x } = e.payload;
      setDropIdx(null);
      if (!url) return;
      const at = dropIndexAt(x);
      const id = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      setSplitId(null);
      setTabs(ts => [...ts.slice(0, at), { id, title: title || url, url }, ...ts.slice(at)]);
      setActiveId(id);
    });
    const uCws = listen<any>('cws-install-req', e => { if (e.payload?.id) runCwsInstall(e.payload.id); });
    const uCwsProg = listen<any>('cws-install-progress', e => {
      if (e.payload?.id) setExtNotice(`Скачивание расширения (${String(e.payload.id).slice(0, 8)}...)`);
    });
    const uCwsErr = listen<any>('cws-install-error', e => {
      setExtNotice(String(e.payload?.msg || 'Ошибка загрузки расширения'));
      setTimeout(() => setExtNotice(''), 5500);
    });
    const uCwsDone = listen<any>('cws-extension-installed', e => {
      const info = e.payload;
      if (!info?.id) return;
      const [realName, popupPath] = String(info.name || info.id).split('||');
      const prev = loadJson('enzli.chrome_exts', []);
      const next = [{
        id: info.id, name: realName || info.id, popup: popupPath || '',
        version: info.version || '1.0', path: info.path, enabled: true
      }, ...prev.filter((x: any) => x.id !== info.id)];
      saveJson('enzli.chrome_exts', next);
      setExts(next);
      setExtNotice(`Установлено: ${realName || info.id}`);
      setTimeout(() => setExtNotice(''), 4000);
    });
    return () => { uLoad.then(f => f()); u1.then(f => f()); u2.then(f => f()); u3.then(f => f()); uMerge.then(f => f()); uHover.then(f => f()); uCws.then(f => f()); uCwsProg.then(f => f()); uCwsErr.then(f => f()); uCwsDone.then(f => f()); };
  }, []);

  useEffect(() => {
    if (!focused) setAddr(act.url === NEWTAB ? '' : formatDisplayUrl(act.url));
  }, [act.id, act.url, focused]);

  useEffect(() => {
    setHintIdx(-1);
    if (!suggestOn || !focused || !isSearchInput(addr)) { setHints([]); return; }
    const t = setTimeout(() => {
      if (localStorage.getItem('enzli.anon_suggest') !== '0') {
        fetch(`https://duckduckgo.com{encodeURIComponent(addr)}&type=list`)
          .then(r => r.json())
          .then(d => setHints(Array.isArray(d) && Array.isArray(d[1]) ? d[1].slice(0, 6) : []))
          .catch(() => invoke<string[]>('fetch_suggestions', { q: addr }).then(setHints).catch(() => setHints([])));
      } else {
        invoke<string[]>('fetch_suggestions', { q: addr }).then(setHints).catch(() => setHints([]));
      }
    }, 200);
    return () => clearTimeout(t);
  }, [addr, suggestOn, focused]);

  useEffect(() => {
    const hasFolders = folders.length > 0 || tabs.some(t => Boolean(t.folderId));
    if (localStorage.getItem('enzli.restore') !== '1' && !hasFolders) return;
    localStorage.setItem('enzli.session_tabs', JSON.stringify(tabs.map(t => ({ title: t.title, url: t.url, folderId: t.folderId }))));
    localStorage.setItem('enzli.session_idx', String(Math.max(0, tabs.findIndex(t => t.id === activeId))));
  }, [tabs, folders, activeId]);

  const openFind = () => {
    if (!isWeb(act.url)) return;
    invoke('overlay', { label: 'find-bar', show: true, activate: true, x: window.innerWidth - 368, y: (compact ? 40 : 50) + 8, w: 350, h: 46, data: act.id }).catch(() => {});
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyF') { e.preventDefault(); openFind(); }
    };
    window.addEventListener('keydown', onKey);
    const openExternalUrls = (urls: string[]) => {
      if (!Array.isArray(urls) || urls.length === 0) return;
      urls.forEach((u, idx) => {
        if (!u) return;
        if (idx === 0 && tabs.length === 1 && tabs[0].url === NEWTAB) open(u);
        else addTab(u);
      });
    };
    invoke<string[]>('take_pending_open_urls').then(openExternalUrls).catch(() => {});
    const unExtUrls = listen<string[]>('external-open-urls', e => openExternalUrls(e.payload));
    const unHk = listen<string>('app-hotkey', e => { if (e.payload === 'find') openFind(); });
    invoke<boolean>('win_control', { winId: WIN_ID, action: 'query' }).then(v => setMaximized(Boolean(v))).catch(() => {});
    const unMax = listen<boolean>('window-maximized', e => setMaximized(Boolean(e.payload)));
    const unSleep = listen<any>('tab-suspended', e => {
      const rawLbl = String(e.payload?.label || '');
      const cleanId = rawLbl.replace(/^tab-/, '');
      if (cleanId) setSleepingIds(prev => ({ ...prev, [cleanId]: true }));
    });
    return () => { window.removeEventListener('keydown', onKey); unExtUrls.then(f => f()); unHk.then(f => f()); unMax.then(f => f()); unSleep.then(f => f()); };
  }, [act.id, act.url, compact]);

  useEffect(() => {
    if (sleepingIds[cur.id]) {
      setSleepingIds(prev => { const n = { ...prev }; delete n[cur.id]; return n; });
    }
  }, [cur.id]);

  useEffect(() => { localStorage.setItem('enzli.open_tabs_count', String(tabs.length)); }, [tabs.length]);

  const lastActiveRef = React.useRef<Record<string, number>>({});
  useEffect(() => {
    lastActiveRef.current[cur.id] = Date.now();
    if (splitTab?.id) lastActiveRef.current[splitTab.id] = Date.now();
  }, [cur.id, splitTab?.id]);

  useEffect(() => {

    const syncMemSaver = () => {
      const raw = localStorage.getItem('enzli.sleep_mins');
      const mins = raw === null ? 0 : Math.max(0, Number(raw) || 0);
      const wl = (localStorage.getItem('enzli.sleep_whitelist') || '').split(/[,\n]+/).map(s => s.trim()).filter(Boolean);
      const skipMedia = localStorage.getItem('enzli.sleep_skip_media') !== '0';
      invoke('set_memory_saver', { minutes: mins, whitelist: wl, skipMedia }).catch(() => {});
    };
    syncMemSaver();
    window.addEventListener('enzli-ui-change', syncMemSaver);
    return () => { window.removeEventListener('enzli-ui-change', syncMemSaver); };
  }, [tabs, cur.id, splitTab?.id]);

  useEffect(() => {
    const webOn = isWeb(cur.url) || Boolean(splitTab && isWeb(splitTab.url));
    document.body.dataset.webActive = webOn ? '1' : '0';
    window.dispatchEvent(new Event('enzli-tab-mode'));
  }, [cur.url, splitTab?.url]);

  const nav = React.useRef<Record<string, { back: Snap[]; fwd: Snap[] }>>({});
  const put = (id: string, v: Snap) => setTabs(ts => ts.map(t => (t.id === id ? { ...t, ...v } : t)));
  const openIn = (id: string, raw: string) => {
    const url = toUrl(raw);
    const t = tabs.find(x => x.id === id);
    if (!t) return;
    const h = (nav.current[id] ??= { back: [], fwd: [] });
    h.fwd = [];
    if (url !== t.url && (t.url.startsWith('enzli://') || url.startsWith('enzli://'))) h.back.push({ url: t.url, title: t.title });
    put(id, { url, title: url === NEWTAB ? 'Новая вкладка' : url });
    if (isWeb(url)) {
      pushHistory('', url);
      invoke('navigate_tab_webview', { label: id, url }).catch(() => {});
    }
  };
  const open = (raw: string) => {
    const isQuery = isSearchInput(raw);
    const inNew = localStorage.getItem('enzli.search_newtab') === '1';
    const sameOnNtp = localStorage.getItem('enzli.search_newtab_same') !== '0';
    if (isQuery && inNew && !(sameOnNtp && act.url === NEWTAB)) {
      const url = toUrl(raw);
      const id = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const bg = localStorage.getItem('enzli.search_bg') === '1';
      setTabs(ts => [...ts, { id, title: raw.trim(), url }]);
      pushHistory('', url);
      invoke('navigate_tab_webview', { label: id, url }).catch(() => {});
      if (!bg) { setSplitId(null); setActiveId(id); }
      return;
    }
    openIn(act.id, raw);
  };
  const step = async (dir: 'back' | 'fwd') => {
    const id = act.id;
    const h = (nav.current[id] ??= { back: [], fwd: [] });
    if (isWeb(act.url)) {
      const moved = await invoke<boolean>(dir === 'back' ? 'webview_go_back' : 'webview_go_forward', { label: id }).catch(() => false);
      if (moved) return;
    }
    const snap = h[dir].pop();
    if (snap) {
      h[dir === 'back' ? 'fwd' : 'back'].push({ url: act.url, title: act.title });
      put(id, snap);
      if (isWeb(snap.url)) {
        invoke('navigate_tab_webview', { label: id, url: snap.url }).catch(() => {});
      }
    }
  };

  const addTab = (raw = NEWTAB) => { setSplitId(null);
    const url = toUrl(raw);
    const id = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    setTabs(ts => [...ts, { id, title: url === NEWTAB ? 'Новая вкладка' : url, url }]);
    setActiveId(id);
  };

  const closeTab = (id: string, moved = false) => { if (id === splitId) setSplitId(null);
    if (!moved && localStorage.getItem('enzli.wipe_on_tab_close') === '1') {
      const closing = tabs.find(t => t.id === id);
      if (closing && /^https?:\/\//i.test(closing.url)) {
        try {
          const host = new URL(closing.url).hostname.toLowerCase().replace(/^www\./, '');
          const wl = (localStorage.getItem('enzli.wipe_whitelist') || '')
            .split(/[,;\s]+/)
            .map(s => s.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, ''))
            .filter(Boolean);
          const isSafe = wl.some(w => host === w || host.endsWith('.' + w));
          if (host && !isSafe) {
            invoke('wipe_domain_cookies', { domain: host }).catch(() => {});
          }
        } catch {}
      }
    }
    invoke('close_tab_webview', { label: id }).catch(() => {});
    const ts = tabsRef.current;
    if (ts.length <= 1) {
      const nid = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      setTabs([{ id: nid, title: 'Новая вкладка', url: NEWTAB }]);
      setActiveId(nid);
    } else {
      const idx = ts.findIndex(t => t.id === id);
      const next = ts.filter(t => t.id !== id);
      setTabs(next);
      setActiveId(a => (a === id ? next[Math.max(0, idx - 1)].id : a));
    }
  };

  const toggleBm = () => {
    const next = bookmarked
      ? bms.filter((b: any) => b.url !== act.url)
      : [{ id: String(Date.now()), url: act.url, title: act.title || act.url, folder: '' }, ...bms];
    setBms(next);
    saveJson('enzli.bookmarks', next);
  };

  useEffect(() => {
  }, []);

  const addrFormRef = React.useRef<HTMLFormElement>(null);
  const addrInputRef = React.useRef<HTMLInputElement>(null);
  const openTabCtxOverlay = (ctx: any, x: number, y: number, w = 228, h = 210) => {
    setMenu('tab_ctx');
    menuRef.current = 'tab_ctx';
    const px = Math.max(6, Math.min(x, window.innerWidth - w - 6));
    invoke('overlay', {
      label: 'header-popup',
      show: true,
      activate: true,
      x: px,
      y,
      w,
      h,
      data: { mode: 'tab_ctx', ctx, tabs, folders, activeId, px, py: y }
    }).catch(() => {});
  };
  useEffect(() => {
    if (!menu) return;
    const onGlobalDown = (e: PointerEvent) => {
      if (e.button === 0) closeAllOverlays();
    };
    window.addEventListener('pointerdown', onGlobalDown, true);
    return () => window.removeEventListener('pointerdown', onGlobalDown, true);
  }, [menu]);
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null);
  const showPopup = (mode: string, x: number, y: number, w: number, h: number) =>
    invoke('overlay', { label: 'header-popup', show: true, activate: mode !== 'hints', x, y, w, h, data: { mode, tabs, folders, activeId, activeUrl: act.url, hints, idx: hintIdx } }).catch(() => {});
  const menuRef = React.useRef('');
  menuRef.current = menu;
  const lastClosed = React.useRef<{ mode: string; at: number }>({ mode: '', at: 0 });
  const [vpnVisible, setVpnVisible] = useState(() => {
    try {
      const s = JSON.parse(localStorage.getItem('enzli.vless_subs') || '[]');
      const n = JSON.parse(localStorage.getItem('enzli.vless_nodes') || '[]');
      return s.length > 0 || n.length > 0;
    } catch { return false; }
  });
  const [vpnActive, setVpnActive] = useState(() => localStorage.getItem('enzli.proxy_on') === '1');
  useEffect(() => {
    const syncVpnBtn = () => {
      try {
        const s = JSON.parse(localStorage.getItem('enzli.vless_subs') || '[]');
        const n = JSON.parse(localStorage.getItem('enzli.vless_nodes') || '[]');
        setVpnVisible(s.length > 0 || n.length > 0);
      } catch {}
      invoke<any>('vless_status').then(st => { if (st) setVpnActive(Boolean(st.running)); }).catch(() => {});
    };
    syncVpnBtn();
    invoke<any>('vless_status').then(async s => {
      const autoConn = localStorage.getItem('enzli.vpn_auto_connect') === '1';
      const actNodeId = localStorage.getItem('enzli.vless_active_id') || '';
      if (!s?.running && autoConn && actNodeId) {
        try {
          const allNodes: VlessNode[] = JSON.parse(localStorage.getItem('enzli.vless_nodes') || '[]');
          const node = allNodes.find(n => n.id === actNodeId);
          if (node) {
            const appMode = (localStorage.getItem('enzli.vpn_app_mode') as any) || 'all';
            const apps = (() => { try { return JSON.parse(localStorage.getItem('enzli.vpn_apps') || '[]'); } catch { return []; } })();
            const rMode = localStorage.getItem('enzli.route_mode') || 'ru';
            const doms = (() => { try { return JSON.parse(localStorage.getItem('enzli.route_domains') || '[]'); } catch { return []; } })();
            const cfgJson = buildXrayConfig(node, 10808, { httpPort: 10809, appMode, apps, routeMode: rMode, customDomains: doms });
            await invoke('vless_start', { configJson: cfgJson, name: node.name });
            const svc = sourceOf(node);
            localStorage.setItem('enzli.proxy_on', '1');
            localStorage.setItem('enzli.proxy_service', svc);
            localStorage.setItem('enzli.proxy', 'socks5://127.0.0.1:10808');
            localStorage.setItem('enzli.proxy_bypass', buildBypassString(rMode, doms));
            const rawH = Number(localStorage.getItem('enzli.header_h') || (localStorage.getItem('enzli.compact') === '1' ? '40' : '50'));
  const curLay = localStorage.getItem('enzli.header_layout') || 'classic';
  const topH = curLay === 'island' ? (rawH === 40 ? 46 : rawH === 58 ? 62 : 54) : curLay === 'two_row' ? (rawH === 40 ? 72 : rawH === 58 ? 86 : 76) : rawH;
            await invoke('set_privacy_config', { cfg: readPrivacyCfg(topH) }).catch(() => {});
            syncVpnBtn();
            return;
          }
        } catch {}
      }
      const curPx = localStorage.getItem('enzli.proxy') || '';
      if (!s?.running && curPx.includes('127.0.0.1:10808')) {
        localStorage.setItem('enzli.proxy', '');
        localStorage.setItem('enzli.proxy_on', '0');
        const topH = Number(localStorage.getItem('enzli.header_h') || (localStorage.getItem('enzli.compact') === '1' ? '40' : '50'));
        invoke('set_privacy_config', { cfg: readPrivacyCfg(topH) }).catch(() => {});
        syncVpnBtn();
      }
    }).catch(() => {});
    const unVpn = listen('vpn-state-changed', syncVpnBtn);
    window.addEventListener('enzli-vless-sync', syncVpnBtn);
    const tid = setInterval(syncVpnBtn, 3000);
    return () => { window.removeEventListener('enzli-vless-sync', syncVpnBtn); unVpn.then(f => f()); clearInterval(tid); };
  }, []);

  const openPopup = (mode: '' | 'bm' | 'dl' | 'ext' | 'vpn' | 'tabs', rect?: DOMRect) => {
    if (mode && lastClosed.current.mode === mode && Date.now() - lastClosed.current.at < 300) {
      lastClosed.current = { mode: '', at: 0 };
      return;
    }
    setMenu(mode);
    setFocused(false);
    if (!mode) { invoke('overlay', { label: 'header-popup', show: false, activate: false, x: 0, y: 0, w: 0, h: 0, data: null }).catch(() => {}); return; }
    const w = mode === 'tabs' ? 270 : mode === 'ext' ? 300 : mode === 'vpn' ? 340 : 330;
    showPopup(mode, rect ? (mode === 'bm' ? rect.left : rect.right - w) : 12, (rect ? rect.bottom : 50) + 6, w, mode === 'vpn' ? 420 : 360);
  };

  useEffect(() => {
    const handleAct = (act: string, val: any) => {
      if (act !== 'vpn_sync' && !(act === 'folder_act' && val?.keepOpen)) {
        if (act === 'close' && menuRef.current) lastClosed.current = { mode: menuRef.current, at: Date.now() };
        setMenu('');
        invoke('overlay', { label: 'header-popup', show: false, activate: false, x: 0, y: 0, w: 0, h: 0, data: null }).catch(() => {});
      }
      if (act === 'open' && val) { setFocused(false); open(val); }
      else if (act === 'add_tab') addTab(val || NEWTAB);
      else if (act === 'select_tab' && val) setActiveId(val);
      else if (act === 'close_tab' && val) closeTab(val);
      else if (act === 'ext_popup' && val) setExtPopupUrl(val);
      else if (act === 'vpn_sync') {
        invoke<any>('vless_status').then(async s => {
          const on = Boolean(s?.running);
          localStorage.setItem('enzli.proxy_on', on ? '1' : '0');
          const rMode = localStorage.getItem('enzli.route_mode') || 'ru';
          const doms = (() => { try { return JSON.parse(localStorage.getItem('enzli.route_domains') || '[]'); } catch { return []; } })();
          const px = on ? 'socks5://127.0.0.1:10808' : '';
          const byp = buildBypassString(rMode, doms);
          localStorage.setItem('enzli.proxy', px);
          localStorage.setItem('enzli.proxy_bypass', byp);
          const topH = Number(localStorage.getItem('enzli.header_h') || (localStorage.getItem('enzli.compact') === '1' ? '40' : '50'));
          await invoke('set_privacy_config', { cfg: readPrivacyCfg(topH) }).catch(() => {});
          if (activeId) {
            await invoke('webview_reload', { label: 'tab-' + activeId }).catch(() => {});
          }
          window.dispatchEvent(new Event('enzli-vless-sync'));
        }).catch(() => {});
      }
      else if (act === 'folder_act' && val) {
        if (!val.keepOpen) closeAllOverlays();
        const op = String(val.op || '');
        if (op === 'create_with_tab' && val.tabId) createFolderWithTab(val.tabId);
        else if (op === 'assign' && val.tabId) assignTabToFolder(val.tabId, val.folderId || undefined);
        else if (op === 'toggle_collapse' && val.folderId) toggleFolderCollapse(val.folderId);
        else if (op === 'select_tab' && val.tabId) { setActiveId(val.tabId); setPane('l'); }
        else if (op === 'close_tab' && val.tabId) closeTab(val.tabId);
        else if (op === 'sleep_tab' && val.tabId) invoke('suspend_tab_webview', { label: val.tabId }).catch(() => {});
        else if (op === 'rename_prompt' && val.folderId) {
          const f = folders.find(x => x.id === val.folderId);
          if (f) { setRenamingFolderId(f.id); setRenameDraft(f.name); }
        }
        else if (op === 'recolor' && val.folderId && val.color) {
          setFolders(prev => prev.map(x => (x.id === val.folderId ? { ...x, color: val.color } : x)));
        }
        else if (op === 'reicon' && val.folderId && val.icon) {
          setFolders(prev => prev.map(x => (x.id === val.folderId ? { ...x, icon: val.icon } : x)));
        }
        else if (op === 'ungroup' && val.folderId) ungroupFolder(val.folderId);
        else if (op === 'close_folder' && val.folderId) closeFolderTabs(val.folderId);
        else if (op === 'add_in_folder' && val.folderId) {
          setSplitId(null);
          const id = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
          setTabs(ts => {
            let lastIdx = -1;
            ts.forEach((x, idx) => { if (x.folderId === val.folderId) lastIdx = idx; });
            const newTab: Tab = { id, title: 'Новая вкладка', url: NEWTAB, folderId: val.folderId };
            if (lastIdx >= 0) {
              const copy = [...ts];
              copy.splice(lastIdx + 1, 0, newTab);
              return copy;
            }
            return [...ts, newTab];
          });
          setActiveId(id);
        }
        else if (op === 'reorder_folders' && Array.isArray(val.order)) {
          setFolders(prev => {
            const map = new Map(prev.map(f => [f.id, f]));
            const next = val.order.map((id: string) => map.get(id)).filter(Boolean) as TabFolder[];
            prev.forEach(f => { if (!next.some(x => x.id === f.id)) next.push(f); });
            return next;
          });
        }
      }
    };
    const unAct = listen<any>('popup-action', e => { if (e.payload) handleAct(e.payload.act, e.payload.val); });
    return () => { unAct.then(f => f()); };
  }, [tabs, activeId, act.id]);
  const showingHints = React.useRef(false);
  useEffect(() => {
    const r = addrFormRef.current?.getBoundingClientRect();
    if (focused && hints.length > 0 && r) {
      showingHints.current = true;
      showPopup('hints', r.left, r.bottom + 6, 320, Math.min(240, hints.length * 34 + 10));
    } else if (showingHints.current) {
      showingHints.current = false;
      invoke('overlay', { label: 'header-popup', show: false, activate: false, x: 0, y: 0, w: 0, h: 0, data: null }).catch(() => {});
    }
  }, [hints, hintIdx, focused]);

  useEffect(() => { invoke('find_in_tab', { label: act.id, query: '', forward: true, findNext: false }).catch(() => {}); invoke('overlay', { label: 'find-bar', show: false, activate: false, x: 0, y: 0, w: 0, h: 0, data: null }).catch(() => {}); }, [activeId]);
  const closeAllOverlays = () => { setFocused(false);
    setMenu(''); invoke('overlay', { label: 'header-popup', show: false, activate: false, x: 0, y: 0, w: 0, h: 0, data: null }).catch(() => {});
    if (extPopupUrl) {
      setExtPopupUrl(null);
      invoke('close_extension_popup').catch(() => {});
    }
  };

  
  const [paletteOpen, setPaletteOpen] = useState(false);

  const togglePalette = (next?: boolean) => {
    setPaletteOpen(prev => {
      const val = typeof next === 'boolean' ? next : !prev;
      invoke('set_webview_hidden', { hidden: val }).catch(() => {});
      return val;
    });
  };

  const panicBurnSession = async () => {
    const freshId = 't-' + Date.now();
    setTabs([{ id: freshId, title: 'Новая вкладка', url: NEWTAB }]);
    setActiveId(freshId);
    setSplitId(null);
    setPane('l');
    localStorage.removeItem('enzli.history');
    await invoke('suspend_all_webviews').catch(() => {});
    await invoke('clear_browser_data', { cookies: true, cache: true, passwords: false }).catch(() => {});
    await invoke('ghost_toggle', { enabled: true }).catch(() => {});
    await invoke('ghost_rotate').catch(() => {});
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const hk = loadHotkeys();
      if (matchesHotkey(e, hk.palette)) { e.preventDefault(); togglePalette(); return; }
      if (e.key === 'Escape' && paletteOpen) { e.preventDefault(); togglePalette(false); return; }
      const tag = (e.target as HTMLElement)?.tagName;
      const isInput = tag === 'INPUT' || tag === 'TEXTAREA';
      if (matchesHotkey(e, hk.new_tab)) { e.preventDefault(); addTab(NEWTAB); }
      else if (matchesHotkey(e, hk.close_tab)) { e.preventDefault(); closeTab(activeId); }
      else if (matchesHotkey(e, hk.focus_url)) { e.preventDefault(); (document.querySelector('input[placeholder*="Поиск"]') as HTMLInputElement)?.focus(); }
      else if (matchesHotkey(e, hk.toggle_split) && !isInput) { e.preventDefault(); setSplitId(s => s ? null : (tabs.find(t => t.id !== activeId)?.id || null)); }
      else if (matchesHotkey(e, hk.open_settings)) { e.preventDefault(); addTab(SETTINGS_URL); }
      else if (matchesHotkey(e, hk.open_extensions) && !isInput) { e.preventDefault(); localStorage.setItem('enzli.settings_sec', 'enzli://extensions'); const ex = tabs.find(t => t.url === SETTINGS_URL); if (ex) { setActiveId(ex.id); setPane('l'); window.dispatchEvent(new Event('enzli-ui-change')); } else { addTab(SETTINGS_URL); } }
      else if (matchesHotkey(e, hk.rotate_ghost) && !isInput) { e.preventDefault(); invoke<any>('ghost_rotate').then(g => { window.dispatchEvent(new Event('enzli-ui-change')); if (g?.persona) { setExtNotice('Ghost: ' + g.persona); setTimeout(() => setExtNotice(''), 2500); }  }).catch(() => {}); }
      else if (matchesHotkey(e, hk.panic_burn)) { e.preventDefault(); panicBurnSession(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [paletteOpen, activeId, tabs]);

  const [aiOpen, setAiOpen] = useState(() => localStorage.getItem('enzli.ai_open') === '1');
  const [sbHoverTip, setSbHoverTip] = useState<{ top: number; title: string; sub?: string; color?: string } | null>(null);
  const sidebarNode = (
    <aside onMouseLeave={() => setSbHoverTip(null)} className="w-[46px] shrink-0 bg-[#0b0b10] flex flex-col items-center px-1.5 py-2 select-none z-20">
      {sbAddPos !== 'list' && (
        <div className="pb-1.5 mb-1.5 border-b border-zinc-800/80">
          <button
            type="button"
            onClick={() => addTab(NEWTAB)}
            onMouseEnter={e => {
              const r = e.currentTarget.getBoundingClientRect();
              setSbHoverTip({ top: r.top, title: 'Новая вкладка', sub: 'Ctrl + T' });
            }}
            onMouseLeave={() => setSbHoverTip(null)}
            className="w-8 h-8 rounded-lg hover:bg-zinc-800/90 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer shrink-0 transition"
          >
            <Plus className="w-4 h-4 shrink-0" />
          </button>
        </div>
      )}
      <div className="flex-1 w-full overflow-y-auto overflow-x-visible flex flex-col items-center gap-1.5">
        {[
          ...folders.flatMap(f => tabs.filter(x => x.folderId === f.id)),
          ...tabs.filter(x => !x.folderId || !folders.some(f => f.id === x.folderId)),
        ].map((t, i, orderedTabs) => {
          const fld = t.folderId ? folders.find(f => f.id === t.folderId) : undefined;
          const prevSame = i > 0 && t.folderId && orderedTabs[i - 1].folderId === t.folderId;
          const fTabs = fld ? tabs.filter(x => x.folderId === fld.id) : [];
          const showHdr = Boolean(fld && !prevSame);
          const hiddenByFld = Boolean(fld?.collapsed && t.id !== activeId && t.id !== splitId);

          return (
            <React.Fragment key={t.id}>
              {showHdr && fld && (
                <div
                  data-no-drag="true"
                  data-side-folder-id={fld.id}
                  onClick={e => {
                    const r = e.currentTarget.getBoundingClientRect();
                    if (fld.collapsed) {
                      const popH = Math.min(340, 82 + fTabs.length * 32);
                      openTabCtxOverlay({ kind: 'folder_peek', folderId: fld.id }, r.right + 6, r.top, 260, popH);
                    } else {
                      toggleFolderCollapse(fld.id);
                    }
                  }}
                  onContextMenu={e => {
                    e.preventDefault();
                    e.stopPropagation();
                    const r = e.currentTarget.getBoundingClientRect();
                    openTabCtxOverlay({ kind: 'folder', folderId: fld.id }, r.right + 6, r.top, 236, 336);
                  }}
                  onMouseEnter={e => {
                    const r = e.currentTarget.getBoundingClientRect();
                    setSbHoverTip({ top: r.top, title: fld.name, sub: `Папка · ${fTabs.length} вкл.`, color: fld.color });
                  }}
                  onMouseLeave={() => setSbHoverTip(null)}
                  style={{
                    borderColor: dragOverFolderId === fld.id ? 'var(--a)' : `${fld.color}75`,
                    backgroundColor: dragOverFolderId === fld.id ? 'color-mix(in srgb, var(--a) 28%, transparent)' : `${fld.color}22`,
                  }}
                  className="relative w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer hover:brightness-110 shrink-0 transition"
                >
                  {renderFolderGlyph(fld.icon, fld.color, fTabs)}
                  {sbBadge && (
                    <span
                      style={{ backgroundColor: fld.color }}
                      className="absolute -bottom-1 -right-1 min-w-[14px] h-[14px] px-0.5 rounded-full text-[9px] font-bold leading-none text-black flex items-center justify-center shadow"
                    >
                      {fTabs.length}
                    </span>
                  )}
                </div>
              )}
              {!hiddenByFld && (
                <div
                  data-no-drag="true"
                  data-side-tab-id={t.id}
                  onPointerDown={e => {
                    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
                    setActiveId(t.id);
                    setPane('l');
                    const sx = e.clientX, sy = e.clientY;
                    let lastSwapY = sy;
                    let hoverFld: string | null = null;
                    const onMove = (ev: PointerEvent) => {
                      if (!(ev.buttons & 1)) { stop(); return; }
                      if (Math.hypot(ev.clientX - sx, ev.clientY - sy) <= 6) return;
                      const fEls = Array.from(document.querySelectorAll<HTMLElement>('[data-side-folder-id]'));
                      const hitFld = fEls.find(el => {
                        const r = el.getBoundingClientRect();
                        return ev.clientX >= r.left - 8 && ev.clientX <= r.right + 8 && ev.clientY >= r.top - 4 && ev.clientY <= r.bottom + 4;
                      });
                      let nextFld = hitFld?.dataset.sideFolderId || null;
                      if (!nextFld) {
                        const tEls = Array.from(document.querySelectorAll<HTMLElement>('[data-side-tab-id]'));
                        const hitTab = tEls.find(el => {
                          const tid = el.dataset.sideTabId;
                          if (!tid || tid === t.id) return false;
                          const r = el.getBoundingClientRect();
                          return ev.clientX >= r.left - 8 && ev.clientX <= r.right + 8 && ev.clientY >= r.top && ev.clientY <= r.bottom;
                        });
                        if (hitTab?.dataset.sideTabId) {
                          const targetTab = tabs.find(x => x.id === hitTab.dataset.sideTabId);
                          if (targetTab?.folderId && targetTab.folderId !== t.folderId) nextFld = targetTab.folderId;
                        }
                      }
                      hoverFld = nextFld;
                      setDragOverFolderId(nextFld);
                      if (!nextFld && Math.abs(ev.clientY - lastSwapY) > 22) {
                        const dir = ev.clientY > lastSwapY ? 1 : -1;
                        lastSwapY = ev.clientY;
                        setTabs(prev => {
                          const idx = prev.findIndex(x => x.id === t.id);
                          const target = idx + dir;
                          if (idx < 0 || target < 0 || target >= prev.length) return prev;
                          if ((prev[idx].folderId || '') !== (prev[target].folderId || '')) return prev;
                          const copy = [...prev];
                          const [moved] = copy.splice(idx, 1);
                          copy.splice(target, 0, moved);
                          return copy;
                        });
                      }
                    };
                    const stop = () => {
                      if (hoverFld) assignTabToFolder(t.id, hoverFld);
                      else if (t.folderId) {
                        const fEls = Array.from(document.querySelectorAll<HTMLElement>('[data-side-tab-id]')).filter(el => el.dataset.sideTabId && tabs.find(x => x.id === el.dataset.sideTabId)?.folderId === t.folderId);
                        if (fEls.length > 0 && (lastSwapY < Math.min(...fEls.map(el => el.getBoundingClientRect().top)) - 14 || lastSwapY > Math.max(...fEls.map(el => el.getBoundingClientRect().bottom)) + 14)) {
                          assignTabToFolder(t.id, undefined);
                        }
                      }
                      hoverFld = null;
                      setDragOverFolderId(null);
                      window.removeEventListener('pointermove', onMove);
                      window.removeEventListener('pointerup', stop);
                      window.removeEventListener('pointercancel', stop);
                    };
                    window.addEventListener('pointermove', onMove);
                    window.addEventListener('pointerup', stop);
                    window.addEventListener('pointercancel', stop);
                  }}
                  onAuxClick={e => { if (e.button === 1) closeTab(t.id); }}
                  onContextMenu={e => {
                    e.preventDefault();
                    e.stopPropagation();
                    const r = e.currentTarget.getBoundingClientRect();
                    const h = Math.min(320, 145 + folders.length * 30 + (t.folderId ? 30 : 0));
                    openTabCtxOverlay({ kind: 'tab', tabId: t.id }, r.right + 6, r.top, 228, h);
                  }}
                  onMouseEnter={e => {
                    const r = e.currentTarget.getBoundingClientRect();
                    let host = '';
                    try { if (t.url && !t.url.startsWith('enzli://')) host = new URL(t.url).hostname.replace(/^www\./, ''); } catch {}
                    setSbHoverTip({ top: r.top, title: t.title || 'Новая вкладка', sub: host || (t.url === NEWTAB ? 'Стартовая страница' : t.url), color: fld?.color });
                  }}
                  onMouseLeave={() => setSbHoverTip(null)}
                  style={{
                    borderBottomColor: fld ? fld.color : undefined,
                    borderBottomWidth: fld ? '2px' : undefined,
                  }}
                  className={`group relative w-8 h-8 justify-center rounded-lg flex items-center text-xs cursor-pointer transition shrink-0 ${t.id === activeId ? 'bg-[#191926] text-white border border-(--a)/65 shadow-[0_0_10px_color-mix(in_srgb,var(--a)_22%,transparent)]' : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200 border border-transparent'}`}
                >
                  <Favicon url={t.url} className="w-4 h-4 shrink-0" />
                  {tabClose !== 'hide' && (
                    <button
                      type="button"
                      onClick={e => { e.stopPropagation(); closeTab(t.id); }}
                      title="Закрыть вкладку"
                      className="opacity-0 group-hover:opacity-100 absolute top-0 right-0 w-3.5 h-3.5 rounded-tr-lg rounded-bl-md bg-zinc-900/95 hover:bg-red-500 text-zinc-200 hover:text-white flex items-center justify-center transition-opacity cursor-pointer z-10"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  )}
                  {sleepingIds[t.id] && <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-(--a)" />}
                </div>
              )}
            </React.Fragment>
          );
        })}
        {sbAddPos === 'list' && (
          <button
            type="button"
            onClick={() => addTab(NEWTAB)}
            onMouseEnter={e => {
              const r = e.currentTarget.getBoundingClientRect();
              setSbHoverTip({ top: r.top, title: 'Новая вкладка', sub: 'Ctrl + T' });
            }}
            onMouseLeave={() => setSbHoverTip(null)}
            className="w-8 h-8 rounded-lg hover:bg-zinc-800/90 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer shrink-0 transition"
          >
            <Plus className="w-4 h-4 shrink-0" />
          </button>
        )}
      </div>
      {sbHoverTip && (
        <div
          style={{
            top: Math.max(44, Math.min(sbHoverTip.top, window.innerHeight - 58)),
            borderColor: sbHoverTip.color ? `${sbHoverTip.color}70` : 'color-mix(in srgb, var(--a) 45%, #27272a)',
          }}
          className="fixed left-[54px] z-[90] pointer-events-none px-2.5 py-1.5 rounded-lg bg-[#0e0e16]/95 border backdrop-blur-md shadow-[0_10px_28px_rgba(0,0,0,0.85)] max-w-[240px]"
        >
          <div className="text-[11.5px] font-medium text-white truncate">{sbHoverTip.title}</div>
          {sbHoverTip.sub && <div className="text-[10px] text-zinc-400 truncate mt-0.5">{sbHoverTip.sub}</div>}
        </div>
      )}
    </aside>
  );

  return (
    <div className="h-full w-full flex flex-col text-zinc-100 select-none overflow-hidden bg-[#09090d]">
      <header
        style={{ position: 'relative', zIndex: 60 }}
        onMouseDown={e => {
          if (!(e.target as HTMLElement).closest('button,input,select,form,[data-no-drag]') && e.buttons === 1 && e.detail === 1) {
            invoke('drag_win', { winId: WIN_ID, url: null, title: null }).catch(() => {});
          }
        }}
        onDoubleClick={e => {
          if (!(e.target as HTMLElement).closest('button,input,select,form,[data-no-drag]')) {
            invoke<boolean>('win_control', { winId: WIN_ID, action: 'toggle_maximize' }).then(v => setMaximized(Boolean(v))).catch(() => {});
          }
        }}
        className={`${headerLayout === 'two_row' ? (headerH === 40 ? 'h-[68px]' : headerH === 58 ? 'h-[86px]' : 'h-[76px]') + ' flex-wrap pt-1.5 px-0 gap-0 bg-[#08080d] border-b border-zinc-800/90' : (headerH === 40 ? 'h-10' : headerH === 58 ? 'h-[58px]' : 'h-[50px]') + (headerLayout === 'sidebar' ? ' px-2.5 gap-2 bg-[#0b0b10]' : ' px-2.5 gap-2 bg-[#0b0b10] border-b border-zinc-800/90')} ${fs ? 'hidden!' : ''} flex items-center shrink-0`}
      >
        <div className={`items-center gap-1 min-w-0 overflow-hidden ${headerLayout === 'sidebar' ? 'hidden' : headerLayout === 'two_row' ? 'flex order-1 flex-1 self-end pl-2.5' : headerLayout === 'center' ? 'flex max-w-[36vw] shrink' : 'flex flex-1'}`}>
          {[
            ...folders.flatMap(f => tabs.filter(x => x.folderId === f.id)),
            ...tabs.filter(x => !x.folderId || !folders.some(f => f.id === x.folderId)),
          ].map((t, i, orderedTabs) => {
            const fld = t.folderId ? folders.find(f => f.id === t.folderId) : undefined;
            const prevSameFolder = i > 0 && t.folderId && orderedTabs[i - 1].folderId === t.folderId;
            const folderTabs = fld ? tabs.filter(x => x.folderId === fld.id) : [];
            const showFolderChip = Boolean(fld && !prevSameFolder);
            const isHiddenByCollapse = Boolean(fld?.collapsed && t.id !== activeId && t.id !== splitId);

            return (
              <React.Fragment key={t.id}>
                {showFolderChip && fld && (
                  <div
                    data-no-drag="true"
                    data-folder-id={fld.id}
                    onPointerDown={e => {
                      if (e.button !== 0 || renamingFolderId === fld.id || (e.target as HTMLElement).closest('input')) return;
                      const sx = e.clientX, sy = e.clientY;
                      let lastSwapX = sx;
                      let didDrag = false;
                      const onMove = (ev: PointerEvent) => {
                        if (!(ev.buttons & 1)) { stop(); return; }
                        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 6) {
                          didDrag = true;
                          wasDraggedRef.current = true;
                        }
                        if (didDrag && Math.abs(ev.clientX - lastSwapX) > 34) {
                          const dir = ev.clientX > lastSwapX ? 1 : -1;
                          lastSwapX = ev.clientX;
                          setFolders(prev => {
                            const idx = prev.findIndex(x => x.id === fld.id);
                            const target = idx + dir;
                            if (idx < 0 || target < 0 || target >= prev.length) return prev;
                            const copy = [...prev];
                            const [moved] = copy.splice(idx, 1);
                            copy.splice(target, 0, moved);
                            return copy;
                          });
                        }
                      };
                      const stop = () => {
                        window.removeEventListener('pointermove', onMove);
                        window.removeEventListener('pointerup', stop);
                        window.removeEventListener('pointercancel', stop);
                        if (didDrag) setTimeout(() => { wasDraggedRef.current = false; }, 60);
                      };
                      window.addEventListener('pointermove', onMove);
                      window.addEventListener('pointerup', stop);
                      window.addEventListener('pointercancel', stop);
                    }}
                    onClick={e => {
                      if (renamingFolderId === fld.id || wasDraggedRef.current) return;
                      const r = e.currentTarget.getBoundingClientRect();
                      if (fld.collapsed) {
                        const popH = Math.min(340, 82 + folderTabs.length * 32);
                        openTabCtxOverlay({ kind: 'folder_peek', folderId: fld.id }, r.left, r.bottom + 6, 260, popH);
                      } else {
                        toggleFolderCollapse(fld.id);
                      }
                    }}
                    onContextMenu={e => {
                      e.preventDefault();
                      e.stopPropagation();
                      const r = e.currentTarget.getBoundingClientRect();
                      openTabCtxOverlay({ kind: 'folder', folderId: fld.id }, r.left, r.bottom + 6, 236, 336);
                    }}
                    onDoubleClick={e => {
                      e.stopPropagation();
                      closeAllOverlays();
                      setRenamingFolderId(fld.id);
                      setRenameDraft(fld.name);
                    }}
                    title={`Папка «${fld.name}» (${folderTabs.length}) — клик: открыть/свернуть, ПКМ: настройки`}
                    style={{
                      borderColor: dragOverFolderId === fld.id ? '#ffffff' : fld.color,
                      backgroundColor: dragOverFolderId === fld.id ? `color-mix(in srgb, ${fld.color} 34%, #141422)` : `color-mix(in srgb, ${fld.color} 14%, #101018)`,
                    }}
                    className="h-7 px-2 rounded-lg border flex items-center gap-1.5 text-xs cursor-pointer shrink-0 transition hover:brightness-110"
                  >
                    {renderFolderGlyph(fld.icon, fld.color, folderTabs)}
                    {renamingFolderId === fld.id ? (
                      <input
                        autoFocus
                        value={renameDraft}
                        onClick={e => e.stopPropagation()}
                        onChange={e => setRenameDraft(e.target.value)}
                        onBlur={() => {
                          const clean = renameDraft.trim() || 'Папка';
                          setFolders(prev => prev.map(x => (x.id === fld.id ? { ...x, name: clean } : x)));
                          setRenamingFolderId(null);
                        }}
                        onKeyDown={e => {
                          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                          if (e.key === 'Escape') setRenamingFolderId(null);
                        }}
                        className="w-20 bg-black/60 border border-white/20 rounded px-1 text-[11px] text-white outline-none"
                      />
                    ) : (
                      <span className="max-w-[92px] truncate font-medium text-[11px] text-zinc-100">{fld.name}</span>
                    )}
                    <span className="text-[10px] font-mono opacity-75 text-zinc-300">{folderTabs.length}</span>
                  </div>
                )}
                {!isHiddenByCollapse && (
            <div
              data-no-drag="true"
              data-tab-id={t.id}
              style={{
                boxShadow: dropIdx === i ? '-3px 0 0 var(--a)' : dropIdx === tabs.length && i === tabs.length - 1 ? '3px 0 0 var(--a)' : undefined,
                borderBottomColor: fld ? fld.color : undefined,
                borderBottomWidth: fld ? '2px' : undefined,
              }}
              onContextMenu={e => {
                e.preventDefault();
                e.stopPropagation();
                const r = e.currentTarget.getBoundingClientRect();
                const h = Math.min(320, 145 + folders.length * 30 + (t.folderId ? 30 : 0));
                openTabCtxOverlay({ kind: 'tab', tabId: t.id }, Math.min(e.clientX, r.right - 40), r.bottom + 6, 228, h);
              }}
              onAuxClick={e => { if (e.button === 1) closeTab(t.id); }}
              onPointerDown={e => {
                if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
                setActiveId(t.id);
                const sx = e.clientX, sy = e.clientY;
                const rect = e.currentTarget.getBoundingClientRect();
                const grabX = 10 + sx - rect.left;
                let detached = false, lastSwapX = sx;
                let hoverFld: string | null = null;
                const stop = () => {
                  if (hoverFld) {
                    assignTabToFolder(t.id, hoverFld);
                  }
                  hoverFld = null;
                  setDragOverFolderId(null);
                  window.removeEventListener('pointermove', onMove);
                  window.removeEventListener('pointerup', stop);
                  window.removeEventListener('pointercancel', stop);
                };
                const onMove = (ev: PointerEvent) => {
                  if (detached) return;
                  if (!(ev.buttons & 1)) { stop(); return; }
                  const dist = Math.hypot(ev.clientX - sx, ev.clientY - sy);
                  if (dist > 8) {
                    const fEls = Array.from(document.querySelectorAll<HTMLElement>('[data-folder-id]'));
                    const hitFld = fEls.find(el => {
                      const r = el.getBoundingClientRect();
                      return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top - 6 && ev.clientY <= r.bottom + 6;
                    });
                    let nextFld = hitFld?.dataset.folderId || null;
                    if (!nextFld) {
                      const tEls = Array.from(document.querySelectorAll<HTMLElement>('[data-tab-id]'));
                      const hitTabEl = tEls.find(el => {
                        const tid = el.dataset.tabId;
                        if (!tid || tid === t.id) return false;
                        const r = el.getBoundingClientRect();
                        return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top - 6 && ev.clientY <= r.bottom + 6;
                      });
                      if (hitTabEl?.dataset.tabId) {
                        const targetTab = tabsRef.current.find(x => x.id === hitTabEl.dataset.tabId);
                        if (targetTab?.folderId && targetTab.folderId !== t.folderId) {
                          nextFld = targetTab.folderId;
                        }
                      }
                    }
                    if (nextFld !== hoverFld) {
                      hoverFld = nextFld;
                      setDragOverFolderId(nextFld);
                    }
                  }
                  const single = tabsRef.current.length === 1;
                  const out = ev.clientY > 64 || ev.clientY < -16 || ev.clientX < -24 || ev.clientX > window.innerWidth + 24;
                  if (out && dist > 20) {
                    detached = true;
                    stop();
                    const tab = tabsRef.current.find(x => x.id === t.id);
                    if (!tab) return;
                    const title = tab.title || 'Новая вкладка';
                    if (single) {
                      invoke('drag_win', { winId: WIN_ID, url: tab.url, title }).catch(() => {});
                    } else {
                      invoke('detach_tab_to_window', {
                        url: tab.url,
                        title,
                        grabX: grabX * window.devicePixelRatio,
                        grabY: sy * window.devicePixelRatio,
                      }).then(() => closeTab(tab.id, true)).catch(() => {});
                    }
                    return;
                  }
                  if (tabsRef.current.length > 1 && Math.abs(ev.clientX - lastSwapX) > 28) {
                    const dir = ev.clientX > lastSwapX ? 1 : -1;
                    lastSwapX = ev.clientX;
                    setTabs(prev => {
                      const idx = prev.findIndex(x => x.id === t.id);
                      const target = idx + dir;
                      if (idx < 0 || target < 0 || target >= prev.length) return prev;
                      if ((prev[idx].folderId || '') !== (prev[target].folderId || '')) return prev;
                      const copy = [...prev];
                      const [moved] = copy.splice(idx, 1);
                      copy.splice(target, 0, moved);
                      return copy;
                    });
                  }
                };
                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', stop);
                window.addEventListener('pointercancel', stop);
              }}
              title={tabWidth === 'icon' ? (t.title || 'Новая вкладка') : undefined}
              className={`group relative flex items-center ${tabWidth === 'icon' ? 'w-8 justify-center px-1.5 shrink-0' : tabWidth === 'compact' ? 'gap-1.5 w-[104px] px-2 shrink-0' : 'gap-1.5 flex-1 min-w-[34px] max-w-[175px] px-2.5'} ${headerLayout === 'two_row' ? (headerPreset === 'chrome' ? 'h-8 rounded-t-xl rounded-b-none' : 'h-8 rounded-t-lg rounded-b-none') : 'h-7 rounded-lg'} text-xs cursor-pointer transition-all ${t.id === activeId ? (headerLayout === 'two_row' ? 'bg-[#13131d] text-white border-t border-x border-(--a)/65 shadow-[0_-2px_10px_color-mix(in_srgb,var(--a)_18%,transparent)] relative z-10 -mb-px' : 'bg-[#161621] text-white border border-(--a)/50') : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'}`}
            >
              <Favicon url={t.url} className="w-3.5 h-3.5 shrink-0" />{Boolean(loadingTabs[t.id]) && <span className="pointer-events-none absolute left-0 bottom-0 h-[2px] bg-(--a) enzli-progress-fill" />}
              {tabWidth !== 'icon' && <span className={`truncate flex-1 ${sleepingIds[t.id] ? 'opacity-55' : ''}`}>{t.title || 'Новая вкладка'}</span>}
              {tabWidth !== 'icon' && sleepingIds[t.id] && tabSleepIcon !== 'hide' && <span title="Вкладка в режиме сна (ОЗУ сжато — кликните для пробуждения)" className={`${tabSleepIcon === 'hover' ? 'opacity-0 group-hover:opacity-100' : 'opacity-95'} text-(--a) bg-(--a)/15 px-1 py-0.5 rounded transition-opacity shrink-0 flex items-center`}><Moon className="w-2.5 h-2.5" /></span>}
              {tabWidth !== 'icon' && tabClose !== 'hide' && (
                <button type="button" onClick={e => { e.stopPropagation(); closeTab(t.id); }} className={`${tabClose === 'hover' ? 'opacity-0 group-hover:opacity-100' : 'opacity-65 hover:opacity-100'} hover:text-red-400 transition-opacity`}>
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
                )}
              </React.Fragment>
            );
          })}
          <button type="button" data-no-drag="true" onClick={() => addTab(NEWTAB)} className="w-7 h-7 rounded-lg hover:bg-zinc-800/80 flex items-center justify-center text-zinc-400 hover:text-white shrink-0">
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className={`flex items-center gap-1.5 ${headerLayout === 'sidebar' ? (addrWidth === 'flex' ? 'flex-1 min-w-0 pr-2' : 'mx-auto shrink-0') : headerLayout === 'two_row' ? (headerH === 40 ? 'h-[36px]' : headerH === 58 ? 'h-[46px]' : 'h-[40px]') + ' order-3 flex-1 min-w-0 pl-2.5 pr-2 bg-[#13131d] border-t border-zinc-800/80' : headerLayout === 'center' ? 'mx-auto shrink-0' : 'shrink-0 ml-auto'}`}>
          {navOrder.map(ni => {
            if (!ni.on) return null;
            const bCls = headerBtnSize === 's' ? 'w-6 h-6' : headerBtnSize === 'l' ? 'w-8 h-8' : 'w-7 h-7';
            const iCls = headerBtnSize === 's' ? 'w-3 h-3' : headerBtnSize === 'l' ? 'w-4 h-4' : 'w-3.5 h-3.5';
            if (ni.id === 'nav') {
              return (
                <React.Fragment key="nav">
                  <button type="button" onClick={() => step('back')} className={`${bCls} rounded hover:bg-zinc-800/80 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer`}>
                    <ArrowLeft className={iCls} />
                  </button>
                  <button type="button" onClick={() => step('fwd')} className={`${bCls} rounded hover:bg-zinc-800/80 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer`}>
                    <ArrowRight className={iCls} />
                  </button>
                </React.Fragment>
              );
            }
            if (ni.id === 'reload') {
              return (
                <button key="reload" type="button" onClick={() => invoke('webview_reload', { label: act.id }).catch(() => {})} className={`${bCls} rounded hover:bg-zinc-800/80 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer`}>
                  <RotateCw className={`${iCls} transition-transform duration-300 ${loadingTabs[act.id] ? 'animate-spin text-(--a)' : ''}`} />
                </button>
              );
            }
            if (ni.id === 'home' && showHomeBtn) {
              return (
                <button key="home" type="button" onClick={() => open(localStorage.getItem('enzli.home_url') || NEWTAB)} className={`${bCls} rounded hover:bg-zinc-800/80 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer`}>
                  <Home className={iCls} />
                </button>
              );
            }
            if (ni.id === 'bm' && showBmBtn) {
              return (
                <BookmarksDropdown
                  key="bm"
                  openMenu={menu === 'bm'}
                  onToggle={r => (menu === 'bm' ? openPopup('') : openPopup('bm', r))}
                />
              );
            }
            return null;
          })}
          <form ref={addrFormRef}
            onSubmit={e => {
              e.preventDefault();
              const curVal = addrInputRef.current?.value ?? addr;
              const pick = (hintIdx >= 0 && hints[hintIdx] ? hints[hintIdx] : curVal).trim();
              if (!pick) return;
              setHints([]);
              setHintIdx(-1);
              open(pick);
              setFocused(false);
              addrInputRef.current?.blur();
            }}
            className={`relative overflow-hidden ${(headerLayout === 'two_row' || headerLayout === 'sidebar') && addrWidth === 'flex' ? 'flex-1 min-w-[180px]' : addrWidth === 'compact' ? 'w-[240px]' : addrWidth === 'wide' ? 'w-[460px]' : addrWidth === 'flex' ? 'w-[36vw] max-w-[560px] min-w-[46px]' : 'w-[320px]'} flex items-center ${headerBtnSize === 's' ? 'h-6' : headerBtnSize === 'l' ? 'h-8' : 'h-7'} px-2.5 ${addrShape === 'sharp' ? 'rounded-sm' : addrShape === 'pill' ? 'rounded-full' : 'rounded-lg'} bg-[#14141c] border border-zinc-800 focus-within:border-(--a) gap-2 transition-all duration-200`}
          >
            {addrProg && Boolean(loadingTabs[act.id]) && <span className="pointer-events-none absolute left-0 top-0 bottom-0 bg-(--a)/15 enzli-progress-fill" />}<Search className="relative z-10 w-3.5 h-3.5 text-zinc-500 shrink-0" />
            <input ref={addrInputRef}
              value={addr}
              onChange={e => { setAddr(e.target.value); if (!focused) setFocused(true); }}
              onFocus={e => { setFocused(true); e.currentTarget.select(); }}
              onKeyDown={e => {
                if (e.key === 'Escape') { setFocused(false); addrInputRef.current?.blur(); }
                else if (e.key === 'ArrowDown' && hints.length > 0) { e.preventDefault(); setHintIdx(i => (i + 1) % hints.length); }
                else if (e.key === 'ArrowUp' && hints.length > 0) { e.preventDefault(); setHintIdx(i => (i <= 0 ? hints.length - 1 : i - 1)); }
              }}
              placeholder="Поиск или URL..."
              className="flex-1 bg-transparent text-xs text-zinc-100 outline-none min-w-0"
            />
            {focused && addr.trim().length > 0 && localStorage.getItem('enzli.addr_badge') !== '0' && (
              <span className="px-1.5 py-0.5 rounded bg-(--a)/15 border border-(--a)/40 text-[10px] text-(--a) font-medium shrink-0 select-none">
                {isSearchInput(addr) ? 'Найти' : 'Перейти'}
              </span>
            )}
            {isWeb(act.url) && (
              <button type="button" onClick={toggleBm} className="text-zinc-400 hover:text-(--a)">
                <ObsidianShard active={bookmarked} />
              </button>
            )}
            </form>
        </div>
        {updState?.status === 'available' && (
          <button
            type="button"
            onClick={() => {
              localStorage.setItem('enzli.settings_sec', 'about');
              const ex = tabs.find(t => t.url === SETTINGS_URL);
              if (ex) { setActiveId(ex.id); setPane('l'); }
              else if (cur.url === NEWTAB) open(SETTINGS_URL);
              else addTab(SETTINGS_URL);
            }}
            title="Доступно обновление Enzli Browser"
            className="h-6 px-2.5 rounded-md bg-emerald-500/20 border border-emerald-500/50 hover:bg-emerald-500/30 text-[11px] font-medium text-emerald-300 cursor-pointer shrink-0 transition"
          >
            Обновить v{updState.version}
          </button>
        )}
        {extNotice && (
          <div className="px-2.5 py-1 rounded-md bg-(--a)/20 border border-(--a)/60 text-[11px] text-white shrink-0">
            {extNotice}
          </div>
        )}
        <div className={`flex items-center gap-1 shrink-0 ${headerLayout === 'two_row' ? (headerH === 40 ? 'h-[36px]' : headerH === 58 ? 'h-[46px]' : 'h-[40px]') + ' order-4 pr-2.5 bg-[#13131d] border-t border-zinc-800/80' : headerLayout === 'island' ? 'ml-auto pl-2.5 py-1 rounded-l-full pointer-events-auto backdrop-blur-xl bg-[#11111a]/80 border-y border-l border-white/15 ring-1 ring-inset ring-white/10 shadow-[0_8px_24px_rgba(0,0,0,0.75)]' : ''}`}>
          {(() => {
            const bCls = headerBtnSize === 's' ? 'w-6 h-6' : headerBtnSize === 'l' ? 'w-8 h-8' : 'w-7 h-7';
            const iCls = headerBtnSize === 's' ? 'w-3 h-3' : headerBtnSize === 'l' ? 'w-4 h-4' : 'w-3.5 h-3.5';
            const cH = headerBtnSize === 's' ? 'h-6' : headerBtnSize === 'l' ? 'h-8' : 'h-7';
            return rightOrder.map(ri => {
              if (!ri.on) return null;
              if (ri.id === 'dl' || ri.id === 'ext' || ri.id === 'vpn' || ri.id === 'tabs') {
                return (
                  <RightHeaderMenus
                    key={ri.id}
                    order={[ri]}
                    btnCls={bCls}
                    iconCls={iCls}
                    countH={cH}
                    dls={dls} setDls={setDls} exts={exts} tabs={tabs}
                    activeId={activeId} showCountBtn={showCountBtn}
                    dlMenu={menu === 'dl'} extMenu={menu === 'ext'} vpnMenu={menu === 'vpn'} vpnVisible={vpnVisible} vpnActive={vpnActive}
                    tabsMenu={menu === 'tabs'} extPopupUrl={extPopupUrl}
                    onToggleDl={(r: DOMRect) => (menu === 'dl' ? openPopup('') : openPopup('dl', r))}
                    onToggleExt={(r: DOMRect) => { if (extPopupUrl) { closeAllOverlays(); return; } setExts(loadJson('enzli.chrome_exts', [])); menu === 'ext' ? openPopup('') : openPopup('ext', r); }}
                    onToggleVpn={(r: DOMRect) => (menu === 'vpn' ? openPopup('') : openPopup('vpn', r))}
                    onToggleTabs={(r: DOMRect) => (menu === 'tabs' ? openPopup('') : openPopup('tabs', r))}
                    onCloseAll={closeAllOverlays} onOpenUrl={open}
                    onAddTab={addTab} onSelectTab={setActiveId}
                    onCloseTab={closeTab} onSetExtPopup={setExtPopupUrl}
                  />
                );
              }
              if (ri.id === 'split') {
                return (
                  <button key="split" type="button" onClick={toggleSplit} title={splitTab ? 'Закрыть разделённый экран' : 'Разделить экран (Split View)'}
                    className={`${bCls} rounded flex items-center justify-center cursor-pointer ${splitTab ? 'bg-(--a) text-black' : 'hover:bg-zinc-800/80 text-zinc-400 hover:text-white'}`}>
                    <Columns2 className={iCls} />
                  </button>
                );
              }
              if (ri.id === 'settings') {
                return (
                  <button key="settings" type="button" onClick={() => {
                      const ex = tabs.find(t => t.url === SETTINGS_URL);
                      if (ex) { setActiveId(ex.id); setPane('l'); }
                      else if (cur.url === NEWTAB) open(SETTINGS_URL);
                      else addTab(SETTINGS_URL);
                    }} title="Настройки" className={`${bCls} rounded hover:bg-zinc-800/80 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer`}>
                    <Settings className={iCls} />
                  </button>
                );
              }
              return null;
            });
          })()}
        </div>
        {headerLayout === 'two_row' && <div className="basis-full h-0 order-2" />}
        <div className={`flex items-center gap-1 shrink-0 ${headerLayout === 'two_row' ? 'order-1 pr-2 self-center' : headerLayout === 'island' ? 'pr-2.5 py-1 rounded-r-full pointer-events-auto backdrop-blur-xl bg-[#11111a]/80 border-y border-r border-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.75)] -ml-3 pl-1' : ''}`}>
          <button type="button" onClick={() => invoke('win_control', { winId: WIN_ID, action: 'minimize' }).catch(() => {})} className="w-8 h-7 rounded hover:bg-zinc-800/80 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer">
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => { invoke<boolean>('win_control', { winId: WIN_ID, action: 'toggle_maximize' }).then(v => setMaximized(Boolean(v))).catch(() => {}); }} className="w-8 h-7 rounded hover:bg-zinc-800/80 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer">
            {maximized ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
          </button>
          <button type="button" onClick={async () => {
            const on = localStorage.getItem('enzli.confirm_close') !== '0';
            const lim = Number(localStorage.getItem('enzli.confirm_limit') || '5');
            if (on && tabs.length >= lim) {
              invoke('set_webview_hidden', { hidden: true }).catch(() => {});
              setConfirmCloseOpen(true);
            } else {
              if (localStorage.getItem('enzli.clear_on_exit') === '1') {
                localStorage.removeItem('enzli.history');
                await invoke('clear_browser_data', { cookies: true, cache: true, passwords: false }).catch(() => {});
              }
              invoke('win_control', { winId: WIN_ID, action: 'close' }).catch(() => {});
            }
          }} className="w-8 h-7 rounded hover:bg-red-500/80 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        {Boolean(loadingTabs[act.id]) && (
          <div className="pointer-events-none absolute left-0 right-0 bottom-0 h-[2px] overflow-hidden bg-(--a)/15 z-50">
            <div className="h-full bg-(--a) shadow-[0_0_10px_var(--a)] enzli-load-bar" />
          </div>
        )}
      </header>
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {headerLayout === 'sidebar' && !fs && sidebarNode}
        <main onClick={closeAllOverlays} className="order-1 flex-1 relative overflow-hidden">
        <div style={{ width: splitTab ? `calc(${splitRatio * 100}% - 12px)` : '100%' }} onPointerDown={() => setPane('l')} className={`h-full relative overflow-hidden ${splitTab && act.id === cur.id ? 'border-t-[3px] border-(--a) ' : ''}bg-[#09090d]`}>
{cur.url === NEWTAB && (
            <NewTabPage {...({ tabs, activeId, onSelectTab: setActiveId, onOpen: open, onOpenNewTab: (u: string) => addTab(u) } as any)} />
          )}
          {cur.url.startsWith('enzli://') && cur.url !== NEWTAB && (
            <InternalPages {...({ url: cur.url, onOpen: open, onOpenNewTab: (u: string) => addTab(u), onClose: () => open(NEWTAB) } as any)} />
          )}
        </div>
        {splitTab && (
          <>
            <div
              onPointerDown={e => { if (e.button === 0) invoke('split_drag', { winId: WIN_ID }).catch(() => {}); }}
              style={{ left: `calc(${splitRatio * 100}% - 12px)` }}
              className="absolute top-0 bottom-0 w-6 z-40 cursor-col-resize flex flex-col items-center pt-2 bg-zinc-900"
            >
              <div onPointerDown={e => e.stopPropagation()} className="flex flex-col gap-1 p-1 rounded-md bg-[#0c0c12] border border-zinc-700 shadow-lg">
                <button type="button" onClick={() => { const l = cur.id; setActiveId(splitTab.id); setSplitId(l); }} title="Поменять вкладки местами" className="p-1 rounded hover:bg-zinc-800 text-zinc-300 hover:text-white cursor-pointer">
                  <ArrowLeftRight className="w-3 h-3" />
                </button>
                <button type="button" onClick={() => setSplitId(null)} title="Закрыть Split View" className="p-1 rounded hover:bg-red-500/20 text-zinc-400 hover:text-red-400 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
            <div style={{ left: `calc(${splitRatio * 100}% + 12px)`, width: `calc(${(1 - splitRatio) * 100}% - 12px)` }} onPointerDown={() => setPane('r')} className={`absolute top-0 bottom-0 overflow-hidden ${act.id === splitTab.id ? 'border-t-[3px] border-(--a) ' : ''}bg-[#09090d]`}>
              {splitTab.url === NEWTAB && (
                <NewTabPage {...({ activeId: splitTab.id } as any)} tabs={tabs} onSelectTab={id => setSplitId(id)} onOpen={u => openIn(splitTab.id, u)} onOpenNewTab={(u: string) => addTab(u)} />
              )}
              {splitTab.url.startsWith('enzli://') && splitTab.url !== NEWTAB && (
                <InternalPages url={splitTab.url} onOpen={u => openIn(splitTab.id, u)} {...({ onOpenNewTab: (u: string) => addTab(u), onClose: () => setSplitId(null) } as any)} />
              )}
            </div>
          </>
        )}
        
        
        </main>
        <AiCopilotPanel
          open={aiOpen && !fs}
            activeTabId={act.id}
            activeTitle={act.title || 'Новая вкладка'}
            activeUrl={act.url}
            tabs={tabs}
            onAction={(actCmd: AiBrowserAction) => {
              if (actCmd.type === 'open') {
                addTab(toUrl(actCmd.arg));
              } else if (actCmd.type === 'search') {
                addTab(toUrl(actCmd.arg));
              } else if (actCmd.type === 'nav') {
                const k = actCmd.arg;
                if (k === 'newtab') addTab(NEWTAB);
                else if (k === 'close') closeTab(act.id);
                else if (k === 'reload') invoke('webview_reload', { label: act.id }).catch(() => {});
                else if (k === 'back') invoke('webview_go_back', { label: act.id }).catch(() => {});
                else if (k === 'forward') invoke('webview_go_forward', { label: act.id }).catch(() => {});
              } else if (actCmd.type === 'internal') {
                const map: Record<string, string> = {
                  settings: SETTINGS_URL,
                  history: 'enzli://history',
                  downloads: 'enzli://downloads',
                  bookmarks: 'enzli://bookmarks',
                  extensions: 'enzli://extensions',
                };
                addTab(map[actCmd.arg] || SETTINGS_URL);
              } else if (actCmd.type === 'bookmark') {
                if (!bookmarked && isWeb(act.url)) toggleBm();
              } else if (actCmd.type === 'find') {
                invoke('find_in_tab', { label: act.id, query: actCmd.arg, forward: true, findNext: false }).catch(() => {});
              } else if (actCmd.type === 'group') {
                const [gNameRaw, gColorRaw, idsRaw] = actCmd.arg.split('|');
                const gName = (gNameRaw || 'Группа ИИ').trim();
                const gColor = (gColorRaw || '#7c3aed').trim();
                const targetIds = (idsRaw || '').split(',').map(s => s.trim()).filter(Boolean);
                const fid = `fld-${Date.now()}`;
                setFolders(prev => {
                  const nx = [...prev, { id: fid, name: gName, color: gColor, collapsed: false }];
                  saveJson('enzli.folders', nx);
                  return nx;
                });
                if (targetIds.length > 0) {
                  setTabs(prev => prev.map(t => (targetIds.includes(t.id) ? { ...t, folderId: fid } : t)));
                }
              }
            }}
            onClose={() => {
              setAiOpen(false);
              localStorage.setItem('enzli.ai_open', '0');
              invoke('set_privacy_config', { cfg: { ...readPrivacyCfg(Number(localStorage.getItem('enzli.header_h') || (localStorage.getItem('enzli.compact') === '1' ? '40' : '50'))), ai_width: 0 } }).catch(() => {});
            }}
        />
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => togglePalette(false)}
        tabs={tabs}
        onSelectTab={id => { setActiveId(id); setPane('l'); }}
        onOpenUrl={u => { if (cur.url === NEWTAB) open(u); else addTab(u); }}
        onNewTab={() => addTab(NEWTAB)}
        onToggleSplit={() => setSplitId(s => s ? null : (tabs.find(t => t.id !== activeId)?.id || null))}
        onPanicBurn={panicBurnSession}
      />

      {confirmCloseOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-xl bg-[#0c0c12] border border-(--a)/50 p-4 space-y-3 shadow-2xl">
            <div className="text-sm font-semibold text-white">Закрыть Enzli Browser?</div>
            <div className="text-xs text-zinc-400">Сейчас открыто вкладок: <span className="text-white font-semibold">{tabs.length}</span>. {localStorage.getItem('enzli.restore') === '1' ? 'Включено восстановление сессии — вкладки откроются снова при следующем запуске, но несохранённые формы на страницах будут сброшены.' : 'Восстановление вкладок выключено — открытая сессия будет закрыта.'}</div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => { setConfirmCloseOpen(false); invoke('set_webview_hidden', { hidden: false }).catch(() => {}); }} className="h-8 px-3 rounded border border-zinc-700 text-xs text-zinc-300 hover:text-white cursor-pointer">Отмена</button>
              <button type="button" onClick={async () => {
                if (localStorage.getItem('enzli.clear_on_exit') === '1') {
                  localStorage.removeItem('enzli.history');
                  await invoke('clear_browser_data', { cookies: true, cache: true, passwords: false }).catch(() => {});
                }
                appWindow.close();
              }} className="h-8 px-3.5 rounded bg-red-500 hover:bg-red-400 text-white font-medium text-xs cursor-pointer">Закрыть все ({tabs.length})</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
