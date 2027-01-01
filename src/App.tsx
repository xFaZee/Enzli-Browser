import { ErrorBoundary } from './ErrorBoundary';
import { installSettingsPersistence, restoreSettingsFromDisk } from './settingsStore';
import { buildXrayConfig } from './vless';
import { syncActiveTheme } from './themes';
import { checkAppUpdate, subscribeUpdate, UpdateState } from './updater';
import { CommandPalette } from './CommandPalette';
import { loadHotkeys, matchesHotkey } from './hotkeysCfg';
import { buildBypassString } from './vless';
import React, { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { emit, listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { Moon, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Copy, Home, Minus,
  Plus, RotateCw, Search, ArrowLeftRight, Columns2, Settings, Square, X } from 'lucide-react';
import NewTabPage from './NewTabPage';
import InternalPages, { pushHistory, updateHistoryTitle } from './InternalPages';
import { BookmarksDropdown, BookmarksPanel, DownloadsPanel, ExtensionsPanelPopup, RightHeaderMenus, TabsPanelPopup, VpnPanelPopup } from './HeaderMenus';
import {
  NEWTAB, SETTINGS_URL, Favicon, ObsidianShard, Tab,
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
    top_height: topH,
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
  if (localStorage.getItem('enzli.restore') !== '1') return { tabs: fb, activeId: fb[0].id, lazySleep: {} };
  try {
    const saved = JSON.parse(localStorage.getItem('enzli.session_tabs') || '[]');
    if (Array.isArray(saved) && saved.length > 0) {
      const restored: Tab[] = saved.map((t: any, i: number) => ({
        id: `tab-${base}-${i + 1}`, title: repairMojibake(String(t.title || 'Новая вкладка')), url: repairMojibake(String(t.url || NEWTAB))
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
  const mode = React.useRef('');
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
      syncActiveTheme(); 
      setVis(false);
      setSt({ ...e.payload, ts: Date.now() });
      requestAnimationFrame(() => requestAnimationFrame(() => setVis(true)));
    });
    const onBlur = () => { if (mode.current !== 'hints') send('close'); };
    window.addEventListener('blur', onBlur);
    return () => { un.then(f => f()); window.removeEventListener('blur', onBlur); };
  }, []);
  const close = () => send('close');
  let body: React.ReactNode = null;
  if (st.mode === 'bm') body = <BookmarksPanel onClose={close} onOpenUrl={u => send('open', u)} />;
  else if (st.mode === 'dl') body = <DownloadsPanel onCloseAll={close} onOpenUrl={u => send('open', u)} />;
  else if (st.mode === 'vpn') body = <ErrorBoundary name="VPN Попап" resetKeys={['enzli.vless_nodes', 'enzli.vless_subs']}><VpnPanelPopup onCloseAll={close} onOpenUrl={u => send('open', u)} onSyncMain={() => send('vpn_sync')} /></ErrorBoundary>;
  else if (st.mode === 'ext') body = <ExtensionsPanelPopup activeUrl={st.activeUrl || (st.tabs?.find((t: any) => t.id === st.activeId)?.url) || ''} onCloseAll={close} onOpenUrl={u => send('open', u)} onSetExtPopup={n => send('ext_popup', n)} />;
  else if (st.mode === 'tabs') body = <TabsPanelPopup tabs={st.tabs || []} activeId={st.activeId || ''} onCloseAll={close} onAddTab={(u: string) => send('add_tab', u)} onSelectTab={(id: string) => send('select_tab', id)} onCloseTab={(id: string) => send('close_tab', id)} />;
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
        transition: 'opacity 200ms cubic-bezier(0.16, 1, 0.3, 1), transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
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
  const [menu, setMenu] = useState<'' | 'bm' | 'dl' | 'ext' | 'vpn' | 'tabs'>('');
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
  const [tabSleepIcon, setTabSleepIcon] = useState(() => localStorage.getItem('enzli.tab_sleep_icon') || 'always');
  const [addrWidth, setAddrWidth] = useState(() => localStorage.getItem('enzli.addr_width') || 'normal');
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
      closeAllOverlays();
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
      setTabClose(localStorage.getItem('enzli.tab_close') || 'always'); setTabSleepIcon(localStorage.getItem('enzli.tab_sleep_icon') || 'always');
      setAddrWidth(localStorage.getItem('enzli.addr_width') || 'normal');
      setAddrProg(localStorage.getItem('enzli.addr_progress') !== '0');
      setSuggestOn(localStorage.getItem('enzli.suggest') !== '0');
      setBms(loadJson('enzli.bookmarks', []));
      setExts(loadJson('enzli.chrome_exts', []));
    };
    installSettingsPersistence();
    restoreSettingsFromDisk().then(restored => {
      if (restored) {
        syncUi();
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
        top_height: localStorage.getItem('enzli.compact') === '1' ? 40 : 50,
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
    if (localStorage.getItem('enzli.restore') !== '1') return;
    localStorage.setItem('enzli.session_tabs', JSON.stringify(tabs.map(t => ({ title: t.title, url: t.url }))));
    localStorage.setItem('enzli.session_idx', String(Math.max(0, tabs.findIndex(t => t.id === activeId))));
  }, [tabs, activeId]);

  const openFind = () => {
    if (!isWeb(act.url)) return;
    invoke('overlay', { label: 'find-bar', show: true, activate: true, x: window.innerWidth - 368, y: (compact ? 40 : 50) + 8, w: 350, h: 46, data: act.id }).catch(() => {});
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyF') { e.preventDefault(); openFind(); }
    };
    window.addEventListener('keydown', onKey);
    const unHk = listen<string>('app-hotkey', e => { if (e.payload === 'find') openFind(); });
    invoke<boolean>('win_control', { winId: WIN_ID, action: 'query' }).then(v => setMaximized(Boolean(v))).catch(() => {});
    const unMax = listen<boolean>('window-maximized', e => setMaximized(Boolean(e.payload)));
    const unSleep = listen<any>('tab-suspended', e => {
      const rawLbl = String(e.payload?.label || '');
      const cleanId = rawLbl.replace(/^tab-/, '');
      if (cleanId) setSleepingIds(prev => ({ ...prev, [cleanId]: true }));
    });
    return () => { window.removeEventListener('keydown', onKey); unHk.then(f => f()); unMax.then(f => f()); unSleep.then(f => f()); };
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
  const showPopup = (mode: string, x: number, y: number, w: number, h: number) =>
    invoke('overlay', { label: 'header-popup', show: true, activate: mode !== 'hints', x, y, w, h, data: { mode, tabs, activeId, activeUrl: act.url, hints, idx: hintIdx } }).catch(() => {});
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
    invoke<any>('vless_status').then(s => {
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
      if (act !== 'vpn_sync') {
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

  return (
    <div className="h-full w-full flex flex-col text-zinc-100 select-none overflow-hidden bg-[#09090d]">
      <header
        style={{ position: 'relative', zIndex: 60 }}
        onMouseDown={e => {
          if (!(e.target as HTMLElement).closest('button,input,select,form,[data-no-drag]') && e.buttons === 1 && e.detail === 1) {
            const only = tabs.length === 1 ? tabs[0] : null;
            invoke('drag_win', { winId: WIN_ID, url: only?.url, title: only?.title }).catch(() => {});
          }
        }}
        onDoubleClick={e => {
          if (!(e.target as HTMLElement).closest('button,input,select,form,[data-no-drag]')) {
            invoke<boolean>('win_control', { winId: WIN_ID, action: 'toggle_maximize' }).then(v => setMaximized(Boolean(v))).catch(() => {});
          }
        }}
        className={`${headerH === 40 ? 'h-10' : headerH === 58 ? 'h-[58px]' : 'h-[50px]'} ${fs ? 'hidden!' : ''} px-2.5 flex items-center gap-2 bg-[#0b0b10] border-b border-zinc-800/90 shrink-0`}
      >
        <div className="flex items-center gap-1 flex-1 min-w-0 overflow-hidden">
          {tabs.map((t, i) => (
            <div
              key={t.id}
              data-no-drag="true"
              data-tab-id={t.id}
              style={{ boxShadow: dropIdx === i ? '-3px 0 0 var(--a)' : dropIdx === tabs.length && i === tabs.length - 1 ? '3px 0 0 var(--a)' : undefined }}
              onAuxClick={e => { if (e.button === 1) closeTab(t.id); }}
              onPointerDown={e => {
                if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
                setActiveId(t.id);
                const sx = e.clientX, sy = e.clientY;
                const rect = e.currentTarget.getBoundingClientRect();
                const grabX = 10 + sx - rect.left;
                let detached = false, lastSwapX = sx;
                const stop = () => {
                  window.removeEventListener('pointermove', onMove);
                  window.removeEventListener('pointerup', stop);
                  window.removeEventListener('pointercancel', stop);
                };
                const onMove = (ev: PointerEvent) => {
                  if (detached) return;
                  if (!(ev.buttons & 1)) { stop(); return; }
                  const dist = Math.hypot(ev.clientX - sx, ev.clientY - sy);
                  const single = tabsRef.current.length === 1;
                  const out = ev.clientY > 64 || ev.clientY < -16 || ev.clientX < -24 || ev.clientX > window.innerWidth + 24;
                  if (single ? dist > 6 : out && dist > 16) {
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
              className={`group relative flex items-center ${tabWidth === 'icon' ? 'w-8 justify-center px-1.5 shrink-0' : tabWidth === 'compact' ? 'gap-1.5 w-[104px] px-2 shrink-0' : 'gap-1.5 flex-1 min-w-[34px] max-w-[155px] px-2'} h-7 rounded-lg text-xs cursor-pointer transition-all ${t.id === activeId ? 'bg-[#161621] text-white border border-(--a)/50' : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'}`}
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
          ))}
          <button type="button" onClick={() => addTab(NEWTAB)} className="w-7 h-7 rounded-lg hover:bg-zinc-800/80 flex items-center justify-center text-zinc-400 hover:text-white shrink-0">
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="flex items-center gap-1 shrink-0 ml-auto">
          <button type="button" onClick={() => step('back')} className="w-7 h-7 rounded hover:bg-zinc-800/80 flex items-center justify-center text-zinc-400 hover:text-white">
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => step('fwd')} className="w-7 h-7 rounded hover:bg-zinc-800/80 flex items-center justify-center text-zinc-400 hover:text-white">
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => invoke('webview_reload', { label: act.id }).catch(() => {})} className="w-7 h-7 rounded hover:bg-zinc-800/80 flex items-center justify-center text-zinc-400 hover:text-white">
            <RotateCw className={`w-3.5 h-3.5 transition-transform duration-300 ${loadingTabs[act.id] ? 'animate-spin text-(--a)' : ''}`} />
          </button>
          {showHomeBtn && (
            <button type="button" onClick={() => open(localStorage.getItem('enzli.home_url') || NEWTAB)} className="w-7 h-7 rounded hover:bg-zinc-800/80 flex items-center justify-center text-zinc-400 hover:text-white">
              <Home className="w-3.5 h-3.5" />
            </button>
          )}
          {showBmBtn && (
            <BookmarksDropdown
              openMenu={menu === 'bm'}
              onToggle={r => (menu === 'bm' ? openPopup('') : openPopup('bm', r))}
            />
          )}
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
            className={`relative overflow-hidden ${addrWidth === 'wide' ? 'w-[460px]' : addrWidth === 'flex' ? 'w-[42vw] max-w-[640px] min-w-[260px]' : 'w-[320px]'} flex items-center h-7 px-2.5 rounded-lg bg-[#14141c] border border-zinc-800 focus-within:border-(--a) gap-2 transition-[width] duration-200`}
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
        <div className="flex items-center gap-1 shrink-0">
          <RightHeaderMenus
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
          <button type="button" onClick={toggleSplit} title={splitTab ? 'Закрыть разделённый экран' : 'Разделить экран (Split View)'}
            className={`w-7 h-7 rounded flex items-center justify-center cursor-pointer ${splitTab ? 'bg-(--a) text-black' : 'hover:bg-zinc-800/80 text-zinc-400 hover:text-white'}`}>
            <Columns2 className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => {
              const ex = tabs.find(t => t.url === SETTINGS_URL);
              if (ex) { setActiveId(ex.id); setPane('l'); }
              else if (cur.url === NEWTAB) open(SETTINGS_URL);
              else addTab(SETTINGS_URL);
            }} title="Настройки" className="w-7 h-7 rounded hover:bg-zinc-800/80 flex items-center justify-center text-zinc-400 hover:text-white">
            <Settings className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => invoke('win_control', { winId: WIN_ID, action: 'minimize' }).catch(() => {})} className="w-8 h-7 rounded hover:bg-zinc-800/80 flex items-center justify-center text-zinc-400 hover:text-white">
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => { invoke<boolean>('win_control', { winId: WIN_ID, action: 'toggle_maximize' }).then(v => setMaximized(Boolean(v))).catch(() => {}); }} className="w-8 h-7 rounded hover:bg-zinc-800/80 flex items-center justify-center text-zinc-400 hover:text-white">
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
          }} className="w-8 h-7 rounded hover:bg-red-500/80 flex items-center justify-center text-zinc-400 hover:text-white">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        {Boolean(loadingTabs[act.id]) && (
          <div className="pointer-events-none absolute left-0 right-0 bottom-0 h-[2px] overflow-hidden bg-(--a)/15 z-50">
            <div className="h-full bg-(--a) shadow-[0_0_10px_var(--a)] enzli-load-bar" />
          </div>
        )}
      </header>
      <main onClick={closeAllOverlays} className="flex-1 relative overflow-hidden">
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
