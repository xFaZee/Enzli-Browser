<div align="center">

# 🛰 ENZLI BROWSER

### Приватность · Антидетект · Свободный доступ · Разведка

Десктопный браузер для Windows на Tauri v2 и Rust

<img src="https://img.shields.io/badge/Version-v0.1.1-7c3aed?style=for-the-badge&labelColor=0d0d14" alt="Version v0.1.1">
<a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-10b981?style=for-the-badge&labelColor=0d0d14" alt="License MIT"></a>
<img src="https://img.shields.io/badge/Platform-Windows%20x64-06b6d4?style=for-the-badge&labelColor=0d0d14" alt="Platform Windows x64">

<img src="https://img.shields.io/badge/Tauri%20v2-06b6d4?style=flat-square&labelColor=0d0d14&logo=tauri&logoColor=white" alt="Tauri v2">
<img src="https://img.shields.io/badge/Rust-7c3aed?style=flat-square&labelColor=0d0d14&logo=rust&logoColor=white" alt="Rust">
<img src="https://img.shields.io/badge/React%2018-06b6d4?style=flat-square&labelColor=0d0d14&logo=react&logoColor=white" alt="React 18">
<img src="https://img.shields.io/badge/TypeScript-7c3aed?style=flat-square&labelColor=0d0d14&logo=typescript&logoColor=white" alt="TypeScript">
<img src="https://img.shields.io/badge/Tailwind%20CSS-06b6d4?style=flat-square&labelColor=0d0d14&logo=tailwindcss&logoColor=white" alt="Tailwind CSS">

<br>

<a href="https://github.com/xFaZee/Enzli-Browser/releases/latest"><img src="https://img.shields.io/badge/%E2%AC%87%20%D0%A1%D0%9A%D0%90%D0%A7%D0%90%D0%A2%D0%AC%20%D0%94%D0%9B%D0%AF%20WINDOWS%20%28x64%29-10b981?style=for-the-badge&labelColor=0d0d14" alt="⬇ СКАЧАТЬ ДЛЯ WINDOWS (x64)" height="44"></a>

<a href="#-возможности"><img src="https://img.shields.io/badge/%E2%9C%A8%20%D0%92%D0%9E%D0%97%D0%9C%D0%9E%D0%96%D0%9D%D0%9E%D0%A1%D0%A2%D0%98-7c3aed?style=for-the-badge&labelColor=0d0d14" alt="✨ ВОЗМОЖНОСТИ"></a>
<a href="#-архитектура"><img src="https://img.shields.io/badge/%F0%9F%8F%97%20%D0%90%D0%A0%D0%A5%D0%98%D0%A2%D0%95%D0%9A%D0%A2%D0%A3%D0%A0%D0%90-06b6d4?style=for-the-badge&labelColor=0d0d14" alt="🏗 АРХИТЕКТУРА"></a>
<a href="#-сборка-из-исходников"><img src="https://img.shields.io/badge/%F0%9F%9B%A0%20%D0%A1%D0%91%D0%9E%D0%A0%D0%9A%D0%90-7c3aed?style=for-the-badge&labelColor=0d0d14" alt="🛠 СБОРКА"></a>
<a href="#-дисклеймер"><img src="https://img.shields.io/badge/%E2%9A%96%20%D0%94%D0%98%D0%A1%D0%9A%D0%9B%D0%95%D0%99%D0%9C%D0%95%D0%A0-06b6d4?style=for-the-badge&labelColor=0d0d14" alt="⚖ ДИСКЛЕЙМЕР"></a>

</div>

<div align="center">

<a href="docs/screenshots/main.png"><img src="docs/screenshots/main.png" alt="Главное окно Enzli Browser" width="95%"></a>

