import fs from 'fs';
import path from 'path';

const SRC_DIR = './src';
const TAURI_SRC_DIR = './src-tauri/src';
const OUTPUT_FILE = './PROJECT_MAP.md';

const DOMAIN_HINTS = {
  shield: 'Блокировщик рекламы (adblock-rust)',
  ghost: 'Антидетект и подмена отпечатков',
  burner: 'Одноразовая почта (Burner Mail)',
  zapret: 'Обход DPI-блокировок (Zapret)',
  vless: 'Прокси-туннели Xray-core (VLESS/VMess)',
  vault: 'Зашифрованное хранилище аккаунтов и сессий',
  cloud: 'Облачная синхронизация и TOTP',
  osint: 'OSINT-сканер и разведка сайтов',
  webview: 'Управление вкладками и WebView2',
  tab: 'Управление вкладками',
  download: 'Менеджер загрузок',
  extension: 'Управление расширениями Chrome',
  cws: 'Установка из Chrome Web Store',
  settings: 'Настройки и бэкапы профиля',
  theme: 'Темы оформления и рендер фона',
  backdrop: 'Генерация фонов интерфейса',
  layout: 'Разметка окна и Split View',
  win: 'Управление окном Windows (Win32)',
  privacy: 'Конфигурация приватности и очистка данных',
  updater: 'Автообновление через GitHub Releases'
};

const ACTION_HINTS = {
  get: 'Получение:', fetch: 'Загрузка:', set: 'Установка:',
  save: 'Сохранение:', load: 'Загрузка:', toggle: 'Переключение:',
  start: 'Запуск:', stop: 'Остановка:', check: 'Проверка:',
  install: 'Установка:', update: 'Обновление:', delete: 'Удаление:',
  remove: 'Удаление:', clear: 'Очистка:', wipe: 'Полная очистка:',
  open: 'Открытие:', close: 'Закрытие:', pick: 'Диалог выбора:',
  export: 'Экспорт:', import: 'Импорт:', scan: 'Сканирование:',
  ping: 'Пинг:', render: 'Рендер:', sync: 'Синхронизация:'
};

function autoDescribe(id) {
  const lower = id.toLowerCase();
  let action = '';
  let domain = '';
  for (const [k, v] of Object.entries(ACTION_HINTS)) {
    if (lower.startsWith(k + '_') || lower.includes('_' + k)) { action = v + ' '; break; }
  }
  for (const [k, v] of Object.entries(DOMAIN_HINTS)) {
    if (lower.includes(k)) { domain = v; break; }
  }
  return (action || domain) ? `${action}${domain || id}`.trim() : 'Вспомогательный модуль/команда';
}

function getFiles(dir, exts, list = []) {
  if (!fs.existsSync(dir)) return list;
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) getFiles(p, exts, list);
    else if (exts.includes(path.extname(p))) list.push(p);
  }
  return list;
}

