// Soft synthesized sounds (no audio files, no microphone). Shared by all minigames so the
// whole popup sounds like one toy box. Starts on the first tap (browser autoplay rules).
export function createSounds() {
  let ctx = null, master = null, muted = false;
  const ensure = () => {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      ctx = new AC(); master = ctx.createGain(); master.gain.value = .55;
      // Gentle low-pass keeps every sound round and soft.
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200; master.connect(lp); lp.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  };
  const tone = (freq, { type = 'sine', at = 0, dur = .15, vol = .3, slide = 0, attack = .005 } = {}) => {
    const c = ensure(); if (!c || muted) return;
    const t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(.0008, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + .02);
  };
  const noise = ({ at = 0, dur = .08, vol = .12, freq = 1800 } = {}) => {
    const c = ensure(); if (!c || muted) return;
    const t = c.currentTime + at, len = Math.ceil(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = .8; g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(master); s.start(t);
  };
  const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  const note = (base, step) => base * 2 ** (PENTA[Math.min(step, PENTA.length - 1)] / 12);
  return {
    unlock: ensure,
    set muted(v) { muted = !!v; }, get muted() { return muted; },
    // Bubbly "pop" when a fruit comes off; pitch climbs with the combo.
    pop(combo = 1) { const f = note(520, combo - 1); tone(f, { type: 'sine', dur: .12, vol: .32, slide: 1.9 }); tone(f * 2, { type: 'triangle', at: .03, dur: .1, vol: .08 }); noise({ dur: .05, vol: .05, freq: 2600 }); },
    // Squishy stretch just before the pop.
    stretch() { tone(240, { type: 'sine', dur: .14, vol: .12, slide: 1.6, attack: .03 }); },
    // Soft landing in the basket.
    plop() { tone(300, { type: 'sine', dur: .1, vol: .22, slide: .6 }); noise({ dur: .06, vol: .05, freq: 900 }); },
    // "Not yet!" wobble for unripe fruit.
    boing() { tone(190, { type: 'sine', dur: .28, vol: .2, slide: 1.3, attack: .01 }); tone(380, { type: 'sine', at: .02, dur: .18, vol: .05, slide: .8 }); },
    sparkle(level = 1) { for (let i = 0; i < 2 + level; i++) tone(note(1320, i * 2), { type: 'triangle', at: i * .045, dur: .16, vol: .06 }); },
    combo(n) { for (let i = 0; i < 3; i++) tone(note(660, n + i), { type: 'triangle', at: i * .06, dur: .14, vol: .09 }); },
    tick(urgent = false) { tone(urgent ? 990 : 760, { type: 'sine', dur: .06, vol: .1 }); },
    start() { [0, 1, 2].forEach(i => tone(note(523, i * 2), { type: 'triangle', at: i * .09, dur: .16, vol: .14 })); },
    count(n) { tone(n ? 620 : 930, { type: 'triangle', dur: n ? .14 : .3, vol: .16 }); },
    success() { [0, 2, 4, 5, 7].forEach((s, i) => tone(note(523, s), { type: 'triangle', at: i * .1, dur: .32, vol: .14 })); [0, 4].forEach(i => tone(note(1046, i), { type: 'sine', at: .55 + i * .03, dur: .6, vol: .06 })); },
    fail() { [4, 2, 0].forEach((s, i) => tone(note(440, s), { type: 'triangle', at: i * .14, dur: .28, vol: .12 })); }
  };
}
