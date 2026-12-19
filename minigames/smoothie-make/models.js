// Procedural clay-toy models: rounded, soft pastel, matte with a little sheen.
// Everything is built from Three.js primitives (no model files to download).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createLiquidMaterial, createGlassMaterial } from './liquid.js';

export const COLORS = {
  lavender: '#D9CCF0', lavenderDeep: '#C3B1E6', pink: '#F6C1CF', pinkDeep: '#EEA3B8', butter: '#F8DDA1', butterDeep: '#F0C97E',
  cream: '#FFF6EC', milk: '#FFF1E4', cocoa: '#8A6A62', sage: '#B9D7B4', sageDeep: '#9CC49A',
  strawberry: '#F2A0B6', banana: '#F7D98E', bananaTip: '#C9A27E', blueberry: '#AE98DC', blueberryDeep: '#9580C9'
};

const matCache = new Map();
export function clay(color, { roughness = 0.74, sheen = 0.45, side = THREE.FrontSide } = {}) {
  const key = color + roughness + sheen + side;
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshPhysicalMaterial({ color, roughness, metalness: 0, sheen, sheenRoughness: 0.7, sheenColor: new THREE.Color('#ffffff'), side }));
  return matCache.get(key);
}
export function glass(color = '#F4EEFF', opacity = 0.26) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.22, metalness: 0, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, specularIntensity: 0.6 });
}

function mesh(geometry, material, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geometry, material); m.castShadow = cast; m.receiveShadow = receive; return m;
}

// Box with rounded edges and smooth analytic normals.
export function roundedBox(w, h, d, r, seg = 5) {
  r = Math.min(r, w / 2, h / 2, d / 2) - 1e-4;
  const n = seg * 2 + 1, g = new THREE.BoxGeometry(1, 1, 1, n, n, n), p = g.attributes.position, nor = g.attributes.normal;
  const half = [w / 2 - r, h / 2 - r, d / 2 - r], v = new THREE.Vector3(), c = new THREE.Vector3();
  const map = (a, inner) => { const k = Math.round((a + 0.5) * n); return k <= seg ? -inner - r * (1 - k / seg) : inner + r * ((k - seg - 1) / seg); };
  for (let i = 0; i < p.count; i++) {
    v.set(map(p.getX(i), half[0]), map(p.getY(i), half[1]), map(p.getZ(i), half[2]));
    c.set(THREE.MathUtils.clamp(v.x, -half[0], half[0]), THREE.MathUtils.clamp(v.y, -half[1], half[1]), THREE.MathUtils.clamp(v.z, -half[2], half[2]));
    const dir = v.clone().sub(c); if (dir.lengthSq() < 1e-12) dir.set(0, 1, 0); dir.normalize();
    v.copy(c).addScaledVector(dir, r); p.setXYZ(i, v.x, v.y, v.z); nor.setXYZ(i, dir.x, dir.y, dir.z);
  }
  return g;
}

export function lathe(points, segments = 40) {
  return new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), segments);
}
// Puck / cylinder with rounded top and bottom edges, base at y=0.
export function roundedCyl(R, h, r, segments = 40) {
  r = Math.min(r, R, h / 2); const pts = [[0, 0]];
  for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2); pts.push([R - r + Math.cos(a) * r, r + Math.sin(a) * r]); }
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * (Math.PI / 2); pts.push([R - r + Math.cos(a) * r, h - r + Math.sin(a) * r]); }
  pts.push([0, h]); return lathe(pts, segments);
}
const geoCache = new Map();
const cached = (key, make) => { if (!geoCache.has(key)) geoCache.set(key, make()); return geoCache.get(key); };

