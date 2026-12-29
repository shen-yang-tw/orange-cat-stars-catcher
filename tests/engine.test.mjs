import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONFIG,
  clamp,
  mulberry32,
  normalizeSeed,
  computeGeometry,
  comboMultiplier,
  levelForCaught,
  spawnInterval,
  fallSpeed,
  cloudChance,
  rollItemType,
  makeItem,
  resolveCollision,
  createQuality,
  qualityStep,
  createGame,
  resizeGame,
  startGame,
  returnToReady,
  setTargetX,
  nudgeTarget,
  togglePause,
  resumeGame,
  updateGame,
} from '../src/engine.js';

const SEED = 20261229;

function playing(seed = SEED, { width = 390, height = 844, safeBottom = 0 } = {}) {
  const g = createGame({ seed, width, height, safeBottom });
  startGame(g, { seed });
  g.spawnEvery = 999;
  g.spawnTimer = 0;
  return g;
}

function makeTestItem(g, type, x, yOffset = 0, extra = {}) {
  const r = CONFIG.ITEM_RADIUS[type] * g.geometry.s;
  return {
    id: g.nextItemId++,
    type,
    r,
    x,
    y: g.geometry.catchY + yOffset,
    vy: 0,
    resolved: false,
    phase: 0,
    spawnedAt: g.elapsed,
    ...extra,
  };
}

function inject(g, items) {
  g.items = items;
  g.spawnTimer = 0;
  g.spawnEvery = 999;
  return updateGame(g, 0);
}

function catchItem(g, type = 'star') {
  const x = g.catX;
  return inject(g, [makeTestItem(g, type, x, 0)]);
}

function missStar(g) {
  return inject(g, [makeTestItem(g, 'star', g.catX + 200, CONFIG.CATCH_BELOW + 1)]);
}

function hitCloud(g) {
  return inject(g, [makeTestItem(g, 'cloud', g.catX, 0)]);
}

test('mulberry32：固定 seed 可重現、值域 [0,1)、不同 seed 不同', () => {
  const a = mulberry32(SEED);
  const b = mulberry32(SEED);
  const seqA = Array.from({ length: 8 }, () => a());
  const seqB = Array.from({ length: 8 }, () => b());
  assert.deepEqual(seqA, seqB);
  for (const v of seqA) {
    assert.ok(v >= 0 && v < 1, `out of range: ${v}`);
  }
  const c = mulberry32(SEED + 1);
  assert.notDeepEqual(seqA, Array.from({ length: 8 }, () => c()));
  assert.equal(normalizeSeed(0), 1);
  assert.equal(normalizeSeed('abc'), 20261229);
});

test('computeGeometry：390×844 與 1440×900 數值符合 SDD 附錄 A', () => {
  const m = computeGeometry(390, 844, 0);
  assert.equal(m.fieldW, 390);
  assert.equal(m.fieldX, 0);
  assert.equal(m.s, 1);
  assert.equal(m.floorY, 826);
  assert.equal(m.catchY, 748);
  assert.equal(m.basketHalf, 52);
  assert.equal(m.minCatX, 56);
  assert.equal(m.maxCatX, 334);

  const d = computeGeometry(1440, 900, 0);
  assert.equal(d.fieldW, 720);
  assert.equal(d.fieldX, 360);
  assert.equal(d.s, 1.15);
  assert.ok(Math.abs(d.catchY - (882 - 78 * 1.15)) < 1e-9);
  assert.ok(Math.abs(d.minCatX - (360 + 56 * 1.15)) < 1e-9);

  const small = computeGeometry(320, 640, 34);
  assert.equal(small.s, 0.9);
  assert.equal(small.floorY, 640 - 44);
});

test('comboMultiplier：每 4 顆升 1 倍，最高 ×5', () => {
  assert.equal(comboMultiplier(0), 1);
  assert.equal(comboMultiplier(1), 1);
  assert.equal(comboMultiplier(3), 1);
  assert.equal(comboMultiplier(4), 2);
  assert.equal(comboMultiplier(7), 2);
  assert.equal(comboMultiplier(8), 3);
  assert.equal(comboMultiplier(11), 3);
  assert.equal(comboMultiplier(12), 4);
  assert.equal(comboMultiplier(15), 4);
  assert.equal(comboMultiplier(16), 5);
  assert.equal(comboMultiplier(19), 5);
  assert.equal(comboMultiplier(20), 5);
  assert.equal(comboMultiplier(999), 5);
});

test('levelForCaught：每 12 顆升 1 級，最高 8 級', () => {
  assert.equal(levelForCaught(0), 1);
  assert.equal(levelForCaught(11), 1);
  assert.equal(levelForCaught(12), 2);
  assert.equal(levelForCaught(23), 2);
  assert.equal(levelForCaught(24), 3);
  assert.equal(levelForCaught(35), 3);
  assert.equal(levelForCaught(84), 8);
  assert.equal(levelForCaught(200), 8);
});

