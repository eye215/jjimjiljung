// Frame statistics, timed test runs and result records (JSON / CSV).
import type { ModelInfo, Settings } from './types';

export interface Sample { t: number; fps: number; frameMsAvg: number; frameMsMax: number; cpuMs: number; drawCalls: number; triangles: number; heapMb: number | null; visible: number; far: number; animated: number; }
export interface DeviceInfo { userAgent: string; browser: string; os: string; gpu: string; devicePixelRatio: number; renderPixelRatio: number; screen: string; viewport: string; cores: number | null; deviceMemoryGb: number | null; }
export interface TestResult {
  id: string; startedAt: string; durationSec: number; label: string;
  device: DeviceInfo; characters: number; model: ModelInfo; settings: Settings;
  results: {
    avgFps: number; low1Fps: number; frameMsP50: number; frameMsP95: number; frameMsP99: number; cpuMsAvg: number;
    drawCallsAvg: number; trianglesAvg: number; loadMs: number; spawnMs: number;
    heapStartMb: number | null; heapEndMb: number | null; firstMinFps: number; lastMinFps: number; fpsDropPct: number | null;
    targetFps: number; meetsTarget: boolean;
  };
  timeline: Sample[];
}

export const heapMb = () => { const m = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory; return m ? +(m.usedJSHeapSize / 1048576).toFixed(1) : null; };
const pct = (sorted: Float64Array, p: number) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : 0);
/** 1% Low FPS: 1000 / mean of the slowest 1% frame times. */
export function lowFps(frames: number[]) {
  if (!frames.length) return 0;
  const sorted = Float64Array.from(frames).sort(), worst = sorted.subarray(Math.floor(sorted.length * .99));
  return 1000 / (worst.reduce((s, v) => s + v, 0) / worst.length);
}

export function deviceInfo(gl: WebGLRenderingContext | WebGL2RenderingContext, renderPixelRatio: number): DeviceInfo {
  const ua = navigator.userAgent, dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const browser = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Other';
  const os = /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Other';
  return {
    userAgent: ua, browser, os, gpu: String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)),
    devicePixelRatio: devicePixelRatio, renderPixelRatio, screen: `${screen.width}x${screen.height}`, viewport: `${innerWidth}x${innerHeight}`,
    cores: navigator.hardwareConcurrency || null, deviceMemoryGb: (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? null
  };
}

