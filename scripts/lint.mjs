#!/usr/bin/env node
// 零相依靜態檢查：JS 語法、CSS 基本結構與外部資源、HTML 基本語意、manifest。
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const failures = [];
const checks = [];

function check(name, ok, detail = '') {
  checks.push({ name, ok, detail });
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${detail ? ` ${detail}` : ''}`);
  if (!ok) failures.push(name);
}

function walk(dir, ext) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === 'dist' || entry === 'coverage' || entry.startsWith('.git')) continue;
    const p = join(dir, entry);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...walk(p, ext));
    else if (p.endsWith(ext)) out.push(p);
  }
  return out;
}

// 1. JS 語法
const jsFiles = [
  ...walk(join(root, 'src'), '.js'),
  ...walk(join(root, 'scripts'), '.mjs'),
  ...walk(join(root, 'tests'), '.mjs'),
];
for (const f of jsFiles) {
  const res = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
  check(`js_syntax:${relative(root, f)}`, res.status === 0, res.status === 0 ? '' : (res.stderr || '').trim().split('\n')[0]);
}

// 2. CSS 檢查
const css = readFileSync(join(root, 'src/styles.css'), 'utf8');
const opens = (css.match(/\{/g) || []).length;
const closes = (css.match(/\}/g) || []).length;
const parensOpen = (css.match(/\(/g) || []).length;
const parensClose = (css.match(/\)/g) || []).length;
check('css_braces_balanced', opens === closes, `{=${opens} }=${closes}`);
check('css_parens_balanced', parensOpen === parensClose, `(=${parensOpen} )=${parensClose}`);
check('css_no_import', !/@import\b/i.test(css));
check('css_no_external_url', !/url\(\s*['"]?https?:/i.test(css));
check('css_no_expression', !/expression\s*\(/i.test(css));
check('css_has_focus_visible', /:focus-visible\s*\{[^}]*outline:\s*3px solid var\(--focus\)/s.test(css));
check('css_has_reduced_motion', /@media\s*\(prefers-reduced-motion:\s*reduce\)/.test(css));

// 3. HTML 基本語意
const html = readFileSync(join(root, 'index.html'), 'utf8');
check('html_lang_zh_hant', /<html[^>]+lang="zh-Hant"/.test(html));
check('html_single_h1', (html.match(/<h1\b/g) || []).length === 1);
check('html_has_viewport', /<meta[^>]+name="viewport"[^>]+viewport-fit=cover/.test(html));
check('html_buttons_typed', !/<button(?![^>]*\btype=)/.test(html));
const forbidden = ['用戶', '數據', '視頻', '軟件', '項目', '默認'];
const foundForbidden = forbidden.filter((w) => html.includes(w));
check('html_no_forbidden_terms', foundForbidden.length === 0, foundForbidden.join(','));
check('html_has_noscript', /<noscript>/.test(html));
check('html_has_h1_title', /<h1[^>]*id="startTitle"[^>]*>/.test(html));

// 4. Manifest
try {
  const manifest = JSON.parse(readFileSync(join(root, 'manifest.webmanifest'), 'utf8'));
  check('manifest_parses', true, manifest.name);
  check('manifest_has_icons', Array.isArray(manifest.icons) && manifest.icons.length >= 3);
  check('manifest_display_standalone', manifest.display === 'standalone');
  check('manifest_lang_zh_hant', manifest.lang === 'zh-Hant');
} catch (e) {
  check('manifest_parses', false, String(e.message || e));
}

const failed = checks.filter((c) => !c.ok);
console.log('---');
console.log(`lint: ${checks.length - failed.length}/${checks.length} passed`);
if (failed.length) {
  console.error(`[BLOCKED] lint failed: ${failed.map((f) => f.name).join(', ')}`);
  process.exit(1);
}
console.log('[PASS] lint passed');
