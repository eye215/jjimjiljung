// 3D particle bursts in the shared clay style: puffs (soft balls), sparkles (4-point stars that
// always face the camera) and "shapes" (tiny copies of any game object, e.g. mini fruits).
import { THREE, PALETTE, clay } from './style.js?v=mg-1';

function starGeometry() {
  const s = new THREE.Shape(), n = 4;
  for (let i = 0; i <= n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? .28 : 1; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? s.lineTo(x, y) : s.moveTo(x, y); }
  return new THREE.ShapeGeometry(s);
}

export function createFx(scene, camera) {
  const live = [];
  const puffGeo = new THREE.SphereGeometry(1, 16, 12), starGeo = starGeometry();
  const puffMat = clay(PALETTE.milkyCream, { bump: 0 });
  const starMats = [PALETTE.bananaCream, '#ffffff', PALETTE.strawberryMilk, PALETTE.lavenderLight].map(c => new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, toneMapped: false }));
  const tmp = new THREE.Vector3();
  function add(object, { pos, vel, spin = 0, life = .8, size = 1, gravity = -6, drag = 1.5, shrink = true, face = false, fade = false }) {
    object.position.copy(pos); object.scale.setScalar(size); scene.add(object);
    live.push({ object, vel: vel.clone(), spin: new THREE.Vector3(spin * (Math.random() - .5), spin * (Math.random() - .5), spin * (Math.random() - .5)), life, age: 0, size, gravity, drag, shrink, face, fade });
  }
  const rand = (a, b) => a + Math.random() * (b - a);
  const dirUp = (spread = 1, up = 1) => new THREE.Vector3(rand(-1, 1) * spread, rand(.4, 1) * up, rand(-1, 1) * spread);
  return {
    puff(pos, count = 5, color = null, scale = 1) {
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(puffGeo, color ? clay(color, { bump: 0 }) : puffMat);
        add(m, { pos: tmp.copy(pos).add(new THREE.Vector3(rand(-.08, .08), rand(-.05, .08), rand(-.08, .08))), vel: dirUp(1.3, 1.1).multiplyScalar(rand(.6, 1.4)), life: rand(.35, .6), size: rand(.05, .1) * scale, gravity: -1, drag: 4 });
      }
    },
    sparkle(pos, count = 8, power = 1) {
      for (let i = 0; i < count; i++) {
        const m = new THREE.Mesh(starGeo, starMats[i % starMats.length]);
        add(m, { pos, vel: dirUp(1.6, 1.4).multiplyScalar(rand(1.2, 2.4) * power), life: rand(.45, .8), size: rand(.06, .12) * Math.sqrt(power), gravity: -2.5, drag: 2.5, face: true });
      }
    },
    // A ring of sparkles (combo / milestone).
    ring(pos, count = 14, radius = 1.6) {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2, m = new THREE.Mesh(starGeo, starMats[i % starMats.length]);
        add(m, { pos, vel: new THREE.Vector3(Math.cos(a) * radius * 1.8, 1.2 + Math.sin(a * 3) * .3, Math.sin(a) * radius * 1.8), life: .7, size: .1, gravity: -1.5, drag: 3, face: true });
      }
    },
    // Tiny copies of game objects (`make()` returns a fresh Object3D).
    shapes(pos, make, count = 4, { power = 1, size = .35, life = 1.1, spread = 1.4 } = {}) {
      for (let i = 0; i < count; i++) add(make(i), { pos, vel: dirUp(spread, 1.6).multiplyScalar(rand(1.6, 2.8) * power), spin: 12, life: rand(.8, 1) * life, size: rand(.75, 1.15) * size, gravity: -7, drag: .8 });
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const p = live[i]; p.age += dt;
        if (p.age >= p.life) { scene.remove(p.object); live.splice(i, 1); continue; }
        p.vel.y += p.gravity * dt; p.vel.multiplyScalar(Math.exp(-p.drag * dt));
        p.object.position.addScaledVector(p.vel, dt);
        if (p.face) p.object.quaternion.copy(camera.quaternion);
        else { p.object.rotation.x += p.spin.x * dt; p.object.rotation.y += p.spin.y * dt; p.object.rotation.z += p.spin.z * dt; }
        const t = p.age / p.life;
        // Pop in quickly, then shrink away (soft, no hard disappear).
        const s = p.size * Math.min(1, t * 8) * (p.shrink ? 1 - t ** 2.2 : 1);
        p.object.scale.setScalar(Math.max(1e-4, s));
      }
    },
    clear() { for (const p of live) scene.remove(p.object); live.length = 0; },
    get count() { return live.length; }
  };
}
