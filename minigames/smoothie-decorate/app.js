// Smoothie decoration: screen flow, gestures, steps, undo/redo, saving and the photo screen.
import * as THREE from '../../vendor/three.module.min.js';
import { SMOOTHIES, CUPS, CREAMS, TOPPINGS, STRAWS, ACCESSORIES, SYRUPS, BACKDROPS, STEPS, LIMITS, byId } from './items.js?v=sm-1';
import { History, createDesign, sanitize, sanitizeBlend, serialize, summarize, resolveSpot, cleanName, uid, STORAGE_KEY, RESULT_KEY, BLEND_KEY } from './design.js?v=sm-1';
import { Stage } from './stage.js?v=sm-1';
import { CUP, buildCup, buildLiquid, liquidTexture, buildTopping, buildStraw, buildAccessory, sprinkleGeometry, clay } from './models.js?v=sm-1';
import * as sfx from './sound.js?v=sm-1';

const $ = s => document.querySelector(s);
const app = $('#app'), canvas = $('#stage');

// ---- state --------------------------------------------------------------------------
const ui = { step: 'smoothie', cream: 'vanilla', topping: null, syrup: 'strawberry', visited: new Set(['smoothie']) };
const blend = readBlend();
let saved = null;
try { saved = localStorage.getItem(STORAGE_KEY); } catch {}
const history = new History(saved ? sanitize(saved) : createDesign(blend ? { smoothie: blend.base, blend } : {}));
const stage = new Stage(canvas, { onToast: toast, onCream: stroke => { if (!dispatch({ type: 'addCream', stroke })) stage.apply(history.now); } });
const thumbs = {};

function readBlend() {
  // Result of the smoothie-making content: ?blend=<json> or localStorage BLEND_KEY.
  try {
    const q = new URLSearchParams(location.search).get('blend');
    if (q) return sanitizeBlend(JSON.parse(q));
    return sanitizeBlend(JSON.parse(localStorage.getItem(BLEND_KEY) || 'null'));
  } catch { return null; }
}

function dispatch(action) {
  const ok = history.apply(action);
  if (ok) commit();
  return ok;
}
function commit(animate = true) {
  stage.apply(history.now, { animate });
  renderItems(); renderTop();
  clearTimeout(commit.t); commit.t = setTimeout(save, 350);
}
function save() { try { localStorage.setItem(STORAGE_KEY, serialize(history.now)); } catch {} }

// ---- top bar -------------------------------------------------------------------------
$('#undo').onclick = () => { if (history.undo()) { sfx.whoosh(); commit(); } };
$('#redo').onclick = () => { if (history.redo()) { sfx.pop(1.1); commit(); } };
$('#reset').onclick = () => $('#confirm').showModal();
$('#confirm [data-close]').onclick = () => $('#confirm').close();
$('#confirm-yes').onclick = () => { $('#confirm').close(); stage.resetSwirl(); stage.select(null); dispatch({ type: 'reset' }); toast('처음부터 다시 꾸며요'); };
$('#sound').onclick = () => { const on = !sfx.enabled(); sfx.setEnabled(on); $('#sound').setAttribute('aria-pressed', on); $('#sound').setAttribute('aria-label', on ? '소리 끄기' : '소리 켜기'); };
$('#done').onclick = () => openPhoto();
$('#clear-cream').onclick = () => { stage.resetSwirl(); if (dispatch({ type: 'clearCream' })) { sfx.whoosh(); toast('크림을 지웠어요. 다시 짜 볼까요?'); } };
$('#clear-syrup').onclick = () => { if (dispatch({ type: 'clearSyrup' })) sfx.whoosh(); };
$('#clear-toppings').onclick = () => { stage.select(null); if (dispatch({ type: 'clearToppings' })) sfx.whoosh(); };

