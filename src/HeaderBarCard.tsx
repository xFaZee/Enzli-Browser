import { ArrowDown, ArrowUp, PanelTop } from 'lucide-react';
import React, { useState } from 'react';

export const DEFAULT_NAV_ITEMS = [
  { id: 'nav', label: 'Назад / Вперёд', on: true },
  { id: 'reload', label: 'Обновить страницу', on: true },
  { id: 'home', label: 'Кнопка «Домой»', on: true },
  { id: 'bm', label: 'Закладки', on: true },
];

export const DEFAULT_RIGHT_ITEMS = [
  { id: 'dl', label: 'Загрузки', on: true },
  { id: 'ext', label: 'Расширения', on: true },
  { id: 'vpn', label: 'Быстрый VPN', on: true },
  { id: 'tabs', label: 'Счётчик вкладок', on: true },
  { id: 'split', label: 'Split View (2 экрана)', on: true },
  { id: 'settings', label: 'Настройки', on: true },
];

export function loadOrderList(key: string, defaults: { id: string; label: string; on: boolean }[]) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || 'null');
    if (Array.isArray(raw) && raw.length > 0) {
      const map = new Map(raw.map((x: any) => [x?.id, Boolean(x?.on)]));
      const ordered = raw
        .map((x: any) => defaults.find(d => d.id === x?.id))
        .filter(Boolean)
        .map((d: any) => ({ ...d, on: map.get(d.id) ?? d.on }));
      defaults.forEach(d => {
        if (!ordered.some((o: any) => o.id === d.id)) ordered.push({ ...d });
      });
      return ordered;
    }
  } catch {}
  return defaults.map(d => ({ ...d }));
}

