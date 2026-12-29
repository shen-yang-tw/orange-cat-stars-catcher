// 語系字串集中管理；本版完整支援 zh-TW，其餘語系安全回退，插值僅作純文字。

export const SUPPORTED_LOCALES = Object.freeze(['zh-TW']);
export const DEFAULT_LOCALE = 'zh-TW';

export const STRINGS = Object.freeze({
  'zh-TW': Object.freeze({
    'app.title': '橘貓接星星',
    'app.subtitle': '陪橘貓收集今晚掉下來的星星，接得越多，夜晚越亮。',
    'app.eyebrow': '今晚的星星掉下來了',
    'howto.title': '怎麼玩',
    'howto.move': '左右移動',
    'howto.moveDesc': '按住畫面拖曳橘貓',
    'howto.catch': '接住星星',
    'howto.catchDesc': '連擊越多，分數越高',
    'howto.avoid': '避開烏雲',
    'howto.avoidDesc': '撞到或漏接會少一顆心',
    'ready.best': '最高分',
    'btn.start': '開始接星星',
    'btn.resume': '繼續接星星',
    'btn.restart': '重新開始',
    'btn.home': '回到主畫面',
    'btn.replay': '再玩一次',
    'hud.score': '分數',
    'hud.best': '最高',
    'hud.bestAria': '最高分 {best}',
    'hud.combo': '連擊 ×{mult}',
    'hud.level': '夜晚 {level}',
    'hud.lives': '生命',
    'sound.on': '音效：開啟',
    'sound.off': '音效：關閉',
    'pause.eyebrow': '先喘口氣',
    'pause.title': '休息一下',
    'pause.hint': '星星會在這裡等你，準備好再繼續。',
    'over.eyebrow': '今晚的收穫',
    'over.title': '星星裝滿籃子啦！',
    'over.newRecord': '新紀錄！',
    'over.scoreLabel': '本局分數',
    'over.best': '最高分 {best}',
    'over.catchLabel': '接住 {count} 顆星',
    'over.comboLabel': '最高連擊 {combo}',
    'over.levelLabel': '夜晚 {level} 級',
    'toast.levelUp': '夜晚 {level} 級！星星變快了',
    'toast.newRecord': '新紀錄！{score} 分',
    'toast.gameover': '遊戲結束，本局 {score} 分',
    'hint.touch': '按住畫面左右滑動',
    'hint.desktop': '移動滑鼠或按 ← → 接星星',
    'a11y.canvas': '遊戲畫面：橘貓在夜空下提著籃子接住掉落的星星',
    'a11y.pause': '暫停遊戲',
    'a11y.soundOn': '音效：開啟',
    'a11y.soundOff': '音效：關閉',
    'a11y.hearts': '剩餘生命 {lives} 顆',
    'a11y.startHint': '拖曳移動橘貓，接住星星，避開烏雲。',
    'error.friendly': '畫面剛剛卡了一下，已幫你暫停，點一下就能繼續。',
  }),
});

export function resolveLocale(search = '', navLang = 'zh-TW') {
  let requested = '';
  try {
    requested = new URLSearchParams(String(search || '')).get('lang') || '';
  } catch {
    requested = '';
  }
  if (SUPPORTED_LOCALES.includes(requested)) return requested;
  const lang = String(navLang || '').toLowerCase();
  if (lang.startsWith('zh')) return 'zh-TW';
  // 本版僅完整支援 zh-TW；非中文語系安全回退繁中，不顯示錯誤。
  return DEFAULT_LOCALE;
}

export function createI18n(locale = DEFAULT_LOCALE) {
  const activeLocale = SUPPORTED_LOCALES.includes(locale) ? locale : DEFAULT_LOCALE;
  function t(key, vars = {}, loc = activeLocale) {
    const locTable = STRINGS[loc] || STRINGS[DEFAULT_LOCALE];
    let text = locTable[key];
    if (typeof text !== 'string') text = STRINGS[DEFAULT_LOCALE][key];
    if (typeof text !== 'string') return String(key);
    if (!vars || typeof vars !== 'object') return text;
    return text.replace(/\{(\w+)\}/g, (match, name) => {
      const v = vars[name];
      return v === undefined || v === null ? match : String(v);
    });
  }
  return { locale: activeLocale, t };
}

export const defaultI18n = createI18n(DEFAULT_LOCALE);
export const t = defaultI18n.t;
