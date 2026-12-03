import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import './style.css';
import type { CharacterTemplate, Settings } from './types';
import { createProceduralTemplate } from './procedural';
import { loadGltfTemplate } from './gltf';
import { createCrowd, PLAZA } from './crowd';
import { createMeter, deviceInfo, toCsv, heapMb, type TestResult } from './metrics';

const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
const params = new URLSearchParams(location.search);

// ---------- Renderer, scene, camera ----------
const canvas = $<HTMLCanvasElement>('#stage');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const sky = new THREE.Color('#dfe6ec'); scene.background = sky; scene.fog = new THREE.Fog(sky, 45, 110);
const camera = new THREE.PerspectiveCamera(45, 1, .1, 200);
camera.position.set(0, 7.5, 14);
const controls = new OrbitControls(camera, canvas);
controls.target.set(0, .8, 0); controls.enableDamping = true; controls.maxPolarAngle = Math.PI * .47; controls.minDistance = 3; controls.maxDistance = 80;
scene.add(new THREE.HemisphereLight('#ffffff', '#b7a48f', 1.4));
const sun = new THREE.DirectionalLight('#fff3e0', 2.2);
sun.position.set(18, 30, 12); sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -PLAZA, right: PLAZA, top: PLAZA, bottom: -PLAZA, near: 1, far: 90 });
scene.add(sun);
// The pop-up venue: a tiled plaza, a stage, booths and pillars (a few draw calls, like a real set).
{
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
  g.fillStyle = '#f3efe8'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#d9d1c4'; g.lineWidth = 4; g.strokeRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(26, 26); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(PLAZA * 2 + 8, PLAZA * 2 + 8), new THREE.MeshStandardMaterial({ map: tex, roughness: .95 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.name = 'floor'; scene.add(floor);
  const props = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number) => { const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: .8 })); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; props.add(m); };
  add(new THREE.CylinderGeometry(6, 6.4, .6, 48), '#ff8a6b', 0, .3, -PLAZA + 7);
  for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(4, 3, 2.5), ['#7fb7e6', '#f7c873', '#9ad7b5'][i % 3], -PLAZA + 4 + i * 9, 1.5, PLAZA - 3);
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; add(new THREE.CylinderGeometry(.5, .5, 6, 16), '#ffffff', Math.cos(a) * 18, 3, Math.sin(a) * 18); }
  scene.add(props);
}

// ---------- State ----------
const read = (): Settings => ({
  count: +$<HTMLSelectElement>('#count').value, gather: $<HTMLInputElement>('#gather').checked,
  lod: $<HTMLInputElement>('#lod').checked, lodDistance: +$<HTMLSelectElement>('#lodDistance').value,
  shadows: $<HTMLInputElement>('#shadows').checked, cull: $<HTMLInputElement>('#cull').checked,
  animRate: $<HTMLSelectElement>('#animRate').value as Settings['animRate'], quality: $<HTMLSelectElement>('#quality').value as Settings['quality'],
  textureSize: +$<HTMLSelectElement>('#textureSize').value, renderScale: +$<HTMLSelectElement>('#renderScale').value, maxPixelRatio: +$<HTMLSelectElement>('#maxPixelRatio').value
});
// Query parameters set the controls (for scripted runs): ?count=100&gather=1&lod=0&model=meshy...
for (const [k, v] of params) {
  const el = document.getElementById(k) as HTMLInputElement | HTMLSelectElement | null;
  if (!el) continue;
  if (el instanceof HTMLInputElement && el.type === 'checkbox') el.checked = v === '1' || v === 'true'; else el.value = v;
}
let settings = read();
const crowd = createCrowd(scene);
const meter = createMeter();
let template: CharacterTemplate | null = null, uploaded: { buffer: ArrayBuffer; name: string } | null = null;
let loadMs = 0, spawnMs = 0;
const HISTORY_KEY = 'popup-3d-poc-results-v1';
let history: TestResult[] = [];
try { history = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); } catch { history = []; }
const saveHistory = () => { try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-50))); } catch { /* storage may be unavailable */ } };

