// 가상 사용자 동시 접속 부하 테스트 (렌더링 없음). Each virtual user opens its own WebSocket,
// joins the room channel, tracks presence and sends `state` like the game does
// (social.js: every 200 ms while walking, every 2.5 s while idle, same fields).
// Receivers measure end-to-end latency and delivery. Steps 10→200 users; CSV out.
//   node load.mjs --url ws://127.0.0.1:8787 --sizes 10,30,50,100,150,200 --seconds 30 --walking 0.6 --out result.csv
// Only the local relay (server.mjs) is supported; the production Supabase project is never used.
import WebSocket from 'ws';
import { writeFileSync } from 'node:fs';

const arg = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
const url = arg('url', 'ws://127.0.0.1:8787');
if (!/^wss?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(url) && process.env.ALLOW_REMOTE_RELAY !== '1') {
  console.error('로컬 중계 서버(127.0.0.1/localhost)만 허용해요. 별도 테스트 서버라면 ALLOW_REMOTE_RELAY=1 을 붙이세요.'); process.exit(1);
}
if (/xojeavzrmdizganxjygj|supabase\.co/.test(url)) { console.error('운영 Supabase에는 부하 테스트를 보내지 않아요.'); process.exit(1); }
const sizes = arg('sizes', '10,30,50,100,150,200').split(',').map(Number);
const seconds = +arg('seconds', 30), walking = +arg('walking', .6), out = arg('out', 'ws-load.csv');
const statsUrl = url.replace(/^ws/, 'http') + '/stats';
const CHANNEL = 'jjimjiljung-room', MOVE = 200, IDLE = 2500;

const pct = (sorted, p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : 0);
async function stats() { try { return await (await fetch(statsUrl)).json(); } catch { return {}; } }

async function step(n) {
  const users = [], latencies = [];
  let sent = 0, received = 0, presenceMsgs = 0, connectFails = 0;
  const connectStart = performance.now();
  await Promise.all(Array.from({ length: n }, (_, i) => new Promise(resolve => {
    const id = `bot${i}`, ws = new WebSocket(url, { perMessageDeflate: false });
    const user = { id, ws, x: Math.random() * 10 - 5, z: Math.random() * 10 - 3, walking: Math.random() < walking, connectedAt: 0 };
    ws.on('open', () => {
      user.connectedAt = performance.now() - connectStart;
      ws.send(JSON.stringify({ type: 'join', channel: CHANNEL }));
      ws.send(JSON.stringify({ type: 'track', channel: CHANNEL, presence: { id, name: `가상${i}`, outfit: 'f2a7a7.cfe0f3.a8d3f1.3' } }));
      users.push(user); resolve();
    });
    ws.on('message', data => {
      const m = JSON.parse(data.toString());
      if (m.type === 'presence') presenceMsgs++;
      else if (m.type === 'broadcast' && m.event === 'state') { received++; latencies.push(Date.now() - m.payload.t); }
    });
    ws.on('error', () => { connectFails++; resolve(); });
  })));
  const connectMs = users.map(u => u.connectedAt).sort((a, b) => a - b);
  await new Promise(r => setTimeout(r, 1000)); await stats();   // settle and reset server counters
  latencies.length = 0; received = 0; sent = 0; presenceMsgs = 0;
  const timers = users.map(u => {
    const tick = () => {
      if (u.ws.readyState !== 1) return;
      if (Math.random() < .02) u.walking = !u.walking;
      if (u.walking) { u.x += (Math.random() - .5) * .5; u.z += (Math.random() - .5) * .5; }
      // The same payload shape as social.js `state`.
      u.ws.send(JSON.stringify({ type: 'broadcast', channel: CHANNEL, event: 'state', payload: { id: u.id, x: +u.x.toFixed(2), y: 0, z: +u.z.toFixed(2), f: 1.57, a: u.walking ? 'stand' : 'sit', s: '', w: u.walking, o: 'f2a7a7.cfe0f3.a8d3f1.3', r: 'lobby', t: Date.now() } }));
      sent++; u.timer = setTimeout(tick, u.walking ? MOVE : IDLE);
    };
    u.timer = setTimeout(tick, Math.random() * MOVE); return u;
  });
  await new Promise(r => setTimeout(r, seconds * 1000));
  const server = await stats();
  for (const u of timers) clearTimeout(u.timer);
  const expected = sent * (n - 1);
  latencies.sort((a, b) => a - b);
  const row = {
    users: n, seconds, connect_fail: connectFails, connect_p50_ms: pct(connectMs, .5).toFixed(0), connect_max_ms: (connectMs.at(-1) || 0).toFixed(0),
    sent_per_s: (sent / seconds).toFixed(1), received_per_s: (received / seconds).toFixed(1), delivery_pct: expected ? (received / expected * 100).toFixed(2) : '',
    per_client_in_per_s: (received / seconds / n).toFixed(1), latency_p50_ms: pct(latencies, .5), latency_p95_ms: pct(latencies, .95), latency_p99_ms: pct(latencies, .99), latency_max_ms: latencies.at(-1) ?? '',
    server_out_msgs_per_s: server.seconds ? (server.outMsgs / server.seconds).toFixed(0) : '', server_out_kb_per_s: server.seconds ? (server.outBytes / server.seconds / 1024).toFixed(0) : '',
    server_cpu_pct: server.cpuPct?.toFixed(1) ?? '', server_rss_mb: server.rssMb?.toFixed(0) ?? '', presence_msgs: presenceMsgs
  };
  for (const u of users) u.ws.close();
  await new Promise(r => setTimeout(r, 1500));
  return row;
}

const rows = [];
for (const n of sizes) { const row = await step(n); rows.push(row); console.log(JSON.stringify(row)); }
const keys = Object.keys(rows[0]);
writeFileSync(out, '﻿' + [keys.join(','), ...rows.map(r => keys.map(k => r[k]).join(','))].join('\n'));
console.log('CSV →', out);
process.exit(0);
