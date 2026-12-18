// Photo booth app: screens, camera / AI lifecycle, render loop, capture.
import { createStage, setExpressionTable } from './stage.js?v=pb-1';
import { createTracker, openCamera, closeCamera } from './tracker.js?v=pb-1';
import { createRetargeter, limitArm } from './retarget.js?v=pb-1';
import { createEffects, createSounds } from './effects.js?v=pb-1';

const BRANDS = { jjimjiljung: () => import('./brands/jjimjiljung.js?v=pb-1') };
const params = new URLSearchParams(location.search);
const brand = (await (BRANDS[params.get('brand')] || BRANDS.jjimjiljung)()).default;
const $ = s => document.querySelector(s);
const app = $('#app'), stageEl = $('#stage'), video = $('#video'), pip = $('#pip'), bgCanvas = $('#bg'), fxCanvas = $('#fx'), threeCanvas = $('#three');
const hud = $('#hud'), statusEl = $('#status'), gestureEl = $('#gesture'), countdownEl = $('#countdown'), loadingEl = $('#loading');
document.documentElement.style.setProperty('--accent', brand.accent);
$('#brand-name').textContent = brand.name;
setExpressionTable(brand.expressions);

const state = {
  mode: 'with', bg: brand.backgrounds[0].id, frame: brand.frames[1]?.id || brand.frames[0].id, expression: 'auto', pose: 'idle',
  tracking: false, mirror: true, tab: 'bg', busy: false, frozen: false,
  stream: null, tracker: null, cameraError: null
};
let stage = null, retarget = createRetargeter(brand), lastSolve = null, solvedAt = 0;
const fx = createEffects(brand), sounds = createSounds();
const perf = { fps: 0, frameMs: 0, frames: 0 };
window.__booth = { state, perf, get tracker() { return state.tracker; }, get stage() { return stage; }, fx, get last() { return lastSolve; } };

// ---------- Screens ----------
function show(screen) { app.dataset.screen = screen; if (screen === 'booth') requestAnimationFrame(resize); }
function toast(text, ms = 2600) { const t = $('#toast'); t.textContent = text; t.classList.add('show'); clearTimeout(toast.timer); toast.timer = setTimeout(() => t.classList.remove('show'), ms); }
function loading(text) { loadingEl.hidden = !text; if (text) $('#loading-text').textContent = text; }

for (const card of document.querySelectorAll('[data-mode]')) card.addEventListener('click', () => { sounds.unlock(); enterBooth(card.dataset.mode); });
$('#exit').addEventListener('click', () => { leaveBooth(); show('home'); });
$('#retake').addEventListener('click', () => { state.frozen = false; stage?.freeze(false); fx.clear(); show('booth'); resumeTracking(); });

async function enterBooth(mode) {
  state.mode = mode; state.frozen = false;
  $('#mode-chip').textContent = mode === 'with' ? '캐릭터랑 같이 찍기' : '캐릭터가 되어 찍기';
  show('booth'); loading('캐릭터 불러오는 중');
  try { if (!stage) stage = await createStage(threeCanvas, brand); }
  catch (error) { console.error(error); loading('3D 화면을 열 수 없어요. 최신 Safari 또는 Chrome에서 열어 주세요.'); return; }
  Object.assign(stage.placement, mode === 'with' ? { x: .42, y: 0, scale: .62 } : { x: 0, y: 0, scale: 1 });
  resize(); renderPanel(); applyLayers(); startLoop();
  loading('카메라 켜는 중');
  try {
    state.stream = await openCamera(video); pip.srcObject = state.stream; pip.play().catch(() => {}); state.cameraError = null;
  } catch (error) {
    state.cameraError = error; console.warn('camera unavailable', error);
    loading(''); setTracking(false); applyLayers();
    toast(error?.name === 'NotAllowedError' ? '카메라 권한이 없어 직접 고르기 모드로 바꿨어요. 표정·포즈를 직접 골라 주세요.' : '카메라를 쓸 수 없어 직접 고르기 모드로 바꿨어요.', 4200);
    return;
  }
  applyLayers();
  await setTracking(true);
}