function renderTop() {
  const d = history.now;
  $('#undo').disabled = !history.canUndo; $('#redo').disabled = !history.canRedo;
  $('#clear-cream').disabled = !d.creams.length; $('#clear-syrup').disabled = !d.syrups.length; $('#clear-toppings').disabled = !d.toppings.length && !d.sprinkles.length;
  const i = STEPS.findIndex(s => s.id === ui.step);
  $('#step-title').innerHTML = `<span>STEP ${i + 1}</span>${STEPS[i].name}`;
  document.querySelectorAll('.step').forEach(b => b.classList.toggle('done', stepDone(b.dataset.step)));
}
function stepDone(id) {
  const d = history.now;
  return { smoothie: ui.visited.has('smoothie'), cup: d.cup !== 'clear' || ui.visited.has('cup'), cream: d.creams.length > 0, topping: d.toppings.length + d.sprinkles.length > 0, straw: !!d.straw, syrup: d.syrups.length > 0, deco: d.accessories.length > 0 }[id] && id !== ui.step;
}

// ---- steps & item cards -----------------------------------------------------------------
const stepsEl = $('#steps'), itemsEl = $('#items');
STEPS.forEach((s, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'step'; b.dataset.step = s.id; b.setAttribute('role', 'tab');
  b.innerHTML = `<b><span>${i + 1}</span></b>${s.name}`;
  b.onclick = () => setStep(s.id);
  stepsEl.append(b);
});

function setStep(id) {
  if (stage.piping) stage.endCream();
  ui.step = id; ui.visited.add(id); app.dataset.step = id;
  stepsEl.querySelectorAll('.step').forEach(b => b.setAttribute('aria-selected', b.dataset.step === id));
  stepsEl.querySelector(`[data-step="${id}"]`).scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
  if (id !== 'topping') { stage.select(null); ui.topping = null; }
  makeThumbs(id);
  stage.focus(id);
  if (id === 'cream') stage.setNozzleColor(ui.cream);
  hint(STEPS.find(s => s.id === id).hint);
  itemsEl.scrollLeft = 0;
  renderItems(); renderTop();
  if (app.dataset.mode === 'edit') layout();
}

function card({ key, label, selected, badge, onTap, thumb, isNew }) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'card'; b.dataset.key = key; b.setAttribute('role', 'option');
  b.setAttribute('aria-selected', !!selected);
  const t = document.createElement('span'); t.className = 'thumb';
  if (thumb instanceof Node) t.append(thumb); else if (thumbs[key]) { const img = new Image(); img.src = thumbs[key]; img.alt = ''; t.append(img); } else t.classList.add('empty');
  if (badge) t.insertAdjacentHTML('beforeend', `<i class="badge">${badge}</i>`);
  if (isNew) t.insertAdjacentHTML('beforeend', `<i class="new">MY</i>`);
  b.append(t); b.insertAdjacentHTML('beforeend', `<span class="label">${label}</span>`);
  if (onTap) b.onclick = onTap;
  return b;
}
const groupLabel = text => Object.assign(document.createElement('span'), { className: 'group-label', textContent: text });
const swatch = color => { const s = document.createElement('span'); s.className = 'swatch-thumb'; s.style.background = `radial-gradient(circle at 35% 30%, #fff8, transparent 40%), ${color}`; return s; };

