// Smoothie decoration PoC in a real browser (390px phone, touch + mouse): every step, undo/redo,
// saving, reload, photo export, the result hand-off, and nothing requested outside the site.
const { chromium } = require('playwright'); const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), assert = require('node:assert/strict');
const root = path.join(__dirname, '..'), output = path.join(root, 'test-results', 'smoothie'); fs.mkdirSync(output, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };
const server = http.createServer((req, res) => { const url = new URL(req.url, 'http://localhost'), file = path.resolve(root, '.' + decodeURIComponent(url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname)); if (!file.startsWith(root + path.sep)) return res.writeHead(403).end(); fs.readFile(file, (e, b) => { if (e) return res.writeHead(404).end(); res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }); res.end(b); }); });

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_PATH, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
    const outside = []; await context.route('**/*', r => { const u = r.request().url(); if (u.startsWith(base) || u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); outside.push(u); r.abort(); });
    const page = await context.newPage(), errors = []; page.setDefaultTimeout(120000); page.on('pageerror', e => errors.push(e.message));
    const ready = async url => { await page.goto(url); await page.waitForFunction(() => window.__smoothie && document.querySelector('#loading').classList.contains('hide')); };
    const D = () => page.evaluate(() => window.__smoothie.history.now);
    const shot = name => page.screenshot({ path: path.join(output, name + '.png') });
    // wait for camera easing and tweens to finish so screen positions stay put
    const settle = () => page.waitForFunction(() => { const s = window.__smoothie.stage, v = s.view; return Math.abs(v.pitch - v.pitchGoal) < 2e-3 && Math.abs(v.zoom - v.zoomGoal) < 2e-3 && Math.abs(v.targetY - v.targetGoal) < 2e-3 && !s.tweens.length && [...s.toppings.values()].every(e => e.drop >= 1); });
    // (x, z) are camera-relative: +x right, +z toward the viewer, so the point is on the visible side of the cream
    const screenOf = async (x, z, lift = 0) => { await settle(); return page.evaluate(([x, z, lift]) => {
      const s = window.__smoothie.stage, a = s.turntable.rotation.y, lx = x * Math.cos(a) - z * Math.sin(a), lz = x * Math.sin(a) + z * Math.cos(a);
      const y = Math.max(s.field.sample(lx, lz), 1.45); return { ...s.toScreen({ x: lx, y: y + lift, z: lz }), lx, lz };
    }, [x, z, lift]); };
    const drag = async (from, to, steps = 12) => { await page.mouse.move(from.x, from.y); await page.mouse.down(); for (let i = 1; i <= steps; i++) { await page.mouse.move(from.x + (to.x - from.x) * i / steps, from.y + (to.y - from.y) * i / steps); await page.waitForTimeout(20); } };

    await ready(base + '/smoothie/');
    // 1. smoothie: thumbnails come from the real models
    assert(await page.evaluate(() => Object.keys(window.__smoothie.thumbs).filter(k => k.startsWith('smoothie:')).length) === 4, 'smoothie thumbnails');
    await page.click('[data-key="smoothie:banana"]'); assert.equal((await D()).smoothie, 'banana');
    await shot('01-smoothie');

    // 2. cup
    await page.click('[data-step="cup"]'); await page.click('[data-key="cup:hearts"]'); await page.waitForTimeout(900);
    assert.equal((await D()).cup, 'hearts');

    // 3. cream: hold the button (swirl), then pipe by dragging on the cup
    await page.click('[data-step="cream"]'); await page.click('[data-key="cream:twotone"]');
    const sq = await page.locator('#squeeze').boundingBox();
    await page.mouse.move(sq.x + sq.width / 2, sq.y + sq.height / 2); await page.mouse.down();
    assert(await page.evaluate(() => !!window.__smoothie.stage.piping), 'holding the button pipes');
    await page.evaluate(() => window.__smoothie.stage.simulate(4));
    await page.mouse.up(); await page.waitForTimeout(300);
    let d = await D();
    assert.equal(d.creams.length, 1, 'swirl stroke saved'); assert.equal(d.creams[0].type, 'twotone');
    const height = await page.evaluate(() => window.__smoothie.stage.field.max);
    assert(height > 1.55 + 0.3, 'cream rises above the rim: ' + height.toFixed(2));
    await page.click('[data-key="cream:strawberry"]');
    const a = await screenOf(-0.25, 0.25), b = await screenOf(0.25, 0.3);
    await drag(a, b);
    await page.mouse.up(); await page.waitForTimeout(300);
    d = await D();
    const ys = d.creams[1].pts.filter((v, i) => i % 4 === 1);
    assert(Math.max(...ys) - Math.min(...ys) < 0.45, 'a drag pipes along the top instead of climbing toward the viewer');
    assert(d.creams[1].pts.length / 4 > 14, 'the stroke reaches where the finger was lifted');
    assert.equal(d.creams.length, 2, 'drag piping saved'); assert.equal(d.creams[1].type, 'strawberry');
    await shot('03-cream');
    await page.click('#undo'); assert.equal((await D()).creams.length, 1, 'undo');
    await page.click('#redo'); assert.equal((await D()).creams.length, 2, 'redo');

    // 4. toppings: tap to add, drag from the tray, overlap rule, select → rotate → delete, sprinkles
    await page.click('[data-step="topping"]'); await page.waitForTimeout(400);
    await page.click('[data-key="topping:strawberry"]'); await page.waitForTimeout(700);
    assert.equal((await D()).toppings.length, 1, 'tap adds a topping');
    const card = await page.locator('[data-key="topping:cherry"]').boundingBox(), target = await screenOf(0.1, 0.3);
    // where it should land: the surface under the finger, nudged off the strawberry by the overlap rule
    const expected = await page.evaluate(async t => { const s = window.__smoothie.stage, h = s.hitSurface(t.x, t.y), { resolveSpot } = await import('./design.js?v=sm-1'), { TOPPINGS } = await import('./items.js?v=sm-1'); return resolveSpot(h.x, h.z, TOPPINGS.find(x => x.id === 'cherry').radius, s.obstacles()); }, target);
    await page.mouse.move(card.x + 30, card.y + 30); await page.mouse.down();
    for (let i = 1; i <= 10; i++) { await page.mouse.move(card.x + 30 + (target.x - card.x - 30) * i / 10, card.y + 30 + (target.y + 34 - card.y - 30) * i / 10); await page.waitForTimeout(20); }
    await page.mouse.up(); await page.waitForTimeout(700);
    d = await D(); const cherry = d.toppings.find(t => t.type === 'cherry');
    assert(cherry && Math.hypot(cherry.x - expected.x, cherry.z - expected.z) < 0.05, 'dragged topping lands where dropped');
    for (let i = 0; i < 6; i++) await page.evaluate(() => window.__smoothie.placeTopping('blueberry', { x: 0.05, z: -0.05 }));
    d = await D();
    const { TOPPINGS } = { TOPPINGS: await page.evaluate(() => import('./items.js?v=sm-1').then(m => m.TOPPINGS)) };
    const rad = id => TOPPINGS.find(t => t.id === id).radius;
    for (let i = 0; i < d.toppings.length; i++) for (let j = i + 1; j < d.toppings.length; j++) {
      const p = d.toppings[i], q = d.toppings[j];
      assert(Math.hypot(p.x - q.x, p.z - q.z) > (rad(p.type) + rad(q.type)) * 0.82 * 0.55, 'pieces do not swallow each other');
    }
    await settle();
    const pick = await page.evaluate(id => { const s = window.__smoothie.stage, e = s.toppings.get(id); return s.toScreen({ x: e.obj.position.x, y: e.obj.position.y + 0.06, z: e.obj.position.z }); }, cherry.id);
    await page.mouse.click(pick.x, pick.y); await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => window.__smoothie.stage.selected), cherry.id, 'tap selects a placed topping');
    assert.equal(await page.locator('#piece-tools').isVisible(), true);
    await page.click('#piece-rotate');
    assert(Math.abs((await D()).toppings.find(t => t.id === cherry.id).yaw - cherry.yaw - Math.PI / 4) < 1e-6, 'rotate');
    const before = (await D()).toppings.length; await page.click('#piece-delete');
    assert.equal((await D()).toppings.length, before - 1, 'delete');
    await page.click('[data-key="topping:sprinkles"]'); await page.waitForTimeout(300);
    const s1 = await screenOf(-0.15, -0.1), s2 = await screenOf(0.15, 0.1);
    await drag(s1, s2, 10); await page.waitForTimeout(250); await page.mouse.up();
    d = await D(); assert(d.sprinkles.length >= 2 && d.sprinkles.reduce((n, b) => n + b.pts.length / 4, 0) > 30, 'sprinkles tapped and sprayed');
    await shot('04-topping');

    // 5. straw, 6. syrup, 7. charms
    await page.click('[data-step="straw"]'); await page.click('[data-key="straw:stripe"]'); assert.equal((await D()).straw, 'stripe');
    await page.click('[data-step="syrup"]'); await page.click('[data-key="syrup:caramel"]');
    const y1 = await screenOf(-0.3, 0.2), y2 = await screenOf(0.3, 0.25); await drag(y1, y2, 16); await page.mouse.up();
    d = await D(); assert.equal(d.syrups.length, 1, 'syrup drizzle'); assert(d.syrups[0].pts.length / 3 > 10);
    await page.click('[data-step="deco"]'); await page.click('[data-key="deco:ribbon"]'); await page.click('[data-key="deco:lipcharm"]');
    assert.deepEqual((await D()).accessories, ['ribbon', 'lipcharm']);
    await page.waitForTimeout(800); await shot('07-deco');

    // saved on the device and restored after a reload
    await page.waitForTimeout(500);
    const snapshot = JSON.stringify(await page.evaluate(() => window.SmoothieDeco.design));
    await ready(base + '/smoothie/');
    assert.equal(JSON.stringify(await page.evaluate(() => window.SmoothieDeco.design)), snapshot, 'design restored after reload');
    assert.equal(await page.evaluate(() => window.__smoothie.stage.creams.size), 2, 'cream rebuilt');

    // photo: showcase, name, backdrop, PNG, result hand-off
    await page.evaluate(() => { window.__done = null; addEventListener('smoothie:complete', e => { window.__done = e.detail; }); });
    await page.click('#done'); await page.waitForTimeout(1200);
    assert.equal(await page.evaluate(() => document.querySelector('#app').dataset.mode), 'photo');
    await page.fill('#name', '라벤더 구름'); await page.click('.swatch[data-id="lavender"]');
    const done = await page.evaluate(() => window.__done);
    assert.equal(done.type, 'smoothie-decoration:complete'); assert.equal(done.summary.straw, 'stripe'); assert(done.summary.pieces > 10);
    await page.waitForTimeout(800); await shot('08-photo');
    await page.click('#save'); await page.waitForFunction(() => window.__lastShot, null, { timeout: 60000 });
    const png = await page.evaluate(() => window.__lastShot);
    assert.deepEqual([png.width, png.height, png.type], [1080, 1350, 'image/png']); assert(png.size > 150000, 'photo has content');
    const result = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), 'jjimjiljung-smoothie-deco-result-v1');
    assert.equal(result.summary.name, '라벤더 구름'); assert.equal(result.design.backdrop, 'lavender');
    const exported = await page.evaluate(() => window.__smoothie.stage.snapshot({ name: '라벤더 구름', backdrop: 'lavender' }).toDataURL('image/png'));
    fs.writeFileSync(path.join(output, '09-export.png'), Buffer.from(exported.split(',')[1], 'base64'));
    await page.click('#again'); assert.equal(await page.evaluate(() => document.querySelector('#app').dataset.mode), 'edit');

    // reset (undoable) and a blend handed over by the smoothie-making content
    await page.click('#reset'); await page.click('#confirm-yes');
    d = await D(); assert.equal(d.creams.length + d.toppings.length + d.accessories.length, 0, 'reset'); await page.click('#undo'); assert.equal((await D()).creams.length, 2, 'reset undo');
    await page.evaluate(() => localStorage.removeItem('jjimjiljung-smoothie-deco-v1'));
    await ready(base + '/smoothie/?blend=' + encodeURIComponent(JSON.stringify({ base: 'blueberry', colors: ['#c7b2ff', '#8f78e6', '#efe8ff'], name: '보라 블렌드' })));
    d = await D(); assert.equal(d.smoothie, 'blueberry'); assert.equal(d.blend.name, '보라 블렌드');
    assert.equal(await page.locator('[data-key="smoothie:blend"][aria-selected="true"]').count(), 1, 'blend card selected');

    const stats = await page.evaluate(() => window.__smoothie.stage.stats());
    assert.deepEqual(errors, []); assert.deepEqual(outside, [], 'nothing requested outside the site');
    console.log('PASS smoothie browser', JSON.stringify({ png, height: +height.toFixed(2), stats }));
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