function applyRenderer() {
  renderer.setPixelRatio(Math.min(devicePixelRatio * settings.renderScale, settings.maxPixelRatio));
  if (renderer.shadowMap.enabled !== settings.shadows) {
    renderer.shadowMap.enabled = settings.shadows; sun.castShadow = settings.shadows;
    scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) ([] as THREE.Material[]).concat(m.material).forEach(x => { x.needsUpdate = true; }); });
  }
  resize();
}
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

async function buildTemplate() {
  const kind = $<HTMLSelectElement>('#model').value;
  const t0 = performance.now();
  status(`모델 불러오는 중…`);
  template?.dispose();
  template = kind === 'meshy' ? await loadGltfTemplate('./models/meshy-chibi.glb', 'Meshy 샘플 (찜질중 치비)', settings.textureSize)
    : kind === 'upload' && uploaded ? await loadGltfTemplate(uploaded.buffer.slice(0), uploaded.name, settings.textureSize)
    : createProceduralTemplate(settings.quality);
  loadMs = performance.now() - t0;
  renderModelInfo();
}
async function respawn() {
  if (!template) await buildTemplate();
  const t0 = performance.now(); crowd.populate(template!, settings); crowd.apply(settings); spawnMs = performance.now() - t0;
  $('#h-load').textContent = `${Math.round(loadMs + spawnMs)}ms`;
  meter.resetSession(); status('');
}
function renderModelInfo() {
  const i = template!.info, dl = $('#model-info');
  const rows: [string, string][] = [['모델', i.name], ['종류', i.kind === 'gltf' ? 'GLB/GLTF' : '코드 생성'], ['캐릭터당 삼각형', i.trianglesPerCharacter.toLocaleString()], ['정점', i.vertices.toLocaleString()], ['뼈', String(i.bones)], ['애니메이션', i.clips.join(', ') || '없음 (기본 자세)'], ['텍스처', i.textureSize], ['파일', i.fileBytes ? `${(i.fileBytes / 1048576).toFixed(1)}MB` : '-'], ['로딩', `${Math.round(i.loadMs)}ms`]];
  dl.replaceChildren(...rows.flatMap(([k, v]) => { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; return [dt, dd]; }));
}
const status = (text: string) => { const el = $('#h-run-text'); if (!meter.running) { $('#h-run').hidden = !text; el.textContent = text; } };

// ---------- Controls ----------
const needsRespawn = new Set(['count', 'quality', 'textureSize', 'model']);
document.querySelectorAll('#panel select, #panel input[type=checkbox]').forEach(el => el.addEventListener('change', async () => {
  const id = (el as HTMLElement).id, before = settings; settings = read();
  if (id === 'quality' || id === 'textureSize' || id === 'model') template?.dispose(), template = null;
  if (needsRespawn.has(id)) await respawn(); else { crowd.apply(settings); if (id === 'gather' && !before.gather) controls.target.set(0, .8, 0); }
  applyRenderer();
}));
$('#upload').addEventListener('change', async e => {
  const file = (e.target as HTMLInputElement).files?.[0]; if (!file) return;
  uploaded = { buffer: await file.arrayBuffer(), name: file.name };
  const option = $<HTMLSelectElement>('#model').querySelector('option[value=upload]') as HTMLOptionElement; option.disabled = false; option.textContent = `업로드: ${file.name}`;
  $<HTMLSelectElement>('#model').value = 'upload'; template = null;
  try { await respawn(); } catch (error) { status(`모델을 읽지 못했어요: ${(error as Error).message}. 스켈레톤이 있는 GLB인지 확인해 주세요.`); $<HTMLSelectElement>('#model').value = 'procedural'; template = null; await respawn(); }
});
const preset = (values: Partial<Record<string, string | boolean>>) => {
  for (const [k, v] of Object.entries(values)) { const el = document.getElementById(k) as HTMLInputElement | HTMLSelectElement; if (el instanceof HTMLInputElement && el.type === 'checkbox') el.checked = !!v; else el.value = String(v); }
  settings = read(); crowd.apply(settings); applyRenderer();
};
$('#preset-mobile').addEventListener('click', () => preset({ lod: true, lodDistance: '18', shadows: false, cull: true, animRate: 'distance', renderScale: '0.75', maxPixelRatio: '2' }));
$('#preset-off').addEventListener('click', () => preset({ lod: false, shadows: true, cull: false, animRate: 'every', renderScale: '1', maxPixelRatio: '3' }));
document.querySelectorAll<HTMLButtonElement>('.tabs button').forEach(tab => tab.addEventListener('click', () => {
  document.querySelectorAll<HTMLButtonElement>('.tabs button').forEach(t => t.setAttribute('aria-selected', String(t === tab)));
  document.querySelectorAll<HTMLElement>('.tab').forEach(p => { p.hidden = p.dataset.pane !== tab.dataset.tab; });
}));
$('#panel-toggle').addEventListener('click', () => {
  const panel = $('#panel'), collapsed = panel.classList.toggle('collapsed');
  $('#panel-toggle').textContent = collapsed ? '설정 열기' : '설정 접기'; $('#panel-toggle').setAttribute('aria-expanded', String(!collapsed));
});
// Double-tap / double-click the floor to move the gathering spot.
const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2(), floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
canvas.addEventListener('dblclick', e => {
  ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); raycaster.setFromCamera(ndc, camera);
  if (raycaster.ray.intersectPlane(floorPlane, hit)) { crowd.setGatherPoint(THREE.MathUtils.clamp(hit.x, -PLAZA + 4, PLAZA - 4), THREE.MathUtils.clamp(hit.z, -PLAZA + 4, PLAZA - 4)); if (settings.gather) crowd.apply(settings); }
});

