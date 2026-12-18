// Fruit choice: icons are rendered from the harvest game's real clay fruit models.
import { THREE } from '../common/style.js?v=mg-1';
import { FRUITS } from '../harvest/fruits.js?v=mg-2';

const $ = s => document.querySelector(s);
const start = $('#start');
let chosen = null;

function renderIcons(size = 192) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.setClearColor(0x000000, 0);
  for (const button of document.querySelectorAll('[data-fruit]')) {
    const id = button.dataset.fruit, def = FRUITS[id]; if (!def) continue;
    const scene = new THREE.Scene(), holder = new THREE.Group(); scene.add(holder);
    scene.add(new THREE.HemisphereLight('#fff7f0', '#e7d3ea', 1.7)); const d = new THREE.DirectionalLight('#fff1e2', 2.2); d.position.set(2, 4, 5); scene.add(d);
    holder.add(def.mini()); holder.rotation.set(id === 'banana' ? .3 : .25, id === 'banana' ? .2 : .4, id === 'banana' ? -.6 : 0);
    const box = new THREE.Box3().setFromObject(holder), c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
    holder.position.sub(c);
    const cam = new THREE.PerspectiveCamera(30, 1, .01, 50); cam.position.set(0, 0, r / Math.tan(THREE.MathUtils.degToRad(15)) * .82); cam.lookAt(0, 0, 0);
    renderer.clear(); renderer.render(scene, cam);
    button.querySelector('img').src = canvas.toDataURL('image/png');
  }
  renderer.dispose();
}
try { renderIcons(); } catch (e) { console.warn('fruit icons', e); }

for (const button of document.querySelectorAll('[data-fruit]')) {
  button.addEventListener('click', () => {
    chosen = button.dataset.fruit;
    document.querySelectorAll('[data-fruit]').forEach(b => b.setAttribute('aria-checked', String(b === button)));
    start.disabled = false;
    start.textContent = `${button.querySelector('b').textContent} 수확하러 가기`;
  });
}
start.addEventListener('click', () => {
  if (!chosen) return;
  location.assign(new URL(`../harvest/?flow=smoothie&fruits=${chosen}`, location.href).href);
});
