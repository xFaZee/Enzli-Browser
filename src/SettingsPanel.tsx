import { VlessServersSideCard } from './VlessServersSideCard';
import { Moon, HardDrive, Rocket, Zap, ExternalLink, Sparkles, Fingerprint, ShieldCheck, UserCheck, Server, Shield, Lock, Activity, LayoutGrid, ChevronDown, ChevronRight, PowerOff, Eye, EyeOff, RotateCcw } from 'lucide-react';
import { exportProfileBackup, importProfileBackup } from './settingsStore';
import React, { useEffect, useState } from 'react';
import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { emit } from '@tauri-apps/api/event';
import { ENGINES } from './shared';
import { ThemeStudioCard } from './ThemeStudioCard';
import { ProxyVlessCard } from './ProxyVlessCard';
import { SettingsMenuCard } from './SettingsMenuCard';
import { WallpaperStudioCard } from './WallpaperStudioCard';
import { HeaderBarCard } from './HeaderBarCard';
import { DEFAULT_LAYOUT, LAYOUT_PRESETS, WidgetKey, readNtpLayout, writeNtpLayout } from './CustomLayoutBar';
import { PrivacyLeakTesterCard } from './PrivacyLeakTesterCard';
import { AboutUpdateCard } from './AboutUpdateCard';
import { EnzliTheme, loadCustomThemes, captureAppearanceSnapshot, saveSnapshotToActiveTheme, applyTheme, BUILTIN_THEMES, getAllThemes, appearanceSig, markAppearanceSaved } from './themes';

function UiZoom() {
  const [z, setZ] = useState(() => Number(localStorage.getItem('enzli.ui_zoom') || '1'));
  useEffect(() => {
    const on = (e: Event) => setZ((e as CustomEvent<number>).detail);
    window.addEventListener('enzli-zoom', on);
    return () => window.removeEventListener('enzli-zoom', on);
  }, []);
  return (
    <div className="pt-2 border-t border-zinc-800/80 flex items-center gap-3 text-xs">
      Масштаб интерфейса
      <input type="range" min={0.8} max={1.5} step={0.05} value={z} onChange={e => invoke('set_ui_zoom', { zoom: Number(e.target.value) })} />
      {Math.round(z * 100)}%
      <button type="button" onClick={() => invoke('set_ui_zoom', { zoom: 1 })} className="h-7 px-2.5 rounded border border-zinc-800 cursor-pointer">100%</button>
    </div>
  );
}

function UiZoomCard() {
  const readZoom = () => {
    const v = Number(localStorage.getItem('enzli.ui_zoom') || localStorage.getItem('enzli.zoom') || '1');
    return Number.isFinite(v) && v >= 0.8 && v <= 1.5 ? Math.round((v * 100) / 5) * 5 : 100;
  };
  const [applied, setApplied] = useState<number>(readZoom);
  const [draft, setDraft] = useState<number>(readZoom);
  const [dragging, setDragging] = useState(false);

  const commitZoom = (pct: number) => {
    const clamped = Math.min(150, Math.max(80, Math.round(pct / 5) * 5));
    const z = Math.round(clamped) / 100;
    setApplied(clamped);
    setDraft(clamped);
    localStorage.setItem('enzli.ui_zoom', String(z)); window.dispatchEvent(new Event('enzli-ui-change'));
    localStorage.setItem('enzli.zoom', String(z));
    invoke('set_ui_zoom', { zoom: z }).catch(() => {});
  };

  useEffect(() => {
    let unlisten: (() => void) | null = null;
    import('@tauri-apps/api/event').then(({ listen }) => {
      listen<number>('ui-zoom', e => {
        if (typeof e.payload === 'number') {
          const pct = Math.round((e.payload * 100) / 5) * 5;
          setApplied(pct);
          setDraft(pct);
        }
      }).then(fn => { unlisten = fn; });
    }).catch(() => {});
    return () => { if (unlisten) unlisten(); };
  }, []);

  const fillPct = ((draft - 80) / 70) * 100;
  const presets = [80, 90, 100, 110, 125, 150];

  return (
    <div className="p-4 rounded-lg bg-[#0c0c12] border border-(--a)/40 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-xs font-medium text-white">Масштаб интерфейса</div>
          <div className="text-[10px] text-zinc-400">
            {dragging && draft !== applied ? `Отпустите для применения (${draft}%)` : 'Фиксируется при отпускании · Ctrl + / − / 0'}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={draft <= 80}
            onClick={() => commitZoom(draft - 5)}
            title="Уменьшить на 5%"
            className="w-6 h-6 rounded bg-[#14141c] border border-zinc-800 hover:border-(--a)/60 disabled:opacity-35 text-xs text-zinc-200 cursor-pointer flex items-center justify-center"
          >
            −
          </button>
          <span className="px-2 py-0.5 rounded bg-(--a)/15 border border-(--a)/50 text-xs font-mono font-semibold text-(--a)">
            {draft}%
          </span>
          <button
            type="button"
            disabled={draft >= 150}
            onClick={() => commitZoom(draft + 5)}
            title="Увеличить на 5%"
            className="w-6 h-6 rounded bg-[#14141c] border border-zinc-800 hover:border-(--a)/60 disabled:opacity-35 text-xs text-zinc-200 cursor-pointer flex items-center justify-center"
          >
            +
          </button>
        </div>
      </div>

      <div className="relative h-6 flex items-center select-none">
        <div className="w-full h-1.5 rounded-full bg-[#161621] border border-zinc-800 overflow-hidden">
          <div
            style={{ width: `${Math.min(100, Math.max(0, fillPct))}%` }}
            className="h-full bg-(--a) shadow-[0_0_10px_var(--a)] transition-[width] duration-75"
          />
        </div>
        <div
          style={{ left: `calc(${Math.min(100, Math.max(0, fillPct))}% - 7px)` }}
          className={`pointer-events-none absolute w-3.5 h-3.5 rounded-full bg-(--a) border-2 border-[#09090d] shadow-[0_0_12px_var(--a)] transition-transform ${dragging ? 'scale-125' : ''}`}
        />
        <input
          type="range"
          min={80}
          max={150}
          step={5}
          value={draft}
          onPointerDown={() => setDragging(true)}
          onChange={e => setDraft(Number(e.target.value))}
          onPointerUp={e => { setDragging(false); commitZoom(Number((e.target as HTMLInputElement).value)); }}
          onKeyUp={e => commitZoom(Number((e.target as HTMLInputElement).value))}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
      </div>

      <div className="grid grid-cols-6 gap-1">
        {presets.map(p => (
          <button
            key={p}
            type="button"
            onClick={() => commitZoom(p)}
            className={`h-6 rounded text-[10px] font-mono cursor-pointer transition ${
              applied === p
                ? 'bg-(--a) text-black font-semibold shadow-[0_0_10px_color-mix(in_srgb,var(--a)_40%,transparent)]'
                : 'bg-[#08080c] border border-zinc-800 text-zinc-400 hover:border-(--a)/50 hover:text-white'
            }`}
          >
            {p}%
          </button>
        ))}
      </div>
    </div>
  );
}

