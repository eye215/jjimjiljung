// The harvest diorama: a warm mini greenhouse on a round toy base, with snow outside, a
// strawberry planter, a toy banana tree and a cream basket. Plants expose fruit "spots"
// (anchors where a fruit grows); the basket exposes heap slots for harvested fruit.
import { THREE, PALETTE, clay, roundedBox, roundedDisc, contactShadow } from '../common/style.js?v=mg-1';

const sphere = new THREE.SphereGeometry(1, 24, 16);
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 24);
const mesh = (geo, mat, parent, { pos = [0, 0, 0], scale = null, rot = null, shadow = true, receive = false } = {}) => {
  const m = new THREE.Mesh(geo, mat); m.position.set(...pos); if (scale) m.scale.set(...(Array.isArray(scale) ? scale : [scale, scale, scale])); if (rot) m.rotation.set(...rot);
  m.castShadow = shadow; m.receiveShadow = receive; parent.add(m); return m;
};
const tube = (points, radius, mat, parent) => {
  const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), 24, radius, 10, false), mat);
  m.castShadow = true; parent.add(m); return m;
};

// ---------- Strawberry planter ----------
function buildStrawberryBed(parent, at) {
  const bed = new THREE.Group(); bed.position.set(...at); parent.add(bed);
  const W = 3.7, H = .62, D = 1.5;
  mesh(roundedBox(W, H, D, .2, 6), clay(PALETTE.lavender), bed, { pos: [0, H / 2, 0], receive: true });
  // A soft lip band and a little heart badge on the front.
  mesh(roundedBox(W + .08, .14, D + .08, .07, 4), clay(PALETTE.lavenderLight), bed, { pos: [0, H - .03, 0], receive: true });
  const soil = mesh(roundedBox(W - .3, .2, D - .3, .1, 4), clay(PALETTE.cocoa), bed, { pos: [0, H, 0], receive: true });
  // Soft soil crumbs.
  const crumbMat = clay(PALETTE.cocoaDeep);
  for (let i = 0; i < 26; i++) mesh(sphere, crumbMat, bed, { pos: [(Math.random() - .5) * (W - .6), H + .1, (Math.random() - .5) * (D - .6)], scale: [.06, .03, .06], shadow: false });
  const heartShape = new THREE.Shape(); heartShape.moveTo(0, -.12); heartShape.bezierCurveTo(-.2, .02, -.12, .17, 0, .07); heartShape.bezierCurveTo(.12, .17, .2, .02, 0, -.12);
  const heart = new THREE.Mesh(new THREE.ExtrudeGeometry(heartShape, { depth: .04, bevelEnabled: true, bevelThickness: .03, bevelSize: .03, bevelSegments: 4, curveSegments: 16 }), clay(PALETTE.strawberryMilk));
  heart.position.set(0, H * .45, D / 2 + .01); bed.add(heart);
  const leafA = clay(PALETTE.softMint), leafB = clay(PALETTE.mintDeep), stemMat = clay(PALETTE.mintDeep);
  const spots = [], plants = [];
  // Three plants; each holds fruit hanging over the front lip and resting on top.
  const layout = [
    { x: -1.25, fruits: [{ a: [-.34, .86, .86], tilt: [-.25, 0, .15] }, { a: [.3, 1.0, .3], tilt: [-.95, 0, -.2] }] },
    { x: 0, fruits: [{ a: [-.3, .86, .86], tilt: [-.25, 0, .1] }, { a: [.36, .86, .86], tilt: [-.2, 0, -.15] }, { a: [-.05, 1.05, .42], tilt: [-1.05, 0, 0] }] },
    { x: 1.25, fruits: [{ a: [.32, .86, .86], tilt: [-.25, 0, -.15] }, { a: [-.28, 1.0, .3], tilt: [-.95, 0, .2] }] }
  ];
  for (const p of layout) {
    const plant = new THREE.Group(); plant.position.set(p.x, H + .08, -.1); bed.add(plant); plants.push(plant);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + p.x, leaf = new THREE.Group(); leaf.rotation.y = a; plant.add(leaf);
      const blade = mesh(sphere, i % 2 ? leafA : leafB, leaf, { pos: [0, .2, .26], scale: [.17, .07, .3] }); blade.rotation.x = -.55;
    }
    mesh(sphere, leafB, plant, { pos: [0, .26, 0], scale: [.16, .14, .16] });
    for (const f of p.fruits) {
      const anchor = new THREE.Group(); anchor.position.set(p.x + f.a[0], f.a[1], f.a[2] - .1); anchor.rotation.set(...f.tilt); bed.add(anchor);
      // Each fruit hangs from its own little stem.
      tube([[p.x, H + .25, -.1], [p.x + f.a[0] * .6, f.a[1] + .22, (f.a[2] - .1) * .55], [p.x + f.a[0], f.a[1] + .06, f.a[2] - .1]], .022, stemMat, bed);
      spots.push({ type: 'strawberry', anchor, scale: .72, plant });
    }
  }
  const shadow = contactShadow(W + 1, D + 1, .3); shadow.position.set(0, .01, 0); bed.add(shadow);
  return { group: bed, spots, plants };
}

