// Procedural clay-toy models: cup, smoothie, toppings, straws, charms, piping bag and the little shop.
// Everything is built from code + canvas textures (no downloads). Units: cup radius 0.6, height 1.55.
import * as THREE from '../../vendor/three.module.min.js';
import { Tube, roundProfile } from './tube.js?v=sm-1';

export const CUP = { H: 1.55, rB: 0.45, rT: 0.6, liquid: 1.45, floor: 0.11 };
export const TOPPING_SCALE = 1.3;
export const radiusAt = y => CUP.rB + (CUP.rT - CUP.rB) * Math.min(1, Math.max(0, y / CUP.H));

export const hash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };

// ---- helpers ------------------------------------------------------------------
export function canvasTexture(w, h, draw, { repeat = false, srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

export function clay(color, extra = {}) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.55, metalness: 0, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color('#ffffff'), ...extra });
}
const glossy = (color, extra = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.18, ...extra });

export function heartShape(s = 1) {
  const p = new THREE.Shape();
  p.moveTo(0, -0.95 * s);
  p.bezierCurveTo(-0.35 * s, -0.62 * s, -1.0 * s, -0.25 * s, -1.0 * s, 0.22 * s);
  p.bezierCurveTo(-1.0 * s, 0.68 * s, -0.42 * s, 0.9 * s, 0, 0.5 * s);
  p.bezierCurveTo(0.42 * s, 0.9 * s, 1.0 * s, 0.68 * s, 1.0 * s, 0.22 * s);
  p.bezierCurveTo(1.0 * s, -0.25 * s, 0.35 * s, -0.62 * s, 0, -0.95 * s);
  return p;
}
export function starShape(s = 1, points = 5, inner = 0.5) {
  const p = new THREE.Shape();
  for (let i = 0; i <= points * 2; i++) {
    const r = (i % 2 ? inner : 1) * s, a = Math.PI / 2 + i * Math.PI / points;
    i ? p.lineTo(Math.cos(a) * r, Math.sin(a) * r) : p.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return p;
}
const puffy = (shape, depth, bevel) => {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.9, bevelSegments: 5, curveSegments: 18 });
  g.translate(0, 0, -depth / 2); g.computeVertexNormals(); return g;
};

function drawHeart(ctx, x, y, s) {
  ctx.beginPath(); ctx.moveTo(x, y + s * 0.95);
  ctx.bezierCurveTo(x - s * 0.35, y + s * 0.62, x - s, y + s * 0.25, x - s, y - s * 0.22);
  ctx.bezierCurveTo(x - s, y - s * 0.68, x - s * 0.42, y - s * 0.9, x, y - s * 0.5);
  ctx.bezierCurveTo(x + s * 0.42, y - s * 0.9, x + s, y - s * 0.68, x + s, y - s * 0.22);
  ctx.bezierCurveTo(x + s, y + s * 0.25, x + s * 0.35, y + s * 0.62, x, y + s * 0.95); ctx.fill();
}
function drawStar(ctx, x, y, s, inner = 0.48) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const r = (i % 2 ? inner : 1) * s, a = -Math.PI / 2 + i * Math.PI / 5; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  ctx.closePath(); ctx.fill();
}

// ---- studio reflections ---------------------------------------------------------
export function makeEnvironment(renderer) {
  const scene = new THREE.Scene();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true }));
  const pos = sky.geometry.attributes.position, colors = [], top = new THREE.Color('#fff8f2'), bottom = new THREE.Color('#d9ccf5'), mid = new THREE.Color('#ffd9e4'), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) { const t = pos.getY(i) / 10; t > 0 ? c.copy(mid).lerp(top, t) : c.copy(mid).lerp(bottom, -t); colors.push(c.r, c.g, c.b); }
  sky.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  scene.add(sky);
  const panel = (w, h, x, y, z, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k, k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); scene.add(m); };
  panel(6, 4, -5, 6, 4, 3.2); panel(3, 6, 7, 2, 1, 1.8); panel(8, 1.2, 0, 3, -7, 1.4);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(scene, 0.035);
  pmrem.dispose(); sky.geometry.dispose();
  return rt.texture;
}

// ---- cup -----------------------------------------------------------------------
function glassMaterial(side, tint = '#ffffff') {
  const m = new THREE.MeshPhysicalMaterial({ color: tint, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false, side, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.4, specularIntensity: 1 });
  m.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float fres = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.6);
      diffuseColor.a = clamp(diffuseColor.a + fres * 0.62, 0.0, 0.9);
      #include <opaque_fragment>`);
  };
  return m;
}

function cupProfile(inset = 0) {
  const pts = [];
  pts.push(new THREE.Vector2(0.001, 0));
  pts.push(new THREE.Vector2(CUP.rB - 0.06 - inset, 0));
  for (let k = 0; k <= 6; k++) { const a = -Math.PI / 2 + (k / 6) * Math.PI / 2; pts.push(new THREE.Vector2(CUP.rB - 0.06 + Math.cos(a) * 0.06 - inset, 0.06 + Math.sin(a) * 0.06)); }
  for (let k = 1; k <= 12; k++) { const y = 0.06 + (CUP.H - 0.06) * (k / 12); pts.push(new THREE.Vector2(radiusAt(y) - inset, y)); }
  return pts;
}

