// 3D stage: renderer, camera, the cup on a turntable, and the live tools (cream piping, syrup, sprinkles).
// The design (design.js) is the source of truth; `apply(design)` brings the scene in line with it.
import * as THREE from '../../vendor/three.module.min.js';
import { SMOOTHIES, CUPS, CREAMS, TOPPINGS, STRAWS, ACCESSORIES, SYRUPS, BACKDROPS, LIMITS, byId } from './items.js?v=sm-1';
import { HeightField, BEAD, beadY, stampStroke, swirlPath, NONE } from './heightfield.js?v=sm-1';
import { Tube, creamProfile, creamColor, roundProfile, flatColor } from './tube.js?v=sm-1';
import { CUP, radiusAt, hash, makeEnvironment, buildCup, buildLiquid, liquidTexture, buildTopping, sprinkleGeometry, pearlGeometry, buildStraw, buildAccessory, buildNozzle, buildShop, canvasTexture, clay } from './models.js?v=sm-1';
import { uid } from './design.js?v=sm-1';
import * as sfx from './sound.js?v=sm-1';

const FACING = new Set(['halfStrawberry', 'heartChoco', 'bananaSlice']);
const STRAW_AT = { x: 0.27, z: -0.2 };
const ease = { out: t => 1 - Math.pow(1 - t, 3), inOut: t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, back: t => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2), bounce: t => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; } };

export class Stage {
  constructor(canvas, { onToast = () => {}, onCream = () => {} } = {}) {
    this.canvas = canvas; this.onToast = onToast; this.onCream = onCream;
    this.raycaster = new THREE.Raycaster();
    const mobile = matchMedia('(pointer: coarse)').matches;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 2 : 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping; this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = this.scene = new THREE.Scene();
    this.env = makeEnvironment(this.renderer);
    scene.environment = this.env; scene.environmentIntensity = 0.75;
    scene.fog = new THREE.Fog('#ffe6ec', 12, 30);
    scene.background = new THREE.Color('#fff1f4');
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);

    scene.add(new THREE.HemisphereLight('#fff6fa', '#e4dbff', 0.95));
    const key = this.key = new THREE.DirectionalLight('#fff3e8', 2.1);
    key.position.set(2.2, 5.2, 3.4); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 4;
    Object.assign(key.shadow.camera, { left: -1.7, right: 1.7, top: 3.2, bottom: -0.6, near: 2, far: 10 });
    scene.add(key, key.target); key.target.position.set(0, 1, 0);
    const rim = new THREE.DirectionalLight('#d8cbff', 1.1); rim.position.set(-3, 3.2, -4); scene.add(rim);
    const fill = new THREE.DirectionalLight('#ffd9e6', 0.5); fill.position.set(-3, 1, 3); scene.add(fill);

    this.shop = buildShop(); scene.add(this.shop);
    // soft contact shadow under the cup
    const blob = new THREE.Mesh(new THREE.CircleGeometry(0.95, 40), new THREE.MeshBasicMaterial({ map: canvasTexture(128, 128, (c, w, h) => { const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(160,110,150,0.42)'); g.addColorStop(0.55, 'rgba(160,110,150,0.16)'); g.addColorStop(1, 'rgba(160,110,150,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }), transparent: true, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.003; scene.add(blob);
    // showcase podium (hidden in the shop)
    this.podium = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.2, 0.22, 64), clay('#ffffff', { roughness: 0.6 }));
    this.podium.position.y = -0.11; this.podium.receiveShadow = true; this.podium.visible = false; scene.add(this.podium);

    const tt = this.turntable = new THREE.Group(); scene.add(tt);
    this.liquid = buildLiquid(); this.liquid.castShadow = true; tt.add(this.liquid);
    this.cupHolder = new THREE.Group(); tt.add(this.cupHolder);
    this.creamGroup = new THREE.Group(); this.toppingGroup = new THREE.Group(); this.syrupGroup = new THREE.Group(); this.accGroup = new THREE.Group(); this.strawHolder = new THREE.Group();
    tt.add(this.creamGroup, this.toppingGroup, this.syrupGroup, this.accGroup, this.strawHolder);
    this.strawHolder.position.set(STRAW_AT.x, 0, STRAW_AT.z); this.strawHolder.rotation.set(-0.1, 0, -0.13);

    this.creamMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.58, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffffff'), clearcoat: 0.08 });
    this.creamMat.userData.shared = true;
    this.syrupMats = new Map();
    this.sprinkles = new THREE.InstancedMesh(sprinkleGeometry(), new THREE.MeshPhysicalMaterial({ roughness: 0.35, clearcoat: 0.6 }), LIMITS.sprinkles + 80);
    this.sprinkles.count = 0; this.sprinkles.castShadow = true; this.sprinkles.frustumCulled = false; tt.add(this.sprinkles);

    this.nozzle = buildNozzle(); this.nozzle.visible = false; this.nozzle.scale.setScalar(0.8); tt.add(this.nozzle);
    this.nozzleAt = { x: 0, z: 0 };
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 8, 40), new THREE.MeshBasicMaterial({ color: '#ff8fb3', transparent: true, opacity: 0.85, depthTest: false }));
    this.ring.rotation.x = Math.PI / 2; this.ring.visible = false; this.ring.renderOrder = 10; tt.add(this.ring);

