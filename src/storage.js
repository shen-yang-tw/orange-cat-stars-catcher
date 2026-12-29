// 安全的本機儲存包裝：只存最高分與靜音偏好，無個資；任何錯誤皆降級不崩潰。

export const BEST_KEY = 'orangeCatStars.best.v1';
export const MUTED_KEY = 'orangeCatStars.muted.v1';
export const MAX_BEST = 999999;

export function sanitizeBest(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return 0;
    return Math.min(MAX_BEST, Math.max(0, Math.floor(value)));
  }
  if (typeof value !== 'string') return 0;
  const trimmed = value.trim();
  if (trimmed === '') return 0;
  const n = Number(trimmed);
  if (!Number.isFinite(n)) return 0;
  return Math.min(MAX_BEST, Math.max(0, Math.floor(n)));
}

export function parseMuted(raw) {
  return raw === '1' || raw === 1 || raw === true;
}

function defaultProvider() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function createSafeStorage(provider = defaultProvider()) {
  const memory = { best: 0, muted: false };
  let mode = provider ? 'local' : 'memory';

  function getRaw(key) {
    if (!provider) return { ok: false, value: null };
    try {
      return { ok: true, value: provider.getItem(key) };
    } catch {
      mode = 'memory';
      return { ok: false, value: null };
    }
  }

  function setRaw(key, value) {
    if (!provider) {
      mode = 'memory';
      return false;
    }
    try {
      provider.setItem(key, value);
      return true;
    } catch {
      mode = 'memory';
      return false;
    }
  }

  return {
    get mode() {
      return mode;
    },
    readBest() {
      const { ok, value } = getRaw(BEST_KEY);
      if (!ok) return memory.best;
      const parsed = sanitizeBest(value);
      memory.best = parsed;
      return parsed;
    },
    writeBest(score) {
      const clean = sanitizeBest(score);
      memory.best = clean;
      setRaw(BEST_KEY, String(clean));
      return clean;
    },
    readMuted() {
      const { ok, value } = getRaw(MUTED_KEY);
      if (!ok) return memory.muted;
      const parsed = parseMuted(value);
      memory.muted = parsed;
      return parsed;
    },
    writeMuted(flag) {
      const bool = Boolean(flag);
      memory.muted = bool;
      setRaw(MUTED_KEY, bool ? '1' : '0');
      return bool;
    },
  };
}
