// 클레이 토이 스타일 3D 모델: 뽑기 기계, 젤리 캡슐, 코인, 과일 장식, 립마스크 제품. 모두 코드로 만듭니다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ---------- 재질 ----------
export const clay = (color, o = {}) => new THREE.MeshPhysicalMaterial({
  color, roughness: 0.5, metalness: 0, sheen: 0.6, sheenRoughness: 0.75, sheenColor: new THREE.Color('#ffffff'),
  clearcoat: 0.25, clearcoatRoughness: 0.45, ...o
});
export const gloss = (color, o = {}) => clay(color, { roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1, sheen: 0.3, ...o });
export const jelly = (color, opacity, o = {}) => new THREE.MeshPhysicalMaterial({
  color, roughness: 0.12, metalness: 0, transparent: true, opacity, clearcoat: 1, clearcoatRoughness: 0.04,
  iridescence: 0.35, iridescenceIOR: 1.25, sheen: 0.3, sheenColor: new THREE.Color('#ffffff'), ...o
});

// ---------- 형태 도우미 ----------
const V2 = (x, y) => new THREE.Vector2(x, y);
export function lathe(points, segments = 48) { const g = new THREE.LatheGeometry(points, segments); g.computeVertexNormals(); return g; }

// 아래 중심 → 옆면 → 위 중심으로 이어지는 둥근 원기둥 단면
export function roundedCylinderProfile(radius, height, bevel, steps = 8, y0 = 0) {
  const pts = [V2(0, y0)];
  for (let i = 0; i <= steps; i++) { const a = -Math.PI / 2 + (i / steps) * (Math.PI / 2); pts.push(V2(radius - bevel + Math.cos(a) * bevel, y0 + bevel + Math.sin(a) * bevel)); }
  for (let i = 0; i <= steps; i++) { const a = (i / steps) * (Math.PI / 2); pts.push(V2(radius - bevel + Math.cos(a) * bevel, y0 + height - bevel + Math.sin(a) * bevel)); }
  pts.push(V2(0, y0 + height));
  return pts;
}

export function roundedRectShape(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

export function heartShape(size = 1) {
  const k = size, s = new THREE.Shape();
  s.moveTo(0, 0.24 * k);
  s.bezierCurveTo(0.06 * k, 0.44 * k, 0.26 * k, 0.52 * k, 0.4 * k, 0.45 * k);
  s.bezierCurveTo(0.58 * k, 0.36 * k, 0.58 * k, 0.1 * k, 0.46 * k, -0.05 * k);
  s.bezierCurveTo(0.33 * k, -0.21 * k, 0.12 * k, -0.33 * k, 0, -0.47 * k);
  s.bezierCurveTo(-0.12 * k, -0.33 * k, -0.33 * k, -0.21 * k, -0.46 * k, -0.05 * k);
  s.bezierCurveTo(-0.58 * k, 0.1 * k, -0.58 * k, 0.36 * k, -0.4 * k, 0.45 * k);
  s.bezierCurveTo(-0.26 * k, 0.52 * k, -0.06 * k, 0.44 * k, 0, 0.24 * k);
  return s;
}

export function starShape(outer = 0.5, inner = 0.24, points = 5) {
  const s = new THREE.Shape();
  for (let i = 0; i <= points * 2; i++) {
    const r = i % 2 ? inner : outer, a = Math.PI / 2 + (i / (points * 2)) * Math.PI * 2;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  return s;
}

export function puffyExtrude(shape, depth, bevel, segs = 5) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.85, bevelSegments: segs, curveSegments: 28 });
  g.center(); g.computeVertexNormals(); return g;
}

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function shadowAll(obj, cast = true, receive = true) { obj.traverse(o => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = receive; } }); return obj; }

// ---------- 과일 장식 ----------
export function makeStrawberry(scale = 1) {
  const g = new THREE.Group();
  const pts = [];
  for (let i = 0; i <= 18; i++) { const t = i / 18, y = -0.5 + t; const r = Math.sin(Math.pow(t, 0.75) * Math.PI * 0.92) * 0.42 * (0.55 + 0.45 * t); pts.push(V2(Math.max(0.001, r), y)); }
  pts[0].x = 0; pts.push(V2(0, 0.5));
  const body = new THREE.Mesh(lathe(pts, 32), clay('#ff8fab', { sheenColor: new THREE.Color('#ffd0dc') }));
  g.add(body);
  const seedGeo = new THREE.SphereGeometry(0.03, 8, 6); seedGeo.scale(1, 1.6, 0.7);
  const seeds = new THREE.InstancedMesh(seedGeo, clay('#fff3c9'), 26), m = new THREE.Object3D();
  for (let i = 0; i < 26; i++) {
    const t = 0.12 + (i / 26) * 0.75, a = i * 2.399, y = -0.5 + t, r = Math.sin(Math.pow(t, 0.75) * Math.PI * 0.92) * 0.42 * (0.55 + 0.45 * t) + 0.005;
    m.position.set(Math.cos(a) * r, y, Math.sin(a) * r); m.lookAt(Math.cos(a) * 2, y, Math.sin(a) * 2); m.rotateX(Math.PI / 2); m.updateMatrix(); seeds.setMatrixAt(i, m.matrix);
  }
  g.add(seeds);
  const leafMat = clay('#9edcab'), leafGeo = new THREE.SphereGeometry(0.16, 16, 10); leafGeo.scale(1, 0.28, 0.5); leafGeo.translate(0.14, 0, 0);
  for (let i = 0; i < 5; i++) { const leaf = new THREE.Mesh(leafGeo, leafMat); leaf.position.y = 0.47; leaf.rotation.set(0, i * Math.PI * 0.4, -0.25); g.add(leaf); }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.16, 10), leafMat); stem.position.y = 0.58; stem.rotation.z = 0.25; g.add(stem);
  g.scale.setScalar(scale); return shadowAll(g);
}