export function drawCupPattern(item) {
  return canvasTexture(1024, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    if (item.pattern === 'gradient') {
      const g = ctx.createLinearGradient(0, h, 0, 0);
      g.addColorStop(0, 'rgba(255,190,214,0.92)'); g.addColorStop(0.45, 'rgba(214,198,255,0.7)'); g.addColorStop(0.85, 'rgba(255,236,170,0.32)'); g.addColorStop(1, 'rgba(255,255,255,0.05)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // soft frosted dots
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      for (let i = 0; i < 70; i++) { const x = (i * 97) % w, y = h * 0.35 + ((i * 53) % (h * 0.6)); ctx.beginPath(); ctx.arc(x, y, 4 + (i % 3) * 2, 0, Math.PI * 2); ctx.fill(); }
      return;
    }
    const cols = 8, rows = 3;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = (c + (r % 2) * 0.5 + 0.25) * (w / cols), y = (r + 0.5) * (h / rows) + 10, s = 30 + ((r + c) % 2) * 8;
      if (item.pattern === 'hearts') {
        ctx.fillStyle = (r + c) % 3 === 0 ? '#ffd0df' : item.tint; drawHeart(ctx, x, y, s);
        ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.ellipse(x - s * 0.45, y - s * 0.25, s * 0.16, s * 0.1, -0.6, 0, Math.PI * 2); ctx.fill();
      } else if (item.pattern === 'stars') {
        ctx.fillStyle = (r + c) % 2 ? item.tint : item.accent; drawStar(ctx, x, y, s);
        ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(x - s * 0.18, y - s * 0.2, s * 0.12, 0, Math.PI * 2); ctx.fill();
      } else if (item.pattern === 'berries') {
        ctx.fillStyle = item.tint; ctx.beginPath(); ctx.moveTo(x, y + s);
        ctx.bezierCurveTo(x - s * 1.05, y + s * 0.2, x - s * 0.9, y - s * 0.75, x, y - s * 0.62);
        ctx.bezierCurveTo(x + s * 0.9, y - s * 0.75, x + s * 1.05, y + s * 0.2, x, y + s); ctx.fill();
        ctx.fillStyle = item.accent;
        for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k - 2) * 0.55; ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * s * 0.35, y - s * 0.62 + Math.sin(a) * s * 0.18, s * 0.26, s * 0.1, a, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = '#ffe9a8';
        for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.ellipse(x + ((k % 3) - 1) * s * 0.38, y - s * 0.12 + Math.floor(k / 3) * s * 0.42, 2.6, 4, 0, 0, Math.PI * 2); ctx.fill(); }
      }
    }
    // tiny dots between motifs
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 40; i++) { ctx.beginPath(); ctx.arc((i * 131) % w, ((i * 71) % h), 3, 0, Math.PI * 2); ctx.fill(); }
  });
}

export function buildCup(item, env) {
  const g = new THREE.Group(); g.name = 'cup';
  const lathe = new THREE.LatheGeometry(cupProfile(), 72);
  const back = new THREE.Mesh(lathe, glassMaterial(THREE.BackSide)); back.renderOrder = 2;
  const front = new THREE.Mesh(lathe, glassMaterial(THREE.FrontSide)); front.renderOrder = 4;
  g.add(back, front);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(CUP.rT - 0.004, 0.017, 12, 80), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, transparent: true, opacity: 0.55, clearcoat: 1, envMapIntensity: 1.6, depthWrite: false }));
  rim.rotation.x = Math.PI / 2; rim.position.y = CUP.H; rim.renderOrder = 5; g.add(rim);
  const puck = new THREE.Mesh(new THREE.CylinderGeometry(CUP.rB - 0.03, CUP.rB - 0.05, CUP.floor, 48), new THREE.MeshPhysicalMaterial({ color: '#f7f3ff', roughness: 0.08, transparent: true, opacity: 0.38, clearcoat: 1, depthWrite: false }));
  puck.position.y = CUP.floor / 2 + 0.002; puck.renderOrder = 3; g.add(puck);
  if (item.pattern !== 'none') {
    const pts = []; for (let k = 0; k <= 16; k++) { const y = 0.2 + (CUP.H - 0.36) * (k / 16); pts.push(new THREE.Vector2(radiusAt(y) + 0.003, y)); }
    const sleeveGeo = new THREE.LatheGeometry(pts, 72);
    const map = drawCupPattern(item);
    const gradient = item.pattern === 'gradient';
    const mat = new THREE.MeshPhysicalMaterial({ map, transparent: gradient, alphaTest: gradient ? 0 : 0.45, roughness: 0.35, clearcoat: 0.6, side: gradient ? THREE.FrontSide : THREE.DoubleSide, depthWrite: !gradient, sheen: 0.2 });
    const sleeve = new THREE.Mesh(sleeveGeo, mat); sleeve.renderOrder = gradient ? 3 : 0; sleeve.name = 'sleeve';
    g.add(sleeve);
  }
  return g;
}