function parseRust() {
  const files = getFiles(TAURI_SRC_DIR, ['.rs']);
  const commands = [];
  const rustEvents = [];

  for (const file of files) {
    const normPath = file.replace(/\\/g, '/');
    const lines = fs.readFileSync(file, 'utf-8').split('\n');

    for (let i = 0; i < lines.length; i++) {
      if (lines[i].includes('#[tauri::command]')) {
        let desc = [];
        let j = i - 1;
        while (j >= 0 && lines[j].trim().startsWith('//')) {
          desc.unshift(lines[j].trim().replace(/^\/\/\/?\s*/, ''));
          j--;
        }

        let sigLines = [];
        let fnLine = i + 1;
        for (let k = i + 1; k < Math.min(i + 12, lines.length); k++) {
          sigLines.push(lines[k].trim());
          if (lines[k].includes('{')) break;
        }
        const fullSig = sigLines.join(' ').replace(/\{.*$/, '').trim();
        const fnMatch = fullSig.match(/fn\s+([a-zA-Z0-9_]+)\s*\(([^)]*)\)(?:\s*->\s*(.+))?/);

        if (fnMatch) {
          const [, fnName, rawArgs, retType] = fnMatch;
          const cleanArgs = rawArgs
            .split(',')
            .map(a => a.trim())
            .filter(a => a && !a.includes('State<') && !a.includes('AppHandle') && !a.includes('Window'))
            .join(', ');

          commands.push({
            name: fnName,
            file: normPath,
            line: fnLine + 1,
            args: cleanArgs || '()',
            ret: (retType || '()').trim(),
            description: desc.join(' ') || autoDescribe(fnName),
            usedIn: []
          });
        }
      }

      const emitMatch = lines[i].match(/\.emit(?:_to)?\s*\(\s*["']([^"']+)["']/);
      if (emitMatch) {
        rustEvents.push({ event: emitMatch[1], file: normPath, line: i + 1 });
      }
    }
  }
  return { commands, rustEvents };
}
function parseFrontend(commands) {
  const files = getFiles(SRC_DIR, ['.ts', '.tsx']);
  const modules = [];
  const brokenCalls = [];
  const constants = [];
  const uiListeners = [];

  for (const file of files) {
    const normPath = file.replace(/\\/g, '/');
    const baseName = path.basename(file, path.extname(file));
    const lines = fs.readFileSync(file, 'utf-8').split('\n');

    let fileDesc = (lines[0]?.trim().startsWith('//') && !lines[0].includes('reference types'))
      ? lines[0].trim().replace(/^\/\/\/?\s*/, '')
      : autoDescribe(baseName);

    const calledCommands = new Set();

    lines.forEach((line, idx) => {
      const lineNum = idx + 1;

      for (const m of line.matchAll(/invoke(?:<[^>]+>)?\(\s*['"`]([a-zA-Z0-9_]+)['"`]/g)) {
        const cmdName = m[1];
        calledCommands.add(cmdName);
        const found = commands.filter(c => c.name === cmdName);
        if (found.length > 0) found.forEach(c => c.usedIn.push(`${normPath}:${lineNum}`));
        else brokenCalls.push({ cmd: cmdName, loc: `${normPath}:${lineNum}` });
      }

      for (const m of line.matchAll(/listen(?:<[^>]+>)?\(\s*['"`]([^'"`]+)['"`]/g)) {
        uiListeners.push({ event: m[1], loc: `${normPath}:${lineNum}` });
      }

      const constMatch = line.match(/^(?:export\s+)?const\s+([A-Z][A-Z0-9_]{3,})\s*=\s*([^;]+)/);
      if (constMatch) {
        constants.push({
          name: constMatch[1],
          value: constMatch[2].trim().slice(0, 60),
          loc: `${normPath}:${lineNum}`
        });
      }
    });

    modules.push({ file: normPath, baseName, description: fileDesc, calls: [...calledCommands] });
  }

  return { modules, brokenCalls, constants, uiListeners };
}

function generate() {
  const { commands, rustEvents } = parseRust();
  const { modules, brokenCalls, constants, uiListeners } = parseFrontend(commands);

  let md = `# 🗺 Карта проекта Enzli Browser\n\n`;
  md += `> Индекс проекта. Поиск контекста: \`npm run inspect -- <символ>\`\n\n`;

  const nameCounts = commands.reduce((acc, c) => { acc[c.name] = (acc[c.name] || 0) + 1; return acc; }, {});
  const duplicates = Object.entries(nameCounts).filter(([, count]) => count > 1);

  if (brokenCalls.length > 0 || duplicates.length > 0) {
    md += `## 🚨 Аномалии и рассинхрон\n\n`;
    brokenCalls.forEach(b => md += `- **Нет команды в Rust:** \`${b.cmd}\` в \`${b.loc}\`\n`);
    duplicates.forEach(([name]) => {
      const locs = commands.filter(c => c.name === name).map(c => `\`${c.file}:${c.line}\``).join(', ');
      md += `- **Дубликат команды:** \`${name}\` в ${locs}\n`;
    });
    md += `\n`;
  }

  md += `## 🕸 Архитектура связей (UI → Rust)\n\n\`\`\`mermaid\ngraph LR\n`;
  const edges = new Set();
  for (const mod of modules) {
    for (const call of mod.calls) {
      const target = commands.find(c => c.name === call);
      if (target) edges.add(`  ${mod.baseName}[${mod.baseName}] --> ${path.basename(target.file, '.rs')}((${path.basename(target.file, '.rs')}.rs))`);
    }
  }
  md += [...edges].join('\n') + `\n\`\`\`\n\n`;

  if (rustEvents.length > 0 || uiListeners.length > 0) {
    md += `## 📡 События Tauri (Rust emit ↔ UI listen)\n\n| Событие | Отправитель | Подписчик |\n| :--- | :--- | :--- |\n`;
    const allEvents = [...new Set([...rustEvents.map(e => e.event), ...uiListeners.map(l => l.event)])];
    for (const ev of allEvents) {
      const s = rustEvents.filter(e => e.event === ev).map(e => `\`${e.file}:${e.line}\``).join('<br>') || '—';
      const r = uiListeners.filter(l => l.event === ev).map(l => `\`${l.loc}\``).join('<br>') || '⚠️ *Нет подписчика*';
      md += `| \`${ev}\` | ${s} | ${r} |\n`;
    }
    md += `\n`;
  }

  if (constants.length > 0) {
    md += `## 🔑 Константы и маршруты Frontend\n\n| Константа | Значение | Где объявлена |\n| :--- | :--- | :--- |\n`;
    for (const c of constants) md += `| \`${c.name}\` | \`${c.value.replace(/\|/g, '\\|')}\` | \`${c.loc}\` |\n`;
    md += `\n`;
  }

  md += `## ⚡ Контракты Tauri IPC (Rust ↔ Frontend)\n\n| Команда | Сигнатура | Место в Rust | Описание | Вызовы в UI |\n| :--- | :--- | :--- | :--- | :--- |\n`;
  for (const cmd of commands) {
    const callers = cmd.usedIn.length > 0 ? cmd.usedIn.map(f => `\`${f}\``).join('<br>') : '⚠️ *Не используется*';
    const sig = `\`(${cmd.args}) -> ${cmd.ret}\``.replace(/\|/g, '\\|');
    md += `| \`${cmd.name}\` | ${sig} | \`${cmd.file}:${cmd.line}\` | ${cmd.description} | ${callers} |\n`;
  }

  md += `\n## 🧩 Модули Frontend (\`src/\`)\n\n| Файл | Назначение | Используемые команды |\n| :--- | :--- | :--- |\n`;
  for (const mod of modules) {
    const calls = mod.calls.length > 0 ? mod.calls.map(c => `\`${c}\``).join(', ') : '—';
    md += `| \`${mod.file}\` | ${mod.description} | ${calls} |\n`;
  }

  fs.writeFileSync(OUTPUT_FILE, md, 'utf-8');
  console.log(`✅ Карта обновлена: ${OUTPUT_FILE} (Команд: ${commands.length}, Констант: ${constants.length})`);
}

generate();
