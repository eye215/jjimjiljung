// Fruit types for the harvest game. Each type builds a real 3D clay model whose pivot is where
// it hangs from the plant (so it grows out of the stem), and can blend unripe → ripe.
// Add a fruit: write `build()` + `mini()` and a plant in diorama.js, then list it in config.
import { THREE, PALETTE, clay } from '../common/style.js?v=mg-1';
import { mergeVertices } from '../../vendor/three-addons/BufferGeometryUtils.js';

const sphere = new THREE.SphereGeometry(1, 20, 14);
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 14);

// ---------- Strawberry ----------
const BERRY_TOP = .36, BERRY_TIP = -.5;
const berryRadius = u => .43 * Math.sin(Math.PI * Math.min(1, u) ** 1.55) ** .62;
const berryGeometry = (() => {
  const pts = [];
  for (let i = 0; i <= 32; i++) { const u = i / 32; pts.push(new THREE.Vector2(Math.max(1e-3, berryRadius(u)) * (i === 0 || i === 32 ? 0 : 1), BERRY_TIP + u * (BERRY_TOP - BERRY_TIP))); }
  const g = new THREE.LatheGeometry(pts, 40); g.deleteAttribute('uv'); g.deleteAttribute('normal');
  const m = mergeVertices(g); m.computeVertexNormals(); return m;
})();
// Seeds sit on the surface along a golden spiral, each a tiny cream grain facing outwards.
const seedMatrices = (() => {
  const list = [], o = new THREE.Object3D(), n = 30;
  for (let i = 0; i < n; i++) {
    const u = .14 + (i / n) * .7, a = i * 2.399963, r = berryRadius(u) * .985, y = BERRY_TIP + u * (BERRY_TOP - BERRY_TIP);
    o.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    o.lookAt(Math.cos(a) * r * 3, y + .1, Math.sin(a) * r * 3);
    o.scale.set(.022, .032, .012); o.updateMatrix(); list.push(o.matrix.clone());
  }
  return list;
})();
const leafMat = clay(PALETTE.mintDeep), stemMat = clay(PALETTE.mintDark);

function strawberryCalyx(parent, size = 1) {
  const g = new THREE.Group(); g.position.y = BERRY_TOP - .02;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + .3, leaf = new THREE.Mesh(sphere, leafMat);
    leaf.scale.set(.075, .03, .2); leaf.position.set(Math.cos(a) * .15, .01, Math.sin(a) * .15);
    leaf.rotation.y = -a + Math.PI / 2; leaf.rotateX(.28); leaf.castShadow = true; g.add(leaf);
  }
  const stem = new THREE.Mesh(cylinder, stemMat); stem.scale.set(.03, .16, .03); stem.position.y = .09; stem.rotation.z = .15; g.add(stem);
  g.scale.setScalar(size); parent.add(g); return g;
}

const strawberry = {
  id: 'strawberry', name: '딸기',
  colors: { unripe: '#DCEBCC', ripe: PALETTE.berry, seedUnripe: '#C3D9AE', seedRipe: '#FFF1D9' },
  // Hangs from the calyx: the pivot is at the top, the body below.
  build() {
    const root = new THREE.Group(), body = new THREE.Group(); body.position.y = -BERRY_TOP - .06; root.add(body);
    const mat = clay(this.colors.unripe, { gloss: .35 }), seedMat = clay(this.colors.seedUnripe, { bump: 0 });
    const mesh = new THREE.Mesh(berryGeometry, mat); mesh.castShadow = true; body.add(mesh);
    const seeds = new THREE.InstancedMesh(sphere, seedMat, seedMatrices.length); seedMatrices.forEach((m, i) => seeds.setMatrixAt(i, m)); body.add(seeds);
    strawberryCalyx(body);
    const a = new THREE.Color(this.colors.unripe), b = new THREE.Color(this.colors.ripe), sa = new THREE.Color(this.colors.seedUnripe), sb = new THREE.Color(this.colors.seedRipe);
    return { root, body, center: new THREE.Vector3(0, -BERRY_TOP - .1, 0), radius: .45,
      setRipeness(t) { mat.color.copy(a).lerp(b, t); seedMat.color.copy(sa).lerp(sb, t); },
      setGlow(v) { mat.emissive.set(PALETTE.strawberryMilk); mat.emissiveIntensity = v; },
      dispose() { mat.dispose(); seedMat.dispose(); } };
  },
  // Small ripe copy for particles, the basket and icons (shared materials).
  mini() {
    const g = new THREE.Group(), mesh = new THREE.Mesh(berryGeometry, miniMats.berry); mesh.castShadow = true; g.add(mesh);
    const seeds = new THREE.InstancedMesh(sphere, miniMats.seed, seedMatrices.length); seedMatrices.forEach((m, i) => seeds.setMatrixAt(i, m)); g.add(seeds);
    strawberryCalyx(g); return g;
  }
};

// ---------- Banana ----------
// A capsule, softly five-sided, tapered at both ends and bent along an arc.
const BANANA_LEN = .82, BANANA_BEND = .78;
const bananaGeometry = (() => {
  const g = new THREE.CapsuleGeometry(.2, BANANA_LEN - .4, 8, 28); g.deleteAttribute('uv'); g.deleteAttribute('normal');
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); v.y += BANANA_LEN / 2;
    const t = THREE.MathUtils.clamp(v.y / BANANA_LEN, 0, 1);
    const taper = .38 + .62 * Math.sin(Math.PI * THREE.MathUtils.clamp(t * 1.02 - .01, 0, 1)) ** .7;
    const facet = 1 + .045 * Math.cos(5 * Math.atan2(v.z, v.x));
    v.x *= taper * facet; v.z *= taper * facet;
    const th = v.y / BANANA_BEND, rr = BANANA_BEND - v.x;
    p.setXYZ(i, BANANA_BEND - rr * Math.cos(th), rr * Math.sin(th), v.z);
  }
  const m = mergeVertices(g); m.computeVertexNormals(); return m;
})();
const bananaTip = (() => { const th = BANANA_LEN / BANANA_BEND; return new THREE.Vector3(BANANA_BEND - BANANA_BEND * Math.cos(th), BANANA_BEND * Math.sin(th), 0); })();
const tipMat = clay(PALETTE.cocoaDeep), stalkMat = clay('#D8CC97');