// ---- smoothie inside the cup ----------------------------------------------------------
export function liquidTexture(sm, blend) {
  const base = blend?.colors?.[0] || sm.base, deep = blend?.colors?.[1] || sm.deep, top = blend?.colors?.[2] || sm.top;
  return canvasTexture(512, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, h, 0, 0);
    if (sm.style === 'layer' && !blend?.colors?.length) {
      g.addColorStop(0, '#f2a3b2'); g.addColorStop(0.38, '#f7a4b5'); g.addColorStop(0.52, '#ffd8a0'); g.addColorStop(0.9, '#ffeab6'); g.addColorStop(1, '#fff3dc');
    } else { g.addColorStop(0, deep); g.addColorStop(0.55, base); g.addColorStop(0.93, base); g.addColorStop(1, top); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // marbled streaks
    ctx.globalAlpha = 0.07; ctx.strokeStyle = top; ctx.lineWidth = 26; ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) { ctx.beginPath(); const y = ((i + 0.5) / 7) * h; ctx.moveTo(-20, y); for (let x = 0; x <= w + 20; x += 24) ctx.lineTo(x, y + Math.sin(x * 0.013 + i * 1.7) * 30); ctx.stroke(); }
    ctx.globalAlpha = 1;
    if (sm.style === 'layer' && !blend?.colors?.length) {
      ctx.globalAlpha = 0.5; ctx.fillStyle = '#ffd99c';
      for (let x = 0; x < w; x += 4) { const y = h * 0.5 + Math.sin(x * 0.03) * 16 + Math.sin(x * 0.011) * 10; ctx.fillRect(x, y, 4, 22); }
      ctx.globalAlpha = 1;
    }
    // fruit bits
    const fleck = (n, color, rx, ry, a = 1) => { ctx.fillStyle = color; ctx.globalAlpha = a; for (let i = 0; i < n; i++) { const x = (i * 9301 + 49297) % 233280 / 233280 * w, y = (i * 4096 + 150889) % 714025 / 714025 * h * 0.94; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, i, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1; };
    if (sm.style === 'seed' || sm.style === 'layer') fleck(160, sm.fleck, 2.4, 1.6, 0.55);
    if (sm.style === 'fleck') fleck(120, sm.fleck, 1.6, 1.2, 0.45);
    if (sm.style === 'skin') { fleck(90, sm.fleck, 4, 2.5, 0.35); fleck(60, '#ffffff', 2, 2, 0.35); }
    fleck(70, '#ffffff', 5, 3, 0.18);
    // foamy band at the very top
    const f = ctx.createLinearGradient(0, 0, 0, h * 0.08); f.addColorStop(0, 'rgba(255,255,255,0.65)'); f.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = f; ctx.fillRect(0, 0, w, h * 0.08);
  });
}

export function buildLiquid() {
  const pts = [new THREE.Vector2(0.001, CUP.floor)];
  for (let k = 0; k <= 14; k++) { const y = CUP.floor + (CUP.liquid - CUP.floor) * (k / 14); pts.push(new THREE.Vector2(radiusAt(y) - 0.02, y)); }
  pts.push(new THREE.Vector2(0.001, CUP.liquid));
  const geo = new THREE.LatheGeometry(pts, 64);
  // remap v so the texture runs bottom→top along the wall
  const uv = geo.attributes.uv, pos = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setY(i, (pos.getY(i) - CUP.floor) / (CUP.liquid - CUP.floor));
  const mat = new THREE.MeshPhysicalMaterial({ roughness: 0.42, clearcoat: 0.3, sheen: 0.3, sheenColor: new THREE.Color('#ffffff'), emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.0 });
  const m = new THREE.Mesh(geo, mat); m.name = 'liquid'; m.receiveShadow = true;
  return m;
}

// ---- toppings (origin = contact point, +y up, +z faces the viewer) -------------------------------
const cache = new Map();
const once = (key, make) => { if (!cache.has(key)) { const v = make(); v.userData.shared = true; if (v.map) v.map.userData.shared = true; cache.set(key, v); } return cache.get(key); };

function strawberryTexture(cut = false) {
  return canvasTexture(256, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, h, 0, 0); g.addColorStop(0, '#e24b67'); g.addColorStop(0.7, '#f45f7c'); g.addColorStop(1, '#ff8da2');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    for (let r = 0; r < 12; r++) for (let c = 0; c < 10; c++) {
      const x = (c + (r % 2) * 0.5) * (w / 10), y = 16 + r * (h - 28) / 12;
      ctx.fillStyle = 'rgba(150,20,50,0.35)'; ctx.beginPath(); ctx.ellipse(x, y, 5, 6.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe7a3'; ctx.beginPath(); ctx.ellipse(x, y, 2.2, 3.4, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (cut) { /* unused */ }
  });
}
const berryProfile = () => {
  const ys = [0, 0.012, 0.035, 0.065, 0.1, 0.14, 0.175, 0.2, 0.218, 0.226];
  const rs = [0, 0.07, 0.093, 0.1, 0.094, 0.078, 0.056, 0.034, 0.014, 0];
  return ys.map((y, i) => new THREE.Vector2(Math.max(rs[i], 0.001), y));
};
function leaves(count, radius, arc = Math.PI * 2, start = 0) {
  const g = new THREE.Group(), mat = once('leafMat', () => clay('#8ccf86', { roughness: 0.6 })), geo = once('leafGeo', () => new THREE.SphereGeometry(1, 14, 8));
  for (let i = 0; i < count; i++) {
    const a = start + (i + 0.5) * arc / count, leaf = new THREE.Mesh(geo, mat);
    leaf.scale.set(0.058, 0.011, 0.026);
    leaf.position.set(Math.sin(a) * radius, 0.014, Math.cos(a) * radius);
    leaf.rotation.set(0, a - Math.PI / 2, 0.22); leaf.castShadow = true; g.add(leaf);
  }
  return g;
}

