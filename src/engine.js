// 橘貓接星星 — 純邏輯引擎（不碰 DOM、瀏覽器全域、本機儲存或音訊 API）
// 規格來源：SDD.md v1.3 正文＋附錄 A/B/C。所有座標為 CSS px。

export const CONFIG = Object.freeze({
  FIELD_MAX_WIDTH: 720,
  SCALE_MIN: 0.90,
  SCALE_MAX: 1.15,
  MAX_LIVES: 3,
  MAX_LEVEL: 8,
  MAX_ACTIVE_ITEMS: 14,
  CATCH_ABOVE: 10,
  CATCH_BELOW: 26,
  CATCH_HALF_WIDTH_RATIO: 0.35,
  HEART_COOLDOWN_SEC: 18,
  CLOUD_GRACE_SEC: 4,
  BASE_SPAWN_INTERVAL: 0.86,
  SPAWN_INTERVAL_STEP: 0.055,
  SPAWN_INTERVAL_MIN: 0.36,
  SPAWN_INTERVAL_JITTER_MIN: 0.82,
  SPAWN_INTERVAL_JITTER_SPAN: 0.36,
  BASE_FALL_SPEED: 185,
  FALL_SPEED_STEP: 28,
  FALL_SPEED_MAX: 430,
  RAINBOW_CHANCE: 0.06,
  HEART_CHANCE: 0.025,
  CLOUD_BASE_CHANCE: 0.13,
  CLOUD_CHANCE_STEP: 0.01,
  CLOUD_CHANCE_MAX: 0.20,
  KEYBOARD_SPEED: 520,
  FOLLOW_RATE: 18,
  MAX_DT: 0.05,
  ENDING_SEC: 0.55,
  LEVEL_UP_EVERY: 12,
  COMBO_STEP: 4,
  MAX_MULTIPLIER: 5,
  STAR_POINTS: 10,
  RAINBOW_POINTS: 50,
  ITEM_RADIUS: Object.freeze({ star: 17, rainbow: 22, heart: 17, cloud: 27 }),
  SPEED_FACTOR: Object.freeze({ star: 1, rainbow: 0.85, heart: 0.8, cloud: 0.9 }),
  QUALITY_LOW_FPS: 50,
  QUALITY_HIGH_FPS: 58,
  QUALITY_LOW_WINDOWS: 2,
  QUALITY_HIGH_WINDOWS: 3,
  QUALITY_LOW_SCALE: 0.35,
});

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalizeSeed(seed) {
  const n = Number(seed);
  if (!Number.isFinite(n)) return 20261229;
  return (Math.trunc(n) >>> 0) || 1;
}

export function computeGeometry(width, height, safeBottom = 0) {
  const w = Math.max(1, Number(width) || 1);
  const h = Math.max(1, Number(height) || 1);
  const safe = Math.max(0, Number(safeBottom) || 0);
  const fieldW = Math.min(w, CONFIG.FIELD_MAX_WIDTH);
  const fieldX = (w - fieldW) / 2;
  const s = clamp(fieldW / 390, CONFIG.SCALE_MIN, CONFIG.SCALE_MAX);
  const floorY = h - Math.max(18, safe + 10);
  const catchY = floorY - 78 * s;
  const basketHalf = 52 * s;
  const catHalf = 56 * s;
  return {
    width: w,
    height: h,
    safeBottom: safe,
    fieldW,
    fieldX,
    s,
    floorY,
    catchY,
    basketHalf,
    catHalf,
    minCatX: fieldX + catHalf,
    maxCatX: fieldX + fieldW - catHalf,
  };
}

export function comboMultiplier(combo) {
  return Math.min(
    CONFIG.MAX_MULTIPLIER,
    1 + Math.floor(Math.max(0, combo) / CONFIG.COMBO_STEP),
  );
}

export function levelForCaught(caughtTotal) {
  return Math.min(
    CONFIG.MAX_LEVEL,
    1 + Math.floor(Math.max(0, caughtTotal) / CONFIG.LEVEL_UP_EVERY),
  );
}

