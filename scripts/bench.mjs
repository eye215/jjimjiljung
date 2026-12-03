// Headless comparison matrix: opens the built page with each model × count × preset, runs a
// timed test and collects the results into results/*.json and *.csv.
// Needs Playwright (npm i -D playwright && npx playwright install chromium) and `npm run preview`.
//   node scripts/bench.mjs --url http://127.0.0.1:4173 --counts 10,50,100,200 --seconds 20 --models procedural,meshy
// Numbers from a headless/software-GPU machine only show trends; measure real phones in the browser.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const url = arg('url', 'http://127.0.0.1:4173');
const counts = arg('counts', '1,10,30,50,100,150,200').split(',');
const models = arg('models', 'procedural,meshy').split(',');
const seconds = arg('seconds', '20'), viewport = arg('viewport', '390x844').split('x').map(Number);
const PRESETS = {
  off: { lod: 0, shadows: 1, cull: 0, animRate: 'every', renderScale: 1, maxPixelRatio: 3 },
  mobile: { lod: 1, lodDistance: 18, shadows: 0, cull: 1, animRate: 'distance', renderScale: .75, maxPixelRatio: 2 }
};
const presets = arg('presets', 'off,mobile').split(',');
const gather = arg('gather', '1');
const out = arg('out', `results/bench-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}`);

const browser = await chromium.launch({ args: (process.env.GPU === '1' ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']) });
const results = [];
for (const model of models) for (const preset of presets) for (const count of counts) {
  const page = await browser.newPage({ viewport: { width: viewport[0], height: viewport[1] } });
  const q = new URLSearchParams({ model, count, duration: seconds, gather, auto: '1', ...Object.fromEntries(Object.entries(PRESETS[preset]).map(([k, v]) => [k, String(v)])) });
  await page.goto(`${url}/?${q}`);
  await page.waitForFunction(() => window.__lastResult, null, { timeout: 0, polling: 2000 });
  const r = await page.evaluate(() => window.__lastResult);
  r.label = `${model}/${preset}/${count}`; results.push(r);
  console.log(r.label, 'avg', r.results.avgFps, 'low1', r.results.low1Fps, 'calls', r.results.drawCallsAvg, 'tris', r.results.trianglesAvg);
  await page.close();
}
await browser.close();
mkdirSync(out.split('/').slice(0, -1).join('/') || '.', { recursive: true });
writeFileSync(out + '.json', JSON.stringify(results, null, 2));
const keys = ['label', 'characters', 'model.name', 'model.trianglesPerCharacter', 'settings.lod', 'settings.shadows', 'settings.cull', 'settings.animRate', 'settings.renderScale', 'results.avgFps', 'results.low1Fps', 'results.frameMsP50', 'results.frameMsP99', 'results.cpuMsAvg', 'results.drawCallsAvg', 'results.trianglesAvg', 'results.loadMs', 'results.spawnMs', 'results.heapEndMb', 'results.meetsTarget', 'device.gpu'];
const get = (o, k) => k.split('.').reduce((v, p) => v?.[p], o);
writeFileSync(out + '.csv', '﻿' + [keys.join(','), ...results.map(r => keys.map(k => JSON.stringify(get(r, k) ?? '')).join(','))].join('\n'));
console.log('→', out + '.json', out + '.csv');
