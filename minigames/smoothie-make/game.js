// 02. Smoothie making mini game: put fruit in, blend, pour, admire.
// Standalone page; the finished drink is handed on as plain data (see emitResult).
import * as THREE from 'three';
import * as R from './recipes.js';
import * as M from './models.js?v=sm-2';
import * as A from './audio.js';

const $ = s => document.querySelector(s);
const app = $('#app'), canvas = $('#view');
const params = new URLSearchParams(location.search);
// Smoothie experience (?flow=smoothie&recipe=…&have=N): only what this recipe needs is on the table,
// and its fruit is the basket harvested in the greenhouse (N pieces).
const FLOW_FRUIT = params.get('flow') === 'smoothie' && ['strawberry', 'banana', 'blueberry'].includes(params.get('recipe')) ? params.get('recipe') : null;
const HARVESTED = FLOW_FRUIT ? Math.max(0, Math.min(99, parseInt(params.get('have'), 10) || 0)) : 0;

// ------------------------------------------------------------------ renderer
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.02;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#F7EAF0');
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 120);

const hemi = new THREE.HemisphereLight('#FFF8F2', '#E6D6F0', 1.35); scene.add(hemi);
const key = new THREE.DirectionalLight('#FFF2E6', 2.1); key.position.set(-3.2, 8, 5.5); key.castShadow = true;
key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -6.5, right: 6.5, top: 6, bottom: -6, near: 1, far: 22 });
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.025; key.shadow.radius = 5; scene.add(key, key.target);
const fill = new THREE.DirectionalLight('#EBDDFB', 0.65); fill.position.set(6, 3, 4); scene.add(fill);
const rimPink = new THREE.PointLight('#FFC9DA', 0, 9, 1.6), rimLav = new THREE.PointLight('#D8C8FF', 0, 9, 1.6); scene.add(rimPink, rimLav);

scene.add(M.shop());
const studio = M.studio(); studio.root.position.set(40, 0, 0); scene.add(studio.root);
const sparkleTex = M.sparkleTexture();

// ------------------------------------------------------------------ layout
const CUP_POS = new THREE.Vector3(2.6, 0, 0.15);
const LID_HOME = new THREE.Vector3(1.4, 0.12, 1.15);
const TRAY = { x: -2.35, z: 0.3, w: 2.95, d: 4.15 };
const SOURCE_SCALE = 1.2;
const SLOT_ORDER = ['milk', 'ice', 'strawberry', 'banana', 'blueberry'];
const STUDIO_CUP = new THREE.Vector3(40, 0, 0);
const MAX_TILT = 2.05, POUR_RATE = 0.42;
const JAR_AREA = Math.PI * ((M.JAR.rBottom + M.JAR.rTop) / 2) ** 2;
const JAR_HOME = new THREE.Vector3(0, 0.98, 0);
const CUP_CAP = R.frustumVolume(M.CUP.height * R.CUP_FULL, M.CUP.rBottom, M.CUP.rTop, M.CUP.height);

const tray = new THREE.Mesh(M.roundedBox(TRAY.w, 0.1, TRAY.d, 0.05), M.clay(M.COLORS.butter)); tray.receiveShadow = true; tray.position.set(TRAY.x, 0.05, TRAY.z); scene.add(tray);
const trayRim = new THREE.Mesh(M.roundedBox(TRAY.w + 0.1, 0.06, TRAY.d + 0.1, 0.03), M.clay(M.COLORS.butterDeep)); trayRim.position.set(TRAY.x, 0.02, TRAY.z); scene.add(trayRim);

function slotPositions(ids) {
  const order = [...SLOT_ORDER.filter(id => ids.includes(id)), ...ids.filter(id => !SLOT_ORDER.includes(id))];
  const rows = Math.ceil(order.length / 2), out = {};
  order.forEach((id, i) => {
    const row = Math.floor(i / 2), lastSingle = i === order.length - 1 && order.length % 2 === 1;
    const x = lastSingle ? TRAY.x : TRAY.x + (i % 2 ? 0.7 : -0.7), z = TRAY.z + (row - (rows - 1) / 2) * 1.32;
    out[id] = new THREE.Vector3(x, 0.1, z);
  });
  return out;
}

// ------------------------------------------------------------------ state
let set = null; // play set objects (rebuilt on restart)
const S = { step: 'select', gen: 0 };
const v3 = () => new THREE.Vector3();
const tmp = v3(), tmp2 = v3();

function buildSet() {
  if (set) {
    for (const o of [set.blender.root, set.cup.root, set.lid, set.stream.mesh, ...Object.values(set.sources), set.particles]) o.parent?.remove(o);
    set.pivot?.parent?.remove(set.pivot);
  }
  const blender = M.blender(); scene.add(blender.root);
  const cup = M.cup(); cup.root.position.copy(CUP_POS); scene.add(cup.root);
  const lid = M.lid(); lid.position.copy(LID_HOME); lid.rotation.set(0, 0.4, 0); scene.add(lid);
  const stream = M.stream(); scene.add(stream.mesh);
  const particles = new THREE.Group(); scene.add(particles);
  const ids = FLOW_FRUIT ? Object.keys(R.RECIPES[FLOW_FRUIT].needs) : Object.keys(R.INGREDIENTS);
  const slots = slotPositions(ids), sources = {};
  for (const id of ids) { const ing = R.INGREDIENTS[id], s = id === FLOW_FRUIT ? M.harvestBasket(id, ing) : M.ingredientSource(id, ing); s.position.copy(slots[id]); s.rotation.y = 0.25; s.scale.setScalar(SOURCE_SCALE); scene.add(s); sources[id] = s; }
  set = { blender, cup, lid, stream, sources, particles, pivot: null };
  Object.assign(S, {
    recipeId: null, recipe: null, drops: {}, contents: {}, pieces: [], milkVol: 0, busy: 0, lidClosed: false,
    blend: { progress: 0, holding: false, speed: 0, spin: 0, judged: null, started: false, released: 0 },
    pour: { jarVol: 0, cupVol: 0, tilt: 0, tiltTarget: 0, docked: false, rate: 0, done: false, carrying: false, spawnAt: 0 },
    result: null, drag: null
  });
  liquidLook(set.blender.liquid, { color: R.INGREDIENTS.milk.color, flecks: [R.INGREDIENTS.milk.color, R.INGREDIENTS.milk.color, R.INGREDIENTS.milk.color], smooth: 1, foam: 0, opacity: 0.62 });
}

// ------------------------------------------------------------------ tweens
const tweens = [];
const ease = { inOut: k => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2), out: k => 1 - (1 - k) ** 3, back: k => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2, lin: k => k };
function tween(dur, fn, e = ease.inOut) { return new Promise(res => tweens.push({ t: 0, dur, fn, e, res })); }
function runTweens(dt) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i]; tw.t += dt; const k = Math.min(1, tw.t / tw.dur); tw.fn(tw.e(k), k);
    if (k >= 1) { tweens.splice(i, 1); tw.res(); }
  }
}
const wait = s => tween(s, () => {});

