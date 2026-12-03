// 찜질중 렌더링 성능 벤치 (테스트 전용 페이지, 운영 화면·서버·DB와 분리).
// The real room (environment.js), the real plush characters (character.js) and the real
// navigation (navigation.js) are imported read-only. Nothing is sent to a server and no
// game key in localStorage is read or written: virtual users exist only in this tab.
import * as THREE from '../vendor/three.module.min.js';
import { createCharacterKit, loadPlushModel } from '../character.js?v=rpg-60';
import { loadTowelProps, placeTowelDecor } from '../props.js?v=rpg-60';
import { buildWorld } from '../environment.js?v=rpg-60';
import { ROOMS, TOWEL_DECOR } from '../world.js?v=rpg-60';
import { planPath, isWalkable, avoidVisitors } from '../navigation.js?v=rpg-60';
import { randomOutfit, seeded, outfitColors } from '../outfit.js?v=rpg-60';

const $ = s => document.querySelector(s);
const params = new URLSearchParams(location.search);
const ACTOR_SCALE = .62, WALK_SPEED = 2.5, SIZES = [10, 30, 50, 100, 150, 200];

// ---------- Renderer: the same settings as the game (scene.js) ----------
const dprCap = +(params.get('dpr') || 2);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, dprCap));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
$('#viewport').appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#2e1d14'); scene.fog = new THREE.Fog('#2e1d14', 24, 46);
const camera = new THREE.PerspectiveCamera(36, 1, .1, 90);
scene.add(new THREE.HemisphereLight('#fff1da', '#8a5a3c', 1.55));
const sun = new THREE.DirectionalLight('#ffd7a8', 2.1);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: .5, far: 40 });
sun.shadow.normalBias = .03; sun.shadow.bias = -.0004; sun.shadow.radius = 3;
scene.add(sun, sun.target);

const status = text => { $('#status').textContent = text; };
status('캐릭터·방 불러오는 중…');
const [plushModel, towelProps] = await Promise.all([loadPlushModel(), loadTowelProps(['cap'])]);
const kit = createCharacterKit(renderer, plushModel, towelProps);
const world = buildWorld({ scene, kit });
placeTowelDecor(scene, TOWEL_DECOR).catch(() => {});
const shadowTexture = kit.canvasTexture((c, w, h) => { const g = c.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(87,56,33,.32)'); g.addColorStop(1, 'rgba(87,56,33,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); }, 64, 64);
const shadowMaterial = new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false });
const shadowGeometry = new THREE.PlaneGeometry(1.15, 1);

