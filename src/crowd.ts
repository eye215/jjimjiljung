// Virtual users: random placement, wandering with turns, idle/walk, a gather mode where
// everyone heads for one spot, separation so they do not overlap, and the optimisation
// switches (LOD proxy, culling, animation update rate, shadows).
import * as THREE from 'three';
import type { CharacterInstance, CharacterTemplate, Settings } from './types';
import { seeded } from './shared';

export const PLAZA = 26;                       // half-size of the walkable square (m)
const SPEED = 1.4, RADIUS = .45, CELL = 1.5;

interface Agent {
  c: CharacterInstance; pos: THREE.Vector3; heading: number; target: THREE.Vector3;
  walking: boolean; wait: number; animAcc: number; far: boolean; slot: number;
}

export function createCrowd(scene: THREE.Scene) {
  const agents: Agent[] = [];
  let rnd = seeded(1);
  let template: CharacterTemplate | null = null;
  const gatherPoint = new THREE.Vector3(0, 0, 0);
  // Far LOD: one instanced low-poly figure for every far character (one draw call).
  const proxyGeometry = (() => {
    const body = new THREE.CapsuleGeometry(.24, .5, 2, 6); body.translate(0, .62, 0);
    const head = new THREE.SphereGeometry(.3, 8, 6); head.translate(0, 1.38, 0);
    const g = new THREE.BufferGeometry();
    const merge = [body.toNonIndexed(), head.toNonIndexed()];
    const pos = new Float32Array(merge.reduce((n, x) => n + x.attributes.position.count * 3, 0));
    let o = 0; for (const m of merge) { pos.set(m.attributes.position.array as Float32Array, o); o += m.attributes.position.count * 3; }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
  })();
  const proxyMaterial = new THREE.MeshStandardMaterial({ roughness: .9 });
  let proxy: THREE.InstancedMesh = new THREE.InstancedMesh(proxyGeometry, proxyMaterial, 1);
  proxy.count = 0; proxy.frustumCulled = false; scene.add(proxy);
  const marker = new THREE.Mesh(new THREE.RingGeometry(3.6, 4, 48), new THREE.MeshBasicMaterial({ color: '#ff7a59', transparent: true, opacity: .55 }));
  marker.rotation.x = -Math.PI / 2; marker.position.y = .02; marker.visible = false; scene.add(marker);

  const randomSpot = (gather: boolean) => gather
    ? gatherPoint.clone().add(new THREE.Vector3((rnd() - .5) * 7, 0, (rnd() - .5) * 7))
    : new THREE.Vector3((rnd() * 2 - 1) * PLAZA, 0, (rnd() * 2 - 1) * PLAZA);

  function populate(next: CharacterTemplate, settings: Settings) {
    clear(); template = next; rnd = seeded(20261203);
    if (proxy.instanceMatrix.count < settings.count) {
      scene.remove(proxy); proxy.dispose();
      proxy = new THREE.InstancedMesh(proxyGeometry, proxyMaterial, Math.max(1, settings.count)); proxy.count = 0; proxy.frustumCulled = false; scene.add(proxy);
    }
    for (let i = 0; i < settings.count; i++) {
      const c = template.create(rnd);
      const pos = randomSpot(false);
      c.root.position.copy(pos); scene.add(c.root);
      c.setShadow(settings.shadows); c.setCulling(settings.cull);
      agents.push({ c, pos, heading: rnd() * Math.PI * 2, target: randomSpot(settings.gather), walking: rnd() < .6, wait: rnd() * 3, animAcc: rnd() / 15, far: false, slot: i });
    }
  }
  function clear() { for (const a of agents) a.c.dispose(); agents.length = 0; proxy.count = 0; }
  function apply(settings: Settings) {
    for (const a of agents) { a.c.setShadow(settings.shadows); a.c.setCulling(settings.cull); a.target = randomSpot(settings.gather); a.walking = true; }
    marker.visible = settings.gather;
  }

  // Uniform grid for neighbour lookups (separation), rebuilt every frame: O(n).
  const grid = new Map<number, Agent[]>();
  const key = (x: number, z: number) => (Math.floor(x / CELL) + 512) * 1024 + Math.floor(z / CELL) + 512;
  const frustum = new THREE.Frustum(), projView = new THREE.Matrix4(), sphere = new THREE.Sphere(new THREE.Vector3(), 1.1);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3();
  const stats = { visible: 0, far: 0, animated: 0 };

  function update(dt: number, elapsed: number, camera: THREE.Camera, settings: Settings) {
    grid.clear();
    for (const a of agents) { const k = key(a.pos.x, a.pos.z); let cell = grid.get(k); if (!cell) grid.set(k, cell = []); cell.push(a); }
    projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(projView);
    const interval = settings.animRate === '30' ? 1 / 30 : settings.animRate === '15' ? 1 / 15 : 0;
    stats.visible = stats.far = stats.animated = 0; let proxies = 0;
    for (const a of agents) {
      // Behaviour: walk to the target, then wait a moment and pick another one.
      if (a.walking) {
        const dx = a.target.x - a.pos.x, dz = a.target.z - a.pos.z, d = Math.hypot(dx, dz);
        if (d < .3) { a.walking = false; a.wait = 1 + rnd() * (settings.gather ? 2 : 4); }
        else {
          let vx = dx / d, vz = dz / d;
          // Separation from neighbours in the 3×3 cells around.
          const cx = Math.floor(a.pos.x / CELL), cz = Math.floor(a.pos.z / CELL);
          for (let ix = -1; ix <= 1; ix++) for (let iz = -1; iz <= 1; iz++) {
            const cell = grid.get((cx + ix + 512) * 1024 + cz + iz + 512); if (!cell) continue;
            for (const b of cell) {
              if (b === a) continue;
              const ox = a.pos.x - b.pos.x, oz = a.pos.z - b.pos.z, od = Math.hypot(ox, oz);
              if (od < RADIUS * 2 && od > 1e-4) { const push = (RADIUS * 2 - od) / (RADIUS * 2) * 1.6; vx += ox / od * push; vz += oz / od * push; }
            }
          }
          const len = Math.hypot(vx, vz) || 1;
          a.pos.x = THREE.MathUtils.clamp(a.pos.x + vx / len * SPEED * dt, -PLAZA, PLAZA);
          a.pos.z = THREE.MathUtils.clamp(a.pos.z + vz / len * SPEED * dt, -PLAZA, PLAZA);
          const want = Math.atan2(vx, vz); let turn = want - a.heading; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
          a.heading += turn * Math.min(1, dt * 8);
        }
      } else if ((a.wait -= dt) <= 0) { a.target = randomSpot(settings.gather); a.walking = true; }
      a.c.setMoving(a.walking);
      a.c.root.position.copy(a.pos); a.c.root.rotation.y = a.heading;

      const distance = a.pos.distanceTo(camera.position);
      sphere.center.set(a.pos.x, .85, a.pos.z);
      const inView = !settings.cull || frustum.intersectsSphere(sphere);
      a.far = settings.lod && distance > settings.lodDistance;
      a.c.root.visible = inView && !a.far;
      if (inView) stats.visible++;
      if (a.far && inView) {
        stats.far++;
        const bob = a.walking ? Math.abs(Math.sin(elapsed * 9 + a.slot)) * .05 : 0;
        m4.compose(p.set(a.pos.x, bob, a.pos.z), q.setFromAxisAngle(up, a.heading), s.set(1, 1, 1));
        proxy.setMatrixAt(proxies, m4); proxy.setColorAt(proxies, a.c.proxyColor); proxies++;
      }
      // Animation: only for drawn, near characters (when culling), at the chosen rate.
      if (a.c.root.visible || !settings.cull) {
        const every = settings.animRate === 'distance' ? (distance < 15 ? 0 : 1 / 10) : interval;
        a.animAcc += dt;
        if (a.animAcc >= every) { a.c.mixer.update(a.animAcc); a.animAcc = 0; stats.animated++; }
      }
    }
    proxy.count = proxies; proxy.instanceMatrix.needsUpdate = true; if (proxy.instanceColor) proxy.instanceColor.needsUpdate = true;
  }
  function setGatherPoint(x: number, z: number) { gatherPoint.set(x, 0, z); marker.position.set(x, .02, z); }
  return { populate, clear, apply, update, setGatherPoint, stats, get count() { return agents.length; }, get template() { return template; } };
}