const BUILDERS = {
  strawberry() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(once('berryGeo', () => new THREE.LatheGeometry(berryProfile(), 28)), once('berryMat', () => glossy('#ffffff', { map: strawberryTexture(), roughness: 0.32, clearcoat: 0.55, sheen: 0.25 })));
    body.castShadow = true; g.add(body, leaves(6, 0.07));
    return g;
  },
  halfStrawberry() {
    const g = new THREE.Group(), inner = new THREE.Group();
    const half = new THREE.Mesh(once('halfGeo', () => new THREE.LatheGeometry(berryProfile(), 16, Math.PI / 2, Math.PI)), once('berryMat', () => glossy('#ffffff', { map: strawberryTexture(), roughness: 0.32, clearcoat: 0.55 })));
    half.castShadow = true;
    const face = new THREE.Mesh(once('cutGeo', () => {
      const s = new THREE.Shape(), prof = berryProfile();
      s.moveTo(0, 0); prof.forEach(p => s.lineTo(p.x, p.y)); [...prof].reverse().forEach(p => s.lineTo(-p.x, p.y));
      const geo = new THREE.ShapeGeometry(s, 16), pos = geo.attributes.position, uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) + 0.1) / 0.2, pos.getY(i) / 0.226);
      return geo;
    }), once('cutMat', () => clay('#ffffff', { roughness: 0.38, clearcoat: 0.5, map: canvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#ef506f'; ctx.fillRect(0, 0, w, h);
      ctx.save(); ctx.translate(w / 2, h * 0.46); ctx.scale(1, 1.15);
      const r = ctx.createRadialGradient(0, 0, 4, 0, 0, w * 0.42); r.addColorStop(0, '#fff7f2'); r.addColorStop(0.45, '#ffc7cf'); r.addColorStop(0.8, '#ff8ea1'); r.addColorStop(1, '#ef506f');
      ctx.fillStyle = r; ctx.beginPath(); ctx.ellipse(0, 0, w * 0.4, h * 0.36, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 3;
      for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14); ctx.lineTo(Math.cos(a) * w * 0.3, Math.sin(a) * h * 0.27); ctx.stroke(); }
      ctx.fillStyle = '#fffaf5'; ctx.beginPath(); ctx.ellipse(0, -4, 16, 40, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }) })));
    face.position.z = 0.0015;
    inner.add(half, face, leaves(3, 0.07, Math.PI, Math.PI / 2));
    inner.rotation.x = -0.32; g.add(inner);
    return g;
  },
  bananaSlice() {
    const g = new THREE.Group(), inner = new THREE.Group();
    const faceMat = once('bananaFace', () => clay('#ffffff', { roughness: 0.5, map: canvasTexture(256, 256, (ctx, w, h) => {
      const r = ctx.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w / 2); r.addColorStop(0, '#fff3c4'); r.addColorStop(0.6, '#fff8de'); r.addColorStop(0.9, '#ffe7a0'); r.addColorStop(1, '#f6d77a');
      ctx.fillStyle = r; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(150,110,60,0.65)';
      for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2; ctx.beginPath(); ctx.ellipse(w / 2 + Math.cos(a) * 22, h / 2 + Math.sin(a) * 22, 4, 2.2, a, 0, Math.PI * 2); ctx.fill(); }
      ctx.strokeStyle = 'rgba(240,210,140,0.7)'; ctx.lineWidth = 3;
      for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2 + 0.5; ctx.beginPath(); ctx.moveTo(w / 2, h / 2); ctx.lineTo(w / 2 + Math.cos(a) * 60, h / 2 + Math.sin(a) * 60); ctx.stroke(); }
    }) }));
    const side = once('bananaSide', () => clay('#fbe7a6', { roughness: 0.55 }));
    const disc = new THREE.Mesh(once('bananaGeo', () => new THREE.CylinderGeometry(0.085, 0.085, 0.042, 32)), [side, faceMat, faceMat]);
    const edge = new THREE.Mesh(once('bananaEdge', () => new THREE.TorusGeometry(0.086, 0.021, 10, 32)), side);
    edge.rotation.x = Math.PI / 2; disc.castShadow = edge.castShadow = true;
    inner.add(disc, edge); inner.rotation.x = Math.PI / 2 - 0.75; inner.position.y = 0.075;
    g.add(inner); return g;
  },
  blueberry() {
    const g = new THREE.Group();
    const b = new THREE.Mesh(once('bbGeo', () => new THREE.SphereGeometry(0.056, 24, 16)), once('bbMat', () => clay('#5f6fca', { roughness: 0.62, sheen: 1, sheenColor: new THREE.Color('#c8d2ff'), sheenRoughness: 0.4 })));
    b.scale.y = 0.86; b.position.y = 0.046; b.castShadow = true;
    const crown = new THREE.Mesh(once('bbCrown', () => new THREE.TorusGeometry(0.014, 0.006, 6, 10)), once('bbCrownMat', () => clay('#34407e')));
    crown.rotation.x = Math.PI / 2; crown.position.y = 0.093; g.add(b, crown); return g;
  },
  cherry() {
    const g = new THREE.Group();
    const c = new THREE.Mesh(once('chGeo', () => new THREE.SphereGeometry(0.072, 28, 18)), once('chMat', () => glossy('#ee4c6b', { roughness: 0.16, clearcoat: 1 })));
    c.scale.set(1.04, 0.92, 1); c.position.y = 0.066; c.castShadow = true;
    const stem = new THREE.Mesh(once('stemGeo', () => new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.12, 0), new THREE.Vector3(0.005, 0.22, 0), new THREE.Vector3(0.06, 0.27, 0.01)), 12, 0.0075, 6)), once('stemMat', () => clay('#7fae5e')));
    stem.castShadow = true;
    const shine = new THREE.Mesh(once('shineGeo', () => new THREE.SphereGeometry(0.014, 8, 6)), once('shineMat', () => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 })));
    shine.position.set(-0.03, 0.1, 0.045); shine.scale.set(1, 0.6, 0.4);
    g.add(c, stem, shine); return g;
  },
  heartChoco(id) {
    const g = new THREE.Group(), pink = hash(id) > 0.45;
    const m = new THREE.Mesh(once('heartGeo', () => puffy(heartShape(0.075), 0.03, 0.014)), once(pink ? 'hcPink' : 'hcDark', () => glossy(pink ? '#f7a3bf' : '#7a4a3a', { roughness: 0.32, clearcoat: 0.6 })));
    m.position.y = 0.07; m.rotation.x = -0.35; m.castShadow = true; g.add(m); return g;
  },
  marshmallow(id) {
    const g = new THREE.Group(), cols = ['#ffd2e0', '#fffaf3', '#e2d7ff', '#fff0c2'], col = cols[Math.floor(hash(id) * cols.length)];
    const prof = []; const r = 0.05, h = 0.07, e = 0.018;
    prof.push(new THREE.Vector2(0.001, 0));
    for (let k = 0; k <= 5; k++) { const a = -Math.PI / 2 + k / 5 * Math.PI / 2; prof.push(new THREE.Vector2(r - e + Math.cos(a) * e, e + Math.sin(a) * e)); }
    for (let k = 0; k <= 5; k++) { const a = k / 5 * Math.PI / 2; prof.push(new THREE.Vector2(r - e + Math.cos(a) * e, h - e + Math.sin(a) * e)); }
    prof.push(new THREE.Vector2(0.001, h));
    const m = new THREE.Mesh(once('mmGeo', () => new THREE.LatheGeometry(prof, 24)), once('mm' + col, () => clay(col, { roughness: 0.75, sheen: 0.8 })));
    m.rotation.z = Math.PI / 2; m.position.y = 0.05; m.position.x = -0.035; m.castShadow = true; g.add(m); return g;
  },
  starCandy(id) {
    const g = new THREE.Group(), cols = ['#ffb4cb', '#fff0a6', '#d5c6ff', '#b9ecd9', '#ffffff'], col = cols[Math.floor(hash(id) * cols.length)];
    const geo = once('candyGeo', () => {
      const base = new THREE.IcosahedronGeometry(0.04, 3), p = base.attributes.position, v = new THREE.Vector3();
      const dirs = new THREE.IcosahedronGeometry(1, 0).attributes.position, d = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i); const n = v.clone().normalize(); let bump = 0;
        for (let k = 0; k < dirs.count; k++) { d.fromBufferAttribute(dirs, k).normalize(); bump = Math.max(bump, Math.pow(Math.max(0, n.dot(d)), 14)); }
        v.multiplyScalar(1 + 0.32 * bump); p.setXYZ(i, v.x, v.y, v.z);
      }
      base.computeVertexNormals(); return base;
    });
    const m = new THREE.Mesh(geo, once('candy' + col, () => glossy(col, { roughness: 0.3, clearcoat: 0.5, sheen: 0.3 })));
    m.position.y = 0.04; m.castShadow = true; g.add(m); return g;
  }
};