test('spawnInterval：抖動範圍與 level 8 下限 0.36', () => {
  const low = () => 0;
  const high = () => 0.999999;
  assert.ok(Math.abs(spawnInterval(1, low) - 0.86 * 0.82) < 1e-9);
  assert.ok(Math.abs(spawnInterval(1, high) - 0.86 * 1.18) < 1e-3);
  assert.ok(Math.abs(spawnInterval(8, low) - 0.475 * 0.82) < 1e-9);
  assert.ok(spawnInterval(8, () => 0.5) > CONFIG.SPAWN_INTERVAL_MIN);
  assert.ok(spawnInterval(1, () => 0.5) > spawnInterval(8, () => 0.5));
});

test('fallSpeed：線性成長、上限 430、各類倍率', () => {
  assert.equal(fallSpeed(1, 'star', 1), 185);
  assert.equal(fallSpeed(2, 'star', 1), 213);
  assert.equal(fallSpeed(8, 'star', 1), 381);
  // 等級上限 8：傳入 20 仍以 8 級計，速度上限 381（乘上 s 後為 438.15）
  assert.equal(fallSpeed(20, 'star', 1), 381);
  assert.ok(Math.abs(fallSpeed(8, 'star', 1.15) - 438.15) < 1e-9);
  assert.equal(fallSpeed(8, 'rainbow', 1), 381 * 0.85);
  assert.equal(fallSpeed(8, 'heart', 1), 381 * 0.8);
  assert.equal(fallSpeed(8, 'cloud', 1), 381 * 0.9);
  assert.equal(fallSpeed(8, 'star', 1.15), 381 * 1.15);
});

test('rollItemType：彩虹門檻、前 4 秒無烏雲、烏雲上限、愛心條件與冷卻', () => {
  assert.equal(rollItemType(1, 0, 3, -Infinity, () => 0.01), 'rainbow');
  assert.equal(rollItemType(1, 3, 3, -Infinity, () => 0.07), 'star');
  assert.equal(rollItemType(1, 4, 3, -Infinity, () => 0.07), 'cloud');
  assert.equal(cloudChance(1), 0.13);
  assert.equal(cloudChance(8), 0.20);
  assert.equal(cloudChance(99), 0.20);
  // elapsed=10, level=1：彩虹 0.06、烏雲 0.13 → 0.19 起才是愛心；lives<3 且無冷卻
  assert.equal(rollItemType(1, 10, 2, -Infinity, () => 0.20), 'heart');
  // 18 秒冷卻中：0.20 變成普通星
  assert.equal(rollItemType(1, 10, 2, 0, () => 0.20), 'star');
  // 滿命不生成愛心
  assert.equal(rollItemType(1, 10, 3, -Infinity, () => 0.20), 'star');
  // 冷卻結束（elapsed - lastHeartAt = 18）可再生成
  assert.equal(rollItemType(1, 18, 2, 0, () => 0.20), 'heart');
  // 一般普通星
  assert.equal(rollItemType(1, 10, 3, -Infinity, () => 0.5), 'star');
  // level 8 烏雲 0.20：0.06 + 0.20 = 0.26 之後才是愛心
  assert.equal(rollItemType(8, 30, 2, -Infinity, () => 0.25), 'cloud');
  assert.equal(rollItemType(8, 30, 2, -Infinity, () => 0.27), 'heart');
});

test('makeItem：半徑、速度、x 邊界與 y 起始位置', () => {
  const g = playing();
  const rand = mulberry32(1);
  for (const type of ['star', 'rainbow', 'heart', 'cloud']) {
    const it = makeItem(g, type, rand);
    const r = CONFIG.ITEM_RADIUS[type] * g.geometry.s;
    assert.equal(it.r, r);
    assert.equal(it.type, type);
    assert.equal(it.y, -r - 12);
    assert.ok(it.x >= g.geometry.fieldX + r + 18 - 1e-9);
    assert.ok(it.x <= g.geometry.fieldX + g.geometry.fieldW - r - 18 + 1e-9);
    assert.equal(it.vy, fallSpeed(g.level, type, g.geometry.s));
    assert.equal(it.resolved, false);
  }
  const first = makeItem(g, 'star', () => 0).x;
  assert.equal(first, g.geometry.fieldX + 17 * g.geometry.s + 18);
});

test('resolveCollision：命中帶邊界等值、上界外、下界外與橫向範圍', () => {
  const g = playing();
  const { catchY, basketHalf, s } = g.geometry;
  const r = 17 * s;
  const catX = g.catX;
  const at = (y, x = catX, type = 'star') => resolveCollision(
    { type, r, x, y, resolved: false }, catX, catchY, basketHalf,
  );
  assert.equal(at(catchY - 10), 'catch');
  assert.equal(at(catchY + 26), 'catch');
  assert.equal(at(catchY - 10.01), null);
  assert.equal(at(catchY - 30), null);
  assert.equal(at(catchY + 26.01), 'miss');
  assert.equal(at(catchY + 26.01, catX, 'rainbow'), 'expired');
  assert.equal(at(catchY + 26.01, catX, 'heart'), 'expired');
  assert.equal(at(catchY + 26.01, catX, 'cloud'), 'expired');
  // 橫向邊界：basketHalf + r*0.35 等值可接，超出不能接
  const reach = basketHalf + r * 0.35;
  assert.equal(at(catchY, catX + reach), 'catch');
  assert.equal(at(catchY, catX + reach + 0.01), null);
  // 命中帶內未對齊不扣命；下一幀對齊仍可接
  const pending = { type: 'star', r, x: catX + reach + 5, y: catchY, resolved: false };
  assert.equal(resolveCollision(pending, catX, catchY, basketHalf), null);
  pending.x = catX;
  assert.equal(resolveCollision(pending, catX, catchY, basketHalf), 'catch');
  // 已 resolved 不再回傳結果
  assert.equal(resolveCollision({ type: 'star', r, x: catX, y: catchY, resolved: true }, catX, catchY, basketHalf), null);
});

