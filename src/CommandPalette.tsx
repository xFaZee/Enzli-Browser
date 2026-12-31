import React, { useEffect, useMemo, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Blocks, Flame, Ghost, History, Keyboard, Layers, Plus, Search, Settings, Shield, X } from 'lucide-react';
import { EXTENSIONS_URL, SETTINGS_URL, Favicon, Tab, hostOf, loadJson } from './shared';
import { loadHotkeys } from './hotkeysCfg';

interface PItem { id: string; group: string; title: string; sub?: string; hotkey?: string; icon: React.ReactNode; run: () => void; }

export function CommandPalette({ open, onClose, tabs, onSelectTab, onOpenUrl, onNewTab, onToggleSplit, onPanicBurn }: {
  open: boolean; onClose: () => void; tabs: Tab[];
  onSelectTab: (id: string) => void; onOpenUrl: (u: string) => void;
  onNewTab: () => void; onToggleSplit: () => void; onPanicBurn: () => void;
}) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const ref = useRef<HTMLInputElement | null>(null);
  const hk = useMemo(() => loadHotkeys(), [open]);

  useEffect(() => { if (open) { setQ(''); setSel(0); setTimeout(() => ref.current?.focus(), 20); } }, [open]);

  const items = useMemo<PItem[]>(() => {
    if (!open) return [];
    const out: PItem[] = [
      { id: 'newtab', group: 'Действия', title: 'Новая вкладка', hotkey: hk.new_tab, icon: <Plus className="w-4 h-4 text-(--a)" />, run: onNewTab },
      { id: 'split', group: 'Действия', title: 'Переключить Split View', hotkey: hk.toggle_split, icon: <Layers className="w-4 h-4 text-(--a)" />, run: onToggleSplit },
      { id: 'ghost', group: 'Приватность', title: 'Сменить личность Ghost Identity', hotkey: hk.rotate_ghost, icon: <Ghost className="w-4 h-4 text-emerald-400" />, run: () => { invoke('ghost_rotate').then(() => { window.dispatchEvent(new Event('enzli-ui-change')); return invoke('reset_tabs_for_ghost'); }).catch(() => {}); } },
      { id: 'panic', group: 'Приватность', title: 'Panic / Сброс сессии и данных', hotkey: hk.panic_burn, icon: <Flame className="w-4 h-4 text-red-400" />, run: onPanicBurn },
      { id: 'leak', group: 'Разделы', title: 'Полигон анонимности (Leak Tester)', icon: <Shield className="w-4 h-4 text-(--a)" />, run: () => { localStorage.setItem('enzli.settings_sec', 'privacy'); onOpenUrl(SETTINGS_URL); } },
      { id: 'ext', group: 'Разделы', title: 'Расширения и модули', hotkey: hk.open_extensions, icon: <Blocks className="w-4 h-4 text-(--a)" />, run: () => { localStorage.setItem('enzli.settings_sec', EXTENSIONS_URL); const ex = tabs.find(t => t.url === SETTINGS_URL); if (ex) { onSelectTab(ex.id); window.dispatchEvent(new Event('enzli-ui-change')); } else { onOpenUrl(SETTINGS_URL); } } },
      { id: 'hk', group: 'Разделы', title: 'Настройка горячих клавиш', icon: <Keyboard className="w-4 h-4 text-(--a)" />, run: () => { localStorage.setItem('enzli.settings_sec', 'hotkeys'); onOpenUrl(SETTINGS_URL); } },
      { id: 'cfg', group: 'Разделы', title: 'Настройки Enzli Browser', hotkey: hk.open_settings, icon: <Settings className="w-4 h-4 text-zinc-300" />, run: () => onOpenUrl(SETTINGS_URL) },
    ];
    tabs.forEach(t => { if (t.url && t.url !== 'enzli://newtab') out.push({ id: 't-' + t.id, group: 'Вкладки', title: t.title || hostOf(t.url), sub: t.url, icon: <Favicon url={t.url} className="w-4 h-4 shrink-0" />, run: () => onSelectTab(t.id) }); });
    loadJson<{ title?: string; url: string }[]>('enzli.bookmarks', []).slice(0, 12).forEach((b, i) => out.push({ id: 'b-' + i, group: 'Закладки', title: b.title || hostOf(b.url), sub: b.url, icon: <Favicon url={b.url} className="w-4 h-4 shrink-0" />, run: () => onOpenUrl(b.url) }));
    loadJson<{ title?: string; url: string }[]>('enzli.history', []).slice(0, 15).forEach((h, i) => out.push({ id: 'h-' + i, group: 'История', title: h.title || hostOf(h.url), sub: h.url, icon: <History className="w-3.5 h-3.5 text-zinc-400 shrink-0" />, run: () => onOpenUrl(h.url) }));
    return out;
  }, [open, tabs, hk]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (!s ? items : items.filter(x => x.title.toLowerCase().includes(s) || (x.sub || '').toLowerCase().includes(s) || x.group.toLowerCase().includes(s))).slice(0, 15);
  }, [items, q]);

  useEffect(() => setSel(0), [q]);
  if (!open) return null;

  const exec = (i = sel) => {
    const it = list[i];
    onClose();
    if (it) it.run();
    else if (q.trim()) onOpenUrl(q.trim());
  };

  return (
    <div onMouseDown={onClose} className="fixed inset-0 z-[100] bg-black/65 backdrop-blur-sm flex items-start justify-center pt-20 px-4">
      <div onMouseDown={e => e.stopPropagation()} className="w-full max-w-xl rounded-2xl bg-[#0b0b11] border border-zinc-800 shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 h-12 border-b border-zinc-800">
          <Search className="w-4 h-4 text-(--a) shrink-0" />
          <input ref={ref} value={q} onChange={e => setQ(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Escape') { e.preventDefault(); onClose(); }
              else if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(Math.max(0, list.length - 1), s + 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(0, s - 1)); }
              else if (e.key === 'Enter') { e.preventDefault(); exec(); }
            }}
            placeholder="Поиск по вкладкам, командам, истории или URL..."
            className="flex-1 bg-transparent text-sm text-white placeholder:text-zinc-500 outline-none" />
          <button type="button" onClick={onClose} className="text-zinc-500 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
        <div className="max-h-80 overflow-y-auto divide-y divide-zinc-800/50">
          {list.length === 0 ? (
            <button type="button" onClick={() => exec()} className="w-full px-4 py-3 text-left text-xs text-zinc-300 hover:bg-zinc-900 flex items-center gap-2 cursor-pointer">
              <Search className="w-3.5 h-3.5 text-(--a)" /> <span>Открыть: <b className="text-white">{q}</b></span>
            </button>
          ) : list.map((it, idx) => (
            <button key={it.id} type="button" onMouseEnter={() => setSel(idx)} onClick={() => exec(idx)}
              className={`w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer ${idx === sel ? 'bg-(--a)/15 text-white' : 'text-zinc-300 hover:bg-zinc-900/70'}`}>
              <div className="flex items-center gap-2.5 min-w-0">
                {it.icon}
                <div className="min-w-0">
                  <div className="text-xs font-medium truncate">{it.title}</div>
                  <div className="text-[10px] text-zinc-500 truncate">{it.group}{it.sub ? ` · ${it.sub}` : ''}</div>
                </div>
              </div>
              {it.hotkey && <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[10px] font-mono text-zinc-400 shrink-0">{it.hotkey}</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