export function makeBanana(scale = 1) {
  const g = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([V3(-0.5, 0.12, 0), V3(-0.25, -0.08, 0), V3(0.05, -0.14, 0), V3(0.32, -0.04, 0), V3(0.52, 0.2, 0)]);
  const tube = new THREE.TubeGeometry(curve, 48, 0.15, 14, false);
  const pos = tube.attributes.position, uv = tube.attributes.uv, p = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i); curve.getPointAt(u, c); p.fromBufferAttribute(pos, i).sub(c);
    const taper = Math.pow(Math.sin(Math.PI * (0.04 + 0.92 * u)), 0.55); p.multiplyScalar(taper); p.y *= 0.92; pos.setXYZ(i, c.x + p.x, c.y + p.y, c.z + p.z);
  }
  tube.computeVertexNormals();
  const mat = clay('#ffd966', { sheenColor: new THREE.Color('#fff4c4') });
  g.add(new THREE.Mesh(tube, mat));
  const capA = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), mat); capA.position.copy(curve.getPointAt(0)); g.add(capA);
  const tipMat = clay('#a7845c');
  const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.14, 10), tipMat); tip.position.copy(curve.getPointAt(1)).add(V3(0.03, 0.05, 0)); tip.rotation.z = -0.6; g.add(tip);
  const end = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), tipMat); end.position.copy(curve.getPointAt(0)).add(V3(-0.02, 0.01, 0)); g.add(end);
  g.scale.setScalar(scale); return shadowAll(g);
}

export function makeBlueberry(scale = 1) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 28, 20), clay('#8f8ae6', { sheenColor: new THREE.Color('#d9d4ff'), roughness: 0.55 }));
  body.scale.set(1, 0.9, 1); g.add(body);
  const crown = new THREE.Mesh(puffyExtrude(starShape(0.12, 0.06, 5), 0.02, 0.02, 3), clay('#5f5bb8'));
  crown.rotation.x = -Math.PI / 2; crown.position.y = 0.27; g.add(crown);
  const hi = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 }));
  hi.position.set(-0.13, 0.12, 0.22); hi.scale.set(1, 0.6, 0.4); g.add(hi);
  g.scale.setScalar(scale); return shadowAll(g);
}
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

export function makeBlueberryCluster(scale = 1) {
  const g = new THREE.Group();
  [[-0.2, 0, 0.05, 1], [0.2, 0.02, 0, 0.95], [0, 0.04, 0.26, 0.85]].forEach(([x, y, z, s]) => { const b = makeBlueberry(s); b.position.set(x, y, z); b.rotation.y = x * 3; g.add(b); });
  g.scale.setScalar(scale); return g;
}

export const FRUIT_MAKERS = { strawberry: makeStrawberry, banana: makeBanana, blueberry: makeBlueberry };

// ---------- 캡슐 ----------
const capsuleGeoCache = new Map();
function capsuleGeometries(r) {
  if (capsuleGeoCache.has(r)) return capsuleGeoCache.get(r);
  const band = r * 0.22, pts = [];
  for (let i = 0; i <= 14; i++) { const a = (i / 14) * (Math.PI / 2); pts.push(V2(Math.sin(a) * r, -band - Math.cos(a) * r)); }
  pts.push(V2(r, 0));
  const bottom = lathe(pts, 40);
  const tpts = pts.map(p => V2(p.x, -p.y)).reverse();
  const top = lathe(tpts, 40);
  const seam = new THREE.TorusGeometry(r * 1.005, r * 0.05, 10, 48); seam.rotateX(Math.PI / 2);
  // 비틀 때 위·아래가 돌아가는 게 보이도록: 위쪽 하트 스티커, 아래쪽 걸쇠
  const sticker = puffyExtrude(heartShape(r * 0.62), r * 0.04, r * 0.05, 3);
  const tab = new THREE.CapsuleGeometry(r * 0.09, r * 0.22, 4, 10);
  const dot = new THREE.SphereGeometry(r * 0.07, 10, 8);
  const geos = { bottom, top, seam, band, sticker, tab, dot };
  capsuleGeoCache.set(r, geos); return geos;
}