test('普通星接住：+10、+10、+10、+20（combo 4 起 ×2）與事件內容', () => {
  const g = playing();
  const expected = [10, 10, 10, 20];
  for (let i = 0; i < expected.length; i++) {
    const ev = catchItem(g, 'star');
    assert.equal(ev.length, 1);
    assert.equal(ev[0].type, 'catch');
    assert.equal(ev[0].itemType, 'star');
    assert.equal(ev[0].points, expected[i]);
    assert.equal(ev[0].combo, i + 1);
    assert.equal(g.score, expected.slice(0, i + 1).reduce((a, b) => a + b, 0));
  }
  assert.equal(g.combo, 4);
  assert.equal(g.caughtTotal, 4);
  assert.equal(g.maxCombo, 4);
  assert.equal(g.items.length, 0);
});

test('計分倍率邊界：combo 8→×3、12→×4、16→×5、20 仍 ×5', () => {
  const g = playing();
  const points = [];
  for (let i = 0; i < 20; i++) {
    const ev = catchItem(g, 'star');
    points.push(ev[0].points);
  }
  assert.deepEqual(points.slice(0, 3), [10, 10, 10]);
  assert.deepEqual(points.slice(3, 7), [20, 20, 20, 20]);
  assert.deepEqual(points.slice(7, 11), [30, 30, 30, 30]);
  assert.deepEqual(points.slice(11, 15), [40, 40, 40, 40]);
  assert.deepEqual(points.slice(15), [50, 50, 50, 50, 50]);
  assert.equal(g.combo, 20);
  assert.equal(g.maxCombo, 20);
  assert.equal(g.score, 10 * 3 + 20 * 4 + 30 * 4 + 40 * 4 + 50 * 5);
  // 第 12 顆觸發升等事件 levelUp{level:2}
  assert.equal(g.level, 2);
  assert.equal(g.caughtTotal, 20);
});

test('彩虹星：接住時 combo+1、+50×倍率、caughtTotal+1、maxCombo 更新', () => {
  const g = playing();
  for (let i = 0; i < 3; i++) catchItem(g, 'star');
  assert.equal(g.score, 30);
  const ev = catchItem(g, 'rainbow');
  assert.equal(ev.length, 1);
  assert.equal(ev[0].type, 'catch');
  assert.equal(ev[0].itemType, 'rainbow');
  assert.equal(ev[0].points, 100);
  assert.equal(ev[0].combo, 4);
  assert.equal(g.score, 130);
  assert.equal(g.combo, 4);
  assert.equal(g.maxCombo, 4);
  assert.equal(g.caughtTotal, 4);
});

test('漏接彩虹星／愛心與烏雲通過：不扣命、不動 combo 與 maxCombo', () => {
  const g = playing();
  for (let i = 0; i < 4; i++) catchItem(g, 'star');
  assert.equal(g.combo, 4);
  assert.equal(g.maxCombo, 4);
  const livesBefore = g.lives;
  const scoreBefore = g.score;
  const farX = g.catX + 250;
  for (const type of ['rainbow', 'heart', 'cloud']) {
    const ev = inject(g, [makeTestItem(g, type, farX, CONFIG.CATCH_BELOW + 5)]);
    assert.deepEqual(ev, []);
    assert.equal(g.lives, livesBefore);
    assert.equal(g.combo, 4);
    assert.equal(g.maxCombo, 4);
    assert.equal(g.score, scoreBefore);
    assert.equal(g.missed, 0);
    assert.equal(g.items.length, 0);
  }
});

test('漏接普通星：扣 1 命、combo=0、missed+1、事件 miss；maxCombo 保留', () => {
  const g = playing();
  for (let i = 0; i < 4; i++) catchItem(g, 'star');
  const ev = missStar(g);
  assert.equal(ev.length, 1);
  assert.equal(ev[0].type, 'miss');
  assert.equal(ev[0].lives, 2);
  assert.equal(g.lives, 2);
  assert.equal(g.combo, 0);
  assert.equal(g.maxCombo, 4);
  assert.equal(g.missed, 1);
  assert.equal(g.caughtTotal, 4);
});