// ---------- Timed runs and results ----------
function startRun() {
  settings = read();
  const seconds = +$<HTMLSelectElement>('#duration').value, targetFps = +$<HTMLSelectElement>('#target').value;
  $('#run').setAttribute('disabled', ''); $('#h-run').hidden = false;
  meter.start(`${crowd.count}명`, seconds, { loadMs, spawnMs, targetFps }, partial => {
    const result: TestResult = { id: Math.random().toString(36).slice(2, 10), characters: crowd.count, device: deviceInfo(renderer.getContext(), renderer.getPixelRatio()), model: template!.info, settings: { ...settings }, ...partial };
    history.push(result); saveHistory(); renderHistory();
    $('#run').removeAttribute('disabled'); $('#h-run-text').textContent = `완료 · 평균 ${result.results.avgFps}fps · 1% Low ${result.results.low1Fps}fps`;
    (window as unknown as { __lastResult: TestResult }).__lastResult = result;
  });
}
$('#run').addEventListener('click', startRun);
$('#stop').addEventListener('click', () => meter.stop());
function settingsLabel(s: Settings) {
  return [s.gather ? '밀집' : '분산', s.lod ? `LOD${s.lodDistance}` : 'LOD끔', s.shadows ? '그림자' : '', s.cull ? '컬링' : '컬링끔', { every: '애니매프레임', '30': '애니30', '15': '애니15', distance: '애니거리' }[s.animRate], `해상도${Math.round(s.renderScale * 100)}%`].filter(Boolean).join(' ');
}
function renderHistory() {
  const body = $('#history').querySelector('tbody')!;
  body.replaceChildren(...history.slice().reverse().map(r => {
    const tr = document.createElement('tr');
    const cells = [new Date(r.startedAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }), r.model.name, String(r.characters), settingsLabel(r.settings), String(r.results.avgFps), String(r.results.low1Fps), String(r.results.drawCallsAvg), r.results.trianglesAvg.toLocaleString(), r.results.meetsTarget ? `충족 ${r.results.targetFps}` : `미달 ${r.results.targetFps}`];
    cells.forEach((text, i) => { const td = document.createElement('td'); td.textContent = text; if (i === 8) td.className = r.results.meetsTarget ? 'ok' : 'ng'; tr.append(td); });
    return tr;
  }));
}
// Save files: in a Claude artifact through its downloads capability; elsewhere a normal download.
async function saveFile(filename: string, data: string) {
  const note = $('#dl-note');
  const claude = (window as unknown as { claude?: { use(name: string): Promise<{ save(r: { filename: string; data: string }): Promise<unknown> } | null> } }).claude;
  if (claude) {
    const downloads = await claude.use('downloads');
    if (downloads) { try { await downloads.save({ filename, data }); note.textContent = `${filename} 저장을 요청했어요.`; return; } catch (e) { const code = (e as { code?: string }).code; if (code === 'declined') { note.textContent = '저장을 취소했어요.'; return; } } }
    const area = $<HTMLTextAreaElement>('#export'); area.hidden = false; area.value = data; area.select();
    note.textContent = '이 화면에서는 파일 저장을 쓸 수 없어요. 아래 내용을 복사해 저장해 주세요.'; return;
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([data], { type: filename.endsWith('.csv') ? 'text/csv' : 'application/json' })), download: filename });
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  note.textContent = `${filename}을(를) 내려받았어요.`;
}
const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
$('#dl-json').addEventListener('click', () => saveFile(`popup-3d-results-${stamp()}.json`, JSON.stringify(history, null, 2)));
$('#dl-csv').addEventListener('click', () => saveFile(`popup-3d-results-${stamp()}.csv`, '﻿' + toCsv(history)));
$('#clear').addEventListener('click', () => {
  const b = $('#clear');
  if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.textContent = '한 번 더 누르면 비워요'; setTimeout(() => { b.dataset.confirm = ''; b.textContent = '기록 비우기'; }, 3000); return; }
  history = []; saveHistory(); renderHistory(); b.dataset.confirm = ''; b.textContent = '기록 비우기';
});

