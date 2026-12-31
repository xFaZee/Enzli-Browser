# PLAN.md - Легкий десктопный браузер v0.1 (Tauri v2 + Multi-Webview)

## Цель
Создать минималистичный быстрый браузер на Tauri v2 с нативными вкладками (Webview API) и тёмным интерфейсом на React/Tailwind.

## Карты файлов (`[NEW]`)
- `package.json` / `vite.config.ts`: Настройка зависимостей фронтенда (React, Lucide icons, Tailwind CSS).
- `src-tauri/Cargo.toml` / `src-tauri/tauri.conf.json`: Конфигурация Tauri v2, плагинов и разрешений.
- `src-tauri/src/lib.rs`: Команды управления нативными веб-вью (создание, переключение, закрытие, ресайз).
- `src/App.tsx`: Главный компонент интерфейса (тулбар + область вкладок).
- `src/components/TabList.tsx`: Список вкладок с кнопкой создания и закрытия.
- `src/components/AddressBar.tsx`: Адресная строка с автопоиском через DuckDuckGo и кнопками управления (Назад, Вперед, Обновить, Домой).

## Шаги реализации (DevOps + Coder)
1. Инициализация проекта Tauri v2 + React + TS, установка зависимостей.
2. Написание логики нативного управления вкладками на Rust (Tauri v2 Webview API).
3. Реализация UI на React и Tailwind CSS с тёмной темой.
4. Сборка и проверка (`npm run build && cargo check`).

## Критерии приёмки (DoD)
- Успешная компиляция Rust и сборка React.
- Отсутствие `iframe` для страниц: вкладки рендерятся как нативные Tauri Webview.
- Работает ввод URL и поиск через DuckDuckGo, переключение и закрытие вкладок.
