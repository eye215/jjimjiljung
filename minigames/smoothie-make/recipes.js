// Smoothie data and pure rules (no Three.js, no DOM): ingredients, recipes,
// colour mixing, blend judging and the result handed to the decorating module.
// Add an ingredient: one entry in INGREDIENTS (+ a model in models.js, or it
// falls back to a coloured clay blob). Add a recipe: one entry in RECIPES.

export const RESULT_VERSION = 1;

// `color` is the colour this ingredient gives the smoothie.
// `weight` is how strongly it tints the mix, `volume` how much the jar level
// rises per piece (in jar-height units, the jar is 1.75 tall inside).
// `perDrop` is how many pieces one drag drops, `max` caps drops per ingredient.
export const INGREDIENTS = {
  strawberry: { name: '딸기', unit: '개', color: '#F3ADC1', kind: 'fruit', model: 'strawberry', perDrop: 1, weight: 1, volume: 0.07, radius: 0.17, max: 6, sound: 'pop' },
  banana: { name: '바나나', unit: '개', color: '#F8DDA1', kind: 'fruit', model: 'banana', perDrop: 1, weight: 1.1, volume: 0.09, radius: 0.2, max: 4, sound: 'pop' },
  blueberry: { name: '블루베리', unit: '줌', color: '#C7A5DB', kind: 'fruit', model: 'blueberry', perDrop: 3, weight: 0.42, volume: 0.03, radius: 0.085, max: 5, sound: 'pop' },
  milk: { name: '우유', unit: '팩', color: '#FFF1E4', kind: 'liquid', model: 'milk', perDrop: 1, weight: 0.35, volume: 0.78, radius: 0, max: 2, sound: 'pour' },
  ice: { name: '얼음', unit: '개', color: '#FFF6F0', kind: 'ice', model: 'ice', perDrop: 1, weight: 0.1, volume: 0.05, radius: 0.13, max: 4, sound: 'ice' }
};

// `needs` counts drops (drags). `perfect` is the gauge window (0..1) where
// letting go of the blend button scores Perfect.
export const RECIPES = {
  strawberry: { name: '딸기 스무디', tagline: '새콤달콤 밀키 핑크', needs: { strawberry: 3, milk: 1, ice: 2 }, perfect: [0.62, 0.8], garnish: 'strawberry' },
  banana: { name: '바나나 스무디', tagline: '부드러운 버터 옐로우', needs: { banana: 2, milk: 1, ice: 2 }, perfect: [0.56, 0.74], garnish: 'banana' },
  blueberry: { name: '블루베리 스무디', tagline: '몽글몽글 소프트 라벤더', needs: { blueberry: 2, milk: 1, ice: 2 }, perfect: [0.66, 0.84], garnish: 'blueberry' }
};

// Seconds of holding to go from 0 to 100 %.
export const BLEND_SECONDS = 4.2;
// Letting go below this only pauses the blender (nothing is judged yet).
export const BLEND_MIN = 0.3;
// The cup stops pouring by itself at this fill (0..1 of its inner height).
export const CUP_FULL = 0.9;

const clamp01 = v => Math.min(1, Math.max(0, v));