const capsuleMatCache = new Map();
function capsuleMaterials(color, glow) {
  const key = color + glow;
  if (capsuleMatCache.has(key)) return capsuleMatCache.get(key);
  const mats = {
    bottom: jelly(color, 0.9, { sheenColor: new THREE.Color(glow), emissive: new THREE.Color(color), emissiveIntensity: 0.06 }),
    top: jelly(new THREE.Color(glow).lerp(new THREE.Color('#ffffff'), 0.4), 0.42, { depthWrite: false }),
    seam: gloss('#fffaf2'),
    deco: gloss(new THREE.Color(color).offsetHSL(0, 0.12, -0.08), { emissive: new THREE.Color(color), emissiveIntensity: 0.12 })
  };
  capsuleMatCache.set(key, mats); return mats;
}

// 위·아래 반쪽이 분리되는 젤리 캡슐. 축은 로컬 y.
export function makeCapsule({ color, glow }, r = 0.14, { unique = false } = {}) {
  const geos = capsuleGeometries(r);
  let mats = capsuleMaterials(color, glow);
  if (unique) mats = { bottom: mats.bottom.clone(), top: mats.top.clone(), seam: mats.seam.clone(), deco: mats.deco.clone() };
  const g = new THREE.Group();
  const bottom = new THREE.Group(), top = new THREE.Group();
  const bMesh = new THREE.Mesh(geos.bottom, mats.bottom); bMesh.castShadow = true; bMesh.receiveShadow = true;
  const seam = new THREE.Mesh(geos.seam, mats.seam); seam.position.y = -geos.band * 0.15;
  const tab = new THREE.Mesh(geos.tab, mats.seam); tab.position.set(0, -geos.band * 0.6, r * 1.02); bottom.add(tab);
  bottom.add(bMesh, seam);
  const tMesh = new THREE.Mesh(geos.top, mats.top); tMesh.renderOrder = 2;
  // 하트 스티커: 위 반구 표면(앞쪽 위)에 붙임
  const a = 0.62, sticker = new THREE.Mesh(geos.sticker, mats.deco);
  sticker.position.set(0, geos.band + Math.cos(a) * r * 1.01, Math.sin(a) * r * 1.01); sticker.rotation.x = -(Math.PI / 2 - a) ; sticker.renderOrder = 3;
  const dots = [[0.9, 1.9], [0.45, -2.2], [1.1, -0.6]].map(([pa, th]) => { const d = new THREE.Mesh(geos.dot, mats.seam); d.position.set(Math.sin(pa) * Math.sin(th) * r * 1.0, geos.band + Math.cos(pa) * r * 1.0, Math.sin(pa) * Math.cos(th) * r * 1.0); d.scale.set(1, 1, 0.5); d.lookAt(d.position.clone().multiplyScalar(2)); return d; });
  top.add(tMesh, sticker, ...dots);
  g.add(bottom, top);
  g.userData = { r, top, bottom, mats, half: r + geos.band };
  return g;
}

// ---------- 코인 ----------
let coinAssets = null;
export function makeCoin() {
  if (!coinAssets) {
    const face = canvasTexture(256, 256, (c, w) => {
      const gr = c.createRadialGradient(w * 0.42, w * 0.38, 10, w / 2, w / 2, w / 2);
      gr.addColorStop(0, '#fff3c8'); gr.addColorStop(0.6, '#ffd98c'); gr.addColorStop(1, '#f2b866');
      c.fillStyle = gr; c.fillRect(0, 0, w, w);
      c.strokeStyle = 'rgba(214,150,70,.55)'; c.lineWidth = 7; c.beginPath(); c.arc(w / 2, w / 2, w * 0.4, 0, Math.PI * 2); c.stroke();
      c.save(); c.translate(w / 2, w / 2 + 6); c.scale(2.3, 2.3);
      const hp = new Path2D('M0 -9 C3 -20 18 -20 20 -8 C22 3 9 12 0 19 C-9 12 -22 3 -20 -8 C-18 -20 -3 -20 0 -9 Z');
      c.fillStyle = 'rgba(205,128,60,.45)'; c.translate(1.2, 1.4); c.fill(hp); c.translate(-1.2, -1.4);
      c.fillStyle = '#ff9fbb'; c.fill(hp); c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(-9, -9, 4.5, 3, -0.5, 0, Math.PI * 2); c.fill();
      c.restore();
      c.fillStyle = 'rgba(190,120,55,.75)'; c.font = 'bold 22px system-ui, sans-serif'; c.textAlign = 'center';
      const word = 'CAPSULE ✦ COIN ✦ ';
      for (let i = 0; i < word.length; i++) { c.save(); c.translate(w / 2, w / 2); c.rotate(-Math.PI * 0.62 + i * 0.205); c.fillText(word[i], 0, -w * 0.43 + 20); c.restore(); }
    });
    const goldSide = gloss('#ffd27e', { metalness: 0.35, roughness: 0.28, sheen: 0 });
    const goldFace = gloss('#ffffff', { map: face, metalness: 0.25, roughness: 0.32, sheen: 0 });
    coinAssets = {
      body: new THREE.CylinderGeometry(0.13, 0.13, 0.034, 48),
      rim: new THREE.TorusGeometry(0.128, 0.019, 10, 48).rotateX(Math.PI / 2),
      mats: [goldSide, goldFace, goldFace], rimMat: goldSide
    };
  }
  const g = new THREE.Group();
  const body = new THREE.Mesh(coinAssets.body, coinAssets.mats);
  const rimTop = new THREE.Mesh(coinAssets.rim, coinAssets.rimMat); rimTop.position.y = 0.012;
  const rimBot = new THREE.Mesh(coinAssets.rim, coinAssets.rimMat); rimBot.position.y = -0.012;
  g.add(body, rimTop, rimBot);
  return shadowAll(g, true, false);
}

