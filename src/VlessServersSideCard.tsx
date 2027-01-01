import React, { useEffect, useMemo, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { Activity, Globe2, Play, RefreshCw, Search, Trash2, PowerOff } from 'lucide-react';
import { SavedSubscription, VlessNode, getCachedVlessNodes, getCachedVlessSubs, pingNodesBatch, setCachedVlessNodes, setCachedVlessSubs, sourceOf } from './vless';
import { flushSettingsNow } from './settingsStore';

const COUNTRY_RULES: Array<{ code: string; label: string; re: RegExp }> = [
  { code: 'AT', label: '🇦🇹 Австрия', re: /(^|[^a-zа-я])(at|austria|австри[яию]|vienna|вена)([^a-zа-я]|$)/i },
  { code: 'NL', label: '🇳🇱 Нидерланды', re: /(^|[^a-zа-я])(nl|netherlands|holland|нидерланд\w*|голланди\w*|amsterdam|амстердам)([^a-zа-я]|$)/i },
  { code: 'DE', label: '🇩🇪 Германия', re: /(^|[^a-zа-я])(de|germany|германи[яию]|frankfurt|франкфурт|berlin)([^a-zа-я]|$)/i },
  { code: 'FI', label: '🇫🇮 Финляндия', re: /(^|[^a-zа-я])(fi|finland|финлянди[яию]|helsinki|хельсинки)([^a-zа-я]|$)/i },
  { code: 'PL', label: '🇵🇱 Польша', re: /(^|[^a-zа-я])(pl|poland|польш[аеу]|warsaw|варшав\w*)([^a-zа-я]|$)/i },
  { code: 'US', label: '🇺🇸 США', re: /(^|[^a-zа-я])(us|usa|united states|сша|америк\w*|new york|ashburn|dallas|los angeles)([^a-zа-я]|$)/i },
  { code: 'UK', label: '🇬🇧 Британия', re: /(^|[^a-zа-я])(uk|gb|britain|england|великобритани\w*|британи\w*|англия|london|лондон)([^a-zа-я]|$)/i },
  { code: 'FR', label: '🇫🇷 Франция', re: /(^|[^a-zа-я])(fr|france|франци[яию]|paris|париж)([^a-zа-я]|$)/i },
  { code: 'CH', label: '🇨🇭 Швейцария', re: /(^|[^a-zа-я])(ch|switzerland|швейцари[яию]|zurich|цюрих)([^a-zа-я]|$)/i },
  { code: 'SE', label: '🇸🇪 Швеция', re: /(^|[^a-zа-я])(se|sweden|швеци[яию]|stockholm|стокгольм)([^a-zа-я]|$)/i },
  { code: 'TR', label: '🇹🇷 Турция', re: /(^|[^a-zа-я])(tr|turkey|turkiye|турци[яию]|istanbul|стамбул)([^a-zа-я]|$)/i },
  { code: 'LV', label: '🇱🇻 Латвия', re: /(^|[^a-zа-я])(lv|latvia|латви[яию]|riga|рига)([^a-zа-я]|$)/i },
  { code: 'EE', label: '🇪🇪 Эстония', re: /(^|[^a-zа-я])(ee|estonia|эстони[яию]|tallinn|таллин)([^a-zа-я]|$)/i },
  { code: 'KZ', label: '🇰🇿 Казахстан', re: /(^|[^a-zа-я])(kz|kazakhstan|казахстан\w*|almaty|алмат\w*)([^a-zа-я]|$)/i },
  { code: 'JP', label: '🇯🇵 Япония', re: /(^|[^a-zа-я])(jp|japan|япони[яию]|tokyo|токио)([^a-zа-я]|$)/i },
  { code: 'SG', label: '🇸🇬 Сингапур', re: /(^|[^a-zа-я])(sg|singapore|сингапур\w*)([^a-zа-я]|$)/i },
];

function detectCountry(name: string): { code: string; label: string } {
  for (const r of COUNTRY_RULES) {
    if (r.re.test(name)) return { code: r.code, label: r.label };
  }
  return { code: 'OTHER', label: '🌐 Прочие' };
}

export function VlessServersSideCard() {
  const [nodes, setNodes] = useState<VlessNode[]>(getCachedVlessNodes);
  const [subs, setSubs] = useState<SavedSubscription[]>(getCachedVlessSubs);
  const [activeNodeId, setActiveNodeId] = useState(() => localStorage.getItem('enzli.vless_active_id') || '');
  const [running, setRunning] = useState(false);
  const [activeSubId, setActiveSubId] = useState('all');
  const [countryFilter, setCountryFilter] = useState('ALL');
  const [catFilter, setCatFilter] = useState<'all' | 'auto' | 'yt' | 'reality' | 'wl' | 'fast'>('all');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [renderLimit, setRenderLimit] = useState(35);
  const [tab, setTab] = useState(() => localStorage.getItem('enzli.proxy_tab') || 'vless');
  const source = tab === 'happ' ? 'happ' : 'v2ray';
  const srcNodes = useMemo(() => nodes.filter(n => sourceOf(n) === source), [nodes, source]);
  const srcSubs = subs.filter(s => sourceOf(s) === source);
  useEffect(() => { setActiveSubId('all'); setCountryFilter('ALL'); setRenderLimit(35); }, [source]);

  const syncFromStorage = () => {
    setTab(localStorage.getItem('enzli.proxy_tab') || 'vless');
    setNodes(getCachedVlessNodes());
    setSubs(getCachedVlessSubs());
    setActiveNodeId(localStorage.getItem('enzli.vless_active_id') || '');
    invoke<any>('vless_status').then(s => { if (s) setRunning(Boolean(s.running)); }).catch(() => {});
  };

  useEffect(() => {
    syncFromStorage();
    const unGlobal = listen('vpn-state-changed', syncFromStorage);
    window.addEventListener('enzli-vless-sync', syncFromStorage);
    window.addEventListener('enzli-ui-change', syncFromStorage);
    const pollStatus = () => {
      setActiveNodeId(localStorage.getItem('enzli.vless_active_id') || '');
      invoke<any>('vless_status').then(s => { if (s) setRunning(Boolean(s.running)); }).catch(() => {});
    };
    const id = setInterval(pollStatus, 4000);
    return () => {
      window.removeEventListener('enzli-vless-sync', syncFromStorage);
      unGlobal.then(f => f());
      window.removeEventListener('enzli-ui-change', syncFromStorage);
      clearInterval(id);
    };
  }, []);

  const selectNode = (n: VlessNode) => {
    setActiveNodeId(n.id);
    localStorage.setItem('enzli.vless_active_id', n.id);
    window.dispatchEvent(new CustomEvent('enzli-vless-select', { detail: n }));
  };

  const stopTunnel = () => window.dispatchEvent(new Event('enzli-vless-stop'));

  const commit = (nextNodes: VlessNode[], nextSubs?: SavedSubscription[]) => {
    const activeId = localStorage.getItem('enzli.vless_active_id');
    if (activeId && !nextNodes.some(n => n.id === activeId)) {
      localStorage.removeItem('enzli.vless_active_id');
      setActiveNodeId('');
    }
    if (nextSubs) { setSubs(nextSubs); setCachedVlessSubs(nextSubs); }
    setNodes(nextNodes);
    setCachedVlessNodes(nextNodes);
    window.dispatchEvent(new Event('enzli-vless-sync'));
    flushSettingsNow();
  };

  const removeNode = (id: string) => commit(getCachedVlessNodes().filter(x => x.id !== id));

  const removeSelectedSub = () => {
    if (activeSubId === 'all' || activeSubId === 'manual') return;
    commit(
      getCachedVlessNodes().filter(n => n.subId !== activeSubId),
      getCachedVlessSubs().filter(s => s.id !== activeSubId),
    );
    setActiveSubId('all');
  };

  const subScoped = useMemo(() => srcNodes.filter(n => {
    if (activeSubId === 'manual') return !n.subId;
    if (activeSubId !== 'all') return n.subId === activeSubId;
    return true;
  }), [srcNodes, activeSubId]);

  const countries = useMemo(() => {
    const map = new Map<string, { code: string; label: string; count: number }>();
    for (const n of subScoped) {
      const c = detectCountry(n.name);
      const cur = map.get(c.code);
      if (cur) cur.count += 1;
      else map.set(c.code, { ...c, count: 1 });
    }
    return [...map.values()].sort((a, b) => (a.code === 'OTHER' ? 1 : b.code === 'OTHER' ? -1 : b.count - a.count));
  }, [subScoped]);

  const filtered = useMemo(() => subScoped.filter(n => {
    if (countryFilter !== 'ALL' && detectCountry(n.name).code !== countryFilter) return false;
    const low = n.name.toLowerCase();
    if (catFilter === 'auto' && !/(авто|auto|best|optimal|баланс)/i.test(low)) return false;
    if (catFilter === 'yt' && !/(youtube|yt|netflix|stream|4k|видео|ютуб)/i.test(low)) return false;
    if (catFilter === 'reality' && !/(reality|vision|xtls|tls)/i.test(low + ' ' + n.raw.toLowerCase())) return false;
    if (catFilter === 'wl' && !/(бел[ыоа]\w*|whitelist|white\s*list|\bwl\b|обход|bypass|\bрф\b|\bru\b|росси[яию])/i.test(low)) return false;
    if (catFilter === 'fast' && !(typeof n.ping === 'number' && n.ping > 0 && n.ping < 110)) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      if (!low.includes(q) && !n.host.toLowerCase().includes(q)) return false;
    }
    return true;
  }), [subScoped, countryFilter, catFilter, search]);

  const visibleSlice = useMemo(() => filtered.slice(0, renderLimit), [filtered, renderLimit]);

  const pingVisible = async () => {
    if (busy || !filtered.length) return;
    setBusy(true);
    const targets = filtered.slice(0, renderLimit);
    const results = new Map<string, number>();
    for (let i = 0; i < targets.length; i += 8) {
      const chunk = targets.slice(i, i + 8);
      await Promise.all(
        chunk.map(async item => {
          const ms = await invoke<number>('ping_tcp', { host: item.host, port: item.port }).catch(() => -1);
          results.set(item.id, ms);
        })
      );
      setNodes(prev => prev.map(n => (results.has(n.id) ? { ...n, ping: results.get(n.id) } : n)));
    }
    const finalNodes = getCachedVlessNodes().map(n => (results.has(n.id) ? { ...n, ping: results.get(n.id) } : n));
    setCachedVlessNodes(finalNodes);
    setBusy(false);
  };

  if (tab === 'socks' || (srcNodes.length === 0 && srcSubs.length === 0)) return null;
  const selectedSubObj = subs.find(s => s.id === activeSubId);
  return (
    <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0">
            <Globe2 className="w-3.5 h-3.5 text-(--a)" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white flex items-center gap-1.5">
              <span>Серверы VPN</span>
              <span className="px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-mono text-zinc-400">
                {filtered.length} / {subScoped.length}
              </span>
            </div>
            <div className="text-[11px] text-zinc-400 truncate">
              {running ? 'Туннель подключён' : 'Выберите сервер для подключения'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={pingVisible}
            title="Проверить пинг серверов"
            className="h-7 px-2.5 rounded-lg border border-zinc-800 hover:border-(--a)/50 bg-[#08080c] text-zinc-300 hover:text-white text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <Activity className={`w-3 h-3 text-(--a) ${busy ? 'animate-pulse' : ''}`} />
            <span>Пинг</span>
          </button>
          {running && (
            <button
              type="button"
              onClick={stopTunnel}
              title="Остановить туннель"
              className="h-7 px-2 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 text-[11px] flex items-center gap-1 cursor-pointer"
            >
              <PowerOff className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        <select
          value={activeSubId}
          onChange={e => { setActiveSubId(e.target.value); setCountryFilter('ALL'); setRenderLimit(35); }}
          className="h-7.5 px-2 rounded-lg bg-[#08080c] border border-zinc-800 focus:border-(--a) text-[11px] text-zinc-200 outline-none cursor-pointer truncate"
          title="Выбор подписки"
        >
          <option value="all">Подписки</option>
          {srcSubs.map(s => (
            <option key={s.id} value={s.id}>{s.name} ({nodes.filter(n => n.subId === s.id).length})</option>
          ))}
          {srcNodes.some(n => !n.subId) && <option value="manual">Вручную ({srcNodes.filter(n => !n.subId).length})</option>}
        </select>

        <select
          value={countryFilter}
          onChange={e => { setCountryFilter(e.target.value); setRenderLimit(35); }}
          className="h-7.5 px-2 rounded-lg bg-[#08080c] border border-zinc-800 focus:border-(--a) text-[11px] text-zinc-200 outline-none cursor-pointer truncate"
          title="Фильтр по стране"
        >
          <option value="ALL">🌍 Страны</option>
          {countries.map(c => (
            <option key={c.code} value={c.code}>{c.label} ({c.count})</option>
          ))}
        </select>

        <select
          value={catFilter}
          onChange={e => { setCatFilter(e.target.value as any); setRenderLimit(35); }}
          className="h-7.5 px-2 rounded-lg bg-[#08080c] border border-zinc-800 focus:border-(--a) text-[11px] text-zinc-200 outline-none cursor-pointer truncate"
          title="Категория серверов"
        >
          <option value="all">Категории</option>
          <option value="auto">⚡ Авто / Лучшие</option>
          <option value="yt">▶ YouTube / 4K</option>
          <option value="reality">🛡 Reality / Vision</option>
          <option value="wl">📋 Белые списки</option>
          <option value="fast">🟢 Быстрые (&lt;110ms)</option>
        </select>
      </div>

      {selectedSubObj && (
        <div className="px-2.5 py-1.5 rounded-lg bg-[#08080c] border border-zinc-800/80 flex items-center justify-between gap-2 text-[11px]">
          <span className="text-zinc-400 truncate">Подписка: <strong className="text-zinc-200">{selectedSubObj.name}</strong></span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('enzli-vless-refresh-sub', { detail: selectedSubObj }))}
              className="h-5.5 px-2 rounded border border-zinc-700 hover:border-(--a) text-[10px] text-zinc-300 flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-2.5 h-2.5 text-(--a)" /> Обновить
            </button>
            <button
              type="button"
              onClick={removeSelectedSub}
              className="h-5.5 px-2 rounded border border-zinc-800 hover:border-red-500/50 text-[10px] text-zinc-400 hover:text-red-300 cursor-pointer"
            >
              Удалить
            </button>
          </div>
        </div>
      )}

      <div className="relative">
        <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          value={search}
          onChange={e => { setSearch(e.target.value); setRenderLimit(35); }}
          placeholder="Поиск по названию, стране или хосту..."
          className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-[#08080c] border border-zinc-800 focus:border-(--a) text-xs text-zinc-100 outline-none"
        />
      </div>

      <div className="max-h-[255px] overflow-y-auto space-y-1.5 pr-1">
        {visibleSlice.map(n => {
          const isSelected = activeNodeId === n.id;
          const isAct = running && isSelected;
          return (
            <div
              key={n.id}
              onClick={() => selectNode(n)}
              className={`group flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer transition ${
                isSelected ? 'border-(--a)/70 bg-(--a)/15 text-white' : 'border-zinc-800/80 bg-[#08080c] hover:border-zinc-700 text-zinc-200'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium text-[11.5px]" title={n.name}>{n.name}</div>
                <div className="text-[10px] text-zinc-500 truncate mt-0.5">
                  <span className="uppercase text-(--a)/80">{n.proto}</span> · {n.host}:{n.port}
                </div>
              </div>
              {typeof n.ping === 'number' && (
                <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 ${n.ping < 0 ? 'text-red-400/90 bg-red-500/10' : n.ping < 120 ? 'text-emerald-400 bg-emerald-500/10' : 'text-amber-300 bg-amber-500/10'}`}>
                  {n.ping < 0 ? 'timeout' : `${n.ping}ms`}
                </span>
              )}
              <button
                type="button"
                onClick={e => { e.stopPropagation(); selectNode(n); }}
                className={`h-6 px-2.5 rounded-md text-[10.5px] font-semibold flex items-center gap-1 cursor-pointer shrink-0 transition ${
                  isAct ? 'bg-emerald-400 text-black' : isSelected ? 'bg-(--a)/30 border border-(--a) text-white' : 'bg-(--a) text-black'
                }`}
              >
                <Play className="w-2.5 h-2.5" />
                <span>{isSelected ? 'Выбрано' : 'Выбрать'}</span>
              </button>
              <button
                type="button"
                onClick={e => { e.stopPropagation(); removeNode(n.id); }}
                title="Удалить сервер"
                className="hidden group-hover:inline-flex p-1 text-zinc-500 hover:text-red-400 cursor-pointer shrink-0"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          );
        })}
        {filtered.length > renderLimit && (
          <button
            type="button"
            onClick={() => setRenderLimit(l => l + 40)}
            className="w-full h-7 rounded-lg border border-zinc-800 hover:border-(--a)/50 bg-[#08080c] text-[11px] text-zinc-300 cursor-pointer"
          >
            Показать ещё ({filtered.length - renderLimit} из {filtered.length})
          </button>
        )}
        {filtered.length === 0 && (
          <div className="text-center text-[11px] text-zinc-500 py-6">Серверы по выбранному фильтру не найдены</div>
        )}
      </div>
    </div>
  );
}
