// Smoothie mini game in a real browser: pick a recipe, drag ingredients into the
// blender, close the lid, hold to blend (aim for Perfect), drag + tilt the jar to
// pour, check the finished result data, then restart. Mouse at 390px and desktop,
// plus one real touch drag (CDP). Screenshots go to test-results/smoothie/.
const { chromium } = require('playwright'); const fs = require('node:fs'), path = require('node:path'), http = require('node:http'), assert = require('node:assert/strict');
const root = path.join(__dirname, '..'), output = path.join(root, 'test-results', 'smoothie'); fs.mkdirSync(output, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((req, res) => { const url = new URL(req.url, 'http://localhost'), file = path.resolve(root, '.' + decodeURIComponent(url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname)); if (!file.startsWith(root + path.sep)) return res.writeHead(403).end(); fs.readFile(file, (e, b) => { if (e) return res.writeHead(404).end(); res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }); res.end(b); }); });
const scale = Number(process.env.SHOT_SCALE || 1);

async function play(browser, base, { width, height, name, recipe, touch }) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, hasTouch: !!touch, isMobile: !!touch });
  const outside = []; await context.route('**/*', r => { const u = r.request().url(); if (u.startsWith(base) || u.startsWith('data:') || u.startsWith('blob:')) return r.continue(); outside.push(u); r.abort(); });
  const page = await context.newPage(), errors = []; page.setDefaultTimeout(90000);
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + '/smoothie/');
  await page.waitForFunction(() => window.__smoothie && window.__smoothie.frames > 5);
  const shot = n => page.screenshot({ path: path.join(output, `${name}-${n}.png`) });
  const state = () => page.evaluate(() => { const S = window.__smoothie.S; return { step: S.step, drops: S.drops, busy: S.busy, pieces: S.pieces.length, settled: S.pieces.every(p => p.settled), progress: S.blend.progress, judged: S.blend.judged, cup: S.pour.cupVol, done: S.pour.done, docked: S.pour.docked }; });
  const at = n => page.evaluate(n => window.__smoothie.screenOf(n), n);
  const cdp = touch ? await context.newCDPSession(page) : null;
  const touchEv = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ x, y, id: 1 })) });
  async function drag(from, to, { steps = 8, hold = 250, release = true } = {}) {
    if (touch) { await touchEv('touchStart', [[from.x, from.y]]); for (let i = 1; i <= steps; i++) { await touchEv('touchMove', [[from.x + (to.x - from.x) * i / steps, from.y + (to.y - from.y) * i / steps]]); await page.waitForTimeout(30); } await page.waitForTimeout(hold); if (release) await touchEv('touchEnd', []); return; }
    await page.mouse.move(from.x, from.y); await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps }); await page.waitForTimeout(hold);
    if (release) await page.mouse.up();
  }
  await shot('1-select');
  const calm = () => page.waitForFunction(() => window.__smoothie.settled);
  await page.click(`[data-recipe="${recipe}"]`); await calm();
  assert.equal((await state()).step, 'add');
  const needs = await page.evaluate(r => window.__smoothie.S.recipe.needs, recipe);
  // Touch lifts the item above the finger, so aim a bit lower.
  const mouth = async () => { const m = await at('mouth'); return touch ? { x: m.x, y: m.y + 40 } : m; };
  for (const [id, n] of Object.entries(needs)) {
    for (let i = 0; i < n; i++) {
      await page.waitForFunction(() => window.__smoothie.S.busy === 0); await calm();
      await drag(await at('source:' + id), await mouth());
      await page.waitForTimeout(id === 'milk' ? 200 : 450);
    }
    if (id === Object.keys(needs)[0]) await shot('2-adding');
  }
  const expected = Object.entries(needs).reduce((a, [k, n]) => a + (k === 'milk' ? 0 : n * (k === 'blueberry' ? 3 : 1)), 0);
  await page.waitForFunction(n => window.__smoothie.S.busy === 0 && window.__smoothie.S.pieces.length === n && window.__smoothie.S.pieces.every(p => p.settled), expected);
  let st = await state(); assert.deepEqual(st.drops, needs, 'every drag landed');
  // A drop outside the jar goes back to the tray and is not counted.
  const src = await at('source:ice'); await drag(src, { x: src.x, y: src.y - 30 }); await page.waitForTimeout(500);
  assert.deepEqual((await state()).drops, needs, 'drop outside the jar is not counted');
  await page.waitForSelector('#next:not([hidden])'); await shot('3-ready');
  await page.click('#next', { force: true }); assert.equal((await state()).step, 'lid');
  await calm(); await shot('4-lid');
  const lid = await at('lid');
  if (touch) { await touchEv('touchStart', [[lid.x, lid.y]]); await touchEv('touchEnd', []); } else await page.mouse.click(lid.x, lid.y);
  await page.waitForFunction(() => window.__smoothie.S.step === 'blend');
  await page.waitForTimeout(900);
  await shot('5-blend-ready');
  // Hold the button until the gauge reaches the Perfect window.
  const zone = await page.evaluate(() => window.__smoothie.S.recipe.perfect);
  const hb = await page.locator('#hold').boundingBox(); const hx = hb.x + hb.width / 2, hy = hb.y + hb.height / 2;
  if (touch) await touchEv('touchStart', [[hx, hy]]); else { await page.mouse.move(hx, hy); await page.mouse.down(); }
  await page.waitForFunction(z => window.__smoothie.S.blend.progress > 0.3, zone); await shot('6-blending');
  await page.waitForFunction(z => window.__smoothie.S.blend.progress >= z[0] + 0.03, zone, { polling: 16 });
  if (touch) await touchEv('touchEnd', []); else await page.mouse.up();
  st = await state(); assert.equal(st.judged, 'perfect', `released at ${st.progress.toFixed(2)} inside ${zone}`);
  await page.waitForTimeout(300); await shot('7-judged');
  await page.waitForFunction(() => window.__smoothie.S.step === 'pour');
  await calm(); await shot('8-pour-ready');
  // Drag the jar over the cup, then keep moving right to tilt it.
  const jar = await at('jar'), spout = await at('spout'), dock = await at('dock');
  const target = { x: dock.x + (jar.x - spout.x), y: dock.y + (jar.y - spout.y) };
  if (touch) { await touchEv('touchStart', [[jar.x, jar.y]]); for (let i = 1; i <= 10; i++) { await touchEv('touchMove', [[jar.x + (target.x - jar.x) * i / 10, jar.y + (target.y - jar.y) * i / 10]]); await page.waitForTimeout(40); } }
  else { await page.mouse.move(jar.x, jar.y); await page.mouse.down(); await page.mouse.move(target.x, target.y, { steps: 10 }); }
  await page.waitForFunction(() => window.__smoothie.S.pour.docked);
  const tiltTo = { x: target.x + Math.min(150, width * 0.3), y: target.y + 30 };
  if (touch) { for (let i = 1; i <= 8; i++) { await touchEv('touchMove', [[target.x + (tiltTo.x - target.x) * i / 8, target.y + (tiltTo.y - target.y) * i / 8]]); await page.waitForTimeout(40); } }
  else await page.mouse.move(tiltTo.x, tiltTo.y, { steps: 8 });
  await page.waitForFunction(() => window.__smoothie.S.pour.cupVol > 0.25); await shot('9-pouring');
  await page.waitForFunction(() => window.__smoothie.S.pour.done);
  if (touch) await touchEv('touchEnd', []); else await page.mouse.up();
  await page.waitForFunction(() => window.__smoothie.S.step === 'finish');
  await page.waitForTimeout(1500); await shot('10-finish');
  const result = await page.evaluate(() => JSON.parse(localStorage.getItem('jjimjiljung-smoothie-result')));
  assert.equal(result.recipeId, recipe); assert.equal(result.judgement, 'perfect'); assert.match(result.color, /^#[0-9A-F]{6}$/); assert(result.cup.fill > 0.8, 'cup filled');
  await page.click('#again'); await page.waitForFunction(() => window.__smoothie.S.step === 'select'); await page.waitForTimeout(500);
  assert.equal(await page.locator('#select-sheet').isVisible(), true);
  assert.deepEqual(outside, [], 'no requests leave the site');
  assert.deepEqual(errors, [], 'no page errors');
  await context.close();
  console.log(`  ✓ ${name}: ${recipe} → ${result.judgement}, ${result.color}, fill ${result.cup.fill}`);
}

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_PATH, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const only = process.argv[2];
    const runs = [
      { width: 390, height: 844, name: 'mobile', recipe: 'strawberry' },
      { width: 390, height: 844, name: 'touch', recipe: 'blueberry', touch: true },
      { width: 1280, height: 800, name: 'desktop', recipe: 'banana' }
    ].filter(r => !only || r.name === only);
    for (const run of runs) await play(browser, base, run);
    console.log('smoothie browser tests passed');
  } finally { await browser.close(); server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
