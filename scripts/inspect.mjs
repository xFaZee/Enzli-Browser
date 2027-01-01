import fs from 'fs';
import path from 'path';

const query = process.argv[2];
const explicitCtx = process.argv[3] ? parseInt(process.argv[3], 10) : null;

if (!query) {
  console.log('Использование: npm run inspect -- <символ> [строк_контекста]');
  process.exit(1);
}

function walk(dir, list = []) {
  if (!fs.existsSync(dir)) return list;
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p, list);
    else if (['.ts', '.tsx', '.rs'].includes(path.extname(p))) list.push(p);
  }
  return list;
}

const hits = [];
for (const file of [...walk('./src'), ...walk('./src-tauri/src')]) {
  const norm = file.replace(/\\/g, '/');
  const lines = fs.readFileSync(file, 'utf-8').split('\n');
  lines.forEach((line, idx) => {
    if (line.includes(query) && !line.trim().startsWith('import ')) {
      hits.push({ file: norm, idx, lines });
    }
  });
}

if (hits.length === 0) {
  console.log(`Совпадений для "${query}" не найдено.`);
  process.exit(0);
}

// Если совпадений много и контекст не задан явно — даем сжатый список
const ctx = explicitCtx !== null ? explicitCtx : (hits.length <= 2 ? 8 : 0);
console.log(`Найдено совпадений (без импортов): ${hits.length}\n`);

for (const { file, idx, lines } of hits) {
  if (ctx === 0) {
    console.log(`${file}:${idx + 1} | ${lines[idx].trim()}`);
  } else {
    const start = Math.max(0, idx - Math.floor(ctx / 2));
    const end = Math.min(lines.length, idx + Math.ceil(ctx / 2) + 1);
    console.log(`=== ${file}:${idx + 1} ===`);
    for (let i = start; i < end; i++) {
      console.log(`${i === idx ? '>>' : '  '} ${String(i + 1).padStart(4, ' ')} | ${lines[i]}`);
    }
  }
}
