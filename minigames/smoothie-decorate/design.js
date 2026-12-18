// Decoration data, edits, undo/redo, save format and the overlap rule. No Three.js here (unit tested).
//
// Design (all lengths in cup units: cup radius 0.6, height 1.55, origin = cup bottom centre):
//   smoothie: SMOOTHIES id, blend: optional colours from the smoothie-making content
//   cup, straw (or null), accessories: [ids]
//   creams:    [{ id, type, pts: [x,y,z,s, ...] }]   piped beads (s = bead scale)
//   toppings:  [{ id, type, x, z, yaw, tilt }]        y comes from the cream surface
//   sprinkles: [{ id, pts: [x,z,yaw,colour, ...] }]  one batch per drag
//   syrups:    [{ id, type, pts: [x,z,w, ...] }]      w = line thickness
//   name, backdrop, logo                               photo settings
import { SMOOTHIES, CUPS, CREAMS, TOPPINGS, STRAWS, ACCESSORIES, SYRUPS, BACKDROPS, LIMITS, byId } from './items.js?v=sm-1';

export const DESIGN_VERSION = 1;
export const STORAGE_KEY = 'jjimjiljung-smoothie-deco-v1';
export const RESULT_KEY = 'jjimjiljung-smoothie-deco-result-v1';
export const BLEND_KEY = 'jjimjiljung-smoothie-blend-v1';

let seq = 0;
export const uid = prefix => prefix + Date.now().toString(36).slice(-5) + (seq++).toString(36);

export function createDesign(extra = {}) {
  return { v: DESIGN_VERSION, smoothie: 'strawberry', blend: null, cup: 'clear', straw: null, accessories: [], creams: [], toppings: [], sprinkles: [], syrups: [], name: '', backdrop: 'pink', logo: true, ...extra };
}

const without = (list, id) => list.filter(item => item.id !== id);
const count = (list, stride) => list.reduce((n, s) => n + s.pts.length / stride, 0);

// Every edit goes through here and returns a new design (old ones stay untouched for undo).
export function reduce(d, a) {
  switch (a.type) {
    case 'smoothie': return byId(SMOOTHIES, a.id) ? { ...d, smoothie: a.id, blend: a.blend || null } : d;
    case 'cup': return byId(CUPS, a.id) ? { ...d, cup: a.id } : d;
    case 'straw': return a.id === null || byId(STRAWS, a.id) ? { ...d, straw: a.id } : d;
    case 'accessory': {
      if (!byId(ACCESSORIES, a.id)) return d;
      const has = d.accessories.includes(a.id);
      return { ...d, accessories: has ? d.accessories.filter(x => x !== a.id) : [...d.accessories, a.id] };
    }
    case 'addCream':
      if (!byId(CREAMS, a.stroke.type) || a.stroke.pts.length < 8) return d;
      if (count(d.creams, 4) + a.stroke.pts.length / 4 > LIMITS.creamPoints) return d;
      return { ...d, creams: [...d.creams, a.stroke] };
    case 'clearCream': return d.creams.length ? { ...d, creams: [] } : d;
    case 'addTopping':
      if (!byId(TOPPINGS, a.item.type) || d.toppings.length >= LIMITS.toppings) return d;
      return { ...d, toppings: [...d.toppings, a.item] };
    case 'updateTopping': return { ...d, toppings: d.toppings.map(t => t.id === a.id ? { ...t, ...a.patch, id: t.id, type: t.type } : t) };
    case 'removeTopping': return { ...d, toppings: without(d.toppings, a.id) };
    case 'addSprinkles':
      if (a.batch.pts.length < 4 || count(d.sprinkles, 4) + a.batch.pts.length / 4 > LIMITS.sprinkles) return d;
      return { ...d, sprinkles: [...d.sprinkles, a.batch] };
    case 'addSyrup':
      if (!byId(SYRUPS, a.stroke.type) || a.stroke.pts.length < 6) return d;
      if (count(d.syrups, 3) + a.stroke.pts.length / 3 > LIMITS.syrupPoints) return d;
      return { ...d, syrups: [...d.syrups, a.stroke] };
    case 'clearToppings': return d.toppings.length || d.sprinkles.length ? { ...d, toppings: [], sprinkles: [] } : d;
    case 'clearSyrup': return d.syrups.length ? { ...d, syrups: [] } : d;
    case 'meta': return { ...d, ...pick(a.patch, ['name', 'backdrop', 'logo']) };
    case 'reset': return createDesign({ backdrop: d.backdrop });
    default: return d;
  }
}

