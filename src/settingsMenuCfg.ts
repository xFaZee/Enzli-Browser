import { BOOKMARKS_URL, DOWNLOADS_URL, EXTENSIONS_URL, HISTORY_URL } from './shared';

export interface SettingsMenuItemDef {
  id: string;
  label: string;
  group: 'settings' | 'data' | 'modules';
  keywords: string;
}

export const DEFAULT_MENU_ITEMS: SettingsMenuItemDef[] = [
  { id: 'startup', label: 'Домашняя и запуск', group: 'settings', keywords: 'запуск сессия вкладки сон память закрытие' },
  { id: 'search', label: 'Поиск', group: 'settings', keywords: 'поисковик google duckduckgo подсказки utm' },
  { id: 'privacy', label: 'Приватность и защита', group: 'settings', keywords: 'vless прокси xray dns doh webrtc куки очистка' },
  { id: 'cloud', label: 'Облако паролей', group: 'settings', keywords: 'пароли аккаунты pin totp сейф' },
  { id: 'appearance', label: 'Внешний вид', group: 'settings', keywords: 'тема скин шрифт виджеты масштаб меню' },
  { id: 'hotkeys', label: 'Горячие клавиши', group: 'settings', keywords: 'хоткеи командная палитра ctrl+k' },
  { id: DOWNLOADS_URL, label: 'Загрузки', group: 'data', keywords: 'файлы скачивание папка' },
  { id: HISTORY_URL, label: 'История', group: 'data', keywords: 'посещения сайты журнал' },
  { id: BOOKMARKS_URL, label: 'Закладки', group: 'data', keywords: 'избранное ссылки' },
  { id: EXTENSIONS_URL, label: 'Расширения', group: 'modules', keywords: 'shield adblock zapret ghost osint плагины' },
];

export interface SettingsMenuConfig {
  layout: 'classic' | 'tabs' | 'mini' | 'card';
  activeStyle: 'pill' | 'bar' | 'solid' | 'minimal';
  density: 'compact' | 'normal' | 'spacious';
  showIcons: boolean;
  showDividers: boolean;
  showHeader: boolean;
  sticky: boolean;
  glass: boolean;
  showSearch: boolean;
  order: string[];
  hidden: string[];
}

export const DEFAULT_MENU_CFG: SettingsMenuConfig = {
  layout: 'classic',
  activeStyle: 'pill',
  density: 'normal',
  showIcons: true,
  showDividers: false,
  showHeader: true,
  sticky: false,
  glass: false,
  showSearch: false,
  order: DEFAULT_MENU_ITEMS.map(x => x.id),
  hidden: [],
};

export function loadSettingsMenuCfg(): SettingsMenuConfig {
  try {
    const raw = JSON.parse(localStorage.getItem('enzli.settings_menu_cfg') || 'null');
    if (!raw || typeof raw !== 'object') return { ...DEFAULT_MENU_CFG };
    const knownIds = DEFAULT_MENU_ITEMS.map(x => x.id);
    const savedOrder = Array.isArray(raw.order) ? raw.order.filter((id: string) => knownIds.includes(id)) : [];
    const mergedOrder = [...savedOrder, ...knownIds.filter(id => !savedOrder.includes(id))];
    const hidden = Array.isArray(raw.hidden) ? raw.hidden.filter((id: string) => id !== 'appearance') : [];
    return {
      layout: ['classic', 'tabs', 'mini', 'card'].includes(raw.layout) ? raw.layout : 'classic',
      activeStyle: ['pill', 'bar', 'solid', 'minimal'].includes(raw.activeStyle) ? raw.activeStyle : 'pill',
      density: ['compact', 'normal', 'spacious'].includes(raw.density) ? raw.density : 'normal',
      showIcons: raw.showIcons !== false,
      showDividers: Boolean(raw.showDividers),
      showHeader: raw.showHeader !== false,
      sticky: Boolean(raw.sticky),
      glass: Boolean(raw.glass),
      showSearch: Boolean(raw.showSearch),
      order: mergedOrder,
      hidden,
    };
  } catch {
    return { ...DEFAULT_MENU_CFG };
  }
}

export function saveSettingsMenuCfg(cfg: SettingsMenuConfig) {
  localStorage.setItem('enzli.settings_menu_cfg', JSON.stringify(cfg));
  window.dispatchEvent(new Event('enzli-ui-change'));
}
