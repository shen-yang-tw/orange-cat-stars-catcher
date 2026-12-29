// 橘貓接星星 — DOM、事件、主迴圈與無障礙控制
import {
  CONFIG,
  comboMultiplier,
  createGame,
  createQuality,
  nudgeTarget,
  qualityStep,
  resizeGame,
  resumeGame,
  returnToReady,
  setTargetX,
  startGame,
  togglePause,
  updateGame,
} from './engine.js';
import { createSafeStorage } from './storage.js';
import { createAudio } from './audio.js';
import { createRenderer } from './renderer.js';
import { createI18n, resolveLocale } from './i18n.js';

const $ = (id) => document.getElementById(id);
const els = {
  app: $('app'),
  canvas: $('game'),
  hud: $('hud'),
  safeProbe: $('safe-probe'),
  score: $('score'),
  best: $('best'),
  bestChip: $('bestChip'),
  comboBadge: $('comboBadge'),
  levelChip: $('levelChip'),
  lives: $('lives'),
  hearts: Array.from(document.querySelectorAll('.heart')),
  soundBtn: $('soundBtn'),
  pauseBtn: $('pauseBtn'),
  playHint: $('playHint'),
  toast: $('toast'),
  liveRegion: $('liveRegion'),
  errorBanner: $('errorBanner'),
  startScreen: $('startScreen'),
  startBest: $('startBest'),
  startBtn: $('startBtn'),
  pauseScreen: $('pauseScreen'),
  pauseScore: $('pauseScore'),
  resumeBtn: $('resumeBtn'),
  restartBtn: $('restartBtn'),
  homeBtn: $('homeBtn'),
  overScreen: $('overScreen'),
  newRecordBadge: $('newRecordBadge'),
  finalScore: $('finalScore'),
  finalCaught: $('finalCaught'),
  finalCombo: $('finalCombo'),
  finalLevel: $('finalLevel'),
  finalBest: $('finalBest'),
  replayBtn: $('replayBtn'),
  overHomeBtn: $('overHomeBtn'),
};

const params = new URLSearchParams(window.location.search);
const debugEnabled = params.get('debug') === '1';
const fixedSeedRaw = params.get('seed');
const fixedSeed = fixedSeedRaw !== null && fixedSeedRaw !== '' && Number.isFinite(Number(fixedSeedRaw))
  ? ((Math.trunc(Number(fixedSeedRaw)) >>> 0) || 1)
  : null;
const reduceMotionQuery = typeof window.matchMedia === 'function'
  ? window.matchMedia('(prefers-reduced-motion: reduce)')
  : null;
const reducedMotion = Boolean(reduceMotionQuery && reduceMotionQuery.matches);

const i18n = createI18n(resolveLocale(window.location.search, navigator.language || 'zh-TW'));
const { t } = i18n;
const storage = createSafeStorage();
const audio = createAudio();
const renderer = createRenderer(els.canvas, { reducedMotion });
const quality = createQuality();

const overlayMap = {
  start: els.startScreen,
  pause: els.pauseScreen,
  over: els.overScreen,
};

let bestScore = storage.readBest();
let muted = storage.readMuted();
let activeOverlay = null;
let hintTimer = 0;
let toastTimer = 0;
let errorTimer = 0;
let lastTs = null;
let lastHurtSoundAt = -1000;
let rafGeneration = 1;
let pointerActive = false;
let newRecord = false;
const keys = { left: false, right: false };
let lastHudKey = '';
let prevLives = CONFIG.MAX_LIVES;
let prevScore = 0;

function readSafeBottom() {
  try {
    const v = parseFloat(window.getComputedStyle(els.safeProbe).paddingBottom);
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

function makeSeed() {
  if (fixedSeed !== null) return fixedSeed;
  try {
    const buf = new Uint32Array(1);
    window.crypto.getRandomValues(buf);
    return buf[0] || 1;
  } catch {
    return ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) || 1;
  }
}

const initialSafe = readSafeBottom();
const game = createGame({
  seed: makeSeed(),
  width: window.innerWidth,
  height: window.innerHeight,
  safeBottom: initialSafe,
});

function syncViewport() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const safe = readSafeBottom();
  resizeGame(game, { width, height, safeBottom: safe });
  renderer.resize(width, height, window.devicePixelRatio || 1);
}

