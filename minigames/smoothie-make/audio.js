// All sounds are synthesised with Web Audio (no audio files): soft pops,
// ice clinks, the blender motor, pouring and a short success jingle.
let ctx = null, master = null, noiseBuf = null, muted = false;

export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3;
    master.connect(comp).connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export function setMuted(value) { muted = value; if (master) master.gain.setTargetAtTime(value ? 0 : 0.8, ctx.currentTime, 0.03); }
export const isMuted = () => muted;

function noise(loop = false) { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = loop; return s; }
function env(gain, t, a, peak, d) { gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(peak, t + a); gain.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }

// Squishy "pop" when a fruit lands: pitch-dropping sine + a soft body thump.
export function pop(strength = 1, pitch = 1) {
  if (!ctx) return; const t = ctx.currentTime, g = ctx.createGain(), o = ctx.createOscillator();
  o.type = 'sine'; o.frequency.setValueAtTime(520 * pitch, t); o.frequency.exponentialRampToValueAtTime(170 * pitch, t + 0.11);
  env(g, t, 0.006, 0.32 * strength, 0.14); o.connect(g).connect(master); o.start(t); o.stop(t + 0.2);
  const b = ctx.createOscillator(), bg = ctx.createGain(); b.type = 'triangle'; b.frequency.setValueAtTime(120 * pitch, t); b.frequency.exponentialRampToValueAtTime(70, t + 0.09);
  env(bg, t, 0.004, 0.2 * strength, 0.1); b.connect(bg).connect(master); b.start(t); b.stop(t + 0.16);
}

// Bright inharmonic partials = ice cubes touching.
export function clink(strength = 1) {
  if (!ctx) return; const t = ctx.currentTime, base = 1900 + Math.random() * 700;
  [1, 1.47, 2.09, 2.76].forEach((r, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = base * r * (1 + (Math.random() - 0.5) * 0.02);
    env(g, t + i * 0.004, 0.002, (0.11 / (i + 1)) * strength, 0.18 + 0.12 / (i + 1)); o.connect(g).connect(master); o.start(t); o.stop(t + 0.5);
  });
  const n = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'highpass'; f.frequency.value = 5000;
  env(g, t, 0.001, 0.08 * strength, 0.03); n.connect(f).connect(g).connect(master); n.start(t, Math.random()); n.stop(t + 0.06);
}

// Lid closing / popping: a soft low "thup".
export function thup(high = false) {
  if (!ctx) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(high ? 380 : 200, t); o.frequency.exponentialRampToValueAtTime(high ? 700 : 90, t + 0.09);
  env(g, t, 0.004, 0.35, 0.12); o.connect(g).connect(master); o.start(t); o.stop(t + 0.2);
}

export function tick() {
  if (!ctx) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'triangle'; o.frequency.value = 1320; env(g, t, 0.002, 0.08, 0.05); o.connect(g).connect(master); o.start(t); o.stop(t + 0.08);
}

