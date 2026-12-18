// Fruit harvest minigame (standalone, no server, no login).
// createHarvestGame({ container, config }) → minigame contract (see ../common/minigame.js).
import { THREE, PALETTE, createWorld, fitCamera, ease } from '../common/style.js?v=mg-1';
import { createEmitter } from '../common/minigame.js?v=mg-2';
import { createFx } from '../common/fx.js?v=mg-1';
import { createSounds } from '../common/audio.js?v=mg-1';
import { FRUITS } from './fruits.js?v=mg-2';
import { buildDiorama } from './diorama.js?v=mg-2';

export const DEFAULTS = Object.freeze({
  time: 30,            // seconds
  goal: 15,            // fruits to harvest
  fruits: ['strawberry', 'banana'],
  growTime: .9,        // sprout → full size (s)
  ripenMin: 1.3, ripenMax: 3.0,   // unripe wait before ripening (s)
  regrowMin: .8, regrowMax: 1.8,  // empty spot → next sprout (s)
  comboWindow: 1.2     // seconds between picks that keep a combo going
});

const UNRIPE_SIZE = .74, RIPEN_TIME = .55, PLUCK_TIME = .17, FLIGHT_TIME = .62;
const rand = (a, b) => a + Math.random() * (b - a);

export function createHarvestGame({ container, config = {} }) {
  const cfg = { ...DEFAULTS, ...config };
  cfg.fruits = cfg.fruits.filter(id => FRUITS[id]); if (!cfg.fruits.length) cfg.fruits = [...DEFAULTS.fruits];
  const events = createEmitter(), sounds = createSounds();
  const { renderer, scene, camera } = createWorld(container);
  const fx = createFx(scene, camera);
  const world = buildDiorama(scene, cfg.fruits);
  const { basket } = world;
  const canvas = renderer.domElement; canvas.style.touchAction = 'none';

  // ---------- Camera: fixed 3/4 view, fitted to the screen shape ----------
  const VIEW_DIR = new THREE.Vector3(.2, .66, .78);
  const FIT_TARGET = new THREE.Vector3(0, .9, .7);
  const FIT_POINTS = [[-1.3, 0, 4.1], [1.3, 0, 4.1], [-2.65, 0, 1.4], [-2.6, 1.1, -.4], [2.2, .2, 1.3], [3.2, 3.1, -1.4], [.4, 3.9, -1.9]].map(p => new THREE.Vector3(...p));
  let view = null, width = 1, height = 1;
  const cam = { pos: new THREE.Vector3(), target: new THREE.Vector3(), tween: null };
  function resize() {
    const r = container.getBoundingClientRect(); width = Math.max(1, r.width); height = Math.max(1, r.height);
    renderer.setSize(width, height, false);
    const portrait = height > width;
    // Leave room for the HUD on top (and a little at the bottom).
    view = fitCamera(camera, width / height, FIT_TARGET, VIEW_DIR, FIT_POINTS, portrait ? [.04, .04, .06, .28] : [.08, .08, .06, .2]);
    scene.fog.near = view.distance + 6; scene.fog.far = view.distance + 26;
    if (!cam.tween && state !== 'celebrate' && state !== 'done-success') { cam.pos.copy(view.position); cam.target.copy(view.target); }
  }
  const resizeObserver = new ResizeObserver(resize); resizeObserver.observe(container);

  // ---------- Spots ----------
  const spots = world.spots.map((s, i) => ({ ...s, def: FRUITS[s.type], index: i, state: 'empty', t: 0, wait: 0, dur: 0, model: null, ripeness: 0, wobble: -1, seed: Math.random() * 10 }));
  function sprout(s) {
    s.model = s.def.build(); s.model.setRipeness(0); s.model.root.scale.setScalar(1e-3);
    s.anchor.add(s.model.root); s.state = 'growing'; s.t = 0; s.ripeness = 0; s.wobble = -1;
  }
  function removeModel(s) { if (s.model) { s.model.root.parent?.remove(s.model.root); s.model.dispose(); s.model = null; } }
  function setEmpty(s, wait) { s.state = 'empty'; s.wait = wait; s.t = 0; }
  const fruitScale = s => s.scale * (UNRIPE_SIZE + (1 - UNRIPE_SIZE) * s.ripeness);

  // ---------- Game state ----------
  let state = 'intro';          // intro → countdown → playing → (celebrate → done-success) | done-fail
  let timeLeft = cfg.time, score = 0, combo = 0, maxCombo = 0, lastPick = -10, clock = 0, paused = false, lastTick = -1, countdown = 0;
  const counts = Object.fromEntries(cfg.fruits.map(id => [id, 0]));
  const flights = [], heapItems = [];
  let celebrateT = 0, endSent = false;

  function progress() { events.emit('progress', { score, goal: cfg.goal, timeLeft, combo, counts: { ...counts } }); }
  function screenOf(v) { const p = v.clone().project(camera); return { x: (p.x * .5 + .5) * width, y: (-p.y * .5 + .5) * height }; }
  const worldCenter = s => s.model.root.localToWorld(s.model.center.clone());

  // Attract mode for the intro: fruits grow one by one and ripen, so the garden looks alive.
  function attract() { spots.forEach((s, i) => { removeModel(s); setEmpty(s, .3 + i * .12); }); }

  function harvest(s) {
    s.state = 'pluck'; s.t = 0; sounds.stretch();
    const now = clock;
    combo = now - lastPick <= cfg.comboWindow ? combo + 1 : 1; lastPick = now; maxCombo = Math.max(maxCombo, combo);
    score++; counts[s.type]++;
    const at = screenOf(worldCenter(s));
    events.emit('pick', { fruit: s.type, combo, score, x: at.x, y: at.y });
    if (combo >= 2) { events.emit('combo', { n: combo, x: at.x, y: at.y }); sounds.combo(Math.min(combo, 8)); }
    progress();
    navigator.vibrate?.(12);
    if (score >= cfg.goal && state === 'playing') { state = 'finishing'; celebrateT = 0; }
  }
  function detach(s) {
    const center = worldCenter(s), root = s.model.root, model = s.model;
    scene.attach(root);
    const slotIndex = heapItems.length + flights.length, to = basket.worldSlot(slotIndex);
    const from = root.position.clone(), ctrl = from.clone().lerp(to, .5); ctrl.y = Math.max(from.y, to.y) + 1.6 + from.distanceTo(to) * .25;
    flights.push({ root, model, def: s.def, from, ctrl, to, t: 0, slotIndex, base: s.scale, spin: new THREE.Vector3(rand(-6, 6), rand(-8, 8), rand(-6, 6)) });
    fx.puff(center, 5); fx.sparkle(center, 6 + Math.min(combo, 6), 1 + Math.min(combo, 6) * .08);
    fx.shapes(center, () => s.def.mini(), 3, { size: .2, power: .8, life: .8 });
    if (combo > 0 && combo % 5 === 0) fx.ring(center, 16, 1.2);
    sounds.pop(Math.min(combo, 10)); if (combo >= 3) sounds.sparkle(Math.min(3, combo - 2));
    s.model = null; setEmpty(s, rand(cfg.regrowMin, cfg.regrowMax));
  }
  function land(f) {
    scene.remove(f.root); f.model.dispose();
    const mini = f.def.mini(); const slot = basket.slot(f.slotIndex);
    mini.position.copy(slot); mini.rotation.set(rand(-.5, .5) + (f.def.id === 'banana' ? Math.PI / 2 : 0), rand(0, Math.PI * 2), rand(-.4, .4));
    const size = f.def.id === 'banana' ? .5 : .56; mini.userData.size = size; mini.scale.setScalar(size * .6);
    basket.heap.add(mini); heapItems.push({ obj: mini, t: 0, size });
    basket.bounce(.6); fx.puff(basket.worldSlot(f.slotIndex), 3, PALETTE.milkyCream, .7); sounds.plop();
  }

  // ---------- Input ----------
  function pick(clientX, clientY) {
    sounds.unlock();
    if (state !== 'playing' || paused) return;
    const r = canvas.getBoundingClientRect(), x = clientX - r.left, y = clientY - r.top;
    let best = null, bestScore = Infinity;
    const scale = width / 390;
    for (const s of spots) {
      if (!s.model || !['growing', 'unripe', 'ripening', 'ripe'].includes(s.state)) continue;
      const c = worldCenter(s), sp = screenOf(c);
      const edge = screenOf(c.clone().add(new THREE.Vector3(s.model.radius * fruitScale(s), 0, 0).applyQuaternion(camera.quaternion)));
      const radiusPx = Math.hypot(edge.x - sp.x, edge.y - sp.y), reach = Math.max(30 * Math.min(1.4, scale), radiusPx * 1.25);
      const d = Math.hypot(sp.x - x, sp.y - y); if (d > reach) continue;
      const ripe = s.state === 'ripe' || (s.state === 'ripening' && s.ripeness > .6);
      const score = d / reach * (ripe ? .75 : 1);
      if (score < bestScore) { bestScore = score; best = s; }
    }
    if (!best) return;
    if (best.state === 'ripe' || (best.state === 'ripening' && best.ripeness > .6)) { best.ripeness = 1; best.model.setRipeness(1); harvest(best); }
    else {
      best.wobble = 0; sounds.boing(); navigator.vibrate?.(6);
      const at = screenOf(worldCenter(best)); events.emit('notyet', { fruit: best.type, x: at.x, y: at.y });
    }
  }
  const onPointer = e => { if (e.isPrimary === false && e.pointerType === 'mouse') return; e.preventDefault(); pick(e.clientX, e.clientY); };
  canvas.addEventListener('pointerdown', onPointer);

  // ---------- Update ----------
  function updateSpot(s, dt) {
    const m = s.model;
    switch (s.state) {
      case 'empty':
        if (state === 'countdown' || state === 'finishing' || state === 'celebrate' || state.startsWith('done')) return;
        s.wait -= dt; if (s.wait <= 0) sprout(s); return;
      case 'growing': {
        s.t += dt;
        const k = ease.jelly(s.t * 1.05, 11, 5.2), w = Math.sin(s.t * 17) * Math.exp(-4.5 * s.t);
        const base = s.scale * UNRIPE_SIZE * Math.max(0, k);
        m.root.scale.set(base * (1 - w * .1), base * (1 + w * .16), base * (1 - w * .1));
        if (s.t >= cfg.growTime) { s.state = 'unripe'; s.t = 0; s.dur = rand(cfg.ripenMin, cfg.ripenMax) * (state === 'intro' ? .6 : 1); }
        break;
      }
      case 'unripe':
        s.t += dt; m.root.scale.setScalar(s.scale * UNRIPE_SIZE * (1 + Math.sin(clock * 3 + s.seed) * .012));
        if (s.t >= s.dur) { s.state = 'ripening'; s.t = 0; }
        break;
      case 'ripening': {
        s.t += dt; const k = Math.min(1, s.t / RIPEN_TIME); s.ripeness = ease.inOutCubic(k); m.setRipeness(s.ripeness);
        m.root.scale.setScalar(fruitScale(s) * (1 + Math.sin(Math.PI * k) * .14));
        if (k >= 1) { s.state = 'ripe'; s.t = 0; fx.sparkle(worldCenter(s), 4, .7); }
        break;
      }
      case 'ripe': {
        s.t += dt; const b = Math.sin(clock * 4.2 + s.seed);
        m.root.scale.set(s.scale * (1 - b * .02), s.scale * (1 + b * .035), s.scale * (1 - b * .02));
        m.root.rotation.z = Math.sin(clock * 2.1 + s.seed) * .06;
        m.setGlow(.04 + .04 * (.5 + .5 * Math.sin(clock * 3 + s.seed)));
        break;
      }
      case 'pluck': {
        s.t += dt; const k = Math.min(1, s.t / PLUCK_TIME), st = ease.outCubic(k);
        m.root.scale.set(s.scale * (1 - .16 * st), s.scale * (1 + .38 * st), s.scale * (1 - .16 * st));
        m.root.rotation.z *= .8; m.setGlow(.12 * st);
        if (k >= 1) detach(s);
        return;
      }
    }
    // Wobble for "not ripe yet" taps: a quick damped side-to-side shake.
    if (s.model && s.wobble >= 0) {
      s.wobble += dt; const k = s.wobble;
      s.model.root.rotation.z = Math.sin(k * 30) * Math.exp(-5.5 * k) * .42;
      s.model.root.rotation.x = Math.sin(k * 24 + 1) * Math.exp(-6 * k) * .12;
      if (k > 1) { s.wobble = -1; s.model.root.rotation.set(0, 0, 0); }
    }
  }
  function updateFlights(dt) {
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i]; f.t += dt / FLIGHT_TIME; const k = Math.min(1, f.t), e = ease.inOutCubic(k) * .35 + k * .65, u = 1 - e;
      // Quadratic Bézier arc into the basket, spinning and settling to basket size.
      f.root.position.set(u * u * f.from.x + 2 * u * e * f.ctrl.x + e * e * f.to.x, u * u * f.from.y + 2 * u * e * f.ctrl.y + e * e * f.to.y, u * u * f.from.z + 2 * u * e * f.ctrl.z + e * e * f.to.z);
      f.root.rotation.x += f.spin.x * dt * (1 - k); f.root.rotation.y += f.spin.y * dt * (1 - k); f.root.rotation.z += f.spin.z * dt * (1 - k);
      const squish = 1 + Math.sin(k * Math.PI) * .1, s = THREE.MathUtils.lerp(1, .72, k);
      // Springs back from the pluck stretch, then shrinks a little toward basket size.
      const back = 1 + .3 * Math.exp(-14 * k * FLIGHT_TIME) ;
      f.root.scale.set(f.base * s * squish / Math.sqrt(back), f.base * s / squish * back, f.base * s * squish / Math.sqrt(back));
      if (k >= 1) { flights.splice(i, 1); land(f); }
    }
    for (const h of heapItems) {
      if (h.t > 1) continue; h.t += dt;
      // Jelly settle in the basket.
      const k = ease.jelly(h.t * 1.3, 16, 6), w = Math.sin(h.t * 22) * Math.exp(-7 * h.t);
      h.obj.scale.set(h.size * (.6 + .4 * k) * (1 + w * .12), h.size * (.6 + .4 * k) * (1 - w * .15), h.size * (.6 + .4 * k) * (1 + w * .12));
    }
  }

  function startCelebration() {
    state = 'celebrate'; celebrateT = 0; sounds.success();
    // Unripe leftovers shrink away so the basket is the hero.
    for (const s of spots) if (s.model && s.state !== 'pluck') s.state = 'vanish', s.t = 0;
    // Frame the (grown) basket in the space the result card leaves free.
    const b = basket.root.position, R = 1.45, portrait = height > width;
    const pts = [[-R, 0, -R], [R, 0, -R], [-R, 0, R], [R, 0, R], [-R, 1.9, 0], [R, 1.9, 0], [0, 2.1, -R]].map(([x, y, z]) => new THREE.Vector3(b.x + x, b.y + y, b.z + z));
    const shot = fitCamera(camera, width / height, b.clone().add(new THREE.Vector3(0, .8, 0)), VIEW_DIR.clone().add(new THREE.Vector3(0, -.12, 0)), pts, portrait ? [.04, .04, .98, .3] : [.08, .85, .1, .2]);
    cam.tween = { t: 0, dur: 1.3, fromPos: cam.pos.clone(), fromTarget: cam.target.clone(), toPos: shot.position, toTarget: shot.target };
  }
  function updateCamera(dt) {
    if (cam.tween) {
      const tw = cam.tween; tw.t += dt; const k = ease.inOutCubic(Math.min(1, tw.t / tw.dur));
      cam.pos.lerpVectors(tw.fromPos, tw.toPos, k); cam.target.lerpVectors(tw.fromTarget, tw.toTarget, k);
      if (tw.t >= tw.dur) cam.tween = null;
    }
    camera.position.copy(cam.pos); camera.lookAt(cam.target);
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!paused) {
      clock += dt;
      if (state === 'countdown') {
        countdown -= dt; const n = Math.ceil(countdown);
        if (n !== lastTick) { lastTick = n; if (n >= 0) { events.emit('countdown', n); sounds.count(n); } }
        if (countdown <= 0) {
          state = 'playing'; lastTick = -1; events.emit('start', { time: cfg.time, goal: cfg.goal });
          // Fruit sprouts one after another, in a shuffled order across both plants.
          const order = spots.map((s, i) => i).sort(() => Math.random() - .5);
          order.forEach((idx, k) => setEmpty(spots[idx], .05 + k * .14));
        }
      }
      if (state === 'playing') {
        timeLeft = Math.max(0, timeLeft - dt);
        const sec = Math.ceil(timeLeft);
        if (sec !== lastTick) { lastTick = sec; progress(); if (sec <= 5 && sec > 0) sounds.tick(sec <= 3); }
        if (timeLeft <= 0) {
          state = 'done-fail'; sounds.fail();
          events.emit('end', result(false));
        }
      }
      if (state === 'finishing') { celebrateT += dt; if (!flights.length && celebrateT > .35) startCelebration(); }
      if (state === 'celebrate' || state === 'done-success') {
        celebrateT += dt;
        basket.root.rotation.y += dt * .45;
        const hero = THREE.MathUtils.clamp((celebrateT - .4) / .8, 0, 1);
        const sc = (basket.root.userData.size || 1) * (1 + ease.outBack(hero) * .22); basket.root.scale.setScalar(sc);
        if (celebrateT > .5 && celebrateT < 2.6 && Math.floor(celebrateT / .22) !== Math.floor((celebrateT - dt) / .22)) {
          const top = basket.root.position.clone().add(new THREE.Vector3(0, 1.2, 0));
          const ids = cfg.fruits;
          fx.shapes(top, i => FRUITS[ids[(i + Math.floor(celebrateT * 10)) % ids.length]].mini(), 3, { power: 1.1, size: .32, life: 1.4, spread: 1.6 });
          fx.sparkle(top, 6, 1.2);
        }
        if (celebrateT > .5 && celebrateT - dt <= .5) fx.ring(basket.root.position.clone().add(new THREE.Vector3(0, 1, 0)), 20, 1.6);
        if (state === 'celebrate' && celebrateT > 1.6) { state = 'done-success'; if (!endSent) { endSent = true; events.emit('end', result(true)); } }
      }
      for (const s of spots) {
        if (s.state === 'vanish') { s.t += dt; const k = Math.min(1, s.t / .3); s.model.root.scale.multiplyScalar(1 - k * .5); if (k >= 1) { removeModel(s); s.state = 'gone'; } continue; }
        if (s.state !== 'gone') updateSpot(s, dt);
      }
      updateFlights(dt);
      world.update(dt, clock);
      fx.update(dt);
    }
    updateCamera(dt);
    renderer.render(scene, camera);
  }

  function result(success) {
    return { game: 'harvest', success, score, goal: cfg.goal, timeLeft: Math.round(timeLeft * 10) / 10, time: cfg.time, details: { counts: { ...counts }, maxCombo } };
  }

  function reset() {
    flights.splice(0).forEach(f => { scene.remove(f.root); f.model.dispose(); });
    heapItems.length = 0; basket.reset(); fx.clear();
    basket.root.rotation.y = 0; basket.root.scale.setScalar(basket.root.userData.size || 1);
    timeLeft = cfg.time; score = 0; combo = 0; maxCombo = 0; lastPick = -10; endSent = false; celebrateT = 0;
    for (const id of cfg.fruits) counts[id] = 0;
    cam.tween = view ? { t: 0, dur: .7, fromPos: cam.pos.clone(), fromTarget: cam.target.clone(), toPos: view.position.clone(), toTarget: view.target.clone() } : null;
  }

  // Fruit icons rendered from the real 3D models (for the HUD and result card).
  const iconCache = new Map();
  function icon(id, ripe = true, size = 160) {
    const key = id + ripe + size; if (iconCache.has(key)) return iconCache.get(key);
    const def = FRUITS[id], s = new THREE.Scene(), holder = new THREE.Group(); s.add(holder);
    s.add(new THREE.HemisphereLight('#fff7f0', '#e7d3ea', 1.7)); const d = new THREE.DirectionalLight('#fff1e2', 2.2); d.position.set(2, 4, 5); s.add(d);
    let model = null, obj;
    if (ripe) obj = def.mini(); else { model = def.build(); model.setRipeness(0); obj = model.root; }
    holder.add(obj); holder.rotation.set(id === 'banana' ? .3 : .25, id === 'banana' ? .2 : .4, id === 'banana' ? -.6 : 0);
    const box = new THREE.Box3().setFromObject(holder), c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
    holder.position.sub(c);
    const ic = new THREE.PerspectiveCamera(30, 1, .01, 50); ic.position.set(0, 0, r / Math.tan(THREE.MathUtils.degToRad(15)) * .82); ic.lookAt(0, 0, 0);
    const rt = new THREE.WebGLRenderTarget(size, size, { samples: 4, colorSpace: THREE.SRGBColorSpace });
    const prevTarget = renderer.getRenderTarget(), prevClear = renderer.getClearAlpha();
    renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(s, ic);
    const px = new Uint8Array(size * size * 4); renderer.readRenderTargetPixels(rt, 0, 0, size, size, px);
    renderer.setRenderTarget(prevTarget); renderer.setClearAlpha(prevClear); rt.dispose(); model?.dispose();
    const c2 = document.createElement('canvas'); c2.width = c2.height = size; const g = c2.getContext('2d'), img = g.createImageData(size, size);
    for (let y = 0; y < size; y++) img.data.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
    g.putImageData(img, 0, 0); const url = c2.toDataURL('image/png'); iconCache.set(key, url); return url;
  }

  const onVisibility = () => { if (document.hidden) api.pause(); else api.resume(); };
  document.addEventListener('visibilitychange', onVisibility);

  resize(); attract();
  renderer.setAnimationLoop(frame);

  const api = {
    on: events.on, config: cfg, fruits: cfg.fruits.map(id => ({ id, name: FRUITS[id].name })),
    icon,
    get state() { return state; },
    get score() { return score; },
    start() {
      sounds.unlock(); if (state !== 'intro' && !state.startsWith('done')) return;
      reset();
      // Clear the garden (fruits shrink away), count down, then everything sprouts again.
      for (const s of spots) if (s.model) s.state = 'vanish', s.t = 0; else s.state = 'empty';
      state = 'countdown'; countdown = 3; lastTick = -1; progress();
      setTimeout(() => spots.forEach(s => { if (s.state === 'gone') s.state = 'empty', s.wait = 99; }), 400);
      sounds.start();
    },
    restart() { this.start(); },
    pause() { paused = true; },
    resume() { last = performance.now(); paused = false; },
    // Test hook: harvest the first ripe fruit (used by automated tests only).
    _debug: { spots, pickRipe() { const s = spots.find(x => x.state === 'ripe'); if (s) { const p = screenOf(worldCenter(s)), r = canvas.getBoundingClientRect(); pick(p.x + r.left, p.y + r.top); return true; } return false; }, pickUnripe() { const s = spots.find(x => x.state === 'unripe'); if (s) { const p = screenOf(worldCenter(s)), r = canvas.getBoundingClientRect(); pick(p.x + r.left, p.y + r.top); return true; } return false; } },
    sounds,
    destroy() {
      renderer.setAnimationLoop(null); resizeObserver.disconnect(); canvas.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('visibilitychange', onVisibility);
      scene.traverse(o => { o.geometry?.dispose?.(); });
      renderer.dispose(); canvas.remove();
    }
  };
  return api;
}