// ---------- 音效與 UI 同步 ----------

function syncSoundUi() {
  audio.setMuted(muted);
  const label = muted ? t('a11y.soundOff') : t('a11y.soundOn');
  const soundText = muted ? t('sound.off') : t('sound.on');
  for (const btn of document.querySelectorAll('.js-sound')) {
    btn.classList.toggle('is-muted', muted);
    btn.setAttribute('aria-label', label);
    btn.setAttribute('title', label);
    const span = btn.querySelector('.sound-label');
    if (span) span.textContent = soundText;
  }
}

function toggleMuted() {
  muted = !muted;
  storage.writeMuted(muted);
  syncSoundUi();
  if (!muted) audio.play('click');
}

function announce(message) {
  if (!message) return;
  els.liveRegion.textContent = '';
  window.setTimeout(() => {
    els.liveRegion.textContent = message;
  }, 20);
}

function showToast(message, duration = 1700) {
  els.toast.textContent = message;
  els.toast.classList.add('is-show');
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    els.toast.classList.remove('is-show');
    toastTimer = 0;
  }, duration);
}

function hideToast() {
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = 0;
  els.toast.classList.remove('is-show');
}

function showHint() {
  els.playHint.classList.remove('is-hidden');
  if (hintTimer) window.clearTimeout(hintTimer);
  hintTimer = window.setTimeout(() => {
    els.playHint.classList.add('is-hidden');
    hintTimer = 0;
  }, 4200);
}

function hideHint() {
  if (hintTimer) window.clearTimeout(hintTimer);
  hintTimer = 0;
  els.playHint.classList.add('is-hidden');
}

// ---------- HUD ----------

function syncHud(force = false) {
  const state = game.state;
  const mult = comboMultiplier(game.combo);
  const showCombo = game.combo >= CONFIG.COMBO_STEP && (state === 'playing' || state === 'paused' || state === 'ending');
  const key = [
    game.score, game.lives, game.combo, showCombo, mult, game.level, bestScore, state, activeOverlay,
  ].join('|');
  if (!force && key === lastHudKey) return;
  const previousScore = prevScore;
  const previousLives = prevLives;
  lastHudKey = key;

  els.score.textContent = String(game.score);
  els.best.textContent = String(bestScore);
  els.bestChip.setAttribute('aria-label', `最高分 ${bestScore}`);
  els.startBest.textContent = String(bestScore);
  els.comboBadge.hidden = !showCombo;
  if (showCombo) els.comboBadge.textContent = t('hud.combo', { mult });
  els.levelChip.textContent = t('hud.level', { level: game.level });
  els.lives.setAttribute('aria-label', t('a11y.hearts', { lives: game.lives }));
  els.hearts.forEach((heart, idx) => {
    heart.classList.toggle('is-lost', idx >= game.lives);
  });
  els.score.setAttribute('aria-label', `目前分數 ${game.score}`);
  els.pauseScore.textContent = String(game.score);
  els.pauseBtn.disabled = state !== 'playing';
  els.app.dataset.state = state;
  els.hud.classList.toggle('is-hidden', activeOverlay === 'start');

  if (game.score > previousScore) {
    els.score.classList.remove('is-pop');
    void els.score.offsetWidth;
    els.score.classList.add('is-pop');
  }
  if (game.lives < previousLives && game.lives >= 0) {
    const hitHeart = els.hearts[game.lives];
    if (hitHeart) {
      hitHeart.classList.remove('is-hit');
      void hitHeart.offsetWidth;
      hitHeart.classList.add('is-hit');
    }
  }
  prevScore = game.score;
  prevLives = game.lives;
}

