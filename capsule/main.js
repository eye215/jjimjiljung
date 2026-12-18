// 3D 캡슐 뽑기 POC — 상태 흐름: idle(코인) → ready(손잡이) → dispensing(배출) → focus(열기) → reveal(공개) → result(획득)
import * as THREE from 'three';
import { BRAND, CONFIG, PRODUCTS, DEFAULT_THEME } from './products.js?v=cap-3';
import { pickProduct, loadState, saveState, insertCoin, consumeCredit, addToCollection, resetCoins, resetCollection, advanceKnob, wrapAngle, clicksBetween, handoffPayload } from './logic.js?v=cap-3';
import { buildMachine, buildStage, buildEnvironment, makeCapsule, makeCoin, loadProductModel, makeLipMask } from './models.js?v=cap-3';
import { createFx, createBlurRenderer } from './fx.js?v=cap-3';
import { createAudio } from './audio.js?v=cap-3';
import { renderProgress, stepTag, FLOW, embedded, tellShell, clearAll } from './flow.js?v=cap-3';
const EMBED = embedded();

const $ = s => document.querySelector(s);
const canvas = $('#stage');
const ui = {
  guide: $('#guide'), step: $('#guide-step'), text: $('#guide-text'), coinCount: $('#coin-count'), coinChip: $('#coin-chip'),
  hintSlot: $('#hint-slot'), knobRing: $('#knob-ring'), knobArc: $('#knob-arc'), hintOpen: $('#hint-open'), openFill: $('#open-fill'),
  flash: $('#flash'), result: $('#result'), toast: $('#toast'), collection: $('#collection'), grid: $('#col-grid'), colBadge: $('#col-badge'),
  colStat: $('#col-stat'), sound: $('#btn-sound')
};
$('#brand-name').textContent = BRAND.name; $('#brand-sub').textContent = BRAND.sub;

// ---------- 렌더러·씬 ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene();
const envTex = buildEnvironment(renderer);
scene.environment = envTex; scene.environmentIntensity = 0.8;
const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 120); scene.add(camera);
camera.layers.enable(1);
const blur = createBlurRenderer(renderer);
const fx = createFx(scene, camera);
const audio = createAudio();

const hemi = new THREE.HemisphereLight('#fff4ea', '#e4d6ff', 1.25);
const key = new THREE.DirectionalLight('#fffaf3', 2.3); key.position.set(2.6, 5.5, 4.4); key.castShadow = true;
key.shadow.mapSize.set(1024, 1024); key.shadow.camera.left = -2.6; key.shadow.camera.right = 2.6; key.shadow.camera.top = 3.6; key.shadow.camera.bottom = -1.4; key.shadow.camera.near = 1; key.shadow.camera.far = 14; key.shadow.radius = 6; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02;
const fill = new THREE.DirectionalLight('#e7dcff', 0.7); fill.position.set(-4, 2.5, 2);
const rim = new THREE.DirectionalLight('#ffd6e6', 1.1); rim.position.set(-1.5, 3.5, -4);
const revealLight = new THREE.PointLight('#ffffff', 0, 6, 1.4);
[hemi, key, fill, rim, revealLight].forEach(l => { l.layers.enableAll(); scene.add(l); });
scene.add(key.target);

const stage = buildStage(); scene.add(stage.group);
scene.fog = new THREE.Fog('#ffe7ef', 11, 26);
const { group: machine, parts } = buildMachine(BRAND); scene.add(machine);

// ---------- 테마(배경·조명 색) ----------
const theme = {}; const themeTarget = {};
const THEME_KEYS = ['top', 'bottom', 'light', 'key', 'accent'];
THEME_KEYS.forEach(k => { theme[k] = new THREE.Color(DEFAULT_THEME[k]); themeTarget[k] = new THREE.Color(DEFAULT_THEME[k]); });
function setTheme(t) { THEME_KEYS.forEach(k => themeTarget[k].set(t[k])); document.documentElement.style.setProperty('--accent', t.accent); document.documentElement.style.setProperty('--theme-top', t.top); document.documentElement.style.setProperty('--theme-bottom', t.bottom); }
function updateTheme(dt) {
  const k = 1 - Math.exp(-dt * 2.2);
  THEME_KEYS.forEach(n => theme[n].lerp(themeTarget[n], k));
  stage.backdropMat.uniforms.top.value.copy(theme.top); stage.backdropMat.uniforms.bottom.value.copy(theme.bottom);
  hemi.color.copy(theme.light); key.color.copy(theme.key); stage.floor.material.color.copy(theme.bottom).lerp(new THREE.Color('#ffffff'), 0.45);
  scene.fog.color.copy(theme.bottom); blur.tint.copy(theme.bottom).lerp(theme.top, 0.35); revealLight.color.copy(theme.light).lerp(new THREE.Color('#ffffff'), 0.4);
}
setTheme(DEFAULT_THEME);

// ---------- 저장 상태 ----------
const store = window.localStorage;
const state = loadState(store, CONFIG);
const save = () => saveState(store, CONFIG, state);
let phase = state.credit > 0 ? 'ready' : 'idle';

// ---------- 돔 안 캡슐 물리 ----------
const CAP_R = 0.14, CAP_RR = 0.155;
const domeC = new THREE.Vector3(0, parts.dome.cy, 0);
const caps = [];
function spawnDomeCapsule(product, pos) {
  const mesh = makeCapsule(product.capsule, CAP_R); machine.add(mesh);
  const c = { mesh, product, p: pos.clone(), v: new THREE.Vector3(), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6)), w: new THREE.Vector3(), removing: 0, scale: 1 };
  caps.push(c); return c;
}
const randomProduct = () => PRODUCTS[Math.floor(Math.random() * PRODUCTS.length)];
for (let i = 0; i < CONFIG.domeCapsules; i++) {
  spawnDomeCapsule(PRODUCTS[i % PRODUCTS.length], new THREE.Vector3((Math.random() - 0.5) * 0.9, parts.dome.floor + 0.2 + Math.random() * 0.7, (Math.random() - 0.5) * 0.9));
}
const tmpV = new THREE.Vector3(), tmpN = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), tmpQ = new THREE.Quaternion();
function stepCapsules(dt, quiet = false) {
  const floorY = parts.dome.floor + CAP_RR * 0.92, maxR = parts.dome.r - CAP_RR - 0.03;
  for (const c of caps) {
    if (c.removing) continue;
    c.v.y -= 6.5 * dt; c.v.multiplyScalar(Math.exp(-0.7 * dt)); c.p.addScaledVector(c.v, dt);
    if (c.p.y < floorY) { const imp = -c.v.y; c.p.y = floorY; if (c.v.y < 0) c.v.y = imp * 0.38; c.v.x *= 0.9; c.v.z *= 0.9; if (!quiet && imp > 0.7) audio.sfx.tock(imp / 3); }
    tmpV.subVectors(c.p, domeC); const L = tmpV.length();
    if (L > maxR) { tmpN.copy(tmpV).divideScalar(L); c.p.copy(domeC).addScaledVector(tmpN, maxR); const vn = c.v.dot(tmpN); if (vn > 0) c.v.addScaledVector(tmpN, -vn * 1.45); }
  }
  for (let i = 0; i < caps.length; i++) for (let j = i + 1; j < caps.length; j++) {
    const a = caps[i], b = caps[j]; if (a.removing || b.removing) continue;
    tmpV.subVectors(b.p, a.p); const L = tmpV.length(), min = CAP_RR * 2;
    if (L < min && L > 1e-5) {
      tmpN.copy(tmpV).divideScalar(L); const o = (min - L) / 2; a.p.addScaledVector(tmpN, -o); b.p.addScaledVector(tmpN, o);
      const rel = tmpV.subVectors(b.v, a.v).dot(tmpN);
      if (rel < 0) { const imp = -(1.3) * rel / 2; a.v.addScaledVector(tmpN, -imp); b.v.addScaledVector(tmpN, imp); if (!quiet && -rel > 1.2) audio.sfx.tock(-rel / 4); }
    }
  }
  for (const c of caps) {
    if (c.removing) continue;
    // 구르는 회전: 속도와 수직인 축으로
    tmpV.set(c.v.z, 0, -c.v.x).multiplyScalar(1 / CAP_RR); c.w.lerp(tmpV, Math.min(1, dt * 6));
    const ang = c.w.length() * dt; if (ang > 1e-5) { tmpQ.setFromAxisAngle(tmpN.copy(c.w).normalize(), ang); c.q.premultiply(tmpQ); }
  }
}
for (let i = 0; i < 360; i++) stepCapsules(1 / 60, true);
function agitate(strength, dir = 1) {
  for (const c of caps) {
    if (c.removing) continue;
    c.v.y += (0.7 + Math.random() * 1.1) * strength;
    c.v.x += ((Math.random() - 0.5) * 0.9 - c.p.z * 1.2 * dir) * strength;
    c.v.z += ((Math.random() - 0.5) * 0.9 + c.p.x * 1.2 * dir) * strength;
  }
}
function syncCapsules(dt) {
  for (let i = caps.length - 1; i >= 0; i--) {
    const c = caps[i];
    if (c.removing) {
      c.removing += dt; const t = Math.min(1, c.removing / 0.45);
      c.p.lerp(new THREE.Vector3(0, parts.dome.floor, 0.2), t * 0.3); c.scale = 1 - t;
      if (t >= 1) { machine.remove(c.mesh); caps.splice(i, 1); continue; }
    }
    c.mesh.position.copy(c.p); c.mesh.quaternion.copy(c.q); c.mesh.scale.setScalar(c.scale);
  }
}