// ---------- Banana tree ----------
function buildBananaTree(parent, at) {
  const tree = new THREE.Group(); tree.position.set(...at); parent.add(tree);
  const pot = mesh(new THREE.CylinderGeometry(.62, .5, .6, 40), clay(PALETTE.strawberryMilk), tree, { pos: [0, .3, 0], receive: true });
  mesh(new THREE.TorusGeometry(.62, .08, 14, 48), clay('#F7C4D2'), tree, { pos: [0, .6, 0], rot: [Math.PI / 2, 0, 0] });
  mesh(new THREE.CylinderGeometry(.56, .56, .06, 40), clay(PALETTE.cocoa), tree, { pos: [0, .6, 0], receive: true });
  // Trunk: stacked soft segments, each a little narrower.
  const trunkA = clay('#EAD8BC'), trunkB = clay('#DFC6A3');
  let y = .6;
  for (let i = 0; i < 6; i++) {
    const h = .42, r0 = .25 - i * .018, r1 = r0 - .03;
    mesh(new THREE.CylinderGeometry(r1, r0, h, 28), i % 2 ? trunkB : trunkA, tree, { pos: [Math.sin(i * .8) * .03, y + h / 2, 0] });
    mesh(new THREE.TorusGeometry(r1 + .01, .045, 10, 28), trunkB, tree, { pos: [Math.sin(i * .8) * .03, y + h, 0], rot: [Math.PI / 2, 0, 0] });
    y += h;
  }
  const crown = new THREE.Group(); crown.position.set(0, y, 0); tree.add(crown);
  const leafMats = [clay(PALETTE.softMint), clay('#AACDB3'), clay(PALETTE.mintDeep)];
  const leaves = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + .39, g = new THREE.Group(); g.rotation.y = a; crown.add(g);
    // Leaves facing the camera stand up so the banana bunch below stays in view.
    const front = Math.max(0, Math.cos(a - .25));
    const tilt = new THREE.Group(); tilt.rotation.x = .3 + (i % 2) * .2 - front * .95; g.add(tilt);
    // Two puffy lobes make a leaf that arches up then droops.
    mesh(sphere, leafMats[i % 3], tilt, { pos: [0, .12, .55], scale: [.34, .07, .62], rot: [-.25, 0, 0] });
    mesh(sphere, leafMats[(i + 1) % 3], tilt, { pos: [0, -.12, 1.15], scale: [.3, .06, .5], rot: [.35, 0, 0] });
    leaves.push(tilt);
  }
  mesh(sphere, leafMats[0], crown, { pos: [0, .18, 0], scale: [.46, .3, .46] });
  // Bunch stalk curving toward the camera, ending in a lavender banana blossom.
  const stalkMat = clay('#C9D3A3');
  const bunch = new THREE.Group(); tree.add(bunch);
  tube([[0, y, .05], [0, y - .25, .45], [0, y - .9, .62], [0, y - 1.35, .6]], .065, stalkMat, bunch);
  const bud = mesh(sphere, clay(PALETTE.lavenderDeep), bunch, { pos: [0, y - 1.5, .6], scale: [.14, .22, .14] });
  const spots = [];
  const tiers = [{ y: y - .55, z: .66, angles: [-1.15, 0, 1.15] }, { y: y - 1.02, z: .7, angles: [-.6, .6] }];
  const basis = new THREE.Matrix4(), out = new THREE.Vector3(), up = new THREE.Vector3();
  for (const tier of tiers) for (const a of tier.angles) {
    const hub = new THREE.Group(); hub.position.set(0, tier.y, tier.z); hub.rotation.y = a; bunch.add(hub);
    // Local banana axes: grows along +y and curves toward +x. Point +y outward (slightly down)
    // and +x up, so each banana leaves the stalk sideways and curls up toward the sky.
    out.set(0, -.3, 1).normalize(); up.set(0, 1, .3).normalize();
    const anchor = new THREE.Group(); basis.makeBasis(up, out, new THREE.Vector3().crossVectors(up, out)); anchor.quaternion.setFromRotationMatrix(basis);
    anchor.position.set(0, 0, .06); hub.add(anchor);
    spots.push({ type: 'banana', anchor, scale: 1.0, plant: bunch });
  }
  const shadow = contactShadow(1.9, 1.9, .32); shadow.position.y = .01; tree.add(shadow);
  return { group: tree, spots, leaves, crown, bunch, bud };
}