// ---------- 립마스크 제품 ----------
export function labelTexture(product) {
  const m = product.model;
  return canvasTexture(2048, 300, (c, w, h) => {
    c.fillStyle = m.jar; c.fillRect(0, 0, w, h);
    // 정면 ±50° 안에 들어오도록 폭을 맞춤(캔버스 폭 = 360°)
    const drawFront = cx => {
      c.fillStyle = m.label; c.globalAlpha = 0.14; c.beginPath(); c.roundRect(cx - 300, 30, 600, 236, 70); c.fill(); c.globalAlpha = 1;
      c.fillStyle = m.label; c.textAlign = 'center';
      const title = product.short.toUpperCase(); let fs = 84;
      do { c.font = `800 ${fs}px "Apple SD Gothic Neo", system-ui, sans-serif`; fs -= 4; } while (c.measureText(title).width > 540 && fs > 40);
      c.fillText(title, cx, 128);
      c.font = '700 38px system-ui, sans-serif'; c.globalAlpha = 0.85; c.fillText('LIP SLEEPING MASK', cx, 182); c.globalAlpha = 1;
      // 말랑 세계관: 점 눈 + 볼터치 얼굴
      c.fillStyle = '#5b4a6b'; [-30, 30].forEach(dx => { c.beginPath(); c.arc(cx + dx, 228, 8, 0, Math.PI * 2); c.fill(); });
      c.strokeStyle = '#5b4a6b'; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.arc(cx, 228, 11, 0.25 * Math.PI, 0.75 * Math.PI); c.stroke();
      c.fillStyle = 'rgba(255,140,170,.45)'; [-66, 66].forEach(dx => { c.beginPath(); c.ellipse(cx + dx, 238, 19, 10, 0, 0, Math.PI * 2); c.fill(); });
    };
    drawFront(0); drawFront(w); // 실린더 UV u=0(=1)이 +z 정면
  });
}

export function makeLipMask(product) {
  const m = product.model, g = new THREE.Group();
  const jarMat = new THREE.MeshPhysicalMaterial({ color: m.jar, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.5, sheenColor: new THREE.Color(m.balm), transmission: 0, iridescence: 0.15 });
  const jar = new THREE.Mesh(lathe(roundedCylinderProfile(0.2, 0.17, 0.05, 8), 48), jarMat); g.add(jar);
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.2025, 0.2025, 0.1, 64, 1, true), new THREE.MeshPhysicalMaterial({ map: labelTexture(product), roughness: 0.35, clearcoat: 0.6 }));
  label.position.y = 0.088; label.rotation.y = 0; g.add(label);
  const lidMat = gloss(m.lid, { sheenColor: new THREE.Color('#ffffff') });
  const lidPts = [V2(0, 0)];
  for (let i = 0; i <= 10; i++) { const a = (i / 10) * (Math.PI / 2); lidPts.push(V2(0.205 + Math.sin(a) * 0.012, Math.sin(a) * 0.012)); }
  for (let i = 0; i <= 12; i++) { const a = (i / 12) * (Math.PI / 2); lidPts.push(V2(0.217 - (1 - Math.cos(a)) * 0.06, 0.03 + Math.sin(a) * 0.075)); }
  lidPts.push(V2(0.1, 0.112), V2(0, 0.118));
  const lid = new THREE.Mesh(lathe(lidPts, 48), lidMat); lid.position.y = 0.168; g.add(lid);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.212, 0.012, 10, 64).rotateX(Math.PI / 2), gloss('#fffaf2')); ring.position.y = 0.172; g.add(ring);
  const topper = FRUIT_MAKERS[product.fruit] ? FRUIT_MAKERS[product.fruit](product.fruit === 'banana' ? 0.26 : 0.2) : null;
  if (topper) {
    topper.position.y = product.fruit === 'banana' ? 0.32 : 0.36;
    if (product.fruit === 'banana') topper.rotation.set(0, 0.4, 0.15);
    g.add(topper);
  }
  // 밤이 살짝 비치는 안쪽 광택(뚜껑 아래 젤리)
  const balm = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 40), gloss(m.balm, { transparent: true, opacity: 0.9 })); balm.position.y = 0.168; g.add(balm);
  g.position.y = -0.2; // 원점이 대략 제품 중심이 되도록
  const root = new THREE.Group(); root.add(g);
  root.userData.height = 0.5;
  return shadowAll(root);
}

