// 립마스크 화장대 체험 POC 브라우저 테스트: 390px 모바일 터치로 언박싱 → 덜기 → 바르기 → 취침 → 닦기 → 특수 효과
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'test-results');
fs.mkdirSync(output, { recursive: true });
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const rel = decodeURIComponent(url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname);
  const file = path.resolve(root, '.' + rel);
  if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
  fs.readFile(file, (error, data) => {
    if (error) return res.writeHead(404).end();
    const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.glb': 'model/gltf-binary' };
    res.setHeader('Content-Type', types[path.extname(file)] || 'text/plain');
    res.end(data);
  });
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = (process.env.TEST_URL || `http://127.0.0.1:${server.address().port}/`) + 'capsule/';
  const browser = await chromium.launch({ headless: true, ...(process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : {}), args: ['--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage(); page.setDefaultTimeout(120000);
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    // 뽑기에서 넘어온 것처럼 handoff를 넣어 둠(바나나)
    await page.addInitScript(() => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('capsule-draw:handoff', JSON.stringify({ type: 'capsule-draw/product', version: 1, product: { id: 'banana-cream' } })); } });
    await page.goto(base + 'experience.html');
    await page.waitForSelector('body[data-ready="true"]');
    const cdp = await context.newCDPSession(page);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    const st = () => page.evaluate(() => window.__lipmask.state());
    const sc = () => page.evaluate(() => window.__lipmask.screen());
    const waitPhase = p => page.waitForFunction(p => window.__lipmask.phase === p, p);
    const shot = name => page.screenshot({ path: path.join(output, `lipmask-${name}.png`) });
    const stroke = async pts => { await touch('touchStart', pts[0][0], pts[0][1]); for (const [x, y] of pts.slice(1)) { await touch('touchMove', x, y); await page.waitForTimeout(8); } await touch('touchEnd'); };
    const scribble = (cx, cy, hw, hh, rows = 9, steps = 12) => { const pts = []; for (let r = 0; r < rows; r++) { const y = cy - hh + (2 * hh * r) / (rows - 1); for (let i = 0; i <= steps; i++) { const t = i / steps; pts.push([cx + (r % 2 ? hw - 2 * hw * t : -hw + 2 * hw * t), y]); } } return pts; };

    let s = await st();
    assert.equal(s.product, 'banana-cream', '뽑기 handoff 제품을 이어받음');
    assert.equal(s.phase, 'ribbon');
    assert.equal(await page.locator('#guide-step').textContent(), '6/11');
    assert.equal(await page.locator('.prog-bar i.done').count(), 5, '뽑기 5단계는 지난 단계로 표시');
    await page.waitForTimeout(1200); await shot('0-ribbon');

    // STEP 6-a: 리본 당겨 풀기(조금 당기고 놓으면 다시 조여짐)
    await stroke([[250, 520], [256, 540], [262, 560]]);
    await page.waitForTimeout(900); s = await st(); assert.equal(s.phase, 'ribbon', '조금 당기면 안 풀림');
    await stroke(Array.from({ length: 22 }, (_, i) => [250 + i * 5, 470 + i * 17]));
    await waitPhase('unwrap'); await page.waitForTimeout(500); await shot('1-unwrap');

    // STEP 6-b: 포장지를 띠처럼 쭉쭉 찢기
    let pos = await sc();
    for (let r = 0; r < 16 && (await st()).phase === 'unwrap'; r++) {
      const y = pos.box.y - 120 + (r % 8) * 32 + (r > 7 ? 14 : 0);
      await stroke(Array.from({ length: 21 }, (_, i) => [pos.box.x - 110 + i * 11, y + (i % 2) * 4]));
      if (r === 1) await shot('1b-tearing');
    }
    s = await st(); assert.ok(s.wrap >= 0.3, `포장지 30% 이상 찢김 (${s.wrap.toFixed(2)})`); assert.ok(s.debris >= 1, '찢긴 종이 조각이 떨어짐');
    await waitPhase('lid'); await page.waitForTimeout(600); await shot('2-lid');

    // 상자 뚜껑: 조금만 올리면 다시 닫힘 → 위로 크게 쓸어 올리면 열림
    pos = await sc();
    await stroke([[pos.box.x, pos.box.y], [pos.box.x, pos.box.y - 30]]);
    await page.waitForTimeout(400); s = await st(); assert.equal(s.lidOpen, false, '조금만 올리면 다시 닫힘');
    await stroke(Array.from({ length: 12 }, (_, i) => [pos.box.x, pos.box.y + 40 - i * 26]));
    s = await st(); assert.equal(s.lidOpen, true, '뚜껑 열림');
    await waitPhase('takeout'); await page.waitForTimeout(500); await shot('3-takeout');

    // 꺼내기
    pos = await sc();
    await stroke(Array.from({ length: 12 }, (_, i) => [195, 600 - i * 30]));
    await waitPhase('twist'); await page.waitForTimeout(700); await shot('4-twist');

    // 용기 뚜껑: 시계 방향은 안 열림, 반시계로 돌려 열기
    pos = await sc();
    const circle = (dir, turns) => Array.from({ length: Math.round(turns * 24) + 1 }, (_, i) => { const a = -Math.PI / 2 + dir * (i / 24) * Math.PI * 2; return [pos.jar.x + Math.cos(a) * pos.jarR * 0.8, pos.jar.y + Math.sin(a) * pos.jarR * 0.8]; });
    await stroke(circle(1, 0.5)); s = await st(); assert.equal(s.twist, 0, '시계 방향으로는 안 열림');
    await stroke(circle(-1, 0.8)); s = await st(); assert.ok(s.twist > 3 && s.twist < 7.85, `반시계로 돌아감 (${s.twist.toFixed(2)})`);
    await stroke(circle(-1, 0.8));
    await waitPhase('scoop'); await page.waitForTimeout(500); await shot('5-scoop');

    // 덜어내기: 넣고 휘젓다가 위로 쭉
    pos = await sc();
    const dig = [[pos.scoopUp.x, pos.scoopUp.y]];
    for (let i = 0; i <= 30; i++) dig.push([pos.scoopIn.x + Math.sin(i * 0.6) * 26, pos.scoopIn.y + 18 + Math.cos(i * 0.9) * 6]);
    await touch('touchStart', dig[0][0], dig[0][1]);
    for (const [x, y] of dig) { await touch('touchMove', x, y); await page.waitForTimeout(40); }
    s = await st(); assert.ok(s.dig > 0.1, `제형 속에서 움직임 (${s.dig.toFixed(3)})`);
    for (let i = 1; i <= 14; i++) { await touch('touchMove', pos.scoopIn.x, pos.scoopIn.y + 18 - i * 14); await page.waitForTimeout(50); if (i === 6) await shot('6-stretch'); }
    await touch('touchEnd');
    s = await st(); assert.equal(s.scooped, true, '제형을 떠 올림');
    await waitPhase('apply'); await page.waitForTimeout(1000); await shot('7-apply');

    // 바르기: 75% 전에는 잠자기 잠김
    assert.equal(await page.locator('#btn-next').isDisabled(), true);
    pos = await sc(); const L = pos.lips;
    await stroke(scribble(L.x, (L.top + L.bottom) / 2, L.hw * 0.5, (L.bottom - L.top) * 0.3, 4, 8));
    s = await st(); assert.ok(s.apply > 0.05 && s.apply < 0.75, `일부만 바름 (${s.apply.toFixed(2)})`);
    assert.equal(await page.locator('#btn-next').isDisabled(), true);
    for (let pass = 0; pass < 4 && !(await st()).canSleep; pass++) await stroke(scribble(L.x, (L.top + L.bottom) / 2 + (pass % 2 ? 4 : -4), L.hw * 1.05, (L.bottom - L.top) * 0.55, 12, 16));
    s = await st(); assert.ok(s.apply >= 0.75, `75% 이상 바름 (${s.apply.toFixed(2)})`);
    assert.equal(await page.locator('#btn-next').isDisabled(), false); await shot('8-applied');

    // 취침: 시간 빨리 감기
    await page.locator('#btn-next').click({ force: true });
    await waitPhase('sleep'); await page.waitForTimeout(1700);
    s = await st(); assert.ok(s.exposure < 0.95, '밤에는 어두워짐'); await shot('9-night');
    await waitPhase('wipe');
    s = await st(); assert.equal(Math.round(s.clock), 7, '아침 7시'); assert.ok(s.sky > 0.9, '아침 하늘');
    await page.waitForTimeout(1200); await shot('10-morning');

    // 아침 닦기
    pos = await sc(); const L2 = pos.lips;
    for (let pass = 0; pass < 5 && (await st()).phase === 'wipe' && !(await st()).cleaned; pass++) await stroke(scribble(L2.x, (L2.top + L2.bottom) / 2 + (pass % 2 ? 4 : -4), L2.hw * 1.05, (L2.bottom - L2.top) * 0.55, 12, 16));
    s = await st(); assert.ok(s.cleaned, `80% 이상 닦음 (${s.wipe.toFixed(2)})`);
    await waitPhase('effect'); await page.waitForTimeout(3000);
    s = await st(); assert.ok(s.feet >= 2, '발자국이 차례로 생김'); await shot('11-effect');
    assert.equal(await page.locator('#guide-step').textContent(), '11/11');

    // 체험 완료 저장
    await page.locator('#btn-complete').click();
    await waitPhase('done');
    const saved = await page.evaluate(() => ({ last: JSON.parse(localStorage.getItem('capsule-draw:effect')), all: JSON.parse(localStorage.getItem('capsule-draw:effects')) }));
    assert.equal(saved.last.type, 'capsule-draw/effect'); assert.equal(saved.last.productId, 'banana-cream'); assert.equal(saved.last.effect.footprint, 'banana');
    assert.ok(saved.all['banana-cream']);

    // 처음부터 다시 하기
    await page.locator('#btn-restart').click();
    await waitPhase('ribbon'); s = await st(); assert.equal(s.wrap, 0); assert.equal(s.lidOpen, false); assert.equal(s.debris, 0);
    // 단독 실행: 제품 칩으로 제품 바꾸기
    await page.locator('#product-chip').click(); s = await st(); assert.equal(s.product, 'blueberry-jelly');
    await page.waitForTimeout(800); await shot('12-blueberry');
    await page.goto(base + 'experience.html?product=strawberry-milk'); await page.waitForSelector('body[data-ready="true"]');
    assert.equal((await st()).product, 'strawberry-milk', '?product= 우선');

    assert.deepEqual(errors, [], errors.join(' | '));
    console.log('lipmask experience ok');
  } finally {
    await browser.close(); server.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