// ---------- Loop ----------
let last = performance.now(), hudTick = 0;
const clock = { elapsed: 0 };
function frame(now: number) {
  requestAnimationFrame(frame);
  const frameMs = now - last; last = now; const dt = Math.min(.05, frameMs / 1000); clock.elapsed += dt;
  const c0 = performance.now();
  controls.update(); crowd.update(dt, clock.elapsed, camera, settings);
  renderer.render(scene, camera);
  const cpuMs = performance.now() - c0, info = renderer.info.render;
  meter.frame(now, frameMs, cpuMs, info.calls, info.triangles, crowd.stats);
  if (now - hudTick > 250) {
    hudTick = now; const h = meter.hud(), target = +$<HTMLSelectElement>('#target').value;
    $('#h-fps').textContent = h.fps.toFixed(0); $('#h-avg').textContent = h.avg.toFixed(1); $('#h-low').textContent = h.low1.toFixed(1); $('#h-ms').textContent = h.frameMs.toFixed(1);
    $('#h-calls').textContent = String(info.calls); $('#h-tris').textContent = info.triangles.toLocaleString(); const mem = heapMb(); $('#h-heap').textContent = mem == null ? '미지원' : `${mem.toFixed(0)}MB`;
    $('#h-count').textContent = String(crowd.count); $('#h-vis').textContent = `${crowd.stats.visible} / ${crowd.stats.far}`;
    const pill = $('#h-target'), state = h.fps >= target ? 'good' : h.fps >= target * .75 ? 'warn' : 'bad';
    pill.className = `pill ${state}`; pill.textContent = `목표 ${target}fps ${state === 'good' ? '충족' : '미달'}`;
    if (meter.running) { $('#h-bar').style.width = `${meter.progress * 100}%`; $('#h-run-text').textContent = `측정 중 ${Math.round(meter.progress * 100)}%`; }
  }
}

// ---------- Start ----------
// Hosts that cannot serve .glb files (e.g. the artifact build) leave out the bundled sample;
// any GLB can still be loaded with the upload button.
if (import.meta.env.VITE_NO_SAMPLE === '1') { const o = $<HTMLSelectElement>('#model').querySelector('option[value=meshy]') as HTMLOptionElement; o.disabled = true; o.textContent = 'Meshy 샘플 (이 페이지에선 GLB 업로드로 사용)'; }
$('#device').textContent = (() => { const d = deviceInfo(renderer.getContext(), Math.min(devicePixelRatio, 2)); return `${d.os} · ${d.browser} · ${d.gpu} · DPR ${d.devicePixelRatio}`; })();
applyRenderer(); renderHistory();
if (innerWidth <= 760) { $('#panel').classList.add('collapsed'); $('#panel-toggle').textContent = '설정 열기'; }
await respawn();
requestAnimationFrame(frame);
document.body.dataset.ready = 'true';
// Scripted runs: ?auto=1&duration=60 starts a timed test right away.
(window as unknown as { __bench: object }).__bench = { startRun, get running() { return meter.running; }, get history() { return history; } };
if (params.get('auto') === '1') startRun();