const gltfLoader = new GLTFLoader();
export async function loadProductModel(product) {
  if (product.model?.type === 'gltf' && product.model.url) {
    try {
      const gltf = await gltfLoader.loadAsync(product.model.url);
      const obj = gltf.scene, box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
      const s = (product.model.scale || 0.5) / Math.max(size.x, size.y, size.z);
      obj.position.sub(center).multiplyScalar(s); obj.scale.setScalar(s);
      const root = new THREE.Group(); root.add(obj); root.position.y = product.model.y || 0; root.userData.height = 0.5;
      return shadowAll(root);
    } catch (e) { console.warn('GLB 로드 실패, 기본 모델 사용', e); }
  }
  return makeLipMask(product);
}

// ---------- 뽑기 기계 ----------
export const M = {
  baseTop: 0.3, bodyBottom: 0.3, bodyTop: 1.46, rim: 1.5, domeR: 0.82, domeCY: 1.753, domeFloor: 1.52,
  knobY: 1.08, slotY: 1.1, slotTheta: 0.62, hoodY: 0.62, trayZ: 1.26, trayFloor: 0.17, trayR: 0.3
};
export const bodyR = y => 0.8 + 0.1 * Math.sin(Math.PI * Math.min(1, Math.max(0, (y - M.bodyBottom) / (M.bodyTop - M.bodyBottom))));

function logoTexture(brand) {
  const t = canvasTexture(768, 288, (c, w, h) => {
    c.fillStyle = brand.signColor; c.fillRect(0, 0, w, h);
    c.fillStyle = brand.signInk; c.textAlign = 'center';
    c.font = '900 92px "Apple SD Gothic Neo", system-ui, sans-serif'; c.fillText(brand.name, w / 2, 138);
    c.globalAlpha = 0.7; c.font = '700 38px system-ui, sans-serif'; c.fillText('✦ ' + brand.sub + ' ✦', w / 2, 206); c.globalAlpha = 1;
  });
  if (brand.logoImage) { // 이미지 로고로 교체(불러오면 간판을 다시 그림)
    const img = new Image();
    img.onload = () => {
      const c = t.image, g = c.getContext('2d'), k = Math.min(c.width * 0.86 / img.width, c.height * 0.78 / img.height);
      g.fillStyle = brand.signColor; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, (c.width - img.width * k) / 2, (c.height - img.height * k) / 2, img.width * k, img.height * k); t.needsUpdate = true;
    };
    img.src = brand.logoImage;
  }
  return t;
}