export function spawnInterval(level, rand) {
  const lv = clamp(Math.trunc(level) || 1, 1, CONFIG.MAX_LEVEL);
  const base = Math.max(
    CONFIG.SPAWN_INTERVAL_MIN,
    CONFIG.BASE_SPAWN_INTERVAL - CONFIG.SPAWN_INTERVAL_STEP * (lv - 1),
  );
  const roll = clamp(Number(rand()) || 0, 0, 1);
  return base * (CONFIG.SPAWN_INTERVAL_JITTER_MIN + roll * CONFIG.SPAWN_INTERVAL_JITTER_SPAN);
}

export function fallSpeed(level, type, scale) {
  const lv = clamp(Math.trunc(level) || 1, 1, CONFIG.MAX_LEVEL);
  const base = Math.min(CONFIG.FALL_SPEED_MAX, CONFIG.BASE_FALL_SPEED + CONFIG.FALL_SPEED_STEP * (lv - 1));
  const factor = CONFIG.SPEED_FACTOR[type] ?? 1;
  return base * factor * (Number(scale) || 1);
}

export function cloudChance(level) {
  const lv = clamp(Math.trunc(level) || 1, 1, CONFIG.MAX_LEVEL);
  return Math.min(CONFIG.CLOUD_CHANCE_MAX, CONFIG.CLOUD_BASE_CHANCE + CONFIG.CLOUD_CHANCE_STEP * (lv - 1));
}

// 回傳 'rainbow' | 'cloud' | 'heart' | 'star'；一次只消耗一個 rand()。
export function rollItemType(level, elapsed, lives, lastHeartAt, rand) {
  const rainbow = CONFIG.RAINBOW_CHANCE;
  const cloud = elapsed < CONFIG.CLOUD_GRACE_SEC ? 0 : cloudChance(level);
  const heart =
    lives < CONFIG.MAX_LIVES && elapsed - lastHeartAt >= CONFIG.HEART_COOLDOWN_SEC
      ? CONFIG.HEART_CHANCE
      : 0;
  let roll = clamp(Number(rand()) || 0, 0, 1);
  if (roll < rainbow) return 'rainbow';
  roll -= rainbow;
  if (roll < cloud) return 'cloud';
  roll -= cloud;
  if (roll < heart) return 'heart';
  return 'star';
}

export function makeItem(state, type, rand) {
  const geo = state.geometry;
  const baseRadius = CONFIG.ITEM_RADIUS[type] ?? CONFIG.ITEM_RADIUS.star;
  const r = baseRadius * geo.s;
  const xMin = geo.fieldX + r + 18;
  const xMax = geo.fieldX + geo.fieldW - r - 18;
  const rollX = clamp(Number(rand()) || 0, 0, 1);
  const x = xMin + rollX * Math.max(0, xMax - xMin);
  const rollPhase = clamp(Number(rand()) || 0, 0, 1);
  return {
    id: state.nextItemId++,
    type,
    r,
    x,
    y: -r - 12,
    vy: fallSpeed(state.level, type, geo.s),
    resolved: false,
    phase: rollPhase * Math.PI * 2,
    spawnedAt: state.elapsed,
  };
}

// 回傳 'catch' | 'miss' | 'expired' | null。
// 命中帶為 [catchY - 10, catchY + 26]；未 resolved 且中心超過 catchY + 26 才判漏接。
export function resolveCollision(item, catX, catchY, basketHalf) {
  if (!item || item.resolved) return null;
  if (item.y >= catchY - CONFIG.CATCH_ABOVE && item.y <= catchY + CONFIG.CATCH_BELOW) {
    const reach = basketHalf + item.r * CONFIG.CATCH_HALF_WIDTH_RATIO;
    if (Math.abs(item.x - catX) <= reach) return 'catch';
    return null;
  }
  if (item.y > catchY + CONFIG.CATCH_BELOW) {
    return item.type === 'star' ? 'miss' : 'expired';
  }
  return null;
}