// ---------- Blueberry bush ----------
// A round lavender planter with a puffy mint bush; berries hang in little clusters on its face.
function buildBlueberryBush(parent, at) {
  const bush = new THREE.Group(); bush.position.set(...at); bush.scale.setScalar(1.15); parent.add(bush);
  const R = 1.05, H = .62;
  mesh(new THREE.CylinderGeometry(R, R * .86, H, 48), clay(PALETTE.lavender), bush, { pos: [0, H / 2, 0], receive: true });
  mesh(new THREE.TorusGeometry(R, .08, 14, 56), clay(PALETTE.lavenderLight), bush, { pos: [0, H, 0], rot: [Math.PI / 2, 0, 0] });
  mesh(new THREE.CylinderGeometry(R - .06, R - .06, .06, 48), clay(PALETTE.cocoa), bush, { pos: [0, H, 0], receive: true });
  const leafA = clay(PALETTE.softMint), leafB = clay(PALETTE.mintDeep), leafC = clay('#AACDB3'), twig = clay(PALETTE.mintDark);
  const crown = new THREE.Group(); crown.position.y = H; bush.add(crown);
  // Puffy leaf clumps (back ones taller so the front berries stay in view).
  const clumps = [[0, .95, -.35, .62], [-.55, .78, -.2, .5], [.55, .78, -.2, .5], [-.3, .5, .25, .42], [.32, .52, .25, .42], [0, 1.35, -.45, .42], [-.75, .45, -.05, .34], [.75, .45, -.05, .34]];
  clumps.forEach(([x, y, z, r], i) => mesh(sphere, [leafA, leafB, leafC][i % 3], crown, { pos: [x, y, z], scale: [r, r * .85, r * .8] }));
  const spots = [];
  const berries = [[-.62, .62, .5], [-.22, .48, .72], [.24, .5, .72], [.62, .64, .5], [-.42, 1.02, .42], [.04, .92, .56], [.46, 1.02, .42], [-.1, 1.38, .18]];
  for (const [x, y, z] of berries) {
    const anchor = new THREE.Group(); anchor.position.set(x, y, z); anchor.rotation.set(-.35, 0, -x * .25); crown.add(anchor);
    tube([[x * .6, y + .18, z - .25], [x * .9, y + .14, z - .08], [x, y + .02, z]], .018, twig, crown);
    spots.push({ type: 'blueberry', anchor, scale: .72, plant: crown });
  }
  const shadow = contactShadow(2.6, 2.4, .3); shadow.position.y = .01; bush.add(shadow);
  return { group: bush, spots, crown };
}

