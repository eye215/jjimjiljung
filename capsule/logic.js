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

// ---- 화장대 체험: 칠한/닦은 면적 계산(UV 격자) ----
// required: 셀마다 1이면 진행도 계산에 포함. mark: 붓이 지나간 셀.
export function createGrid(w, h, required = null) {
  return { w, h, required: required || new Uint8Array(w * h).fill(1), mark: new Uint8Array(w * h), need: 0, done: 0, init: false };
}
function tally(g) { if (!g.init) { g.need = g.required.reduce((s, v) => s + v, 0); g.init = true; } }
// (u, v)는 0~1, ru·rv는 UV 단위 반지름(타원 붓). 새로 칠한 필요 셀 수를 돌려줌.
export function markEllipse(g, u, v, ru, rv) {
  tally(g);
  let added = 0;
  const x0 = Math.max(0, Math.floor((u - ru) * g.w)), x1 = Math.min(g.w - 1, Math.floor((u + ru) * g.w));
  const y0 = Math.max(0, Math.floor((v - rv) * g.h)), y1 = Math.min(g.h - 1, Math.floor((v + rv) * g.h));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const cu = (x + 0.5) / g.w, cv = (y + 0.5) / g.h, du = (cu - u) / ru, dv = (cv - v) / rv;
    if (du * du + dv * dv > 1) continue;
    const i = y * g.w + x;
    if (!g.mark[i]) { g.mark[i] = 1; if (g.required[i]) { g.done++; added++; } }
  }
  return added;
}
export function coverage(g) { tally(g); return g.need ? g.done / g.need : 0; }
// 칠한 셀만 다음 단계(닦기)의 필요 셀로 삼을 때
export function gridFromMarks(g) { const req = new Uint8Array(g.w * g.h); for (let i = 0; i < req.length; i++) req[i] = g.mark[i] && g.required[i] ? 1 : 0; return createGrid(g.w, g.h, req); }

// 뚜껑 돌리기(반시계 = 열기): 화면 각도 변화(시계 +)를 받아 열린 각도를 늘림
export function unscrew(total, screenDelta, max) {
  return Math.max(0, Math.min(max, total - wrapAngle(screenDelta)));
}

// 효과 획득 기록
export function effectPayload(product, now = Date.now()) {
  return { type: 'capsule-draw/effect', version: 1, productId: product.id, fruit: product.fruit, effect: { ...product.effect }, unlockedAt: new Date(now).toISOString() };
}