// Models are drawn at a base size and scaled up together (radius/sink in items.js are the scaled values).
export function buildTopping(item, id = '') {
  const g = new THREE.Group(), inner = BUILDERS[item.model](id);
  inner.scale.setScalar(TOPPING_SCALE); g.add(inner);
  g.userData.radius = item.radius;
  return g;
}

export const sprinkleGeometry = () => once('sprGeo', () => new THREE.CapsuleGeometry(0.0105, 0.042, 3, 8).rotateZ(Math.PI / 2));
export const pearlGeometry = () => once('pearlGeo', () => new THREE.SphereGeometry(0.021, 14, 10));

// ---- straws --------------------------------------------------------------------------
function strawTexture(item) {
  return canvasTexture(128, 512, (ctx, w, h) => {
    ctx.fillStyle = item.colors[0]; ctx.fillRect(0, 0, w, h);
    if (item.stripe) {
      ctx.fillStyle = item.colors[1];
      for (let y = -w; y < h + w; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y + w * 0.6); ctx.lineTo(w, y + w * 0.6 + 26); ctx.lineTo(0, y + 26); ctx.fill(); }
    }
    const g = ctx.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.3, 'rgba(255,255,255,0.35)'); g.addColorStop(0.45, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }, { repeat: true });
}

// Straw from inside the drink up to `topY`. Bendy straws get an accordion and a tipped end.
export function buildStraw(item, topY) {
  const g = new THREE.Group(); g.name = 'straw';
  const r = 0.043, pts = [];
  const bottom = 0.3, bendAt = item.shape === 'bendy' ? topY - 0.28 : topY;
  pts.push([0, bottom, 0, 1], [0, bendAt - 0.12, 0, 1]);
  if (item.shape === 'bendy') {
    const R = 0.16, angle = 0.75, steps = 26;
    for (let k = 0; k <= steps; k++) {
      const a = (k / steps) * angle, acc = k > 2 && k < steps - 2 ? 1 + 0.12 * Math.abs(Math.sin(k * Math.PI / 2)) : 1;
      pts.push([R - Math.cos(a) * R, bendAt - 0.12 + 0.12 * (k / steps) + Math.sin(a) * R, 0, acc]);
    }
    const last = pts[pts.length - 1], dir = [Math.sin(angle), Math.cos(angle)];
    pts.push([last[0] + dir[0] * 0.32, last[1] + dir[1] * 0.32, 0, 1]);
  } else for (let k = 1; k <= 6; k++) pts.push([0, bendAt - 0.12 + 0.12 * k / 6, 0, 1]);
  const mat = new THREE.MeshPhysicalMaterial({ map: strawTexture(item), roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.2, vertexColors: true, sheen: 0.2 });
  const tube = new Tube({ maxRings: pts.length + 2, segs: 20, profile: roundProfile(r), color: (phi, ring, out) => out.setRGB(1, 1, 1), material: mat, uvScale: 1.4 });
  tube.setAll(pts.flat());
  tube.mesh.castShadow = true; g.add(tube.mesh);
  // open end: dark inner disc so it reads as a hollow straw
  const end = pts[pts.length - 1], prev = pts[pts.length - 2];
  const hole = new THREE.Mesh(new THREE.CircleGeometry(r * 0.78, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(item.colors[0]).multiplyScalar(0.55) }));
  hole.position.set(end[0], end[1], end[2]);
  hole.lookAt(end[0] + (end[0] - prev[0]), end[1] + (end[1] - prev[1]), end[2]);
  hole.position.addScaledVector(new THREE.Vector3(end[0] - prev[0], end[1] - prev[1], 0).normalize(), 0.001);
  g.add(hole);
  if (item.topper) {
    const shape = item.topper === 'heart' ? heartShape(0.11) : starShape(0.13, 5, 0.52);
    const top = new THREE.Mesh(puffy(shape, 0.04, 0.02), glossy(item.topperColor, { roughness: 0.3 }));
    top.position.set(0, topY + (item.topper === 'heart' ? 0.1 : 0.12), 0); top.castShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.05, 0.012, 8, 20), glossy(item.topperColor));
    ring.rotation.x = Math.PI / 2; ring.position.y = topY - 0.02;
    g.add(top, ring);
  }
  g.userData.dispose = () => { tube.dispose(); mat.map.dispose(); mat.dispose(); };
  return g;
}