// ---------- Overlay 與焦點 ----------

function focusableIn(root) {
  return Array.from(
    root.querySelectorAll('button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'),
  ).filter((el) => el.getClientRects().length > 0 && !el.closest('[hidden]'));
}

function focusPrimary(name) {
  let target = null;
  if (name === 'start') target = els.startBtn;
  else if (name === 'pause') target = els.resumeBtn;
  else if (name === 'over') target = els.replayBtn;
  if (!target) return;
  window.requestAnimationFrame(() => {
    try {
      target.focus({ preventScroll: true });
    } catch {
      target.focus();
    }
  });
}

function showOverlay(name) {
  activeOverlay = name;
  for (const [key, el] of Object.entries(overlayMap)) {
    el.hidden = key !== name;
  }
  els.hud.inert = true;
  els.hud.setAttribute('aria-hidden', 'true');
  els.hud.classList.toggle('is-hidden', name === 'start');
  els.playHint.classList.add('is-hidden');
  if (hintTimer) {
    window.clearTimeout(hintTimer);
    hintTimer = 0;
  }
  syncHud(true);
  focusPrimary(name);
}

function hideOverlays() {
  activeOverlay = null;
  for (const el of Object.values(overlayMap)) el.hidden = true;
  els.hud.inert = false;
  els.hud.removeAttribute('aria-hidden');
  els.hud.classList.remove('is-hidden');
  syncHud(true);
}