// ---------- Basket ----------
function buildBasket(parent, at) {
  const root = new THREE.Group(); root.position.set(...at); root.userData.size = 1.25; root.scale.setScalar(1.25); parent.add(root);
  const basket = new THREE.Group(); root.add(basket);
  const outer = [[0, 0], [.56, 0], [.63, .03], [.7, .16], [.8, .38], [.9, .58], [.95, .68]];
  const inner = [[.9, .72], [.84, .62], [.74, .4], [.64, .2], [.55, .12], [0, .12]];
  const prof = [...outer, ...inner].map(([x, y]) => new THREE.Vector2(x, y));
  const cream = clay(PALETTE.milkyCream), weave = clay('#F2DFC8'), weaveDeep = clay('#E8CFB2');
  mesh(new THREE.LatheGeometry(prof, 56), cream, basket, { receive: true });
  const rAt = y => { for (let i = 1; i < outer.length; i++) if (y <= outer[i][1]) { const [x0, y0] = outer[i - 1], [x1, y1] = outer[i]; return x0 + (x1 - x0) * (y - y0) / (y1 - y0); } return .95; };
  // Woven look: horizontal braids plus slanted ribs, all soft and round.
  for (const [i, h] of [.08, .19, .3, .41, .52, .62].entries()) mesh(new THREE.TorusGeometry(rAt(h) + .01, .05, 12, 64), i % 2 ? weave : weaveDeep, basket, { pos: [0, h, 0], rot: [Math.PI / 2, 0, 0] });
  mesh(new THREE.TorusGeometry(.94, .075, 14, 64), weaveDeep, basket, { pos: [0, .71, 0], rot: [Math.PI / 2, 0, 0] });
  // Handle tipped back so it never hides the fruit pile.
  const handle = mesh(new THREE.TorusGeometry(.88, .06, 12, 48, Math.PI), weaveDeep, basket, { pos: [0, .72, -.05] });
  handle.rotation.x = -.62;
  // Strawberry-milk ribbon bow on the front.
  const ribbon = clay(PALETTE.strawberryMilk), bow = new THREE.Group(); bow.position.set(0, .5, .86); bow.rotation.x = -.25; basket.add(bow);
  mesh(sphere, ribbon, bow, { pos: [-.15, .02, 0], scale: [.15, .1, .06], rot: [0, 0, .35] });
  mesh(sphere, ribbon, bow, { pos: [.15, .02, 0], scale: [.15, .1, .06], rot: [0, 0, -.35] });
  mesh(sphere, clay('#F6BFD0'), bow, { scale: [.07, .07, .06] });
  mesh(sphere, ribbon, bow, { pos: [-.07, -.12, 0], scale: [.04, .11, .03], rot: [0, 0, -.3] });
  mesh(sphere, ribbon, bow, { pos: [.07, -.12, 0], scale: [.04, .11, .03], rot: [0, 0, .3] });
  const heap = new THREE.Group(); basket.add(heap);
  const shadow = contactShadow(2.4, 2.4, .35); shadow.position.y = .01; root.add(shadow);
  // Heap slots: rings that shrink as the pile rises, so the basket visibly fills up.
  const slots = [];
  for (let layer = 0; slots.length < 60; layer++) {
    const n = Math.max(1, 7 - layer), r = Math.max(0, .5 - layer * .08);
    for (let k = 0; k < n; k++) { const a = k * (Math.PI * 2 / n) + layer * .7; slots.push(new THREE.Vector3(Math.cos(a) * r, .24 + layer * .15, Math.sin(a) * r)); }
    if (layer >= 4) slots.push(new THREE.Vector3(0, .24 + layer * .15 + .05, 0));
  }
  let squash = 0, squashVel = 0;
  return {
    root, basket, heap,
    slot: i => slots[Math.min(i, slots.length - 1)].clone().add(new THREE.Vector3(0, i >= slots.length ? (i - slots.length) * .02 : 0, 0)),
    worldSlot(i) { return basket.localToWorld(this.slot(i)); },
    bounce(power = 1) { squashVel -= 5 * power; },
    update(dt) {
      // Spring squash on landings.
      squashVel += (-squash * 180 - squashVel * 12) * dt; squash += squashVel * dt;
      basket.scale.set(1 - squash * .5, 1 + squash, 1 - squash * .5);
    },
    reset() { heap.clear(); squash = squashVel = 0; }
  };
}