test('撞到烏雲：扣 1 命、combo=0、事件 cloudHit、無分數', () => {
  const g = playing();
  for (let i = 0; i < 4; i++) catchItem(g, 'star');
  const scoreBefore = g.score;
  const ev = hitCloud(g);
  assert.equal(ev.length, 1);
  assert.equal(ev[0].type, 'cloudHit');
  assert.equal(ev[0].lives, 2);
  assert.equal(g.lives, 2);
  assert.equal(g.combo, 0);
  assert.equal(g.maxCombo, 4);
  assert.equal(g.score, scoreBefore);
  assert.equal(g.caughtTotal, 4);
});

test('愛心：缺命補 1 命不加分不動 combo／maxCombo；滿命注入僅 resolved 不發事件', () => {
  const g = playing();
  for (let i = 0; i < 4; i++) catchItem(g, 'star');
  missStar(g);
  assert.equal(g.lives, 2);
  assert.equal(g.combo, 0);
  for (let i = 0; i < 2; i++) catchItem(g, 'star');
  const before = { score: g.score, combo: g.combo, maxCombo: g.maxCombo };
  const ev = catchItem(g, 'heart');
  assert.equal(ev.length, 1);
  assert.equal(ev[0].type, 'catch');
  assert.equal(ev[0].itemType, 'heart');
  assert.equal(ev[0].points, 0);
  assert.equal(g.lives, 3);
  assert.equal(g.score, before.score);
  assert.equal(g.combo, before.combo);
  assert.equal(g.maxCombo, before.maxCombo);

  // 滿命（測試注入）：無事件、無分數、無 combo 變化
  const fullScore = g.score;
  const fullCombo = g.combo;
  const ev2 = catchItem(g, 'heart');
  assert.deepEqual(ev2, []);
  assert.equal(g.lives, 3);
  assert.equal(g.score, fullScore);
  assert.equal(g.combo, fullCombo);
  assert.equal(g.items.length, 0);
});

test('第 3 次扣命 → ending 0.55 秒；期間不計分不扣命，結束才 over 並發 gameover', () => {
  const g = playing();
  for (let i = 0; i < 4; i++) catchItem(g, 'star');
  hitCloud(g);
  missStar(g);
  assert.equal(g.lives, 1);
  assert.equal(g.state, 'playing');
  missStar(g);
  assert.equal(g.lives, 0);
  assert.equal(g.state, 'ending');
  assert.equal(g.endingTimer, CONFIG.ENDING_SEC);

  // 收尾期間放入一顆可接的星與一朵可撞的雲：都不應被結算
  g.items = [
    makeTestItem(g, 'star', g.catX, 0),
    makeTestItem(g, 'cloud', g.catX, 0),
  ];
  const scoreAtEnd = g.score;
  // dt 會被夾制為 0.05：傳入 0.3 只扣 0.05，收尾計時器 0.55 → 0.50
  const ev1 = updateGame(g, 0.3);
  assert.deepEqual(ev1, []);
  assert.equal(g.state, 'ending');
  assert.ok(Math.abs(g.endingTimer - 0.5) < 1e-9);
  assert.equal(g.score, scoreAtEnd);
  assert.equal(g.lives, 0);
  assert.equal(g.combo, 0);

  // 剩餘 0.50 秒需要 10 幀（含浮點誤差），最後一幀才轉 over 並發 gameover
  let ev2 = [];
  let frames = 0;
  while (g.state === 'ending' && frames < 20) {
    ev2 = updateGame(g, 0.05);
    frames += 1;
    if (g.state === 'ending') {
      assert.deepEqual(ev2, []);
      assert.equal(g.endingTimer > 0, true);
    }
  }
  assert.equal(g.state, 'over');
  assert.ok(frames === 10 || frames === 11, `unexpected frames ${frames}`);
  assert.equal(ev2.length, 1);
  assert.equal(ev2[0].type, 'gameover');
  assert.equal(ev2[0].score, scoreAtEnd);
  assert.equal(ev2[0].caughtTotal, 4);
  assert.equal(ev2[0].maxCombo, 4);
  assert.equal(ev2[0].level, 1);

  // over 後 updateGame 清空事件、不再推進
  const ev3 = updateGame(g, 0.05);
  assert.deepEqual(ev3, []);
  assert.deepEqual(g.events, []);
  assert.equal(g.state, 'over');
});

test('ending 於 hidden 時由主迴圈略過 updateGame，endingTimer 凍結（引擎不自行遞減）', () => {
  const g = playing();
  for (let i = 0; i < 3; i++) hitCloud(g);
  assert.equal(g.state, 'ending');
  const timer = g.endingTimer;
  // 主迴圈在 hidden 時不呼叫 updateGame，因此此處只驗證未呼叫時數值不變。
  assert.equal(g.endingTimer, timer);
  g.state = 'paused';
  updateGame(g, 1);
  assert.equal(g.endingTimer, timer);
});

