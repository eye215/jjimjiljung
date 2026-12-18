// Web Audio로 직접 합성하는 효과음(외부 음원 파일 없음). 첫 터치/클릭 때 unlock()을 불러야 소리가 납니다.

export function createAudio() {
  let ctx = null, master = null, verb = null, whirGain = null, whirFilter = null;
  const loops = {};
  let muted = false;
  try { muted = localStorage.getItem('capsule-draw:muted') === '1'; } catch { /* noop */ }
  let lastTock = 0;

  function unlock() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9;
    master.connect(comp).connect(ctx.destination);
    verb = ctx.createConvolver(); verb.buffer = impulse(2.6, 2.4);
    const wet = ctx.createGain(); wet.gain.value = 0.55; verb.connect(wet).connect(master);
    // 손잡이 회전음: 계속 도는 필터 노이즈, 회전 속도에 따라 볼륨만 바뀜
    const src = ctx.createBufferSource(); src.buffer = noiseBuffer(2); src.loop = true;
    whirFilter = ctx.createBiquadFilter(); whirFilter.type = 'bandpass'; whirFilter.frequency.value = 520; whirFilter.Q.value = 2.2;
    whirGain = ctx.createGain(); whirGain.gain.value = 0;
    src.connect(whirFilter).connect(whirGain).connect(master); src.start();
    // 체험용 연속음: 제형 바르기(촉촉한 미끄러짐), 티슈 닦기(사각사각), 시계 가속 등
    const mkLoop = (name, type, freq, q) => {
      const n = ctx.createBufferSource(); n.buffer = noiseBuffer(2.5); n.loop = true;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0; n.connect(f).connect(g).connect(master); n.start();
      loops[name] = { f, g, base: freq };
    };
    mkLoop('glide', 'bandpass', 900, 0.9); mkLoop('wipe', 'bandpass', 3200, 0.7); mkLoop('rustle', 'highpass', 2400, 0.5);
  }

  function impulse(seconds, decay) {
    const len = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return buf;
  }
  function noiseBuffer(seconds) {
    const len = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }
  const ready = () => ctx && ctx.state === 'running' && !muted;

  const fin = (...v) => v.every(x => x == null || Number.isFinite(x));
  function tone({ freq = 440, to = null, type = 'sine', at = 0, dur = 0.2, vol = 0.2, attack = 0.004, wet = 0, detune = 0 }) {
    if (!fin(freq, to, at, dur, vol) || vol <= 0) return;
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.detune.value = detune;
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master); if (wet) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w).connect(verb); }
    o.start(t); o.stop(t + dur + 0.05);
  }
  function noise({ at = 0, dur = 0.1, vol = 0.2, type = 'bandpass', freq = 1200, q = 1, to = null, wet = 0 }) {
    if (!fin(freq, to, at, dur, vol, q) || vol <= 0) return;
    const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuffer(dur + 0.05); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(master); if (wet) { const w = ctx.createGain(); w.gain.value = wet; g.connect(w).connect(verb); }
    s.start(t); s.stop(t + dur + 0.05);
  }

  const sfx = {
    pickCoin() { if (!ready()) return; tone({ freq: 1900, dur: 0.08, vol: 0.06 }); tone({ freq: 2850, at: 0.02, dur: 0.06, vol: 0.04 }); },
    coinInsert() {
      if (!ready()) return;
      tone({ freq: 2093, dur: 0.22, vol: 0.14 }); tone({ freq: 3140, dur: 0.16, vol: 0.07 });
      tone({ freq: 1760, at: 0.09, dur: 0.18, vol: 0.1 }); noise({ at: 0.02, dur: 0.06, vol: 0.06, freq: 5200, q: 3 });
      // 기계 안으로 떨어지는 소리
      tone({ freq: 1400, at: 0.26, dur: 0.06, vol: 0.06 }); tone({ freq: 1250, at: 0.34, dur: 0.05, vol: 0.05 });
      tone({ freq: 190, to: 120, at: 0.42, dur: 0.18, vol: 0.18 }); noise({ at: 0.42, dur: 0.12, vol: 0.08, type: 'lowpass', freq: 700 });
    },
    powerOn() {
      if (!ready()) return;
      [1046.5, 1318.5, 1568, 2093].forEach((f, i) => tone({ freq: f, type: 'triangle', at: 0.55 + i * 0.075, dur: 0.35, vol: 0.09, wet: 0.4 }));
    },
    click(strength = 1) {
      if (!ready()) return;
      noise({ dur: 0.025, vol: 0.12 * strength, freq: 3600, q: 4 });
      tone({ freq: 880 + Math.random() * 60, dur: 0.035, vol: 0.07 * strength, type: 'square' });
      tone({ freq: 240, dur: 0.05, vol: 0.06 * strength });
    },
    whir(speed) { // speed: rad/s
      if (!ctx || !whirGain) return;
      const v = muted ? 0 : Math.min(0.16, Math.abs(speed) * 0.03);
      whirGain.gain.setTargetAtTime(v, ctx.currentTime, 0.05);
      whirFilter.frequency.setTargetAtTime(420 + Math.min(900, Math.abs(speed) * 120), ctx.currentTime, 0.08);
    },
    tock(strength) { // 돔 안 캡슐끼리 부딪히는 소리
      if (!ready()) return; const now = ctx.currentTime; if (now - lastTock < 0.035) return; lastTock = now;
      tone({ freq: 700 + Math.random() * 500, dur: 0.05, vol: Math.min(0.08, 0.02 + strength * 0.05), type: 'sine' });
    },
    clunk() {
      if (!ready()) return;
      tone({ freq: 150, to: 80, dur: 0.22, vol: 0.28 }); noise({ dur: 0.1, vol: 0.12, type: 'lowpass', freq: 900 });
      tone({ freq: 620, at: 0.08, dur: 0.06, vol: 0.08, type: 'square' });
    },
    roll(seconds) {
      if (!ready()) return;
      const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      s.buffer = noiseBuffer(seconds + 0.2); f.type = 'lowpass'; f.frequency.value = 520;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.08); g.gain.setValueAtTime(0.12, t + seconds * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      lfo.frequency.setValueAtTime(22, t); lfo.frequency.linearRampToValueAtTime(9, t + seconds); lg.gain.value = 0.06;
      lfo.connect(lg).connect(g.gain); s.connect(f).connect(g).connect(master);
      s.start(t); s.stop(t + seconds + 0.1); lfo.start(t); lfo.stop(t + seconds + 0.1);
    },
    flap() { if (!ready()) return; tone({ freq: 520, to: 360, dur: 0.12, vol: 0.06, type: 'triangle' }); },
    bounce(strength) {
      if (!ready()) return;
      tone({ freq: 260, to: 520 + strength * 200, dur: 0.16, vol: 0.1 + strength * 0.14, type: 'sine' });
      tone({ freq: 130, dur: 0.08, vol: 0.08 + strength * 0.1 });
    },
    sparkle() {
      if (!ready()) return;
      const notes = [1568, 1760, 2093, 2349, 2637, 3136];
      tone({ freq: notes[Math.floor(Math.random() * notes.length)], type: 'sine', dur: 0.5, vol: 0.035, wet: 0.7 });
    },
    creak(amount) {
      if (!ready()) return;
      noise({ dur: 0.05, vol: 0.05 + amount * 0.05, freq: 1500 + Math.random() * 1400, q: 9 });
    },
    pop() {
      if (!ready()) return;
      tone({ freq: 980, to: 210, dur: 0.16, vol: 0.32 }); noise({ dur: 0.12, vol: 0.18, type: 'highpass', freq: 2400 });
      tone({ freq: 2637, at: 0.05, dur: 0.6, vol: 0.08, type: 'triangle', wet: 0.6 });
    },
    reveal(chord = [523.25, 659.25, 783.99, 987.77]) {
      if (!ready()) return;
      chord.forEach((f, i) => {
        tone({ freq: f / 2, type: 'sine', at: 0.05, dur: 3.4, vol: 0.05, attack: 0.6, wet: 0.8, detune: -6 });
        tone({ freq: f, type: 'triangle', at: 0.08 + i * 0.02, dur: 3.2, vol: 0.035, attack: 0.7, wet: 0.9, detune: 7 });
        tone({ freq: f * 2, type: 'sine', at: 0.25 + i * 0.13, dur: 1.4, vol: 0.05, wet: 0.9 });
      });
      [0, 1, 2, 3, 2, 1].forEach((n, i) => tone({ freq: chord[n] * 4, at: 0.8 + i * 0.11, dur: 0.6, vol: 0.025, wet: 1 }));
    },
    // ---- 화장대 체험 ----
    loop(name, level, pitch = 1) {
      const l = loops[name]; if (!l) return;
      if (!Number.isFinite(level)) level = 0; if (!Number.isFinite(pitch)) pitch = 1;
      l.g.gain.setTargetAtTime(muted ? 0 : Math.max(0, Math.min(0.25, level)), ctx.currentTime, 0.06);
      l.f.frequency.setTargetAtTime(l.base * pitch, ctx.currentTime, 0.08);
    },
    tear(strength = 1) { // 포장지 찢는 소리: 짧은 노이즈 알갱이 여러 개
      if (!ready()) return;
      for (let i = 0; i < 5; i++) noise({ at: i * 0.012 + Math.random() * 0.01, dur: 0.02 + Math.random() * 0.03, vol: 0.05 + strength * 0.06, freq: 1800 + Math.random() * 3500, q: 1.5 });
    },
    rip(level = 0.5) { // 길게 찢기는 종이: 거친 대역 노이즈 + 섬유 끊기는 딱딱 소리
      if (!ready()) return;
      noise({ dur: 0.07 + level * 0.06, vol: 0.05 + level * 0.09, type: 'bandpass', freq: 1500 + Math.random() * 2200, q: 0.9 });
      for (let i = 0; i < 3; i++) noise({ at: Math.random() * 0.06, dur: 0.008, vol: 0.05 + level * 0.06, type: 'highpass', freq: 3500 + Math.random() * 3000, q: 0.7 });
    },
    satin(amount = 0.5) { if (!ready()) return; noise({ dur: 0.09, vol: 0.02 + amount * 0.035, type: 'bandpass', freq: 2600 + amount * 1800, q: 2.5 }); },
    untie() { // 매듭이 스르륵 풀림
      if (!ready()) return;
      noise({ dur: 0.5, vol: 0.09, type: 'bandpass', freq: 1800, to: 5200, q: 1.6 });
      tone({ freq: 660, to: 990, at: 0.05, dur: 0.25, vol: 0.05, type: 'triangle', wet: 0.4 });
    },
    paperFall(i = 0) { if (!ready()) return; noise({ at: i * 0.03, dur: 0.22, vol: 0.06, type: 'bandpass', freq: 900 + Math.random() * 700, to: 500, q: 0.8 }); },
    unwrapDone() { if (!ready()) return; noise({ dur: 0.45, vol: 0.12, type: 'bandpass', freq: 2600, to: 900, q: 0.8 }); tone({ freq: 880, to: 1320, at: 0.15, dur: 0.3, vol: 0.05, type: 'triangle', wet: 0.5 }); },
    lidCreak(amount) { if (!ready()) return; noise({ dur: 0.06, vol: 0.03 + amount * 0.04, freq: 600 + amount * 500, q: 6 }); },
    boxOpen() { // 종이 상자 뚜껑이 '폭' 열리는 공기 소리
      if (!ready()) return;
      tone({ freq: 120, to: 70, dur: 0.25, vol: 0.18 }); noise({ dur: 0.3, vol: 0.1, type: 'lowpass', freq: 900, to: 300 });
      noise({ at: 0.05, dur: 0.35, vol: 0.05, type: 'bandpass', freq: 3000, q: 0.6 });
    },
    boxClose() { if (!ready()) return; tone({ freq: 140, to: 90, dur: 0.12, vol: 0.12 }); noise({ dur: 0.08, vol: 0.05, type: 'lowpass', freq: 700 }); },
    lift() { if (!ready()) return; noise({ dur: 0.25, vol: 0.06, type: 'bandpass', freq: 2200, to: 4200, q: 0.7 }); tone({ freq: 520, to: 780, dur: 0.18, vol: 0.05, type: 'triangle' }); },
    place() { if (!ready()) return; tone({ freq: 300, dur: 0.07, vol: 0.12, type: 'sine' }); tone({ freq: 1200, dur: 0.04, vol: 0.04, type: 'triangle' }); },
    thread() { // 뚜껑 나사산 딸깍
      if (!ready()) return;
      noise({ dur: 0.018, vol: 0.06, freq: 2600 + Math.random() * 600, q: 5 }); tone({ freq: 420 + Math.random() * 40, dur: 0.03, vol: 0.03, type: 'triangle' });
    },
    sealPop() { if (!ready()) return; tone({ freq: 620, to: 1500, dur: 0.09, vol: 0.18 }); noise({ dur: 0.06, vol: 0.06, type: 'highpass', freq: 3000 }); tone({ freq: 1760, at: 0.1, dur: 0.5, vol: 0.04, type: 'sine', wet: 0.7 }); },
    squish(amount = 0.5) { // 말랑한 제형을 누르는 소리
      if (!ready()) return;
      const f = 180 + Math.random() * 80;
      tone({ freq: f, to: f * 0.6, dur: 0.12, vol: 0.06 + amount * 0.05, type: 'sine' });
      noise({ dur: 0.08, vol: 0.03 + amount * 0.03, type: 'lowpass', freq: 600 + Math.random() * 300 });
    },
    stretch(amount) { if (!ready()) return; tone({ freq: 200 + amount * 500, dur: 0.06, vol: 0.025, type: 'sine' }); },
    snap() { // 늘어난 제형이 톡 끊어짐
      if (!ready()) return;
      tone({ freq: 900, to: 260, dur: 0.12, vol: 0.16 }); tone({ freq: 420, to: 640, at: 0.06, dur: 0.16, vol: 0.08, type: 'sine' });
      noise({ dur: 0.05, vol: 0.05, type: 'lowpass', freq: 1200 });
    },
    applyDone() { if (!ready()) return; [1318.5, 1568, 2093].forEach((f, i) => tone({ freq: f, at: i * 0.09, dur: 0.5, vol: 0.06, type: 'triangle', wet: 0.6 })); },
    night() { // 잔잔한 자장가 화음
      if (!ready()) return;
      [261.63, 329.63, 392, 493.88].forEach((f, i) => tone({ freq: f, at: i * 0.05, dur: 2.4, vol: 0.04, attack: 0.5, type: 'sine', wet: 0.9 }));
      [784, 659.25, 587.33, 523.25].forEach((f, i) => tone({ freq: f * 2, at: 0.5 + i * 0.32, dur: 0.9, vol: 0.03, wet: 1 }));
    },
    tick(rate = 1) { if (!ready()) return; noise({ dur: 0.012, vol: 0.04, freq: 4200, q: 6 }); tone({ freq: 1900 * rate, dur: 0.02, vol: 0.015, type: 'square' }); },
    morning() { // 햇살 + 새소리 흉내
      if (!ready()) return;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone({ freq: f, at: i * 0.12, dur: 1.6, vol: 0.05, attack: 0.08, type: 'triangle', wet: 0.6 }));
      for (let i = 0; i < 3; i++) { const t = 0.7 + i * 0.28; tone({ freq: 3200, to: 4200, at: t, dur: 0.07, vol: 0.03 }); tone({ freq: 3600, to: 2900, at: t + 0.08, dur: 0.08, vol: 0.025 }); }
    },
    clean() { if (!ready()) return; [1568, 2093, 2637, 3136].forEach((f, i) => tone({ freq: f, at: i * 0.07, dur: 0.7, vol: 0.04, type: 'sine', wet: 0.8 })); },
    footPop(i = 0) {
      if (!ready()) return;
      const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
      const f = scale[i % scale.length];
      tone({ freq: f * 0.5, to: f, dur: 0.12, vol: 0.08, type: 'sine' }); tone({ freq: f * 2, at: 0.03, dur: 0.25, vol: 0.025, type: 'triangle', wet: 0.5 });
    },
    tap() { if (!ready()) return; tone({ freq: 1320, dur: 0.05, vol: 0.05, type: 'triangle' }); },
    deny() { if (!ready()) return; tone({ freq: 300, to: 220, dur: 0.14, vol: 0.08, type: 'triangle' }); }
  };

  return {
    unlock,
    sfx,
    get muted() { return muted; },
    setMuted(v) {
      muted = !!v;
      try { localStorage.setItem('capsule-draw:muted', muted ? '1' : '0'); } catch { /* noop */ }
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.03);
      if (muted && whirGain) whirGain.gain.value = 0;
      if (muted) Object.values(loops).forEach(l => { l.g.gain.value = 0; });
    }
  };
}
