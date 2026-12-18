// Top surface of everything piped into the cup, as a height grid in cup-local space.
// Cream beads stack on it, toppings/sprinkles/syrup sit on it, and screen taps are ray-marched against it
// (much cheaper than ray-casting thousands of cream triangles on a phone). No Three.js (unit tested).

export const NONE = -5;

export class HeightField {
  constructor({ size = 0.76, n = 84, base = 1.4, baseRadius = 0.57 } = {}) {
    Object.assign(this, { size, n, base, baseRadius });
    this.cell = (size * 2) / (n - 1);
    this.h = new Float32Array(n * n);
    this.reset();
  }

  reset() {
    const { n, size, cell, base, baseRadius } = this;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = -size + i * cell, z = -size + j * cell;
      this.h[j * n + i] = Math.hypot(x, z) <= baseRadius ? base : NONE;
    }
    this.max = base;
  }

  at(i, j) { return i < 0 || j < 0 || i >= this.n || j >= this.n ? NONE : this.h[j * this.n + i]; }

  // Bilinear height; NONE outside the cup and the cream.
  sample(x, z) {
    const fx = (x + this.size) / this.cell, fz = (z + this.size) / this.cell;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    const a = this.at(i, j), b = this.at(i + 1, j), c = this.at(i, j + 1), d = this.at(i + 1, j + 1);
    if (a === NONE || b === NONE || c === NONE || d === NONE) {
      // Near an edge use the nearest real cell so the rim does not read as a cliff.
      const near = this.at(Math.round(fx), Math.round(fz));
      return near;
    }
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }

  // Highest point under a small disc (the bottom of a bead resting there).
  sampleMax(x, z, r) {
    let m = this.sample(x, z);
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; m = Math.max(m, this.sample(x + Math.cos(a) * r, z + Math.sin(a) * r)); }
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + 0.5; m = Math.max(m, this.sample(x + Math.cos(a) * r * 0.5, z + Math.sin(a) * r * 0.5)); }
    return m;
  }

  // Raises the surface with the top half of an ellipsoid bead centred at (x, y, z).
  stamp(x, y, z, r, top = 0.86) {
    const { n, size, cell } = this;
    const i0 = Math.max(0, Math.floor((x - r + size) / cell)), i1 = Math.min(n - 1, Math.ceil((x + r + size) / cell));
    const j0 = Math.max(0, Math.floor((z - r + size) / cell)), j1 = Math.min(n - 1, Math.ceil((z + r + size) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = -size + i * cell - x, dz = -size + j * cell - z, q = 1 - (dx * dx + dz * dz) / (r * r);
      if (q <= 0) continue;
      const hy = y + r * top * Math.sqrt(q), k = j * n + i;
      if (hy > this.h[k]) { this.h[k] = hy; if (hy > this.max) this.max = hy; }
    }
  }

  // Surface normal from central differences.
  normal(x, z) {
    const e = this.cell * 1.5, c = this.sample(x, z);
    const pick = (px, pz) => { const v = this.sample(px, pz); return v === NONE ? c : v; };
    const nx = pick(x - e, z) - pick(x + e, z), nz = pick(x, z - e) - pick(x, z + e), ny = 2 * e;
    const l = Math.hypot(nx, ny, nz) || 1;
    return [nx / l, ny / l, nz / l];
  }

  // First hit of a ray (cup-local) with the surface, or null.
  raycast(o, d, maxT = 40) {
    const lo = this.base - 0.02, hi = this.max + 0.02;
    // Clip to the slab the surface lives in, and to the grid square.
    let t0 = 0, t1 = maxT;
    const clip = (p, v, a, b) => {
      if (Math.abs(v) < 1e-9) return p >= a && p <= b;
      let ta = (a - p) / v, tb = (b - p) / v; if (ta > tb) [ta, tb] = [tb, ta];
      t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); return t0 <= t1;
    };
    if (!clip(o[1], d[1], lo, hi) || !clip(o[0], d[0], -this.size, this.size) || !clip(o[2], d[2], -this.size, this.size)) return null;
    const step = this.cell * 0.6;
    let prev = t0;
    for (let t = t0; t <= t1 + step; t += step) {
      const tt = Math.min(t, t1), x = o[0] + d[0] * tt, y = o[1] + d[1] * tt, z = o[2] + d[2] * tt;
      const h = this.sample(x, z);
      if (h !== NONE && y <= h) {
        let a = prev, b = tt;
        for (let k = 0; k < 10; k++) {
          const m = (a + b) / 2, mx = o[0] + d[0] * m, mz = o[2] + d[2] * m, hm = this.sample(mx, mz);
          if (hm !== NONE && o[1] + d[1] * m <= hm) b = m; else a = m;
        }
        return { x: o[0] + d[0] * b, y: o[1] + d[1] * b, z: o[2] + d[2] * b, t: b };
      }
      prev = tt;
      if (tt >= t1) break;
    }
    return null;
  }
}

// Where the next cream bead goes: resting on what is already there.
export const BEAD = { r: 0.105, sink: 0.56, top: 0.86, lag: 9, spacing: 0.026 };

export function beadY(field, x, z, s = 1) {
  const r = BEAD.r * s;
  return field.sampleMax(x, z, r * 0.55) + r * BEAD.sink;
}

export function stampStroke(field, pts, from = 0, to = pts.length / 4) {
  for (let i = from; i < to; i++) {
    const s = pts[i * 4 + 3];
    if (s > 0.2) field.stamp(pts[i * 4], pts[i * 4 + 1], pts[i * 4 + 2], BEAD.r * s * 1.04, BEAD.top);
  }
}

// Classic soft-serve swirl around a centre, radius shrinking each turn so every ring rests on the last.
// Returns a generator of [x, z] points spaced `spacing` apart, plus progress (0..1).
export function* swirlPath(cx, cz, startR, spacing = BEAD.spacing) {
  const pitch = 0.085; // radius lost per turn
  let theta = 0, r = startR;
  const total = startR / pitch * Math.PI * 2;
  while (r > 0.012) {
    yield { x: cx + Math.cos(theta) * r, z: cz + Math.sin(theta) * r, progress: Math.min(1, theta / total), r };
    const dTheta = spacing / Math.max(r, 0.05);
    theta += dTheta; r -= pitch * dTheta / (Math.PI * 2);
  }
}
