// The 3D layer: a transparent WebGL canvas with the game's own plush character(s) on it.
// Pose deltas from the retargeter are applied on top of each character's standing idle every
// frame (character.animate restores the bind pose first, so nothing accumulates).
// Up to MAX_ACTORS characters: one per person in front of the camera (friends mode).
import * as THREE from '../vendor/three.module.min.js';
import { prepareFaceTexture } from '../character.js?v=rpg-60';

const damp = THREE.MathUtils.damp;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
export const MAX_ACTORS = 2;
const EMPTY = () => ({ head: null, spine: null, arms: [null, null] });

export async function createStage(canvas, brand) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  // Booth lighting (its own scene; the game's lighting is untouched): soft key + warm fill.
  scene.add(new THREE.HemisphereLight('#fff4e6', '#c79a7a', 1.7));
  const key = new THREE.DirectionalLight('#ffffff', 1.6); key.position.set(1.5, 3, 4); scene.add(key);
  const rim = new THREE.DirectionalLight('#ffd9c2', .8); rim.position.set(-2, 2, -2); scene.add(rim);
  const camera = new THREE.PerspectiveCamera(30, 3 / 4, .1, 50);
  const loaded = await brand.loadCharacter(renderer);
  const H = loaded.height ?? 1.35;
  const shadowTexture = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(40,25,15,.42)'); g.addColorStop(.6, 'rgba(40,25,15,.16)'); g.addColorStop(1, 'rgba(40,25,15,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const shadowMaterial = new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false });
  const fixSkin = !new URLSearchParams(location.search).has('nosoften');
  const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), qI = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();

  // ---- One character on the stage ----
  function createActor(index) {
    const character = loaded.create(index);
    const holder = new THREE.Group(); holder.add(character.root); scene.add(holder);
    character.root.scale.setScalar(loaded.actorScale ?? 1);
    // Soft contact shadow under the feet (reads as standing on the floor in the AR camera view).
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(.95, .6), shadowMaterial);
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = .005; shadow.renderOrder = -1; holder.add(shadow);
    character.animate('stand', false, 0, true); character.root.updateMatrixWorld(true);
    const rig = findRig(character.root, brand.bones);
    // The clones share one geometry: fix its skin only once.
    const g = rig.skinned.geometry;
    if (fixSkin && !g.userData.boothFixed) { g.userData.boothFixed = { cut: cutLimbBridges(rig), softened: brand.bones.softenShoulders ? softenShoulders(rig, brand.bones.softenShoulders) : 0 }; }
    Object.assign(rig, g.userData.boothFixed || {});
    const smooth = { head: { yaw: 0, pitch: 0, roll: 0 }, spine: { yaw: 0, roll: 0 }, arms: [0, 1].map(() => ({ w: 0, upper: new THREE.Vector3(), fore: new THREE.Vector3() })), headW: 0, spineW: 0 };
    // `slot` = where the actor stands: x in -1..1 of the stage width at the character's depth.
    const actor = { index, character, holder, rig, smooth, faces: createFaces(renderer, character), target: EMPTY(), expression: 'normal', slot: { x: 0, y: 0, scale: 1 }, visible: true, x: 0 };
    return actor;
  }
  const actors = [createActor(0)];
  let count = 1;
  const character = actors[0].character, rig = actors[0].rig;

  // ---- Camera framing: 0 = whole body, 1 = waist up, 1.6 = face (shots in fractions of the
  // character's measured height: [framing, centre, half view height]). The whole-body shot
  // leaves room for frame borders at the bottom; closer shots are tight, like a selfie.
  const bounds = new THREE.Box3().setFromObject(rig.skinned, true);
  const bottom = Math.min(0, bounds.min.y), tall = (bounds.max.y - bottom) || H;
  const SHOTS = [[0, .51, .75], [1, .66, .42], [1.6, .74, .3]];
  let framing = 0, framingGoal = 0;
  function placeCamera() {
    const k = framing <= 1 ? 0 : 1, a = SHOTS[k], b = SHOTS[k + 1], t = Math.min(1, Math.max(0, (framing - a[0]) / (b[0] - a[0])));
    const c = a[1] + (b[1] - a[1]) * t, h = a[2] + (b[2] - a[2]) * t;
    camera.position.set(0, bottom + tall * c, tall * h / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  }
  placeCamera(); camera.lookAt(0, camera.position.y, 0);
  const baseView = camera.quaternion.clone(), viewGoal = new THREE.Quaternion();
  // Half the visible width at the characters' depth (z = 0), for placing them by screen x.
  const halfWidth = () => Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z * camera.aspect;

  // User placement (drag / pinch / sliders) applies on top of every actor's slot.
  const placement = { x: 0, y: 0, scale: 1 };
  let frozen = false, elapsed = 0;

  function resize(w, h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }

  function update(dt) {
    elapsed += dt;
    if (frozen) dt = 0;
    if (Math.abs(framing - framingGoal) > .001) { framing = damp(framing, framingGoal, 3.5, dt); placeCamera(); }
    const hw = halfWidth();
    for (const a of actors) {
      a.holder.visible = a.index < count;
      if (!a.holder.visible) continue;
      // Slide to the slot smoothly (people move; slots follow them).
      a.x = damp(a.x, a.slot.x, dt ? 6 : 1e3, dt || 1);
      a.holder.position.set((a.x + placement.x) * hw, (a.slot.y + placement.y) * H, 0);
      a.holder.scale.setScalar(a.slot.scale * placement.scale);
      poseActor(a, dt);
    }
  }
  function poseActor(a, dt) {
    const { character, rig, smooth, target: t } = a;
    // Standing idle from the game (breath, lowered arms); its own face logic is overridden below.
    character.animate('stand', false, dt, false);
    const k = 16; // response of the per-frame interpolation between recognition ticks
    smooth.headW = damp(smooth.headW, t.head ? 1 : 0, t.head ? 10 : 4, dt);
    if (t.head) for (const n of ['yaw', 'pitch', 'roll']) smooth.head[n] = damp(smooth.head[n], t.head[n], k, dt);
    smooth.spineW = damp(smooth.spineW, t.spine ? 1 : 0, t.spine ? 8 : 3, dt);
    if (t.spine) for (const n of ['yaw', 'roll']) smooth.spine[n] = damp(smooth.spine[n], t.spine[n], k, dt);
    character.root.updateMatrixWorld(true); character.root.getWorldQuaternion(q2);
    // Spine (shared between the two spine bones), then head (neck + head), in body axes.
    const sw = smooth.spineW;
    if (sw > .001) for (const [bone, share] of [[rig.spine1, .5], [rig.spine2, .5]]) rotateWorld(bone, euler(smooth.spine.yaw * share * sw, 0, smooth.spine.roll * share * sw, q2));
    const hw = smooth.headW;
    if (hw > .001) for (const [bone, share] of [[rig.neck, brand.bones.headShare.neck], [rig.head, brand.bones.headShare.head]]) rotateWorld(bone, euler(smooth.head.yaw * share * hw, smooth.head.pitch * share * hw, smooth.head.roll * share * hw, q2));
    // Arms: aim the upper arm, then the forearm, at the tracked directions (world space).
    for (let i = 0; i < 2; i++) {
      const s = smooth.arms[i], goal = t.arms[i];
      s.w = damp(s.w, goal ? 1 : 0, goal ? 9 : 3.5, dt);
      if (goal) {
        v1.fromArray(goal.upper).applyQuaternion(q2); v2.fromArray(goal.fore).applyQuaternion(q2);
        if (s.upper.lengthSq() < .5) { s.upper.copy(v1); s.fore.copy(v2); }
        s.upper.lerp(v1, 1 - Math.exp(-k * dt)).normalize(); s.fore.lerp(v2, 1 - Math.exp(-k * dt)).normalize();
      }
      if (s.w < .002 || s.upper.lengthSq() < .5) continue;
      aim(rig.upperArm[i], rig.foreArm[i], s.upper, s.w);
      aim(rig.foreArm[i], rig.hand[i], s.fore, s.w);
      if (goal?.swing) rotateWorld(rig.foreArm[i], q.setFromAxisAngle(v3.set(0, 0, 1).applyQuaternion(q2), Math.sin(elapsed * 11 + a.index) * .45 * s.w));
    }
    keepHandsOffHead(rig);
    a.faces.apply(a.expression);
  }
  // Rotate `bone` so the direction from it to `child` turns towards `dir` by `amount`.
  function aim(bone, child, dir, amount) {
    bone.updateMatrixWorld(true); bone.getWorldPosition(v3); child.getWorldPosition(v1);
    rotateWorld(bone, q.setFromUnitVectors(v1.sub(v3).normalize(), dir).slerp(qI, 1 - amount));
  }
  function euler(yaw, pitch, roll, frame) {
    // Body-axis rotation (yaw about up, pitch about the character's left, roll about forward).
    const e = new THREE.Quaternion().setFromAxisAngle(v3.copy(Y).applyQuaternion(frame), yaw);
    e.multiply(new THREE.Quaternion().setFromAxisAngle(v3.copy(X).applyQuaternion(frame), pitch));
    e.multiply(new THREE.Quaternion().setFromAxisAngle(v3.copy(Z).applyQuaternion(frame), roll));
    return e;
  }
  function keepHandsOffHead(rig) {
    rig.headBall.getWorldPosition(v2); const r = rig.headRadius();
    for (let i = 0; i < 2; i++) for (const tip of [rig.hand[i], rig.foreArm[i]]) {
      tip.updateMatrixWorld(true); tip.getWorldPosition(v1); const d = v1.distanceTo(v2); if (d >= r || d < 1e-5) continue;
      rig.upperArm[i].getWorldPosition(v3);
      const from = v1.clone().sub(v3).normalize(), to = v2.clone().addScaledVector(v1.clone().sub(v2).normalize(), r).sub(v3).normalize();
      rotateWorld(rig.upperArm[i], q.setFromUnitVectors(from, to));
    }
  }
  // Where a head is on screen (0..1, y down) and how big, for effects.
  function headScreen(i = 0) {
    const r = actors[Math.min(i, count - 1)].rig;
    r.headBall.getWorldPosition(v1); const p = v1.clone().project(camera);
    r.headBall.getWorldPosition(v2); v2.y += r.headRadius(); const top = v2.project(camera);
    return { x: (p.x + 1) / 2, y: (1 - p.y) / 2, r: Math.abs(top.y - p.y) / 2 };
  }
  function render() { renderer.render(scene, camera); }
  // Render once at a given size and hand back the canvas (for the photo).
  function snapshot(w, h) {
    const size = renderer.getSize(new THREE.Vector2()), ratio = renderer.getPixelRatio();
    renderer.setPixelRatio(1); resize(w, h); render();
    const out = document.createElement('canvas'); out.width = w; out.height = h; out.getContext('2d').drawImage(renderer.domElement, 0, 0);
    renderer.setPixelRatio(ratio); resize(size.x, size.y); render();
    return out;
  }
  return {
    renderer, camera, character, placement, rig, actors, resize, update, render, snapshot, headScreen,
    // How many characters are on stage (1..MAX_ACTORS); extra ones are built on first use.
    setCount(n) { n = Math.max(1, Math.min(MAX_ACTORS, n)); while (actors.length < n) { const a = createActor(actors.length); a.x = actors[0].x; actors.push(a); } count = n; },
    get count() { return count; },
    // targets[i] = pose for actor i; slots[i] = { x, y, scale } stage position.
    setTargets(targets) { targets.forEach((t, i) => { if (actors[i]) actors[i].target = t || EMPTY(); }); },
    setSlots(slots) { slots.forEach((s, i) => { if (actors[i]) Object.assign(actors[i].slot, s); }); },
    setExpressions(list) { list.forEach((e, i) => { if (actors[i]) actors[i].expression = e; }); },
    // Single-character shorthands (actor 0).
    setTarget(next) { actors[0].target = next || EMPTY(); },
    setExpression(id) { actors[0].expression = id; },
    get expression() { return actors[0].expression; },
    setFraming(goal) { framingGoal = goal; },
    get framing() { return framing; },
    get bounds() { return { bottom, tall }; },
    // AR needs the real camera's field of view, or the character slides faster than the room.
    setFov(fov) { if (Math.abs(camera.fov - fov) < .01) return; camera.fov = fov; camera.updateProjectionMatrix(); placeCamera(); },
    // AR: turn the virtual camera with the phone (null = straight ahead). Lightly smoothed.
    setView(delta) {
      viewGoal.copy(baseView); if (delta) viewGoal.multiply(delta);
      if (!frozen) camera.quaternion.slerp(viewGoal, delta ? .35 : .15);
    },
    freeze(on) { frozen = on; },
    dispose() { actors.forEach(a => a.character.dispose?.()); renderer.dispose(); }
  };
}