// ------------------------------------------------------------------ liquid helpers
function liquidLook(liq, { color, flecks, smooth, foam, opacity }) {
  const u = liq.material.uniforms;
  if (color) u.uColor.value.set(color);
  if (flecks) { u.uF1.value.set(flecks[0]); u.uF2.value.set(flecks[1]); u.uF3.value.set(flecks[2]); }
  if (smooth !== undefined) u.uSmooth.value = smooth;
  if (foam !== undefined) u.uFoam.value = foam;
  if (opacity !== undefined) { u.uOpacity.value = opacity; liq.material.depthWrite = opacity > 0.99; }
}
// Place the liquid surface for `volume` in its vessel (works while tilted).
function liquidLevel(liq, volume, vortex = 0) {
  const vs = liq.vessel, h = R.frustumHeight(volume, vs.rBottom, vs.rTop, vs.height), u = liq.material.uniforms;
  liq.mesh.visible = volume > 0.002;
  liq.mesh.parent.localToWorld(tmp.set(0, vs.bottom + h, 0));
  u.uSurfaceY.value = tmp.y; u.uAxis.value.copy(tmp); u.uRadius.value = vs.rBottom + (vs.rTop - vs.rBottom) * (h / vs.height);
  u.uVortex.value = vortex;
  return { h, surface: tmp.clone() };
}
function blendLook(progress) {
  const c = new THREE.Color(R.INGREDIENTS.milk.color).lerp(new THREE.Color(R.mixColor(S.contents)), THREE.MathUtils.smoothstep(progress, 0.02, 0.55));
  const tex = R.textureFor(progress), chunk = THREE.MathUtils.smoothstep(progress, 0, 0.08) * (1 - tex.smoothness);
  return { color: '#' + c.getHexString(), flecks: R.fleckColors(S.contents), smooth: 1 - chunk, foam: 0.12 + tex.foam * 0.75, opacity: THREE.MathUtils.lerp(0.62, 1, THREE.MathUtils.smoothstep(progress, 0.03, 0.35)) };
}
const pieceVolume = p => R.INGREDIENTS[p.id].volume * JAR_AREA;

// ------------------------------------------------------------------ camera framing
const FRAMES = {
  select: { c: [-0.4, 1.35, 0.1], w: 4.3, h: 2.1 },
  add: { c: [-1.45, 0.55, 0.75], w: 2.3, h: 1.75, el: 40, wide: { c: [-0.3, 1.2, 0.3], w: 4.3, el: 34 } },
  lid: { c: [0.45, 1.35, 0.45], w: 1.6, h: 1.95 },
  blend: { c: [0, 1.55, 0.2], w: 1.25, h: 1.9 },
  pour: { c: [1.35, 1.8, 0.1], w: 2.05, h: 2.15 },
  finish: { c: [40, 0.85, 0], w: 1.05, h: 1.3, el: 12, yaw: 0 }
};
const cam = { moving: true, c: new THREE.Vector3(-0.4, 1.35, 0.1), dist: 16, el: 32, yaw: -14, top: 0, bottom: 0, snap: true };
let insets = { top: 120, bottom: 160 };
function measureInsets() {
  const H = window.innerHeight, head = $('#hud').getBoundingClientRect();
  let dockTop = H;
  for (const el of document.querySelectorAll('[data-dock]')) {
    if (el.hidden || el.offsetParent === null) continue; const r = el.getBoundingClientRect();
    if (r.left > window.innerWidth * 0.5) continue; // side panel on wide screens
    dockTop = Math.min(dockTop, r.top);
  }
  insets = { top: Math.max(0, head.bottom + 6), bottom: Math.max(0, H - dockTop + 6) };
  app.style.setProperty('--hud-bottom', head.bottom + 'px');
}
function frameTarget() {
  const f = FRAMES[S.step === 'judged' ? 'blend' : S.step] || FRAMES.select, W = window.innerWidth, H = window.innerHeight, aspect = W / H;
  const wide = aspect > 1.15 && f.wide ? { ...f, ...f.wide } : f;
  const availH = Math.max(120, H - insets.top - insets.bottom), tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dist = Math.max(wide.h / tanV * (H / availH), wide.w / (tanV * aspect)) + 1.2;
  return { c: new THREE.Vector3(...wide.c), dist, el: wide.el ?? 32, yaw: wide.yaw ?? -14 };
}
function updateCamera(dt) {
  const t = frameTarget(), k = cam.snap ? 1 : 1 - Math.exp(-dt * 3.2);
  cam.moving = cam.c.distanceTo(t.c) > 0.01 || Math.abs(t.dist - cam.dist) > 0.02;
  cam.c.lerp(t.c, k); cam.dist += (t.dist - cam.dist) * k; cam.el += (t.el - cam.el) * k; cam.yaw += (t.yaw - cam.yaw) * k;
  cam.top += (insets.top - cam.top) * (cam.snap ? 1 : k); cam.bottom += (insets.bottom - cam.bottom) * (cam.snap ? 1 : k); cam.snap = false;
  const el = THREE.MathUtils.degToRad(cam.el), yaw = THREE.MathUtils.degToRad(cam.yaw);
  camera.position.set(cam.c.x + Math.sin(yaw) * Math.cos(el) * cam.dist, cam.c.y + Math.sin(el) * cam.dist, cam.c.z + Math.cos(yaw) * Math.cos(el) * cam.dist);
  camera.lookAt(cam.c);
  const W = window.innerWidth, H = window.innerHeight, dy = cam.top + (H - cam.top - cam.bottom) / 2 - H / 2;
  camera.setViewOffset(W, H, 0, -dy, W, H);
}
function resize() {
  const W = window.innerWidth, H = window.innerHeight;
  renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix(); measureInsets();
}
window.addEventListener('resize', () => { resize(); });

// ------------------------------------------------------------------ UI
const STEP_INDEX = { select: 1, add: 1, lid: 2, blend: 2, judged: 2, pour: 3, finish: 4 };
const COPY = {
  select: ['어떤 스무디를 만들까요?', '레시피를 고르면 필요한 재료를 알려 드려요'],
  add: ['재료를 블렌더에 넣어요', '재료를 꾹 잡고 블렌더 위로 끌어다 놓아요'],
  lid: ['뚜껑을 닫아요', '뚜껑을 블렌더 위로 끌어 올리거나 톡 눌러요'],
  blend: ['꾹 눌러 갈아요', '게이지가 반짝이는 구간에서 손을 떼면 Perfect!'],
  judged: ['곱게 갈렸어요', '이제 컵에 따를 차례예요'],
  pour: ['컵에 따라요', '블렌더 통을 컵 위로 옮기고 오른쪽으로 기울여요'],
  finish: ['완성!', '']
};
function setStep(step) {
  S.step = step; app.dataset.step = step;
  const [title, hint] = COPY[step]; $('#title').textContent = title; $('#hint').textContent = hint;
  document.querySelectorAll('#steps li').forEach((li, i) => { li.classList.toggle('on', i + 1 === STEP_INDEX[step]); li.classList.toggle('done', i + 1 < STEP_INDEX[step]); });
  $('#select-sheet').hidden = step !== 'select';
  $('#blend-ui').hidden = !(step === 'blend' || step === 'judged');
  $('#needs').hidden = step !== 'add';
  $('#next').hidden = true;
  $('#pour-ui').hidden = step !== 'pour';
  $('#result').hidden = step !== 'finish';
  renderNeeds();
  requestAnimationFrame(measureInsets);
}
let toastTimer = 0;
function toast(text, ms = 1800) { const t = $('#toast'); t.textContent = text; t.hidden = false; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms); }