function trapFocus(event) {
  const root = activeOverlay ? overlayMap[activeOverlay] : null;
  if (!root) return;
  const list = focusableIn(root);
  if (list.length === 0) {
    event.preventDefault();
    return;
  }
  const first = list[0];
  const last = list[list.length - 1];
  const active = document.activeElement;
  if (!root.contains(active)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
    return;
  }
  if (event.shiftKey && active === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

// ---------- 流程 ----------

function startRun(uiSound = 'start') {
  audio.unlock();
  startGame(game, { seed: makeSeed() });
  newRecord = false;
  renderer.resetEffects();
  hideToast();
  prevLives = game.lives;
  prevScore = game.score;
  hideOverlays();
  showHint();
  audio.play(uiSound);
  lastTs = null;
  keys.left = false;
  keys.right = false;
  pointerActive = false;
}

function doPause(source = 'user') {
  if (game.state !== 'playing') return;
  togglePause(game);
  game.autoPaused = source === 'auto';
  hideHint();
  showOverlay('pause');
  if (source === 'user') audio.play('pause');
}

function doResume() {
  if (!resumeGame(game)) return;
  hideOverlays();
  audio.play('click');
  lastTs = null;
  keys.left = false;
  keys.right = false;
  pointerActive = false;
}

function returnHome() {
  returnToReady(game);
  renderer.resetEffects();
  hideToast();
  prevLives = game.lives;
  prevScore = game.score;
  showOverlay('start');
  audio.play('click');
  lastTs = null;
  keys.left = false;
  keys.right = false;
  pointerActive = false;
}

function showResult() {
  newRecord = game.score > bestScore;
  if (newRecord) {
    bestScore = game.score;
    storage.writeBest(bestScore);
  }
  game.newRecord = newRecord;
  els.newRecordBadge.hidden = !newRecord;
  els.finalScore.textContent = String(game.score);
  els.finalCaught.textContent = String(game.caughtTotal);
  els.finalCombo.textContent = String(game.maxCombo);
  els.finalLevel.textContent = String(game.level);
  els.finalBest.textContent = String(bestScore);
  showOverlay('over');
  audio.play('gameover');
  const spoken = newRecord
    ? `${t('toast.gameover', { score: game.score })}，${t('over.newRecord')}`
    : t('toast.gameover', { score: game.score });
  announce(spoken);
}

function handleEvents(events) {
  if (!events || events.length === 0) return;
  for (const ev of events) {
    if (ev.type === 'catch') {
      if (ev.itemType === 'star') audio.play('star', { combo: ev.combo });
      else if (ev.itemType === 'rainbow') audio.play('rainbow');
      else if (ev.itemType === 'heart') audio.play('heart');
    } else if (ev.type === 'miss' || ev.type === 'cloudHit') {
      const now = performance.now();
      if (now - lastHurtSoundAt > 60) {
        lastHurtSoundAt = now;
        audio.play('hurt');
      }
    } else if (ev.type === 'levelUp') {
      audio.play('levelup');
      const message = t('toast.levelUp', { level: ev.level });
      showToast(message, 1800);
      announce(message);
    } else if (ev.type === 'gameover') {
      showResult();
    }
  }
  syncHud();
}

// ---------- 主迴圈（單一 rAF、單一組監聽、最多一個 AudioContext） ----------

function frame(ts) {
  window.requestAnimationFrame(frame);
  if (lastTs === null) {
    lastTs = ts;
    updateGame(game, 0);
    renderer.render(game, 0, [], quality);
    return;
  }
  const rawDt = Math.max(0, (ts - lastTs) / 1000);
  lastTs = ts;
  if (document.hidden) return;
  if (rawDt > 0 && rawDt < 0.25) {
    qualityStep(quality, 1 / rawDt, Math.min(rawDt, CONFIG.MAX_DT));
  }
  const dt = Math.min(CONFIG.MAX_DT, rawDt);
  if (game.state === 'playing') {
    const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (dir !== 0) nudgeTarget(game, dir, dt);
  }
  const events = updateGame(game, dt);
  handleEvents(events);
  renderer.render(game, dt, events, quality);
  syncHud();
}

// ---------- 事件監聽（僅在啟動時註冊一次；重開不新增） ----------

window.addEventListener('pointerdown', () => {
  audio.unlock();
}, { passive: true });

window.addEventListener('keydown', (event) => {
  audio.unlock();
  const key = event.key;
  const target = event.target;
  const isButton = target instanceof Element && Boolean(target.closest('button'));
  const isTyping = target instanceof Element && Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));

  if (key === 'Tab' && activeOverlay) {
    trapFocus(event);
    return;
  }
  if (isTyping) return;

  if (activeOverlay === 'start') {
    if ((key === ' ' || key === 'Enter') && !isButton) {
      event.preventDefault();
      startRun('start');
    }
    return;
  }
  if (activeOverlay === 'pause') {
    if (key === 'p' || key === 'P' || key === 'Escape') {
      event.preventDefault();
      doResume();
    }
    return;
  }
  if (activeOverlay === 'over') return;

  if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
    event.preventDefault();
    keys.left = true;
    hideHint();
  } else if (key === 'ArrowRight' || key === 'd' || key === 'D') {
    event.preventDefault();
    keys.right = true;
    hideHint();
  } else if (key === 'p' || key === 'P' || key === 'Escape') {
    event.preventDefault();
    if (game.state === 'playing') doPause('user');
  }
});

window.addEventListener('keyup', (event) => {
  const key = event.key;
  if (key === 'ArrowLeft' || key === 'a' || key === 'A') keys.left = false;
  if (key === 'ArrowRight' || key === 'd' || key === 'D') keys.right = false;
});

window.addEventListener('blur', () => {
  keys.left = false;
  keys.right = false;
  pointerActive = false;
});

els.canvas.addEventListener('pointerdown', (event) => {
  if (game.state !== 'playing') return;
  event.preventDefault();
  pointerActive = true;
  hideHint();
  try {
    els.canvas.setPointerCapture(event.pointerId);
  } catch {
    // 某些瀏覽器不支援 pointer capture；仍可用 move 事件操作。
  }
  setTargetX(game, event.clientX);
});

