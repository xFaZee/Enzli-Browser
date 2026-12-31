<div align="center">

# 🛰 Enzli Browser

**Приватность. Антидетект. Свободный доступ. Разведка.**<br>
Десктопный браузер для Windows на Tauri v2 и Rust

![Tauri](https://img.shields.io/badge/Tauri-v2-24C8DB?style=for-the-badge&logo=tauri&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-backend-000000?style=for-the-badge&logo=rust&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Windows](https://img.shields.io/badge/Windows-x64-0078D4?style=for-the-badge)

[![License](https://img.shields.io/github/license/xFaZee/Enzli-Browser?style=flat-square)](LICENSE)
[![Latest Release](https://img.shields.io/github/v/release/xFaZee/Enzli-Browser?style=flat-square)](https://github.com/xFaZee/Enzli-Browser/releases/latest)

[**⬇ Скачать**](https://github.com/xFaZee/Enzli-Browser/releases/latest) · [Возможности](#-возможности) · [Сборка](#-сборка-из-исходников) · [Дисклеймер](#-дисклеймер)

<br>

<!-- <img src="docs/screenshots/main.png" alt="Главное окно Enzli Browser" width="90%"> -->

<br><br>

<!-- <img src="docs/screenshots/extensions.png" alt="Enzli Extensions" width="44%"> -->
<!-- <img src="docs/screenshots/network.png" alt="Сеть и туннели" width="44%"> -->

</div>

---

## 💡 Почему Enzli

Инструменты приватности, туннелирования и разведки встроены в браузер и не требуют набора отдельных программ и расширений.

| Возможность «из коробки» | Enzli Browser | Типичный Chromium-браузер |
|---|:---:|:---:|
| Подмена отпечатков | ✅ | ❌ |
| Нативный блокировщик рекламы | ✅ | Зависит от браузера |
| Аудит утечек и Stealth Score | ✅ | ❌ |
| VLESS / VMess / Trojan | ✅ | ❌ |
| Обход DPI (Zapret) | ✅ | ❌ |
| OSINT-анализ сайта | ✅ | ❌ |
| Одноразовая почта | ✅ | ❌ |
| DNS-over-HTTPS и HTTPS-Only | ✅ | ✅ |
| Расширения Chrome Web Store | ✅ | ✅ |

## ✨ Возможности

### 🧬 Защита, приватность и антидетект

<details open>
<summary><b>Enzli Ghost Identity: управление отпечатком</b></summary>
<br>

Детерминированная генерация профиля: параметры подменяются согласованно и воспроизводимо.

| Слой | Что подменяется |
|---|---|
| Графика | Canvas 2D (шум), WebGL Vendor / Renderer |
| Звук | AudioContext |
| Железо | `hardwareConcurrency`, `deviceMemory`, разрешение экрана |
| Идентификация | User-Agent и HTTP-заголовки `Sec-CH-UA` |
| Локация | Часовой пояс и геолокация: CDP (`Emulation.setTimezoneOverride`) и JS `Intl.DateTimeFormat` |

</details>

<details>
<summary><b>Enzli Shield: блокировщик на adblock-rust</b></summary>
<br>

- Нативный движок [adblock-rust](https://github.com/brave/adblock-rust) от Brave
- 53 600+ правил uAssets против рекламы, трекеров и майнеров
- Белый список сайтов и счётчик заблокированных запросов

</details>

<details>
<summary><b>Enzli Privacy & Leak Tester: полигон анонимности</b></summary>
<br>

Аудит в реальном времени:

- утечка IP через WebRTC STUN
- внешний IP и страна через туннель
- хэш Canvas 2D и рендер WebGL
- Client Hints, DoH / DNS
- общий индекс защиты **Stealth Score 0–100%**

</details>

<details>
<summary><b>ClearURLs и сетевая приватность</b></summary>
<br>

- **Enzli ClearURLs**: удаление UTM-меток и трекинговых параметров при переходах
- DNS-over-HTTPS и режим HTTPS-Only
- Блокировка сторонних cookies и Beacon API
- Заголовок Global Privacy Control (GPC)
- Контроль разрешений: геолокация, камера, микрофон, уведомления, буфер обмена
- Очистка данных при выходе

</details>

### 🌐 Сеть, туннели и обход блокировок

<details open>
<summary><b>VLESS / VMess / Trojan на Xray-core</b></summary>
<br>

- Импорт подписок в формате v2rayN
- Вставка ключей из буфера обмена
- TCP-пинг серверов
- Автоустановка и обновление Xray-core
- HTTP / SOCKS5 прокси с изолированными сетевыми профилями WebView2

</details>

<details>
<summary><b>Маршрутизация трафика</b></summary>
<br>

| Режим | Поведение |
|---|---|
| **Bypass RU** | `.ru`, Госуслуги, банки и соцсети напрямую, остальное через туннель |
| **Global** | Весь трафик через туннель |
| **Выборочный** | Маршрутизация по заданному списку доменов |

</details>

<details>
<summary><b>Zapret DPI Bypass</b></summary>
<br>

Встроенное управление обходом DPI-блокировок (YouTube, Discord): пресеты, списки доменов и умный Watchdog.

</details>

### 🔎 Разведка и продуктивность

| Инструмент | Назначение |
|---|---|
| 📡 **OSINT & Recon Radar** | Анализ открытого сайта: IP, GEO, ASN / провайдер, WAF / CDN, DNS-записи, TLS-сертификаты, заголовки безопасности |
| 📧 **Burner Mail** | Одноразовые ящики с мгновенным приёмом писем и кодов прямо в меню расширений |
| ☁ **Cloud Vault** | Облачное хранилище, шифрованный бэкап и экспорт настроек профиля |

### 🧩 Расширения

- Установка из Chrome Web Store по ссылке или ID
- Загрузка распакованных расширений из папки
- Разделы **«Встроенные»**, **«Каталог Enzli»** и **«Сторонние (CWS)»** с фильтрацией по функциям

### 🎨 Интерфейс

- Собственная рамка окна без системных декораций
- Перетаскивание и открепление вкладок в отдельные окна
- Split View: две панели в одном окне
- Конструктор верхней панели (Header Bar)
- Студия тем и живых обоев стартовой страницы с настройкой затемнения
- Настраиваемое боковое меню и быстрые виджеты

## 🏗 Архитектура

```mermaid
flowchart TB
    UI["UI: React 18 · TypeScript · Tailwind CSS"]
    CORE["Ядро: Tauri v2 · Rust"]
    WV["WebView2 (Chromium)"]
    WIN["Win32 API: окно и вкладки"]
    SHIELD["adblock-rust"]
    NET["Xray-core · Zapret · прокси"]

    UI <-->|IPC| CORE
    CORE --> WV
    CORE --> WIN
    CORE --> SHIELD
    CORE --> NET
```

| Уровень | Технологии |
|---|---|
| Бэкенд | Rust, Tauri v2 |
| Движок страниц | Microsoft WebView2 (Chromium) |
| Интерфейс | React 18, TypeScript, Tailwind CSS |
| Интеграция с ОС | Win32 API |

## 📦 Установка

1. Откройте [**Releases**](https://github.com/xFaZee/Enzli-Browser/releases/latest).
2. Скачайте установщик для Windows x64.
3. Запустите его.

**Автообновление:** браузер тихо проверяет новые релизы на GitHub в фоне. Подлинность обновления подтверждается подписью **Ed25519** (`tauri-plugin-updater`).

## 🛠 Сборка из исходников

**Требования:** Windows x64, [Node.js LTS](https://nodejs.org/), [Rust (MSVC)](https://rustup.rs/), Microsoft C++ Build Tools, [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/).

```powershell
git clone https://github.com/xFaZee/Enzli-Browser.git
cd Enzli-Browser
npm install
npm run tauri dev
```

Релизная сборка:

```powershell
npm run tauri build
```

Результат: `src-tauri\target\release\bundle\`.

<details>
<summary><b>Подпись обновлений</b></summary>
<br>

Для сборки артефактов автообновления задайте приватный ключ:

```powershell
$env:TAURI_SIGNING_PRIVATE_KEY = "<ключ>"
$env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = "<пароль>"
npm run tauri build
```

</details>

## ⚖ Дисклеймер

Enzli Browser предназначен для защиты приватности, исследований и тестирования безопасности в рамках закона.

- Соблюдайте законодательство своей страны, в том числе о средствах обхода блокировок.
- Применяйте OSINT-инструменты только к открытым данным и ресурсам, анализ которых вам разрешён.
- Не используйте браузер для мошенничества, обхода банов, несанкционированного доступа, слежки или нарушения правил сервисов.
- Ни один инструмент не гарантирует полной анонимности.

ПО предоставляется «как есть». Ответственность за его использование несёт пользователь.

---

<div align="center">

**[⬆ Наверх](#-enzli-browser)**

</div>