function renderRecipes() {
  const box = $('#recipes'); box.innerHTML = '';
  for (const [id, r] of Object.entries(R.RECIPES)) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'recipe'; b.dataset.recipe = id;
    const col = R.mixColor(Object.fromEntries(Object.entries(r.needs).map(([k, n]) => [k, n * R.INGREDIENTS[k].perDrop])));
    b.style.setProperty('--tone', col);
    b.innerHTML = `<span class="swatch" aria-hidden="true"></span><strong></strong><small></small><span class="needs-line"></span>`;
    b.querySelector('strong').textContent = r.name; b.querySelector('small').textContent = r.tagline;
    b.querySelector('.needs-line').textContent = Object.entries(r.needs).map(([k, n]) => `${R.INGREDIENTS[k].name} ${n}${R.INGREDIENTS[k].unit}`).join(' · ');
    b.addEventListener('click', () => { A.unlockAudio(); A.tick(); chooseRecipe(id); });
    box.appendChild(b);
  }
}
function renderNeeds() {
  const ul = $('#needs'); ul.innerHTML = '';
  if (!S.recipe) return;
  const st = R.requirementStatus(S.recipe, S.drops);
  for (const it of st.items) {
    const ing = R.INGREDIENTS[it.id], li = document.createElement('li'); li.className = it.done ? 'done' : ''; li.style.setProperty('--tone', ing.color); li.dataset.need = it.id;
    li.innerHTML = `<i aria-hidden="true"></i><span></span><b></b>`; li.querySelector('span').textContent = ing.name; li.querySelector('b').textContent = it.done ? '✓' : `${it.have}/${it.need}`;
    ul.appendChild(li);
  }
  for (const [id, n] of Object.entries(S.drops)) if (n && !(id in S.recipe.needs)) { const li = document.createElement('li'); li.className = 'extra'; li.style.setProperty('--tone', R.INGREDIENTS[id].color); li.innerHTML = '<i></i><span></span><b></b>'; li.querySelector('span').textContent = R.INGREDIENTS[id].name; li.querySelector('b').textContent = '+' + n; ul.appendChild(li); }
  const ready = st.ready && S.step === 'add';
  if (S.step === 'add') { $('#next').hidden = !ready; if (ready) requestAnimationFrame(measureInsets); }
  for (const [id, src] of Object.entries(set.sources)) src.userData.wanted = id in S.recipe.needs && !(st.items.find(i => i.id === id)?.done);
}

// ------------------------------------------------------------------ flow
function chooseRecipe(id) {
  S.recipeId = id; S.recipe = R.RECIPES[id];
  const tone = R.mixColor(Object.fromEntries(Object.entries(S.recipe.needs).map(([k, n]) => [k, n * R.INGREDIENTS[k].perDrop])));
  app.style.setProperty('--tone', tone); $('#gauge').style.setProperty('--z0', S.recipe.perfect[0]); $('#gauge').style.setProperty('--z1', S.recipe.perfect[1]);
  setStep('add');
}
async function toLid() {
  if (S.busy) return toast('우유가 다 들어갈 때까지 잠깐만요');
  setStep('lid'); A.tick();
}
async function closeLid() {
  if (S.lidClosed) return; S.lidClosed = true; const gen = S.gen, lid = set.lid, jar = set.blender.jar;
  const from = lid.position.clone(), fromRot = lid.rotation.y, mouth = jar.localToWorld(v3().set(0, M.JAR.rimY + 0.02, 0)), above = mouth.clone().add(v3().set(0, 0.6, 0));
  await tween(0.32, k => { lid.position.lerpVectors(from, above, k); lid.position.y += Math.sin(k * Math.PI) * 0.3; lid.rotation.y = fromRot * (1 - k); }, ease.out);
  await tween(0.16, k => lid.position.lerpVectors(above, mouth, k), ease.inOut);
  if (gen !== S.gen) return;
  jar.attach(lid); lid.position.set(0, M.JAR.rimY - 0.02, 0); lid.rotation.set(0, 0, 0); A.thup(); vibrate(15);
  await tween(0.35, (k, raw) => { const s = 1 + Math.sin(raw * Math.PI * 3) * 0.12 * (1 - raw); lid.scale.set(1 + (1 - s) * 0.5, s, 1 + (1 - s) * 0.5); });
  lid.scale.set(1, 1, 1);
  if (gen === S.gen) setStep('blend');
}