// ---------- Greenhouse, snow and decor ----------
function buildGreenhouse(scene) {
  const g = new THREE.Group(); scene.add(g);
  const frame = clay('#FFF7EE'), R = 4.5, Z = -3.1;
  // Toy base.
  const base = mesh(roundedDisc(5.4, .5, .22), clay('#FFF9F6'), g, { pos: [0, -.25, 0], receive: true, shadow: false });
  mesh(new THREE.TorusGeometry(5.32, .1, 12, 96), clay(PALETTE.lavenderLight), g, { pos: [0, -.06, 0], rot: [Math.PI / 2, 0, 0], shadow: false });
  // Stepping stones and grass tufts.
  const stoneMats = [clay(PALETTE.bananaCream), clay(PALETTE.strawberryMilk), clay(PALETTE.lavenderLight)];
  [[-1.9, 2.4], [-2.7, 1.5], [1.9, 2.5], [2.8, 1.6], [-3.2, .3], [3.3, .4]].forEach(([x, z], i) => mesh(roundedDisc(.32 + (i % 2) * .06, .08, .04, 28), stoneMats[i % 3], g, { pos: [x, .02, z], receive: true, shadow: false }));
  const tuftMat = [clay(PALETTE.softMint), clay(PALETTE.mintDeep)];
  [[-3.6, 2.2], [3.7, 2.1], [-1.3, 3.6], [1.4, 3.7], [-4.2, -.8], [4.1, -1.2], [-.8, -2.4], [3.4, -2.2]].forEach(([x, z], i) => {
    for (let k = 0; k < 3; k++) mesh(sphere, tuftMat[(i + k) % 2], g, { pos: [x + (k - 1) * .14, .1, z + (k % 2) * .08], scale: [.13, .16 + k * .03, .13] });
  });
  // Low lavender wall, then the glass arch with soft frames.
  mesh(roundedBox(2 * R + .4, .55, .36, .14, 5), clay(PALETTE.lavender), g, { pos: [0, .27, Z], receive: true });
  const glass = new THREE.Mesh(new THREE.CircleGeometry(R, 64, 0, Math.PI), new THREE.MeshPhysicalMaterial({ color: '#F4EEF8', roughness: .2, transparent: true, opacity: .32, depthWrite: false }));
  glass.position.set(0, .5, Z - .05); g.add(glass);
  mesh(new THREE.TorusGeometry(R, .1, 14, 80, Math.PI), frame, g, { pos: [0, .5, Z] });
  for (const x of [-3, -1.5, 0, 1.5, 3]) { const h = Math.sqrt(R * R - x * x); mesh(cylinder, frame, g, { pos: [x, .5 + h / 2, Z], scale: [.055, h, .055] }); }
  for (const y of [1.5, 3]) { const w = 2 * Math.sqrt(R * R - y * y); mesh(cylinder, frame, g, { pos: [0, .5 + y, Z], scale: [.05, w, .05], rot: [0, 0, Math.PI / 2] }); }
  // Warm string lights hanging along the arch.
  const bulbMats = [PALETTE.bananaCream, '#FFE7C2', PALETTE.strawberryMilk].map(c => new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const r = x.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,236,190,.9)'); r.addColorStop(1, 'rgba(255,236,190,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const glowMat = new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, opacity: .8 });
  const wire = [], bulbs = [];
  for (let i = 0; i <= 22; i++) {
    const a = Math.PI * (.06 + .88 * i / 22), sag = Math.abs(Math.sin(i * Math.PI / 2.75)) * .22;
    const p = new THREE.Vector3(Math.cos(a) * (R - .35), .5 + Math.sin(a) * (R - .35) - sag, Z + .2); wire.push(p);
    if (i % 2 === 0) {
      const b = mesh(sphere, bulbMats[(i / 2) % 3], g, { pos: [p.x, p.y - .08, p.z], scale: .07, shadow: false });
      const s = new THREE.Sprite(glowMat); s.position.copy(b.position); s.scale.setScalar(.55); g.add(s); bulbs.push(s);
    }
  }
  const wireMesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wire), 120, .012, 6), clay('#E9D7C6')); g.add(wireMesh);
  // Outside: snowy hills and toy pines, seen softly through the glass.
  const snow = clay('#FFFFFF', { bump: .6 });
  [[-3.4, -5, 1.6, .9], [0, -5.6, 2.4, 1.2], [3.6, -5.1, 1.8, 1], [-1.6, -4.4, 1.2, .55], [1.8, -4.3, 1.1, .5]].forEach(([x, z, sx, sy]) => mesh(sphere, snow, g, { pos: [x, 0, z], scale: [sx, sy, 1.2], shadow: false }));
  const pineMat = clay(PALETTE.mintDeep);
  [[-2.4, -4.6, 1], [2.7, -4.7, 1.15], [-.4, -5.2, .85], [4, -4.2, .8], [-4, -4.0, .75]].forEach(([x, z, s]) => {
    for (let k = 0; k < 3; k++) {
      mesh(new THREE.ConeGeometry(.55 - k * .14, .6, 24), pineMat, g, { pos: [x, .5 * s + (.4 + k * .38) * s, z], scale: s, shadow: false });
      mesh(new THREE.ConeGeometry(.42 - k * .12, .2, 24), snow, g, { pos: [x, .5 * s + (.62 + k * .38) * s, z], scale: s, shadow: false });
    }
  });
  const flakes = new THREE.BufferGeometry(), N = 140, pos = new Float32Array(N * 3), speed = new Float32Array(N);
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - .5) * 11; pos[i * 3 + 1] = Math.random() * 6; pos[i * 3 + 2] = -3.6 - Math.random() * 2.5; speed[i] = .25 + Math.random() * .35; }
  flakes.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const flakeTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); const r = x.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
  const points = new THREE.Points(flakes, new THREE.PointsMaterial({ size: .12, map: flakeTex, transparent: true, depthWrite: false, color: '#ffffff' })); g.add(points);
  // Cozy decor inside: a lavender watering can and a warm lantern.
  const can = new THREE.Group(); can.position.set(-3.3, 0, 1.2); can.rotation.y = .7; g.add(can);
  const canMat = clay(PALETTE.lavenderDeep);
  mesh(new THREE.CylinderGeometry(.3, .34, .5, 32), canMat, can, { pos: [0, .25, 0] });
  mesh(sphere, canMat, can, { pos: [0, .5, 0], scale: [.3, .1, .3] });
  tube([[.25, .2, 0], [.5, .45, 0], [.62, .62, 0]], .05, canMat, can);
  mesh(new THREE.TorusGeometry(.2, .045, 10, 24, Math.PI * 1.2), canMat, can, { pos: [-.12, .55, 0], rot: [0, 0, .3] });
  const lantern = new THREE.Group(); lantern.position.set(3.4, 0, 1.0); g.add(lantern);
  mesh(roundedBox(.5, .1, .5, .04, 3), clay(PALETTE.lavender), lantern, { pos: [0, .05, 0] });
  mesh(roundedBox(.42, .5, .42, .08, 4), new THREE.MeshPhysicalMaterial({ color: '#FFF4DF', roughness: .3, transparent: true, opacity: .55 }), lantern, { pos: [0, .35, 0], shadow: false });
  mesh(sphere, new THREE.MeshBasicMaterial({ color: '#FFE2A8', toneMapped: false }), lantern, { pos: [0, .33, 0], scale: [.09, .14, .09], shadow: false });
  mesh(new THREE.ConeGeometry(.36, .2, 4), clay(PALETTE.lavender), lantern, { pos: [0, .7, 0], rot: [0, Math.PI / 4, 0] });
  const lanternGlow = new THREE.Sprite(glowMat); lanternGlow.position.set(0, .36, 0); lanternGlow.scale.setScalar(1.3); lantern.add(lanternGlow);
  const lanternLight = new THREE.PointLight('#ffd9a0', 1.2, 4, 2); lanternLight.position.set(0, .4, 0); lantern.add(lanternLight);
  return {
    group: g, base,
    update(dt, t) {
      const p = flakes.attributes.position;
      for (let i = 0; i < N; i++) { let y = p.getY(i) - speed[i] * dt; if (y < 0) y += 6; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t * .8 + i) * .05 * dt); }
      p.needsUpdate = true;
      bulbs.forEach((s, i) => { s.material.opacity = .65 + .2 * Math.sin(t * 2 + i); });
      lanternGlow.scale.setScalar(1.25 + .08 * Math.sin(t * 3.1));
    }
  };
}

