import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import React from 'react';
import { Palette, Copy, Download, Upload, X } from 'lucide-react';
import {
  BUILTIN_THEMES, EnzliTheme, applyTheme, captureAppearanceSnapshot, getAllThemes,
  loadBuiltinOverrides, loadCustomThemes, resetBuiltinOverride, saveCustomThemes
} from './themes';

const FONTS = [
  ['', 'Системный'],
  ['font-geo', 'Geometric'],
  ['font-tech', 'Tech'],
  ['font-code', 'Code'],
  ['font-serif', 'Serif'],
  ['font-round', 'Round'],
];

const Preview = React.memo(function Preview({ t }: { t: EnzliTheme }) {
  const [art, setArt] = React.useState('');
  React.useEffect(() => {
    let alive = true;
    if (t.bgPreset === 'custom' && t.customBgFile) {
      setArt(convertFileSrc(t.customBgFile));
      return;
    }
    invoke<string>('render_theme_backdrop', { preset: t.bgPreset, accent: t.bgAccent || t.accent })
      .then(u => { if (alive) setArt(u); })
      .catch(() => {});
    return () => { alive = false; };
  }, [t.bgPreset, t.customBgFile, t.accent, t.bgAccent]);
  const second = t.accent2 || t.accent;
  return (
    <div className={`${t.font} relative h-28 overflow-hidden`} style={{ borderRadius: t.radius, color: t.text, background: `${t.bgMain} ${art ? `url("${art}") center / cover` : ''}` }}>
      <div className="flex items-center gap-1 h-5 px-2" style={{ background: t.bgHeader + 'e6', borderBottom: `1px solid ${t.border}` }}>
        <span className="h-2.5 w-12 rounded-sm" style={{ background: t.bgInput, borderBottom: `1px solid ${t.accent}` }} />
        <span className="h-2.5 w-8 rounded-sm opacity-60" style={{ background: t.bgInput }} />
      </div>
      <div className="absolute inset-x-6 bottom-2 p-2 text-center backdrop-blur-sm" style={{ background: t.bgCard + (t.glass ? 'b3' : 'ff'), border: `1px solid ${t.border}`, borderRadius: t.radius }}>
        <div className="text-base leading-none font-semibold">12:45 · Aa</div>
        <div className="mx-auto mt-1.5 h-1.5 w-2/3 rounded-full" style={{ background: `linear-gradient(90deg, ${t.accent}, ${second})`, boxShadow: `0 0 10px ${t.accent}` }} />
      </div>
    </div>
  );
});

