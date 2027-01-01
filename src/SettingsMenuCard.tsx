import React, { useState } from 'react';
import { SlidersHorizontal, ArrowDown, ArrowUp, ChevronDown, ChevronUp, Eye, EyeOff, RotateCcw, ChevronRight } from 'lucide-react';
import { DEFAULT_MENU_CFG, DEFAULT_MENU_ITEMS, SettingsMenuConfig, loadSettingsMenuCfg, saveSettingsMenuCfg } from './settingsMenuCfg';

export const SettingsMenuCard = React.memo(function SettingsMenuCard({ setMsg }: { setMsg?: (m: string) => void }) {
  const [cfg, setCfg] = useState<SettingsMenuConfig>(loadSettingsMenuCfg);
  const [cardOpen, setCardOpen] = useState(() => localStorage.getItem('enzli.sec_menu_open') === '1');
  const [orderOpen, setOrderOpen] = useState(false);
  const [tuneOpen, setTuneOpen] = useState(false);

  const patch = (p: Partial<SettingsMenuConfig>, note?: string) => {
    const next = { ...cfg, ...p };
    setCfg(next);
    saveSettingsMenuCfg(next);
    if (note) setMsg?.(note);
  };

  const applyPreset = (id: 'classic' | 'tabs' | 'mini' | 'card') => {
    if (id === 'classic') {
      patch({ layout: 'classic', activeStyle: 'pill', density: 'normal', showIcons: true, showHeader: true, glass: false }, 'Пресет меню: Классический');
    } else if (id === 'tabs') {
      patch({ layout: 'tabs', activeStyle: 'bar', density: 'compact', showIcons: true, showHeader: false, sticky: true, glass: true }, 'Пресет меню: Верхние вкладки');
    } else if (id === 'mini') {
      patch({ layout: 'mini', activeStyle: 'pill', density: 'normal', showIcons: true, showHeader: false, showDividers: true }, 'Пресет меню: Мини-иконки');
    } else {
      patch({ layout: 'card', activeStyle: 'solid', density: 'normal', showIcons: true, showHeader: true, sticky: true, glass: true, showDividers: true }, 'Пресет меню: Плавающая карточка');
    }
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= cfg.order.length) return;
    const nextOrder = [...cfg.order];
    [nextOrder[idx], nextOrder[target]] = [nextOrder[target], nextOrder[idx]];
    patch({ order: nextOrder }, 'Порядок обновлён');
  };

  const toggleHidden = (id: string) => {
    if (id === 'appearance') return;
    const isHid = cfg.hidden.includes(id);
    const nextHid = isHid ? cfg.hidden.filter(x => x !== id) : [...cfg.hidden, id];
    patch({ hidden: nextHid });
  };

  return (
    <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5"><div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0"><SlidersHorizontal className="w-3.5 h-3.5 text-(--a)" /></div><div>
          <button type="button" onClick={() => { const n = !cardOpen; setCardOpen(n); localStorage.setItem('enzli.sec_menu_open', n ? '1' : '0'); }} className="text-xs font-semibold text-white hover:text-(--a) flex items-center gap-1.5 text-left cursor-pointer"><span>Пресеты и кастомизация</span>{cardOpen ? <ChevronDown className="w-3.5 h-3.5 text-zinc-400" /> : <ChevronRight className="w-3.5 h-3.5 text-(--a)" />}</button>
          <div className="text-[11px] text-zinc-400 mt-0.5">Расположение, стиль выделения, поиск и порядок разделов</div>
        </div></div>
        <button type="button" onClick={() => { setCfg({ ...DEFAULT_MENU_CFG }); saveSettingsMenuCfg({ ...DEFAULT_MENU_CFG }); setMsg?.('Меню сброшено'); }} className="h-7 px-2.5 rounded border border-zinc-800 hover:border-zinc-700 text-[11px] text-zinc-400 hover:text-white flex items-center gap-1 cursor-pointer" title="Сбросить настройки меню">
          <RotateCcw className="w-3 h-3" /> Сброс
        </button>
      </div>
      {cardOpen && (<div className="space-y-3 pt-1 border-t border-zinc-800/70">

      {/* 4 пресета компоновки */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { id: 'classic', t: 'Классический', d: 'Список слева' },
          { id: 'tabs', t: 'Верхние табы', d: 'Панель сверху' },
          { id: 'mini', t: 'Мини-иконки', d: 'Узкая полоса' },
          { id: 'card', t: 'Остров', d: 'Стеклянный блок' },
        ].map(p => (
          <button key={p.id} type="button" onClick={() => applyPreset(p.id as any)} className={`p-2 rounded border text-left cursor-pointer transition ${cfg.layout === p.id ? 'border-(--a) bg-(--a)/15 text-white' : 'border-zinc-800 bg-[#08080c] text-zinc-400 hover:border-zinc-700'}`}>
            <div className="text-xs font-medium">{p.t}</div>
            <div className="text-[10px] opacity-75 mt-0.5">{p.d}</div>
          </button>
        ))}
      </div>

      <div className="pt-1.5 border-t border-zinc-800/80">
        <button type="button" onClick={() => setTuneOpen(o => !o)} className="w-full flex items-center justify-between text-xs font-medium text-zinc-300 hover:text-white cursor-pointer py-0.5">
          <span>Тонкая настройка стиля, тумблеров и порядка ({cfg.order.length - cfg.hidden.length}/{cfg.order.length})</span>
          <span className="text-[11px] text-(--a)">{tuneOpen ? 'Свернуть ▲' : 'Настроить ▼'}</span>
        </button>
        {tuneOpen && (
          <div className="mt-2.5 space-y-3">
      {/* Стиль активного пункта и плотность */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        <div className="space-y-1.5">
          <div className="text-[11px] text-zinc-400">Стиль активного пункта</div>
          <div className="grid grid-cols-2 gap-1.5">
            {[{ id: 'pill', l: 'Плашка' }, { id: 'bar', l: 'Полоска' }, { id: 'solid', l: 'Заливка' }, { id: 'minimal', l: 'Текст' }].map(s => (
              <button key={s.id} type="button" onClick={() => patch({ activeStyle: s.id as any })} className={`h-7 rounded border text-xs cursor-pointer ${cfg.activeStyle === s.id ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>{s.l}</button>
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <div className="text-[11px] text-zinc-400">Плотность отступов</div>
          <div className="grid grid-cols-3 gap-1.5">
            {[{ id: 'compact', l: 'Компакт' }, { id: 'normal', l: 'Обычный' }, { id: 'spacious', l: 'Просторно' }].map(d => (
              <button key={d.id} type="button" onClick={() => patch({ density: d.id as any })} className={`h-7 rounded border text-xs cursor-pointer ${cfg.density === d.id ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>{d.l}</button>
            ))}
          </div>
        </div>
      </div>

      {/* Переключатели деталей */}
      <div className="grid grid-cols-2 gap-2 pt-1">
        {[
          { k: 'showIcons', l: 'Иконки разделов', v: cfg.showIcons },
          { k: 'showDividers', l: 'Разделители групп', v: cfg.showDividers },
          { k: 'showHeader', l: 'Заголовок ENZLI BROWSER', v: cfg.showHeader },
          { k: 'sticky', l: 'Фиксация при прокрутке', v: cfg.sticky },
          { k: 'glass', l: 'Стеклянный фон (Blur)', v: cfg.glass },
          { k: 'showSearch', l: 'Быстрый поиск по меню', v: cfg.showSearch },
        ].map(opt => (
          <button key={opt.k} type="button" onClick={() => patch({ [opt.k]: !opt.v } as any)} className={`p-2 rounded border text-left flex items-center justify-between cursor-pointer ${opt.v ? 'border-(--a)/60 bg-(--a)/10 text-white' : 'border-zinc-800 bg-[#08080c] text-zinc-500'}`}>
            <span className="text-xs truncate">{opt.l}</span>
            <span className="text-[10px] font-medium ml-2 shrink-0">{opt.v ? 'Вкл' : 'Выкл'}</span>
          </button>
        ))}
      </div>

      {/* Сворачиваемый редактор порядка и видимости */}
      <div className="pt-2 border-t border-zinc-800/80">
        <button type="button" onClick={() => setOrderOpen(o => !o)} className="w-full flex items-center justify-between text-xs font-medium text-zinc-300 hover:text-white cursor-pointer py-1">
          <span>Порядок и скрытие разделов ({cfg.order.length - cfg.hidden.length} из {cfg.order.length} активно)</span>
          {orderOpen ? <ChevronUp className="w-4 h-4 text-zinc-400" /> : <ChevronDown className="w-4 h-4 text-zinc-400" />}
        </button>
        {orderOpen && (
          <div className="mt-2 space-y-1 max-h-56 overflow-y-auto pr-1">
            {cfg.order.map((id, idx) => {
              const item = DEFAULT_MENU_ITEMS.find(x => x.id === id);
              if (!item) return null;
              const isHid = cfg.hidden.includes(id);
              const locked = id === 'appearance';
              return (
                <div key={id} className={`flex items-center justify-between px-2.5 py-1.5 rounded border text-xs ${isHid ? 'border-zinc-900 bg-[#07070a] text-zinc-600' : 'border-zinc-800 bg-[#08080c] text-zinc-200'}`}>
                  <span className="truncate">{item.label} {locked && <span className="text-[10px] text-zinc-500">(основной)</span>}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button type="button" disabled={idx === 0} onClick={() => moveItem(idx, -1)} className="p-1 text-zinc-400 hover:text-white disabled:opacity-25 cursor-pointer"><ArrowUp className="w-3.5 h-3.5" /></button>
                    <button type="button" disabled={idx === cfg.order.length - 1} onClick={() => moveItem(idx, 1)} className="p-1 text-zinc-400 hover:text-white disabled:opacity-25 cursor-pointer"><ArrowDown className="w-3.5 h-3.5" /></button>
                    <button type="button" disabled={locked} onClick={() => toggleHidden(id)} className={`p-1 cursor-pointer ${locked ? 'opacity-25 cursor-not-allowed' : isHid ? 'text-zinc-600 hover:text-zinc-300' : 'text-(--a)'}`} title={locked ? 'Нельзя скрыть' : isHid ? 'Показать' : 'Скрыть'}>
                      {isHid ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
          </div>
        )}
      </div>
      </div>)}
    </div>
  );
});
