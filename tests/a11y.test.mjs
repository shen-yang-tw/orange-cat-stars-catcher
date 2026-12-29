import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const css = readFileSync(resolve(root, 'src/styles.css'), 'utf8');
const html = readFileSync(resolve(root, 'index.html'), 'utf8');

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
}
function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
function tokens() {
  const map = {};
  for (const m of css.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{3,8})\s*;/g)) {
    map[m[1]] = m[2];
  }
  return map;
}

test('A11Y-1 色票對比：一般文字 ≥4.5:1、大字與 UI 元件 ≥3:1', () => {
  const c = tokens();
  const pairsNormal = [
    ['cream', 'ink-950'], ['cream', 'ink-900'], ['cream', 'ink-850'], ['cream', 'hud-solid'], ['cream', 'ghost-bg'],
    ['muted', 'ink-850'], ['muted', 'hud-solid'], ['muted', 'ghost-bg'], ['muted', 'ink-900'],
    ['cta-ink', 'gold-light'], ['cta-ink', 'gold'], ['cta-ink', 'gold-deep'],
    ['gold', 'hud-solid'], ['gold-light', 'hud-solid'], ['gold', 'ink-850'],
    ['pink', 'ink-850'], ['mint', 'ink-850'], ['danger-ink', 'danger-bg'],
  ];
  for (const [fg, bg] of pairsNormal) {
    assert.ok(c[fg] && c[bg], `missing token ${fg}/${bg}`);
    const ratio = contrast(c[fg], c[bg]);
    assert.ok(ratio >= 4.5, `${fg} on ${bg} contrast ${ratio.toFixed(2)} < 4.5`);
  }
  const pairsUi = [
    ['focus', 'ink-950'], ['focus', 'ink-850'], ['focus', 'hud-solid'], ['focus', 'ghost-bg'],
    ['gold', 'ink-950'], ['teal', 'ink-850'],
  ];
  for (const [fg, bg] of pairsUi) {
    const ratio = contrast(c[fg], c[bg]);
    assert.ok(ratio >= 3, `${fg} on ${bg} contrast ${ratio.toFixed(2)} < 3`);
  }
  // 焦點樣式固定 3px #FFE08A（var(--focus) 必須等於 #FFE08A）
  assert.equal(c.focus.toLowerCase(), '#ffe08a');
});

test('A11Y-6 焦點可視樣式與 reduced-motion 規則存在', () => {
  assert.match(css, /button:focus-visible\s*\{[^}]*outline:\s*3px solid var\(--focus\);[^}]*outline-offset:\s*2px;/s);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*animation-duration:\s*0\.01ms\s*!important/);
  assert.match(css, /\.touch-only\s*\{[^}]*display:\s*none/s);
  assert.match(css, /@media\s*\(hover:\s*none\)\s*and\s*\(pointer:\s*coarse\)/);
});

test('CSP meta 與安全結構：完整生效指令、無 inline script/style/事件屬性', () => {
  const m = /<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i.exec(html);
  assert.ok(m, 'missing CSP meta');
  const csp = m[1];
  for (const d of [
    "default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self' data:",
    "font-src 'self'", "connect-src 'none'", "media-src 'none'", "object-src 'none'",
    "base-uri 'none'", "form-action 'none'",
  ]) {
    assert.ok(csp.includes(d), `CSP missing ${d}`);
  }
  assert.ok(!/unsafe-inline|unsafe-eval/.test(csp));
  assert.ok(!/frame-ancestors|report-uri/.test(csp), 'meta 無效指令不應寫入（以零嵌入補償）');
  assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), 'inline script found');
  assert.ok(!/<[^>]+\son[a-z]+\s*=\s*["']/i.test(html), 'inline event handler found');
  assert.ok(!/<[^>]+\sstyle\s*=\s*["']/i.test(html), 'inline style attr found');
  assert.ok(!/<iframe\b|<object\b|<embed\b|<form\b/i.test(html), 'embedding/form found');
  assert.ok(!/\b(?:src|href)\s*=\s*["']https?:\/\//i.test(html), 'external resource found');
});

test('HTML 無障礙結構：dialog 語意、aria 標籤、按鈕型別、hidden overlay、live region', () => {
  assert.match(html, /<html lang="zh-Hant">/);
  const dialogs = html.match(/role="dialog"/g) || [];
  assert.equal(dialogs.length, 3);
  const modals = html.match(/aria-modal="true"/g) || [];
  assert.equal(modals.length, 3);
  for (const id of ['startTitle', 'pauseTitle', 'overTitle']) {
    assert.ok(html.includes(`aria-labelledby="${id}"`));
    assert.ok(html.includes(`id="${id}"`));
  }
  assert.ok(html.includes('id="liveRegion"'));
  assert.match(html, /id="liveRegion"[^>]*role="status"[^>]*aria-live="polite"/);
  assert.match(html, /id="game"[^>]*role="img"[^>]*aria-label="/);
  assert.match(html, /id="lives"[^>]*role="img"[^>]*aria-label="剩餘生命 3 顆"/);
  assert.match(html, /<output id="score"/);
  assert.ok(!/<button(?![^>]*\btype=)/.test(html), 'button without type');
  // pause 與 over overlay 預設 hidden
  assert.match(html, /<section id="pauseScreen"[^>]*hidden>/);
  assert.match(html, /<section id="overScreen"[^>]*hidden>/);
  // 音效按鈕皆具 aria-label（icon-only 或含文字）
  const soundButtons = html.match(/<button[^>]*class="[^"]*js-sound[^"]*"[^>]*>/g) || [];
  assert.ok(soundButtons.length >= 3);
  for (const b of soundButtons) assert.match(b, /aria-label="音效：開啟"/);
  // 觸控目標 CSS 基礎尺寸 ≥44px
  assert.match(css, /\.icon-btn,\s*\.card-sound\s*\{[^}]*width:\s*44px;[^}]*height:\s*44px;/s);
  assert.match(css, /\.btn\s*\{[^}]*min-height:\s*48px;/s);
});