function rotateWorld(bone, worldDelta) {
  const p = new THREE.Quaternion(), c = new THREE.Quaternion();
  bone.parent.getWorldQuaternion(p); bone.getWorldQuaternion(c);
  bone.quaternion.copy(p.invert().multiply(worldDelta.clone().multiply(c))); bone.updateMatrixWorld(true);
}

// Bones by name, on whichever body (plain / sheep cap) is visible.
function findRig(root, map) {
  let skinned = null;
  root.traverse(o => { if (o.isSkinnedMesh && o.visible && o.parent?.visible !== false) { let v = true; for (let p = o; p; p = p.parent) if (!p.visible) v = false; if (v) skinned = o; } });
  if (!skinned) throw new Error('No visible skinned character');
  const bones = Object.fromEntries(skinned.skeleton.bones.map(b => [b.name.replace(/[:]/g, ''), b]));
  const get = name => { const b = bones[map.prefix + name]; if (!b) throw new Error('Missing bone ' + name); return b; };
  const rig = { skinned, head: get(map.head), neck: get(map.neck), spine1: get(map.spine1), spine2: get(map.spine2), upperArm: map.upperArm.map(get), foreArm: map.foreArm.map(get), hand: map.hand.map(get) };
  // A sphere around the big head (model units, like the game's HEAD_BALL) that hands stay out of.
  // character.js nests root > rig > body > frame > model (the GLB scene, in model units).
  const chain = []; for (let o = skinned; o; o = o.parent) { chain.push(o); if (o === root) break; }
  const model = chain[chain.length - 5] || skinned.parent; root.updateMatrixWorld(true);
  const ball = new THREE.Object3D(); ball.position.copy(model.localToWorld(new THREE.Vector3(0, 1.2, .02)));
  rig.head.attach(ball); rig.headBall = ball; rig.model = model;
  rig.headRadius = () => .56 * model.getWorldScale(new THREE.Vector3()).x;
  return rig;
}

