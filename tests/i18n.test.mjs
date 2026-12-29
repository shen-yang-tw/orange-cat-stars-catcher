import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STRINGS,
  SUPPORTED_LOCALES,
  DEFAULT_LOCALE,
  resolveLocale,
  createI18n,
} from '../src/i18n.js';

const REQUIRED_KEYS = [
  'app.title', 'app.subtitle', 'howto.move', 'howto.catch', 'howto.avoid',
  'ready.best', 'btn.start', 'btn.resume', 'btn.restart', 'btn.home', 'btn.replay',
  'hud.score', 'hud.combo', 'hud.level', 'hud.lives', 'sound.on', 'sound.off',
  'pause.title', 'pause.hint', 'over.title', 'over.newRecord', 'over.catchLabel',
  'over.comboLabel', 'over.levelLabel', 'toast.levelUp', 'hint.touch', 'hint.desktop',
  'a11y.canvas', 'a11y.pause', 'a11y.soundOn', 'a11y.soundOff', 'a11y.hearts',
];

test('STRINGS：支系與必要鍵齊全，全部為非空字串', () => {
  assert.deepEqual(SUPPORTED_LOCALES, ['zh-TW']);
  assert.equal(DEFAULT_LOCALE, 'zh-TW');
  for (const key of REQUIRED_KEYS) {
    const v = STRINGS['zh-TW'][key];
    assert.equal(typeof v, 'string', `missing key ${key}`);
    assert.ok(v.length > 0, `empty key ${key}`);
  }
});

test('t：插值純文字、不解析 HTML，缺鍵回退與回傳鍵名', () => {
  const { t } = createI18n('zh-TW');
  assert.equal(t('hud.combo', { mult: 3 }), '連擊 ×3');
  assert.equal(t('toast.levelUp', { level: 2 }), '夜晚 2 級！星星變快了');
  assert.equal(t('over.catchLabel', { count: 12 }), '接住 12 顆星');
  assert.equal(t('over.comboLabel', { combo: 7 }), '最高連擊 7');
  assert.equal(t('over.levelLabel', { level: 4 }), '夜晚 4 級');
  assert.equal(t('over.best', { best: 180 }), '最高分 180');
  assert.equal(t('hud.combo', {}), '連擊 ×{mult}');
  assert.equal(t('hud.combo'), '連擊 ×{mult}');
  assert.equal(t('hud.combo', null), '連擊 ×{mult}');
  // 純文字插值：HTML 字元不會被解析或轉義成標籤
  assert.equal(t('hud.combo', { mult: '<b>9</b>' }), '連擊 ×<b>9</b>');
  // 不存在的鍵回傳鍵名，不丟例外
  assert.equal(t('no.such.key'), 'no.such.key');
  assert.equal(t('no.such.key', { a: 1 }), 'no.such.key');
  // 未知語系回退 zh-TW
  const en = createI18n('en-US');
  assert.equal(en.locale, 'zh-TW');
  assert.equal(en.t('btn.start'), '開始接星星');
  // t 可指定語系，未知語系也回退
  assert.equal(t('btn.start', {}, 'en-US'), '開始接星星');
});

test('resolveLocale：?lang= 僅接受支援語系，zh 開頭用 zh-TW，其餘回退 zh-TW', () => {
  assert.equal(resolveLocale('?lang=zh-TW', 'en-US'), 'zh-TW');
  assert.equal(resolveLocale('?lang=en', 'zh-TW'), 'zh-TW');
  assert.equal(resolveLocale('?lang=ja', 'en-US'), 'zh-TW');
  assert.equal(resolveLocale('', 'zh-Hant-TW'), 'zh-TW');
  assert.equal(resolveLocale('', 'zh-CN'), 'zh-TW');
  assert.equal(resolveLocale('', 'en-US'), 'zh-TW');
  assert.equal(resolveLocale('', ''), 'zh-TW');
  assert.equal(resolveLocale('?lang=%E0%A4%A', 'fr-FR'), 'zh-TW');
});