function renderItems() {
  const d = history.now, list = [];
  const left = itemsEl.scrollLeft;
  switch (ui.step) {
    case 'smoothie':
      if (blend) list.push(card({ key: 'smoothie:blend', label: blend.name || '내가 만든 스무디', isNew: true, selected: !!d.blend, thumb: swatch(blend.colors[0] || byId(SMOOTHIES, blend.base).base), onTap: () => dispatch({ type: 'smoothie', id: blend.base, blend }) }));
      for (const s of SMOOTHIES) list.push(card({ key: 'smoothie:' + s.id, label: s.name, selected: !d.blend && d.smoothie === s.id, onTap: () => dispatch({ type: 'smoothie', id: s.id }) }));
      break;
    case 'cup':
      for (const c of CUPS) list.push(card({ key: 'cup:' + c.id, label: c.name, selected: d.cup === c.id, onTap: () => dispatch({ type: 'cup', id: c.id }) }));
      break;
    case 'cream':
      for (const c of CREAMS) list.push(card({ key: 'cream:' + c.id, label: c.name, selected: ui.cream === c.id, onTap: () => { ui.cream = c.id; stage.setNozzleColor(c.id); sfx.pop(1.2); renderItems(); } }));
      break;
    case 'topping': {
      let group = null;
      const tally = {}; for (const t of d.toppings) tally[t.type] = (tally[t.type] || 0) + 1;
      const spr = d.sprinkles.reduce((n, b) => n + b.pts.length / 4, 0); if (spr) tally.sprinkles = spr > 99 ? '99+' : spr;
      for (const t of TOPPINGS) {
        if (t.group !== group) { group = t.group; list.push(groupLabel(group === 'fruit' ? '과일' : '디저트')); }
        const c = card({ key: 'topping:' + t.id, label: t.name, selected: ui.topping === t.id, badge: tally[t.id] });
        toppingCard(c, t); list.push(c);
      }
      break;
    }
    case 'straw':
      list.push(card({ key: 'straw:none', label: '없음', selected: !d.straw, onTap: () => dispatch({ type: 'straw', id: null }) }));
      for (const s of STRAWS) list.push(card({ key: 'straw:' + s.id, label: s.name, selected: d.straw === s.id, onTap: () => dispatch({ type: 'straw', id: s.id }) }));
      break;
    case 'syrup':
      for (const s of SYRUPS) list.push(card({ key: 'syrup:' + s.id, label: s.name, selected: ui.syrup === s.id, onTap: () => { ui.syrup = s.id; sfx.pop(1.15); renderItems(); if (!history.now.creams.length) toast('크림을 먼저 짜면 더 예뻐요. 스무디 위에도 뿌릴 수 있어요'); } }));
      break;
    case 'deco':
      for (const a of ACCESSORIES) list.push(card({ key: 'deco:' + a.id, label: a.name, selected: d.accessories.includes(a.id), onTap: () => dispatch({ type: 'accessory', id: a.id }) }));
      break;
  }
  itemsEl.replaceChildren(...list);
  itemsEl.scrollLeft = left;
}