// ---------- Virtual users ----------
const lobby = ROOMS.find(r => r.id === 'lobby');
const rand = seeded(20261203);
function randomPoint(room) {
  for (let i = 0; i < 60; i++) {
    const r = room || ROOMS[Math.floor(rand() * ROOMS.length)];
    const x = r.minX + .8 + rand() * (r.maxX - r.minX - 1.6), z = r.minZ + .8 + rand() * (r.maxZ - r.minZ - 1.6);
    if (isWalkable(x, z)) return { x, z };
  }
  return { x: 0, z: 2 };
}
const users = [];
function addUser(index, mode, shadows) {
  const outfit = randomOutfit(seeded(index * 7919 + 13));
  const c = kit.createCharacter(outfitColors(outfit));
  c.setTowel(rand() < .5);                     // both the bare-haired and the sheep-cap body
  if (shadows) c.setCastShadow?.(true);
  c.root.scale.setScalar(ACTOR_SCALE);
  const p = randomPoint(mode === 'crowd' ? lobby : null);
  c.root.position.set(p.x, 0, p.z); c.root.rotation.y = rand() * Math.PI * 2;
  scene.add(c.root);
  const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial); shadow.rotation.x = -Math.PI / 2; shadow.renderOrder = 1; scene.add(shadow);
  users.push({ c, shadow, route: [], action: 'stand', wait: rand() * 2, facing: c.root.rotation.y, walking: false, wave: 0 });
}
function clearUsers() {
  for (const u of users) { scene.remove(u.c.root, u.shadow); u.c.dispose?.(); }
  users.length = 0;
}
// Like a real visitor: walk somewhere, then sit, stand, wave or lie a while, then move on.
function think(u, mode) {
  const r = rand();
  if (u.route.length === 0 && u.action === 'stand' && r < .55) {
    const goal = randomPoint(mode === 'crowd' ? lobby : rand() < .4 ? lobby : null);
    u.route = planPath({ x: u.c.root.position.x, z: u.c.root.position.z }, goal); u.wait = 0; return;
  }
  u.action = r < .8 ? 'sit' : r < .9 ? 'stand' : mode === 'crowd' ? 'stand' : 'lie';
  if (rand() < .25) u.wave = 1.6;
  u.wait = 3 + rand() * 6;
}
const visitors = [];
function updateUsers(dt, mode) {
  visitors.length = 0; for (const u of users) visitors.push(u.c.root.position);
  for (const u of users) {
    const pos = u.c.root.position;
    u.walking = false;
    if (u.route.length) {
      if (u.action !== 'stand') u.action = 'stand';
      const next = u.route[0], dx = next.x - pos.x, dz = next.z - pos.z, d = Math.hypot(dx, dz);
      if (d < .05) { u.route.shift(); if (!u.route.length) think(u, mode); }
      else {
        const step = Math.min(d, dt * WALK_SPEED);
        const desired = { x: pos.x + dx / d * step, z: pos.z + dz / d * step };
        const others = visitors.filter(v => v !== pos && Math.abs(v.x - pos.x) < 1.5 && Math.abs(v.z - pos.z) < 1.5);
        const moved = avoidVisitors({ x: pos.x, z: pos.z }, desired, others);
        if (isWalkable(moved.x, moved.z)) { pos.x = moved.x; pos.z = moved.z; }
        u.facing = Math.atan2(dx, dz); u.walking = true;
      }
    } else if ((u.wait -= dt) <= 0) { u.action = 'stand'; think(u, mode); }
    let a = u.facing - u.c.root.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a)); u.c.root.rotation.y += a * Math.min(1, dt * 10);
    u.wave = Math.max(0, u.wave - dt);
    const pose = u.wave > 0 && !u.walking ? (u.action === 'sit' ? 'sitwave' : u.action === 'lie' ? 'liewave' : 'wave') : u.action;
    u.c.animate(pose, u.walking, dt, false, WALK_SPEED / 1.9);
    u.shadow.position.set(pos.x, .012, pos.z);
  }
}

// ---------- Camera: the game's quarter view over the lobby, slowly orbiting ----------
const view = { yaw: .42, pitch: .52 };
function placeCamera(dt) {
  view.yaw += dt * .05;
  const distance = THREE.MathUtils.clamp(THREE.MathUtils.mapLinear(camera.aspect, .45, 1.6, 13, 9.6), 9.2, 13.5) * (run?.mode === 'spread' ? 1.6 : 1);
  const focus = { x: (lobby.minX + lobby.maxX) / 2, z: (lobby.minZ + lobby.maxZ) / 2 };
  camera.position.set(focus.x + Math.sin(view.yaw) * Math.cos(view.pitch) * distance, Math.sin(view.pitch) * distance, focus.z + Math.cos(view.yaw) * Math.cos(view.pitch) * distance);
  camera.lookAt(focus.x, .75, focus.z);
  sun.position.set(focus.x - 5, 12, focus.z + 6); sun.target.position.set(focus.x, 0, focus.z);
}
function resize() {
  const v = $('#viewport'), w = v.clientWidth, h = v.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h); camera.aspect = w / h; camera.fov = w / h < .8 ? 40 : 36; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// ---------- Measurement ----------
