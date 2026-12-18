// 립 슬리핑 마스크 화장대 체험 POC
// 흐름: unwrap(포장지) → lid(상자 뚜껑) → takeout(꺼내기) → twist(용기 뚜껑) → scoop(덜기) → apply(바르기) → sleep(취침) → wipe(아침 닦기) → effect(특수 효과) → done
import * as THREE from 'three';
import { BRAND, CONFIG, PRODUCTS } from './products.js?v=cap-3';
import { createGrid, markEllipse, coverage, gridFromMarks, unscrew, wrapAngle, effectPayload } from './logic.js?v=cap-3';
import { buildEnvironment, makeLipMask } from './models.js?v=cap-3';
import { createFx, createBlurRenderer } from './fx.js?v=cap-3';
import { createAudio } from './audio.js?v=cap-3';
import { buildRoom, faceOfNormal, wrapUV, wrapPx, makeGiftBox, makeJar, makeSpatula, aimSpatula, makeLips, makeTissueSheet, makeFootprint } from './vanity.js?v=cap-3';
import { renderProgress, stepTag, FLOW, embedded, tellShell, clearAll } from './flow.js?v=cap-3';

const $ = s => document.querySelector(s);
const canvas = $('#stage');
const EMBED = embedded();
document.body.classList.toggle('embed', EMBED);
const ui = {
  guide: $('#guide'), step: $('#guide-step'), text: $('#guide-text'), progress: $('#progress'), progLabel: $('#prog-label'),
  dock: $('#dock'), meter: $('#meter'), meterLabel: $('#meter-label'), meterFill: $('#meter-fill'), meterPct: $('#meter-pct'), next: $('#btn-next'),
  hint: $('#hint'), hintText: $('#hint-text'), ring: $('#twist-ring'), ringArc: $('#twist-arc'),
  sheet: $('#effect-sheet'), toast: $('#toast'), sound: $('#btn-sound'), chip: $('#product-chip'), chipName: $('#chip-name'), chipDot: $('#chip-dot')
};
$('#brand-name').textContent = BRAND.name;

// ---------- 제품: ?product= → 뽑기 결과(handoff) → 기본 ----------
function resolveProduct() {
  const id = new URLSearchParams(location.search).get('product');
  let p = PRODUCTS.find(x => x.id === id);
  if (!p) { try { const h = JSON.parse(localStorage.getItem(CONFIG.handoff.storageKey) || 'null'); p = PRODUCTS.find(x => x.id === h?.product?.id); } catch { /* noop */ } }
  return p || PRODUCTS[0];
}
let product = resolveProduct();

// ---------- 렌더러·씬 ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#e9def8');
scene.environment = buildEnvironment(renderer); scene.environmentIntensity = 0.7;
const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 60); scene.add(camera);
camera.layers.enable(1);
const blur = createBlurRenderer(renderer);
const fx = createFx(scene, camera);
const audio = createAudio();

const room = buildRoom(); scene.add(room.room);
room.window.traverse(o => { if (o.material && o.material.isMeshBasicMaterial) o.material.toneMapped = false; });

const hemi = new THREE.HemisphereLight('#fff1e6', '#d9ccf5', 1);
const key = new THREE.DirectionalLight('#fff4e6', 1.8); key.position.set(1.6, 4.4, 3.0); key.castShadow = true;
key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -1.8, right: 1.8, top: 1.8, bottom: -1.8, near: 1, far: 12 });
key.shadow.radius = 5; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02;
const fill = new THREE.DirectionalLight('#e3d9ff', 0.5); fill.position.set(-3, 2, 2);
const lamp = new THREE.PointLight('#ffcf8a', 1.4, 3.6, 1.5); lamp.position.copy(room.lampPos);
const sunBeam = new THREE.DirectionalLight('#ffe2b0', 0);
const glow = new THREE.PointLight('#ffffff', 0, 1.6, 1.4); scene.add(glow); let glowLevel = 0;
function glowAt(at, color, level) { glow.position.copy(at).add(new THREE.Vector3(0, 0.12, 0.15)); glow.color.set(color); glowLevel = level; for (let i = 0; i < 18; i++) fx.sparkleAround(at, 0.22, ['#ffffff', color]); } sunBeam.position.set(0.9, 2.8, -1.1);
[hemi, key, fill, lamp, sunBeam].forEach(l => { l.layers.enableAll(); scene.add(l); });
scene.add(key.target, sunBeam.target); sunBeam.target.position.set(0, 0.3, 0.3);

// 조명 프리셋(저녁 → 밤 → 아침)
const PRESET = {
  evening: { hemi: 1.0, key: 1.7, fill: 0.5, lamp: 1.5, sun: 0.0, exp: 1.0, moonLamp: 0.7, hemiC: '#fff0e8', keyC: '#fff1e4', bg: '#e9def8' },
  night: { hemi: 0.3, key: 0.12, fill: 0.15, lamp: 1.0, sun: 0.0, exp: 0.78, moonLamp: 1.2, hemiC: '#8f86d8', keyC: '#a3a8ff', bg: '#3b3566' },
  morning: { hemi: 1.25, key: 2.2, fill: 0.55, lamp: 0.25, sun: 1.3, exp: 1.04, moonLamp: 0.15, hemiC: '#fff4e0', keyC: '#ffe8c8', bg: '#fbeedd' }
};
const NUM = ['hemi', 'key', 'fill', 'lamp', 'sun', 'exp', 'moonLamp'], COL = ['hemiC', 'keyC', 'bg'];
const light = {}; NUM.forEach(k => { light[k] = PRESET.evening[k]; }); COL.forEach(k => { light[k] = new THREE.Color(PRESET.evening[k]); });
const lightGoal = {}; NUM.forEach(k => { lightGoal[k] = light[k]; }); COL.forEach(k => { lightGoal[k] = light[k].clone(); });
function setLightGoal(a, b = a, t = 0) {
  NUM.forEach(k => { lightGoal[k] = PRESET[a][k] + (PRESET[b][k] - PRESET[a][k]) * t; });
  COL.forEach(k => { lightGoal[k].set(PRESET[a][k]).lerp(new THREE.Color(PRESET[b][k]), t); });
}
function updateLight(dt, rate = 2.5) {
  const k = 1 - Math.exp(-dt * rate);
  NUM.forEach(n => { light[n] += (lightGoal[n] - light[n]) * k; }); COL.forEach(n => light[n].lerp(lightGoal[n], k));
  hemi.intensity = light.hemi; key.intensity = light.key; fill.intensity = light.fill; lamp.intensity = light.lamp; sunBeam.intensity = light.sun;
  hemi.color.copy(light.hemiC); key.color.copy(light.keyC); scene.background.copy(light.bg);
  renderer.toneMappingExposure = light.exp; room.moonLampMat.emissiveIntensity = light.moonLamp;
}
// 창밖 하늘
const sky = { t: 0.22, stars: 0.25, moon: 0.55, moonY: 0.2, sun: 0, sunY: -0.5 };
function applySky() {
  room.sky.uniforms.t.value = sky.t; room.starMat.opacity = sky.stars; room.moon.material.opacity = sky.moon; room.moon.position.y = sky.moonY;
  room.sun.material.opacity = sky.sun; room.sun.position.y = sky.sunY;
}
// 시계(시간 단위)
let clockHours = 22.5;
function applyClock() { room.minHand.rotation.z = -(clockHours % 1) * Math.PI * 2; room.hourHand.rotation.z = -((clockHours % 12) / 12) * Math.PI * 2; }

// ---------- 제품별 오브젝트 ----------
const JAR_HOME = new THREE.Vector3(0, 0.025, 0.2), BOX_HOME = new THREE.Vector3(0, 0, 0.1), LIPS_HOME = new THREE.Vector3(0, 0.93, 0.02), RUG = new THREE.Vector3(0, -0.91, 1.35);
let o = null; // 현재 제품의 3D 오브젝트 묶음
function buildProductObjects() {
  if (o) { for (const obj of o.all) { obj.parent?.remove(obj); } }
  const gift = makeGiftBox(product), jar = makeJar(product), spatula = makeSpatula(product), lips = makeLips(product), tissue = makeTissueSheet(0.2);
  gift.root.position.copy(BOX_HOME); scene.add(gift.root);
  jar.root.position.set(0, 0.03, 0); jar.root.scale.setScalar(0.8); gift.root.add(jar.root); gift.setTissue(0);
  spatula.root.visible = false; scene.add(spatula.root);
  lips.root.position.copy(LIPS_HOME); lips.root.scale.setScalar(0.001); lips.root.visible = false; scene.add(lips.root);
  tissue.visible = false; scene.add(tissue);
  // 늘어나는 제형 실: 가운데가 가는 단위 높이 회전체
  const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(0.016 * (1 - 0.72 * Math.sin(Math.PI * t)) + 0.002, t)); }
  const string = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), spatula.blobMat); string.visible = false; scene.add(string);
  const show = makeLipMask(product); show.visible = false; scene.add(show);
  const feet = [];
  setLayer(lips.root, 1); setLayer(spatula.root, 1); setLayer(tissue, 1); setLayer(string, 1);
  o = { gift, jar, spatula, lips, tissue, string, show, feet, all: [gift.root, jar.root, spatula.root, lips.root, tissue, string, show] };
  ui.chipName.textContent = product.short; ui.chipDot.style.background = product.capsule.color;
  document.documentElement.style.setProperty('--accent', product.theme.accent);
  document.documentElement.style.setProperty('--theme-top', product.theme.top);
  document.documentElement.style.setProperty('--theme-bottom', product.theme.bottom);
}

