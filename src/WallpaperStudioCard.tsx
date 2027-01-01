import React, { useState } from 'react';
import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { ChevronDown, ChevronRight, Film, Image as ImageIcon, Pipette, Trash2, Upload } from 'lucide-react';
import { WALLPAPER_PRESETS, WallpaperConfig, extractDominantHex, loadWallpaperCfg, saveWallpaperCfg } from './wallpaperCfg';

export const WallpaperStudioCard = React.memo(function WallpaperStudioCard({
  setMsg, setAccent
}: {
  setMsg?: (m: string) => void;
  setAccent?: (hex: string) => void;
}) {
  const [cfg, setCfg] = useState<WallpaperConfig>(loadWallpaperCfg);
  const [busyAccent, setBusyAccent] = useState(false);
  const [wpOpen, setWpOpen] = useState(() => localStorage.getItem('enzli.sec_wp_open') === '1');
  const [optsOpen, setOptsOpen] = useState(false);
  React.useEffect(() => {
    const onUi = () => setCfg(loadWallpaperCfg());
    window.addEventListener('enzli-ui-change', onUi);
    return () => window.removeEventListener('enzli-ui-change', onUi);
  }, []);

  const patch = (p: Partial<WallpaperConfig>, note?: string) => {
    const next = { ...cfg, ...p, ...(p.mode !== undefined ? { bgAccent: '' } : {}) };
    setCfg(next);
    saveWallpaperCfg(next);
    if (note) setMsg?.(note);
  };

  const pickFile = async () => {
    const f = await invoke<string | null>('pick_background_file').catch(() => null);
    if (!f) return;
    const recent = [f, ...cfg.recentFiles.filter(x => x !== f)].slice(0, 6);
    patch({ mode: 'custom', customFile: f, recentFiles: recent }, 'Обои установлены');
  };

  const grabAccent = async () => {
    if (!cfg.customFile) return;
    setBusyAccent(true);
    const ext = cfg.customFile.split('.').pop()?.toLowerCase() || '';
    const isVid = ['mp4', 'webm', 'mov'].includes(ext);
    const hex = await extractDominantHex(convertFileSrc(cfg.customFile), isVid);
    setBusyAccent(false);
    if (!hex) { setMsg?.('Не удалось выделить яркий цвет с обоев'); return; }
    localStorage.setItem('enzli.accent', hex);
    document.documentElement.style.setProperty('--a', hex);
    setAccent?.(hex);
    window.dispatchEvent(new Event('enzli-ui-change'));
    setMsg?.(`Акцент подобран: ${hex}`);
  };

  return (
    <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <button type="button" onClick={() => { const n = !wpOpen; setWpOpen(n); localStorage.setItem('enzli.sec_wp_open', n ? '1' : '0'); }} className="text-xs font-semibold text-white hover:text-(--a) flex items-center gap-1.5 text-left cursor-pointer"><span>Обои и живые фоны</span>{wpOpen ? <ChevronDown className="w-3.5 h-3.5 text-zinc-400" /> : <ChevronRight className="w-3.5 h-3.5 text-(--a)" />}</button>
          <div className="text-[11px] text-zinc-400 mt-0.5">Встроенные шейдеры, анимированные фоны и свои фото / GIF / видео</div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {cfg.mode === 'custom' && cfg.customFile && (
            <button type="button" disabled={busyAccent} onClick={grabAccent} className="h-7 px-2.5 rounded border border-(--a)/50 bg-(--a)/10 hover:bg-(--a)/20 text-(--a) text-xs font-medium flex items-center gap-1 cursor-pointer" title="Подобрать акцентный цвет с обоев">
              <Pipette className="w-3.5 h-3.5" /> {busyAccent ? '...' : 'Акцент с обоев'}
            </button>
          )}
          <button type="button" onClick={pickFile} className="h-7 px-3 rounded bg-(--a) text-black font-medium text-xs flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Выбрать файл
          </button>
        </div>
      </div>

      {wpOpen && (<div className="space-y-3 pt-1 border-t border-zinc-800/70">
      {/* Пресеты обоев */}
      <div className="grid grid-cols-3 gap-2">
        {WALLPAPER_PRESETS.map(p => (
          <button key={p.id} type="button" onClick={() => patch({ mode: p.id }, `Обои: ${p.name}`)} className={`p-2.5 rounded border text-left flex items-center justify-between cursor-pointer transition ${cfg.mode === p.id ? 'border-(--a) bg-(--a)/15 text-white' : 'border-zinc-800 bg-[#08080c] text-zinc-400 hover:border-zinc-700'}`}>
            <span className="text-xs font-medium truncate">{p.name}</span>
            <span className="text-[9px] px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-400 shrink-0 ml-1">{p.tag}</span>
          </button>
        ))}
      </div>

      {/* История последних файлов (Фото / GIF / Видео) */}
      {cfg.recentFiles.length > 0 && (
        <div className="pt-2 border-t border-zinc-800/80 space-y-1.5">
          <div className="text-[11px] text-zinc-400">Недавние обои (Фото / GIF / Видео)</div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {cfg.recentFiles.map(f => {
              const name = f.split(/[\\/]/).pop() || f;
              const ext = name.split('.').pop()?.toLowerCase() || '';
              const isVid = ['mp4', 'webm', 'mov'].includes(ext);
              const act = cfg.mode === 'custom' && cfg.customFile === f;
              return (
                <div key={f} className={`flex items-center justify-between gap-1.5 px-2 py-1.5 rounded border text-xs ${act ? 'border-(--a) bg-(--a)/15 text-white' : 'border-zinc-800 bg-[#08080c] text-zinc-300'}`}>
                  <button type="button" onClick={() => patch({ mode: 'custom', customFile: f }, `Обои: ${name}`)} className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer">
                    {isVid ? <Film className="w-3.5 h-3.5 text-(--a) shrink-0" /> : <ImageIcon className="w-3.5 h-3.5 text-(--a) shrink-0" />}
                    <span className="truncate text-[11px]">{name}</span>
                  </button>
                  <button type="button" onClick={() => {
                    const nextRecent = cfg.recentFiles.filter(x => x !== f);
                    const nextMode = act ? 'obsidian' : cfg.mode;
                    patch({ recentFiles: nextRecent, mode: nextMode, customFile: act ? '' : cfg.customFile });
                  }} className="text-zinc-500 hover:text-red-400 p-0.5 cursor-pointer"><Trash2 className="w-3 h-3" /></button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="pt-2 border-t border-zinc-800/80">
        <button type="button" onClick={() => setOptsOpen(o => !o)} className="w-full flex items-center justify-between text-xs font-medium text-zinc-300 hover:text-white cursor-pointer py-0.5">
          <span>Параметры и фильтры фона (затемнение {cfg.dimming}%, blur {cfg.blur}px)</span>
          <span className="text-[11px] text-(--a)">{optsOpen ? 'Свернуть ▲' : 'Настроить ▼'}</span>
        </button>
        {optsOpen && (
          <div className="mt-2.5 space-y-3">
      {/* Фильтры, масштаб и скорость */}
      <div className="pt-2 border-t border-zinc-800/80 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-zinc-400"><span>Затемнение (читаемость)</span><span className="font-mono text-white">{cfg.dimming}%</span></div>
          <input type="range" min={0} max={80} step={5} value={cfg.dimming} onChange={e => patch({ dimming: Number(e.target.value) })} className="w-full accent-(--a) cursor-pointer" />
        </div>
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] text-zinc-400"><span>Размытие обоев (Blur)</span><span className="font-mono text-white">{cfg.blur} px</span></div>
          <input type="range" min={0} max={20} step={1} value={cfg.blur} onChange={e => patch({ blur: Number(e.target.value) })} className="w-full accent-(--a) cursor-pointer" />
        </div>
        <div className="space-y-1">
          <div className="text-[11px] text-zinc-400">Масштаб изображения / видео</div>
          <div className="grid grid-cols-3 gap-1.5">
            {[{ id: 'cover', l: 'Заполнить' }, { id: 'contain', l: 'Вписать' }, { id: 'fill', l: 'Растянуть' }].map(m => (
              <button key={m.id} type="button" onClick={() => patch({ fit: m.id as any })} className={`h-7 rounded border text-xs cursor-pointer ${cfg.fit === m.id ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>{m.l}</button>
            ))}
          </div>
        </div>
        <div className="space-y-1">
          <div className="text-[11px] text-zinc-400">Скорость видео и анимации</div>
          <div className="grid grid-cols-3 gap-1.5">
            {[0.5, 1, 1.5].map(sp => (
              <button key={sp} type="button" onClick={() => patch({ speed: sp })} className={`h-7 rounded border text-xs font-mono cursor-pointer ${cfg.speed === sp ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-800 bg-[#08080c] text-zinc-400'}`}>{sp}x</button>
            ))}
          </div>
        </div>
      </div>

      {/* Умные переключатели обоев */}
      <div className="grid grid-cols-2 gap-2 pt-1">
        {[
          { k: 'autoPause', l: 'Автопауза видео в фоне', v: cfg.autoPause },
          { k: 'parallax', l: 'Лёгкий параллакс мышью', v: cfg.parallax },
          { k: 'nightDimming', l: 'Ночное затемнение (после 21:00)', v: cfg.nightDimming },
          { k: 'applyToSettings', l: 'Фон также в Настройках', v: cfg.applyToSettings },
        ].map(opt => (
          <button key={opt.k} type="button" onClick={() => patch({ [opt.k]: !opt.v } as any)} className={`p-2 rounded border text-left flex items-center justify-between cursor-pointer ${opt.v ? 'border-(--a)/60 bg-(--a)/10 text-white' : 'border-zinc-800 bg-[#08080c] text-zinc-500'}`}>
            <span className="text-xs truncate">{opt.l}</span>
            <span className="text-[10px] font-medium ml-2 shrink-0">{opt.v ? 'Вкл' : 'Выкл'}</span>
          </button>
        ))}
      </div>
          </div>
        )}
      </div>
      </div>)}
    </div>
  );
});