<table>
<tr>
<td width="33%" align="center" valign="top">
<img src="https://img.shields.io/badge/PRIVACY-Leak%20Tester-10b981?style=for-the-badge&labelColor=0d0d14" alt="Privacy: Leak Tester"><br>
<a href="docs/screenshots/privacy.png"><img src="docs/screenshots/privacy.png" alt="Приватность и Leak Tester" width="100%"></a><br>
<sub>Аудит утечек и Stealth Score</sub>
</td>
<td width="33%" align="center" valign="top">
<img src="https://img.shields.io/badge/MODULES-Extensions-7c3aed?style=for-the-badge&labelColor=0d0d14" alt="Modules: Extensions"><br>
<a href="docs/screenshots/extensions.png"><img src="docs/screenshots/extensions.png" alt="Встроенные модули и расширения" width="100%"></a><br>
<sub>Модули, Zapret и расширения CWS</sub>
</td>
<td width="33%" align="center" valign="top">
<img src="https://img.shields.io/badge/NETWORK-Xray--core-06b6d4?style=for-the-badge&labelColor=0d0d14" alt="Network: Xray-core"><br>
<a href="docs/screenshots/network.png"><img src="docs/screenshots/network.png" alt="VLESS и маршрутизация" width="100%"></a><br>
<sub>VLESS и маршрутизация трафика</sub>
</td>
</tr>
</table>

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

## 💎 Ключевые модули

<table>
<tr>
<td width="50%" valign="top">
<img src="https://img.shields.io/badge/Anti--Detect-7c3aed?style=flat-square&labelColor=0d0d14" alt="Anti-Detect">
<h3>🧬 Ghost Identity</h3>
<p>Детерминированная подмена отпечатка: графика, звук, железо, User-Agent и локация.</p>
</td>
<td width="50%" valign="top">
<img src="https://img.shields.io/badge/Core-7c3aed?style=flat-square&labelColor=0d0d14" alt="Core">
<h3>🛡 Enzli Shield</h3>
<p>Нативный блокировщик на adblock-rust: 53 600+ правил против рекламы, трекеров и майнеров.</p>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="https://img.shields.io/badge/Network-06b6d4?style=flat-square&labelColor=0d0d14" alt="Network">
<h3>🌐 Туннели</h3>
<p>VLESS, VMess и Trojan на Xray-core, HTTP / SOCKS5 и гибкая маршрутизация.</p>
</td>
<td width="50%" valign="top">
<img src="https://img.shields.io/badge/Network-06b6d4?style=flat-square&labelColor=0d0d14" alt="Network">
<h3>⚡ Zapret DPI Bypass</h3>
<p>Обход DPI-блокировок YouTube и Discord с пресетами и Watchdog.</p>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="https://img.shields.io/badge/OSINT-10b981?style=flat-square&labelColor=0d0d14" alt="OSINT">
<h3>📡 OSINT &amp; Recon Radar</h3>
<p>IP, ASN, WAF / CDN, DNS, TLS и заголовки безопасности открытого сайта.</p>
</td>
<td width="50%" valign="top">
<img src="https://img.shields.io/badge/UI-06b6d4?style=flat-square&labelColor=0d0d14" alt="UI">
<h3>🎨 Интерфейс</h3>
<p>Своя рамка окна, открепление вкладок, Split View, темы и живые обои.</p>
</td>
</tr>
</table>

---

## ✨ Возможности

### 🧬 Защита, приватность и антидетект

<img src="https://img.shields.io/badge/Anti--Detect-7c3aed?style=flat-square&labelColor=0d0d14" alt="Anti-Detect"> <img src="https://img.shields.io/badge/Core-7c3aed?style=flat-square&labelColor=0d0d14" alt="Core">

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

<img src="https://img.shields.io/badge/Network-06b6d4?style=flat-square&labelColor=0d0d14" alt="Network">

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

<img src="https://img.shields.io/badge/OSINT-10b981?style=flat-square&labelColor=0d0d14" alt="OSINT">

