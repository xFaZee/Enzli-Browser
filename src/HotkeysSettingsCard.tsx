import React, { useState } from 'react';
import { Keyboard, RotateCcw } from 'lucide-react';
import { HOTKEY_DEFS, HotkeyActionId, HotkeyMap, formatKeyEvent, loadHotkeys, saveHotkeys } from './hotkeysCfg';

export function HotkeysSettingsCard() {
  const [map, setMap] = useState(loadHotkeys);
  const [recId, setRecId] = useState<HotkeyActionId | null>(null);

  const resetAll = () => {
    const def = {} as HotkeyMap;
    for (const d of HOTKEY_DEFS) def[d.id] = d.defaultCombo;
    setMap(def);
    saveHotkeys(def);
    setRecId(null);
  };

  return (
    <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-800/80">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0"><Keyboard className="w-3.5 h-3.5 text-(--a)" /></div>
          <div>
            <div className="text-xs font-semibold text-white">Настройка горячих клавиш</div>
            <div className="text-[11px] text-zinc-400">Кликните на сочетание и нажмите нужную комбинацию</div>
          </div>
        </div>
        <button type="button" onClick={resetAll} className="h-7 px-2.5 rounded border border-zinc-700 hover:border-(--a) text-[11px] text-zinc-300 flex items-center gap-1.5 cursor-pointer">
          <RotateCcw className="w-3 h-3" /> Сбросить
        </button>
      </div>
      <div className="divide-y divide-zinc-800/70">
        {HOTKEY_DEFS.map(def => {
          const isRec = recId === def.id;
          return (
            <div key={def.id} className="py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-medium text-white">{def.label}</div>
                <div className="text-[11px] text-zinc-400 truncate">{def.desc}</div>
              </div>
              <button
                type="button"
                onClick={() => setRecId(isRec ? null : def.id)}
                onKeyDown={e => {
                  if (!isRec) return;
                  e.preventDefault();
                  e.stopPropagation();
                  if (e.key === 'Escape') { setRecId(null); return; }
                  const combo = formatKeyEvent(e);
                  if (combo) {
                    const next = { ...map, [def.id]: combo };
                    setMap(next);
                    saveHotkeys(next);
                    setRecId(null);
                  }
                }}
                className={`h-8 px-3 rounded-lg border text-xs font-mono cursor-pointer min-w-[116px] text-center ${isRec ? 'border-(--a) bg-(--a)/20 text-white animate-pulse' : 'border-zinc-700 bg-[#08080c] text-zinc-200 hover:border-(--a)/60'}`}
              >
                {isRec ? 'Нажмите...' : map[def.id]}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