// The resting hands touch the shorts and the mesh is welded there: triangles that join a
// forearm / hand vertex to a hip, leg or torso vertex stretch into strings once the arm lifts.
// Booth only: those joining triangles are dropped (they sit hidden between hand and body).
function cutLimbBridges(rig) {
  const sk = rig.skinned, g = sk.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, index = g.index;
  if (!index) return 0;
  const bones = sk.skeleton.bones, name = i => bones[i].name.replace(/[:]/g, '').replace('mixamorig', '');
  const group = new Array(bones.length).fill('other');
  bones.forEach((b, i) => {
    const n = name(i);
    if (/^(Left|Right)(ForeArm|Hand)/.test(n) || /^Bone_0(17|18|22|23|27|28)$/.test(n)) group[i] = n.startsWith('Right') || /Bone_0(22|23|28)/.test(n) ? 'armR' : 'armL';
    else if (/^(Left|Right)Arm$/.test(n)) group[i] = n.startsWith('Right') ? 'upperR' : 'upperL';
    else group[i] = 'body';
  });
  const dom = new Array(si.count);
  for (let v = 0; v < si.count; v++) { let best = 0, bi = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(v, k); if (w > best) { best = w; bi = si.getComponent(v, k); } } dom[v] = group[bi]; }
  const arr = index.array; let cut = 0;
  for (let t = 0; t < arr.length; t += 3) {
    const gs = new Set([dom[arr[t]], dom[arr[t + 1]], dom[arr[t + 2]]]);
    const lowerArm = gs.has('armL') || gs.has('armR');
    if (lowerArm && gs.has('body')) { arr[t + 1] = arr[t + 2] = arr[t]; cut++; }
  }
  index.needsUpdate = true;
  return cut;
}

