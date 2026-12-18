// 순수 로직(브라우저·Three.js 의존 없음): 확률 뽑기, 저장 상태, 손잡이 각도 누적, 핸드오프 페이로드.

export function pickProduct(products, rng = Math.random) {
  const total = products.reduce((s, p) => s + Math.max(0, Number(p.weight) || 0), 0);
  if (!(total > 0)) return products[Math.floor(rng() * products.length)];
  let roll = rng() * total;
  for (const p of products) {
    roll -= Math.max(0, Number(p.weight) || 0);
    if (roll < 0) return p;
  }
  return products[products.length - 1];
}

export function freshState(config) {
  return { v: 1, coins: config.testCoins, credit: 0, collection: {}, history: [], draws: 0 };
}

export function loadState(storage, config) {
  try {
    const raw = storage && storage.getItem(config.storageKey);
    if (!raw) return freshState(config);
    const s = JSON.parse(raw);
    if (!s || s.v !== 1) return freshState(config);
    return {
      v: 1,
      coins: clampInt(s.coins, 0, 99),
      credit: clampInt(s.credit, 0, 1),
      collection: typeof s.collection === 'object' && s.collection ? s.collection : {},
      history: Array.isArray(s.history) ? s.history.slice(-30) : [],
      draws: clampInt(s.draws, 0, 1e6)
    };
  } catch { return freshState(config); }
}

export function saveState(storage, config, state) {
  try { storage && storage.setItem(config.storageKey, JSON.stringify(state)); } catch { /* 저장 공간 없음: 무시 */ }
}

const clampInt = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.floor(Number(v) || 0)));

export function insertCoin(state) {
  if (state.coins <= 0 || state.credit > 0) return false;
  state.coins -= 1; state.credit = 1; return true;
}

export function consumeCredit(state) {
  if (state.credit <= 0) return false;
  state.credit = 0; state.draws += 1; return true;
}

export function addToCollection(state, product, now = Date.now()) {
  const prev = state.collection[product.id];
  const entry = prev ? { ...prev, count: prev.count + 1, lastAt: now } : { count: 1, firstAt: now, lastAt: now };
  state.collection[product.id] = entry;
  const drawId = `draw-${now.toString(36)}-${state.draws}`;
  state.history.push({ id: product.id, at: now, drawId });
  state.history = state.history.slice(-30);
  return { entry, isNew: !prev, drawId };
}

export function resetCoins(state, config) { state.coins = config.testCoins; return state; }
export function resetCollection(state) { state.collection = {}; state.history = []; return state; }

// 손잡이: 화면상 포인터 각도 변화(라디안, 시계 방향 +)를 받아 누적 각도를 갱신합니다.
// 반시계로는 0 아래로 내려가지 않고(래칫), 한 번에 너무 큰 점프는 잘라냅니다.
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function advanceKnob(total, delta, { maxStep = 0.9, min = 0 } = {}) {
  const d = Math.max(-maxStep, Math.min(maxStep, wrapAngle(delta)));
  return Math.max(min, total + d);
}

export function clicksBetween(a, b, stepRad) {
  return Math.max(0, Math.floor(b / stepRad) - Math.floor(a / stepRad));
}

// 립마스크 체험 모듈로 넘기는 데이터. 버전 필드를 두어 이후 모듈이 형식을 확인할 수 있게 합니다.
export function handoffPayload(product, { drawId, obtainedAt, count }) {
  return {
    type: 'capsule-draw/product',
    version: 1,
    source: 'capsule-draw-poc',
    drawId,
    obtainedAt: new Date(obtainedAt).toISOString(),
    ownedCount: count,
    product: {
      id: product.id,
      fruit: product.fruit,
      name: product.name,
      short: product.short,
      tagline: product.tagline,
      description: product.description,
      theme: { ...product.theme },
      model: { ...product.model }
    }
  };
}
