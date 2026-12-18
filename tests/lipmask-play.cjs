// 한 주소 전체 체험(play.html): 뽑기 iframe → 제품 획득 메시지 → 화장대 체험 iframe → 전체 초기화 → 새로고침 이어하기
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
    await page.goto(base + 'play.html');
    const inner = () => page.frameLocator('#frame');
    const frame = () => page.frames().find(f => f !== page.mainFrame());
    await page.waitForFunction(() => document.getElementById('frame').contentDocument?.body?.dataset.ready === 'true');
    await page.waitForFunction(() => !document.getElementById('curtain').classList.contains('on'));
    assert.match(frame().url(), /index\.html\?embed=1/);
    assert.equal(await inner().locator('#guide-step').textContent(), '1/11');
    await page.screenshot({ path: path.join(output, 'play-1-gacha.png') });

    // 뽑기에서 얻은 제품을 넘기면 같은 주소 안에서 화장대 체험으로
    await frame().evaluate(() => window.parent.postMessage({ type: 'capsule:obtained', payload: { type: 'capsule-draw/product', product: { id: 'strawberry-milk', short: 'Strawberry Milk' } } }, location.origin));
    await page.waitForFunction(() => /experience\.html\?embed=1&product=strawberry-milk/.test(document.getElementById('frame').src));
    await page.waitForFunction(() => { const f = document.getElementById('frame'); return /experience\.html/.test(f.contentWindow.location.href) && f.contentWindow.__lipmask && f.contentDocument.body.dataset.ready === 'true' && !document.getElementById('curtain').classList.contains('on'); });
    const st = await frame().evaluate(() => window.__lipmask.state());
    assert.equal(st.product, 'strawberry-milk'); assert.equal(st.embed, true);
    assert.equal(await inner().locator('#guide-step').textContent(), '6/11');
    assert.equal(await inner().locator('#btn-gacha').isVisible(), false, '전체 체험 안에서는 따로 뽑기 링크 숨김');
    assert.match(page.url(), /play\.html$/, '주소는 그대로');
    await page.screenshot({ path: path.join(output, 'play-2-experience.png') });

    // 새로고침하면 보던 단계(화장대)부터
    await page.reload();
    await page.waitForFunction(() => { const f = document.getElementById('frame'); return f.contentWindow?.__lipmask && f.contentDocument.body.dataset.ready === 'true'; });
    assert.match(frame().url(), /experience\.html\?embed=1&product=strawberry-milk/);

    // 화장대의 다시 하기(↺) → 전체 초기화 후 뽑기 처음(코인 1개)
    await page.evaluate(() => localStorage.setItem('capsule-draw:v1', JSON.stringify({ v: 1, coins: 0, credit: 0, collection: { 'strawberry-milk': { count: 2 } }, history: [], draws: 2 })));
    await inner().locator('#btn-reset').click();
    await page.waitForFunction(() => { const f = document.getElementById('frame'); return /index\.html/.test(f.contentWindow.location.href) && f.contentWindow.__capsule && f.contentDocument.body.dataset.ready === 'true' && !document.getElementById('curtain').classList.contains('on'); });
    const g = await frame().evaluate(() => window.__capsule.state());
    assert.equal(g.coins, 1); assert.deepEqual(g.collection, {});
    assert.equal(await page.evaluate(() => localStorage.getItem('capsule-draw:handoff')), null);

    assert.deepEqual(errors, [], errors.join(' | '));
    console.log('lipmask play shell ok');
  } finally {
    await browser.close(); server.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
