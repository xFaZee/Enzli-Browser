import React from 'react';
import { AlignCenterHorizontal, Check, Eye, EyeOff, LayoutTemplate, RotateCcw, Sliders } from 'lucide-react';

export type WidgetKey = 'clock' | 'search' | 'stats' | 'tiles' | 'notes' | 'recent';
export type ClockStyle = 'default' | 'seconds' | 'thin' | 'neon' | 'analog' | 'vertical' | 'terminal' | 'greeting';
export type TileStyle = 'card' | 'icon' | 'pill' | 'cyber' | 'list';
export type SearchStyle = 'rounded' | 'pill' | 'sharp' | 'underline';

export interface WidgetLayout {
  x: number;
  y: number;
  scale: number;
  visible: boolean;
}

export interface PageLayoutState {
  widgets: Record<WidgetKey, WidgetLayout>;
  tileCols: number;
  cardAlpha: number;
  cardBlur: number;
  clockStyle: ClockStyle;
  tileStyle: TileStyle;
  searchStyle: SearchStyle;
  statsRings: boolean;
}

export const DEFAULT_LAYOUT: PageLayoutState = {
  widgets: {
    clock: { x: 0, y: 0, scale: 1, visible: true },
    search: { x: 0, y: 0, scale: 1, visible: true },
    stats: { x: 0, y: 0, scale: 1, visible: true },
    tiles: { x: 0, y: 0, scale: 1, visible: true },
    notes: { x: -340, y: -120, scale: 1, visible: false },
    recent: { x: 340, y: -120, scale: 1, visible: false },
  },
  tileCols: 4,
  cardAlpha: 85,
  cardBlur: 12,
  clockStyle: 'default',
  tileStyle: 'card',
  searchStyle: 'rounded',
  statsRings: false,
};

export const LAYOUT_PRESETS: { id: string; name: string; build: (cur: PageLayoutState) => PageLayoutState }[] = [
  {
    id: 'center',
    name: 'Центр (Классика)',
    build: cur => ({ ...DEFAULT_LAYOUT, clockStyle: cur.clockStyle, tileStyle: cur.tileStyle, searchStyle: cur.searchStyle }),
  },
  {
    id: 'dashboard',
    name: 'Дашборд (По бокам)',
    build: cur => ({
      ...cur,
      statsRings: true,
      widgets: {
        clock: { x: 0, y: -10, scale: 0.95, visible: true },
        search: { x: 0, y: -10, scale: 1, visible: true },
        stats: { x: 0, y: -10, scale: 1, visible: true },
        tiles: { x: 0, y: -10, scale: 1, visible: true },
        notes: { x: -450, y: -260, scale: 1, visible: true },
        recent: { x: 450, y: -260, scale: 1, visible: true },
      },
    }),
  },
  {
    id: 'wallpaper',
    name: 'Фокус на обоях',
    build: cur => ({
      ...cur,
      tileStyle: 'pill',
      cardAlpha: 65,
      widgets: {
        clock: { x: -420, y: -15, scale: 0.85, visible: true },
        search: { x: 0, y: 240, scale: 0.95, visible: true },
        stats: { x: 420, y: -220, scale: 0.9, visible: true },
        tiles: { x: 0, y: 150, scale: 0.95, visible: true },
        notes: { x: -450, y: -120, scale: 1, visible: false },
        recent: { x: 450, y: -120, scale: 1, visible: false },
      },
    }),
  },
];

