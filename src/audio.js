// Web Audio 合成音效（無外部音檔）；首次手勢才建立 AudioContext，整場重用；不可用時靜默。

export function createAudio({
  AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext,
} = {}) {
  let ctx = null;
  let master = null;
  let muted = false;
  let unlocked = false;

  function ensureContext() {
    if (ctx || !AudioContextClass) return ctx;
    try {
      ctx = new AudioContextClass();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 1;
      master.connect(ctx.destination);
    } catch {
      ctx = null;
      master = null;
    }
    return ctx;
  }

  function unlock() {
    if (unlocked) {
      if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        ctx.resume().catch(() => {});
      }
      return;
    }
    unlocked = true;
    const c = ensureContext();
    if (!c) return;
    if (c.state === 'suspended' && typeof c.resume === 'function') {
      c.resume().catch(() => {});
    }
    // 以極短靜音 oscillator 喚醒 iOS / Chrome 音訊管線。
    try {
      const osc = c.createOscillator();
      const gain = c.createGain();
      gain.gain.value = 0.0001;
      osc.connect(gain);
      gain.connect(master);
      osc.start();
      osc.stop(c.currentTime + 0.012);
    } catch {
      // 靜默失敗，不影響遊戲。
    }
  }

  function setMuted(flag) {
    muted = Boolean(flag);
    if (!ctx || !master) return muted;
    try {
      const now = ctx.currentTime;
      const current = master.gain.value;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(current, now);
      master.gain.linearRampToValueAtTime(muted ? 0 : 1, now + 0.03);
    } catch {
      // 靜默失敗。
    }
    return muted;
  }

  function isMuted() {
    return muted;
  }

  function tone({ type = 'sine', freq = 440, freqEnd = null, at = 0, duration = 0.1, gain = 0.08, lowpass = null }) {
    if (!ctx || !master || muted) return;
    try {
      const start = ctx.currentTime + Math.max(0, at);
      const end = start + duration;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), start);
      if (freqEnd) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), end);
      }
      env.gain.setValueAtTime(0.0001, start);
      env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, end);
      let head = osc;
      if (lowpass) {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(lowpass, start);
        osc.connect(filter);
        head = filter;
      }
      head.connect(env);
      env.connect(master);
      osc.start(start);
      osc.stop(end + 0.03);
    } catch {
      // 單一音符失敗不影響其他音符。
    }
  }

  function sequence(notes, opts) {
    notes.forEach((n, i) => {
      tone({
        type: opts.type,
        freq: n.freq ?? n,
        at: (opts.startAt ?? 0) + i * opts.spacing,
        duration: opts.duration,
        gain: opts.gain,
        lowpass: opts.lowpass ?? null,
      });
    });
  }

  function play(name, detail = {}) {
    if (!ctx || muted) return;
    switch (name) {
      case 'click':
        tone({ type: 'sine', freq: 660, duration: 0.045, gain: 0.05 });
        break;
      case 'start':
        sequence([523.25, 659.25, 783.99], { type: 'triangle', spacing: 0.09, duration: 0.11, gain: 0.09 });
        break;
      case 'star': {
        // 以「接住後的新 combo 值」計，每連擊升 1 半音、封頂 12（combo 12 與 13 同高）。
        const combo = Math.max(1, Math.min(12, Math.trunc(Number(detail.combo) || 1)));
        const freq = 523.25 * 2 ** ((combo - 1) / 12);
        tone({ type: 'sine', freq, duration: 0.12, gain: 0.05 });
        tone({ type: 'triangle', freq, duration: 0.12, gain: 0.04 });
        break;
      }
      case 'rainbow':
        sequence([783.99, 987.77, 1174.66, 1567.98], { type: 'triangle', spacing: 0.07, duration: 0.09, gain: 0.09 });
        break;
      case 'heart':
        sequence([659.25, 880], { type: 'sine', spacing: 0.12, duration: 0.13, gain: 0.08 });
        break;
      case 'hurt':
        tone({ type: 'sawtooth', freq: 196, freqEnd: 98, duration: 0.25, gain: 0.10, lowpass: 700 });
        break;
      case 'levelup':
        sequence([783.99, 880, 987.77, 1174.66], { type: 'triangle', spacing: 0.08, duration: 0.09, gain: 0.08 });
        break;
      case 'pause':
        tone({ type: 'sine', freq: 392, freqEnd: 293.66, duration: 0.10, gain: 0.06 });
        break;
      case 'gameover':
        sequence([392, 329.63, 261.63, 196], { type: 'triangle', spacing: 0.18, duration: 0.21, gain: 0.09 });
        break;
      default:
        break;
    }
  }

  return {
    unlock,
    setMuted,
    isMuted,
    play,
    debug() {
      return {
        unlocked,
        contexts: ctx ? 1 : 0,
        contextState: ctx ? ctx.state : 'none',
        muted,
      };
    },
  };
}
