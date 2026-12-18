// Minigame contract shared by every popup minigame, so a future hub can chain them
// (harvest → smoothie → decorating → capsule) without knowing their insides.
//
//   const game = createXxxGame({ container, config });
//   game.on('ready' | 'start' | 'progress' | 'end', handler);
//   game.start(); game.restart(); game.pause(); game.resume(); game.destroy();
//
// 'progress' → { score, goal, timeLeft, combo }
// 'end'      → { game: 'harvest', success, score, goal, timeLeft, details }
export function createEmitter() {
  const map = new Map();
  return {
    on(type, fn) { if (!map.has(type)) map.set(type, new Set()); map.get(type).add(fn); return () => map.get(type)?.delete(fn); },
    emit(type, data) { for (const fn of map.get(type) || []) { try { fn(data); } catch (e) { console.error(e); } } }
  };
}

// Merge URL parameters into a config: numbers stay numbers, comma lists become arrays.
// Example: ?time=45&goal=20&fruits=strawberry
export function readConfig(defaults, search = location.search) {
  const out = structuredClone(defaults), params = new URLSearchParams(search);
  for (const [key, raw] of params) {
    if (!(key in defaults)) continue;
    const d = defaults[key];
    if (typeof d === 'number') { const n = Number(raw); if (Number.isFinite(n) && n > 0) out[key] = n; }
    else if (Array.isArray(d)) out[key] = raw.split(',').map(s => s.trim()).filter(Boolean);
    else if (typeof d === 'boolean') out[key] = raw !== '0' && raw !== 'false';
    else out[key] = raw;
  }
  return out;
}
