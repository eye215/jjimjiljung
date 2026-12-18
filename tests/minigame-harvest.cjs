// Harvest minigame: loads the page in headless Chromium, plays a short round and checks
// the whole loop (intro → countdown → unripe wobble → harvest → success → replay).
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const file = path.resolve(root, '.' + decodeURIComponent(url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname));
  if (!file.startsWith(root + path.sep)) return res.writeHead(403).end();
  fs.readFile(file, (e, b) => { if (e) return res.writeHead(404).end(); res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }); res.end(b); });
});

(async () => {
  await new Promise(r => server.listen(0, r));
  const base = `http://localhost:${server.address().port}`;
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })).newPage();
    const errors = [], external = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('request', r => { if (!r.url().startsWith(base) && !r.url().startsWith('data:')) external.push(r.url()); });
    // Long timer: software rendering is slow, the clock runs per frame.
    await page.goto(`${base}/minigames/harvest/?time=300&goal=3&fruits=strawberry,banana`);
    await page.waitForFunction(() => window.__harvest && document.querySelector('#loading').classList.contains('done'));
    assert.equal(await page.textContent('#intro-goal'), '3', 'goal from URL');
    assert.equal(await page.evaluate(() => document.querySelectorAll('#goal-icons img').length), 2, 'fruit icons rendered from 3D models');
    await page.click('#start');
    assert.equal(await page.evaluate(() => window.__harvest.state), 'countdown');
    await page.waitForFunction(() => window.__harvest.state === 'playing', null, { timeout: 90000 });
    // Unripe tap: wobbles, no score.
    await page.waitForFunction(() => window.__harvest._debug.spots.some(s => s.state === 'unripe'), null, { timeout: 90000 });
    await page.evaluate(() => window.__harvest._debug.pickUnripe());
    assert.equal(await page.evaluate(() => window.__harvest.score), 0, 'unripe fruit is not harvested');
    assert(await page.evaluate(() => window.__harvest._debug.spots.some(s => s.wobble >= 0)), 'unripe fruit wobbles');
    // Harvest until the goal.
    for (let i = 0; i < 3; i++) {
      await page.waitForFunction(() => window.__harvest._debug.spots.some(s => s.state === 'ripe'), null, { timeout: 120000 });
      assert(await page.evaluate(() => window.__harvest._debug.pickRipe()), 'ripe fruit picked');
    }
    assert.equal(await page.evaluate(() => window.__harvest.score), 3);
    await page.waitForFunction(() => !document.querySelector('#result').hidden, null, { timeout: 120000 });
    assert.equal(await page.evaluate(() => document.querySelector('#app').dataset.screen), 'success');
    assert.equal(await page.evaluate(() => window.__harvest._debug.spots.length), 12, '7 strawberries + 5 bananas');
    assert.match(await page.textContent('#result-stats'), /3 \/ 3/);
    // Replay resets everything.
    await page.click('#again');
    assert.equal(await page.evaluate(() => [window.__harvest.state, window.__harvest.score].join()), 'countdown,0');
    assert.deepEqual(errors, [], 'no page errors');
    assert.deepEqual(external, [], 'no external requests');
    // Config: one fruit only.
    await page.goto(`${base}/minigames/harvest/?fruits=strawberry&time=45`);
    await page.waitForFunction(() => window.__harvest);
    assert.equal(await page.evaluate(() => window.__harvest._debug.spots.every(s => s.type === 'strawberry')), true);
    assert.equal(await page.textContent('#intro-time'), '45');
    console.log('PASS minigame harvest');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
