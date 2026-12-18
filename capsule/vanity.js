// 화장대 체험 3D: 침실·화장대·거울·달 조명·창문 하늘·시계·티슈, 포장 상자(찢기는 포장지), 여닫는 립마스크 용기와 눌리는 제형,
// 스패출러, 클레이 입술(UV 칠하기), 과일 발자국. 모두 코드로 만들고 이미지 파일은 쓰지 않습니다.
import * as THREE from 'three';
import { clay, gloss, lathe, roundedCylinderProfile, roundedRectShape, puffyExtrude, heartShape, starShape, makeStrawberry, makeBanana, makeBlueberryCluster, FRUIT_MAKERS, labelTexture, canvasTexture, shadowAll } from './models.js?v=cap-3';

const V2 = (x, y) => new THREE.Vector2(x, y);

// ---------- 리본 ----------
export function makeBow(color, scale = 1) {
  const g = new THREE.Group(), mat = gloss(color, { roughness: 0.35, sheen: 0.8, sheenColor: new THREE.Color('#ffffff') });
  const loop = new THREE.TorusGeometry(0.07, 0.026, 12, 32); loop.scale(1, 0.62, 0.55);
  [-1, 1].forEach(s => { const l = new THREE.Mesh(loop, mat); l.position.set(s * 0.07, 0.01, 0); l.rotation.z = s * 0.25; g.add(l); });
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), mat); knot.scale.set(1, 0.9, 0.7); g.add(knot);
  const tail = new THREE.BoxGeometry(0.035, 0.12, 0.012); tail.translate(0, -0.06, 0);
  [-1, 1].forEach(s => { const t = new THREE.Mesh(tail, mat); t.position.set(s * 0.015, -0.01, 0.01); t.rotation.z = s * 0.45; g.add(t); });
  g.scale.setScalar(scale); return shadowAll(g);
}

// ---------- 방 ----------
function archShape(w, h) {
  const s = new THREE.Shape(), r = w / 2;
  s.moveTo(-r, -h / 2); s.lineTo(r, -h / 2); s.lineTo(r, h / 2 - r); s.absarc(0, h / 2 - r, r, 0, Math.PI, false); s.lineTo(-r, -h / 2);
  return s;
}