// ---------- 상태 ----------
let phase = 'loading';
let s = null; // 단계별 진행 상태
function freshProgress() {
  const wrapReq = new Uint8Array(48 * 32);
  for (const f of [2, 4]) { const col = f % 3, row = Math.floor(f / 3); for (let y = row * 16 + 1; y < row * 16 + 15; y++) for (let x = col * 16 + 1; x < col * 16 + 15; x++) wrapReq[y * 48 + x] = 1; }
  return {
    wrapGrid: createGrid(48, 32, wrapReq), tearAt: 0, torn: new Uint16Array(TORN_W * TORN_H), stripSeq: 0, strip: null, debris: [], panels: null, unwrapped: false, wrapDirty: false,
    pull: 0, pullVis: 0, pullDir: new THREE.Vector2(0, 1), ribbonOff: false, ribbonFly: null, tissue: 0,
    lidAngle: 0, lidVis: 0, lidVel: 0, lidOpen: false,
    lift: 0, liftVis: 0, liftVel: 0, out: false, move: null,
    twist: 0, twistVis: 0, lastThread: 0, lidMove: null,
    tip: new THREE.Vector3(0.5, 0.42, 0.35), tipGoal: new THREE.Vector3(0.5, 0.42, 0.35), dig: 0, blob: 0, blobVis: 0, blobVel: 0, stretch: null, scooped: false, lastDent: new THREE.Vector3(9, 9, 9), squishAt: 0,
    applyGrid: createGrid(o.lips.gridW, o.lips.gridH, o.lips.required), applied: false,
    sleepT: 0, overnight: false, tickHour: 0,
    wipeGrid: null, cleaned: false, wipeAt: 0,
    effectT: 0, footI: 0, done: false, lipsIn: 0
  };
}

// ---------- 카메라 ----------
const view = { W: 1, H: 1 };
const cam = { pos: new THREE.Vector3(0, 1.4, 3.2), target: new THREE.Vector3(0, 0.3, 0.1), offY: 0 };
const camGoal = { pos: new THREE.Vector3(), target: new THREE.Vector3(), offY: 0 };
function topInset() { return (ui.guide.getBoundingClientRect().bottom || 120) + 10; }
function bottomInset() {
  if (!ui.sheet.hidden && ui.sheet.classList.contains('open')) return ui.sheet.offsetHeight + 8;
  return ui.dock.classList.contains('on') ? ui.dock.offsetHeight + 22 : 24;
}
function fit(target, dir, w, h) {
  const { W, H } = view, top = topInset(), bottom = bottomInset();
  const avail = Math.max(160, H - top - bottom), tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), aspect = W / H;
  const dist = Math.max((h * H / avail) / 2 / tanV, (w / 0.9) / 2 / (tanV * aspect));
  camGoal.target.copy(target); camGoal.pos.copy(target).addScaledVector(dir.clone().normalize(), dist);
  camGoal.offY = H / 2 - (top + (H - bottom)) / 2;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function applyView() {
  switch (phase) {
    case 'ribbon': case 'unwrap': case 'lid': case 'loading': fit(V(0, 0.3, 0.1), V(0, 0.62, 1), 1.2, 1.0); break;
    case 'takeout': fit(V(0, 0.42, 0.12), V(0, 0.5, 1), 1.0, 1.0); break;
    case 'twist': fit(V(0, 0.22, 0.2), V(0, 1.05, 1), 0.66, 0.6); break;
    case 'scoop': fit(V(0, 0.24, 0.2), V(0, 0.62, 1), 0.72, 0.62); break;
    case 'apply': case 'wipe': fit(LIPS_HOME.clone().add(V(0, 0.2, 0)), V(0, 0.14, 1), 1.4, 1.15); break;
    case 'sleep': {
      const t = s.sleepT;
      if (t > 0.45 && t < 3.75) fit(V(0, 1.55, -0.75), V(0, 0.08, 1), 2.1, 1.9);
      else fit(LIPS_HOME.clone().add(V(0, 0.22, 0)), V(0, 0.18, 1), 1.6, 1.4);
      break;
    }
    case 'effect': case 'done': fit(RUG.clone().add(V(0, 0.32, 0)), V(0, 0.75, 1), 2.0, 1.25); break;
    default: break;
  }
}
function updateCamera(dt, snap = false) {
  const k = snap ? 1 : 1 - Math.exp(-dt * (phase === 'sleep' ? 1.8 : 2.8));
  cam.pos.lerp(camGoal.pos, k); cam.target.lerp(camGoal.target, k); cam.offY += (camGoal.offY - cam.offY) * k;
  camera.position.copy(cam.pos); camera.position.x += Math.sin(clock.elapsedTime * 0.3) * 0.012;
  camera.lookAt(cam.target);
  camera.setViewOffset(view.W, view.H, 0, cam.offY, view.W, view.H);
}
function resize() {
  view.W = window.innerWidth; view.H = window.innerHeight;
  renderer.setSize(view.W, view.H, false);
  camera.aspect = view.W / view.H; camera.updateProjectionMatrix(); applyView();
}
window.addEventListener('resize', resize);
const projV = new THREE.Vector3();
function toScreen(world) { projV.copy(world).project(camera); return { x: (projV.x + 1) / 2 * view.W, y: (1 - projV.y) / 2 * view.H }; }
function worldPx(world, size) { const a = toScreen(world), b = toScreen(world.clone().addScaledVector(V(1, 0, 0).applyQuaternion(camera.quaternion), size)); return Math.hypot(b.x - a.x, b.y - a.y); }

// ---------- 안내·진행 ----------
const STEP_OF = { loading: 'unbox', ribbon: 'unbox', unwrap: 'unbox', lid: 'unbox', takeout: 'unbox', twist: 'unbox', scoop: 'scoop', apply: 'apply', sleep: 'sleep', wipe: 'morning', effect: 'effect', done: 'effect' };
const GUIDE = {
  ribbon: '리본 끝을 잡고 쭉 당겨 풀어 보세요',
  unwrap: '포장지를 손가락으로 쭉쭉 찢어 벗겨요',
  lid: '상자 뚜껑을 위로 쓸어 올려 열어요',
  takeout: '제품을 위로 끌어올려 꺼내요',
  twist: '뚜껑을 반시계 방향으로 빙글 돌려 열어요',
  scoop: '스패출러를 제형에 꾹 넣었다가 위로 떠 올려요',
  apply: '입술 위를 문질러 골고루 발라 주세요',
  sleep: '쿨쿨… 자는 동안 촉촉하게 스며들어요',
  wipe: '좋은 아침! 티슈로 남은 제형을 살살 닦아요',
  effect: '특수 효과 획득! 과일 발자국이 생겼어요',
  done: '체험 완료! 언제든 다시 해 볼 수 있어요'
};
let guideOverride = null;
function setGuide(text) {
  const t = text || guideOverride || GUIDE[phase] || '';
  const id = STEP_OF[phase] || 'unbox';
  const step = FLOW.find(f => f.id === id);
  if (ui.text.textContent !== t) { ui.text.textContent = t; ui.guide.classList.remove('pop'); void ui.guide.offsetWidth; ui.guide.classList.add('pop'); }
  ui.step.textContent = stepTag(id);
  ui.progLabel.textContent = step.label;
  renderProgress(ui.progress, id);
  document.body.dataset.phase = phase;
}
let toastTimer = 0;
function toast(msg, ms = 2200) { ui.toast.textContent = msg; ui.toast.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => ui.toast.classList.remove('show'), ms); }
function vibrate(ms) { try { navigator.vibrate && navigator.vibrate(ms); } catch { /* noop */ } }
function setMeter(label, v, show = true) {
  ui.meter.hidden = !show; if (!show) return;
  ui.meterLabel.textContent = label; const p = Math.max(0, Math.min(1, v));
  ui.meterFill.style.transform = `scaleX(${p})`; ui.meterPct.textContent = `${Math.round(p * 100)}%`;
}
function setDock(on) { ui.dock.classList.toggle('on', on); }

function go(next) {
  phase = next; guideOverride = null; setGuide();
  if (next === 'twist' && s) for (const d of s.debris) { d.rest = true; d.fade = 0; }
  ui.next.hidden = true; ui.ring.classList.remove('on');
  if (next === 'apply') { ui.next.hidden = false; ui.next.disabled = true; ui.next.textContent = '🌙 75% 이상 바르면 잘 수 있어요'; }
  setDock(['ribbon', 'unwrap', 'lid', 'takeout', 'twist', 'scoop', 'apply', 'wipe'].includes(next));
  applyView();
  try { sessionStorage.setItem('lipmask-poc:stage', JSON.stringify({ productId: product.id, phase: next })); } catch { /* noop */ }
  tellShell({ type: 'flow:step', step: STEP_OF[next], phase: next, productId: product.id });
}

