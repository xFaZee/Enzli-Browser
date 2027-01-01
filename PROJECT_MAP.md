# 🗺 Карта проекта Enzli Browser

> Индекс проекта. Поиск контекста: `npm run inspect -- <символ>`

## 🕸 Архитектура связей (UI → Rust)

```mermaid
graph LR
  AboutUpdateCard[AboutUpdateCard] --> lib((lib.rs))
  AboutUpdateCard[AboutUpdateCard] --> adblock((adblock.rs))
  AboutUpdateCard[AboutUpdateCard] --> ghost((ghost.rs))
  AboutUpdateCard[AboutUpdateCard] --> view((view.rs))
  App[App] --> lib((lib.rs))
  App[App] --> layout((layout.rs))
  App[App] --> view((view.rs))
  App[App] --> vless((vless.rs))
  App[App] --> ghost((ghost.rs))
  CloudVaultPanel[CloudVaultPanel] --> vault((vault.rs))
  CommandPalette[CommandPalette] --> ghost((ghost.rs))
  ExtensionsPanel[ExtensionsPanel] --> ghost((ghost.rs))
  ExtensionsPanel[ExtensionsPanel] --> adblock((adblock.rs))
  ExtensionsPanel[ExtensionsPanel] --> lib((lib.rs))
  ExtensionsPanel[ExtensionsPanel] --> extensions((extensions.rs))
  ExtensionsPanel[ExtensionsPanel] --> osint((osint.rs))
  HeaderMenus[HeaderMenus] --> lib((lib.rs))
  HeaderMenus[HeaderMenus] --> adblock((adblock.rs))
  HeaderMenus[HeaderMenus] --> ghost((ghost.rs))
  HeaderMenus[HeaderMenus] --> burner((burner.rs))
  HeaderMenus[HeaderMenus] --> osint((osint.rs))
  HeaderMenus[HeaderMenus] --> vless((vless.rs))
  InternalPages[InternalPages] --> lib((lib.rs))
  NewTabPage[NewTabPage] --> lib((lib.rs))
  PrivacyLeakTesterCard[PrivacyLeakTesterCard] --> ghost((ghost.rs))
  PrivacyLeakTesterCard[PrivacyLeakTesterCard] --> adblock((adblock.rs))
  PrivacyLeakTesterCard[PrivacyLeakTesterCard] --> lib((lib.rs))
  ProxyVlessCard[ProxyVlessCard] --> vless((vless.rs))
  ProxyVlessCard[ProxyVlessCard] --> lib((lib.rs))
  ProxyVlessCard[ProxyVlessCard] --> ghost((ghost.rs))
  SettingsPanel[SettingsPanel] --> view((view.rs))
  SettingsPanel[SettingsPanel] --> backdrop((backdrop.rs))
  SettingsPanel[SettingsPanel] --> lib((lib.rs))
  SettingsPanel[SettingsPanel] --> adblock((adblock.rs))
  settingsStore[settingsStore] --> lib((lib.rs))
  settingsStore[settingsStore] --> view((view.rs))
  shared[shared] --> lib((lib.rs))
  themes[themes] --> lib((lib.rs))
  ThemeStudioCard[ThemeStudioCard] --> backdrop((backdrop.rs))
  ThemeStudioCard[ThemeStudioCard] --> lib((lib.rs))
  ThemeStudioCard[ThemeStudioCard] --> view((view.rs))
  VlessServersSideCard[VlessServersSideCard] --> vless((vless.rs))
  WallpaperStudioCard[WallpaperStudioCard] --> lib((lib.rs))
```

## 📡 События Tauri (Rust emit ↔ UI listen)