// ------------------------------------------------------------------ ingredients
function sourceAnchor(id) { return set.sources[id].localToWorld(v3().set(0, 0.45, 0)); }
function startIngredientDrag(id, pointer) {
  const ing = R.INGREDIENTS[id];
  if (!R.canDrop(id, S.drops)) { toast(`${ing.name}은(는) 충분히 넣었어요`); return; }
  if (ing.kind === 'liquid' && S.busy) return;
  A.tick();
  const obj = M.pieceModel(ing); obj.position.copy(sourceAnchor(id)); obj.scale.setScalar(0.5); scene.add(obj);
  if (ing.kind === 'liquid') { const c = set.sources[id].getObjectByName('carton'); if (c) c.visible = false; obj.position.copy(set.sources[id].position); obj.scale.setScalar(1); }
  const src = set.sources[id]; tween(0.3, (k, raw) => { const s = 1 + Math.sin(raw * Math.PI) * 0.08; src.scale.set(s * SOURCE_SCALE, (2 - s) * SOURCE_SCALE, s * SOURCE_SCALE); }).then(() => src.scale.setScalar(SOURCE_SCALE));
  S.drag = { type: 'ingredient', id, obj, pointer, over: false, grow: 0, wob: 0 };
}
function jarMouth() { return set.blender.jar.localToWorld(v3().set(0, M.JAR.rimY, 0)); }
function overJar(p) {
  const m = jarMouth(); const dx = p.x - m.x, dz = p.z - m.z;
  return Math.hypot(dx, dz) < 1.05 && p.y > m.y - 1.45;
}
function updateIngredientDrag(dt) {
  const d = S.drag, hit = pointerOnPlane(d.pointer, 0.45);
  if (!hit) return;
  d.obj.position.lerp(hit, 1 - Math.exp(-dt * 18));
  d.grow = Math.min(1, d.grow + dt * 5); const s = 0.5 + 0.5 * ease.back(d.grow); d.obj.scale.setScalar(s);
  const over = overJar(d.obj.position); if (over !== d.over) { d.over = over; if (over) A.tick(); }
  d.wob += dt * (over ? 14 : 5); d.obj.rotation.z = Math.sin(d.wob) * (over ? 0.25 : 0.1); d.obj.rotation.y += dt * 0.6;
  set.blender.glow.material.opacity += ((over ? 0.85 : 0.25) - set.blender.glow.material.opacity) * Math.min(1, dt * 10);
}
async function releaseIngredient() {
  const d = S.drag; S.drag = null; const gen = S.gen; const ing = R.INGREDIENTS[d.id];
  if (!d.over || !R.canDrop(d.id, S.drops) || (ing.kind === 'liquid' && S.busy)) {
    // Not over the jar: hop back to the tray.
    const from = d.obj.position.clone(), to = sourceAnchor(d.id), s0 = d.obj.scale.x;
    if (ing.kind === 'liquid') to.copy(set.sources[d.id].position);
    await tween(0.35, k => { d.obj.position.lerpVectors(from, to, k); d.obj.position.y += Math.sin(k * Math.PI) * 0.5; if (ing.kind !== 'liquid') d.obj.scale.setScalar(s0 * (1 - k * 0.7)); }, ease.inOut);
    scene.remove(d.obj); const c = set.sources[d.id].getObjectByName('carton'); if (c) c.visible = true; return;
  }
  S.drops[d.id] = (S.drops[d.id] || 0) + 1; S.contents[d.id] = (S.contents[d.id] || 0) + ing.perDrop; renderNeeds(); vibrate(10);
  if (ing.kind === 'liquid') return pourMilk(d, gen);
  const objs = [d.obj];
  for (let i = 1; i < ing.perDrop; i++) { const o = M.pieceModel(ing); o.position.copy(d.obj.position).add(v3().set((i - 1) * 0.12 - 0.06, 0.05 * i, 0.05)); o.scale.copy(d.obj.scale); scene.add(o); objs.push(o); }
  objs.forEach((o, i) => dropIntoJar(o, d.id, i * 0.07, gen));
}
async function dropIntoJar(obj, id, delay, gen) {
  const jar = set.blender.jar, ing = R.INGREDIENTS[id];
  if (delay) await wait(delay);
  const from = obj.position.clone(), entry = jarMouth().add(v3().set((Math.random() - 0.5) * 0.25, 0.4, (Math.random() - 0.5) * 0.25)), s0 = obj.scale.x;
  await tween(0.22, k => { obj.position.lerpVectors(from, entry, k); obj.position.y += Math.sin(k * Math.PI) * 0.25; obj.scale.setScalar(THREE.MathUtils.lerp(s0, 1, k)); }, ease.out);
  if (gen !== S.gen) return;
  set.blender.pieces.attach(obj); obj.scale.setScalar(1);
  const r = ing.radius || 0.15, rest = restSpot(r);
  S.pieces.push({ id, obj, r, rest, vel: v3().set(0, -1.6, 0), spin: v3().set(Math.random() * 6 - 3, Math.random() * 4 - 2, Math.random() * 6 - 3), settled: false, squash: 0, squashV: 0, bounces: 0, dissolve: 0 });
}
function restSpot(r) {
  let best = null;
  for (let t = 0; t < 10; t++) {
    const a = Math.random() * Math.PI * 2, maxR = M.JAR.rBottom - r - 0.04, rr = Math.sqrt(Math.random()) * maxR;
    const x = Math.cos(a) * rr, z = Math.sin(a) * rr; let y = M.JAR.bottom + r * 0.85;
    for (const p of S.pieces) { const dist = Math.hypot(p.rest.x - x, p.rest.z - z), reach = (p.r + r) * 0.92; if (dist < reach) y = Math.max(y, p.rest.y + Math.sqrt(reach * reach - dist * dist) * 0.9); }
    if (!best || y < best.y) best = v3().set(x, y, z);
  }
  return best;
}
function updatePieces(dt) {
  for (const p of S.pieces) {
    if (!p.settled && !S.blend.started) {
      p.vel.y -= 9.8 * dt; p.obj.position.addScaledVector(p.vel, dt);
      const k = 1 - Math.exp(-dt * 7); p.obj.position.x += (p.rest.x - p.obj.position.x) * k; p.obj.position.z += (p.rest.z - p.obj.position.z) * k;
      p.obj.rotation.x += p.spin.x * dt; p.obj.rotation.z += p.spin.z * dt;
      if (p.obj.position.y <= p.rest.y) {
        p.obj.position.y = p.rest.y; const impact = Math.abs(p.vel.y);
        if (impact > 0.7 && p.bounces < 4) {
          p.vel.y = impact * 0.46; p.bounces++; p.squash = -Math.min(0.32, impact * 0.08); p.spin.multiplyScalar(0.5);
          const ing = R.INGREDIENTS[p.id]; const vol = Math.min(1, impact / 4);
          if (ing.sound === 'ice') A.clink(0.5 + vol); else A.pop(0.35 + vol * 0.7, 0.9 + Math.random() * 0.25 + (p.bounces - 1) * 0.12);
        } else { p.vel.set(0, 0, 0); p.settled = true; }
      }
    }
    // Squash-and-stretch spring.
    const a = -260 * p.squash - 14 * p.squashV; p.squashV += a * dt; p.squash += p.squashV * dt;
    if (!S.blend.started) p.obj.scale.set(1 - p.squash * 0.6, 1 + p.squash, 1 - p.squash * 0.6);
  }
}
async function pourMilk(d, gen) {
  S.busy++; const obj = d.obj, jar = set.blender.jar, mouth = jarMouth(), pose = mouth.clone().add(v3().set(0.98, 0.78, 0));
  const from = obj.position.clone(), r0 = obj.rotation.z, vol = R.INGREDIENTS[d.id].volume * JAR_AREA;
  await tween(0.32, k => { obj.position.lerpVectors(from, pose, k); obj.rotation.z = THREE.MathUtils.lerp(r0, 0.35, k); obj.scale.setScalar(THREE.MathUtils.lerp(obj.scale.x, 1, k)); }, ease.out);
  await tween(0.35, k => { obj.rotation.z = THREE.MathUtils.lerp(0.35, 1.95, k); }, ease.inOut);
  if (gen !== S.gen) return;
  const sound = A.createPour(true), start = S.milkVol;
  set.stream.material.uniforms.uColor.value.set(R.INGREDIENTS.milk.color); set.stream.material.uniforms.uSmooth.value = 1;
  await tween(1.35, (k, raw) => {
    S.milkVol = start + vol * k; const spout = obj.localToWorld(obj.userData.spout.clone());
    const surf = set.blender.liquid.mesh.visible ? set.blender.liquid.material.uniforms.uSurfaceY.value : jar.localToWorld(v3().set(0, M.JAR.bottom, 0)).y;
    streamBetween(spout, surf, 0.045 * Math.sin(Math.min(1, raw * 6) * Math.PI / 2) * (raw > 0.85 ? (1 - raw) / 0.15 : 1));
    sound.update(raw < 0.9 ? 0.8 : 0.2, k);
  }, ease.lin);
  sound.stop(); set.stream.mesh.visible = false;
  await tween(0.3, k => { obj.rotation.z = THREE.MathUtils.lerp(1.95, 0, k); }, ease.inOut);
  const home = set.sources[d.id].position.clone(), p0 = obj.position.clone();
  await tween(0.4, k => { obj.position.lerpVectors(p0, home, k); obj.position.y += Math.sin(k * Math.PI) * 0.4; }, ease.inOut);
  scene.remove(obj); const c = set.sources[d.id].getObjectByName('carton'); if (c) c.visible = true;
  S.busy--;
}
function streamBetween(top, surfaceY, radius) {
  const m = set.stream.mesh, len = Math.max(0.01, top.y - surfaceY);
  m.visible = radius > 0.004; m.position.copy(top); m.scale.set(radius, len, radius); m.rotation.set(0, 0, 0);
  set.stream.material.uniforms.uTime.value = clock.elapsedTime;
}

// ------------------------------------------------------------------ lid
function updateLidDrag(dt) {
  const d = S.drag, hit = pointerOnPlane(d.pointer, 0.2); if (!hit) return;
  set.lid.position.lerp(hit, 1 - Math.exp(-dt * 18)); set.lid.rotation.y *= 0.9;
  const near = set.lid.position.distanceTo(jarMouth()) < 1.15;
  set.blender.glow.material.opacity += ((near ? 0.85 : 0.2) - set.blender.glow.material.opacity) * Math.min(1, dt * 10);
}
async function releaseLid() {
  const d = S.drag; S.drag = null;
  const tap = d.moved < 10, near = set.lid.position.distanceTo(jarMouth()) < 1.15;
  if (tap || near) return closeLid();
  const from = set.lid.position.clone();
  await tween(0.35, k => { set.lid.position.lerpVectors(from, LID_HOME, k); set.lid.position.y += Math.sin(k * Math.PI) * 0.3; });
}

