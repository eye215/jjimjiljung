// 캡슐 뽑기 POC 순수 로직 테스트(브라우저 없이 실행)
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
(async () => {
  const L = await import(pathToFileURL(path.resolve(__dirname, '../capsule/logic.js')).href);
  const products = [{ id: 'a', weight: 40 }, { id: 'b', weight: 35 }, { id: 'c', weight: 25 }];
  // 확률: 경계값과 분포
  assert.equal(L.pickProduct(products, () => 0).id, 'a');
  assert.equal(L.pickProduct(products, () => 0.399).id, 'a');
  assert.equal(L.pickProduct(products, () => 0.4).id, 'b');
  assert.equal(L.pickProduct(products, () => 0.75).id, 'c');
  assert.equal(L.pickProduct(products, () => 0.99999).id, 'c');
  let seed = 7; const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const n = 30000, hist = { a: 0, b: 0, c: 0 };
  for (let i = 0; i < n; i++) hist[L.pickProduct(products, rng).id]++;
  assert.ok(Math.abs(hist.a / n - 0.4) < 0.02 && Math.abs(hist.b / n - 0.35) < 0.02 && Math.abs(hist.c / n - 0.25) < 0.02, JSON.stringify(hist));
  assert.equal(L.pickProduct([{ id: 'z', weight: 0 }, { id: 'y', weight: 0 }], () => 0.6).id, 'y'); // 가중치가 모두 0이면 균등
  // 코인·크레딧
  const config = { testCoins: 3, storageKey: 'k' };
  const s = L.freshState(config);
  assert.equal(s.coins, 3);
  assert.equal(L.insertCoin(s), true); assert.equal(s.coins, 2); assert.equal(s.credit, 1);
  assert.equal(L.insertCoin(s), false, '크레딧이 남아 있으면 추가 투입 불가'); assert.equal(s.coins, 2);
  assert.equal(L.consumeCredit(s), true); assert.equal(s.credit, 0); assert.equal(s.draws, 1);
  assert.equal(L.consumeCredit(s), false);
  s.coins = 0; assert.equal(L.insertCoin(s), false);
  L.resetCoins(s, config); assert.equal(s.coins, 3);
  // 컬렉션(중복 허용)
  const p = { id: 'a' };
  let r = L.addToCollection(s, p, 1000); assert.equal(r.isNew, true); assert.equal(r.entry.count, 1);
  r = L.addToCollection(s, p, 2000); assert.equal(r.isNew, false); assert.equal(r.entry.count, 2); assert.equal(r.entry.firstAt, 1000); assert.equal(r.entry.lastAt, 2000);
  assert.equal(s.history.length, 2);
  // 저장/복원 + 손상 데이터
  const mem = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = v; } };
  L.saveState(mem, config, s);
  assert.deepEqual(L.loadState(mem, config).collection, s.collection);
  mem.d.k = '{bad json'; assert.equal(L.loadState(mem, config).coins, 3);
  mem.d.k = JSON.stringify({ v: 1, coins: -5, credit: 9, collection: null }); const fixed = L.loadState(mem, config);
  assert.equal(fixed.coins, 0); assert.equal(fixed.credit, 1); assert.deepEqual(fixed.collection, {});
  L.resetCollection(s); assert.deepEqual(s.collection, {});
  // 손잡이: 래칫(0 아래로 안 감), 큰 점프 제한, 딸깍 수
  assert.equal(L.advanceKnob(0, -0.5), 0);
  assert.ok(Math.abs(L.advanceKnob(1, 3) - 1.9) < 1e-9);
  assert.ok(Math.abs(L.advanceKnob(0, Math.PI * 2 - 0.1) - 0) < 1e-9, '-0.1로 감싸져 래칫에 막힘');
  assert.equal(L.clicksBetween(0, Math.PI, Math.PI / 6), 6);
  assert.equal(L.clicksBetween(0.1, 0.2, Math.PI / 6), 0);
  // 핸드오프 페이로드
  const prod = { id: 'strawberry-milk', fruit: 'strawberry', name: 'n', short: 's', tagline: 't', description: 'd', theme: { top: '#fff' }, model: { type: 'procedural' } };
  const h = L.handoffPayload(prod, { drawId: 'x', obtainedAt: 0, count: 2 });
  assert.equal(h.type, 'capsule-draw/product'); assert.equal(h.version, 1); assert.equal(h.product.id, 'strawberry-milk'); assert.equal(h.ownedCount, 2);
  assert.equal(h.obtainedAt, '1970-01-01T00:00:00.000Z');
  // 실제 데이터 파일 형식 검사
  const D = await import(pathToFileURL(path.resolve(__dirname, '../capsule/products.js')).href);
  const ids = new Set();
  for (const item of D.PRODUCTS) {
    assert.ok(item.id && !ids.has(item.id)); ids.add(item.id);
    for (const k of ['name', 'short', 'tagline', 'description', 'fruit']) assert.equal(typeof item[k], 'string', `${item.id}.${k}`);
    assert.ok(item.weight > 0); assert.ok(Array.isArray(item.particles) && item.particles.length);
    for (const k of ['top', 'bottom', 'light', 'key', 'accent']) assert.match(item.theme[k], /^#[0-9a-f]{6}$/i);
    assert.ok(['procedural', 'gltf'].includes(item.model.type));
  }
  assert.deepEqual([...ids], ['strawberry-milk', 'banana-cream', 'blueberry-jelly']);
  // 체험: 제품마다 패키지·제형·효과 데이터, 테스트 코인 1개
  for (const item of D.PRODUCTS) {
    for (const k of ['box', 'lid', 'wrap', 'pattern', 'ribbon']) assert.match(item.package[k], /^#[0-9a-f]{6}$/i, `${item.id}.package.${k}`);
    for (const k of ['color', 'shine', 'residue', 'tint']) assert.match(item.formula[k], /^#[0-9a-f]{6}$/i, `${item.id}.formula.${k}`);
    assert.equal(item.effect.footprint, item.fruit); assert.ok(item.effect.particles.length);
  }
  assert.equal(D.CONFIG.testCoins, 1);
  // 칠한 면적: 필요 셀만 세고, 같은 곳을 다시 칠해도 늘지 않음
  const req = new Uint8Array(10 * 10); for (let i = 0; i < 50; i++) req[i] = 1; // 아래 절반만 필요
  const g = L.createGrid(10, 10, req);
  assert.equal(L.coverage(g), 0);
  const added = L.markEllipse(g, 0.5, 0.25, 0.2, 0.2);
  assert.ok(added > 0); assert.equal(L.markEllipse(g, 0.5, 0.25, 0.2, 0.2), 0);
  const c1 = L.coverage(g); assert.ok(c1 > 0 && c1 < 1);
  L.markEllipse(g, 0.5, 0.9, 0.3, 0.1); assert.equal(L.coverage(g), c1, '필요 없는 셀은 진행도에 안 들어감');
  for (let y = 0; y < 5; y++) for (let x = 0; x < 10; x++) L.markEllipse(g, (x + 0.5) / 10, (y + 0.5) / 10, 0.06, 0.06);
  assert.equal(L.coverage(g), 1);
  // 닦기 격자: 칠한(필요) 셀만 필요 셀이 됨
  const w = L.gridFromMarks(g); assert.equal(w.required.reduce((a, b) => a + b, 0), 50); assert.equal(L.coverage(w), 0);
  // 뚜껑 돌리기: 반시계(화면 각도 -)로만 열림, 최대값에서 멈춤
  assert.equal(L.unscrew(0, 0.5, 6), 0);
  assert.ok(Math.abs(L.unscrew(0, -0.5, 6) - 0.5) < 1e-9);
  assert.equal(L.unscrew(5.9, -0.5, 6), 6);
  const ef = L.effectPayload(D.PRODUCTS[1], 0);
  assert.equal(ef.type, 'capsule-draw/effect'); assert.equal(ef.productId, 'banana-cream'); assert.equal(ef.effect.footprint, 'banana'); assert.equal(ef.unlockedAt, '1970-01-01T00:00:00.000Z');
  console.log('capsule logic ok', JSON.stringify(hist));
})().catch(e => { console.error(e); process.exit(1); });
