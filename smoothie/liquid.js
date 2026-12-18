// Smoothie liquid shader. The mesh is the full inner volume of a vessel; every
// vertex above the world-space surface height is pressed down onto it, so the
// surface stays level when the jar tilts and the visible volume is exact for
// an upright vessel. The fragment shader draws fruit flecks that fade as the
// mix gets smooth, a creamy swirl, froth on top and soft clay-like shading.
import * as THREE from '../vendor/three.module.min.js';

const vertexShader = /* glsl */`
uniform float uSurfaceY, uVortex, uRadius, uStream, uTime;
uniform vec3 uAxis;
varying vec3 vWorld, vNormal, vLocal;
varying float vTop;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vNormal = normalize(mat3(modelMatrix) * normal);
  vLocal = position;
  float top = 0.0;
  if (uStream < 0.5 && w.y > uSurfaceY) {
    float r = clamp(length(w.xz - uAxis.xz) / uRadius, 0.0, 1.0);
    float wave = sin(atan(w.z - uAxis.z, w.x - uAxis.x) * 3.0 + uTime * 9.0) * 0.012 * uVortex;
    w.y = uSurfaceY - uVortex * 0.22 * (1.0 - r * r) + wave;
    top = 1.0;
  }
  if (uStream > 0.5) {
    // Wobble the stream a little so it reads as liquid, thinner at the top.
    float k = clamp(-position.y, 0.0, 1.0);
    w.xz += vec2(sin(uTime * 23.0 + k * 9.0), cos(uTime * 19.0 + k * 7.0)) * 0.012 * k;
  }
  vTop = top;
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const fragmentShader = /* glsl */`
uniform vec3 uColor, uF1, uF2, uF3, uAxis;
uniform float uSmooth, uFoam, uTime, uSpin, uOpacity, uStream;
varying vec3 vWorld, vNormal, vLocal;
varying float vTop;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void main() {
  vec3 n = vTop > 0.5 ? vec3(0.0, 1.0, 0.0) : normalize(vNormal);
  vec3 p = vWorld - uAxis;
  float c = cos(uSpin), s = sin(uSpin);
  p.xz = mat2(c, -s, s, c) * p.xz;
  if (uStream > 0.5) p = vLocal * vec3(1.0, 0.25, 1.0) + vec3(0.0, uTime * 2.5, 0.0);
  float n1 = noise(p * 7.0 + vec3(0.0, uTime * 0.15, 0.0));
  float n2 = noise(p * 15.0 + 7.3);
  vec3 col = uColor;
  float fleck = smoothstep(0.6, 0.68, n1) * (1.0 - uSmooth);
  vec3 fc = mix(uF1, uF2, step(0.55, n2)); fc = mix(fc, uF3, step(0.82, n2));
  col = mix(col, fc * 0.92, fleck);
  // Tiny seeds / skins while still chunky.
  col = mix(col, col * 0.78, smoothstep(0.93, 0.97, n2) * (1.0 - uSmooth) * 0.8);
  // Creamy marbling once it is smooth.
  float swirl = sin(atan(p.z, p.x) * 3.0 + p.y * 10.0 + n1 * 5.0);
  col *= 1.0 + 0.04 * swirl * uSmooth;
  // Froth: lighter micro-bubbles on the surface.
  float froth = vTop * uFoam * (0.35 + 0.65 * smoothstep(0.35, 0.75, n2));
  col = mix(col, vec3(1.0, 0.985, 0.97), froth * 0.45);
  vec3 L = normalize(vec3(-0.35, 1.0, 0.55));
  vec3 V = normalize(cameraPosition - vWorld);
  float diff = max(dot(n, L), 0.0);
  float rim = pow(1.0 - abs(dot(n, V)), 2.2);
  vec3 H = normalize(L + V);
  vec3 lit = col * (0.66 + 0.3 * diff) + vec3(rim * 0.06);
  lit += vec3(pow(max(dot(n, H), 0.0), 36.0) * (0.1 + 0.1 * vTop));
  gl_FragColor = vec4(lit, uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createLiquidMaterial({ stream = false } = {}) {
  const color = () => new THREE.Color('#FFF1E4');
  return new THREE.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: true,
    uniforms: {
      uColor: { value: color() }, uF1: { value: color() }, uF2: { value: color() }, uF3: { value: color() },
      uSmooth: { value: 1 }, uFoam: { value: 0 }, uTime: { value: 0 }, uSpin: { value: 0 }, uOpacity: { value: 1 },
      uSurfaceY: { value: 0 }, uVortex: { value: 0 }, uRadius: { value: 0.6 }, uAxis: { value: new THREE.Vector3() }, uStream: { value: stream ? 1 : 0 }
    }
  });
}

// Clear glass without darkening what is behind it: almost invisible face-on,
// a soft tinted fresnel edge and one gentle highlight.
export function createGlassMaterial(tint = '#F6EEFF', strength = 1) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTint: { value: new THREE.Color(tint) }, uStrength: { value: strength } },
    vertexShader: /* glsl */`
      varying vec3 vN, vW;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTint; uniform float uStrength;
      varying vec3 vN, vW;
      void main() {
        vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
        if (!gl_FrontFacing) n = -n;
        float f = pow(1.0 - abs(dot(n, v)), 2.4);
        vec3 L = normalize(vec3(-0.45, 0.9, 0.6));
        float spec = pow(max(dot(n, normalize(L + v)), 0.0), 60.0);
        float a = (0.035 + 0.42 * f) * uStrength + spec * 0.55;
        vec3 col = mix(uTint, vec3(1.0), 0.35 + 0.65 * spec);
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.85));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}