// The auto-rigged plush binds its whole upper body to the head bone and only the arm's own
// skin to the arm, so a raised arm pulls thin strands out of the shirt. For the booth only,
// shirt vertices around each shoulder get a share of the arm bone (falling off with distance),
// so the sleeve follows the arm and the stretch spreads over the shoulder. The game's copy of
// the model is untouched (this page loads its own).
function softenShoulders(rig, { radius = .55, reach = .35 } = {}) {
  const sk = rig.skinned, g = sk.geometry, pos = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
  const bones = sk.skeleton.bones, inv = sk.skeleton.boneInverses;
  const bindPos = b => new THREE.Vector3().setFromMatrixPosition(inv[bones.indexOf(b)].clone().invert());
  const body = new Set(['Head', 'Neck', 'Spine', 'Spine1', 'Spine2', 'Hips'].map(n => bones.findIndex(b => b.name.replace(/[:]/g, '') === 'mixamorig' + n)).filter(i => i >= 0));
  const arms = [0, 1].map(i => { const S = bindPos(rig.upperArm[i]), E = bindPos(rig.foreArm[i]); return { S, E, L: S.distanceTo(E), idx: bones.indexOf(rig.upperArm[i]) }; });
  const p = new THREE.Vector3(), ab = new THREE.Vector3(), ap = new THREE.Vector3(); let changed = 0;
  for (let v = 0; v < pos.count; v++) {
    p.fromBufferAttribute(pos, v).applyMatrix4(sk.bindMatrix);
    let best = 0, bi = -1; for (let k = 0; k < 4; k++) { const w = sw.getComponent(v, k); if (w > best) { best = w; bi = si.getComponent(v, k); } }
    if (!body.has(bi)) continue;
    for (const a of arms) {
      ab.subVectors(a.E, a.S); ap.subVectors(p, a.S);
      const t = ap.dot(ab) / (a.L * a.L), d = ap.clone().addScaledVector(ab, -Math.max(0, t)).length() / a.L;
      if (t < -reach || d > radius || p.y > a.S.y + a.L * .45) continue;
      const share = THREE.MathUtils.smoothstep(t, -reach, .15) * (1 - THREE.MathUtils.smoothstep(d, radius * .45, radius)) * .9;
      if (share < .02) continue;
      const w = [0, 1, 2, 3].map(k => sw.getComponent(v, k) * (1 - share)), ix = [0, 1, 2, 3].map(k => si.getComponent(v, k));
      let slot = ix.indexOf(a.idx); if (slot < 0) { slot = w.indexOf(Math.min(...w)); w[slot] = 0; ix[slot] = a.idx; }
      w[slot] += share; const sum = w.reduce((x, y) => x + y, 0);
      for (let k = 0; k < 4; k++) { sw.setComponent(v, k, w[k] / sum); si.setComponent(v, k, ix[k]); }
      changed++;
    }
  }
  sw.needsUpdate = si.needsUpdate = true;
  return changed;
}