// ---------- 코인(화면 아래, 카메라에 붙은 3D 오브젝트) ----------
const coinTray = new THREE.Group(); camera.add(coinTray);
const COIN_DEPTH = 4, COIN_SCALE = 0.62;
const coins = [];
let trayLayout = { y: -1, spacing: 0.3 };
function hudPoint(ndcX, ndcY, depth, out = new THREE.Vector3()) {
  const hh = depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), hw = hh * camera.aspect;
  const vo = viewOffsetNdc();
  return out.set(ndcX * hw, (ndcY - vo) * hh, -depth);
}
function viewOffsetNdc() { const v = camera.view; return v && v.enabled ? (v.offsetY / v.fullHeight) * 2 : 0; }
function syncCoins() {
  const want = Math.min(5, state.coins);
  while (coins.filter(c => c.state !== 'used').length < want) {
    const mesh = makeCoin(); coinTray.add(mesh);
    coins.push({ mesh, state: 'home', home: new THREE.Vector3(), t: Math.random() * 6, appear: 0 });
  }
  const live = coins.filter(c => c.state === 'home' || c.state === 'drag' || c.state === 'back');
  while (live.length > want) { const c = live.pop(); c.mesh.parent?.remove(c.mesh); coins.splice(coins.indexOf(c), 1); }
  layoutCoins();
  ui.coinCount.textContent = state.coins;
  ui.coinChip.classList.toggle('empty', state.coins === 0);
}
// 카메라 시야가 바뀌어도 코인은 늘 화면 아래(약 78px 위)에 놓이도록 매 프레임 다시 계산
function layoutCoins() {
  const ndcY = -1 + (2 * 78) / Math.max(1, view.H);
  trayLayout.y = hudPoint(0, ndcY, COIN_DEPTH).y; trayLayout.spacing = Math.min(0.34, hudPoint(1, 0, COIN_DEPTH).x * 0.42);
  const live = coins.filter(c => c.state === 'home' || c.state === 'drag' || c.state === 'back');
  live.forEach((c, i) => c.home.set((i - (live.length - 1) / 2) * trayLayout.spacing, trayLayout.y, -COIN_DEPTH));
}

// ---------- 주인공 캡슐 / 제품 ----------
let hero = null;      // { root, capsule, product, phase, ... }
let shown = null;     // { root, model, product, mode }
const STAGE_POINT = new THREE.Vector3(0, 1.22, 2.55);

// ---------- 카메라 ----------
const cam = { pos: new THREE.Vector3(0, 3.6, 10), target: new THREE.Vector3(0, 1.6, 0), offY: 0, blur: 0, zoom: 1 };
const camGoal = { pos: new THREE.Vector3(), target: new THREE.Vector3(), offY: 0, blur: 0 };
const view = { W: 1, H: 1 };
function topInset() { return (ui.guide.getBoundingClientRect().bottom || 110) + 8; }
function machineView() {
  const { W, H } = view, top = topInset(), bottom = 150;
  const avail = Math.max(200, H - top - bottom);
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), aspect = W / H;
  const height = 3.5, width = 2.45;
  const dist = Math.max((height * H / avail) / 2 / tanV, (width / 0.94) / 2 / (tanV * aspect));
  const target = new THREE.Vector3(0, 1.58, 0);
  camGoal.target.copy(target); camGoal.pos.copy(target).addScaledVector(new THREE.Vector3(0, 0.24, 1).normalize(), dist);
  camGoal.offY = H / 2 - (top + (H - bottom)) / 2; camGoal.blur = 0;
}
function focusView(sheetH = 0, size = 0.62) {
  const { W, H } = view, top = topInset();
  const avail = Math.max(160, H - top - sheetH - 12);
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), aspect = W / H;
  const dist = Math.max((size * H / avail) / 2 / tanV / 0.78, (size / 0.72) / 2 / (tanV * aspect)) * cam.zoom;
  camGoal.target.copy(STAGE_POINT); camGoal.pos.copy(STAGE_POINT).addScaledVector(new THREE.Vector3(0, 0.2, 1).normalize(), dist);
  camGoal.offY = H / 2 - (top + (H - sheetH)) / 2; camGoal.blur = 1;
}
function applyView() {
  if (phase === 'focus' || phase === 'opening') focusView(0, 0.55);
  else if (phase === 'reveal' || phase === 'result' || phase === 'inspect') focusView(ui.result.hidden ? 0 : ui.result.offsetHeight, 0.7);
  else machineView();
}
function updateCamera(dt, snap = false) {
  const k = snap ? 1 : 1 - Math.exp(-dt * 3.2);
  cam.pos.lerp(camGoal.pos, k); cam.target.lerp(camGoal.target, k); cam.offY += (camGoal.offY - cam.offY) * k; cam.blur += (camGoal.blur - cam.blur) * (snap ? 1 : 1 - Math.exp(-dt * 2.6));
  const sway = phase === 'idle' || phase === 'ready' ? Math.sin(clock.elapsedTime * 0.35) * 0.06 : 0;
  camera.position.copy(cam.pos); camera.position.x += sway;
  camera.lookAt(cam.target);
  camera.setViewOffset(view.W, view.H, 0, cam.offY, view.W, view.H);
}

function resize() {
  view.W = window.innerWidth; view.H = window.innerHeight;
  renderer.setSize(view.W, view.H, false);
  camera.aspect = view.W / view.H; camera.updateProjectionMatrix();
  applyView(); syncCoins();
}
window.addEventListener('resize', resize);

// ---------- 화면 좌표 도우미 ----------
const projV = new THREE.Vector3();
function toScreen(world) { projV.copy(world).project(camera); return { x: (projV.x + 1) / 2 * view.W, y: (1 - projV.y) / 2 * view.H, z: projV.z }; }
const knobWorld = parts.knobWorld.clone();
function knobScreen() { const c = toScreen(knobWorld), e = toScreen(knobWorld.clone().add(new THREE.Vector3(0.24, 0, 0))); return { x: c.x, y: c.y, r: Math.abs(e.x - c.x) }; }
function slotScreen() { return toScreen(parts.slotWorld()); }

