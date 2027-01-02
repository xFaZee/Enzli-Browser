import React, { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { Bot, FolderOpen, Ghost, Mail, Play, Radar, RefreshCw, ShieldCheck, Sparkles, Trash2, PowerOff } from 'lucide-react';
import { loadJson, saveJson } from './shared';

export function ExtensionsPanel() {
  const [fnFilter, setFnFilter] = useState<'all' | 'privacy' | 'network' | 'tools'>('all');
  const [extTab, setExtTab] = useState<'builtin' | 'catalog' | 'cws'>(() => (localStorage.getItem('enzli.ext_tab') as any) || 'builtin');
  const [sysInstalled, setSysInstalled] = useState<string[]>(() => loadJson('enzli.sys_installed', ['shield', 'zapret']));
  const [sysBusyId, setSysBusyId] = useState<string | null>(null);
  const [chromeExts, setChromeExts] = useState<any[]>(() => loadJson('enzli.chrome_exts', []));
  const [cwsInput, setCwsInput] = useState('');
  const [cwsBusy, setCwsBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const [zap, setZap] = useState<any>({ installed: false, running: false, presets: [], version: '' });
  const [zapPreset, setZapPreset] = useState(() => localStorage.getItem('enzli.zapret_preset') || 'general.bat');
  const [zapBusy, setZapBusy] = useState(false);
  const [zapExclude, setZapExclude] = useState(() => localStorage.getItem('enzli.zapret_exclude') === '1');
  const [wdNote, setWdNote] = useState('');
  const [zapDomainsOpen, setZapDomainsOpen] = useState(false);
  const [zapDomainsText, setZapDomainsText] = useState('');
  const [autoLabel, setAutoLabel] = useState('');
  const [zapNote, setZapNote] = useState(() => localStorage.getItem('enzli.zapret_update_state') || '');
  const [pinZap, setPinZap] = useState(() => localStorage.getItem('enzli.pin_zapret') !== '0');
  const [shield, setShield] = useState<any>({ enabled: true, rules_count: 0, security_rules_count: 0, blocked_total: 0, updated_at: 'uAssets' });
  const [shieldBusy, setShieldBusy] = useState(false);
  const [shieldProgress, setShieldProgress] = useState('');
  const [wlInput, setWlInput] = useState('');
  const [pinShield, setPinShield] = useState(() => localStorage.getItem('enzli.pin_shield') !== '0');
  const [pinOsint, setPinOsint] = useState(() => localStorage.getItem('enzli.pin_osint') === '1');
  const [pinGhost, setPinGhost] = useState(() => localStorage.getItem('enzli.pin_ghost') === '1');
  const [pinBurner, setPinBurner] = useState(() => localStorage.getItem('enzli.pin_burner') === '1');
  const [pinAi, setPinAi] = useState(() => localStorage.getItem('enzli.pin_ai') === '1');
  const [ghost, setGhost] = useState<any>({ enabled: false, persona: '', webgl_renderer: '', screen: '', cores: 8, memory: 16, user_agent: '', geo_preset: 'auto', geo_label: 'Системная геопозиция' });
  const refreshGhost = () => invoke<any>('ghost_status').then(g => { if (g) setGhost(g); }).catch(() => {});
  const [osintTarget, setOsintTarget] = useState('github.com');
  const [osintBusy, setOsintBusy] = useState(false);
  const [osintRep, setOsintRep] = useState<any>(null);
  const refreshShield = () => invoke<any>('shield_stats').then(s => { if (s) setShield(s); }).catch(() => {});


  const refreshZap = () => {
    invoke<any>('zapret_status').then(s => {
      if (!s) return;
      setZap(s);
      if (s.installed) {
        const cached = localStorage.getItem('enzli.zapret_update_state');
        if (cached) setZapNote(cached);
        else if (s.version) setZapNote(`Последняя версия (${s.version})`);
        invoke<any>('zapret_check_update').then(res => {
          if (!res?.installed) return;
          const note = res.outdated
            ? `Устарело (${res.local || '?'} в†’ ${res.remote})`
            : res.remote ? `Последняя версия (${res.remote})`
            : res.local ? `Последняя версия (${res.local})` : '';
          if (note) { localStorage.setItem('enzli.zapret_update_state', note); setZapNote(note); }
        }).catch(() => {});
      }
    }).catch(() => {});
  };

  useEffect(() => {
    refreshZap(); refreshShield(); refreshGhost();
    window.addEventListener('enzli-ui-change', refreshGhost);
      const savedExcl = localStorage.getItem('enzli.zapret_exclude') === '1';
      invoke('zapret_set_exclude', { enabled: savedExcl, preset: '' }).catch(() => {});
      const unWd = listen<any>('zapret-watchdog', e => {
        const p = e.payload;
        if (!p) return;
        if (p.status === 'healing') setWdNote('Watchdog: переподбор...');
        if (p.status === 'healed' && p.preset) { setZapBusy(false);
          setZapPreset(p.preset);
          localStorage.setItem('enzli.zapret_preset', p.preset);
          setZapNote('Watchdog: восстановлен (' + p.preset + ')');
          refreshZap();
        }
      });
    const un = listen<any>('shield-update-progress', e => {
      const p = e.payload;
      if (!p) return;
      if (p.stage === 'downloading') {
        setShieldBusy(true);
        setShieldProgress(`${p.file} (${p.idx}/${p.total})...`);
      } else if (p.stage === 'compiling') {
        setShieldBusy(true);
        setShieldProgress('Компиляция правил...');
      } else if (p.stage === 'done') {
        setShieldBusy(false);
        setShieldProgress('');
        refreshShield();
      }
    });
    return () => { un.then(f => f()); };
  }, []);

  const installCws = async () => {
    const raw = cwsInput.trim();
    if (!raw) return;
    const m = raw.match(/[a-p]{32}/i);
    const id = m ? m[0].toLowerCase() : raw;
    setCwsBusy(true); setMsg('');
    try {
      const info = await invoke<any>('install_cws_extension', { extId: id });
      const [realName, popupPath] = String(info.name || info.id).split('||');
      const next = [{ id: info.id, name: realName || info.id, version: info.version || '1.0', description: 'Chrome Web Store', path: info.path, popup: popupPath || '', enabled: true, pinned: true }, ...chromeExts.filter((x: any) => x.id !== info.id)];
      setChromeExts(next); saveJson('enzli.chrome_exts', next);
      window.dispatchEvent(new Event('enzli-ui-change'));
      setCwsInput(''); setMsg(`Установлено: ${realName || info.id}`);
    } catch (e: any) { setMsg(String(e)); }
    setCwsBusy(false);
  };

  const addFolder = async () => {
    const info = await invoke<any>('pick_chrome_extension_folder').catch(() => null);
    if (!info) return;
    const [realName, popupPath] = String(info.name || info.id).split('||');
    const next = [{ id: info.id, name: realName || info.id, version: info.version || '1.0', description: info.description || 'Локальное расширение', path: info.path, popup: popupPath || '', enabled: true, pinned: true }, ...chromeExts.filter((x: any) => x.id !== info.id)];
    setChromeExts(next); saveJson('enzli.chrome_exts', next);
    window.dispatchEvent(new Event('enzli-ui-change'));
  };

  const SYS_CATALOG = [
    { id: 'burner', cat: 'tools', name: 'Enzli Burner Mail', desc: 'Генератор одноразовых ящиков и приём кодов в меню Пазла', size: '140 КБ' },
    { id: 'ghost', cat: 'privacy', name: 'Enzli Ghost Identity', desc: 'Подмена Canvas, WebGL, Audio, CPU/RAM, UA и часового пояса', size: '320 КБ' },
    { id: 'osint', cat: 'tools', name: 'Enzli OSINT & Recon Radar', desc: 'Анализ IP, GEO, ASN, WAF, DNS и TLS-сертификатов сайта', size: '280 КБ' },
    { id: 'shield', cat: 'privacy', name: 'Enzli Shield (adblock-rust)', desc: 'Блокировщик рекламы, трекеров и майнеров (53 600+ правил)', size: '4.2 МБ' },
    { id: 'zapret', cat: 'network', name: 'Zapret DPI Bypass', desc: 'Обход DPI-блокировок YouTube и Discord с умным Watchdog', size: '6.8 МБ' },
    { id: 'ai', cat: 'tools', name: 'Enzli AI Core', desc: 'ИИ-помощник по личному API: управление вкладками командами, пересказ и перевод', size: '0.4 МБ' },
  ];

  const removeSysModule = async (id: string) => {
    const next = sysInstalled.filter(x => x !== id);
    setSysInstalled(next);
    saveJson('enzli.sys_installed', next);
    if (id === 'burner') { setPinBurner(false); localStorage.setItem('enzli.pin_burner', '0'); }
    if (id === 'ai') { setPinAi(false); localStorage.setItem('enzli.pin_ai', '0'); localStorage.setItem('enzli.ai_open', '0'); }
    if (id === 'ghost') { setPinGhost(false); localStorage.setItem('enzli.pin_ghost', '0'); await invoke('ghost_toggle', { enabled: false }).catch(() => {}); refreshGhost(); }
    if (id === 'osint') { setPinOsint(false); localStorage.setItem('enzli.pin_osint', '0'); }
    if (id === 'shield') { setPinShield(false); localStorage.setItem('enzli.pin_shield', '0'); await invoke('shield_toggle', { enabled: false }).catch(() => {}); }
    if (id === 'zapret') { setPinZap(false); localStorage.setItem('enzli.pin_zapret', '0'); await invoke('zapret_stop').catch(() => {}); }
    window.dispatchEvent(new Event('enzli-ui-change'));
    setMsg('Модуль удалён. Его можно снова скачать ниже.');
  };

  const installSysModule = async (id: string) => {
    setSysBusyId(id);
    setMsg('');
    try {
      if (id === 'shield') {
        await invoke('shield_toggle', { enabled: true }).catch(() => {});
        await invoke('shield_update_uassets').catch(() => {});
        setPinShield(true); localStorage.setItem('enzli.pin_shield', '1');
      } else if (id === 'zapret') {
        await invoke('zapret_install').catch(() => {});
        setPinZap(true); localStorage.setItem('enzli.pin_zapret', '1');
      } else if (id === 'ghost') {
        setPinGhost(true); localStorage.setItem('enzli.pin_ghost', '1');
      } else if (id === 'osint') {
        setPinOsint(true); localStorage.setItem('enzli.pin_osint', '1');
      } else if (id === 'burner') {
        setPinBurner(true); localStorage.setItem('enzli.pin_burner', '1');
      } else if (id === 'ai') {
        setPinAi(true); localStorage.setItem('enzli.pin_ai', '1');
      }
      const next = [...new Set([...sysInstalled, id])];
      setSysInstalled(next);
      saveJson('enzli.sys_installed', next);
      window.dispatchEvent(new Event('enzli-ui-change'));
      setMsg('Модуль успешно скачан и установлен!');
    } finally {
      setSysBusyId(null);
    }
  };

  const delChrome = (id: string) => {
    const next = chromeExts.filter((x: any) => x.id !== id);
    setChromeExts(next); saveJson('enzli.chrome_exts', next);
    window.dispatchEvent(new Event('enzli-ui-change'));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b border-zinc-800/80">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#09090e] border border-zinc-800/90">
          <button
            type="button"
            onClick={() => { setExtTab('builtin'); localStorage.setItem('enzli.ext_tab', 'builtin'); }}
            className={`h-8 px-3 rounded-lg text-xs font-medium flex items-center gap-2 cursor-pointer transition ${extTab === 'builtin' ? 'bg-[#14141f] text-white border border-(--a)/50 shadow-[0_0_12px_rgba(124,58,237,0.18)]' : 'text-zinc-400 hover:text-zinc-200 border border-transparent'}`}
          >
            <Sparkles className={`w-3.5 h-3.5 ${extTab === 'builtin' ? 'text-(--a)' : 'text-zinc-500'}`} />
            <span>Встроенные</span>
            <span className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono ${extTab === 'builtin' ? 'bg-(--a)/20 text-(--a)' : 'bg-zinc-800/90 text-zinc-400'}`}>{sysInstalled.length}</span>
          </button>
          <button
            type="button"
            onClick={() => { setExtTab('catalog'); localStorage.setItem('enzli.ext_tab', 'catalog'); }}
            className={`h-8 px-3 rounded-lg text-xs font-medium flex items-center gap-2 cursor-pointer transition ${extTab === 'catalog' ? 'bg-[#14141f] text-white border border-(--a)/50 shadow-[0_0_12px_rgba(124,58,237,0.18)]' : 'text-zinc-400 hover:text-zinc-200 border border-transparent'}`}
          >
            <ShieldCheck className={`w-3.5 h-3.5 ${extTab === 'catalog' ? 'text-(--a)' : 'text-zinc-500'}`} />
            <span>Каталог Enzli</span>
            {Math.max(0, SYS_CATALOG.length - sysInstalled.length) > 0 && (
              <span className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono ${extTab === 'catalog' ? 'bg-(--a)/20 text-(--a)' : 'bg-zinc-800/90 text-zinc-400'}`}>{Math.max(0, SYS_CATALOG.length - sysInstalled.length)}</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => { setExtTab('cws'); localStorage.setItem('enzli.ext_tab', 'cws'); }}
            className={`h-8 px-3 rounded-lg text-xs font-medium flex items-center gap-2 cursor-pointer transition ${extTab === 'cws' ? 'bg-[#14141f] text-white border border-(--a)/50 shadow-[0_0_12px_rgba(124,58,237,0.18)]' : 'text-zinc-400 hover:text-zinc-200 border border-transparent'}`}
          >
            <FolderOpen className={`w-3.5 h-3.5 ${extTab === 'cws' ? 'text-(--a)' : 'text-zinc-500'}`} />
            <span>Сторонние (CWS)</span>
            <span className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono ${extTab === 'cws' ? 'bg-(--a)/20 text-(--a)' : 'bg-zinc-800/90 text-zinc-400'}`}>{chromeExts.length}</span>
          </button>
        </div>

        {(extTab === 'builtin' || extTab === 'catalog') && (
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', l: 'Все' },
              { id: 'privacy', l: 'Приватность и спуфинг' },
              { id: 'network', l: 'Сеть и обход' },
              { id: 'tools', l: 'Утилиты и разведка' },
            ].map(f => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFnFilter(f.id as any)}
                className={`h-7 px-2.5 rounded-md border text-[11px] cursor-pointer transition ${fnFilter === f.id ? 'border-(--a)/60 bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#0c0c12] text-zinc-400 hover:text-zinc-200'}`}
              >
                {f.l}
              </button>
            ))}
          </div>
        )}
      </div>

      {extTab === 'builtin' && (
        <div className="space-y-3">
          {sysInstalled.includes('ai') && (fnFilter === 'all' || fnFilter === 'tools') && (
            <div className="p-3.5 rounded-lg bg-[#0c0c12] border border-zinc-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0">
                  <Bot className="w-3.5 h-3.5 text-(--a)" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white">Enzli AI Core</div>
                  <div className="text-[11px] text-zinc-400 truncate">По личному API · управление браузером командами · 0 МБ ОЗУ</div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => { localStorage.setItem('enzli.ai_open', '1'); window.dispatchEvent(new Event('enzli-ui-change')); }}
                  className="h-7 px-2.5 rounded bg-(--a) text-black font-semibold text-[11px] cursor-pointer hover:opacity-90"
                >
                  Открыть
                </button>
                <button
                  type="button"
                  onClick={() => { const n = !pinAi; setPinAi(n); localStorage.setItem('enzli.pin_ai', n ? '1' : '0'); window.dispatchEvent(new Event('enzli-ui-change')); }}
                  className={`h-7 px-2.5 rounded border text-[11px] shrink-0 cursor-pointer ${pinAi ? 'border-zinc-700 text-zinc-200 bg-zinc-900' : 'border-zinc-800 text-zinc-500'}`}
                >
                  {pinAi ? 'В Панели' : 'Скрыт'}
                </button>
                <button type="button" title="Удалить модуль" onClick={() => removeSysModule('ai')} className="h-7 px-2 rounded border border-zinc-800 hover:border-red-500/40 text-zinc-500 hover:text-red-400 cursor-pointer shrink-0 flex items-center justify-center transition"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          )}

          {sysInstalled.includes('burner') && (fnFilter === 'all' || fnFilter === 'tools') && (
            <div className="p-3 rounded-lg bg-[#0c0c12] border border-zinc-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Mail className="w-4 h-4 text-(--a) shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-white truncate">Enzli Burner Mail (Временная почта)</div>
                  <div className="text-[10px] text-zinc-400 truncate">Генератор одноразовых ящиков и приём кодов в меню Пазла</div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => { const n = !pinBurner; setPinBurner(n); localStorage.setItem('enzli.pin_burner', n ? '1' : '0'); }}
                className={`h-7 px-2.5 rounded border text-[11px] shrink-0 cursor-pointer ${pinBurner ? 'border-zinc-700 text-zinc-200 bg-zinc-900' : 'border-zinc-800 text-zinc-500'}`}
              >
                {pinBurner ? 'В Пазле' : 'Скрыт'}
              </button>
            <button type="button" title="Удалить модуль" onClick={() => removeSysModule('burner')} className="h-7 px-2 rounded border border-zinc-800 hover:border-red-500/40 text-zinc-500 hover:text-red-400 cursor-pointer shrink-0 flex items-center justify-center transition"><Trash2 className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          )}

          {sysInstalled.includes('ghost') && (fnFilter === 'all' || fnFilter === 'privacy') && (
            <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Ghost className="w-4 h-4 text-(--a) shrink-0" />
                  <div className="text-xs font-medium text-white truncate">Enzli Ghost Identity (Fingerprint Spoofer)</div>
                  <span className={`px-2 py-0.5 rounded text-[10px] whitespace-nowrap shrink-0 ${ghost.enabled ? 'bg-emerald-500/15 text-emerald-300' : 'bg-zinc-800 text-zinc-400'}`}>
                    {ghost.enabled ? ghost.persona : 'Выключен'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => { const n = !pinGhost; setPinGhost(n); localStorage.setItem('enzli.pin_ghost', n ? '1' : '0'); }}
                  className={`h-7 px-2.5 rounded border text-[11px] shrink-0 cursor-pointer ${pinGhost ? 'border-zinc-700 text-zinc-200 bg-zinc-900' : 'border-zinc-800 text-zinc-500'}`}
                >
                  {pinGhost ? 'В Пазле' : 'Скрыт'}
                </button>
            <button type="button" title="Удалить модуль" onClick={() => removeSysModule('ghost')} className="h-7 px-2 rounded border border-zinc-800 hover:border-red-500/40 text-zinc-500 hover:text-red-400 cursor-pointer shrink-0 flex items-center justify-center transition"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#08080c] border border-zinc-800 grid grid-cols-2 gap-1.5 text-[11px] font-mono text-zinc-300">
                <div className="truncate"><span className="text-zinc-500">GPU:</span> {ghost.webgl_renderer || '—'}</div>
                <div><span className="text-zinc-500">Экран / CPU:</span> {ghost.screen} · {ghost.cores}C / {ghost.memory}GB</div>
                <div className="col-span-2 truncate text-zinc-400"><span className="text-zinc-500">UA:</span> {ghost.user_agent}</div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const next = await invoke<any>('ghost_toggle', { enabled: !ghost.enabled }).catch(() => null);
                    if (next) setGhost(next);
                  }}
                  className={`h-8 px-3 rounded font-medium text-xs flex items-center gap-1.5 cursor-pointer ${ghost.enabled ? 'bg-red-500/20 text-red-300 border border-red-500/40' : 'bg-emerald-500 text-black'}`}
                >
                  {ghost.enabled ? <><PowerOff className="w-3.5 h-3.5" /> Выключить</> : <><Play className="w-3.5 h-3.5" /> Включить</>}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const next = await invoke<any>('ghost_rotate').catch(() => null);
                    if (next) setGhost(next);
                  }}
                  className="h-8 px-3 rounded bg-(--a) text-black font-medium text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Сменить личность
                </button>
                <select
                  value={ghost.geo_preset || 'auto'}
                  onChange={async e => {
                    const next = await invoke<any>('ghost_set_geo', { preset: e.target.value }).catch(() => null);
                    if (next) setGhost(next);
                  }}
                  className="h-8 px-2.5 rounded bg-[#08080c] border border-zinc-800 text-xs text-zinc-200 outline-none focus:border-(--a)"
                >
                  <option value="auto">Гео: Системная</option>
                  <optgroup label="СНГ">
                    <option value="kz">рџ‡°рџ‡ї Казахстан · Алматы (UTC+5)</option>
                    <option value="am">рџ‡¦рџ‡І Армения · Ереван (UTC+4)</option>
                    <option value="kg">рџ‡°рџ‡¬ Кыргызстан · Бишкек (UTC+6)</option>
                  </optgroup>
                  <optgroup label="Европа">
                    <option value="de">рџ‡©рџ‡Є Германия · Франкфурт (UTC+1)</option>
                    <option value="nl">рџ‡ірџ‡± Нидерланды · Амстердам (UTC+1)</option>
                    <option value="pl">рџ‡µрџ‡± Польша · Варшава (UTC+1)</option>
                  </optgroup>
                </select>
              </div>
            </div>
          )}

          {sysInstalled.includes('osint') && (fnFilter === 'all' || fnFilter === 'tools') && (
            <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Radar className="w-4 h-4 text-(--a) shrink-0" />
                  <div className="text-xs font-medium text-white truncate">Enzli OSINT & Recon Radar</div>
                  <span className="px-2 py-0.5 rounded text-[10px] bg-(--a)/15 text-(--a) shrink-0">IP · DNS · WAF · TLS</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => { const n = !pinOsint; setPinOsint(n); localStorage.setItem('enzli.pin_osint', n ? '1' : '0'); }}
                  className={`h-7 px-2.5 rounded border text-[11px] shrink-0 cursor-pointer ${pinOsint ? 'border-zinc-700 text-zinc-200 bg-zinc-900' : 'border-zinc-800 text-zinc-500'}`}
                >
                  {pinOsint ? 'В Пазле' : 'Скрыт'}
                </button>
            <button type="button" title="Удалить модуль" onClick={() => removeSysModule('osint')} className="h-7 px-2 rounded border border-zinc-800 hover:border-red-500/40 text-zinc-500 hover:text-red-400 cursor-pointer shrink-0 flex items-center justify-center transition"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
              <div className="flex gap-2">
                <input
                  value={osintTarget}
                  onChange={e => setOsintTarget(e.target.value)}
                  onKeyDown={async e => {
                    if (e.key === 'Enter' && osintTarget.trim()) {
                      setOsintBusy(true);
                      try { setOsintRep(await invoke<any>('osint_scan_url', { url: osintTarget.trim() })); } catch (err: any) { setMsg(String(err)); }
                      setOsintBusy(false);
                    }
                  }}
                  placeholder="Введите домен или URL (например: ya.ru)..."
                  className="flex-1 h-8 px-3 rounded bg-[#08080c] border border-zinc-800 text-xs text-zinc-100 outline-none focus:border-(--a)"
                />
                <button
                  type="button"
                  disabled={osintBusy || !osintTarget.trim()}
                  onClick={async () => {
                    setOsintBusy(true);
                    try { setOsintRep(await invoke<any>('osint_scan_url', { url: osintTarget.trim() })); } catch (err: any) { setMsg(String(err)); }
                    setOsintBusy(false);
                  }}
                  className="h-8 px-3 rounded bg-(--a) text-black font-medium text-xs shrink-0 cursor-pointer disabled:opacity-40"
                >
                  {osintBusy ? 'Сканирование...' : 'Пробить'}
                </button>
              </div>
              {osintRep && (
                <div className="p-3 rounded-lg bg-[#08080c] border border-zinc-800 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px] font-mono">
                  <div><span className="text-zinc-500">IPv4/v6:</span> <span className="text-emerald-300">{(osintRep.ips || []).join(', ') || '—'}</span></div>
                  <div><span className="text-zinc-500">Ping:</span> <span className="text-white">{osintRep.ping_ms} мс</span></div>
                  <div><span className="text-zinc-500">Локация:</span> <span className="text-zinc-200">{[osintRep.country, osintRep.city].filter(Boolean).join(', ') || '—'}</span></div>
                  <div><span className="text-zinc-500">ASN / ISP:</span> <span className="text-zinc-200">{osintRep.asn || osintRep.isp || '—'}</span></div>
                  <div><span className="text-zinc-500">Стек / WAF:</span> <span className="text-(--a)">{[osintRep.waf_cdn, osintRep.server, osintRep.powered_by].filter(Boolean).join(' · ') || 'Скрыто'}</span></div>
                  <div><span className="text-zinc-500">Защита:</span> <span className="text-amber-300">{osintRep.sec_grade}</span> <span className="text-zinc-500 text-[10px]">({(osintRep.sec_headers || []).join(', ') || 'нет'})</span></div>
                  {osintRep.dns_ns?.length > 0 && <div className="col-span-2 text-zinc-400 truncate"><span className="text-zinc-500">NS:</span> {osintRep.dns_ns.join(' | ')}</div>}
                  {osintRep.dns_mx?.length > 0 && <div className="col-span-2 text-zinc-400 truncate"><span className="text-zinc-500">MX:</span> {osintRep.dns_mx.join(' | ')}</div>}
                  {osintRep.dns_txt?.length > 0 && <div className="col-span-2 text-zinc-400 truncate"><span className="text-zinc-500">TXT:</span> {osintRep.dns_txt.join(' | ')}</div>}
                </div>
              )}
            </div>
          )}

          {sysInstalled.includes('shield') && (fnFilter === 'all' || fnFilter === 'privacy') && (
            <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-(--a) shrink-0" />
                  <div className="text-xs font-medium text-white truncate">Enzli Shield (uBlock Origin Engine)</div>
                  <span className={`px-2 py-0.5 rounded text-[10px] whitespace-nowrap shrink-0 ${shield.enabled ? 'bg-emerald-500/15 text-emerald-300' : 'bg-zinc-800 text-zinc-400'}`}>
                    {shield.enabled ? `Активен · ${shield.rules_count} правил` : 'Выключен'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => { const n = !pinShield; setPinShield(n); localStorage.setItem('enzli.pin_shield', n ? '1' : '0'); }}
                  className={`h-7 px-2.5 rounded border text-[11px] shrink-0 cursor-pointer ${pinShield ? 'border-zinc-700 text-zinc-200 bg-zinc-900' : 'border-zinc-800 text-zinc-500'}`}
                >
                  {pinShield ? 'В Пазле' : 'Скрыт'}
                </button>
            <button type="button" title="Удалить модуль" onClick={() => removeSysModule('shield')} className="h-7 px-2 rounded border border-zinc-800 hover:border-red-500/40 text-zinc-500 hover:text-red-400 cursor-pointer shrink-0 flex items-center justify-center transition"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
              <div className="text-[11px] text-zinc-400 space-y-1">
                <div>Сетевой и косметический блокировщик рекламы, трекеров, криптомайнеров и фишинга (uAssets + Anti-Miner/Badware).</div>
                <div className="flex flex-wrap gap-3 text-[11px]">
                  <span>Защита от майнеров и фишинга: <span className="text-emerald-300 font-mono">{shield.security_rules_count || 0}</span> доменов</span>
                  <span>Заблокировано запросов: <span className="text-white font-mono">{shield.blocked_total}</span></span>
                  {shield.updated_at && <span>Обновлено: <span className="text-zinc-300 font-mono">{shield.updated_at}</span></span>}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const next = !shield.enabled;
                    await invoke('shield_toggle', { enabled: next }).catch(() => {});
                    localStorage.setItem('enzli.shield_on', next ? '1' : '0');
                    refreshShield();
                  }}
                  className={`h-8 px-3 rounded font-medium text-xs flex items-center gap-1.5 cursor-pointer ${shield.enabled ? 'bg-red-500/20 text-red-300 border border-red-500/40' : 'bg-emerald-500 text-black'}`}
                >
                  {shield.enabled ? <><PowerOff className="w-3.5 h-3.5" /> Выключить</> : <><Play className="w-3.5 h-3.5" /> Включить</>}
                </button>
                <button
                  type="button"
                  disabled={shieldBusy}
                  onClick={async () => {
                    setShieldBusy(true);
                    await invoke('shield_update_uassets').catch(() => {});
                    refreshShield();
                    setShieldBusy(false);
                  }}
                  className="h-8 px-3 rounded border border-zinc-700 hover:border-zinc-500 text-xs text-zinc-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${shieldBusy ? 'animate-spin' : ''}`} /> {shieldBusy ? (shieldProgress || 'Обновление баз...') : 'Обновить uAssets'}
                </button>
              </div>
            
              <div className="pt-2 border-t border-zinc-800/80 space-y-2">
                <div className="text-[11px] text-zinc-400">Белый список сайтов (исключения Enzli Shield):</div>
                <div className="flex gap-2">
                  <input value={wlInput} onChange={e => setWlInput(e.target.value)} onKeyDown={async e => { if (e.key === 'Enter' && wlInput.trim()) { await invoke('shield_toggle_whitelist', { domain: wlInput.trim() }).catch(() => {}); setWlInput(''); refreshShield(); } }} placeholder="Добавить домен (например: bank.ru)..." className="flex-1 h-7 px-2.5 rounded bg-[#08080c] border border-zinc-800 text-[11px] text-zinc-200 outline-none focus:border-(--a)" />
                  <button type="button" disabled={!wlInput.trim()} onClick={async () => { await invoke('shield_toggle_whitelist', { domain: wlInput.trim() }).catch(() => {}); setWlInput(''); refreshShield(); }} className="h-7 px-2.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-200 cursor-pointer disabled:opacity-40">Добавить</button>
                </div>
                {(shield.whitelist || []).length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {(shield.whitelist || []).map((d: string) => (
                      <span key={d} className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#08080c] border border-zinc-800 text-[11px] font-mono text-zinc-300">
                        {d}
                        <button type="button" onClick={async () => { await invoke('shield_toggle_whitelist', { domain: d }).catch(() => {}); refreshShield(); }} className="text-zinc-500 hover:text-red-400 cursor-pointer">?</button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {sysInstalled.includes('zapret') && (fnFilter === 'all' || fnFilter === 'network') && (
            <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-(--a) shrink-0" />
                  <div className="text-xs font-medium text-white truncate">Zapret DPI Bypass (YouTube / Discord)</div>
                  {zapNote && (
                    <span className={`px-2 py-0.5 rounded text-[10px] whitespace-nowrap shrink-0 ${zapNote.startsWith('Устарело') ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
                      {zapNote}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => { const n = !pinZap; setPinZap(n); localStorage.setItem('enzli.pin_zapret', n ? '1' : '0'); window.dispatchEvent(new Event('enzli-ui-change')); }}
                  className={`h-7 px-2.5 rounded border text-[11px] shrink-0 cursor-pointer ${pinZap ? 'border-zinc-700 text-zinc-200 bg-zinc-900' : 'border-zinc-800 text-zinc-500'}`}
                >
                  {pinZap ? 'В Пазле' : 'Скрыт'}
                </button>
            <button type="button" title="Удалить модуль" onClick={() => removeSysModule('zapret')} className="h-7 px-2 rounded border border-zinc-800 hover:border-red-500/40 text-zinc-500 hover:text-red-400 cursor-pointer shrink-0 flex items-center justify-center transition"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              </div>
      
              {!zap.installed ? (
                <button
                  type="button" disabled={zapBusy}
                  onClick={async () => { setZapBusy(true); setZapNote('Загрузка Zapret...'); try { await invoke('zapret_install'); refreshZap(); } catch (e: any) { setZapNote(String(e)); } setZapBusy(false); }}
                  className="h-8 px-3 rounded bg-(--a) text-black font-medium text-xs cursor-pointer"
                >
                  {zapBusy ? 'Установка...' : 'Скачать и установить Zapret'}
                </button>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={zapPreset}
                      onChange={e => { setZapPreset(e.target.value); localStorage.setItem('enzli.zapret_preset', e.target.value); }}
                      className="h-8 px-2.5 rounded bg-[#08080c] border border-zinc-800 text-xs text-zinc-200 outline-none focus:border-(--a)"
                    >
                      {(zap.presets?.length ? zap.presets : ['general.bat']).map((pr: string) => <option key={pr} value={pr}>{pr}</option>)}
                    </select>
                    <button
                      type="button"
                      disabled={zapBusy}
                      onClick={async () => {
                        setZapBusy(true);
                        setAutoLabel('Подбор конфига...');
                        const un = await listen<any>('zapret-auto-progress', e => {
                          if (e.payload?.preset) setAutoLabel(`${e.payload.preset} (${e.payload.idx}/${e.payload.total})`);
                        });
                        try {
                          const res = await invoke<any>('zapret_auto_select');
                          if (res?.preset) {
                            setZapPreset(res.preset);
                            localStorage.setItem('enzli.zapret_preset', res.preset);
                            setZapNote(`Подобран: ${res.preset} (${res.ms} мс)`);
                          }
                          refreshZap();
                        } catch (e: any) {
                          setMsg(String(e));
                        } finally {
                          un();
                          setAutoLabel('');
                          setZapBusy(false);
                        }
                      }}
                      className="h-8 px-3 rounded bg-(--a) text-black font-medium text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> {autoLabel || 'Автоподбор'}
                    </button>
                    {!zap.running ? (
                      <button type="button" disabled={zapBusy} onClick={async () => { setZapBusy(true); try { await invoke('zapret_start', { preset: zapPreset }); refreshZap(); } catch (e: any) { setMsg(String(e)); } setZapBusy(false); }} className="h-8 px-3 rounded bg-emerald-500 text-black font-medium text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40">
                        <Play className="w-3.5 h-3.5" /> Включить
                      </button>
                    ) : (
                      <button type="button" disabled={zapBusy} onClick={async () => { setZapBusy(true); try { await invoke('zapret_stop'); refreshZap(); } catch {} setZapBusy(false); }} className="h-8 px-3 rounded bg-red-500/15 hover:bg-red-500/25 border border-red-500/40 text-red-300 font-medium text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40">
                        <PowerOff className="w-3.5 h-3.5" /> Остановить
                      </button>
                    )}
                    <button type="button" disabled={zapBusy} onClick={async () => { setZapBusy(true); setZapNote('Идёт обновление...'); try { await invoke('zapret_install'); localStorage.removeItem('enzli.zapret_update_state'); refreshZap(); } catch (e: any) { setZapNote(String(e)); } setZapBusy(false); }} className="h-8 px-2.5 rounded border border-zinc-700 hover:border-zinc-500 text-xs text-zinc-300 flex items-center gap-1.5 cursor-pointer disabled:opacity-40">
                      <RefreshCw className="w-3.5 h-3.5" /> Обновить
                    </button>
                  </div>
      
                  <div className="pt-2 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={zapBusy}
                        title="В режиме Только браузер Zapret не трогает игровые UDP-порты и систему"
                        onClick={async () => {
                          const next = !zapExclude;
                          setZapExclude(next);
                          localStorage.setItem('enzli.zapret_exclude', next ? '1' : '0');
                          setZapBusy(true);
                          await invoke('zapret_set_exclude', { enabled: next, preset: zapPreset }).catch(() => {});
                          setZapBusy(false);
                        }}
                        className={`h-7 px-2.5 rounded border text-[11px] cursor-pointer transition-colors ${zapExclude ? 'border-(--a)/60 bg-(--a)/15 text-(--a)' : 'border-zinc-800 bg-[#08080c] text-zinc-300 hover:border-zinc-600'}`}
                      >
                        {zapExclude ? 'Режим: Только браузер' : 'Режим: Весь ПК'}
                      </button>
                      <button
                        type="button"
                        disabled={zapBusy}
                        onClick={async () => {
                          setZapBusy(true);
                          setWdNote('Проверка и переподбор...');
                          const un = await listen<any>('zapret-auto-progress', e => {
                            if (e.payload?.preset) setWdNote(`${e.payload.preset} (${e.payload.idx}/${e.payload.total})`);
                          });
                          try {
                            const resPreset = await invoke<string>('zapret_test_watchdog');
                            setZapPreset(resPreset);
                            localStorage.setItem('enzli.zapret_preset', resPreset);
                            setWdNote(`OK · ${resPreset}`);
                            refreshZap();
                          } catch (e: any) {
                            setWdNote(String(e));
                          } finally {
                            un();
                            setZapBusy(false);
                          }
                        }}
                        className="h-7 px-2.5 rounded border border-zinc-800 bg-[#08080c] hover:border-(--a) text-[11px] text-zinc-300 cursor-pointer disabled:opacity-40"
                      >
                        Тест Watchdog
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const next = !zapDomainsOpen;
                          setZapDomainsOpen(next);
                          if (next) {
                            const txt = await invoke<string>('zapret_get_custom_domains').catch(() => '');
                            setZapDomainsText(txt);
                          }
                        }}
                        className={`h-7 px-2.5 rounded border text-[11px] cursor-pointer ${zapDomainsOpen ? 'border-(--a)/60 bg-(--a)/15 text-(--a)' : 'border-zinc-800 bg-[#08080c] hover:border-zinc-600 text-zinc-300'}`}
                      >
                        Свои домены
                      </button>
                    </div>
                    <div className="text-[11px] font-mono text-zinc-400 truncate max-w-[380px]">
                      {wdNote ? <span className="text-(--a)">{wdNote}</span> : (zap.running ? 'Watchdog: 40 мин + авто-чек вкладок' : '')}
                    </div>
                  </div>
                  {zapDomainsOpen && (
                    <div className="p-2.5 rounded-lg bg-[#08080c] border border-zinc-800 space-y-2">
                      <div className="text-[11px] text-zinc-400">По одному домену на строку (например: rutracker.org, x.com):</div>
                      <textarea
                        rows={3}
                        value={zapDomainsText}
                        onChange={e => setZapDomainsText(e.target.value)}
                        placeholder="rutracker.org&#10;x.com&#10;instagram.com"
                        className="w-full p-2 rounded bg-[#0c0c12] border border-zinc-800 text-xs font-mono text-zinc-200 outline-none focus:border-(--a)"
                      />
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={zapBusy}
                          onClick={async () => {
                            setZapBusy(true);
                            try {
                              await invoke('zapret_save_custom_domains', { domains: zapDomainsText, preset: zapPreset });
                              setWdNote('Список доменов обновлён');
                              setZapDomainsOpen(false);
                            } catch (e: any) {
                              setWdNote(String(e));
                            }
                            setZapBusy(false);
                          }}
                          className="h-7 px-3 rounded bg-(--a) text-black font-medium text-[11px] cursor-pointer disabled:opacity-40"
                        >
                          Сохранить и применить
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {sysInstalled.length === 0 && (
            <div className="p-6 rounded-lg bg-[#0c0c12] border border-zinc-800 text-center space-y-2">
              <div className="text-xs text-zinc-300">Нет установленных встроенных модулей</div>
              <button type="button" onClick={() => { setExtTab('catalog'); localStorage.setItem('enzli.ext_tab', 'catalog'); }} className="h-7 px-3 rounded bg-(--a) text-black font-semibold text-xs cursor-pointer">Открыть каталог Enzli</button>
            </div>
          )}
          {msg && <div className="text-[11px] text-(--a)">{msg}</div>}
        </div>
      )}

      {extTab === 'catalog' && (
        <div className="space-y-2.5">
          {SYS_CATALOG.filter(m => fnFilter === 'all' || m.cat === fnFilter).map(m => {
            const installed = sysInstalled.includes(m.id);
            return (
              <div key={m.id} className="flex items-center justify-between gap-3 p-3.5 rounded-lg bg-[#0c0c12] border border-zinc-800">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-white flex items-center gap-2">
                    <span>{m.name}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-400">{m.size}</span>
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">{m.desc}</div>
                </div>
                {installed ? (
                  <span className="h-7 px-2.5 rounded border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-[11px] font-medium flex items-center shrink-0">Установлен</span>
                ) : (
                  <button
                    type="button"
                    disabled={sysBusyId === m.id}
                    onClick={() => installSysModule(m.id)}
                    className="h-7 px-3 rounded bg-(--a) text-black font-semibold text-xs cursor-pointer hover:opacity-90 disabled:opacity-50 shrink-0"
                  >
                    {sysBusyId === m.id ? 'Скачивание...' : 'Скачать'}
                  </button>
                )}
              </div>
            );
          })}
          {msg && <div className="text-[11px] text-(--a)">{msg}</div>}
        </div>
      )}

      {extTab === 'cws' && (
        <div className="space-y-3">
            <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-2.5">
              <div className="text-xs font-medium text-white">Установить расширение (Chrome Web Store / папка)</div>
              <div className="flex gap-2">
                <input value={cwsInput} onChange={e => setCwsInput(e.target.value)} placeholder="Ссылка или ID из Chrome Web Store..." className="flex-1 h-8 px-3 rounded bg-[#08080c] border border-zinc-800 text-xs text-zinc-100 outline-none" />
                <button type="button" disabled={cwsBusy} onClick={installCws} className="h-8 px-3 rounded bg-(--a) text-black font-medium text-xs cursor-pointer">{cwsBusy ? '...' : 'Установить'}</button>
                <button type="button" onClick={addFolder} className="h-8 px-3 rounded border border-zinc-700 text-xs text-zinc-200 flex items-center gap-1.5 cursor-pointer"><FolderOpen className="w-3.5 h-3.5" /> РР· папки</button>
              </div>
              {msg && <div className="text-[11px] text-(--a)">{msg}</div>}
            </div>
      
            <div className="space-y-2">
              {chromeExts.map((ext: any) => {
                const pinned = ext.pinned !== false;
                return (
                  <div key={ext.id} className="flex items-center justify-between p-3 rounded bg-[#0c0c12] border border-zinc-800 gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-white truncate">{ext.name} <span className="text-zinc-500">v{ext.version}</span></div>
                      <div className="text-[11px] text-zinc-400 truncate">{ext.description}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => { const next = chromeExts.map((x: any) => x.id === ext.id ? { ...x, pinned: !pinned } : x); setChromeExts(next); saveJson('enzli.chrome_exts', next); window.dispatchEvent(new Event('enzli-ui-change')); }}
                        className={`h-7 px-2.5 rounded border text-[11px] cursor-pointer ${pinned ? 'border-zinc-700 text-zinc-200 bg-zinc-900' : 'border-zinc-800 text-zinc-500'}`}
                      >
                        {pinned ? 'В Пазле' : 'Скрыт'}
                      </button>
                      <button type="button" onClick={() => delChrome(ext.id)} className="text-zinc-500 hover:text-red-400 p-1 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                );
              })}
            </div>
        </div>
      )}
    </div>
  );
}