// ---- charms & ribbon (placed on the cup, cup-local) ------------------------------------------
function miniStrawberry() { const b = BUILDERS.strawberry(); b.rotation.x = Math.PI; return b; }
function hanger(angle, drop, charm) {
  const g = new THREE.Group(), gold = once('gold', () => new THREE.MeshPhysicalMaterial({ color: '#f3d38a', metalness: 1, roughness: 0.25 }));
  const R = CUP.rT;
  const hook = new THREE.Mesh(once('hookGeo', () => new THREE.TorusGeometry(0.045, 0.009, 8, 24, Math.PI * 1.3)), gold);
  hook.rotation.set(0, Math.PI / 2, Math.PI * 0.85); hook.position.set(0, CUP.H + 0.005, R - 0.002);
  g.add(hook);
  const link = once('linkGeo', () => new THREE.TorusGeometry(0.016, 0.005, 6, 14));
  for (let k = 0; k < 4; k++) { const l = new THREE.Mesh(link, gold); l.position.set(0, CUP.H - 0.06 - k * 0.028, R + 0.045); l.rotation.y = k % 2 ? Math.PI / 2 : 0; g.add(l); }
  charm.position.set(0, CUP.H - 0.12 - drop, R + 0.06); g.add(charm);
  g.rotation.y = angle;
  return g;
}

export function buildAccessory(item) {
  if (item.model === 'ribbon') {
    const g = new THREE.Group(), mat = clay(item.color, { roughness: 0.38, sheen: 1, sheenColor: new THREE.Color('#ffffff'), sheenRoughness: 0.3, clearcoat: 0.3 });
    const y = 1.0, r = radiusAt(y) + 0.012;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r, radiusAt(y - 0.05) + 0.012, 0.075, 64, 1, true), mat); band.position.y = y; band.castShadow = true;
    const bow = new THREE.Group(); bow.position.set(0, y, r + 0.03); bow.scale.setScalar(1.45);
    for (const s of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.032, 12, 28), mat);
      loop.scale.set(1, 0.62, 0.55); loop.position.set(s * 0.1, 0.02, 0); loop.rotation.z = s * 0.25; loop.castShadow = true; bow.add(loop);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.018, 1, 4, 1), mat);
      tail.position.set(s * 0.06, -0.1, 0.005); tail.rotation.z = s * 0.35; tail.castShadow = true; bow.add(tail);
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), mat); knot.scale.set(1, 0.9, 0.7); bow.add(knot);
    g.add(band, bow); return g;
  }
  if (item.model === 'fruitCharm') { const c = miniStrawberry(); c.scale.setScalar(0.75); return hanger(0.55, 0.05, c); }
  if (item.model === 'lipCharm') {
    const c = new THREE.Group();
    const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.06, 28), clay(item.color, { roughness: 0.35, clearcoat: 0.6 }));
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.032, 28), clay('#d4c4ff', { roughness: 0.35, clearcoat: 0.6 })); lid.position.y = 0.045;
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 8), clay('#ffffff')); knob.position.y = 0.064;
    const label = new THREE.Mesh(puffy(heartShape(0.022), 0.006, 0.004), clay('#ff6f99', { clearcoat: 1 })); label.position.set(0, 0, 0.06);
    c.add(jar, lid, knob, label); c.traverse(o => { o.castShadow = true; }); c.rotation.x = 0.15;
    return hanger(-0.55, 0.02, c);
  }
  return new THREE.Group();
}

