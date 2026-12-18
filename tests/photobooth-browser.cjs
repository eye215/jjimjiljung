// Photo booth PoC in a real browser, without a camera (permission denied path):
// manual mode, poses, expressions, capture to PNG, and no request leaving the site.
// Pass --camera <file.y4m> to also run AI tracking from a fake camera video.
const { chromium } = require('playwright'); const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), assert = require('node:assert/strict');
const root = path.join(__dirname, '..'), output = path.join(root, 'test-results', 'photobooth'); fs.mkdirSync(output, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.task': 'application/octet-stream' };
const server = http.createServer((req, res) => { const url = new URL(req.url, 'http://localhost'), file = path.resolve(root, '.' + decodeURIComponent(url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname)); if (!file.startsWith(root + path.sep)) return res.writeHead(403).end(); fs.readFile(file, (e, b) => { if (e) return res.writeHead(404).end(); res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }); res.end(b); }); });
const cameraFile = process.argv.includes('--camera') ? process.argv[process.argv.indexOf('--camera') + 1] : null;
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_PATH, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', ...(cameraFile ? ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-file-for-fake-video-capture=' + cameraFile] : [])] });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: cameraFile ? ['camera', 'accelerometer', 'gyroscope', 'magnetometer'] : [] });
    const outside = []; await context.route('**/*', r => { const u = r.request().url(); if (u.startsWith(base) || u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); outside.push(u); r.abort(); });
    const page = await context.newPage(), errors = []; page.setDefaultTimeout(120000); page.on('pageerror', e => errors.push(e.message));
    await page.goto(base + '/photobooth/');
    await page.click(cameraFile ? '[data-mode="with"]' : '[data-mode="as"]');
    await page.waitForFunction(() => window.__booth?.stage && document.querySelector('#loading').hidden);
    if (!cameraFile) {
      assert.equal(await page.evaluate(() => window.__booth.state.tracking), false, 'no camera → manual mode');
      assert.equal(await page.locator('#toast').textContent().then(t => /직접 고르기/.test(t)), true, 'manual-mode notice shown');
    } else {
      await page.waitForFunction(() => window.__booth.tracker?.stats.ticks > 5);
      const last = await page.evaluate(() => window.__booth.last);
      assert(last && (last.head || last.arms.some(Boolean)), 'tracking produced a pose');
    }
    if (cameraFile) {
      // "As the character" opens as an AR camera: camera background, rear camera, manual poses.
      await page.click('#exit'); await page.click('[data-mode="as"]');
      await page.waitForFunction(() => window.__booth.state.stream && document.querySelector('#loading').hidden);
      const ar = await page.evaluate(() => ({ bg: window.__booth.state.bg, video: !document.querySelector('#video').hidden, flip: !document.querySelector('#flip').hidden, pip: !document.querySelector('#pip').hidden }));
      assert.deepEqual(ar, { bg: 'camera', video: true, flip: true, pip: false }, 'AR camera background in "as" mode');
      await page.click('#flip'); await page.waitForFunction(() => document.querySelector('#loading').hidden && window.__booth.state.stream);
      assert.equal(await page.evaluate(() => window.__booth.state.tracking), true, 'front camera turns tracking on');
    } else assert.equal(await page.evaluate(() => window.__booth.state.bg !== 'camera'), true, 'no camera → drawn background');
    const rig = await page.evaluate(() => ({ cut: window.__booth.stage.rig.cut, softened: window.__booth.stage.rig.softened }));
    assert(rig.cut > 0, 'hand/body bridge triangles removed');
    for (const pose of ['cheer', 'heart', 'wave']) { await page.evaluate(p => { window.__booth.state.pose = p; }, pose); await page.waitForTimeout(500); }
    await page.click('[data-tab="face"]'); await page.locator('.opt', { hasText: '활짝' }).click();
    await page.click('[data-tab="frame"]'); await page.locator('.opt', { hasText: '스티커' }).click();
    if (!(await page.evaluate(() => window.__booth.state.tracking))) {
      // Friends mode (manual): two characters, each in its own outfit colour, both in the photo.
      await page.click('[data-tab="place"]'); await page.click('[data-people="2"]');
      await page.waitForFunction(() => window.__booth.stage.count === 2 && window.__booth.stage.actors[1]?.holder.visible !== false);
      const xs = await page.evaluate(() => window.__booth.stage.actors.map(a => a.slot.x));
      assert(xs[0] > 0 && xs[1] < 0, 'two characters stand apart');
    }
    await page.click('#shutter');
    await page.waitForFunction(() => document.querySelector('#app').dataset.screen === 'result', null, { timeout: 20000 });
    const photo = await page.evaluate(async () => { const img = document.querySelector('#photo'); await img.decode(); const b = await (await fetch(img.src)).blob(); return { w: img.naturalWidth, h: img.naturalHeight, type: b.type, size: b.size }; });
    assert.deepEqual([photo.w, photo.h, photo.type], [1080, 1440, 'image/png']); assert(photo.size > 100000, 'photo has content');
    await page.screenshot({ path: path.join(output, 'result.png') });
    await page.click('#retake'); await page.waitForFunction(() => document.querySelector('#app').dataset.screen === 'booth');
    await page.click('#exit');
    const released = await page.evaluate(() => ({ stream: !!window.__booth.state.stream, tracker: !!window.__booth.tracker, video: !!document.querySelector('#video').srcObject }));
    assert.deepEqual(released, { stream: false, tracker: false, video: false }, 'camera and AI released on exit');
    assert.deepEqual(errors, []); assert.deepEqual(outside, [], 'nothing requested outside the site');
    console.log('PASS photobooth browser', JSON.stringify({ photo, rig, camera: !!cameraFile }));
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
