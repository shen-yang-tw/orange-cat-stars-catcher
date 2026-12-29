#!/usr/bin/env node
// 建置靜態輸出 dist/ 並檢查大小預算與打包衛生。
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const failures = [];

function check(name, ok, detail = '') {
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? ` ${detail}` : ''}`);
  if (!ok) failures.push(name);
}

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

const entries = ['index.html', 'manifest.webmanifest', 'icon.svg', 'src', 'icons'];
for (const entry of entries) {
  const src = join(root, entry);
  if (!existsSync(src)) {
    console.error(`[FAIL] 缺少必要檔案：${entry}`);
    process.exit(1);
  }
  cpSync(src, join(dist, entry), { recursive: true });
}
writeFileSync(join(dist, '.nojekyll'), '');

const files = walk(dist).sort();
let total = 0;
const listing = [];
for (const f of files) {
  const size = statSync(f).size;
  total += size;
  listing.push({ file: relative(dist, f), bytes: size });
  const rel = relative(dist, f);
  const bad = /(^|\/)(\.env|node_modules|__MACOSX|\.DS_Store|\._)/.test(rel);
  check(`hygiene:${rel}`, !bad, bad ? '禁止的檔案' : `${size} bytes`);
}
const indexSize = statSync(join(dist, 'index.html')).size;
check('index_size_budget', indexSize <= 40000, `bytes=${indexSize} limit=40000`);
check('dist_total_budget', total <= 250000, `bytes=${total} limit=250000`);
check('dist_has_no_node_modules', !existsSync(join(dist, 'node_modules')));
check('dist_has_no_source_maps', !files.some((f) => f.endsWith('.map')));
check('dist_has_no_tests', !files.some((f) => /(^|\/)tests\//.test(relative(dist, f).replaceAll('\\', '/'))));

const info = {
  builtAt: new Date().toISOString(),
  files: listing,
  totalBytes: total,
  indexBytes: indexSize,
  limits: { indexBytes: 40000, totalBytes: 250000 },
  result: failures.length ? 'FAIL' : 'PASS',
};
writeFileSync(join(root, 'evidence', 'build-info.json'), JSON.stringify(info, null, 2));
console.log('--- dist listing ---');
for (const item of listing) console.log(`${String(item.bytes).padStart(7)}  ${item.file}`);
console.log(`total: ${total} bytes (${(total / 1024).toFixed(1)} KB)`);
if (failures.length) {
  console.error(`[BLOCKED] build budget/hygiene failed: ${failures.join(', ')}`);
  process.exit(1);
}
console.log('[PASS] build completed and budgets passed');
