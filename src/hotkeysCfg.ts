export type HotkeyActionId =
  | 'palette'
  | 'new_tab'
  | 'close_tab'
  | 'focus_url'
  | 'toggle_split'
  | 'open_settings'
  | 'open_extensions'
  | 'rotate_ghost'
  | 'panic_burn';

export interface HotkeyDef {
  id: HotkeyActionId;
  label: string;
  desc: string;
  defaultCombo: string;
}

export const HOTKEY_DEFS: HotkeyDef[] = [
  { id: 'palette', label: 'Командная палитра', desc: 'Быстрый поиск по вкладкам, истории и действиям', defaultCombo: 'Ctrl+K' },
  { id: 'new_tab', label: 'Новая вкладка', desc: 'Открыть стартовую страницу Enzli', defaultCombo: 'Ctrl+T' },
  { id: 'close_tab', label: 'Закрыть вкладку', desc: 'Закрыть текущую активную вкладку', defaultCombo: 'Ctrl+W' },
  { id: 'focus_url', label: 'Фокус на адресной строке', desc: 'Выделить URL или ввести поисковый запрос', defaultCombo: 'Ctrl+L' },
  { id: 'toggle_split', label: 'Split View (две панели)', desc: 'Включить или выключить разделение экрана', defaultCombo: 'Alt+S' },
  { id: 'open_settings', label: 'Настройки браузера', desc: 'Открыть панель настроек Enzli', defaultCombo: 'Ctrl+,' },
  { id: 'open_extensions', label: 'Расширения и модули', desc: 'Перейти к модулям приватности и CWS', defaultCombo: 'Alt+E' },
  { id: 'rotate_ghost', label: 'Сменить личность Ghost', desc: 'Сгенерировать новый отпечаток браузера', defaultCombo: 'Alt+G' },
  { id: 'panic_burn', label: 'Panic / Сброс сессии', desc: 'Закрыть все вкладки, очистить данные и сменить Ghost', defaultCombo: 'Ctrl+Shift+X' },
];

export type HotkeyMap = Record<HotkeyActionId, string>;

export function loadHotkeys(): HotkeyMap {
  const base = {} as HotkeyMap;
  for (const d of HOTKEY_DEFS) base[d.id] = d.defaultCombo;
  try {
    const raw = JSON.parse(localStorage.getItem('enzli.hotkeys') || 'null');
    if (raw && typeof raw === 'object') {
      for (const d of HOTKEY_DEFS) {
        if (typeof raw[d.id] === 'string' && raw[d.id].trim()) base[d.id] = raw[d.id].trim();
      }
    }
  } catch {}
  return base;
}

export function saveHotkeys(map: HotkeyMap) {
  localStorage.setItem('enzli.hotkeys', JSON.stringify(map));
  window.dispatchEvent(new Event('enzli-ui-change'));
}

export function formatKeyEvent(e: KeyboardEvent | React.KeyboardEvent): string | null {
  const k = e.key;
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(k)) return null;
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  if (parts.length === 0 && !/^Fd{1,2}$/i.test(k) && k !== 'Escape') return null;
  const normKey = k.length === 1 ? k.toUpperCase() : k === ' ' ? 'Space' : k;
  parts.push(normKey);
  return parts.join('+');
}

export function matchesHotkey(e: KeyboardEvent, combo: string): boolean {
  if (!combo) return false;
  const tokens = combo.split('+').map(t => t.trim().toLowerCase());
  const needCtrl = tokens.includes('ctrl');
  const needAlt = tokens.includes('alt');
  const needShift = tokens.includes('shift');
  const keyTok = tokens.find(t => !['ctrl', 'alt', 'shift'].includes(t)) || '';
  if ((e.ctrlKey || e.metaKey) !== needCtrl) return false;
  if (e.altKey !== needAlt) return false;
  if (e.shiftKey !== needShift) return false;
  const evKey = (e.key === ' ' ? 'space' : e.key).toLowerCase();
  const codeKey = e.code.replace(/^Key/, '').replace(/^Digit/, '').toLowerCase();
  return evKey === keyTok || codeKey === keyTok;
}
