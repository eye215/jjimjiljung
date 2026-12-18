// Tracking results → a character pose (pure math, no DOM / three.js, so it is unit-testable).
// Character frame: x = the character's left, y = up, z = forward (towards the camera).
// "Mirror" (default) makes the character move like a mirror image of the user, matching the
// mirrored selfie preview: the user's left hand drives the character's right hand.

// One Euro filter: smooth when still, responsive when moving fast (Casiez et al. 2012).
export class OneEuro {
  constructor(minCutoff = 1.2, beta = .02, dCutoff = 1) { Object.assign(this, { minCutoff, beta, dCutoff }); this.x = null; this.dx = 0; this.t = 0; }
  static alpha(cutoff, dt) { const r = 2 * Math.PI * cutoff * dt; return r / (r + 1); }
  filter(value, t) {
    if (this.x === null || !(t > this.t)) { this.x = value; this.t = t; return value; }
    const dt = Math.min(.5, t - this.t); this.t = t;
    const dx = (value - this.x) / dt; this.dx += OneEuro.alpha(this.dCutoff, dt) * (dx - this.dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += OneEuro.alpha(cutoff, dt) * (value - this.x); return this.x;
  }
  reset() { this.x = null; this.dx = 0; }
}
class Euro3 {
  constructor(...a) { this.f = [new OneEuro(...a), new OneEuro(...a), new OneEuro(...a)]; }
  filter(v, t) { return [this.f[0].filter(v[0], t), this.f[1].filter(v[1], t), this.f[2].filter(v[2], t)]; }
  reset() { this.f.forEach(f => f.reset()); }
}

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const P = { nose: 0, lShoulder: 11, rShoulder: 12, lElbow: 13, rElbow: 14, lWrist: 15, rWrist: 16, lHip: 23, rHip: 24 };

// Joint limits for a chibi body: the upper arm never swings behind the torso or through it,
// and the elbow folds at most `maxBend`.
export function limitArm(side, upper, fore, limits) {
  let u = [...upper];
  if (u[2] < limits.minArmZ) {
    // Keep the arm's sideways/vertical heading (straight back → down) and set z to the limit.
    const h = Math.hypot(u[0], u[1]), k = Math.sqrt(1 - limits.minArmZ ** 2);
    u = h > 1e-3 ? [u[0] / h * k, u[1] / h * k, limits.minArmZ] : [0, -k, limits.minArmZ];
  }
  // side 0 = the character's left arm (+x side): keep it from crossing far over the chest.
  const inward = side === 0 ? -u[0] : u[0];
  if (inward > .35 && u[1] < .6) { const k = .35; u[0] = side === 0 ? -k : k; }
  u = norm(u);
  // Chibi proportions: a raised arm is lowered to maxArmUp and swung out to the side, and the
  // forearm is turned up by the same amount so the hand still ends up high (beside the head).
  if (limits.maxArmUp !== undefined && u[1] > limits.maxArmUp) {
    const lift = Math.asin(clamp(u[1], -1, 1)) - Math.asin(limits.maxArmUp);
    const flat = Math.hypot(u[0], u[2]), out = side === 0 ? 1 : -1;
    const horiz = flat > .2 ? [u[0] / flat, u[2] / flat] : [out, 0];
    const c = Math.sqrt(1 - limits.maxArmUp ** 2);
    u = norm([horiz[0] * c, limits.maxArmUp, horiz[1] * c]);
    const f = norm(fore); const fy = Math.min(1, Math.sin(Math.min(Math.PI / 2, Math.asin(clamp(f[1], -1, 1)) + lift)));
    const fflat = Math.hypot(f[0], f[2]) || 1, fc = Math.sqrt(1 - fy * fy);
    fore = [f[0] / fflat * fc, fy, f[2] / fflat * fc];
  }
  let f = norm(fore);
  const bend = Math.acos(clamp(dot(u, f), -1, 1));
  if (bend > limits.maxBend) {
    // Rotate the forearm back to maxBend from the upper arm, in their shared plane (folded
    // straight back on itself, the plane is chosen to fold the hand forward / up).
    const d = dot(u, f); let w = [f[0] - d * u[0], f[1] - d * u[1], f[2] - d * u[2]];
    if (len(w) < 1e-3) { const ref = Math.abs(u[2]) < .9 ? [0, 0, 1] : [0, 1, 0]; const e = dot(u, ref); w = [ref[0] - e * u[0], ref[1] - e * u[1], ref[2] - e * u[2]]; }
    w = norm(w); const c = Math.cos(limits.maxBend), sn = Math.sin(limits.maxBend);
    f = norm([u[0] * c + w[0] * sn, u[1] * c + w[1] * sn, u[2] * c + w[2] * sn]);
  }
  return { upper: u, fore: f };
}

export function createRetargeter(brand) {
  const limits = brand.bones.limits;
  const head = { yaw: new OneEuro(1, .05), pitch: new OneEuro(1, .05), roll: new OneEuro(1, .05) };
  const spine = { yaw: new OneEuro(.8, .03), roll: new OneEuro(.8, .03) };
  const arms = [0, 1].map(() => ({ upper: new Euro3(1.5, .4), fore: new Euro3(1.5, .4) }));
  const face = { smile: new OneEuro(2, .1), jaw: new OneEuro(2.5, .1), pucker: new OneEuro(2, .1), blinkL: new OneEuro(4, .2), blinkR: new OneEuro(4, .2) };
  const wristHistory = [[], []];
  const state = { expression: 'normal', exprSince: 0 };

  // Returns { head, spine, arms[2], expression, gesture } or nulls for what is not visible.
  function solve(latest, { mirror = true, now = performance.now() / 1000 } = {}) {
    const out = { head: null, spine: null, arms: [null, null], expression: null, gesture: null, wink: false };
    const s = mirror ? -1 : 1;
    const f = latest.face;
    if (f) {
      out.head = {
        yaw: clamp(head.yaw.filter(s * f.yaw, now), -limits.yaw, limits.yaw),
        pitch: clamp(head.pitch.filter(f.pitch, now), -limits.pitch, limits.pitch),
        roll: clamp(head.roll.filter(s * f.roll, now), -limits.roll, limits.roll)
      };
      const v = { smile: face.smile.filter(f.smile, now), jaw: face.jaw.filter(f.jaw, now), pucker: face.pucker.filter(f.pucker, now), blinkL: face.blinkL.filter(f.blinkL, now), blinkR: face.blinkR.filter(f.blinkR, now) };
      const next = classifyExpression(v);
      // Hysteresis: an expression must hold ~120 ms before it shows (no flicker on noise).
      if (next.id !== state.pending) { state.pending = next.id; state.exprSince = now; }
      if (now - state.exprSince > .12) state.expression = next.id;
      out.expression = state.expression; out.wink = state.expression === 'wink';
      out.faceValues = v;
    } else { Object.values(head).forEach(x => x.reset()); state.pending = null; }

    const p = latest.pose;
    if (p) {
      // MediaPipe world landmarks: metres, origin between the hips, x → image right, y down,
      // z smaller = closer to the camera. Map into the character frame.
      const pt = i => { const w = p.world[i]; return [s * w.x, -w.y, -w.z]; };
      const vis = i => p.world[i].v;
      // Which landmark side drives the character's left (0) / right (1) arm.
      const sides = mirror ? [['r', 12, 14, 16], ['l', 11, 13, 15]] : [['l', 11, 13, 15], ['r', 12, 14, 16]];
      const sh = [pt(sides[0][1]), pt(sides[1][1])];
      if (vis(11) > .5 && vis(12) > .5) {
        const across = sub(sh[0], sh[1]); // character's right shoulder → left shoulder
        out.spine = {
          roll: clamp(spine.roll.filter(Math.atan2(across[1], across[0]), now), -limits.spineRoll, limits.spineRoll),
          yaw: clamp(spine.yaw.filter(Math.atan2(-across[2], across[0]), now), -limits.spineYaw, limits.spineYaw)
        };
      }
      sides.forEach(([, si, ei, wi], k) => {
        if (vis(si) < .5 || vis(ei) < .5 || vis(wi) < .35) { arms[k].upper.reset(); arms[k].fore.reset(); wristHistory[k].length = 0; return; }
        const upper = norm(sub(pt(ei), pt(si))), fore = norm(sub(pt(wi), pt(ei)));
        const lim = limitArm(k, upper, fore, limits);
        out.arms[k] = { upper: norm(arms[k].upper.filter(lim.upper, now)), fore: norm(arms[k].fore.filter(lim.fore, now)) };
        const hist = wristHistory[k]; hist.push([now, p.image[wi].x, p.image[wi].y]); while (hist.length && now - hist[0][0] > 1.2) hist.shift();
      });
      out.gesture = poseGesture(p, latest.face, wristHistory, now);
    } else { arms.forEach(a => { a.upper.reset(); a.fore.reset(); }); spine.yaw.reset(); spine.roll.reset(); }

    const hands = latest.hands;
    if (!out.gesture && hands?.length) out.gesture = handGesture(hands, latest.face);
    return out;
  }
  return { solve, state };
}

export function classifyExpression(v) {
  const closedL = v.blinkL > .5, closedR = v.blinkR > .5;
  if (v.jaw > .35 && v.smile > .35) return { id: 'laugh' };
  if (v.jaw > .4) return { id: 'surprise' };
  if (v.pucker > .55) return { id: 'kiss' };
  if (closedL !== closedR && Math.abs(v.blinkL - v.blinkR) > .35) return { id: 'wink' };
  if (closedL && closedR) return { id: 'sleepy' };
  if (v.smile > .45) return { id: 'smile' };
  return { id: 'normal' };
}

// Gestures read from the body: heart over the head, cheek heart, waving.
export function poseGesture(p, face, history, now) {
  const img = p.image, nose = img[0], lw = img[15], rw = img[16], ls = img[11], rs = img[12];
  const shoulderW = Math.abs(ls.x - rs.x) || .2;
  const top = face?.box ? face.box.y0 : nose.y - shoulderW * .6;
  if (lw.v > .5 && rw.v > .5) {
    if (lw.y < top && rw.y < top && Math.abs(lw.x - rw.x) < shoulderW * .9) return 'HeadHeart';
    if (face?.box) {
      const b = face.box, nearCheek = w => Math.abs(w.y - (b.cy + b.h * .15)) < b.h * .55 && Math.abs(w.x - b.cx) < b.w * 1.1;
      if (nearCheek(lw) && nearCheek(rw)) return 'CheekHeart';
    }
  }
  for (const hist of history) {
    if (hist.length < 6 || now - hist[0][0] < .6) continue;
    const last = hist[hist.length - 1]; if (last[2] > ls.y) continue; // hand must be up
    let turns = 0, prev = 0;
    for (let i = 1; i < hist.length; i++) { const d = hist[i][1] - hist[i - 1][1]; if (Math.abs(d) < .006) continue; const sign = Math.sign(d); if (prev && sign !== prev) turns++; prev = sign; }
    const xs = hist.map(h => h[1]); if (turns >= 2 && Math.max(...xs) - Math.min(...xs) > shoulderW * .25) return 'Wave';
  }
  return null;
}

// Gestures read from the hands: MediaPipe's categories plus a finger-heart check.
export function handGesture(hands, face) {
  for (const h of hands) if (isFingerHeart(h.points)) return 'FingerHeart';
  if (hands.length === 2 && face?.box) {
    const b = face.box, near = h => Math.abs(h.points[0].y - b.cy) < b.h * .8 && Math.abs(h.points[0].x - b.cx) < b.w * 1.3;
    if (near(hands[0]) && near(hands[1])) return 'CheekHeart';
  }
  const named = hands.find(h => h.gesture && h.gesture !== 'None');
  return named ? named.gesture : null;
}
export function isFingerHeart(pts) {
  if (!pts || pts.length < 21) return false;
  const d = (a, b) => Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y);
  const size = d(0, 9) || .1;
  const curled = [12, 16, 20].every((tip, i) => d(tip, 0) < d([10, 14, 18][i], 0) * 1.05);
  return d(4, 8) < size * .35 && curled && d(8, 5) > size * .45;
}