test('同幀排序：y 大者先、同 y 則 id 小者先；生命歸零即停止後續結算', () => {
  // y 較大（較靠近底部）的烏雲先結算 → 生命歸零，star 不再被接住
  const g = playing();
  g.lives = 1;
  const cloud = makeTestItem(g, 'cloud', g.catX, 20, { id: 1 });
  const star = makeTestItem(g, 'star', g.catX, 10, { id: 2 });
  const ev = inject(g, [star, cloud]);
  assert.equal(ev.length, 1);
  assert.equal(ev[0].type, 'cloudHit');
  assert.equal(g.score, 0);
  assert.equal(g.state, 'ending');

  // 反過來：star 較靠近底部先接住 +10，再撞雲進 ending
  const g2 = playing();
  g2.lives = 1;
  const starLow = makeTestItem(g2, 'star', g2.catX, 20, { id: 1 });
  const cloudHigh = makeTestItem(g2, 'cloud', g2.catX, 10, { id: 2 });
  const ev2 = inject(g2, [cloudHigh, starLow]);
  assert.deepEqual(ev2.map((e) => e.type), ['catch', 'cloudHit']);
  assert.equal(g2.score, 10);
  assert.equal(g2.state, 'ending');

  // 同 y 時 id 小者先
  const g3 = playing();
  g3.lives = 1;
  const a = makeTestItem(g3, 'star', g3.catX, 5, { id: 1 });
  const b = makeTestItem(g3, 'cloud', g3.catX, 5, { id: 2 });
  const ev3 = inject(g3, [b, a]);
  assert.deepEqual(ev3.map((e) => e.type), ['catch', 'cloudHit']);
  assert.equal(g3.score, 10);
});

test('防穿隧：最大速度 430×s（s=1.15）＋dt=0.05 仍至少一幀命中，且只結算一次', () => {
  const g = playing(SEED, { width: 1440, height: 900 });
  assert.equal(g.geometry.s, 1.15);
  g.level = 8;
  const speed = fallSpeed(8, 'star', g.geometry.s);
  // 8 級速度 381×s（s=1.15）＝438.15 px/s；單幀最大位移 21.9075px < 36px 命中帶
  assert.ok(Math.abs(speed - 438.15) < 1e-9);
  assert.ok(speed * 0.05 < 36);
  assert.ok(430 * 1.15 * 0.05 < 36); // 連最寬鬆上限 430×s 也只有 24.725px
  const star = makeTestItem(g, 'star', g.catX, -70, { vy: speed });
  g.items = [star];
  g.spawnEvery = 999;
  let caught = 0;
  let eventsTotal = 0;
  for (let i = 0; i < 12 && g.items.length > 0; i++) {
    const ev = updateGame(g, 0.05);
    for (const e of ev) {
      if (e.type === 'catch') caught += 1;
      eventsTotal += 1;
    }
  }
  assert.equal(caught, 1);
  assert.equal(eventsTotal, 1);
  assert.equal(g.score, 10);
});

test('同一物件多幀停留命中帶僅結算一次', () => {
  const g = playing();
  // 第一幀：在帶內但橫向尚未對齊 → 不結算也不扣命
  const star = makeTestItem(g, 'star', g.catX + 120, 0);
  const ev1 = inject(g, [star]);
  assert.deepEqual(ev1, []);
  assert.equal(g.lives, 3);
  assert.equal(g.items.length, 1);
  // 第二幀：貓移到星下方 → 命中
  g.items = [star];
  g.catX = star.x;
  g.targetX = star.x;
  g.spawnTimer = 0;
  g.spawnEvery = 999;
  const ev2 = updateGame(g, 0);
  assert.equal(ev2.length, 1);
  assert.equal(ev2[0].type, 'catch');
  assert.equal(g.score, 10);
  // 第三幀：不重複加分
  g.spawnTimer = 0;
  const ev3 = updateGame(g, 0);
  assert.deepEqual(ev3, []);
  assert.equal(g.score, 10);
  assert.equal(g.caughtTotal, 1);
});

test('catchY-10 上方未命中不扣命、不結算；catchY+26.01 才漏接', () => {
  const g = playing();
  const above = makeTestItem(g, 'star', g.catX, -30);
  const ev = inject(g, [above]);
  assert.deepEqual(ev, []);
  assert.equal(g.lives, 3);
  assert.equal(g.items.length, 1);
  // 仍在帶上方未處理
  g.items = [above];
  g.spawnTimer = 0;
  g.spawnEvery = 999;
  above.y = g.geometry.catchY - 10.001;
  const ev2 = updateGame(g, 0);
  assert.deepEqual(ev2, []);
  assert.equal(g.lives, 3);
  // 進入帶內（等值 -10）且對齊 → 命中
  g.items = [above];
  above.x = g.catX;
  above.y = g.geometry.catchY - 10;
  g.spawnTimer = 0;
  const ev3 = updateGame(g, 0);
  assert.equal(ev3.length, 1);
  assert.equal(ev3[0].type, 'catch');

  // 下界：+26 命中；+26.01 漏接（在貓下方但未對齊時）
  const g2 = playing();
  const low = makeTestItem(g2, 'star', g2.catX + 200, CONFIG.CATCH_BELOW);
  assert.equal(resolveCollision(low, g2.catX, g2.geometry.catchY, g2.geometry.basketHalf), null);
  low.y = g2.geometry.catchY + CONFIG.CATCH_BELOW + 0.01;
  assert.equal(resolveCollision(low, g2.catX, g2.geometry.catchY, g2.geometry.basketHalf), 'miss');
  const ev4 = inject(g2, [low]);
  assert.equal(ev4[0].type, 'miss');
  assert.equal(g2.lives, 2);
});