// ---------------------------------------------------------------- fruits
export function strawberry() {
  const body = cached('sb-body', () => {
    const g = lathe([[0, 0], [0.05, 0.02], [0.11, 0.08], [0.158, 0.17], [0.172, 0.25], [0.158, 0.31], [0.11, 0.345], [0, 0.355]], 28);
    g.translate(0, -0.18, 0); return g;
  });
  const seeds = cached('sb-seeds', () => {
    const parts = [];
    for (let i = 0; i < 14; i++) {
      const y = -0.13 + (i % 5) * 0.05, a = i * 2.4, r = 0.03 + Math.sin(((y + 0.18) / 0.355) * Math.PI) * 0.13;
      const s = new THREE.SphereGeometry(0.014, 6, 4); s.scale(1, 1.5, 1); s.translate(Math.cos(a) * r, y, Math.sin(a) * r); parts.push(s);
    }
    return mergeGeometries(parts);
  });
  const leaves = cached('sb-leaves', () => {
    const parts = [];
    for (let i = 0; i < 5; i++) { const l = new THREE.SphereGeometry(1, 10, 6); l.scale(0.085, 0.022, 0.04); l.translate(0.07, 0, 0); l.rotateZ(-0.25); l.rotateY((i / 5) * Math.PI * 2); l.translate(0, 0.175, 0); parts.push(l); }
    const stem = new THREE.CylinderGeometry(0.014, 0.018, 0.07, 6); stem.translate(0, 0.21, 0); parts.push(stem);
    return mergeGeometries(parts.map(p => p.index ? p.toNonIndexed() : p));
  });
  const g = new THREE.Group();
  g.add(mesh(body, clay(COLORS.strawberry)), mesh(seeds, clay(COLORS.butter), { cast: false }), mesh(leaves, clay(COLORS.sageDeep)));
  return g;
}