// ---- toppings: tap to add, drag from the tray to drop exactly ------------------------------------
function toppingCard(el, t) {
  let start = null, dragging = false, ghost = null;
  el.addEventListener('pointerdown', e => { sfx.unlock(); start = { x: e.clientX, y: e.clientY, id: e.pointerId }; dragging = false; try { el.setPointerCapture(e.pointerId); } catch {} });
  el.addEventListener('pointermove', e => {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (!dragging && (dy < -12 && Math.abs(dy) > Math.abs(dx))) {
      dragging = true;
      ghost = Object.assign(new Image(), { src: thumbs['topping:' + t.id] || '', className: 'drag-ghost', alt: '' }); document.body.append(ghost);
      ui.topping = t.id; renderArm();
    }
    if (dragging) {
      ghost.style.left = e.clientX + 'px'; ghost.style.top = (e.clientY - 34) + 'px';
      const at = stage.hitSurface(e.clientX, e.clientY - 34);
      ghost.style.opacity = at ? 0.25 : 1;
      if (t.mode !== 'spray') stage.preview(t.id, at);
    }
  });
  const end = e => {
    if (!start || e.pointerId !== start.id) return;
    const wasDrag = dragging; start = null; dragging = false; ghost?.remove(); ghost = null; stage.preview(t.id, null);
    if (e.type === 'pointercancel') return;
    if (wasDrag) {
      const at = stage.hitSurface(e.clientX, e.clientY - 34);
      if (!at) return toast('컵 위에 놓아 주세요');
      if (t.mode === 'spray') sprinkleBurst(at); else placeTopping(t.id, at);
    } else {
      // tap: add one in a nice free spot (and keep it armed for tapping on the cup)
      ui.topping = t.id; renderArm();
      if (t.mode === 'spray') { sprinkleBurst(null); hint('크림 위를 문지르면 스프링클이 뿌려져요'); }
      else { const s = stage.freeSpot(t.radius); placeTopping(t.id, s); hint('컵 위를 톡 누르면 그 자리에 하나 더 올라가요'); }
    }
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
}
function renderArm() { itemsEl.querySelectorAll('.card').forEach(c => c.setAttribute('aria-selected', c.dataset.key === 'topping:' + ui.topping)); }

function placeTopping(type, at) {
  const item = byId(TOPPINGS, type);
  if (history.now.toppings.length >= LIMITS.toppings) return toast('토핑은 ' + LIMITS.toppings + '개까지 올릴 수 있어요');
  const spot = resolveSpot(at.x, at.z, item.radius, stage.obstacles());
  if (!spot.ok) return toast('자리가 꽉 찼어요. 다른 곳에 올려 볼까요?');
  const id = uid('t');
  dispatch({ type: 'addTopping', item: { id, type, x: spot.x, z: spot.z, yaw: stage.defaultYaw(type), tilt: 0 } });
  return id;
}
function sprinkleBurst(at) {
  const spot = at || stage.freeSpot(0.12);
  if (!stage.beginSpray(spot)) return;
  stage.sprayBurst(spot, 24);
  const batch = stage.endSpray();
  if (batch) dispatch({ type: 'addSprinkles', batch });
}

// selected piece tools
const pieceTools = $('#piece-tools');
$('#piece-rotate').onclick = () => { const t = history.now.toppings.find(t => t.id === stage.selected); if (t) { sfx.pop(1.3); dispatch({ type: 'updateTopping', id: t.id, patch: { yaw: t.yaw + Math.PI / 4 } }); } };
$('#piece-delete').onclick = () => { const id = stage.selected; if (id) { stage.select(null); sfx.whoosh(); dispatch({ type: 'removeTopping', id }); } };
function trackPieceTools() {
  const id = stage.selected, e = id && stage.toppings.get(id);
  if (!e || app.dataset.mode !== 'edit') pieceTools.hidden = true;
  else {
    const p = stage.toScreen({ x: e.obj.position.x, y: e.obj.position.y + 0.22, z: e.obj.position.z });
    pieceTools.hidden = false; pieceTools.style.left = p.x + 'px'; pieceTools.style.top = Math.max(110, p.y) + 'px';
  }
  requestAnimationFrame(trackPieceTools);
}

// ---- canvas gestures ---------------------------------------------------------------------------
const pointers = new Map();
let g = null, pinch = null;

canvas.addEventListener('pointerdown', e => {
  sfx.unlock();
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) { finishGesture(null); const [a, b] = [...pointers.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) }; return; }
  if (pointers.size > 2 || app.dataset.mode !== 'edit') { g = { kind: 'rotate', x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, id: e.pointerId, moved: 0 }; return; }
  g = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, moved: 0, kind: 'rotate', t0: performance.now() };
  const hit = stage.hitSurface(e.clientX, e.clientY);
  if (ui.step === 'cream' && hit) { g.kind = 'cream-wait'; g.hit = hit; g.timer = setTimeout(() => { if (g?.kind === 'cream-wait') startCream(g.hit); }, 170); }
  else if (ui.step === 'topping') {
    const tid = stage.hitTopping(e.clientX, e.clientY);
    const armed = ui.topping && byId(TOPPINGS, ui.topping);
    if (tid) { stage.select(tid); g.kind = 'piece-wait'; g.tid = tid; sfx.pop(1.4); }
    else if (armed && armed.mode === 'spray' && hit) { if (stage.beginSpray(hit)) g.kind = 'spray'; }
    else if (armed && hit) { g.kind = 'place'; g.hit = hit; }
  } else if (ui.step === 'syrup' && hit) { if (stage.beginSyrup(ui.syrup, hit)) g.kind = 'syrup'; }
});

function startCream(at) { if (stage.beginCream(ui.cream, 'drag', at)) { g.kind = 'cream'; stage.resetSwirl(); } else g.kind = 'none'; }

canvas.addEventListener('pointermove', e => {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && pointers.size >= 2) { const [a, b] = [...pointers.values()], d = Math.hypot(a.x - b.x, a.y - b.y); stage.zoomBy(pinch.d / d); pinch.d = d; return; }
  if (!g || g.id !== e.pointerId) return;
  const dx = e.clientX - g.x, dy = e.clientY - g.y; g.x = e.clientX; g.y = e.clientY;
  g.moved = Math.max(g.moved, Math.hypot(e.clientX - g.x0, e.clientY - g.y0));
  const surface = () => stage.hitSurface(e.clientX, e.clientY);
  switch (g.kind) {
    case 'rotate': stage.rotateBy(dx, dy); break;
    case 'cream-wait': if (g.moved > 6) { clearTimeout(g.timer); startCream(g.hit); if (stage.piping) stage.moveCream(stage.planePoint(e.clientX, e.clientY, stage.piping.planeY)); } break;
    case 'cream': if (stage.piping) stage.moveCream(stage.planePoint(e.clientX, e.clientY, stage.piping.planeY)); break;
    case 'piece-wait': if (g.moved > 6) g.kind = 'piece-move'; break;
    case 'piece-move': { const at = surface(); if (at) { stage.livePose(g.tid, at.x, at.z); g.at = at; } break; }
    case 'place': { const at = surface(); if (g.moved > 6) stage.preview(ui.topping, at); g.hit = at; break; }
    case 'spray': stage.moveSpray(surface()); break;
    case 'syrup': stage.moveSyrup(surface()); break;
  }
});