// ---------- 입력 ----------
const raycaster = new THREE.Raycaster(); raycaster.layers.enableAll();
const ndc = new THREE.Vector2();
let drag = null;
const pointers = new Set();
function rayAt(x, y) { ndc.set(x / view.W * 2 - 1, -(y / view.H) * 2 + 1); raycaster.setFromCamera(ndc, camera); return raycaster; }
function hit(x, y, obj) { const r = rayAt(x, y).intersectObject(obj, false); return r[0] || null; }
function planeHit(x, y, plane, out = new THREE.Vector3()) { return rayAt(x, y).ray.intersectPlane(plane, out); }

canvas.addEventListener('pointerdown', e => {
  audio.unlock(); pointers.add(e.pointerId);
  if (pointers.size > 1) return;
  try { canvas.setPointerCapture(e.pointerId); } catch { /* noop */ }
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: 0 };
  if (phase === 'unwrap') tearAlong(e.clientX, e.clientY, e.clientX, e.clientY);
  if (phase === 'twist') { const c = jarScreen(); drag.ang = Math.atan2(e.clientY - c.y, e.clientX - c.x); }
  if (phase === 'scoop') moveTip(e.clientX, e.clientY);
  if (phase === 'apply') paintAlong(e.clientX, e.clientY, e.clientX, e.clientY);
  if (phase === 'wipe') wipeAlong(e.clientX, e.clientY, e.clientX, e.clientY);
});
canvas.addEventListener('pointermove', e => {
  if (!drag || drag.id !== e.pointerId) { if (phase === 'scoop' && !drag && e.pointerType === 'mouse') moveTip(e.clientX, e.clientY, true); return; }
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved += Math.hypot(dx, dy);
  const H = view.H;
  switch (phase) {
    case 'ribbon': pullRibbon(dx, dy); break;
    case 'unwrap': tearAlong(drag.x, drag.y, e.clientX, e.clientY); break;
    case 'lid': if (!s.lidOpen) { s.lidAngle = Math.max(0, Math.min(2.05, s.lidAngle - dy / (H * 0.3) * 1.9)); audio.sfx.lidCreak(Math.min(1, Math.abs(dy) / 30)); } break;
    case 'takeout': if (!s.out) s.lift = Math.max(0, Math.min(1.05, s.lift - dy / (H * 0.32))); break;
    case 'twist': {
      const c = jarScreen(), a = Math.atan2(e.clientY - c.y, e.clientX - c.x), r = Math.hypot(e.clientX - c.x, e.clientY - c.y);
      // 가운데 근처에서는 각도가 튀므로 좌우 드래그로 대신 돌림(왼쪽 = 반시계)
      const d = r < 26 ? dx / 90 : wrapAngle(a - drag.ang);
      drag.ang = a; if (!s.lidMove) twistBy(d);
      break;
    }
    case 'scoop': moveTip(e.clientX, e.clientY); break;
    case 'apply': paintAlong(drag.x, drag.y, e.clientX, e.clientY); break;
    case 'wipe': wipeAlong(drag.x, drag.y, e.clientX, e.clientY); break;
    default: break;
  }
  if (drag) { drag.x = e.clientX; drag.y = e.clientY; }
});
function endPointer(e) {
  pointers.delete(e.pointerId);
  if (!drag || drag.id !== e.pointerId) return;
  if (phase === 'lid' && !s.lidOpen) { if (s.lidAngle > 0.95) openLid(); else { if (s.lidAngle > 0.25) setTimeout(() => audio.sfx.boxClose(), 160); s.lidAngle = 0; } }
  if (phase === 'unwrap') endStrip();
  if (phase === 'takeout' && !s.out) { if (s.lift > 0.62) takeOut(); else s.lift = 0; }
  if (phase === 'scoop' && s.stretch) { if (s.tip.distanceTo(s.stretch.anchor) > 0.05) snapString(); else s.stretch = null; }
  audio.sfx.loop('glide', 0); audio.sfx.loop('wipe', 0); audio.sfx.loop('rustle', 0);
  drag = null;
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

// 화면 선분을 촘촘히 나눠 레이캐스트(빠르게 그어도 빈틈 없게)
function samples(x0, y0, x1, y1, step = 7) { const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step)), out = []; for (let i = 1; i <= n; i++) out.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n]); if (x0 === x1 && y0 === y1) out.push([x1, y1]); return out; }

// ---------- 1-a) 리본 풀기 ----------
function pullRibbon(dx, dy) {
  if (s.ribbonOff) return;
  const before = s.pull;
  s.pull = Math.min(1, s.pull + Math.hypot(dx, dy) / (view.H * 0.33));
  s.pullDir.set(dx, dy).normalize();
  if (Math.floor(s.pull * 14) > Math.floor(before * 14)) { audio.sfx.satin(s.pull); vibrate(4); }
  setMeter('리본 풀기', s.pull);
  if (s.pull >= 1) untieRibbon();
}
function untieRibbon() {
  s.ribbonOff = true; audio.sfx.untie(); vibrate(18);
  const r = o.gift.ribbon; s.ribbonFly = { t: 0, from: r.position.clone(), dir: V(s.pullDir.x * 0.8, 0, s.pullDir.y * 0.4 + 0.3) };
  fx.sparkleAround(o.gift.root.position.clone().add(V(0, 0.68, 0)), 0.08, ['#ffffff', product.package.ribbon]);
}
function updateRibbon(dt) {
  const g = o.gift, r = g.ribbon;
  if (!s.ribbonOff) {
    if (!drag) s.pull = Math.max(0, s.pull - dt * 1.4); // 놓으면 매듭이 다시 조여짐
    s.pullVis += (s.pull - s.pullVis) * Math.min(1, dt * 14);
    const k = s.pullVis;
    g.bow.scale.setScalar(1.7 * (1 - k * 0.45)); g.bow.rotation.z = Math.sin(clock.elapsedTime * 18) * 0.04 * k;
    if (Math.abs(k - (s.tailK || 0)) > 0.004) { s.tailK = k; g.setTailPull(V(s.pullDir.x * k * 0.3, -Math.max(0, s.pullDir.y) * k * 0.12 + Math.min(0, s.pullDir.y) * -k * 0.3, k * 0.22)); }
    g.tail2.scale.set(1 - k * 0.3, 1, 1 - k * 0.3);
    if (phase === 'ribbon') setMeter('리본 풀기', s.pull);
    return;
  }
  const f = s.ribbonFly; if (!f) return;
  f.t += dt; const t = f.t;
  g.bow.scale.setScalar(Math.max(0.001, 1.7 * 0.55 * (1 - t / 0.25)));
  // 띠가 위로 스르륵 벗겨지며 옆으로 떨어짐
  r.position.copy(f.from).addScaledVector(f.dir, ease(t / 0.7)).add(V(0, Math.sin(Math.min(1, t / 0.7) * Math.PI) * 0.35, 0));
  r.rotation.y = t * 1.8; r.scale.setScalar(Math.max(0.001, 1 - ease((t - 0.35) / 0.4)));
  if (t > 0.7 && !f.landed) {
    f.landed = true; r.visible = false;
    const c = g.coil; scene.add(c); c.position.set(-0.5, 0.01, 0.42); c.visible = true; c.scale.set(0.001, 0.001, 0.001); f.coil = 0;
    audio.sfx.place();
  }
  if (f.landed) { f.coil = Math.min(1, f.coil + dt * 4); const k = f.coil * (1 + Math.sin(f.coil * Math.PI) * 0.25); g.coil.scale.set(k, 0.5 * k, k); }
  if (t > 1.0 && !f.next) { f.next = true; go('unwrap'); setMeter('포장 뜯기', 0); }
}

