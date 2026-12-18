// Shared art style for every popup minigame (harvest, smoothie, decorating, capsule…).
// One palette, one soft "clay toy" material, one light rig, so all games read as one world.
import * as THREE from '../../vendor/three.module.min.js';

export { THREE };

// Proposed brand colours (temporary values from the art direction, change here only).
export const PALETTE = Object.freeze({
  lavender: '#C7A5DB',
  strawberryMilk: '#F3ADC1',
  bananaCream: '#F8DDA1',
  milkyCream: '#FFF1E4',
  softMint: '#BFD6C2',
  ivory: '#FAF6F2',
  // Supporting tones derived from the palette (deeper / lighter steps of the same hues).
  lavenderDeep: '#A988C2',
  lavenderLight: '#E6D6F0',
  berry: '#EE8193',
  berryDeep: '#D9687C',
  banana: '#F7D47A',
  mintDeep: '#93BC9D',
  mintDark: '#79A585',
  cocoa: '#D9B39B',
  cocoaDeep: '#B98E77',
  ink: '#6B4F63'
});

// A low-frequency "thumb-pressed clay" bump map: soft blotches, no visible pattern.
let clayNoise = null;
function clayNoiseTexture() {
  if (clayNoise) return clayNoise;
  const size = 256, c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, size, size);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 260; i++) {
    const x = rnd() * size, y = rnd() * size, r = 6 + rnd() * 22, v = rnd() > .5 ? 255 : 0;
    // Draw each blotch wrapped so the texture tiles without seams.
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      const grad = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      grad.addColorStop(0, `rgba(${v},${v},${v},.10)`); grad.addColorStop(1, `rgba(${v},${v},${v},0)`);
      g.fillStyle = grad; g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
    }
  }
  clayNoise = new THREE.CanvasTexture(c); clayNoise.wrapS = clayNoise.wrapT = THREE.RepeatWrapping; clayNoise.repeat.set(2, 2);
  return clayNoise;
}

// Matte, soft clay. `gloss` 0..1 adds a faint satin sheet (never a hard plastic shine).
export function clay(color, { gloss = 0, bump = 1, ...extra } = {}) {
  return new THREE.MeshPhysicalMaterial({
    color, roughness: .78 - gloss * .25, metalness: 0,
    sheen: .45, sheenRoughness: .85, sheenColor: new THREE.Color('#fff8f2'),
    clearcoat: gloss * .25, clearcoatRoughness: .65,
    bumpMap: bump ? clayNoiseTexture() : null, bumpScale: .35 * bump,
    ...extra
  });
}

// Rounded box with analytic normals (no seams): every corner is a quarter sphere.
export function roundedBox(w, h, d, r = .1, segments = 6) {
  const g = new THREE.BoxGeometry(w, h, d, segments, segments, segments);
  const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(), inner = new THREE.Vector3(w / 2 - r, h / 2 - r, d / 2 - r), o = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const c = new THREE.Vector3(THREE.MathUtils.clamp(v.x, -inner.x, inner.x), THREE.MathUtils.clamp(v.y, -inner.y, inner.y), THREE.MathUtils.clamp(v.z, -inner.z, inner.z));
    o.subVectors(v, c);
    if (o.lengthSq() > 1e-10) { o.normalize(); n.setXYZ(i, o.x, o.y, o.z); v.copy(c).addScaledVector(o, r); }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

// A puck with a fully rounded rim (diorama bases, coins, plates).
export function roundedDisc(radius, height, bevel = height / 2, segments = 64) {
  const pts = [new THREE.Vector2(0, -height / 2)];
  for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (i / 8) * Math.PI; pts.push(new THREE.Vector2(radius - bevel + Math.cos(a) * bevel, (Math.sin(a) * (height / 2)))); }
  pts.push(new THREE.Vector2(0, height / 2));
  return new THREE.LatheGeometry(pts, segments);
}

