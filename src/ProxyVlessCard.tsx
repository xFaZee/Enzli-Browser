import React, { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { emit, listen } from '@tauri-apps/api/event';
import { Network, Activity, ChevronDown, ChevronRight, ClipboardPaste, Download, FolderCheck, Play, Plus, RefreshCw, Search, Trash2, X, PowerOff } from 'lucide-react';
import { SavedSubscription, VlessNode, buildBypassString, buildXrayConfig, decodeProfileTitle, getCachedVlessNodes, getCachedVlessSubs, normalizeSubscriptionInput, parseSubscriptionText, setCachedVlessNodes, setCachedVlessSubs, sourceOf } from './vless';
import { flushSettingsNow } from './settingsStore';

type Svc = 'vless' | 'happ' | 'socks';

export function ProxyVlessCard({
  proxy, setProxy, pUser, setPUser, pPass, setPPass, syncCfg, setMsg
}: {
  proxy: string; setProxy: (v: string) => void;
  pUser: string; setPUser: (v: string) => void;
  pPass: string; setPPass: (v: string) => void;
  syncCfg: (ov?: any) => Promise<void>;
  setMsg: (m: string) => void;
}) {
  const [proxyOn, setProxyOn] = useState(() => localStorage.getItem('enzli.proxy_on') === '1');
  const [tab, setTab] = useState<Svc>(() => (localStorage.getItem('enzli.proxy_tab') as Svc) || 'vless');
  const [service, setService] = useState<Svc>(() => (localStorage.getItem('enzli.proxy_service') || (localStorage.getItem('enzli.proxy_tab') === 'socks' ? 'socks' : 'vless')) as Svc);
  const setSvc = (s: Svc) => { setService(s); localStorage.setItem('enzli.proxy_service', s); };
  const [sockAddr, setSockAddr] = useState(() => localStorage.getItem('enzli.saved_socks') || (proxy.includes('127.0.0.1:10808') ? '' : proxy));
  const [hwid, setHwid] = useState(() => localStorage.getItem('enzli.happ_hwid') || '');
  const saveHwid = (v: string) => { setHwid(v); localStorage.setItem('enzli.happ_hwid', v); };
  const [routeMode, setRouteMode] = useState<'ru' | 'global' | 'selected'>(() => (localStorage.getItem('enzli.route_mode') as any) || 'ru');
  const [customDomains, setCustomDomains] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('enzli.route_domains') || '[]'); } catch { return []; } });
  const [newDomain, setNewDomain] = useState('');
  const [nodes, setNodes] = useState<VlessNode[]>(getCachedVlessNodes);
  const [activeNodeId, setActiveNodeId] = useState(() => localStorage.getItem('enzli.vless_active_id') || '');
  const [subUrl, setSubUrl] = useState('');
  const [subs, setSubs] = useState<SavedSubscription[]>(getCachedVlessSubs);
  const [activeSubId, setActiveSubId] = useState<string>('all');
  const [nodeSearch, setNodeSearch] = useState('');
  const saveSubs = (nextSubs: SavedSubscription[]) => {
    setSubs(nextSubs);
    setCachedVlessSubs(nextSubs); window.dispatchEvent(new Event('enzli-vless-sync')); emit('vpn-state-changed').catch(() => {}); emit('vpn-state-changed').catch(() => {});
    flushSettingsNow();
  };
  const [xray, setXray] = useState<{ installed: boolean; running: boolean; version: string; active_name: string }>({ installed: false, running: false, version: '', active_name: '' });
  const [xrayNote, setXrayNote] = useState('');
  const [xrayOutdated, setXrayOutdated] = useState(false);
  const [cardMsg, setCardMsg] = useState('');
  const [autoGhostGeo, setAutoGhostGeo] = useState(() => localStorage.getItem('enzli.ghost_auto_geo') !== '0');
  const [syncedGeoLabel, setSyncedGeoLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [openBody, setOpenBody] = useState(() => localStorage.getItem('enzli.sec_vless_open') !== '0');
  const [systemWide, setSystemWide] = useState(() => localStorage.getItem('enzli.vpn_system_wide') === '1');
  const [autoConnect, setAutoConnect] = useState(() => localStorage.getItem('enzli.vpn_auto_connect') === '1');
  const [appMode, setAppMode] = useState<'all' | 'include' | 'exclude'>(() => (localStorage.getItem('enzli.vpn_app_mode') as any) || 'all');
  const [tunnelApps, setTunnelApps] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('enzli.vpn_apps') || '[]'); } catch { return []; }
  });
  const [newAppExe, setNewAppExe] = useState('');
  const [runningApps, setRunningApps] = useState<string[]>([]);
  const [showRunningPicker, setShowRunningPicker] = useState(false);

  const syncSystemProxy = async (enable: boolean, rMode = routeMode, cDoms = customDomains) => {
    const bypass = buildBypassString(rMode, cDoms);
    await invoke('set_system_vpn_proxy', { enabled: enable, httpPort: 10809, bypass }).catch(() => {});
  };

  const refreshXray = (forceCheck = false) => {
    invoke<any>('vless_status').then(s => {
      if (!s) return;
      setXray(s);
      if (s.running) {
        setProxyOn(true);
        localStorage.setItem('enzli.proxy_on', '1');
      } else if (localStorage.getItem('enzli.proxy_service') !== 'socks') {
        setProxyOn(false);
        localStorage.setItem('enzli.proxy_on', '0');
      }
      if (!s.installed) {
        setXrayNote('');
        setXrayOutdated(false);
        return;
      }
      const cacheRaw = sessionStorage.getItem('enzli.xray_upd_cache');
      if (!forceCheck && cacheRaw) {
        try {
          const c = JSON.parse(cacheRaw);
          if (Date.now() - c.ts < 600_000) {
            setXrayOutdated(Boolean(c.outdated));
            setXrayNote(String(c.note || ''));
            return;
          }
        } catch {}
      }
      invoke<any>('vless_check_update').then(u => {
        if (!u) return;
        const out = Boolean(u.outdated);
        const note = out ? `Доступно обновление: ${u.remote}` : u.remote ? `Актуальная версия (${u.remote})` : s.version ? 'Актуальная версия' : '';
        setXrayOutdated(out);
        setXrayNote(note);
        sessionStorage.setItem('enzli.xray_upd_cache', JSON.stringify({ ts: Date.now(), outdated: out, note }));
      }).catch(() => {});
    }).catch(() => {});
  };
  const api = React.useRef<any>(null);
  useEffect(() => {
    refreshXray(false);
    if (!localStorage.getItem('enzli.happ_hwid')) {
      invoke<string>('fetch_sub', { url: 'enzli://hwid' }).then(saveHwid).catch(() => {});
    }
    const reload = () => {
      setNodes(getCachedVlessNodes());
      setSubs(getCachedVlessSubs());
      setActiveNodeId(localStorage.getItem('enzli.vless_active_id') || '');
      setProxyOn(localStorage.getItem('enzli.proxy_on') === '1');
      const svc = (localStorage.getItem('enzli.proxy_service') as Svc) || 'vless';
      setService(svc);
      refreshXray(false);
    };
    const onSel = (e: any) => { if (e?.detail) api.current.startNode(e.detail); };
    const onStop = () => api.current.resetProxy();
    const onRefSub = (e: any) => { if (e?.detail?.url) api.current.importSubscriptionInput(e.detail.url, e.detail.id); };
    const events: [string, (e: any) => void][] = [
      ['enzli-vless-select', onSel], ['enzli-vless-stop', onStop], ['enzli-vless-refresh-sub', onRefSub],
      ['enzli-vless-sync', reload], ['enzli-ui-change', reload],
    ];
    const unGlobal = listen('vpn-state-changed', reload);
    events.forEach(([n, f]) => window.addEventListener(n, f));
    return () => { events.forEach(([n, f]) => window.removeEventListener(n, f)); unGlobal.then(f => f()); };
  }, []);
  const saveNodes = (list: VlessNode[]) => {
    setNodes(list); setCachedVlessNodes(list);
    window.dispatchEvent(new Event('enzli-vless-sync')); emit('vpn-state-changed').catch(() => {}); emit('vpn-state-changed').catch(() => {});
    flushSettingsNow();
  };
  const viewSource = tab === 'happ' ? 'happ' : 'v2ray';
  const tabNodes = nodes.filter(n => sourceOf(n) === viewSource);
  const tabSubs = subs.filter(s => sourceOf(s) === viewSource);

  const applyRouting = async (on: boolean, t: Svc, rm: 'ru' | 'global' | 'selected', doms: string[], ovProxy?: string) => {
    const bypass = buildBypassString(rm, doms);
    localStorage.setItem('enzli.proxy_bypass', bypass);
    const activeProxy = !on ? '' : t === 'vless' || t === 'happ' ? 'socks5://127.0.0.1:10808' : (ovProxy ?? sockAddr).trim();
    setProxy(activeProxy);
    await syncCfg({ proxy: activeProxy, proxy_bypass: bypass });
    if (on && localStorage.getItem('enzli.ghost_auto_geo') !== '0') {
      invoke<{ ip?: string; geo?: string }>('check_external_ip')
        .then(async res => {
          const cc = (res?.geo || '').trim().toLowerCase();
          if (cc) {
            await invoke('ghost_toggle', { enabled: true }).catch(() => {});
            const gp = await invoke<any>('ghost_set_geo', { preset: cc }).catch(() => null);
            if (gp?.geo_label) setSyncedGeoLabel(gp.geo_label);
          }
        })
        .catch(() => {});
    }
  };

  const startXray = async (node: VlessNode, mode: 'all' | 'include' | 'exclude', apps: string[]) => {
    const cfg = (noInsecure: boolean) => buildXrayConfig(node, 10808, { httpPort: 10809, appMode: mode, apps, routeMode, customDomains, noInsecure });
    const first = cfg(false);
    try {
      await invoke('vless_start', { configJson: first, name: node.name });
    } catch (e) {
      if (!first.includes('"allowInsecure"')) throw e;
      await invoke('vless_start', { configJson: cfg(true), name: node.name });
    }
  };

  const reloadActiveTab = async () => {
    const id = localStorage.getItem('enzli.active_tab');
    if (id) await invoke('webview_reload', { label: `tab-${id}` }).catch(() => {});
  };

  const resetProxy = async () => {
    if (busy) return;
    setBusy(true);
    try {
    await invoke('vless_stop').catch(() => {});
    await syncSystemProxy(false);
    setProxyOn(false);
    localStorage.setItem('enzli.proxy_on', '0');
    await applyRouting(false, service, routeMode, customDomains);
    refreshXray();
    window.dispatchEvent(new Event('enzli-vless-sync')); emit('vpn-state-changed').catch(() => {}); emit('vpn-state-changed').catch(() => {});
    setMsg('Прокси сброшен');
    } finally { setBusy(false); }
  };

  const startNode = async (node: VlessNode) => {
    if (busy) return;
    setBusy(true);
    const svc: Svc = sourceOf(node) === 'happ' ? 'happ' : 'vless';
    try {
      await startXray(node, appMode, tunnelApps);
      setActiveNodeId(node.id); localStorage.setItem('enzli.vless_active_id', node.id);
      setSvc(svc);
      setProxyOn(true); localStorage.setItem('enzli.proxy_on', '1');
      refreshXray();
      await applyRouting(true, svc, routeMode, customDomains);
      if (systemWide) await syncSystemProxy(true);
      await reloadActiveTab();
      setMsg(`Подключено: ${node.name}`);
      window.dispatchEvent(new Event('enzli-vless-sync')); emit('vpn-state-changed').catch(() => {}); emit('vpn-state-changed').catch(() => {});
    } catch (e: any) {
      const st = await invoke<any>('vless_status').catch(() => null);
      if (!st?.running && proxyOn && service !== 'socks') await resetProxy();
      setMsg(String(e));
    }
    setBusy(false);
  };

  const startSocks = async () => {
    if (busy) return;
    const val = sockAddr.trim();
    if (!val || !/:\d+$/.test(val.replace(/\/$/, ''))) {
      setMsg('Укажите адрес с портом, например socks5://127.0.0.1:1080');
      return;
    }
    await invoke('vless_stop').catch(() => {});
    await syncSystemProxy(false);
    setSvc('socks');
    setProxyOn(true);
    localStorage.setItem('enzli.proxy_on', '1');
    localStorage.setItem('enzli.saved_socks', val);
    await applyRouting(true, 'socks', routeMode, customDomains, val);
    refreshXray();
    window.dispatchEvent(new Event('enzli-vless-sync')); emit('vpn-state-changed').catch(() => {}); emit('vpn-state-changed').catch(() => {});
    await reloadActiveTab();
    setMsg('Прокси применён: ' + val);
  };

  const toggleMaster = async () => {
    if (busy) return;
    if (proxyOn || xray.running) return resetProxy();
    if (tab === 'socks') return startSocks();
    const node = tabNodes.find(n => n.id === activeNodeId) || tabNodes[0] || nodes.find(n => n.id === activeNodeId) || nodes[0];
    if (node) return startNode(node);
    setCardMsg('Сначала добавьте подписку или ключ сервера');
  };

  const importSubscriptionInput = async (rawInput: string, existingSubId?: string) => {
    const norm = normalizeSubscriptionInput(rawInput);
    if (norm.encryptedHapp) {
      setCardMsg('Это шифрованная ссылка только для Happ (all-wrap-01). В боте/кабинете нажмите «Другой клиент / v2rayN / Hiddify» и скопируйте ссылку https://...');
      return;
    }
    if (!norm.url && !norm.inlineText) {
      setMsg('Вставьте ссылку подписки (https://, happ://, sub://) или ключ сервера');
      return;
    }
    const source = sourceOf(getCachedVlessSubs().find(s => s.id === existingSubId)
      || { source: /^\s*happ:\/\//i.test(rawInput) || tab === 'happ' ? 'happ' as const : 'v2ray' as const });
    setBusy(true);
    try {
      if (norm.inlineText && !norm.url) {
        const parsed = parseSubscriptionText(norm.inlineText);
        if (!parsed.length) { setMsg('Не удалось распознать конфиг или ключи'); setBusy(false); return; }
        saveNodes([...parsed.map(n => ({ ...n, source })), ...getCachedVlessNodes()]);
        setSubUrl('');
        setActiveSubId('all');
        setMsg(`Добавлено серверов: ${parsed.length}`);
        setBusy(false);
        return;
      }

      const targetUrl = norm.url!;
      const rawResp = await invoke<string>('fetch_sub', { url: targetUrl, hwid: localStorage.getItem('enzli.happ_hwid') || null });
      let bodyText = rawResp;
      let respTitle = '';
      let respInfo = '';
      try {
        const j = JSON.parse(rawResp);
        if (j && typeof j.body === 'string') {
          bodyText = j.body;
          respTitle = decodeProfileTitle(j.title || '');
          respInfo = String(j.userinfo || '');
        }
      } catch {}

      const hostFallback = (() => { try { return new URL(targetUrl).hostname; } catch { return 'Подписка'; } })();
      const curSubs = getCachedVlessSubs();
      const subId = existingSubId || curSubs.find(s => s.url === targetUrl && sourceOf(s) === source)?.id || `sub-${Date.now()}`;
      const subName = respTitle || norm.hintName || curSubs.find(s => s.id === subId)?.name || hostFallback;
      const parsed = parseSubscriptionText(bodyText, { id: subId, name: subName }).map(n => ({ ...n, source }));
      if (!parsed.length) {
        setMsg('В подписке не найдено поддерживаемых серверов');
        setBusy(false);
        return;
      }

      const newSub: SavedSubscription = {
        source,
        id: subId,
        name: subName,
        url: targetUrl,
        updatedAt: Date.now(),
        userinfo: respInfo,
        nodes: parsed,
      };
      const nextSubs = curSubs.some(s => s.id === subId)
        ? curSubs.map(s => (s.id === subId ? newSub : s))
        : [newSub, ...curSubs];
      saveSubs(nextSubs);

      const curNodes = getCachedVlessNodes();
      const oldActive = curNodes.find(n => n.id === localStorage.getItem('enzli.vless_active_id'));
      if (oldActive?.subId === subId) {
        const same = parsed.find(n => n.raw === oldActive.raw);
        if (same) localStorage.setItem('enzli.vless_active_id', same.id);
        else localStorage.removeItem('enzli.vless_active_id');
      }
      const otherNodes = curNodes.filter(n => n.subId !== subId);
      saveNodes([...parsed, ...otherNodes]);
      setActiveSubId(subId);
      setSubUrl('');
      setMsg(`Подписка «${subName}»: ${parsed.length} серв.`);
    } catch (e: any) {
      setMsg(String(e));
    }
    setBusy(false);
  };

  const pasteClipboard = async () => {
    try {
      const clip = (await navigator.clipboard.readText()).trim();
      if (!clip) { setMsg('Буфер обмена пуст'); return; }
      const norm = normalizeSubscriptionInput(clip);
      if (norm.url) {
        await importSubscriptionInput(clip);
        return;
      }
      const parsed = parseSubscriptionText(norm.inlineText || clip);
      if (!parsed.length) { setMsg('В буфере нет ключей vless://, vmess://, trojan://, ss:// или JSON Happ'); return; }
      saveNodes([...parsed.map(n => ({ ...n, source: viewSource as 'v2ray' | 'happ' })), ...getCachedVlessNodes()]);
      setMsg(`Добавлено серверов: ${parsed.length}`);
    } catch { setMsg('Нет доступа к буферу'); }
  };

  const loadSub = async () => {
    if (!subUrl.trim()) return;
    await importSubscriptionInput(subUrl.trim());
  };

  const refreshAllSubs = async () => {
    if (!tabSubs.length) return;
    for (const s of tabSubs) {
      await importSubscriptionInput(s.url, s.id);
    }
    setActiveSubId('all');
    setMsg(`Обновлено подписок: ${tabSubs.length}`);
  };

  const removeSub = (id: string) => {
    saveSubs(subs.filter(s => s.id !== id));
    saveNodes(nodes.filter(n => n.subId !== id));
    if (activeSubId === id) setActiveSubId('all');
    setMsg('Подписка удалена');
  };

  const pingAll = async () => {
    const upd = [...nodes];
    for (let i = 0; i < upd.length; i++) {
      upd[i] = { ...upd[i], ping: await invoke<number>('ping_tcp', { host: upd[i].host, port: upd[i].port }).catch(() => -1) };
      setNodes([...upd]);
    }
    saveNodes(upd); setMsg('Пинг завершён');
  };

  const applyAppRulesChange = async (nextMode: 'all' | 'include' | 'exclude', nextApps: string[]) => {
    setAppMode(nextMode);
    setTunnelApps(nextApps);
    localStorage.setItem('enzli.vpn_app_mode', nextMode);
    localStorage.setItem('enzli.vpn_apps', JSON.stringify(nextApps));
    if (xray.running) {
      const node = nodes.find(n => n.id === activeNodeId) || nodes[0];
      if (node) {
        await startXray(node, nextMode, nextApps).catch(e => setMsg(String(e)));
        if (systemWide) await syncSystemProxy(true);
        refreshXray();
      }
    }
  };

  const addAppExe = (rawExe: string) => {
    const clean = rawExe.trim().replace(/^.*[\\/]/, '');
    if (!clean) return;
    const exeName = clean.toLowerCase().endsWith('.exe') ? clean : `${clean}.exe`;
    if (tunnelApps.some(a => a.toLowerCase() === exeName.toLowerCase())) return;
    applyAppRulesChange(appMode === 'all' ? 'include' : appMode, [...tunnelApps, exeName]);
    setNewAppExe('');
  };

  const handleSocks = (val: string) => {
    const m = val.trim().match(/^(https?:\/\/|socks5:\/\/)?([^:@\s]+):([^@\s]+)@(.+)$/i);
    const addr = m ? `${m[1] || 'socks5://'}${m[4]}` : val;
    if (m) { setPUser(m[2]); setPPass(m[3]); }
    setSockAddr(addr);
    localStorage.setItem('enzli.saved_socks', addr);
  };

  api.current = { startNode, resetProxy, importSubscriptionInput };

  return (
    <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => { const n = !openBody; setOpenBody(n); localStorage.setItem('enzli.sec_vless_open', n ? '1' : '0'); }}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer group"
        >
          <div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0">
            <Network className="w-3.5 h-3.5 text-(--a)" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-white flex items-center gap-1.5">
              <span className="truncate">Туннель VLESS / v2rayN и Прокси-менеджер</span>
              {openBody ? <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 text-(--a) shrink-0" />}
            </div>
            <div className="text-[11px] text-zinc-400 mt-0.5 truncate">{(proxyOn || xray.running) ? (service === 'socks' && !xray.running ? `Прокси: ${sockAddr || 'не задан'}` : `${service === 'happ' ? 'Happ' : 'VLESS'}: ${xray.active_name || '127.0.0.1:10808'}`) : 'Туннель выключен · трафик идёт напрямую'}</div>
          </div>
        </button>
        <button type="button" onClick={toggleMaster} className={`h-7 px-3 rounded text-xs font-medium cursor-pointer shrink-0 ${proxyOn ? 'bg-(--a) text-black' : 'bg-zinc-800 text-zinc-300'}`}>{proxyOn ? 'Вкл' : 'Выкл'}</button>
      </div>
      {openBody && (<>
      <div className="grid grid-cols-3 gap-2">
        {[{ id: 'vless', l: 'VLESS / v2rayN' }, { id: 'happ', l: 'Happ подписки' }, { id: 'socks', l: 'HTTP / SOCKS5' }].map(t => (
          <button key={t.id} type="button" onClick={() => { setTab(t.id as Svc); localStorage.setItem('enzli.proxy_tab', t.id); window.dispatchEvent(new Event('enzli-vless-sync')); emit('vpn-state-changed').catch(() => {}); emit('vpn-state-changed').catch(() => {}); }} className={`h-8 rounded border text-xs cursor-pointer ${tab === t.id ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>{t.l}</button>
        ))}
      </div>
      {tab !== 'socks' ? (
        <div className="space-y-2.5 pt-1">
          {tab === 'happ' && (
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-zinc-400 shrink-0">HWID</span>
              <input value={hwid} onChange={e => saveHwid(e.target.value)} spellCheck={false} className="flex-1 min-w-0 h-8 px-2.5 rounded bg-[#08080c] border border-zinc-800 focus:border-(--a) text-xs text-zinc-100 outline-none" />
              <button type="button" onClick={() => navigator.clipboard.writeText(hwid).then(() => setMsg('HWID скопирован')).catch(() => setMsg('Нет доступа к буферу'))} className="h-8 px-2.5 rounded border border-zinc-700 hover:border-(--a)/60 text-xs text-zinc-200 cursor-pointer shrink-0">Копировать</button>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {!xray.installed ? (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setCardMsg('Скачивание и распаковка Xray-core с GitHub...');
                  try {
                    const ver = await invoke<string>('vless_install');
                    refreshXray();
                    setCardMsg(`Ядро Xray ${ver} успешно установлено!`);
                  } catch (e: any) {
                    setCardMsg(`Ошибка установки: ${String(e)}`);
                  }
                  setBusy(false);
                }}
                className="h-8 px-3 rounded bg-(--a) text-black font-medium text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> {busy ? 'Установка Xray...' : 'Установить ядро Xray'}
              </button>
            ) : (
              <>
                <span
                  title={xrayNote || undefined}
                  className={`px-2.5 py-1 rounded border text-[11px] font-medium ${xrayOutdated ? 'bg-red-500/15 border-red-500/40 text-red-300' : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'}`}
                >
                  Xray-core {xray.version || 'установлен'}
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const wasRunning = xray.running;
                    setBusy(true);
                    setCardMsg('Проверка и обновление ядра Xray...');
                    try {
                      const ver = await invoke<string>('vless_install');
                      refreshXray();
                      if (wasRunning) {
                        const node = nodes.find(n => n.id === activeNodeId) || nodes[0];
                        if (node) await startNode(node);
                      }
                      setCardMsg(`Ядро Xray обновлено до ${ver}`);
                    } catch (e: any) {
                      setCardMsg(`Ошибка обновления: ${String(e)}`);
                    }
                    setBusy(false);
                  }}
                  className="h-8 px-2.5 rounded border border-zinc-700 hover:border-(--a)/60 text-xs text-zinc-200 flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} /> Обновить
                </button>
              </>
            )}
            <button type="button" onClick={pasteClipboard} className="h-8 px-2.5 rounded border border-zinc-700 hover:border-(--a)/60 text-xs text-zinc-200 flex items-center gap-1.5 cursor-pointer"><ClipboardPaste className="w-3.5 h-3.5 text-(--a)" /> Вставить ключ</button>
            
            {xray.running && <button type="button" onClick={resetProxy} className="h-8 px-2.5 rounded bg-red-500/20 border border-red-500/40 text-xs text-red-300 flex items-center gap-1 cursor-pointer"><PowerOff className="w-3 h-3" /> Стоп</button>}
          </div>
          {cardMsg && (
            <div className={`px-2.5 py-1.5 rounded border text-[11px] ${cardMsg.startsWith('Ошибка') ? 'bg-red-500/10 border-red-500/40 text-red-300' : 'bg-(--a)/10 border-(--a)/40 text-(--a)'}`}>
              {cardMsg}
            </div>
          )}
          {(() => {
            const curNode = tabNodes.find(x => x.id === activeNodeId);
            if (!curNode) return null;
            const isRun = xray.running;
            return (
              <div className="px-3 py-2 rounded-lg bg-(--a)/12 border border-(--a)/40 flex items-center justify-between gap-2.5">
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] uppercase tracking-wider text-(--a) font-semibold">
                    {isRun ? '● Активный сервер' : '○ Выбранный сервер'}
                  </div>
                  <div className="text-xs font-semibold text-white truncate mt-0.5">{curNode.name}</div>
                </div>
                <div className="text-[10px] font-mono text-zinc-400 shrink-0 text-right">
                  <div className="uppercase text-(--a)">{curNode.proto}</div>
                  <div>{curNode.host}:{curNode.port}</div>
                </div>
              </div>
            );
          })()}

          <div className="flex gap-2">
            <input
              value={subUrl}
              onChange={e => setSubUrl(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') loadSub(); }}
              placeholder={tab === 'happ' ? 'happ://, sub://, https:// или JSON Happ' : 'Ключ vless://, vmess://, trojan://, ss:// или ссылка подписки'}
              className="flex-1 h-8 px-2.5 rounded bg-[#08080c] border border-zinc-800 focus:border-(--a) text-xs text-zinc-100 outline-none"
            />
            <button type="button" disabled={busy} onClick={loadSub} className="h-8 px-3 rounded bg-(--a) text-black font-semibold text-xs flex items-center gap-1.5 cursor-pointer shrink-0">
              <Plus className="w-3.5 h-3.5" /> Добавить
            </button>
            {tabSubs.length > 0 && (
              <button type="button" disabled={busy} onClick={refreshAllSubs} title="Обновить все сохранённые подписки" className="h-8 px-2.5 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 flex items-center gap-1 cursor-pointer shrink-0">
                <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2 pt-1">
          <div className="grid grid-cols-3 gap-2">
            <input value={sockAddr} onChange={e => handleSocks(e.target.value)} placeholder="socks5://user:pass@127.0.0.1:1080" className="h-8 px-2.5 rounded bg-[#08080c] border border-zinc-800 text-xs text-zinc-100 outline-none" />
            <input value={pUser} onChange={e => setPUser(e.target.value)} placeholder="Логин (опц.)" className="h-8 px-2.5 rounded bg-[#08080c] border border-zinc-800 text-xs text-zinc-100 outline-none" />
            <input type="password" value={pPass} onChange={e => setPPass(e.target.value)} placeholder="Пароль (опц.)" className="h-8 px-2.5 rounded bg-[#08080c] border border-zinc-800 text-xs text-zinc-100 outline-none" />
          </div>
          <button type="button" onClick={startSocks} className="h-7 px-3 rounded bg-(--a) text-black font-medium text-xs cursor-pointer">Проверить и применить прокси</button>
        </div>
      )}
      <button type="button" disabled={busy} onClick={resetProxy} className="h-8 px-3 rounded border border-zinc-700 hover:border-(--a)/60 text-xs text-zinc-200 cursor-pointer disabled:opacity-50">Сбросить прокси</button>
      <div className="pt-3 border-t border-zinc-800/80 space-y-2">
        <div className="text-xs font-medium text-white">Маршрутизация трафика (Routing)</div>
        <div className="grid grid-cols-3 gap-2">
          {[{ id: 'ru', t: 'РФ (Bypass RU)', d: '.ru, Госуслуги, банки и ВК напрямую' }, { id: 'global', t: 'Весь трафик', d: 'Весь интернет через туннель' }, { id: 'selected', t: 'Выбранные сайты', d: 'Только указанные домены через прокси' }].map(r => (
            <button key={r.id} type="button" onClick={async () => { setRouteMode(r.id as any); localStorage.setItem('enzli.route_mode', r.id); if (proxyOn) await applyRouting(true, service, r.id as any, customDomains); setMsg(`Маршрут: ${r.t}`); }} className={`p-2 rounded border text-left cursor-pointer ${routeMode === r.id ? 'border-(--a) bg-(--a)/15 text-white' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>
              <div className="text-xs font-medium">{r.t}</div><div className="text-[10px] opacity-75 mt-0.5">{r.d}</div>
            </button>
          ))}
        </div>
        {routeMode === 'selected' && (
          <div className="p-2.5 rounded bg-[#08080c] border border-zinc-800 space-y-2">
            <div className="flex gap-2">
              <input value={newDomain} onChange={e => setNewDomain(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && newDomain.trim()) { const nx = [...customDomains, newDomain.trim()]; setCustomDomains(nx); localStorage.setItem('enzli.route_domains', JSON.stringify(nx)); setNewDomain(''); if (proxyOn) applyRouting(true, service, 'selected', nx); } }} placeholder="youtube.com или discord.com" className="sm:col-span-6 h-7 px-2.5 rounded-md bg-[#0c0c12] border border-zinc-800 focus:border-(--a) text-xs text-zinc-100 outline-none" />
              <button type="button" onClick={() => { if (!newDomain.trim()) return; const nx = [...customDomains, newDomain.trim()]; setCustomDomains(nx); localStorage.setItem('enzli.route_domains', JSON.stringify(nx)); setNewDomain(''); if (proxyOn) applyRouting(true, service, 'selected', nx); }} className="h-7 px-2.5 rounded bg-(--a) text-black font-medium text-xs flex items-center gap-1 cursor-pointer"><Plus className="w-3 h-3" /> Добавить</button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {customDomains.map((d, idx) => (
                <span key={`${d}-${idx}`} className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#0c0c12] border border-zinc-800 text-xs text-zinc-200">{d}<button type="button" onClick={() => { const nx = customDomains.filter((_, i) => i !== idx); setCustomDomains(nx); localStorage.setItem('enzli.route_domains', JSON.stringify(nx)); if (proxyOn) applyRouting(true, service, 'selected', nx); }} className="text-zinc-500 hover:text-red-400 cursor-pointer">×</button></span>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="pt-3 border-t border-zinc-800/80 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-medium text-white">Работать вне браузера (на всю систему)</div>
            <div className="text-[11px] text-zinc-400">
              {systemWide && proxyOn && service !== 'socks'
                ? 'Системный прокси Windows активен (127.0.0.1:10809) · авто-сброс при выходе'
                : 'Направляет трафик программ Windows (Discord, Telegram, Steam) через VPN'}
            </div>
          </div>
          <button
            type="button"
            onClick={async () => {
              const next = !systemWide;
              setSystemWide(next);
              localStorage.setItem('enzli.vpn_system_wide', next ? '1' : '0');
              if (!next || (xray.running && service !== 'socks')) await syncSystemProxy(next);
              setMsg(next ? 'Системный VPN (вне браузера) включён' : 'Системный VPN отключён');
            }}
            className={`h-7 px-3 rounded text-xs font-medium cursor-pointer shrink-0 ${systemWide ? 'bg-(--a) text-black' : 'bg-zinc-800 text-zinc-300'}`}
          >
            {systemWide ? 'Вкл' : 'Выкл'}
          </button>
        </div>

        {tab !== 'socks' && (
          <div className="p-2.5 rounded-lg bg-[#08080c] border border-zinc-800/90 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-zinc-300">Туннелирование приложений (.exe)</span>
              <div className="flex gap-1">
                {[
                  { id: 'all', l: 'Все' },
                  { id: 'include', l: 'Только выбранные' },
                  { id: 'exclude', l: 'Кроме выбранных' },
                ].map(m => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => applyAppRulesChange(m.id as any, tunnelApps)}
                    className={`h-6 px-2 rounded border text-[10.5px] cursor-pointer ${appMode === m.id ? 'border-(--a) bg-(--a)/20 text-white font-medium' : 'border-zinc-800 bg-[#0c0c12] text-zinc-400'}`}
                  >
                    {m.l}
                  </button>
                ))}
              </div>
            </div>
            {appMode !== 'all' && (
              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap gap-1">
                  {['Discord.exe', 'Telegram.exe', 'steam.exe', 'Spotify.exe', 'obs64.exe'].map(preset => {
                    const added = tunnelApps.some(a => a.toLowerCase() === preset.toLowerCase());
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => added ? applyAppRulesChange(appMode, tunnelApps.filter(a => a.toLowerCase() !== preset.toLowerCase())) : addAppExe(preset)}
                        className={`h-6 px-2 rounded border text-[10.5px] cursor-pointer ${added ? 'border-(--a) bg-(--a)/20 text-white' : 'border-zinc-800 bg-[#0c0c12] text-zinc-400 hover:text-zinc-200'}`}
                      >
                        {added ? '✓ ' : '+ '}{preset}
                      </button>
                    );
                  })}
                </div>

                <div className="space-y-1.5">
                  <div className="flex gap-1.5">
                    <input
                      value={newAppExe}
                      onChange={e => setNewAppExe(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') addAppExe(newAppExe); }}
                      placeholder="Имя процесса, например Discord.exe"
                      className="flex-1 h-7 px-2.5 rounded-md bg-[#0c0c12] border border-zinc-800 focus:border-(--a) text-xs text-zinc-100 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => addAppExe(newAppExe)}
                      className="h-7 px-3 rounded-md bg-(--a) text-black font-semibold text-[11px] cursor-pointer shrink-0"
                    >
                      Добавить
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={async () => {
                        const picked = await invoke<string | null>('pick_app_exe').catch(() => null);
                        if (picked) addAppExe(picked);
                      }}
                      className="h-7 px-2.5 rounded-md border border-zinc-800 hover:border-(--a)/60 bg-[#0c0c12] text-[11px] text-zinc-200 cursor-pointer"
                    >
                      Обзор .exe
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!showRunningPicker) {
                          const list = await invoke<string[]>('list_running_apps').catch(() => []);
                          setRunningApps(list);
                        }
                        setShowRunningPicker(v => !v);
                      }}
                      className="h-7 px-2.5 rounded-md border border-zinc-800 hover:border-(--a)/60 bg-[#0c0c12] text-[11px] text-zinc-200 cursor-pointer"
                    >
                      Запущенные процессы
                    </button>
                  </div>
                </div>

                {showRunningPicker && runningApps.length > 0 && (
                  <div className="max-h-28 overflow-y-auto flex flex-wrap gap-1 p-1.5 rounded bg-[#0c0c12] border border-zinc-800">
                    {runningApps.map(exe => (
                      <button
                        key={exe}
                        type="button"
                        onClick={() => addAppExe(exe)}
                        className="px-2 py-0.5 rounded bg-zinc-900 hover:bg-(--a)/20 border border-zinc-800 text-[10.5px] text-zinc-300 cursor-pointer"
                      >
                        + {exe}
                      </button>
                    ))}
                  </div>
                )}

                {tunnelApps.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {tunnelApps.map((appName, idx) => (
                      <span key={`${appName}-${idx}`} className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#0c0c12] border border-(--a)/40 text-xs text-white">
                        {appName}
                        <button
                          type="button"
                          onClick={() => applyAppRulesChange(appMode, tunnelApps.filter((_, i) => i !== idx))}
                          className="text-zinc-400 hover:text-red-400 cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="pt-2.5 border-t border-zinc-800/80 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-medium text-white">Авто-гео Ghost Identity под прокси</div>
          <div className="text-[11px] text-zinc-400 truncate">
            {syncedGeoLabel ? `Синхронизировано: ${syncedGeoLabel}` : 'Подбирает часовой пояс и координаты под страну узла'}
          </div>
        </div>
        <button
          type="button"
          onClick={() => { const n = !autoGhostGeo; setAutoGhostGeo(n); localStorage.setItem('enzli.ghost_auto_geo', n ? '1' : '0'); }}
          className={`h-7 px-3 rounded text-xs font-medium cursor-pointer shrink-0 ${autoGhostGeo ? 'bg-(--a) text-black' : 'bg-zinc-800 text-zinc-300'}`}
        >
          {autoGhostGeo ? 'Вкл' : 'Выкл'}
        </button>
      </div>
      </>)}
    </div>
  );
}
