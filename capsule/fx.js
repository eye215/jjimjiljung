// 파티클(과일·하트·별·버블·반짝이), 빛 폭발, 배경 흐림(2패스 렌더) 효과.
import * as THREE from 'three';
import { puffyExtrude, heartShape, starShape, gloss, clay, lathe } from './models.js?v=cap-3';

function tex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

const sparkleTex = () => tex(128, (c, s) => {
  const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, s, s);
  c.fillStyle = '#fff'; c.beginPath(); const h = s / 2;
  c.moveTo(h, 4); c.quadraticCurveTo(h + 7, h - 7, s - 4, h); c.quadraticCurveTo(h + 7, h + 7, h, s - 4); c.quadraticCurveTo(h - 7, h + 7, 4, h); c.quadraticCurveTo(h - 7, h - 7, h, 4); c.fill();
});
const sliceTex = () => tex(128, (c, s) => {
  const h = s / 2;
  const path = new Path2D(); path.moveTo(h, s - 8); path.bezierCurveTo(14, s - 40, 6, 30, h - 24, 14); path.quadraticCurveTo(h, 4, h + 24, 14); path.bezierCurveTo(s - 6, 30, s - 14, s - 40, h, s - 8);
  c.fillStyle = '#ff6f93'; c.fill(path);
  c.save(); c.translate(h, h + 4); c.scale(0.78, 0.78); c.translate(-h, -h - 4); c.fillStyle = '#ffc4d2'; c.fill(path); c.restore();
  c.save(); c.translate(h, h + 6); c.scale(0.4, 0.5); c.translate(-h, -h - 6); c.fillStyle = '#fff1f4'; c.fill(path); c.restore();
  c.fillStyle = '#fff6c9'; [[40, 52], [88, 52], [34, 80], [94, 80], [52, 100], [76, 100], [64, 38]].forEach(([x, y]) => { c.beginPath(); c.ellipse(x, y, 2.6, 4, 0, 0, Math.PI * 2); c.fill(); });
  c.fillStyle = '#8fd7a0'; c.beginPath(); c.ellipse(h - 12, 12, 13, 6, -0.4, 0, Math.PI * 2); c.ellipse(h + 12, 12, 13, 6, 0.4, 0, Math.PI * 2); c.fill();
});
const glowTex = () => tex(256, (c, s) => {
  const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, s, s);
});
const raysTex = () => tex(512, (c, s) => {
  c.translate(s / 2, s / 2);
  for (let i = 0; i < 16; i++) {
    c.rotate(Math.PI / 8); const g = c.createLinearGradient(0, 0, 0, -s / 2); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.beginPath(); const w = i % 2 ? 10 : 22; c.moveTo(-w, 0); c.lineTo(0, -s / 2); c.lineTo(w, 0); c.fill();
  }
});

const zTex = () => tex(128, (c, s) => {
  c.font = '900 92px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineWidth = 14; c.strokeStyle = 'rgba(255,255,255,.9)'; c.strokeText('Z', s / 2, s / 2 + 4);
  c.fillStyle = '#a995ff'; c.fillText('Z', s / 2, s / 2 + 4);
});
function strawberryGeo() {
  const pts = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(Math.max(0.001, Math.sin(Math.pow(t, 0.75) * Math.PI * 0.92) * 0.42 * (0.55 + 0.45 * t)), -0.5 + t)); }
  pts[0].x = 0; pts.push(new THREE.Vector2(0, 0.5));
  return lathe(pts, 16);
}
function bananaShape() { // 초승달 모양
  const s = new THREE.Shape();
  s.absarc(0, -0.25, 0.62, Math.PI * 0.2, Math.PI * 0.8, false);
  s.absarc(0, -0.02, 0.46, Math.PI * 0.78, Math.PI * 0.22, true);
  return s;
}

export const KINDS = ['heart', 'strawberrySlice', 'strawberry', 'star', 'banana', 'cream', 'bubble', 'sparkle', 'paper', 'zzz'];