export function banana() {
  const geo = cached('banana', () => {
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.3, 0.06, 0), new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(0.3, 0.06, 0));
    const ts = 24, rs = 12, g = new THREE.TubeGeometry(curve, ts, 0.09, rs, false), p = g.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i <= ts; i++) {
      const t = i / ts, f = 0.3 + 0.7 * Math.pow(Math.sin(Math.PI * t), 0.55); curve.getPointAt(t, c);
      for (let j = 0; j <= rs; j++) { const k = i * (rs + 1) + j; v.fromBufferAttribute(p, k).sub(c).multiplyScalar(f).add(c); p.setXYZ(k, v.x, v.y, v.z); }
    }
    g.computeVertexNormals(); return g;
  });
  const tips = cached('banana-tips', () => {
    const a = new THREE.SphereGeometry(0.03, 8, 6); a.translate(-0.3, 0.06, 0);
    const b = new THREE.CylinderGeometry(0.02, 0.028, 0.08, 8); b.rotateZ(-1.0); b.translate(0.32, 0.09, 0);
    return mergeGeometries([a.toNonIndexed(), b.toNonIndexed()]);
  });
  const g = new THREE.Group(); g.add(mesh(geo, clay(COLORS.banana)), mesh(tips, clay(COLORS.bananaTip))); return g;
}
export function bananaSlice() {
  const g = new THREE.Group();
  g.add(mesh(cached('bslice', () => roundedCyl(0.09, 0.05, 0.02, 20)), clay('#FFF3D6')));
  const ring = mesh(cached('bslice-r', () => new THREE.TorusGeometry(0.088, 0.012, 6, 20)), clay(COLORS.banana)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.025; g.add(ring);
  return g;
}

export function blueberry(scale = 1) {
  const geo = cached('bb', () => {
    const s = new THREE.SphereGeometry(0.085, 18, 12); s.scale(1, 0.92, 1);
    return s;
  });
  const crown = cached('bb-crown', () => { const t = new THREE.TorusGeometry(0.026, 0.011, 6, 10); t.rotateX(Math.PI / 2); t.translate(0, 0.075, 0); return t; });
  const g = new THREE.Group(); g.add(mesh(geo, clay(COLORS.blueberry)), mesh(crown, clay(COLORS.blueberryDeep), { cast: false })); g.scale.setScalar(scale); return g;
}

export const iceMaterial = new THREE.MeshPhysicalMaterial({ color: '#F1EEFF', roughness: 0.28, metalness: 0, transparent: true, opacity: 0.78, sheen: 0.3, sheenColor: new THREE.Color('#ffffff') });
export function iceCube() {
  const g = new THREE.Group(); const m = mesh(cached('ice', () => roundedBox(0.24, 0.24, 0.24, 0.075, 3)), iceMaterial); g.add(m); return g;
}

export function milkCarton() {
  const g = new THREE.Group();
  const body = mesh(cached('milk-body', () => roundedBox(0.42, 0.62, 0.42, 0.08)), clay(COLORS.milk)); body.position.y = 0.31; g.add(body);
  const gable = mesh(cached('milk-gable', () => { const b = roundedBox(0.3, 0.3, 0.4, 0.05); b.rotateZ(Math.PI / 4); return b; }), clay(COLORS.milk)); gable.position.y = 0.6; g.add(gable);
  const seal = mesh(cached('milk-seal', () => roundedBox(0.06, 0.1, 0.42, 0.025)), clay(COLORS.lavender)); seal.position.y = 0.81; g.add(seal);
  const band = mesh(cached('milk-band', () => roundedBox(0.44, 0.2, 0.44, 0.07)), clay(COLORS.lavender)); band.position.y = 0.3; g.add(band);
  const drop = mesh(cached('milk-drop', () => { const s = new THREE.SphereGeometry(0.06, 14, 10); s.scale(1, 1.15, 0.4); return s; }), clay(COLORS.cream)); drop.position.set(0, 0.31, 0.22); g.add(drop);
  const cap = mesh(cached('milk-cap', () => roundedCyl(0.06, 0.07, 0.02, 16)), clay(COLORS.pinkDeep)); cap.position.set(0.09, 0.69, 0); cap.rotation.z = -Math.PI / 4; g.add(cap);
  g.userData.spout = new THREE.Vector3(0.13, 0.74, 0);
  return g;
}

// Fallback for ingredients added to the data without a dedicated model.
export function blob(color, r = 0.15) {
  const g = new THREE.Group(); const s = new THREE.SphereGeometry(r, 18, 12); s.scale(1, 0.85, 1); g.add(mesh(s, clay(color))); return g;
}

export function pieceModel(ingredient) {
  switch (ingredient.model) {
    case 'strawberry': return strawberry();
    case 'banana': { const b = banana(); b.scale.setScalar(0.72); return b; }
    case 'blueberry': return blueberry();
    case 'ice': return iceCube();
    case 'milk': return milkCarton();
    default: return blob(ingredient.color, ingredient.radius || 0.15);
  }
}

// ---------------------------------------------------------------- containers
export function bowl(color = COLORS.cream, rimColor = COLORS.pink) {
  const g = new THREE.Group();
  g.add(mesh(cached('bowl', () => lathe([[0, 0], [0.26, 0], [0.34, 0.03], [0.42, 0.13], [0.46, 0.25], [0.45, 0.28], [0.41, 0.27], [0.37, 0.16], [0.28, 0.08], [0, 0.07]], 36)), clay(color, { side: THREE.DoubleSide })));
  const rim = mesh(cached('bowl-rim', () => new THREE.TorusGeometry(0.435, 0.025, 8, 36)), clay(rimColor)); rim.rotation.x = Math.PI / 2; rim.position.y = 0.27; g.add(rim);
  return g;
}

// Smoothie experience: the fruit harvested in the greenhouse, brought over in its wicker basket.
// userData.fruits are the pieces on top; the game hides them one by one as they go into the jar.
export function harvestBasket(id, ingredient) {
  const g = new THREE.Group(); g.name = 'source-' + id;
  const wicker = '#E9C99B', wickerDeep = '#D9B07C';
  g.add(mesh(cached('hb-body', () => lathe([[0, 0], [0.3, 0], [0.36, 0.03], [0.44, 0.2], [0.48, 0.32], [0.46, 0.34], [0.42, 0.33], [0.39, 0.22], [0.31, 0.07], [0, 0.06]], 36)), clay(wicker, { side: THREE.DoubleSide })));
  [0.1, 0.19, 0.27].forEach((y, i) => { const r = 0.38 + y * 0.32; const b = mesh(cached('hb-band' + i, () => new THREE.TorusGeometry(r, 0.016, 6, 36)), clay(wickerDeep)); b.rotation.x = Math.PI / 2; b.position.y = y; g.add(b); });
  const rim = mesh(cached('hb-rim', () => new THREE.TorusGeometry(0.47, 0.034, 8, 36)), clay(wickerDeep)); rim.rotation.x = Math.PI / 2; rim.position.y = 0.33; g.add(rim);
  const handle = mesh(cached('hb-handle', () => new THREE.TorusGeometry(0.4, 0.028, 8, 28, Math.PI)), clay(wickerDeep)); handle.position.y = 0.33; handle.rotation.y = 0.9; g.add(handle);
  const bow = new THREE.Group(); [-1, 1].forEach(sx => { const l = mesh(cached('hb-bow', () => new THREE.SphereGeometry(0.07, 12, 8)), clay(COLORS.pinkDeep)); l.scale.set(1.1, 0.7, 0.45); l.position.set(sx * 0.07, 0, 0); bow.add(l); });
  bow.add(mesh(cached('hb-knot', () => new THREE.SphereGeometry(0.035, 10, 8)), clay(COLORS.pink)));
  bow.position.set(Math.sin(0.9 + Math.PI / 2) * 0.47, 0.34, Math.cos(0.9 + Math.PI / 2) * 0.47); bow.lookAt(0, 0.34, 0); g.add(bow);
  const fruits = [], rnd = (i, s) => Math.sin(i * 12.9898 + s * 78.233) * 0.5 + 0.5;
  const spots = ingredient.model === 'banana'
    ? [[-0.12, 0.3, 0.05, 1.2], [0.1, 0.3, -0.06, 1.2], [0, 0.4, 0.02, 1.25], [-0.05, 0.47, -0.04, 1.2]]
    : ingredient.model === 'blueberry'
      ? Array.from({ length: 22 }, (_, i) => { const a = i * 2.4, r = 0.06 + (i % 4) * 0.08; return [Math.cos(a) * r, 0.3 + (i > 12 ? 0.08 : 0) + rnd(i, 3) * 0.03, Math.sin(a) * r, 1]; })
      : [[-0.2, 0.3, 0.08], [0.18, 0.3, 0.1], [0.02, 0.3, -0.2], [0.2, 0.3, -0.12], [-0.17, 0.3, -0.14], [0, 0.31, 0.2], [-0.07, 0.44, 0.02], [0.1, 0.44, -0.03], [0.02, 0.55, 0.0]].map(a => [...a, 1]);
  spots.forEach(([x, y, z, sc], i) => {
    const f = ingredient.model === 'banana' ? banana() : ingredient.model === 'blueberry' ? blueberry() : strawberry();
    f.position.set(x, y, z); f.scale.setScalar(sc); f.rotation.set(0.3 * rnd(i, 1), i * 1.7, (ingredient.model === 'banana' ? 0.15 : 0.5) * (rnd(i, 2) - 0.5));
    g.add(f); fruits.push(f);
  });
  g.userData.fruits = fruits;
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.1, 12), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 0.45; hit.userData.ingredient = id; hit.name = 'hit'; g.add(hit);
  return g;
}