    this.field = new HeightField({ base: CUP.liquid, baseRadius: radiusAt(CUP.liquid) - 0.03 });
    this.creams = new Map(); this.toppings = new Map(); this.syrups = new Map(); this.accs = new Map();
    this.design = null; this.cupId = null; this.smoothieKey = null; this.strawKey = null;
    this.tweens = []; this.particles = []; this.dirty = true;
    this.view = { pitch: 0.36, zoom: 1, targetY: 1.4, pitchGoal: 0.36, targetGoal: 1.4, zoomGoal: 1 };
    this.insets = { top: 70, bottom: 230 };
    this.showcase = null; this.selected = null;
    this.initParticles();
    this.resize();
    addEventListener('resize', () => this.resize());
    this.clock = new THREE.Clock();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  // ---- layout & camera ----------------------------------------------------------------
  setInsets(top, bottom) { this.insets = { top, bottom }; this.resize(); }
  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.size = { w, h };
    this.updateCamera(); this.dirty = true;
  }
  fitDistance(w, h, top, bottom) {
    const visible = Math.max(120, h - top - bottom), f = visible / h, tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const half = this.showcase ? this.showcase.half : 1.55, halfW = 1.12;
    return Math.max(half / (f * tan), halfW / ((w / h) * tan));
  }
  updateCamera(w = this.size.w, h = this.size.h, top = this.insets.top, bottom = this.insets.bottom, offset = true) {
    const cam = this.camera, v = this.view;
    cam.aspect = w / h;
    const dist = this.fitDistance(w, h, top, bottom) * v.zoom;
    cam.position.set(0, v.targetY + Math.sin(v.pitch) * dist, Math.cos(v.pitch) * dist);
    cam.lookAt(0, v.targetY, 0);
    if (offset) { const yc = top + (h - top - bottom) / 2; cam.setViewOffset(w, h, 0, h / 2 - yc, w, h); } else cam.clearViewOffset();
    cam.updateProjectionMatrix();
  }
  rotateBy(dx, dy) {
    this.turntable.rotation.y += dx * 0.011;
    this.view.pitchGoal = THREE.MathUtils.clamp(this.view.pitchGoal + dy * 0.005, 0.02, 1.15);
    this.dirty = true;
  }
  // Turns the cup (shortest way) so local yaw `goal` faces the camera.
  turnTo(goal) {
    const from = this.turntable.rotation.y, d = Math.atan2(Math.sin(goal - from), Math.cos(goal - from));
    this.tween(0.6, t => { this.turntable.rotation.y = from + d * ease.inOut(t); });
  }
  zoomBy(f) { this.view.zoomGoal = THREE.MathUtils.clamp(this.view.zoomGoal * f, 0.5, 1.6); this.dirty = true; }
  // Camera presets per step: look at the top while decorating it.
  focus(step) {
    const top = step === 'cream' || step === 'topping' || step === 'syrup';
    this.view.pitchGoal = top ? 0.62 : 0.34;
    this.view.targetGoal = top ? Math.max(1.55, Math.min(2.1, this.field.max - 0.1)) : 1.45;
    this.view.zoomGoal = top ? 0.8 : 1;
    this.nozzle.visible = step === 'cream';
    if (step === 'cream') this.placeNozzle(this.nozzleAt.x, this.nozzleAt.z, true);
    this.dirty = true;
  }

  // ---- rays (in cup-local space) --------------------------------------------------------
  localRay(cx, cy) {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    this.turntable.updateMatrixWorld();
    const inv = this.turntable.matrixWorld.clone().invert(), ray = this.raycaster.ray.clone().applyMatrix4(inv);
    return ray;
  }
  hitSurface(cx, cy, slack = 0.04) {
    const ray = this.localRay(cx, cy);
    const hit = this.field.raycast(ray.origin.toArray(), ray.direction.toArray());
    if (hit && Math.hypot(hit.x, hit.z) <= CUP.rT + slack) return hit;
    return null;
  }
  // Point on the top plane even when the ray misses the surface (for following a finger past the rim).
  planePoint(cx, cy, y = CUP.H) {
    const ray = this.localRay(cx, cy), t = (y - ray.origin.y) / ray.direction.y;
    if (!(t > 0)) return null;
    return { x: ray.origin.x + ray.direction.x * t, y, z: ray.origin.z + ray.direction.z * t };
  }
  hitTopping(cx, cy) {
    const r = this.canvas.getBoundingClientRect();
    this.raycaster.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), this.camera);
    const hits = this.raycaster.intersectObjects([...this.toppings.values()].map(t => t.obj), true);
    if (!hits.length) return null;
    let o = hits[0].object; while (o && !o.userData.toppingId) o = o.parent;
    return o ? o.userData.toppingId : null;
  }
  toScreen(local) {
    const v = new THREE.Vector3(local.x, local.y, local.z).applyMatrix4(this.turntable.matrixWorld).project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height };
  }
  // Yaw that makes a piece's front face the camera right now.
  facingYaw() { return -this.turntable.rotation.y; }

  // ---- reconcile design → scene -----------------------------------------------------------
  apply(d, { animate = true } = {}) {
    const prev = this.design; this.design = d;
    // smoothie
    const sm = byId(SMOOTHIES, d.smoothie), smKey = d.smoothie + JSON.stringify(d.blend);
    if (smKey !== this.smoothieKey) {
      this.smoothieKey = smKey;
      const old = this.liquid.material.map; this.liquid.material.map = liquidTexture(sm, d.blend); this.liquid.material.needsUpdate = true; old?.dispose();
      if (animate && prev) { this.tween(0.6, t => { this.liquid.scale.set(1, 0.9 + 0.1 * ease.back(t), 1); }); this.burst(new THREE.Vector3(0, CUP.liquid, 0), 6, 'sparkle'); sfx.pop(0.8); }
    }
    // cup
    if (d.cup !== this.cupId) {
      const item = byId(CUPS, d.cup), swap = () => { this.cupHolder.children.forEach(c => this.disposeTree(c)); this.cupHolder.clear(); this.cupHolder.add(buildCup(item, this.env)); this.dirty = true; };
      if (animate && prev && this.cupId) {
        sfx.whoosh();
        this.tween(0.22, t => { const e = ease.inOut(t); this.turntable.scale.set(1 + 0.08 * e, 1 - 0.1 * e, 1 + 0.08 * e); }, () => {
          swap(); this.burst(new THREE.Vector3(0, CUP.H * 0.6, 0.5), 8, 'sparkle');
          this.tween(0.55, t => { const e = ease.back(t); this.turntable.scale.set(1.08 - 0.08 * e, 0.9 + 0.1 * e, 1.08 - 0.08 * e); }, () => this.turntable.scale.set(1, 1, 1));
        });
      } else swap();
      this.cupId = d.cup;
    }
    // cream (strokes are immutable; match by id)
    // (a stroke just piped live is already in this.creams and already stamped into the field)
    const creamChanged = !prev || prev.creams !== d.creams;
    let needField = !prev;
    const ids = new Set(d.creams.map(s => s.id));
    for (const [id, tube] of this.creams) if (!ids.has(id)) { this.creamGroup.remove(tube.mesh); tube.dispose(); this.creams.delete(id); needField = true; }
    for (const s of d.creams) if (!this.creams.has(s.id)) { this.creams.set(s.id, this.creamTube(s.type, s.pts)); needField = true; }
    if (needField) this.rebuildField();
    // toppings
    const tids = new Set(d.toppings.map(t => t.id));
    for (const [id, t] of this.toppings) if (!tids.has(id)) { this.toppingGroup.remove(t.obj); this.toppings.delete(id); if (this.selected === id) this.select(null); this.burst(t.base, 3, 'sparkle'); }
    for (const t of d.toppings) {
      let e = this.toppings.get(t.id);
      if (!e) {
        const obj = buildTopping(byId(TOPPINGS, t.type), t.id); obj.userData.toppingId = t.id; this.toppingGroup.add(obj);
        e = { obj, data: t, drop: animate && prev ? 0 : 1 }; this.toppings.set(t.id, e);
        if (e.drop < 1) { sfx.pop(0.9 + hash(t.id) * 0.3); }
      }
      if (e.data !== t || creamChanged || e.drop < 1 || !prev) { e.data = t; this.poseTopping(e); }
    }
    // sprinkles & syrup sit on the surface: re-lay them when it changes
    if (creamChanged || !prev || prev.sprinkles !== d.sprinkles) this.layoutSprinkles(d.sprinkles);
    const sids = new Set(d.syrups.map(s => s.id));
    for (const [id, m] of this.syrups) if (!sids.has(id) || creamChanged) { this.syrupGroup.remove(m); this.disposeTree(m); this.syrups.delete(id); }
    for (const s of d.syrups) if (!this.syrups.has(s.id)) { const m = this.syrupMesh(s); this.syrups.set(s.id, m); this.syrupGroup.add(m); }
    // straw: follows the cream height
    const strawTop = Math.max(this.field.max + 0.5, CUP.H + 0.85), strawKey = d.straw + ':' + strawTop.toFixed(2);
    if (strawKey !== this.strawKey) {
      const isNew = !this.strawKey || this.strawKey.split(':')[0] !== String(d.straw);
      this.strawKey = strawKey;
      this.strawHolder.children.forEach(c => this.disposeTree(c)); this.strawHolder.clear();
      if (d.straw) {
        this.strawHolder.add(buildStraw(byId(STRAWS, d.straw), strawTop));
        if (isNew && animate && prev) { sfx.pop(1.2); this.tween(0.5, t => { this.strawHolder.position.y = 0.6 * (1 - ease.bounce(t)); }); }
      }
    }
    // accessories
    for (const [id, o] of this.accs) if (!d.accessories.includes(id)) { this.accGroup.remove(o); this.disposeTree(o); this.accs.delete(id); }
    for (const id of d.accessories) if (!this.accs.has(id)) {
      const o = buildAccessory(byId(ACCESSORIES, id)); this.accs.set(id, o); this.accGroup.add(o);
      if (animate && prev) {
        sfx.pop(1.1); this.tween(0.5, t => o.scale.setScalar(Math.max(0.01, ease.back(t))));
        this.turnTo(-o.rotation.y);
        this.burst(new THREE.Vector3(Math.sin(o.rotation.y) * 0.7, 1.2, Math.cos(o.rotation.y) * 0.7), 5, 'heart');
      }
    }
    this.dirty = true;
  }

  creamTube(type, pts) {
    const item = byId(CREAMS, type);
    const tube = new Tube({ maxRings: Math.max(8, pts ? pts.length / 4 : LIMITS.strokePoints + 12), segs: 28, profile: creamProfile(BEAD.r), color: creamColor(item.colors), material: this.creamMat });
    tube.mesh.castShadow = true; tube.mesh.receiveShadow = true;
    if (pts) tube.setAll(pts);
    this.creamGroup.add(tube.mesh);
    return tube;
  }

  rebuildField() {
    this.field.reset();
    for (const s of this.design.creams) stampStroke(this.field, s.pts);
  }

  poseTopping(e) {
    const t = e.data, item = byId(TOPPINGS, t.type), f = this.field;
    let y = f.sampleMax(t.x, t.z, item.radius * 0.35);
    if (y === NONE) y = CUP.liquid;
    const n = f.normal(t.x, t.z), up = new THREE.Vector3(0, 1, 0), nrm = new THREE.Vector3(n[0], n[1], n[2]).lerp(up, 0.45).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(up, nrm).multiply(new THREE.Quaternion().setFromAxisAngle(up, t.yaw));
    e.base = new THREE.Vector3(t.x, y - item.sink, t.z);
    e.obj.quaternion.copy(q);
    e.obj.position.copy(e.base);
    if (e.drop < 1) e.obj.position.y += 0.5;
    if (this.selected === t.id) this.placeRing(e);
    this.dirty = true;
  }

  layoutSprinkles(batches, live = null) {
    const all = live ? [...batches, live] : batches, m = this.sprinkles, item = byId(TOPPINGS, 'sprinkles');
    const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), qy = new THREE.Quaternion(), mat = new THREE.Matrix4(), col = new THREE.Color(), one = new THREE.Vector3(1, 1, 1);
    let k = 0;
    for (const b of all) for (let i = 0; i + 3 < b.pts.length && k < m.instanceMatrix.count; i += 4) {
      const x = b.pts[i], z = b.pts[i + 1], yaw = b.pts[i + 2], ci = b.pts[i + 3];
      const y = this.field.sample(x, z); if (y === NONE) continue;
      const n = this.field.normal(x, z);
      q.setFromUnitVectors(up, new THREE.Vector3(n[0], n[1], n[2])).multiply(qy.setFromAxisAngle(up, yaw));
      mat.compose(new THREE.Vector3(x, y + 0.006, z), q, one); m.setMatrixAt(k, mat);
      m.setColorAt(k, col.set(item.colors[ci % item.colors.length])); k++;
    }
    m.count = k; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    this.dirty = true;
  }

  syrupMaterial(type) {
    if (!this.syrupMats.has(type)) {
      const item = byId(SYRUPS, type);
      this.syrupMats.set(type, item.kind === 'pearl'
        ? new THREE.MeshPhysicalMaterial({ color: item.color, roughness: 0.12, metalness: 0.1, iridescence: 1, iridescenceIOR: 1.6, clearcoat: 1, sheen: 0.6, sheenColor: new THREE.Color('#ffd6ec') })
        : new THREE.MeshPhysicalMaterial({ color: item.color, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05, vertexColors: true, transparent: true, opacity: 0.94, envMapIntensity: 1.3 }));
      this.syrupMats.get(type).userData.shared = true;
    }
    return this.syrupMats.get(type);
  }

  // Drips have no vertex colours, so they get their own copy of the syrup material.
  dripMaterial(type) {
    const key = 'drip:' + type;
    if (!this.syrupMats.has(key)) { const m = this.syrupMaterial(type).clone(); m.vertexColors = false; m.userData.shared = true; this.syrupMats.set(key, m); }
    return this.syrupMats.get(key);
  }

  // Syrup line/pearls laid on the current surface (y is never stored, so it follows cream undo).
  syrupMesh(s, maxRings) {
    const item = byId(SYRUPS, s.type), f = this.field, g = new THREE.Group();
    if (item.kind === 'pearl') {
      const n = s.pts.length / 3, m = new THREE.InstancedMesh(pearlGeometry(), this.syrupMaterial(s.type), Math.max(1, maxRings || n));
      const mat = new THREE.Matrix4(); let k = 0;
      for (let i = 0; i < n; i++) { const x = s.pts[i * 3], z = s.pts[i * 3 + 1], w = s.pts[i * 3 + 2], y = f.sample(x, z); if (y === NONE) continue; const sc = 0.7 + 0.5 * hash(s.id + i) * w; mat.makeScale(sc, sc, sc).setPosition(x, y + 0.014 * sc, z); m.setMatrixAt(k++, mat); }
      m.count = k; m.castShadow = true; m.frustumCulled = false; g.add(m); g.userData.instanced = m;
      return g;
    }
    // Drape over the surface: highest point under the line's width, then smoothed so grid steps and
    // stroke edges do not turn into zigzags (never sinking below the cream).
    const raw = [], n = s.pts.length / 3;
    for (let i = 0; i < n; i++) {
      const x = s.pts[i * 3], z = s.pts[i * 3 + 1], y = f.sampleMax(x, z, 0.03); if (y === NONE) continue;
      raw.push([x, y, z, s.pts[i * 3 + 2], i]);
    }
    const pts = [];
    raw.forEach((p, k) => {
      let sum = 0, cnt = 0; for (let j = Math.max(0, k - 3); j <= Math.min(raw.length - 1, k + 3); j++) { sum += raw[j][1]; cnt++; }
      const y = Math.max(p[1], sum / cnt), taper = Math.min(1, (k + 1) / 4, (raw.length - k) / 4);
      pts.push(p[0], y + 0.014, p[2], p[3] * (0.35 + 0.65 * taper));
    });
    const color = new THREE.Color(item.color), light = color.clone().lerp(new THREE.Color('#ffffff'), 0.35);
    const tube = new Tube({ maxRings: Math.max(4, maxRings || pts.length / 4), segs: 10, profile: roundProfile(0.021), color: (phi, ring, out) => out.copy(color).lerp(light, Math.max(0, Math.sin(phi)) * 0.4), material: this.syrupMaterial(s.type) });
    tube.setAll(pts); tube.mesh.castShadow = true; g.add(tube.mesh); g.userData.tube = tube;
    // drips where the line crosses a steep side
    if (!this.dripGeo) { this.dripGeo = new THREE.CapsuleGeometry(0.014, 1, 4, 8).translate(0, -0.5, 0); this.dripGeo.userData.shared = true; }
    const dripGeo = this.dripGeo;
    for (let i = 3; i < pts.length / 4 - 3; i += 7) {
      const x = pts[i * 4], y = pts[i * 4 + 1], z = pts[i * 4 + 2], nn = f.normal(x, z);
      if (nn[1] > 0.72 || hash(s.id + 'd' + i) > 0.6) continue;
      const len = 0.05 + 0.08 * hash(s.id + 'l' + i), d = new THREE.Mesh(dripGeo, this.dripMaterial(s.type));
      d.scale.set(1, len, 1); d.position.set(x + nn[0] * 0.012, y, z + nn[2] * 0.012); d.castShadow = true; g.add(d);
    }
    return g;
  }

  // ---- cream piping ----------------------------------------------------------------------
  placeNozzle(x, z, idle = false) {
    const y = Math.max(this.field.sampleMax(x, z, BEAD.r * 0.5), CUP.liquid);
    const n = this.nozzle; n.userData.goal = new THREE.Vector3(x, y + (idle ? 0.3 : 0.17), z);
    if (idle) this.nozzleAt = { x, z };
    if (!n.userData.ready) { n.position.copy(n.userData.goal); n.userData.ready = true; }
    this.dirty = true;
  }
  setNozzleColor(type) {
    const c = new THREE.Color(byId(CREAMS, type).colors[0]);
    this.nozzle.getObjectByName('fill').material.color.copy(c);
    this.nozzle.getObjectByName('stream').material.color.copy(c);
    this.dirty = true;
  }

  // mode 'swirl' (hold button) or 'drag' (finger). Returns false when there is no room left.
  beginCream(type, mode, at) {
    if (this.piping) this.endCream();
    const used = this.design.creams.reduce((n, s) => n + s.pts.length / 4, 0);
    if (used > LIMITS.creamPoints - 40) { this.onToast('크림이 가득 찼어요. 지우고 다시 짜 보세요'); return false; }
    const c = at || this.nozzleAt;
    const cr = Math.hypot(c.x, c.z), startR = Math.max(0.05, Math.min(0.47, CUP.rT - 0.13 - cr));
    const resume = mode === 'swirl' && this.swirlState && Math.hypot(this.swirlState.cx - c.x, this.swirlState.cz - c.z) < 0.02 && !this.swirlState.done;
    if (mode === 'swirl' && !resume) this.swirlState = { cx: c.x, cz: c.z, gen: swirlPath(c.x, c.z, startR), done: false, spin: cr < 0.12, lastA: null };
    // planeY: drag piping follows the finger on a flat plane at the starting height, so new cream under
    // the finger cannot pull the stroke toward the viewer.
    this.piping = { planeY: Math.max(CUP.H - 0.05, at?.y ?? CUP.H), type, mode, id: uid('c'), tube: this.creamTube(type, null), pts: [], stamped: 0, budget: 0, target: { x: c.x, z: c.z }, pos: { x: c.x, z: c.z }, orbit: 0, movedAt: performance.now(), y: null, left: LIMITS.creamPoints - used, sound: sfx.squeeze(), squeeze: 0 };
    this.setNozzleColor(type);
    this.nozzle.visible = true; this.nozzle.getObjectByName('stream').visible = true;
    return true;
  }
  moveCream(at) {
    const p = this.piping; if (!p || p.mode !== 'drag' || !at) return;
    if (Math.hypot(at.x - p.target.x, at.z - p.target.z) > 0.004) { p.movedAt = performance.now(); p.idleFrames = 0; }
    p.target.x = at.x; p.target.z = at.z;
  }

  depositCream(x, z) {
    const p = this.piping, n = p.pts.length / 4;
    if (n >= LIMITS.strokePoints || n >= p.left) return false;
    const len = Math.hypot(x, z), max = CUP.rT - 0.045;
    if (len > max) { x *= max / len; z *= max / len; }
    const ramp = [0.08, 0.55, 0.8, 0.94], s = n < ramp.length ? ramp[n] : 1;
    let y = beadY(this.field, x, z, 1);
    if (p.y !== null) y = Math.max(y, p.y - 0.035);
    if (y > CUP.H + 1.2) { this.onToast('크림이 너무 높아요! 이 정도면 충분해요'); return false; }
    p.y = y;
    p.pts.push(x, y, z, s); p.tube.push(x, y, z, s);
    // stamp beads that are far enough behind so the stroke does not climb itself
    while (p.stamped < n + 1 - BEAD.lag) { stampStroke(this.field, p.pts, p.stamped, p.stamped + 1); p.stamped++; }
    return true;
  }

  stepCream(dt) {
    const p = this.piping; if (!p) return;
    p.idleFrames = (p.idleFrames || 0) + 1;
    // a resting finger squeezes slower so a dollop grows gently instead of shooting up
    const speed = p.mode === 'drag' && p.still ? 0.8 : 1.75; p.budget += speed * dt;
    let ok = true;
    if (p.mode === 'swirl') {
      const sw = this.swirlState;
      while (p.budget >= BEAD.spacing && ok) {
        const nx = sw.gen.next();
        if (nx.done) { sw.done = true; ok = false; break; }
        p.budget -= BEAD.spacing; ok = this.depositCream(nx.value.x, nx.value.z);
        // spin the cup under a still nozzle, like a real cake turntable
        if (sw.spin) {
          const a = Math.atan2(nx.value.z - sw.cz, nx.value.x - sw.cx);
          if (sw.lastA !== null) { let da = a - sw.lastA; da = Math.atan2(Math.sin(da), Math.cos(da)); this.turntable.rotation.y += da; }
          sw.lastA = a;
        }
      }
    } else {
      while (p.budget >= BEAD.spacing && ok) {
        const dx = p.target.x - p.pos.x, dz = p.target.z - p.pos.z, d = Math.hypot(dx, dz);
        const caught = d <= BEAD.spacing;
        // the finger only counts as resting after a short pause; while it creeps along, wait for it
        // (time and frames, so a slow phone that draws few frames still counts a moving finger as moving)
        p.still = caught && performance.now() - p.movedAt > 320 && p.idleFrames >= 6;
        if (caught && !p.still) { p.budget = Math.min(p.budget, BEAD.spacing); break; }
        if (!caught) { p.pos.x += dx / d * BEAD.spacing; p.pos.z += dz / d * BEAD.spacing; p.orbit = 0; ok = this.depositCream(p.pos.x, p.pos.z); }
        else {
          // finger resting: a little rosette that slowly rises
          p.orbit += BEAD.spacing / 0.05;
          const r = Math.min(0.07, 0.025 + p.orbit * 0.008);
          ok = this.depositCream(p.target.x + Math.cos(p.orbit) * r, p.target.z + Math.sin(p.orbit) * r);
          p.pos.x = p.target.x; p.pos.z = p.target.z;
        }
        p.budget -= BEAD.spacing;
      }
    }
    p.tube.update();
    p.squeeze = Math.min(1, p.squeeze + dt * 4);
    p.sound.level(p.squeeze);
    const n = p.pts.length / 4;
    if (n) { const i = (n - 1) * 4; this.nozzle.userData.goal = new THREE.Vector3(p.pts[i], p.pts[i + 1] + 0.17, p.pts[i + 2]); }
    this.dirty = true;
    if (!ok) return this.endCream();
  }

  // Finishes the stroke with a lifted, tapered tail. Returns the stroke for the design, or null.
  endCream() {
    const p = this.piping; if (!p) return null;
    // a quick flick ends where the finger was lifted, even if the nozzle was still catching up
    if (p.mode === 'drag') for (let k = 0; k < 24; k++) {
      const dx = p.target.x - p.pos.x, dz = p.target.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d <= BEAD.spacing) break;
      p.pos.x += dx / d * BEAD.spacing; p.pos.z += dz / d * BEAD.spacing;
      if (!this.depositCream(p.pos.x, p.pos.z)) break;
    }
    this.piping = null; p.sound.stop();
    this.nozzle.getObjectByName('stream').visible = false;
    const n = p.pts.length / 4;
    if (n < 4) { this.creamGroup.remove(p.tube.mesh); p.tube.dispose(); this.rebuildField(); return null; }
    const i = (n - 1) * 4, j = Math.max(0, n - 3) * 4;
    let dx = p.pts[i] - p.pts[j], dz = p.pts[i + 2] - p.pts[j + 2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const tail = [0.82, 0.62, 0.42, 0.24, 0.08];
    tail.forEach((s, k) => { const x = p.pts[i] + dx * BEAD.spacing * 0.7 * (k + 1), z = p.pts[i + 2] + dz * BEAD.spacing * 0.7 * (k + 1), y = p.pts[i + 1] + 0.018 * (k + 1) + 0.01 * k * k; p.pts.push(x, y, z, s); p.tube.push(x, y, z, s); });
    p.tube.update();
    stampStroke(this.field, p.pts, p.stamped, p.pts.length / 4);
    this.creams.set(p.id, p.tube);
    this.placeNozzle(p.pts[i], p.pts[i + 2], true);
    this.nozzleAt = this.swirlState && !this.swirlState.done && p.mode === 'swirl' ? { x: this.swirlState.cx, z: this.swirlState.cz } : this.nozzleAt;
    if (p.mode === 'drag') this.nozzleAt = { x: p.pts[i], z: p.pts[i + 2] };
    this.dirty = true;
    const stroke = { id: p.id, type: p.type, pts: Array.from(p.pts, v => Math.round(v * 1000) / 1000) };
    this.onCream(stroke);
    return stroke;
  }
  resetSwirl() { this.swirlState = null; }
  // Runs the piping loop without waiting for real frames (tests, slow software renderers).
  simulate(seconds) { for (let t = 0; t < seconds && this.piping; t += 1 / 60) this.stepCream(1 / 60); }

  // ---- syrup ---------------------------------------------------------------------------
  beginSyrup(type, at) {
    const used = this.design.syrups.reduce((n, s) => n + s.pts.length / 3, 0);
    if (used > LIMITS.syrupPoints - 20) { this.onToast('시럽은 이 정도면 충분해요'); return false; }
    const item = byId(SYRUPS, type);
    this.drizzling = { type, id: uid('y'), pts: [], last: null, w: 1, left: LIMITS.syrupPoints - used, kind: item.kind, sound: sfx.drizzle(), mesh: null, lastT: performance.now() };
    this.moveSyrup(at);
    return true;
  }
  moveSyrup(at) {
    const d = this.drizzling; if (!d || !at) return;
    const now = performance.now(), gap = d.kind === 'pearl' ? 0.05 : 0.022;
    if (d.last) {
      const dist = Math.hypot(at.x - d.last.x, at.z - d.last.z);
      if (dist < gap) return;
      const speed = dist / Math.max(16, now - d.lastT) * 1000;
      d.w += ((speed < 0.6 ? 1.35 : speed > 2.2 ? 0.7 : 1) - d.w) * 0.3;
      const steps = Math.min(12, Math.floor(dist / gap));
      for (let k = 1; k <= steps && d.pts.length / 3 < d.left; k++) { const t = k / steps; d.pts.push(d.last.x + (at.x - d.last.x) * t, d.last.z + (at.z - d.last.z) * t, Math.round(d.w * 100) / 100); }
      d.sound.level(Math.min(1, speed / 2));
    } else d.pts.push(at.x, at.z, 1);
    d.last = { x: at.x, z: at.z }; d.lastT = now;
    if (d.kind === 'pearl') sfx.tick();
    this.refreshLiveSyrup();
  }
  refreshLiveSyrup() {
    const d = this.drizzling; if (!d) return;
    if (d.mesh) { this.syrupGroup.remove(d.mesh); this.disposeTree(d.mesh); }
    d.mesh = d.pts.length >= 6 ? this.syrupMesh({ id: d.id, type: d.type, pts: d.pts }) : null;
    if (d.mesh) this.syrupGroup.add(d.mesh);
    this.dirty = true;
  }
  endSyrup() {
    const d = this.drizzling; if (!d) return null;
    this.drizzling = null; d.sound.stop();
    if (d.mesh) { this.syrupGroup.remove(d.mesh); this.disposeTree(d.mesh); }
    if (d.pts.length < 6) return null;
    return { id: d.id, type: d.type, pts: Array.from(d.pts, v => Math.round(v * 1000) / 1000) };
  }

  // ---- sprinkles -------------------------------------------------------------------------
  beginSpray(at) {
    const used = this.design.sprinkles.reduce((n, b) => n + b.pts.length / 4, 0);
    if (used > LIMITS.sprinkles - 10) { this.onToast('스프링클이 가득해요'); return false; }
    this.spraying = { id: uid('s'), pts: [], at, left: LIMITS.sprinkles - used, acc: 0 };
    this.sprayBurst(at, 10);
    return true;
  }
  moveSpray(at) { if (this.spraying && at) this.spraying.at = at; }
  sprayBurst(at, count) {
    const s = this.spraying; if (!s || !at) return;
    for (let k = 0; k < count && s.pts.length / 4 < s.left; k++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.1, x = at.x + Math.cos(a) * r, z = at.z + Math.sin(a) * r;
      if (this.field.sample(x, z) === NONE || Math.hypot(x, z) > CUP.rT + 0.04) continue;
      s.pts.push(Math.round(x * 1000) / 1000, Math.round(z * 1000) / 1000, Math.round(Math.random() * 628) / 100, Math.floor(Math.random() * 6));
    }
    this.layoutSprinkles(this.design.sprinkles, s);
    if (Math.random() < 0.7) sfx.tick();
  }
  endSpray() { const s = this.spraying; this.spraying = null; return s && s.pts.length >= 4 ? { id: s.id, pts: s.pts } : null; }

  // ---- toppings: preview, selection -------------------------------------------------------
  preview(type, at) {
    if (this.ghost && this.ghost.userData.type !== type) { this.turntable.remove(this.ghost); this.ghost = null; }
    if (!at) { if (this.ghost) this.ghost.visible = false; this.dirty = true; return; }
    if (!this.ghost) { this.ghost = buildTopping(byId(TOPPINGS, type), 'ghost'); this.ghost.userData.type = type; this.turntable.add(this.ghost); }
    const item = byId(TOPPINGS, type);
    this.ghost.visible = true;
    this.ghost.position.set(at.x, Math.max(this.field.sampleMax(at.x, at.z, item.radius * 0.35), CUP.liquid) + 0.16, at.z);
    this.ghost.rotation.y = FACING.has(item.model) ? this.facingYaw() : 0;
    this.dirty = true;
  }
  select(id) {
    this.selected = id; this.ring.visible = !!id;
    if (id) this.placeRing(this.toppings.get(id));
    this.dirty = true;
  }
  placeRing(e) {
    if (!e) return;
    const r = byId(TOPPINGS, e.data.type).radius * 1.25;
    this.ring.scale.set(r, r, r); this.ring.position.set(e.data.x, e.base.y + 0.02, e.data.z);
  }
  // Moves a placed piece while it is dragged (the design changes only on release).
  livePose(id, x, z) {
    const e = this.toppings.get(id); if (!e) return;
    const keep = e.data; e.data = { ...keep, x, z }; this.poseTopping(e); e.obj.position.y += 0.08; e.data = keep;
  }
  obstacles(except = null) {
    const list = [...this.toppings.values()].filter(e => e.data.id !== except).map(e => ({ id: e.data.id, x: e.data.x, z: e.data.z, r: byId(TOPPINGS, e.data.type).radius }));
    if (this.design?.straw) list.push({ id: 'straw', x: STRAW_AT.x + 0.05, z: STRAW_AT.z - 0.02, r: 0.06 });
    return list;
  }
  defaultYaw(type) { const m = byId(TOPPINGS, type).model; return FACING.has(m) ? this.facingYaw() + (Math.random() - 0.5) * 0.5 : Math.random() * Math.PI * 2; }
  // A nice free spot for tap-to-add: on the cream, away from other pieces, toward the viewer.
  freeSpot(r) {
    // local angle that currently faces the camera (world angle = local angle - turntable yaw)
    const others = this.obstacles(), front = this.turntable.rotation.y;
    let best = null;
    for (let k = 0; k < 40; k++) {
      const ring = 0.12 + (k % 4) * 0.1, a = Math.PI / 2 + front + (k * 2.39996) % (Math.PI * 2) * (k < 12 ? 0.45 : 1) - (k < 12 ? 0.7 : 0);
      const x = Math.cos(a) * ring, z = Math.sin(a) * ring;
      let clear = Infinity; for (const o of others) clear = Math.min(clear, Math.hypot(x - o.x, z - o.z) - (r + o.r) * 0.82);
      const height = this.field.sample(x, z), score = Math.min(clear, 0.2) * 3 + (height === NONE ? -9 : (height - this.field.max) * 0.6) + Math.sin(a - front) * 0.08;
      if (!best || score > best.score) best = { x, z, score };
    }
    return best;
  }

  // ---- particles --------------------------------------------------------------------------
  initParticles() {
    const tex = kind => canvasTexture(64, 64, (c, w, h) => {
      c.translate(w / 2, h / 2);
      if (kind === 'heart') { c.fillStyle = '#ff8fb3'; c.beginPath(); c.moveTo(0, 20); c.bezierCurveTo(-24, 4, -22, -20, 0, -8); c.bezierCurveTo(22, -20, 24, 4, 0, 20); c.fill(); c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.ellipse(-9, -6, 4, 3, -0.6, 0, 7); c.fill(); }
      else { const g = c.createRadialGradient(0, 0, 0, 0, 0, 30); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,240,200,0.8)'); g.addColorStop(1, 'rgba(255,220,240,0)'); c.fillStyle = g; c.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 6 : 30, a = i * Math.PI / 4; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.fill(); }
    });
    this.ptex = { heart: tex('heart'), sparkle: tex('sparkle') };
    this.pool = [];
    for (let i = 0; i < 48; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.ptex.sparkle, transparent: true, depthWrite: false })); s.visible = false; s.renderOrder = 9; this.scene.add(s); this.pool.push(s); }
  }
  // pos is cup-local
  burst(pos, n, kind = 'sparkle') {
    this.turntable.updateMatrixWorld();
    const w = pos.clone().applyMatrix4(this.turntable.matrixWorld);
    for (let i = 0; i < n; i++) {
      const s = this.pool.find(p => !p.visible); if (!s) return;
      s.material.map = this.ptex[kind]; s.visible = true; s.position.copy(w).add(new THREE.Vector3((Math.random() - 0.5) * 0.5, Math.random() * 0.3, (Math.random() - 0.5) * 0.3));
      s.userData = { life: 0, max: 0.9 + Math.random() * 0.6, vel: new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.5 + Math.random() * 0.6, (Math.random() - 0.5) * 0.3), size: (kind === 'heart' ? 0.13 : 0.16) * (0.6 + Math.random() * 0.7) };
    }
    this.dirty = true;
  }

  // ---- tweens & frame ------------------------------------------------------------------------
  tween(dur, update, done) { this.tweens.push({ t: 0, dur, update, done }); this.dirty = true; }

  frame() {
    const dt = Math.min(0.1, this.clock.getDelta());
    let busy = false;
    // camera easing
    const v = this.view, k = 1 - Math.exp(-dt * 7);
    for (const [a, b] of [['pitch', 'pitchGoal'], ['zoom', 'zoomGoal'], ['targetY', 'targetGoal']]) { if (Math.abs(v[a] - v[b]) > 1e-4) { v[a] += (v[b] - v[a]) * k; busy = true; } }
    if (busy || this.dirty) this.updateCamera();
    if (this.tweens.length) {
      busy = true;
      for (const tw of [...this.tweens]) { tw.t = Math.min(1, tw.t + dt / tw.dur); tw.update(tw.t); if (tw.t >= 1) { this.tweens.splice(this.tweens.indexOf(tw), 1); tw.done?.(); } }
    }
    if (this.piping) { this.stepCream(dt); busy = true; }
    if (this.spraying) { this.spraying.acc += dt * 60; const n = Math.floor(this.spraying.acc); if (n) { this.spraying.acc -= n; this.sprayBurst(this.spraying.at, n); } busy = true; }
    // nozzle follow + squeeze wobble
    if (this.nozzle.visible && this.nozzle.userData.goal) {
      const n = this.nozzle; n.position.lerp(n.userData.goal, 1 - Math.exp(-dt * 14));
      const bag = n.getObjectByName('bag'), sq = this.piping ? this.piping.squeeze : 0, t = performance.now() / 1000;
      const s = 1 - 0.07 * sq + (sq ? 0.015 * Math.sin(t * 9) : 0);
      bag.scale.set(s, 1 + 0.03 * sq, s); n.getObjectByName('fill').scale.set(s, 1, s);
      const stream = n.getObjectByName('stream');
      if (stream.visible && this.piping) { const i = (this.piping.pts.length / 4 - 1) * 4; const gap = i >= 0 ? Math.max(0.02, (n.position.y - this.piping.pts[i + 1] - 0.03) / n.scale.y) : 0.1; stream.scale.set(1, gap, 1); }
      busy = busy || n.position.distanceToSquared(n.userData.goal) > 1e-6 || !!this.piping;
    }
    // topping drops
    for (const e of this.toppings.values()) if (e.drop < 1) {
      e.drop = Math.min(1, e.drop + dt / 0.55); busy = true;
      const b = ease.bounce(e.drop); e.obj.position.y = e.base.y + 0.5 * (1 - b);
      const squash = e.drop > 0.35 ? Math.sin((e.drop - 0.35) / 0.65 * Math.PI * 3) * 0.18 * (1 - e.drop) : 0;
      e.obj.scale.set(1 + squash, 1 - squash, 1 + squash);
      if (e.drop >= 1) { e.obj.scale.set(1, 1, 1); this.burst(e.base.clone().add(new THREE.Vector3(0, 0.1, 0)), 3, 'sparkle'); }
    }
    if (this.ring.visible) { const t = performance.now() / 1000; this.ring.material.opacity = 0.55 + 0.3 * Math.sin(t * 5); busy = true; }
    // particles
    for (const s of this.pool) if (s.visible) {
      const u = s.userData; u.life += dt; busy = true;
      if (u.life >= u.max) { s.visible = false; continue; }
      s.position.addScaledVector(u.vel, dt); u.vel.y -= dt * 0.2;
      const f = u.life / u.max, sc = u.size * (f < 0.2 ? f / 0.2 : 1) * (1 - f * 0.4);
      s.scale.set(sc, sc, sc); s.material.opacity = 1 - Math.pow(f, 2); s.material.rotation = u.life * 2;
    }
    if (this.showcase) {
      busy = true;
      this.turntable.rotation.y += dt * 0.55;
      this.showcase.acc += dt;
      if (this.showcase.acc > 0.28) { this.showcase.acc = 0; this.burst(new THREE.Vector3((Math.random() - 0.5) * 1.6, 0.4 + Math.random() * 2, (Math.random() - 0.5) * 0.8), 1, Math.random() < 0.5 ? 'heart' : 'sparkle'); }
    }
    if (busy || this.dirty) {
      this.renderer.render(this.scene, this.camera); this.dirty = false; this.frames = (this.frames || 0) + 1;
      this.adapt(busy, dt);
    }
  }

  // Lowers the resolution a step when a phone cannot keep up (measured only while animating).
  adapt(busy, dt) {
    const a = this.perf ||= { t: 0, n: 0, level: 0 };
    if (!busy || dt <= 0) { a.t = a.n = 0; return; }
    a.t += dt; a.n++;
    if (a.t < 1.5) return;
    const ms = a.t / a.n * 1000; a.t = a.n = 0;
    const steps = [Math.min(devicePixelRatio || 1, 2), 1.5, 1.25, 1];
    if (ms > 26 && a.level < steps.length - 1 && steps[a.level + 1] < this.renderer.getPixelRatio()) {
      a.level++; this.renderer.setPixelRatio(steps[a.level]); this.resize();
    }
  }

  // ---- showcase & photo --------------------------------------------------------------------------
  backdropTexture(id) {
    const b = byId(BACKDROPS, id);
    return canvasTexture(16, 256, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, b.top); g.addColorStop(1, b.bottom); c.fillStyle = g; c.fillRect(0, 0, w, h); });
  }
  setBackdrop(id) {
    const shop = id === 'shop';
    this.shop.visible = shop; this.podium.visible = !shop && !!this.showcase;
    if (this.scene.background?.isTexture) this.scene.background.dispose();
    this.scene.background = shop ? new THREE.Color('#fff1f4') : this.backdropTexture(id);
    this.scene.fog = shop ? new THREE.Fog('#ffe6ec', 12, 30) : null;
    if (!shop) this.podium.material.color.set(byId(BACKDROPS, id).bottom).lerp(new THREE.Color('#ffffff'), 0.55);
    this.dirty = true;
  }
  // Highest point of the decorated smoothie (cream, toppings or straw).
  topY() { return Math.max(CUP.H, this.field.max + 0.12, this.design?.straw ? Math.max(this.field.max + 0.5, CUP.H + 0.85) + 0.25 : 0); }
  setShowcase(on, backdrop = 'pink') {
    this.showcase = on ? { acc: 0, half: this.topY() / 2 + 0.28 } : null;
    this.nozzle.visible = false; this.select(null);
    if (this.ghost) this.ghost.visible = false;
    this.setBackdrop(on ? backdrop : 'shop');
    const top = this.topY();
    this.view.pitchGoal = on ? 0.24 : 0.34; this.view.targetGoal = on ? top / 2 : 1.45; this.view.zoomGoal = 1;
    if (on) { this.view.zoom = 1.3; sfx.chime(); this.burst(new THREE.Vector3(0, Math.max(CUP.H, this.field.max), 0), 12, 'heart'); }
    this.dirty = true;
  }

  // Renders the decorated smoothie at photo size and returns a canvas with the name and logo drawn on top.
  snapshot({ width = 1080, height = 1350, name = '', logo = true, backdrop = 'pink' } = {}) {
    const r = this.renderer, prevPR = r.getPixelRatio(), prevSize = { ...this.size };
    const saveView = { ...this.view };
    const top = this.topY(), saveShow = this.showcase;
    this.showcase = { ...(saveShow || { acc: 0 }), half: top / 2 + 0.06 };
    Object.assign(this.view, { pitch: 0.24, zoom: 1, targetY: top / 2 - 0.02 });
    r.setPixelRatio(1); r.setSize(width, height, false);
    this.updateCamera(width, height, height * 0.1, height * 0.17, true);
    this.ring.visible = false; const nozzleVis = this.nozzle.visible; this.nozzle.visible = false;
    r.render(this.scene, this.camera);
    const out = document.createElement('canvas'); out.width = width; out.height = height;
    const ctx = out.getContext('2d');
    ctx.drawImage(r.domElement, 0, 0, width, height);
    this.nozzle.visible = nozzleVis; this.ring.visible = !!this.selected;
    Object.assign(this.view, saveView); this.showcase = saveShow;
    r.setPixelRatio(prevPR); r.setSize(prevSize.w, prevSize.h, false); this.updateCamera(); this.dirty = true;
    drawOverlay(ctx, width, height, { name, logo, backdrop });
    return out;
  }

  // ---- item thumbnails rendered with the real models ----------------------------------------
  thumbnails(build, size = 128) {
    const r = this.renderer, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.05, 30);
    scene.environment = this.env; scene.environmentIntensity = 0.85;
    scene.add(new THREE.HemisphereLight('#fff6fa', '#e4dbff', 1.3));
    const l = new THREE.DirectionalLight('#fff3e8', 2.2); l.position.set(2, 4, 3); scene.add(l);
    const out = {}, pr = r.getPixelRatio(), px = Math.round(size * pr);
    const c = document.createElement('canvas'); c.width = c.height = px; const ctx = c.getContext('2d');
    r.setScissorTest(true); r.setClearColor(0x000000, 0);
    const savedBg = this.scene.background;
    for (const [key, make] of Object.entries(build)) {
      const { object, height = 0.3, center = 0, pitch = 0.45 } = make();
      scene.add(object);
      const dist = height / Math.tan(THREE.MathUtils.degToRad(15)) * 0.62;
      cam.position.set(0, center + Math.sin(pitch) * dist, Math.cos(pitch) * dist); cam.lookAt(0, center, 0); cam.updateProjectionMatrix();
      r.setViewport(0, 0, size, size); r.setScissor(0, 0, size, size); r.clear();
      r.render(scene, cam);
      ctx.clearRect(0, 0, px, px);
      ctx.drawImage(r.domElement, 0, r.domElement.height - px, px, px, 0, 0, px, px);
      out[key] = c.toDataURL('image/png');
      scene.remove(object);
    }
    r.setScissorTest(false); r.setViewport(0, 0, this.size.w, this.size.h); r.setClearColor(0x000000, 0);
    this.scene.background = savedBg; this.dirty = true;
    return out;
  }

  // Mini cream swirl for the cream thumbnails (same piping code, no screen involved).
  static swirlPoints(startR = 0.3) {
    const field = new HeightField({ base: 0, baseRadius: 0.5 }), pts = [];
    let n = 0, stamped = 0;
    for (const p of swirlPath(0, 0, startR)) {
      const ramp = [0.08, 0.55, 0.8, 0.94], s = n < 4 ? ramp[n] : 1, y = beadY(field, p.x, p.z);
      pts.push(p.x, y, p.z, s); n++;
      while (stamped < n - BEAD.lag) { stampStroke(field, pts, stamped, stamped + 1); stamped++; }
    }
    const i = pts.length - 4; [0.7, 0.45, 0.2, 0.05].forEach((s, k) => pts.push(pts[i], pts[i + 1] + 0.02 * (k + 1), pts[i + 2], s));
    return pts;
  }
  creamThumb(type) { const t = new Tube({ maxRings: 600, segs: 24, profile: creamProfile(BEAD.r), color: creamColor(byId(CREAMS, type).colors), material: this.creamMat }); t.setAll(Stage.swirlPoints()); return t.mesh; }

  // Frees what a removed object owned. Cached geometries/materials (models.js `once`, cream & syrup materials) are kept.
  disposeTree(o) {
    o.traverse(x => {
      if (!x.isMesh) return;
      if (x.geometry && !x.geometry.userData.shared) x.geometry.dispose();
      for (const m of Array.isArray(x.material) ? x.material : [x.material]) {
        if (!m || m.userData.shared) continue;
        if (m.map && !m.map.userData.shared) m.map.dispose();
        m.dispose();
      }
    });
  }

  stats() { const i = this.renderer.info; return { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, frames: this.frames || 0 }; }
}