export function createFx(scene, camera) {
  const HERO = 1, CAP = 90;
  const plane = new THREE.PlaneGeometry(1, 1);
  const defs = {
    heart: { geo: puffyExtrude(heartShape(1), 0.18, 0.12, 3), mat: gloss('#ffffff'), size: 0.075, colors: ['#ff8fb1', '#ffb3c7', '#ff6f9a', '#ffd0dc'] },
    strawberrySlice: { geo: plane, mat: new THREE.MeshBasicMaterial({ map: sliceTex(), transparent: true, depthWrite: false, side: THREE.DoubleSide }), size: 0.11, billboard: false, colors: ['#ffffff'] },
    star: { geo: puffyExtrude(starShape(0.5, 0.25, 5), 0.16, 0.1, 3), mat: gloss('#ffffff', { emissive: new THREE.Color('#ffcf4d'), emissiveIntensity: 0.25 }), size: 0.085, colors: ['#ffd84d', '#ffe98f', '#ffc533', '#fff3bf'] },
    cream: { geo: new THREE.SphereGeometry(0.5, 14, 10), mat: gloss('#ffffff'), size: 0.05, colors: ['#fffaf0', '#fff3d6', '#ffffff', '#ffeec2'] },
    bubble: { geo: new THREE.SphereGeometry(0.5, 20, 14), mat: new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, roughness: 0.05, clearcoat: 1, iridescence: 1, iridescenceIOR: 1.6, depthWrite: false }), size: 0.08, colors: ['#c8b6ff', '#a995ff', '#e0d6ff', '#b7a3ff'] },
    sparkle: { geo: plane, mat: new THREE.MeshBasicMaterial({ map: sparkleTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), size: 0.09, billboard: true, colors: ['#ffffff', '#fff3c4', '#ffe0ef', '#e7ddff'] },
    strawberry: { geo: strawberryGeo(), mat: clay('#ffffff'), size: 0.08, colors: ['#ff8fab', '#ff7a9a', '#ffa3ba'] },
    banana: { geo: puffyExtrude(bananaShape(), 0.14, 0.1, 3), mat: clay('#ffffff'), size: 0.11, colors: ['#ffd966', '#ffe17f', '#ffcf4a'] },
    paper: { geo: plane, mat: new THREE.MeshStandardMaterial({ color: '#ffffff', side: THREE.DoubleSide, roughness: 0.9 }), size: 0.06, colors: ['#ffffff'] },
    zzz: { geo: plane, mat: new THREE.MeshBasicMaterial({ map: zTex(), transparent: true, depthWrite: false }), size: 0.12, billboard: true, colors: ['#ffffff', '#f3eeff', '#ffe9f2'] }
  };
  const pools = {};
  for (const [kind, d] of Object.entries(defs)) {
    const mesh = new THREE.InstancedMesh(d.geo, d.mat, CAP);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.layers.set(HERO); mesh.renderOrder = 10; mesh.count = 0;
    mesh.setColorAt(0, new THREE.Color('#fff')); scene.add(mesh);
    pools[kind] = { mesh, def: d, items: [] };
  }
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, color: '#ffffff' });
  const glow = new THREE.Mesh(plane, glowMat); glow.layers.set(HERO); glow.renderOrder = 9; scene.add(glow);
  const raysMat = new THREE.MeshBasicMaterial({ map: raysTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, color: '#ffffff' });
  const rays = new THREE.Mesh(plane, raysMat); rays.layers.set(HERO); rays.renderOrder = 8; scene.add(rays);
  let flashT = 99, flashPos = new THREE.Vector3(), raysOn = 0;

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), col = new THREE.Color(), zAxis = new THREE.Vector3(0, 0, 1), qz = new THREE.Quaternion();

  function spawn(kind, origin, opts = {}) {
    const pool = pools[kind]; if (!pool || pool.items.length >= CAP) return;
    const d = pool.def, dir = opts.dir || new THREE.Vector3().randomDirection();
    const speed = opts.speed ?? (0.6 + Math.random() * 1.4);
    pool.items.push({
      p: origin.clone().add(opts.offset || new THREE.Vector3()),
      v: dir.clone().multiplyScalar(speed).add(opts.vel || new THREE.Vector3()),
      rot: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
      spin: new THREE.Vector3((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6),
      size: d.size * (opts.scale ?? (0.6 + Math.random() * 0.8)),
      life: 0, max: opts.life ?? (1.2 + Math.random() * 1.2),
      g: opts.gravity ?? (kind === 'bubble' ? -0.25 : kind === 'sparkle' || kind === 'zzz' ? 0 : 0.9),
      drag: opts.drag ?? 1.6,
      color: (opts.colors || d.colors)[Math.floor(Math.random() * (opts.colors || d.colors).length)]
    });
  }

  function burst(kinds, origin, count = 60) {
    for (let i = 0; i < count; i++) {
      const kind = kinds[i % kinds.length];
      const dir = new THREE.Vector3().randomDirection(); dir.y = Math.abs(dir.y) * 0.8 + 0.2; dir.normalize();
      spawn(kind, origin, { dir, speed: 1.1 + Math.random() * 1.8, life: 1.6 + Math.random() * 1.4, drag: 2.2 });
    }
    for (let i = 0; i < 24; i++) spawn('sparkle', origin, { speed: 0.8 + Math.random() * 1.6, life: 0.8 + Math.random() * 0.8, scale: 0.8 + Math.random() });
  }

  function sparkleAround(center, radius, colors) {
    const off = new THREE.Vector3().randomDirection().multiplyScalar(radius * (0.7 + Math.random() * 0.5));
    spawn('sparkle', center, { offset: off, speed: 0.05 + Math.random() * 0.12, life: 0.7 + Math.random() * 0.7, scale: 0.4 + Math.random() * 0.7, colors });
  }

  function ambient(kinds, center, radius) {
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    const off = new THREE.Vector3((Math.random() - 0.5) * radius * 2.4, -radius * 0.6 + Math.random() * radius * 0.4, (Math.random() - 0.5) * radius);
    spawn(kind, center, { offset: off, dir: new THREE.Vector3(0, 1, 0), speed: 0.12 + Math.random() * 0.15, gravity: -0.05, drag: 0.2, life: 2.4 + Math.random(), scale: 0.5 + Math.random() * 0.4 });
  }

  function flash(at, color) { flashT = 0; flashPos.copy(at); glowMat.color.set(color); raysMat.color.set(color); raysOn = 1; }
  function stopRays() { raysOn = 0; }

  function update(dt) {
    for (const pool of Object.values(pools)) {
      const { mesh, items, def } = pool;
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i]; it.life += dt;
        if (it.life >= it.max) { items.splice(i, 1); continue; }
        it.v.y -= it.g * dt; it.v.multiplyScalar(Math.exp(-it.drag * dt)); it.p.addScaledVector(it.v, dt);
        it.rot.x += it.spin.x * dt; it.rot.y += it.spin.y * dt; it.rot.z += it.spin.z * dt;
      }
      mesh.count = items.length;
      items.forEach((it, i) => {
        const f = it.life / it.max, k = Math.min(1, it.life * 8) * (1 - Math.pow(f, 2.5));
        if (def.billboard) { q.copy(camera.quaternion); qz.setFromAxisAngle(zAxis, it.rot.z); q.multiply(qz); }
        else q.setFromEuler(it.rot);
        const sz = it.size * k * (def.billboard ? 1 + Math.sin(it.life * 14) * 0.25 : 1);
        s.set(sz, sz, sz); m.compose(it.p, q, s); mesh.setMatrixAt(i, m); mesh.setColorAt(i, col.set(it.color));
      });
      mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    flashT += dt;
    const fl = flashT < 0.12 ? flashT / 0.12 : Math.max(0, 1 - (flashT - 0.12) / 0.9);
    glowMat.opacity = fl * 0.95; glow.position.copy(flashPos); glow.quaternion.copy(camera.quaternion); glow.scale.setScalar(0.4 + Math.min(1, flashT * 3) * 1.6);
    raysMat.opacity += ((raysOn ? (flashT < 1.5 ? 0.4 : 0.13) : 0) - raysMat.opacity) * Math.min(1, dt * 2.5);
    rays.position.copy(flashPos); rays.quaternion.copy(camera.quaternion); qz.setFromAxisAngle(zAxis, performance.now() * 0.00025); rays.quaternion.multiply(qz);
    rays.scale.setScalar(1.6 + Math.sin(performance.now() * 0.002) * 0.08); rays.position.addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion), 0.35);
    rays.visible = raysMat.opacity > 0.003; glow.visible = glowMat.opacity > 0.003;
  }

  function clear() { for (const p of Object.values(pools)) { p.items.length = 0; p.mesh.count = 0; } raysOn = 0; }
  const count = () => Object.values(pools).reduce((s, p) => s + p.items.length, 0);
  return { spawn, burst, sparkleAround, ambient, flash, stopRays, update, clear, count, HERO };
}