// ------------------------------------------------------------------ blending
let motor = null, vibrateAt = 0;
function vibrate(ms) { try { navigator.vibrate?.(ms); } catch { /* not supported */ } }
function holdStart() {
  if (S.step !== 'blend' || S.blend.holding) return;
  A.unlockAudio(); S.blend.holding = true; $('#hold').classList.add('down');
  if (!S.blend.started) {
    S.blend.started = true;
    for (const p of S.pieces) { const pos = p.obj.position; p.orbit = { a: Math.atan2(pos.z, pos.x), r: Math.hypot(pos.x, pos.z), y: pos.y, phase: Math.random() * 6.28, speed: 0.75 + Math.random() * 0.6, start: Math.random() * 0.16, base: p.obj.scale.x }; }
  }
  if (!motor) motor = A.createMotor();
}
function holdEnd() {
  if (!S.blend.holding) return; S.blend.holding = false; $('#hold').classList.remove('down');
  const j = R.judgeBlend(S.blend.progress, S.recipe);
  if (!j) { toast('조금만 더 갈아 볼까요? 다시 꾹!'); return; }
  finishBlend(j);
}
async function finishBlend(judgement) {
  const gen = S.gen; S.blend.judged = judgement; S.blend.holding = false; $('#hold').classList.remove('down'); setStep('judged');
  const jd = $('#judge'); jd.textContent = judgement === 'perfect' ? 'Perfect!' : 'Good!'; jd.dataset.kind = judgement; jd.hidden = false; jd.classList.remove('pop'); void jd.offsetWidth; jd.classList.add('pop');
  if (judgement === 'perfect') A.sparkle();
  A.jingle(judgement === 'perfect');
  $('#hint').textContent = R.textureFor(S.blend.progress).label + ' · 이제 컵에 따를 차례예요';
  await wait(1.6); if (gen !== S.gen) return;
  jd.hidden = true; startPour();
}
function updateBlend(dt, time) {
  const b = S.blend, bl = set.blender;
  const running = b.holding;
  b.speed += ((running ? 1 : 0) - b.speed) * Math.min(1, dt * (running ? 5 : 3));
  if (running) { b.progress = Math.min(1, b.progress + dt / R.BLEND_SECONDS); if (b.progress >= 1) { b.holding = false; finishBlend('good'); } }
  if (motor) { motor.update(b.speed, b.speed * Math.max(0, 1 - b.progress / 0.55) * (S.pieces.length ? 1 : 0)); if (b.speed < 0.02 && !running) { motor.stop(); motor = null; } }
  if (running && time > vibrateAt) { vibrate(12); vibrateAt = time + 0.16; }
  b.spin += dt * b.speed * 32; bl.blades.rotation.y = b.spin;
  // Cute wobble of the whole blender.
  const s = b.speed;
  bl.jar.position.set(Math.sin(time * 61) * 0.014 * s, JAR_HOME.y + Math.abs(Math.sin(time * 13)) * 0.025 * s, Math.cos(time * 53) * 0.01 * s);
  bl.jar.rotation.set(Math.sin(time * 37) * 0.012 * s, 0, Math.sin(time * 47) * 0.018 * s);
  bl.base.scale.set(1 + Math.sin(time * 38) * 0.012 * s, 1 - Math.sin(time * 38) * 0.018 * s, 1 + Math.sin(time * 38) * 0.012 * s);
  bl.lights.forEach((l, i) => { l.material.emissiveIntensity = s > 0.1 ? 0.5 + 0.5 * Math.sin(time * 10 + i * 3) : 0; });
  bl.button.position.z = 0.64 - (running ? 0.05 : 0);
  // Fruit tumbling, spinning and shrinking as it turns into smoothie.
  let dissolved = 0;
  for (const p of S.pieces) {
    if (!p.orbit) continue;
    const target = S.blend.judged ? 1 : THREE.MathUtils.clamp((b.progress - p.orbit.start) / 0.42, 0, 1);
    p.dissolve += (target - p.dissolve) * Math.min(1, dt * 6);
    p.orbit.a += dt * s * 10 * p.orbit.speed;
    const r = THREE.MathUtils.lerp(p.orbit.r, 0.2 + 0.14 * Math.sin(time * 2.3 + p.orbit.phase), s);
    const y = THREE.MathUtils.lerp(p.orbit.y, M.JAR.bottom + 0.25 + (0.35 + 0.35 * Math.sin(time * 6 + p.orbit.phase)) * (0.5 + 0.5 * (1 - b.progress)), s);
    p.obj.position.set(Math.cos(p.orbit.a) * r, y, Math.sin(p.orbit.a) * r);
    p.obj.rotation.x += dt * s * 8 * p.orbit.speed; p.obj.rotation.y += dt * s * 6;
    const sc = p.orbit.base * Math.pow(1 - p.dissolve, 0.7); p.obj.scale.setScalar(Math.max(0.0001, sc)); p.obj.visible = sc > 0.02;
    dissolved += pieceVolume(p) * p.dissolve;
  }
  const look = blendLook(b.progress); liquidLook(bl.liquid, look);
  const u = bl.liquid.material.uniforms; u.uSpin.value += dt * s * 7; u.uTime.value = time;
  liquidLevel(bl.liquid, S.milkVol + dissolved, s * 0.9);
  // Gauge.
  const g = $('#gauge'); g.style.setProperty('--p', b.progress.toFixed(4)); g.classList.toggle('in-zone', b.progress >= S.recipe.perfect[0] && b.progress <= S.recipe.perfect[1]);
}

