import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const root = process.cwd();
const checkExts = new Set(['.json', '.ts', '.tsx', '.rs', '.toml', '.md', '.mjs', '.cjs']);
const skipDirs = new Set(['node_modules', 'target', 'dist', '.git']);
const bomFiles = [];

function walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skipDirs.has(ent.name)) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      walk(full);
    } else if (checkExts.has(path.extname(ent.name).toLowerCase())) {
      const buf = fs.readFileSync(full);
      if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
        bomFiles.push(path.relative(root, full));
      }
    }
  }
}

walk(root);
if (bomFiles.length > 0) {
  console.error('❌ Обнаружен UTF-8 BOM в файлах:', bomFiles.join(', '));
  process.exit(1);
}
console.log('✅ 1/4 UTF-8 BOM отсутствует во всех исходниках и конфигах');

for (const jf of ['package.json', 'src-tauri/tauri.conf.json']) {
  JSON.parse(fs.readFileSync(path.join(root, jf), 'utf8'));
}
console.log('✅ 2/4 JSON конфиги валидны');

const vlessTs = fs.readFileSync(path.join(root, 'src/vless.ts'), 'utf8');
if (vlessTs.includes('domain:рф') || /protocol:\s*'vless'[\s\S]{0,120}vnext:/.test(vlessTs)) {
  console.error('❌ В src/vless.ts найдены несовместимые с Xray v26 конструкции (domain:рф или vnext)');
  process.exit(1);
}
console.log('✅ 3/4 Генератор конфига Xray v26 проверен');

execSync('npx tsc --noEmit', { stdio: 'inherit' });
console.log('✅ 4/4 TypeScript проверка пройдена без ошибок');