// ---------- 안내 문구 ----------
// 단계 표시는 전체 흐름(뽑기 1~5 + 화장대 체험 6~11) 기준
const GUIDE = {
  idle: ['coin', '코인을 끌어 투입구에 쏙 넣어 주세요'],
  empty: ['coin', '코인을 다 썼어요 · 코인을 눌러 다시 받아요'],
  ready: ['knob', '하트 손잡이를 시계 방향으로 한 바퀴!'],
  dispensing: ['dispense', '데구르르… 캡슐이 나오고 있어요'],
  focus: ['open', '캡슐을 좌우로 비틀어 열어 보세요'],
  opening: ['open', '조금만 더! 계속 비틀어 주세요'],
  reveal: ['obtain', '두근두근, 제품 공개!'],
  result: ['obtain', '획득 완료! 돌려 보고 확대해 보세요'],
  inspect: ['obtain', '드래그로 돌리고, 핀치·휠로 확대해요']
};
function setGuide() {
  const key = phase === 'idle' && state.coins === 0 ? 'empty' : phase;
  const [id, t] = GUIDE[key] || GUIDE.idle;
  const tag = phase === 'inspect' ? '컬렉션' : stepTag(id);
  if (ui.text.textContent !== t || ui.step.textContent !== tag) { ui.step.textContent = tag; ui.text.textContent = t; ui.guide.classList.remove('pop'); void ui.guide.offsetWidth; ui.guide.classList.add('pop'); }
  renderProgress($('#progress'), id); const pl = $('#prog-label'); if (pl) pl.textContent = FLOW.find(f => f.id === id).label;
  document.body.dataset.phase = phase;
  if (lastFlowStep !== id) { lastFlowStep = id; tellShell({ type: 'flow:step', step: id, phase }); }
}
let lastFlowStep = null;
let toastTimer = 0;
function toast(msg, ms = 2200) { ui.toast.textContent = msg; ui.toast.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => ui.toast.classList.remove('show'), ms); }
function vibrate(ms) { try { navigator.vibrate && navigator.vibrate(ms); } catch { /* noop */ } }

// ---------- 입력 ----------
const pointers = new Map();
const raycaster = new THREE.Raycaster(); raycaster.layers.enableAll();
const ndc = new THREE.Vector2();
let drag = null; // { type: 'coin'|'knob'|'open'|'spin', ... }
let knobFinish = false, knobAngle = 0, knobVis = 0, knobOmega = 0, knobLastClickAngle = 0, deniedKnob = false;
let openProgress = 0, openVis = 0, openTwistVel = 0, lastCreak = 0;
let spin = { yaw: 0, pitch: 0, vy: 0, vp: 0, idle: 99 };

function setNdc(e) { ndc.set(e.clientX / view.W * 2 - 1, -(e.clientY / view.H) * 2 + 1); }

canvas.addEventListener('pointerdown', e => {
  audio.unlock();
  canvas.setPointerCapture?.(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
  if (pointers.size === 2) { startMulti(); return; }
  if (drag) return;
  setNdc(e);
  // 1) 코인 잡기
  if (phase === 'idle' || phase === 'ready') {
    raycaster.setFromCamera(ndc, camera);
    const live = coins.filter(c => c.state === 'home' || c.state === 'back');
    const hits = raycaster.intersectObjects(live.map(c => c.mesh), true);
    let coin = hits.length ? live.find(c => { let o = hits[0].object; while (o) { if (o === c.mesh) return true; o = o.parent; } return false; }) : null;
    if (!coin) { // 손가락이 살짝 빗나가도 잡히게
      for (const c of live) { const p = toScreen(c.mesh.getWorldPosition(new THREE.Vector3())); if (Math.hypot(p.x - e.clientX, p.y - e.clientY) < 46) { coin = c; break; } }
    }
    if (coin) { coin.state = 'drag'; drag = { type: 'coin', coin, id: e.pointerId, near: false }; audio.sfx.pickCoin(); vibrate(6); return; }
  }
  // 2) 손잡이
  if (phase === 'idle' || phase === 'ready') {
    const k = knobScreen(), d = Math.hypot(e.clientX - k.x, e.clientY - k.y);
    if (d < Math.max(64, k.r * 1.9)) {
      drag = { type: 'knob', id: e.pointerId, last: Math.atan2(e.clientY - k.y, e.clientX - k.x), lastT: performance.now() };
      if (phase !== 'ready' && !deniedKnob) { deniedKnob = true; audio.sfx.deny(); toast('코인을 먼저 넣어야 손잡이가 돌아가요 🪙'); }
      return;
    }
  }
  // 3) 캡슐 비틀기
  if (phase === 'focus' || phase === 'opening') { drag = { type: 'open', id: e.pointerId, lastX: e.clientX }; if (phase === 'focus') { phase = 'opening'; setGuide(); } return; }
  // 4) 제품 돌려 보기
  if (phase === 'result' || phase === 'inspect') { drag = { type: 'spin', id: e.pointerId, lastX: e.clientX, lastY: e.clientY, lastT: performance.now(), downT: performance.now() }; spin.idle = 0; }
});

canvas.addEventListener('pointermove', e => {
  const p = pointers.get(e.pointerId); if (p) { p.x = e.clientX; p.y = e.clientY; }
  if (pointers.size >= 2 && multi) { moveMulti(); return; }
  if (!drag || drag.id !== e.pointerId) return;
  if (drag.type === 'coin') {
    setNdc(e);
    const target = hudPoint(ndc.x, ndc.y, COIN_DEPTH - 0.4);
    drag.coin.target = target;
    const s = slotScreen(), near = Math.hypot(e.clientX - s.x, e.clientY - s.y) < Math.max(70, view.W * 0.15);
    if (near !== drag.near) { drag.near = near; if (near) { audio.sfx.tap(); vibrate(5); } }
  } else if (drag.type === 'knob') {
    const k = knobScreen(), dx = e.clientX - k.x, dy = e.clientY - k.y;
    if (Math.hypot(dx, dy) < 12) return;
    const a = Math.atan2(dy, dx), delta = wrapAngle(a - drag.last); drag.last = a;
    const now = performance.now(), dtm = Math.max(8, now - drag.lastT) / 1000; drag.lastT = now;
    if (phase === 'ready') turnKnob(delta, dtm);
    else knobAngle = Math.max(-0.12, Math.min(0.2, knobAngle + delta * 0.35)); // 코인 없음: 살짝만 움직이고 버팀
  } else if (drag.type === 'open') {
    const dx = e.clientX - drag.lastX; drag.lastX = e.clientX;
    addOpen(Math.abs(dx) / (CONFIG.openDragScreens * view.W), dx);
  } else if (drag.type === 'spin') {
    const now = performance.now(), dtm = Math.max(8, now - drag.lastT) / 1000;
    const dx = e.clientX - drag.lastX, dy = e.clientY - drag.lastY; drag.lastX = e.clientX; drag.lastY = e.clientY; drag.lastT = now;
    spin.yaw += dx * 0.012; spin.pitch = Math.max(-0.7, Math.min(0.7, spin.pitch + dy * 0.008));
    spin.vy = dx * 0.012 / dtm; spin.vp = dy * 0.008 / dtm; spin.idle = 0;
  }
});

function endPointer(e) {
  pointers.delete(e.pointerId);
  if (multi && pointers.size < 2) { multi = null; return; }
  if (!drag || drag.id !== e.pointerId) return;
  const d = drag; drag = null;
  if (d.type === 'coin') {
    if (d.near && phase === 'idle' && state.credit === 0 && !coins.some(c => c.state === 'fly')) flyCoinIntoSlot(d.coin);
    else {
      if (d.near && state.credit > 0) { toast('이미 코인이 들어 있어요 · 손잡이를 돌려 주세요'); audio.sfx.deny(); }
      d.coin.state = 'back';
    }
  } else if (d.type === 'knob') {
    deniedKnob = false;
  } else if (d.type === 'spin') {
    spin.idle = 0;
  }
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', e => {
  if (phase !== 'result' && phase !== 'inspect') return;
  e.preventDefault(); cam.zoom = Math.max(0.55, Math.min(1.6, cam.zoom * Math.exp(e.deltaY * 0.0012))); applyView();
}, { passive: false });
canvas.addEventListener('dblclick', () => { if (phase === 'result' || phase === 'inspect') { cam.zoom = 1; spin.pitch = 0; applyView(); } });

// 두 손가락: 결과 화면에서는 확대/축소, 캡슐 단계에서는 비틀기
let multi = null;
function twoPoints() { const [a, b] = [...pointers.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), ang: Math.atan2(b.y - a.y, b.x - a.x) }; }
function startMulti() { if (drag && drag.type === 'coin') drag.coin.state = 'back'; drag = null; const t = twoPoints(); multi = { d: t.d, ang: t.ang, zoom: cam.zoom }; if (phase === 'focus') { phase = 'opening'; setGuide(); } }
function moveMulti() {
  const t = twoPoints();
  if (phase === 'result' || phase === 'inspect') { cam.zoom = Math.max(0.55, Math.min(1.6, multi.zoom * multi.d / Math.max(20, t.d))); applyView(); }
  else if (phase === 'opening' || phase === 'focus') { const da = wrapAngle(t.ang - multi.ang); multi.ang = t.ang; addOpen(Math.abs(da) / (Math.PI * 1.1), da * 120); }
}