// ---------- 1-b) 포장지 찢기: 손가락을 따라 띠 모양으로 찢겨 말려 올라가고, 다 뜯으면 남은 면이 벗겨짐 ----------
const TORN_W = 192, TORN_H = 128;
const stripMats = {};
function stripMaterials() {
  const g = o.gift;
  if (stripMats.key !== g) {
    stripMats.key = g;
    stripMats.front = new THREE.MeshPhysicalMaterial({ map: g.wrapTex, normalMap: g.normalTex, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.5, sheen: 0.5, sheenColor: new THREE.Color('#ffffff'), clearcoat: 0.2, side: THREE.FrontSide });
    stripMats.back = new THREE.MeshPhysicalMaterial({ color: '#fbf7f1', normalMap: g.normalTex, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.85, side: THREE.BackSide });
  }
  return stripMats;
}
const MAX_PTS = 48;
function newStrip() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_PTS * 2 * 3), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(MAX_PTS * 2 * 2), 2));
  const idx = []; for (let i = 0; i < MAX_PTS - 1; i++) { const l = i * 2, r = l + 1, l2 = l + 2, r2 = l + 3; idx.push(l, l2, r, r, l2, r2); }
  geo.setIndex(idx); geo.setDrawRange(0, 0);
  const m = stripMaterials(), group = new THREE.Group(), front = new THREE.Mesh(geo, m.front), back = new THREE.Mesh(geo, m.back);
  front.castShadow = true; front.frustumCulled = back.frustumCulled = false; group.add(front, back);
  o.gift.wrapper.add(group);
  return { pts: [], geo, group, id: ++s.stripSeq };
}
const FACE_M = f => (f < 2 ? [WRAPSZ.D, WRAPSZ.H] : f < 4 ? [WRAPSZ.W, WRAPSZ.D] : [WRAPSZ.W, WRAPSZ.H]);
let WRAPSZ = { W: 0.7, H: 0.62, D: 0.7 };
// 다른 띠가 이미 뚫어 놓은 자리인지(지금 찢고 있는 띠 자신의 구멍은 제외)
function isTorn(uv) { const x = Math.floor(uv.x * TORN_W), y = Math.floor(uv.y * TORN_H), id = s.torn[Math.min(TORN_H - 1, y) * TORN_W + Math.min(TORN_W - 1, x)]; return id !== 0 && id !== (s.strip ? s.strip.id : -1); }
function tearAt(p, n, f, w) {
  const g = o.gift, uv = wrapUV(p, f), px = wrapPx(uv), [fu, fv] = FACE_M(f);
  const rx = (w / 2) / fu * 256, ry = (w / 2) / fv * 256;
  // 찢긴 가장자리: 종이 속 흰 섬유가 보이게 먼저 살짝 넓게 칠하고, 안쪽을 투명하게
  const wc = g.wrap.ctx, mc = g.mask.ctx;
  const jag = (ctx, k, color) => { ctx.fillStyle = color; ctx.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = k * (0.82 + Math.random() * 0.3); ctx.lineTo(px.x + Math.cos(a) * rx * r, px.y + Math.sin(a) * ry * r); } ctx.closePath(); ctx.fill(); };
  jag(wc, 1.22, 'rgba(255,253,246,.96)');
  jag(mc, 1.0, '#000');
  // 진행도 격자 + 구멍 지도
  const ru = (w / 2) / fu / 3, rv = (w / 2) / fv / 2;
  const added = markEllipse(s.wrapGrid, uv.x, uv.y, ru, rv);
  const x0 = Math.floor((uv.x - ru) * TORN_W), x1 = Math.ceil((uv.x + ru) * TORN_W), y0 = Math.floor((uv.y - rv) * TORN_H), y1 = Math.ceil((uv.y + rv) * TORN_H);
  for (let y = Math.max(0, y0); y <= Math.min(TORN_H - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(TORN_W - 1, x1); x++) {
    const du = ((x + 0.5) / TORN_W - uv.x) / ru, dv = ((y + 0.5) / TORN_H - uv.y) / rv; if (du * du + dv * dv <= 0.8 && !s.torn[y * TORN_W + x]) s.torn[y * TORN_W + x] = s.strip ? s.strip.id : 65535;
  }
  s.wrapDirty = true;
  return { uv, added };
}
function tearAlong(x0, y0, x1, y1) {
  const g = o.gift; let added = 0, any = false;
  for (const [x, y] of samples(x0, y0, x1, y1, 5)) {
    const h = hit(x, y, g.wrapFront); if (!h) { endStrip(); continue; }
    const p = g.wrapper.worldToLocal(h.point.clone()), n = h.face.normal.clone(), f = faceOfNormal(n);
    const uv = wrapUV(p, f);
    if (isTorn(uv)) { endStrip(); continue; } // 이미 뚫린 곳: 찢던 띠가 끊어짐
    if (!s.strip) s.strip = newStrip();
    const st = s.strip, last = st.pts[st.pts.length - 1];
    if (last && last.p.distanceTo(p) < 0.012) continue;
    const w = 0.11 + (Math.random() - 0.5) * 0.025;
    added += tearAt(p, n, f, w).added; any = true;
    st.pts.push({ p, n, f, w });
    if (st.pts.length >= MAX_PTS) { endStrip(); }
  }
  if (any) {
    const now = performance.now(), speed = Math.hypot(x1 - x0, y1 - y0);
    if (now - s.tearAt > 55) { s.tearAt = now; audio.sfx.rip(Math.min(1, 0.25 + speed / 40)); vibrate(4); }
    audio.sfx.loop('rustle', Math.min(0.14, speed / 260), 1);
    const c = coverage(s.wrapGrid); setMeter('포장 뜯기', c / UNWRAP_AT);
    if (c >= UNWRAP_AT) finishUnwrap();
  }
}
const UNWRAP_AT = 0.3;
// 찢던 띠: 손가락 쪽(앞)은 붙어 있고, 뒤로 갈수록 말려 들어 올라감
function layoutStrip(st) {
  const P = st.pts, N = P.length; if (N < 2) { st.geo.setDrawRange(0, 0); return; }
  const pos = st.geo.attributes.position, uva = st.geo.attributes.uv, up = V(0, 1, 0), t = new THREE.Vector3(), side = new THREE.Vector3(), q = new THREE.Vector3(), uv = new THREE.Vector2();
  let d = 0; const lens = new Array(N).fill(0);
  for (let i = N - 2; i >= 0; i--) { d += P[i].p.distanceTo(P[i + 1].p); lens[i] = d; }
  for (let i = 0; i < N; i++) {
    const a = P[Math.max(0, i - 1)].p, b = P[Math.min(N - 1, i + 1)].p; t.subVectors(b, a).normalize();
    side.crossVectors(P[i].n, t).normalize();
    const lift = st.free ? 0 : 0.15 * (1 - Math.exp(-lens[i] / 0.07));
    for (let k = 0; k < 2; k++) {
      const sgn = k === 0 ? -1 : 1;
      q.copy(P[i].p).addScaledVector(side, sgn * P[i].w / 2);
      wrapUV(q, P[i].f, uv);
      q.addScaledVector(P[i].n, 0.003 + lift).addScaledVector(up, lift * 0.45).addScaledVector(t, -lift * 0.35);
      pos.setXYZ(i * 2 + k, q.x, q.y, q.z); uva.setXY(i * 2 + k, uv.x, uv.y);
    }
  }
  pos.needsUpdate = true; uva.needsUpdate = true; st.geo.setDrawRange(0, (N - 1) * 6); st.geo.computeVertexNormals(); st.geo.computeBoundingSphere();
}
function endStrip() {
  const st = s.strip; if (!st) return; s.strip = null;
  if (st.pts.length < 2) { st.group.parent?.remove(st.group); return; }
  layoutStrip(st); scene.attach(st.group);
  const nW = st.pts[0].n.clone().transformDirection(o.gift.wrapper.matrixWorld);
  st.v = nW.multiplyScalar(0.5).add(V((Math.random() - 0.5) * 0.4, 0.9 + Math.random() * 0.4, 0.2));
  st.w = V((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5); st.t = 0;
  s.debris.push(st); audio.sfx.paperFall();
  while (s.debris.length > 14) { const old = s.debris.shift(); scene.remove(old.group); }
}
function updatePaper(dt) {
  if (s.strip) layoutStrip(s.strip);
  if (s.wrapDirty) { s.wrapDirty = false; o.gift.mask.tex.needsUpdate = true; o.gift.wrap.tex.needsUpdate = true; }
  for (const d of s.debris) {
    if (d.rest) { if (d.fade != null) { d.fade += dt; d.group.scale.setScalar(Math.max(0.001, 1 - d.fade / 0.5)); if (d.fade > 0.5) d.group.visible = false; } continue; }
    d.t += dt; d.v.y -= 3.2 * dt; d.v.multiplyScalar(Math.exp(-1.6 * dt));
    d.group.position.addScaledVector(d.v, dt);
    d.group.rotation.x += d.w.x * dt; d.group.rotation.y += d.w.y * dt; d.group.rotation.z += d.w.z * dt;
    const c = d.group.localToWorld(new THREE.Vector3().copy(d.pts[Math.floor(d.pts.length / 2)].p)), floor = Math.abs(c.x) < 1.45 && c.z > -1.1 && c.z < 0.42 ? 0.02 : -0.92;
    if (c.y < floor) { d.group.position.y += floor - c.y; d.rest = true; d.w.set(0, 0, 0); }
  }
  // 남은 포장지 패널이 벗겨지는 애니메이션
  if (s.panels) {
    for (const pn of s.panels) {
      pn.t += dt; if (pn.t < 0 || pn.gone) continue;
      if (!pn.started) { pn.started = true; o.gift.wrapper.add(pn.pivot); audio.sfx.paperFall(pn.i); audio.sfx.rip(0.6); }
      const k = ease(pn.t / 0.5), ang = (pn.f === 2 ? 2.3 : 1.6) * k;
      pn.pivot.quaternion.setFromAxisAngle(pn.axis, ang);
      const curl = Math.sin(Math.min(1, pn.t / 0.9) * Math.PI) * 1.4, pa = pn.g.attributes.position, b = pn.base;
      for (let i = 0; i < pa.count; i++) {
        const dx = b[i * 3] - pn.hinge.x, dy = b[i * 3 + 1] - pn.hinge.y, dz = b[i * 3 + 2] - pn.hinge.z, dd = dx * dx + dy * dy + dz * dz;
        pa.setXYZ(i, b[i * 3] + pn.n.x * curl * dd, b[i * 3 + 1] + pn.n.y * curl * dd, b[i * 3 + 2] + pn.n.z * curl * dd);
      }
      pa.needsUpdate = true;
      if (pn.t > 0.45) { pn.vel = pn.vel || pn.n.clone().multiplyScalar(0.7).add(V(0, 0.5, 0)); pn.vel.y -= 3 * dt; pn.pivot.position.addScaledVector(pn.vel, dt); }
      const op = 1 - Math.max(0, (pn.t - 0.75) / 0.5); pn.mats.forEach(m => { m.opacity = op; });
      if (pn.t > 1.3) { pn.gone = true; pn.pivot.parent?.remove(pn.pivot); }
    }
  }
}
function finishUnwrap() {
  if (s.unwrapped) return; s.unwrapped = true; drag = null;
  endStrip();
  const g = o.gift; g.wrapFront.visible = false; g.wrapBack.visible = false;
  audio.sfx.loop('rustle', 0); vibrate(20);
  s.panels = [2, 4, 0, 1, 5].map((f, i) => {
    const pn = g.makePanel(f); pn.t = -i * 0.12; pn.i = i;
    for (const tp of g.tapes) if (tp.userData.face === f) pn.front.add(tp);
    return pn;
  });
  setMeter('포장 뜯기', 1);
  setTimeout(() => {
    audio.sfx.unwrapDone();
    const c = g.root.position.clone().add(V(0, 0.35, 0.1));
    for (let i = 0; i < 18; i++) fx.sparkleAround(c, 0.35, ['#ffffff', product.theme.light]);
  }, 700);
  setTimeout(() => { go('lid'); setMeter('뚜껑 열기', 0); }, 1250);
}

// ---------- 2) 상자 뚜껑 ----------
function openLid() {
  s.lidOpen = true; s.lidAngle = 1.95; audio.sfx.boxOpen(); vibrate(18);
  const top = o.gift.root.position.clone().add(V(0, 0.45, 0));
  glowAt(top, product.theme.light, 3.2);
  for (let i = 0; i < 22; i++) fx.spawn('paper', top, { dir: V(Math.random() - 0.5, 1, Math.random() - 0.5).normalize(), speed: 0.6 + Math.random(), life: 1.2, gravity: 1.6, colors: ['#fffaf2', product.package.wrap] });
  for (let i = 0; i < 14; i++) fx.sparkleAround(top, 0.25, ['#ffffff', product.theme.accent]);
  setTimeout(() => { go('takeout'); setMeter('꺼내기', 0); }, 700);
}

// ---------- 3) 제품 꺼내기 ----------
function takeOut() {
  s.out = true; audio.sfx.lift(); vibrate(14);
  const jar = o.jar.root; scene.attach(jar);
  s.move = { t: 0, from: jar.position.clone(), boxFrom: o.gift.root.position.clone() };
}
function updateTakeout(dt) {
  const g = o.gift, jar = o.jar.root;
  if (!s.out) {
    s.liftVel += ((s.lift - s.liftVis) * 140 - s.liftVel * 16) * dt; s.liftVis += s.liftVel * dt;
    jar.position.y = 0.03 + Math.max(0, s.liftVis) * 0.55; jar.scale.setScalar(0.8 + 0.2 * Math.min(1, Math.max(0, s.liftVis) * 1.5));
    const tk = Math.min(1, Math.max(0, s.liftVis) * 2.6); if (tk > 0.15 && s.tissue <= 0.15) audio.sfx.paperFall(); s.tissue = tk; g.setTissue(tk); if (Math.random() < tk * 0.3 && tk < 1) audio.sfx.satin(0.3); jar.rotation.z = Math.sin(clock.elapsedTime * 7) * 0.03 * Math.min(1, s.liftVis * 3);
    setMeter('꺼내기', s.lift / 0.62);
    return;
  }
  const m = s.move; if (!m) return;
  m.t += dt; const t = m.t;
  // 상자는 왼쪽으로 물러나고, 제품은 공중에서 코스터 위로
  const kb = ease(Math.min(1, t / 0.8));
  g.root.position.lerpVectors(m.boxFrom, V(-0.82, 0, 0.12), kb); g.root.scale.setScalar(1 - kb * 0.38); g.root.rotation.y = kb * 0.45;
  const hover = V(0, 0.68, 0.2);
  if (t < 0.55) jar.position.lerpVectors(m.from, hover, ease(t / 0.55));
  else if (t < 1.15) { const k = (t - 0.55) / 0.6; jar.position.lerpVectors(hover, JAR_HOME, k * k); }
  else if (!m.landed) { m.landed = true; jar.position.copy(JAR_HOME); audio.sfx.place(); m.bounce = 0; }
  jar.rotation.y = Math.sin(Math.min(1, t / 1.15) * Math.PI) * 0.6; jar.rotation.z = 0;
  if (m.landed) {
    m.bounce += dt; const sq = Math.exp(-m.bounce * 7) * Math.sin(m.bounce * 26) * 0.08;
    jar.scale.set(1 + sq, 1 - sq, 1 + sq);
    if (m.bounce > 0.6 && !m.next) { m.next = true; jar.scale.setScalar(1); s.move = null; go('twist'); setMeter('뚜껑 열기', 0); }
  }
  setMeter('꺼내기', 1);
}

// ---------- 4) 용기 뚜껑 돌리기 ----------
const TWIST_MAX = Math.PI * 2 * 1.25;
function jarScreen() { return toScreen(o.jar.root.position.clone().add(V(0, 0.2, 0))); }
function twistBy(d) {
  const before = s.twist;
  s.twist = unscrew(s.twist, d, TWIST_MAX);
  const step = Math.PI / 4;
  if (Math.floor(s.twist / step) > Math.floor(before / step)) { audio.sfx.thread(); vibrate(5); }
  audio.sfx.loop('glide', Math.min(0.08, Math.abs(s.twist - before) * 0.8), 0.6);
  if (s.twist >= TWIST_MAX - 1e-3 && !s.lidMove) popJarLid();
}
function popJarLid() {
  audio.sfx.sealPop(); vibrate(25);
  const lid = o.jar.lid; scene.attach(lid);
  s.lidMove = { t: 0, from: lid.position.clone(), rot: lid.rotation.y };
  const surf = o.jar.root.position.clone().add(V(0, 0.16, 0));
  glowAt(surf, product.formula.shine, 2.4);
  fx.burst(product.particles.slice(0, 2), surf, 18);
}
function updateTwist(dt) {
  const lid = o.jar.lid;
  if (!s.lidMove) {
    s.twistVis += (s.twist - s.twistVis) * Math.min(1, dt * 18);
    lid.rotation.y = s.twistVis; lid.position.y = 0.166 + (s.twistVis / TWIST_MAX) * 0.035;
    setMeter('뚜껑 열기', s.twist / TWIST_MAX);
    const c = jarScreen(), r = worldPx(o.jar.root.position, 0.3);
    ui.ring.style.transform = `translate(${c.x - r}px, ${c.y - r}px)`; ui.ring.style.width = ui.ring.style.height = `${r * 2}px`;
    ui.ringArc.style.strokeDashoffset = String(100 - (s.twist / TWIST_MAX) * 100);
    ui.ring.classList.add('on');
    return;
  }
  ui.ring.classList.remove('on');
  const m = s.lidMove; m.t += dt;
  const up = m.from.clone().add(V(0, 0.3, 0)), rest = V(0.5, 0.0, 0.42);
  if (m.t < 0.35) lid.position.lerpVectors(m.from, up, ease(m.t / 0.35));
  else if (m.t < 1.0) { const k = ease((m.t - 0.35) / 0.65); lid.position.lerpVectors(up, rest, k); lid.position.y += Math.sin(k * Math.PI) * 0.15; }
  else if (!m.landed) { m.landed = true; lid.position.copy(rest); audio.sfx.place(); }
  lid.rotation.y = m.rot + Math.min(1, m.t) * 1.2;
  setMeter('뚜껑 열기', 1);
  if (m.t > 1.35 && !m.next) { m.next = true; startScoop(); }
}

// ---------- 5) 덜어내기 ----------
const DIG_NEED = 0.16;
function startScoop() {
  go('scoop'); setMeter('덜어내기', 0);
  const sp = o.spatula; sp.root.visible = true; sp.blob.scale.setScalar(0.001);
  s.tip.set(0.2, 0.46, 0.3); s.tipGoal.copy(s.tip); sp.root.position.copy(s.tip);
  audio.sfx.lift();
}
const scoopPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -(JAR_HOME.z + 0.04));
function moveTip(x, y) { const p = planeHit(x, y, scoopPlane, new THREE.Vector3()); if (p) s.tipGoal.copy(p); }
function updateScoop(dt) {
  const sp = o.spatula, jar = o.jar, jp = jar.root.position;
  const goal = s.tipGoal.clone(); goal.y = Math.min(goal.y, 0.75);
  const lx = goal.x - jp.x, lz = goal.z - jp.z, r = Math.hypot(lx, lz);
  const surf = jp.y + jar.heightAt(lx, lz), rimY = jp.y + 0.18;
  let minY = 0.03;
  if (r < jar.radius * 0.9) minY = surf - 0.034; else if (r < 0.225) minY = rimY + 0.006;
  if (s.scooped) minY = Math.max(minY, rimY + 0.03);
  goal.y = Math.max(goal.y, minY);
  const prev = s.tip.clone();
  s.tip.lerp(goal, Math.min(1, dt * 22));
  const moved = s.tip.distanceTo(prev);
  const cx = s.tip.x - jp.x, cz = s.tip.z - jp.z, inside = Math.hypot(cx, cz) < jar.radius * 0.9;
  const depth = inside ? jp.y + jar.heightAt(cx, cz) - s.tip.y : -1;
  if (!s.scooped) {
    if (depth > 0.003) {
      s.stretch = null;
      s.dig += moved * (0.6 + depth / 0.02) + dt * depth * 0.6;
      if (s.tip.distanceTo(s.lastDent) > 0.006) { jar.dent(cx, cz, 0.024, Math.min(0.02, depth * 0.55 + 0.003)); s.lastDent.copy(s.tip); }
      const now = performance.now(); if (now - s.squishAt > 140) { s.squishAt = now; audio.sfx.squish(Math.min(1, depth / 0.03 + moved * 20)); }
      audio.sfx.loop('glide', Math.min(0.09, moved * 6), 0.5);
      guideOverride = s.dig >= DIG_NEED ? '좋아요! 이제 위로 쭉 떠 올려요' : null;
    } else if (depth <= 0 && inside && s.dig >= DIG_NEED * 0.6 && !s.stretch && drag) {
      s.stretch = { anchor: V(s.tip.x, jp.y + jar.heightAt(cx, cz), s.tip.z), lx: cx, lz: cz, t: 0 };
    } else audio.sfx.loop('glide', 0);
    if (!inside && s.dig > 0 && s.dig < DIG_NEED * 0.6 && !drag) guideOverride = '조금 더 깊이 꾹 눌러 떠 주세요';
    s.blob = Math.min(1, s.dig / DIG_NEED);
  }
  // 늘어나는 제형 실
  const st = o.string;
  if (s.stretch) {
    const a = s.stretch.anchor, b = blobWorld(), L = a.distanceTo(b);
    s.stretch.t += dt;
    st.visible = true; st.position.copy(a);
    st.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
    const thin = Math.max(0.35, 1 - L / 0.2); st.scale.set(thin, L, thin);
    if (Math.floor(L * 60) !== s.stretch.q) { s.stretch.q = Math.floor(L * 60); audio.sfx.stretch(Math.min(1, L / 0.15)); }
    if (L > 0.15) snapString();
  } else st.visible = false;
  // 스패출러 자세: 손잡이는 오른쪽 위 카메라 쪽
  sp.root.position.copy(s.tip);
  aimSpatula(sp, V(0.5, 0.82, 0.42), V(0, 1, 0));
  sp.root.rotateX(Math.sin(clock.elapsedTime * 2) * 0.03);
  updateBlob(dt);
  setMeter('덜어내기', s.scooped ? 1 : s.blob * 0.85 + (s.stretch ? 0.1 : 0));
  setGuide();
}
function blobWorld() { return o.spatula.blob.getWorldPosition(new THREE.Vector3()); }
function snapString() {
  if (!s.stretch) return;
  const a = s.stretch; s.stretch = null; o.string.visible = false;
  o.jar.dent(a.lx, a.lz, 0.02, -0.01); // 끊어진 자리에 살짝 솟은 뿔
  audio.sfx.snap(); vibrate(12); s.blobVel = 4; s.scooped = true; s.blob = 1; guideOverride = null;
  fx.sparkleAround(blobWorld(), 0.05, ['#ffffff', product.formula.shine]);
  setTimeout(() => startApply(), 900);
}
function updateBlob(dt) {
  const target = s.blob;
  s.blobVel += ((target - s.blobVis) * 120 - s.blobVel * 9) * dt; s.blobVis += s.blobVel * dt;
  const k = Math.max(0.001, s.blobVis), wob = Math.sin(clock.elapsedTime * 9) * 0.04 * k;
  o.spatula.blob.scale.set(k * (1.25 + wob), k * (0.7 - wob), k * 1.05);
}