// Blender motor loop. update(speed 0..1, crunch 0..1) every frame while it runs.
export function createMotor() {
  if (!ctx) return { update() {}, stop() {} };
  const out = ctx.createGain(); out.gain.value = 0.0001; out.connect(master);
  const saw = ctx.createOscillator(); saw.type = 'sawtooth'; saw.frequency.value = 70;
  const sub = ctx.createOscillator(); sub.type = 'sine'; sub.frequency.value = 35;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500; lp.Q.value = 2;
  const wob = ctx.createOscillator(), wobG = ctx.createGain(); wob.frequency.value = 7; wobG.gain.value = 60; wob.connect(wobG).connect(lp.frequency);
  const n = noise(true), bp = ctx.createBiquadFilter(), nG = ctx.createGain(); bp.type = 'bandpass'; bp.frequency.value = 1200; bp.Q.value = 0.7; nG.gain.value = 0.05;
  saw.connect(lp); sub.connect(lp); lp.connect(out); n.connect(bp).connect(nG).connect(out);
  [saw, sub, wob, n].forEach(s => s.start());
  let crunchAt = 0, stopped = false;
  return {
    update(speed, crunch) {
      if (stopped) return; const t = ctx.currentTime;
      out.gain.setTargetAtTime(0.05 + speed * 0.16, t, 0.05);
      saw.frequency.setTargetAtTime(70 + speed * 95, t, 0.08); sub.frequency.setTargetAtTime(35 + speed * 47, t, 0.08);
      lp.frequency.setTargetAtTime(420 + speed * 900, t, 0.1); bp.frequency.setTargetAtTime(900 + speed * 1600, t, 0.1);
      // Ice and fruit chunks knocking about the jar while they last.
      if (crunch > 0.02 && t > crunchAt) { crunchAt = t + 0.04 + Math.random() * 0.09 / (crunch + 0.2); Math.random() < 0.55 ? clink(0.35 * crunch) : grit(0.5 * crunch); }
    },
    stop() {
      if (stopped) return; stopped = true; const t = ctx.currentTime;
      saw.frequency.setTargetAtTime(30, t, 0.15); out.gain.setTargetAtTime(0.0001, t, 0.12);
      [saw, sub, wob, n].forEach(s => s.stop(t + 0.7));
    }
  };
}
function grit(strength) {
  const t = ctx.currentTime, n = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  f.type = 'bandpass'; f.frequency.value = 2500 + Math.random() * 2000; f.Q.value = 3; env(g, t, 0.002, 0.12 * strength, 0.04);
  n.connect(f).connect(g).connect(master); n.start(t, Math.random()); n.stop(t + 0.07);
}

// Pouring: filtered noise with a bubbling wobble; the resonance rises as the
// vessel fills (the sound of a glass filling up). update(rate 0..1, fill 0..1).
export function createPour(low = false) {
  if (!ctx) return { update() {}, stop() {} };
  const out = ctx.createGain(); out.gain.value = 0.0001; out.connect(master);
  const n = noise(true), bp = ctx.createBiquadFilter(), bp2 = ctx.createBiquadFilter();
  bp.type = 'bandpass'; bp.Q.value = 6; bp.frequency.value = low ? 380 : 520; bp2.type = 'lowpass'; bp2.frequency.value = 2200;
  const lfo = ctx.createOscillator(), lfoG = ctx.createGain(); lfo.type = 'triangle'; lfo.frequency.value = 11; lfoG.gain.value = 120; lfo.connect(lfoG).connect(bp.frequency);
  n.connect(bp).connect(bp2).connect(out); n.start(); lfo.start();
  let stopped = false;
  return {
    update(rate, fill) {
      if (stopped) return; const t = ctx.currentTime;
      out.gain.setTargetAtTime(rate > 0.01 ? 0.12 + rate * 0.35 : 0.0001, t, 0.06);
      bp.frequency.setTargetAtTime((low ? 340 : 460) + fill * (low ? 380 : 900), t, 0.1);
      lfo.frequency.setTargetAtTime(8 + Math.random() * 6, t, 0.2);
    },
    stop() { if (stopped) return; stopped = true; const t = ctx.currentTime; out.gain.setTargetAtTime(0.0001, t, 0.08); n.stop(t + 0.5); lfo.stop(t + 0.5); }
  };
}

// Short, cute finishing jingle.
export function jingle(perfect = true) {
  if (!ctx) return; const t0 = ctx.currentTime + 0.02;
  const notes = perfect ? [1046.5, 1318.5, 1568, 2093] : [880, 1108.7, 1318.5];
  notes.forEach((f, i) => {
    const t = t0 + i * 0.09, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f;
    env(g, t, 0.006, 0.16, 0.32); o.connect(g).connect(master); o.start(t); o.stop(t + 0.45);
    const s = ctx.createOscillator(), sg = ctx.createGain(); s.type = 'sine'; s.frequency.value = f * 2; env(sg, t, 0.004, 0.05, 0.2); s.connect(sg).connect(master); s.start(t); s.stop(t + 0.3);
  });
}

export function sparkle() {
  if (!ctx) return; const t = ctx.currentTime;
  for (let i = 0; i < 5; i++) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = 2400 + Math.random() * 2600; env(g, t + i * 0.05, 0.003, 0.04, 0.12); o.connect(g).connect(master); o.start(t + i * 0.05); o.stop(t + i * 0.05 + 0.2); }
}
