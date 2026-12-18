// A 찜질중 plush holds the smoothie decorated in 스무디 꾸미기.
// The cup is rebuilt by 스무디 꾸미기's own Stage from the saved design (so it looks exactly the
// same), then its turntable is moved into the character's snack hand. The Stage's renderer is
// reused because its glass needs the environment map made on that renderer.
import * as THREE from '../../vendor/three.module.min.js';
import { createCharacterKit, loadPlushModel } from '../../character.js?v=rpg-60';
import { loadTowelProps } from '../../props.js?v=rpg-60';
import { loadOutfit, outfitColors } from '../../outfit.js?v=rpg-60';
import { Stage } from '../smoothie-decorate/stage.js?v=sm-1';
import { sanitize, createDesign, STORAGE_KEY } from '../smoothie-decorate/design.js?v=sm-1';

const DESIGN_KEY = 'jjimjiljung-smoothie-experience-design';
const $ = s => document.querySelector(s);
const canvas = $('#stage');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function readDesign() {
  for (const key of [DESIGN_KEY, STORAGE_KEY]) {
    try { const raw = localStorage.getItem(key); if (raw) return sanitize(raw); } catch { /* private mode */ }
  }
  return createDesign();
}
const design = readDesign();
$('#name').textContent = design.name || '나의 스무디';

// ---- the decorated cup ---------------------------------------------------------------------
const stage = new Stage(canvas);
stage.apply(design, { animate: false });
const renderer = stage.renderer;
renderer.setAnimationLoop(null);
const cup = stage.turntable;
stage.nozzle.visible = false; stage.ring.visible = false;
cup.traverse(o => { if (o.isMesh) o.castShadow = false; });
const cupTop = stage.topY();

// ---- scene -------------------------------------------------------------------------------------
const scene = new THREE.Scene();
scene.environment = stage.env; scene.environmentIntensity = .7;
scene.add(new THREE.HemisphereLight('#fff6fa', '#e8d6ef', 1.35));
const key = new THREE.DirectionalLight('#fff1e6', 2.0); key.position.set(2.4, 5, 4); scene.add(key);
const rim = new THREE.DirectionalLight('#d8cbff', 1.1); rim.position.set(-3, 3, -4); scene.add(rim);
const fill = new THREE.DirectionalLight('#ffd9e6', .6); fill.position.set(-3, 1.5, 3); scene.add(fill);

const shadowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 2, 64, 64, 64); r.addColorStop(0, 'rgba(170,100,140,.34)'); r.addColorStop(.6, 'rgba(170,100,140,.12)'); r.addColorStop(1, 'rgba(170,100,140,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const floorShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.2), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
floorShadow.rotation.x = -Math.PI / 2; floorShadow.position.y = .005; scene.add(floorShadow);

const camera = new THREE.PerspectiveCamera(28, 1, .05, 50);
const focus = new THREE.Vector3(0, .62, 0);

// Sparkles that drift around the pair.
const sparkles = [];
const sparkleMat = new THREE.MeshBasicMaterial({ color: '#ffe48a', transparent: true });
for (let i = 0; i < 10; i++) {
  const s = new THREE.Mesh(new THREE.OctahedronGeometry(.025), sparkleMat.clone());
  s.userData = { a: i / 10 * Math.PI * 2, r: .55 + (i % 3) * .1, y: .35 + (i % 4) * .22, ph: i * 1.7 };
  scene.add(s); sparkles.push(s);
}

// ---- the character ----------------------------------------------------------------------------
let character = null;
const ACTOR_SCALE = .62;
async function loadCharacter() {
  const [plush, towels] = await Promise.all([loadPlushModel(), loadTowelProps(['cap'])]);
  const kit = createCharacterKit(renderer, plush, towels);
  let outfit = null; try { outfit = loadOutfit(); } catch { /* defaults */ }
  const c = kit.createCharacter(outfit ? outfitColors(outfit) : undefined);
  c.setTowel(true);
  c.root.scale.setScalar(ACTOR_SCALE); scene.add(c.root);
  // Hold the snack cup pose forever (no sips) and swap the 식혜 cup for the decorated smoothie.
  c.startSnack('drink', { style: 'oneshot' });
  c.snackRoot.children.forEach(child => { child.visible = false; });
  const size = .52 / Math.max(CUP_SIZE, cupTop * .78);
  holder.scale.setScalar(size); holder.rotation.y = -.35;
  holder.add(cup); c.snackRoot.add(holder);
  return c;
}
// The cup sits in the right palm: its back touches the hand, the hand at its upper middle.
const holder = new THREE.Group(), handAt = new THREE.Vector3();
let rightHand = null;
function seatCupInHand(c) {
  if (!rightHand || !isShown(rightHand)) { rightHand = null; c.root.traverse(o => { if (!rightHand && o.isBone && /RightHand$/.test(o.name) && isShown(o)) rightHand = o; }); }
  if (!rightHand) { holder.position.set(.02, -.22, .03); return; }
  c.root.updateMatrixWorld(true);
  rightHand.getWorldPosition(handAt); c.snackRoot.worldToLocal(handAt);
  holder.position.set(handAt.x + .01, handAt.y - .3, handAt.z + .2);
}
function isShown(o) { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; }
const CUP_SIZE = 1.55;

// ---- layout, input, loop ------------------------------------------------------------------------
let yaw = -.25, yawGoal = -.25, dragging = null, idle = 0;
function resize() {
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  renderer.setSize(w, h, false); camera.aspect = w / h;
  // Keep the whole plush and cup between the top bar and the bottom panel.
  const top = 92, bottom = ($('.panel')?.offsetHeight || 140) + 12, visible = Math.max(160, h - top - bottom);
  const halfH = .78, halfW = .6, tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = Math.max(halfH / (visible / h * tan), halfW / (camera.aspect * tan));
  camera.position.set(0, focus.y + dist * .16, dist); camera.lookAt(focus);
  const yc = top + visible / 2; camera.setViewOffset(w, h, 0, h / 2 - yc, w, h);
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
canvas.addEventListener('pointerdown', e => { dragging = { x: e.clientX, yaw: yawGoal }; canvas.setPointerCapture?.(e.pointerId); idle = 0; });
canvas.addEventListener('pointermove', e => { if (dragging) yawGoal = dragging.yaw + (e.clientX - dragging.x) * .012; });
const endDrag = () => { dragging = null; idle = 0; };
canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);

const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(.05, clock.getDelta()), t = clock.elapsedTime;
  idle += dt;
  if (!dragging && idle > 2.5 && !reducedMotion) yawGoal += Math.sin(t * .5) * dt * .25;
  yaw += (yawGoal - yaw) * Math.min(1, dt * 8);
  if (character) {
    character.root.rotation.y = yaw;
    character.animate('stand', false, dt, reducedMotion);
    seatCupInHand(character);
  }
  for (const s of sparkles) {
    const u = s.userData; u.a += dt * .4;
    s.position.set(Math.cos(u.a) * u.r, u.y + Math.sin(t * 1.3 + u.ph) * .05, Math.sin(u.a) * u.r * .6);
    s.material.opacity = Math.max(0, Math.sin(t * 2 + u.ph)); s.rotation.y += dt * 2;
  }
  renderer.render(scene, camera);
}