window.addEventListener('keydown', e => {
  if (phase === 'ready' && (e.key === 'ArrowRight' || e.key === 'ArrowDown')) { audio.unlock(); turnKnob(Math.PI / 12, 0.05); }
  if ((phase === 'focus' || phase === 'opening') && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) { audio.unlock(); phase = 'opening'; addOpen(0.06, e.key === 'ArrowRight' ? 30 : -30); }
});

// ---------- STEP 1: 코인 투입 ----------
function flyCoinIntoSlot(coin) {
  coin.state = 'fly';
  scene.attach(coin.mesh);
  const p0 = coin.mesh.position.clone(), q0 = coin.mesh.quaternion.clone();
  const slotQ = parts.slot.getWorldQuaternion(new THREE.Quaternion());
  const q1 = slotQ.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -Math.PI / 2)));
  const p1 = parts.slot.localToWorld(new THREE.Vector3(0, 0.02, 0.22)), p2 = parts.slot.localToWorld(new THREE.Vector3(0, 0.02, -0.16));
  coin.anim = { t: 0, p0, q0, p1, p2, q1, clinked: false };
  // 상태는 투입이 끝나는 순간 반영
}
function updateFlyingCoin(c, dt) {
  const a = c.anim; a.t += dt;
  const T1 = 0.42, T2 = 0.26;
  if (a.t < T1) {
    const t = easeInOut(a.t / T1);
    c.mesh.position.lerpVectors(a.p0, a.p1, t); c.mesh.position.y += Math.sin(t * Math.PI) * 0.25;
    c.mesh.quaternion.slerpQuaternions(a.q0, a.q1, easeInOut(Math.min(1, a.t / T1 * 1.2)));
    c.mesh.scale.setScalar(COIN_SCALE * (1 - t * 0.12));
  } else if (a.t < T1 + T2) {
    if (!a.clinked) { a.clinked = true; audio.sfx.coinInsert(); vibrate([8, 30, 12]); fx.burst(['sparkle'], parts.slotWorld(), 0); for (let i = 0; i < 10; i++) fx.sparkleAround(parts.slotWorld(), 0.16, ['#fff3c4', '#ffffff']); }
    const t = easeIn((a.t - T1) / T2); c.mesh.position.lerpVectors(a.p1, a.p2, t); c.mesh.quaternion.copy(a.q1);
  } else {
    c.mesh.parent?.remove(c.mesh); c.state = 'used'; coins.splice(coins.indexOf(c), 1);
    if (insertCoin(state)) { save(); powerOn(); }
    syncCoins();
  }
}
let powerT = -1;
function powerOn() { phase = 'ready'; powerT = 0; audio.sfx.powerOn(); setGuide(); knobAngle = 0; knobVis = 0; }

// ---------- STEP 2: 손잡이 ----------
function turnKnob(delta, dtm) {
  const before = knobAngle, step = THREE.MathUtils.degToRad(CONFIG.clickEveryDeg);
  // 래칫: 반대로 돌리면 마지막 딸깍 지점보다 살짝(약 7°)만 되돌아가고 걸림
  const min = Math.max(0, Math.floor(knobLastClickAngle / step) * step - 0.12);
  knobAngle = advanceKnob(knobAngle, delta, { min });
  if (delta < -0.02 && knobAngle <= min + 1e-4 && before > min + 1e-4) { audio.sfx.click(0.35); vibrate(3); }
  const clicks = clicksBetween(Math.max(knobLastClickAngle, before), knobAngle, step);
  if (knobAngle > knobLastClickAngle) {
    if (clicks > 0) { audio.sfx.click(0.8 + Math.random() * 0.3); vibrate(4); agitate(Math.min(1.1, 0.45 + Math.abs(knobOmega) / 7), 1); }
    knobLastClickAngle = Math.max(knobLastClickAngle, knobAngle);
  }
  knobOmega = knobOmega * 0.6 + (delta / dtm) * 0.4;
  if (knobAngle >= Math.PI * 2 * CONFIG.turnsToDispense) dispense();
}

// ---------- STEP 3: 배출 ----------
function dispense() {
  if (phase !== 'ready') return;
  drag = null; consumeCredit(state); save();
  phase = 'dispensing'; setGuide();
  knobFinish = true; knobLastClickAngle = 0;
  audio.sfx.clunk(); vibrate(18);
  const product = pickProduct(PRODUCTS, window.__capsuleRng || Math.random);
  // 돔에서 같은 색 캡슐 하나가 바닥으로 빠짐
  const same = caps.filter(c => !c.removing && c.product.id === product.id).sort((a, b) => a.p.y - b.p.y)[0];
  if (same) same.removing = 0.0001;
  setTimeout(() => spawnDomeCapsule(randomProduct(), new THREE.Vector3((Math.random() - 0.5) * 0.3, parts.dome.cy + 0.35, (Math.random() - 0.5) * 0.3)), 1400);
  agitate(1.2, 1);
  const root = new THREE.Group(); scene.add(root);
  const capsule = makeCapsule(product.capsule, CAP_R, { unique: true }); root.add(capsule);
  // 캡슐 안에 비치는 작은 제품
  const mini = makeLipMask(product); mini.scale.setScalar(0.33); mini.position.y = 0.0; capsule.add(mini);
  mini.traverse(o => { if (o.isMesh) o.castShadow = false; });
  // 열릴 때 새어 나오는 빛
  const seamGlow = new THREE.Mesh(new THREE.TorusGeometry(CAP_R * 1.02, 0.012, 8, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: product.capsule.glow, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  capsule.add(seamGlow);
  const r = CAP_R, h = parts.hood;
  hero = {
    root, capsule, product, mini, seamGlow, stage: 'hood', t: 0,
    p: new THREE.Vector3(0, h.y - h.innerR + r + 0.005, h.backZ + 0.04), v: new THREE.Vector3(0, 0, 0.75), roll: 0, squash: 0, settle: 0, bounces: 0,
    layQ: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2))
  };
  root.position.copy(hero.p); root.quaternion.copy(hero.layQ);
  setTimeout(() => audio.sfx.roll(1.3), 120);
}
function updateHeroRolling(dt) {
  const hr = hero, r = CAP_R, tray = parts.tray, h = parts.hood;
  const floorY = tray.floor + r;
  if (hr.stage === 'hood') {
    hr.t += dt; if (hr.t < 0.35) return place();
    hr.p.z += hr.v.z * dt; hr.roll += hr.v.z * dt / r;
    if (hr.p.z > h.frontZ - 0.02) { hr.stage = 'air'; hr.v.set(0, 0.55, 1.05); audio.sfx.flap(); }
  } else if (hr.stage === 'air' || hr.stage === 'roll') {
    hr.v.y -= 5.2 * dt; hr.p.addScaledVector(hr.v, dt); hr.roll += hr.v.z * dt / r;
    if (hr.p.y <= floorY) {
      hr.p.y = floorY;
      if (hr.v.y < -0.22) { const s = Math.min(1, -hr.v.y / 2); hr.v.y = -hr.v.y * 0.52; hr.v.z *= 0.78; hr.squash = s; hr.bounces++; audio.sfx.bounce(s); vibrate(Math.round(6 + s * 14)); }
      else { hr.v.y = 0; hr.stage = 'roll'; }
    }
    const dz = hr.p.z - tray.z, lim = tray.r - r * 0.62;
    if (dz > lim) { hr.p.z = tray.z + lim; hr.v.z = -Math.abs(hr.v.z) * 0.45; }
    if (hr.stage === 'roll') {
      hr.v.z *= Math.exp(-2.2 * dt);
      if (Math.abs(hr.v.z) < 0.04) { hr.settle += dt; if (hr.settle > 0.45) startFocus(); }
    }
  }
  // 덮개는 캡슐이 지나갈 때 밀려 열림
  const front = hr.p.z + r - h.frontZ, open = hr.stage === 'hood' || hr.p.z < h.frontZ + 0.3 ? THREE.MathUtils.clamp(front / (r * 1.6), 0, 1) : 0;
  parts.flapPivot.rotation.x += (-open * 1.25 - parts.flapPivot.rotation.x) * Math.min(1, dt * (open > 0 ? 18 : 5));
  place();
  function place() {
    hr.squash *= Math.exp(-dt * 7);
    const sq = Math.sin(performance.now() * 0.04) * hr.squash * 0.12;
    hr.root.position.copy(hr.p);
    hr.root.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), hr.roll).multiply(hr.layQ);
    hr.root.scale.set(1 + sq, 1 - sq, 1 + sq);
  }
}