export function SettingsPanel({ sec, onOpen }: { sec: string; onOpen?: (u: string) => void }) {
  const [engine, setEngine] = useState(() => localStorage.getItem('enzli.engine') || 'ddg');
  const [yandexWarn, setYandexWarn] = useState(false);
  const [yandexWait, setYandexWait] = useState(0);
  useEffect(() => { if (!yandexWarn || yandexWait <= 0) return; const t = setTimeout(() => setYandexWait(w => w - 1), 1000); return () => clearTimeout(t); }, [yandexWarn, yandexWait]);
  const [customSearch, setCustomSearch] = useState(() => localStorage.getItem('enzli.custom_search') || '');
  const [suggest, setSuggest] = useState(() => localStorage.getItem('enzli.suggest') !== '0');
  const [anonSuggest, setAnonSuggest] = useState(() => localStorage.getItem('enzli.anon_suggest') !== '0');
  const [searchNewTab, setSearchNewTab] = useState(() => localStorage.getItem('enzli.search_newtab') === '1');
  const [searchBg, setSearchBg] = useState(() => localStorage.getItem('enzli.search_bg') === '1');
  const [searchNewTabSame, setSearchNewTabSame] = useState(() => localStorage.getItem('enzli.search_newtab_same') !== '0');
  const [addrBadge, setAddrBadge] = useState(() => localStorage.getItem('enzli.addr_badge') !== '0');
  const [stripUtm, setStripUtm] = useState(() => localStorage.getItem('enzli.strip_utm') === '1');
  const [restore, setRestore] = useState(() => localStorage.getItem('enzli.restore') === '1');
  const [proxy, setProxy] = useState(() => localStorage.getItem('enzli.proxy') || '');
  const [pUser, setPUser] = useState(() => localStorage.getItem('enzli.p_user') || '');
  const [pPass, setPPass] = useState(() => localStorage.getItem('enzli.p_pass') || '');
  const [webrtc, setWebrtc] = useState(() => localStorage.getItem('enzli.webrtc') !== '0');
  const [trackers, setTrackers] = useState(() => localStorage.getItem('enzli.trackers') !== '0');
  const [referrer, setReferrer] = useState(() => localStorage.getItem('enzli.referrer') === '1');
  const [httpsOnly, setHttpsOnly] = useState(() => localStorage.getItem('enzli.https') === '1');
  const [dohUrl, setDohUrl] = useState(() => localStorage.getItem('enzli.doh') || '');
  const [block3pCookies, setBlock3pCookies] = useState(() => localStorage.getItem('enzli.block_3p_cookies') === '1');
  const [sendGpc, setSendGpc] = useState(() => localStorage.getItem('enzli.send_gpc') !== '0');
  const [blockBeacon, setBlockBeacon] = useState(() => localStorage.getItem('enzli.block_beacon') === '1');
  const [blockGeo, setBlockGeo] = useState(() => localStorage.getItem('enzli.block_geo') === '1');
  const [blockMedia, setBlockMedia] = useState(() => localStorage.getItem('enzli.block_media') === '1');
  const [blockNotif, setBlockNotif] = useState(() => localStorage.getItem('enzli.block_notif') === '1');
  const [blockClip, setBlockClip] = useState(() => localStorage.getItem('enzli.block_clip') === '1');
  const [warnDangerDl, setWarnDangerDl] = useState(() => localStorage.getItem('enzli.warn_danger_dl') !== '0');
  const [browserMask, setBrowserMask] = useState(() => localStorage.getItem('enzli.browser_mask') || 'chrome');
  const [enzliMaskWarn, setEnzliMaskWarn] = useState(false);
  const [enzliMaskWait, setEnzliMaskWait] = useState(0);
  useEffect(() => { if (!enzliMaskWarn || enzliMaskWait <= 0) return; const t = setTimeout(() => setEnzliMaskWait(w => w - 1), 1000); return () => clearTimeout(t); }, [enzliMaskWarn, enzliMaskWait]);
  const [clearOnExit, setClearOnExit] = useState(() => localStorage.getItem('enzli.clear_on_exit') === '1');
  const [wipeOnTabClose, setWipeOnTabClose] = useState(() => localStorage.getItem('enzli.wipe_on_tab_close') === '1');
  const [wipeWhitelist, setWipeWhitelist] = useState(() => localStorage.getItem('enzli.wipe_whitelist') || '');
  const [fpDomains, setFpDomains] = useState(() => localStorage.getItem('enzli.fp_domains') || '');
  const [netOpen, setNetOpen] = useState(() => localStorage.getItem('enzli.sec_net_open') === '1');
  const [permOpen, setPermOpen] = useState(() => localStorage.getItem('enzli.sec_perm_open') === '1');
  const [ntpOpen, setNtpOpen] = useState(() => localStorage.getItem('enzli.sec_ntp_open') === '1');
  const [stripUrlTrackers, setStripUrlTrackers] = useState(() => localStorage.getItem('enzli.strip_url_trackers') !== '0');
  const [accent, setAccent] = useState(() => localStorage.getItem('enzli.accent') || '#7c3aed');
  const [bg, setBg] = useState(() => localStorage.getItem('enzli.bg') || 'obsidian');
  const [compact, setCompact] = useState(() => localStorage.getItem('enzli.compact') === '1');
  const [font, setFont] = useState(() => localStorage.getItem('enzli.font') || '');
  const [themeId, setThemeId] = useState(() => { const id = localStorage.getItem('enzli.theme_id') || 'obsidian'; return id === 'samurai' ? 'obsidian' : id; });
  const [customThemes, setCustomThemes] = useState<EnzliTheme[]>(loadCustomThemes);
  const [studioOpen, setStudioOpen] = useState(false);
  const [draft, setDraft] = useState<EnzliTheme>({
    id: '', name: 'Мой скин', accent: '#7c3aed', bgMain: '#09090d',
    bgHeader: '#0b0b10', bgCard: '#0c0c12', bgInput: '#14141c',
    border: '#27272a', text: '#f4f4f5', radius: '10px', glass: true, font: '', bgPreset: 'obsidian'
  });
  const [msg, setMsg] = useState('');
  const [backupPwd, setBackupPwd] = useState('');
  const [showBackupPwd, setShowBackupPwd] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [, setTick] = useState(0);
  const [savedSig, setSavedSig] = useState(() => localStorage.getItem('enzli.theme_sig') || appearanceSig());
  const [curSig, setCurSig] = useState(appearanceSig);
  const markSaved = () => {
    const s = markAppearanceSaved();
    setSavedSig(s);
    setCurSig(s);
  };
  useEffect(() => {
    const onUi = () => {
      setCurSig(appearanceSig());
      const sig = localStorage.getItem('enzli.theme_sig');
      if (sig) setSavedSig(sig);
      setFont(localStorage.getItem('enzli.font') || '');
      setCompact(localStorage.getItem('enzli.compact') === '1');
      setCustomThemes(loadCustomThemes());
      if ((window as any).__enzliLiveTheme) return;
      setThemeId(localStorage.getItem('enzli.theme_id') || 'obsidian');
      setAccent(localStorage.getItem('enzli.accent') || '#7c3aed');
      setBg(localStorage.getItem('enzli.bg') || 'obsidian');
    };
    window.addEventListener('enzli-ui-change', onUi);
    // после первой синхронизации с диском: зафиксировать базу, если её ещё нет
    const seed = setTimeout(() => {
      if (!localStorage.getItem('enzli.theme_sig')) localStorage.setItem('enzli.theme_sig', savedSig);
    }, 2000);
    return () => { clearTimeout(seed); window.removeEventListener('enzli-ui-change', onUi); };
  }, []);
  const [draftDirty, setDraftDirty] = useState(false);
  const [liveDraft, setLiveDraft] = useState<EnzliTheme | null>(null);
  const [ovRefresh, setOvRefresh] = useState(0);
  const hasUnsaved = curSig !== savedSig || draftDirty;
  const [previewArt, setPreviewArt] = useState('');
  useEffect(() => {
    const curBg = localStorage.getItem('enzli.bg') || 'obsidian';
    const curFile = localStorage.getItem('enzli.bg_file') || '';
    const curBgAcc = localStorage.getItem('enzli.bg_accent') || localStorage.getItem('enzli.accent') || '#7c3aed';
    if (curBg === 'custom' && curFile) {
      setPreviewArt(convertFileSrc(curFile));
      return;
    }
    let alive = true;
    invoke<string>('render_theme_backdrop', { preset: curBg, accent: curBgAcc })
      .then(u => { if (alive) setPreviewArt(u); })
      .catch(() => {});
    return () => { alive = false; };
  }, [curSig, themeId, accent, bg]);
  const [stMode, setStMode] = useState(() => localStorage.getItem('enzli.startup_mode') || 'newtab');
  const [stUrls, setStUrls] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('enzli.startup_urls') || '[]'); } catch { return []; } });
  const [newUrl, setNewUrl] = useState('');
  const [restMode, setRestMode] = useState(() => localStorage.getItem('enzli.restore_mode') || 'lazy');
  const [sleepM, setSleepM] = useState(() => { const v = localStorage.getItem('enzli.sleep_mins'); return v === null ? 0 : Math.max(0, Number(v) || 0); });
  const [sleepWl, setSleepWl] = useState(() => localStorage.getItem('enzli.sleep_whitelist') || '');
  const [tabSleepIcon, setTabSleepIcon] = useState(() => localStorage.getItem('enzli.tab_sleep_icon') || 'always');
  const [skipMedia, setSkipMedia] = useState(() => localStorage.getItem('enzli.sleep_skip_media') !== '0');
  const [confClose, setConfClose] = useState(() => localStorage.getItem('enzli.confirm_close') !== '0');
  const [confLim, setConfLim] = useState(() => Number(localStorage.getItem('enzli.confirm_limit') || '5'));
  const [stats, setStats] = useState({ wvMb: 0, act: 0, tot: 0, shieldOn: false, zapOn: false });
  useEffect(() => {
    if (sec !== 'startup' && sec !== 'appearance') return;
    const p = () => {
      Promise.all([
        invoke<any>('get_system_stats').catch(() => null),
        invoke<any>('shield_stats').catch(() => null),
        invoke<any>('zapret_status').catch(() => null),
      ]).then(([s, sh, zp]) => {
        const act = Array.isArray(s?.active_labels) ? s.active_labels.length : 0;
        const uiTot = Number(localStorage.getItem('enzli.open_tabs_count') || '0');
        const tot = Math.max(uiTot, Number(s?.tabs_count || 0), act);
        setStats(prev => ({
          wvMb: s ? Math.round(s.webview_ram_mb || 0) : prev.wvMb,
          act,
          tot,
          shieldOn: sh ? Boolean(sh.enabled) : prev.shieldOn,
          zapOn: zp ? Boolean(zp.running) : prev.zapOn,
        }));
      });
    };
    p(); const id = setInterval(p, 2500); return () => clearInterval(id);
  }, [sec]);

  const syncCfg = async (ov: any = {}) => {
    const nx = {
      proxy, pUser, pPass, webrtc, trackers, referrer, httpsOnly,
      dohUrl, block3pCookies, sendGpc, blockBeacon, blockGeo, blockMedia, blockNotif, blockClip, warnDangerDl,
      proxy_bypass: localStorage.getItem('enzli.proxy_bypass') || '',
      ...ov,
    };
    if (ov.proxy !== undefined && ov.proxy.trim()) {
      try { await invoke('check_proxy', { proxy: ov.proxy }); } catch (e) { setMsg(String(e)); return; }
    }
    localStorage.setItem('enzli.proxy', nx.proxy);
    localStorage.setItem('enzli.p_user', nx.pUser);
    localStorage.setItem('enzli.p_pass', nx.pPass);
    localStorage.setItem('enzli.webrtc', nx.webrtc ? '1' : '0');
    localStorage.setItem('enzli.trackers', nx.trackers ? '1' : '0');
    localStorage.setItem('enzli.referrer', nx.referrer ? '1' : '0');
    localStorage.setItem('enzli.https', nx.httpsOnly ? '1' : '0');
    const arr = JSON.parse(localStorage.getItem('enzli.chrome_exts') || '[]');
    const extPaths = Array.isArray(arr) ? arr.filter((x: any) => x?.enabled !== false && x?.path).map((x: any) => x.path) : [];
    await invoke('set_privacy_config', {
      cfg: {
        proxy: nx.proxy, proxy_user: nx.pUser, proxy_pass: nx.pPass,
        block_webrtc: nx.webrtc, block_trackers: nx.trackers, strip_referrer: nx.referrer,
        https_only: nx.httpsOnly, doh_url: nx.dohUrl,
        top_height: ov.top_height ?? ((localStorage.getItem('enzli.header_layout') || 'classic') === 'two_row' ? (Number(localStorage.getItem('enzli.header_h') || '50') === 40 ? 68 : Number(localStorage.getItem('enzli.header_h') || '50') === 58 ? 86 : 76) : Number(localStorage.getItem('enzli.header_h') || (localStorage.getItem('enzli.compact') === '1' ? '40' : '50'))),
        side_width: ov.side_width ?? ((localStorage.getItem('enzli.header_layout') || 'classic') === 'sidebar' ? 46 : 0),
        download_dir: localStorage.getItem('enzli.dl_dir') || '', extensions: extPaths, zoom: 1,
        proxy_bypass: nx.proxy_bypass,
        block_third_party_cookies: nx.block3pCookies,
        send_gpc: nx.sendGpc,
        block_beacon: nx.blockBeacon,
        block_geo: nx.blockGeo,
        block_media: nx.blockMedia,
        block_notifications: nx.blockNotif,
        block_clipboard: nx.blockClip,
        warn_dangerous_dl: nx.warnDangerDl,
        browser_mask: nx.browserMask,
        fp_domains: nx.fpDomains,
        strip_url_trackers: nx.stripUrlTrackers
      }
    }).catch(() => {});
    setMsg('Сохранено');
  };

  if (sec === 'about') {
    return (
      <AboutUpdateCard
        onOpenUrl={onOpen}
        onOpenNewTab={(u: string) => emit('popup-action', { act: 'add_tab', val: u }).catch(() => {})}
        onExportBackup={async (pwd = '') => {
          const ok = await exportProfileBackup(pwd);
          if (ok) setMsg(pwd.trim() ? 'Зашифрованный бэкап .enzli сохранён' : 'Резервная копия .enzli сохранена');
          return ok;
        }}
        onImportBackup={async (pwd = '') => {
          const ok = await importProfileBackup(pwd);
          if (ok) {
            setMsg('Настройки восстановлены из .enzli!');
            setTimeout(() => window.location.reload(), 350);
          }
          return ok;
        }}
      />
    );
  }

  if (sec === 'startup') {
    const zapAuto = localStorage.getItem('enzli.zapret_autostart') === '1';
    const saveUrls = (l: string[]) => { setStUrls(l); localStorage.setItem('enzli.startup_urls', JSON.stringify(l)); };
    const addUrl = () => {
      const r = newUrl.trim(); if (!r) return;
      saveUrls([...stUrls, /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(r) ? r : `https://${r}`]);
      setNewUrl(''); setMsg('Сайт добавлен');
    };
    return (
      <div className="space-y-3">
        <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
          <div className="flex items-center gap-2.5"><div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0"><Rocket className="w-3.5 h-3.5 text-(--a)" /></div><div className="text-xs font-semibold text-white">Сценарий запуска браузера</div></div>
          <div className="flex items-center justify-between">
            <div><div className="text-xs font-medium text-white">Восстанавливать вкладки при запуске</div><div className="text-[11px] text-zinc-400 mt-0.5">Открывать предыдущую сессию при старте</div></div>
            <button type="button" onClick={() => { const n = !restore; setRestore(n); localStorage.setItem('enzli.restore', n ? '1' : '0'); }} className={`h-7 px-3 rounded text-xs font-medium cursor-pointer ${restore ? 'bg-(--a) text-black' : 'bg-zinc-800 text-zinc-300'}`}>{restore ? 'Вкл' : 'Выкл'}</button>
          </div>
          {restore ? (
            <div className="pt-3 border-t border-zinc-800/80 grid grid-cols-2 gap-2">
              {[{ id: 'lazy', t: 'Ленивая загрузка', d: 'Фоновые спят до клика' }, { id: 'all', t: 'Загружать все сразу', d: 'Мгновенный старт всех сайтов' }].map(m => (
                <button key={m.id} type="button" onClick={() => { setRestMode(m.id); localStorage.setItem('enzli.restore_mode', m.id); setMsg('Сохранено'); }} className={`p-2.5 rounded border text-left cursor-pointer ${restMode === m.id ? 'border-(--a) bg-(--a)/15 text-white' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>
                  <div className="text-xs font-medium">{m.t}</div><div className="text-[10px] opacity-75">{m.d}</div>
                </button>
              ))}
            </div>
          ) : (
            <div className="pt-3 border-t border-zinc-800/80 space-y-2">
              <div className="grid grid-cols-3 gap-2">
                {[{ id: 'newtab', l: 'Новая вкладка' }, { id: 'blank', l: 'Пустая страница' }, { id: 'urls', l: 'Список сайтов' }].map(o => (
                  <button key={o.id} type="button" onClick={() => { setStMode(o.id); localStorage.setItem('enzli.startup_mode', o.id); }} className={`p-2 rounded border text-xs cursor-pointer ${stMode === o.id ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>{o.l}</button>
                ))}
              </div>
              {stMode === 'urls' && (
                <div className="p-2.5 rounded bg-[#08080c] border border-zinc-800 space-y-2">
                  <div className="flex gap-2">
                    <input value={newUrl} onChange={e => setNewUrl(e.target.value)} onKeyDown={e => e.key === 'Enter' && addUrl()} placeholder="https://example.com" className="flex-1 h-8 px-2.5 rounded bg-[#0c0c12] border border-zinc-800 text-xs text-zinc-100 outline-none" />
                    <button type="button" onClick={addUrl} className="h-8 px-3 rounded bg-(--a) text-black font-medium text-xs cursor-pointer">Добавить</button>
                  </div>
                  {stUrls.map((u, idx) => (
                    <div key={`${u}-${idx}`} className="flex items-center justify-between px-2 py-1 rounded bg-[#0c0c12] text-xs text-zinc-300">
                      <span className="truncate">{u}</span>
                      <button type="button" onClick={() => saveUrls(stUrls.filter((_, i) => i !== idx))} className="text-[11px] text-zinc-500 hover:text-red-400 cursor-pointer ml-2">Удалить</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="pt-3 border-t border-zinc-800/80 flex items-center justify-between">
            <div><div className="text-xs font-medium text-white">Автозапуск Zapret DPI</div><div className="text-[11px] text-zinc-400">Запускать выбранный пресет при старте</div></div>
            <button type="button" onClick={() => { localStorage.setItem('enzli.zapret_autostart', !zapAuto ? '1' : '0'); setMsg(!zapAuto ? 'Включено' : 'Выключено'); }} className={`h-7 px-3 rounded text-xs font-medium cursor-pointer ${zapAuto ? 'bg-(--a) text-black' : 'bg-zinc-800 text-zinc-300'}`}>{zapAuto ? 'Вкл' : 'Выкл'}</button>
          </div>
        </div>
        <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-start gap-2.5"><div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0 mt-0.5"><Moon className="w-3.5 h-3.5 text-(--a)" /></div><div><div className="text-xs font-semibold text-white">Управление памятью вкладок (Tab Sleeping)</div><div className="text-[11px] text-zinc-400 mt-0.5">Выгрузка фоновых WebView2 из ОЗУ · Активно: {stats.act} ({stats.wvMb} МБ)</div></div></div>
            <button type="button" onClick={() => invoke('suspend_all_webviews').then(() => { window.dispatchEvent(new Event('enzli-suspend-bg')); setMsg('Фоновые вкладки усыплены'); }).catch(() => {})} className="h-7 px-3 rounded border border-(--a)/50 bg-(--a)/10 hover:bg-(--a)/20 text-(--a) text-xs font-medium cursor-pointer">Усыпить фоновые сейчас</button>
          </div>
          <div className="grid grid-cols-5 gap-2">
            {[{ m: 0, l: 'Выкл' }, { m: 5, l: '5 мин' }, { m: 15, l: '15 мин' }, { m: 30, l: '30 мин' }, { m: 60, l: '1 час' }].map(o => (
              <button key={o.m} type="button" onClick={() => {
                setSleepM(o.m);
                localStorage.setItem('enzli.sleep_mins', String(o.m));
                const wl = sleepWl.split(/[,\n]+/).map(s => s.trim()).filter(Boolean);
                invoke('set_memory_saver', { minutes: o.m, whitelist: wl, skipMedia }).catch(() => {});
                window.dispatchEvent(new Event('enzli-ui-change'));
                setMsg(o.m === 0 ? 'Автоусыпление выключено' : `Таймер сна: ${o.l}`);
              }} className={`h-8 rounded border text-xs cursor-pointer flex items-center justify-center gap-1.5 ${sleepM === o.m ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>{o.m > 0 && <Moon className="w-3 h-3 opacity-80" />}{o.l}</button>
            ))}
          </div>
          <div className="pt-2 border-t border-zinc-800/70 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-white">Иконка сна в шапке вкладки</div>
              <div className="text-[11px] text-zinc-400">Отображение индикатора усыплённой вкладки</div>
            </div>
            <div className="grid grid-cols-3 gap-1.5 w-[260px] shrink-0">
              {[
                { id: 'always', l: 'Всегда' },
                { id: 'hover', l: 'Наведение' },
                { id: 'hide', l: 'Скрыть' },
              ].map(o => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => {
                    setTabSleepIcon(o.id);
                    localStorage.setItem('enzli.tab_sleep_icon', o.id);
                    window.dispatchEvent(new Event('enzli-ui-change'));
                  }}
                  className={`h-7 px-2 rounded border text-[11px] cursor-pointer ${tabSleepIcon === o.id ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}
                >
                  {o.l}
                </button>
              ))}
            </div>
          </div>
          <div className="pt-2 border-t border-zinc-800/70 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-white">Не усыплять вкладки со звуком и видео</div>
              <div className="text-[11px] text-zinc-400">Защита фоновой музыки, YouTube, стримов и звонков</div>
            </div>
            <button
              type="button"
              onClick={() => {
                const next = !skipMedia;
                setSkipMedia(next);
                localStorage.setItem('enzli.sleep_skip_media', next ? '1' : '0');
                const wl = sleepWl.split(/[,\n]+/).map(s => s.trim()).filter(Boolean);
                invoke('set_memory_saver', { minutes: sleepM, whitelist: wl, skipMedia: next }).catch(() => {});
                window.dispatchEvent(new Event('enzli-ui-change'));
              }}
              className={`h-7 px-3 rounded text-xs font-medium cursor-pointer ${skipMedia ? 'bg-(--a) text-black' : 'bg-zinc-800 text-zinc-300'}`}
            >
              {skipMedia ? 'Вкл' : 'Выкл'}
            </button>
          </div>
          {sleepM > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-[11px] text-zinc-400">Никогда не усыплять эти сайты (через запятую):</div>
              <input
                value={sleepWl}
                onChange={e => {
                  const v = e.target.value;
                  setSleepWl(v);
                  localStorage.setItem('enzli.sleep_whitelist', v);
                  const wl = v.split(/[,\n]+/).map(s => s.trim()).filter(Boolean);
                  invoke('set_memory_saver', { minutes: sleepM, whitelist: wl, skipMedia }).catch(() => {});
                  window.dispatchEvent(new Event('enzli-ui-change'));
                }}
                placeholder="youtube.com, music.yandex.ru, discord.com"
                className="w-full h-8 px-2.5 rounded bg-[#08080c] border border-zinc-800 focus:border-(--a) text-xs text-zinc-200 outline-none"
              />
            </div>
          )}
          <div className="pt-3 border-t border-zinc-800/80 flex items-center justify-between">
            <div><div className="text-xs font-medium text-white">Защита от случайного закрытия сессии</div><div className="text-[11px] text-zinc-400">Спрашивать подтверждение, если открыто много вкладок</div></div>
            <button type="button" onClick={() => { const n = !confClose; setConfClose(n); localStorage.setItem('enzli.confirm_close', n ? '1' : '0'); }} className={`h-7 px-3 rounded text-xs font-medium cursor-pointer ${confClose ? 'bg-(--a) text-black' : 'bg-zinc-800 text-zinc-300'}`}>{confClose ? 'Вкл' : 'Выкл'}</button>
          </div>
          {confClose && (
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-zinc-400">Порог срабатывания (вкладок)</span>
              <div className="flex gap-1.5">
                {[3, 5, 10, 15].map(cnt => (
                  <button key={cnt} type="button" onClick={() => { setConfLim(cnt); localStorage.setItem('enzli.confirm_limit', String(cnt)); }} className={`h-7 px-2.5 rounded border text-xs font-mono cursor-pointer ${confLim === cnt ? 'border-(--a) bg-(--a)/15 text-white' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>≥ {cnt}</button>
                ))}
              </div>
            </div>
          )}
          {msg && <div className="text-[11px] text-(--a)">{msg}</div>}
        </div>
        <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0">
                <HardDrive className="w-3.5 h-3.5 text-(--a)" />
              </div>
              <div>
                <div className="text-xs font-semibold text-white">Резервная копия (.enzli) и сброс настроек</div>
                <div className="text-[11px] text-zinc-400 mt-0.5">Перенос подписок VPN/Happ, папок вкладок, закладок, тем и правил Shield/Zapret</div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <input
                  type={showBackupPwd ? 'text' : 'password'}
                  value={backupPwd}
                  onChange={e => setBackupPwd(e.target.value)}
                  placeholder="Пароль (необязательно)"
                  className="h-7 w-40 pl-2.5 pr-7 rounded bg-[#08080c] border border-zinc-800 focus:border-(--a) text-xs text-zinc-100 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowBackupPwd(v => !v)}
                  title={showBackupPwd ? 'Скрыть пароль' : 'Показать пароль'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                >
                  {showBackupPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const ok = await exportProfileBackup(backupPwd);
                    if (ok) setMsg(backupPwd.trim() ? 'Зашифрованный бэкап .enzli сохранён' : 'Резервная копия .enzli сохранена');
                  } catch (e: any) {
                    setMsg('Ошибка экспорта: ' + String(e?.message || e));
                  }
                }}
                className="h-7 px-3 rounded border border-zinc-700 hover:border-(--a) text-xs text-zinc-200 cursor-pointer"
              >
                Экспорт .enzli
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    const ok = await importProfileBackup(backupPwd);
                    if (ok) {
                      setMsg('Настройки успешно восстановлены из .enzli!');
                      setTimeout(() => window.location.reload(), 350);
                    }
                  } catch (e: any) {
                    setMsg(String(e?.message || e));
                  }
                }}
                className="h-7 px-3 rounded bg-(--a) text-black font-medium text-xs cursor-pointer"
              >
                Импорт .enzli
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!confirmReset) {
                    setConfirmReset(true);
                    setTimeout(() => setConfirmReset(false), 4000);
                    return;
                  }
                  setConfirmReset(false);
                  const keys: string[] = [];
                  for (let i = 0; i < localStorage.length; i++) {
                    const k = localStorage.key(i);
                    if (k && k.startsWith('enzli.')) keys.push(k);
                  }
                  keys.forEach(k => localStorage.removeItem(k));
                  await invoke('save_settings_file', { json: '{}' }).catch(() => {});
                  await invoke('set_ui_zoom', { zoom: 1 }).catch(() => {});
                  setMsg('Все настройки сброшены до заводских...');
                  setTimeout(() => window.location.reload(), 350);
                }}
                className={`h-7 px-3 rounded border text-xs flex items-center gap-1.5 cursor-pointer transition ${confirmReset ? 'bg-red-500 border-red-400 text-white font-semibold' : 'bg-red-500/15 hover:bg-red-500/25 border-red-500/40 text-red-300'}`}
              >
                <RotateCcw className="w-3 h-3" />
                <span>{confirmReset ? 'Подтвердить сброс?' : 'Сбросить настройки'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (sec === 'search') {
    const applySearchPreset = (id: 'normal' | 'anon' | 'research') => {
      if (id === 'normal') {
        setSearchNewTab(false); localStorage.setItem('enzli.search_newtab', '0');
        setSearchBg(false); localStorage.setItem('enzli.search_bg', '0');
        setSearchNewTabSame(true); localStorage.setItem('enzli.search_newtab_same', '1');
        setSuggest(true); localStorage.setItem('enzli.suggest', '1');
        setAnonSuggest(false); localStorage.setItem('enzli.anon_suggest', '0');
        setAddrBadge(true); localStorage.setItem('enzli.addr_badge', '1');
        setStripUtm(false); localStorage.setItem('enzli.strip_utm', '0');
        setMsg('Применён пресет «Обычный»');
      } else if (id === 'anon') {
        setEngine('ddg'); localStorage.setItem('enzli.engine', 'ddg'); setYandexWarn(false);
        setSearchNewTab(false); localStorage.setItem('enzli.search_newtab', '0');
        setSuggest(true); localStorage.setItem('enzli.suggest', '1');
        setAnonSuggest(true); localStorage.setItem('enzli.anon_suggest', '1');
        setAddrBadge(true); localStorage.setItem('enzli.addr_badge', '1');
        setStripUtm(true); localStorage.setItem('enzli.strip_utm', '1');
        setMsg('Применён пресет «Анонимный щит»');
      } else {
        setSearchNewTab(true); localStorage.setItem('enzli.search_newtab', '1');
        setSearchBg(true); localStorage.setItem('enzli.search_bg', '1');
        setSearchNewTabSame(true); localStorage.setItem('enzli.search_newtab_same', '1');
        setSuggest(true); localStorage.setItem('enzli.suggest', '1');
        setAnonSuggest(true); localStorage.setItem('enzli.anon_suggest', '1');
        setAddrBadge(true); localStorage.setItem('enzli.addr_badge', '1');
        setStripUtm(true); localStorage.setItem('enzli.strip_utm', '1');
        setMsg('Применён пресет «Исследователь»');
      }
      window.dispatchEvent(new Event('enzli-ui-change'));
    };
    const activePreset = !searchNewTab && !stripUtm && !anonSuggest ? 'normal' : searchNewTab && searchBg && stripUtm ? 'research' : engine === 'ddg' && anonSuggest && stripUtm ? 'anon' : '';

    return (
      <div className="space-y-3">
        <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5"><div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0"><Zap className="w-3.5 h-3.5 text-(--a)" /></div><div className="text-xs font-semibold text-white">Быстрые пресеты поиска</div></div>
            <span className="text-[10px] text-zinc-500">Настройка в 1 клик</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'normal', t: 'Обычный', d: 'Текущая вкладка, стандартные подсказки' },
              { id: 'anon', t: 'Анонимный щит', d: 'DuckDuckGo, анонимные подсказки, очистка UTM' },
              { id: 'research', t: 'Исследователь', d: 'Поиск в фоновой вкладке, индикатор и чистые URL' },
            ].map(p => (
              <button
                key={p.id}
                type="button"
                onClick={() => applySearchPreset(p.id as any)}
                className={`p-2.5 rounded border text-left cursor-pointer transition ${activePreset === p.id ? 'border-(--a) bg-(--a)/15 text-white' : 'border-zinc-800 bg-[#08080c] text-zinc-400 hover:border-zinc-700'}`}
              >
                <div className="text-xs font-medium">{p.t}</div>
                <div className="text-[10px] opacity-75 mt-0.5">{p.d}</div>
              </button>
            ))}
          </div>
        </div>
        <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-2.5">
          <div className="text-xs font-medium text-white">Поисковая система</div>
          <div className="grid grid-cols-3 gap-2">
            {ENGINES.map(e => (
              <button
                key={e.id}
                type="button"
                onClick={() => {
                  if (e.id === 'yandex' && engine !== 'yandex') {
                    setYandexWarn(true);
                    setYandexWait(3);
                    return;
                  }
                  setYandexWarn(false);
                  setEngine(e.id);
                  localStorage.setItem('enzli.engine', e.id);
                }}
                className={`p-2.5 rounded border text-left cursor-pointer ${engine === e.id ? 'border-(--a) bg-(--a)/15 text-white' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}
              >
                <div className="text-xs font-medium">{e.name}</div><div className="text-[10px] opacity-75">{e.host}</div>
              </button>
            ))}
          </div>
          {yandexWarn && (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/40 space-y-2">
              <div className="text-xs font-medium text-amber-300">Предупреждение о приватности (Яндекс Поиск)</div>
              <div className="text-[11px] text-zinc-300 leading-relaxed">
                Яндекс собирает историю поисковых запросов, IP-адрес, цифровой отпечаток устройства и связывает их с рекламными трекерами (Яндекс.Метрика). Для анонимного поиска рекомендуется DuckDuckGo или Startpage.
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={yandexWait > 0}
                  onClick={() => {
                    setEngine('yandex');
                    localStorage.setItem('enzli.engine', 'yandex');
                    setYandexWarn(false);
                  }}
                  className={`h-7 px-3 rounded text-xs font-medium transition ${yandexWait > 0 ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed' : 'bg-amber-400 text-black hover:bg-amber-300 cursor-pointer'}`}
                >
                  {yandexWait > 0 ? `Прочитайте предупреждение (${yandexWait} с)` : 'Всё равно выбрать Яндекс'}
                </button>
                <button
                  type="button"
                  onClick={() => setYandexWarn(false)}
                  className="h-7 px-3 rounded border border-zinc-700 hover:border-zinc-500 text-xs text-zinc-300 cursor-pointer"
                >
                  Отмена
                </button>
              </div>
            </div>
          )}
          <div className="pt-2 flex gap-2">
            <input value={customSearch} onChange={e => setCustomSearch(e.target.value)} placeholder="Свой URL поиска" className="flex-1 h-8 px-3 rounded bg-[#08080c] border border-zinc-800 text-xs text-zinc-100 outline-none" />
            <button type="button" onClick={() => { setEngine('custom'); localStorage.setItem('enzli.engine', 'custom'); localStorage.setItem('enzli.custom_search', customSearch); setMsg('Сохранено'); }} className="h-8 px-3 rounded bg-(--a) text-black font-medium text-xs cursor-pointer">Применить</button>
          </div>
        </div>
        <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
          <div className="flex items-center gap-2.5"><div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0"><ExternalLink className="w-3.5 h-3.5 text-(--a)" /></div><div className="text-xs font-semibold text-white">Поведение открытия результатов</div></div>
          <div className="flex items-center justify-between">
            <div><div className="text-xs font-medium text-white">Открывать поиск из адресной строки в новой вкладке</div><div className="text-[11px] text-zinc-400 mt-0.5">Не перезаписывать открытый сайт при вводе поискового запроса</div></div>
            <button type="button" onClick={() => { const n = !searchNewTab; setSearchNewTab(n); localStorage.setItem('enzli.search_newtab', n ? '1' : '0'); window.dispatchEvent(new Event('enzli-ui-change')); }} className={`h-7 px-3 rounded text-xs font-medium cursor-pointer ${searchNewTab ? 'bg-(--a) text-black' : 'bg-zinc-800 text-zinc-300'}`}>{searchNewTab ? 'Вкл' : 'Выкл'}</button>
          </div>
          {searchNewTab && (
            <div className="pt-3 border-t border-zinc-800/80 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                {[
                  { bg: false, t: 'Сразу переходить на вкладку', d: 'Делать новую вкладку поиска активной' },
                  { bg: true, t: 'Открывать в фоне', d: 'Оставаться на текущей странице при поиске' },
                ].map(opt => (
                  <button key={String(opt.bg)} type="button" onClick={() => { setSearchBg(opt.bg); localStorage.setItem('enzli.search_bg', opt.bg ? '1' : '0'); }} className={`p-2.5 rounded border text-left cursor-pointer ${searchBg === opt.bg ? 'border-(--a) bg-(--a)/15 text-white' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>
                    <div className="text-xs font-medium">{opt.t}</div><div className="text-[10px] opacity-75 mt-0.5">{opt.d}</div>
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between pt-1">
                <div><div className="text-xs font-medium text-white">Открывать в текущей, если это Новая вкладка</div><div className="text-[11px] text-zinc-400">Не плодить пустую вкладку при поиске с enzli://newtab</div></div>
                <button type="button" onClick={() => { const n = !searchNewTabSame; setSearchNewTabSame(n); localStorage.setItem('enzli.search_newtab_same', n ? '1' : '0'); }} className={`h-7 px-3 rounded text-xs font-medium cursor-pointer ${searchNewTabSame ? 'bg-(--a) text-black' : 'bg-zinc-800 text-zinc-300'}`}>{searchNewTabSame ? 'Вкл' : 'Выкл'}</button>
              </div>
            </div>
          )}
        </div>

        <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
          <div className="flex items-center gap-2.5"><div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0"><Sparkles className="w-3.5 h-3.5 text-(--a)" /></div><div className="text-xs font-semibold text-white">Умная адресная строка и приватность</div></div>
          {[
            { t: 'Поисковые подсказки', d: 'Автодополнение запросов при вводе в адресной строке', v: suggest, fn: () => { const n = !suggest; setSuggest(n); localStorage.setItem('enzli.suggest', n ? '1' : '0'); window.dispatchEvent(new Event('enzli-ui-change')); } },
            { t: 'Анонимные подсказки через DuckDuckGo', d: 'Не отправлять набираемый текст в Google или Яндекс до нажатия Enter', v: anonSuggest, fn: () => { const n = !anonSuggest; setAnonSuggest(n); localStorage.setItem('enzli.anon_suggest', n ? '1' : '0'); window.dispatchEvent(new Event('enzli-ui-change')); } },
            { t: 'Индикатор действия в адресной строке', d: 'Показывать плашку «Перейти» или «Найти» при вводе текста', v: addrBadge, fn: () => { const n = !addrBadge; setAddrBadge(n); localStorage.setItem('enzli.addr_badge', n ? '1' : '0'); window.dispatchEvent(new Event('enzli-ui-change')); } },
            { t: 'Очистка UTM и рекламных меток из ссылок', d: 'Автоматически вырезать utm_*, yclid, gclid и fbclid при открытии URL', v: stripUtm, fn: () => { const n = !stripUtm; setStripUtm(n); localStorage.setItem('enzli.strip_utm', n ? '1' : '0'); } },
          ].map(item => (
            <div key={item.t} className="flex items-center justify-between py-1">
              <div><div className="text-xs font-medium text-white">{item.t}</div><div className="text-[11px] text-zinc-400 mt-0.5">{item.d}</div></div>
              <button type="button" onClick={item.fn} className={`h-7 px-3 rounded text-xs font-medium cursor-pointer shrink-0 ml-3 ${item.v ? 'bg-(--a) text-black' : 'bg-zinc-800 text-zinc-300'}`}>{item.v ? 'Вкл' : 'Выкл'}</button>
            </div>
          ))}
          {msg && <div className="text-[11px] text-(--a)">{msg}</div>}
        </div>

        <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5"><div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0"><Fingerprint className="w-3.5 h-3.5 text-(--a)" /></div><div>
              <div className="text-xs font-semibold text-white">Защита от утечки Canvas / WebRTC по доменам</div>
              <div className="text-[11px] text-zinc-400 mt-0.5">Точечный спуфинг Canvas, WebGL и принудительный WebRTC relay только для указанных сайтов</div>
            </div></div>
            <button type="button" onClick={() => { localStorage.setItem('enzli.fp_domains', fpDomains); syncCfg({ fpDomains }); }} className="h-7 px-3 rounded bg-(--a) text-black font-medium text-xs cursor-pointer shrink-0">Применить</button>
          </div>
          <input value={fpDomains} onChange={e => setFpDomains(e.target.value)} placeholder="browserleaks.com, pixelscan.net, https://example.com" className="w-full h-8 px-2.5 rounded bg-[#14141c] border border-zinc-800 text-xs text-white outline-none focus:border-(--a)" />
        </div>
      </div>
    );
  }
  if (sec === 'privacy') {
    const setFlag = (key: string, val: boolean, setter: (v: boolean) => void, cfgPatch: any) => {
      setter(val);
      localStorage.setItem(key, val ? '1' : '0');
      syncCfg(cfgPatch);
    };
    const applyPrivPreset = (lvl: 'basic' | 'strong' | 'max') => {
      const strong = lvl !== 'basic';
      const max = lvl === 'max';
      const doh = strong ? (dohUrl || 'https://cloudflare-dns.com') : '';
      setTrackers(true); localStorage.setItem('enzli.trackers', '1');
      setWebrtc(true); localStorage.setItem('enzli.webrtc', '1');
      setSendGpc(true); localStorage.setItem('enzli.send_gpc', '1');
      setReferrer(strong); localStorage.setItem('enzli.referrer', strong ? '1' : '0');
      setHttpsOnly(strong); localStorage.setItem('enzli.https', strong ? '1' : '0');
      setBlock3pCookies(strong); localStorage.setItem('enzli.block_3p_cookies', strong ? '1' : '0');
      setBlockBeacon(strong); localStorage.setItem('enzli.block_beacon', strong ? '1' : '0');
      setDohUrl(doh); localStorage.setItem('enzli.doh', doh);
      setBlockGeo(max); localStorage.setItem('enzli.block_geo', max ? '1' : '0');
      setBlockMedia(max); localStorage.setItem('enzli.block_media', max ? '1' : '0');
      setBlockNotif(max); localStorage.setItem('enzli.block_notif', max ? '1' : '0');
      setBlockClip(max); localStorage.setItem('enzli.block_clip', max ? '1' : '0');
      setWarnDangerDl(true); localStorage.setItem('enzli.warn_danger_dl', '1');
      setClearOnExit(max); localStorage.setItem('enzli.clear_on_exit', max ? '1' : '0');
      syncCfg({
        trackers: true, webrtc: true, sendGpc: true, referrer: strong, httpsOnly: strong,
        block3pCookies: strong, blockBeacon: strong, dohUrl: doh,
        blockGeo: max, blockMedia: max, blockNotif: max, blockClip: max, warnDangerDl: true,
      });
      setMsg(lvl === 'basic' ? 'Профиль: Базовый' : lvl === 'strong' ? 'Профиль: Усиленный' : 'Профиль: Максимальный щит');
    };
    const curLvl = blockGeo && blockMedia && clearOnExit ? 'max' : referrer && httpsOnly && blockBeacon ? 'strong' : !referrer && !httpsOnly && !blockGeo ? 'basic' : '';

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 space-y-3">
        <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5"><div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0"><ShieldCheck className="w-3.5 h-3.5 text-(--a)" /></div><div className="text-xs font-semibold text-white">Быстрые пресеты уровня защиты</div></div>
            <span className="text-[10px] text-zinc-500">Настройка в 1 клик</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'basic', t: 'Базовый', d: 'Трекеры, WebRTC и сигнал GPC' },
              { id: 'strong', t: 'Усиленный', d: '+ HTTPS-Only, DoH, Beacon и куки' },
              { id: 'max', t: 'Максимальный щит', d: '+ Запрет датчиков, буфера и автоочистка' },
            ].map(p => (
              <button key={p.id} type="button" onClick={() => applyPrivPreset(p.id as any)} className={`p-2.5 rounded border text-left cursor-pointer ${curLvl === p.id ? 'border-(--a) bg-(--a)/15 text-white' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>
                <div className="text-xs font-medium">{p.t}</div><div className="text-[10px] opacity-75 mt-0.5">{p.d}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5"><div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0"><UserCheck className="w-3.5 h-3.5 text-(--a)" /></div><div>
              <div className="text-xs font-semibold text-white">Антибот-защита и маскировка браузера</div>
              <div className="text-[11px] text-zinc-400 mt-0.5">Нативная подмена User-Agent и Client Hints на уровне ядра без JS-хуков</div>
            </div></div>
            <span className={`text-[10px] px-2 py-0.5 rounded border font-medium shrink-0 ${browserMask === 'enzli' ? 'border-amber-500/40 bg-amber-500/10 text-amber-300' : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'}`}>
              {browserMask === 'enzli' ? 'Нативный режим' : 'Stealth активен'}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { id: 'chrome', n: 'Google Chrome', d: 'Рекомендуется · v134' },
              { id: 'yandex', n: 'Yandex Browser', d: 'YaBrowser 25.2 · Рунет' },
              { id: 'edge', n: 'Microsoft Edge', d: 'Десктопный Edg/134' },
              { id: 'enzli', n: 'Enzli Browser', d: 'Нативный режим (риск капчи)' },
            ].map(b => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  if (b.id === 'enzli' && browserMask !== 'enzli') {
                    setEnzliMaskWarn(true);
                    setEnzliMaskWait(3);
                    return;
                  }
                  setEnzliMaskWarn(false);
                  setBrowserMask(b.id);
                  localStorage.setItem('enzli.browser_mask', b.id);
                  syncCfg({ browserMask: b.id });
                  setMsg(`Маскировка браузера: ${b.n}`);
                }}
                className={`p-2.5 rounded border text-left cursor-pointer transition ${browserMask === b.id ? (b.id === 'enzli' ? 'border-amber-400 bg-amber-500/15 text-white' : 'border-(--a) bg-(--a)/15 text-white') : 'border-zinc-800 bg-[#08080c] text-zinc-400 hover:border-zinc-700'}`}
              >
                <div className="text-xs font-medium truncate">{b.n}</div>
                <div className="text-[10px] opacity-75 mt-0.5 truncate">{b.d}</div>
              </button>
            ))}
          </div>
          {enzliMaskWarn && (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/40 space-y-2">
              <div className="text-xs font-medium text-amber-300">Предупреждение: сайты могут считать браузер ботом</div>
              <div className="text-[11px] text-zinc-300 leading-relaxed">
                В нативном режиме Enzli Browser передаёт свой собственный User-Agent и стандартные флаги WebView2 без маскировки. Антибот-системы (Cloudflare, Google, банки и маркетплейсы) могут чаще показывать капчу или блокировать доступ. Для повседневной работы рекомендуется маскировка под Google Chrome.
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={enzliMaskWait > 0}
                  onClick={() => {
                    setBrowserMask('enzli');
                    localStorage.setItem('enzli.browser_mask', 'enzli');
                    setEnzliMaskWarn(false);
                    syncCfg({ browserMask: 'enzli' });
                    setMsg('Включён нативный профиль Enzli Browser');
                  }}
                  className={`h-7 px-3 rounded text-xs font-medium transition ${enzliMaskWait > 0 ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed' : 'bg-amber-400 text-black hover:bg-amber-300 cursor-pointer'}`}
                >
                  {enzliMaskWait > 0 ? `Прочитайте предупреждение (${enzliMaskWait} с)` : 'Всё равно выбрать Enzli Browser'}
                </button>
                <button
                  type="button"
                  onClick={() => setEnzliMaskWarn(false)}
                  className="h-7 px-3 rounded border border-zinc-700 hover:border-zinc-500 text-xs text-zinc-300 cursor-pointer"
                >
                  Оставить текущий профиль
                </button>
              </div>
            </div>
          )}
        </div>
<ProxyVlessCard proxy={proxy} setProxy={setProxy} pUser={pUser} setPUser={setPUser} pPass={pPass} setPPass={setPPass} syncCfg={syncCfg} setMsg={setMsg} />

        <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-2.5">
          <div className="flex items-center gap-2.5"><div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0"><Server className="w-3.5 h-3.5 text-(--a)" /></div><div className="text-xs font-semibold text-white">Шифрованный DNS (DNS-over-HTTPS)</div></div>
          <div className="grid grid-cols-4 gap-2">
            {[
              { url: '', n: 'Выкл (Системный)' },
              { url: 'https://cloudflare-dns.com', n: 'Cloudflare 1.1.1.1' },
              { url: 'https://quad9.net', n: 'Quad9 9.9.9.9' },
              { url: 'https://adguard-dns.com', n: 'AdGuard DNS' },
            ].map(d => (
              <button key={d.n} type="button" onClick={() => { setDohUrl(d.url); localStorage.setItem('enzli.doh', d.url); syncCfg({ dohUrl: d.url }); }} className={`p-2 rounded border text-xs cursor-pointer ${dohUrl === d.url ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>{d.n}</button>
            ))}
          </div>
          <div className="flex gap-2 pt-1">
            <input value={dohUrl} onChange={e => setDohUrl(e.target.value)} placeholder="Свой DoH сервер (https://example.com)" className="flex-1 h-8 px-2.5 rounded bg-[#08080c] border border-zinc-800 text-xs text-zinc-100 outline-none" />
            <button type="button" onClick={() => { localStorage.setItem('enzli.doh', dohUrl); syncCfg({ dohUrl }); }} className="h-8 px-3 rounded bg-(--a) text-black font-medium text-xs cursor-pointer">Применить</button>
          </div>
        </div>

        <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-2.5">
          <button
            type="button"
            onClick={() => { const n = !netOpen; setNetOpen(n); localStorage.setItem('enzli.sec_net_open', n ? '1' : '0'); }}
            className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0"><Shield className="w-3.5 h-3.5 text-(--a)" /></div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">Сетевая защита и трекинг</div>
                <div className="text-[11px] text-zinc-400">Трекеры, WebRTC, Referrer, HTTPS-Only, GPC и криптомайнеры</div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-mono text-zinc-400">
                {[trackers, webrtc, referrer, httpsOnly, block3pCookies, sendGpc, blockBeacon].filter(Boolean).length} / 7 вкл
              </span>
              {netOpen ? <ChevronDown className="w-4 h-4 text-zinc-400" /> : <ChevronRight className="w-4 h-4 text-(--a)" />}
            </div>
          </button>
          {netOpen && (<div className="space-y-2 pt-1 border-t border-zinc-800/70">
          {[
            { t: 'Блокировка трекеров и cookie-окон', v: trackers, fn: () => setFlag('enzli.trackers', !trackers, setTrackers, { trackers: !trackers }) },
            { t: 'Защита от утечки IP через WebRTC', v: webrtc, fn: () => setFlag('enzli.webrtc', !webrtc, setWebrtc, { webrtc: !webrtc }) },
            { t: 'Скрывать источник перехода (Referrer)', v: referrer, fn: () => setFlag('enzli.referrer', !referrer, setReferrer, { referrer: !referrer }) },
            { t: 'Принудительный HTTPS-Only режим', v: httpsOnly, fn: () => setFlag('enzli.https', !httpsOnly, setHttpsOnly, { httpsOnly: !httpsOnly }) },
            { t: 'Блокировка сторонних куки (Third-Party)', v: block3pCookies, fn: () => setFlag('enzli.block_3p_cookies', !block3pCookies, setBlock3pCookies, { block3pCookies: !block3pCookies }) },
            { t: 'Отправлять сигнал Global Privacy Control (Sec-GPC)', v: sendGpc, fn: () => setFlag('enzli.send_gpc', !sendGpc, setSendGpc, { sendGpc: !sendGpc }) },
            { t: 'Блокировать маячки аналитики (sendBeacon / a[ping])', v: blockBeacon, fn: () => setFlag('enzli.block_beacon', !blockBeacon, setBlockBeacon, { blockBeacon: !blockBeacon }) },
          ].map(item => (
            <div key={item.t} className="flex items-center justify-between py-1">
              <span className="text-xs text-zinc-300">{item.t}</span>
              <button type="button" onClick={item.fn} className={`h-7 px-3 rounded text-xs font-medium cursor-pointer ${item.v ? 'bg-(--a) text-black' : 'bg-zinc-800 text-zinc-300'}`}>{item.v ? 'Вкл' : 'Выкл'}</button>
            </div>
          ))}
          </div>)}
        </div>

        <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-2.5">
          <button
            type="button"
            onClick={() => { const n = !permOpen; setPermOpen(n); localStorage.setItem('enzli.sec_perm_open', n ? '1' : '0'); }}
            className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0"><Lock className="w-3.5 h-3.5 text-(--a)" /></div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">Разрешения сайтов, загрузки и очистка данных</div>
                <div className="text-[11px] text-zinc-400">Геолокация, камера, Push, автоочистка куки и белый список</div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-mono text-zinc-400">
                {[blockGeo, blockMedia, blockNotif, blockClip, warnDangerDl, wipeOnTabClose, clearOnExit].filter(Boolean).length} / 7 вкл
              </span>
              {permOpen ? <ChevronDown className="w-4 h-4 text-zinc-400" /> : <ChevronRight className="w-4 h-4 text-(--a)" />}
            </div>
          </button>
          {permOpen && (<div className="space-y-2 pt-1 border-t border-zinc-800/70">
          {[
            { t: 'Блокировать запросы геолокации', v: blockGeo, fn: () => setFlag('enzli.block_geo', !blockGeo, setBlockGeo, { blockGeo: !blockGeo }) },
            { t: 'Запретить доступ к камере и микрофону', v: blockMedia, fn: () => setFlag('enzli.block_media', !blockMedia, setBlockMedia, { blockMedia: !blockMedia }) },
            { t: 'Блокировать всплывающие уведомления (Push)', v: blockNotif, fn: () => setFlag('enzli.block_notif', !blockNotif, setBlockNotif, { blockNotif: !blockNotif }) },
            { t: 'Запретить сайтам читать буфер обмена', v: blockClip, fn: () => setFlag('enzli.block_clip', !blockClip, setBlockClip, { blockClip: !blockClip }) },
            { t: 'Предупреждать об опасных файлах (.exe, .bat, .msi)', v: warnDangerDl, fn: () => setFlag('enzli.warn_danger_dl', !warnDangerDl, setWarnDangerDl, { warnDangerDl: !warnDangerDl }) },
            { t: 'Автоочистка куки при закрытии вкладки', v: wipeOnTabClose, fn: () => { const n = !wipeOnTabClose; setWipeOnTabClose(n); localStorage.setItem('enzli.wipe_on_tab_close', n ? '1' : '0'); } },
            { t: 'Автоочистка истории, кэша и куки при закрытии браузера', v: clearOnExit, fn: () => { const n = !clearOnExit; setClearOnExit(n); localStorage.setItem('enzli.clear_on_exit', n ? '1' : '0'); } },
          ].map(item => (
            <div key={item.t} className="flex items-center justify-between py-1">
              <span className="text-xs text-zinc-300">{item.t}</span>
              <button type="button" onClick={item.fn} className={`h-7 px-3 rounded text-xs font-medium cursor-pointer ${item.v ? 'bg-(--a) text-black' : 'bg-zinc-800 text-zinc-300'}`}>{item.v ? 'Вкл' : 'Выкл'}</button>
            </div>
          ))}
          <div className="pt-2 border-t border-zinc-800/80 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-zinc-400">Белый список исключений (не удалять куки при закрытии)</span>
              <span className="text-[10px] text-zinc-500 font-mono">через запятую</span>
            </div>
            <input value={wipeWhitelist} onChange={e => { setWipeWhitelist(e.target.value); localStorage.setItem('enzli.wipe_whitelist', e.target.value); }} placeholder="google.com, youtube.com, github.com" className="w-full h-8 px-2.5 rounded bg-[#14141c] border border-zinc-800 text-xs text-white outline-none focus:border-(--a)" />
          </div>
          <div className="pt-2 border-t border-zinc-800/80 flex items-center justify-between">
            <span className="text-[11px] text-zinc-400">Мгновенная очистка локальных следов сессии</span>
            <button type="button" onClick={async () => { localStorage.removeItem('enzli.history'); await invoke('clear_browser_data', { cookies: true, cache: true, passwords: false }).catch(() => {}); setMsg('История, куки и кэш очищены'); }} className="h-7 px-3 rounded border border-red-500/40 bg-red-500/15 hover:bg-red-500/25 text-red-300 text-xs font-medium cursor-pointer">Очистить данные сейчас</button>
          </div>
          {msg && <div className="text-[11px] text-(--a)">{msg}</div>}
          </div>)}
        </div>
        </div>

        <div className="lg:col-span-5 space-y-3">
          <VlessServersSideCard />
          <PrivacyLeakTesterCard
            proxy={proxy} webrtc={webrtc} trackers={trackers} referrer={referrer} httpsOnly={httpsOnly}
            dohUrl={dohUrl} block3pCookies={block3pCookies} sendGpc={sendGpc} blockBeacon={blockBeacon}
            blockGeo={blockGeo} blockMedia={blockMedia} blockNotif={blockNotif} blockClip={blockClip}
            browserMask={browserMask} fpDomains={fpDomains} />
        </div>
      </div>
    );
  }

  const showHome = localStorage.getItem('enzli.home_btn') !== '0';
  const showBm = localStorage.getItem('enzli.bm_btn') !== '0';
  const showCnt = localStorage.getItem('enzli.cnt_btn') !== '0';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
      <div className="lg:col-span-2 space-y-3">
        {/* 2. Скин и быстрый акцентный цвет */}
        <ThemeStudioCard
          themeId={themeId} setThemeId={(id: string) => { setThemeId(id); setDraftDirty(false); setLiveDraft(null); setTimeout(markSaved, 0); }}
          customThemes={customThemes} setCustomThemes={setCustomThemes}
          studioOpen={studioOpen} setStudioOpen={setStudioOpen}
          draft={draft} setDraft={setDraft}
          font={font} bg={bg}
          setAccent={setAccent} setFont={setFont} setBg={setBg} setMsg={setMsg}
          refreshTick={ovRefresh}
          onDraftChange={(d: EnzliTheme) => { setLiveDraft(d); setDraftDirty(true); }}
        />

        {/* 3. Обои и живые фоны (единственное место для фона) */}
        <WallpaperStudioCard setMsg={setMsg} setAccent={setAccent} />

        {/* 4. Меню настроек (пресеты + сворачиваемые опции) */}
        <SettingsMenuCard setMsg={setMsg} />

        {/* 5. Единый центр стартовой страницы, сетки и стилей */}
        <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0">
                <LayoutGrid className="w-3.5 h-3.5 text-(--a)" />
              </div>
              <div>
                <button type="button" onClick={() => { const n = !ntpOpen; setNtpOpen(n); localStorage.setItem('enzli.sec_ntp_open', n ? '1' : '0'); }} className="text-xs font-semibold text-white hover:text-(--a) flex items-center gap-1.5 text-left cursor-pointer">
                  <span>Стартовая страница, сетка и стили</span>
                  {ntpOpen ? <ChevronDown className="w-3.5 h-3.5 text-zinc-400" /> : <ChevronRight className="w-3.5 h-3.5 text-(--a)" />}
                </button>
                <div className="text-[11px] text-zinc-400 mt-0.5">Макет, виджеты, стиль плиток и живая расстановка</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => { localStorage.setItem('enzli.open_edit', '1'); window.dispatchEvent(new Event('enzli-ui-change')); onOpen?.('enzli://newtab'); }}
              className="h-7 px-3 rounded-lg bg-(--a) text-black font-semibold text-xs shrink-0 cursor-pointer hover:opacity-90 transition"
            >
              Редактор сетки ↗
            </button>
          </div>

          {ntpOpen && (
            <div className="space-y-3 pt-2 border-t border-zinc-800/70">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-zinc-400">Макет новой вкладки</span>
                  <button
                    type="button"
                    onClick={() => {
                      localStorage.setItem('enzli.ntp_preset', 'center');
                      writeNtpLayout(DEFAULT_LAYOUT);
                      setTick(t => t + 1);
                      setMsg('Сетка сброшена по центру');
                    }}
                    className="text-[10px] text-(--a) hover:underline cursor-pointer"
                  >
                    Сбросить позиции
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {LAYOUT_PRESETS.map(p => {
                    const curM = localStorage.getItem('enzli.ntp_preset') || 'center';
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          localStorage.setItem('enzli.ntp_preset', p.id);
                          const curL = readNtpLayout();
                          writeNtpLayout(p.build(curL));
                          setTick(t => t + 1);
                        }}
                        className={`py-1.5 px-1.5 rounded border text-[11px] cursor-pointer ${curM === p.id ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}
                      >
                        {p.id === 'wallpaper' ? 'Фокус на обои' : p.id === 'dashboard' ? 'Дашборд' : 'Центр'}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[11px] text-zinc-400">Виджеты на стартовой</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    { k: 'clock', label: 'Часы' },
                    { k: 'search', label: 'Поиск' },
                    { k: 'stats', label: 'CPU / ОЗУ' },
                    { k: 'tiles', label: 'Плитки' },
                    { k: 'notes', label: 'Заметки' },
                    { k: 'recent', label: 'Недавние' },
                  ] as { k: WidgetKey; label: string }[]).map(w => {
                    const curL = readNtpLayout();
                    const on = curL.widgets[w.k]?.visible !== false;
                    return (
                      <button
                        key={w.k}
                        type="button"
                        onClick={() => {
                          const fresh = readNtpLayout();
                          const prevW = fresh.widgets[w.k] || { x: 0, y: 0, scale: 1, visible: true };
                          writeNtpLayout({
                            ...fresh,
                            widgets: { ...fresh.widgets, [w.k]: { ...prevW, visible: !on } },
                          });
                          setTick(t => t + 1);
                        }}
                        className={`px-2 py-1.5 rounded border text-left flex items-center justify-between cursor-pointer ${on ? 'border-(--a)/60 bg-(--a)/10 text-white' : 'border-zinc-800 bg-[#08080c] text-zinc-500'}`}
                      >
                        <span className="text-[11px]">{w.label}</span>
                        <span className="text-[10px] font-medium">{on ? 'Вкл' : 'Выкл'}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[11px] text-zinc-400">Стиль быстрых плиток</div>
                <div className="grid grid-cols-5 gap-1">
                  {([
                    { id: 'card', l: 'Карточки' },
                    { id: 'icon', l: 'Иконки' },
                    { id: 'pill', l: 'Капсулы' },
                    { id: 'cyber', l: 'Кибер' },
                    { id: 'list', l: 'Список' },
                  ] as const).map(st => {
                    const curS = readNtpLayout().tileStyle || 'card';
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => {
                          const fresh = readNtpLayout();
                          writeNtpLayout({ ...fresh, tileStyle: st.id });
                          setTick(t => t + 1);
                        }}
                        className={`py-1.5 px-1 rounded border text-[11px] cursor-pointer ${curS === st.id ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}
                      >
                        {st.l}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-zinc-800/80 space-y-1.5">
                <div className="text-[11px] text-zinc-400">Шрифт интерфейса</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[{ id: '', n: 'Системный UI' }, { id: 'font-geo', n: 'Geometric' }, { id: 'font-tech', n: 'Tech Mono' }, { id: 'font-code', n: 'JetBrains Code' }, { id: 'font-serif', n: 'Editorial Serif' }, { id: 'font-round', n: 'Soft Round' }].map(f => (
                    <button key={f.id} type="button" onClick={() => { setFont(f.id); localStorage.setItem('enzli.font', f.id); document.body.classList.remove('font-tech', 'font-geo', 'font-serif', 'font-code', 'font-round'); if (f.id) document.body.classList.add(f.id); window.dispatchEvent(new Event('enzli-ui-change')); }} className={`h-7 px-2 rounded border text-[11px] cursor-pointer ${font === f.id ? 'border-(--a) bg-(--a)/15 text-white' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>{f.n}</button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Правая колонка */}
      <div className="space-y-3 lg:sticky lg:top-0">
        <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white">Предпросмотр активного скина</span>
            <span className="text-[10px] text-(--a) font-medium truncate max-w-[120px]">{(liveDraft?.name || getAllThemes().find(x => x.id === themeId)?.name || 'Obsidian Void')}</span>
          </div>
          {(() => {
            const pLay = localStorage.getItem('enzli.header_layout') || 'classic';
            const pNtp = localStorage.getItem('enzli.ntp_preset') || 'center';
            const showClk = localStorage.getItem('enzli.ntp_clock') !== '0';
            const showTiles = localStorage.getItem('enzli.ntp_tiles') !== '0';
            return (
              <div
                style={{ backgroundImage: previewArt ? `url("${previewArt}")` : undefined, backgroundSize: 'cover', backgroundPosition: 'center' }}
                className={`${font} rounded-lg border border-zinc-800 overflow-hidden bg-[#09090d]`}
              >
                {pLay === 'two_row' ? (
                  <div className="bg-[#0b0b10]/95 border-b border-zinc-800">
                    <div className="h-5 px-2 flex items-center gap-1.5 border-b border-zinc-800/70">
                      <span className="w-1.5 h-1.5 rounded-full bg-red-500/70" />
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500/70" />
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500/70" />
                      <div className="ml-1 px-2 py-0.2 rounded bg-[#14141c] text-[9px] text-zinc-200 border border-(--a)/50">Chrome Tab</div>
                    </div>
                    <div className="h-5 px-2 flex items-center">
                      <div className="w-full h-3.5 px-2 rounded-full bg-[#14141c] border border-zinc-800 text-[8.5px] text-zinc-400 flex items-center">enzli://newtab</div>
                    </div>
                  </div>
                ) : pLay === 'sidebar' ? (
                  <div className="h-6 px-2 bg-[#0b0b10] flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500/70" />
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500/70" />
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500/70" />
                    <div className="ml-1 flex-1 h-4 px-2 rounded-full bg-[#14141c] border border-zinc-800 text-[8.5px] text-zinc-300 flex items-center justify-between">
                      <span>enzli://newtab</span>
                      <span className="text-(--a) font-semibold">SIDEBAR</span>
                    </div>
                  </div>
                ) : (
                  <div className="h-6 px-2 bg-[#0b0b10]/95 border-b border-zinc-800 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500/70" />
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500/70" />
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500/70" />
                    <div className="ml-1 px-1.5 py-0.5 rounded bg-[#14141c] text-[9px] text-zinc-200 border border-(--a)/50">Enzli Tab</div>
                    <div className="ml-auto px-2 py-0.5 rounded bg-[#14141c] border border-zinc-800 text-[8.5px] text-zinc-400">enzli://newtab</div>
                  </div>
                )}

                <div className="flex min-h-[88px]">
                  {pLay === 'sidebar' && (
                    <div className="w-7 bg-[#0b0b10] flex flex-col items-center py-1.5 gap-1 shrink-0">
                      <span className="w-4 h-4 rounded bg-(--a)/25 border border-(--a)/60" />
                      <span className="w-4 h-4 rounded bg-zinc-800/80" />
                      <span className="w-4 h-4 rounded bg-zinc-800/50" />
                    </div>
                  )}
                  <div className={`flex-1 p-2.5 space-y-1.5 bg-black/25 backdrop-blur-[2px] ${pLay === 'sidebar' ? 'border-t border-l border-zinc-800/80 rounded-tl-lg' : ''}`}>
                    {showClk && (
                      <div className={`text-[12px] font-bold text-white tracking-tight ${pNtp === 'center' ? 'text-center' : 'text-left'}`}>19:15</div>
                    )}
                    <div className="h-5 px-2 rounded bg-[#14141c]/90 border border-zinc-800 flex items-center justify-between text-[9px] text-zinc-300">
                      <span>{pNtp === 'dashboard' ? 'Дашборд' : pNtp === 'focus' ? 'Фокус на обои' : 'Центр'}</span>
                      <span className="text-(--a) font-medium">● LIVE</span>
                    </div>
                    {showTiles && (
                      <div className="grid grid-cols-2 gap-1.5">
                        <div className="p-1.5 rounded bg-[#0c0c12]/90 border border-zinc-800 text-[9px] text-zinc-200">Карточка · Aa</div>
                        <div className="p-1.5 rounded bg-(--a)/20 border border-(--a)/60 text-[9px] text-white font-medium">Акцент</div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}
          <div className="flex items-center gap-1.5">
          {hasUnsaved && (
            <button
              type="button"
              onClick={() => {
                delete (window as any).__enzliLiveTheme;
                const cur = getAllThemes().find(x => x.id === themeId) || BUILTIN_THEMES[0];
                applyTheme(cur, true);
                setFont(cur.font || '');
                setAccent(cur.accent);
                setBg(cur.bgPreset || 'obsidian');
                setDraftDirty(false);
                setLiveDraft(null);
                setStudioOpen(false);
                markSaved();
                setMsg('Изменения отменены');
              }}
              className="h-8 px-2.5 rounded-lg border border-zinc-700 hover:border-zinc-500 text-xs text-zinc-300 cursor-pointer shrink-0"
              title="Отменить несохранённые изменения"
            >
              Отмена
            </button>
          )}
          <button
            type="button"
            disabled={!hasUnsaved}
            onClick={() => {
              if (liveDraft && studioOpen) {
                const curId = liveDraft.id || localStorage.getItem('enzli.theme_id') || themeId;
                const isCust = curId.startsWith('custom-');
                const updated: EnzliTheme = {
                  ...liveDraft,
                  id: curId,
                  builtin: !isCust,
                  name: liveDraft.name.trim() || liveDraft.name,
                  bgPreset: liveDraft.bgPreset || 'obsidian',
                  appearanceSnapshot: captureAppearanceSnapshot(),
                };
                if (isCust) {
                  const nextList = customThemes.map((x: EnzliTheme) => (x.id === curId ? updated : x));
                  localStorage.setItem('enzli.custom_themes', JSON.stringify(nextList));
                  setCustomThemes(nextList);
                } else {
                  const ov = JSON.parse(localStorage.getItem('enzli.builtin_overrides') || '{}');
                  const orig = BUILTIN_THEMES.find(x => x.id === curId);
                  const sameAsBuiltin = orig &&
                    orig.name === updated.name &&
                    orig.accent === updated.accent &&
                    (orig.accent2 || orig.accent) === (updated.accent2 || updated.accent) &&
                    (orig.bgAccent || '') === (updated.bgAccent || '') &&
                    orig.bgMain === updated.bgMain &&
                    orig.bgHeader === updated.bgHeader &&
                    orig.bgCard === updated.bgCard &&
                    orig.text === updated.text &&
                    orig.radius === updated.radius &&
                    Boolean(orig.glass) === Boolean(updated.glass) &&
                    (orig.font || '') === (updated.font || '') &&
                    (orig.bgPreset || 'obsidian') === (updated.bgPreset || 'obsidian') &&
                    !(updated.customBgFile);
                  if (sameAsBuiltin) {
                    delete ov[curId];
                  } else {
                    ov[curId] = updated;
                  }
                  localStorage.setItem('enzli.builtin_overrides', JSON.stringify(ov));
                  setOvRefresh(n => n + 1);
                }
                applyTheme(updated, true);
              } else {
                saveSnapshotToActiveTheme();
              }
              markSaved();
              setDraftDirty(false);
              setLiveDraft(null);
              delete (window as any).__enzliLiveTheme;
              setStudioOpen(false);
              setMsg('Все настройки внешнего вида сохранены в активную тему');
            }}
            className={`w-full h-8 px-3 rounded-lg text-xs font-medium transition flex items-center justify-center gap-2 ${
              hasUnsaved
                ? 'bg-(--a) text-black shadow-[0_0_16px_var(--a)] cursor-pointer hover:opacity-95'
                : 'bg-[#08080c] border border-zinc-800/80 text-zinc-500 cursor-default'
            }`}
          >
            <span>{hasUnsaved ? '● Сохранить в тему' : '✓ Тема сохранена'}</span>
          </button>
          </div>
        </div>

        <HeaderBarCard syncCfg={syncCfg} setMsg={setMsg} />

        <UiZoomCard />

        <button
          type="button"
          onClick={() => {
            delete (window as any).__enzliLiveTheme;
            localStorage.removeItem('enzli.builtin_overrides');
            const def = BUILTIN_THEMES[0];
            setThemeId(def.id);
            setAccent(def.accent);
            setFont(def.font);
            setBg(def.bgPreset);
            applyTheme(def, true);
            invoke('set_ui_zoom', { zoom: 1 }).catch(() => {});
            syncCfg({ compact: false, top_height: 50 });
            markSaved();
            setDraftDirty(false);
            setLiveDraft(null);
            setStudioOpen(false);
            setOvRefresh(n => n + 1);
            setMsg('Внешний вид сброшен по умолчанию');
          }}
          className="w-full h-8 px-3 rounded-lg border border-zinc-800 hover:border-red-500/40 bg-[#0c0c12] text-[11px] text-zinc-400 hover:text-red-300 cursor-pointer transition"
        >
          Сбросить внешний вид по умолчанию
        </button>
      </div>
    </div>
  );
}