function leaveBooth() {
  // Release the camera and every AI resource (WASM, GPU, models) when leaving.
  state.tracker?.close(); state.tracker = null;
  closeCamera(video, state.stream); pip.srcObject = null; state.stream = null;
  state.tracking = false; lastSolve = null; stage?.setTarget({ head: null, spine: null, arms: [null, null] });
  updateToggle(); fx.clear(); stopLoop();
}

async function setTracking(on) {
  if (on && !state.stream) { toast('카메라가 꺼져 있어 AI 따라하기를 켤 수 없어요.'); on = false; }
  state.tracking = on; updateToggle();
  if (!on) { state.tracker?.stop(); lastSolve = null; renderPanel(); return; }
  if (!state.tracker) {
    loading('AI 인식 모델 불러오는 중 (처음 한 번, 약 33MB)');
    try { state.tracker = await createTracker({ face: true, pose: true, hands: true }, text => loading(`AI 모델 불러오는 중 · ${text}`)); }
    catch (error) { console.error(error); loading(''); state.tracking = false; updateToggle(); toast('AI 인식을 시작하지 못했어요. 직접 고르기로 찍을 수 있어요.', 4000); return; }
  }
  loading(''); renderPanel();
  if (state.tracking && !state.frozen) state.tracker.start(video, onRecognition);
}
function resumeTracking() { if (state.tracking && state.tracker && state.stream) state.tracker.start(video, onRecognition); }
function updateToggle() { $('#track-toggle').setAttribute('aria-pressed', String(state.tracking)); }
$('#track-toggle').addEventListener('click', () => { sounds.unlock(); setTracking(!state.tracking); });
$('#mirror').addEventListener('click', e => { state.mirror = !state.mirror; e.currentTarget.setAttribute('aria-pressed', String(state.mirror)); video.dataset.mirror = String(state.mirror); toast(state.mirror ? '거울처럼 따라 해요' : '좌우 그대로 따라 해요'); });
$('#hud-toggle').addEventListener('click', () => { hud.hidden = !hud.hidden; });
if (params.has('debug')) hud.hidden = false;

// ---------- Recognition → pose ----------
let gestureNow = null, gestureSince = 0, lastEffectAt = 0, lastExpr = 'normal';
function onRecognition(latest) {
  if (state.frozen) return;
  const now = performance.now() / 1000;
  lastSolve = retarget.solve(latest, { mirror: state.mirror, now }); solvedAt = now;
  const g = lastSolve.gesture;
  if (g !== gestureNow) { gestureNow = g; gestureSince = now; }
  else if (g && now - gestureSince > .3 && now - lastEffectAt > 1.4) {
    const info = brand.gestures[g];
    if (info) { lastEffectAt = now; fx.emit(info.effect === 'flash' ? 'sparkle' : info.effect, stage.headScreen(), 12); sounds.chime(); flashLabel(info.label); }
  }
  const e = lastSolve.expression;
  if (e && e !== lastExpr) { lastExpr = e; const r = brand.reactions[e]; if (r && now - lastEffectAt > .8) { lastEffectAt = now; fx.emit(r, stage.headScreen(), 8); } }
  statusEl.innerHTML = [['얼굴', latest.face], ['몸', latest.pose], ['손', latest.hands?.length]].map(([n, v]) => `<span class="${v ? 'on' : ''}">${n}</span>`).join('');
}
function flashLabel(text) { gestureEl.textContent = text; gestureEl.classList.add('show'); clearTimeout(flashLabel.t); flashLabel.t = setTimeout(() => gestureEl.classList.remove('show'), 1200); }