// ---------- 캡슐 확대 → STEP 4 ----------
function setLayer(obj, layer) { obj.traverse(o => o.layers.set(layer)); }
function startFocus() {
  phase = 'focus'; setGuide();
  setLayer(hero.root, fx.HERO);
  hero.root.traverse(o => { if (o.isMesh) o.receiveShadow = false; });
  hero.stage = 'lift'; hero.t = 0; hero.from = hero.p.clone(); hero.fromQ = hero.root.quaternion.clone();
  openProgress = 0; openVis = 0; cam.zoom = 1;
  applyView();
  audio.sfx.sparkle(); setTimeout(() => audio.sfx.sparkle(), 160);
}
let sparkleTimer = 0;
function updateHeroFocus(dt) {
  const hr = hero; hr.t += dt;
  const t = Math.min(1, hr.t / 1.1), e = easeInOut(t);
  const base = new THREE.Vector3().lerpVectors(hr.from, STAGE_POINT, e); base.y += Math.sin(e * Math.PI) * 0.35;
  const bob = Math.sin(clock.elapsedTime * 2.2) * 0.02 * t;
  hr.root.position.copy(base); hr.root.position.y += bob;
  const scale = 1 + e * 0.55;
  // 세로로 세우고, 카메라 쪽으로 살짝 기울임 + 천천히 회전
  const upright = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.18, hr.t * 0.5 * (1 - openVis), 0));
  hr.root.quaternion.slerpQuaternions(hr.fromQ, upright, e);
  // 비틀기 연출
  openVis += (openProgress - openVis) * Math.min(1, dt * 10);
  openTwistVel *= Math.exp(-dt * 6);
  const wob = Math.sin(clock.elapsedTime * 30) * Math.min(0.06, Math.abs(openTwistVel) * 0.0012);
  const { top, bottom } = hr.capsule.userData;
  top.rotation.y = openVis * 1.7 + wob * 4; top.position.y = Math.pow(openVis, 1.6) * 0.05;
  bottom.rotation.y = -openVis * 0.5 - wob * 2;
  hr.capsule.rotation.z = THREE.MathUtils.clamp(openTwistVel * 0.0009, -0.35, 0.35);
  hr.seamGlow.material.opacity = Math.pow(openVis, 1.5) * 1.0; hr.seamGlow.position.y = top.position.y * 0.5;
  hr.root.scale.setScalar(scale * (1 + Math.sin(clock.elapsedTime * 40) * openVis * 0.01));
  ui.openFill.style.transform = `scaleX(${Math.min(1, openVis)})`;
  sparkleTimer -= dt;
  if (sparkleTimer <= 0 && t > 0.5) { sparkleTimer = 0.09 - openVis * 0.05; fx.sparkleAround(hr.root.position, 0.34 + openVis * 0.1, [hr.product.capsule.glow, '#ffffff', '#fff3c4']); if (Math.random() < 0.08) audio.sfx.sparkle(); }
}
function addOpen(amount, signedDx) {
  if (!hero || (phase !== 'opening' && phase !== 'focus')) return;
  if (hero.t < 0.8) return; // 확대 연출 중에는 대기
  openProgress = Math.min(1, openProgress + amount); openTwistVel += signedDx;
  if (openProgress - lastCreak > 0.07) { lastCreak = openProgress; audio.sfx.creak(openProgress); vibrate(5); }
  if (openProgress >= 1) pop();
}

// ---------- STEP 5: 열림·제품 공개 ----------
let pieces = [];
async function pop() {
  if (phase === 'reveal') return;
  phase = 'reveal'; setGuide(); drag = null; lastCreak = 0;
  const hr = hero, product = hr.product, center = hr.root.position.clone();
  audio.sfx.pop(); vibrate([20, 40, 30]);
  setTimeout(() => audio.sfx.reveal(product.chord), 140);
  ui.flash.classList.remove('go'); void ui.flash.offsetWidth; ui.flash.classList.add('go');
  fx.flash(center, product.capsule.glow); fx.burst(product.particles, center, 70);
  revealPulse = 0;
  setTheme(product.theme);
  // 캡슐 반쪽들이 날아감
  const { top, bottom, mats } = hr.capsule.userData;
  [[top, new THREE.Vector3(0.6, 1.8, -0.4), 7], [bottom, new THREE.Vector3(-0.5, -0.6, 0.3), -5]].forEach(([obj, v, s]) => {
    scene.attach(obj); pieces.push({ obj, v, spin: s, t: 0 });
  });
  hr.mini.visible = false; hr.seamGlow.visible = false;
  const mats2 = [mats.top, mats.bottom, mats.seam, mats.deco]; mats2.forEach(m => { m.transparent = true; m.depthWrite = false; m.needsUpdate = true; });
  pieces.mats = mats2;
  scene.remove(hr.root); hero = null;
  const model = await loadProductModel(product);
  showProduct(product, model, center, 'reveal');
  setTimeout(() => {
    if (!shown || shown.product !== product) return;
    const { entry, isNew, drawId } = addToCollection(state, product); save();
    shown.record = { drawId, obtainedAt: entry.lastAt, count: entry.count, isNew };
    phase = 'result'; setGuide(); openResult();
    ui.colBadge.textContent = '+1'; ui.colBadge.classList.add('on');
  }, 1500);
}
let revealPulse = 99;
function showProduct(product, model, from, mode) {
  const root = new THREE.Group(); root.add(model); scene.add(root);
  setLayer(root, fx.HERO);
  root.position.copy(from);
  shown = { root, model, product, mode, t: 0, from: from.clone(), ambient: 0 };
  spin = { yaw: -0.5, pitch: 0, vy: 0.6, vp: 0, idle: 99 };
}
function updatePieces(dt) {
  for (const p of pieces) { p.t += dt; p.v.y -= 3.5 * dt; p.obj.position.addScaledVector(p.v, dt); p.obj.rotation.x += p.spin * dt; p.obj.rotation.z += p.spin * 0.6 * dt; p.obj.scale.multiplyScalar(Math.exp(-dt * 1.2)); }
  if (pieces.length) {
    const t = pieces[0].t, o = Math.max(0, 1 - t / 0.9);
    pieces.mats.forEach(m => { m.opacity = Math.min(m.opacity, o * (m.userData.base ?? (m.userData.base = m.opacity))); });
    if (t > 0.95) { pieces.forEach(p => p.obj.parent?.remove(p.obj)); pieces = []; }
  }
}
function updateShown(dt) {
  const s = shown; s.t += dt;
  const target = STAGE_POINT.clone().add(new THREE.Vector3(0, 0.02, 0));
  if (s.mode === 'reveal' || s.mode === 'result') {
    const t = Math.min(1, s.t / 1.0), e = easeOutBack(t);
    s.root.position.lerpVectors(s.from, target, easeInOut(t));
    s.root.scale.setScalar(0.3 + 0.7 * e);
  } else if (s.mode === 'inspect') {
    const t = Math.min(1, s.t / 0.6); s.root.scale.setScalar(easeOutBack(t)); s.root.position.copy(target);
  } else if (s.mode === 'leave') {
    const t = Math.min(1, s.t / 0.45); s.root.scale.setScalar(Math.max(0.001, 1 - easeIn(t))); s.root.position.y += dt * 0.4;
    if (t >= 1) { scene.remove(s.root); shown = null; return; }
  }
  if (s.mode !== 'leave') s.root.position.y += Math.sin(clock.elapsedTime * 1.6) * 0.03 * Math.min(1, s.t);
  // 회전: 드래그 관성 → 멈추면 다시 천천히 자동 회전
  spin.idle += dt;
  if (!drag || drag.type !== 'spin') {
    spin.yaw += spin.vy * dt; spin.vy *= Math.exp(-dt * 2.4); spin.vp *= Math.exp(-dt * 4);
    if (spin.idle > 2.2) spin.vy += (0.55 - spin.vy) * Math.min(1, dt * 1.5);
    if (spin.idle > 2.2) spin.pitch *= Math.exp(-dt * 1.5);
  }
  s.model.rotation.set(spin.pitch + Math.sin(clock.elapsedTime * 1.3) * 0.04, spin.yaw, 0);
  s.ambient -= dt;
  if (s.ambient <= 0 && s.mode !== 'leave') { s.ambient = 0.22; fx.ambient(s.product.particles, s.root.position, 0.3); if (Math.random() < 0.5) fx.sparkleAround(s.root.position, 0.42, ['#ffffff', s.product.theme.accent]); }
}