export function buildDiorama(scene, fruitIds) {
  const greenhouse = buildGreenhouse(scene);
  const plants = [];
  const bed = fruitIds.includes('strawberry') ? buildStrawberryBed(scene, [-.45, 0, .45]) : null;
  const tree = fruitIds.includes('banana') ? buildBananaTree(scene, [1.75, 0, -1.55]) : null;
  const bush = fruitIds.includes('blueberry') ? buildBlueberryBush(scene, bed ? [-2.3, 0, -1.6] : [-.25, 0, -.75]) : null;
  if (bed) plants.push(bed); if (tree) plants.push(tree); if (bush) plants.push(bush);
  const basket = buildBasket(scene, [0, 0, 2.85]);
  const spots = plants.flatMap(p => p.spots);
  return {
    greenhouse, bed, tree, bush, basket, spots,
    update(dt, t) {
      greenhouse.update(dt, t); basket.update(dt);
      // Gentle breathing of the leaves so the toy garden feels alive.
      if (tree) { tree.leaves.forEach((l, i) => { l.rotation.z = Math.sin(t * 1.3 + i) * .035; }); tree.bunch.rotation.z = Math.sin(t * 1.1) * .02; tree.bud.scale.y = .2 + Math.sin(t * 2) * .006; }
      if (bush) { bush.crown.rotation.z = Math.sin(t * 1.1) * .015; bush.crown.scale.y = 1 + Math.sin(t * 1.6) * .015; }
      if (bed) bed.plants.forEach((p, i) => { p.rotation.y = Math.sin(t * .9 + i * 2) * .05; p.scale.y = 1 + Math.sin(t * 1.7 + i) * .02; });
    }
  };
}