function stickerTexture() {
  return canvasTexture(256, 256, (c, w) => {
    c.fillStyle = '#fff6fb'; c.beginPath(); c.arc(w / 2, w / 2, w / 2 - 4, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#ff9fbc'; c.lineWidth = 10; c.lineCap = 'round'; c.beginPath(); c.arc(w / 2, w / 2, 78, -Math.PI * 0.9, Math.PI * 0.45); c.stroke();
    const a = Math.PI * 0.45, ex = w / 2 + Math.cos(a) * 78, ey = w / 2 + Math.sin(a) * 78;
    c.fillStyle = '#ff9fbc'; c.beginPath(); c.moveTo(ex - 22, ey - 4); c.lineTo(ex + 8, ey - 18); c.lineTo(ex + 4, ey + 16); c.closePath(); c.fill();
    c.fillStyle = '#8a6fc4'; c.font = '900 44px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('TURN', w / 2, w / 2 + 6); c.font = '800 30px system-ui'; c.fillText('♥', w / 2, w / 2 + 44);
  });
}

export function buildMachine(brand) {
  const group = new THREE.Group();
  const lav = clay('#c9b6f2', { sheenColor: new THREE.Color('#f1e9ff') });
  const lavDeep = clay('#b19be8');
  const cream = gloss('#fff6ea', { roughness: 0.38, clearcoat: 0.7 });
  const pink = gloss('#ffa8c2');
  const dark = new THREE.MeshStandardMaterial({ color: '#5a4470', roughness: 0.9 });

  // 받침
  const base = new THREE.Mesh(lathe(roundedCylinderProfile(1.04, 0.3, 0.12, 8)), cream); group.add(base);
  const stripe = new THREE.Mesh(new THREE.TorusGeometry(1.035, 0.028, 10, 72).rotateX(Math.PI / 2), lavDeep); stripe.position.y = 0.15; group.add(stripe);
  // 몸통
  const bodyPts = [V2(0, 0.28), V2(0.7, 0.28), V2(0.77, 0.3)];
  for (let i = 1; i <= 24; i++) { const y = M.bodyBottom + (i / 24) * (M.bodyTop - M.bodyBottom - 0.04); bodyPts.push(V2(bodyR(y), y)); }
  bodyPts.push(V2(0.77, M.bodyTop), V2(0.6, M.bodyTop + 0.03), V2(0, M.bodyTop + 0.03));
  const body = new THREE.Mesh(lathe(bodyPts, 72), lav); group.add(body);
  // 장식 물방울 점
  const dotGeo = new THREE.SphereGeometry(0.035, 12, 8); dotGeo.scale(1, 1, 0.4);
  [[-1.25, 0.5], [-1.0, 1.25], [1.2, 0.48], [1.48, 1.22], [-1.6, 0.85], [2.2, 0.8], [-2.4, 1.0], [2.8, 0.55], [-2.9, 0.45]].forEach(([th, y], i) => {
    const r = bodyR(y) + 0.005, d = new THREE.Mesh(dotGeo, i % 2 ? cream : pink);
    d.position.set(Math.sin(th) * r, y, Math.cos(th) * r); d.rotation.y = th; group.add(d);
  });
  // 칼라 + 전구
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.085, 14, 72).rotateX(Math.PI / 2), cream); collar.position.y = M.rim; group.add(collar);
  const bulbs = [], bulbGeo = new THREE.SphereGeometry(0.052, 14, 10);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2, mat = new THREE.MeshStandardMaterial({ color: '#fff3df', emissive: new THREE.Color(i % 2 ? '#ffd36e' : '#ff9fc0'), emissiveIntensity: 0, roughness: 0.3 });
    const b = new THREE.Mesh(bulbGeo, mat); b.position.set(Math.sin(a) * 0.865, M.rim + 0.02, Math.cos(a) * 0.865); group.add(b); bulbs.push(b);
  }
  // 돔 바닥 + 유리
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(0.79, 0.79, 0.04, 64), clay('#fff1f5')); floor.position.y = M.domeFloor - 0.02; group.add(floor);
  const thetaLen = Math.PI - Math.asin(0.78 / M.domeR);
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.04, transparent: true, opacity: 0.16, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false, iridescence: 0.4, iridescenceIOR: 1.3, specularIntensity: 1 });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(M.domeR, 64, 40, 0, Math.PI * 2, 0, thetaLen), glassMat);
  dome.position.y = M.domeCY; dome.renderOrder = 5; group.add(dome);
  const streakMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
  const streak = new THREE.Mesh(new THREE.SphereGeometry(M.domeR + 0.004, 24, 16, -0.95, 0.16, 0.45, 0.9), streakMat); streak.position.y = M.domeCY; streak.renderOrder = 6; group.add(streak);
  const streak2 = new THREE.Mesh(new THREE.SphereGeometry(M.domeR + 0.004, 12, 8, -0.7, 0.05, 0.55, 0.6), streakMat); streak2.position.y = M.domeCY; streak2.renderOrder = 6; group.add(streak2);
  const domeLight = new THREE.PointLight('#ffd7e6', 0, 2.4, 1.5); domeLight.position.set(0, M.domeCY - 0.05, 0.1); group.add(domeLight);
  // 꼭대기 크라운 + 간판 + 과일
  const topY = M.domeCY + M.domeR - 0.03;
  const crown = new THREE.Mesh(lathe(roundedCylinderProfile(0.36, 0.14, 0.06, 6, 0)), lav); crown.position.y = topY - 0.03; group.add(crown);
  const crownRing = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.035, 10, 48).rotateX(Math.PI / 2), cream); crownRing.position.y = topY - 0.01; group.add(crownRing);
  const signW = 1.16, signH = 0.44;
  const sign = new THREE.Mesh(puffyExtrude(roundedRectShape(signW, signH, 0.17), 0.05, 0.035, 5), cream); sign.position.set(0, topY + 0.47, -0.08); group.add(sign);
  const signBorder = new THREE.Mesh(puffyExtrude(roundedRectShape(signW + 0.08, signH + 0.08, 0.2), 0.03, 0.03, 4), lavDeep); signBorder.position.set(0, topY + 0.47, -0.12); group.add(signBorder);
  const logoMat = new THREE.MeshPhysicalMaterial({ map: logoTexture(brand), roughness: 0.4, clearcoat: 0.6, transparent: true });
  const logo = new THREE.Mesh(new THREE.ShapeGeometry(roundedRectShape(signW - 0.06, signH - 0.06, 0.15), 12), logoMat);
  { const uv = logo.geometry.attributes.uv, p = logo.geometry.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / (signW - 0.06) + 0.5, p.getY(i) / (signH - 0.06) + 0.5); }
  logo.position.set(0, topY + 0.47, -0.08 + 0.065); group.add(logo);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.2, 16), cream); neck.position.set(0, topY + 0.16, -0.08); group.add(neck);
  const straw = makeStrawberry(0.36); straw.position.set(-0.36, topY + 0.15, 0.12); straw.rotation.set(0.1, 0.4, 0.22); group.add(straw);
  const banana = makeBanana(0.46); banana.position.set(0.36, topY + 0.14, 0.12); banana.rotation.set(0.2, -0.5, -0.1); group.add(banana);
  const berries = makeBlueberryCluster(0.34); berries.position.set(0.02, topY + 0.12, 0.3); group.add(berries);
  // 손잡이(하트) — 화면 앞쪽(+z)
  const kz = bodyR(M.knobY);
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.08, 48).rotateX(Math.PI / 2), cream); plate.position.set(0, M.knobY, kz - 0.005); group.add(plate);
  const plateRing = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.022, 10, 48), lavDeep); plateRing.position.set(0, M.knobY, kz + 0.03); group.add(plateRing);
  const knobPivot = new THREE.Group(); knobPivot.position.set(0, M.knobY, kz + 0.06); group.add(knobPivot);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.1, 16).rotateX(Math.PI / 2), cream); stem.position.z = 0.01; knobPivot.add(stem);
  const heartMat = gloss('#ff9fbc', { emissive: new THREE.Color('#ff7aa5'), emissiveIntensity: 0 });
  const heart = new THREE.Mesh(puffyExtrude(heartShape(0.44), 0.06, 0.05, 6), heartMat); heart.position.z = 0.09; knobPivot.add(heart);
  const knobCap = new THREE.Mesh(new THREE.SphereGeometry(0.055, 20, 14), cream); knobCap.scale.z = 0.55; knobCap.position.set(0, 0.02, 0.16); knobPivot.add(knobCap);
  const heartHi = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6 })); heartHi.scale.set(1.3, 0.7, 0.3); heartHi.position.set(-0.11, 0.09, 0.155); heartHi.rotation.z = 0.5; knobPivot.add(heartHi);
  // 코인 투입구 (오른쪽)
  const slot = new THREE.Group();
  const sr = bodyR(M.slotY);
  slot.position.set(Math.sin(M.slotTheta) * sr, M.slotY, Math.cos(M.slotTheta) * sr); slot.rotation.y = M.slotTheta; group.add(slot);
  const slotPlate = new THREE.Mesh(puffyExtrude(roundedRectShape(0.2, 0.32, 0.08), 0.04, 0.025, 4), cream); slotPlate.position.z = 0.01; slot.add(slotPlate);
  const slotGlowMat = new THREE.MeshBasicMaterial({ color: '#ffd36e', transparent: true, opacity: 0.0, depthWrite: false });
  const slotGlow = new THREE.Mesh(new THREE.ShapeGeometry(roundedRectShape(0.075, 0.21, 0.035), 8), slotGlowMat); slotGlow.position.z = 0.0455; slot.add(slotGlow);
  const slotHole = new THREE.Mesh(new THREE.ShapeGeometry(roundedRectShape(0.034, 0.17, 0.017), 8), dark); slotHole.position.z = 0.047; slot.add(slotHole);
  const slotArrow = new THREE.Mesh(puffyExtrude(heartShape(0.07), 0.005, 0.008, 2), pink); slotArrow.position.set(0, -0.115, 0.05); slot.add(slotArrow);
  // TURN 스티커 (왼쪽)
  const st = new THREE.Mesh(new THREE.CircleGeometry(0.13, 40), new THREE.MeshPhysicalMaterial({ map: stickerTexture(), roughness: 0.4, clearcoat: 0.5, transparent: true }));
  const stY = 1.12, stR = bodyR(stY) + 0.01; st.position.set(Math.sin(-0.6) * stR, stY, Math.cos(-0.6) * stR); st.rotation.y = -0.6; group.add(st);
  // 배출구 후드 + 덮개 + 트레이
  const hz = bodyR(M.hoodY);
  const hoodOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.3, 40, 1, true).rotateX(Math.PI / 2), cream); hoodOuter.position.set(0, M.hoodY, hz + 0.02); group.add(hoodOuter);
  const hoodInner = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.3, 40, 1, true).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#4e3a66', roughness: 1, side: THREE.BackSide })); hoodInner.position.copy(hoodOuter.position); group.add(hoodInner);
  const hoodBack = new THREE.Mesh(new THREE.CircleGeometry(0.18, 32), dark); hoodBack.position.set(0, M.hoodY, hz - 0.1); group.add(hoodBack);
  const hoodLip = new THREE.Mesh(new THREE.TorusGeometry(0.192, 0.03, 12, 40), cream); hoodLip.position.set(0, M.hoodY, hz + 0.17); group.add(hoodLip);
  const flapPivot = new THREE.Group(); flapPivot.position.set(0, M.hoodY + 0.17, hz + 0.17); group.add(flapPivot);
  const flap = new THREE.Mesh(new THREE.CircleGeometry(0.17, 32), new THREE.MeshPhysicalMaterial({ color: '#cbb8ff', transparent: true, opacity: 0.28, roughness: 0.1, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }));
  flap.position.y = -0.17; flap.renderOrder = 4; flapPivot.add(flap);
  const trayPts = [V2(0, M.trayFloor - 0.04), V2(M.trayR + 0.03, M.trayFloor - 0.04)];
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; trayPts.push(V2(M.trayR + 0.03 + Math.sin(a) * 0.045, M.trayFloor - 0.04 + (1 - Math.cos(a)) * 0.08)); }
  trayPts.push(V2(M.trayR - 0.02, M.trayFloor + 0.04), V2(M.trayR - 0.05, M.trayFloor), V2(0, M.trayFloor));
  const tray = new THREE.Mesh(lathe(trayPts, 48), cream); tray.position.z = M.trayZ; group.add(tray);
  const trayFloor = new THREE.Mesh(new THREE.CircleGeometry(M.trayR - 0.04, 40).rotateX(-Math.PI / 2), clay('#ffe3ec')); trayFloor.position.set(0, M.trayFloor + 0.002, M.trayZ); group.add(trayFloor);

  shadowAll(group);
  dome.castShadow = false; streak.castShadow = streak2.castShadow = false; flap.castShadow = false; slotGlow.castShadow = false; logo.castShadow = false;
  group.traverse(o => { if (o.isMesh && o.material.transparent && o !== dome) o.castShadow = false; });

  const parts = {
    knobPivot, heart, heartMat, bulbs, domeLight, dome, flapPivot, slot, slotGlow, slotGlowMat, logo, logoMat,
    knobWorld: new THREE.Vector3(0, M.knobY, kz + 0.15),
    slotWorld: () => slot.localToWorld(new THREE.Vector3(0, 0, 0.05)),
    hood: { y: M.hoodY, backZ: hz - 0.06, frontZ: hz + 0.17, innerR: 0.175 },
    tray: { z: M.trayZ, floor: M.trayFloor, r: M.trayR },
    dome: { cy: M.domeCY, r: M.domeR, floor: M.domeFloor, rimR: 0.78 }
  };
  return { group, parts };
}

