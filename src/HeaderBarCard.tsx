import { PanelTop } from 'lucide-react';
﻿import React, { useState } from 'react';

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
  const [tabWidth, setTabWidth] = useState(() => localStorage.getItem('enzli.tab_width') || 'normal');
  const [tabClose, setTabClose] = useState(() => localStorage.getItem('enzli.tab_close') || 'always');
  const [tabSleepIcon, setTabSleepIcon] = useState(() => localStorage.getItem('enzli.tab_sleep_icon') || 'always');
  const [addrWidth, setAddrWidth] = useState(() => localStorage.getItem('enzli.addr_width') || 'normal');
  const [addrProg, setAddrProg] = useState(() => localStorage.getItem('enzli.addr_progress') !== '0');
  const [, setTick] = useState(0);
  const [open, setOpen] = useState(false);
  React.useEffect(() => {
    const onUi = () => {
      setHeaderH(readH());
      setTabWidth(localStorage.getItem('enzli.tab_width') || 'normal');
      setTabClose(localStorage.getItem('enzli.tab_close') || 'always');
      setTabSleepIcon(localStorage.getItem('enzli.tab_sleep_icon') || 'always');
      setAddrWidth(localStorage.getItem('enzli.addr_width') || 'normal');
      setAddrProg(localStorage.getItem('enzli.addr_progress') !== '0');
      setTick(t => t + 1);
    };
    window.addEventListener('enzli-ui-change', onUi);
    return () => window.removeEventListener('enzli-ui-change', onUi);
  }, []);

  const applyHeaderH = (h: number) => {
    setHeaderH(h);
    localStorage.setItem('enzli.header_h', String(h));
    localStorage.setItem('enzli.compact', h === 40 ? '1' : '0');
    window.dispatchEvent(new Event('enzli-ui-change'));
    syncCfg({ compact: h === 40, top_height: h });
    setMsg?.(`Высота шапки: ${h}px`);
  };

  const setPref = (key: string, val: string, setter?: (v: string) => void) => {
    setter?.(val);
    localStorage.setItem(key, val);
    window.dispatchEvent(new Event('enzli-ui-change'));
    setTick(t => t + 1);
  };

  const showHome = localStorage.getItem('enzli.home_btn') !== '0';
  const showBm = localStorage.getItem('enzli.bm_btn') !== '0';
  const showCnt = localStorage.getItem('enzli.cnt_btn') !== '0';

  return (
    <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
      <div className="flex items-center gap-2.5"><div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0"><PanelTop className="w-3.5 h-3.5 text-(--a)" /></div><div className="text-xs font-semibold text-white">Шапка, вкладки и панель</div></div>

      {/* 1. Высота шапки */}
      <div className="space-y-1.5">
        <div className="text-[11px] text-zinc-400">Высота верхней панели</div>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { h: 40, l: 'Компакт 40px' },
            { h: 50, l: 'Стандарт 50px' },
            { h: 58, l: 'Просторно 58px' },
          ].map(o => (
            <button
              key={o.h}
              type="button"
              onClick={() => applyHeaderH(o.h)}
              className={`py-1.5 px-1 rounded border text-[11px] leading-tight cursor-pointer ${headerH === o.h ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}
            >
              {o.l}
            </button>
          ))}
        </div>
      </div>

      <div className="pt-1 border-t border-zinc-800/80">
        <button
          type="button"
          onClick={() => setOpen(v => !v)}
          className="w-full flex items-center justify-between gap-2 text-left text-xs font-medium text-zinc-300 hover:text-white cursor-pointer py-0.5"
        >
          <span>Вкладки, строка и кнопки панели</span>
          <span className="text-[11px] text-(--a) shrink-0">{open ? 'Свернуть ▲' : 'Настроить ▼'}</span>
        </button>
        {open && (
          <div className="mt-2.5 space-y-3">
      {/* 2. Ширина вкладок */}
      <div className="space-y-1.5">
        <div className="text-[11px] text-zinc-400">Ширина вкладок</div>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: 'normal', l: 'Обычная' },
            { id: 'compact', l: 'Компакт' },
            { id: 'icon', l: 'Только иконки' },
          ].map(o => (
            <button
              key={o.id}
              type="button"
              onClick={() => setPref('enzli.tab_width', o.id, setTabWidth)}
              className={`min-h-7 py-1.5 px-1 rounded border text-[11px] leading-tight flex items-center justify-center text-center cursor-pointer ${tabWidth === o.id ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}
            >
              {o.l}
            </button>
          ))}
        </div>
      </div>

      {/* 3. Кнопка закрытия вкладки */}
      <div className="space-y-1.5">
        <div className="text-[11px] text-zinc-400">Кнопка закрытия вкладки (×)</div>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: 'always', l: 'Всегда' },
            { id: 'hover', l: 'При наведении' },
            { id: 'hide', l: 'Скрыть' },
          ].map(o => (
            <button
              key={o.id}
              type="button"
              onClick={() => setPref('enzli.tab_close', o.id, setTabClose)}
              className={`min-h-7 py-1.5 px-1 rounded border text-[11px] leading-tight flex items-center justify-center text-center cursor-pointer ${tabClose === o.id ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}
            >
              {o.l}
            </button>
          ))}
        </div>
      </div>

      {/* 3.5 Иконка сна на вкладке */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-zinc-300">Иконка сна на вкладке</div>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: 'always', l: 'Всегда' },
            { id: 'hover', l: 'При наведении' },
            { id: 'hide', l: 'Скрыть' },
          ].map(o => (
            <button
              key={o.id}
              type="button"
              onClick={() => setPref('enzli.tab_sleep_icon', o.id, setTabSleepIcon)}
              className={`min-h-7 py-1.5 px-1 rounded border text-[11px] leading-tight flex items-center justify-center text-center cursor-pointer ${tabSleepIcon === o.id ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}
            >
              {o.l}
            </button>
          ))}
        </div>
      </div>

      {/* 4. Ширина адресной строки */}
      <div className="space-y-1.5">
        <div className="text-[11px] text-zinc-400">Ширина адресной строки</div>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: 'normal', l: '320px' },
            { id: 'wide', l: '460px' },
            { id: 'flex', l: 'Растянуть' },
          ].map(o => (
            <button
              key={o.id}
              type="button"
              onClick={() => setPref('enzli.addr_width', o.id, setAddrWidth)}
              className={`min-h-7 py-1.5 px-1 rounded border text-[11px] leading-tight flex items-center justify-center text-center cursor-pointer ${addrWidth === o.id ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}
            >
              {o.l}
            </button>
          ))}
        </div>
      </div>

      {/* 5. Тумблеры индикатора загрузки и кнопок панели */}
      <div className="pt-2 border-t border-zinc-800/80 space-y-1.5">
        {[
          { k: 'enzli.addr_progress', l: 'Прогресс загрузки в строке', v: addrProg, fn: () => { const n = !addrProg; setAddrProg(n); setPref('enzli.addr_progress', n ? '1' : '0'); } },
          { k: 'enzli.home_btn', l: 'Кнопка «Домой»', v: showHome, fn: () => setPref('enzli.home_btn', showHome ? '0' : '1') },
          { k: 'enzli.bm_btn', l: 'Кнопка «Закладки»', v: showBm, fn: () => setPref('enzli.bm_btn', showBm ? '0' : '1') },
          { k: 'enzli.cnt_btn', l: 'Счётчик вкладок', v: showCnt, fn: () => setPref('enzli.cnt_btn', showCnt ? '0' : '1') },
        ].map(b => (
          <button
            key={b.k}
            type="button"
            onClick={b.fn}
            className={`w-full px-2.5 py-1.5 rounded border text-left flex items-center justify-between cursor-pointer ${b.v ? 'border-(--a)/50 bg-(--a)/10 text-white' : 'border-zinc-800 bg-[#08080c] text-zinc-500'}`}
          >
            <span className="text-xs">{b.l}</span>
            <span className="text-[10px] font-medium">{b.v ? 'Вкл' : 'Выкл'}</span>
          </button>
        ))}
      </div>
          </div>
        )}
      </div>
    </div>
  );
});