// ------------------------------------------------------------------ pouring
async function startPour() {
  const gen = S.gen, lid = set.lid, bl = set.blender;
  for (const p of S.pieces) bl.pieces.remove(p.obj);
  const total = S.milkVol + S.pieces.reduce((a, p) => a + pieceVolume(p), 0);
  S.pour.jarVol = total; setStep('pour');
  const look = { ...blendLook(S.blend.progress), opacity: 1 };
  liquidLook(bl.liquid, look); liquidLook(set.cup.liquid, look); liquidLook(set.stream, { ...look, smooth: Math.max(look.smooth, 0.6), foam: 0 });
  // Pop the lid off onto the counter.
  scene.attach(lid); const from = lid.position.clone(), to = LID_HOME.clone(); A.thup(true);
  await tween(0.45, k => { lid.position.lerpVectors(from, to, k); lid.position.y += Math.sin(k * Math.PI) * 0.7; lid.rotation.z = Math.sin(k * Math.PI) * 0.5; }, ease.inOut);
  if (gen !== S.gen) return;
  lid.rotation.set(0, 0.4, 0);
}
function spoutWorld() { return set.blender.jar.localToWorld(M.JAR.spout.clone()); }
function dockPoint() { return CUP_POS.clone().add(v3().set(-0.12, 1.62 + 0.5, 0)); }
function startJarDrag(pointer) {
  if (S.pour.done) return;
  if (!set.pivot) {
    const pivot = new THREE.Object3D(); pivot.position.copy(spoutWorld()); scene.add(pivot); pivot.attach(set.blender.jar); set.pivot = pivot;
    S.pour.home = pivot.position.clone(); A.thup(true);
  }
  const hit = pointerOnPlane(pointer, 0) || set.pivot.position.clone();
  S.drag = { type: 'jar', pointer, grab: set.pivot.position.clone().sub(hit), anchor: null };
  if (S.pour.docked) S.drag.anchor = { x: hit.x - (S.pour.tilt / MAX_TILT) * 0.85, y: hit.y };
}
function updateJarDrag(dt) {
  const d = S.drag, hit = pointerOnPlane(d.pointer, 0); if (!hit) return;
  const P = S.pour, dock = dockPoint();
  if (!P.docked) {
    const target = hit.clone().add(d.grab); target.y = Math.max(target.y, 1.6);
    set.pivot.position.lerp(target, 1 - Math.exp(-dt * 16));
    if (set.pivot.position.distanceTo(dock) < 0.85) { P.docked = true; d.anchor = { x: hit.x, y: hit.y }; A.tick(); vibrate(10); }
  } else {
    const dx = hit.x - d.anchor.x, dy = d.anchor.y - hit.y;
    if (dx < -1.1 || dy < -1.3) { P.docked = false; P.tiltTarget = 0; d.grab = set.pivot.position.clone().sub(hit); return; }
    P.tiltTarget = THREE.MathUtils.clamp((Math.max(0, dx) + Math.max(0, dy) * 0.6) / 0.85, 0, 1) * MAX_TILT;
  }
}
function releaseJar() {
  S.drag = null; S.pour.tiltTarget = 0;
  if (!S.pour.docked) returnJar();
}
async function returnJar() {
  if (!set.pivot) return; const gen = S.gen, pivot = set.pivot, from = pivot.position.clone(), r0 = pivot.rotation.z;
  S.pour.returning = true;
  await tween(0.45, k => { pivot.position.lerpVectors(from, S.pour.home, k); pivot.position.y += Math.sin(k * Math.PI) * 0.3; pivot.rotation.z = r0 * (1 - k); });
  if (gen !== S.gen) return;
  set.blender.root.attach(set.blender.jar); set.blender.jar.position.copy(JAR_HOME); set.blender.jar.rotation.set(0, 0, 0);
  scene.remove(pivot); set.pivot = null; S.pour.returning = false; S.pour.docked = false; A.thup();
}
function updatePour(dt, time) {
  const P = S.pour, bl = set.blender, cupLiq = set.cup.liquid;
  if (set.pivot) {
    if (P.docked && (!S.drag || S.drag.type !== 'jar')) set.pivot.position.lerp(dockPoint(), 1 - Math.exp(-dt * 10));
    if (P.docked && S.drag) set.pivot.position.lerp(dockPoint(), 1 - Math.exp(-dt * 12));
    P.tilt += (P.tiltTarget - P.tilt) * Math.min(1, dt * 7); set.pivot.rotation.z = -P.tilt;
  }
  scene.updateMatrixWorld();
  const jarLevel = liquidLevel(bl.liquid, P.jarVol, 0);
  const u = bl.liquid.material.uniforms; u.uTime.value = time;
  // Flow when the level surface rises above the spout.
  let rate = 0;
  if (set.pivot && P.docked && !P.done && P.jarVol > 0.003) {
    const spout = spoutWorld(); const excess = jarLevel.surface.y - spout.y + 0.03;
    rate = THREE.MathUtils.clamp(excess * 3.2, 0, 1) * THREE.MathUtils.smoothstep(P.tilt, 0.35, 0.8);
  }
  P.rate += (rate - P.rate) * Math.min(1, dt * 10);
  const dv = Math.min(P.rate * POUR_RATE * dt, P.jarVol, CUP_CAP - P.cupVol);
  P.jarVol -= dv; P.cupVol += dv;
  const cupLevel = liquidLevel(cupLiq, P.cupVol, P.rate * 0.12); cupLiq.material.uniforms.uTime.value = time; cupLiq.material.uniforms.uSpin.value += dt * P.rate * 1.5;
  if (!pourSound && P.rate > 0.02) pourSound = A.createPour(false);
  if (pourSound) pourSound.update(P.rate, P.cupVol / CUP_CAP);
  if (P.rate > 0.01 && set.pivot) {
    const spout = spoutWorld(); const cupBottom = set.cup.root.localToWorld(v3().set(0, M.CUP.bottom, 0)).y;
    streamBetween(spout, cupLiq.mesh.visible ? cupLevel.surface.y : cupBottom, 0.02 + 0.05 * P.rate);
    if (time > P.spawnAt && P.rate > 0.15) { P.spawnAt = time + 0.06 + Math.random() * 0.06; spawnSplash(v3().set(spout.x, cupLiq.mesh.visible ? cupLevel.surface.y : cupBottom, spout.z)); }
  } else set.stream.mesh.visible = false;
  $('#cupmeter').style.setProperty('--p', (P.cupVol / CUP_CAP).toFixed(3));
  set.cup.glow.material.opacity += (((S.drag?.type === 'jar' && !P.docked) ? 0.8 : 0) - set.cup.glow.material.opacity) * Math.min(1, dt * 8);
  bl.glow.material.opacity += (((!set.pivot && !P.done) ? 0.35 + 0.3 * Math.sin(time * 4) : 0) - bl.glow.material.opacity) * Math.min(1, dt * 8);
  if (!P.done && (P.cupVol >= CUP_CAP - 1e-4 || (P.jarVol < 0.003 && P.cupVol > 0))) finishPour();
}
let pourSound = null;
async function finishPour() {
  const gen = S.gen, P = S.pour; P.done = true; S.drag = null; P.tiltTarget = 0; toast(P.cupVol >= CUP_CAP - 1e-4 ? '가득 찼어요!' : '마지막 한 방울까지!');
  await wait(0.5); pourSound?.stop(); pourSound = null; P.docked = false;
  await returnJar(); if (gen !== S.gen) return;
  await wait(0.35); if (gen !== S.gen) return;
  showFinish();
}

// ------------------------------------------------------------------ particles
const particles = [];
function particleModel(forShow = false) {
  const g = S.recipe?.garnish;
  if (!forShow && Math.random() < 0.45) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), M.clay(R.mixColor(S.contents))); return m; }
  if (g === 'strawberry') { const s = M.strawberry(); s.scale.setScalar(0.32); return s; }
  if (g === 'banana') { const s = forShow ? M.banana() : M.bananaSlice(); s.scale.setScalar(forShow ? 0.4 : 0.55); return s; }
  if (g === 'blueberry') { const s = M.blueberry(); s.scale.setScalar(0.5); return s; }
  return M.blob(R.mixColor(S.contents), 0.05);
}
function spawnSplash(at) {
  if (particles.length > 26) return;
  const o = particleModel(); o.position.copy(at); set.particles.add(o);
  const a = Math.random() * Math.PI * 2, sp = 0.5 + Math.random() * 0.8;
  particles.push({ o, vel: v3().set(Math.cos(a) * sp, 1.6 + Math.random() * 1.4, Math.sin(a) * sp * 0.6), floor: at.y, life: 0, max: 0.75, s: o.scale.x, spin: Math.random() * 8 - 4 });
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]; p.life += dt; p.vel.y -= 8 * dt; p.o.position.addScaledVector(p.vel, dt); p.o.rotation.x += p.spin * dt; p.o.rotation.z += p.spin * dt;
    const k = p.life / p.max; p.o.scale.setScalar(p.s * (k < 0.15 ? k / 0.15 : 1 - Math.max(0, (k - 0.6) / 0.4)));
    if (p.life > p.max || (p.vel.y < 0 && p.o.position.y < p.floor - 0.05)) { p.o.parent?.remove(p.o); particles.splice(i, 1); }
  }
}