// ---- piping bag -------------------------------------------------------------------------
export function buildNozzle() {
  const g = new THREE.Group(); g.name = 'nozzle';
  const prof = [];
  for (let k = 0; k <= 16; k++) { const t = k / 16, y = 0.08 + t * 0.85, r = t < 0.72 ? 0.05 + Math.pow(t / 0.72, 0.8) * 0.25 : 0.3 - Math.pow((t - 0.72) / 0.28, 1.6) * 0.22; prof.push(new THREE.Vector2(r, y)); }
  const bag = new THREE.Mesh(new THREE.LatheGeometry(prof, 32), new THREE.MeshPhysicalMaterial({ color: '#f6f0ff', roughness: 0.45, transparent: true, opacity: 0.9, sheen: 0.5, sheenColor: new THREE.Color('#ffffff'), side: THREE.DoubleSide }));
  bag.name = 'bag';
  const fill = new THREE.Mesh(new THREE.LatheGeometry(prof.slice(0, 11).map(p => new THREE.Vector2(p.x * 0.9, p.y)), 24), clay('#fff6e8', { roughness: 0.6 }));
  fill.name = 'fill';
  const twist = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.03, 10, 20), clay('#e4d8ff')); twist.rotation.x = Math.PI / 2; twist.position.y = 0.92;
  const tipGeo = new THREE.CylinderGeometry(0.03, 0.055, 0.1, 16, 1, true), tp = tipGeo.attributes.position;
  for (let i = 0; i < tp.count; i++) { const a = Math.atan2(tp.getZ(i), tp.getX(i)), k = 1 + 0.18 * Math.cos(8 * a); tp.setX(i, tp.getX(i) * k); tp.setZ(i, tp.getZ(i) * k); }
  tipGeo.computeVertexNormals();
  const tip = new THREE.Mesh(tipGeo, new THREE.MeshPhysicalMaterial({ color: '#e9edf5', metalness: 1, roughness: 0.22, side: THREE.DoubleSide })); tip.position.y = 0.05;
  const streamGeo = new THREE.CylinderGeometry(0.058, 0.07, 1, 16, 1, true); streamGeo.translate(0, -0.5, 0);
  const sp = streamGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) { const a = Math.atan2(sp.getZ(i), sp.getX(i)), k = 1 + 0.14 * Math.cos(8 * a); sp.setX(i, sp.getX(i) * k); sp.setZ(i, sp.getZ(i) * k); }
  streamGeo.computeVertexNormals();
  const stream = new THREE.Mesh(streamGeo, clay('#fff6e8', { roughness: 0.55 })); stream.name = 'stream'; stream.visible = false;
  g.add(bag, fill, twist, tip, stream);
  g.traverse(o => { if (o.isMesh && o !== stream) o.castShadow = true; });
  return g;
}

