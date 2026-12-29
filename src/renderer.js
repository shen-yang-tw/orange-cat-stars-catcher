// 橘貓接星星 — Canvas 2D 繪圖與視覺特效（原創程序化繪本風；無外部圖片）
import { clamp, CONFIG } from './engine.js';

const TAU = Math.PI * 2;
const OUTLINE = '#6A3413';
const FONT_STACK = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", "Heiti TC", system-ui, sans-serif';

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function starPath(ctx, outer, inner, points = 5, rotation = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = rotation + (i * Math.PI) / points;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function softStar(ctx, outer, inner, points = 5, rotation = -Math.PI / 2) {
  // 圓潤版的星星：在尖角間用二次曲線連接，視覺更柔和。
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = rotation + (i * Math.PI) / points;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      const prevR = i % 2 === 0 ? inner : outer;
      const prevAngle = rotation + ((i - 1) * Math.PI) / points;
      const px = Math.cos(prevAngle) * prevR;
      const py = Math.sin(prevAngle) * prevR;
      const midA = (prevAngle + angle) / 2;
      const mr = (prevR + radius) / 2;
      ctx.quadraticCurveTo(Math.cos(midA) * mr, Math.sin(midA) * mr, x, y);
    }
  }
  ctx.closePath();
}

function heartPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(0, 0.95);
  ctx.bezierCurveTo(-1.35, 0.05, -1.15, -0.95, -0.45, -0.95);
  ctx.bezierCurveTo(-0.12, -0.95, 0, -0.68, 0, -0.52);
  ctx.bezierCurveTo(0, -0.68, 0.12, -0.95, 0.45, -0.95);
  ctx.bezierCurveTo(1.15, -0.95, 1.35, 0.05, 0, 0.95);
  ctx.closePath();
}

