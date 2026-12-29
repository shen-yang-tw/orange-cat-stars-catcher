#!/usr/bin/env node
// 零相依 Chrome CDP 實跑驗收：390×844 觸控與 1440×900 滑鼠/鍵盤、無障礙、網路、效能、截圖與完整流程。
// 需先啟動 dist/ 靜態伺服器（預設 http://127.0.0.1:8765）；Chrome 不存在時 fail-closed。
import {
  launchChrome, setViewport, evaluate, waitFor, navigate, mouseMove, mouseClick,
  touchStart, touchMove, touchEnd, tapTouch, keyDown, keyUp, pressKey, screenshot, sleep,
} from './cdp.mjs';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const base = (process.env.E2E_BASE_URL || 'http://127.0.0.1:8765').replace(/\/$/, '');
const baseOrigin = new URL(base).origin;
const shotsDir = join(root, 'screenshots');
const evidenceDir = join(root, 'evidence');
mkdirSync(shotsDir, { recursive: true });
mkdirSync(evidenceDir, { recursive: true });

const results = [];
const failures = [];
let chromePath = '';
const screenshots = [];
const networkReports = {};
const performance = {};

function check(name, ok, detail = '') {
  const pass = Boolean(ok);
  results.push({ name, pass, detail: String(detail ?? '') });
  console.log(`[${pass ? 'PASS' : 'FAIL'}] ${name}${detail ? ` ${detail}` : ''}`);
  if (!pass) failures.push(name);
}

