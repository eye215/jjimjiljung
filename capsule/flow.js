// 뽑기(1~5)와 화장대 체험(6~11)이 같이 쓰는 전체 진행 단계, 진행 막대, 전체 체험(play.html)과의 메시지.

export const FLOW = [
  { id: 'coin', label: '코인 투입' },
  { id: 'knob', label: '손잡이 돌리기' },
  { id: 'dispense', label: '캡슐 배출' },
  { id: 'open', label: '캡슐 열기' },
  { id: 'obtain', label: '제품 획득' },
  { id: 'unbox', label: '언박싱' },
  { id: 'scoop', label: '덜어내기' },
  { id: 'apply', label: '바르기' },
  { id: 'sleep', label: '취침' },
  { id: 'morning', label: '아침 케어' },
  { id: 'effect', label: '특수 효과' }
];

export const stepIndex = id => FLOW.findIndex(s => s.id === id);

// 진행 막대: 11칸, 지난 칸·현재 칸 표시
export function renderProgress(el, id) {
  if (!el) return;
  const i = stepIndex(id);
  if (!el.dataset.built) {
    el.innerHTML = `<div class="prog-bar">${FLOW.map(s => `<i data-step="${s.id}"></i>`).join('')}</div>`;
    el.dataset.built = '1';
  }
  el.querySelectorAll('i').forEach((cell, k) => { cell.className = k < i ? 'done' : k === i ? 'now' : ''; });
  el.setAttribute('aria-label', `전체 ${FLOW.length}단계 중 ${i + 1}단계 · ${FLOW[i]?.label || ''}`);
}

export const stepTag = id => `${stepIndex(id) + 1}/${FLOW.length}`;

// 전체 체험 안에서 실행 중인지(같은 출처의 iframe 안)
export function embedded() {
  try { return new URLSearchParams(location.search).get('embed') === '1' && window.parent !== window && window.parent.location.origin === location.origin; } catch { return false; }
}

export function tellShell(message) {
  if (!embedded()) return false;
  window.parent.postMessage(message, location.origin);
  return true;
}

// 체험 전체 초기화에서 지우는 키(찜질중 본 서비스 키는 건드리지 않음)
export const STORAGE_KEYS = ['capsule-draw:v1', 'capsule-draw:handoff', 'capsule-draw:effects', 'capsule-draw:effect', 'lipmask-poc:stage'];
export function clearAll() {
  for (const k of STORAGE_KEYS) { try { localStorage.removeItem(k); } catch { /* noop */ } try { sessionStorage.removeItem(k); } catch { /* noop */ } }
}