// ---------- 무대·배경 ----------
export function buildStage() {
  const g = new THREE.Group();
  const stage = new THREE.Mesh(lathe(roundedCylinderProfile(3.2, 0.16, 0.1, 6, -0.16), 96), clay('#fff3f0', { sheenColor: new THREE.Color('#ffe6ef') }));
  stage.receiveShadow = true; g.add(stage);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(3.15, 0.05, 10, 120).rotateX(Math.PI / 2), clay('#e9dcff')); rim.position.y = -0.07; g.add(rim);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#f6ecff', roughness: 1 }));
  floor.position.y = -0.16; floor.receiveShadow = true; g.add(floor);
  // 뒤쪽 떠다니는 말랑 장식
  const blobs = [];
  [['#ffd3e1', -3.2, 3.6, -4, 0.55], ['#fff0b8', 3.4, 3.0, -4.6, 0.45], ['#dcd0ff', 2.6, 5.0, -6, 0.7], ['#ffe1ec', -2.4, 1.2, -3.2, 0.32], ['#d8f1e4', 3.6, 1.0, -3.6, 0.3], ['#e9e1ff', -4.4, 5.4, -7, 0.8]].forEach(([c, x, y, z, s], i) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), clay(c)); b.scale.setScalar(s); b.position.set(x, y, z); b.userData.base = b.position.clone(); b.userData.phase = i * 1.3; g.add(b); blobs.push(b);
  });
  const backdropMat = new THREE.ShaderMaterial({
    uniforms: { top: { value: new THREE.Color('#f5efff') }, bottom: { value: new THREE.Color('#ffe7ef') } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float t = smoothstep(-.15,.7,vP.y); gl_FragColor = vec4(mix(bottom, top, t), 1.); }',
    side: THREE.BackSide, depthWrite: false
  });
  const backdrop = new THREE.Mesh(new THREE.SphereGeometry(40, 32, 20), backdropMat); g.add(backdrop);
  return { group: g, backdrop, backdropMat, floor, blobs };
}

// 반사용 환경맵: 부드러운 소프트박스 방
export function buildEnvironment(renderer) {
  const env = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true }));
  const col = [], p = room.geometry.attributes.position, top = new THREE.Color('#fbf7ff'), bot = new THREE.Color('#f2dfe9'), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { c.copy(bot).lerp(top, (p.getY(i) / 10 + 1) / 2); col.push(c.r * 0.7, c.g * 0.7, c.b * 0.7); }
  room.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); env.add(room);
  const box = (x, y, z, w, h, k, color = '#ffffff') => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
  box(-4, 6, 5, 5, 3, 4); box(6, 3, 3, 3, 4, 2.2, '#ffe9f1'); box(0, 2, -7, 8, 2, 1.4, '#ece4ff'); box(0, 9, 0, 6, 6, 1.6);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.03).texture; pmrem.dispose();
  return tex;
}