// Manual pose presets → the same target shape the retargeter produces.
const norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
function presetTarget(id) {
  const pose = brand.poses.find(p => p.id === id) || brand.poses[0];
  const arms = [null, null];
  if (pose.arms) ['left', 'right'].forEach((side, i) => {
    let a = pose.arms[side];
    // `both` is given for the left arm; the right arm is its mirror image (x flipped).
    if (!a && pose.arms.both) { const m = v => i ? [-v[0], v[1], v[2]] : v; a = { ...pose.arms.both, upper: m(pose.arms.both.upper), fore: m(pose.arms.both.fore) }; }
    if (!a) return;
    const lim = limitArm(i, norm(a.upper), norm(a.fore), brand.bones.limits);
    arms[i] = { ...lim, swing: !!a.swing };
  });
  return { head: pose.head ? { yaw: 0, pitch: 0, roll: 0, ...pose.head } : null, spine: null, arms };
}
function currentTarget() {
  const manual = presetTarget(state.pose);
  if (!state.tracking || !lastSolve || performance.now() / 1000 - solvedAt > .6) return manual;
  const t = { head: lastSolve.head || manual.head, spine: lastSolve.spine, arms: [lastSolve.arms[0], lastSolve.arms[1]] };
  // Arms out of frame: a recognised gesture (or the chosen pose) fills in.
  if (!t.arms[0] && !t.arms[1]) {
    const gp = gestureNow && brand.gestures[gestureNow]?.pose;
    t.arms = gp ? presetTarget(gp).arms : manual.arms;
  }
  return t;
}
function currentExpression() {
  if (state.expression !== 'auto') return state.expression;
  if (state.tracking && lastSolve?.expression) return lastSolve.expression;
  return 'normal';
}

// ---------- Render loop (independent of recognition) ----------
let raf = 0, last = 0, fpsAcc = 0, fpsFrames = 0, bgTimer = 0;
function startLoop() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
function stopLoop() { cancelAnimationFrame(raf); raf = 0; }
function frame(t) {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(.1, (t - last) / 1000); last = t;
  const start = performance.now();
  if (!state.frozen) { stage.setTarget(currentTarget()); stage.setExpression(currentExpression()); }
  stage.update(dt); stage.render();
  fx.update(state.frozen ? 0 : dt);
  const c = fxCanvas.getContext('2d'); c.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
  fx.draw(c, fxCanvas.width, fxCanvas.height); c.drawImage(frameLayer, 0, 0);
  const bgDef = brand.backgrounds.find(b => b.id === state.bg);
  if (bgDef?.animated && !bgCanvas.hidden && (bgTimer += dt) > 1 / 15) { bgTimer = 0; drawBackground(t / 1000); }
  perf.frameMs = perf.frameMs * .9 + (performance.now() - start) * .1;
  fpsAcc += dt; fpsFrames++;
  if (fpsAcc >= .5) {
    perf.fps = fpsFrames / fpsAcc; fpsAcc = 0; fpsFrames = 0; perf.frames++;
    if (!hud.hidden) {
      const s = state.tracker?.stats;
      hud.textContent = `렌더 ${perf.fps.toFixed(0)}fps · ${perf.frameMs.toFixed(1)}ms\n` + (s ? `인식 ${s.hz.toFixed(1)}Hz · ${s.inferMs.toFixed(0)}ms\n지연 ~${s.latencyMs.toFixed(0)}ms · ${Object.entries(s.delegate).map(([k, v]) => k[0] + ':' + v).join(' ')}` : '인식 꺼짐');
    }
  }
}

// ---------- Layers ----------
const frameLayer = document.createElement('canvas');
function resize() {
  if (!stage) return;
  const r = stageEl.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
  stage.resize(r.width, r.height);
  for (const c of [bgCanvas, fxCanvas, frameLayer]) { c.width = w; c.height = h; }
  drawBackground(0); drawFrame();
}
addEventListener('resize', resize);
function drawBackground(t) { const b = brand.backgrounds.find(x => x.id === state.bg) || brand.backgrounds[0]; b.draw(bgCanvas.getContext('2d'), bgCanvas.width, bgCanvas.height, t); }
function drawFrame() { const c = frameLayer.getContext('2d'); c.clearRect(0, 0, frameLayer.width, frameLayer.height); (brand.frames.find(f => f.id === state.frame) || brand.frames[0]).draw(c, frameLayer.width, frameLayer.height); }
function useCameraBackground() { return state.mode === 'with' && !!state.stream; }
function applyLayers() {
  const cam = useCameraBackground();
  video.hidden = !cam; bgCanvas.hidden = cam;
  // "As the character": the user sees themselves in a small window that never goes in the photo.
  pip.hidden = !(state.mode === 'as' && state.stream);
  $('[data-tab="bg"]').hidden = cam;
  if (cam && state.tab === 'bg') state.tab = 'frame';
  renderPanel();
}

