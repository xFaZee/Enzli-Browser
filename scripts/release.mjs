import fs from 'node:fs';
import { execSync } from 'node:child_process';

const ver = (process.argv[2] || '').replace(/^v/i, '').trim();
if (!/^\d+\.\d+\.\d+$/.test(ver)) {
  console.error('?????????????: npm run release 0.2.0');
  process.exit(1);
}

const writeAtomic = (file, content) => {
  fs.writeFileSync(file + '.tmp', content, 'utf8');
  fs.renameSync(file + '.tmp', file);
};

// 1. package.json
const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
pkg.version = ver;
writeAtomic('package.json', JSON.stringify(pkg, null, 2) + '\n');

// 2. src-tauri/tauri.conf.json
const conf = JSON.parse(fs.readFileSync('src-tauri/tauri.conf.json', 'utf8'));
conf.version = ver;
writeAtomic('src-tauri/tauri.conf.json', JSON.stringify(conf, null, 2) + '\n');

// 3. src-tauri/Cargo.toml
let cargo = fs.readFileSync('src-tauri/Cargo.toml', 'utf8');
cargo = cargo.replace(/^version\s*=\s*"[^"]+"/m, `version = "${ver}"`);
writeAtomic('src-tauri/Cargo.toml', cargo);

// 4. README.md badge
if (fs.existsSync('README.md')) {
  let md = fs.readFileSync('README.md', 'utf8');
  md = md.replace(/badge\/Version-v[0-9.]+-7c3aed/g, `badge/Version-v${ver}-7c3aed`);
  md = md.replace(/alt="Version v[0-9.]+"/g, `alt="Version v${ver}"`);
  writeAtomic('README.md', md);
}

console.log(`?????? ????????? ?? ${ver} ? package.json, tauri.conf.json ? Cargo.toml`);

execSync('git add .', { stdio: 'inherit' });
execSync(`git commit -m "Release v${ver}"`, { stdio: 'inherit' });
execSync(`git tag v${ver}`, { stdio: 'inherit' });
execSync('git push origin main --tags', { stdio: 'inherit' });

console.log(`????? v${ver} ????????? ?? GitHub Actions!`);