| Событие | Отправитель | Подписчик |
| :--- | :--- | :--- |
| `shield-update-progress` | `src-tauri/src/adblock.rs:253`<br>`src-tauri/src/adblock.rs:275`<br>`src-tauri/src/adblock.rs:301`<br>`src-tauri/src/adblock.rs:317` | `src/ExtensionsPanel.tsx:79` |
| `layout-stale` | `src-tauri/src/ghost.rs:261`<br>`src-tauri/src/lib.rs:711` | `src/App.tsx:598` |
| `split-ratio` | `src-tauri/src/layout.rs:210` | `src/App.tsx:597` |
| `tab-suspended` | `src-tauri/src/lib.rs:347` | `src/App.tsx:857` |
| `tab-loading` | `src-tauri/src/lib.rs:811`<br>`src-tauri/src/lib.rs:2716` | `src/App.tsx:752` |
| `tab-url` | `src-tauri/src/lib.rs:832`<br>`src-tauri/src/lib.rs:836` | `src/App.tsx:753` |
| `cws-install-req` | `src-tauri/src/lib.rs:857` | `src/App.tsx:782` |
| `ui` | `src-tauri/src/lib.rs:858`<br>`src-tauri/src/lib.rs:998`<br>`src-tauri/src/lib.rs:2919`<br>`src-tauri/src/lib.rs:2920`<br>`src-tauri/src/lib.rs:2922` | ⚠️ *Нет подписчика* |
| `cws-install-progress` | `src-tauri/src/lib.rs:907` | `src/App.tsx:783` |
| `cws-extension-installed` | `src-tauri/src/lib.rs:936`<br>`src-tauri/src/lib.rs:1034` | `src/App.tsx:790` |
| `cws-install-error` | `src-tauri/src/lib.rs:937`<br>`src-tauri/src/lib.rs:1026`<br>`src-tauri/src/lib.rs:1035` | `src/App.tsx:786` |
| `tab-download` | `src-tauri/src/lib.rs:997` | ⚠️ *Нет подписчика* |
| `pane-focus` | `src-tauri/src/lib.rs:1321` | `src/App.tsx:599` |
| `zapret-watchdog` | `src-tauri/src/lib.rs:1852`<br>`src-tauri/src/lib.rs:1858`<br>`src-tauri/src/lib.rs:1862`<br>`src-tauri/src/lib.rs:1887`<br>`src-tauri/src/lib.rs:1889`<br>`src-tauri/src/lib.rs:1891`<br>`src-tauri/src/lib.rs:1924`<br>`src-tauri/src/lib.rs:1926`<br>`src-tauri/src/lib.rs:1928` | `src/ExtensionsPanel.tsx:68` |
| `zapret-auto-progress` | `src-tauri/src/lib.rs:2130` | `src/ExtensionsPanel.tsx:516`<br>`src/ExtensionsPanel.tsx:577` |
| `external-open-urls` | `src-tauri/src/lib.rs:2993` | `src/App.tsx:853` |
| `window-maximized` | `src-tauri/src/lib.rs:3048` | `src/App.tsx:856` |
| `tab-preview` | `src-tauri/src/vault.rs:380` | ⚠️ *Нет подписчика* |
| `fullscreen` | `src-tauri/src/view.rs:99` | `src/App.tsx:573` |
| `ui-zoom` | `src-tauri/src/view.rs:133` | `src/App.tsx:574`<br>`src/SettingsPanel.tsx:55` |
| `app-hotkey` | `src-tauri/src/view.rs:165` | `src/App.tsx:854` |
| `tab-find-res` | — | `src/App.tsx:117` |
| `overlay-find-bar` | — | `src/App.tsx:118` |
| `overlay-header-popup` | — | `src/App.tsx:174`<br>`src/HeaderMenus.tsx:38`<br>`src/HeaderMenus.tsx:236`<br>`src/HeaderMenus.tsx:659` |
| `tab-title` | — | `src/App.tsx:757` |
| `tab-open-new` | — | `src/App.tsx:770` |
| `tab-drag-hover` | — | `src/App.tsx:771` |
| `merge-tab-in` | — | `src/App.tsx:772` |
| `vpn-state-changed` | — | `src/App.tsx:1080`<br>`src/HeaderMenus.tsx:660`<br>`src/ProxyVlessCard.tsx:122`<br>`src/VlessServersSideCard.tsx:61` |
| `popup-action` | — | `src/App.tsx:1175` |
| `vault-updated` | — | `src/CloudVaultPanel.tsx:41` |

## 🔑 Константы и маршруты Frontend

