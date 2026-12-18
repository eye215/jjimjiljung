// 캡슐 뽑기 POC 브라우저 테스트: 390px 모바일 터치로 STEP 1~6 + 컬렉션·체험·저장·코인 초기화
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
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, acceptDownloads: true });
    const page = await context.newPage(); page.setDefaultTimeout(120000);
    // 공유 시트 대신 다운로드 경로를 타도록(헤드리스에는 공유 시트가 없음)
    await page.addInitScript(() => { Object.defineProperty(navigator, 'canShare', { value: undefined }); window.__capsuleRng = () => 0.9; });
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    await page.goto(base);
    await page.waitForSelector('body[data-ready="true"]');
    const cdp = await context.newCDPSession(page);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    const st = () => page.evaluate(() => window.__capsule.state());
    const sc = () => page.evaluate(() => window.__capsule.screen());
    const waitPhase = p => page.waitForFunction(p => window.__capsule.phase === p, p);
    const shot = name => page.screenshot({ path: path.join(output, `capsule-${name}.png`) });

    let s = await st();
    assert.equal(s.phase, 'idle'); assert.equal(s.coins, 1, '테스트 코인 1개');
    assert.equal(await page.locator('#guide-step').textContent(), '1/11'); assert.equal(await page.locator('.prog-bar i').count(), 11);
    assert.equal(await page.locator('#coin-count').textContent(), '1');
    await shot('1-idle');

    // 손잡이는 코인 없이 돌아가지 않음
    let k = (await sc()).knob;
    await touch('touchStart', k.x, k.y - 50);
    for (let i = 1; i <= 12; i++) { const a = -Math.PI / 2 + i * 0.25; await touch('touchMove', k.x + Math.cos(a) * 50, k.y + Math.sin(a) * 50); }
    await touch('touchEnd');
    s = await st(); assert.equal(s.phase, 'idle'); assert.equal(s.product, null);

    // STEP 1: 코인 → 투입구 드래그 (중간에 놓으면 제자리로)
    let pos = await sc(); const c = pos.coins[0];
    await touch('touchStart', c.x, c.y); await touch('touchMove', c.x, c.y - 120); await touch('touchEnd');
    await page.waitForTimeout(300); assert.equal((await st()).coins, 1, '투입구 밖에 놓으면 코인 유지');
    await page.waitForFunction(() => window.__capsule.screen().coins.length === 1); // 코인이 제자리로 돌아올 때까지
    pos = await sc(); const c2 = pos.coins[0];
    await touch('touchStart', c2.x, c2.y);
    for (let i = 1; i <= 14; i++) { await touch('touchMove', c2.x + (pos.slot.x - c2.x) * i / 14, c2.y + (pos.slot.y - c2.y) * i / 14); await page.waitForTimeout(16); }
    await touch('touchEnd');
    await waitPhase('ready');
    s = await st(); assert.equal(s.coins, 0); assert.equal(s.credit, 1);
    assert.equal(await page.locator('#guide-step').textContent(), '2/11');
    assert.equal(await page.locator('#coin-count').textContent(), '0');
    await page.waitForTimeout(800); await shot('2-ready');

    // STEP 2: 손잡이 반 바퀴 → 아직 배출 안 됨, 반시계로는 래칫
    k = (await sc()).knob; const R = Math.max(50, k.r * 1.3);
    const arc = async (from, to, steps) => { for (let i = 1; i <= steps; i++) { const a = from + (to - from) * i / steps; await touch('touchMove', k.x + Math.cos(a) * R, k.y + Math.sin(a) * R); await page.waitForTimeout(12); } };
    await touch('touchStart', k.x, k.y - R);
    await arc(-Math.PI / 2, Math.PI / 2, 24);
    await page.waitForTimeout(300); s = await st(); assert.equal(s.phase, 'ready'); assert.ok(s.knob > 2.6 && s.knob < 3.5, 'half turn ' + s.knob);
    const halfKnob = s.knob;
    await arc(Math.PI / 2, 0, 8); // 반대로 90°
    await page.waitForTimeout(300); s = await st(); assert.ok(s.knob > halfKnob - 0.66 && s.knob < halfKnob, '반시계는 딸깍 한 칸+약간만 되돌아감 ' + halfKnob + '→' + s.knob);
    await arc(0, Math.PI * 1.75, 40);
    await touch('touchEnd');
    s = await st(); assert.equal(s.phase, 'dispensing'); assert.equal(s.credit, 0); assert.equal(s.product, 'blueberry-jelly');

    // STEP 3: 굴러 나와 확대
    await page.waitForTimeout(500); await shot('3-dispensing');
    await waitPhase('focus');
    await page.waitForFunction(() => window.__capsule.state().blur > 0.8);
    await page.waitForTimeout(1500); await shot('4-focus');
    assert.ok((await st()).particles > 0, '캡슐 주변 반짝이');

    // STEP 4: 좌우 드래그로 조금씩 열림
    await touch('touchStart', 195, 420);
    let x = 195, dir = 1, half = false, popParticles = 0;
    for (let i = 0; i < 80; i++) {
      const nx = 195 + dir * 130;
      for (let j = 1; j <= 4; j++) await touch('touchMove', x + (nx - x) * j / 4, 420);
      x = nx; dir = -dir;
      s = await st();
      if (!half && s.open > 0.4 && s.open < 0.9) { half = true; assert.equal(s.phase, 'opening'); await shot('5-opening'); }
      if (s.phase === 'reveal' || s.phase === 'result') { popParticles = s.particles; break; }
    }
    await touch('touchEnd');
    assert.ok(half, '중간 단계(조금 벌어짐)를 거침');
    assert.ok(['reveal', 'result'].includes((await st()).phase));
    await page.waitForTimeout(300); await shot('6-pop');
    assert.ok(popParticles > 30, '열림 파티클 ' + popParticles);

    // STEP 5~6: 결과
    await waitPhase('result');
    await page.waitForSelector('#result.open');
    await page.waitForTimeout(900); await shot('7-result');
    assert.match(await page.locator('#r-name').textContent(), /블루베리/);
    assert.match(await page.locator('#r-new').textContent(), /NEW/);
    s = await st(); assert.equal(s.collection['blueberry-jelly'].count, 1);
    const accent = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim());
    assert.equal(accent, '#8f7ae8', '블루베리 테마 색');

    // 360° 돌리기·확대
    await touch('touchStart', 120, 300); for (let i = 1; i <= 8; i++) await touch('touchMove', 120 + i * 20, 300); await touch('touchEnd');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 160, y: 300, id: 1 }, { x: 230, y: 300, id: 2 }] });
    for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 160 - i * 12, y: 300, id: 1 }, { x: 230 + i * 12, y: 300, id: 2 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(600); await shot('8-zoom');

    // 이미지 저장
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#btn-save').tap()]);
    const saved = path.join(output, 'capsule-saved-card.png'); await download.saveAs(saved);
    assert.ok(fs.statSync(saved).size > 50000, '저장 이미지 크기');
    await page.waitForSelector('#saved:not([hidden])'); await shot('8b-saved');
    await page.locator('#saved-close').tap();

    // 컬렉션: 획득 1종은 3D 썸네일, 나머지 실루엣
    await page.locator('#btn-col2').tap();
    await page.waitForFunction(() => document.querySelectorAll('#col-grid img').length === 3);
    await page.waitForTimeout(500); await shot('9-collection');
    assert.equal(await page.locator('.col-card.owned').count(), 1);
    assert.equal(await page.locator('.col-card.locked').count(), 2);
    // 코인 초기화
    await page.locator('#btn-reset-coins').tap();
    assert.equal((await st()).coins, 1);
    // 컬렉션 비우기는 두 번 눌러야 함(첫 번째는 확인 문구만)
    await page.locator('#btn-reset-col').tap();
    assert.equal((await st()).collection['blueberry-jelly'].count, 1);
    assert.match(await page.locator('#btn-reset-col').textContent(), /한 번 더/);
    await page.locator('#col-close').tap();

    // 다시 뽑기 → 기계 화면, 테마 복귀
    await page.waitForTimeout(400);
    await page.locator('#btn-again').tap();
    await page.waitForFunction(() => window.__capsule.state().blur < 0.05);
    s = await st(); assert.equal(s.phase, 'idle'); assert.equal(s.coins, 1);
    await page.waitForTimeout(600); await shot('10-again');

    // 새로고침해도 컬렉션 유지
    await page.reload(); await page.waitForSelector('body[data-ready="true"]');
    s = await st(); assert.equal(s.collection['blueberry-jelly'].count, 1); assert.equal(s.coins, 1);

    // 체험하기: 컬렉션에서 다시 열어 제품 데이터를 넘기고 화장대 체험으로 이동
    await page.locator('#btn-collection').tap();
    await page.waitForFunction(() => document.querySelectorAll('#col-grid img').length === 3);
    await page.locator('.col-card.owned').tap();
    await page.waitForSelector('#result.open'); await page.waitForTimeout(400);
    await Promise.all([page.waitForURL(/experience\.html\?product=blueberry-jelly/), page.locator('#btn-try').tap()]);
    const handoff = await page.evaluate(() => JSON.parse(localStorage.getItem('capsule-draw:handoff')));
    assert.equal(handoff.type, 'capsule-draw/product'); assert.equal(handoff.product.id, 'blueberry-jelly'); assert.equal(handoff.ownedCount, 1);
    await page.waitForSelector('body[data-ready="true"]');
    assert.equal(await page.evaluate(() => window.__lipmask.product()), 'blueberry-jelly', '체험이 같은 제품으로 시작');

    assert.deepEqual(errors, [], errors.join(' | '));
    console.log('capsule e2e ok');
  } finally {
    await browser.close(); server.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