// ---------- 6) 바르기 ----------
const lipsPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -(LIPS_HOME.z + 0.14));
function startApply() {
  go('apply'); setMeter('바르기', 0);
  o.lips.root.visible = true; o.lips.face.setMood('idle'); s.lipsIn = 0; audio.sfx.reveal([523.25, 659.25, 783.99]);
  s.tip.copy(LIPS_HOME).add(V(0.5, -0.05, 0.25)); s.tipGoal.copy(s.tip);
  s.jarSlide = 0;
}
function paintAlong(x0, y0, x1, y1) {
  let added = 0, any = false;
  for (const [x, y] of samples(x0, y0, x1, y1, 6)) {
    const h = hit(x, y, o.lips.mesh);
    if (!h || !h.uv) { const p = planeHit(x, y, lipsPlane); if (p) s.tipGoal.copy(p); continue; }
    any = true;
    const n = h.face.normal.clone().transformDirection(o.lips.mesh.matrixWorld);
    s.tipGoal.copy(h.point).addScaledVector(n, 0.012); s.tipN = n;
    if (n.z > 0.05) { o.lips.paint(h.uv, 1); added += markEllipse(s.applyGrid, h.uv.x, h.uv.y, 0.05, 0.05); }
  }
  const speed = Math.hypot(x1 - x0, y1 - y0);
  audio.sfx.loop('glide', any ? Math.min(0.12, 0.02 + speed / 400) : 0, 1);
  if (added) {
    const c = coverage(s.applyGrid); setMeter('바르기', c / 0.75);
    s.blob = Math.max(0.35, 1 - c * 0.8);
    if (Math.random() < 0.25) fx.sparkleAround(s.tipGoal, 0.04, ['#ffffff', product.formula.shine]);
    if (c >= 0.75 && !s.applied) {
      s.applied = true; audio.sfx.applyDone(); vibrate(20);
      ui.next.disabled = false; ui.next.textContent = '🌙 잠자기'; ui.next.classList.add('pulse');
      setGuide('촉촉하게 발렸어요! 잠자기를 눌러 주세요');
      for (let i = 0; i < 18; i++) fx.sparkleAround(LIPS_HOME, 0.3, ['#ffffff', product.formula.shine, product.theme.accent]);
    }
  }
}
function updateLipsIntro(dt) {
  if (s.lipsIn >= 1) return;
  s.lipsIn = Math.min(1, s.lipsIn + dt / 0.7); const k = s.lipsIn;
  const el = 1 + Math.sin(k * Math.PI * 2.5) * Math.exp(-k * 4) * 0.35;
  o.lips.root.scale.setScalar(Math.max(0.001, k * el));
  o.lips.root.position.y = LIPS_HOME.y - (1 - ease(k)) * 0.3;
}
function updateApply(dt) {
  updateLipsIntro(dt);
  // 용기는 오른쪽으로 비켜 줌
  s.jarSlide = Math.min(1, (s.jarSlide || 0) + dt * 1.6);
  o.jar.root.position.lerpVectors(JAR_HOME, V(0.62, 0.025, 0.28), ease(s.jarSlide));
  o.jar.lid.position.lerpVectors(V(0.5, 0, 0.42), V(0.95, 0, 0.3), ease(s.jarSlide));
  const sp = o.spatula;
  s.tip.lerp(s.tipGoal, Math.min(1, dt * 20));
  sp.root.position.copy(s.tip);
  const n = s.tipN || V(0, 0, 1);
  aimSpatula(sp, V(0.62, -0.22, 0.75).addScaledVector(n, 0.25), n.clone().negate());
  updateBlob(dt);
}