function finishGesture(e) {
  if (!g) return;
  const cur = g; g = null; clearTimeout(cur.timer);
  switch (cur.kind) {
    case 'cream-wait': stage.placeNozzle(cur.hit.x, cur.hit.z, true); stage.resetSwirl(); sfx.pop(1.3); hint('노즐을 옮겼어요. 꾹 버튼을 누르고 있으면 여기서 크림이 돌돌 쌓여요'); break;
    case 'cream': stage.endCream(); break;
    case 'piece-move': {
      const t = history.now.toppings.find(t => t.id === cur.tid);
      if (t && cur.at) {
        const item = byId(TOPPINGS, t.type), spot = resolveSpot(cur.at.x, cur.at.z, item.radius, stage.obstacles(t.id));
        if (spot.ok) { sfx.pop(1); dispatch({ type: 'updateTopping', id: t.id, patch: { x: spot.x, z: spot.z } }); }
        else { toast('자리가 꽉 찼어요'); stage.apply(history.now); stage.livePose(t.id, t.x, t.z); stage.poseTopping(stage.toppings.get(t.id)); }
      }
      break;
    }
    case 'place': stage.preview(ui.topping, null); if (cur.hit && e) placeTopping(ui.topping, cur.hit); break;
    case 'spray': { const b = stage.endSpray(); if (b) dispatch({ type: 'addSprinkles', batch: b }); break; }
    case 'syrup': { const s = stage.endSyrup(); if (s) dispatch({ type: 'addSyrup', stroke: s }); break; }
    case 'rotate': if (cur.moved < 6 && ui.step === 'topping' && e) stage.select(null); break;
  }
}
const up = e => {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  if (g && g.id === e.pointerId) finishGesture(e.type === 'pointercancel' ? null : e);
};
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
canvas.addEventListener('wheel', e => { e.preventDefault(); stage.zoomBy(Math.exp(e.deltaY * 0.0012)); }, { passive: false });
canvas.addEventListener('contextmenu', e => e.preventDefault());

// hold-to-squeeze button: classic swirl around the nozzle
const squeeze = $('#squeeze');
squeeze.addEventListener('pointerdown', e => { e.preventDefault(); sfx.unlock(); squeeze.setPointerCapture(e.pointerId); if (stage.beginCream(ui.cream, 'swirl')) squeeze.classList.add('on'); });
const release = () => { squeeze.classList.remove('on'); stage.endCream(); };
squeeze.addEventListener('pointerup', release); squeeze.addEventListener('pointercancel', release); squeeze.addEventListener('lostpointercapture', release);
squeeze.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => {
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'Space' && ui.step === 'cream' && !e.repeat) { e.preventDefault(); if (stage.beginCream(ui.cream, 'swirl')) squeeze.classList.add('on'); }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); (e.shiftKey ? $('#redo') : $('#undo')).click(); }
  if ((e.key === 'Delete' || e.key === 'Backspace') && stage.selected) $('#piece-delete').click();
});
addEventListener('keyup', e => { if (e.code === 'Space') release(); });