function clampNum(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

async function shot(client, name) {
  const path = join(shotsDir, name);
  await screenshot(client, path);
  screenshots.push(`screenshots/${name}`);
  return path;
}

function attachTracking(client) {
  const state = {
    requests: new Map(),
    responses: [],
    failures: [],
    consoleErrors: [],
    exceptions: [],
    consoleWarnings: [],
  };
  client.on('Network.requestWillBeSent', (p) => {
    state.requests.set(p.requestId, {
      requestId: p.requestId,
      url: p.request.url,
      method: p.request.method,
      type: p.type || 'Other',
    });
  });
  client.on('Network.responseReceived', (p) => {
    const req = state.requests.get(p.requestId) || { requestId: p.requestId, url: p.response.url, method: 'GET' };
    state.responses.push({
      url: p.response.url,
      method: req.method,
      type: p.type || req.type || 'Other',
      status: p.response.status,
      mimeType: p.response.mimeType || '',
      fromDiskCache: Boolean(p.response.fromDiskCache),
    });
  });
  client.on('Network.loadingFailed', (p) => {
    const req = state.requests.get(p.requestId);
    state.failures.push({
      requestId: p.requestId,
      url: req ? req.url : '(unknown)',
      errorText: p.errorText || 'failed',
      canceled: Boolean(p.canceled),
    });
  });
  client.on('Runtime.consoleAPICalled', (p) => {
    const text = (p.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
    if (p.type === 'error') state.consoleErrors.push(text);
    else if (p.type === 'warning') state.consoleWarnings.push(text);
  });
  client.on('Runtime.exceptionThrown', (p) => {
    const d = p.exceptionDetails || {};
    state.exceptions.push(d.exception?.description || d.text || 'uncaught exception');
  });
  client.on('Log.entryAdded', (p) => {
    const e = p.entry || {};
    if (e.level === 'error') state.consoleErrors.push(`[${e.source}] ${e.text}`);
    else if (e.level === 'warning') state.consoleWarnings.push(`[${e.source}] ${e.text}`);
  });
  return state;
}

async function preparePage(client) {
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Network.enable');
  await client.send('Log.enable');
}

const DBG_EXPR = 'window.__catGame && window.__catGame.debug ? window.__catGame.debug() : null';
async function dbg(client) {
  const d = await evaluate(client, DBG_EXPR);
  if (!d) throw new Error('debug() unavailable');
  return d;
}

async function waitReady(client, url, timeout = 12000) {
  await navigate(client, url);
  await waitFor(client, `document.readyState === 'complete' && window.__catGame && window.__catGame.debug().state === 'ready' && window.__catGame.debug().activeOverlay === 'start'`, { timeout, label: 'app ready' });
  await sleep(460);
}

async function rectOf(client, selector) {
  const r = await evaluate(client, `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2, top: b.top, left: b.left, right: b.right, bottom: b.bottom }; })()`);
  if (!r) throw new Error(`Element not found: ${selector}`);
  return r;
}

async function tapSelector(client, selector) {
  const r = await rectOf(client, selector);
  await tapTouch(client, r.cx, r.cy);
}

async function clickSelector(client, selector) {
  const r = await rectOf(client, selector);
  await mouseClick(client, r.cx, r.cy);
}

async function auditLayout(client) {
  return evaluate(client, `(() => {
    const rect = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, top: r.top, left: r.left, right: r.right, bottom: r.bottom }; };
    const card = Array.from(document.querySelectorAll('.overlay:not([hidden]) .card'))[0] || null;
    const visibleButtons = Array.from(document.querySelectorAll('button')).filter((b) => {
      const r = b.getBoundingClientRect(); const s = getComputedStyle(b);
      return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden' && !b.closest('[hidden]');
    }).map((b) => ({ id: b.id || b.className, ...rect(b), text: (b.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 24) }));
    return {
      innerWidth, innerHeight,
      scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight,
      bodyScrollWidth: document.body.scrollWidth, bodyScrollHeight: document.body.scrollHeight,
      card: card ? { ...rect(card), scrollHeight: card.scrollHeight, clientHeight: card.clientHeight, scrollWidth: card.scrollWidth, clientWidth: card.clientWidth } : null,
      visibleButtons,
      forbidden: ['用戶','數據','視頻','軟件','項目','默認'].filter((w) => document.body.innerText.includes(w)),
      h1: document.querySelector('h1') ? document.querySelector('h1').innerText.replace(/\\s+/g, '') : '',
      h2: Array.from(document.querySelectorAll('.overlay:not([hidden]) h2')).map((e) => e.innerText).join(' '),
      activeId: document.activeElement ? (document.activeElement.id || document.activeElement.className || document.activeElement.tagName) : null,
    };
  })()`);
}

function checkLayout(label, data) {
  check(`${label}:no_horizontal_overflow`, data.scrollWidth <= data.innerWidth + 1 && data.bodyScrollWidth <= data.innerWidth + 1, `scrollWidth=${data.scrollWidth}/${data.bodyScrollWidth} innerWidth=${data.innerWidth}`);
  check(`${label}:no_vertical_overflow`, data.scrollHeight <= data.innerHeight + 1 && data.bodyScrollHeight <= data.innerHeight + 1, `scrollHeight=${data.scrollHeight}/${data.bodyScrollHeight} innerHeight=${data.innerHeight}`);
  check(`${label}:card_inside_viewport`, Boolean(data.card) && data.card.top >= -0.6 && data.card.left >= -0.6 && data.card.right <= data.innerWidth + 0.6 && data.card.bottom <= data.innerHeight + 0.6, data.card ? `card=${Math.round(data.card.left)},${Math.round(data.card.top)}→${Math.round(data.card.right)},${Math.round(data.card.bottom)} viewport=${data.innerWidth}x${data.innerHeight}` : 'no card');
  check(`${label}:card_no_internal_overflow`, Boolean(data.card) && data.card.scrollHeight <= data.card.clientHeight + 1 && data.card.scrollWidth <= data.card.clientWidth + 1, data.card ? `scroll=${data.card.scrollWidth}x${data.card.scrollHeight} client=${data.card.clientWidth}x${data.card.clientHeight}` : 'no card');
  const minW = Math.min(...data.visibleButtons.map((b) => b.w));
  const minH = Math.min(...data.visibleButtons.map((b) => b.h));
  const tooSmall = data.visibleButtons.filter((b) => b.w < 43.99 || b.h < 43.99);
  check(`${label}:touch_targets_ge_44`, tooSmall.length === 0, `buttons=${data.visibleButtons.length} min=${minW.toFixed(1)}x${minH.toFixed(1)}${tooSmall.length ? ` bad=${tooSmall.map((b) => b.id).join(',')}` : ''}`);
  check(`${label}:no_forbidden_terms`, data.forbidden.length === 0, data.forbidden.join(','));
}

async function focusTrapCheck(client, overlaySel, primaryId, label) {
  await waitFor(client, `document.activeElement && document.activeElement.id === ${JSON.stringify(primaryId)}`, { timeout: 3000, label: `${label} initial focus` });
  const info = await evaluate(client, `(() => { const root = document.querySelector(${JSON.stringify(overlaySel)}); const list = Array.from(root.querySelectorAll('button:not([disabled])')).filter((el) => el.getClientRects().length > 0 && !el.closest('[hidden]')); return { count: list.length, ids: list.map((e) => e.id || e.className) }; })()`);
  const seq = [];
  let allInside = true;
  for (let i = 0; i < info.count * 2 + 1; i++) {
    await pressKey(client, 'Tab', { code: 'Tab' });
    const st = await evaluate(client, `(() => { const root = document.querySelector(${JSON.stringify(overlaySel)}); const a = document.activeElement; return { id: a ? (a.id || a.className || a.tagName) : 'none', inside: Boolean(a && root.contains(a)) }; })()`);
    seq.push(st.id);
    if (!st.inside) allInside = false;
  }
  await pressKey(client, 'Tab', { code: 'Tab', modifiers: 8 });
  const back = await evaluate(client, `(() => { const root = document.querySelector(${JSON.stringify(overlaySel)}); const a = document.activeElement; return { id: a ? (a.id || a.className || a.tagName) : 'none', inside: Boolean(a && root.contains(a)) }; })()`);
  const distinct = new Set(seq);
  const visitedAll = info.ids.every((id) => distinct.has(id));
  const ok = allInside && back.inside && visitedAll && seq.includes(primaryId) && info.count >= 2;
  check(`${label}`, ok, `focusables=${info.count} seq=${seq.slice(0, info.count + 1).join('>')}${back.inside ? '' : ' ESCAPED'}`);
  return { info, seq, back };
}

function pickCatchTarget(d) {
  const geo = d.geometry;
  const stars = d.items.filter((it) => it.type === 'star' || it.type === 'rainbow' || it.type === 'heart');
  if (stars.length === 0) return null;
  const clouds = d.items.filter((it) => it.type === 'cloud' && it.y > geo.catchY - 320);
  stars.sort((a, b) => b.y - a.y);
  const safe = stars.find((it) => !clouds.some((c) => Math.abs(c.x - it.x) < 86));
  const pick = safe || stars[0];
  return clampNum(pick.x, geo.fieldX + 12, geo.fieldX + geo.fieldW - 12);
}

async function ensurePlaying(client, mode) {
  let d = await dbg(client);
  if (d.state === 'playing' && !d.activeOverlay) return;
  if (d.state === 'ending' || (d.state === 'over' && d.activeOverlay !== 'over')) {
    await waitFor(client, `window.__catGame.debug().activeOverlay === 'over'`, { timeout: 4000, label: 'wait over overlay' }).catch(() => {});
    await sleep(320);
    d = await dbg(client);
  }
  if (d.state === 'ready') {
    if (mode === 'touch') await tapSelector(client, '#startBtn'); else await clickSelector(client, '#startBtn');
  } else if (d.state === 'paused') {
    if (mode === 'touch') await tapSelector(client, '#resumeBtn'); else await clickSelector(client, '#resumeBtn');
  } else if (d.state === 'over') {
    if (mode === 'touch') await tapSelector(client, '#replayBtn'); else await clickSelector(client, '#replayBtn');
  } else {
    await sleep(180);
  }
  await waitFor(client, 'window.__catGame.debug().state === "playing" && window.__catGame.debug().activeOverlay === null', { timeout: 5000, label: 'ensurePlaying' });
}

async function playCatching(client, { mode, durationMs, touchState, shotName = null, minCaught = 1 }) {
  const started = Date.now();
  let moved = false;
  let shotTaken = false;
  let d = await dbg(client);
  while (Date.now() - started < durationMs) {
    d = await dbg(client);
    if (d.state !== 'playing') break;
    const target = pickCatchTarget(d);
    if (target !== null) {
      if (mode === 'touch') {
        if (!touchState.down) {
          await touchStart(client, target, 470);
          touchState.down = true;
        } else {
          await touchMove(client, target, 470);
        }
      } else {
        await mouseMove(client, target, 470);
      }
      moved = true;
    } else if (mode === 'touch' && !touchState.down) {
      await touchStart(client, d.catX, 470);
      touchState.down = true;
    }
    if (shotName && !shotTaken && moved && d.caughtTotal >= 1 && d.particles > 0) {
      await shot(client, shotName);
      shotTaken = true;
    }
    if (d.caughtTotal >= minCaught && (!shotName || shotTaken)) break;
    await sleep(45);
  }
  return { d, shotTaken, moved };
}

async function dodgeUntilOver(client, { mode, maxMs = 22000 }) {
  const started = Date.now();
  let d = await dbg(client);
  const geo = d.geometry;
  const mid = (geo.minCatX + geo.maxCatX) / 2;
  let down = false;
  let pos = mid;
  if (mode === 'touch') {
    await touchStart(client, mid, 470);
    down = true;
  } else {
    await mouseMove(client, mid, 470);
  }
  while (Date.now() - started < maxMs) {
    d = await dbg(client);
    if (d.state === 'over' && d.activeOverlay === 'over') break;
    if (d.state === 'playing') {
      const threats = d.items.filter((it) => (it.type === 'star' || it.type === 'cloud') && it.y > geo.catchY - 540);
      const cands = [geo.minCatX, geo.maxCatX, mid, (geo.minCatX + mid) / 2, (geo.maxCatX + mid) / 2];
      for (const t of threats) {
        cands.push(clampNum(t.x - 112, geo.minCatX, geo.maxCatX), clampNum(t.x + 112, geo.minCatX, geo.maxCatX));
      }
      let bestX = mid;
      let bestScore = -Infinity;
      for (const cx of cands) {
        let score = 9999;
        for (const t of threats) {
          const dx = Math.abs(t.x - cx);
          score = Math.min(score, t.type === 'cloud' ? dx * 1.25 : dx);
        }
        if (score > bestScore) {
          bestScore = score;
          bestX = cx;
        }
      }
      if (Math.abs(bestX - pos) > 4) {
        if (mode === 'touch') await touchMove(client, bestX, 470);
        else await mouseMove(client, bestX, 470);
        pos = bestX;
      }
    }
    await sleep(55);
  }
  if (down) await touchEnd(client);
  return d;
}

function sampleFps(client, frames = 300) {
  const expr = `new Promise((resolve) => {
    const times = [];
    let last = performance.now();
    const start = last;
    function tick(now) {
      const dt = now - last;
      last = now;
      if (dt > 0) times.push(dt);
      if (times.length >= ${frames} || now - start > 9000) {
        const sorted = [...times].sort((a, b) => a - b);
        const sum = times.reduce((a, b) => a + b, 0);
        const avgFps = times.length ? 1000 / (sum / times.length) : 0;
        const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] || 0;
        const worst = sorted[sorted.length - 1] || 0;
        const d = window.__catGame ? window.__catGame.debug() : null;
        resolve({
          frames: times.length,
          durationMs: Math.round(now - start),
          avgFps: Number(avgFps.toFixed(2)),
          p95FrameMs: Number(p95.toFixed(2)),
          worstFrameMs: Number(worst.toFixed(2)),
          particleScale: d ? d.particleScale : null,
        });
      } else {
        requestAnimationFrame(tick);
      }
    }
    requestAnimationFrame(tick);
  })`;
  return client.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }).then((res) => {
    if (res.exceptionDetails) throw new Error(`perf sample failed: ${res.exceptionDetails.text || 'exception'}`);
    return res.result.value;
  });
}

