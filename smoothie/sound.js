// Soft ASMR-ish sounds made with Web Audio (no files): cream squeeze, pops, sprinkle ticks, syrup drizzle.
let ctx = null, master = null, noise = null, on = true;

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC(); master = ctx.createGain(); master.gain.value = on ? 0.55 : 0; master.connect(ctx.destination);
  // brown noise buffer, the base of the creamy sounds
  const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
  let last = 0; for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.2; }
  noise = buf;
  return ctx;
}

export const unlock = () => ensure();
export const setEnabled = v => { on = v; if (master) master.gain.setTargetAtTime(v ? 0.55 : 0, ctx.currentTime, 0.05); };
export const enabled = () => on;

function loop(filterType, freq, q) {
  const c = ensure(); if (!c) return null;
  const src = c.createBufferSource(); src.buffer = noise; src.loop = true;
  const f = c.createBiquadFilter(); f.type = filterType; f.frequency.value = freq; f.Q.value = q;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = freq * 2.2;
  const g = c.createGain(); g.gain.value = 0;
  src.connect(f); f.connect(lp); lp.connect(g); g.connect(master); src.start();
  return { src, f, g };
}

// Continuous squeeze: call level(0..1) every frame while piping, stop() on release.
export function squeeze() {
  const v = loop('bandpass', 520, 0.9); if (!v) return { level() {}, stop() {} };
  const t0 = ctx.currentTime;
  return {
    level(x) {
      const t = ctx.currentTime, wob = 0.75 + 0.25 * Math.sin((t - t0) * 9) * Math.sin((t - t0) * 3.1);
      v.g.gain.setTargetAtTime(0.22 * x * wob + 0.02, t, 0.05);
      v.f.frequency.setTargetAtTime(420 + 260 * x + 80 * Math.sin((t - t0) * 5), t, 0.08);
    },
    stop() { const t = ctx.currentTime; v.g.gain.setTargetAtTime(0, t, 0.06); v.src.stop(t + 0.4); }
  };
}

export function drizzle() {
  const v = loop('lowpass', 380, 0.6); if (!v) return { level() {}, stop() {} };
  return {
    level(x) { v.g.gain.setTargetAtTime(0.12 + 0.18 * x, ctx.currentTime, 0.06); },
    stop() { const t = ctx.currentTime; v.g.gain.setTargetAtTime(0, t, 0.05); v.src.stop(t + 0.3); }
  };
}

// "뽁" — a soft pop with a little pitch drop.
export function pop(pitch = 1) {
  const c = ensure(); if (!c) return;
  const t = c.currentTime, o = c.createOscillator(), g = c.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(560 * pitch, t); o.frequency.exponentialRampToValueAtTime(230 * pitch, t + 0.12);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.2);
}

export function tick() {
  const c = ensure(); if (!c) return;
  const t = c.currentTime, src = c.createBufferSource(); src.buffer = noise;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600 + Math.random() * 1800; f.Q.value = 6;
  const g = c.createGain(); g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  src.connect(f); f.connect(g); g.connect(master); src.start(t, Math.random()); src.stop(t + 0.06);
}

export function whoosh() {
  const c = ensure(); if (!c) return;
  const t = c.currentTime, src = c.createBufferSource(); src.buffer = noise;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(1600, t + 0.25);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
  src.connect(f); f.connect(g); g.connect(master); src.start(t); src.stop(t + 0.35);
}

export function chime() {
  const c = ensure(); if (!c) return;
  [784, 1046.5, 1318.5].forEach((hz, i) => {
    const t = c.currentTime + i * 0.09, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.value = hz;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 1);
  });
}