const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
const device = {
  ua: navigator.userAgent, dpr: devicePixelRatio, pixelRatio: renderer.getPixelRatio(), cores: navigator.hardwareConcurrency || '', memory: navigator.deviceMemory || '',
  gpu: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), screen: `${screen.width}x${screen.height}`
};
$('#device').textContent = `${device.gpu} · DPR ${device.dpr} (렌더 ${device.pixelRatio}) · ${device.cores}코어`;
const rows = [], summaries = [];
let run = null;
const pct = (sorted, p) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : 0;
// 1% Low FPS = 1000 / (average of the slowest 1% frame times).
function lowFps(frames) {
  if (!frames.length) return 0;
  const sorted = Float64Array.from(frames).sort(), worst = sorted.subarray(Math.floor(sorted.length * .99));
  return 1000 / (worst.reduce((s, v) => s + v, 0) / worst.length);
}
const heap = () => (performance.memory ? performance.memory.usedJSHeapSize / 1048576 : NaN);
function startRun({ n, mode, seconds, shadows, label }) {
  clearUsers();
  const t0 = performance.now(); for (let i = 0; i < n; i++) addUser(i, mode, shadows);
  const buildMs = performance.now() - t0;
  // The first 3 s (shader compile, first skinning) are a warm-up and are not measured.
  const start = performance.now() + 3000;
  run = { n, mode, seconds, shadows, label, start, frames: [], window: [], lastTick: start, buildMs, heap0: heap(), update: [], render: [] };
  status(`${label}: 가상 사용자 ${n}명 · ${mode === 'crowd' ? '중앙 휴게실 밀집' : '찜질방 전체 분산'} · ${seconds}초`);
}
function finishRun() {
  const r = run; run = null; if (!r) return;
  const elapsed = (performance.now() - r.start) / 1000, total = r.frames.reduce((s, v) => s + v, 0);
  const mine = rows.filter(x => x.label === r.label), head = mine.filter(x => +x.t <= 60), tail = mine.filter(x => +x.t > elapsed - 60);
  const avg = list => list.length ? list.reduce((s, x) => s + +x.fps, 0) / list.length : 0;
  const s = {
    label: r.label, users: r.n, mode: r.mode, shadows: r.shadows ? 1 : 0, seconds: elapsed.toFixed(0), build_ms: r.buildMs.toFixed(0),
    avg_fps: (r.frames.length / (total / 1000)).toFixed(1), low1_fps: lowFps(r.frames).toFixed(1),
    p99_frame_ms: pct(Float64Array.from(r.frames).sort(), .99).toFixed(1),
    update_ms: (r.update.reduce((a, b) => a + b, 0) / r.update.length).toFixed(2), render_cpu_ms: (r.render.reduce((a, b) => a + b, 0) / r.render.length).toFixed(2),
    draw_calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
    first_min_fps: avg(head).toFixed(1), last_min_fps: avg(tail).toFixed(1),
    fps_drop_pct: head.length && tail.length ? ((1 - avg(tail) / avg(head)) * 100).toFixed(1) : '',
    heap_start_mb: Number.isFinite(r.heap0) ? r.heap0.toFixed(1) : '', heap_end_mb: Number.isFinite(heap()) ? heap().toFixed(1) : '',
    geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs?.length ?? ''
  };
  summaries.push(s); renderSummary();
  return s;
}
function renderSummary() {
  const keys = ['users', 'mode', 'avg_fps', 'low1_fps', 'draw_calls', 'triangles', 'fps_drop_pct'];
  $('#summary').innerHTML = summaries.length ? `<table><tr>${keys.map(k => `<th>${k}</th>`).join('')}</tr>${summaries.map(s => `<tr>${keys.map(k => `<td>${s[k]}</td>`).join('')}</tr>`).join('')}</table>` : '';
}
function csv() {
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = ['# device', ...Object.entries(device).map(([k, v]) => `${esc(k)},${esc(v)}`), ''];
  if (summaries.length) { const k = Object.keys(summaries[0]); lines.push('# summary', k.join(','), ...summaries.map(s => k.map(x => esc(s[x])).join(',')), ''); }
  const k = ['label', 'users', 'mode', 't', 'fps', 'avg_fps', 'low1_fps', 'frame_ms_max', 'draw_calls', 'triangles', 'update_ms', 'render_cpu_ms', 'heap_mb', 'frames'];
  lines.push('# per_second', k.join(','), ...rows.map(r => k.map(x => esc(r[x])).join(',')));
  return lines.join('\n');
}
function download() {
  const blob = new Blob(['﻿' + csv()], { type: 'text/csv;charset=utf-8' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `jjimjiljung-perf-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv` });
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

// ---------- Loop ----------
let last = performance.now(), queue = [];
function frame(now) {
  requestAnimationFrame(frame);
  const frameMs = now - last; last = now;
  const dt = Math.min(.05, frameMs / 1000);
  const m = run?.mode || 'crowd';
  const u0 = performance.now(); updateUsers(dt, m); world.update(now / 1000, false); placeCamera(dt); const u1 = performance.now();
  renderer.render(scene, camera); const u2 = performance.now();
  const hud = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
  if (!run || now < run.start) { $('#fps').textContent = `${(1000 / Math.max(1, frameMs)).toFixed(0)}`; return; }
  run.frames.push(frameMs); run.window.push(frameMs); run.update.push(u1 - u0); run.render.push(u2 - u1);
  if (now - run.lastTick >= 1000) {
    const t = (now - run.start) / 1000, w = run.window, total = run.frames.reduce((s, v) => s + v, 0);
    const row = { label: run.label, users: run.n, mode: run.mode, t: t.toFixed(1), fps: (w.length / ((now - run.lastTick) / 1000)).toFixed(1), avg_fps: (run.frames.length / (total / 1000)).toFixed(1), low1_fps: lowFps(run.frames).toFixed(1), frame_ms_max: Math.max(...w).toFixed(1), draw_calls: hud.calls, triangles: hud.tris, update_ms: (u1 - u0).toFixed(2), render_cpu_ms: (u2 - u1).toFixed(2), heap_mb: Number.isFinite(heap()) ? heap().toFixed(1) : '', frames: w.length };
    rows.push(row); run.window = []; run.lastTick = now;
    $('#fps').textContent = row.fps; $('#avg').textContent = row.avg_fps; $('#low').textContent = row.low1_fps;
    $('#calls').textContent = hud.calls; $('#tris').textContent = hud.tris.toLocaleString(); $('#users').textContent = run.n;
    $('#elapsed').textContent = `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')} / ${Math.floor(run.seconds / 60)}:${String(run.seconds % 60).padStart(2, '0')}`;
    $('#heap').textContent = Number.isFinite(heap()) ? `${heap().toFixed(0)}MB` : '—';
    if (t >= run.seconds) { finishRun(); const next = queue.shift(); if (next) startRun(next); else status('측정 끝 · CSV를 내려받을 수 있어요'); }
  }
}
requestAnimationFrame(frame);

// ---------- Controls ----------
const opts = () => ({ mode: $('#mode').value, seconds: +$('#seconds').value, shadows: $('#shadows').checked });
$('#start').addEventListener('click', () => { queue = []; const o = opts(), n = +$('#count').value; startRun({ ...o, n, label: `${n}명-${o.mode}` }); });
$('#sweep').addEventListener('click', () => { const o = opts(); queue = SIZES.map(n => ({ ...o, n, label: `${n}명-${o.mode}` })); startRun(queue.shift()); });
$('#soak').addEventListener('click', () => { queue = []; const n = +$('#count').value; startRun({ ...opts(), n, seconds: 600, label: `${n}명-10분` }); });
$('#stop').addEventListener('click', () => { queue = []; finishRun(); status('멈췄어요'); });
$('#csv').addEventListener('click', download);
$('#hud-toggle').addEventListener('click', () => document.body.classList.toggle('mini'));
status('준비 완료 · 인원과 모드를 고르고 시작하세요');
document.body.dataset.ready = 'true';

// Automation (headless runs): ?auto=sweep|soak&n=..&mode=..&seconds=..
window.__bench = { startRun, finishRun, csv, summaries, rows, get running() { return !!run || queue.length > 0; }, device };
const auto = params.get('auto');
if (auto) {
  const o = { mode: params.get('mode') || 'crowd', seconds: +(params.get('seconds') || 20), shadows: params.get('shadows') === '1' };
  const sizes = (params.get('sizes') || SIZES.join(',')).split(',').map(Number);
  if (auto === 'sweep') { queue = sizes.map(n => ({ ...o, n, label: `${n}명-${o.mode}` })); startRun(queue.shift()); }
  else { const n = +(params.get('n') || 50); startRun({ ...o, n, seconds: auto === 'soak' ? +(params.get('seconds') || 600) : o.seconds, label: `${n}명-${auto}` }); }
}
