import { ClockWidget, NotesWidget, RecentWidget, RingGauge } from './NtpWidgets';
import { ENGINES } from './shared';
import React, { useEffect, useRef, useState } from 'react';
import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import {
  Activity, ChevronDown, Cpu, GripHorizontal, HardDrive, Layers,
  Plus, PowerOff, Search, Sliders, X
} from 'lucide-react';
import { ThemeCanvas } from './ThemeCanvas';
import { getEffectiveDimming, loadWallpaperCfg } from './wallpaperCfg';
import {
  CustomLayoutBar, DEFAULT_LAYOUT, PageLayoutState, WidgetKey, readNtpLayout, writeNtpLayout
} from './CustomLayoutBar';
import { Favicon, Tab, hostOf, loadJson } from './shared';

const DEFAULT_TILES = [
  { name: 'Google', url: 'https://google.com' },
  { name: 'YouTube', url: 'https://youtube.com' },
  { name: 'GitHub', url: 'https://github.com' },
  { name: 'Reddit', url: 'https://reddit.com' },
  { name: 'DuckDuckGo', url: 'https://duckduckgo.com' },
  { name: 'ChatGPT', url: 'https://chatgpt.com' },
];

function loadLayout(): PageLayoutState {
  try {
    const raw = JSON.parse(localStorage.getItem('enzli.ntp_layout') || 'null');
    if (raw && raw.widgets) return { ...DEFAULT_LAYOUT, ...raw, widgets: { ...DEFAULT_LAYOUT.widgets, ...raw.widgets } };
  } catch {}
  return DEFAULT_LAYOUT;
}