export function buildRoom() {
  const room = new THREE.Group();
  // 바닥·러그
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), clay('#f4e6ee', { roughness: 0.9, clearcoat: 0 }));
  floor.position.y = -0.95; floor.receiveShadow = true; room.add(floor);
  const rug = new THREE.Mesh(lathe(roundedCylinderProfile(1.1, 0.04, 0.02, 4, 0), 72), clay('#e8defd'));
  rug.position.set(0, -0.95, 1.4); rug.receiveShadow = true; room.add(rug);
  const bead = new THREE.SphereGeometry(0.035, 10, 8), beadMat = clay('#fff4ec');
  for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2, b = new THREE.Mesh(bead, beadMat); b.position.set(Math.cos(a) * 1.1, -0.92, 1.4 + Math.sin(a) * 1.1); room.add(b); }
  // 벽지
  const wallTex = canvasTexture(256, 256, (c, w) => {
    c.fillStyle = '#efe6ff'; c.fillRect(0, 0, w, w);
    c.fillStyle = 'rgba(255,255,255,.7)'; for (const [x, y] of [[40, 50], [170, 120], [90, 200], [220, 230]]) { c.beginPath(); c.arc(x, y, 6, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = 'rgba(255,170,200,.35)'; c.font = '28px system-ui'; c.fillText('✦', 120, 40); c.fillText('♥', 20, 150);
  });
  wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping; wallTex.repeat.set(7, 4);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.95 }));
  wall.position.set(0, 1.55, -1.25); wall.receiveShadow = true; room.add(wall);
  const wains = new THREE.Mesh(new THREE.PlaneGeometry(10, 0.9), clay('#fff3ea', { clearcoat: 0 })); wains.position.set(0, -0.5, -1.245); room.add(wains);
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 10, 12).rotateZ(Math.PI / 2), clay('#d9c9f7')); rail.position.set(0, -0.05, -1.23); room.add(rail);

  // 창문(하늘은 셰이더로 밤 → 새벽 → 아침)
  const win = new THREE.Group(); win.position.set(0.55, 2.02, -1.23); room.add(win);
  const sky = {
    uniforms: { t: { value: 1 }, nightTop: { value: new THREE.Color('#2b2a63') }, nightBot: { value: new THREE.Color('#6a5aa8') }, dawnTop: { value: new THREE.Color('#8d8fd8') }, dawnBot: { value: new THREE.Color('#ffb7c5') }, dayTop: { value: new THREE.Color('#9fd3ff') }, dayBot: { value: new THREE.Color('#fff1d6') } }
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: sky.uniforms,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float t; uniform vec3 nightTop, nightBot, dawnTop, dawnBot, dayTop, dayBot; varying vec2 vP;
      void main(){ float k = clamp(vP.y / 1.1 + .5, 0., 1.);
        vec3 top = t < .5 ? mix(nightTop, dawnTop, t * 2.) : mix(dawnTop, dayTop, t * 2. - 1.);
        vec3 bot = t < .5 ? mix(nightBot, dawnBot, t * 2.) : mix(dawnBot, dayBot, t * 2. - 1.);
        gl_FragColor = vec4(mix(bot, top, k), 1.);
        #include <colorspace_fragment>
      }`
  });
  const skyMesh = new THREE.Mesh(new THREE.ShapeGeometry(archShape(1.0, 1.14), 24), skyMat); win.add(skyMesh);
  const starTex = canvasTexture(256, 256, (c, w) => {
    for (let i = 0; i < 46; i++) { const x = Math.random() * w, y = Math.random() * w * 0.85, r = Math.random() * 2.2 + 0.6; c.fillStyle = `rgba(255,250,220,${0.5 + Math.random() * 0.5})`; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#fff6c9'; c.font = '26px system-ui'; c.fillText('✦', 40, 60); c.fillText('✦', 190, 110); c.fillText('✧', 120, 170);
  });
  const starMat = new THREE.MeshBasicMaterial({ map: starTex, transparent: true, opacity: 0, depthWrite: false });
  const stars = new THREE.Mesh(new THREE.ShapeGeometry(archShape(1.0, 1.14), 24), starMat); stars.position.z = 0.002;
  { const uv = stars.geometry.attributes.uv, p = stars.geometry.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) + 0.5, p.getY(i) / 1.14 + 0.5); }
  win.add(stars);
  const moonTex = canvasTexture(128, 128, (c, w) => {
    c.fillStyle = '#fff3c4'; c.beginPath(); c.arc(64, 64, 52, 0, Math.PI * 2); c.fill();
    c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(88, 50, 46, 0, Math.PI * 2); c.fill();
  });
  const moon = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ map: moonTex, transparent: true, opacity: 0, depthWrite: false }));
  moon.position.set(-0.18, 0.2, 0.004); win.add(moon);
  const sunTex = canvasTexture(128, 128, (c, w) => { const g = c.createRadialGradient(64, 64, 8, 64, 64, 64); g.addColorStop(0, '#fffbe8'); g.addColorStop(0.35, '#ffe39a'); g.addColorStop(0.6, 'rgba(255,214,150,.45)'); g.addColorStop(1, 'rgba(255,214,150,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); });
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62), new THREE.MeshBasicMaterial({ map: sunTex, transparent: true, opacity: 0, depthWrite: false }));
  sun.position.set(0.16, -0.5, 0.003); win.add(sun);
  const frameShape = archShape(1.16, 1.3); frameShape.holes.push(archShape(1.0, 1.14));
  const frameMat = gloss('#fff6ec', { roughness: 0.4 });
  const frame = new THREE.Mesh(puffyExtrude(frameShape, 0.04, 0.02, 3), frameMat); frame.position.z = 0.03; win.add(frame);
  const mullV = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.12, 0.03), frameMat); mullV.position.z = 0.02; win.add(mullV);
  const mullH = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.035, 0.03), frameMat); mullH.position.set(0, -0.05, 0.02); win.add(mullH);
  const sill = new THREE.Mesh(puffyExtrude(roundedRectShape(1.3, 0.08, 0.035), 0.12, 0.02, 3), frameMat); sill.position.set(0, -0.67, 0.07); win.add(sill);
  const curtainMat = clay('#ffd6e4', { side: THREE.DoubleSide, sheen: 1, sheenColor: new THREE.Color('#ffffff') });
  [-1, 1].forEach(s => {
    const cg = new THREE.PlaneGeometry(0.36, 1.55, 14, 1), p = cg.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); const pinch = 1 - 0.45 * Math.exp(-((y + 0.15) ** 2) / 0.02); p.setX(i, x * pinch); p.setZ(i, Math.sin(x * 40) * 0.035 * pinch); }
    cg.computeVertexNormals();
    const cu = new THREE.Mesh(cg, curtainMat); cu.position.set(s * 0.68, 0.0, 0.09); win.add(cu);
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.018, 8, 20), clay('#c9b6f2')); tie.position.set(s * 0.68, -0.15, 0.12); win.add(tie);
  });
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.7, 10).rotateZ(Math.PI / 2), gloss('#d9c9f7')); rod.position.set(0, 0.76, 0.1); win.add(rod);

  // 벽시계
  const clock = new THREE.Group(); clock.position.set(-0.72, 2.05, -1.2); room.add(clock);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.27, 48), new THREE.MeshStandardMaterial({ roughness: 0.6, map: canvasTexture(256, 256, (c, w) => {
    c.fillStyle = '#fffaf2'; c.beginPath(); c.arc(w / 2, w / 2, w / 2, 0, Math.PI * 2); c.fill();
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; c.fillStyle = i % 3 ? '#d9c9f7' : '#ff9fbc'; c.beginPath(); c.arc(w / 2 + Math.sin(a) * 100, w / 2 - Math.cos(a) * 100, i % 3 ? 6 : 10, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = '#b9a3ff'; c.font = '700 22px system-ui'; c.textAlign = 'center'; c.fillText('good night', w / 2, w / 2 + 52);
  }) }));
  clock.add(face);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.035, 12, 48), gloss('#c9b6f2')); clock.add(rim);
  const handMat = gloss('#7f68dd');
  const hourHand = new THREE.Group(), minHand = new THREE.Group();
  const hh = new THREE.Mesh(puffyExtrude(roundedRectShape(0.03, 0.14, 0.015), 0.008, 0.006, 2), handMat); hh.position.y = 0.06; hourHand.add(hh);
  const mh = new THREE.Mesh(puffyExtrude(roundedRectShape(0.022, 0.21, 0.011), 0.008, 0.006, 2), gloss('#ff8fb1')); mh.position.y = 0.095; minHand.add(mh);
  hourHand.position.z = 0.02; minHand.position.z = 0.03; clock.add(hourHand, minHand);
  const pin = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), gloss('#fff6ec')); pin.position.z = 0.04; clock.add(pin);

  // 화장대
  const vanity = new THREE.Group(); room.add(vanity);
  const topSlab = new THREE.Mesh(puffyExtrude(roundedRectShape(3.0, 1.6, 0.28), 0.06, 0.03, 4).rotateX(-Math.PI / 2), clay('#fff6ec', { roughness: 0.42, clearcoat: 0.6 }));
  topSlab.position.set(0, -0.06, -0.35); vanity.add(topSlab);
  const lav = clay('#cdbaf3', { sheenColor: new THREE.Color('#f1e9ff') });
  const apron = new THREE.Mesh(puffyExtrude(roundedRectShape(2.8, 0.34, 0.12), 1.3, 0.04, 4), lav); apron.position.set(0, -0.3, -0.38); vanity.add(apron);
  const drawerMat = clay('#fff3ea');
  [-0.72, 0.72].forEach(x => {
    const d = new THREE.Mesh(puffyExtrude(roundedRectShape(1.05, 0.22, 0.08), 0.03, 0.02, 3), drawerMat); d.position.set(x, -0.3, 0.335); vanity.add(d);
    const k = new THREE.Mesh(puffyExtrude(heartShape(0.08), 0.02, 0.015, 3), gloss('#ff9fbc')); k.position.set(x, -0.3, 0.375); vanity.add(k);
  });
  const legGeo = new THREE.CylinderGeometry(0.07, 0.05, 0.5, 16);
  for (const [x, z] of [[-1.3, 0.2], [1.3, 0.2], [-1.3, -0.95], [1.3, -0.95]]) {
    const l = new THREE.Mesh(legGeo, lav); l.position.set(x, -0.71, z); vanity.add(l);
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), drawerMat); f.position.set(x, -0.93, z); vanity.add(f);
  }
  // 거울
  const mirror = new THREE.Group(); mirror.position.set(0, 0.7, -0.98); mirror.rotation.x = -0.06; vanity.add(mirror);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.46, 64), new THREE.MeshPhysicalMaterial({ map: mirrorTexture(), metalness: 0.25, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 }));
  mirror.add(glass);
  const mFrame = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.055, 16, 72), gloss('#cdbaf3')); mirror.add(mFrame);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, b = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 8), i % 2 ? gloss('#fff6ec') : gloss('#ffc2d4')); b.position.set(Math.cos(a) * 0.565, Math.sin(a) * 0.565, 0.01); mirror.add(b); }
  const mBow = makeBow('#ff9fbc', 1.4); mBow.position.set(0, 0.6, 0.06); mirror.add(mBow);
  const mStand = new THREE.Mesh(lathe(roundedCylinderProfile(0.22, 0.1, 0.04, 4)), lav); mStand.position.set(0, 0, -0.98); vanity.add(mStand);
  const mNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.25, 12), lav); mNeck.position.set(0, 0.18, -1.0); vanity.add(mNeck);
  // 달 조명
  const lamp = new THREE.Group(); lamp.position.set(1.08, 0, -0.55); vanity.add(lamp);
  const lampBase = new THREE.Mesh(lathe(roundedCylinderProfile(0.14, 0.06, 0.03, 4)), gloss('#fff6ec')); lamp.add(lampBase);
  const lampNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 8), gloss('#ffd36e', { metalness: 0.3 })); lampNeck.position.y = 0.11; lamp.add(lampNeck);
  const moonLampTex = canvasTexture(256, 128, (c, w, h) => {
    c.fillStyle = '#fff4d4'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 18; i++) { c.fillStyle = `rgba(230,200,150,${0.15 + Math.random() * 0.2})`; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 4 + Math.random() * 12, 0, Math.PI * 2); c.fill(); }
  });
  const moonLampMat = new THREE.MeshStandardMaterial({ map: moonLampTex, emissive: new THREE.Color('#ffe7b0'), emissiveMap: moonLampTex, emissiveIntensity: 0.6, roughness: 0.8 });
  const moonLamp = new THREE.Mesh(new THREE.SphereGeometry(0.17, 32, 20), moonLampMat); moonLamp.position.y = 0.35; lamp.add(moonLamp);
  // 티슈 상자
  const tissueBox = new THREE.Group(); tissueBox.position.set(-1.12, 0, -0.62); tissueBox.rotation.y = 0.35; vanity.add(tissueBox);
  const tb = new THREE.Mesh(puffyExtrude(roundedRectShape(0.42, 0.24, 0.07), 0.26, 0.025, 3), clay('#fff6ec')); tb.position.y = 0.13; tissueBox.add(tb);
  const tbHeart = new THREE.Mesh(puffyExtrude(heartShape(0.09), 0.01, 0.01, 2), gloss('#d9c9f7')); tbHeart.position.set(0, 0.13, 0.15); tissueBox.add(tbHeart);
  const peek = makeTissueSheet(0.26); peek.position.set(0, 0.32, 0); peek.rotation.set(-0.2, 0, 0.1); tissueBox.add(peek);
  // 과일·리본 소품
  const straw = makeStrawberry(0.2); straw.position.set(1.15, 0.1, 0.05); straw.rotation.z = 0.4; vanity.add(straw);
  const berries = makeBlueberryCluster(0.26); berries.position.set(1.32, 0.07, -0.18); vanity.add(berries);
  const nana = makeBanana(0.34); nana.position.set(-1.12, 0.07, 0.08); nana.rotation.set(0, 0.6, 0); vanity.add(nana);
  const bowProp = makeBow('#c9b6f2', 1.3); bowProp.position.set(-0.78, 0.04, -0.75); bowProp.rotation.x = -1.2; vanity.add(bowProp);
  const coaster = new THREE.Mesh(lathe(roundedCylinderProfile(0.32, 0.025, 0.012, 3)), clay('#ffe8f0')); coaster.position.set(0, 0, 0.2); vanity.add(coaster);

  shadowAll(vanity); win.traverse(o => { if (o.isMesh) o.castShadow = false; });
  floor.castShadow = false; wall.castShadow = false;
  return { room, sky, starMat, moon, sun, hourHand, minHand, moonLampMat, moonLamp, lampPos: new THREE.Vector3(1.08, 0.35, -0.55), clock, mirror, coaster, window: win };
}

function mirrorTexture() {
  return canvasTexture(256, 256, (c, w) => {
    const g = c.createLinearGradient(0, 0, w, w); g.addColorStop(0, '#fbf8ff'); g.addColorStop(0.55, '#e8e0fb'); g.addColorStop(1, '#f6eefc'); c.fillStyle = g; c.fillRect(0, 0, w, w);
    c.fillStyle = 'rgba(255,255,255,.75)'; c.save(); c.translate(w / 2, w / 2); c.rotate(-0.7);
    c.fillRect(-150, -60, 300, 22); c.fillRect(-150, -24, 300, 9); c.globalAlpha = 0.5; c.fillRect(-150, 40, 300, 14); c.restore();
  });
}

// ---------- 티슈 ----------
export function makeTissueSheet(size = 0.32) {
  const g = new THREE.PlaneGeometry(size, size, 14, 14), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, Math.sin(x * 34 + y * 9) * 0.008 + Math.cos(y * 28) * 0.006 + (x * x + y * y) * 0.25); }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: '#fffdf9', roughness: 0.95, sheen: 1, sheenColor: new THREE.Color('#ffffff'), side: THREE.DoubleSide }));
  m.castShadow = true; return m;
}

// ---------- 포장 상자 ----------
// 포장지: 상자를 감싼 6면을 3×2 아틀라스 한 장(768×512)에 펼침. 색(map)·구김(normalMap)·찢김(alphaMap)이 같은 UV를 씀.
const WRAP = { W: 0.7, H: 0.62, D: 0.7, TW: 768, TH: 512, FACE: 256 };
// BoxGeometry의 면 순서(+x, -x, +y, -y, +z, -z)와 면 UV 규칙을 그대로 따름
const FACE_N = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
export function faceOfNormal(n) {
  const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
  if (ax >= ay && ax >= az) return n.x > 0 ? 0 : 1;
  if (ay >= az) return n.y > 0 ? 2 : 3;
  return n.z > 0 ? 4 : 5;
}
export function wrapUV(p, f, out = new THREE.Vector2()) {
  const { W, H, D } = WRAP; let u, v;
  switch (f) {
    case 0: u = (D / 2 - p.z) / D; v = (p.y + H / 2) / H; break;
    case 1: u = (p.z + D / 2) / D; v = (p.y + H / 2) / H; break;
    case 2: u = (p.x + W / 2) / W; v = 1 - (p.z + D / 2) / D; break;
    case 3: u = (p.x + W / 2) / W; v = (p.z + D / 2) / D; break;
    case 4: u = (p.x + W / 2) / W; v = (p.y + H / 2) / H; break;
    default: u = (W / 2 - p.x) / W; v = (p.y + H / 2) / H;
  }
  u = Math.min(0.995, Math.max(0.005, u)); v = Math.min(0.995, Math.max(0.005, v));
  return out.set(((f % 3) + u) / 3, (Math.floor(f / 3) + v) / 2);
}
// 아틀라스 UV → 캔버스 픽셀
export const wrapPx = uv => ({ x: uv.x * WRAP.TW, y: (1 - uv.y) * WRAP.TH });
function faceRect(f) { const F = WRAP.FACE; return { x: (f % 3) * F, y: Math.floor(f / 3) === 0 ? F : 0, s: F }; }

function crinkleNormalMap() {
  const { TW, TH } = WRAP, hc = document.createElement('canvas'); hc.width = TW; hc.height = TH;
  const c = hc.getContext('2d'); c.fillStyle = 'rgb(128,128,128)'; c.fillRect(0, 0, TW, TH);
  // 잔주름: 짧게 꺾인 선(밝은 능선 + 어두운 골)
  for (let i = 0; i < 420; i++) {
    let x = Math.random() * TW, y = Math.random() * TH, a = Math.random() * Math.PI * 2; const len = 10 + Math.random() * 40;
    const light = Math.random() < 0.5; c.strokeStyle = light ? 'rgba(255,255,255,.22)' : 'rgba(0,0,0,.2)'; c.lineWidth = 1 + Math.random() * 2.2;
    c.beginPath(); c.moveTo(x, y);
    for (let k = 0; k < 3; k++) { a += (Math.random() - 0.5) * 1.1; x += Math.cos(a) * len / 3; y += Math.sin(a) * len / 3; c.lineTo(x, y); }
    c.stroke();
  }
  // 옆면 접힘선(선물 포장 끝 접기: 위·아래 삼각 날개)
  for (const f of [0, 1]) {
    const r = faceRect(f), cx = r.x + r.s / 2;
    c.strokeStyle = 'rgba(0,0,0,.55)'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(r.x + 2, r.y + 2); c.lineTo(cx, r.y + r.s * 0.42); c.lineTo(r.x + r.s - 2, r.y + 2); c.stroke();
    c.beginPath(); c.moveTo(r.x + 2, r.y + r.s - 2); c.lineTo(cx, r.y + r.s * 0.6); c.lineTo(r.x + r.s - 2, r.y + r.s - 2); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(r.x + 4, r.y + 6); c.lineTo(cx, r.y + r.s * 0.42 + 4); c.lineTo(r.x + r.s - 4, r.y + 6); c.stroke();
  }
  // 모서리 쪽은 살짝 부풂
  const src = c.getImageData(0, 0, TW, TH).data, out = c.createImageData(TW, TH), d = out.data, k = 2.2;
  const h = (x, y) => src[(Math.min(TH - 1, Math.max(0, y)) * TW + Math.min(TW - 1, Math.max(0, x))) * 4] / 255;
  for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) {
    const dx = (h(x + 1, y) - h(x - 1, y)) * k, dy = (h(x, y + 1) - h(x, y - 1)) * k, L = Math.hypot(dx, dy, 1), i = (y * TW + x) * 4;
    d[i] = (-dx / L * 0.5 + 0.5) * 255; d[i + 1] = (dy / L * 0.5 + 0.5) * 255; d[i + 2] = (1 / L * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  c.putImageData(out, 0, 0);
  const t = new THREE.CanvasTexture(hc); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; return t;
}

export function makeGiftBox(product) {
  const P = product.package, root = new THREE.Group(), { W, H, D, TW, TH } = WRAP;
  const boxMat = clay(P.box, { roughness: 0.55 }), lidMat = clay(P.lid, { roughness: 0.5 });
  const outer = roundedRectShape(0.6, 0.6, 0.08); outer.holes.push(roundedRectShape(0.54, 0.54, 0.05));
  const walls = new THREE.Mesh(new THREE.ExtrudeGeometry(outer, { depth: 0.42, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 2, curveSegments: 16 }).rotateX(-Math.PI / 2), boxMat);
  walls.position.y = 0.01; root.add(walls);
  const floorPlate = new THREE.Mesh(puffyExtrude(roundedRectShape(0.58, 0.58, 0.07), 0.02, 0.01, 2).rotateX(-Math.PI / 2), boxMat); floorPlate.position.y = 0.02; root.add(floorPlate);
  // 안쪽 구김 종이(크링클 페이퍼)
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.08, 0, 0), new THREE.Vector3(-0.03, 0.02, 0.02), new THREE.Vector3(0.02, -0.01, -0.01), new THREE.Vector3(0.08, 0.01, 0.02)]);
  const fill = new THREE.InstancedMesh(new THREE.TubeGeometry(curve, 16, 0.007, 5, false), clay('#ffffff'), 90), o = new THREE.Object3D(), fc = new THREE.Color();
  for (let i = 0; i < 90; i++) {
    const a = Math.random() * Math.PI * 2, r = 0.17 + Math.random() * 0.09;
    o.position.set(Math.cos(a) * r, 0.05 + Math.random() * 0.2, Math.sin(a) * r); o.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3); o.updateMatrix(); fill.setMatrixAt(i, o.matrix);
    fill.setColorAt(i, fc.set(i % 3 ? '#fffaf2' : P.wrap));
  }
  root.add(fill);
  // 제품을 감싼 얇은 습자지 두 장(양쪽 벽에 걸쳐 가운데로 접힘)
  const tissueMat = new THREE.MeshPhysicalMaterial({ color: '#fffdf8', roughness: 0.92, sheen: 1, sheenColor: new THREE.Color('#ffffff'), transparent: true, opacity: 0.86, side: THREE.DoubleSide });
  const flaps = [-1, 1].map(sx => {
    const g = new THREE.PlaneGeometry(0.31, 0.56, 10, 10).rotateX(-Math.PI / 2), pp = g.attributes.position;
    for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), z = pp.getZ(i); pp.setY(i, Math.sin(x * 40 + z * 23) * 0.006 + Math.cos(z * 31) * 0.005 - (x + 0.155) * 0.12); }
    g.translate(0.155, 0, 0); g.computeVertexNormals();
    const m = new THREE.Mesh(g, tissueMat), pivot = new THREE.Group(); pivot.position.set(sx * 0.285, 0.43, 0); pivot.scale.x = -sx; pivot.add(m); root.add(pivot);
    return pivot;
  });
  const setTissue = k => flaps.forEach(f => { f.rotation.z = (f.scale.x < 0 ? 1 : -1) * -k * 2.3; });

  const lidPivot = new THREE.Group(); lidPivot.position.set(0, 0.44, -0.32); root.add(lidPivot);
  const lid = new THREE.Mesh(puffyExtrude(roundedRectShape(0.64, 0.64, 0.09), 0.08, 0.02, 3).rotateX(-Math.PI / 2), lidMat); lid.position.set(0, 0.05, 0.32); lidPivot.add(lid);
  const lidHeart = new THREE.Mesh(puffyExtrude(heartShape(0.16), 0.01, 0.012, 3), gloss(P.ribbon)); lidHeart.rotation.x = -Math.PI / 2; lidHeart.position.set(0, 0.11, 0.32); lidPivot.add(lidHeart);

  // 포장지 색: 종이 바탕 + 무늬 + 끝 접기 그림자
  const wrapCanvas = document.createElement('canvas'); wrapCanvas.width = TW; wrapCanvas.height = TH;
  const wc = wrapCanvas.getContext('2d');
  for (let f = 0; f < 6; f++) {
    const r = faceRect(f);
    wc.fillStyle = P.wrap; wc.fillRect(r.x, r.y, r.s, r.s);
    wc.save(); wc.beginPath(); wc.rect(r.x, r.y, r.s, r.s); wc.clip();
    for (let yy = 0; yy < 7; yy++) for (let xx = 0; xx < 7; xx++) {
      const px = r.x + xx * 40 + (yy % 2) * 20 + 4, py = r.y + yy * 40 + 22;
      wc.fillStyle = P.pattern; wc.globalAlpha = 0.5; wc.font = '19px system-ui'; wc.fillText((xx + yy) % 2 ? '♥' : '✦', px, py); wc.globalAlpha = 1;
    }
    if (f === 0 || f === 1) { // 끝 접기 날개의 그림자
      const cx = r.x + r.s / 2; wc.fillStyle = 'rgba(80,40,60,.08)';
      wc.beginPath(); wc.moveTo(r.x, r.y); wc.lineTo(cx, r.y + r.s * 0.42); wc.lineTo(r.x + r.s, r.y); wc.closePath(); wc.fill();
      wc.beginPath(); wc.moveTo(r.x, r.y + r.s); wc.lineTo(cx, r.y + r.s * 0.6); wc.lineTo(r.x + r.s, r.y + r.s); wc.closePath(); wc.fill();
    }
    wc.restore();
  }
  const wrapTex = new THREE.CanvasTexture(wrapCanvas); wrapTex.colorSpace = THREE.SRGBColorSpace; wrapTex.anisotropy = 4;
  const maskCanvas = document.createElement('canvas'); maskCanvas.width = TW; maskCanvas.height = TH;
  const mc = maskCanvas.getContext('2d'); mc.fillStyle = '#fff'; mc.fillRect(0, 0, TW, TH);
  const maskTex = new THREE.CanvasTexture(maskCanvas);
  const normalTex = crinkleNormalMap();
  const wrapGeo = new THREE.BoxGeometry(W, H, D);
  { const uv = wrapGeo.attributes.uv; for (let i = 0; i < uv.count; i++) { const f = Math.floor(i / 4), col = f % 3, row = Math.floor(f / 3); uv.setXY(i, (col + uv.getX(i)) / 3, (row + uv.getY(i)) / 2); } }
  const paper = { roughness: 0.5, sheen: 0.5, sheenRoughness: 0.4, sheenColor: new THREE.Color('#ffffff'), clearcoat: 0.25, clearcoatRoughness: 0.3, normalMap: normalTex, normalScale: new THREE.Vector2(0.7, 0.7) };
  const wrapMat = new THREE.MeshPhysicalMaterial({ map: wrapTex, alphaMap: maskTex, alphaTest: 0.5, ...paper });
  const backMat = new THREE.MeshPhysicalMaterial({ color: '#fbf7f1', alphaMap: maskTex, alphaTest: 0.5, side: THREE.BackSide, roughness: 0.85, normalMap: normalTex, normalScale: new THREE.Vector2(0.5, 0.5) });
  const wrapper = new THREE.Group(); wrapper.position.y = H / 2 + 0.001; root.add(wrapper);
  const wrapFront = new THREE.Mesh(wrapGeo, wrapMat), wrapBack = new THREE.Mesh(wrapGeo, backMat); wrapFront.castShadow = true;
  wrapper.add(wrapFront, wrapBack);
  // 투명 테이프(옆면 접힘 끝)
  const tapeMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.38, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false });
  const tapes = [0, 1].map(f => { const t = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.2, 0.06), tapeMat); t.position.set((f === 0 ? 1 : -1) * (W / 2 + 0.002), 0.01, 0); t.userData.face = f; wrapper.add(t); return t; });

  // 3D 리본: 상자를 십자로 두른 새틴 띠 + 리본 매듭 + 당기는 꼬리
  const satin = gloss(P.ribbon, { roughness: 0.28, sheen: 1, sheenRoughness: 0.3, sheenColor: new THREE.Color('#ffffff'), clearcoat: 0.6 });
  const ribbon = new THREE.Group(); root.add(ribbon);
  const bw = 0.075, t = 0.006, e = 0.004;
  [[bw, H, t, 0, H / 2, D / 2 + e], [bw, H, t, 0, H / 2, -D / 2 - e], [bw, t, D + 2 * e, 0, H + e, 0],
   [t, H, bw, W / 2 + e, H / 2, 0], [t, H, bw, -W / 2 - e, H / 2, 0], [W + 2 * e, t, bw, 0, H + e + 0.002, 0]].forEach(([a, b, c, x, y, z]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(a, b, c), satin); m.position.set(x, y, z); ribbon.add(m);
  });
  const bow = makeBow(P.ribbon, 1.7); bow.position.set(0, H + 0.035, 0.02); bow.rotation.x = -0.35; ribbon.add(bow);
  const tailPts = [[0.01, H + 0.03, 0.03], [0.07, H + 0.012, 0.16], [0.11, H + 0.008, 0.3], [0.13, H - 0.02, D / 2 + 0.012], [0.14, H - 0.13, D / 2 + 0.014], [0.15, H - 0.2, D / 2 + 0.02]];
  const tailCurve = new THREE.CatmullRomCurve3(tailPts.map(p => new THREE.Vector3(...p)));
  const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 40, 0.016, 6, false), satin); ribbon.add(tail);
  // 당기는 만큼 꼬리 끝이 손가락 쪽으로 끌려 나옴(off: 끝점 이동량)
  const setTailPull = off => {
    const pts = tailPts.map((p, i) => new THREE.Vector3(...p).addScaledVector(off, Math.pow(i / (tailPts.length - 1), 1.6)));
    tail.geometry.dispose(); tail.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.016, 6, false);
  };
  const tail2 = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.01, H + 0.03, 0.02], [-0.09, H + 0.012, 0.1], [-0.17, H + 0.008, 0.16], [-0.24, H + 0.008, 0.22]].map(p => new THREE.Vector3(...p))), 24, 0.016, 6, false), satin);
  ribbon.add(tail2);
  const coil = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 22 }, (_, i) => { const a = i * 0.75; return new THREE.Vector3(Math.cos(a) * (0.04 + i * 0.006), 0.008 + Math.sin(i * 1.7) * 0.004, Math.sin(a) * (0.04 + i * 0.006)); })), 80, 0.012, 5, false), satin);
  coil.scale.set(1, 0.5, 1); coil.visible = false;

  shadowAll(root); wrapBack.castShadow = false; tapes.forEach(x => { x.castShadow = false; }); flaps.forEach(f => f.traverse(x => { x.castShadow = false; }));

  // 포장지 패널: 다 뜯을 즈음 남은 종이가 면 단위로 벗겨짐(찢긴 구멍은 그대로)
  function makePanel(f) {
    const n = new THREE.Vector3(...FACE_N[f]), seg = 10;
    const axes = f < 2 ? ['z', 'y'] : f < 4 ? ['x', 'z'] : ['x', 'y'];
    const size = { x: W, y: H, z: D }, pos = [], uvs = [], idx = [], tmp = new THREE.Vector3(), uv = new THREE.Vector2();
    for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
      tmp.set(n.x * W / 2, n.y * H / 2, n.z * D / 2);
      tmp[axes[0]] = (i / seg - 0.5) * size[axes[0]]; tmp[axes[1]] = (j / seg - 0.5) * size[axes[1]];
      pos.push(tmp.x, tmp.y, tmp.z); wrapUV(tmp, f, uv); uvs.push(uv.x, uv.y);
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1; idx.push(a, b, d, a, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals();
    // 바깥을 보도록 감기 방향 맞춤
    const nn = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, 0);
    if (nn.dot(n) < 0) { const ix = g.index.array; for (let k = 0; k < ix.length; k += 3) { const tt = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = tt; } g.computeVertexNormals(); }
    // 경첩: 옆면은 아래 모서리, 윗면은 뒤 모서리
    const hinge = f === 2 ? new THREE.Vector3(0, H / 2, -D / 2) : f === 3 ? new THREE.Vector3(0, -H / 2, D / 2) : new THREE.Vector3(n.x * W / 2, -H / 2, n.z * D / 2);
    const axis = f === 2 ? new THREE.Vector3(-1, 0, 0) : new THREE.Vector3(n.z, 0, -n.x);
    const fm = wrapMat.clone(), bm = backMat.clone(); fm.transparent = bm.transparent = true;
    const pivot = new THREE.Group(); pivot.position.copy(hinge);
    const front = new THREE.Mesh(g, fm), back = new THREE.Mesh(g, bm); front.position.copy(hinge).negate(); back.position.copy(front.position); front.castShadow = true;
    pivot.add(front, back);
    const base = Float32Array.from(pos);
    return { pivot, front, back, mats: [fm, bm], g, base, n, hinge, axis, f };
  }

  return { root, lidPivot, lid, wrapper, wrapFront, wrapBack, wrapMat, ribbon, bow, tail, setTailPull, tail2, coil, tapes, setTissue, flaps, makePanel,
    paperMats: { front: wrapMat, back: backMat }, wrapTex, normalTex,
    wrap: { canvas: wrapCanvas, ctx: wc, tex: wrapTex }, mask: { canvas: maskCanvas, ctx: mc, tex: maskTex }, size: WRAP };
}

// ---------- 여닫는 립마스크 용기 + 눌리는 제형 ----------
export function makeJar(product) {
  const m = product.model, F = product.formula, root = new THREE.Group();
  const jarMat = new THREE.MeshPhysicalMaterial({ color: m.jar, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.5, sheenColor: new THREE.Color(m.balm), iridescence: 0.15 });
  const pts = [V2(0, 0), V2(0.15, 0), V2(0.184, 0.005), V2(0.197, 0.022)];
  for (let i = 0; i <= 8; i++) pts.push(V2(0.2, 0.03 + (i / 8) * 0.13));
  pts.push(V2(0.199, 0.168), V2(0.194, 0.176), V2(0.186, 0.176), V2(0.182, 0.168), V2(0.182, 0.13), V2(0, 0.13));
  const body = new THREE.Mesh(lathe(pts, 56), jarMat); root.add(body);
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.2025, 0.2025, 0.1, 64, 1, true), new THREE.MeshPhysicalMaterial({ map: labelTexture(product), roughness: 0.35, clearcoat: 0.6 }));
  label.position.y = 0.088; root.add(label);
  // 제형 표면: 정사각 격자를 원판으로 펼친 메시(가운데까지 정점이 있어 눌린 자국을 만들 수 있음)
  const R = 0.181, geo = new THREE.PlaneGeometry(2, 2, 44, 44).rotateX(-Math.PI / 2), p = geo.attributes.position;
  const base = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); const dx = x * Math.sqrt(1 - z * z / 2), dz = z * Math.sqrt(1 - x * x / 2); base[i * 2] = dx * R; base[i * 2 + 1] = dz * R; }
  const swirlTex = canvasTexture(256, 256, (c, w) => {
    c.fillStyle = '#808080'; c.fillRect(0, 0, w, w);
    c.strokeStyle = '#a8a8a8'; c.lineWidth = 7; c.beginPath();
    for (let a = 0; a < Math.PI * 8; a += 0.05) { const r = 8 + a * 4.4; c.lineTo(w / 2 + Math.cos(a) * r, w / 2 + Math.sin(a) * r); } c.stroke();
  });
  swirlTex.colorSpace = THREE.NoColorSpace;
  const balmMat = new THREE.MeshPhysicalMaterial({ color: F.color, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.04, sheen: 0.6, sheenColor: new THREE.Color(F.shine), iridescence: 0.25, iridescenceIOR: 1.3, bumpMap: swirlTex, bumpScale: 0.6, emissive: new THREE.Color(F.color), emissiveIntensity: 0.05 });
  const balm = new THREE.Mesh(geo, balmMat); balm.position.y = 0.146; balm.receiveShadow = true; root.add(balm);
  { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, base[i * 2] / (2 * R) + 0.5, base[i * 2 + 1] / (2 * R) + 0.5); }
  const dents = [];
  function shapeBalm() {
    for (let i = 0; i < p.count; i++) {
      const x = base[i * 2], z = base[i * 2 + 1], r = Math.hypot(x, z) / R;
      let y = 0.011 * (1 - r * r);
      for (const d of dents) {
        const q = ((x - d.x) ** 2 + (z - d.z) ** 2);
        y -= d.d * Math.exp(-q / (d.r * d.r)); y += d.d * 0.3 * Math.exp(-((Math.sqrt(q) - d.r * 1.25) ** 2) / (d.r * d.r * 0.18));
      }
      p.setXYZ(i, x, Math.max(-0.035, y * (r > 0.97 ? (1 - r) / 0.03 * 0.6 + 0.4 : 1)), z);
    }
    p.needsUpdate = true; geo.computeVertexNormals();
  }
  shapeBalm();
  // 뚜껑
  const lid = new THREE.Group(); lid.position.y = 0.166; root.add(lid);
  const lidPts = [V2(0, 0)];
  for (let i = 0; i <= 10; i++) { const a = (i / 10) * (Math.PI / 2); lidPts.push(V2(0.205 + Math.sin(a) * 0.012, Math.sin(a) * 0.012)); }
  for (let i = 0; i <= 12; i++) { const a = (i / 12) * (Math.PI / 2); lidPts.push(V2(0.217 - (1 - Math.cos(a)) * 0.06, 0.03 + Math.sin(a) * 0.075)); }
  lidPts.push(V2(0.1, 0.112), V2(0, 0.118));
  const lidMesh = new THREE.Mesh(lathe(lidPts, 48), gloss(m.lid)); lid.add(lidMesh);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.212, 0.012, 10, 64).rotateX(Math.PI / 2), gloss('#fffaf2')); ring.position.y = 0.006; lid.add(ring);
  // 돌릴 때 회전이 보이도록 뚜껑 둘레에 작은 점 무늬
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, d = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), gloss('#fffaf2')); d.position.set(Math.cos(a) * 0.205, 0.05, Math.sin(a) * 0.205); lid.add(d); }
  const topper = FRUIT_MAKERS[product.fruit] ? FRUIT_MAKERS[product.fruit](product.fruit === 'banana' ? 0.26 : 0.2) : null;
  if (topper) { topper.position.y = product.fruit === 'banana' ? 0.155 : 0.195; if (product.fruit === 'banana') topper.rotation.set(0, 0.4, 0.15); lid.add(topper); }
  shadowAll(root); balm.castShadow = false;
  return {
    root, lid, balm, balmMat, surfaceY: 0.146, radius: R,
    dent(x, z, r = 0.028, d = 0.012) { dents.push({ x, z, r, d }); if (dents.length > 60) dents.shift(); shapeBalm(); },
    heightAt(x, z) { let y = 0.011 * (1 - (x * x + z * z) / (R * R)); for (const d of dents) y -= d.d * Math.exp(-((x - d.x) ** 2 + (z - d.z) ** 2) / (d.r * d.r)); return 0.146 + y; }
  };
}

// ---------- 스패출러(원점 = 끝) ----------
export function makeSpatula(product) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const white = gloss('#fffaf4'), lav = gloss('#c9b6f2');
  const paddle = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14), white); paddle.scale.set(0.068, 0.01, 0.046); paddle.position.x = 0.066; body.add(paddle);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.09, 10).rotateZ(Math.PI / 2), white); neck.position.x = 0.165; body.add(neck);
  const handle = new THREE.Mesh(puffyExtrude(roundedRectShape(0.34, 0.044, 0.021), 0.012, 0.008, 3).rotateX(Math.PI / 2), lav); handle.position.x = 0.37; body.add(handle);
  const charm = new THREE.Mesh(puffyExtrude(heartShape(0.06), 0.012, 0.01, 2), gloss('#ff9fbc')); charm.rotation.x = -Math.PI / 2; charm.position.set(0.5, 0.014, 0); body.add(charm);
  const blobMat = new THREE.MeshPhysicalMaterial({ color: product.formula.color, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04, sheen: 0.5, sheenColor: new THREE.Color(product.formula.shine), iridescence: 0.25 });
  const blob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 20, 14), blobMat); blob.position.set(0.055, -0.014, 0); blob.scale.setScalar(0.001); body.add(blob);
  shadowAll(root); blob.castShadow = false;
  return { root, body, blob, blobMat };
}

// 스패출러 방향: 손잡이 방향 d(끝→손잡이), 패들 면의 위쪽 n
export function aimSpatula(sp, d, n) {
  const x = d.clone().normalize(), z = new THREE.Vector3().crossVectors(x, n).normalize(), y = new THREE.Vector3().crossVectors(z, x).normalize();
  sp.root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

// ---------- 클레이 입술(UV: 윗입술 v 0.5~1, 아랫입술 v 0~0.5) ----------
export function makeLips(product, gridW = 48, gridH = 32) {
  const U = 72, V = 36, W = 0.36, pos = [], uv = [], idx = [];
  const lip = (upper, vOff) => {
    const start = pos.length / 3;
    for (let i = 0; i <= U; i++) {
      const t = i / U, u = -1 + 2 * t, e = Math.max(0, 1 - u * u);
      const cy = upper ? -0.01 + 0.055 * Math.pow(e, 0.5) : -0.01 - 0.05 * Math.pow(e, 0.5);
      const cz = 0.06 * e - 0.09 * u * u; // 끝을 얼굴 곡면을 따라 뒤로 휘게
      const ry = upper ? 0.066 * Math.pow(e, 0.5) : 0.088 * Math.pow(e, 0.55);
      const rz = upper ? 0.078 * Math.pow(e, 0.45) : 0.092 * Math.pow(e, 0.45);
      for (let j = 0; j <= V; j++) {
        const th = Math.PI + (j / V) * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
        let y = ry * s; const z = rz * c;
        if (upper && s > 0) y -= (0.03 * Math.exp(-((u / 0.09) ** 2)) - 0.016 * (Math.exp(-(((u - 0.26) / 0.12) ** 2)) + Math.exp(-(((u + 0.26) / 0.12) ** 2)))) * s * s;
        pos.push(u * W, cy + y, cz + z);
        uv.push(t, vOff + 0.5 * (j / V));
      }
    }
    for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) {
      const a = start + i * (V + 1) + j, b = a + V + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  };
  lip(true, 0.5); lip(false, 0);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  // 칠할 수 있는 앞면 셀 표시(앞을 보는 면만 진행도에 포함)
  const required = new Uint8Array(gridW * gridH), nrm = geo.attributes.normal;
  for (let i = 0; i < nrm.count; i++) {
    const tu = uv[i * 2], tv = uv[i * 2 + 1];
    if (nrm.getZ(i) > 0.3 && tu > 0.07 && tu < 0.93) required[Math.min(gridH - 1, Math.floor(tv * gridH)) * gridW + Math.min(gridW - 1, Math.floor(tu * gridW))] = 1;
  }
  // 칠하기: 바탕(건조한 입술 / 아침의 건강한 입술) 위에 제형 마스크·잔여물 마스크를 합성해 색(map)과 거칠기(roughnessMap)를 만듦
  const S = 512, F = product.formula;
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
  const color = mk(), rough = mk(), dry = mk(), healthy = mk(), balm = mk(), residue = mk(), tmp = mk();
  const cc = color.getContext('2d'), rc = rough.getContext('2d'), bc = balm.getContext('2d'), resc = residue.getContext('2d'), tc = tmp.getContext('2d');
  {
    const d = dry.getContext('2d'), g = d.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, '#e9a0ae'); g.addColorStop(0.5, '#e597a6'); g.addColorStop(1, '#eaa3b0'); d.fillStyle = g; d.fillRect(0, 0, S, S);
    d.strokeStyle = 'rgba(255,236,240,.4)'; d.lineWidth = 1.6;
    for (let i = 0; i < 140; i++) { const x = Math.random() * S, y = Math.random() * S; d.beginPath(); d.moveTo(x, y); d.lineTo(x + (Math.random() - 0.5) * 3, y + 6 + Math.random() * 12); d.stroke(); }
    const h = healthy.getContext('2d'), g2 = h.createLinearGradient(0, 0, 0, S);
    g2.addColorStop(0, '#ff9fb4'); g2.addColorStop(0.5, '#f794aa'); g2.addColorStop(1, '#ffa5b8'); h.fillStyle = g2; h.fillRect(0, 0, S, S);
    h.fillStyle = hexA(F.tint, 0.3); h.fillRect(0, 0, S, S);
  }
  const colorTex = new THREE.CanvasTexture(color); colorTex.colorSpace = THREE.SRGBColorSpace; colorTex.anisotropy = 4;
  const roughTex = new THREE.CanvasTexture(rough);
  let mode = 'dry', dirty = true;
  function layer(mask, fill, alpha, ctx) { tc.globalCompositeOperation = 'source-over'; tc.clearRect(0, 0, S, S); tc.fillStyle = fill; tc.fillRect(0, 0, S, S); tc.globalCompositeOperation = 'destination-in'; tc.drawImage(mask, 0, 0); ctx.globalAlpha = alpha; ctx.drawImage(tmp, 0, 0); ctx.globalAlpha = 1; }
  function compose() {
    cc.drawImage(mode === 'dry' ? dry : healthy, 0, 0);
    rc.fillStyle = mode === 'dry' ? 'rgb(215,215,215)' : 'rgb(105,105,105)'; rc.fillRect(0, 0, S, S);
    if (mode === 'dry') { layer(balm, F.color, 0.62, cc); layer(balm, F.shine, 0.12, cc); layer(balm, 'rgb(20,20,20)', 0.92, rc); }
    else { layer(residue, F.residue, 0.78, cc); layer(residue, 'rgb(45,45,45)', 0.9, rc); }
    colorTex.needsUpdate = true; roughTex.needsUpdate = true; dirty = false;
  }
  compose();
  const mat = new THREE.MeshPhysicalMaterial({ map: colorTex, roughnessMap: roughTex, roughness: 1, clearcoat: 0.5, clearcoatRoughness: 0.35, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffe6ee') });
  const lips = new THREE.Mesh(geo, mat); lips.castShadow = true;
  const root = new THREE.Group(); root.add(lips);
  const face = buildPlushFace(root);
  shadowAll(root);
  const toCanvas = uvv => ({ x: uvv.x * S, y: (1 - uvv.y) * S });
  return {
    root, mesh: lips, mat, required, gridW, gridH, S, color, rough, face,
    // 바르기: 붓 자국대로 제형 마스크를 채움(겹쳐 발라도 색이 과하게 진해지지 않음)
    paint(uvv, k = 1) {
      const { x, y } = toCanvas(uvv), r = 30;
      const g = bc.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(255,255,255,${0.55 * k})`); g.addColorStop(0.6, `rgba(255,255,255,${0.35 * k})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      bc.fillStyle = g; bc.beginPath(); bc.ellipse(x, y, r, r * 0.85, 0, 0, Math.PI * 2); bc.fill(); dirty = true;
    },
    // 밤사이: 바른 자리는 촉촉한 잔여막, 그 밑은 건강한 입술
    overnight() { mode = 'night'; resc.clearRect(0, 0, S, S); resc.drawImage(balm, 0, 0); resc.drawImage(balm, 0, 0); dirty = true; },
    // 아침: 티슈가 지나간 자리의 잔여막을 걷어 냄
    wipe(uvv) {
      const { x, y } = toCanvas(uvv), r = 34;
      resc.globalCompositeOperation = 'destination-out';
      const g = resc.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      resc.fillStyle = g; resc.beginPath(); resc.arc(x, y, r, 0, Math.PI * 2); resc.fill(); resc.globalCompositeOperation = 'source-over'; dirty = true;
    },
    update() { if (dirty) compose(); },
    reset() { mode = 'dry'; bc.clearRect(0, 0, S, S); resc.clearRect(0, 0, S, S); dirty = true; face.setMood('idle'); }
  };
}
// ---------- 입술을 단 봉제인형 얼굴(찜질방 양머리 수건, 점 눈, 볼터치) ----------
// 입술 메시가 원점(입 위치)에 있고 얼굴은 그 뒤로 붙습니다. 가방·크로스백 없음.
const PLUSH = { skin: '#fad9cb', hair: '#5a3a2a', towel: '#fff3e6', towelLine: '#f1d9c4', cloth: '#c8b2d8', trim: '#f0d9e7', trouser: '#a88dbc', blush: '#ff9fb2' };
function buildPlushFace(root) {
  const plush = (c, o = {}) => clay(c, { roughness: 0.78, sheen: 1, sheenRoughness: 0.55, sheenColor: new THREE.Color(c).offsetHSL(0, 0, 0.12), clearcoat: 0.05, ...o });
  const skin = plush(PLUSH.skin, { sheenColor: new THREE.Color('#fff0ea') }), hair = plush(PLUSH.hair, { roughness: 0.7 }), towel = plush(PLUSH.towel), towelLine = plush(PLUSH.towelLine);
  const cloth = plush(PLUSH.cloth), trim = plush(PLUSH.trim), trouser = plush(PLUSH.trouser);
  const sph = new THREE.SphereGeometry(1, 40, 28);
  const ell = (m, p, sc, parent = doll) => { const e = new THREE.Mesh(sph, m); e.position.set(...p); e.scale.set(...sc); parent.add(e); return e; };
  const doll = new THREE.Group(); root.add(doll);
  // 머리: 입 뒤쪽에 중심을 둔 넓적한 타원체
  const HC = new THREE.Vector3(0, 0.27, -0.39), HR = new THREE.Vector3(0.616, 0.55, 0.495);
  const head = ell(skin, HC.toArray(), HR.toArray());
  // 머리 표면 위 한 점(x, y: 머리 중심 기준)과 그 법선
  const onHead = (x, y, lift = 0) => {
    const z = HR.z * Math.sqrt(Math.max(0, 1 - (x / HR.x) ** 2 - (y / HR.y) ** 2));
    const n = new THREE.Vector3(x / HR.x ** 2, y / HR.y ** 2, z / HR.z ** 2).normalize();
    return { p: new THREE.Vector3(x, y, z).add(HC).addScaledVector(n, lift), n };
  };
  const face = (obj, x, y, lift = 0) => { const { p, n } = onHead(x, y, lift); obj.position.copy(p); obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n); doll.add(obj); return obj; };
  // 머리카락: 뒤통수와 옆머리(수건 아래로 살짝 보임)
  ell(hair, [0, 0.31, -0.47], [0.645, 0.53, 0.46]);
  for (const sd of [-1, 1]) { const lock = ell(hair, [sd * 0.56, 0.12, -0.42], [0.1, 0.22, 0.17]); lock.rotation.z = sd * 0.15; }
  // 양머리 수건: 정수리 덮개 + 이마 띠 + 양옆 돌돌 말이
  const capGeo = new THREE.SphereGeometry(1, 44, 22, 0, Math.PI * 2, 0, 1.2);
  const cap = new THREE.Mesh(capGeo, towel); cap.position.set(0, 0.29, -0.4); cap.scale.set(0.655, 0.6, 0.54); cap.rotation.x = -0.2; doll.add(cap);
  const rim = [];
  for (let i = 0; i <= 64; i++) { const a = (i / 64) * Math.PI * 2, r = Math.sin(1.2), y = Math.cos(1.2); rim.push(new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r)); }
  const band = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), 96, 0.075, 12, true), towel);
  band.position.copy(cap.position); band.scale.copy(cap.scale); band.rotation.copy(cap.rotation); doll.add(band);
  const rolls = [];
  for (const sd of [-1, 1]) {
    // 돌돌 만 수건 끝이 앞을 보게(정면에서 소용돌이가 보이는 양머리)
    const roll = new THREE.Group(); roll.position.set(sd * 0.5, 0.5, -0.27); roll.rotation.set(-0.12, sd * 0.42, sd * -0.18); doll.add(roll);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.26, 40, 1), towel); body.rotation.x = Math.PI / 2; roll.add(body);
    const end = new THREE.Mesh(sph, towel); end.scale.set(0.165, 0.165, 0.045); end.position.z = 0.13; roll.add(end);
    const sp = []; for (let i = 0; i <= 70; i++) { const t = i / 70, a = sd * t * Math.PI * 5.4, r = 0.018 + t * 0.13; sp.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0.17 - 0.035 * (r / 0.148) ** 2)); }
    roll.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sp), 140, 0.012, 6, false), towelLine));
    rolls.push(roll);
  }
  // 눈: 작은 점 눈 + 하이라이트, 감은 눈(잠 ‿ / 웃음 ∩)은 곡선
  const eyeMat = gloss('#3b2a2e', { roughness: 0.2 }), hiMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const arc = (up) => { const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12, x = -0.055 + 0.11 * t; pts.push(new THREE.Vector3(x, (up ? 1 : -1) * 0.03 * Math.sin(t * Math.PI), 0)); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.011, 6, false); };
  const sleepArc = arc(false), happyArc = arc(true);
  const eyes = [-1, 1].map(sd => {
    const g = face(new THREE.Group(), sd * 0.2, -0.015, 0.0);
    const open = new THREE.Group(); g.add(open);
    const dot = new THREE.Mesh(sph, eyeMat); dot.scale.set(0.042, 0.054, 0.022); open.add(dot);
    const hi = new THREE.Mesh(sph, hiMat); hi.scale.setScalar(0.013); hi.position.set(sd * -0.012 + 0.008, 0.02, 0.02); open.add(hi);
    const closed = new THREE.Mesh(sleepArc, eyeMat); closed.position.z = 0.008; closed.visible = false; g.add(closed);
    return { g, open, closed };
  });
  // 볼터치
  const blushMat = new THREE.MeshBasicMaterial({ color: PLUSH.blush, transparent: true, opacity: 0.45, depthWrite: false });
  for (const sd of [-1, 1]) { const b = face(new THREE.Mesh(new THREE.CircleGeometry(1, 32), blushMat), sd * 0.36, -0.12, 0.006); b.scale.set(0.085, 0.05, 1); }
  // 몸: 찜질방 옷(목 거의 없음), 벙어리장갑 손, 짧은 다리
  const torso = ell(cloth, [0, -0.56, -0.42], [0.4, 0.4, 0.35]);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.04, 12, 40), trim); collar.position.set(0, -0.25, -0.41); collar.rotation.x = Math.PI / 2 - 0.1; doll.add(collar);
  const vline = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-0.1, -0.27, -0.17), new THREE.Vector3(0, -0.42, -0.085), new THREE.Vector3(0.1, -0.27, -0.17)]), 16, 0.02, 6, false), trim); doll.add(vline);
  for (const sd of [-1, 1]) {
    const arm = ell(cloth, [sd * 0.4, -0.58, -0.3], [0.12, 0.22, 0.13]); arm.rotation.set(-0.5, 0, sd * 0.35);
    ell(skin, [sd * 0.45, -0.78, -0.13], [0.09, 0.08, 0.09]);
    const leg = ell(trouser, [sd * 0.17, -0.86, -0.18], [0.13, 0.1, 0.2]);
    ell(skin, [sd * 0.18, -0.86, 0.04], [0.085, 0.08, 0.075]);
  }
  shadowAll(doll);
  doll.traverse(m => { if (m.isMesh && m.material === blushMat) { m.castShadow = false; m.receiveShadow = false; } });
  // 표정과 숨쉬기
  let mood = 'idle', blinkAt = 1.5, blinkT = -1, time = 0;
  return {
    doll, head, eyes, rolls,
    setMood(m) {
      mood = m;
      for (const e of eyes) {
        e.open.visible = m === 'idle';
        e.closed.visible = m !== 'idle';
        e.closed.geometry = m === 'happy' ? happyArc : sleepArc;
        e.open.scale.y = 1;
      }
    },
    get mood() { return mood; },
    tick(dt) {
      time += dt;
      const breath = Math.sin(time * (mood === 'sleep' ? 1.6 : 2.4));
      torso.scale.y = 0.4 * (1 + breath * (mood === 'sleep' ? 0.025 : 0.012));
      for (const r of rolls) r.scale.setScalar(1 + breath * 0.01);
      if (mood === 'idle') {
        blinkAt -= dt;
        if (blinkAt <= 0 && blinkT < 0) { blinkT = 0; blinkAt = 2 + Math.random() * 2.5; }
        if (blinkT >= 0) { blinkT += dt; const k = blinkT / 0.16; const sy = k < 1 ? Math.max(0.08, Math.abs(1 - 2 * k)) : 1; for (const e of eyes) e.open.scale.y = sy; if (k >= 1) blinkT = -1; }
      }
      if (mood === 'happy') for (const e of eyes) e.closed.position.y = Math.abs(Math.sin(time * 6)) * 0.006;
    }
  };
}
function hexA(hex, a) { const c = new THREE.Color(hex); return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`; }