// Ingredient display on the tray; `hit` is an invisible, generous touch target.
export function ingredientSource(id, ingredient) {
  const g = new THREE.Group(); g.name = 'source-' + id;
  const rnd = (i, s) => Math.sin(i * 12.9898 + s * 78.233) * 0.5 + 0.5;
  if (ingredient.model === 'strawberry') {
    g.add(bowl(COLORS.cream, COLORS.pink));
    [[-0.15, 0.2, 0.08], [0.14, 0.2, 0.1], [0, 0.21, -0.14], [0.02, 0.35, 0.02]].forEach(([x, y, z], i) => { const s = strawberry(); s.position.set(x, y, z); s.rotation.set(0.3 * rnd(i, 1), i * 1.7, 0.5 * (rnd(i, 2) - 0.5)); g.add(s); });
  } else if (ingredient.model === 'banana') {
    const plate = mesh(cached('plate', () => roundedCyl(0.46, 0.06, 0.03, 36)), clay(COLORS.pink)); g.add(plate);
    [-0.32, 0, 0.32].forEach((a, i) => { const b = banana(); b.scale.setScalar(1.3); b.rotation.set(0, a + Math.PI / 2, 0.2); b.position.set(i * 0.06 - 0.06, 0.2 + i * 0.05, 0); b.rotateX(0.15 * (i - 1)); g.add(b); });
  } else if (ingredient.model === 'blueberry') {
    g.add(bowl(COLORS.cream, COLORS.lavender));
    for (let i = 0; i < 14; i++) { const b = blueberry(); const a = i * 2.4, r = 0.08 + (i % 3) * 0.1; b.position.set(Math.cos(a) * r, 0.16 + (i > 8 ? 0.09 : 0) + rnd(i, 3) * 0.03, Math.sin(a) * r); b.rotation.set(rnd(i, 4), rnd(i, 5) * 6, 0); g.add(b); }
  } else if (ingredient.model === 'milk') {
    const c = milkCarton(); c.name = 'carton'; g.add(c);
  } else if (ingredient.model === 'ice') {
    g.add(mesh(cached('bucket', () => lathe([[0, 0], [0.3, 0], [0.34, 0.03], [0.4, 0.34], [0.42, 0.37], [0.39, 0.37], [0.36, 0.33], [0, 0.32]], 36)), clay(COLORS.lavender, { side: THREE.DoubleSide })));
    [[-0.12, 0.42, 0.05, 0.3], [0.12, 0.42, -0.04, 1.1], [0.0, 0.43, 0.15, 2], [0.02, 0.5, -0.1, 0.6]].forEach(([x, y, z, r]) => { const c = iceCube(); c.position.set(x, y, z); c.rotation.set(r * 0.4, r, r * 0.3); g.add(c); });
  } else {
    g.add(bowl());
    for (let i = 0; i < 4; i++) { const b = blob(ingredient.color, ingredient.radius || 0.13); b.position.set((i % 2) * 0.2 - 0.1, 0.2 + (i > 1 ? 0.1 : 0), (i > 1 ? 0.08 : -0.08)); g.add(b); }
  }
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.1, 12), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 0.45; hit.userData.ingredient = id; hit.name = 'hit'; g.add(hit);
  return g;
}