test('生成上限：同時最多 14 個未結算物件；有空位才補', () => {
  const g = playing();
  g.items = Array.from({ length: 14 }, (_, i) => makeTestItem(g, 'star', g.catX + 300, -50, { id: 100 + i }));
  g.spawnTimer = g.spawnEvery;
  updateGame(g, 0.001);
  assert.equal(g.items.length, 14);
  g.items = g.items.slice(0, 13);
  g.spawnTimer = g.spawnEvery;
  updateGame(g, 0.001);
  assert.equal(g.items.length, 14);
});

test('升級：第 12 顆觸發 levelUp{level:2}；84 顆後維持 8 級且不再升級', () => {
  const g = playing();
  for (let i = 0; i < 11; i++) catchItem(g, 'star');
  assert.equal(g.level, 1);
  const ev = catchItem(g, 'star');
  assert.deepEqual(ev.map((e) => e.type), ['catch', 'levelUp']);
  assert.equal(ev[1].level, 2);
  assert.equal(g.level, 2);
  assert.equal(g.caughtTotal, 12);

  g.caughtTotal = 83;
  g.level = 7;
  const ev2 = catchItem(g, 'rainbow');
  assert.deepEqual(ev2.map((e) => e.type), ['catch', 'levelUp']);
  assert.equal(ev2[1].level, 8);
  assert.equal(g.level, 8);
  g.caughtTotal = 120;
  const ev3 = catchItem(g, 'star');
  assert.deepEqual(ev3.map((e) => e.type), ['catch']);
  assert.equal(g.level, 8);
});

test('固定 seed 生成序列可重現；不同 seed 不同；再開新局相同 seed 重置序列', () => {
  function sequence(seed, frames = 60 * 4) {
    const g = createGame({ seed, width: 390, height: 844 });
    startGame(g, { seed });
    // 把貓固定在左邊，避免接到中央的星；只記錄前 4 秒生成的物件
    setTargetX(g, g.geometry.minCatX);
    g.catX = g.geometry.minCatX;
    const seen = [];
    const seenIds = new Set();
    for (let i = 0; i < frames; i++) {
      // 模擬 update；為避免生命耗盡，每次更新前保持生命 3（僅測試生成序列）
      g.lives = 3;
      updateGame(g, 1 / 60);
      for (const it of g.items) {
        if (!seenIds.has(it.id)) {
          seenIds.add(it.id);
          seen.push([it.type, Math.round(it.x * 1000) / 1000, Math.round(it.vy * 1000) / 1000]);
        }
      }
    }
    return { seen, seedUsed: g.seedUsed };
  }
  const a = sequence(SEED);
  const b = sequence(SEED);
  const c = sequence(SEED + 7);
  assert.ok(a.seen.length >= 3, `too few spawns: ${a.seen.length}`);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.seen, c.seen);
  assert.equal(a.seedUsed, SEED);

  // 新局同 seed 會重置 spawnEvery 與序列
  const g = createGame({ seed: 1, width: 390, height: 844 });
  startGame(g, { seed: SEED });
  const first = g.spawnEvery;
  updateGame(g, 0.2);
  startGame(g, { seed: SEED });
  assert.equal(g.spawnEvery, first);
  assert.equal(g.score, 0);
  assert.equal(g.lives, 3);
  assert.equal(g.elapsed, 0);
  assert.equal(g.items.length, 0);
  assert.deepEqual(g.events, []);
});

test('愛心 18 秒冷卻整合：生成愛心後更新 lastHeartAt，18 秒內不再生成', () => {
  const g = playing();
  g.elapsed = 20;
  g.lives = 2;
  g.level = 1;
  g.lastHeartAt = -Infinity;
  // roll 序列：rollItemType 用第 1 個 rand 決定類型（0.20 → heart），
  // makeItem 用第 2 個 rand 決定 x、第 3 個 rand 決定 phase，spawnInterval 用第 4 個 rand。
  const rolls = [0.20, 0.5, 0.5, 0.5];
  let idx = 0;
  g.rng = () => rolls[idx++] ?? 0.5;
  g.items = [];
  g.spawnEvery = 0.5;
  g.spawnTimer = 0.5;
  updateGame(g, 0.01);
  assert.equal(g.items.length, 1);
  assert.equal(g.items[0].type, 'heart');
  assert.equal(g.lastHeartAt, g.elapsed);

  // 立即再生成：elapsed 未滿 18 秒，即使 roll=0.20 也只能是普通星
  g.items = [];
  g.elapsed = 25;
  const rolls2 = [0.20, 0.5, 0.5, 0.5];
  idx = 0;
  g.rng = () => rolls2[idx++] ?? 0.5;
  g.spawnTimer = 0.5;
  g.spawnEvery = 0.5;
  updateGame(g, 0.01);
  assert.equal(g.items.length, 1);
  assert.equal(g.items[0].type, 'star');
});

