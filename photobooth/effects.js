// 2D effects over the photo (hearts, sparkles, flash) plus small synthesized sounds.
// Particles live in normalised coordinates so the preview and the 1080×1440 photo match.
export function createEffects(brand) {
  const parts = []; let flash = 0;
  const rand = (a, b) => a + Math.random() * (b - a);
  function emit(kind, at = { x: .5, y: .4, r: .1 }, count = 10) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, Math.PI * 2), d = at.r * rand(.9, 1.8);
      parts.push({ kind, x: at.x + Math.cos(a) * d, y: at.y + Math.sin(a) * d * .8, vx: rand(-.02, .02), vy: kind === 'heart' ? rand(-.16, -.08) : rand(-.03, .03), life: 0, max: rand(1.1, 1.8), size: rand(.025, .05), spin: rand(-2, 2), hue: Math.random() });
    }
    if (parts.length > 160) parts.splice(0, parts.length - 160);
  }
  function update(dt) {
    flash = Math.max(0, flash - dt * 3);
    for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.life > p.max) parts.splice(i, 1); }
  }
  function draw(c, w, h, { withFlash = true } = {}) {
    for (const p of parts) {
      const t = p.life / p.max, alpha = t < .15 ? t / .15 : 1 - Math.max(0, (t - .6) / .4), s = p.size * w * (p.kind === 'sparkle' ? (.7 + .3 * Math.sin(p.life * 12)) : 1);
      c.save(); c.globalAlpha = Math.max(0, alpha); c.translate(p.x * w, p.y * h); c.rotate(p.spin * p.life * .3);
      if (p.kind === 'heart') brand.heart(c, 0, 0, s * .6, p.hue > .5 ? '#ff6f91' : '#ff9fb4');
      else star(c, s * .55, p.hue > .5 ? '#fff6a8' : '#ffffff');
      c.restore();
    }
    if (withFlash && flash > 0) { c.fillStyle = `rgba(255,255,255,${flash})`; c.fillRect(0, 0, w, h); }
  }
  return { emit, update, draw, flash() { flash = 1; }, get count() { return parts.length; }, clear() { parts.length = 0; } };
}
function star(c, r, color) {
  c.fillStyle = color; c.shadowColor = 'rgba(255,220,120,.9)'; c.shadowBlur = r; c.beginPath();
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, d = i % 2 ? r * .32 : r; c.lineTo(Math.cos(a) * d, Math.sin(a) * d); }
  c.closePath(); c.fill();
}

// Sounds are generated (no audio files, no microphone). Created on the first tap (iOS rule).
export function createSounds() {
  let ctx = null;
  const ensure = () => { if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (A) ctx = new A(); } if (ctx?.state === 'suspended') ctx.resume(); return ctx; };
  const tone = (freq, dur, type = 'sine', gain = .12, delay = 0) => {
    const a = ensure(); if (!a) return; const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur);
  };
  return {
    unlock: ensure,
    beep: (last = false) => tone(last ? 1320 : 880, .12, 'sine', .14),
    shutter() { const a = ensure(); if (!a) return; const n = a.sampleRate * .12, b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; const s = a.createBufferSource(), g = a.createGain(); g.gain.value = .35; s.buffer = b; s.connect(g).connect(a.destination); s.start(); },
    chime() { tone(1046, .25, 'triangle', .07); tone(1568, .3, 'triangle', .05, .07); },
    close() { ctx?.close(); ctx = null; }
  };
}