const pick = (o, keys) => Object.fromEntries(keys.filter(k => k in o).map(k => [k, o[k]]));

// Snapshot history. Designs share unchanged arrays, so 60 steps stay small.
export class History {
  constructor(design, limit = LIMITS.history) { this.past = []; this.future = []; this.now = design; this.limit = limit; }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
  apply(action) {
    const next = reduce(this.now, action);
    if (next === this.now) return false;
    // Photo settings are not worth an undo step.
    if (action.type !== 'meta') { this.past.push(this.now); if (this.past.length > this.limit) this.past.shift(); this.future = []; }
    this.now = next; return true;
  }
  undo() { if (!this.past.length) return false; this.future.push(this.now); this.now = this.past.pop(); return true; }
  redo() { if (!this.future.length) return false; this.past.push(this.now); this.now = this.future.pop(); return true; }
  replace(design) { this.past = []; this.future = []; this.now = design; }
}

// Pushes a new piece away from the others so pieces may touch but not swallow each other.
// Returns the adjusted spot and whether it is free enough to use.
export function resolveSpot(x, z, r, others, limit = 0.56) {
  let px = x, pz = z;
  for (let pass = 0; pass < 14; pass++) {
    let moved = false;
    for (const o of others) {
      const need = (r + o.r) * 0.82, dx = px - o.x, dz = pz - o.z, d = Math.hypot(dx, dz);
      if (d >= need) continue;
      const a = d > 1e-4 ? Math.atan2(dz, dx) : (pass + 1) * 2.4;
      px = o.x + Math.cos(a) * need; pz = o.z + Math.sin(a) * need; moved = true;
    }
    const len = Math.hypot(px, pz), max = Math.max(0, limit - r * 0.5);
    if (len > max) { px *= max / len; pz *= max / len; }
    if (!moved) break;
  }
  let worst = 0;
  for (const o of others) worst = Math.max(worst, 1 - Math.hypot(px - o.x, pz - o.z) / ((r + o.r) * 0.82));
  return { x: px, z: pz, ok: worst < 0.45, moved: Math.hypot(px - x, pz - z) };
}

// ---- Save format -------------------------------------------------------------
const round = n => Math.round(n * 1000) / 1000;
const roundAll = pts => pts.map(round);
const num = (v, lo, hi, fallback = 0) => Number.isFinite(+v) ? Math.min(hi, Math.max(lo, +v)) : fallback;
const isHex = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);

export function serialize(d) {
  return JSON.stringify({
    ...d,
    creams: d.creams.map(s => ({ ...s, pts: roundAll(s.pts) })),
    toppings: d.toppings.map(t => ({ ...t, x: round(t.x), z: round(t.z), yaw: round(t.yaw), tilt: round(t.tilt || 0) })),
    sprinkles: d.sprinkles.map(b => ({ ...b, pts: roundAll(b.pts) })),
    syrups: d.syrups.map(s => ({ ...s, pts: roundAll(s.pts) }))
  });
}