// ---------- Control panel ----------
for (const tab of document.querySelectorAll('[data-tab]')) tab.addEventListener('click', () => { state.tab = tab.dataset.tab; renderPanel(); });
function option(label, pressed, onClick, art) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'opt'; b.setAttribute('aria-pressed', String(pressed));
  if (art instanceof HTMLCanvasElement) b.append(art); else { const s = document.createElement('span'); s.className = 'emoji'; s.textContent = art || ''; b.append(s); }
  b.append(label); b.addEventListener('click', () => { onClick(); renderPanel(); }); return b;
}
function thumb(draw) { const c = document.createElement('canvas'); c.width = 96; c.height = 128; draw(c.getContext('2d'), 96, 128); return c; }
const FACE_ICON = { auto: '🤖', normal: '🙂', smile: '😊', laugh: '😆', surprise: '😮', kiss: '😗', wink: '😉', sleepy: '😌', dizzy: '😵' };
const POSE_ICON = { idle: '🧍', wave: '👋', cheer: '🙌', heart: '🫶', cheek: '🥰', v: '✌️', open: '🤗', shy: '☺️' };
function renderPanel() {
  for (const tab of document.querySelectorAll('[data-tab]')) tab.setAttribute('aria-selected', String(tab.dataset.tab === state.tab));
  const panel = $('#panel'); panel.replaceChildren();
  if (state.tab === 'bg') for (const b of brand.backgrounds) panel.append(option(b.name, state.bg === b.id, () => { state.bg = b.id; drawBackground(0); }, thumb((c, w, h) => b.draw(c, w, h, 0))));
  if (state.tab === 'frame') for (const f of brand.frames) panel.append(option(f.name, state.frame === f.id, () => { state.frame = f.id; drawFrame(); }, thumb((c, w, h) => { c.fillStyle = '#e9d6c8'; c.fillRect(0, 0, w, h); f.draw(c, w, h); })));
  if (state.tab === 'face') {
    if (state.tracking) panel.append(option('AI 자동', state.expression === 'auto', () => { state.expression = 'auto'; }, FACE_ICON.auto));
    for (const e of brand.expressions) panel.append(option(e.name, state.expression === e.id || (!state.tracking && state.expression === 'auto' && e.id === 'normal'), () => { state.expression = e.id; }, FACE_ICON[e.id]));
  }
  if (state.tab === 'pose') {
    for (const p of brand.poses) panel.append(option(p.name, state.pose === p.id, () => { state.pose = p.id; if (state.tracking) toast('AI 따라하기 중에는 팔이 화면 밖에 있을 때 이 포즈를 써요. 끄면 항상 이 포즈예요.', 3200); }, POSE_ICON[p.id]));
  }
  if (state.tab === 'place') {
    const p = stage?.placement || { x: 0, scale: 1 };
    const box = document.createElement('div'); box.className = 'place';
    box.innerHTML = `<label for="size">크기</label><input id="size" type="range" min="0.35" max="1.3" step="0.01" value="${p.scale}">
      <label for="posx">좌우</label><input id="posx" type="range" min="-1" max="1" step="0.01" value="${p.x}">
      <div class="row"><button data-x="-0.42">왼쪽</button><button data-x="0">가운데</button><button data-x="0.42">오른쪽</button></div>`;
    box.querySelector('#size').addEventListener('input', e => { stage.placement.scale = +e.target.value; });
    box.querySelector('#posx').addEventListener('input', e => { stage.placement.x = +e.target.value; });
    box.querySelectorAll('[data-x]').forEach(b => b.addEventListener('click', () => { stage.placement.x = +b.dataset.x; box.querySelector('#posx').value = b.dataset.x; }));
    panel.append(box);
  }
}

