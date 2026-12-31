# CONTEXT.md - Состояние проекта браузера v0.1

- **Стек:** Tauri v2 (Rust + WebviewBuilder с `add_child`, `BrowserState` и `async` командами) + React 18, TypeScript, Vite, Tailwind CSS (через `@tailwindcss/vite`).
- **Статус сборки:** Успешно собрано и протестировано (`v0.1` завершена, `npm run build` и `cargo check` без ошибок).
- **Реализованный функционал:**
  1. Единое окно `Enzli Browser` без плавающих окон ОС с верхним панельным UI (`88px`) и дочерними webview-вкладками под ним (`apply_tab_layout` со сдвигом неактивных вкладок за экран `-10000px`).
  2. Синхронизированная навигация (`navigate_tab_webview`), создание (`create_tab_webview`), переключение (`show_tab_webview`) и закрытие (`close_tab_webview`) вкладок через асинхронный бэкенд Rust.
  3. Живое обновление URL (`on_navigation` -> `tab-updated`) и реальных заголовков страниц (`on_document_title_changed` -> `tab-title-updated`) во вкладках.
  4. Полноэкранный ресайз через `BrowserState`, умная адресная строка (URL + поиск `https://duckduckgo.com/?q=`), кнопки навигации («Назад», «Вперед», «Обновить», «Домой») и защита GPU от TDR в Windows 11 (`--disable-gpu --disable-gpu-compositing`).
- **Следующие шаги (v0.2):** Favicon сайтов, горячие клавиши (`Ctrl+T`, `Ctrl+W`, `Ctrl+L`), история и закладки.
- **Счётчик квот:** `free=36` (дата: 2026-12-29).
