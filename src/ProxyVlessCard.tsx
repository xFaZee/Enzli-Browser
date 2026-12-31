import React, { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Activity, ClipboardPaste, Download, Play, Plus, RefreshCw, Square, Trash2 } from 'lucide-react';
import { VlessNode, buildBypassString, buildXrayConfig, parseSubscriptionText } from './vless';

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
  const [tab, setTab] = useState<'vless' | 'socks'>(() => (localStorage.getItem('enzli.proxy_tab') as any) || 'vless');
  const [routeMode, setRouteMode] = useState<'ru' | 'global' | 'selected'>(() => (localStorage.getItem('enzli.route_mode') as any) || 'ru');
  const [customDomains, setCustomDomains] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('enzli.route_domains') || '[]'); } catch { return []; } });
  const [newDomain, setNewDomain] = useState('');
  const [nodes, setNodes] = useState<VlessNode[]>(() => { try { return JSON.parse(localStorage.getItem('enzli.vless_nodes') || '[]'); } catch { return []; } });
  const [activeNodeId, setActiveNodeId] = useState(() => localStorage.getItem('enzli.vless_active_id') || '');
  const [subUrl, setSubUrl] = useState(() => localStorage.getItem('enzli.vless_sub') || '');
  const [xray, setXray] = useState<{ installed: boolean; running: boolean; version: string; active_name: string }>({ installed: false, running: false, version: '', active_name: '' });
  const [xrayNote, setXrayNote] = useState('');
  const [xrayOutdated, setXrayOutdated] = useState(false);
  const [cardMsg, setCardMsg] = useState('');
  const [autoGhostGeo, setAutoGhostGeo] = useState(() => localStorage.getItem('enzli.ghost_auto_geo') !== '0');
  const [syncedGeoLabel, setSyncedGeoLabel] = useState('');
  const [busy, setBusy] = useState(false);

  const refreshXray = () => {
    invoke<any>('vless_status').then(s => {
      if (!s) return;
      setXray(s);
      if (s.installed) {
        invoke<any>('vless_check_update').then(u => {
          if (!u) return;
          setXrayOutdated(Boolean(u.outdated));
          if (u.outdated) setXrayNote(`Доступно обновление: ${u.remote}`);
          else if (u.remote) setXrayNote(`Актуальная версия (${u.remote})`);
          else if (s.version) setXrayNote('Актуальная версия');
        }).catch(() => {});
      } else {
        setXrayNote('');
        setXrayOutdated(false);
      }
    }).catch(() => {});
  };
  useEffect(() => { refreshXray(); }, []);
  const saveNodes = (list: VlessNode[]) => { setNodes(list); localStorage.setItem('enzli.vless_nodes', JSON.stringify(list)); };

  const applyRouting = async (on: boolean, t: 'vless' | 'socks', rm: 'ru' | 'global' | 'selected', doms: string[], ovProxy?: string) => {
    const bypass = buildBypassString(rm, doms);
    localStorage.setItem('enzli.proxy_bypass', bypass);
    const rawSocks = (ovProxy ?? proxy).trim();
    const activeProxy = !on ? '' : t === 'vless' ? 'socks5://127.0.0.1:10808' : rawSocks;
    if (!on && rawSocks) {
      localStorage.setItem('enzli.saved_socks', rawSocks);
      setProxy('');
    }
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

  const startNode = async (node: VlessNode) => {
    setBusy(true);
    try {
      await invoke('vless_start', { configJson: buildXrayConfig(node, 10808), name: node.name });
      setActiveNodeId(node.id); localStorage.setItem('enzli.vless_active_id', node.id);
      setProxyOn(true); localStorage.setItem('enzli.proxy_on', '1');
      refreshXray();
      await applyRouting(true, 'vless', routeMode, customDomains, 'socks5://127.0.0.1:10808');
      setMsg(`Подключено: ${node.name}`);
    } catch (e: any) { setMsg(String(e)); }
    setBusy(false);
  };

  const toggleMaster = async () => {
    const next = !proxyOn;
    setProxyOn(next); localStorage.setItem('enzli.proxy_on', next ? '1' : '0');
    if (next && tab === 'vless') {
      const node = nodes.find(n => n.id === activeNodeId) || nodes[0];
      if (node) { await startNode(node); return; }
    } else if (!next && xray.running) {
      await invoke('vless_stop').catch(() => {}); refreshXray();
    }
    await applyRouting(next, tab, routeMode, customDomains);
    setMsg(next ? 'Прокси включён' : 'Прокси выключен');
  };

  const pasteClipboard = async () => {
    try {
      const parsed = parseSubscriptionText(await navigator.clipboard.readText());
      if (!parsed.length) { setMsg('В буфере нет ключей vless://, vmess://, trojan:// или ss://'); return; }
      saveNodes([...parsed, ...nodes]); setMsg(`Добавлено узлов: ${parsed.length}`);
    } catch { setMsg('Нет доступа к буферу'); }
  };

  const loadSub = async () => {
    if (!subUrl.trim()) return;
    setBusy(true); localStorage.setItem('enzli.vless_sub', subUrl.trim());
    try {
      const parsed = parseSubscriptionText(await invoke<string>('fetch_sub', { url: subUrl.trim() }));
      if (!parsed.length) setMsg('Подписка пуста');
      else { saveNodes(parsed); setMsg(`Загружено серверов: ${parsed.length}`); }
    } catch (e: any) { setMsg(String(e)); }
    setBusy(false);
  };

  const pingAll = async () => {
    const upd = [...nodes];
    for (let i = 0; i < upd.length; i++) {
      upd[i] = { ...upd[i], ping: await invoke<number>('ping_tcp', { host: upd[i].host, port: upd[i].port }).catch(() => -1) };
      setNodes([...upd]);
    }
    saveNodes(upd); setMsg('Пинг завершён');
  };

  const handleSocks = (val: string) => {
    const m = val.trim().match(/^(https?:\/\/|socks5:\/\/)?([^:@\s]+):([^@\s]+)@(.+)$/i);
    if (m) { setPUser(m[2]); setPPass(m[3]); setProxy(`${m[1] || 'socks5://'}${m[4]}`); }
    else setProxy(val);
  };

  return (
    <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-xs font-semibold text-white">Туннель VLESS / v2rayN и Прокси-менеджер</div>
          <div className="text-[11px] text-zinc-400 mt-0.5">{proxyOn ? (tab === 'vless' ? `VLESS: ${xray.active_name || '127.0.0.1:10808'}` : `Прокси: ${proxy || 'не задан'}`) : 'Туннель выключен · трафик идёт напрямую'}</div>
        </div>
        <button type="button" onClick={toggleMaster} className={`h-7 px-3 rounded text-xs font-medium cursor-pointer ${proxyOn ? 'bg-(--a) text-black' : 'bg-zinc-800 text-zinc-300'}`}>{proxyOn ? 'Вкл' : 'Выкл'}</button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {[{ id: 'vless', l: 'VLESS / VMess / Trojan (v2rayN)' }, { id: 'socks', l: 'HTTP / SOCKS5 прокси' }].map(t => (
          <button key={t.id} type="button" onClick={() => { setTab(t.id as any); localStorage.setItem('enzli.proxy_tab', t.id); }} className={`h-8 rounded border text-xs cursor-pointer ${tab === t.id ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>{t.l}</button>
        ))}
      </div>
      {tab === 'vless' ? (
        <div className="space-y-2.5 pt-1">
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
            {nodes.length > 0 && <button type="button" onClick={pingAll} className="h-8 px-2.5 rounded border border-zinc-700 text-xs text-zinc-300 flex items-center gap-1 cursor-pointer"><Activity className="w-3.5 h-3.5" /> Пинг</button>}
            {xray.running && <button type="button" onClick={async () => { await invoke('vless_stop').catch(() => {}); refreshXray(); setProxyOn(false); localStorage.setItem('enzli.proxy_on', '0'); await applyRouting(false, 'vless', routeMode, customDomains); setMsg('Xray остановлен'); }} className="h-8 px-2.5 rounded bg-red-500/20 border border-red-500/40 text-xs text-red-300 flex items-center gap-1 cursor-pointer"><Square className="w-3 h-3" /> Стоп</button>}
          </div>
          {cardMsg && (
            <div className={`px-2.5 py-1.5 rounded border text-[11px] ${cardMsg.startsWith('Ошибка') ? 'bg-red-500/10 border-red-500/40 text-red-300' : 'bg-(--a)/10 border-(--a)/40 text-(--a)'}`}>
              {cardMsg}
            </div>
          )}
          <div className="flex gap-2">
            <input value={subUrl} onChange={e => setSubUrl(e.target.value)} placeholder="URL подписки v2rayN (https://...)" className="flex-1 h-8 px-2.5 rounded bg-[#08080c] border border-zinc-800 text-xs text-zinc-100 outline-none" />
            <button type="button" disabled={busy} onClick={loadSub} className="h-8 px-3 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 flex items-center gap-1.5 cursor-pointer"><RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} /> Подписка</button>
          </div>
          {nodes.length > 0 && (
            <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
              {nodes.map(n => {
                const isAct = xray.running && activeNodeId === n.id;
                return (
                  <div key={n.id} className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border text-xs ${isAct ? 'border-(--a) bg-(--a)/15 text-white' : 'border-zinc-800 bg-[#08080c] text-zinc-300'}`}>
                    <div className="min-w-0 flex-1"><div className="truncate font-medium">{n.name}</div><div className="text-[10px] text-zinc-500 uppercase">{n.proto} · {n.host}:{n.port}</div></div>
                    {typeof n.ping === 'number' && <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${n.ping < 0 ? 'text-red-400' : n.ping < 120 ? 'text-emerald-400' : 'text-amber-300'}`}>{n.ping < 0 ? 'Таймаут' : `${n.ping} мс`}</span>}
                    <button type="button" disabled={busy} onClick={() => startNode(n)} className="h-6 px-2 rounded bg-(--a) text-black font-medium text-[11px] flex items-center gap-1 cursor-pointer shrink-0"><Play className="w-3 h-3" /> {isAct ? 'Активен' : 'Выбрать'}</button>
                    <button type="button" onClick={() => saveNodes(nodes.filter(x => x.id !== n.id))} className="p-1 text-zinc-500 hover:text-red-400 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2 pt-1">
          <div className="grid grid-cols-3 gap-2">
            <input value={proxy} onChange={e => handleSocks(e.target.value)} placeholder="socks5://user:pass@127.0.0.1:1080" className="h-8 px-2.5 rounded bg-[#08080c] border border-zinc-800 text-xs text-zinc-100 outline-none" />
            <input value={pUser} onChange={e => setPUser(e.target.value)} placeholder="Логин (опц.)" className="h-8 px-2.5 rounded bg-[#08080c] border border-zinc-800 text-xs text-zinc-100 outline-none" />
            <input type="password" value={pPass} onChange={e => setPPass(e.target.value)} placeholder="Пароль (опц.)" className="h-8 px-2.5 rounded bg-[#08080c] border border-zinc-800 text-xs text-zinc-100 outline-none" />
          </div>
          <button type="button" onClick={async () => {
            const val = proxy.trim();
            if (!val || !/:\d+$/.test(val.replace(/\/$/, ''))) {
              setMsg('Укажите адрес с портом, например socks5://127.0.0.1:10808');
              return;
            }
            setProxyOn(true);
            localStorage.setItem('enzli.proxy_on', '1');
            localStorage.setItem('enzli.saved_socks', val);
            await applyRouting(true, 'socks', routeMode, customDomains, val);
            setMsg('Прокси применён: ' + val);
          }} className="h-7 px-3 rounded bg-(--a) text-black font-medium text-xs cursor-pointer">Проверить и применить прокси</button>
        </div>
      )}
      <div className="pt-3 border-t border-zinc-800/80 space-y-2">
        <div className="text-xs font-medium text-white">Маршрутизация трафика (Routing)</div>
        <div className="grid grid-cols-3 gap-2">
          {[{ id: 'ru', t: 'РФ (Bypass RU)', d: '.ru, Госуслуги, банки и ВК напрямую' }, { id: 'global', t: 'Весь трафик', d: 'Весь интернет через туннель' }, { id: 'selected', t: 'Выбранные сайты', d: 'Только указанные домены через прокси' }].map(r => (
            <button key={r.id} type="button" onClick={async () => { setRouteMode(r.id as any); localStorage.setItem('enzli.route_mode', r.id); if (proxyOn) await applyRouting(true, tab, r.id as any, customDomains); setMsg(`Маршрут: ${r.t}`); }} className={`p-2 rounded border text-left cursor-pointer ${routeMode === r.id ? 'border-(--a) bg-(--a)/15 text-white' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>
              <div className="text-xs font-medium">{r.t}</div><div className="text-[10px] opacity-75 mt-0.5">{r.d}</div>
            </button>
          ))}
        </div>
        {routeMode === 'selected' && (
          <div className="p-2.5 rounded bg-[#08080c] border border-zinc-800 space-y-2">
            <div className="flex gap-2">
              <input value={newDomain} onChange={e => setNewDomain(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && newDomain.trim()) { const nx = [...customDomains, newDomain.trim()]; setCustomDomains(nx); localStorage.setItem('enzli.route_domains', JSON.stringify(nx)); setNewDomain(''); if (proxyOn) applyRouting(true, tab, 'selected', nx); } }} placeholder="youtube.com или discord.com" className="flex-1 h-7 px-2.5 rounded bg-[#0c0c12] border border-zinc-800 text-xs text-zinc-100 outline-none" />
              <button type="button" onClick={() => { if (!newDomain.trim()) return; const nx = [...customDomains, newDomain.trim()]; setCustomDomains(nx); localStorage.setItem('enzli.route_domains', JSON.stringify(nx)); setNewDomain(''); if (proxyOn) applyRouting(true, tab, 'selected', nx); }} className="h-7 px-2.5 rounded bg-(--a) text-black font-medium text-xs flex items-center gap-1 cursor-pointer"><Plus className="w-3 h-3" /> Добавить</button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {customDomains.map((d, idx) => (
                <span key={`${d}-${idx}`} className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#0c0c12] border border-zinc-800 text-xs text-zinc-200">{d}<button type="button" onClick={() => { const nx = customDomains.filter((_, i) => i !== idx); setCustomDomains(nx); localStorage.setItem('enzli.route_domains', JSON.stringify(nx)); if (proxyOn) applyRouting(true, tab, 'selected', nx); }} className="text-zinc-500 hover:text-red-400 cursor-pointer">×</button></span>
              ))}
            </div>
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
    </div>
  );
}