// ---------- 7) 취침(시간 빨리 감기) ----------
ui.next.addEventListener('click', () => { audio.unlock(); if (phase === 'apply' && s.applied) startSleep(); });
function startSleep() {
  ui.next.classList.remove('pulse');
  go('sleep'); s.sleepT = 0; s.tickHour = Math.floor(clockHours);
  audio.sfx.loop('glide', 0); audio.sfx.tap();
  s.spFly = { t: 0, from: o.spatula.root.position.clone() };
}
const smooth = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
function updateSleep(dt) {
  s.sleepT += dt; const t = s.sleepT;
  if (s.spFly) { s.spFly.t += dt; const k = ease(Math.min(1, s.spFly.t / 0.6)); o.spatula.root.position.lerpVectors(s.spFly.from, V(0.45, 0.02, 0.5), k); aimSpatula(o.spatula, V(1, 0.02, -0.15), V(0, 1, 0)); o.spatula.blob.scale.multiplyScalar(1 - dt * 3); }
  const nightK = smooth(0, 0.9, t) * (1 - smooth(2.3, 3.5, t)), mornK = smooth(3.0, 4.3, t);
  if (mornK > 0) setLightGoal('night', 'morning', mornK); else setLightGoal('evening', 'night', smooth(0, 0.9, t));
  // 하늘: 노을 → 밤 → 새벽 → 아침
  if (t < 0.9) sky.t = 0.22 * (1 - smooth(0, 0.9, t)); else if (t < 2.2) sky.t = 0; else if (t < 3.3) sky.t = 0.5 * smooth(2.2, 3.3, t); else sky.t = 0.5 + 0.5 * smooth(3.3, 4.4, t);
  sky.stars = Math.max(0.25 * (1 - smooth(0, 0.6, t)), nightK);
  sky.moon = 0.55 + 0.45 * smooth(0.1, 0.8, t) - smooth(2.4, 3.3, t);
  sky.moonY = 0.2 - smooth(2.2, 3.4, t) * 0.5;
  sky.sun = smooth(3.2, 4.2, t); sky.sunY = -0.5 + smooth(3.2, 4.5, t) * 0.62;
  applySky();
  // 시계: 밤 10:30 → 아침 7:00
  clockHours = 22.5 + 8.5 * smooth(0.9, 3.6, t); applyClock();
  if (Math.floor(clockHours) > s.tickHour) { s.tickHour = Math.floor(clockHours); audio.sfx.tick(1 + (s.tickHour % 3) * 0.1); }
  if (t > 0.3 && !s.nightSfx) { s.nightSfx = true; audio.sfx.night(); }
  if (t > 0.6 && t < 3.9 && o.lips.face.mood !== 'sleep') o.lips.face.setMood('sleep');
  if (t >= 3.9 && o.lips.face.mood === 'sleep') o.lips.face.setMood('idle');
  if (t > 3.5 && !s.mornSfx) { s.mornSfx = true; audio.sfx.morning(); }
  if (t > 1.6 && !s.overnight) { s.overnight = true; o.lips.overnight(); s.wipeGrid = gridFromMarks(s.applyGrid); }
  // 별·Zzz
  if (t > 0.5 && t < 3.4) {
    s.zAt = (s.zAt || 0) + dt;
    if (s.zAt > 0.22) {
      s.zAt = 0;
      fx.spawn('zzz', LIPS_HOME.clone().add(V(0.42 + Math.random() * 0.15, 0.55, 0.1)), { dir: V(0.3, 1, 0.1).normalize(), speed: 0.25, drag: 0.4, life: 2, scale: 0.7 + Math.random() * 0.5 });
      const w = room.window.position;
      fx.spawn('star', w.clone().add(V((Math.random() - 0.5) * 1.1, (Math.random() - 0.5) * 0.9, 0.4)), { speed: 0.05, gravity: 0, drag: 0.5, life: 1.6, scale: 0.6, colors: ['#fff3bf', '#ffe98f'] });
      fx.sparkleAround(LIPS_HOME.clone().add(V(0, 0.45, 0)), 0.6, ['#ffffff', '#e7ddff']);
    }
  }
  if (t > 4.7) {
    clockHours = 7; applyClock(); setLightGoal('morning');
    startWipe();
  }
}