| Инструмент | Тег | Назначение |
|:---|:---:|:---|
| 📡 **OSINT & Recon Radar** | <img src="https://img.shields.io/badge/OSINT-10b981?style=flat-square&labelColor=0d0d14" alt="OSINT"> | Анализ открытого сайта: IP, GEO, ASN / провайдер, WAF / CDN, DNS-записи, TLS-сертификаты, заголовки безопасности |
| 📧 **Burner Mail** | <img src="https://img.shields.io/badge/OSINT-10b981?style=flat-square&labelColor=0d0d14" alt="OSINT"> | Одноразовые ящики с мгновенным приёмом писем и кодов прямо в меню расширений |
| ☁ **Cloud Vault** | <img src="https://img.shields.io/badge/Core-7c3aed?style=flat-square&labelColor=0d0d14" alt="Core"> | Облачное хранилище, шифрованный бэкап и экспорт настроек профиля |

### 🧩 Расширения

<img src="https://img.shields.io/badge/Core-7c3aed?style=flat-square&labelColor=0d0d14" alt="Core">

- Установка из Chrome Web Store по ссылке или ID
- Загрузка распакованных расширений из папки
- Разделы **«Встроенные»**, **«Каталог Enzli»** и **«Сторонние (CWS)»** с фильтрацией по функциям

### 🎨 Интерфейс

<img src="https://img.shields.io/badge/UI-06b6d4?style=flat-square&labelColor=0d0d14" alt="UI">

- Собственная рамка окна без системных декораций
- Перетаскивание и открепление вкладок в отдельные окна
- Split View: две панели в одном окне
- Конструктор верхней панели (Header Bar)
- Студия тем и живых обоев стартовой страницы с настройкой затемнения
- Настраиваемое боковое меню и быстрые виджеты

## 🏗 Архитектура

```text
┌────────────────────────────────────────────────────────────┐
│                      ENZLI  BROWSER                        │
├────────────────────────────────────────────────────────────┤
│  UI             React 18 · TypeScript · Tailwind CSS       │
└──────────────────────────────┬─────────────────────────────┘
                               │  Tauri IPC
┌──────────────────────────────┴─────────────────────────────┐
│  CORE           Tauri v2 · Rust                            │
└───────┬──────────────┬──────────────┬──────────────┬───────┘
        │              │              │              │
 ┌──────┴─────┐ ┌──────┴─────┐ ┌──────┴─────┐ ┌──────┴─────┐
 │  WebView2  │ │ Win32 API  │ │  adblock-  │ │  Network   │
 │ (Chromium) │ │ окно       │ │  rust      │ │ Xray-core  │
 │            │ │ вкладки    │ │  Shield    │ │ Zapret     │
 │            │ │ Split View │ │            │ │ Proxy      │
 └────────────┘ └────────────┘ └────────────┘ └────────────┘
```

---

## 📦 Установка

1. Откройте [**Releases**](https://github.com/xFaZee/Enzli-Browser/releases/latest).
2. Скачайте установщик для Windows x64.
3. Запустите его.

**Автообновление:** браузер тихо проверяет новые релизы на GitHub в фоне. Подлинность обновления подтверждается подписью **Ed25519** (`tauri-plugin-updater`).

---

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

---

## ⚖ Дисклеймер

Enzli Browser предназначен для защиты приватности, исследований и тестирования безопасности в рамках закона.

- Соблюдайте законодательство своей страны, в том числе о средствах обхода блокировок.
- Применяйте OSINT-инструменты только к открытым данным и ресурсам, анализ которых вам разрешён.
- Не используйте браузер для мошенничества, обхода банов, несанкционированного доступа, слежки или нарушения правил сервисов.
- Ни один инструмент не гарантирует полной анонимности.

ПО предоставляется «как есть». Ответственность за его использование несёт пользователь.

---

<div align="center">

<a href="#-enzli-browser"><img src="https://img.shields.io/badge/%E2%AC%86%20%D0%9D%D0%90%D0%92%D0%95%D0%A0%D0%A5-7c3aed?style=flat-square&labelColor=0d0d14" alt="⬆ НАВЕРХ"></a>

</div>