function hexToRgb(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => v / 255);
}
const toLinear = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = c => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
export function rgbToHex(rgb) {
  return '#' + rgb.map(v => Math.round(clamp01(v) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}

// contents: { ingredientId: pieces } → mixed colour hex (paint-like average in linear light).
export function mixColor(contents, ingredients = INGREDIENTS) {
  let total = 0; const sum = [0, 0, 0];
  for (const [id, count] of Object.entries(contents)) {
    const ing = ingredients[id]; if (!ing || !count) continue;
    const w = ing.weight * count; total += w;
    hexToRgb(ing.color).forEach((c, i) => { sum[i] += toLinear(c) * w; });
  }
  if (!total) return ingredients.milk ? ingredients.milk.color : '#FFF1E4';
  return rgbToHex(sum.map(v => toSrgb(v / total)));
}

// Distinct fruit colours floating in the mix before it is smooth (up to 3).
export function fleckColors(contents, ingredients = INGREDIENTS) {
  const fruits = Object.entries(contents).filter(([id, n]) => n > 0 && ingredients[id]?.kind === 'fruit')
    .sort((a, b) => b[1] * ingredients[b[0]].weight - a[1] * ingredients[a[0]].weight).map(([id]) => ingredients[id].color);
  while (fruits.length && fruits.length < 3) fruits.push(fruits[fruits.length - 1]);
  return fruits.length ? fruits.slice(0, 3) : ['#FFF1E4', '#FFF1E4', '#FFF1E4'];
}

// drops: { ingredientId: drops } → per-need progress for the guide.
export function requirementStatus(recipe, drops) {
  const items = Object.entries(recipe.needs).map(([id, need]) => ({ id, need, have: drops[id] || 0, done: (drops[id] || 0) >= need }));
  return { items, ready: items.every(i => i.done) };
}

export function canDrop(id, drops, ingredients = INGREDIENTS) {
  const ing = ingredients[id];
  return !!ing && (drops[id] || 0) < ing.max;
}

// Release point on the gauge → 'perfect' | 'good' | null (null = just paused).
export function judgeBlend(progress, recipe) {
  if (progress < BLEND_MIN) return null;
  const [a, b] = recipe.perfect;
  return progress >= a && progress <= b ? 'perfect' : 'good';
}

// How chunky / airy the drink ends up, from where the blending stopped.
// Chunky stays when it was stopped early; over-blending makes it foamy.
export function textureFor(progress) {
  const p = clamp01(progress);
  const chunk = clamp01(1 - (p - 0.25) / 0.4) * 0.7;
  const foam = clamp01((p - 0.55) / 0.45);
  const smoothness = clamp01(1 - chunk);
  const label = p < 0.5 ? '알갱이가 톡톡' : p <= 0.86 ? '실크처럼 부드럽게' : '거품이 몽글몽글';
  return { smoothness: +smoothness.toFixed(3), foam: +foam.toFixed(3), label };
}

// Frustum (tapered cylinder) volume up to height h; used for jar ↔ cup pouring.
export function frustumVolume(h, rBottom, rTop, height) {
  const k = (rTop - rBottom) / height, x = Math.max(0, Math.min(h, height));
  // ∫ π (rB + k y)^2 dy from 0..x
  return Math.PI * (rBottom * rBottom * x + rBottom * k * x * x + (k * k * x * x * x) / 3);
}
export function frustumHeight(volume, rBottom, rTop, height) {
  let lo = 0, hi = height;
  if (volume >= frustumVolume(height, rBottom, rTop, height)) return height;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (frustumVolume(mid, rBottom, rTop, height) < volume) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

// The data the decorating module (03) receives.
export function buildResult({ recipeId, recipe = RECIPES[recipeId], contents, drops, judgement, progress, cupFill, cupId = 'classic-tumbler', now = new Date() }) {
  const texture = textureFor(progress);
  return {
    version: RESULT_VERSION,
    type: 'smoothie',
    recipeId,
    name: recipe.name,
    judgement,
    blend: { progress: +progress.toFixed(3), perfectZone: recipe.perfect.slice() },
    color: mixColor(contents),
    flecks: fleckColors(contents),
    texture,
    ingredients: Object.entries(drops).filter(([, n]) => n > 0).map(([id, n]) => ({ id, name: INGREDIENTS[id]?.name || id, drops: n, pieces: contents[id] || 0 })),
    extras: Object.keys(drops).filter(id => drops[id] > 0 && !(id in recipe.needs)),
    cup: { id: cupId, fill: +cupFill.toFixed(3) },
    garnishHint: recipe.garnish,
    createdAt: now.toISOString()
  };
}