export function createQuality() {
  return {
    particleScale: 1,
    windowTime: 0,
    windowFrames: 0,
    lowWindows: 0,
    highSeconds: 0,
  };
}

// 每幀餵入 fps 與 dt；連續 2 個 1 秒窗口 <50fps 降粒子至 0.35；連續 3 秒 ≥58fps 恢復 1。
export function qualityStep(q, fps, dtRaw) {
  const dt = clamp(Number(dtRaw) || 0, 0, 0.25);
  const safeFps = clamp(Number(fps) || 0, 0, 240);
  q.windowTime += dt;
  q.windowFrames += safeFps * dt;
  if (q.windowTime >= 1) {
    const windowFps = q.windowFrames / q.windowTime;
    q.windowTime = 0;
    q.windowFrames = 0;
    if (windowFps < CONFIG.QUALITY_LOW_FPS) {
      q.lowWindows += 1;
      q.highSeconds = 0;
    } else if (windowFps >= CONFIG.QUALITY_HIGH_FPS) {
      q.lowWindows = 0;
      q.highSeconds += 1;
    } else {
      q.lowWindows = 0;
      q.highSeconds = 0;
    }
    if (q.particleScale > CONFIG.QUALITY_LOW_SCALE && q.lowWindows >= CONFIG.QUALITY_LOW_WINDOWS) {
      q.particleScale = CONFIG.QUALITY_LOW_SCALE;
      q.lowWindows = 0;
      q.highSeconds = 0;
    }
    if (q.particleScale < 1 && q.highSeconds >= CONFIG.QUALITY_HIGH_WINDOWS) {
      q.particleScale = 1;
      q.highSeconds = 0;
      q.lowWindows = 0;
    }
  }
  return q;
}

function resetRun(state, seed) {
  const geo = state.geometry;
  const nextSeed = normalizeSeed(seed);
  const center = geo.fieldX + geo.fieldW / 2;
  state.rng = mulberry32(nextSeed);
  state.seedUsed = nextSeed;
  state.score = 0;
  state.lives = CONFIG.MAX_LIVES;
  state.combo = 0;
  state.maxCombo = 0;
  state.caughtTotal = 0;
  state.missed = 0;
  state.level = 1;
  state.elapsed = 0;
  state.spawnTimer = 0;
  state.spawnEvery = spawnInterval(1, state.rng);
  state.lastHeartAt = -Infinity;
  state.endingTimer = 0;
  state.nextItemId = 1;
  state.items = [];
  state.events = [];
  state.catX = center;
  state.targetX = center;
  state.catVX = 0;
  state.autoPaused = false;
  state.newRecord = false;
  return state;
}

export function createGame({ seed = 20261229, width = 390, height = 844, safeBottom = 0 } = {}) {
  const geometry = computeGeometry(width, height, safeBottom);
  const state = {
    state: 'ready',
    geometry,
    width: geometry.width,
    height: geometry.height,
    safeBottom: geometry.safeBottom,
    rng: null,
    seedUsed: normalizeSeed(seed),
    score: 0,
    lives: CONFIG.MAX_LIVES,
    combo: 0,
    maxCombo: 0,
    caughtTotal: 0,
    missed: 0,
    level: 1,
    elapsed: 0,
    spawnTimer: 0,
    spawnEvery: 1,
    lastHeartAt: -Infinity,
    endingTimer: 0,
    nextItemId: 1,
    items: [],
    events: [],
    catX: geometry.fieldX + geometry.fieldW / 2,
    targetX: geometry.fieldX + geometry.fieldW / 2,
    catVX: 0,
    autoPaused: false,
    newRecord: false,
  };
  resetRun(state, seed);
  return state;
}

export function resizeGame(state, { width, height, safeBottom = 0 } = {}) {
  const geo = computeGeometry(width, height, safeBottom);
  state.geometry = geo;
  state.width = geo.width;
  state.height = geo.height;
  state.safeBottom = geo.safeBottom;
  const center = geo.fieldX + geo.fieldW / 2;
  if (state.state === 'ready') {
    state.catX = center;
    state.targetX = center;
  } else {
    state.catX = clamp(state.catX, geo.minCatX, geo.maxCatX);
    state.targetX = clamp(state.targetX, geo.minCatX, geo.maxCatX);
  }
  return state;
}