// ------------------------------------------------------------------ finish
const showcase = { sparkles: [], fruits: [], active: false };
async function showFinish() {
  const gen = S.gen, fade = $('#fade');
  fade.classList.add('on'); await wait(0.35); if (gen !== S.gen) return;
  studio.turntable.position.set(0, 0, 0); studio.turntable.rotation.set(0, 0, 0);
  studio.turntable.add(set.cup.root); set.cup.root.position.set(0, 0, 0); set.cup.root.rotation.set(0, 0, 0);
  key.position.set(STUDIO_CUP.x - 3.5, 7, 5.5); key.target.position.copy(STUDIO_CUP); key.intensity = 1.8; fill.intensity = 0.5;
  rimPink.position.set(STUDIO_CUP.x + 2.2, 2.2, -1.6); rimPink.intensity = 7; rimLav.position.set(STUDIO_CUP.x - 2.4, 2.6, -1.4); rimLav.intensity = 7;
  scene.background.set('#F3E8F6');
  buildShowcase();
  S.result = R.buildResult({ recipeId: S.recipeId, contents: S.contents, drops: S.drops, judgement: S.blend.judged, progress: S.blend.progress, cupFill: S.pour.cupVol / R.frustumVolume(M.CUP.height, M.CUP.rBottom, M.CUP.rTop, M.CUP.height) });
  renderResult(S.result); setStep('finish'); cam.snap = true; measureInsets();
  requestAnimationFrame(() => { measureInsets(); cam.snap = true; });
  fade.classList.remove('on');
  A.jingle(true); setTimeout(() => A.sparkle(), 380);
  emitResult(S.result);
}
function buildShowcase() {
  clearShowcase(); showcase.active = true;
  for (let i = 0; i < 26; i++) {
    const m = new THREE.SpriteMaterial({ map: sparkleTex, color: i % 3 ? '#FFFFFF' : '#FFE7B0', transparent: true, depthWrite: false, opacity: 0 }); const s = new THREE.Sprite(m);
    s.userData = { a: Math.random() * Math.PI * 2, r: 0.75 + Math.random() * 0.9, y: 0.1 + Math.random() * 2.1, ph: Math.random() * 6.28, sp: 0.15 + Math.random() * 0.3, size: 0.08 + Math.random() * 0.16 };
    studio.root.add(s); showcase.sparkles.push(s);
  }
  for (let i = 0; i < 9; i++) {
    const f = particleModel(true); f.userData = { a: (i / 9) * Math.PI * 2, r: 1.05 + (i % 3) * 0.18, y: 0.35 + (i % 4) * 0.42, ph: Math.random() * 6.28, base: f.scale.x * 1.6 };
    f.scale.setScalar(0.0001); studio.root.add(f); showcase.fruits.push(f);
  }
}
function clearShowcase() { for (const o of [...showcase.sparkles, ...showcase.fruits]) o.parent?.remove(o); showcase.sparkles = []; showcase.fruits = []; showcase.active = false; }
function updateShowcase(dt, time) {
  if (!showcase.active) return;
  studio.turntable.rotation.y += dt * 0.55;
  for (const s of showcase.sparkles) { const u = s.userData; u.a += dt * u.sp; s.position.set(Math.cos(u.a) * u.r, u.y + Math.sin(time * 0.8 + u.ph) * 0.1, Math.sin(u.a) * u.r); const tw = Math.max(0, Math.sin(time * 2.2 + u.ph)); s.material.opacity = tw; s.scale.setScalar(u.size * (0.5 + tw)); }
  for (const f of showcase.fruits) { const u = f.userData; u.a += dt * 0.25; f.position.set(Math.cos(u.a) * u.r, u.y + Math.sin(time * 1.3 + u.ph) * 0.08, Math.sin(u.a) * u.r); f.rotation.y += dt; f.rotation.x = Math.sin(time + u.ph) * 0.4; const s = f.scale.x + (u.base - f.scale.x) * Math.min(1, dt * 3); f.scale.setScalar(s); }
  const cu = set.cup.liquid.material.uniforms; cu.uTime.value = time; liquidLevel(set.cup.liquid, S.pour.cupVol, 0);
}
function renderResult(r) {
  $('#r-name').textContent = r.name;
  $('#r-tag').textContent = R.RECIPES[r.recipeId].tagline;
  const badge = $('#r-judge'); badge.textContent = r.judgement === 'perfect' ? 'PERFECT' : 'GOOD'; badge.dataset.kind = r.judgement;
  $('#r-texture').textContent = r.texture.label;
  $('#r-blend').textContent = `블렌딩 ${Math.round(r.blend.progress * 100)}% (Perfect ${Math.round(r.blend.perfectZone[0] * 100)}~${Math.round(r.blend.perfectZone[1] * 100)}%)`;
  $('#result').style.setProperty('--tone', r.color);
  const ul = $('#r-ings'); ul.innerHTML = '';
  for (const it of r.ingredients) { const li = document.createElement('li'); li.style.setProperty('--tone', R.INGREDIENTS[it.id].color); li.textContent = `${it.name} ${it.drops}${R.INGREDIENTS[it.id].unit}`; ul.appendChild(li); }
  $('#r-json').textContent = JSON.stringify(r, null, 2);
}
// Hand-off for 03 (decorating): event on window, saved copy, and a message to a parent frame.
export const RESULT_KEY = 'jjimjiljung-smoothie-result';
function emitResult(result) {
  try { localStorage.setItem(RESULT_KEY, JSON.stringify(result)); } catch { /* private mode */ }
  window.dispatchEvent(new CustomEvent('smoothie:complete', { detail: result }));
  // Only when a host page embeds the game on purpose (?embed=1).
  if (params.has('embed') && window.parent !== window) window.parent.postMessage({ type: 'smoothie:result', result }, '*');
}

// ------------------------------------------------------------------ restart
async function restart() {
  const fade = $('#fade'); fade.classList.add('on'); await wait(0.3);
  S.gen++; tweens.length = 0; motor?.stop(); motor = null; pourSound?.stop(); pourSound = null; S.drag = null;
  for (const p of particles) p.o.parent?.remove(p.o); particles.length = 0;
  clearShowcase(); studio.turntable.clear();
  key.position.set(-3.2, 8, 5.5); key.target.position.set(0, 0, 0); key.intensity = 2.1; fill.intensity = 0.65; rimPink.intensity = rimLav.intensity = 0; scene.background.set('#F7EAF0');
  buildSet(); $('#judge').hidden = true; setStep('select'); cam.snap = true;
  fade.classList.remove('on');
}

// ------------------------------------------------------------------ input
const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
const pointer = { x: 0, y: 0, id: null, startX: 0, startY: 0, type: 'mouse' };
function toNdc(x, y) { ndc.set((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1); raycaster.setFromCamera(ndc, camera); }
// Point under the finger on a camera-facing vertical plane through the blender.
// Touch lifts the object a little so the finger does not cover it.
function pointerOnPlane(p, lift) {
  toNdc(p.x, p.y);
  const n = v3().subVectors(camera.position, cam.c).setY(0).normalize();
  const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, v3().set(0, 0, 0));
  const out = v3(); if (!raycaster.ray.intersectPlane(plane, out)) return null;
  out.y += lift + (p.type === 'touch' ? 0.35 : 0);
  return out;
}
function screenPos(p) { p = p.clone().project(camera); return { x: (p.x + 1) / 2 * window.innerWidth, y: (1 - p.y) / 2 * window.innerHeight }; }
// Ingredients are picked by the nearest one on screen (generous for fingers).
function pickSource(x, y) {
  let best = null, bestD = Infinity;
  for (const [id, src] of Object.entries(set.sources)) {
    const c = src.localToWorld(v3().set(0, 0.25, 0)), a = screenPos(c), e = screenPos(c.clone().add(v3().set(0.62, 0, 0)));
    const reach = Math.max(34, Math.hypot(e.x - a.x, e.y - a.y)), d = Math.hypot(x - a.x, y - a.y);
    if (d < reach && d < bestD) { best = src.getObjectByName('hit'); bestD = d; }
  }
  return best;
}
function pick(x, y) {
  if (S.step === 'add') return pickSource(x, y);
  toNdc(x, y); const targets = [];
  if (S.step === 'lid' && !S.lidClosed) targets.push(set.lid.getObjectByName('lid-hit'));
  if (S.step === 'blend') targets.push(set.blender.buttonHit, set.blender.jarHit);
  if (S.step === 'pour' && !S.pour.done && !S.pour.returning) targets.push(set.blender.jarHit);
  const hit = raycaster.intersectObjects(targets, false)[0];
  return hit?.object || null;
}
canvas.addEventListener('pointerdown', e => {
  A.unlockAudio(); if (pointer.id !== null && S.drag) return;
  const obj = pick(e.clientX, e.clientY); if (!obj) return;
  Object.assign(pointer, { x: e.clientX, y: e.clientY, id: e.pointerId, startX: e.clientX, startY: e.clientY, type: e.pointerType === 'touch' ? 'touch' : 'mouse' });
  canvas.setPointerCapture?.(e.pointerId); e.preventDefault();
  if (S.step === 'add' && obj.userData.ingredient) startIngredientDrag(obj.userData.ingredient, pointer);
  else if (S.step === 'lid') { S.drag = { type: 'lid', pointer, moved: 0 }; A.tick(); }
  else if (S.step === 'blend') { S.drag = { type: 'hold', pointer }; holdStart(); }
  else if (S.step === 'pour') startJarDrag(pointer);
});
canvas.addEventListener('pointermove', e => {
  if (e.pointerId === pointer.id && S.drag) { pointer.x = e.clientX; pointer.y = e.clientY; if (S.drag.type === 'lid') S.drag.moved = Math.max(S.drag.moved, Math.hypot(e.clientX - pointer.startX, e.clientY - pointer.startY)); return; }
  if (e.pointerType === 'mouse') canvas.style.cursor = pick(e.clientX, e.clientY) ? 'grab' : '';
});
function endPointer(e) {
  if (e.pointerId !== pointer.id) return; pointer.id = null; const d = S.drag; if (!d) return;
  if (d.type === 'ingredient') releaseIngredient();
  else if (d.type === 'lid') releaseLid();
  else if (d.type === 'hold') { S.drag = null; holdEnd(); }
  else if (d.type === 'jar') releaseJar();
}
canvas.addEventListener('pointerup', endPointer); canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('contextmenu', e => e.preventDefault());