export function ThemeStudioCard({
  themeId, setThemeId, customThemes, setCustomThemes,
  studioOpen, setStudioOpen, draft, setDraft,
  font, bg, setAccent, setFont, setBg, setMsg, onDraftChange, refreshTick
}: any) {
  const [editBuiltinId, setEditBuiltinId] = React.useState<string | null>(null);
  const [ovTick, setOvTick] = React.useState(0);
  const lastPaintRef = React.useRef(0);
  React.useEffect(() => { if (refreshTick) setOvTick(n => n + 1); }, [refreshTick]);

  React.useEffect(() => {
    if (!studioOpen) {
      delete (window as any).__enzliLiveTheme;
      document.body.classList.remove('enzli-color-drag');
      return;
    }
    (window as any).__enzliLiveTheme = draft;
    applyTheme(draft, false);
    setAccent(draft.accent);
    setBg(draft.bgPreset || 'obsidian');
    localStorage.setItem('enzli.bg', draft.bgPreset || 'obsidian');
    localStorage.setItem('enzli.bg_file', draft.customBgFile || '');
    localStorage.setItem('enzli.bg_accent', draft.bgAccent || '');
    window.dispatchEvent(new Event('enzli-ui-change'));
    onDraftChange?.(draft);
  }, [studioOpen, draft]);

  React.useEffect(() => {
    if (!studioOpen) return;
    const onWp = () => {
      const b = localStorage.getItem('enzli.bg') || 'obsidian';
      const bf = localStorage.getItem('enzli.bg_file') || '';
      setDraft((d: EnzliTheme) => (d.bgPreset === b && (d.customBgFile || '') === bf ? d : { ...d, bgPreset: b, customBgFile: bf }));
    };
    window.addEventListener('enzli-ui-change', onWp);
    return () => window.removeEventListener('enzli-ui-change', onWp);
  }, [studioOpen]);

  const exportThemeFile = async (t: EnzliTheme) => {
    const bundle: EnzliTheme = { ...t, appearanceSnapshot: t.id === themeId ? captureAppearanceSnapshot() : t.appearanceSnapshot };
    const ok = await invoke<boolean>('export_settings_backup', { json: JSON.stringify(bundle, null, 2) }).catch(() => false);
    if (ok) setMsg?.(`Тема «${t.name}» экспортирована`);
  };

  const duplicateTheme = (t: EnzliTheme) => {
    const clone: EnzliTheme = {
      ...t, id: `custom-${Date.now()}`, name: `${t.name} (Копия)`, builtin: false,
      appearanceSnapshot: t.id === themeId ? captureAppearanceSnapshot() : t.appearanceSnapshot,
    };
    const next = [...customThemes, clone];
    saveCustomThemes(next); setCustomThemes(next);
    setThemeId(clone.id); setAccent(clone.accent); setFont(clone.font || ''); setBg(clone.bgPreset || 'obsidian');
    applyTheme(clone, true);
    setMsg?.(`Создана копия: ${clone.name}`);
  };

  const allThemes = (void ovTick, getAllThemes());
  const activeThemeObj = allThemes.find(x => x.id === themeId) || allThemes[0];

  return (
    <div className="p-4 rounded-lg bg-[#0c0c12] border border-zinc-800 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5"><div className="w-7 h-7 rounded-lg bg-(--a)/15 border border-(--a)/40 flex items-center justify-center shrink-0"><Palette className="w-3.5 h-3.5 text-(--a)" /></div><div>
          <div className="text-xs font-semibold text-white">Готовые и пользовательские темы</div>
          <div className="text-[11px] text-zinc-400 mt-0.5">Полный скин: цвета, обои, шрифт, углы, стекло и меню</div>
        </div></div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button type="button" onClick={() => {
            if (studioOpen) {
              delete (window as any).__enzliLiveTheme;
              const cur = getAllThemes().find(x => x.id === themeId) || BUILTIN_THEMES[0];
              applyTheme(cur, true); setEditBuiltinId(null); setStudioOpen(false); return;
            }
            const fresh: EnzliTheme = {
              id: `custom-${Date.now()}`, name: `Своя тема ${customThemes.length + 1}`, builtin: false,
              accent: '#7c3aed', accent2: '#a855f7', bgAccent: '', bgMain: '#09090d', bgHeader: '#0b0b10',
              bgCard: '#0c0c12', bgInput: '#14141c', border: '#7c3aed55', text: '#f4f4f5',
              font: '', radius: '10px', glass: true, bgPreset: 'obsidian', customBgFile: '',
            };
            const next = [...customThemes, fresh];
            saveCustomThemes(next); setCustomThemes(next);
            setThemeId(fresh.id); setAccent(fresh.accent); setFont(''); setBg('obsidian');
            applyTheme(fresh, true); setEditBuiltinId(fresh.id); setDraft(fresh); setStudioOpen(true);
          }} className="h-7 px-2.5 rounded bg-(--a) text-black font-medium text-[11px] cursor-pointer">
            {studioOpen ? 'Закрыть' : '+ Своя тема'}
          </button>
          <button type="button" onClick={() => exportThemeFile(activeThemeObj)} className="h-7 px-2.5 rounded border border-zinc-700 hover:border-(--a) text-[11px] text-zinc-200 flex items-center gap-1 cursor-pointer">
            <Download className="w-3 h-3" /> Экспорт
          </button>
          <label className="h-7 px-2.5 rounded border border-zinc-700 hover:border-(--a) text-[11px] text-zinc-200 flex items-center gap-1 cursor-pointer">
            <Upload className="w-3 h-3" /> Импорт
            <input type="file" accept=".json,application/json" className="hidden" onChange={async e => {
              const f = e.target.files?.[0]; if (!f) return;
              try {
                const parsed = JSON.parse(await f.text()) as EnzliTheme;
                if (!parsed.accent || !parsed.bgMain) throw new Error('Неверный формат темы');
                const item: EnzliTheme = { ...parsed, id: `custom-${Date.now()}`, builtin: false, name: parsed.name || f.name.replace(/\.json$/i, '') };
                const next = [...loadCustomThemes(), item];
                saveCustomThemes(next); setCustomThemes(next);
                setThemeId(item.id); setAccent(item.accent); setFont(item.font || ''); setBg(item.bgPreset || 'obsidian');
                applyTheme(item, true); setMsg?.(`Импортирована тема: ${item.name}`);
              } catch (err: any) { setMsg?.(`Ошибка: ${String(err?.message || err)}`); }
              e.target.value = '';
            }} />
          </label>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {allThemes.map((t: EnzliTheme) => (
          <div key={t.id} onClick={() => {
            delete (window as any).__enzliLiveTheme; setEditBuiltinId(null); setStudioOpen(false);
            setThemeId(t.id); setAccent(t.accent); setFont(t.font); setBg(t.bgPreset || 'obsidian');
            applyTheme(t, true); invoke('set_ui_zoom', { zoom: Number(localStorage.getItem('enzli.ui_zoom') || '1') }).catch(() => {});
          }} className={`p-2.5 rounded-lg border cursor-pointer transition space-y-2 ${themeId === t.id ? 'border-(--a) bg-(--a)/10' : 'border-zinc-800 bg-[#08080c] hover:border-zinc-700'}`}>
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-medium text-white truncate">{t.name}</span>
              <div className="flex items-center gap-1 shrink-0">
                <button type="button" onClick={e => {
                  e.stopPropagation();
                  delete (window as any).__enzliLiveTheme;
                  setThemeId(t.id);
                  setAccent(t.accent);
                  setFont(t.font || '');
                  setBg(t.bgPreset || 'obsidian');
                  applyTheme(t, true);
                  setEditBuiltinId(t.id);
                  setDraft({ ...t, bgAccent: t.bgAccent || t.accent });
                  setStudioOpen(true);
                }} className="text-[10px] px-1.5 py-0.5 rounded bg-(--a)/20 hover:bg-(--a)/35 text-(--a) cursor-pointer">Изменить</button>
                <button type="button" title="Создать копию темы" onClick={e => { e.stopPropagation(); duplicateTheme(t); }} className="p-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 cursor-pointer"><Copy className="w-3 h-3" /></button>
                {t.builtin && Boolean(loadBuiltinOverrides()[t.id]) && (
                  <button type="button" onClick={e => { e.stopPropagation(); resetBuiltinOverride(t.id); setOvTick(n => n + 1); const orig = BUILTIN_THEMES.find(x => x.id === t.id) || BUILTIN_THEMES[0]; if (themeId === t.id) { setAccent(orig.accent); setFont(orig.font); setBg(orig.bgPreset); applyTheme(orig, true); } }} className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-red-500/20 text-zinc-400 hover:text-red-300 cursor-pointer">Сброс</button>
                )}
                {!t.builtin && (
                  <button type="button" onClick={e => { e.stopPropagation(); const next = customThemes.filter((x: EnzliTheme) => x.id !== t.id); saveCustomThemes(next); setCustomThemes(next); if (themeId === t.id) { setThemeId('obsidian'); applyTheme(BUILTIN_THEMES[0], true); } }} className="text-zinc-500 hover:text-red-400 p-0.5 cursor-pointer"><X className="w-3 h-3" /></button>
                )}
              </div>
            </div>
            <Preview t={t} />
          </div>
        ))}
      </div>

      {studioOpen && (
        <div className="p-3 rounded-lg bg-[#08080c] border border-zinc-800 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white">Редактирование: {draft.name}</span>
            <span className="text-[10px] text-(--a) font-medium">● Применяется в реальном времени</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input value={draft.name} onChange={e => setDraft((d: EnzliTheme) => ({ ...d, name: e.target.value }))} placeholder="Название темы..." className="h-7 px-2.5 rounded bg-[#14141c] border border-zinc-800 text-xs text-white outline-none" />
            <div className="flex items-center gap-1.5">
              {(['4px', '10px', '16px'] as const).map(rad => (
                <button key={rad} type="button" onClick={() => setDraft((d: EnzliTheme) => ({ ...d, radius: rad }))} className={`flex-1 h-7 rounded border text-[10px] cursor-pointer ${draft.radius === rad ? 'border-(--a) bg-(--a)/15 text-white' : 'border-zinc-800 text-zinc-400'}`}>
                  {rad === '4px' ? 'Острые' : rad === '10px' ? 'Средние' : 'Мягкие'}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-6 gap-2 text-[10px] text-zinc-400">
            {[
              { k: 'accent', l: 'Кнопки', css: '--a' }, { k: 'accent2', l: 'Акцент 2', css: '--a2' }, { k: 'bgHeader', l: 'Шапка', css: '--bg-header' },
              { k: 'bgMain', l: 'Фон', css: '--bg-main' }, { k: 'bgCard', l: 'Карточки', css: '--bg-card' }, { k: 'text', l: 'Текст', css: '--text-main' },
            ].map(col => (
              <label key={col.k} className="flex flex-col items-center gap-1 p-1.5 rounded bg-[#14141c] border border-zinc-800 cursor-pointer">
                <span>{col.l}</span>
                <input
                  type="color"
                  key={`${draft.id}-${col.k}`}
                  defaultValue={(draft as any)[col.k] || draft.accent}
                  onFocus={() => document.body.classList.add('enzli-color-drag')}
                  onChange={e => {
                    const val = e.target.value;
                    (draft as any)[col.k] = val;
                    if (col.k === 'accent') draft.border = val + '55';
                    const now = performance.now();
                    if (now - lastPaintRef.current < 65) return;
                    lastPaintRef.current = now;
                    document.documentElement.style.setProperty(col.css, val);
                    if (col.k === 'accent') document.documentElement.style.setProperty('--border-col', val + '55');
                  }}
                  onBlur={e => {
                    document.body.classList.remove('enzli-color-drag');
                    const val = e.target.value;
                    document.documentElement.style.setProperty(col.css, val);
                    if (col.k === 'accent') document.documentElement.style.setProperty('--border-col', val + '55');
                    setDraft({ ...draft, [col.k]: val, border: col.k === 'accent' ? val + '55' : draft.border });
                  }}
                  className="w-6 h-5 bg-transparent border-0 cursor-pointer"
                />
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-zinc-800/80">
            <span className="text-[11px] text-zinc-400">Цвет живых обоев:</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDraft((d: EnzliTheme) => ({ ...d, bgAccent: d.accent }))}
                className={`h-5 px-2 rounded border text-[10px] cursor-pointer ${(!draft.bgAccent || draft.bgAccent === draft.accent) ? 'border-(--a) bg-(--a)/15 text-white font-medium' : 'border-zinc-700 text-zinc-300 hover:border-(--a)'}`}
              >
                Как у кнопок
              </button>
              {['#7c3aed', '#3b82f6', '#06b6d4', '#10b981', '#eab308', '#f97316', '#ef4444', '#ec4899'].map(hex => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setDraft((d: EnzliTheme) => ({ ...d, bgAccent: hex }))}
                  style={{ backgroundColor: hex }}
                  className={`w-4 h-4 rounded-full border transition cursor-pointer ${draft.bgAccent === hex ? 'border-white scale-110' : 'border-white/20 hover:scale-110'}`}
                  title={hex}
                />
              ))}
              <label className="ml-0.5 h-5 px-1.5 rounded border border-zinc-700 hover:border-(--a) text-[10px] text-zinc-300 flex items-center gap-1 cursor-pointer">
                <span>Свой</span>
                <input
                  type="color"
                  defaultValue={draft.bgAccent || draft.accent || '#7c3aed'}
                  onFocus={() => document.body.classList.add('enzli-color-drag')}
                  onChange={e => {
                    const val = e.target.value;
                    draft.bgAccent = val;
                    const now = performance.now();
                    if (now - lastPaintRef.current < 65) return;
                    lastPaintRef.current = now;
                    localStorage.setItem('enzli.bg_accent', val);
                    window.dispatchEvent(new Event('enzli-ui-change'));
                  }}
                  onBlur={e => {
                    document.body.classList.remove('enzli-color-drag');
                    const val = e.target.value;
                    localStorage.setItem('enzli.bg_accent', val);
                    window.dispatchEvent(new Event('enzli-ui-change'));
                    setDraft({ ...draft, bgAccent: val });
                  }}
                  className="w-3.5 h-3.5 bg-transparent border-0 cursor-pointer"
                />
              </label>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <select
              value={font}
              onChange={e => { setFont(e.target.value); setDraft((d: EnzliTheme) => ({ ...d, font: e.target.value })); }}
              className="h-7 px-2 rounded bg-[#14141c] border border-zinc-800 text-[11px] text-white outline-none"
            >
              {FONTS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
            </select>
            <button
              type="button"
              onClick={() => setDraft((d: EnzliTheme) => ({ ...d, glass: !d.glass }))}
              className={`h-7 px-2.5 rounded border text-[11px] cursor-pointer ${draft.glass ? 'border-(--a) bg-(--a)/15 text-white' : 'border-zinc-800 text-zinc-400'}`}
            >
              Стекло: {draft.glass ? 'Вкл' : 'Выкл'}
            </button>
            <select
              value={draft.bgPreset || 'obsidian'}
              onChange={e => {
                const v = e.target.value;
                if (v === 'custom') {
                  invoke<string | null>('pick_background_file').then(f => {
                    if (f) setDraft((d: EnzliTheme) => ({ ...d, bgPreset: 'custom', customBgFile: f }));
                  });
                } else {
                  setDraft((d: EnzliTheme) => ({ ...d, bgPreset: v, customBgFile: '' }));
                }
              }}
              className="h-7 px-2 rounded bg-[#14141c] border border-zinc-800 text-[11px] text-white outline-none"
              title="Обои этого пресета"
            >
              <option value="obsidian">Обои: Obsidian Void</option>
              <option value="matrix">Обои: Digital Matrix</option>
              <option value="aurora">Обои: Nordic Aurora</option>
              <option value="eclipse">Обои: Solar Eclipse</option>
              <option value="cybergrid">Обои: Cyber Horizon</option>
              <option value="nebula">Обои: Deep Nebula</option>
              <option value="custom">{draft.customBgFile ? 'Обои: Свой файл ✓' : 'Выбрать свой файл...'}</option>
            </select>
          </div>
        </div>
      )}
    </div>
  );
}