export function startGame(state, { seed } = {}) {
  resetRun(state, seed ?? state.seedUsed);
  state.state = 'playing';
  return state;
}

export function returnToReady(state) {
  resetRun(state, state.seedUsed);
  state.state = 'ready';
  return state;
}

export function setTargetX(state, x) {
  if (state.state !== 'playing') return state.targetX;
  const geo = state.geometry;
  const nx = clamp(Number(x), geo.minCatX, geo.maxCatX);
  if (Number.isFinite(nx)) state.targetX = nx;
  return state.targetX;
}

// 鍵盤每幀呼叫：dir 為 -1 / 0 / 1。
export function nudgeTarget(state, dir, dtRaw) {
  if (state.state !== 'playing') return state.targetX;
  const geo = state.geometry;
  const dt = clamp(Number(dtRaw) || 0, 0, CONFIG.MAX_DT);
  const d = Math.sign(Number(dir) || 0);
  state.targetX = clamp(
    state.targetX + d * CONFIG.KEYBOARD_SPEED * geo.s * dt,
    geo.minCatX,
    geo.maxCatX,
  );
  return state.targetX;
}

export function togglePause(state) {
  if (state.state === 'playing') {
    state.state = 'paused';
    state.autoPaused = false;
    return true;
  }
  if (state.state === 'paused') {
    state.state = 'playing';
    state.autoPaused = false;
    return true;
  }
  return false;
}

export function resumeGame(state) {
  if (state.state !== 'paused') return false;
  state.state = 'playing';
  state.autoPaused = false;
  return true;
}

function pushEvent(state, event) {
  state.events.push(event);
}

function applyCatch(state, item) {
  const geo = state.geometry;
  if (item.type === 'star') {
    state.combo += 1;
    const mult = comboMultiplier(state.combo);
    const points = CONFIG.STAR_POINTS * mult;
    state.score += points;
    state.caughtTotal += 1;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    pushEvent(state, {
      type: 'catch',
      itemType: 'star',
      points,
      combo: state.combo,
      multiplier: mult,
      x: item.x,
      y: item.y,
    });
    raiseLevelIfNeeded(state);
    return;
  }
  if (item.type === 'rainbow') {
    state.combo += 1;
    const mult = comboMultiplier(state.combo);
    const points = CONFIG.RAINBOW_POINTS * mult;
    state.score += points;
    state.caughtTotal += 1;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
    pushEvent(state, {
      type: 'catch',
      itemType: 'rainbow',
      points,
      combo: state.combo,
      multiplier: mult,
      x: item.x,
      y: item.y,
    });
    raiseLevelIfNeeded(state);
    return;
  }
  if (item.type === 'heart') {
    // 正式玩法僅在 lives < 3 時生成；滿命測試注入時僅 resolved，不加分、不發事件。
    if (state.lives < CONFIG.MAX_LIVES) {
      state.lives += 1;
      pushEvent(state, {
        type: 'catch',
        itemType: 'heart',
        points: 0,
        combo: state.combo,
        multiplier: comboMultiplier(state.combo),
        x: item.x,
        y: item.y,
      });
    }
    return;
  }
  // cloud 不會走 catch 分支；保險處理。
  state.lives = Math.max(0, state.lives - 1);
  state.combo = 0;
  pushEvent(state, { type: 'cloudHit', x: item.x, y: item.y, lives: state.lives });
  if (state.lives === 0) enterEnding(state);
}

function raiseLevelIfNeeded(state) {
  const nextLevel = levelForCaught(state.caughtTotal);
  if (nextLevel > state.level) {
    state.level = nextLevel;
    pushEvent(state, { type: 'levelUp', level: nextLevel });
  }
}