// ---------- 과일 발자국 ----------
function strawberryPrint() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5); s.bezierCurveTo(0.22, -0.4, 0.42, -0.05, 0.4, 0.2); s.bezierCurveTo(0.38, 0.42, 0.15, 0.45, 0, 0.38); s.bezierCurveTo(-0.15, 0.45, -0.38, 0.42, -0.4, 0.2); s.bezierCurveTo(-0.42, -0.05, -0.22, -0.4, 0, -0.5);
  return s;
}
function bananaPrint() {
  const s = new THREE.Shape();
  s.absarc(0, -0.3, 0.68, Math.PI * 0.18, Math.PI * 0.82, false);
  s.absarc(0, -0.05, 0.5, Math.PI * 0.78, Math.PI * 0.22, true);
  return s;
}
export function makeFootprint(fruit, color) {
  const g = new THREE.Group(), mat = clay(color, { roughness: 0.4, clearcoat: 0.6 });
  if (fruit === 'strawberry') {
    const b = new THREE.Mesh(puffyExtrude(strawberryPrint(), 0.05, 0.05, 3), mat); g.add(b);
    const leaf = new THREE.Mesh(puffyExtrude(starShape(0.2, 0.09, 5), 0.03, 0.03, 2), clay('#9edcab')); leaf.position.set(0, 0.4, 0.03); g.add(leaf);
    const seed = new THREE.SphereGeometry(0.03, 8, 6), sm = clay('#fff3c9');
    [[-0.15, 0.05], [0.15, 0.05], [0, -0.12], [-0.08, 0.22], [0.08, 0.22], [0, 0.08]].forEach(([x, y]) => { const d = new THREE.Mesh(seed, sm); d.position.set(x, y, 0.06); d.scale.z = 0.5; g.add(d); });
  } else if (fruit === 'banana') {
    const b = new THREE.Mesh(puffyExtrude(bananaPrint(), 0.05, 0.05, 3), mat); b.rotation.z = Math.PI / 2; g.add(b);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), clay('#a7845c')); tip.position.set(-0.04, 0.48, 0.02); g.add(tip);
  } else {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.36, 28, 16), mat); b.scale.z = 0.22; g.add(b);
    const crown = new THREE.Mesh(puffyExtrude(starShape(0.13, 0.06, 5), 0.02, 0.02, 2), clay('#5f5bb8')); crown.position.set(0, 0.12, 0.07); g.add(crown);
    const hi = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6 })); hi.position.set(-0.15, -0.08, 0.07); hi.scale.z = 0.3; g.add(hi);
  }
  g.rotation.x = -Math.PI / 2; // 바닥에 눕힘(+y가 진행 방향)
  const root = new THREE.Group(); root.add(g); return shadowAll(root, true, false);
}