function bananaDetails(parent) {
  const stalk = new THREE.Mesh(cylinder, stalkMat); stalk.scale.set(.045, .16, .045); stalk.position.y = -.04; parent.add(stalk);
  const tip = new THREE.Mesh(sphere, tipMat); tip.scale.setScalar(.04); tip.position.copy(bananaTip); parent.add(tip);
}

const banana = {
  id: 'banana', name: '바나나',
  colors: { unripe: '#C6DDB0', ripe: PALETTE.banana },
  // Pivot at the stalk; the fruit curves up and out from the bunch.
  build() {
    const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
    const mat = clay(this.colors.unripe, { gloss: .3 });
    const mesh = new THREE.Mesh(bananaGeometry, mat); mesh.castShadow = true; body.add(mesh); bananaDetails(body);
    const a = new THREE.Color(this.colors.unripe), b = new THREE.Color(this.colors.ripe);
    return { root, body, center: new THREE.Vector3(.2, .42, 0), radius: .5,
      setRipeness(t) { mat.color.copy(a).lerp(b, t); },
      setGlow(v) { mat.emissive.set(PALETTE.bananaCream); mat.emissiveIntensity = v; },
      dispose() { mat.dispose(); } };
  },
  mini() {
    const g = new THREE.Group(), inner = new THREE.Group(); inner.position.set(-.2, -.42, 0); g.add(inner);
    const mesh = new THREE.Mesh(bananaGeometry, miniMats.banana); mesh.castShadow = true; inner.add(mesh); bananaDetails(inner); return g;
  }
};

// ---------- Blueberry ----------
// A plump, slightly flattened ball with the little five-point crown blueberries wear on top.
// Pivot at the top (it hangs from a short stem); the crown faces up and a little forward.
const BLUE_R = .3;
const blueGeometry = (() => {
  const g = new THREE.SphereGeometry(1, 28, 20); g.deleteAttribute('uv'); g.deleteAttribute('normal');
  const p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const facet = 1 + .025 * Math.cos(5 * Math.atan2(v.z, v.x)); p.setXYZ(i, v.x * BLUE_R * facet, v.y * BLUE_R * .86, v.z * BLUE_R * facet); }
  const m = mergeVertices(g); m.computeVertexNormals(); return m;
})();
function blueberryCrown(parent, mat, size = 1) {
  const g = new THREE.Group(); g.position.y = BLUE_R * .8;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2, tip = new THREE.Mesh(sphere, mat);
    tip.scale.set(.035, .03, .07); tip.position.set(Math.cos(a) * .07, .01, Math.sin(a) * .07); tip.rotation.y = -a + Math.PI / 2; tip.rotateX(-.5); g.add(tip);
  }
  const dimple = new THREE.Mesh(sphere, mat); dimple.scale.set(.06, .02, .06); g.add(dimple);
  g.scale.setScalar(size); parent.add(g); return g;
}
const blueStemMat = clay(PALETTE.mintDark);
const blueberry = {
  id: 'blueberry', name: '블루베리',
  colors: { unripe: '#D3E6C4', ripe: '#8E84D6', crownUnripe: '#B9D3A4', crownRipe: '#5E5499' },
  build() {
    const root = new THREE.Group(), body = new THREE.Group(); body.position.y = -BLUE_R * .86 - .08; root.add(body);
    const mat = clay(this.colors.unripe, { gloss: .45 }), crownMat = clay(this.colors.crownUnripe, { bump: 0 });
    const mesh = new THREE.Mesh(blueGeometry, mat); mesh.castShadow = true; body.add(mesh);
    blueberryCrown(body, crownMat);
    const stem = new THREE.Mesh(cylinder, blueStemMat); stem.scale.set(.025, .12, .025); stem.position.y = BLUE_R * .86 + .05; body.add(stem);
    const a = new THREE.Color(this.colors.unripe), b = new THREE.Color(this.colors.ripe), ca = new THREE.Color(this.colors.crownUnripe), cb = new THREE.Color(this.colors.crownRipe);
    return { root, body, center: new THREE.Vector3(0, -BLUE_R * .86 - .08, 0), radius: .36,
      setRipeness(t) { mat.color.copy(a).lerp(b, t); crownMat.color.copy(ca).lerp(cb, t); },
      setGlow(v) { mat.emissive.set(PALETTE.lavenderLight); mat.emissiveIntensity = v; },
      dispose() { mat.dispose(); crownMat.dispose(); } };
  },
  mini() {
    const g = new THREE.Group(), mesh = new THREE.Mesh(blueGeometry, miniMats.blue); mesh.castShadow = true; g.add(mesh);
    blueberryCrown(g, miniMats.blueCrown); return g;
  }
};

const miniMats = { berry: clay(strawberry.colors.ripe, { gloss: .35 }), seed: clay(strawberry.colors.seedRipe, { bump: 0 }), banana: clay(banana.colors.ripe, { gloss: .3 }),
  blue: clay(blueberry.colors.ripe, { gloss: .45 }), blueCrown: clay(blueberry.colors.crownRipe, { bump: 0 }) };

export const FRUITS = { strawberry, banana, blueberry };
