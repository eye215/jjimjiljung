// Smoothie decoration PoC: pure logic (design edits, undo/redo, save format, overlap rule, cream stacking).
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const mod = f => import(pathToFileURL(path.join(__dirname, '..', 'smoothie', f)).href);

(async () => {
  const { createDesign, reduce, History, resolveSpot, serialize, sanitize, sanitizeBlend, summarize } = await mod('design.js');
  const { HeightField, BEAD, beadY, stampStroke, swirlPath, NONE } = await mod('heightfield.js');
  const { TOPPINGS, LIMITS } = await mod('items.js');

  // edits are immutable and validated
  const d0 = createDesign();
  const d1 = reduce(d0, { type: 'cup', id: 'hearts' });
  assert.equal(d0.cup, 'clear'); assert.equal(d1.cup, 'hearts');
  assert.equal(reduce(d1, { type: 'cup', id: 'nope' }), d1, 'unknown cup ignored');
  assert.equal(reduce(d1, { type: 'straw', id: 'x' }), d1, 'unknown straw ignored');
  const d2 = reduce(reduce(d1, { type: 'accessory', id: 'ribbon' }), { type: 'accessory', id: 'ribbon' });
  assert.deepEqual(d2.accessories, [], 'accessory toggles');

  // history: undo/redo, meta changes are not undo steps
  const h = new History(createDesign());
  h.apply({ type: 'smoothie', id: 'banana' });
  h.apply({ type: 'addTopping', item: { id: 't1', type: 'cherry', x: 0, z: 0, yaw: 0, tilt: 0 } });
  h.apply({ type: 'meta', patch: { name: '바나나 구름' } });
  assert.equal(h.past.length, 2);
  assert.equal(h.now.name, '바나나 구름');
  h.undo(); assert.equal(h.now.toppings.length, 0); assert.equal(h.now.smoothie, 'banana');
  h.redo(); assert.equal(h.now.toppings.length, 1);
  h.undo(); h.apply({ type: 'cup', id: 'stars' }); assert.equal(h.canRedo, false, 'new edit clears redo');
  h.apply({ type: 'reset' }); assert.equal(h.now.cup, 'clear'); h.undo(); assert.equal(h.now.cup, 'stars', 'reset is undoable');
  assert.equal(reduce(createDesign(), { type: 'addTopping', item: { id: 's', type: 'nope' } }).toppings.length, 0);

  // limits
  let big = createDesign();
  for (let i = 0; i < LIMITS.toppings + 5; i++) big = reduce(big, { type: 'addTopping', item: { id: 't' + i, type: 'blueberry', x: 0, z: 0, yaw: 0 } });
  assert.equal(big.toppings.length, LIMITS.toppings, 'topping limit');

  // overlap: pieces get pushed apart, a full spot is refused
  const r = TOPPINGS.find(t => t.id === 'strawberry').radius;
  const spot = resolveSpot(0.01, 0, r, [{ x: 0, z: 0, r }]);
  assert(spot.ok && Math.hypot(spot.x, spot.z) >= r * 2 * 0.82 - 1e-6, 'pushed out of the other piece');
  const crowd = []; for (let k = 0, a = 0; k < 12; k++, a = k * Math.PI / 6) for (const rr of [0, 0.15, 0.3, 0.45]) crowd.push({ x: Math.cos(a) * rr, z: Math.sin(a) * rr, r: 0.16 });
  assert.equal(resolveSpot(0.05, 0.05, r, crowd).ok, false, 'crowded top refuses');
  assert(Math.hypot(resolveSpot(0.9, 0, 0.1, []).x, 0) <= 0.56, 'kept on the cup');

  // save format: round trip and hostile input
  let d = createDesign({ smoothie: 'blueberry', cup: 'gradient', straw: 'heart', accessories: ['ribbon', 'lipcharm'], name: '라벤더' });
  d = reduce(d, { type: 'addCream', stroke: { id: 'c1', type: 'twotone', pts: [0, 1.5, 0, 1, 0.1, 1.5, 0, 1, 0.2, 1.52, 0, 1] } });
  d = reduce(d, { type: 'addSyrup', stroke: { id: 'y1', type: 'caramel', pts: [0, 0, 1, 0.1, 0.1, 1] } });
  d = reduce(d, { type: 'addSprinkles', batch: { id: 's1', pts: [0.1, 0.1, 1, 2] } });
  const back = sanitize(serialize(d));
  assert.deepEqual(JSON.parse(serialize(back)), JSON.parse(serialize(d)), 'round trip');
  const evil = sanitize({ cup: '<img>', straw: 'heart', accessories: ['ribbon', 'ribbon', 'x'], creams: [{ type: 'vanilla', pts: [1e9, 'a', null, 2, 0, 0, 0, 1] }], toppings: [{ type: 'cherry', x: 99, z: -99, yaw: 'q' }, { type: 'sprinkles', x: 0, z: 0 }], name: '<script>' + 'x'.repeat(50) });
  assert.equal(evil.cup, 'clear'); assert.deepEqual(evil.accessories, ['ribbon']);
  assert.equal(evil.creams[0].pts.every(Number.isFinite), true); assert(evil.creams[0].pts[0] <= 0.8);
  assert.equal(evil.toppings.length, 1, 'spray item is not a piece'); assert.equal(evil.toppings[0].x, 0.7);
  assert(!evil.name.includes('<') && evil.name.length <= 20);
  assert.equal(sanitize('not json').cup, 'clear');
  assert.deepEqual(sanitizeBlend({ base: 'banana', colors: ['#ffeeaa', 'red'], name: '내 블렌드' }), { base: 'banana', colors: ['#ffeeaa'], name: '내 블렌드' });
  assert.equal(sanitizeBlend({ base: 'x' }), null);
  const sum = summarize(d);
  assert.equal(sum.kind, 'jjimjiljung.smoothie-decoration'); assert.deepEqual(sum.creams, ['twotone']); assert.equal(sum.toppings.sprinkles, 1);

  // cream: a held swirl climbs well above the rim and the surface can be hit from above
  const field = new HeightField({ base: 1.45, baseRadius: 0.56 });
  const pts = []; let n = 0, stamped = 0;
  for (const p of swirlPath(0, 0, 0.47)) { pts.push(p.x, beadY(field, p.x, p.z), p.z, 1); n++; while (stamped < n - BEAD.lag) { stampStroke(field, pts, stamped, stamped + 1); stamped++; } }
  stampStroke(field, pts, stamped, n);
  assert(n > 250 && n < LIMITS.strokePoints, 'swirl length ' + n);
  assert(field.max > 1.55 + 0.5, 'swirl rises above the rim: ' + field.max.toFixed(2));
  assert(field.sample(0, 0) > field.sample(0.4, 0), 'peak in the middle');
  const hit = field.raycast([0, 4, 2], [0, -2.2, -2].map(v => v / Math.hypot(2.2, 2)));
  assert(hit && hit.y > 1.5, 'ray hits the cream');
  assert.equal(field.raycast([3, 5, 3], [0, 1, 0]), null, 'ray going away misses');
  assert.equal(field.sample(0.74, 0.74), NONE, 'outside the cup is empty');
  const nrm = field.normal(0.25, 0); assert(nrm[0] > 0.2 && nrm[1] > 0, 'side of the swirl faces outward');

  console.log('PASS smoothie logic', JSON.stringify({ swirlPoints: n, height: +(field.max - 1.55).toFixed(2) }));
})().catch(e => { console.error(e); process.exit(1); });