// Soft contact shadow under objects (cheap ambient occlusion feel).
let blobTexture = null;
export function contactShadow(width, depth, opacity = .28, color = '#8a6a80') {
  if (!blobTexture) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64); grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(.55, 'rgba(255,255,255,.45)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128); blobTexture = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), new THREE.MeshBasicMaterial({ map: blobTexture, color, transparent: true, opacity, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.renderOrder = -1; return m;
}

// Renderer + light rig shared by the games: soft key light with gentle shadows, warm sky,
// lavender bounce from below, filmic tone mapping so pastel colours never clip.
export function createWorld(canvasParent, { shadows = true } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = shadows; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  canvasParent.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(PALETTE.ivory, 18, 34);
  const camera = new THREE.PerspectiveCamera(30, 1, .1, 80);
  const hemi = new THREE.HemisphereLight('#fffaf6', '#eadcf0', 1.6); scene.add(hemi);
  const key = new THREE.DirectionalLight('#fff5ec', 2.0); key.position.set(3.5, 9, 6);
  key.castShadow = shadows; key.shadow.mapSize.set(1536, 1536); key.shadow.bias = -.0004; key.shadow.normalBias = .02; key.shadow.radius = 6;
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 30 });
  scene.add(key);
  const fill = new THREE.DirectionalLight('#e3d4f6', .55); fill.position.set(-6, 3, 2); scene.add(fill);
  const rim = new THREE.DirectionalLight('#ffe6ef', .45); rim.position.set(0, 4, -8); scene.add(rim);
  return { renderer, scene, camera, lights: { hemi, key, fill, rim } };
}

// Fit the camera so that every point of `bounds` (array of Vector3) is on screen, looking along
// `direction` at a 3/4 angle. `margin` is in NDC units: [left, right, bottom, top].
export function fitCamera(camera, aspect, target, direction, bounds, margin = [.06, .06, .06, .2]) {
  camera.aspect = aspect; camera.updateProjectionMatrix();
  const dir = direction.clone().normalize(), p = new THREE.Vector3(), center = target.clone();
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize(), up = new THREE.Vector3(0, 1, 0);
  const place = dist => { camera.position.copy(center).addScaledVector(dir, dist); camera.lookAt(center); camera.updateMatrixWorld(true); };
  const extent = dist => {
    place(dist); let minX = 1, maxX = -1, minY = 1, maxY = -1;
    for (const b of bounds) { p.copy(b).project(camera); minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
    return { minX, maxX, minY, maxY };
  };
  const ok = r => r.minX >= -1 + margin[0] && r.maxX <= 1 - margin[1] && r.minY >= -1 + margin[2] && r.maxY <= 1 - margin[3];
  const search = () => { let lo = 1, hi = 120; for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (ok(extent(mid))) hi = mid; else lo = mid; } return hi; };
  let dist = search();
  // Centre the content inside the free area (both axes), then fit the distance again.
  for (let k = 0; k < 4; k++) {
    const r = extent(dist), tanY = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * dist;
    const wantX = (margin[0] - margin[1]) / 2, haveX = (r.minX + r.maxX) / 2, wantY = (margin[2] - margin[3]) / 2, haveY = (r.minY + r.maxY) / 2;
    center.addScaledVector(right, (haveX - wantX) * tanY * aspect);
    center.addScaledVector(up, (haveY - wantY) * tanY);
    dist = search();
  }
  place(dist);
  return { distance: dist, position: camera.position.clone(), target: center.clone() };
}

// Easing helpers used by every game for a consistent "squishy" feel.
export const ease = {
  outCubic: t => 1 - (1 - t) ** 3,
  inOutCubic: t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2,
  outBack: (t, s = 1.7) => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2,
  // Damped spring from 0 to 1 (overshoots and settles) — the "몽글" growth.
  jelly: (t, freq = 12, damp = 5.5) => t <= 0 ? 0 : 1 - Math.exp(-damp * t) * Math.cos(freq * t)
};