export default function NewTabPage({
  onOpen, tabs = [], onSelectTab
}: {
  onOpen: (u: string) => void;
  tabs?: Tab[];
  onSelectTab?: (id: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [hints, setHints] = useState<string[]>([]);
  const [sFocus, setSFocus] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [stats, setStats] = useState({
    cpu: 0, ramUsed: 0, ramTotal: 0, ramPct: 0,
    tabs: 0, wvMb: 0, labels: [] as string[]
  });
  const [procOpen, setProcOpen] = useState(false);
  const [bg, setBg] = useState(() => localStorage.getItem('enzli.bg') || 'obsidian');
  const [bgFile, setBgFile] = useState(() => localStorage.getItem('enzli.bg_file') || '');
  const [wpCfg, setWpCfg] = useState(loadWallpaperCfg);
  const [accentCol, setAccentCol] = useState(() => localStorage.getItem('enzli.accent') || '#7c3aed');
  const [bgAccentCol, setBgAccentCol] = useState(() => localStorage.getItem('enzli.bg_accent') || '');
  const [par, setPar] = useState({ x: 0, y: 0 });
  const vidRef = useRef<HTMLVideoElement | null>(null);
  const [tiles, setTiles] = useState<{ name: string; url: string }[]>(() => {
    try { return JSON.parse(localStorage.getItem('enzli.tiles') || '') || DEFAULT_TILES; }
    catch { return DEFAULT_TILES; }
  });
  const [adding, setAdding] = useState(false);
  const [tName, setTName] = useState('');
  const [tUrl, setTUrl] = useState('');

  const [editMode, setEditMode] = useState(() => { const v = localStorage.getItem('enzli.open_edit') === '1'; if (v) localStorage.removeItem('enzli.open_edit'); return v; });
  const [selWidget, setSelWidget] = useState<WidgetKey>('clock');
  const [layout, setLayout] = useState<PageLayoutState>(readNtpLayout);
  const [snapX, setSnapX] = useState(false);
  const [dragTileIdx, setDragTileIdx] = useState<number | null>(null);
  const [vp, setVp] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const dragRef = useRef<{ k: WidgetKey; startX: number; startY: number; origX: number; origY: number } | null>(null);

  useEffect(() => {
    const syncNtp = () => setLayout(readNtpLayout());
    window.addEventListener('enzli-ui-change', syncNtp);
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => { window.removeEventListener('enzli-ui-change', syncNtp); window.removeEventListener('resize', onResize); };
  }, []);

  const toRelative = (st: PageLayoutState): PageLayoutState => {
    const W = Math.max(320, window.innerWidth);
    const H = Math.max(320, window.innerHeight);
    const wMap = { ...st.widgets };
    (Object.keys(wMap) as WidgetKey[]).forEach(k => {
      const item: any = wMap[k];
      if (typeof item.rx !== 'number') {
        wMap[k] = { ...item, rx: item.x / W, ry: item.y / H } as any;
      }
    });
    return { ...st, widgets: wMap };
  };

  const saveLayout = (next: PageLayoutState) => {
    const saved = writeNtpLayout(next);
    setLayout(saved);
    return;
  };
  const _legacySaveLayout = (next: PageLayoutState) => {
    const W = Math.max(320, window.innerWidth);
    const H = Math.max(320, window.innerHeight);
    const wMap = { ...next.widgets };
    (Object.keys(wMap) as WidgetKey[]).forEach(k => {
      const item = wMap[k];
      wMap[k] = { ...item, rx: item.x / W, ry: item.y / H } as any;
    });
    const relState = { ...next, widgets: wMap };
    setLayout(relState);
    localStorage.setItem('enzli.ntp_layout', JSON.stringify(relState));
  };

  const wRefs = useRef<Partial<Record<WidgetKey, HTMLDivElement | null>>>({});

  const getAllPositions = (): Record<WidgetKey, { px: number; py: number }> => {
    const keys: WidgetKey[] = ['clock', 'search', 'stats', 'tiles', 'notes', 'recent'];
    const baseEst: Record<WidgetKey, { w: number; h: number; baseY: number }> = {
      clock: { w: 230, h: 96, baseY: 96 },
      search: { w: Math.min(576, vp.w - 32), h: 48, baseY: 210 },
      stats: { w: Math.min(576, vp.w - 32), h: 76, baseY: 282 },
      tiles: { w: Math.min(576, vp.w - 32), h: 176, baseY: 386 },
      notes: { w: 256, h: 112, baseY: 580 },
      recent: { w: 256, h: 148, baseY: 580 },
    };

    const res = {} as Record<WidgetKey, { px: number; py: number }>;
    const rects: { k: WidgetKey; w: number; h: number; cx: number; top: number }[] = [];

    for (const k of keys) {
      const item: any = layout.widgets[k] || { x: 0, y: 0, scale: 1, visible: true };
      const rx = typeof item.rx === 'number' ? item.rx : item.x / 1920;
      const ry = typeof item.ry === 'number' ? item.ry : item.y / 1080;
      const el = wRefs.current[k];
      const rw = (el ? el.offsetWidth : baseEst[k].w) * (item.scale || 1);
      const rh = (el ? el.offsetHeight : baseEst[k].h) * (item.scale || 1);
      const baseTop = el ? el.offsetTop : baseEst[k].baseY;

      const maxX = Math.max(0, vp.w * 0.5 - rw * 0.5 - 12);
      const maxY = Math.max(0, vp.h * 0.44);
      const px = Math.max(-maxX, Math.min(maxX, Math.round(rx * vp.w)));
      const py = Math.max(-maxY, Math.min(maxY, Math.round(ry * vp.h)));
      res[k] = { px, py };

      if (item.visible && !dragRef.current) {
        rects.push({ k, w: rw, h: rh, cx: vp.w * 0.5 + px, top: baseTop + py });
      }
    }

    // При сжатии окна раздвигаем пересекающиеся виджеты по вертикали, чтобы они не заезжали друг на друга
    if (!dragRef.current && rects.length > 1) {
      rects.sort((a, b) => a.top - b.top);
      const gap = 12;
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 0; i < rects.length; i++) {
          for (let j = i + 1; j < rects.length; j++) {
            const a = rects[i];
            const b = rects[j];
            const overlapX = Math.abs(a.cx - b.cx) < (a.w + b.w) * 0.5 + gap;
            const overlapY = b.top < a.top + a.h + gap && b.top + b.h + gap > a.top;
            if (overlapX && overlapY) {
              const pushDown = (a.top + a.h + gap) - b.top;
              b.top += pushDown;
              res[b.k].py += Math.round(pushDown);
            }
          }
        }
      }
    }
    return res;
  };

  const computedPos = getAllPositions();
  const getScaledPos = (k: WidgetKey) => computedPos[k] || { px: 0, py: 0 };

  const startDragWidget = (k: WidgetKey, e: React.PointerEvent) => {
    if (!editMode) return;
    if ((e.target as HTMLElement).closest('button,input,textarea')) return;
    e.stopPropagation();
    setSelWidget(k);
    const { px, py } = getScaledPos(k);
    dragRef.current = { k, startX: e.clientX, startY: e.clientY, origX: px, origY: py };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const moveDragWidget = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    let nx = d.origX + (e.clientX - d.startX);
    const ny = d.origY + (e.clientY - d.startY);
    if (Math.abs(nx) < 14) { nx = 0; setSnapX(true); } else { setSnapX(false); }
    const W = Math.max(320, vp.w);
    const H = Math.max(320, vp.h);
    setLayout(prev => ({
      ...prev,
      widgets: {
        ...prev.widgets,
        [d.k]: { ...prev.widgets[d.k], x: Math.round(nx), y: Math.round(ny), rx: nx / W, ry: ny / H } as any
      }
    }));
  };

  const endDragWidget = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setSnapX(false);
    localStorage.setItem('enzli.ntp_layout', JSON.stringify(toRelative(layout)));
  };
  const pollStats = () => invoke<{
    cpu_percent: number; ram_used_gb: number; ram_total_gb: number;
    ram_percent: number; tabs_count: number; webview_ram_mb: number; active_labels: string[];
  }>('get_system_stats')
    .then(s => setStats({
      cpu: Math.round(s.cpu_percent), ramUsed: s.ram_used_gb, ramTotal: s.ram_total_gb,
      ramPct: Math.round(s.ram_percent), tabs: s.tabs_count, wvMb: s.webview_ram_mb, labels: s.active_labels || []
    })).catch(() => {});

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    pollStats();
    const s = setInterval(pollStats, 2000);
    const onUi = () => { if (localStorage.getItem('enzli.open_edit') === '1') { localStorage.removeItem('enzli.open_edit'); setEditMode(true); }
      setBg(localStorage.getItem('enzli.bg') || 'obsidian');
      setBgFile(localStorage.getItem('enzli.bg_file') || '');
      setWpCfg(loadWallpaperCfg());
      setAccentCol(localStorage.getItem('enzli.accent') || '#7c3aed');
      setBgAccentCol(localStorage.getItem('enzli.bg_accent') || '');
      setLayout(loadLayout());
    };
    window.addEventListener('enzli-ui-change', onUi);
    return () => { clearInterval(t); clearInterval(s); window.removeEventListener('enzli-ui-change', onUi); };
  }, []);

  const quickAddTile = (name: string, rawUrl: string) => {
    const url = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`;
    if (!url || tiles.some(x => x.url.replace(/\/$/, '') === url.replace(/\/$/, ''))) return;
    const host = hostOf(url) || url;
    const cleanName = (name || '').trim() || (host.split('.')[0]?.replace(/^./, c => c.toUpperCase()) || host);
    const next = [...tiles, { name: cleanName, url }];
    setTiles(next);
    localStorage.setItem('enzli.tiles', JSON.stringify(next));
    setTName(''); setTUrl(''); setAdding(false);
  };

  const getTileSuggestions = () => {
    const existingHosts = new Set(tiles.map(t => hostOf(t.url).toLowerCase()));
    const hist = loadJson<{ title?: string; url: string; ts?: number; count?: number }[]>('enzli.history', []);

    // 1. Recent tabs
    const recentMap = new Map<string, { name: string; url: string; host: string }>();
    for (const tb of tabs) {
      if (!tb.url || tb.url.startsWith('enzli://')) continue;
      const h = hostOf(tb.url).toLowerCase();
      if (!h || existingHosts.has(h) || recentMap.has(h)) continue;
      recentMap.set(h, { name: (tb.title || h).slice(0, 28), url: tb.url, host: h });
    }
    for (const item of hist) {
      if (!item.url || item.url.startsWith('enzli://')) continue;
      const h = hostOf(item.url).toLowerCase();
      if (!h || existingHosts.has(h) || recentMap.has(h)) continue;
      recentMap.set(h, { name: (item.title || h).slice(0, 28), url: item.url, host: h });
      if (recentMap.size >= 6) break;
    }

    // 2. Frequent sites
    const freqMap = new Map<string, { name: string; url: string; host: string; score: number }>();
    hist.forEach((item, idx) => {
      if (!item.url || item.url.startsWith('enzli://')) return;
      const h = hostOf(item.url).toLowerCase();
      if (!h || existingHosts.has(h)) return;
      const weight = (item.count || 1) + Math.max(0, 10 - Math.floor(idx / 5));
      const cur = freqMap.get(h);
      if (cur) {
        cur.score += weight;
      } else {
        const cleanH = h.replace(/^(www|en|ru|m)\./, '');
        const pretty = cleanH.split('.')[0]?.replace(/^./, c => c.toUpperCase()) || cleanH;
        freqMap.set(h, { name: pretty, url: `https://${h}`, host: h, score: weight });
      }
    });

    const frequent = Array.from(freqMap.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);

    return { recent: Array.from(recentMap.values()).slice(0, 6), frequent };
  };

  const addTile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tUrl.trim()) return;
    const raw = tUrl.trim();
    const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    const host = url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
    const next = [...tiles, { name: tName.trim() || host, url }];
    setTiles(next); localStorage.setItem('enzli.tiles', JSON.stringify(next));
    setTName(''); setTUrl(''); setAdding(false);
  };

  useEffect(() => {
    const v = vidRef.current;
    if (v) v.playbackRate = wpCfg.speed || 1;
    const onVis = () => {
      const el = vidRef.current;
      if (!el || !wpCfg.autoPause) return;
      if (document.hidden) el.pause();
      else el.play().catch(() => {});
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [wpCfg.speed, wpCfg.autoPause, bgFile, bg]);

  useEffect(() => {
    if (!wpCfg.parallax) { setPar({ x: 0, y: 0 }); return; }
    const onMove = (e: MouseEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * -18;
      const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * -18;
      setPar({ x: nx, y: ny });
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, [wpCfg.parallax]);

  const activeTabs = stats.labels.map(lbl => tabs.find(t => t.id === lbl)).filter((t): t is Tab => Boolean(t));
  const ext = bgFile.split('.').pop()?.toLowerCase() || '';
  const isVideo = bg === 'custom' && ['mp4', 'webm', 'mov'].includes(ext);
  const isCustom = bg === 'custom';
  const mediaSrc = isCustom && bgFile ? convertFileSrc(bgFile) : '';
  const timeStr = now.toLocaleTimeString('ru-RU', layout.clockStyle === 'seconds' ? { hour: '2-digit', minute: '2-digit', second: '2-digit' } : { hour: '2-digit', minute: '2-digit' });
  const dateStr = now.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase();
  const cardBgStyle = { backgroundColor: `rgba(12, 12, 18, ${layout.cardAlpha / 100})`, backdropFilter: `blur(${layout.cardBlur ?? 12}px)` };

  const wrapProps = (k: WidgetKey, extraCls = '') => {
    const w = layout.widgets[k];
    const isSel = editMode && selWidget === k;
    return {
      ref: (el: HTMLDivElement | null) => { wRefs.current[k] = el; },
      onPointerDown: (e: React.PointerEvent) => startDragWidget(k, e),
      onPointerMove: moveDragWidget,
      onPointerUp: endDragWidget,
      style: {
        transform: `translate(${getScaledPos(k).px}px, ${getScaledPos(k).py}px) scale(${w.scale})`,
        opacity: w.visible ? 1 : 0.28,
      },
      className: `relative transition-shadow ${extraCls} ${
        editMode ? `cursor-grab active:cursor-grabbing rounded-2xl ring-2 ${isSel ? 'ring-(--a) shadow-[0_0_25px_rgba(124,58,237,0.35)]' : 'ring-white/15 hover:ring-white/35'}` : ''
      }`,
    };
  };
  return (
    <main className="relative w-full h-full overflow-x-hidden overflow-y-auto bg-[#07070a] text-zinc-100 flex flex-col items-center px-6 pt-12 pb-10">
      <div
        style={{
          transform: wpCfg.parallax ? `translate3d(${par.x}px, ${par.y}px, 0) scale(1.04)` : undefined,
          filter: wpCfg.blur > 0 ? `blur(${wpCfg.blur}px)` : undefined,
        }}
        className="pointer-events-none absolute inset-0 transition-transform duration-200 ease-out"
      >
        {isCustom && mediaSrc && (
          isVideo
            ? <video ref={vidRef} src={mediaSrc} autoPlay loop muted playsInline className={`w-full h-full ${wpCfg.fit === 'contain' ? 'object-contain' : wpCfg.fit === 'fill' ? 'object-fill' : 'object-cover'}`} />
            : <img src={mediaSrc} alt="" className={`w-full h-full ${wpCfg.fit === 'contain' ? 'object-contain' : wpCfg.fit === 'fill' ? 'object-fill' : 'object-cover'}`} />
        )}
        {!isCustom && <ThemeCanvas preset={bg} accent={bgAccentCol || accentCol} speed={wpCfg.speed} />}
      </div>
      <div style={{ backgroundColor: `rgba(9, 9, 13, ${getEffectiveDimming(wpCfg) / 100})` }} className="pointer-events-none absolute inset-0 z-0" />
      {snapX && editMode && <div className="pointer-events-none fixed inset-y-0 left-1/2 w-px bg-(--a)/80 z-40" />}

      {(layout.widgets.clock.visible || editMode) && (
        <div {...wrapProps('clock', 'z-10 text-center mb-6 select-none px-5 py-2')}>
          {editMode && <GripHorizontal className="w-4 h-4 text-(--a) mx-auto mb-0.5" />}
          <ClockWidget now={now} style={layout.clockStyle} />
        </div>
      )}

      {(layout.widgets.search.visible || editMode) && (
        <div {...wrapProps('search', 'z-30 w-full max-w-xl mb-6')}>
          <form onSubmit={e => { e.preventDefault(); if (!editMode && search.trim()) { setHints([]); onOpen(search); } }}>
            <div style={layout.searchStyle === 'underline' ? { backgroundColor: 'transparent' } : cardBgStyle} className={`flex items-center h-11 px-4 transition-all gap-3 ${layout.searchStyle === 'pill' ? 'rounded-full border border-zinc-800/90 shadow-lg' : layout.searchStyle === 'sharp' ? 'rounded-none border border-(--a)/45 shadow-lg' : layout.searchStyle === 'underline' ? 'rounded-none border-b-2 border-(--a)/80' : 'rounded-xl border border-zinc-800/90 shadow-lg'} focus-within:border-(--a)`}>
              <Search className="w-4 h-4 text-(--a)" />
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/5 text-zinc-400 shrink-0">{(ENGINES.find(x => x.id === (localStorage.getItem('enzli.engine') || 'ddg'))?.name) || 'Поиск'}</span>
              <input
                disabled={editMode}
                value={search}
                onFocus={() => setSFocus(true)}
                onBlur={() => setTimeout(() => setSFocus(false), 160)}
                onChange={e => {
                  const v = e.target.value; setSearch(v);
                  if (localStorage.getItem('enzli.suggest') === '0' || v.trim().length < 2) { setHints([]); return; }
                  invoke<string[]>('fetch_suggestions', { q: v }).then(setHints).catch(() => setHints([]));
                }}
                placeholder="Поиск или адрес сайта"
                className="flex-1 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 outline-none"
              />
            </div>
          </form>
          {!editMode && sFocus && hints.length > 0 && (
            <div className="absolute left-0 right-0 top-[calc(100%+6px)] rounded-xl bg-[#0d0d13] border border-zinc-800 shadow-2xl overflow-hidden z-50 py-1">
              {hints.map(h => (
                <button key={h} type="button" onMouseDown={e => { e.preventDefault(); setSearch(h); setHints([]); onOpen(h); }}
                  className="w-full flex items-center gap-2.5 px-4 py-2 text-xs text-left text-zinc-300 hover:bg-zinc-800/80 hover:text-white cursor-pointer">
                  <Search className="w-3.5 h-3.5 text-zinc-500 shrink-0" /><span className="truncate">{h}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {(layout.widgets.stats.visible || editMode) && (
        <div {...wrapProps('stats', 'z-20 grid grid-cols-3 gap-3 w-full max-w-xl mb-7')}>
          <div style={cardBgStyle} className="p-3 rounded-xl backdrop-blur-md border border-zinc-800/80">
            {layout.statsRings ? <RingGauge pct={stats.cpu} label="Процессор" sub="Нагрузка CPU" /> : (<>
              <div className="flex items-center justify-between text-xs mb-2"><span className="flex items-center gap-1.5 text-zinc-400"><Cpu className="w-3.5 h-3.5 text-(--a)" />Процессор</span><span className="font-semibold text-white tabular-nums">{stats.cpu}%</span></div>
              <div className="h-1.5 rounded-full bg-zinc-800/90 overflow-hidden"><div className="h-full bg-(--a) transition-all duration-700" style={{ width: `${Math.min(100, stats.cpu)}%` }} /></div>
            </>)}
          </div>
          <div style={cardBgStyle} className="p-3 rounded-xl backdrop-blur-md border border-zinc-800/80">
            {layout.statsRings ? <RingGauge pct={stats.ramPct} label="Память ОЗУ" sub={`${stats.ramUsed}/${stats.ramTotal} ГБ`} /> : (<>
              <div className="flex items-center justify-between text-xs mb-2"><span className="flex items-center gap-1.5 text-zinc-400"><HardDrive className="w-3.5 h-3.5 text-(--a)" />Память</span><span className="font-semibold text-white tabular-nums">{stats.ramUsed} / {stats.ramTotal} ГБ</span></div>
              <div className="h-1.5 rounded-full bg-zinc-800/90 overflow-hidden"><div className="h-full bg-(--a) transition-all duration-700" style={{ width: `${Math.min(100, stats.ramPct)}%` }} /></div>
            </>)}
          </div>
          <div className="relative">
            <button type="button" onClick={() => !editMode && setProcOpen(v => !v)} style={cardBgStyle}
              className="w-full h-full p-3 rounded-xl backdrop-blur-md border border-zinc-800/80 hover:border-zinc-700 text-left flex flex-col justify-between cursor-pointer">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-zinc-400"><Layers className="w-3.5 h-3.5 text-(--a)" />Активные сайты</span>
                <span className="flex items-center gap-1 font-semibold text-white tabular-nums">{stats.tabs}<ChevronDown className="w-3 h-3 text-zinc-500" /></span>
              </div>
              <div className="text-[10px] text-zinc-500 mt-1 flex items-center gap-1 truncate">
                <Activity className="w-3 h-3 text-(--a) shrink-0" /><span>{stats.wvMb > 0 ? `${stats.wvMb} МБ в ОЗУ` : 'Сайты выгружены'}</span>
              </div>
            </button>
            {!editMode && procOpen && (
              <div className="absolute right-0 top-[calc(100%+8px)] w-72 rounded-xl bg-[#0c0c11] border border-zinc-800 shadow-2xl overflow-hidden z-50">
                <div className="px-3 py-2.5 border-b border-zinc-800/80 flex items-center justify-between">
                  <span className="text-[11px] font-medium text-zinc-300">Процессы WebView2 ({stats.wvMb} МБ)</span>
                  {activeTabs.length > 0 && <button type="button" onClick={() => invoke('suspend_all_webviews').then(() => { pollStats(); setProcOpen(false); })} className="text-[10px] px-2 py-0.5 rounded bg-zinc-800 hover:bg-red-500/20 text-zinc-300 cursor-pointer">Выгрузить все</button>}
                </div>
                <div className="max-h-48 overflow-y-auto divide-y divide-zinc-800/60">
                  {activeTabs.length === 0 ? <div className="px-3 py-5 text-center text-[11px] text-zinc-500">Активных сайтов в памяти нет</div> : activeTabs.map(t => (
                    <div key={t.id} className="flex items-center justify-between gap-2 px-3 py-2 hover:bg-zinc-900/60">
                      <button type="button" onClick={() => { setProcOpen(false); onSelectTab?.(t.id); }} className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer">
                        <Favicon url={t.url} className="w-3.5 h-3.5 shrink-0" />
                        <div className="min-w-0"><div className="text-xs text-zinc-200 truncate">{t.title || hostOf(t.url)}</div><div className="text-[10px] text-zinc-500 truncate">{hostOf(t.url)}</div></div>
                      </button>
                      <button type="button" onClick={() => invoke('suspend_tab_webview', { label: t.id.startsWith('tab-') ? t.id : `tab-${t.id}` }).then(pollStats)} className="p-1 rounded text-zinc-500 hover:text-amber-300 cursor-pointer"><PowerOff className="w-3.5 h-3.5" /></button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {(layout.widgets.tiles.visible || editMode) && (
        <div {...wrapProps('tiles', 'z-10 w-full max-w-xl')}>
          <div style={{ gridTemplateColumns: `repeat(${layout.tileStyle === 'list' ? 2 : layout.tileCols}, minmax(0, 1fr))` }} className="grid gap-3">
            {tiles.map((t, i) => (
              <div
                key={`${t.url}-${i}`}
                draggable={editMode}
                onDragStart={() => setDragTileIdx(i)}
                onDragOver={e => { if (editMode) e.preventDefault(); }}
                onDrop={() => {
                  if (dragTileIdx === null || dragTileIdx === i) return;
                  const next = [...tiles];
                  const [moved] = next.splice(dragTileIdx, 1);
                  next.splice(i, 0, moved);
                  setTiles(next); localStorage.setItem('enzli.tiles', JSON.stringify(next));
                  setDragTileIdx(null);
                }}
                onClick={() => !editMode && onOpen(t.url)}
                style={cardBgStyle}
                className={`group relative border hover:border-(--a)/70 hover:-translate-y-0.5 flex items-center cursor-pointer transition-all ${
                  layout.tileStyle === 'pill' ? 'h-11 px-3.5 rounded-full justify-start gap-2.5 border-zinc-800/80'
                  : layout.tileStyle === 'icon' ? 'h-16 rounded-2xl justify-center flex-col border-zinc-800/80'
                  : layout.tileStyle === 'cyber' ? 'h-20 rounded-none justify-center flex-col gap-1.5 border-(--a)/45 shadow-[inset_0_0_12px_rgba(124,58,237,0.14)]'
                  : layout.tileStyle === 'list' ? 'h-14 px-3.5 rounded-xl justify-start gap-3 border-zinc-800/80'
                  : 'h-20 rounded-xl justify-center flex-col gap-2 border-zinc-800/80'
                }`}
              >
                <button type="button" onClick={e => { e.stopPropagation(); const n = tiles.filter((_, idx) => idx !== i); setTiles(n); localStorage.setItem('enzli.tiles', JSON.stringify(n)); }}
                  className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-red-400 transition-opacity"><X className="w-3 h-3" /></button>
                <Favicon url={t.url} className="w-5 h-5 shrink-0" />
                {layout.tileStyle === 'list' ? (
                  <div className="min-w-0 text-left">
                    <div className="text-xs font-medium text-zinc-200 truncate">{t.name}</div>
                    <div className="text-[10px] text-zinc-500 truncate">{hostOf(t.url)}</div>
                  </div>
                ) : layout.tileStyle !== 'icon' ? (
                  <>
                    <span className="text-xs text-zinc-300 group-hover:text-white truncate max-w-[90%]">{t.name}</span>
                    {layout.tileStyle === 'cyber' && <span className="text-[9px] text-(--a) truncate max-w-[85%]">{hostOf(t.url)}</span>}
                  </>
                ) : null}
              </div>
            ))}
            <button type="button" onClick={() => setAdding(true)} style={cardBgStyle}
              className="h-16 rounded-xl border border-dashed border-zinc-800 hover:border-(--a)/60 flex items-center justify-center text-zinc-500 hover:text-zinc-200 cursor-pointer"><Plus className="w-5 h-5" /></button>
          </div>
        </div>
      )}

      {(layout.widgets.notes?.visible || editMode) && (
        <div {...wrapProps('notes', 'z-20 mt-4')}>
          <NotesWidget cardStyle={cardBgStyle} disabled={editMode} />
        </div>
      )}

      {(layout.widgets.recent?.visible || editMode) && (
        <div {...wrapProps('recent', 'z-20 mt-4')}>
          <RecentWidget cardStyle={cardBgStyle} onOpen={onOpen} disabled={editMode} />
        </div>
      )}

      {adding && (() => {
        const { recent, frequent } = getTileSuggestions();
        return (
          <div style={cardBgStyle} className="relative z-20 mt-4 w-full max-w-xl p-3.5 rounded-xl border border-zinc-800/90 shadow-2xl space-y-3">
            <form onSubmit={addTile} className="flex gap-2">
              <input value={tName} onChange={e => setTName(e.target.value)} placeholder="Название" className="w-36 h-8 px-2.5 rounded-lg bg-[#08080c] border border-zinc-800 focus:border-(--a) text-xs text-zinc-100 outline-none" />
              <input value={tUrl} onChange={e => setTUrl(e.target.value)} placeholder="https://..." autoFocus className="flex-1 h-8 px-2.5 rounded-lg bg-[#08080c] border border-zinc-800 focus:border-(--a) text-xs text-zinc-100 outline-none" />
              <button type="submit" className="h-8 px-3 rounded-lg bg-(--a) text-black font-semibold text-xs cursor-pointer hover:opacity-90">Добавить</button>
              <button type="button" onClick={() => setAdding(false)} className="h-8 px-2.5 rounded-lg border border-zinc-700 hover:border-zinc-500 text-xs text-zinc-300 cursor-pointer">Отмена</button>
            </form>

            {recent.length > 0 && (
              <div className="space-y-1.5 pt-1 border-t border-zinc-800/70">
                <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">Последние вкладки</div>
                <div className="flex flex-wrap gap-1.5">
                  {recent.map(item => (
                    <button
                      key={`rec-${item.host}`}
                      type="button"
                      onClick={() => quickAddTile(item.name, item.url)}
                      title={item.url}
                      className="h-7 px-2.5 rounded-lg bg-[#09090e] hover:bg-(--a)/15 border border-zinc-800 hover:border-(--a)/50 flex items-center gap-1.5 text-[11px] text-zinc-200 cursor-pointer transition max-w-[175px]"
                    >
                      <Favicon url={item.url} className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{item.name}</span>
                      <Plus className="w-3 h-3 text-(--a) shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {frequent.length > 0 && (
              <div className="space-y-1.5 pt-1 border-t border-zinc-800/70">
                <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500">Часто посещаемые</div>
                <div className="flex flex-wrap gap-1.5">
                  {frequent.map(item => (
                    <button
                      key={`freq-${item.host}`}
                      type="button"
                      onClick={() => quickAddTile(item.name, item.url)}
                      title={item.host}
                      className="h-7 px-2.5 rounded-lg bg-[#09090e] hover:bg-(--a)/15 border border-zinc-800 hover:border-(--a)/50 flex items-center gap-1.5 text-[11px] text-zinc-200 cursor-pointer transition max-w-[175px]"
                    >
                      <Favicon url={item.url} className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{item.name}</span>
                      <Plus className="w-3 h-3 text-(--a) shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {editMode && (
        <CustomLayoutBar
          layout={layout} selected={selWidget} onSelect={setSelWidget}
          onUpdate={saveLayout} onReset={() => saveLayout(DEFAULT_LAYOUT)} onDone={() => setEditMode(false)} onOpenSettings={() => { localStorage.setItem('enzli.settings_sec', 'appearance'); onOpen('enzli://settings'); }}
        />
      )}
    </main>
  );
}