// ---------- STEP 6: 결과 시트 ----------
function openResult() {
  const p = shown.product, rec = shown.record;
  $('#r-rarity').textContent = p.rarity || '';
  const tag = $('#r-new');
  if (shown.mode === 'inspect') { tag.textContent = `보유 ${state.collection[p.id]?.count || 0}개`; tag.className = 'newtag dup'; }
  else if (rec?.isNew) { tag.textContent = 'NEW! 컬렉션에 추가'; tag.className = 'newtag'; }
  else { tag.textContent = `중복 획득 · 보유 ${rec?.count}개`; tag.className = 'newtag dup'; }
  $('#r-name').textContent = p.name; $('#r-tagline').textContent = p.tagline; $('#r-desc').textContent = p.description;
  $('#btn-again').textContent = shown.mode === 'inspect' ? '기계로 돌아가기' : '다시 뽑기';
  clearTimeout(resultHideTimer); ui.result.hidden = false; requestAnimationFrame(() => { ui.result.classList.add('open'); setTimeout(applyView, 30); });
  setTimeout(applyView, 400);
}
let resultHideTimer = 0;
function closeResult() { ui.result.classList.remove('open'); clearTimeout(resultHideTimer); resultHideTimer = setTimeout(() => { ui.result.hidden = true; }, 280); }

function backToMachine() {
  closeResult(); fx.stopRays();
  if (shown) { shown.mode = 'leave'; shown.t = 0; }
  setTheme(DEFAULT_THEME); cam.zoom = 1;
  phase = state.credit > 0 ? 'ready' : 'idle'; knobAngle = 0; knobLastClickAngle = 0;
  ui.colBadge.classList.remove('on');
  setGuide(); applyView(); syncCoins();
  if (state.coins === 0 && state.credit === 0) setTimeout(() => toast('코인을 다 썼어요 · 컬렉션 → "테스트 코인 다시 받기"'), 600);
}

$('#btn-again').addEventListener('click', () => { audio.unlock(); audio.sfx.tap(); backToMachine(); });
$('#btn-try').addEventListener('click', () => { audio.unlock(); audio.sfx.tap(); tryProduct(); });
$('#btn-save').addEventListener('click', () => { audio.unlock(); audio.sfx.tap(); saveImage(); });
$('#btn-col2').addEventListener('click', () => { audio.unlock(); audio.sfx.tap(); openCollection(); });
$('#btn-collection').addEventListener('click', () => { audio.unlock(); audio.sfx.tap(); openCollection(); });
ui.coinChip.addEventListener('click', () => {
  audio.unlock();
  if (state.coins > 0 || phase !== 'idle') { audio.sfx.tap(); toast(`테스트 코인 ${state.coins}개 남았어요`); return; }
  resetCoins(state, CONFIG); save(); syncCoins(); setGuide(); audio.sfx.powerOn(); toast(`테스트 코인 ${CONFIG.testCoins}개를 다시 받았어요 🪙`);
});
ui.sound.addEventListener('click', () => { audio.unlock(); audio.setMuted(!audio.muted); syncSoundBtn(); });
function syncSoundBtn() { ui.sound.classList.toggle('off', audio.muted); ui.sound.setAttribute('aria-label', audio.muted ? '소리 켜기' : '소리 끄기'); }
syncSoundBtn();

// 립마스크 체험 모듈로 넘기기
function tryProduct() {
  if (!shown) return;
  const p = shown.product, entry = state.collection[p.id] || { count: 0, lastAt: Date.now() };
  const payload = handoffPayload(p, { drawId: shown.record?.drawId || `view-${Date.now().toString(36)}`, obtainedAt: shown.record?.obtainedAt || entry.lastAt, count: entry.count });
  try { localStorage.setItem(CONFIG.handoff.storageKey, JSON.stringify(payload)); } catch { /* noop */ }
  window.dispatchEvent(new CustomEvent('capsule:experience', { detail: payload }));
  if (CONFIG.handoff.postMessageOrigin && window.parent !== window && !EMBED) window.parent.postMessage(payload, CONFIG.handoff.postMessageOrigin);
  window.__capsuleLastHandoff = payload;
  console.info('[capsule-draw] handoff', payload);
  if (EMBED) { tellShell({ type: 'capsule:obtained', payload }); return; } // 전체 체험(play.html)이 화장대 체험으로 넘겨 줌
  if (CONFIG.handoff.experienceUrl) { location.href = `${CONFIG.handoff.experienceUrl}${CONFIG.handoff.experienceUrl.includes('?') ? '&' : '?'}product=${encodeURIComponent(p.id)}`; return; }
  toast(`💋 ${p.short} 데이터를 체험 모듈로 넘겼어요 (체험 모듈 연결 예정)`, 3000);
}

// ---------- 이미지 저장 ----------
let captureReq = null, savedUrl = null;
$('#saved-close').addEventListener('click', () => { $('#saved').hidden = true; });
$('#saved').addEventListener('click', e => { if (e.target.id === 'saved') $('#saved').hidden = true; });
function saveImage() {
  if (!shown) return;
  captureReq = cnv => {
    const out = composeCard(cnv);
    out.toBlob(async blob => {
      if (!blob) return toast('이미지를 만들지 못했어요');
      const name = `capsule-${shown?.product.id || 'item'}.png`;
      const file = new File([blob], name, { type: 'image/png' });
      const coarse = window.matchMedia('(pointer: coarse)').matches;
      if (coarse && navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: shown?.product.name }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
      }
      // 미리보기를 띄우고(길게 눌러 저장 가능), 마우스 환경에서는 바로 다운로드도 시도
      if (savedUrl) URL.revokeObjectURL(savedUrl);
      savedUrl = URL.createObjectURL(blob);
      $('#saved-img').src = savedUrl; const dl = $('#saved-dl'); dl.href = savedUrl; dl.download = name;
      $('#saved').hidden = false;
      if (!coarse || !(navigator.canShare)) { const a = document.createElement('a'); a.href = savedUrl; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
      window.__capsuleLastImage = { name, size: blob.size };
      toast('획득 카드를 만들었어요 📸');
    }, 'image/png');
  };
}
// 저장용 장면: 확대 상태와 상관없이 기본 구도로 한 번 그려서 복사한 뒤 원래 시점으로 되돌립니다.
function renderForCapture(fn) {
  if (!shown) return;
  const saved = { pos: cam.pos.clone(), target: cam.target.clone(), offY: cam.offY, blur: cam.blur, zoom: cam.zoom };
  cam.zoom = 1; focusView(0, 0.7);
  cam.pos.copy(camGoal.pos); cam.target.copy(camGoal.target); cam.offY = camGoal.offY; cam.blur = 1;
  const rot = shown.model.rotation.clone(); shown.model.rotation.set(0.06, -0.28, 0); // 라벨이 보이는 정면 3/4 각도
  updateCamera(0); camera.updateMatrixWorld();
  blur.render(scene, camera, cam.blur);
  try { fn(renderer.domElement); } finally {
    shown.model.rotation.copy(rot);
    Object.assign(cam, { offY: saved.offY, blur: saved.blur, zoom: saved.zoom }); cam.pos.copy(saved.pos); cam.target.copy(saved.target);
    applyView(); updateCamera(0); blur.render(scene, camera, cam.blur);
  }
}
function composeCard(src) {
  const p = shown.product, W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, p.theme.top); bg.addColorStop(1, p.theme.bottom); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // 제품 주변을 정사각형으로 잘라 붙임
  const sp = toScreen(shown.root.position), pr = src.width / view.W;
  const side = Math.min(view.W, view.H - topInset()) * 0.92 * pr;
  let sx = sp.x * pr - side / 2, sy = sp.y * pr - side / 2; sx = Math.max(0, Math.min(src.width - side, sx)); sy = Math.max(0, Math.min(src.height - side, sy));
  g.save(); g.beginPath(); g.roundRect(70, 190, 940, 860, 64); g.clip(); g.drawImage(src, sx, sy + side * 0.04, side, side * (860 / 940), 70, 190, 940, 860); g.restore();
  g.lineWidth = 6; g.strokeStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.roundRect(70, 190, 940, 860, 64); g.stroke();
  g.fillStyle = BRAND.signInk; g.textAlign = 'center'; g.font = '900 46px system-ui, "Apple SD Gothic Neo", sans-serif'; g.fillText(BRAND.name, W / 2, 96);
  g.font = '700 26px system-ui, sans-serif'; g.globalAlpha = 0.7; g.fillText('✦ ' + BRAND.sub + ' ✦', W / 2, 140); g.globalAlpha = 1;
  g.fillStyle = p.theme.accent; g.beginPath(); g.roundRect(W / 2 - 120, 1010, 240, 64, 32); g.fill();
  g.fillStyle = '#fff'; g.font = '900 34px system-ui, sans-serif'; g.fillText('GET! ' + (p.rarity || ''), W / 2, 1054);
  g.fillStyle = '#4b3a5e'; g.font = '900 54px system-ui, "Apple SD Gothic Neo", sans-serif'; g.fillText(p.name, W / 2, 1150);
  g.font = '700 32px system-ui, sans-serif'; g.fillStyle = '#7a6890'; g.fillText(p.tagline, W / 2, 1200);
  g.font = '600 24px system-ui, sans-serif'; g.globalAlpha = 0.6; g.fillText(`${new Date().toLocaleDateString('ko-KR')} · 가상 획득 아이템 (실제 경품 아님)`, W / 2, 1290); g.globalAlpha = 1;
  return c;
}