// ---------------------------------------------------------------- blender
export const JAR = { bottom: 0.1, height: 1.75, rBottom: 0.5, rTop: 0.645, rimY: 1.88, spout: new THREE.Vector3(0.69, 1.9, 0) };
export function blender() {
  const root = new THREE.Group(); root.name = 'blender';
  const base = new THREE.Group(); base.name = 'base'; root.add(base);
  const body = mesh(roundedBox(1.5, 0.84, 1.34, 0.36), clay(COLORS.pink)); body.position.y = 0.47; base.add(body);
  [[-0.5, -0.42], [0.5, -0.42], [-0.5, 0.42], [0.5, 0.42]].forEach(([x, z]) => { const f = mesh(new THREE.SphereGeometry(0.08, 12, 8), clay(COLORS.cream)); f.scale.y = 0.6; f.position.set(x, 0.05, z); base.add(f); });
  const ring = mesh(new THREE.TorusGeometry(0.25, 0.04, 10, 30), clay(COLORS.lavender)); ring.position.set(0, 0.47, 0.67); base.add(ring);
  const button = mesh(roundedCyl(0.2, 0.13, 0.06, 30), clay(COLORS.butter)); button.rotation.x = Math.PI / 2; button.position.set(0, 0.47, 0.64); button.name = 'button'; base.add(button);
  const buttonHit = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), new THREE.MeshBasicMaterial({ visible: false })); buttonHit.position.copy(button.position); buttonHit.name = 'button-hit'; base.add(buttonHit);
  const lights = [-0.45, 0.45].map(x => { const l = mesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshStandardMaterial({ color: COLORS.lavenderDeep, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.6 })); l.position.set(x, 0.66, 0.665); base.add(l); return l; });
  const collar = mesh(roundedCyl(0.64, 0.14, 0.05), clay(COLORS.lavender)); collar.position.y = 0.86; base.add(collar);

  const jar = new THREE.Group(); jar.name = 'jar'; jar.position.y = 0.98; root.add(jar);
  const foot = mesh(roundedCyl(0.6, 0.17, 0.06), clay(COLORS.pink)); jar.add(foot);
  const glassMesh = mesh(lathe([[0.555, 0.05], [0.6, 0.5], [0.655, 1.2], [0.705, 1.83], [0.7, 1.88], [0.682, 1.9], [0.665, 1.86], [0.615, 1.2], [0.548, 0.5], [0.515, 0.1], [0.0, 0.1]], 48), createGlassMaterial('#FBE6F0'), { cast: false });
  glassMesh.renderOrder = 3; jar.add(glassMesh);
  const handle = mesh(new THREE.TorusGeometry(0.42, 0.085, 14, 28, Math.PI), clay(COLORS.pink)); handle.rotation.z = Math.PI / 2; handle.position.set(-0.63, 1.0, 0); jar.add(handle);
  const lip = mesh(cached('lip', () => { const s = new THREE.SphereGeometry(0.1, 12, 8); s.scale(1, 0.25, 1.3); return s; }), createGlassMaterial('#FBE6F0', 1.4), { cast: false }); lip.position.set(0.7, 1.885, 0); jar.add(lip);
  const blades = new THREE.Group(); blades.position.y = 0.22; jar.add(blades);
  const bladeMat = clay('#CFC6DE', { roughness: 0.5 });
  blades.add(mesh(new THREE.SphereGeometry(0.07, 12, 8), bladeMat));
  [0, Math.PI / 2].forEach((a, i) => { const b = mesh(roundedBox(0.62, 0.025, 0.1, 0.012, 2), bladeMat); b.rotation.set(i ? 0.25 : -0.25, a, 0); blades.add(b); });
  const liquid = createLiquid(JAR); liquid.mesh.position.y = JAR.bottom; jar.add(liquid.mesh);
  const pieces = new THREE.Group(); pieces.name = 'pieces'; jar.add(pieces);
  const glow = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.045, 10, 48), new THREE.MeshBasicMaterial({ color: COLORS.butter, transparent: true, opacity: 0 })); glow.rotation.x = Math.PI / 2; glow.position.y = 1.9; glow.renderOrder = 4; jar.add(glow);
  const jarHit = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.75, 2.2, 12), new THREE.MeshBasicMaterial({ visible: false })); jarHit.position.y = 1.0; jarHit.name = 'jar-hit'; jar.add(jarHit);
  return { root, base, body, button, buttonHit, lights, jar, glassMesh, blades, liquid, pieces, glow, jarHit, handle };
}