// Expression patches: the plush has no morph targets, so faces are texture decals on the face
// (the same shader slots character.js uses). Eyes/mouths from the game are harvested by asking
// the character for its built-in expressions; a few extra mouths are drawn here.
function createFaces(renderer, character) {
  let uniforms = null; const eyes = {}, mouths = {};
  const INK = '#3a2620', LIP = '#7a3a34', TONGUE = '#f08f8f';
  const draw = fn => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.lineCap = 'round'; x.lineJoin = 'round'; fn(x, 128, 128); const t = new THREE.CanvasTexture(c); return prepareFaceTexture(t); };
  mouths.smile = draw((c, w, h) => { c.strokeStyle = LIP; c.lineWidth = 7; c.beginPath(); c.moveTo(w * .32, h * .46); c.quadraticCurveTo(w / 2, h * .66, w * .68, h * .46); c.stroke(); });
  mouths.o = draw((c, w, h) => { c.fillStyle = LIP; c.beginPath(); c.ellipse(w / 2, h * .54, w * .1, h * .12, 0, 0, 7); c.fill(); c.fillStyle = TONGUE; c.beginPath(); c.ellipse(w / 2, h * .6, w * .06, h * .04, 0, 0, 7); c.fill(); });
  mouths.pucker = draw((c, w, h) => { c.strokeStyle = LIP; c.lineWidth = 6; c.beginPath(); c.moveTo(w * .44, h * .4); c.quadraticCurveTo(w * .6, h * .44, w * .47, h * .52); c.quadraticCurveTo(w * .6, h * .6, w * .44, h * .64); c.stroke(); });
  eyes.wide = draw((c, w, h) => { c.fillStyle = INK; c.beginPath(); c.ellipse(w / 2, h / 2, w * .16, h * .19, 0, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(w * .45, h * .42, w * .05, 0, 7); c.fill(); });
  function harvest() {
    // Uniform objects are shared with the material's compiled program after the first render.
    const mat = character.materials?.cloth; const props = mat && renderer.properties.get(mat);
    const u = props?.uniforms;
    if (!u?.uEyeTex) return false;
    uniforms = u;
    const take = (expr, eye, mouth) => { character.setExpression(expr); if (eye && uniforms.uEyeOn.value) eyes[eye] = uniforms.uEyeTex.value; if (mouth && uniforms.uMouthOn.value) mouths[mouth] = uniforms.uMouthTex.value; };
    take('happy', 'happy', 'open'); take('sleep', 'sleep'); take('dizzy', 'dizzy', 'wavy'); take('sip', 'relax', 'sip'); take('bite', null, 'bite'); take('chew', null, 'chew'); take('normal');
    return true;
  }
  return {
    eyes, mouths,
    apply(id, brandExpressions = FACE_TABLE) {
      if (!uniforms && !harvest()) return;
      const e = brandExpressions[id] || brandExpressions.normal;
      const eye = e.eyes && eyes[e.eyes], mouth = e.mouth && mouths[e.mouth];
      uniforms.uEyeOn.value = eye ? 1 : 0; if (eye) uniforms.uEyeTex.value = eye;
      uniforms.uMouthOn.value = mouth ? 1 : 0; if (mouth) uniforms.uMouthTex.value = mouth;
    },
    setTable(table) { FACE_TABLE = table; }
  };
}
let FACE_TABLE = { normal: { eyes: null, mouth: null } };
export function setExpressionTable(list) { FACE_TABLE = Object.fromEntries(list.map(e => [e.id, e])); }