const hold = $('#hold');
hold.addEventListener('pointerdown', e => { e.preventDefault(); hold.setPointerCapture?.(e.pointerId); holdStart(); });
hold.addEventListener('pointerup', () => holdEnd()); hold.addEventListener('pointercancel', () => holdEnd()); hold.addEventListener('lostpointercapture', () => holdEnd());
hold.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('keydown', e => { if ((e.code === 'Space' || e.code === 'Enter') && S.step === 'blend' && !e.repeat) { e.preventDefault(); holdStart(); } });
window.addEventListener('keyup', e => { if (e.code === 'Space' || e.code === 'Enter') holdEnd(); });
$('#next').addEventListener('click', () => { A.unlockAudio(); toLid(); });
$('#again').addEventListener('click', () => { A.tick(); restart(); });
$('#restart').addEventListener('click', () => { A.tick(); restart(); });
$('#decorate').addEventListener('click', () => { A.tick(); toast('03 스무디 꾸미기에서 이어져요. 결과 데이터를 저장해 두었어요', 2600); });
$('#sound').addEventListener('click', () => { A.unlockAudio(); A.setMuted(!A.isMuted()); $('#sound').setAttribute('aria-pressed', String(A.isMuted())); $('#sound').classList.toggle('off', A.isMuted()); });
document.addEventListener('visibilitychange', () => { if (document.hidden) holdEnd(); });

// ------------------------------------------------------------------ loop
const clock = new THREE.Clock();
let frames = 0;
function frame() {
  const dt = Math.min(0.05, clock.getDelta()), time = clock.elapsedTime;
  runTweens(dt);
  if (S.drag?.type === 'ingredient') updateIngredientDrag(dt);
  else if (S.drag?.type === 'lid') updateLidDrag(dt);
  else if (S.drag?.type === 'jar') updateJarDrag(dt);
  if (S.step === 'add' || S.step === 'lid' || S.step === 'select') {
    if (S.drag?.type !== 'ingredient' && S.drag?.type !== 'lid') set.blender.glow.material.opacity *= 0.9;
    updatePieces(dt); scene.updateMatrixWorld();
    liquidLevel(set.blender.liquid, S.milkVol, 0); set.blender.liquid.material.uniforms.uTime.value = time;
    // Wanted ingredients bob gently; the lid bounces when it is its turn.
    for (const [id, src] of Object.entries(set.sources)) { const want = S.step === 'add' && src.userData.wanted; src.position.y = 0.1 + (want ? Math.abs(Math.sin(time * 3 + id.length)) * 0.06 : 0); }
    if (S.step === 'lid' && !S.lidClosed && S.drag?.type !== 'lid') set.lid.position.y = LID_HOME.y + Math.abs(Math.sin(time * 3.5)) * 0.12;
  }
  if (S.step === 'blend' || S.step === 'judged') { updatePieces(dt); updateBlend(dt, time); }
  if (S.step === 'pour') updatePour(dt, time);
  if (S.step === 'finish') updateShowcase(dt, time);
  updateParticles(dt);
  updateCamera(dt);
  if (FLOW_FRUIT) updateHarvestBasket();
  renderer.render(scene, camera);
  frames++;
  requestAnimationFrame(frame);
}

// Smoothie experience: the basket empties as its fruit goes in, and a tag shows how many are left.
const harvestTag = FLOW_FRUIT && HARVESTED ? Object.assign(document.createElement('div'), { className: 'harvest-tag', hidden: true }) : null;
if (harvestTag) app.appendChild(harvestTag);
function updateHarvestBasket() {
  const src = set.sources[FLOW_FRUIT], fruits = src?.userData.fruits; if (!fruits) return;
  const ing = R.INGREDIENTS[FLOW_FRUIT], used = S.contents[FLOW_FRUIT] || 0;
  const total = Math.max(HARVESTED, R.RECIPES[FLOW_FRUIT].needs[FLOW_FRUIT] * ing.perDrop), left = Math.max(0, total - used);
  const shown = Math.ceil(fruits.length * left / total);
  fruits.forEach((f, i) => { f.visible = i < shown; });
  if (!harvestTag) return;
  const show = S.step === 'add' || S.step === 'select';
  harvestTag.hidden = !show; if (!show) return;
  const p = screenPos(src.localToWorld(v3().set(0, 1.05, 0)));
  harvestTag.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
  const text = `수확한 ${ing.name} <b>${Math.max(0, HARVESTED - used)}</b>${ing.unit === '줌' ? '알' : ing.unit}`;
  if (harvestTag.innerHTML !== text) harvestTag.innerHTML = text;
}

// ------------------------------------------------------------------ boot
buildSet(); renderRecipes(); resize(); setStep('select');
measureInsets(); cam.snap = true;
requestAnimationFrame(frame);
app.dataset.ready = 'true';
if (params.get('recipe') && R.RECIPES[params.get('recipe')]) chooseRecipe(params.get('recipe'));

// Test/debug handle (read-only helpers for the browser tests).
window.__smoothie = {
  S, get frames() { return frames; }, camera, get settled() { return !cam.moving && !tweens.length; },
  screenOf(name) {
    scene.updateMatrixWorld(); let p;
    if (name.startsWith('source:')) p = set.sources[name.slice(7)].localToWorld(v3().set(0, 0.25, 0));
    else if (name === 'mouth') p = jarMouth().add(v3().set(0, 0.25, 0));
    else if (name === 'lid') p = set.lid.localToWorld(v3().set(0, 0.1, 0));
    else if (name === 'jar') p = set.blender.jar.localToWorld(v3().set(0, 1.1, 0));
    else if (name === 'dock') p = dockPoint();
    else if (name === 'spout') p = spoutWorld();
    else if (name === 'button') p = set.blender.button.getWorldPosition(v3());
    else return null;
    p.project(camera); return { x: (p.x + 1) / 2 * window.innerWidth, y: (1 - p.y) / 2 * window.innerHeight };
  }
};
