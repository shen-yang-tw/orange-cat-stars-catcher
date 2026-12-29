// 零相依 Chrome DevTools Protocol 小工具（Node 24 內建 WebSocket / fetch）。
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function findChrome() {
  const candidates = [process.env.CHROME_BIN, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].filter(Boolean);
  for (const bin of candidates) {
    const res = spawnSync('which', [bin], { encoding: 'utf8' });
    if (res.status === 0 && res.stdout.trim()) return res.stdout.trim();
  }
  return null;
}

export class CDP {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.handlers = new Map();
    ws.addEventListener('message', (event) => {
      let msg;
      try {
        msg = JSON.parse(typeof event.data === 'string' ? event.data : String(event.data));
      } catch {
        return;
      }
      if (msg.id) {
        const p = this.pending.get(msg.id);
        if (!p) return;
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(`${p.method}: ${JSON.stringify(msg.error)}`));
        else p.resolve(msg.result);
        return;
      }
      if (msg.method) {
        const list = this.handlers.get(msg.method);
        if (list) for (const cb of list) cb(msg.params);
      }
    });
  }

  static async connect(wsUrl) {
    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('CDP WebSocket open timeout')), 10000);
      ws.addEventListener('open', () => {
        clearTimeout(timer);
        resolve();
      }, { once: true });
      ws.addEventListener('error', (e) => {
        clearTimeout(timer);
        reject(new Error(`CDP WebSocket error: ${e.message || 'unknown'}`));
      }, { once: true });
    });
    return new CDP(ws);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method });
      try {
        this.ws.send(JSON.stringify({ id, method, params }));
      } catch (e) {
        this.pending.delete(id);
        reject(e);
      }
    });
  }

  on(method, cb) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(cb);
  }

  close() {
    try {
      this.ws.close();
    } catch {
      // ignore
    }
  }
}

export async function launchChrome() {
  const bin = findChrome();
  if (!bin) throw new Error('Chrome/Chromium not found; E2E fail-closed');
  const profile = mkdtempSync(join(tmpdir(), 'ocat-e2e-'));
  const args = [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--hide-scrollbars',
    '--mute-audio',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    'about:blank',
  ];
  const child = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderr = '';
  const wsUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Chrome launch timeout. stderr=${stderr.slice(0, 500)}`)), 15000);
    child.stderr.on('data', (chunk) => {
      stderr += String(chunk);
      const m = /DevTools listening on (ws:\/\/[^\s]+)/.exec(stderr);
      if (m && !timer._done) {
        timer._done = true;
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    child.on('exit', (code) => {
      if (!timer._done) {
        clearTimeout(timer);
        reject(new Error(`Chrome exited early code=${code} stderr=${stderr.slice(0, 500)}`));
      }
    });
  });

  const url = new URL(wsUrl);
  const port = url.port;
  let pageWs = null;
  for (let i = 0; i < 40 && !pageWs; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) pageWs = page.webSocketDebuggerUrl;
    } catch {
      // retry
    }
    if (!pageWs) await sleep(100);
  }
  if (!pageWs) {
    try { child.kill('SIGKILL'); } catch { /* ignore */ }
    throw new Error('No page target found in Chrome');
  }
  const client = await CDP.connect(pageWs);
  async function close() {
    client.close();
    try { child.kill('SIGKILL'); } catch { /* ignore */ }
    await sleep(150);
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* ignore */ }
  }
  return { client, close, chrome: bin, profile };
}

export async function setViewport(client, { width, height, mobile = false, dpr = 1 }) {
  await client.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: dpr,
    mobile,
    screenWidth: width,
    screenHeight: height,
  });
  await client.send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: mobile ? 5 : 1 });
  if (!mobile) {
    await client.send('Emulation.setEmitTouchEventsForMouse', { enabled: false });
  }
}

export async function evaluate(client, expression, { awaitPromise = true } = {}) {
  const res = await client.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise,
  });
  if (res.exceptionDetails) {
    const desc = res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'evaluate exception';
    throw new Error(`Evaluate failed: ${desc}`);
  }
  return res.result ? res.result.value : undefined;
}

export async function waitFor(client, expression, { timeout = 8000, interval = 50, label = '' } = {}) {
  const started = Date.now();
  let lastErr = null;
  while (Date.now() - started < timeout) {
    try {
      const value = await evaluate(client, expression);
      if (value) return value;
    } catch (e) {
      lastErr = e;
    }
    await sleep(interval);
  }
  throw new Error(`waitFor timeout (${label || expression})${lastErr ? `: ${lastErr.message}` : ''}`);
}

export async function navigate(client, url, { waitLoad = true } = {}) {
  let loaded = false;
  const onLoad = () => { loaded = true; };
  const handler = (params) => { onLoad(params); };
  // Page.loadEventFired 由呼叫端以 client.on 註冊較安全；此處用輪詢 document.readyState 與目標狀態。
  await client.send('Page.navigate', { url });
  if (!waitLoad) return;
  await waitFor(client, 'document.readyState === "complete"', { timeout: 10000, label: 'document ready' });
}

export async function mouseMove(client, x, y, buttons = 0) {
  await client.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons });
}

export async function mouseClick(client, x, y) {
  await mouseMove(client, x, y);
  await client.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await sleep(45);
  await client.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
}

export async function touchStart(client, x, y, id = 1) {
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id, radiusX: 12, radiusY: 12, force: 1 }] });
}

export async function touchMove(client, x, y, id = 1) {
  await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id, radiusX: 12, radiusY: 12, force: 1 }] });
}

export async function touchEnd(client) {
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

export async function tapTouch(client, x, y) {
  await touchStart(client, x, y);
  await sleep(45);
  await touchEnd(client);
}

const VK = {
  Tab: 9, Enter: 13, Escape: 27, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, ' ': 32,
};

export async function keyDown(client, key, { modifiers = 0, code = null } = {}) {
  const vk = VK[key] ?? (key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0);
  const printable = key.length === 1 && key !== ' ';
  await client.send('Input.dispatchKeyEvent', {
    type: printable ? 'keyDown' : 'rawKeyDown',
    key,
    code: code || (key === ' ' ? 'Space' : key),
    windowsVirtualKeyCode: vk,
    nativeVirtualKeyCode: vk,
    modifiers,
    text: printable ? key : undefined,
  });
}

export async function keyUp(client, key, { modifiers = 0, code = null } = {}) {
  const vk = VK[key] ?? (key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0);
  await client.send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key,
    code: code || (key === ' ' ? 'Space' : key),
    windowsVirtualKeyCode: vk,
    nativeVirtualKeyCode: vk,
    modifiers,
  });
}

export async function pressKey(client, key, opts = {}) {
  await keyDown(client, key, opts);
  await sleep(40);
  await keyUp(client, key, opts);
}

export async function screenshot(client, filePath) {
  const { data } = await client.send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false });
  const { writeFileSync, mkdirSync } = await import('node:fs');
  const { dirname } = await import('node:path');
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, Buffer.from(data, 'base64'));
  return filePath;
}