export function lid() {
  const g = new THREE.Group(); g.name = 'lid';
  const cap = mesh(roundedCyl(0.75, 0.16, 0.07), clay(COLORS.pink)); g.add(cap);
  const plug = mesh(roundedCyl(0.63, 0.14, 0.04), clay(COLORS.lavender)); plug.position.y = -0.1; g.add(plug);
  const band = mesh(new THREE.TorusGeometry(0.74, 0.03, 8, 40), clay(COLORS.butter)); band.rotation.x = Math.PI / 2; band.position.y = 0.07; g.add(band);
  const knob = mesh(new THREE.SphereGeometry(0.15, 16, 12), clay(COLORS.cream)); knob.scale.y = 0.75; knob.position.y = 0.22; g.add(knob);
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.8, 12), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = 0.1; hit.name = 'lid-hit'; g.add(hit);
  return g;
}

// ---------------------------------------------------------------- cup
export const CUP = { bottom: 0.16, height: 1.39, rBottom: 0.43, rTop: 0.545 };
export function cup() {
  const root = new THREE.Group(); root.name = 'cup';
  const g = mesh(lathe([[0, 0], [0.4, 0], [0.45, 0.03], [0.47, 0.12], [0.585, 1.55], [0.58, 1.6], [0.556, 1.6], [0.548, 1.55], [0.43, 0.16], [0, 0.16]], 48), createGlassMaterial('#EEE6FF'), { cast: false });
  g.renderOrder = 3; root.add(g);
  const liquid = createLiquid(CUP); liquid.mesh.position.y = CUP.bottom; root.add(liquid.mesh);
  const glow = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.04, 10, 48), new THREE.MeshBasicMaterial({ color: COLORS.butter, transparent: true, opacity: 0 })); glow.rotation.x = Math.PI / 2; glow.position.y = 1.62; glow.renderOrder = 4; root.add(glow);
  const shadow = mesh(new THREE.CircleGeometry(0.5, 32), new THREE.MeshBasicMaterial({ visible: false }), { cast: true, receive: false }); root.add(shadow);
  return { root, glassMesh: g, liquid, glow };
}

// Inner liquid volume (a tapered cylinder clipped by a horizontal surface in the shader).
function createLiquid(vessel) {
  const geo = new THREE.CylinderGeometry(vessel.rTop - 0.004, vessel.rBottom - 0.004, vessel.height, 48, 36);
  geo.translate(0, vessel.height / 2, 0);
  const material = createLiquidMaterial();
  const m = new THREE.Mesh(geo, material); m.renderOrder = 2; m.frustumCulled = false; m.visible = false;
  return { mesh: m, material, vessel };
}

// Stream of smoothie from a spout (unit cylinder, scaled/oriented each frame).
export function stream() {
  const geo = new THREE.CylinderGeometry(1, 1, 1, 16, 12, true); geo.translate(0, -0.5, 0);
  const material = createLiquidMaterial({ stream: true });
  const m = new THREE.Mesh(geo, material); m.frustumCulled = false; m.visible = false; m.renderOrder = 2;
  return { mesh: m, material };
}