/** Rolling stats for the HUD plus an optional timed run. */
export function createMeter() {
  const recent: number[] = [];          // last ~2 s of frame times for the HUD
  let all: number[] = [], cpu: number[] = [], calls: number[] = [], tris: number[] = [];
  let run: null | { label: string; seconds: number; start: number; lastTick: number; window: number[]; windowCpu: number[]; timeline: Sample[]; heap0: number | null; onDone: (r: Omit<TestResult, 'device' | 'model' | 'settings' | 'characters' | 'id'> & { label: string }) => void; loadMs: number; spawnMs: number; targetFps: number } = null;
  let total = 0, frames = 0;
  return {
    get running() { return !!run; },
    get progress() { return run ? Math.min(1, (performance.now() - run.start) / 1000 / run.seconds) : 0; },
    start(label: string, seconds: number, info: { loadMs: number; spawnMs: number; targetFps: number }, onDone: NonNullable<typeof run>['onDone']) {
      all = []; cpu = []; calls = []; tris = [];
      // 3 s warm-up (shader compile, first skinning) is not measured.
      const start = performance.now() + 3000;
      run = { label, seconds, start, lastTick: start, window: [], windowCpu: [], timeline: [], heap0: heapMb(), onDone, ...info };
    },
    stop() { if (run) this.finish(performance.now()); },
    finish(now: number) {
      const r = run!; run = null;
      const sorted = Float64Array.from(all).sort(), elapsed = Math.max(.001, (now - r.start) / 1000);
      const avgFps = all.length / (all.reduce((s, v) => s + v, 0) / 1000);
      const head = r.timeline.filter(x => x.t <= 60), tail = r.timeline.filter(x => x.t > elapsed - 60);
      const mean = (l: Sample[]) => (l.length ? l.reduce((s, x) => s + x.fps, 0) / l.length : 0);
      const avg = (l: number[]) => (l.length ? l.reduce((s, v) => s + v, 0) / l.length : 0);
      const firstMinFps = mean(head), lastMinFps = mean(tail);
      r.onDone({
        label: r.label, startedAt: new Date(r.start).toISOString(), durationSec: +elapsed.toFixed(1), timeline: r.timeline,
        results: {
          avgFps: +avgFps.toFixed(1), low1Fps: +lowFps(all).toFixed(1), frameMsP50: +pct(sorted, .5).toFixed(2), frameMsP95: +pct(sorted, .95).toFixed(2), frameMsP99: +pct(sorted, .99).toFixed(2),
          cpuMsAvg: +avg(cpu).toFixed(2), drawCallsAvg: Math.round(avg(calls)), trianglesAvg: Math.round(avg(tris)), loadMs: Math.round(r.loadMs), spawnMs: Math.round(r.spawnMs),
          heapStartMb: r.heap0, heapEndMb: heapMb(), firstMinFps: +firstMinFps.toFixed(1), lastMinFps: +lastMinFps.toFixed(1),
          fpsDropPct: elapsed >= 120 && firstMinFps ? +((1 - lastMinFps / firstMinFps) * 100).toFixed(1) : null,
          targetFps: r.targetFps, meetsTarget: avgFps >= r.targetFps && lowFps(all) >= r.targetFps * .5
        }
      });
    },
    /** Call once per frame after rendering. */
    frame(now: number, frameMs: number, cpuMs: number, drawCalls: number, triangles: number, extra: { visible: number; far: number; animated: number }) {
      recent.push(frameMs); if (recent.length > 120) recent.shift();
      total += frameMs; frames++;
      if (!run || now < run.start) return;
      all.push(frameMs); cpu.push(cpuMs); calls.push(drawCalls); tris.push(triangles);
      run.window.push(frameMs); run.windowCpu.push(cpuMs);
      if (now - run.lastTick >= 1000) {
        const w = run.window;
        run.timeline.push({ t: +((now - run.start) / 1000).toFixed(1), fps: +(w.length / ((now - run.lastTick) / 1000)).toFixed(1), frameMsAvg: +(w.reduce((s, v) => s + v, 0) / w.length).toFixed(2), frameMsMax: +Math.max(...w).toFixed(1), cpuMs: +(run.windowCpu.reduce((s, v) => s + v, 0) / w.length).toFixed(2), drawCalls, triangles, heapMb: heapMb(), ...extra });
        run.window = []; run.windowCpu = []; run.lastTick = now;
        if ((now - run.start) / 1000 >= run.seconds) this.finish(now);
      }
    },
    hud() {
      const last1s: number[] = []; let acc = 0;
      for (let i = recent.length - 1; i >= 0 && acc < 1000; i--) { acc += recent[i]; last1s.push(recent[i]); }
      return {
        fps: last1s.length ? last1s.length / (acc / 1000) : 0,
        avg: run && all.length ? all.length / (all.reduce((s, v) => s + v, 0) / 1000) : frames ? frames / (total / 1000) : 0,
        low1: lowFps(run && all.length ? all : recent),
        frameMs: last1s.length ? acc / last1s.length : 0
      };
    },
    resetSession() { total = 0; frames = 0; recent.length = 0; }
  };
}

// ---------- Files ----------
const flat = (o: object, prefix = ''): Record<string, unknown> => Object.entries(o).reduce((acc, [k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.assign(acc, flat(v, `${prefix}${k}.`)) : Object.assign(acc, { [`${prefix}${k}`]: Array.isArray(v) ? v.join(' ') : v })), {} as Record<string, unknown>);
const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
/** One summary row per test, then each test's per-second timeline. */
export function toCsv(results: TestResult[]) {
  if (!results.length) return '';
  const summaries = results.map(r => flat({ id: r.id, label: r.label, startedAt: r.startedAt, durationSec: r.durationSec, characters: r.characters, device: r.device, model: r.model, settings: r.settings, results: r.results }));
  const keys = [...new Set(summaries.flatMap(s => Object.keys(s)))];
  const lines = ['# summary', keys.join(','), ...summaries.map(s => keys.map(k => esc(s[k])).join(',')), '', '# timeline'];
  const tk = ['id', 't', 'fps', 'frameMsAvg', 'frameMsMax', 'cpuMs', 'drawCalls', 'triangles', 'heapMb', 'visible', 'far', 'animated'];
  lines.push(tk.join(','));
  for (const r of results) for (const s of r.timeline) lines.push(tk.map(k => esc(k === 'id' ? r.id : (s as unknown as Record<string, unknown>)[k])).join(','));
  return lines.join('\n');
}