function lcg(seed) {
  let a = seed >>> 0;
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

export function createRenderer(canvas, { reducedMotion = false } = {}) {
  let ctx = canvas.getContext('2d', { alpha: false });
  const bgCanvas = document.createElement('canvas');
  const bgCtx = bgCanvas.getContext('2d', { alpha: false });
  let bgKey = '';
  let W = 390;
  let H = 844;
  let pixelRatio = 1;
  let time = 0;
  let ambientStars = [];
  let meadowTufts = [];
  let particles = [];
  let floaters = [];
  let rings = [];
  let shootingStars = [];
  let nextShootingAt = 2.5;
  let particlesScale = 1;

  // 視覺特效碼表（非遊戲邏輯）
  const fx = {
    shake: 0,
    hurtFlash: 0,
    rainbowFlash: 0,
    catHappy: 0,
    catHurt: 0,
  };

  const MOTION = reducedMotion ? 0.35 : 1;

  function rebuildAmbient() {
    const rand = lcg(20261229);
    ambientStars = Array.from({ length: 96 }, () => ({
      x: rand(),
      y: rand() * 0.78,
      r: 0.65 + rand() * 1.55,
      phase: rand() * TAU,
      speed: 0.6 + rand() * 1.6,
      base: 0.32 + rand() * 0.55,
      kind: rand() < 0.16 ? 'spark' : 'dot',
      tint: rand() < 0.2 ? '#FFE2B0' : rand() < 0.5 ? '#DCE6FF' : '#FFF8E6',
    }));
    const rand2 = lcg(77031);
    meadowTufts = Array.from({ length: 34 }, () => ({
      x: rand2(),
      y: rand2(),
      h: 5 + rand2() * 10,
      lean: (rand2() - 0.5) * 8,
      flower: rand2() < 0.24,
      flowerColor: rand2() < 0.5 ? '#FFD166' : '#FF9DB5',
    }));
  }
  rebuildAmbient();

  function resize(width, height, dpr = 1) {
    W = Math.max(1, width);
    H = Math.max(1, height);
    pixelRatio = clamp(Number(dpr) || 1, 1, 2);
    canvas.width = Math.round(W * pixelRatio);
    canvas.height = Math.round(H * pixelRatio);
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    bgKey = '';
  }

  function resetEffects() {
    particles = [];
    floaters = [];
    rings = [];
    shootingStars = [];
    nextShootingAt = time + 2.5;
    fx.shake = 0;
    fx.hurtFlash = 0;
    fx.rainbowFlash = 0;
    fx.catHappy = 0;
    fx.catHurt = 0;
  }

  function burst(x, y, colors, count, power = 1) {
    const total = Math.max(2, Math.round(count * particlesScale));
    for (let i = 0; i < total; i++) {
      if (particles.length > 170) break;
      const a = Math.random() * TAU;
      const v = (70 + Math.random() * 190) * power;
      const life = 0.42 + Math.random() * 0.5;
      particles.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 35 * power,
        gravity: 190 + Math.random() * 80,
        life, maxLife: life,
        size: 2.2 + Math.random() * 3.6,
        color: colors[Math.floor(Math.random() * colors.length)],
        kind: Math.random() < 0.28 ? 'spark' : 'dot',
        rot: Math.random() * TAU,
        vr: (Math.random() - 0.5) * 8,
      });
    }
  }

  function addRing(x, y, color, startRadius = 10, endRadius = 62, life = 0.4, width = 4) {
    rings.push({ x, y, color, r: startRadius, endR: endRadius, life, maxLife: life, width });
  }

  function addFloater(text, x, y, color = '#FFE08A', size = 22) {
    floaters.push({
      text,
      x: clamp(x, 70, W - 70),
      y,
      vy: -44,
      life: 0.95,
      maxLife: 0.95,
      color,
      size,
    });
  }

  function processEvents(state, events) {
    const geo = state.geometry;
    const cx = state.catX;
    const cy = geo.catchY - 6 * geo.s;
    for (const ev of events) {
      if (ev.type === 'catch') {
        if (ev.itemType === 'star') {
          burst(ev.x, cy, ['#FFE082', '#FFC857', '#FFF3B0', '#FFB347'], 11, ev.points >= 20 ? 1.18 : 1);
          addRing(cx, cy, '#FFE08A', 12, 56 * geo.s, 0.36, 3.5);
          addFloater(`+${ev.points}`, cx, geo.catchY - 52 * geo.s, '#FFE08A', ev.points >= 20 ? 25 : 21);
          fx.catHappy = 0.3;
        } else if (ev.itemType === 'rainbow') {
          burst(ev.x, cy, ['#FF9DB5', '#FFD166', '#8CE99A', '#77C8FF', '#C4A7FF'], 24, 1.32);
          addRing(cx, cy, '#FFF1B8', 14, 86 * geo.s, 0.52, 5);
          addRing(cx, cy, '#FFB7D0', 8, 58 * geo.s, 0.44, 3);
          addFloater(`+${ev.points}`, cx, geo.catchY - 62 * geo.s, '#FFE9A8', 28);
          addFloater('彩虹星！', cx, geo.catchY - 96 * geo.s, '#FFF4CF', 17);
          fx.rainbowFlash = 1;
          fx.catHappy = 0.46;
        } else if (ev.itemType === 'heart') {
          burst(ev.x, cy, ['#FFB3C1', '#FF7D9A', '#FFE1E8', '#A8F0D6'], 15, 1.05);
          addRing(cx, cy, '#FFB3C1', 10, 62 * geo.s, 0.42, 3.5);
          addFloater('生命 +1', cx, geo.catchY - 58 * geo.s, '#FFC2D0', 21);
          fx.catHappy = 0.42;
        }
      } else if (ev.type === 'miss') {
        burst(ev.x, cy + 18 * geo.s, ['#69729B', '#8B94BE', '#FF9DB0'], 8, 0.72);
        addFloater('漏接了', clamp(ev.x, 70, W - 70), geo.catchY - 26 * geo.s, '#FFB3C0', 20);
        fx.hurtFlash = Math.max(fx.hurtFlash, 0.62);
        fx.shake = Math.max(fx.shake, 0.55);
        fx.catHurt = Math.max(fx.catHurt, 0.5);
      } else if (ev.type === 'cloudHit') {
        burst(ev.x, cy, ['#7C86B8', '#4B5584', '#B7C0EA', '#FFE08A'], 14, 1.05);
        addRing(cx, cy, '#8F9AD0', 12, 64 * geo.s, 0.38, 4);
        addFloater('撞到烏雲', clamp(ev.x, 70, W - 70), geo.catchY - 48 * geo.s, '#FFB3C0', 20);
        fx.hurtFlash = Math.max(fx.hurtFlash, 0.78);
        fx.shake = Math.max(fx.shake, 0.82);
        fx.catHurt = Math.max(fx.catHurt, 0.56);
      } else if (ev.type === 'levelUp') {
        burst(cx, geo.catchY - 80 * geo.s, ['#FFE08A', '#8CE99A', '#77D5FF', '#FFB7D0'], 18, 1.15);
        addRing(cx, cy, '#8CE99A', 16, 94 * geo.s, 0.55, 4);
        fx.catHappy = Math.max(fx.catHappy, 0.5);
      }
    }
  }

  function updateEffects(dt) {
    for (const p of particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.vx *= 1 - 1.2 * dt;
      p.rot += p.vr * dt;
    }
    particles = particles.filter((p) => p.life > 0 && p.y < H + 40);
    for (const f of floaters) {
      f.life -= dt;
      f.y += f.vy * dt;
      f.vy *= 1 - 1.8 * dt;
    }
    floaters = floaters.filter((f) => f.life > 0);
    for (const r of rings) {
      r.life -= dt;
      const k = 1 - Math.max(0, r.life) / r.maxLife;
      r.r = r.r + (r.endR - r.r) * Math.min(1, dt * 14 + k * 0.06);
    }
    rings = rings.filter((r) => r.life > 0);
    fx.shake = Math.max(0, fx.shake - dt * 2.6);
    fx.hurtFlash = Math.max(0, fx.hurtFlash - dt * 1.9);
    fx.rainbowFlash = Math.max(0, fx.rainbowFlash - dt * 2.4);
    fx.catHappy = Math.max(0, fx.catHappy - dt);
    fx.catHurt = Math.max(0, fx.catHurt - dt);
  }

  // ---------- 背景 ----------

  function drawSky(state) {
    const geo = state.geometry;
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#060A1D');
    sky.addColorStop(0.38, '#10183E');
    sky.addColorStop(0.68, '#252554');
    sky.addColorStop(1, '#4B3058');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // 柔和極光／星雲色塊
    const glow1 = ctx.createRadialGradient(geo.fieldX + geo.fieldW * 0.18, H * 0.28, 10, geo.fieldX + geo.fieldW * 0.18, H * 0.28, W * 0.55);
    glow1.addColorStop(0, 'rgba(84,116,255,0.16)');
    glow1.addColorStop(1, 'rgba(84,116,255,0)');
    ctx.fillStyle = glow1;
    ctx.fillRect(0, 0, W, H);

    const glow2 = ctx.createRadialGradient(geo.fieldX + geo.fieldW * 0.82, H * 0.36, 10, geo.fieldX + geo.fieldW * 0.82, H * 0.36, W * 0.6);
    glow2.addColorStop(0, 'rgba(255,126,176,0.12)');
    glow2.addColorStop(1, 'rgba(255,126,176,0)');
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, W, H);

    const horizon = ctx.createLinearGradient(0, H * 0.58, 0, H * 0.9);
    horizon.addColorStop(0, 'rgba(255,145,92,0)');
    horizon.addColorStop(0.62, 'rgba(255,145,92,0.14)');
    horizon.addColorStop(1, 'rgba(255,145,92,0)');
    ctx.fillStyle = horizon;
    ctx.fillRect(0, H * 0.55, W, H * 0.4);
  }

  function drawMoon(state) {
    const geo = state.geometry;
    const s = clamp(geo.s, 0.9, 1.12);
    const mx = geo.fieldX + geo.fieldW * 0.79;
    const my = Math.max(86, Math.min(H * 0.17, 148));
    const mr = 38 * s;
    const halo = ctx.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 5.2);
    halo.addColorStop(0, 'rgba(255,231,170,0.34)');
    halo.addColorStop(0.35, 'rgba(255,219,150,0.12)');
    halo.addColorStop(1, 'rgba(255,219,150,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(mx, my, mr * 5.2, 0, TAU);
    ctx.fill();

    const disc = ctx.createLinearGradient(mx - mr, my - mr, mx + mr, my + mr);
    disc.addColorStop(0, '#FFF9E4');
    disc.addColorStop(0.6, '#FFEAB2');
    disc.addColorStop(1, '#F8CC7C');
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, TAU);
    ctx.fill();

    ctx.save();
    ctx.globalAlpha = 0.34;
    ctx.fillStyle = '#D8A55F';
    const craters = [[-0.32, -0.22, 0.2], [0.25, -0.36, 0.11], [0.34, 0.22, 0.17], [-0.12, 0.36, 0.1], [-0.5, 0.18, 0.08]];
    for (const [cx, cy, cr] of craters) {
      ctx.beginPath();
      ctx.ellipse(mx + cx * mr, my + cy * mr, cr * mr, cr * mr * 0.86, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // 月光在月面左下緣的柔光
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mx, my, mr - 2, Math.PI * 0.72, Math.PI * 1.22);
    ctx.stroke();
    ctx.restore();
  }

  function drawAmbientStarsBaked() {
    for (const st of ambientStars) {
      const x = st.x * W;
      const y = st.y * H;
      ctx.globalAlpha = st.base * 0.78;
      ctx.fillStyle = st.tint;
      if (st.kind === 'spark') {
        const r = st.r * 2.5;
        ctx.beginPath();
        ctx.moveTo(x, y - r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.quadraticCurveTo(x, y, x, y + r);
        ctx.quadraticCurveTo(x, y, x - r, y);
        ctx.quadraticCurveTo(x, y, x, y - r);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(x, y, st.r, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawTwinkleStars() {
    for (let i = 0; i < ambientStars.length; i += 4) {
      const st = ambientStars[i];
      if (st.y > 0.6) continue;
      const x = st.x * W;
      const y = st.y * H;
      const tw = reducedMotion ? 0.75 : 0.55 + 0.45 * Math.sin(time * st.speed * MOTION + st.phase);
      ctx.globalAlpha = clamp(st.base * tw, 0, 1);
      ctx.fillStyle = st.tint;
      if (st.kind === 'spark') {
        const r = st.r * 3.1;
        ctx.beginPath();
        ctx.moveTo(x, y - r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.quadraticCurveTo(x, y, x, y + r);
        ctx.quadraticCurveTo(x, y, x - r, y);
        ctx.quadraticCurveTo(x, y, x, y - r);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(x, y, st.r * 1.15, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawShootingStars(dt) {
    if (reducedMotion) return;
    if (time >= nextShootingAt) {
      nextShootingAt = time + 3.2 + Math.random() * 3.8;
      const startX = W * (0.08 + Math.random() * 0.45);
      const startY = H * (0.07 + Math.random() * 0.15);
      const angle = 0.45 + Math.random() * 0.2;
      shootingStars.push({
        x: startX, y: startY,
        vx: Math.cos(angle) * 420, vy: Math.sin(angle) * 420,
        life: 0.85, maxLife: 0.85,
      });
    }
    for (const s of shootingStars) {
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const a = clamp(s.life / s.maxLife, 0, 1);
      const tailX = s.x - s.vx * 0.16;
      const tailY = s.y - s.vy * 0.16;
      const grad = ctx.createLinearGradient(s.x, s.y, tailX, tailY);
      grad.addColorStop(0, `rgba(255,248,220,${0.9 * a})`);
      grad.addColorStop(1, 'rgba(255,248,220,0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();
    }
    shootingStars = shootingStars.filter((s) => s.life > 0);
  }

  function drawCloudShape(x, y, scale, fill, stroke = null) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.arc(-28, 4, 17, 0, TAU);
    ctx.arc(-10, -7, 22, 0, TAU);
    ctx.arc(13, -3, 19, 0, TAU);
    ctx.arc(31, 6, 14, 0, TAU);
    ctx.rect(-28, 4, 59, 16);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawDistantClouds() {
    const drift = reducedMotion ? 0 : time * 4.5;
    ctx.save();
    drawCloudShape(((W * 0.16 + drift) % (W + 220)) - 110, H * 0.2, 1.2, 'rgba(197,210,255,0.10)');
    drawCloudShape(((W * 0.72 - drift * 0.6 + W + 220) % (W + 260)) - 130, H * 0.34, 1.5, 'rgba(205,190,255,0.085)');
    drawCloudShape(((W * 0.42 + drift * 0.35) % (W + 200)) - 100, H * 0.47, 1.05, 'rgba(255,210,220,0.07)');
    ctx.restore();
  }

  function drawHillPath(amp, baseY, color, phase = 0) {
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, baseY + Math.sin(phase) * amp);
    for (let x = 0; x <= W + 20; x += 24) {
      const y = baseY + Math.sin(x * 0.006 + phase) * amp + Math.sin(x * 0.017 + phase * 1.7) * amp * 0.35;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawVillage(state) {
    const geo = state.geometry;
    const s = geo.s;
    const baseY = geo.floorY - 28 * s;
    const fx0 = geo.fieldX;
    const fw = geo.fieldW;

    // 遠山
    drawHillPath(30 * s, H * 0.69, '#1B1E4A', 0.6);
    drawHillPath(24 * s, H * 0.76, '#14183C', 2.4);

    // 小鎮房屋（左右兩簇，中間留給橘貓）
    const houses = [
      { fx: 0.035, w: 0.085, h: 62, roof: '#3A2B5E', wall: '#232552', lit: 3, kind: 'gable', chimney: true },
      { fx: 0.135, w: 0.11, h: 82, roof: '#4A2E58', wall: '#2B2A5B', lit: 4, kind: 'gable', chimney: true },
      { fx: 0.255, w: 0.075, h: 54, roof: '#33295A', wall: '#22244F', lit: 2, kind: 'flat', chimney: false },
      { fx: 0.79, w: 0.085, h: 58, roof: '#3B2C5C', wall: '#242552', lit: 3, kind: 'flat', chimney: false },
      { fx: 0.885, w: 0.105, h: 86, roof: '#482D59', wall: '#2A295A', lit: 4, kind: 'gable', chimney: true },
      { fx: 0.985, w: 0.07, h: 52, roof: '#352A58', wall: '#22234D', lit: 2, kind: 'gable', chimney: false },
    ];
    for (const hdef of houses) {
      const w = hdef.w * fw;
      const h = hdef.h * s;
      const x = fx0 + hdef.fx * fw - w / 2;
      const y = baseY - h;
      // 牆
      ctx.fillStyle = hdef.wall;
      roundRect(ctx, x, y, w, h + 18, 3);
      ctx.fill();
      // 屋頂
      ctx.fillStyle = hdef.roof;
      ctx.beginPath();
      if (hdef.kind === 'gable') {
        ctx.moveTo(x - w * 0.12, y + 2);
        ctx.lineTo(x + w * 0.5, y - h * 0.42);
        ctx.lineTo(x + w * 1.12, y + 2);
      } else {
        ctx.moveTo(x - w * 0.08, y);
        ctx.lineTo(x + w * 1.08, y);
        ctx.lineTo(x + w * 0.95, y - h * 0.16);
        ctx.lineTo(x + w * 0.05, y - h * 0.16);
      }
      ctx.closePath();
      ctx.fill();
      // 煙囪
      if (hdef.chimney) {
        ctx.fillStyle = hdef.roof;
        ctx.fillRect(x + w * 0.68, y - h * 0.36, Math.max(5, w * 0.14), h * 0.26);
      }
      // 窗戶
      const cols = w > 42 ? 2 : 1;
      const rows = h > 66 ? 2 : 1;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const lit = (r * 2 + c + Math.round(hdef.fx * 100)) % 3 !== 0;
          const ww = Math.max(5, w * 0.17);
          const wh = Math.max(6, ww * 1.2);
          const wx = x + w * ((c + 0.5) / cols) - ww / 2;
          const wy = y + h * 0.3 + r * h * 0.34;
          ctx.save();
          if (lit) {
            ctx.shadowColor = 'rgba(255,203,112,0.85)';
            ctx.shadowBlur = 12;
            ctx.fillStyle = '#FFD27A';
          } else {
            ctx.fillStyle = '#2D376B';
          }
          roundRect(ctx, wx, wy, ww, wh, 1.5);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    // 小樹剪影
    const trees = [0.205, 0.32, 0.745, 0.865, 0.955];
    for (const tx of trees) {
      const x = fx0 + tx * fw;
      const th = (30 + (tx * 37 % 16)) * s;
      ctx.fillStyle = '#101434';
      ctx.beginPath();
      ctx.moveTo(x, baseY - th);
      ctx.lineTo(x + 11 * s, baseY - th * 0.45);
      ctx.lineTo(x + 6 * s, baseY - th * 0.45);
      ctx.lineTo(x + 15 * s, baseY + 4);
      ctx.lineTo(x - 15 * s, baseY + 4);
      ctx.lineTo(x - 6 * s, baseY - th * 0.45);
      ctx.lineTo(x - 11 * s, baseY - th * 0.45);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawForegroundStatic(state) {
    const geo = state.geometry;
    const s = geo.s;
    const top = geo.floorY - 32 * s;
    const grad = ctx.createLinearGradient(0, top, 0, H);
    grad.addColorStop(0, '#1D3156');
    grad.addColorStop(0.45, '#13213F');
    grad.addColorStop(1, '#0A1228');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, top + 8 * s);
    ctx.quadraticCurveTo(W * 0.22, top - 10 * s, W * 0.48, top + 2 * s);
    ctx.quadraticCurveTo(W * 0.74, top + 12 * s, W, top - 6 * s);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();

    // 草叢與小花（靜態，快取於背景層）
    for (const tf of meadowTufts) {
      const x = tf.x * W;
      const y = top + 12 * s + tf.y * (H - top - 12 * s);
      ctx.strokeStyle = 'rgba(92,136,143,0.55)';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + tf.lean * 0.4, y - tf.h * 0.55, x + tf.lean, y - tf.h);
      ctx.stroke();
      if (tf.flower) {
        ctx.fillStyle = tf.flowerColor;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.arc(x + tf.lean, y - tf.h - 1.5, 2.2, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawForegroundDynamic(state) {
    const geo = state.geometry;
    const s = geo.s;
    // 貓咪腳下的柔光
    const cx = geo.fieldX + geo.fieldW / 2;
    const pool = ctx.createRadialGradient(cx, geo.floorY, 10, cx, geo.floorY, 190 * s);
    pool.addColorStop(0, 'rgba(255,205,128,0.16)');
    pool.addColorStop(1, 'rgba(255,205,128,0)');
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.ellipse(cx, geo.floorY, 190 * s, 70 * s, 0, 0, TAU);
    ctx.fill();

    // 螢火蟲
    for (let i = 0; i < 7; i++) {
      const fx0 = geo.fieldX + geo.fieldW * ((i * 0.173 + 0.08) % 1);
      const fy = geo.floorY - (38 + ((i * 53) % 90)) * s + Math.sin(time * 0.9 * MOTION + i * 1.7) * 9 * s;
      const fxx = fx0 + Math.sin(time * 0.55 * MOTION + i * 2.3) * 14 * s;
      const a = 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(time * 2.1 * MOTION + i * 2.1));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.shadowColor = '#FFE08A';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#FFE9A8';
      ctx.beginPath();
      ctx.arc(fxx, fy, 2.1, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawFieldVignette(state) {
    const geo = state.geometry;
    if (geo.fieldX < 12) return;
    const left = ctx.createLinearGradient(0, 0, geo.fieldX + 40, 0);
    left.addColorStop(0, 'rgba(4,6,18,0.55)');
    left.addColorStop(1, 'rgba(4,6,18,0)');
    ctx.fillStyle = left;
    ctx.fillRect(0, 0, geo.fieldX + 40, H);
    const right = ctx.createLinearGradient(W, 0, W - geo.fieldX - 40, 0);
    right.addColorStop(0, 'rgba(4,6,18,0.55)');
    right.addColorStop(1, 'rgba(4,6,18,0)');
    ctx.fillStyle = right;
    ctx.fillRect(W - geo.fieldX - 40, 0, geo.fieldX + 40, H);
  }

  // ---------- 掉落物 ----------

  function drawStarItem(item) {
    const wobble = Math.sin(time * 2.4 + item.phase) * 1.6;
    const rot = Math.sin(time * 2.0 + item.phase) * 0.2;
    ctx.save();
    ctx.translate(item.x + wobble, item.y);
    // 拖尾小星塵
    for (let k = 1; k <= 3; k++) {
      ctx.globalAlpha = 0.26 - k * 0.06;
      ctx.fillStyle = '#FFE6A0';
      ctx.beginPath();
      ctx.arc(((k % 2 ? 1 : -1) * 5 * k) + Math.sin(time * 3 + k) * 2, -item.r - k * 13, 2.4 - k * 0.45, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.rotate(rot);
    ctx.scale(item.r, item.r);
    ctx.shadowColor = 'rgba(255,200,87,0.9)';
    ctx.shadowBlur = 18;
    const grad = ctx.createLinearGradient(-0.7, -0.9, 0.8, 0.9);
    grad.addColorStop(0, '#FFF8C8');
    grad.addColorStop(0.5, '#FFD25A');
    grad.addColorStop(1, '#F59E1B');
    softStar(ctx, 1.13, 0.53, 5);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#B56412';
    ctx.lineWidth = 0.085;
    ctx.stroke();
    // 內側亮星
    ctx.globalAlpha = 0.34;
    softStar(ctx, 0.55, 0.25, 5);
    ctx.fillStyle = '#FFFBE6';
    ctx.fill();
    ctx.globalAlpha = 1;
    // 小臉
    ctx.fillStyle = '#4C2B12';
    ctx.beginPath();
    ctx.ellipse(-0.2, -0.03, 0.07, 0.1, 0, 0, TAU);
    ctx.ellipse(0.2, -0.03, 0.07, 0.1, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#4C2B12';
    ctx.lineWidth = 0.055;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0.1, 0.14, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,120,120,0.5)';
    ctx.beginPath();
    ctx.ellipse(-0.42, 0.12, 0.1, 0.06, 0, 0, TAU);
    ctx.ellipse(0.42, 0.12, 0.1, 0.06, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  function drawRainbowItem(item) {
    const wobble = Math.sin(time * 2.2 + item.phase) * 1.8;
    const rot = time * 0.35 + item.phase;
    ctx.save();
    ctx.translate(item.x + wobble, item.y);
    for (let k = 1; k <= 4; k++) {
      const a = time * 1.6 + k * 1.5 + item.phase;
      ctx.globalAlpha = 0.55 - k * 0.07;
      ctx.fillStyle = ['#FFB7D0', '#FFE08A', '#A8F0D6', '#9BD4FF'][k - 1];
      ctx.beginPath();
      ctx.arc(Math.cos(a) * item.r * 1.35, Math.sin(a) * item.r * 1.35 - item.r * 0.2, 2.6, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.rotate(Math.sin(time * 1.4 + item.phase) * 0.16);
    ctx.scale(item.r, item.r);
    ctx.shadowColor = 'rgba(255,190,230,0.95)';
    ctx.shadowBlur = 24;
    const grad = ctx.createLinearGradient(-0.95, -0.95, 0.95, 0.95);
    grad.addColorStop(0, '#FF8FB1');
    grad.addColorStop(0.26, '#FFD166');
    grad.addColorStop(0.5, '#8CE99A');
    grad.addColorStop(0.74, '#6EC8FF');
    grad.addColorStop(1, '#B197FC');
    softStar(ctx, 1.15, 0.55, 5, rot);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,250,236,0.92)';
    ctx.lineWidth = 0.09;
    ctx.stroke();
    ctx.globalAlpha = 0.5;
    softStar(ctx, 0.58, 0.27, 5, rot);
    ctx.fillStyle = '#FFFDF4';
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#3E2145';
    ctx.beginPath();
    ctx.ellipse(-0.2, -0.02, 0.075, 0.105, 0, 0, TAU);
    ctx.ellipse(0.2, -0.02, 0.075, 0.105, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#3E2145';
    ctx.lineWidth = 0.06;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0.1, 0.15, 0.12 * Math.PI, 0.88 * Math.PI);
    ctx.stroke();
    ctx.restore();
  }

  function drawHeartItem(item) {
    const beat = 1 + Math.sin(time * 5 + item.phase) * 0.05;
    ctx.save();
    ctx.translate(item.x, item.y);
    // 小翅膀
    ctx.fillStyle = 'rgba(255,246,235,0.92)';
    ctx.beginPath();
    ctx.ellipse(-item.r * 1.05, -item.r * 0.18, item.r * 0.44, item.r * 0.24, -0.45, 0, TAU);
    ctx.ellipse(item.r * 1.05, -item.r * 0.18, item.r * 0.44, item.r * 0.24, 0.45, 0, TAU);
    ctx.fill();
    ctx.scale(item.r * beat, item.r * beat);
    ctx.shadowColor = 'rgba(255,125,154,0.9)';
    ctx.shadowBlur = 18;
    const grad = ctx.createLinearGradient(-0.6, -0.9, 0.6, 0.9);
    grad.addColorStop(0, '#FFC2D0');
    grad.addColorStop(0.55, '#FF829D');
    grad.addColorStop(1, '#F24F76');
    ctx.save();
    ctx.translate(0, -0.08);
    heartPath(ctx);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#AA3152';
    ctx.lineWidth = 0.085;
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.ellipse(-0.45, -0.52, 0.17, 0.1, -0.6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#5A1F35';
    ctx.beginPath();
    ctx.ellipse(-0.2, -0.08, 0.06, 0.085, 0, 0, TAU);
    ctx.ellipse(0.2, -0.08, 0.06, 0.085, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#5A1F35';
    ctx.lineWidth = 0.05;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0.03, 0.12, 0.12 * Math.PI, 0.88 * Math.PI);
    ctx.stroke();
    // 白色小十字
    ctx.strokeStyle = '#FFF8EC';
    ctx.lineWidth = 0.1;
    ctx.beginPath();
    ctx.moveTo(0.48, -0.58);
    ctx.lineTo(0.48, -0.32);
    ctx.moveTo(0.35, -0.45);
    ctx.lineTo(0.61, -0.45);
    ctx.stroke();
    ctx.restore();
  }

  function drawCloudItem(item) {
    const wobble = Math.sin(time * 2.0 + item.phase) * 2.2;
    ctx.save();
    ctx.translate(item.x + wobble, item.y);
    // 雨滴
    ctx.strokeStyle = 'rgba(155,200,255,0.55)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      const rx = (-0.45 + k * 0.45) * item.r;
      const ry = (0.88 + ((time * 1.4 + k * 0.4 + item.phase) % 1) * 0.45) * item.r;
      ctx.globalAlpha = 0.55 - ((time * 1.4 + k * 0.4 + item.phase) % 1) * 0.4;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 3, ry + 9);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.scale(item.r, item.r);
    ctx.shadowColor = 'rgba(108,120,200,0.55)';
    ctx.shadowBlur = 16;
    const grad = ctx.createLinearGradient(0, -1, 0, 0.8);
    grad.addColorStop(0, '#A9B4E4');
    grad.addColorStop(0.55, '#7782BC');
    grad.addColorStop(1, '#4D5792');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(-0.62, 0.1, 0.42, 0, TAU);
    ctx.arc(-0.24, -0.24, 0.55, 0, TAU);
    ctx.arc(0.34, -0.16, 0.48, 0, TAU);
    ctx.arc(0.72, 0.14, 0.34, 0, TAU);
    ctx.rect(-0.62, 0.08, 1.36, 0.42);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#2E3565';
    ctx.lineWidth = 0.085;
    ctx.stroke();
    // 閃電
    ctx.fillStyle = '#FFD166';
    ctx.strokeStyle = '#8B5510';
    ctx.lineWidth = 0.055;
    ctx.beginPath();
    ctx.moveTo(0.28, 0.44);
    ctx.lineTo(0.1, 0.82);
    ctx.lineTo(0.3, 0.82);
    ctx.lineTo(0.18, 1.2);
    ctx.lineTo(0.58, 0.7);
    ctx.lineTo(0.36, 0.7);
    ctx.lineTo(0.48, 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 生氣眉毛與眼睛
    ctx.strokeStyle = '#252A52';
    ctx.lineWidth = 0.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-0.44, -0.2);
    ctx.lineTo(-0.14, -0.06);
    ctx.moveTo(0.44, -0.2);
    ctx.lineTo(0.14, -0.06);
    ctx.stroke();
    ctx.fillStyle = '#F7F8FF';
    ctx.beginPath();
    ctx.ellipse(-0.25, 0.06, 0.13, 0.15, 0, 0, TAU);
    ctx.ellipse(0.25, 0.06, 0.13, 0.15, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#23274C';
    ctx.beginPath();
    ctx.arc(-0.22, 0.09, 0.07, 0, TAU);
    ctx.arc(0.22, 0.09, 0.07, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#252A52';
    ctx.lineWidth = 0.065;
    ctx.beginPath();
    ctx.arc(0, 0.34, 0.14, 1.15 * Math.PI, 1.85 * Math.PI);
    ctx.stroke();
    ctx.restore();
  }

  function drawItems(state) {
    for (const item of state.items) {
      if (item.resolved) continue;
      if (item.type === 'star') drawStarItem(item);
      else if (item.type === 'rainbow') drawRainbowItem(item);
      else if (item.type === 'heart') drawHeartItem(item);
      else if (item.type === 'cloud') drawCloudItem(item);
    }
  }

  // ---------- 橘貓 ----------

  function drawTail(t, state, nearRight) {
    const dir = nearRight ? -1 : 1;
    const sway = Math.sin(t * 3.1 * MOTION + 0.6) * 0.36;
    const baseX = dir * 34;
    const baseY = -30;
    const midX = dir * (68 + Math.sin(t * 2.2 + 0.4) * 8 * MOTION);
    const midY = -48 - Math.cos(t * 2.8) * 6 * MOTION;
    const tipX = dir * (86 + sway * 20);
    const tipY = -78 + sway * 26;
    ctx.lineCap = 'round';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 19;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.quadraticCurveTo(midX, midY, tipX, tipY);
    ctx.stroke();
    ctx.strokeStyle = '#F39A3F';
    ctx.lineWidth = 14.5;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.quadraticCurveTo(midX, midY, tipX, tipY);
    ctx.stroke();
    // 尾巴條紋
    ctx.strokeStyle = '#C8651B';
    ctx.lineWidth = 5;
    for (let i = 1; i <= 3; i++) {
      const u = i / 4;
      const px = (1 - u) * (1 - u) * baseX + 2 * (1 - u) * u * midX + u * u * tipX;
      const py = (1 - u) * (1 - u) * baseY + 2 * (1 - u) * u * midY + u * u * tipY;
      ctx.beginPath();
      ctx.moveTo(px - dir * 4, py - 5);
      ctx.lineTo(px + dir * 4, py + 4);
      ctx.stroke();
    }
    // 尾巴尖
    ctx.fillStyle = '#FFE7C2';
    ctx.beginPath();
    ctx.arc(tipX, tipY, 7.6, 0, TAU);
    ctx.fill();
  }

  function drawCat(state) {
    const geo = state.geometry;
    const s = geo.s;
    const t = time;
    const hurt = fx.catHurt > 0;
    const happy = fx.catHappy > 0 && !hurt;
    const blinkCycle = (t % 4.3);
    const blinking = !happy && !hurt && blinkCycle > 4.1;
    const nearRight = state.catX > geo.fieldX + geo.fieldW / 2;
    const idle = state.state === 'ready' ? Math.sin(t * 1.1 * MOTION) * 3.2 : 0;
    const face = state.state === 'ready'
      ? Math.sin(t * 0.8 * MOTION) * 0.55
      : clamp(state.catVX / 240, -1, 1);
    const breath = Math.sin(t * 2.5 * MOTION) * 1.5;
    const bounceK = happy ? 1 - fx.catHappy / 0.52 : 0;
    const bounce = happy ? -Math.sin(clamp(bounceK, 0, 1) * Math.PI) * 7 : 0;

    ctx.save();
    ctx.translate(state.catX + idle, geo.floorY);

    // 地面陰影
    ctx.save();
    ctx.scale(1, 0.3);
    ctx.fillStyle = 'rgba(3,6,20,0.45)';
    ctx.beginPath();
    ctx.arc(0, 8, 62, 0, TAU);
    ctx.fill();
    ctx.restore();

    if (hurt) ctx.rotate(Math.sin(t * 52) * 0.035);
    ctx.translate(0, bounce + breath * 0.35);
    ctx.scale(s, s);

    drawTail(t, state, nearRight);

    // 身體
    const bodyGrad = ctx.createLinearGradient(0, -92, 0, -8);
    bodyGrad.addColorStop(0, '#FDB55B');
    bodyGrad.addColorStop(0.6, '#F39A3F');
    bodyGrad.addColorStop(1, '#DE7B26');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, -52, 43, 44, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    // 肚子
    ctx.fillStyle = '#FFE9C8';
    ctx.beginPath();
    ctx.ellipse(0, -46, 26, 29, 0, 0, TAU);
    ctx.fill();
    // 身體斑紋
    ctx.strokeStyle = '#C8651B';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-39, -58);
    ctx.quadraticCurveTo(-31, -56, -27, -50);
    ctx.moveTo(-41, -44);
    ctx.quadraticCurveTo(-34, -43, -30, -38);
    ctx.moveTo(39, -58);
    ctx.quadraticCurveTo(31, -56, 27, -50);
    ctx.moveTo(41, -44);
    ctx.quadraticCurveTo(34, -43, 30, -38);
    ctx.stroke();

    // 後腳
    ctx.fillStyle = '#EE8C31';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(-31, -9, 20, 12, -0.08, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(31, -9, 20, 12, 0.08, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFE9C8';
    ctx.beginPath();
    ctx.ellipse(-31, -6, 12, 6.5, -0.08, 0, TAU);
    ctx.ellipse(31, -6, 12, 6.5, 0.08, 0, TAU);
    ctx.fill();

    // 頭（含耳朵）
    ctx.save();
    const headTilt = hurt ? Math.sin(t * 46) * 0.05 : face * 0.055 + (happy ? Math.sin(t * 26) * 0.035 : 0) + (state.state === 'ready' ? Math.sin(t * 1.1 * MOTION) * 0.025 : 0);
    ctx.translate(0, -104);
    ctx.rotate(headTilt);
    ctx.translate(0, 104);

    // 耳朵
    const earTwitch = Math.sin(t * 2.2 + 1) * 2 * MOTION;
    const drawEar = (side) => {
      const sx = side;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(sx * 35, -125);
      ctx.quadraticCurveTo(sx * 40, -148 - earTwitch, sx * 31, -160 - earTwitch);
      ctx.quadraticCurveTo(sx * 20, -150, sx * 8, -137);
      ctx.closePath();
      ctx.fillStyle = '#F8A547';
      ctx.fill();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sx * 30, -134);
      ctx.quadraticCurveTo(sx * 33, -147 - earTwitch, sx * 29, -152 - earTwitch);
      ctx.quadraticCurveTo(sx * 20, -145, sx * 14, -137);
      ctx.closePath();
      ctx.fillStyle = '#FFB1B8';
      ctx.fill();
      ctx.restore();
    };
    drawEar(-1);
    drawEar(1);

    // 頭部
    const headGrad = ctx.createLinearGradient(0, -145, 0, -66);
    headGrad.addColorStop(0, '#FDB85F');
    headGrad.addColorStop(0.65, '#F59D42');
    headGrad.addColorStop(1, '#E6882F');
    ctx.fillStyle = headGrad;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, -104, 45, 40, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();

    // 臉頰毛
    ctx.fillStyle = '#F59D42';
    ctx.beginPath();
    ctx.moveTo(-43, -98);
    ctx.lineTo(-54, -92);
    ctx.lineTo(-44, -88);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(43, -98);
    ctx.lineTo(54, -92);
    ctx.lineTo(44, -88);
    ctx.closePath();
    ctx.fill();

    // 額頭虎斑
    ctx.strokeStyle = '#C8651B';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -139);
    ctx.lineTo(0, -127);
    ctx.moveTo(-11, -138);
    ctx.lineTo(-8, -128);
    ctx.moveTo(11, -138);
    ctx.lineTo(8, -128);
    ctx.stroke();
    // 臉側虎斑
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(-39, -112);
    ctx.lineTo(-30, -108);
    ctx.moveTo(-41, -101);
    ctx.lineTo(-32, -99);
    ctx.moveTo(39, -112);
    ctx.lineTo(30, -108);
    ctx.moveTo(41, -101);
    ctx.lineTo(32, -99);
    ctx.stroke();

    // 腮紅
    ctx.fillStyle = 'rgba(255,125,118,0.42)';
    ctx.beginPath();
    ctx.ellipse(-29, -92, 8, 4.6, 0, 0, TAU);
    ctx.ellipse(29, -92, 8, 4.6, 0, 0, TAU);
    ctx.fill();

    // 眼睛
    const lookX = face * 2.4;
    const eyeY = -108;
    const eyeL = -17 + lookX;
    const eyeR = 17 + lookX;
    if (hurt) {
      ctx.strokeStyle = '#3B2418';
      ctx.lineWidth = 3.6;
      ctx.lineCap = 'round';
      for (const ex of [eyeL, eyeR]) {
        ctx.beginPath();
        ctx.moveTo(ex - 5, eyeY - 5);
        ctx.lineTo(ex + 5, eyeY + 5);
        ctx.moveTo(ex + 5, eyeY - 5);
        ctx.lineTo(ex - 5, eyeY + 5);
        ctx.stroke();
      }
    } else if (happy) {
      ctx.strokeStyle = '#3B2418';
      ctx.lineWidth = 3.8;
      ctx.lineCap = 'round';
      for (const ex of [eyeL, eyeR]) {
        ctx.beginPath();
        ctx.moveTo(ex - 6.5, eyeY + 2);
        ctx.quadraticCurveTo(ex, eyeY - 6, ex + 6.5, eyeY + 2);
        ctx.stroke();
      }
    } else if (blinking) {
      ctx.strokeStyle = '#3B2418';
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      for (const ex of [eyeL, eyeR]) {
        ctx.beginPath();
        ctx.moveTo(ex - 6.5, eyeY + 1);
        ctx.quadraticCurveTo(ex, eyeY + 4, ex + 6.5, eyeY + 1);
        ctx.stroke();
      }
    } else {
      for (const ex of [eyeL, eyeR]) {
        ctx.fillStyle = '#38221A';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, 7.4, 9.4, 0, 0, TAU);
        ctx.fill();
        // 琥珀色下虹膜
        ctx.fillStyle = 'rgba(150,93,44,0.55)';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY + 3.2, 4.8, 4.2, 0, 0, TAU);
        ctx.fill();
        // 反光
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex - 2.4, eyeY - 3.4, 2.8, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex + 2.6, eyeY + 2.8, 1.25, 0, TAU);
        ctx.fill();
      }
    }

    // 口鼻部
    ctx.fillStyle = '#FFF0D2';
    ctx.beginPath();
    ctx.ellipse(0, -90, 21.5, 14.5, 0, 0, TAU);
    ctx.fill();
    // 鼻子
    ctx.fillStyle = '#FF8B9B';
    ctx.strokeStyle = '#8C3B4A';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-5.5, -98);
    ctx.quadraticCurveTo(0, -101, 5.5, -98);
    ctx.quadraticCurveTo(4.5, -92.5, 0, -90.5);
    ctx.quadraticCurveTo(-4.5, -92.5, -5.5, -98);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 嘴巴
    ctx.strokeStyle = '#5B2D15';
    ctx.lineWidth = 2.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -91);
    ctx.lineTo(0, -87);
    ctx.moveTo(0, -87);
    ctx.quadraticCurveTo(-4, -82, -9, -86);
    ctx.moveTo(0, -87);
    ctx.quadraticCurveTo(4, -82, 9, -86);
    ctx.stroke();
    // 鬍鬚
    ctx.strokeStyle = 'rgba(255,248,236,0.86)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-24, -93);
    ctx.quadraticCurveTo(-38, -98, -52, -99);
    ctx.moveTo(-25, -90);
    ctx.quadraticCurveTo(-40, -91, -55, -90);
    ctx.moveTo(-24, -87);
    ctx.quadraticCurveTo(-38, -84, -51, -81);
    ctx.moveTo(24, -93);
    ctx.quadraticCurveTo(38, -98, 52, -99);
    ctx.moveTo(25, -90);
    ctx.quadraticCurveTo(40, -91, 55, -90);
    ctx.moveTo(24, -87);
    ctx.quadraticCurveTo(38, -84, 51, -81);
    ctx.stroke();

    // 耳邊小蝴蝶結（薄荷綠）
    ctx.save();
    ctx.translate(-34, -134);
    ctx.rotate(-0.3);
    ctx.fillStyle = '#4FD1C5';
    ctx.strokeStyle = '#1E6E70';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-13, -9, -12, 1);
    ctx.quadraticCurveTo(-12, 9, 0, 0);
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(13, -9, 12, 1);
    ctx.quadraticCurveTo(12, 9, 0, 0);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 3.6, 0, TAU);
    ctx.fillStyle = '#A8F0E4';
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore(); // 頭

    // 編織籃
    const pawLift = happy ? -3.5 : 0;
    ctx.save();
    ctx.translate(0, hurt ? 1.5 : 0);
    // 籃身
    const basketGrad = ctx.createLinearGradient(-54, -80, 54, -20);
    basketGrad.addColorStop(0, '#DFA456');
    basketGrad.addColorStop(0.55, '#C3843E');
    basketGrad.addColorStop(1, '#985E27');
    ctx.beginPath();
    ctx.moveTo(-52, -72);
    ctx.lineTo(52, -72);
    ctx.quadraticCurveTo(50, -34, 41, -20);
    ctx.lineTo(-41, -20);
    ctx.quadraticCurveTo(-50, -34, -52, -72);
    ctx.closePath();
    ctx.fillStyle = basketGrad;
    ctx.fill();
    ctx.save();
    ctx.clip();
    // 編織橫紋
    ctx.strokeStyle = 'rgba(255,227,164,0.42)';
    ctx.lineWidth = 3.2;
    for (let row = 0; row < 4; row++) {
      const y = -64 + row * 12.5;
      ctx.beginPath();
      ctx.moveTo(-56, y);
      ctx.quadraticCurveTo(0, y + 6, 56, y);
      ctx.stroke();
    }
    // 直向編織
    ctx.strokeStyle = 'rgba(98,53,20,0.34)';
    ctx.lineWidth = 2.6;
    for (let x = -42; x <= 42; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, -72);
      ctx.lineTo(x * 0.84, -18);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,236,190,0.26)';
    ctx.lineWidth = 2.2;
    for (let x = -35; x <= 35; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, -70);
      ctx.lineTo(x * 0.84, -20);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-52, -72);
    ctx.lineTo(52, -72);
    ctx.quadraticCurveTo(50, -34, 41, -20);
    ctx.lineTo(-41, -20);
    ctx.quadraticCurveTo(-50, -34, -52, -72);
    ctx.closePath();
    ctx.stroke();

    // 籃子上的小星星徽章
    ctx.save();
    ctx.translate(0, -48);
    ctx.shadowColor = 'rgba(255,210,100,0.5)';
    ctx.shadowBlur = 8;
    softStar(ctx, 11.5, 5.2, 5);
    ctx.fillStyle = '#FFE08A';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#7A4310';
    ctx.lineWidth = 1.7;
    ctx.stroke();
    ctx.restore();

    // 籃沿
    const rimGrad = ctx.createLinearGradient(0, -86, 0, -70);
    rimGrad.addColorStop(0, '#F6C986');
    rimGrad.addColorStop(1, '#BE7D37');
    roundRect(ctx, -59, -85, 118, 15, 7.5);
    ctx.fillStyle = rimGrad;
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.32)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-50, -81.5);
    ctx.lineTo(30, -81.5);
    ctx.stroke();
    ctx.restore();

    // 貓掌放在籃沿上
    ctx.fillStyle = hurt ? '#F0A14C' : '#F8AB50';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.2;
    for (const side of [-1, 1]) {
      const px = side * 38;
      const py = -84 + pawLift;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(side * 0.1);
      ctx.beginPath();
      ctx.ellipse(0, 0, 13.5, 9.6, 0, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#C36A20';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-4.5, 3.5);
      ctx.lineTo(-4.5, 6.8);
      ctx.moveTo(0, 4);
      ctx.lineTo(0, 7.4);
      ctx.moveTo(4.5, 3.5);
      ctx.lineTo(4.5, 6.8);
      ctx.stroke();
      ctx.restore();
    }

    // 受傷時的小星星環繞
    if (hurt) {
      const k = 1 - fx.catHurt / 0.56;
      ctx.save();
      ctx.globalAlpha = clamp(1 - k, 0, 1) * 0.9;
      for (let i = 0; i < 3; i++) {
        const a = k * Math.PI * 2 + i * 2.094;
        ctx.save();
        ctx.translate(Math.cos(a) * 54, -146 + Math.sin(a) * 12);
        softStar(ctx, 8.5, 3.8, 5);
        ctx.fillStyle = '#FFE08A';
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // 開心地跳時的小音符
    if (happy) {
      const k = 1 - fx.catHappy / 0.52;
      ctx.save();
      ctx.globalAlpha = clamp(Math.sin(k * Math.PI), 0, 1) * 0.95;
      ctx.fillStyle = '#FFE08A';
      ctx.strokeStyle = '#FFE08A';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      const nx = 66 + k * 14;
      const ny = -150 - k * 24;
      ctx.beginPath();
      ctx.moveTo(nx, ny);
      ctx.lineTo(nx, ny + 15);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(nx - 4, ny + 16, 5, 3.8, -0.4, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(nx, ny);
      ctx.quadraticCurveTo(nx + 2, ny + 8, nx + 12, ny + 10);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  // ---------- 特效 ----------

  function drawRings() {
    for (const r of rings) {
      const a = clamp(r.life / r.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a * 0.85;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * (0.6 + a * 0.4);
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.r, r.r * 0.46, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawParticles() {
    for (const p of particles) {
      const a = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = Math.min(1, a * 1.35);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.kind === 'spark') {
        const s = p.size * (0.7 + a * 0.6) * 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.quadraticCurveTo(0, 0, s, 0);
        ctx.quadraticCurveTo(0, 0, 0, s);
        ctx.quadraticCurveTo(0, 0, -s, 0);
        ctx.quadraticCurveTo(0, 0, 0, -s);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * (0.5 + a * 0.5), 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawFloaters() {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of floaters) {
      const k = 1 - f.life / f.maxLife;
      const alpha = clamp(f.life / (f.maxLife * 0.45), 0, 1);
      const scale = 0.85 + Math.min(1, k * 7) * 0.2;
      const y = f.y;
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${Math.round(f.size * scale)}px ${FONT_STACK}`;
      const tw = ctx.measureText(f.text).width;
      const pw = tw + 22;
      const ph = f.size * scale + 13;
      roundRect(ctx, f.x - pw / 2, y - ph / 2, pw, ph, ph / 2);
      ctx.fillStyle = 'rgba(10,14,38,0.84)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, y + 1);
    }
    ctx.restore();
  }

  function drawScreenFx(state) {
    if (fx.rainbowFlash > 0) {
      ctx.save();
      ctx.globalAlpha = fx.rainbowFlash * 0.16;
      const g = ctx.createRadialGradient(W / 2, H * 0.55, 30, W / 2, H * 0.55, Math.max(W, H) * 0.7);
      g.addColorStop(0, '#FFF5D6');
      g.addColorStop(1, 'rgba(255,245,214,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (fx.hurtFlash > 0) {
      ctx.save();
      const g = ctx.createRadialGradient(W / 2, H * 0.5, Math.min(W, H) * 0.25, W / 2, H * 0.5, Math.max(W, H) * 0.72);
      g.addColorStop(0, 'rgba(255,70,105,0)');
      g.addColorStop(1, `rgba(255,70,105,${0.34 * fx.hurtFlash})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (state.state === 'ending') {
      const a = clamp(1 - state.endingTimer / CONFIG.ENDING_SEC, 0, 1);
      ctx.save();
      ctx.fillStyle = `rgba(5,8,24,${0.24 * a})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    // 底部柔和暗角，讓貓與地面更立體
    const bottom = ctx.createLinearGradient(0, H - 170, 0, H);
    bottom.addColorStop(0, 'rgba(4,7,20,0)');
    bottom.addColorStop(1, 'rgba(4,7,20,0.4)');
    ctx.fillStyle = bottom;
    ctx.fillRect(0, H - 170, W, 170);
  }

  function ensureBackground(state) {
    const geo = state.geometry;
    const key = [W, H, pixelRatio, geo.s, geo.floorY, geo.catchY, geo.fieldX, geo.fieldW].join('|');
    if (key === bgKey) return;
    bgKey = key;
    bgCanvas.width = Math.max(1, Math.round(W * pixelRatio));
    bgCanvas.height = Math.max(1, Math.round(H * pixelRatio));
    const mainCtx = ctx;
    ctx = bgCtx;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    drawSky(state);
    drawAmbientStarsBaked();
    drawMoon(state);
    drawVillage(state);
    drawForegroundStatic(state);
    drawFieldVignette(state);
    ctx = mainCtx;
  }

  function render(state, dtRaw = 0, events = [], quality = null) {
    const dt = clamp(Number(dtRaw) || 0, 0, 0.05);
    time += dt * MOTION;
    particlesScale = quality && Number.isFinite(quality.particleScale) ? clamp(quality.particleScale, 0.2, 1) : 1;
    if (events && events.length) processEvents(state, events);
    updateEffects(dt);

    ensureBackground(state);
    ctx.drawImage(bgCanvas, 0, 0, W, H);
    drawTwinkleStars();
    drawShootingStars(dt);
    drawDistantClouds();
    drawForegroundDynamic(state);

    const shakeX = fx.shake > 0 ? (Math.random() * 2 - 1) * 7 * fx.shake : 0;
    const shakeY = fx.shake > 0 ? (Math.random() * 2 - 1) * 5 * fx.shake : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);
    drawItems(state);
    drawCat(state);
    drawRings();
    drawParticles();
    drawFloaters();
    ctx.restore();

    drawScreenFx(state);
  }

  function debug() {
    return { particles: particles.length, floaters: floaters.length, time };
  }

  return { resize, resetEffects, render, debug };
}
