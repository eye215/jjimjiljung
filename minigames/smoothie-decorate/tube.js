// Grows a tube mesh ring by ring along a path. Used for piped cream (star nozzle profile),
// syrup lines and straws. Buffers are allocated once per stroke and only the new rings are written,
// so piping stays cheap on phones.
import * as THREE from '../../vendor/three.module.min.js';

const indexCache = new Map();
function sharedIndex(maxRings, segs) {
  const key = maxRings + ':' + segs;
  if (indexCache.has(key)) return indexCache.get(key);
  const row = segs + 1, idx = new Uint32Array((maxRings - 1) * segs * 6);
  let k = 0;
  for (let r = 0; r < maxRings - 1; r++) for (let s = 0; s < segs; s++) {
    const a = r * row + s, b = a + 1, c = a + row, d = c + 1;
    idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d;
  }
  const attr = new THREE.BufferAttribute(idx, 1);
  indexCache.set(key, attr);
  return attr;
}

const UP = new THREE.Vector3(0, 1, 0);

// profile(phi, ring) -> [x, y] in the ring plane (x = side, y = up), already scaled.
// color(phi, ring, out) fills out.r/g/b. ring = { i, s, u } (index, scale, path length).
export class Tube {
  constructor({ maxRings, segs, profile, color, material, uvScale = 1 }) {
    Object.assign(this, { maxRings, segs, profile, color, uvScale });
    const verts = maxRings * (segs + 1);
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(verts * 3); this.nor = new Float32Array(verts * 3); this.col = new Float32Array(verts * 3); this.uv = new Float32Array(verts * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(sharedIndex(maxRings, segs));
    g.setDrawRange(0, 0);
    this.geometry = g;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.pts = []; // [x, y, z, s] per ring
    this.side = []; this.len = [0];
    this.written = 0;
  }

  get count() { return this.pts.length; }

  // Appends rings; rewrites the previous ring too because its direction now knows the next point.
  push(x, y, z, s) {
    if (this.pts.length >= this.maxRings) return false;
    const n = this.pts.length;
    if (n) { const p = this.pts[n - 1]; this.len.push(this.len[n - 1] + Math.hypot(x - p[0], y - p[1], z - p[2])); }
    this.pts.push([x, y, z, s]);
    return true;
  }

  setAll(flat) {
    this.pts = []; this.len = [0]; this.side = []; this.written = 0;
    for (let i = 0; i + 3 < flat.length; i += 4) this.push(flat[i], flat[i + 1], flat[i + 2], flat[i + 3]);
    this.update(true);
  }

  update(all = false) {
    const n = this.pts.length;
    if (n < 2) { this.geometry.setDrawRange(0, 0); return; }
    const from = all ? 0 : Math.max(0, this.written - 2);
    for (let i = from; i < n; i++) this.writeRing(i);
    this.written = n;
    const g = this.geometry;
    for (const name of ['position', 'normal', 'color', 'uv']) {
      // Ranges pile up until three.js uploads them (and clears them) at the next render,
      // so several updates between two frames are all uploaded.
      const a = g.attributes[name];
      const row = (this.segs + 1) * a.itemSize;
      a.addUpdateRange(from * row, (n - from) * row);
      a.needsUpdate = true;
    }
    g.setDrawRange(0, (n - 1) * this.segs * 6);
  }

  writeRing(i) {
    const { pts, segs } = this, n = pts.length;
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], p = pts[i];
    const T = _t.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (T.lengthSq() < 1e-12) T.set(1, 0, 0);
    T.normalize();
    const S = _s.crossVectors(T, UP);
    if (S.lengthSq() < 0.06) {
      // Going (almost) straight up or down: keep the previous side direction.
      const prev = this.side[i - 1] || [1, 0, 0];
      S.set(prev[0], prev[1], prev[2]); S.addScaledVector(T, -S.dot(T));
      if (S.lengthSq() < 1e-8) S.set(0, 0, 1);
    }
    S.normalize();
    this.side[i] = [S.x, S.y, S.z];
    const N = _n.crossVectors(S, T).normalize();
    const ring = { i, s: p[3], u: this.len[i] };
    const base = i * (segs + 1);
    for (let k = 0; k <= segs; k++) {
      const phi = (k / segs) * Math.PI * 2;
      const [x, y] = this.profile(phi, ring);
      // Outward normal from the profile's tangent.
      const [x1, y1] = this.profile(phi - 0.02, ring), [x2, y2] = this.profile(phi + 0.02, ring);
      let nx = y2 - y1, ny = -(x2 - x1); const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
      const o = (base + k) * 3;
      this.pos[o] = p[0] + S.x * x + N.x * y; this.pos[o + 1] = p[1] + S.y * x + N.y * y; this.pos[o + 2] = p[2] + S.z * x + N.z * y;
      this.nor[o] = S.x * nx + N.x * ny; this.nor[o + 1] = S.y * nx + N.y * ny; this.nor[o + 2] = S.z * nx + N.z * ny;
      this.color(phi, ring, _c);
      this.col[o] = _c.r; this.col[o + 1] = _c.g; this.col[o + 2] = _c.b;
      this.uv[(base + k) * 2] = k / segs; this.uv[(base + k) * 2 + 1] = ring.u * this.uvScale;
    }
  }

  dispose() { this.geometry.dispose(); }
}
const _t = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color();

// ---- Profiles ------------------------------------------------------------------

// Open-star piping tip: 8 soft ridges that twist slowly along the bead, flatter underneath (it sits).
export const STAR_RIDGES = 8;
export function creamProfile(radius) {
  return (phi, ring) => {
    const tw = ring.u * 2.6;
    const r = radius * ring.s * (1 + 0.15 * Math.cos(STAR_RIDGES * phi + tw));
    const sy = Math.sin(phi);
    return [Math.cos(phi) * r, sy * r * (sy > 0 ? 0.86 : 0.6)];
  };
}

// Cream colour: grooves a little darker (fake occlusion), optional second colour in stripes like a two-colour bag.
export function creamColor(colors) {
  const a = new THREE.Color(colors[0]), b = new THREE.Color(colors[1] || colors[0]);
  const shade = new THREE.Color();
  return (phi, ring, out) => {
    const tw = ring.u * 2.6;
    const ridge = 0.5 + 0.5 * Math.cos(STAR_RIDGES * phi + tw);
    if (colors.length > 1) {
      const stripe = Math.sin(phi * 2 + tw * 0.5);
      const m = THREE.MathUtils.smoothstep(stripe, -0.25, 0.25);
      out.copy(a).lerp(b, m);
    } else out.copy(a);
    const under = Math.sin(phi) < -0.2 ? 0.94 : 1;
    shade.copy(out).multiplyScalar((0.86 + 0.14 * ridge) * under);
    out.copy(shade);
  };
}

export const roundProfile = radius => (phi, ring) => [Math.cos(phi) * radius * ring.s, Math.sin(phi) * radius * ring.s];
export const flatColor = color => { const c = new THREE.Color(color); return (phi, ring, out) => out.copy(c); };