els.canvas.addEventListener('pointermove', (event) => {
  if (game.state !== 'playing') return;
  if (event.pointerType === 'mouse') {
    // 桌機：滑鼠移動即可控制橘貓（不需按住）；觸控仍以拖曳為主。
    hideHint();
    setTargetX(game, event.clientX);
  } else if (pointerActive) {
    setTargetX(game, event.clientX);
  }
});

function endPointer(event) {
  if (!pointerActive) return;
  pointerActive = false;
  try {
    els.canvas.releasePointerCapture(event.pointerId);
  } catch {
    // 忽略
  }
}

els.canvas.addEventListener('pointerup', endPointer);
els.canvas.addEventListener('pointercancel', endPointer);
els.canvas.addEventListener('lostpointercapture', () => {
  pointerActive = false;
});

els.startBtn.addEventListener('click', () => startRun('start'));
els.pauseBtn.addEventListener('click', () => doPause('user'));
els.resumeBtn.addEventListener('click', () => doResume());
els.restartBtn.addEventListener('click', () => startRun('click'));
els.homeBtn.addEventListener('click', () => returnHome());
els.replayBtn.addEventListener('click', () => startRun('click'));
els.overHomeBtn.addEventListener('click', () => returnHome());
for (const btn of document.querySelectorAll('.js-sound')) {
  btn.addEventListener('click', toggleMuted);
}

document.addEventListener('visibilitychange', () => {
  lastTs = null;
  if (document.hidden) {
    keys.left = false;
    keys.right = false;
    pointerActive = false;
    if (game.state === 'playing') doPause('auto');
  }
});

function onResize() {
  syncViewport();
  syncHud(true);
}
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', () => {
  window.setTimeout(onResize, 120);
});
if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
  window.visualViewport.addEventListener('resize', onResize);
}

// ---------- 全域錯誤的白話提示（不外傳任何資料） ----------

function showFriendlyError() {
  console.error('[橘貓接星星] 發生未預期錯誤，已暫停並顯示白話提示。');
  els.errorBanner.hidden = false;
  els.errorBanner.textContent = t('error.friendly');
  if (errorTimer) window.clearTimeout(errorTimer);
  errorTimer = window.setTimeout(() => {
    els.errorBanner.hidden = true;
    errorTimer = 0;
  }, 5000);
  if (game.state === 'playing') {
    togglePause(game);
    showOverlay('pause');
  }
}

window.addEventListener('error', showFriendlyError);
window.addEventListener('unhandledrejection', showFriendlyError);

// ---------- 測試專用唯讀除錯介面（僅 ?debug=1 時存在；正式網址不曝露） ----------

if (debugEnabled) {
  window.__catGame = Object.freeze({
    debug() {
      const audioInfo = audio.debug();
      const geo = game.geometry;
      return {
        state: game.state,
        score: game.score,
        lives: game.lives,
        combo: game.combo,
        maxCombo: game.maxCombo,
        caughtTotal: game.caughtTotal,
        missed: game.missed,
        level: game.level,
        elapsed: game.elapsed,
        spawnTimer: game.spawnTimer,
        endingTimer: game.endingTimer,
        catX: game.catX,
        targetX: game.targetX,
        geometry: { ...geo },
        items: game.items.map((it) => ({ id: it.id, type: it.type, x: it.x, y: it.y, r: it.r, vy: it.vy })),
        newRecord: game.newRecord,
        best: bestScore,
        muted,
        seedUsed: game.seedUsed,
        activeOverlay,
        overlayVisible: activeOverlay ? !overlayMap[activeOverlay].hidden : false,
        rafGeneration,
        listenersRegistered: 1,
        audioContexts: audioInfo.contexts,
        audioUnlocked: audioInfo.unlocked,
        particleScale: quality.particleScale,
        particles: renderer.debug().particles,
        viewport: { width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio || 1 },
      };
    },
  });
}

// ---------- 啟動 ----------

syncViewport();
syncSoundUi();
els.app.dataset.state = 'ready';
showOverlay('start');
window.requestAnimationFrame(frame);