// Drag to move, pinch to resize the character on the stage.
const pointers = new Map(); let pinch = null;
stageEl.addEventListener('pointerdown', e => { if (e.target.closest('button') || !stage || state.frozen) return; stageEl.setPointerCapture(e.pointerId); pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: stage.placement.scale }; } });
stageEl.addEventListener('pointermove', e => {
  const prev = pointers.get(e.pointerId); if (!prev || !stage) return;
  const r = stageEl.getBoundingClientRect();
  if (pointers.size === 1) { stage.placement.x = Math.max(-1, Math.min(1, stage.placement.x + (e.clientX - prev.x) / r.width * 2.2)); stage.placement.y = Math.max(-.3, Math.min(.5, stage.placement.y - (e.clientY - prev.y) / r.height * 1.25)); }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2 && pinch) { const [a, b] = [...pointers.values()]; stage.placement.scale = Math.max(.35, Math.min(1.3, pinch.s * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d)); }
});
const endPointer = e => { pointers.delete(e.pointerId); if (pointers.size < 2) pinch = null; };
stageEl.addEventListener('pointerup', endPointer); stageEl.addEventListener('pointercancel', endPointer);

// ---------- Capture ----------
$('#shutter').addEventListener('click', async () => {
  if (state.busy || !stage) return; state.busy = true; $('#shutter').disabled = true; sounds.unlock();
  for (const n of [3, 2, 1]) { countdownEl.textContent = n; sounds.beep(); await wait(1000); }
  countdownEl.textContent = '';
  // Freeze the pose of this instant: recognition pauses, the character holds still.
  state.frozen = true; stage.freeze(true); state.tracker?.stop();
  sounds.shutter(); sounds.beep(true);
  const photo = compose();
  fx.flash();
  const blob = await new Promise(r => photo.toBlob(r, 'image/png'));
  state.busy = false; $('#shutter').disabled = false;
  if (!blob) { toast('사진을 만들지 못했어요. 다시 찍어 주세요.'); state.frozen = false; stage.freeze(false); resumeTracking(); return; }
  setPhoto(blob);
  await wait(250); show('result');
});
function compose() {
  const { width: W, height: H } = brand.output, out = document.createElement('canvas'); out.width = W; out.height = H;
  const c = out.getContext('2d');
  if (useCameraBackground() && video.videoWidth) {
    // Same crop as the preview (object-fit: cover), mirrored like the preview.
    const vw = video.videoWidth, vh = video.videoHeight, s = Math.max(W / vw, H / vh), dw = vw * s, dh = vh * s;
    c.save(); if (state.mirror) { c.translate(W, 0); c.scale(-1, 1); } c.drawImage(video, (W - dw) / 2, (H - dh) / 2, dw, dh); c.restore();
  } else (brand.backgrounds.find(b => b.id === state.bg) || brand.backgrounds[0]).draw(c, W, H, performance.now() / 1000);
  c.drawImage(stage.snapshot(W, H), 0, 0);
  fx.draw(c, W, H, { withFlash: false });
  (brand.frames.find(f => f.id === state.frame) || brand.frames[0]).draw(c, W, H);
  return out;
}
let photoUrl = null, photoBlob = null;
function setPhoto(blob) {
  if (photoUrl) URL.revokeObjectURL(photoUrl);
  photoBlob = blob; photoUrl = URL.createObjectURL(blob); $('#photo').src = photoUrl;
  $('#save-hint').textContent = /iPhone|iPad|iPod/.test(navigator.userAgent) ? '저장이 안 되면 사진을 길게 눌러 "사진 앱에 저장"을 눌러 주세요.' : '사진은 이 기기에만 저장돼요.';
}
$('#save').addEventListener('click', async () => {
  if (!photoBlob) return;
  const name = `${brand.id}-photobooth-${Date.now()}.png`;
  const file = new File([photoBlob], name, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ files: [file], title: brand.name + ' 포토부스' }); return; } catch (error) { if (error?.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = photoUrl; a.download = name; document.body.append(a); a.click(); a.remove();
  toast('사진을 저장했어요.');
});
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---------- Lifecycle: give the camera back whenever the page is hidden ----------
document.addEventListener('visibilitychange', async () => {
  if (app.dataset.screen === 'home') return;
  if (document.hidden) { state.tracker?.stop(); closeCamera(video, state.stream); pip.srcObject = null; state.stream = null; stopLoop(); }
  else if (app.dataset.screen === 'booth' && !state.cameraError) {
    startLoop();
    try { state.stream = await openCamera(video); pip.srcObject = state.stream; pip.play().catch(() => {}); applyLayers(); resumeTracking(); } catch { setTracking(false); applyLayers(); }
  } else startLoop();
});
addEventListener('pagehide', () => { leaveBooth(); sounds.close(); });
