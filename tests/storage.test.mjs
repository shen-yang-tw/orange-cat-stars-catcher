import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BEST_KEY,
  MUTED_KEY,
  MAX_BEST,
  sanitizeBest,
  parseMuted,
  createSafeStorage,
} from '../src/storage.js';

function fakeProvider(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
  };
}

test('sanitizeBest：非法與邊界值安全夾制', () => {
  assert.equal(sanitizeBest('abc'), 0);
  assert.equal(sanitizeBest('-5'), 0);
  assert.equal(sanitizeBest('-0.5'), 0);
  assert.equal(sanitizeBest('0'), 0);
  assert.equal(sanitizeBest('42'), 42);
  assert.equal(sanitizeBest(' 42 '), 42);
  assert.equal(sanitizeBest('12.9'), 12);
  assert.equal(sanitizeBest('9999999'), MAX_BEST);
  assert.equal(sanitizeBest('999999'), MAX_BEST);
  assert.equal(sanitizeBest(null), 0);
  assert.equal(sanitizeBest(undefined), 0);
  assert.equal(sanitizeBest(NaN), 0);
  assert.equal(sanitizeBest(Infinity), 0);
  assert.equal(sanitizeBest(-3), 0);
  assert.equal(sanitizeBest(77.8), 77);
  assert.equal(sanitizeBest(1e12), MAX_BEST);
  assert.equal(sanitizeBest(''), 0);
  assert.equal(sanitizeBest('   '), 0);
  assert.equal(sanitizeBest('1e3'), 1000);
});

test('parseMuted：只有 1／true 視為靜音', () => {
  assert.equal(parseMuted('1'), true);
  assert.equal(parseMuted('0'), false);
  assert.equal(parseMuted('true'), false);
  assert.equal(parseMuted('false'), false);
  assert.equal(parseMuted(null), false);
  assert.equal(parseMuted(''), false);
});

test('createSafeStorage：正常讀寫、損毀資料回預設、最高分夾制', () => {
  const p = fakeProvider();
  const s = createSafeStorage(p);
  assert.equal(s.mode, 'local');
  assert.equal(s.readBest(), 0);
  assert.equal(s.readMuted(), false);

  assert.equal(s.writeBest(120), 120);
  assert.equal(p.map.get(BEST_KEY), '120');
  assert.equal(s.readBest(), 120);

  assert.equal(s.writeMuted(true), true);
  assert.equal(p.map.get(MUTED_KEY), '1');
  assert.equal(s.readMuted(), true);
  assert.equal(s.writeMuted(false), false);
  assert.equal(s.readMuted(), false);

  // 損毀資料
  p.map.set(BEST_KEY, 'abc');
  assert.equal(s.readBest(), 0);
  p.map.set(BEST_KEY, '-5');
  assert.equal(s.readBest(), 0);
  p.map.set(BEST_KEY, '9999999');
  assert.equal(s.readBest(), MAX_BEST);
  p.map.set(BEST_KEY, '12.9');
  assert.equal(s.readBest(), 12);
  p.map.set(MUTED_KEY, 'garbage');
  assert.equal(s.readMuted(), false);
  s.writeBest('abc');
  assert.equal(p.map.get(BEST_KEY), '0');
  s.writeBest(99999999);
  assert.equal(p.map.get(BEST_KEY), '999999');
});

test('createSafeStorage：getItem／setItem 丟例外時降級記憶體 fallback 不崩潰', () => {
  const throwing = {
    getItem() {
      throw new Error('storage disabled');
    },
    setItem() {
      throw new Error('quota exceeded');
    },
  };
  const s = createSafeStorage(throwing);
  assert.equal(s.mode, 'local');
  assert.equal(s.readBest(), 0);
  assert.equal(s.mode, 'memory');
  assert.equal(s.writeBest(88), 88);
  assert.equal(s.readBest(), 88);
  assert.equal(s.writeMuted(true), true);
  assert.equal(s.readMuted(), true);
  assert.equal(s.writeBest(-10), 0);
  assert.equal(s.readBest(), 0);
  // 不拋出任何例外即通過
});

test('createSafeStorage：沒有 provider 時使用記憶體 fallback', () => {
  const s = createSafeStorage(null);
  assert.equal(s.mode, 'memory');
  assert.equal(s.readBest(), 0);
  assert.equal(s.readMuted(), false);
  s.writeBest(55);
  s.writeMuted(true);
  assert.equal(s.mode, 'memory');
  assert.equal(s.readBest(), 55);
  assert.equal(s.readMuted(), true);
  // 寫入物件／undefined 等值皆不崩潰
  s.writeBest(undefined);
  assert.equal(s.readBest(), 0);
  s.writeMuted('yes');
  assert.equal(s.readMuted(), true);
});