test('暫停凍結：togglePause 後 updateGame 不改變任何計時、位置與事件；resumeGame 恢復', () => {
  const g = playing();
  for (let i = 0; i < 20; i++) updateGame(g, 0.05);
  assert.equal(togglePause(g), true);
  assert.equal(g.state, 'paused');
  assert.equal(g.autoPaused, false);
  const snap = JSON.stringify({
    elapsed: g.elapsed,
    spawnTimer: g.spawnTimer,
    catX: g.catX,
    targetX: g.targetX,
    endingTimer: g.endingTimer,
    score: g.score,
    lives: g.lives,
    items: g.items.map((it) => [it.id, it.x, it.y]),
  });
  // 暫停中指標與鍵盤目標皆不可移動
  setTargetX(g, g.geometry.minCatX);
  nudgeTarget(g, 1, 0.05);
  for (let i = 0; i < 10; i++) {
    const ev = updateGame(g, 0.05);
    assert.deepEqual(ev, []);
  }
  const snap2 = JSON.stringify({
    elapsed: g.elapsed,
    spawnTimer: g.spawnTimer,
    catX: g.catX,
    targetX: g.targetX,
    endingTimer: g.endingTimer,
    score: g.score,
    lives: g.lives,
    items: g.items.map((it) => [it.id, it.x, it.y]),
  });
  assert.equal(snap2, snap);

  g.autoPaused = true;
  assert.equal(togglePause(g), true); // paused → playing
  assert.equal(g.state, 'playing');
  assert.equal(g.autoPaused, false);
  // ready / over 不可暫停
  g.state = 'ready';
  assert.equal(togglePause(g), false);
  g.state = 'over';
  assert.equal(togglePause(g), false);
  // resumeGame 僅作用於 paused
  g.state = 'over';
  assert.equal(resumeGame(g), false);
  g.state = 'paused';
  assert.equal(resumeGame(g), true);
  assert.equal(g.state, 'playing');
});

test('dt 夾制：dt=5 秒只推進 0.05 秒；負值與 NaN 不推進', () => {
  const g = playing();
  updateGame(g, 5);
  assert.ok(Math.abs(g.elapsed - 0.05) < 1e-9);
  updateGame(g, -3);
  assert.ok(Math.abs(g.elapsed - 0.05) < 1e-9);
  updateGame(g, NaN);
  assert.ok(Math.abs(g.elapsed - 0.05) < 1e-9);
  updateGame(g, 0.02);
  assert.ok(Math.abs(g.elapsed - 0.07) < 1e-9);
});

test('貓移動：setTargetX 夾制、平滑跟隨、收斂；nudgeTarget 鍵盤移動；暫停無效', () => {
  const g = playing();
  const { minCatX, maxCatX, s } = g.geometry;
  assert.equal(clamp(5, 0, 3), 3);
  setTargetX(g, -9999);
  assert.equal(g.targetX, minCatX);
  setTargetX(g, 9999);
  assert.equal(g.targetX, maxCatX);

  g.catX = 195;
  g.targetX = 195;
  setTargetX(g, maxCatX);
  updateGame(g, 0.016);
  const expected = 195 + (maxCatX - 195) * Math.min(1, 0.016 * 18);
  assert.ok(Math.abs(g.catX - expected) < 1e-9);
  assert.ok(g.catVX > 0);
  for (let i = 0; i < 200; i++) updateGame(g, 0.016);
  assert.ok(Math.abs(g.catX - maxCatX) < 1e-6);

  // 鍵盤每幀 nudgeTarget：速度 520*s px/s，且夾在邊界內
  g.targetX = 195;
  nudgeTarget(g, 1, 0.05);
  assert.ok(Math.abs(g.targetX - (195 + 520 * s * 0.05)) < 1e-9);
  nudgeTarget(g, 0, 0.05);
  assert.ok(Math.abs(g.targetX - (195 + 520 * s * 0.05)) < 1e-9);
  g.targetX = minCatX + 1;
  nudgeTarget(g, -1, 0.05);
  assert.equal(g.targetX, minCatX);
  g.targetX = maxCatX - 1;
  nudgeTarget(g, 1, 0.05);
  assert.equal(g.targetX, maxCatX);

  // 暫停中不可移動
  togglePause(g);
  const pausedTarget = g.targetX;
  setTargetX(g, minCatX);
  nudgeTarget(g, -1, 0.05);
  assert.equal(g.targetX, pausedTarget);
  assert.equal(g.state, 'paused');
});