// ---------- 컬렉션 ----------
const thumbs = {}; let thumbJobs = [];
const thumbScene = new THREE.Scene(); thumbScene.environment = envTex; thumbScene.environmentIntensity = 0.9;
thumbScene.add(new THREE.HemisphereLight('#ffffff', '#e8dcff', 1.4)); { const d = new THREE.DirectionalLight('#ffffff', 2); d.position.set(2, 3, 4); thumbScene.add(d); }
const thumbCam = new THREE.PerspectiveCamera(30, 1, 0.05, 20); thumbCam.position.set(0, 0.32, 1.45); thumbCam.lookAt(0, 0.04, 0);
const silhouetteMat = new THREE.MeshBasicMaterial({ color: '#cfc3ec' });
const thumbModels = {};
function requestThumb(product, owned) {
  const key = product.id + (owned ? ':on' : ':off');
  if (thumbs[key]) return thumbs[key];
  if (!thumbJobs.some(j => j.key === key)) thumbJobs.push({ key, product, owned });
  return null;
}
// 메인 렌더 직전에 같은 캔버스 구석에 그려 복사합니다(같은 프레임 안이라 화면에는 보이지 않음).
function runThumbJobs() {
  if (!thumbJobs.length) return;
  const jobs = [];
  thumbJobs = thumbJobs.filter(j => {
    const m = thumbModels[j.product.id];
    if (m === undefined) { thumbModels[j.product.id] = null; loadProductModel(j.product).then(model => { thumbModels[j.product.id] = model; }); }
    if (m) { jobs.push(j); return false; }
    return true;
  });
  if (!jobs.length) return;
  const size = 200, pr = renderer.getPixelRatio();
  const prevClear = renderer.getClearColor(new THREE.Color()), prevAlpha = renderer.getClearAlpha();
  for (const j of jobs) {
    const m = thumbModels[j.product.id]; thumbScene.add(m); m.rotation.set(0.05, -0.45, 0);
    thumbScene.overrideMaterial = j.owned ? null : silhouetteMat;
    renderer.setRenderTarget(null); renderer.setScissorTest(true); renderer.setViewport(0, 0, size, size); renderer.setScissor(0, 0, size, size);
    renderer.setClearColor(j.owned ? '#fff8fb' : '#f1ecfb', 1); renderer.clear();
    renderer.render(thumbScene, thumbCam);
    const c = document.createElement('canvas'); c.width = c.height = size * pr;
    c.getContext('2d').drawImage(renderer.domElement, 0, renderer.domElement.height - size * pr, size * pr, size * pr, 0, 0, size * pr, size * pr);
    thumbs[j.key] = c.toDataURL('image/png');
    thumbScene.remove(m);
  }
  thumbScene.overrideMaterial = null;
  renderer.setScissorTest(false); renderer.setViewport(0, 0, view.W, view.H); renderer.setClearColor(prevClear, prevAlpha);
  if (!ui.collection.hidden) renderCollection();
}
function renderCollection() {
  const total = PRODUCTS.reduce((s, p) => s + (Number(p.weight) || 0), 0);
  const owned = PRODUCTS.filter(p => state.collection[p.id]).length;
  ui.colStat.textContent = `${owned} / ${PRODUCTS.length} 종 획득 · 총 ${state.draws}회 뽑기 · 코인 ${state.coins}개`;
  ui.grid.innerHTML = '';
  for (const p of PRODUCTS) {
    const e = state.collection[p.id], img = requestThumb(p, !!e);
    const card = document.createElement('button'); card.className = 'col-card' + (e ? ' owned' : ' locked'); card.type = 'button';
    card.style.setProperty('--c', p.theme.bottom);
    card.innerHTML = `<div class="thumb">${img ? `<img alt="" src="${img}">` : '<span class="spinner"></span>'}${e ? `<b class="cnt">×${e.count}</b>` : '<i class="lock">?</i>'}</div>
      <strong>${e ? escapeHtml(p.short) : '???'}</strong><small>${e ? escapeHtml(p.tagline) : '아직 못 만났어요'}</small><em>${p.rarity || ''} · ${total ? Math.round((p.weight / total) * 100) : 0}%</em>`;
    if (e) card.addEventListener('click', () => { audio.sfx.tap(); inspectProduct(p); });
    else card.addEventListener('click', () => { audio.sfx.deny(); toast('뽑기로 만나면 3D 모델이 열려요'); });
    ui.grid.appendChild(card);
  }
}
const escapeHtml = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
function openCollection() {
  if (!['idle', 'ready', 'result', 'inspect'].includes(phase)) { toast('뽑기가 끝난 뒤에 열 수 있어요'); return; }
  renderCollection(); ui.collection.hidden = false; requestAnimationFrame(() => ui.collection.classList.add('open'));
}
function closeCollection() { ui.collection.classList.remove('open'); setTimeout(() => { ui.collection.hidden = true; }, 260); }
$('#col-close').addEventListener('click', () => { audio.sfx.tap(); closeCollection(); });
$('#btn-reset-coins').addEventListener('click', () => { audio.unlock(); resetCoins(state, CONFIG); save(); syncCoins(); renderCollection(); setGuide(); audio.sfx.powerOn(); toast(`테스트 코인 ${CONFIG.testCoins}개를 다시 받았어요 🪙`); });
let resetArm = 0; // 두 번 눌러 확인(미리보기 프레임에서는 confirm()이 막힘)
$('#btn-reset-col').addEventListener('click', e => {
  const btn = e.currentTarget;
  if (Date.now() - resetArm > 3000) { resetArm = Date.now(); btn.textContent = '한 번 더 누르면 비워요'; setTimeout(() => { btn.textContent = '컬렉션 비우기'; }, 3000); return; }
  resetArm = 0; btn.textContent = '컬렉션 비우기';
  resetCollection(state); save(); renderCollection(); toast('컬렉션을 비웠어요');
});
// 전체 체험 초기화(뽑기 기록·코인·체험 효과 모두): 두 번 눌러 확인
let resetAllArm = 0;
$('#btn-reset-all').addEventListener('click', e => {
  const btn = e.currentTarget;
  if (Date.now() - resetAllArm > 3000) { resetAllArm = Date.now(); btn.textContent = '한 번 더 누르면 처음부터'; setTimeout(() => { btn.textContent = '↺ 전체 체험 처음부터'; }, 3000); return; }
  if (tellShell({ type: 'flow:restart' })) return;
  clearAll(); location.reload();
});
async function inspectProduct(p) {
  closeCollection();
  if (shown) { scene.remove(shown.root); shown = null; }
  fx.clear(); closeResult();
  const model = await loadProductModel(p);
  phase = 'inspect'; setTheme(p.theme); cam.zoom = 1;
  showProduct(p, model, STAGE_POINT.clone(), 'inspect');
  fx.flash(STAGE_POINT, p.capsule.glow);
  audio.sfx.reveal(p.chord);
  setGuide(); setTimeout(openResult, 250);
}