| Константа | Значение | Где объявлена |
| :--- | :--- | :--- |
| `WIN_ID` | `new URLSearchParams(window.location.search).get('win') \|\| 'm` | `src/App.tsx:24` |
| `DEFAULT_TILES` | `[` | `src/NewTabPage.tsx:16` |
| `IS_MAIN_WIN` | `!new URLSearchParams(window.location.search).get('win') && !` | `src/settingsStore.ts:4` |
| `SKIP_KEYS` | `new Set(['enzli.open_edit', 'enzli.history'])` | `src/settingsStore.ts:5` |
| `LOCAL_KEYS` | `new Set(['enzli.session_idx', 'enzli.split_ratio'])` | `src/settingsStore.ts:19` |
| `NEWTAB` | `'enzli://newtab'` | `src/shared.tsx:7` |
| `SETTINGS_URL` | `'enzli://settings'` | `src/shared.tsx:8` |
| `BOOKMARKS_URL` | `'enzli://bookmarks'` | `src/shared.tsx:9` |
| `EXTENSIONS_URL` | `'enzli://extensions'` | `src/shared.tsx:10` |
| `HISTORY_URL` | `'enzli://history'` | `src/shared.tsx:11` |
| `DOWNLOADS_URL` | `'enzli://downloads'` | `src/shared.tsx:12` |
| `ENGINES` | `[` | `src/shared.tsx:14` |
| `CP1251_MAP` | `new Map<number, number>([` | `src/shared.tsx:23` |
| `MOJIBAKE_RE` | `/\u0420[\u00a0\u0412-\u042f\u0421\u0402-\u045f]\|\u0432\u0402` | `src/shared.tsx:35` |
| `FOLDER_COLORS` | `[` | `src/shared.tsx:247` |
| `FOLDER_ICON_LIST` | `[` | `src/shared.tsx:258` |
| `VERT` | ``` | `src/ThemeCanvas.tsx:3` |
| `FRAG` | ``` | `src/ThemeCanvas.tsx:11` |
| `SKIN` | ``` | `src/themes.ts:34` |
| `APPEARANCE_KEYS` | `[` | `src/themes.ts:97` |
| `FONTS` | `[` | `src/ThemeStudioCard.tsx:9` |
| `RU_BYPASS_LIST` | `[` | `src/vless.ts:473` |
| `WALLPAPER_PRESETS` | `[` | `src/wallpaperCfg.ts:16` |

## ⚡ Контракты Tauri IPC (Rust ↔ Frontend)

| Команда | Сигнатура | Место в Rust | Описание | Вызовы в UI |
| :--- | :--- | :--- | :--- | :--- |
| `shield_stats` | `(AdblockState>) -> ShieldStats` | `src-tauri/src/adblock.rs:195` | Блокировщик рекламы (adblock-rust) | `src/AboutUpdateCard.tsx:33`<br>`src/ExtensionsPanel.tsx:40`<br>`src/HeaderMenus.tsx:231`<br>`src/HeaderMenus.tsx:351`<br>`src/HeaderMenus.tsx:352`<br>`src/PrivacyLeakTesterCard.tsx:149`<br>`src/PrivacyLeakTesterCard.tsx:167`<br>`src/SettingsPanel.tsx:249` |
| `shield_get_whitelist` | `(AdblockState>) -> Vec<String>` | `src-tauri/src/adblock.rs:210` | Получение: Блокировщик рекламы (adblock-rust) | ⚠️ *Не используется* |
| `shield_toggle_whitelist` | `(AdblockState>, domain: String) -> Vec<String>` | `src-tauri/src/adblock.rs:217` | Переключение: Блокировщик рекламы (adblock-rust) | `src/ExtensionsPanel.tsx:451`<br>`src/ExtensionsPanel.tsx:452`<br>`src/ExtensionsPanel.tsx:459`<br>`src/HeaderMenus.tsx:359` |
| `shield_update_uassets` | `(()) -> Result<usize, String>` | `src-tauri/src/adblock.rs:306` | Обновление: Блокировщик рекламы (adblock-rust) | `src/ExtensionsPanel.tsx:150`<br>`src/ExtensionsPanel.tsx:438`<br>`src/HeaderMenus.tsx:352` |
| `shield_toggle` | `(AdblockState>, enabled: bool) -> ()` | `src-tauri/src/adblock.rs:322` | Переключение: Блокировщик рекламы (adblock-rust) | `src/ExtensionsPanel.tsx:138`<br>`src/ExtensionsPanel.tsx:149`<br>`src/ExtensionsPanel.tsx:425`<br>`src/HeaderMenus.tsx:351` |
| `render_theme_backdrop` | `(preset: String, accent: String) -> String` | `src-tauri/src/backdrop.rs:10` | Рендер: Темы оформления и рендер фона | `src/SettingsPanel.tsx:228`<br>`src/ThemeStudioCard.tsx:26` |
| `burner_status` | `(BurnerState>) -> Option<BurnerAccount>` | `src-tauri/src/burner.rs:150` | Одноразовая почта (Burner Mail) | `src/HeaderMenus.tsx:233` |
| `burner_generate` | `(()) -> Result<BurnerAccount, String>` | `src-tauri/src/burner.rs:155` | Одноразовая почта (Burner Mail) | ⚠️ *Не используется* |
| `burner_inbox` | `(()) -> Result<Vec<BurnerMessage>, String>` | `src-tauri/src/burner.rs:166` | Одноразовая почта (Burner Mail) | ⚠️ *Не используется* |
| `burner_autofill_tab` | `(()) -> Result<bool, String>` | `src-tauri/src/burner.rs:220` | Одноразовая почта (Burner Mail) | ⚠️ *Не используется* |
| `open_burner_popup` | `(a: Option<String>, c: Option<String>, m: Option<String>) -> Result<(), String>` | `src-tauri/src/burner.rs:246` | Открытие: Одноразовая почта (Burner Mail) | `src/HeaderMenus.tsx:264` |
| `pick_chrome_extension_folder` | `(()) -> Result<Option<ExtensionInfo>, String>` | `src-tauri/src/extensions.rs:48` | Диалог выбора: Управление расширениями Chrome | `src/ExtensionsPanel.tsx:115` |
| `ghost_status` | `(GhostState>) -> GhostProfile` | `src-tauri/src/ghost.rs:244` | Антидетект и подмена отпечатков | `src/AboutUpdateCard.tsx:35`<br>`src/ExtensionsPanel.tsx:36`<br>`src/HeaderMenus.tsx:232`<br>`src/PrivacyLeakTesterCard.tsx:148`<br>`src/PrivacyLeakTesterCard.tsx:166` |
| `ghost_toggle` | `(GhostState>, enabled: bool) -> GhostProfile` | `src-tauri/src/ghost.rs:265` | Переключение: Антидетект и подмена отпечатков | `src/App.tsx:1219`<br>`src/ExtensionsPanel.tsx:136`<br>`src/ExtensionsPanel.tsx:288`<br>`src/HeaderMenus.tsx:283`<br>`src/ProxyVlessCard.tsx:146` |
| `ghost_rotate` | `(GhostState>) -> GhostProfile` | `src-tauri/src/ghost.rs:276` | Антидетект и подмена отпечатков | `src/App.tsx:1220`<br>`src/App.tsx:1236`<br>`src/CommandPalette.tsx:26`<br>`src/ExtensionsPanel.tsx:298`<br>`src/HeaderMenus.tsx:294` |
| `ghost_set_geo` | `(GhostState>, preset: String) -> GhostProfile` | `src-tauri/src/ghost.rs:290` | Установка: Антидетект и подмена отпечатков | `src/ExtensionsPanel.tsx:308`<br>`src/ProxyVlessCard.tsx:147` |
| `set_layout` | `(win_id: Option<String>, left: Option<Pane>, right: Option<Pane>, ratio: f64, seq: u64) -> ()` | `src-tauri/src/layout.rs:135` | Установка: Разметка окна и Split View | `src/App.tsx:583` |
| `navigate_tab_webview` | `(label: String, mut url: String) -> ()` | `src-tauri/src/layout.rs:171` | Управление вкладками и WebView2 | `src/App.tsx:911`<br>`src/App.tsx:924`<br>`src/App.tsx:942` |
| `split_drag` | `(win_id: Option<String>) -> ()` | `src-tauri/src/layout.rs:187` | Вспомогательный модуль/команда | `src/App.tsx:1637` |
| `overlay` | `(label: String, show: bool, activate: bool, x: f64, y: f64, w: f64, h: f64, data: serde_json::Value) -> ()` | `src-tauri/src/layout.rs:218` | Вспомогательный модуль/команда | `src/App.tsx:131`<br>`src/App.tsx:836`<br>`src/App.tsx:1002`<br>`src/App.tsx:1023`<br>`src/App.tsx:1093`<br>`src/App.tsx:1103`<br>`src/App.tsx:1186`<br>`src/App.tsx:1190`<br>`src/App.tsx:1192` |
| `fetch_suggestions` | `(q: String) -> Vec<String>` | `src-tauri/src/lib.rs:134` | Загрузка: fetch_suggestions | `src/App.tsx:819`<br>`src/App.tsx:821`<br>`src/NewTabPage.tsx:380` |
| `log_ui` | `(msg: String) -> ()` | `src-tauri/src/lib.rs:162` | Вспомогательный модуль/команда | ⚠️ *Не используется* |
| `get_system_stats` | `(()) -> SystemStats` | `src-tauri/src/lib.rs:176` | Получение: get_system_stats | `src/AboutUpdateCard.tsx:32`<br>`src/SettingsPanel.tsx:248` |
| `suspend_tab_webview` | `(label: String) -> Result<(), String>` | `src-tauri/src/lib.rs:351` | Управление вкладками и WebView2 | `src/App.tsx:1136`<br>`src/NewTabPage.tsx:438` |
| `suspend_all_webviews` | `(()) -> Result<(), String>` | `src-tauri/src/lib.rs:359` | Управление вкладками и WebView2 | `src/App.tsx:1217`<br>`src/NewTabPage.tsx:429`<br>`src/SettingsPanel.tsx:386` |
| `save_settings_file` | `(json: String) -> Result<(), String>` | `src-tauri/src/lib.rs:396` | Установка: Настройки и бэкапы профиля | `src/AboutUpdateCard.tsx:310`<br>`src/SettingsPanel.tsx:555`<br>`src/settingsStore.ts:54` |
| `load_settings_file` | `(()) -> String` | `src-tauri/src/lib.rs:407` | Установка: Настройки и бэкапы профиля | `src/settingsStore.ts:28` |
| `export_settings_backup` | `(json: String, file_name: Option<String>) -> Result<bool, String>` | `src-tauri/src/lib.rs:413` | Установка: Настройки и бэкапы профиля | `src/settingsStore.ts:178`<br>`src/settingsStore.ts:195`<br>`src/ThemeStudioCard.tsx:86` |
| `import_settings_backup` | `(()) -> Result<Option<String>, String>` | `src-tauri/src/lib.rs:427` | Установка: Настройки и бэкапы профиля | `src/settingsStore.ts:199` |
| `pick_background_file` | `(()) -> Option<String>` | `src-tauri/src/lib.rs:436` | Диалог выбора: pick_background_file | `src/ThemeStudioCard.tsx:307`<br>`src/WallpaperStudioCard.tsx:30` |
| `pick_download_folder` | `(()) -> Option<String>` | `src-tauri/src/lib.rs:443` | Диалог выбора: Менеджер загрузок | ⚠️ *Не используется* |
| `get_rust_plugins` | `(()) -> Vec<ExtensionInfo>` | `src-tauri/src/lib.rs:454` | Получение: get_rust_plugins | ⚠️ *Не используется* |
| `set_rust_plugins` | `(AppState>, ids: Vec<String>) -> ()` | `src-tauri/src/lib.rs:470` | Установка: set_rust_plugins | ⚠️ *Не используется* |
| `check_external_ip` | `(AppState>) -> Result<serde_json::Value, String>` | `src-tauri/src/lib.rs:476` | Проверка: check_external_ip | `src/PrivacyLeakTesterCard.tsx:164`<br>`src/ProxyVlessCard.tsx:142` |
| `check_proxy` | `(proxy: String) -> Result<(), String>` | `src-tauri/src/lib.rs:535` | Проверка: check_proxy | `src/SettingsPanel.tsx:275` |
| `wipe_domain_cookies` | `(domain: String) -> ()` | `src-tauri/src/lib.rs:552` | Полная очистка: wipe_domain_cookies | `src/App.tsx:966` |
| `clear_browser_data` | `(cookies: Option<bool>, cache: Option<bool>, passwords: Option<bool>) -> Result<(), String>` | `src-tauri/src/lib.rs:586` | Очистка: clear_browser_data | `src/App.tsx:1218`<br>`src/App.tsx:1611`<br>`src/App.tsx:1686`<br>`src/SettingsPanel.tsx:969` |
| `get_site_icon` | `(domain: String) -> Option<String>` | `src-tauri/src/lib.rs:646` | Получение: get_site_icon | `src/shared.tsx:181` |
| `set_privacy_config` | `(AppState>, cfg: PrivacyConfig) -> ()` | `src-tauri/src/lib.rs:676` | Установка: Конфигурация приватности и очистка данных | `src/App.tsx:685`<br>`src/App.tsx:689`<br>`src/App.tsx:1065`<br>`src/App.tsx:1076`<br>`src/App.tsx:1121`<br>`src/SettingsPanel.tsx:286` |
| `set_webview_hidden` | `(hidden: bool) -> ()` | `src-tauri/src/lib.rs:1333` | Установка: Управление вкладками и WebView2 | `src/App.tsx:1205`<br>`src/App.tsx:1606`<br>`src/App.tsx:1682` |
| `confirm_download` | `(AppState>, id: String, path: Option<String>) -> ()` | `src-tauri/src/lib.rs:1339` | Менеджер загрузок | ⚠️ *Не используется* |
| `cancel_download` | `(AppState>, id: String) -> ()` | `src-tauri/src/lib.rs:1348` | Менеджер загрузок | `src/HeaderMenus.tsx:193`<br>`src/InternalPages.tsx:192` |
| `get_downloads` | `(AppState>) -> Vec<DownloadItem>` | `src-tauri/src/lib.rs:1359` | Получение: Менеджер загрузок | `src/App.tsx:744`<br>`src/HeaderMenus.tsx:175`<br>`src/InternalPages.tsx:39` |
| `sync_ext_popup_theme` | `(accent: String, bg_card: String, bg_main: String) -> ()` | `src-tauri/src/lib.rs:1364` | Синхронизация: Темы оформления и рендер фона | `src/themes.ts:166` |
| `open_extension_popup` | `(path: String, page: String, ext_id: String) -> Result<(), String>` | `src-tauri/src/lib.rs:1375` | Открытие: Управление расширениями Chrome | `src/HeaderMenus.tsx:431` |
| `zapret_status` | `(AppState>) -> serde_json::Value` | `src-tauri/src/lib.rs:1627` | Обход DPI-блокировок (Zapret) | `src/AboutUpdateCard.tsx:34`<br>`src/ExtensionsPanel.tsx:44`<br>`src/HeaderMenus.tsx:230`<br>`src/SettingsPanel.tsx:250` |
| `zapret_check_update` | `(()) -> Result<serde_json::Value, String>` | `src-tauri/src/lib.rs:1655` | Проверка: Обход DPI-блокировок (Zapret) | `src/App.tsx:722`<br>`src/ExtensionsPanel.tsx:51` |
| `zapret_install` | `(()) -> Result<Vec<String>, String>` | `src-tauri/src/lib.rs:1692` | Установка: Обход DPI-блокировок (Zapret) | `src/ExtensionsPanel.tsx:153`<br>`src/ExtensionsPanel.tsx:495`<br>`src/ExtensionsPanel.tsx:548`<br>`src/HeaderMenus.tsx:379` |
| `zapret_start` | `(preset: String, force: Option<bool>) -> Result<(), String>` | `src-tauri/src/lib.rs:1764` | Запуск: Обход DPI-блокировок (Zapret) | `src/App.tsx:710`<br>`src/ExtensionsPanel.tsx:540`<br>`src/HeaderMenus.tsx:381`<br>`src/HeaderMenus.tsx:416` |
| `zapret_set_exclude` | `(enabled: bool, preset: String) -> Result<bool, String>` | `src-tauri/src/lib.rs:1804` | Установка: Обход DPI-блокировок (Zapret) | `src/App.tsx:709`<br>`src/ExtensionsPanel.tsx:67`<br>`src/ExtensionsPanel.tsx:564`<br>`src/HeaderMenus.tsx:402` |
| `zapret_get_exclude` | `(()) -> bool` | `src-tauri/src/lib.rs:1816` | Получение: Обход DPI-блокировок (Zapret) | ⚠️ *Не используется* |
| `zapret_get_custom_domains` | `(()) -> String` | `src-tauri/src/lib.rs:1821` | Получение: Обход DPI-блокировок (Zapret) | `src/ExtensionsPanel.tsx:603` |
| `zapret_save_custom_domains` | `(domains: String, preset: String) -> Result<(), String>` | `src-tauri/src/lib.rs:1829` | Сохранение: Обход DPI-блокировок (Zapret) | `src/ExtensionsPanel.tsx:633` |
| `zapret_test_watchdog` | `(()) -> Result<String, String>` | `src-tauri/src/lib.rs:1850` | Обход DPI-блокировок (Zapret) | `src/ExtensionsPanel.tsx:581` |
| `zapret_auto_select` | `(()) -> Result<serde_json::Value, String>` | `src-tauri/src/lib.rs:2083` | Обход DPI-блокировок (Zapret) | `src/ExtensionsPanel.tsx:520`<br>`src/HeaderMenus.tsx:389` |
| `zapret_stop` | `(()) -> ()` | `src-tauri/src/lib.rs:2170` | Остановка: Обход DPI-блокировок (Zapret) | `src/ExtensionsPanel.tsx:139`<br>`src/ExtensionsPanel.tsx:544`<br>`src/HeaderMenus.tsx:381`<br>`src/HeaderMenus.tsx:415` |
| `open_tab_devtools` | `(label: String) -> ()` | `src-tauri/src/lib.rs:2176` | Открытие: Управление вкладками | ⚠️ *Не используется* |
| `close_extension_popup` | `(()) -> ()` | `src-tauri/src/lib.rs:2196` | Закрытие: Управление расширениями Chrome | `src/App.tsx:580`<br>`src/App.tsx:1195` |
| `get_extension_popup` | `(path: String) -> Option<String>` | `src-tauri/src/lib.rs:2204` | Получение: Управление расширениями Chrome | `src/HeaderMenus.tsx:431` |
| `install_cws_extension` | `(ext_id: String) -> Result<serde_json::Value, String>` | `src-tauri/src/lib.rs:2281` | Установка: Управление расширениями Chrome | `src/App.tsx:624`<br>`src/ExtensionsPanel.tsx:104` |
| `remove_download_item` | `(AppState>, id: String) -> ()` | `src-tauri/src/lib.rs:2370` | Удаление: Менеджер загрузок | `src/HeaderMenus.tsx:195`<br>`src/InternalPages.tsx:194` |
| `clear_downloads_list` | `(AppState>) -> ()` | `src-tauri/src/lib.rs:2375` | Очистка: Менеджер загрузок | `src/InternalPages.tsx:183` |
| `open_path_in_explorer` | `(path: String) -> ()` | `src-tauri/src/lib.rs:2380` | Открытие: open_path_in_explorer | `src/HeaderMenus.tsx:194`<br>`src/InternalPages.tsx:193` |
| `drag_win` | `(win_id: Option<String>, url: Option<String>, title: Option<String>) -> ()` | `src-tauri/src/lib.rs:2397` | Управление окном Windows (Win32) | `src/App.tsx:1249`<br>`src/App.tsx:1439` |
| `win_control` | `(win_id: Option<String>, action: String) -> bool` | `src-tauri/src/lib.rs:2416` | Управление окном Windows (Win32) | `src/App.tsx:855`<br>`src/App.tsx:1254`<br>`src/App.tsx:1596`<br>`src/App.tsx:1599`<br>`src/App.tsx:1613` |
| `detach_tab_to_window` | `(url: String, title: String, grab_x: f64, grab_y: f64) -> Result<(), String>` | `src-tauri/src/lib.rs:2455` | Управление вкладками | `src/App.tsx:1441` |
| `check_is_default_browser` | `(()) -> bool` | `src-tauri/src/lib.rs:2496` | Проверка: check_is_default_browser | `src/AboutUpdateCard.tsx:36`<br>`src/AboutUpdateCard.tsx:71`<br>`src/AboutUpdateCard.tsx:84` |
| `set_as_default_browser` | `(()) -> Result<(), String>` | `src-tauri/src/lib.rs:2513` | Установка: set_as_default_browser | `src/AboutUpdateCard.tsx:81` |
| `set_memory_saver` | `(AppState>, minutes: u64, whitelist: Option<Vec<String>>, skip_media: Option<bool>) -> ()` | `src-tauri/src/lib.rs:2571` | Установка: set_memory_saver | `src/App.tsx:886`<br>`src/SettingsPanel.tsx:394`<br>`src/SettingsPanel.tsx:438`<br>`src/SettingsPanel.tsx:456` |
| `find_in_tab` | `(label: String, query: String, forward: bool, find_next: bool) -> Result<(), String>` | `src-tauri/src/lib.rs:2627` | Управление вкладками | `src/App.tsx:127`<br>`src/App.tsx:1190` |
| `close_tab_webview` | `(AppState>, label: String) -> ()` | `src-tauri/src/lib.rs:2663` | Закрытие: Управление вкладками и WebView2 | `src/App.tsx:971` |
| `webview_go_back` | `(label: String) -> bool` | `src-tauri/src/lib.rs:2706` | Управление вкладками и WebView2 | ⚠️ *Не используется* |
| `webview_go_forward` | `(label: String) -> bool` | `src-tauri/src/lib.rs:2711` | Управление вкладками и WebView2 | ⚠️ *Не используется* |
| `webview_reload` | `(label: String) -> ()` | `src-tauri/src/lib.rs:2716` | Управление вкладками и WebView2 | `src/App.tsx:1123`<br>`src/App.tsx:1496`<br>`src/ProxyVlessCard.tsx:168` |
| `take_pending_open_urls` | `(AppState>) -> Vec<String>` | `src-tauri/src/lib.rs:2838` | Открытие: take_pending_open_urls | `src/App.tsx:852` |
| `osint_scan_url` | `(url: String) -> Result<OsintReport, String>` | `src-tauri/src/osint.rs:50` | Сканирование: OSINT-сканер и разведка сайтов | `src/ExtensionsPanel.tsx:355`<br>`src/ExtensionsPanel.tsx:367`<br>`src/HeaderMenus.tsx:317` |
| `vault_get_overview` | `(()) -> VaultOverview` | `src-tauri/src/vault.rs:124` | Получение: Зашифрованное хранилище аккаунтов и сессий | `src/CloudVaultPanel.tsx:29` |
| `vault_set_pin` | `(pin: String) -> Result<(), String>` | `src-tauri/src/vault.rs:138` | Установка: Зашифрованное хранилище аккаунтов и сессий | ⚠️ *Не используется* |
| `vault_unlock` | `(pin: String) -> Result<bool, String>` | `src-tauri/src/vault.rs:147` | Зашифрованное хранилище аккаунтов и сессий | ⚠️ *Не используется* |
| `vault_lock` | `(()) -> ()` | `src-tauri/src/vault.rs:157` | Зашифрованное хранилище аккаунтов и сессий | `src/CloudVaultPanel.tsx:132` |
| `vault_save_account` | `(acc: VaultAccount) -> Result<(), String>` | `src-tauri/src/vault.rs:166` | Сохранение: Зашифрованное хранилище аккаунтов и сессий | `src/CloudVaultPanel.tsx:108` |
| `vault_delete_account` | `(id: String) -> Result<(), String>` | `src-tauri/src/vault.rs:177` | Удаление: Зашифрованное хранилище аккаунтов и сессий | `src/CloudVaultPanel.tsx:171` |
| `vault_autofill_tab` | `(tab_id: String, account_id: String) -> Result<(), String>` | `src-tauri/src/vault.rs:185` | Зашифрованное хранилище аккаунтов и сессий | `src/CloudVaultPanel.tsx:170` |
| `vault_wipe_domain_session` | `(_domain: String) -> Result<(), String>` | `src-tauri/src/vault.rs:196` | Полная очистка: Зашифрованное хранилище аккаунтов и сессий | ⚠️ *Не используется* |
| `vault_report_detected_session` | `(service: String, name: String, domain: String, login_url: String, username: String) -> Result<(), String>` | `src-tauri/src/vault.rs:199` | Зашифрованное хранилище аккаунтов и сессий | ⚠️ *Не используется* |
| `vault_scan_active_sessions` | `(()) -> Result<usize, String>` | `src-tauri/src/vault.rs:210` | Сканирование: Зашифрованное хранилище аккаунтов и сессий | `src/CloudVaultPanel.tsx:71`<br>`src/CloudVaultPanel.tsx:94`<br>`src/CloudVaultPanel.tsx:129` |
| `cloud_generate_totp_secret` | `(()) -> String` | `src-tauri/src/vault.rs:286` | Облачная синхронизация и TOTP | `src/CloudVaultPanel.tsx:33` |
| `cloud_bind_totp` | `(secret: String, code: String) -> Result<bool, String>` | `src-tauri/src/vault.rs:295` | Облачная синхронизация и TOTP | `src/CloudVaultPanel.tsx:71` |
| `cloud_unlock_totp` | `(code: String) -> Result<bool, String>` | `src-tauri/src/vault.rs:305` | Облачная синхронизация и TOTP | `src/CloudVaultPanel.tsx:93` |
| `cloud_export_bundle` | `(()) -> Result<String, String>` | `src-tauri/src/vault.rs:316` | Экспорт: Облачная синхронизация и TOTP | `src/CloudVaultPanel.tsx:130` |
| `cloud_import_bundle` | `(bundle: String) -> Result<usize, String>` | `src-tauri/src/vault.rs:325` | Импорт: Облачная синхронизация и TOTP | `src/CloudVaultPanel.tsx:131` |
| `set_ui_zoom` | `(zoom: f64) -> ()` | `src-tauri/src/view.rs:126` | Установка: set_ui_zoom | `src/AboutUpdateCard.tsx:311`<br>`src/App.tsx:572`<br>`src/SettingsPanel.tsx:26`<br>`src/SettingsPanel.tsx:28`<br>`src/SettingsPanel.tsx:49`<br>`src/SettingsPanel.tsx:556`<br>`src/SettingsPanel.tsx:1194`<br>`src/settingsStore.ts:58`<br>`src/settingsStore.ts:236`<br>`src/ThemeStudioCard.tsx:159` |
| `vless_status` | `(VlessState>) -> serde_json::Value` | `src-tauri/src/vless.rs:70` | Прокси-туннели Xray-core (VLESS/VMess) | `src/App.tsx:1042`<br>`src/App.tsx:1045`<br>`src/App.tsx:1111`<br>`src/HeaderMenus.tsx:645`<br>`src/ProxyVlessCard.tsx:64`<br>`src/ProxyVlessCard.tsx:202`<br>`src/VlessServersSideCard.tsx:56`<br>`src/VlessServersSideCard.tsx:66` |
| `vless_check_update` | `(()) -> serde_json::Value` | `src-tauri/src/vless.rs:97` | Проверка: Прокси-туннели Xray-core (VLESS/VMess) | `src/ProxyVlessCard.tsx:90` |
| `vless_install` | `(VlessState>) -> Result<String, String>` | `src-tauri/src/vless.rs:146` | Установка: Прокси-туннели Xray-core (VLESS/VMess) | `src/ProxyVlessCard.tsx:445`<br>`src/ProxyVlessCard.tsx:473` |
| `vless_start` | `(VlessState>, config_json: String, name: String) -> Result<(), String>` | `src-tauri/src/vless.rs:217` | Запуск: Прокси-туннели Xray-core (VLESS/VMess) | `src/App.tsx:1058`<br>`src/HeaderMenus.tsx:679`<br>`src/HeaderMenus.tsx:682`<br>`src/ProxyVlessCard.tsx:159`<br>`src/ProxyVlessCard.tsx:162` |
| `set_system_vpn_proxy` | `(enabled: bool, http_port: u16, bypass: String) -> Result<bool, String>` | `src-tauri/src/vless.rs:295` | Установка: set_system_vpn_proxy | `src/HeaderMenus.tsx:693`<br>`src/HeaderMenus.tsx:711`<br>`src/ProxyVlessCard.tsx:60` |
| `list_running_apps` | `(()) -> Vec<String>` | `src-tauri/src/vless.rs:333` | Вспомогательный модуль/команда | `src/ProxyVlessCard.tsx:669` |
| `pick_app_exe` | `(()) -> Option<String>` | `src-tauri/src/vless.rs:357` | Диалог выбора: pick_app_exe | `src/ProxyVlessCard.tsx:658` |
| `vless_stop` | `(VlessState>) -> ()` | `src-tauri/src/vless.rs:365` | Остановка: Прокси-туннели Xray-core (VLESS/VMess) | `src/HeaderMenus.tsx:710`<br>`src/ProxyVlessCard.tsx:175`<br>`src/ProxyVlessCard.tsx:216` |
| `ping_tcp` | `(host: String, port: u16) -> i64` | `src-tauri/src/vless.rs:370` | Пинг: ping_tcp | `src/HeaderMenus.tsx:732`<br>`src/ProxyVlessCard.tsx:360`<br>`src/VlessServersSideCard.tsx:152` |
| `fetch_sub` | `(url: String, hwid: Option<String>) -> Result<String, String>` | `src-tauri/src/vless.rs:387` | Загрузка: fetch_sub | `src/ProxyVlessCard.tsx:104`<br>`src/ProxyVlessCard.tsx:264` |

## 🧩 Модули Frontend (`src/`)

| Файл | Назначение | Используемые команды |
| :--- | :--- | :--- |
| `src/AboutUpdateCard.tsx` | Вспомогательный модуль/команда | `get_system_stats`, `shield_stats`, `zapret_status`, `ghost_status`, `check_is_default_browser`, `set_as_default_browser`, `save_settings_file`, `set_ui_zoom` |
| `src/App.tsx` | Вспомогательный модуль/команда | `find_in_tab`, `overlay`, `set_ui_zoom`, `close_extension_popup`, `set_layout`, `install_cws_extension`, `set_privacy_config`, `zapret_set_exclude`, `zapret_start`, `zapret_check_update`, `get_downloads`, `fetch_suggestions`, `take_pending_open_urls`, `win_control`, `set_memory_saver`, `navigate_tab_webview`, `wipe_domain_cookies`, `close_tab_webview`, `vless_status`, `vless_start`, `webview_reload`, `suspend_tab_webview`, `set_webview_hidden`, `suspend_all_webviews`, `clear_browser_data`, `ghost_toggle`, `ghost_rotate`, `drag_win`, `detach_tab_to_window`, `split_drag` |
| `src/CloudVaultPanel.tsx` | Зашифрованное хранилище аккаунтов и сессий | `vault_get_overview`, `cloud_generate_totp_secret`, `cloud_bind_totp`, `vault_scan_active_sessions`, `cloud_unlock_totp`, `vault_save_account`, `cloud_export_bundle`, `cloud_import_bundle`, `vault_lock`, `vault_autofill_tab`, `vault_delete_account` |
| `src/CommandPalette.tsx` | Вспомогательный модуль/команда | `ghost_rotate` |
| `src/CustomLayoutBar.tsx` | Разметка окна и Split View | — |
| `src/ErrorBoundary.tsx` | Вспомогательный модуль/команда | — |
| `src/ExtensionsPanel.tsx` | Управление расширениями Chrome | `ghost_status`, `shield_stats`, `zapret_status`, `zapret_check_update`, `zapret_set_exclude`, `install_cws_extension`, `pick_chrome_extension_folder`, `ghost_toggle`, `shield_toggle`, `zapret_stop`, `shield_update_uassets`, `zapret_install`, `ghost_rotate`, `ghost_set_geo`, `osint_scan_url`, `shield_toggle_whitelist`, `zapret_auto_select`, `zapret_start`, `zapret_test_watchdog`, `zapret_get_custom_domains`, `zapret_save_custom_domains` |
| `src/HeaderBarCard.tsx` | Вспомогательный модуль/команда | — |
| `src/HeaderMenus.tsx` | Вспомогательный модуль/команда | `get_downloads`, `cancel_download`, `open_path_in_explorer`, `remove_download_item`, `zapret_status`, `shield_stats`, `ghost_status`, `burner_status`, `open_burner_popup`, `ghost_toggle`, `ghost_rotate`, `osint_scan_url`, `shield_toggle`, `shield_update_uassets`, `shield_toggle_whitelist`, `zapret_install`, `zapret_stop`, `zapret_start`, `zapret_auto_select`, `zapret_set_exclude`, `get_extension_popup`, `open_extension_popup`, `vless_status`, `vless_start`, `set_system_vpn_proxy`, `vless_stop`, `ping_tcp` |
| `src/hotkeysCfg.ts` | Вспомогательный модуль/команда | — |
| `src/HotkeysSettingsCard.tsx` | Настройки и бэкапы профиля | — |
| `src/InternalPages.tsx` | Вспомогательный модуль/команда | `get_downloads`, `clear_downloads_list`, `cancel_download`, `open_path_in_explorer`, `remove_download_item` |
| `src/main.tsx` | Вспомогательный модуль/команда | — |
| `src/NewTabPage.tsx` | Управление вкладками | `fetch_suggestions`, `suspend_all_webviews`, `suspend_tab_webview` |
| `src/NtpWidgets.tsx` | Вспомогательный модуль/команда | — |
| `src/PrivacyLeakTesterCard.tsx` | Конфигурация приватности и очистка данных | `ghost_status`, `shield_stats`, `check_external_ip` |
| `src/ProxyVlessCard.tsx` | Прокси-туннели Xray-core (VLESS/VMess) | `set_system_vpn_proxy`, `vless_status`, `vless_check_update`, `fetch_sub`, `check_external_ip`, `ghost_toggle`, `ghost_set_geo`, `vless_start`, `webview_reload`, `vless_stop`, `ping_tcp`, `vless_install`, `pick_app_exe`, `list_running_apps` |
| `src/SettingsMenuCard.tsx` | Настройки и бэкапы профиля | — |
| `src/settingsMenuCfg.ts` | Настройки и бэкапы профиля | — |
| `src/SettingsPanel.tsx` | Настройки и бэкапы профиля | `set_ui_zoom`, `render_theme_backdrop`, `get_system_stats`, `shield_stats`, `zapret_status`, `check_proxy`, `set_privacy_config`, `suspend_all_webviews`, `set_memory_saver`, `save_settings_file`, `clear_browser_data` |
| `src/settingsStore.ts` | Настройки и бэкапы профиля | `load_settings_file`, `save_settings_file`, `set_ui_zoom`, `export_settings_backup`, `import_settings_backup` |
| `src/shared.tsx` | Вспомогательный модуль/команда | `get_site_icon` |
| `src/ThemeCanvas.tsx` | Темы оформления и рендер фона | — |
| `src/themes.ts` | Темы оформления и рендер фона | `sync_ext_popup_theme` |
| `src/ThemeStudioCard.tsx` | Темы оформления и рендер фона | `render_theme_backdrop`, `export_settings_backup`, `set_ui_zoom`, `pick_background_file` |
| `src/updater.ts` | Автообновление через GitHub Releases | — |
| `src/vite-env.d.ts` | Вспомогательный модуль/команда | — |
| `src/vless.ts` | Прокси-туннели Xray-core (VLESS/VMess) | — |
| `src/VlessServersSideCard.tsx` | Прокси-туннели Xray-core (VLESS/VMess) | `vless_status`, `ping_tcp` |
| `src/wallpaperCfg.ts` | Вспомогательный модуль/команда | — |
| `src/WallpaperStudioCard.tsx` | Вспомогательный модуль/команда | `pick_background_file` |