// ---- the little smoothie shop -------------------------------------------------------------
// Framed for a portrait phone: the arched window sits right behind the cup, menu boards and the plant
// only show on wider screens. Painted on one canvas so it costs a single draw call.
export function buildShop() {
  const g = new THREE.Group(); g.name = 'shop';
  const cloth = canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#fffaf6'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(190,168,255,0.32)'; for (let i = 0; i < w; i += 64) { ctx.fillRect(i, 0, 32, h); ctx.fillRect(0, i, w, 32); }
    ctx.fillStyle = 'rgba(170,140,250,0.2)'; for (let i = 0; i < w; i += 64) for (let j = 0; j < h; j += 64) ctx.fillRect(i, j, 32, 32);
  }, { repeat: true });
  cloth.repeat.set(5, 5);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 0.14, 72), [clay('#d9ccff', { roughness: 0.8 }), clay('#ffffff', { map: cloth, roughness: 0.85, sheen: 0.6 }), clay('#d9ccff')]);
  top.position.y = -0.07; top.receiveShadow = true; g.add(top);
  const scallop = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.07, 8, 96), clay('#cbbcff', { roughness: 0.8 })); scallop.rotation.x = Math.PI / 2; scallop.position.y = -0.1; g.add(scallop);

  const wall = canvasTexture(1600, 1000, (ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#ffe3e6'); bg.addColorStop(1, '#ffd9e2'); ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    // faint wallpaper dots
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; for (let y = 140; y < h * 0.74; y += 46) for (let x = (y / 46 % 2) * 23; x < w; x += 46) { ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill(); }
    // striped awning
    for (let x = 0; x < w; x += 80) { ctx.fillStyle = (x / 80) % 2 ? '#ffffff' : '#ff9fbf'; ctx.fillRect(x, 0, 80, 86); ctx.beginPath(); ctx.arc(x + 40, 86, 40, 0, Math.PI); ctx.fill(); }
    // window
    const wx = w / 2, wy = h * 0.43, ww = 520, wh = 430;
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.roundRect(wx - ww / 2 - 22, wy - wh / 2 - 22, ww + 44, wh + 44, [280, 280, 24, 24]); ctx.fill();
    const sky = ctx.createLinearGradient(0, wy - wh / 2, 0, wy + wh / 2); sky.addColorStop(0, '#bcdcff'); sky.addColorStop(0.7, '#e7e1ff'); sky.addColorStop(1, '#ffe4ef');
    ctx.fillStyle = sky; ctx.beginPath(); ctx.roundRect(wx - ww / 2, wy - wh / 2, ww, wh, [260, 260, 10, 10]); ctx.fill();
    ctx.fillStyle = '#fff3b8'; ctx.beginPath(); ctx.arc(wx + 140, wy - 90, 46, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    for (const [cx, cy, s] of [[wx - 150, wy - 40, 1.2], [wx + 90, wy + 50, 1], [wx - 40, wy + 110, 0.8]]) for (const [dx, dy, r] of [[0, 0, 28], [30, -14, 34], [62, 0, 26], [30, 8, 26]]) { ctx.beginPath(); ctx.arc(cx + dx * s, cy + dy * s, r * s, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#ffffff'; ctx.fillRect(wx - 6, wy - wh / 2, 12, wh); ctx.fillRect(wx - ww / 2, wy + 20, ww, 12);
    // curtains
    for (const s of [-1, 1]) { ctx.fillStyle = '#ffc2d4'; ctx.beginPath(); ctx.moveTo(wx + s * (ww / 2 + 30), wy - wh / 2 - 40); ctx.quadraticCurveTo(wx + s * (ww / 2 - 60), wy, wx + s * (ww / 2 + 10), wy + wh / 2 + 10); ctx.lineTo(wx + s * (ww / 2 + 70), wy + wh / 2 + 10); ctx.lineTo(wx + s * (ww / 2 + 70), wy - wh / 2 - 40); ctx.fill(); }
    // bunting
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(wx - 360, 150); ctx.quadraticCurveTo(wx, 240, wx + 360, 150); ctx.stroke();
    const flags = ['#ffb3c9', '#cdbdf5', '#ffe39a', '#bfe9d6'];
    for (let k = 0; k < 11; k++) { const t = k / 10, x = wx - 360 + 720 * t, y = 150 + 90 * 4 * t * (1 - t) * 0.5 * 2 / 2; ctx.fillStyle = flags[k % 4]; ctx.beginPath(); ctx.moveTo(x - 22, y); ctx.lineTo(x + 22, y); ctx.lineTo(x, y + 42); ctx.fill(); }
    // little shelf under the window with jars
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.roundRect(wx - 330, wy + wh / 2 + 40, 660, 18, 9); ctx.fill();
    const jar = (x, col, lid) => { ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.roundRect(x - 34, wy + wh / 2 - 46, 68, 86, 18); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(x - 28, wy + wh / 2 - 16, 56, 52, 14); ctx.fill(); ctx.fillStyle = lid; ctx.beginPath(); ctx.roundRect(x - 38, wy + wh / 2 - 60, 76, 20, 10); ctx.fill(); };
    [[-270, '#ffb3c9', '#ffffff'], [-180, '#ffe39a', '#ffc2d4'], [180, '#cdbdf5', '#ffffff'], [270, '#bfe9d6', '#ffc2d4']].forEach(([dx, c, l]) => jar(wx + dx, c, l));
    // menu boards (wide screens)
    const board = (x, y, title, lines, col) => {
      ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(x, y, 250, 290, 30); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.font = '800 36px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(title, x + 125, y + 62);
      ctx.font = '600 26px system-ui, sans-serif'; lines.forEach((l, i) => ctx.fillText(l, x + 125, y + 118 + i * 44));
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; drawHeart(ctx, x + 215, y + 34, 12);
    };
    board(110, 200, 'SMOOTHIE', ['strawberry', 'banana', 'blueberry', 'berry mix'], '#c8b6f5');
    board(w - 360, 200, 'TOPPING', ['whip cream', 'fruits', 'sprinkles', 'syrup'], '#ff9fbf');
    // wainscot
    ctx.fillStyle = '#d9ccff'; ctx.fillRect(0, h * 0.8, w, h * 0.2);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, h * 0.8 - 10, w, 14);
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; for (let x = 24; x < w; x += 100) { ctx.beginPath(); ctx.roundRect(x, h * 0.83, 72, h * 0.14, 12); ctx.fill(); }
  });
  const wallMesh = new THREE.Mesh(new THREE.PlaneGeometry(11.2, 7), new THREE.MeshStandardMaterial({ map: wall, roughness: 1 }));
  wallMesh.position.set(0, 2.15, -4.6); g.add(wallMesh);
  // plant & lamps (3D, for a bit of depth)
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.5, 24), clay('#ffd4c2')); pot.position.set(2.5, 0.25, -2.6); g.add(pot);
  for (let i = 0; i < 7; i++) { const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), clay(i % 2 ? '#a9dcb0' : '#9ad1a6')); leaf.position.set(2.5 + Math.cos(i * 1.7) * 0.3, 0.7 + (i % 3) * 0.2, -2.6 + Math.sin(i * 1.7) * 0.26); g.add(leaf); }
  for (const x of [-1.9, 1.9]) {
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 3, 6), clay('#ffffff')); cord.position.set(x, 5.7, -3);
    const shade = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), clay(x < 0 ? '#ffe39a' : '#cdbdf5', { side: THREE.DoubleSide })); shade.position.set(x, 4.2, -3);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 10), new THREE.MeshBasicMaterial({ color: '#fff7e0' })); bulb.position.set(x, 4.13, -3);
    g.add(cord, shade, bulb);
  }
  return g;
}