// ---------- 화면 안내 요소 위치 ----------
function updateHints() {
  const showSlot = phase === 'idle' && state.coins > 0 && state.credit === 0;
  ui.hintSlot.classList.toggle('on', showSlot || !!(drag && drag.type === 'coin'));
  ui.hintSlot.classList.toggle('hot', !!(drag && drag.type === 'coin' && drag.near));
  if (showSlot || drag?.type === 'coin') { const s = slotScreen(); ui.hintSlot.style.transform = `translate(${s.x}px, ${s.y}px)`; }
  const showKnob = phase === 'ready';
  ui.knobRing.classList.toggle('on', showKnob);
  if (showKnob) {
    const k = knobScreen(), size = Math.max(80, k.r * 2.9);
    ui.knobRing.style.transform = `translate(${k.x - size / 2}px, ${k.y - size / 2}px)`; ui.knobRing.style.width = ui.knobRing.style.height = size + 'px';
    const frac = Math.min(1, knobAngle / (Math.PI * 2 * CONFIG.turnsToDispense));
    ui.knobArc.style.strokeDashoffset = String(100 - frac * 100);
  }
  ui.hintOpen.classList.toggle('on', (phase === 'focus' || phase === 'opening') && hero && hero.t > 0.9);
  if (hero && (phase === 'focus' || phase === 'opening')) { const s = toScreen(hero.root.position.clone().add(new THREE.Vector3(0, -0.36, 0))); ui.hintOpen.style.transform = `translate(${s.x}px, ${s.y}px)`; }
}

// ---------- 메인 루프 ----------
const clock = new THREE.Clock();
const easeInOut = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
const easeIn = t => t * t * t;
const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
let frames = 0;
function frame() {
  const dt = Math.min(0.05, clock.getDelta()), time = clock.elapsedTime;
  // 돔 캡슐
  const sub = 2; for (let i = 0; i < sub; i++) stepCapsules(dt / sub);
  syncCapsules(dt);
  // 손잡이
  const fullTurn = Math.PI * 2 * CONFIG.turnsToDispense;
  if (knobFinish) { knobAngle += (fullTurn - knobAngle) * Math.min(1, dt * 10); }
  else if (phase !== 'ready' && (!drag || drag.type !== 'knob')) knobAngle += (0 - knobAngle) * Math.min(1, dt * 8);
  knobVis += (knobAngle - knobVis) * Math.min(1, dt * 22);
  if (knobFinish && knobVis > fullTurn - 0.02) { knobAngle = knobVis = 0; knobFinish = false; }
  parts.knobPivot.rotation.z = -knobVis;
  if (!drag || drag.type !== 'knob') knobOmega *= Math.exp(-dt * 6);
  audio.sfx.whir(drag && drag.type === 'knob' && phase === 'ready' ? knobOmega : 0);
  // 조명
  const lit = phase !== 'idle';
  if (powerT >= 0) powerT += dt;
  parts.bulbs.forEach((b, i) => {
    let v;
    if (!lit) v = 0.12 + 0.1 * Math.sin(time * 1.4 + i);
    else if (phase === 'ready') v = powerT < 0.9 ? (i / parts.bulbs.length < powerT / 0.9 ? 2.2 : 0.1) : 1.1 + 1.0 * Math.max(0, Math.sin(time * 6 - i * 0.9));
    else if (phase === 'dispensing') v = 1.6 + Math.sin(time * 24 + i * 2) * 0.9;
    else v = 1.2 + 0.8 * Math.sin(time * 3 + i * 0.5);
    b.material.emissiveIntensity += (v - b.material.emissiveIntensity) * Math.min(1, dt * 14);
  });
  parts.domeLight.intensity += ((lit ? 2.2 : 0.35) - parts.domeLight.intensity) * Math.min(1, dt * 4);
  parts.heartMat.emissiveIntensity = phase === 'ready' ? 0.18 + 0.14 * Math.sin(time * 4) : 0;
  const slotGlow = phase === 'idle' && state.coins > 0 ? (drag?.type === 'coin' ? (drag.near ? 1 : 0.6) : 0.3 + 0.25 * Math.sin(time * 3.4)) : 0;
  parts.slotGlowMat.opacity += (slotGlow - parts.slotGlowMat.opacity) * Math.min(1, dt * 10);
  // 코인
  layoutCoins();
  coinTray.visible = phase === 'idle' || phase === 'ready';
  for (const c of [...coins]) {
    c.t += dt;
    if (c.state === 'fly') { updateFlyingCoin(c, dt); continue; }
    c.appear = Math.min(1, c.appear + dt * 3);
    if (c.state === 'drag' && c.target) {
      c.mesh.position.lerp(c.target, Math.min(1, dt * 22));
      const s = slotScreen(), p = toScreen(c.mesh.getWorldPosition(new THREE.Vector3()));
      const near = Math.max(0, 1 - Math.hypot(s.x - p.x, s.y - p.y) / 220);
      c.mesh.rotation.set(Math.PI / 2 - near * 0.3, 0, -near * 1.2 + Math.sin(c.t * 3) * 0.05);
      c.mesh.scale.setScalar(COIN_SCALE * 1.15);
    } else {
      c.mesh.position.lerp(c.home, Math.min(1, dt * (c.state === 'back' ? 10 : 30)));
      if (c.state === 'back' && c.mesh.position.distanceTo(c.home) < 0.01) c.state = 'home';
      c.mesh.position.y = c.mesh.position.y + Math.sin(c.t * 2.2) * 0.0006;
      c.mesh.rotation.set(Math.PI / 2 + Math.sin(c.t * 1.7) * 0.12, 0, Math.sin(c.t * 1.1) * 0.25);
      c.mesh.scale.setScalar(COIN_SCALE * c.appear);
    }
  }
  // 주인공
  if (hero) { if (phase === 'dispensing') updateHeroRolling(dt); else updateHeroFocus(dt); }
  updatePieces(dt);
  if (shown) updateShown(dt);
  revealPulse += dt;
  revealLight.position.copy(STAGE_POINT).add(new THREE.Vector3(0.5, 0.7, 0.9));
  const rl = shown || hero ? (revealPulse < 0.15 ? 7 : 1.3 + 5.5 * Math.exp(-revealPulse * 2.5)) : 0;
  revealLight.intensity += (rl - revealLight.intensity) * Math.min(1, dt * 8);
  stage.blobs.forEach(b => { b.position.y = b.userData.base.y + Math.sin(time * 0.6 + b.userData.phase) * 0.12; });
  fx.update(dt);
  updateTheme(dt);
  applyView();
  updateCamera(dt);
  updateHints();
  runThumbJobs();
  blur.render(scene, camera, cam.blur);
  if (captureReq) { const fn = captureReq; captureReq = null; renderForCapture(fn); }
  if (++frames === 2) { document.body.dataset.ready = 'true'; $('#loading')?.classList.add('gone'); }
  requestAnimationFrame(frame);
}

// 테스트·디버그용 창구
window.__capsule = {
  get phase() { return phase; },
  state: () => ({ phase, coins: state.coins, credit: state.credit, knob: knobAngle, open: openProgress, product: shown?.product.id || hero?.product.id || null, collection: JSON.parse(JSON.stringify(state.collection)), particles: fx.count(), blur: cam.blur }),
  screen: () => ({ slot: slotScreen(), knob: knobScreen(), coins: coins.filter(c => c.state === 'home').map(c => toScreen(c.mesh.getWorldPosition(new THREE.Vector3()))), hero: hero ? toScreen(hero.root.position) : null }),
  thumbs: () => Object.keys(thumbs)
};

resize();
updateCamera(0, true);
syncCoins(); setGuide();
requestAnimationFrame(frame);