function enterEnding(state) {
  state.state = 'ending';
  state.endingTimer = CONFIG.ENDING_SEC;
}

function applyMiss(state, item) {
  if (item.type === 'star') {
    state.lives = Math.max(0, state.lives - 1);
    state.combo = 0;
    state.missed += 1;
    pushEvent(state, {
      type: 'miss',
      itemType: 'star',
      x: item.x,
      y: item.y,
      lives: state.lives,
    });
    if (state.lives === 0) enterEnding(state);
    return;
  }
  // rainbow / heart / cloud 通過命中帶：不扣命、不動 combo 與 maxCombo（直接 resolved）。
}

export function updateGame(state, dtRaw) {
  // 事件生命週期：每幀第一步清空，只產生當幀事件（C.1）。
  state.events = [];
  if (state.state !== 'playing' && state.state !== 'ending') {
    return state.events;
  }
  const dt = clamp(Number(dtRaw) || 0, 0, CONFIG.MAX_DT);
  const geo = state.geometry;

  if (state.state === 'ending') {
    state.endingTimer = Math.max(0, state.endingTimer - dt);
    for (const item of state.items) {
      // 收尾期間僅視覺下落，不生成、不碰撞、不計分、不扣命。
      item.y += item.vy * dt;
    }
    if (state.endingTimer <= 0) {
      state.state = 'over';
      state.endingTimer = 0;
      pushEvent(state, {
        type: 'gameover',
        score: state.score,
        caughtTotal: state.caughtTotal,
        maxCombo: state.maxCombo,
        level: state.level,
      });
    }
    return state.events;
  }

  // ---- playing ----
  state.elapsed += dt;

  const prevCatX = state.catX;
  state.targetX = clamp(state.targetX, geo.minCatX, geo.maxCatX);
  state.catX += (state.targetX - state.catX) * Math.min(1, dt * CONFIG.FOLLOW_RATE);
  state.catX = clamp(state.catX, geo.minCatX, geo.maxCatX);
  state.catVX = dt > 0 ? (state.catX - prevCatX) / dt : 0;

  // 生成
  state.spawnTimer += dt;
  const unresolvedCount = state.items.reduce((n, it) => n + (it.resolved ? 0 : 1), 0);
  if (state.spawnTimer >= state.spawnEvery) {
    if (unresolvedCount < CONFIG.MAX_ACTIVE_ITEMS) {
      state.spawnTimer = 0;
      const type = rollItemType(state.level, state.elapsed, state.lives, state.lastHeartAt, state.rng);
      if (type === 'heart') state.lastHeartAt = state.elapsed;
      const item = makeItem(state, type, state.rng);
      state.items.push(item);
      state.spawnEvery = spawnInterval(state.level, state.rng);
    } else {
      // 保留計時器在滿載狀態，待有空位立即生成。
      state.spawnTimer = state.spawnEvery;
    }
  }

  // 掉落物前進（依各自速度）。
  for (const item of state.items) {
    if (!item.resolved) item.y += item.vy * dt;
  }

  // 碰撞：未 resolved 者依 y 由大到小、id 由小到大排序，逐筆處理，不重複結算。
  const candidates = state.items
    .filter((it) => !it.resolved)
    .sort((a, b) => (b.y - a.y) || (a.id - b.id));

  for (const item of candidates) {
    if (state.state !== 'playing') break;
    if (item.resolved) continue;
    const result = resolveCollision(item, state.catX, geo.catchY, geo.basketHalf);
    if (result === 'catch') {
      item.resolved = true;
      applyCatch(state, item);
    } else if (result === 'miss') {
      item.resolved = true;
      applyMiss(state, item);
    } else if (result === 'expired') {
      item.resolved = true;
    }
  }

  // 移除已結算物件；ending 時保留未結算物件作視覺下落。
  if (state.state === 'playing') {
    state.items = state.items.filter((it) => !it.resolved);
  } else {
    state.items = state.items.filter((it) => !it.resolved || it.y < state.height + 80);
  }

  return state.events;
}