// ---------------------------------------------------------------- shop set
function menuTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#FFF6EC'; x.fillRect(0, 0, 512, 256);
  x.fillStyle = '#8A6A62'; x.textAlign = 'center'; x.font = '700 64px ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif'; x.fillText('Smoothie', 256, 108);
  x.font = '600 34px system-ui, sans-serif'; x.fillStyle = '#B58FB0'; x.fillText('말랑 스무디 공방', 256, 170);
  ['#F3ADC1', '#F8DDA1', '#C7A5DB'].forEach((col, i) => { x.fillStyle = col; x.beginPath(); x.arc(196 + i * 60, 214, 16, 0, Math.PI * 2); x.fill(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function skyTexture() {
  const c = document.createElement('canvas'); c.width = 8; c.height = 128; const x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, '#CDE3F7'); gr.addColorStop(0.6, '#F4E6F5'); gr.addColorStop(1, '#FFF1E4'); x.fillStyle = gr; x.fillRect(0, 0, 8, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function shop() {
  const g = new THREE.Group(); g.name = 'shop';
  const counter = mesh(roundedBox(16, 0.7, 6.6, 0.22), clay(COLORS.cream)); counter.position.set(0, -0.35, 0.2); g.add(counter);
  const counterFront = mesh(roundedBox(16, 2.2, 0.4, 0.15), clay(COLORS.lavender)); counterFront.position.set(0, -1.75, 3.4); g.add(counterFront);
  const trim = mesh(roundedBox(16.1, 0.12, 0.3, 0.05), clay(COLORS.butter)); trim.position.set(0, -0.05, 3.45); g.add(trim);
  const wall = mesh(new THREE.PlaneGeometry(30, 14), clay('#FFF3E8'), { cast: false }); wall.position.set(0, 4, -3.2); g.add(wall);
  const wains = mesh(roundedBox(30, 1.4, 0.3, 0.12), clay(COLORS.lavender)); wains.position.set(0, 0.55, -3.1); g.add(wains);
  const wainsTop = mesh(roundedBox(30, 0.14, 0.42, 0.06), clay(COLORS.pink)); wainsTop.position.set(0, 1.28, -3.05); g.add(wainsTop);
  // Arched window with a soft pastel sky.
  const win = new THREE.Group(); win.position.set(-3.4, 3.2, -3.15); g.add(win);
  const shape = new THREE.Shape(); shape.moveTo(-1.05, -1.1); shape.lineTo(1.05, -1.1); shape.lineTo(1.05, 0.3); shape.absarc(0, 0.3, 1.05, 0, Math.PI, false); shape.lineTo(-1.05, -1.1);
  const pane = new THREE.Mesh(new THREE.ShapeGeometry(shape, 24), new THREE.MeshBasicMaterial({ map: skyTexture() })); pane.position.z = 0.02;
  const uv = pane.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5, (pane.geometry.attributes.position.getY(i) + 1.1) / 2.45);
  win.add(pane);
  const frameShape = new THREE.Shape(); frameShape.moveTo(-1.25, -1.3); frameShape.lineTo(1.25, -1.3); frameShape.lineTo(1.25, 0.3); frameShape.absarc(0, 0.3, 1.25, 0, Math.PI, false); frameShape.lineTo(-1.25, -1.3); frameShape.holes.push(shape);
  const frame = mesh(new THREE.ExtrudeGeometry(frameShape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 3, curveSegments: 24 }), clay(COLORS.lavenderDeep)); win.add(frame);
  const mullion = mesh(roundedBox(0.08, 2.4, 0.08, 0.03), clay(COLORS.lavenderDeep)); mullion.position.set(0, 0, 0.08); win.add(mullion);
  const sill = mesh(roundedBox(2.8, 0.14, 0.45, 0.06), clay(COLORS.cream)); sill.position.set(0, -1.38, 0.2); win.add(sill);
  [[-0.7, '#F6C1CF'], [0.75, '#D9CCF0']].forEach(([x, col]) => { const pot = mesh(roundedCyl(0.17, 0.26, 0.05, 20), clay(col)); pot.position.set(x, -1.31, 0.22); win.add(pot); for (let i = 0; i < 4; i++) { const l = mesh(new THREE.SphereGeometry(0.1, 12, 8), clay(COLORS.sage)); l.position.set(x + Math.cos(i * 1.6) * 0.08, -0.98 + (i % 2) * 0.1, 0.22 + Math.sin(i * 1.6) * 0.06); win.add(l); } });
  // Menu board.
  const board = mesh(roundedBox(2.5, 1.35, 0.14, 0.14), clay(COLORS.pink)); board.position.set(0.6, 4.25, -3.08); g.add(board);
  const menu = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.1), new THREE.MeshStandardMaterial({ map: menuTexture(), roughness: 0.9 })); menu.position.set(0.6, 4.25, -2.99); g.add(menu);
  // Shelves with miniature jars and cups.
  const shelfCols = ['#F3ADC1', '#F8DDA1', '#C7A5DB', '#FFF1E4', '#F3ADC1'];
  [2.3, 3.4].forEach((y, row) => {
    const shelf = mesh(roundedBox(3.2, 0.12, 0.6, 0.05), clay(COLORS.butter)); shelf.position.set(4.1, y, -2.85); g.add(shelf);
    for (let i = 0; i < 5; i++) {
      const x = 2.85 + i * 0.62, col = shelfCols[(i + row * 2) % 5];
      if ((i + row) % 2 === 0) { const j = mesh(roundedCyl(0.17, 0.4, 0.08, 20), clay(col)); j.position.set(x, y + 0.06, -2.8); g.add(j); const c = mesh(roundedCyl(0.13, 0.08, 0.03, 16), clay(COLORS.cream)); c.position.set(x, y + 0.45, -2.8); g.add(c); }
      else { const c = mesh(lathe([[0, 0], [0.12, 0], [0.17, 0.34], [0, 0.34]], 20), clay(col)); c.position.set(x, y + 0.06, -2.8); g.add(c); }
    }
  });
  // Pendant lamps.
  [-1.6, 2.2].forEach(x => {
    const cord = mesh(new THREE.CylinderGeometry(0.015, 0.015, 3, 6), clay(COLORS.cocoa)); cord.position.set(x, 7.1, -1.6); g.add(cord);
    const shade = mesh(lathe([[0, 0.5], [0.12, 0.48], [0.42, 0.18], [0.56, 0], [0.5, -0.02], [0, 0.05]], 32), clay(COLORS.butter, { side: THREE.DoubleSide })); shade.position.set(x, 5.3, -1.6); g.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 10), new THREE.MeshBasicMaterial({ color: '#FFF7E0' })); bulb.position.set(x, 5.32, -1.6); g.add(bulb);
  });
  // Tiny decor on the counter: a sugar jar and a stack of cups at the back.
  const sugar = mesh(roundedCyl(0.26, 0.5, 0.1, 24), clay(COLORS.lavender)); sugar.position.set(-5.4, 0, -1.9); g.add(sugar);
  const sugarLid = mesh(new THREE.SphereGeometry(0.2, 16, 10), clay(COLORS.pink)); sugarLid.scale.y = 0.6; sugarLid.position.set(-5.4, 0.53, -1.9); g.add(sugarLid);
  for (let i = 0; i < 3; i++) { const c = mesh(lathe([[0, 0], [0.22, 0], [0.28, 0.42], [0.25, 0.42], [0.2, 0.05], [0, 0.05]], 24), clay(i % 2 ? COLORS.pink : COLORS.cream, { side: THREE.DoubleSide })); c.position.set(4.9, i * 0.16, -1.9); g.add(c); }
  return g;
}