// ---- photo screen -------------------------------------------------------------------------------
const nameInput = $('#name'), backdropsEl = $('#backdrops');
for (const b of BACKDROPS) {
  const s = document.createElement('button'); s.type = 'button'; s.className = 'swatch'; s.dataset.id = b.id; s.title = b.name; s.setAttribute('aria-label', b.name + ' 배경');
  s.style.background = b.id === 'shop' ? 'repeating-linear-gradient(90deg,#ffb9cf 0 6px,#fff 6px 12px)' : `linear-gradient(${b.top}, ${b.bottom})`;
  s.onclick = () => { dispatch({ type: 'meta', patch: { backdrop: b.id } }); stage.setBackdrop(b.id); renderPhoto(); sfx.pop(1.2); };
  backdropsEl.append(s);
}
nameInput.addEventListener('input', () => dispatch({ type: 'meta', patch: { name: cleanName(nameInput.value) } }));
nameInput.addEventListener('keydown', e => { if (e.key === 'Enter') nameInput.blur(); });
$('#logo').addEventListener('change', e => dispatch({ type: 'meta', patch: { logo: e.target.checked } }));
function renderPhoto() {
  const d = history.now;
  backdropsEl.querySelectorAll('.swatch').forEach(s => s.setAttribute('aria-pressed', s.dataset.id === d.backdrop));
  if (document.activeElement !== nameInput) nameInput.value = d.name;
  $('#logo').checked = d.logo;
}
function openPhoto() {
  if (stage.piping) stage.endCream();
  const d = history.now;
  if (!d.creams.length && !d.toppings.length && !d.straw) toast('조금 더 꾸며 볼까요? 그래도 사진은 찍을 수 있어요');
  app.dataset.mode = 'photo'; stage.select(null);
  stage.setInsets(64, $('.photo-panel').offsetHeight + 8);
  stage.setShowcase(true, d.backdrop);
  renderPhoto();
  publish('complete');
}
function closePhoto() {
  app.dataset.mode = 'edit'; stage.setShowcase(false); layout(); stage.focus(ui.step);
}
$('#back').onclick = closePhoto; $('#again').onclick = closePhoto;
$('#save').onclick = async () => {
  const d = history.now, btn = $('#save'); btn.disabled = true;
  try {
    const shot = stage.snapshot({ name: d.name, logo: d.logo, backdrop: d.backdrop });
    const blob = await new Promise(r => shot.toBlob(r, 'image/png'));
    const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const file = new File([blob], `smoothie-${day}.png`, { type: 'image/png' });
    window.__lastShot = { width: shot.width, height: shot.height, size: blob.size, type: blob.type };
    publish('saved');
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: d.name || '나의 스무디' }); toast('저장·공유 창을 열었어요'); return; } catch (err) { if (err.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('이미지를 저장했어요 💗');
  } finally { btn.disabled = false; }
};

// Hand the result to whatever opened this page (another content, an iframe host or the game later).
function publish(kind) {
  const d = history.now, payload = { type: 'smoothie-decoration:' + kind, summary: summarize(d), design: JSON.parse(serialize(d)) };
  try { localStorage.setItem(RESULT_KEY, JSON.stringify({ ...payload, savedAt: Date.now() })); } catch {}
  try { if (window.parent !== window) window.parent.postMessage(payload, '*'); if (window.opener) window.opener.postMessage(payload, '*'); } catch {}
  dispatchEvent(new CustomEvent('smoothie:' + kind, { detail: payload }));
}

