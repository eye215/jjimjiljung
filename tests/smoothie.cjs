// Pure smoothie rules: data integrity, colour mixing, guide, judging, texture,
// pour volumes and the result handed to the decorating module.
const assert = require('node:assert/strict');
(async () => {
  const R = await import('../smoothie/recipes.js');
  // Every recipe only needs known ingredients, with a sane Perfect window.
  for (const [id, r] of Object.entries(R.RECIPES)) {
    for (const k of Object.keys(r.needs)) assert(R.INGREDIENTS[k], `${id} needs known ${k}`);
    assert(r.perfect[0] > R.BLEND_MIN && r.perfect[1] < 1 && r.perfect[0] < r.perfect[1], `${id} perfect window`);
    for (const [k, n] of Object.entries(r.needs)) assert(n <= R.INGREDIENTS[k].max, `${id} need ${k} within max`);
  }
  for (const [id, ing] of Object.entries(R.INGREDIENTS)) assert.match(ing.color, /^#[0-9A-F]{6}$/i, id);
  // Brief's colours.
  assert.equal(R.INGREDIENTS.strawberry.color, '#F3ADC1'); assert.equal(R.INGREDIENTS.banana.color, '#F8DDA1');
  assert.equal(R.INGREDIENTS.blueberry.color, '#C7A5DB'); assert.equal(R.INGREDIENTS.milk.color, '#FFF1E4');
  // Mixing: a pure ingredient keeps its colour; each recipe leans to its fruit.
  assert.equal(R.mixColor({ strawberry: 2 }), '#F3ADC1');
  assert.equal(R.mixColor({}), '#FFF1E4');
  const hue = hex => { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return { r, g, b }; };
  const s = hue(R.mixColor({ strawberry: 3, milk: 1, ice: 2 })), b = hue(R.mixColor({ banana: 2, milk: 1, ice: 2 })), u = hue(R.mixColor({ blueberry: 6, milk: 1, ice: 2 }));
  assert(s.r > s.g + 25 && s.b > s.g, 'strawberry stays pink'); assert(b.r > b.b + 40 && b.g > b.b + 30, 'banana stays yellow'); assert(u.b > u.g + 20, 'blueberry stays lavender');
  assert.deepEqual(R.fleckColors({ strawberry: 1, blueberry: 3, milk: 1 }).length, 3);
  // Guide.
  const rec = R.RECIPES.strawberry;
  assert.equal(R.requirementStatus(rec, {}).ready, false);
  assert.equal(R.requirementStatus(rec, { strawberry: 3, milk: 1, ice: 1 }).ready, false);
  assert.equal(R.requirementStatus(rec, { strawberry: 4, milk: 1, ice: 2, banana: 1 }).ready, true);
  assert.equal(R.canDrop('milk', { milk: 2 }), false); assert.equal(R.canDrop('milk', { milk: 1 }), true); assert.equal(R.canDrop('nope', {}), false);
  // Judging: below the minimum only pauses; inside the window is Perfect; anything else is Good.
  assert.equal(R.judgeBlend(0.1, rec), null);
  assert.equal(R.judgeBlend(0.5, rec), 'good'); assert.equal(R.judgeBlend(0.7, rec), 'perfect'); assert.equal(R.judgeBlend(1, rec), 'good');
  // Texture follows the release point.
  assert(R.textureFor(0.4).smoothness < R.textureFor(0.7).smoothness); assert(R.textureFor(1).foam > R.textureFor(0.6).foam);
  assert.equal(R.textureFor(0.7).label, '실크처럼 부드럽게');
  // Volumes: the height ↔ volume inverse round-trips.
  const V = R.frustumVolume(0.8, 0.5, 0.645, 1.75); assert(Math.abs(R.frustumHeight(V, 0.5, 0.645, 1.75) - 0.8) < 1e-6);
  assert(Math.abs(R.frustumVolume(1, 1, 1, 1) - Math.PI) < 1e-9);
  // Result data for 03.
  const res = R.buildResult({ recipeId: 'strawberry', contents: { strawberry: 3, milk: 1, ice: 2, banana: 1 }, drops: { strawberry: 3, milk: 1, ice: 2, banana: 1 }, judgement: 'perfect', progress: 0.7, cupFill: 0.88, now: new Date('2026-12-18T00:00:00Z') });
  assert.equal(res.version, 1); assert.equal(res.type, 'smoothie'); assert.equal(res.name, '딸기 스무디');
  assert.deepEqual(res.extras, ['banana']); assert.equal(res.ingredients.length, 4); assert.equal(res.cup.fill, 0.88);
  assert.equal(res.createdAt, '2026-12-18T00:00:00.000Z'); assert.doesNotThrow(() => JSON.parse(JSON.stringify(res)));
  // Adding a recipe is data only.
  R.RECIPES.mixed = { name: '베리 바나나', tagline: '', needs: { banana: 1, blueberry: 1, milk: 1 }, perfect: [0.6, 0.8] };
  assert.equal(R.requirementStatus(R.RECIPES.mixed, { banana: 1, blueberry: 1, milk: 1 }).ready, true);
  delete R.RECIPES.mixed;
  console.log('smoothie rules tests passed');
})().catch(e => { console.error(e); process.exit(1); });