// Product-photo studio for the finished cup.
export function studio() {
  const g = new THREE.Group(); g.name = 'studio';
  const sweep = new THREE.CylinderGeometry(9, 9, 12, 48, 8, true, Math.PI * 0.5, Math.PI);
  const col = [], p = sweep.attributes.position, top = new THREE.Color('#E6DAF5'), bottom = new THREE.Color('#FFF2E8');
  for (let i = 0; i < p.count; i++) { const t = (p.getY(i) + 6) / 12, c = bottom.clone().lerp(top, Math.min(1, t * 1.3)); col.push(c.r, c.g, c.b); }
  sweep.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const back = new THREE.Mesh(sweep, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })); back.position.y = 5.5; back.rotation.y = Math.PI; g.add(back);
  const floor = mesh(new THREE.CircleGeometry(9, 48), clay('#FFF2E8'), { cast: false }); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.5; g.add(floor);
  const pedestal = mesh(roundedCyl(1.15, 0.5, 0.16, 48), clay(COLORS.lavender)); pedestal.position.y = -0.5; g.add(pedestal);
  const band = mesh(new THREE.TorusGeometry(1.14, 0.04, 8, 48), clay(COLORS.pink)); band.rotation.x = Math.PI / 2; band.position.y = -0.25; g.add(band);
  const turntable = new THREE.Group(); turntable.name = 'turntable'; g.add(turntable);
  return { root: g, turntable };
}

export function sparkleTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const gr = x.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,250,235,0.9)'); gr.addColorStop(1, 'rgba(255,240,250,0)');
  x.fillStyle = gr; x.beginPath(); x.moveTo(32, 0); x.quadraticCurveTo(36, 28, 64, 32); x.quadraticCurveTo(36, 36, 32, 64); x.quadraticCurveTo(28, 36, 0, 32); x.quadraticCurveTo(28, 28, 32, 0); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