// Name plate, logo and a few sparkles drawn over the exported photo.
function drawOverlay(ctx, w, h, { name, logo }) {
  const font = 'system-ui, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  // sparkles
  const star = (x, y, s, a) => { ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.fillStyle = '#ffffff'; ctx.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? s * 0.22 : s, an = i * Math.PI / 4; ctx.lineTo(Math.cos(an) * r, Math.sin(an) * r); } ctx.fill(); ctx.restore(); };
  [[0.14, 0.24, 26], [0.86, 0.3, 20], [0.1, 0.58, 16], [0.9, 0.62, 28], [0.2, 0.4, 12], [0.8, 0.46, 12]].forEach(([x, y, s], i) => star(w * x, h * y, s * (w / 1080), 0.75 - i * 0.06));
  const heart = (x, y, s, col) => { ctx.save(); ctx.translate(x, y); ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, s * 0.9); ctx.bezierCurveTo(-s * 1.2, s * 0.1, -s, -s * 0.9, 0, -s * 0.35); ctx.bezierCurveTo(s, -s * 0.9, s * 1.2, s * 0.1, 0, s * 0.9); ctx.fill(); ctx.restore(); };
  heart(w * 0.17, h * 0.33, 18 * w / 1080, 'rgba(255,143,179,0.85)'); heart(w * 0.84, h * 0.2, 14 * w / 1080, 'rgba(201,184,255,0.9)'); heart(w * 0.88, h * 0.74, 20 * w / 1080, 'rgba(255,143,179,0.8)');
  if (logo) {
    const s = w / 1080;
    ctx.font = `800 ${34 * s}px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const label = '찜질중 ♨ SMOOTHIE BAR', tw = ctx.measureText(label).width + 56 * s;
    ctx.fillStyle = 'rgba(255,255,255,0.78)'; ctx.beginPath(); ctx.roundRect(w / 2 - tw / 2, 54 * s, tw, 64 * s, 32 * s); ctx.fill();
    ctx.fillStyle = '#b4729a'; ctx.fillText(label, w / 2, 87 * s);
  }
  const title = name || '나의 스무디', s = w / 1080;
  ctx.font = `800 ${64 * s}px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const tw = Math.min(w - 120 * s, ctx.measureText(title).width + 110 * s), y = h - 150 * s;
  ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.shadowColor = 'rgba(180,120,160,0.25)'; ctx.shadowBlur = 30 * s; ctx.shadowOffsetY = 8 * s;
  ctx.beginPath(); ctx.roundRect(w / 2 - tw / 2, y - 58 * s, tw, 116 * s, 58 * s); ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#7d4f73'; ctx.fillText(title, w / 2, y + 2 * s, w - 180 * s);
  ctx.font = `600 ${26 * s}px ${font}`; ctx.fillStyle = 'rgba(125,79,115,0.6)';
  const d = new Date(); ctx.fillText(`${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`, w / 2, h - 62 * s);
}