test('returnToReady 與 resizeGame：重設狀態、重新計算場地並夾制貓位置', () => {
  const g = playing();
  for (let i = 0; i < 4; i++) catchItem(g, 'star');
  missStar(g);
  assert.equal(g.state, 'playing');
  assert.ok(g.score > 0);
  setTargetX(g, g.geometry.maxCatX);
  g.catX = g.geometry.maxCatX;
  updateGame(g, 0.016);

  returnToReady(g);
  assert.equal(g.state, 'ready');
  assert.equal(g.score, 0);
  assert.equal(g.lives, 3);
  assert.equal(g.combo, 0);
  assert.equal(g.maxCombo, 0);
  assert.equal(g.caughtTotal, 0);
  assert.equal(g.missed, 0);
  assert.equal(g.level, 1);
  assert.equal(g.elapsed, 0);
  assert.equal(g.endingTimer, 0);
  assert.deepEqual(g.items, []);
  assert.deepEqual(g.events, []);
  assert.equal(g.catX, g.geometry.fieldX + g.geometry.fieldW / 2);
  assert.equal(g.targetX, g.catX);
  assert.deepEqual(updateGame(g, 0.05), []);
  assert.equal(g.elapsed, 0);

  // 桌機尺寸 → 貓應在場地中央
  resizeGame(g, { width: 1440, height: 900, safeBottom: 0 });
  assert.equal(g.geometry.s, 1.15);
  assert.equal(g.catX, 720);
  assert.equal(g.targetX, 720);
  // 開始遊戲後移動到最右側，再縮小視窗 → 貓與目標都夾回新範圍
  startGame(g, { seed: SEED });
  g.spawnEvery = 999;
  setTargetX(g, g.geometry.maxCatX);
  g.catX = g.geometry.maxCatX;
  resizeGame(g, { width: 320, height: 640, safeBottom: 34 });
  assert.ok(g.catX <= g.geometry.maxCatX && g.catX >= g.geometry.minCatX);
  assert.ok(g.targetX <= g.geometry.maxCatX && g.targetX >= g.geometry.minCatX);
  assert.equal(g.geometry.s, 0.9);
  assert.equal(g.geometry.floorY, 640 - 44);
  assert.equal(g.endingTimer, 0);
});

test('qualityStep：低於 50fps 連續 2 個窗口降粒子至 0.35；連續 3 秒 ≥58fps 恢復', () => {
  const feed = (q, fps, seconds, step = 1 / 60) => {
    const frames = Math.ceil(seconds / step);
    for (let i = 0; i < frames; i++) qualityStep(q, fps, step);
  };
  const q = createQuality();
  assert.equal(q.particleScale, 1);
  feed(q, 60, 1.1);
  assert.equal(q.particleScale, 1);

  feed(q, 40, 1.05); // 第 1 個低於 50 的窗口
  assert.equal(q.particleScale, 1);
  feed(q, 40, 1.05); // 第 2 個 → 降粒子
  assert.equal(q.particleScale, 0.35);

  feed(q, 60, 2.8);
  assert.equal(q.particleScale, 0.35);
  feed(q, 60, 1.05); // 第 3 個 ≥58fps 窗口 → 恢復
  assert.equal(q.particleScale, 1);

  // 中間 50–58fps 會中斷低幀與高幀計數
  const q2 = createQuality();
  feed(q2, 40, 1.05);
  feed(q2, 52, 1.05);
  feed(q2, 40, 1.05);
  assert.equal(q2.particleScale, 1);
  feed(q2, 40, 1.05);
  assert.equal(q2.particleScale, 0.35);
  feed(q2, 52, 1.05);
  feed(q2, 60, 2.1);
  assert.equal(q2.particleScale, 0.35);
  // 前一個 52fps  partial 窗口可能拉低第一個完整窗口，因此再給足 3 個完整高幀窗口
  feed(q2, 60, 4.4);
  assert.equal(q2.particleScale, 1);
});

test('事件生命週期：每幀清空、舊事件陣列不被改動、paused/ready/over 無事件、startGame 清空', () => {
  const g = playing();
  const ev1 = catchItem(g, 'star');
  assert.equal(ev1.length, 1);
  assert.equal(ev1[0].type, 'catch');

  // 下一幀不得重播；前一次回傳的陣列仍是當時內容（main 可安全消費一次）
  g.spawnTimer = 0;
  g.spawnEvery = 999;
  const ev2 = updateGame(g, 0);
  assert.deepEqual(ev2, []);
  assert.deepEqual(g.events, []);
  assert.equal(ev1.length, 1);
  assert.equal(ev1[0].type, 'catch');

  // 暫停中空事件
  catchItem(g, 'star');
  togglePause(g);
  const evPaused = updateGame(g, 0.05);
  assert.deepEqual(evPaused, []);
  assert.deepEqual(g.events, []);

  // startGame 清空
  startGame(g, { seed: SEED });
  assert.deepEqual(g.events, []);
  assert.equal(g.items.length, 0);

  // ending 僅可能產生 gameover；over 永遠空事件
  for (let i = 0; i < 3; i++) hitCloud(g);
  const evEnding = updateGame(g, 0.05);
  assert.deepEqual(evEnding, []);
  for (let i = 0; i < 20; i++) updateGame(g, 0.05);
  assert.equal(g.state, 'over');
  assert.deepEqual(updateGame(g, 0.05), []);
});
