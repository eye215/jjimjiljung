// 로컬 실시간 중계 서버 (부하 테스트 전용). It mimics what the game asks of Supabase Realtime:
// one public channel, presence (track → everyone gets a sync of the whole list) and
// broadcast (a message goes to every other member). Runs on this machine only; the
// production Supabase project and DB are never contacted.
//   node server.mjs [port=8787]
import { WebSocketServer } from 'ws';
import { createServer } from 'node:http';

const port = +(process.argv[2] || 8787);
const channels = new Map();           // name → Map(socket → presence)
const stats = { connections: 0, inMsgs: 0, outMsgs: 0, inBytes: 0, outBytes: 0, presenceSyncs: 0 };
let cpu0 = process.cpuUsage(), t0 = performance.now();

function send(ws, text) { if (ws.readyState === 1) { ws.send(text); stats.outMsgs++; stats.outBytes += text.length; } }
function syncPresence(name) {
  const members = channels.get(name); if (!members) return;
  const text = JSON.stringify({ type: 'presence', state: [...members.values()].filter(Boolean) });
  for (const ws of members.keys()) send(ws, text);
  stats.presenceSyncs++;
}

const http = createServer((req, res) => {
  // GET /stats → counters since the last read, plus CPU and memory of this process.
  if (req.url !== '/stats') { res.writeHead(404).end(); return; }
  const now = performance.now(), cpu = process.cpuUsage(cpu0), seconds = (now - t0) / 1000;
  const body = { ...stats, seconds, cpuPct: ((cpu.user + cpu.system) / 1000 / (now - t0)) * 100, rssMb: process.memoryUsage().rss / 1048576 };
  Object.assign(stats, { inMsgs: 0, outMsgs: 0, inBytes: 0, outBytes: 0, presenceSyncs: 0 }); cpu0 = process.cpuUsage(); t0 = now;
  res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body));
});
const wss = new WebSocketServer({ server: http, perMessageDeflate: false });
wss.on('connection', ws => {
  stats.connections++;
  const joined = new Set();
  ws.on('message', data => {
    const text = data.toString(); stats.inMsgs++; stats.inBytes += text.length;
    let m; try { m = JSON.parse(text); } catch { return; }
    if (m.type === 'join') { if (!channels.has(m.channel)) channels.set(m.channel, new Map()); channels.get(m.channel).set(ws, null); joined.add(m.channel); send(ws, JSON.stringify({ type: 'joined', channel: m.channel })); }
    else if (m.type === 'track') { const members = channels.get(m.channel); if (members?.has(ws)) { members.set(ws, m.presence); syncPresence(m.channel); } }
    else if (m.type === 'broadcast') {
      const members = channels.get(m.channel); if (!members) return;
      const out = JSON.stringify({ type: 'broadcast', event: m.event, payload: m.payload });
      for (const other of members.keys()) if (other !== ws) send(other, out);
    }
  });
  ws.on('close', () => {
    stats.connections--;
    for (const name of joined) { channels.get(name)?.delete(ws); syncPresence(name); }
  });
});
http.listen(port, '127.0.0.1', () => console.log(`relay ws://127.0.0.1:${port} (stats: http://127.0.0.1:${port}/stats)`));