async function networkAndConsoleChecks(client, label, net) {
  const originPrefix = `${baseOrigin}/`;
  const requests = [...net.requests.values()];
  const external = requests.filter((r) => !(r.url === baseOrigin || r.url.startsWith(originPrefix) || r.url.startsWith('data:') || r.url.startsWith('blob:')));
  const mixed = baseOrigin.startsWith('https:') ? requests.filter((r) => r.url.startsWith('http://')) : [];
  const badResponses = net.responses.filter((r) => r.status >= 400 || r.status === 0);
  const hardFailures = net.failures.filter((f) => !f.canceled);
  const consoleAll = [...net.consoleErrors, ...net.exceptions];
  check(`${label}:network_same_origin`, external.length === 0, `requests=${requests.length} external=${external.map((e) => e.url).slice(0, 3).join(',')}`);
  check(`${label}:no_mixed_content`, mixed.length === 0, `mixed=${mixed.length}`);
  check(`${label}:no_http_errors`, badResponses.length === 0, badResponses.slice(0, 3).map((r) => `${r.status} ${r.url}`).join(' | '));
  check(`${label}:no_network_failures`, hardFailures.length === 0, hardFailures.slice(0, 3).map((f) => `${f.errorText} ${f.url}`).join(' | '));
  check(`${label}:zero_console_errors`, consoleAll.length === 0, consoleAll.slice(0, 3).join(' | ').slice(0, 300));
  const perfResources = await evaluate(client, `performance.getEntriesByType('resource').map((e) => e.name)`);
  const perfExternal = perfResources.filter((u) => !(u.startsWith(originPrefix) || u.startsWith('data:') || u.startsWith('blob:')));
  check(`${label}:performance_resources_same_origin`, perfExternal.length === 0, `resources=${perfResources.length} external=${perfExternal.length}`);
  const unique = [];
  const seen = new Set();
  for (const r of net.responses) {
    const key = `${r.method} ${r.url} ${r.status} ${r.type}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push({ url: r.url, method: r.method, status: r.status, type: r.type, mimeType: r.mimeType });
  }
  return { requestCount: requests.length, uniqueResponses: unique, external: external.map((e) => e.url), failures: net.failures, consoleErrors: consoleAll, warnings: net.consoleWarnings.slice(0, 5) };
}

async function runMobileSuite() {
  const { client, close, chrome } = await launchChrome();
  chromePath = chrome;
  try {
    await preparePage(client);
    await setViewport(client, { width: 390, height: 844, mobile: true, dpr: 1 });
    const net = attachTracking(client);
    await waitReady(client, `${base}/?debug=1&seed=20261229&lang=zh-TW`);
    const d0 = await dbg(client);
    check('mobile:initial_ready', d0.state === 'ready' && d0.activeOverlay === 'start' && d0.overlayVisible === true);
    check('mobile:audio_not_initialized_before_gesture', d0.audioContexts === 0 && d0.audioUnlocked === false, `contexts=${d0.audioContexts} unlocked=${d0.audioUnlocked}`);
    check('mobile:viewport_390x844', d0.viewport.width === 390 && d0.viewport.height === 844, JSON.stringify(d0.viewport));
    check('mobile:lang_zh_hant', await evaluate(client, `document.documentElement.lang === 'zh-Hant' && document.title.includes('橘貓接星星')`));
    check('mobile:hud_hidden_on_start', await evaluate(client, `document.getElementById('hud').classList.contains('is-hidden') && document.getElementById('hud').inert === true`));

    const layoutStart = await auditLayout(client);
    checkLayout('mobile-start', layoutStart);
    check('mobile:start_title_visible', layoutStart.h1 === '橘貓接星星' && layoutStart.card !== null, `h1=${layoutStart.h1}`);
    await focusTrapCheck(client, '#startScreen', 'startBtn', 'mobile-start:focus_trap');
    await shot(client, 'mobile-390x844-start.png');

    const startRect = await rectOf(client, '#startBtn');
    await tapTouch(client, startRect.cx, startRect.cy);
    await waitFor(client, `window.__catGame.debug().state === 'playing' && window.__catGame.debug().activeOverlay === null`, { timeout: 5000, label: 'mobile start touch' });
    await sleep(140);
    const d1 = await dbg(client);
    check('mobile:start_by_real_touch', d1.state === 'playing' && d1.activeOverlay === null);
    check('mobile:audio_unlocked_once', d1.audioContexts === 1 && d1.audioUnlocked === true, `contexts=${d1.audioContexts} unlocked=${d1.audioUnlocked}`);
    check('mobile:hud_visible_after_start', await evaluate(client, `document.getElementById('hud').classList.contains('is-hidden') === false && document.getElementById('hud').inert === false && document.getElementById('startScreen').hidden === true`));
    check('mobile:hint_visible_at_start', await evaluate(client, `document.getElementById('playHint').classList.contains('is-hidden') === false`));

    const touchState = { down: false };
    const playRes = await playCatching(client, { mode: 'touch', durationMs: 7000, touchState, shotName: 'mobile-390x844-play.png', minCaught: 2 });
    if (touchState.down) {
      await touchEnd(client);
      touchState.down = false;
    }
    await sleep(80);
    const dPlay = await dbg(client);
    check('mobile:touch_catch_and_score', dPlay.caughtTotal >= 1 && dPlay.score > 0, `caught=${dPlay.caughtTotal} score=${dPlay.score} combo=${dPlay.combo} mode=${playRes.moved ? 'drag' : 'none'}`);
    check('mobile:hud_score_matches_state', await evaluate(client, `document.getElementById('score').textContent === String(window.__catGame.debug().score) && document.getElementById('best').textContent === String(window.__catGame.debug().best)`));
    check('mobile:hint_hidden_after_drag', await evaluate(client, `document.getElementById('playHint').classList.contains('is-hidden') === true`));
    if (!playRes.shotTaken) await shot(client, 'mobile-390x844-play.png');

    // 暫停（真實觸控點擊）
    await tapSelector(client, '#pauseBtn');
    await waitFor(client, `window.__catGame.debug().state === 'paused' && window.__catGame.debug().activeOverlay === 'pause'`, { timeout: 4000, label: 'mobile pause' });
    await sleep(420);
    const dPaused = await dbg(client);
    check('mobile:pause_overlay_shown', dPaused.state === 'paused' && dPaused.overlayVisible === true && dPaused.activeOverlay === 'pause', `lives=${dPaused.lives} score=${dPaused.score}`);
    check('mobile:pause_hud_inert', await evaluate(client, `document.getElementById('hud').inert === true && document.getElementById('pauseScreen').hidden === false && document.getElementById('pauseScreen').contains(document.activeElement)`));
    const layoutPause = await auditLayout(client);
    checkLayout('mobile-pause', layoutPause);
    await focusTrapCheck(client, '#pauseScreen', 'resumeBtn', 'mobile-pause:focus_trap');
    await shot(client, 'mobile-390x844-pause.png');
    const frozenA = await dbg(client);
    await sleep(620);
    const frozenB = await dbg(client);
    check('mobile:pause_freezes_elapsed_and_cat', Math.abs(frozenB.elapsed - frozenA.elapsed) < 1e-9 && Math.abs(frozenB.catX - frozenA.catX) < 1e-9, `elapsed ${frozenA.elapsed.toFixed(4)}→${frozenB.elapsed.toFixed(4)}`);
    check('mobile:lifecycle_single_raf_listeners_audio', frozenB.rafGeneration === 1 && frozenB.listenersRegistered === 1 && frozenB.audioContexts <= 1, `raf=${frozenB.rafGeneration} listeners=${frozenB.listenersRegistered} audio=${frozenB.audioContexts}`);
    const pausedScore = frozenB.score;
    await tapSelector(client, '#resumeBtn');
    await waitFor(client, `window.__catGame.debug().state === 'playing' && window.__catGame.debug().activeOverlay === null`, { timeout: 4000, label: 'mobile resume' });
    await sleep(320);
    const dResumed = await dbg(client);
    check('mobile:resume_continues', dResumed.state === 'playing' && dResumed.elapsed > frozenB.elapsed && dResumed.score === pausedScore, `elapsed=${dResumed.elapsed.toFixed(3)}`);

    // 故意避開星星直到生命歸零（真實觸控拖曳）
    const dOverRaw = await dodgeUntilOver(client, { mode: 'touch', maxMs: 22000 });
    let dOver = dOverRaw;
    if (!(dOver.state === 'over' && dOver.activeOverlay === 'over')) {
      await waitFor(client, `window.__catGame.debug().state === 'over' && window.__catGame.debug().activeOverlay === 'over'`, { timeout: 4000, label: 'mobile over' }).catch(() => {});
      dOver = await dbg(client);
    }
    check('mobile:gameover_reached', dOver.state === 'over' && dOver.activeOverlay === 'over' && dOver.lives === 0, `state=${dOver.state} lives=${dOver.lives} elapsed=${dOver.elapsed.toFixed(2)}`);
    await sleep(420);
    check('mobile:gameover_focus_replay', await evaluate(client, `document.activeElement && document.activeElement.id === 'replayBtn' && document.getElementById('overScreen').contains(document.activeElement)`));
    const layoutOver = await auditLayout(client);
    checkLayout('mobile-gameover', layoutOver);
    const uiOver = await evaluate(client, `(() => {
      const d = window.__catGame.debug();
      return {
        finalScore: document.getElementById('finalScore').textContent,
        finalCaught: document.getElementById('finalCaught').textContent,
        finalCombo: document.getElementById('finalCombo').textContent,
        finalLevel: document.getElementById('finalLevel').textContent,
        finalBest: document.getElementById('finalBest').textContent,
        recordHidden: document.getElementById('newRecordBadge').hidden,
        live: document.getElementById('liveRegion').textContent,
        bestStored: localStorage.getItem('orangeCatStars.best.v1'),
        hudInert: document.getElementById('hud').inert,
        overTitle: document.getElementById('overTitle').textContent,
      };
    })()`);
    check('mobile:result_stats_match', uiOver.finalScore === String(dOver.score) && uiOver.finalCaught === String(dOver.caughtTotal) && uiOver.finalCombo === String(dOver.maxCombo) && uiOver.finalLevel === String(dOver.level) && uiOver.finalBest === String(dOver.best) && uiOver.hudInert === true, `score=${dOver.score} caught=${dOver.caughtTotal} combo=${dOver.maxCombo} level=${dOver.level}`);
    check('mobile:new_record_and_storage', Number(uiOver.bestStored) === dOver.best && (dOver.score <= 0 || uiOver.recordHidden === false), `score=${dOver.score} best=${dOver.best} stored=${uiOver.bestStored} badgeHidden=${uiOver.recordHidden}`);
    await waitFor(client, `document.getElementById('liveRegion').textContent.includes('遊戲結束')`, { timeout: 2000, label: 'live region gameover' }).catch(() => {});
    check('mobile:live_region_announces_gameover', await evaluate(client, `document.getElementById('liveRegion').textContent.includes('遊戲結束') && document.getElementById('liveRegion').textContent.length > 0`), uiOver.live);
    await focusTrapCheck(client, '#overScreen', 'replayBtn', 'mobile-gameover:focus_trap');
    await shot(client, 'mobile-390x844-gameover.png');

    // 再玩一次（真實觸控）
    await tapSelector(client, '#replayBtn');
    await waitFor(client, `window.__catGame.debug().state === 'playing' && window.__catGame.debug().activeOverlay === null`, { timeout: 4000, label: 'mobile replay' });
    await sleep(180);
    const dReplay = await dbg(client);
    check('mobile:replay_resets_state', dReplay.state === 'playing' && dReplay.score === 0 && dReplay.lives === 3 && dReplay.caughtTotal === 0 && dReplay.elapsed >= 0 && dReplay.elapsed < 1.2, `elapsed=${dReplay.elapsed.toFixed(3)}`);
    check('mobile:replay_lifecycle_reset', dReplay.rafGeneration === 1 && dReplay.listenersRegistered === 1 && dReplay.audioContexts <= 1 && dReplay.particles === 0, `raf=${dReplay.rafGeneration} listeners=${dReplay.listenersRegistered} audio=${dReplay.audioContexts} particles=${dReplay.particles}`);

    // 暫停 → 回到主畫面
    await tapSelector(client, '#pauseBtn');
    await waitFor(client, `window.__catGame.debug().state === 'paused' && window.__catGame.debug().activeOverlay === 'pause'`, { timeout: 4000, label: 'mobile second pause' });
    await sleep(380);
    await tapSelector(client, '#homeBtn');
    await waitFor(client, `window.__catGame.debug().state === 'ready' && window.__catGame.debug().activeOverlay === 'start'`, { timeout: 4000, label: 'mobile home' });
    await sleep(380);
    const dHome = await dbg(client);
    check('mobile:home_returns_to_start', dHome.state === 'ready' && dHome.activeOverlay === 'start' && dHome.score === 0 && dHome.lives === 3 && dHome.overlayVisible === true);
    check('mobile:start_best_updated', await evaluate(client, `document.getElementById('startBest').textContent === String(window.__catGame.debug().best)`));
    const bestBeforeReload = dHome.best;
    const layoutHome = await auditLayout(client);
    checkLayout('mobile-home-again', layoutHome);

    // 重新載入後最高分仍在（localStorage 持久化）
    await waitReady(client, `${base}/?debug=1&seed=20261229`);
    const dReload = await dbg(client);
    check('mobile:best_persists_after_reload', dReload.best === bestBeforeReload && await evaluate(client, `document.getElementById('startBest').textContent === String(${bestBeforeReload})`), `best=${bestBeforeReload}`);
    check('mobile:audio_resets_on_new_page', dReload.audioContexts === 0 && dReload.audioUnlocked === false);

    // 效能取樣（DPR 2、390×844，遊玩中連續 5 秒）
    await setViewport(client, { width: 390, height: 844, mobile: true, dpr: 2 });
    await waitReady(client, `${base}/?debug=1&seed=20261229`);
    let perfMobile = null;
    for (let attempt = 1; attempt <= 2; attempt++) {
      await ensurePlaying(client, 'touch');
      await sleep(220);
      const perfPromise = sampleFps(client, 300);
      const perfTouch = { down: false };
      await playCatching(client, { mode: 'touch', durationMs: 5300, touchState: perfTouch, shotName: null, minCaught: 2 });
      if (perfTouch.down) await touchEnd(client);
      let sample;
      try {
        sample = await perfPromise;
      } catch (e) {
        sample = { frames: 0, durationMs: 0, avgFps: 0, p95FrameMs: 999, worstFrameMs: 999, particleScale: null, error: String(e.message || e) };
      }
      sample.attempt = attempt;
      sample.viewport = '390x844';
      sample.dpr = 2;
      sample.softGate = { minAvgFps: 45, maxWorstFrameMs: 250 };
      perfMobile = sample;
      if (sample.avgFps >= 45 && sample.worstFrameMs <= 250) break;
    }
    check('mobile:performance_soft_gate', Boolean(perfMobile) && perfMobile.avgFps >= 45 && perfMobile.worstFrameMs <= 250, `avgFps=${perfMobile?.avgFps} p95=${perfMobile?.p95FrameMs}ms worst=${perfMobile?.worstFrameMs}ms frames=${perfMobile?.frames} attempts=${perfMobile?.attempt}`);
    performance.mobile = perfMobile;

    const mobileNet = await networkAndConsoleChecks(client, 'mobile', net);
    networkReports.mobile = mobileNet;
    return { net, mobileNet };
  } finally {
    await close();
  }
}

async function runDesktopSuite() {
  const { client, close, chrome } = await launchChrome();
  chromePath = chrome || chromePath;
  try {
    await preparePage(client);
    await setViewport(client, { width: 1440, height: 900, mobile: false, dpr: 1 });
    const net = attachTracking(client);
    await waitReady(client, `${base}/?debug=1&seed=20261229&lang=zh-TW`);
    const d0 = await dbg(client);
    check('desktop:initial_ready', d0.state === 'ready' && d0.activeOverlay === 'start' && d0.overlayVisible === true);
    check('desktop:viewport_1440x900', d0.viewport.width === 1440 && d0.viewport.height === 900, JSON.stringify(d0.viewport));
    check('desktop:audio_not_initialized_before_gesture', d0.audioContexts === 0);
    const layoutStart = await auditLayout(client);
    checkLayout('desktop-start', layoutStart);
    check('desktop:start_title_visible', layoutStart.h1 === '橘貓接星星' && layoutStart.card !== null, `card=${layoutStart.card ? Math.round(layoutStart.card.w) + 'x' + Math.round(layoutStart.card.h) : 'none'}`);
    await focusTrapCheck(client, '#startScreen', 'startBtn', 'desktop-start:focus_trap');
    await shot(client, 'desktop-1440x900-start.png');

    await clickSelector(client, '#startBtn');
    await waitFor(client, `window.__catGame.debug().state === 'playing' && window.__catGame.debug().activeOverlay === null`, { timeout: 5000, label: 'desktop start click' });
    await sleep(140);
    const d1 = await dbg(client);
    check('desktop:start_by_real_mouse', d1.state === 'playing' && d1.audioUnlocked === true && d1.audioContexts === 1, `contexts=${d1.audioContexts} unlocked=${d1.audioUnlocked}`);

    // 效能取樣（DPR 1、1440×900）＋實際遊玩
    let perfDesktop = null;
    let shotPlay = false;
    for (let attempt = 1; attempt <= 2; attempt++) {
      await ensurePlaying(client, 'mouse');
      await sleep(180);
      const perfPromise = sampleFps(client, 300);
      const started = Date.now();
      let d = await dbg(client);
      let dodgeMouse = null;
      // 正常接星約 4.6 秒，再避開至取樣結束（不強求 game over）
      while (Date.now() - started < 5300) {
        d = await dbg(client);
        if (d.state !== 'playing') break;
        const target = pickCatchTarget(d);
        if (target !== null) {
          await mouseMove(client, target, 470);
          if (!shotPlay && attempt === 1 && d.caughtTotal >= 1 && d.particles > 0) {
            await shot(client, 'desktop-1440x900-play.png');
            shotPlay = true;
          }
        }
        await sleep(48);
      }
      let sample;
      try {
        sample = await perfPromise;
      } catch (e) {
        sample = { frames: 0, durationMs: 0, avgFps: 0, p95FrameMs: 999, worstFrameMs: 999, particleScale: null, error: String(e.message || e) };
      }
      if (attempt === 1) {
        const dAfter = await dbg(client);
        check('desktop:play_catch_and_score', dAfter.caughtTotal >= 1 && dAfter.score > 0, `caught=${dAfter.caughtTotal} score=${dAfter.score} combo=${dAfter.combo}`);
        check('desktop:hud_score_matches_state', await evaluate(client, `document.getElementById('score').textContent === String(window.__catGame.debug().score)`));
        check('desktop:hint_hidden_after_mouse', await evaluate(client, `document.getElementById('playHint').classList.contains('is-hidden') === true`));
        if (!shotPlay) await shot(client, 'desktop-1440x900-play.png');
      }
      sample.attempt = attempt;
      sample.viewport = '1440x900';
      sample.dpr = 1;
      sample.softGate = { minAvgFps: 45, maxWorstFrameMs: 250 };
      perfDesktop = sample;
      if (sample.avgFps >= 45 && sample.worstFrameMs <= 250) break;
    }
    check('desktop:performance_soft_gate', Boolean(perfDesktop) && perfDesktop.avgFps >= 45 && perfDesktop.worstFrameMs <= 250, `avgFps=${perfDesktop?.avgFps} p95=${perfDesktop?.p95FrameMs}ms worst=${perfDesktop?.worstFrameMs}ms frames=${perfDesktop?.frames} attempts=${perfDesktop?.attempt}`);
    performance.desktop = perfDesktop;

    // 暫停（滑鼠點擊）＋凍結＋版面＋焦點陷阱＋截圖
    await ensurePlaying(client, 'mouse');
    await sleep(240);
    await clickSelector(client, '#pauseBtn');
    await waitFor(client, `window.__catGame.debug().state === 'paused' && window.__catGame.debug().activeOverlay === 'pause'`, { timeout: 4000, label: 'desktop pause' });
    await sleep(420);
    const layoutPause = await auditLayout(client);
    checkLayout('desktop-pause', layoutPause);
    await focusTrapCheck(client, '#pauseScreen', 'resumeBtn', 'desktop-pause:focus_trap');
    await shot(client, 'desktop-1440x900-pause.png');
    const fA = await dbg(client);
    await sleep(520);
    const fB = await dbg(client);
    check('desktop:pause_freezes_elapsed', Math.abs(fB.elapsed - fA.elapsed) < 1e-9, `elapsed ${fA.elapsed.toFixed(4)}→${fB.elapsed.toFixed(4)}`);
    check('desktop:pause_hud_inert', await evaluate(client, `document.getElementById('hud').inert === true && document.getElementById('pauseScreen').hidden === false && document.getElementById('pauseScreen').contains(document.activeElement)`));

    // 以 Escape 繼續
    await pressKey(client, 'Escape', { code: 'Escape' });
    await waitFor(client, `window.__catGame.debug().state === 'playing' && window.__catGame.debug().activeOverlay === null`, { timeout: 4000, label: 'desktop resume escape' });
    await sleep(240);

    // 鍵盤 ← → 控制
    const kb0 = await dbg(client);
    await keyDown(client, 'ArrowLeft', { code: 'ArrowLeft' });
    await sleep(300);
    await keyUp(client, 'ArrowLeft', { code: 'ArrowLeft' });
    await sleep(280);
    const kbLeft = await dbg(client);
    await keyDown(client, 'ArrowRight', { code: 'ArrowRight' });
    await sleep(520);
    await keyUp(client, 'ArrowRight', { code: 'ArrowRight' });
    await sleep(280);
    const kbRight = await dbg(client);
    check('desktop:keyboard_arrows_move_cat', kbLeft.targetX < kb0.targetX - 5 && kbLeft.catX < kb0.catX + 1 && kbRight.targetX > kbLeft.targetX + 20 && kbRight.catX > kbLeft.catX + 5, `targetX ${kb0.targetX.toFixed(0)}→${kbLeft.targetX.toFixed(0)}→${kbRight.targetX.toFixed(0)}`);

    // 以 P 暫停 → 滑鼠點「回到主畫面」
    await pressKey(client, 'p', { code: 'KeyP' });
    await waitFor(client, `window.__catGame.debug().state === 'paused' && window.__catGame.debug().activeOverlay === 'pause'`, { timeout: 4000, label: 'desktop pause via P' });
    await sleep(380);
    await clickSelector(client, '#homeBtn');
    await waitFor(client, `window.__catGame.debug().state === 'ready' && window.__catGame.debug().activeOverlay === 'start'`, { timeout: 4000, label: 'desktop home' });
    await sleep(380);
    const dHome = await dbg(client);
    check('desktop:home_returns_to_start', dHome.state === 'ready' && dHome.activeOverlay === 'start' && dHome.overlayVisible === true);
    check('desktop:start_best_updated', await evaluate(client, `document.getElementById('startBest').textContent === String(window.__catGame.debug().best)`));
    const layoutHome = await auditLayout(client);
    checkLayout('desktop-home-again', layoutHome);

    // 正式版（無 debug 參數）沒有除錯介面，仍可正常開始與暫停
    await navigate(client, `${base}/`);
    await waitFor(client, `document.readyState === 'complete' && document.getElementById('startBtn') && document.getElementById('startScreen').hidden === false`, { timeout: 10000, label: 'production page ready' });
    await sleep(420);
    check('desktop:production_has_no_debug_hook', await evaluate(client, `typeof window.__catGame === 'undefined'`));
    await clickSelector(client, '#startBtn');
    await waitFor(client, `document.getElementById('startScreen').hidden === true && document.getElementById('hud').classList.contains('is-hidden') === false && document.getElementById('app').dataset.state === 'playing'`, { timeout: 4000, label: 'production start' });
    await sleep(250);
    check('desktop:production_playable_without_debug', await evaluate(client, `document.getElementById('app').dataset.state === 'playing' && document.getElementById('hud').inert === false`));
    await clickSelector(client, '#pauseBtn');
    await waitFor(client, `document.getElementById('pauseScreen').hidden === false && document.getElementById('app').dataset.state === 'paused'`, { timeout: 4000, label: 'production pause' });
    await sleep(400);
    check('desktop:production_pause_overlay', await evaluate(client, `document.getElementById('pauseScreen').hidden === false && document.activeElement && document.activeElement.id === 'resumeBtn'`));
    await pressKey(client, 'Escape', { code: 'Escape' });
    await waitFor(client, `document.getElementById('pauseScreen').hidden === true && document.getElementById('app').dataset.state === 'playing'`, { timeout: 4000, label: 'production resume' });

    const desktopNet = await networkAndConsoleChecks(client, 'desktop', net);
    networkReports.desktop = desktopNet;
    return { net, desktopNet };
  } finally {
    await close();
  }
}

async function main() {
  console.log(`E2E base: ${base}`);
  try {
    const res = await fetch(`${base}/`, { method: 'GET' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch (e) {
    console.error(`[BLOCKED] 靜態伺服器無法連線：${base}（${e.message || e}）。請先啟動 dist/ 伺服器（npm run serve 或 CI 的 http.server）。`);
    process.exit(1);
  }
  try {
    await runMobileSuite();
    await runDesktopSuite();
  } catch (e) {
    check('e2e:unexpected_exception', false, String(e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e));
  }

  // 建置大小（T32）
  const buildInfoPath = join(evidenceDir, 'build-info.json');
  const buildInfo = existsSync(buildInfoPath) ? JSON.parse(readFileSync(buildInfoPath, 'utf8')) : null;
  check('sizes:index_le_40kb', Boolean(buildInfo) && buildInfo.indexBytes <= 40000, buildInfo ? `index=${buildInfo.indexBytes}` : 'missing build-info.json');
  check('sizes:dist_total_le_250kb', Boolean(buildInfo) && buildInfo.totalBytes <= 250000, buildInfo ? `total=${buildInfo.totalBytes}` : 'missing build-info.json');

  const report = {
    generatedAt: new Date().toISOString(),
    baseUrl: base,
    chrome: chromePath,
    node: process.version,
    total: results.length,
    passed: results.filter((r) => r.pass).length,
    failed: failures,
    results,
    screenshots,
    performance,
    sizes: buildInfo ? { indexBytes: buildInfo.indexBytes, totalBytes: buildInfo.totalBytes } : null,
    networkSummary: Object.fromEntries(Object.entries(networkReports).map(([k, v]) => [k, { requestCount: v.requestCount, uniqueCount: v.uniqueResponses.length, external: v.external, failures: v.failures.length, consoleErrors: v.consoleErrors.length }])),
  };
  writeFileSync(join(evidenceDir, 'e2e-report.json'), JSON.stringify(report, null, 2));
  writeFileSync(join(evidenceDir, 'performance.json'), JSON.stringify({ generatedAt: report.generatedAt, chrome: chromePath, node: process.version, samples: performance }, null, 2));
  writeFileSync(join(evidenceDir, 'dast-network.json'), JSON.stringify({
    generatedAt: report.generatedAt,
    baseUrl: base,
    note: 'CDP Network 攔截；皆為同源靜態資源，零外部網域、零混合內容、零 console error、零 HTTP≥400。',
    suites: Object.fromEntries(Object.entries(networkReports).map(([k, v]) => [k, v])),
  }, null, 2));
  console.log('---');
  console.log(`E2E: ${report.passed}/${report.total} checks passed; screenshots=${screenshots.length}`);
  if (failures.length) {
    console.error(`[BLOCKED] E2E failed: ${failures.length} check(s): ${failures.join(', ')}`);
    process.exit(1);
  }
  console.log('[PASS] E2E passed');
}

await main();