// 배경(레이어 0)을 흐리게 그리고, 주인공(레이어 1)은 선명하게 위에 그립니다.
export function createBlurRenderer(renderer) {
  const opts = { type: THREE.UnsignedByteType, depthBuffer: true };
  const rtA = new THREE.WebGLRenderTarget(2, 2, opts), rtB = new THREE.WebGLRenderTarget(2, 2, { ...opts, depthBuffer: false });
  const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  const blurMat = new THREE.ShaderMaterial({
    uniforms: { tex: { value: null }, dir: { value: new THREE.Vector2() } }, vertexShader: vs, depthTest: false, depthWrite: false,
    fragmentShader: `uniform sampler2D tex; uniform vec2 dir; varying vec2 vUv;
      void main(){ vec4 c = texture2D(tex, vUv) * .2270270270;
        c += (texture2D(tex, vUv + dir * 1.3846153846) + texture2D(tex, vUv - dir * 1.3846153846)) * .3162162162;
        c += (texture2D(tex, vUv + dir * 3.2307692308) + texture2D(tex, vUv - dir * 3.2307692308)) * .0702702703;
        gl_FragColor = c; }`
  });
  const compMat = new THREE.ShaderMaterial({
    uniforms: { tex: { value: null }, tint: { value: new THREE.Color('#ffffff') }, amount: { value: 0 } }, vertexShader: vs, depthTest: false, depthWrite: false,
    fragmentShader: `uniform sampler2D tex; uniform vec3 tint; uniform float amount; varying vec2 vUv;
      void main(){ vec3 c = texture2D(tex, vUv).rgb; float v = smoothstep(.95, .25, distance(vUv, vec2(.5)));
        c = mix(c, tint, amount * (.38 + .2 * (1. - v)));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blurMat); quad.frustumCulled = false;
  const quadScene = new THREE.Scene(); quadScene.add(quad);
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const size = new THREE.Vector2();

  function pass(mat, target) { quad.material = mat; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam); }

  return {
    tint: compMat.uniforms.tint.value,
    render(scene, camera, amount) {
      renderer.shadowMap.needsUpdate = true;
      if (amount < 0.01) { camera.layers.enable(0); camera.layers.enable(1); renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
      renderer.getDrawingBufferSize(size);
      const w = Math.max(2, Math.ceil(size.x / 2)), h = Math.max(2, Math.ceil(size.y / 2));
      if (rtA.width !== w || rtA.height !== h) { rtA.setSize(w, h); rtB.setSize(w, h); }
      camera.layers.set(0);
      renderer.setRenderTarget(rtA); renderer.clear(); renderer.render(scene, camera);
      const radius = 1.4 * amount;
      for (let i = 0; i < 2; i++) {
        blurMat.uniforms.tex.value = rtA.texture; blurMat.uniforms.dir.value.set(radius * (i + 1) / w, 0); pass(blurMat, rtB);
        blurMat.uniforms.tex.value = rtB.texture; blurMat.uniforms.dir.value.set(0, radius * (i + 1) / h); pass(blurMat, rtA);
      }
      compMat.uniforms.tex.value = rtA.texture; compMat.uniforms.amount.value = amount; pass(compMat, null);
      camera.layers.set(1);
      // 배경색(scene.background)이 있으면 두 번째 그리기에서 화면을 다시 지우므로 잠시 뺌
      const auto = renderer.autoClear, bg = scene.background; renderer.autoClear = false; scene.background = null; renderer.clearDepth(); renderer.render(scene, camera); scene.background = bg; renderer.autoClear = auto;
      camera.layers.enable(0);
    }
  };
}