export const HeaderBarCard = React.memo(function HeaderBarCard({
  syncCfg,
  setMsg,
}: {
  syncCfg: (ov?: any) => Promise<void>;
  setMsg?: (m: string) => void;
}) {
  const readH = () => {
    const h = Number(localStorage.getItem('enzli.header_h') || (localStorage.getItem('enzli.compact') === '1' ? '40' : '50'));
    return [40, 50, 58].includes(h) ? h : 50;
  };
  const [headerH, setHeaderH] = useState<number>(readH);
  const [headerPreset, setHeaderPreset] = useState(() => (localStorage.getItem('enzli.header_preset') === 'island' ? 'enzli' : localStorage.getItem('enzli.header_preset') || 'enzli'));
  const [layout, setLayout] = useState(() => (localStorage.getItem('enzli.header_layout') === 'island' ? 'classic' : localStorage.getItem('enzli.header_layout') || 'classic'));
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => Number(localStorage.getItem('enzli.sidebar_width') || '46'));
  const [btnSize, setBtnSize] = useState(() => localStorage.getItem('enzli.header_btn_size') || 'm');
  const [tabWidth, setTabWidth] = useState(() => localStorage.getItem('enzli.tab_width') || 'normal');
  const [tabClose, setTabClose] = useState(() => localStorage.getItem('enzli.tab_close') || 'always');
  const [sbBadge, setSbBadge] = useState(() => localStorage.getItem('enzli.sidebar_folder_badge') || '1');
  const [sbAddPos, setSbAddPos] = useState(() => localStorage.getItem('enzli.sidebar_add_pos') === 'list' ? 'list' : 'top');
  const [addrWidth, setAddrWidth] = useState(() => localStorage.getItem('enzli.addr_width') || 'normal');
  const [addrShape, setAddrShape] = useState(() => localStorage.getItem('enzli.addr_shape') || 'rounded');
  const [addrProg, setAddrProg] = useState(() => localStorage.getItem('enzli.addr_progress') !== '0');
  const [navItems, setNavItems] = useState(() => loadOrderList('enzli.nav_order', DEFAULT_NAV_ITEMS));
  const [rightItems, setRightItems] = useState(() => loadOrderList('enzli.right_order', DEFAULT_RIGHT_ITEMS));
  const [cardTab, setCardTab] = useState<'main' | 'items'>('main');
  const [openButtons, setOpenButtons] = useState(false);

  React.useEffect(() => {
    const onUi = () => {
      setHeaderH(readH());
      setHeaderPreset(localStorage.getItem('enzli.header_preset') || 'enzli');
      setLayout(localStorage.getItem('enzli.header_layout') || 'classic');
      setBtnSize(localStorage.getItem('enzli.header_btn_size') || 'm');
      setTabWidth(localStorage.getItem('enzli.tab_width') || 'normal');
      setTabClose(localStorage.getItem('enzli.tab_close') || 'always');
      setSbBadge(localStorage.getItem('enzli.sidebar_folder_badge') || '1');
      setSbAddPos(localStorage.getItem('enzli.sidebar_add_pos') || 'list');
      setAddrWidth(localStorage.getItem('enzli.addr_width') || 'normal');
      setAddrShape(localStorage.getItem('enzli.addr_shape') || 'rounded');
      setAddrProg(localStorage.getItem('enzli.addr_progress') !== '0');
      setNavItems(loadOrderList('enzli.nav_order', DEFAULT_NAV_ITEMS));
      setRightItems(loadOrderList('enzli.right_order', DEFAULT_RIGHT_ITEMS));
    };
    window.addEventListener('enzli-ui-change', onUi);
    return () => window.removeEventListener('enzli-ui-change', onUi);
  }, []);

  const calcMetrics = (lay: string, h: number, side: string, sw: number) => {
    if (lay === 'sidebar') {
      return { top_height: h, side_width: 46, side_right: side === 'right' };
    }
    const top = lay === 'two_row' ? (h === 40 ? 72 : h === 58 ? 86 : 76) : h;
    return { top_height: top, side_width: 0, side_right: false };
  };

  const applyPreset = (id: 'enzli' | 'sidebar' | 'chrome') => {
    const presets = {
      enzli: { layout: 'classic', h: 50, btn: 'm', addrW: 'normal', addrS: 'rounded', tabW: 'normal', sw: 46, label: 'Пресет: Enzli (Стандарт)' },
      sidebar: { layout: 'sidebar', h: 40, btn: 'm', addrW: 'flex', addrS: 'pill', tabW: 'normal', sw: 46, label: 'Пресет: Вертикальный сайдбар' },
      chrome: { layout: 'two_row', h: 50, btn: 'm', addrW: 'flex', addrS: 'pill', tabW: 'normal', sw: 46, label: 'Пресет: Google Chrome (2 ряда)' },
    };
    const p = presets[id];
    setHeaderPreset(id);
    setLayout(p.layout);
    setHeaderH(p.h);
    setBtnSize(p.btn);
    setAddrWidth(p.addrW);
    setAddrShape(p.addrS);
    setTabWidth(p.tabW);
    setSidebarWidth(p.sw);
    localStorage.setItem('enzli.header_preset', id);
    localStorage.setItem('enzli.header_layout', p.layout);
    localStorage.setItem('enzli.header_h', String(p.h));
    localStorage.setItem('enzli.compact', p.h === 40 ? '1' : '0');
    localStorage.setItem('enzli.header_btn_size', p.btn);
    localStorage.setItem('enzli.addr_width', p.addrW);
    localStorage.setItem('enzli.addr_shape', p.addrS);
    localStorage.setItem('enzli.tab_width', p.tabW);
    localStorage.setItem('enzli.sidebar_width', String(p.sw));
    const m = calcMetrics(p.layout, p.h, 'left', p.sw);
    window.dispatchEvent(new Event('enzli-ui-change'));
    syncCfg({ compact: p.h === 40, ...m });
    setMsg?.(p.label);
  };

  const applyHeaderH = (h: number) => {
    setHeaderH(h);
    localStorage.setItem('enzli.header_h', String(h));
    localStorage.setItem('enzli.compact', h === 40 ? '1' : '0');
    const curL = localStorage.getItem('enzli.header_layout') || 'classic';
    const m = calcMetrics(curL, h, 'left', sidebarWidth);
    window.dispatchEvent(new Event('enzli-ui-change'));
    syncCfg({ compact: h === 40, ...m });
    setMsg?.(`Высота шапки: ${m.top_height}px`);
  };

  const applyLayout = (nextLayout: string) => {
    setLayout(nextLayout);
    localStorage.setItem('enzli.header_layout', nextLayout);
    if ((nextLayout === 'two_row' || nextLayout === 'sidebar') && addrWidth !== 'flex') {
      setAddrWidth('flex');
      localStorage.setItem('enzli.addr_width', 'flex');
    }
    const m = calcMetrics(nextLayout, readH(), 'left', sidebarWidth);
    window.dispatchEvent(new Event('enzli-ui-change'));
    syncCfg(m);
  };

  const applySidebarWidth = (sw: number) => {
    setSidebarWidth(sw);
    localStorage.setItem('enzli.sidebar_width', String(sw));
    const m = calcMetrics(layout, readH(), 'left', sw);
    window.dispatchEvent(new Event('enzli-ui-change'));
    syncCfg(m);
    setMsg?.(`Ширина сайдбара: ${sw}px`);
  };

  const setPref = (key: string, val: string, setter?: (v: string) => void) => {
    setter?.(val);
    localStorage.setItem(key, val);
    window.dispatchEvent(new Event('enzli-ui-change'));
  };

  const updateOrderList = (
    key: string,
    list: { id: string; label: string; on: boolean }[],
    setter: (v: { id: string; label: string; on: boolean }[]) => void,
    syncLegacyFlags = false
  ) => {
    setter(list);
    localStorage.setItem(key, JSON.stringify(list.map(({ id, on }) => ({ id, on }))));
    if (syncLegacyFlags) {
      const findOn = (id: string) => (list.find(x => x.id === id)?.on !== false ? '1' : '0');
      localStorage.setItem('enzli.home_btn', findOn('home'));
      localStorage.setItem('enzli.bm_btn', findOn('bm'));
      localStorage.setItem('enzli.cnt_btn', findOn('tabs'));
    }
    window.dispatchEvent(new Event('enzli-ui-change'));
  };

  const moveItem = (
    list: { id: string; label: string; on: boolean }[],
    idx: number,
    dir: -1 | 1,
    key: string,
    setter: (v: { id: string; label: string; on: boolean }[]) => void,
    syncLegacy = false
  ) => {
    const target = idx + dir;
    if (target < 0 || target >= list.length) return;
    const next = [...list];
    const [m] = next.splice(idx, 1);
    next.splice(target, 0, m);
    updateOrderList(key, next, setter, syncLegacy);
  };
  const activePreset = headerPreset;

  return (
    <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
      <div className="flex items-center gap-2.5">
        <div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0">
          <PanelTop className="w-3.5 h-3.5 text-(--a)" />
        </div>
        <div>
          <div className="text-xs font-semibold text-white">Конструктор верхней панели</div>
          <div className="text-[11px] text-zinc-400">Готовые стили как в популярных браузерах и тонкая настройка элементов</div>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="text-[11px] text-zinc-400">Пресеты шапки</div>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: 'enzli' as const, title: 'Enzli', desc: '1 ряд · Справа' },
            { id: 'sidebar' as const, title: 'Сайдбар', desc: 'Иконки сбоку · 46px' },
            { id: 'chrome' as const, title: 'Chrome', desc: '2 ряда · Широкий' },
          ].map(pr => (
            <button
              key={pr.id}
              type="button"
              onClick={() => applyPreset(pr.id)}
              className={`p-2 rounded-lg border text-left cursor-pointer transition ${activePreset === pr.id ? 'border-(--a) bg-(--a)/15' : 'border-zinc-800 bg-[#08080c] hover:border-zinc-700'}`}
            >
              <div className={`text-[11px] font-semibold ${activePreset === pr.id ? 'text-white' : 'text-zinc-200'}`}>{pr.title}</div>
              <div className="text-[10px] text-zinc-400 mt-0.5 leading-tight">{pr.desc}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="pt-2 border-t border-zinc-800/80 space-y-2.5">
        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#08080c] border border-zinc-800/90">
          <button
            type="button"
            onClick={() => setCardTab('main')}
            className={`py-1 rounded-md text-[11px] cursor-pointer transition ${cardTab === 'main' ? 'bg-[#161622] text-white font-medium border border-(--a)/45' : 'text-zinc-400 hover:text-zinc-200'}`}
          >
            Размеры и строка
          </button>
          <button
            type="button"
            onClick={() => setCardTab('items')}
            className={`py-1 rounded-md text-[11px] cursor-pointer transition ${cardTab === 'items' ? 'bg-[#161622] text-white font-medium border border-(--a)/45' : 'text-zinc-400 hover:text-zinc-200'}`}
          >
            {layout === 'sidebar' ? 'Сайдбар и кнопки' : 'Вкладки и кнопки'}
          </button>
        </div>

        {cardTab === 'main' ? (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <div className="text-[11px] text-zinc-400">Высота</div>
                <div className="grid grid-cols-3 gap-1">
                  {[{ h: 40, l: '40px' }, { h: 50, l: '50px' }, { h: 58, l: '58px' }].map(o => (
                    <button key={o.h} type="button" onClick={() => applyHeaderH(o.h)} className={`py-1.5 px-1 rounded border text-[11px] cursor-pointer ${headerH === o.h ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>{o.l}</button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <div className="text-[11px] text-zinc-400">Кнопки</div>
                <div className="grid grid-cols-3 gap-1">
                  {[{ id: 's', l: 'S' }, { id: 'm', l: 'M' }, { id: 'l', l: 'L' }].map(o => (
                    <button key={o.id} type="button" onClick={() => setPref('enzli.header_btn_size', o.id, setBtnSize)} className={`py-1.5 px-1 rounded border text-[11px] cursor-pointer ${btnSize === o.id ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>{o.l}</button>
                  ))}
                </div>
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-[11px] text-zinc-400">Адресная строка: длина и форма</div>
              <div className="grid grid-cols-4 gap-1">
                {[{ id: 'compact', l: '240px' }, { id: 'normal', l: '320px' }, { id: 'wide', l: '460px' }, { id: 'flex', l: 'Широкая' }].map(o => (
                  <button key={o.id} type="button" onClick={() => setPref('enzli.addr_width', o.id, setAddrWidth)} className={`py-1.5 px-1 rounded border text-[11px] cursor-pointer ${addrWidth === o.id ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>{o.l}</button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1 pt-1">
                {[{ id: 'sharp', l: 'Строгая' }, { id: 'rounded', l: 'Стандарт' }, { id: 'pill', l: 'Капсула' }].map(o => (
                  <button key={o.id} type="button" onClick={() => setPref('enzli.addr_shape', o.id, setAddrShape)} className={`py-1.5 px-1 rounded border text-[11px] cursor-pointer ${addrShape === o.id ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>{o.l}</button>
                ))}
              </div>
            </div>
          </>
        ) : layout !== 'sidebar' ? (
          <div className="space-y-1.5">
            <div className="text-[11px] text-zinc-400">Вкладки: ширина и кнопка закрытия</div>
            <div className="grid grid-cols-3 gap-1">
              {[{ id: 'normal', l: 'Обычные' }, { id: 'compact', l: 'Компакт' }, { id: 'icon', l: 'Иконки' }].map(o => (
                <button key={o.id} type="button" onClick={() => setPref('enzli.tab_width', o.id, setTabWidth)} className={`py-1.5 px-1 rounded border text-[11px] cursor-pointer ${tabWidth === o.id ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>{o.l}</button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {[{ id: 'always', l: '× Всегда' }, { id: 'hover', l: '× При наведении' }, { id: 'hide', l: '× Скрыть' }].map(o => (
                <button key={o.id} type="button" onClick={() => setPref('enzli.tab_close', o.id, setTabClose)} className={`py-1.5 px-1 rounded border text-[11px] cursor-pointer ${tabClose === o.id ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>{o.l}</button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="text-[11px] text-zinc-400">Сайдбар: поведение и индикаторы</div>
            <div className="grid grid-cols-2 gap-1">
              {[{ id: 'hover', l: '× При наведении' }, { id: 'hide', l: '× Скрыть' }].map(o => (
                <button key={o.id} type="button" onClick={() => setPref('enzli.tab_close', o.id, setTabClose)} className={`py-1.5 px-1 rounded border text-[11px] cursor-pointer ${(tabClose === 'hide' ? 'hide' : 'hover') === o.id ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>{o.l}</button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1">
              {[{ id: '1', l: 'Счётчик папок: Вкл' }, { id: '0', l: 'Счётчик папок: Выкл' }].map(o => (
                <button key={o.id} type="button" onClick={() => setPref('enzli.sidebar_folder_badge', o.id, setSbBadge)} className={`py-1.5 px-1 rounded border text-[11px] cursor-pointer ${sbBadge === o.id ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>{o.l}</button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1">
              {[{ id: 'list', l: 'Кнопка +: В списке' }, { id: 'top', l: 'Кнопка +: Сверху' }].map(o => (
                <button key={o.id} type="button" onClick={() => setPref('enzli.sidebar_add_pos', o.id, setSbAddPos)} className={`py-1.5 px-1 rounded border text-[11px] cursor-pointer ${(sbAddPos === 'list' ? 'list' : 'top') === o.id ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>{o.l}</button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="pt-2 border-t border-zinc-800/80">
        <button
          type="button"
          onClick={() => setOpenButtons(v => !v)}
          className="w-full flex items-center justify-between gap-2 text-left text-xs font-medium text-zinc-300 hover:text-white cursor-pointer py-0.5"
        >
          <span>Порядок и видимость кнопок панели</span>
          <span className="text-[11px] text-(--a) shrink-0">{openButtons ? 'Свернуть ▲' : 'Настроить ▼'}</span>
        </button>
        {openButtons && (
          <div className="mt-2.5 space-y-2.5">
            <div className="space-y-1">
              <div className="text-[11px] text-zinc-400">Навигация</div>
              {navItems.map((it, idx) => (
                <div key={it.id} className={`px-2 py-1 rounded border flex items-center justify-between gap-2 ${it.on ? 'border-zinc-800 bg-[#08080c] text-zinc-200' : 'border-zinc-900 bg-[#07070a] text-zinc-500'}`}>
                  <button type="button" onClick={() => updateOrderList('enzli.nav_order', navItems.map((x, i) => (i === idx ? { ...x, on: !x.on } : x)), setNavItems, true)} className="flex-1 text-left text-[11px] cursor-pointer flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${it.on ? 'bg-(--a)' : 'bg-zinc-700'}`} />
                    <span>{it.label}</span>
                  </button>
                  <button type="button" disabled={idx === 0} onClick={() => moveItem(navItems, idx, -1, 'enzli.nav_order', setNavItems, true)} className="p-1 rounded hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"><ArrowUp className="w-3 h-3" /></button>
                  <button type="button" disabled={idx === navItems.length - 1} onClick={() => moveItem(navItems, idx, 1, 'enzli.nav_order', setNavItems, true)} className="p-1 rounded hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"><ArrowDown className="w-3 h-3" /></button>
                </div>
              ))}
            </div>

            <div className="space-y-1">
              <div className="text-[11px] text-zinc-400">Правая панель</div>
              {rightItems.map((it, idx) => (
                <div key={it.id} className={`px-2 py-1 rounded border flex items-center justify-between gap-2 ${it.on ? 'border-zinc-800 bg-[#08080c] text-zinc-200' : 'border-zinc-900 bg-[#07070a] text-zinc-500'}`}>
                  <button type="button" onClick={() => updateOrderList('enzli.right_order', rightItems.map((x, i) => (i === idx ? { ...x, on: !x.on } : x)), setRightItems, true)} className="flex-1 text-left text-[11px] cursor-pointer flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${it.on ? 'bg-(--a)' : 'bg-zinc-700'}`} />
                    <span>{it.label}</span>
                  </button>
                  <button type="button" disabled={idx === 0} onClick={() => moveItem(rightItems, idx, -1, 'enzli.right_order', setRightItems, true)} className="p-1 rounded hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"><ArrowUp className="w-3 h-3" /></button>
                  <button type="button" disabled={idx === rightItems.length - 1} onClick={() => moveItem(rightItems, idx, 1, 'enzli.right_order', setRightItems, true)} className="p-1 rounded hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"><ArrowDown className="w-3 h-3" /></button>
                </div>
              ))}
            </div>

            <button type="button" onClick={() => { const n = !addrProg; setAddrProg(n); setPref('enzli.addr_progress', n ? '1' : '0'); }} className={`w-full px-2.5 py-1.5 rounded border text-left flex items-center justify-between cursor-pointer ${addrProg ? 'border-(--a)/50 bg-(--a)/10 text-white' : 'border-zinc-800 bg-[#08080c] text-zinc-500'}`}>
              <span className="text-xs">Прогресс загрузки в строке</span>
              <span className="text-[10px] font-medium">{addrProg ? 'Вкл' : 'Выкл'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
});