// ---- photo -------------------------------------------------------------------------------------
function toast(text) { const el = $('#toast'); el.textContent = text; el.classList.add('show'); clearTimeout(el._toastTimer); el._toastTimer = setTimeout(() => el.classList.remove('show'), 2200); }
function snapshot(width = 1080, height = 1350) {
  const prevPR = renderer.getPixelRatio(), size = renderer.getSize(new THREE.Vector2());
  renderer.setPixelRatio(1); renderer.setSize(width, height, false);
  const cam = camera.clone(); cam.aspect = width / height; cam.clearViewOffset();
  const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), dist = Math.max(.9 / tan, .62 / (cam.aspect * tan));
  cam.position.set(0, focus.y + dist * .16, dist); cam.lookAt(focus.x, focus.y + .04, focus.z); cam.updateProjectionMatrix();
  renderer.render(scene, cam);
  const out = document.createElement('canvas'); out.width = width; out.height = height; const g = out.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, height); bg.addColorStop(0, '#ffe9f0'); bg.addColorStop(1, '#ffd2e0'); g.fillStyle = bg; g.fillRect(0, 0, width, height);
  g.drawImage(renderer.domElement, 0, 0, width, height);
  renderer.setPixelRatio(prevPR); renderer.setSize(size.x, size.y, false); resize();
  g.textAlign = 'center'; g.fillStyle = '#6f4767'; g.font = '900 64px "Pretendard", "Apple SD Gothic Neo", sans-serif';
  g.fillText(design.name || '나의 스무디', width / 2, height - 110);
  g.fillStyle = '#f0709c'; g.font = '800 34px "Pretendard", "Apple SD Gothic Neo", sans-serif'; g.fillText('♨ 찜질중', width / 2, height - 56);
  return out;
}
$('#save').addEventListener('click', async () => {
  const btn = $('#save'); btn.disabled = true;
  try {
    const shot = snapshot();
    const blob = await new Promise(r => shot.toBlob(r, 'image/png'));
    const file = new File([blob], `smoothie-friend-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}.png`, { type: 'image/png' });
    window.__lastShot = { width: shot.width, height: shot.height, size: blob.size };
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: design.name || '나의 스무디' }); toast('저장·공유 창을 열었어요'); return; } catch (err) { if (err.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('사진을 저장했어요 💗');
  } finally { btn.disabled = false; }
});
$('#back').addEventListener('click', () => { if (history.length > 1) history.back(); else location.assign(new URL('../smoothie-decorate/' + location.search, location.href).href); });

// ---- start ---------------------------------------------------------------------------------------
resize();
renderer.setAnimationLoop(frame);
try { character = await loadCharacter(); } catch (e) { console.error(e); toast('친구를 불러오지 못했어요. 새로고침해 주세요'); }
requestAnimationFrame(() => $('#loading').classList.add('hide'));
window.__hold = { get character() { return character; }, scene, camera, cup, design, turn(v) { yaw = yawGoal = v; idle = 0; } };