// ---------- 8) 아침 닦기 ----------
function startWipe() {
  go('wipe'); setMeter('닦아내기', 0);
  o.tissue.visible = true; s.tissueAt = LIPS_HOME.clone().add(V(0.42, -0.05, 0.2)); s.tissueGoal = s.tissueAt.clone(); s.tissueN = V(0, 0, 1);
  if (!s.wipeGrid) { o.lips.overnight(); s.wipeGrid = gridFromMarks(s.applyGrid); }
  audio.sfx.lift();
}
function wipeAlong(x0, y0, x1, y1) {
  let added = 0, any = false;
  for (const [x, y] of samples(x0, y0, x1, y1, 6)) {
    const h = hit(x, y, o.lips.mesh);
    if (!h || !h.uv) { const p = planeHit(x, y, lipsPlane); if (p) s.tissueGoal.copy(p); continue; }
    any = true;
    const n = h.face.normal.clone().transformDirection(o.lips.mesh.matrixWorld);
    s.tissueGoal.copy(h.point).addScaledVector(n, 0.02); s.tissueN = n;
    o.lips.wipe(h.uv); added += markEllipse(s.wipeGrid, h.uv.x, h.uv.y, 0.055, 0.055);
  }
  audio.sfx.loop('wipe', any ? Math.min(0.08, 0.015 + Math.hypot(x1 - x0, y1 - y0) / 700) : 0, 1);
  if (added) {
    const c = coverage(s.wipeGrid); setMeter('닦아내기', c / 0.8);
    if (c >= 0.8 && !s.cleaned) {
      s.cleaned = true; audio.sfx.loop('wipe', 0); audio.sfx.clean(); vibrate(20); o.lips.face.setMood('happy');
      setGuide('말랑하고 반짝이는 입술 완성!');
      for (let i = 0; i < 30; i++) fx.sparkleAround(LIPS_HOME, 0.32, ['#ffffff', '#fff3c4', product.formula.shine]);
      s.tissueFly = 0;
      setTimeout(() => startEffect(), 1500);
    }
  }
}
function updateWipe(dt) {
  if (!o.tissue.visible) return;
  if (s.tissueFly != null) { s.tissueFly += dt; s.tissueGoal.add(V(dt * 1.2, dt * 1.6, 0)); o.tissue.scale.setScalar(Math.max(0.001, 1 - s.tissueFly * 1.5)); }
  s.tissueAt.lerp(s.tissueGoal, Math.min(1, dt * 18));
  o.tissue.position.copy(s.tissueAt);
  const look = s.tissueAt.clone().add(s.tissueN.clone().lerp(V(0, 0.2, 1), 0.5));
  o.tissue.lookAt(look); o.tissue.rotateZ(Math.sin(clock.elapsedTime * 3) * 0.12);
}

// ---------- 9) 특수 효과 ----------
function startEffect() {
  go('effect'); o.tissue.visible = false;
  o.lips.root.visible = true;
  const sh = o.show; sh.visible = true; sh.scale.setScalar(0.001); sh.position.copy(RUG).add(V(0, 0.5, -0.1));
  s.effectT = 0; s.footT = 0; s.footI = 0;
  const e = product.effect;
  $('#fx-name').textContent = e.name; $('#fx-desc').textContent = e.description; $('#fx-product').textContent = product.name;
  $('#fx-dot').style.background = e.color;
  ui.sheet.hidden = false; requestAnimationFrame(() => { ui.sheet.classList.add('open'); applyView(); });
  $('#btn-complete').disabled = false; $('#btn-complete').textContent = '체험 완료';
  audio.sfx.reveal(product.chord); fx.burst(e.particles, RUG.clone().add(V(0, 0.5, 0)), 40);
}
const FOOT_N = 8;
function footPath(i) {
  const t = i / (FOOT_N - 1), x = -0.85 + 1.7 * t, z = RUG.z + 0.1 + Math.sin(t * Math.PI) * 0.32;
  const dx = 1.7, dz = Math.cos(t * Math.PI) * Math.PI * 0.32, L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L, side = i % 2 ? 1 : -1;
  return { p: V(x + nx * 0.09 * side, RUG.y + 0.02, z + nz * 0.09 * side), yaw: Math.atan2(-dx, -dz) + side * 0.12 };
}
function updateEffect(dt) {
  s.effectT += dt; s.footT += dt;
  const sh = o.show, k = Math.min(1, s.effectT / 0.8);
  sh.scale.setScalar(Math.max(0.001, 1.25 * ease(k) * (1 + Math.sin(k * Math.PI * 3) * Math.exp(-k * 4) * 0.25)));
  sh.position.y = RUG.y + 0.55 + Math.sin(s.effectT * 1.6) * 0.04; sh.rotation.y += dt * 0.7;
  if (Math.random() < dt * 8) fx.ambient(product.effect.particles, sh.position, 0.3);
  // 발자국: 하나씩 톡톡, 잠시 뒤 사라짐, 반복
  const e = product.effect;
  if (s.footI < FOOT_N && s.footT > 0.6 + s.footI * 0.42) {
    const { p, yaw } = footPath(s.footI), f = makeFootprint(e.footprint, e.color);
    f.position.copy(p); f.rotation.y = yaw; f.scale.setScalar(0.001); f.userData.t = 0; scene.add(f); o.feet.push(f); o.all.push(f);
    audio.sfx.footPop(s.footI); vibrate(6);
    for (let i = 0; i < 7; i++) fx.spawn(e.particles[i % e.particles.length], p.clone().add(V(0, 0.05, 0)), { dir: V((Math.random() - 0.5) * 0.6, 1, (Math.random() - 0.5) * 0.6).normalize(), speed: 0.5 + Math.random() * 0.6, life: 1 + Math.random() * 0.6, gravity: 0.4, scale: 0.55 + Math.random() * 0.4 });
    s.footI++;
  }
  for (let i = o.feet.length - 1; i >= 0; i--) {
    const f = o.feet[i]; f.userData.t += dt; const t = f.userData.t;
    let sc = t < 0.35 ? (t / 0.35) * (1 + Math.sin((t / 0.35) * Math.PI) * 0.35) : 1;
    if (t > 2.4) sc = Math.max(0, 1 - (t - 2.4) / 0.5);
    f.scale.setScalar(Math.max(0.001, sc * 0.24)); f.position.y = RUG.y + 0.02 + (t < 0.35 ? Math.sin((t / 0.35) * Math.PI) * 0.06 : 0);
    if (t > 2.9) { scene.remove(f); o.feet.splice(i, 1); }
  }
  if (s.footI >= FOOT_N && o.feet.length === 0) { s.footI = 0; s.footT = 0; }
}
$('#btn-complete').addEventListener('click', () => {
  audio.unlock(); audio.sfx.applyDone();
  const payload = effectPayload(product);
  try {
    localStorage.setItem('capsule-draw:effect', JSON.stringify(payload));
    const all = JSON.parse(localStorage.getItem('capsule-draw:effects') || '{}'); all[product.id] = payload; localStorage.setItem('capsule-draw:effects', JSON.stringify(all));
  } catch { /* noop */ }
  window.dispatchEvent(new CustomEvent('lipmask:complete', { detail: payload }));
  tellShell({ type: 'lipmask:complete', payload });
  window.__lipmaskLastEffect = payload;
  phase = 'done'; setGuide();
  $('#btn-complete').disabled = true; $('#btn-complete').textContent = '✓ 체험 완료 · 효과 저장됨';
  toast(`${product.effect.name} 효과를 받았어요 ✨`);
  fx.burst(['sparkle', ...product.effect.particles], o.show.position, 50);
});
$('#btn-restart').addEventListener('click', () => { audio.unlock(); audio.sfx.tap(); restartAll(); });
$('#btn-reset').addEventListener('click', () => { audio.unlock(); audio.sfx.tap(); restartAll(); });
function restartAll() {
  if (EMBED) { tellShell({ type: 'flow:restart' }); return; }
  restartExperience();
  toast('처음부터 다시 시작해요');
}

