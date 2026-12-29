#!/usr/bin/env node
// 執行完整 Node 測試並檢查 engine.js 覆蓋率門檻：行 ≥90%、分支 ≥85%。
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const testsDir = join(root, 'tests');
const testFiles = readdirSync(testsDir).filter((f) => f.endsWith('.test.mjs')).sort().map((f) => join('tests', f));
const covDir = join(root, 'coverage');
mkdirSync(covDir, { recursive: true });
const lcovPath = join(covDir, 'lcov.info');

const args = [
  '--test',
  '--experimental-test-coverage',
  '--test-reporter=spec',
  '--test-reporter-destination=stdout',
  '--test-reporter=lcov',
  `--test-reporter-destination=${lcovPath}`,
  ...testFiles,
];
const res = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
if (res.stdout) process.stdout.write(res.stdout);
if (res.stderr) process.stderr.write(res.stderr);
if (res.status !== 0) {
  console.error(`[FAIL] Node 測試失敗（exit ${res.status}）`);
  process.exit(1);
}
if (!existsSync(lcovPath)) {
  console.error('[FAIL] 找不到 lcov.info，無法檢查覆蓋率');
  process.exit(1);
}

const lcov = readFileSync(lcovPath, 'utf8');
const blocks = lcov.split('end_of_record').map((b) => b.trim()).filter(Boolean);
let engine = null;
for (const b of blocks) {
  const sf = /^SF:(.+)$/m.exec(b)?.[1] || '';
  if (sf.endsWith('src/engine.js')) {
    const num = (key) => Number(new RegExp(`^${key}:(\\d+)$`, 'm').exec(b)?.[1] || 0);
    engine = {
      sf,
      linesFound: num('LF'), linesHit: num('LH'),
      branchesFound: num('BRF'), branchesHit: num('BRH'),
      functionsFound: num('FNF'), functionsHit: num('FNH'),
    };
    break;
  }
}
if (!engine || engine.linesFound === 0) {
  console.error('[FAIL] 找不到 engine.js 的覆蓋率資料');
  process.exit(1);
}
const linePct = (engine.linesHit / engine.linesFound) * 100;
const branchPct = engine.branchesFound ? (engine.branchesHit / engine.branchesFound) * 100 : 100;
const funcPct = engine.functionsFound ? (engine.functionsHit / engine.functionsFound) * 100 : 100;
console.log('--- engine.js coverage ---');
console.log(`lines: ${engine.linesHit}/${engine.linesFound} = ${linePct.toFixed(2)}% (門檻 ≥90%)`);
console.log(`branches: ${engine.branchesHit}/${engine.branchesFound} = ${branchPct.toFixed(2)}% (門檻 ≥85%)`);
console.log(`functions: ${engine.functionsHit}/${engine.functionsFound} = ${funcPct.toFixed(2)}%`);
const ok = linePct >= 90 && branchPct >= 85;
if (!ok) {
  console.error('[BLOCKED] engine.js 覆蓋率未達門檻');
  process.exit(1);
}
console.log('[PASS] 測試與 engine.js 覆蓋率門檻通過');
