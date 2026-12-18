// 한 주소에서 전체 체험: 캡슐 뽑기(index.html) → 화장대 체험(experience.html). 두 화면은 같은 출처 iframe으로 바꿔 끼우고 postMessage로 주고받음.
import { PRODUCTS } from './products.js?v=cap-2';
import { clearAll } from './flow.js?v=cap-2';

const frame = document.getElementById('frame'), curtain = document.getElementById('curtain'), text = document.getElementById('curtain-text');
const KEY = 'lipmask-poc:play';
const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch { return null; } };
const write = v => { try { sessionStorage.setItem(KEY, JSON.stringify(v)); } catch { /* noop */ } };

function show(stage, productId, message) {
  const url = stage === 'experience' ? `./experience.html?embed=1&product=${encodeURIComponent(productId)}` : './index.html?embed=1';
  write({ stage, productId: productId || null });
  text.textContent = message || '준비하고 있어요';
  curtain.classList.add('on');
  setTimeout(() => { frame.src = url; }, frame.src ? 450 : 0);
  window.__play = { stage, productId: productId || null };
}
frame.addEventListener('load', () => {
  // 화면이 실제로 그려질 때까지 기다렸다가 막을 걷음
  const doc = frame.contentDocument;
  const ready = () => doc?.body?.dataset.ready === 'true';
  const t0 = performance.now();
  (function wait() { if (ready() || performance.now() - t0 > 15000) { curtain.classList.remove('on'); try { frame.contentWindow.focus(); } catch { /* noop */ } } else setTimeout(wait, 80); })();
});

window.addEventListener('message', e => {
  if (e.origin !== location.origin || e.source !== frame.contentWindow) return;
  const m = e.data || {};
  if (m.type === 'capsule:obtained') {
    const id = m.payload?.product?.id;
    if (!PRODUCTS.some(p => p.id === id)) return;
    show('experience', id, `${m.payload.product.short} · 화장대로 이동해요`);
  } else if (m.type === 'flow:restart') {
    clearAll(); show('gacha', null, '처음부터 다시 시작해요');
  } else if (m.type === 'lipmask:complete') {
    window.__playComplete = m.payload;
  } else if (m.type === 'flow:step') {
    window.__playStep = m.step;
  }
});

// 새로고침하면 보던 단계부터(같은 탭 안에서만)
const saved = read();
if (saved?.stage === 'experience' && PRODUCTS.some(p => p.id === saved.productId)) show('experience', saved.productId);
else show('gacha');