const NAMES: Record<WidgetKey, string> = {
  clock: 'Часы', search: 'Поиск', stats: 'Мониторинг', tiles: 'Плитки', notes: 'Заметки', recent: 'Недавние',
};
export function CustomLayoutBar({
  layout, selected, onSelect, onUpdate, onReset, onDone
}: {
  layout: PageLayoutState;
  selected: WidgetKey;
  onSelect: (k: WidgetKey) => void;
  onUpdate: (next: PageLayoutState) => void;
  onReset: () => void;
  onDone: () => void;
}) {
  const cur = layout.widgets[selected] || { x: 0, y: 0, scale: 1, visible: true };
  const patchWidget = (k: WidgetKey, patch: Partial<WidgetLayout>) => {
    onUpdate({
      ...layout,
      widgets: { ...layout.widgets, [k]: { ...cur, ...patch } },
    });
  };

  return (
    <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-50 w-[min(1080px,97vw)] rounded-2xl bg-[#0c0c13]/95 backdrop-blur-xl border border-(--a)/50 shadow-2xl p-3 text-xs text-zinc-200 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-800/80">
        <div className="flex items-center gap-1.5">
          <Sliders className="w-4 h-4 text-(--a)" />
          <span className="font-semibold text-white">Кастомизация</span>
          <div className="flex items-center gap-1 ml-2">
            <LayoutTemplate className="w-3.5 h-3.5 text-zinc-500" />
            {LAYOUT_PRESETS.map(p => (
              <button key={p.id} type="button" onClick={() => onUpdate(p.build(layout))}
                className="h-6 px-2 rounded bg-[#14141c] hover:border-(--a)/60 border border-zinc-800 text-[10px] text-zinc-300 cursor-pointer">
                {p.name}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1">
          {(['clock', 'search', 'stats', 'tiles', 'notes', 'recent'] as WidgetKey[]).map(k => (
            <button key={k} type="button" onClick={() => onSelect(k)}
              className={`h-6 px-2 rounded-lg border text-[10px] cursor-pointer transition ${
                selected === k ? 'border-(--a) bg-(--a)/20 text-white font-medium'
                  : layout.widgets[k]?.visible ? 'border-zinc-800 bg-[#14141c] text-zinc-300' : 'border-zinc-900 bg-[#0a0a0f] text-zinc-600'
              }`}>
              {NAMES[k]}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button type="button" onClick={onReset} className="h-6 px-2 rounded-lg border border-zinc-700 text-[10px] text-zinc-300 flex items-center gap-1 cursor-pointer">
            <RotateCcw className="w-3 h-3" /> Сброс
          </button>
          <button type="button" onClick={onDone} className="h-6 px-2.5 rounded-lg bg-(--a) text-black font-semibold text-[10px] flex items-center gap-1 cursor-pointer">
            <Check className="w-3 h-3" /> Готово
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={() => patchWidget(selected, { visible: !cur.visible })}
            className="h-6 px-2 rounded bg-[#14141c] border border-zinc-800 flex items-center gap-1 cursor-pointer">
            {cur.visible ? <Eye className="w-3 h-3 text-(--a)" /> : <EyeOff className="w-3 h-3 text-zinc-500" />}
            <span>{cur.visible ? 'Видим' : 'Скрыт'}</span>
          </button>
          <button type="button" onClick={() => patchWidget(selected, { x: 0, y: 0 })}
            className="h-6 px-2 rounded bg-[#14141c] border border-zinc-800 flex items-center gap-1 cursor-pointer">
            <AlignCenterHorizontal className="w-3 h-3 text-(--a)" /> Центр
          </button>
          <label className="flex items-center gap-1 bg-[#14141c] border border-zinc-800 rounded px-2 h-6">
            <span className="text-zinc-400">Масштаб</span>
            <input type="range" min="0.75" max="1.35" step="0.05" value={cur.scale}
              onChange={e => patchWidget(selected, { scale: Number(e.target.value) })} className="w-14 accent-(--a) cursor-pointer" />
            <span className="text-(--a)">{Math.round(cur.scale * 100)}%</span>
          </label>
          <button type="button" onClick={() => onUpdate({ ...layout, statsRings: !layout.statsRings })}
            className={`h-6 px-2 rounded border cursor-pointer ${layout.statsRings ? 'border-(--a) bg-(--a)/15 text-white' : 'border-zinc-800 bg-[#14141c] text-zinc-400'}`}>
            Датчики: {layout.statsRings ? 'Кольца' : 'Полоски'}
          </button>
          <label className="flex items-center gap-1 bg-[#14141c] border border-zinc-800 rounded px-2 h-6">
            <span className="text-zinc-400">Фон</span>
            <input type="range" min="20" max="100" step="5" value={layout.cardAlpha}
              onChange={e => onUpdate({ ...layout, cardAlpha: Number(e.target.value) })} className="w-12 accent-(--a) cursor-pointer" />
          </label>
          <label className="flex items-center gap-1 bg-[#14141c] border border-zinc-800 rounded px-2 h-6">
            <span className="text-zinc-400">Blur</span>
            <input type="range" min="0" max="24" step="2" value={layout.cardBlur}
              onChange={e => onUpdate({ ...layout, cardBlur: Number(e.target.value) })} className="w-12 accent-(--a) cursor-pointer" />
          </label>
        </div>

        <div className="flex items-center gap-0.5 bg-[#14141c] border border-zinc-800 rounded px-1.5 h-6">
          <span className="text-zinc-500 mr-1">Часы:</span>
          {([
            { id: 'default', l: '24ч' }, { id: 'seconds', l: '+Сек' }, { id: 'thin', l: 'Тонкие' }, { id: 'neon', l: 'Неон' },
            { id: 'analog', l: 'Стрелки' }, { id: 'vertical', l: 'Верт.' }, { id: 'terminal', l: 'Код' }, { id: 'greeting', l: 'Привет' },
          ] as const).map(cs => (
            <button key={cs.id} type="button" onClick={() => onUpdate({ ...layout, clockStyle: cs.id })}
              className={`px-1.5 py-0.5 rounded cursor-pointer ${layout.clockStyle === cs.id ? 'bg-(--a) text-black font-semibold' : 'text-zinc-400'}`}>
              {cs.l}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
        <div className="flex items-center gap-0.5 bg-[#14141c] border border-zinc-800 rounded px-1.5 h-6">
          <span className="text-zinc-500 mr-1">Плитки:</span>
          {([
            { id: 'card', l: 'Карточки' }, { id: 'icon', l: 'Только иконки' }, { id: 'pill', l: 'Капсулы' },
            { id: 'cyber', l: 'Кибер-рамка' }, { id: 'list', l: 'Список с URL' },
          ] as const).map(ts => (
            <button key={ts.id} type="button" onClick={() => onUpdate({ ...layout, tileStyle: ts.id })}
              className={`px-1.5 py-0.5 rounded cursor-pointer ${layout.tileStyle === ts.id ? 'bg-(--a) text-black font-semibold' : 'text-zinc-400'}`}>
              {ts.l}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex items-center gap-0.5 bg-[#14141c] border border-zinc-800 rounded px-1.5 h-6">
            <span className="text-zinc-500 mr-1">Поиск:</span>
            {([
              { id: 'rounded', l: 'Стандарт' }, { id: 'pill', l: 'Капсула' }, { id: 'sharp', l: 'Острый' }, { id: 'underline', l: 'Линия' },
            ] as const).map(ss => (
              <button key={ss.id} type="button" onClick={() => onUpdate({ ...layout, searchStyle: ss.id })}
                className={`px-1.5 py-0.5 rounded cursor-pointer ${layout.searchStyle === ss.id ? 'bg-(--a) text-black font-semibold' : 'text-zinc-400'}`}>
                {ss.l}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 bg-[#14141c] border border-zinc-800 rounded px-2 h-6">
            <span className="text-zinc-500">Колонки:</span>
            {[3, 4, 5, 6].map(c => (
              <button key={c} type="button" onClick={() => onUpdate({ ...layout, tileCols: c })}
                className={`w-4 h-4 rounded cursor-pointer ${layout.tileCols === c ? 'bg-(--a) text-black font-bold' : 'text-zinc-400'}`}>
                {c}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}