// Accepts anything (old saves, other contents, hand-edited JSON) and returns a safe design.
export function sanitize(raw) {
  let o = raw;
  if (typeof raw === 'string') { try { o = JSON.parse(raw); } catch { return createDesign(); } }
  if (!o || typeof o !== 'object') return createDesign();
  const d = createDesign();
  if (byId(SMOOTHIES, o.smoothie)) d.smoothie = o.smoothie;
  d.blend = sanitizeBlend(o.blend);
  if (byId(CUPS, o.cup)) d.cup = o.cup;
  if (byId(STRAWS, o.straw)) d.straw = o.straw;
  if (Array.isArray(o.accessories)) d.accessories = [...new Set(o.accessories.filter(id => byId(ACCESSORIES, id)))];
  const pts = (p, stride, max, clamp) => Array.isArray(p) ? p.slice(0, Math.floor(Math.min(p.length, max * stride) / stride) * stride).map((v, i) => clamp(v, i % stride)) : [];
  const xyz = (v, k) => k === 1 ? num(v, 0, 3.2) : k === 3 ? num(v, 0, 1.5, 1) : num(v, -0.8, 0.8);
  let budget = LIMITS.creamPoints;
  for (const s of (Array.isArray(o.creams) ? o.creams : [])) {
    if (!s || !byId(CREAMS, s.type)) continue;
    const p = pts(s.pts, 4, Math.min(budget, LIMITS.strokePoints), xyz);
    if (p.length >= 8) { d.creams.push({ id: String(s.id || uid('c')).slice(0, 24), type: s.type, pts: p }); budget -= p.length / 4; }
  }
  for (const t of (Array.isArray(o.toppings) ? o.toppings : []).slice(0, LIMITS.toppings)) {
    if (!t || !byId(TOPPINGS, t.type) || byId(TOPPINGS, t.type).mode === 'spray') continue;
    d.toppings.push({ id: String(t.id || uid('t')).slice(0, 24), type: t.type, x: num(t.x, -0.7, 0.7), z: num(t.z, -0.7, 0.7), yaw: num(t.yaw, -7, 7), tilt: num(t.tilt, -0.6, 0.6) });
  }
  budget = LIMITS.sprinkles;
  for (const b of (Array.isArray(o.sprinkles) ? o.sprinkles : [])) {
    if (!b) continue;
    const p = pts(b.pts, 4, budget, (v, k) => k === 3 ? Math.round(num(v, 0, 9)) : k === 2 ? num(v, -7, 7) : num(v, -0.8, 0.8));
    if (p.length >= 4) { d.sprinkles.push({ id: String(b.id || uid('s')).slice(0, 24), pts: p }); budget -= p.length / 4; }
  }
  budget = LIMITS.syrupPoints;
  for (const s of (Array.isArray(o.syrups) ? o.syrups : [])) {
    if (!s || !byId(SYRUPS, s.type)) continue;
    const p = pts(s.pts, 3, budget, (v, k) => k === 2 ? num(v, 0.2, 2, 1) : num(v, -0.8, 0.8));
    if (p.length >= 6) { d.syrups.push({ id: String(s.id || uid('y')).slice(0, 24), type: s.type, pts: p }); budget -= p.length / 3; }
  }
  if (typeof o.name === 'string') d.name = cleanName(o.name);
  if (byId(BACKDROPS, o.backdrop)) d.backdrop = o.backdrop;
  if (typeof o.logo === 'boolean') d.logo = o.logo;
  return d;
}

export const cleanName = s => String(s).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 20);

// Result handed from the smoothie-making content: { base: 'strawberry'|..., colors?: ['#hex', ...], name? }.
export function sanitizeBlend(b) {
  if (!b || typeof b !== 'object') return null;
  const base = byId(SMOOTHIES, b.base) ? b.base : null;
  const colors = Array.isArray(b.colors) ? b.colors.filter(isHex).slice(0, 3) : [];
  if (!base && !colors.length) return null;
  return { base: base || 'strawberry', colors, name: typeof b.name === 'string' ? cleanName(b.name) : '' };
}

// Short description other contents can use without knowing the 3D details.
export function summarize(d) {
  const tally = {};
  for (const t of d.toppings) tally[t.type] = (tally[t.type] || 0) + 1;
  const sprinkles = d.sprinkles.reduce((n, b) => n + b.pts.length / 4, 0);
  if (sprinkles) tally.sprinkles = sprinkles;
  const top = d.creams.reduce((m, s) => { for (let i = 1; i < s.pts.length; i += 4) m = Math.max(m, s.pts[i]); return m; }, 0);
  return {
    kind: 'jjimjiljung.smoothie-decoration', version: DESIGN_VERSION,
    name: d.name || '나의 스무디', smoothie: d.smoothie, blend: d.blend, cup: d.cup, straw: d.straw,
    creams: [...new Set(d.creams.map(s => s.type))], creamHeight: Math.max(0, round(top - 1.55)),
    toppings: tally, syrups: [...new Set(d.syrups.map(s => s.type))], accessories: d.accessories,
    pieces: d.toppings.length + sprinkles
  };
}