// ---------- 공통 버튼 ----------
ui.sound.addEventListener('click', () => { audio.unlock(); audio.setMuted(!audio.muted); syncSoundBtn(); });
function syncSoundBtn() { ui.sound.classList.toggle('off', audio.muted); ui.sound.setAttribute('aria-label', audio.muted ? '소리 켜기' : '소리 끄기'); }
syncSoundBtn();
ui.chip.addEventListener('click', () => {
  audio.unlock();
  if (EMBED) { toast(`뽑기에서 얻은 ${product.short}로 체험 중이에요`); return; }
  const i = PRODUCTS.indexOf(product); product = PRODUCTS[(i + 1) % PRODUCTS.length];
  const url = new URL(location.href); url.searchParams.set('product', product.id); history.replaceState(null, '', url);
  audio.sfx.tap(); restartExperience(); toast(`${product.short} 제품으로 체험해요`);
});

function restartExperience() {
  fx.clear(); audio.sfx.loop('glide', 0); audio.sfx.loop('wipe', 0); audio.sfx.loop('rustle', 0);
  ui.sheet.classList.remove('open'); ui.sheet.hidden = true; ui.next.classList.remove('pulse');
  if (o) for (const f of o.feet) scene.remove(f);
  if (s) { for (const d of s.debris) scene.remove(d.group); if (s.strip) s.strip.group.parent?.remove(s.strip.group); }
  if (o) scene.remove(o.gift.coil);
  buildProductObjects(); s = freshProgress();
  clockHours = 22.5; applyClock();
  Object.assign(sky, { t: 0.22, stars: 0.25, moon: 0.55, moonY: 0.2, sun: 0, sunY: -0.5 }); applySky();
  setLightGoal('evening');
  go('ribbon'); setMeter('리본 풀기', 0);
}

// ---------- 화면 위 손가락 안내 ----------
function updateHint() {
  let at = null, text = '';
  const idle = !drag;
  if (phase === 'ribbon' && idle && s.pull < 0.1) { at = toScreen(o.gift.root.position.clone().add(V(0.15, 0.42, 0.37))); text = '리본 끝을 잡아당기기'; }
  else if (phase === 'unwrap' && idle && coverage(s.wrapGrid) < 0.05) { at = toScreen(o.gift.root.position.clone().add(V(0.05, 0.5, 0.36))); text = '손가락으로 쭉 찢기'; }
  else if (phase === 'lid' && idle && s.lidAngle < 0.2) { at = toScreen(o.gift.root.position.clone().add(V(0, 0.5, 0.3))); text = '↑ 위로 쓸어 올리기'; }
  else if (phase === 'takeout' && idle && s.lift < 0.1) { at = toScreen(o.jar.root.getWorldPosition(new THREE.Vector3()).add(V(0, 0.35, 0))); text = '↑ 끌어올리기'; }
  else if (phase === 'twist' && idle && s.twist < 0.3 && !s.lidMove) { at = jarScreen(); at.y -= worldPx(o.jar.root.position, 0.36); text = '⟲ 반시계로 돌리기'; }
  else if (phase === 'scoop' && idle && s.dig < 0.02) { at = toScreen(o.jar.root.position.clone().add(V(0, 0.2, 0.04))); text = '스패출러를 제형 속으로 꾹'; }
  else if (phase === 'apply' && idle && coverage(s.applyGrid) < 0.05 && s.lipsIn >= 1) { at = toScreen(LIPS_HOME.clone().add(V(0, 0.16, 0.1))); text = '입술을 문질러 바르기'; }
  else if (phase === 'wipe' && idle && s.wipeGrid && coverage(s.wipeGrid) < 0.05) { at = toScreen(LIPS_HOME.clone().add(V(0, 0.16, 0.1))); text = '티슈로 살살 닦기'; }
  ui.hint.classList.toggle('on', !!at);
  if (at) { ui.hint.style.transform = `translate(${at.x}px, ${at.y}px)`; if (ui.hintText.textContent !== text) ui.hintText.textContent = text; }
}

// ---------- 루프 ----------
const clock = new THREE.Clock();
const ease = t => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
let frames = 0, blurAmt = 0;
const setLayer = (obj, l) => obj.traverse(x => x.layers.set(l));
function frame() {
  const dt = Math.min(0.05, clock.getDelta());
  if (s) {
    updateRibbon(dt); updatePaper(dt);
    // 상자 뚜껑 스프링
    s.lidVel += ((s.lidAngle - s.lidVis) * 90 - s.lidVel * (s.lidOpen ? 9 : 14)) * dt; s.lidVis += s.lidVel * dt;
    o.gift.lidPivot.rotation.x = -Math.max(0, s.lidVis);
    if (phase === 'lid') setMeter('뚜껑 열기', s.lidAngle / 0.95);
    if (phase === 'takeout') updateTakeout(dt);
    if (phase === 'twist') updateTwist(dt);
    if (phase === 'scoop') updateScoop(dt);
    if (phase === 'apply') updateApply(dt);
    if (phase === 'sleep') { updateApply(0); updateSleep(dt); }
    if (phase === 'wipe') updateWipe(dt);
    if (phase === 'effect' || phase === 'done') updateEffect(dt);
    // 화장대 위 과일 소품이 살짝 숨쉬듯
    o.gift.root.position.y = phase === 'ribbon' ? Math.max(0, Math.sin(clock.elapsedTime * 2.2) * 0.004) : o.gift.root.position.y;
  }
  updateLight(dt, phase === 'sleep' ? 6 : 2.2);
  glowLevel *= Math.exp(-dt * 2.2); glow.intensity = glowLevel;
  if (s) { o.lips.update(); if (o.lips.root.visible) o.lips.face.tick(dt); }
  // 입술 클로즈업 때는 배경을 살짝 흐리게(입술·도구는 레이어 1)
  const blurGoal = phase === 'apply' || phase === 'wipe' ? 0.75 : 0; blurAmt += (blurGoal - blurAmt) * Math.min(1, dt * 2.5);
  fx.update(dt);
  applyView();
  updateCamera(dt);
  if (s) updateHint();
  blur.render(scene, camera, blurAmt);
  if (++frames === 2) { document.body.dataset.ready = 'true'; $('#loading')?.classList.add('gone'); }
  requestAnimationFrame(frame);
}

// 테스트·디버그 창구
window.__lipmask = {
  get phase() { return phase; },
  product: () => product.id,
  state: () => ({
    phase, product: product.id, embed: EMBED,
    wrap: coverage(s.wrapGrid), lid: s.lidVis, lidOpen: s.lidOpen, lift: s.lift, out: s.out, twist: s.twist, dig: s.dig, blob: s.blob, scooped: s.scooped,
    apply: coverage(s.applyGrid), canSleep: s.applied, sleepT: s.sleepT, clock: clockHours, sky: sky.t, wipe: s.wipeGrid ? coverage(s.wipeGrid) : 0, cleaned: s.cleaned,
    feet: o.feet.length, strip: s.strip ? { n: s.strip.pts.length, range: s.strip.geo.drawRange.count, vis: s.strip.group.parent?.type, p0: s.strip.geo.attributes.position.array.slice(0, 6) } : null, debris: s.debris.length, particles: fx.count(), exposure: renderer.toneMappingExposure
  }),
  screen: () => {
    const lc = toScreen(LIPS_HOME), lr = toScreen(LIPS_HOME.clone().add(V(0.3, 0, 0.1))), lt = toScreen(LIPS_HOME.clone().add(V(0, 0.07, 0.1))), lb = toScreen(LIPS_HOME.clone().add(V(0, -0.11, 0.1)));
    return {
      box: toScreen(o.gift.root.position.clone().add(V(0, 0.35, 0.36))), boxTop: toScreen(o.gift.root.position.clone().add(V(0, 0.62, 0))),
      jar: jarScreen(), jarR: worldPx(o.jar.root.position, 0.3),
      scoopIn: toScreen(o.jar.root.position.clone().add(V(0.02, 0.12, 0.04))), scoopUp: toScreen(o.jar.root.position.clone().add(V(0.02, 0.45, 0.04))),
      lips: { x: lc.x, y: lc.y, hw: Math.abs(lr.x - lc.x), top: lt.y, bottom: lb.y }
    };
  }
};

buildProductObjects(); s = freshProgress();
applyClock(); applySky();
phase = 'ribbon';
resize(); updateCamera(0, true);
go('ribbon'); setMeter('리본 풀기', 0);
requestAnimationFrame(frame);