// ---- thumbnails (rendered lazily per step with the real models) --------------------------------
function makeThumbs(step) {
  if (makeThumbs.done?.has(step)) return; (makeThumbs.done ||= new Set()).add(step);
  const cupWith = (cupItem, sm, blendColors) => {
    const g = new THREE.Group(), liq = buildLiquid(); liq.material.map = liquidTexture(sm, blendColors); g.add(liq, buildCup(cupItem)); return g;
  };
  const jobs = {};
  if (step === 'smoothie') for (const s of SMOOTHIES) jobs['smoothie:' + s.id] = () => ({ object: cupWith(CUPS[0], s), height: 1.32, center: 0.76, pitch: 0.28 });
  if (step === 'cup') for (const c of CUPS) jobs['cup:' + c.id] = () => ({ object: cupWith(c, byId(SMOOTHIES, history.now.smoothie), history.now.blend), height: 1.32, center: 0.76, pitch: 0.28 });
  if (step === 'cream') for (const c of CREAMS) jobs['cream:' + c.id] = () => ({ object: stage.creamThumb(c.id), height: 0.5, center: 0.2, pitch: 0.5 });
  if (step === 'topping') for (const t of TOPPINGS) jobs['topping:' + t.id] = () => {
    if (t.mode === 'spray') {
      const grp = new THREE.Group();
      for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(sprinkleGeometry(), clay(t.colors[i % t.colors.length], { roughness: 0.35, clearcoat: 0.6 })); m.position.set(Math.cos(i * 2.4) * 0.05 * Math.sqrt(i / 2), 0.01 + (i % 3) * 0.004, Math.sin(i * 2.4) * 0.05 * Math.sqrt(i / 2)); m.rotation.y = i * 1.3; grp.add(m); }
      return { object: grp, height: 0.16, center: 0.01, pitch: 0.75 };
    }
    return { object: buildTopping(t, 'thumb' + t.id), height: 0.24, center: 0.12, pitch: 0.4 };
  };
  if (step === 'straw') for (const s of STRAWS) jobs['straw:' + s.id] = () => { const o = buildStraw(s, 0.75); o.rotation.z = -0.5; o.position.set(-0.25, -0.05, 0); return { object: o, height: 0.68, center: 0.55, pitch: 0.2 }; };
  if (step === 'deco') for (const a of ACCESSORIES) jobs['deco:' + a.id] = () => {
    const grp = new THREE.Group(); grp.add(buildCup(CUPS[0]), buildAccessory(a));
    return a.model === 'ribbon' ? { object: grp, height: 0.62, center: 1.0, pitch: 0.12 } : (grp.rotation.y = -0.55 * (a.model === 'fruitCharm' ? 1 : -1), { object: grp, height: 0.5, center: 1.36, pitch: 0.2 });
  };
  if (step === 'syrup') for (const s of SYRUPS) thumbs['syrup:' + s.id] = syrupThumb(s);
  if (Object.keys(jobs).length) Object.assign(thumbs, stage.thumbnails(jobs));
}
function syrupThumb(s) {
  const c = document.createElement('canvas'); c.width = c.height = 140; const x = c.getContext('2d');
  if (s.kind === 'pearl') {
    [[52, 62, 16], [84, 50, 12], [78, 86, 18], [46, 96, 10], [104, 80, 9]].forEach(([px, py, r]) => {
      const g = x.createRadialGradient(px - r * 0.4, py - r * 0.4, 1, px, py, r); g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#ffe6f4'); g.addColorStop(0.8, '#e2dcff'); g.addColorStop(1, '#ffd2e6');
      x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill();
    });
  } else {
    x.strokeStyle = s.color; x.lineWidth = 12; x.lineCap = 'round'; x.beginPath(); x.moveTo(22, 52);
    x.bezierCurveTo(50, 20, 60, 100, 82, 66); x.bezierCurveTo(98, 42, 112, 70, 120, 92); x.stroke();
    x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 3; x.beginPath(); x.moveTo(26, 47); x.bezierCurveTo(50, 18, 58, 92, 80, 60); x.stroke();
    x.fillStyle = s.color; x.beginPath(); x.ellipse(70, 104, 8, 12, 0, 0, 7); x.fill();
  }
  return c.toDataURL();
}

// ---- toast / hint / layout -----------------------------------------------------------------------
function toast(text) { const t = $('#toast'); t.textContent = text; t.classList.add('show'); $('#hint').classList.add('muted'); clearTimeout(toast.t); toast.t = setTimeout(() => { t.classList.remove('show'); $('#hint').classList.remove('muted'); }, 2200); }
function hint(text) { const h = $('#hint'); h.textContent = text; }
function layout() {
  const sheet = $('.sheet').getBoundingClientRect();
  stage.setInsets(100, innerHeight - sheet.top + (ui.step === 'cream' ? 100 : 50));
}
addEventListener('resize', () => { if (app.dataset.mode === 'edit') layout(); else stage.setInsets(64, $('.photo-panel').offsetHeight + 8); });

// ---- other contents can read or load results ----------------------------------------------------
window.SmoothieDeco = {
  get design() { return JSON.parse(serialize(history.now)); },
  summary: () => summarize(history.now),
  load(design) { history.replace(sanitize(design)); commit(false); },
  storageKeys: { work: STORAGE_KEY, result: RESULT_KEY, blendInput: BLEND_KEY }
};
window.__smoothie = { stage, history, ui, dispatch, setStep, placeTopping, thumbs };

// ---- start ----------------------------------------------------------------------------------------
stage.apply(history.now, { animate: false });
if (blend && !saved) toast('만들어 둔 스무디를 불러왔어요');
setStep('smoothie');
layout();
requestAnimationFrame(() => { layout(); requestAnimationFrame(() => $('#loading').classList.add('hide')); });
trackPieceTools();
