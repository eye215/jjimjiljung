// GLB/GLTF characters (Meshy or any rigged model): load once, clone skeleton and animations
// per character (SkeletonUtils), scale to 1.7 m, cap texture size, and dye light, low-saturation
// texels (white clothes, typical of Meshy outfits) with a random colour per character.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { CharacterTemplate } from './types';
import { makeInstanceBase, randomOutfit } from './shared';

const IDLE = /idle|stand|breath|wait|rest/i, WALK = /walk/i, RUN = /run|jog/i;

function downscale(texture: THREE.Texture, max: number): THREE.Texture {
  const image = texture.image as { width: number; height: number } | undefined;
  if (!max || !image || Math.max(image.width, image.height) <= max) return texture;
  const k = max / Math.max(image.width, image.height), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(image.width * k)); c.height = Math.max(1, Math.round(image.height * k));
  c.getContext('2d')!.drawImage(texture.image as CanvasImageSource, 0, 0, c.width, c.height);
  const out = new THREE.CanvasTexture(c);
  out.flipY = texture.flipY; out.colorSpace = texture.colorSpace; out.wrapS = texture.wrapS; out.wrapT = texture.wrapT;
  return out;
}

export async function loadGltfTemplate(source: string | ArrayBuffer, name: string, textureSize: number): Promise<CharacterTemplate> {
  const t0 = performance.now();
  const loader = new GLTFLoader();
  let bytes = 0;
  const gltf = typeof source === 'string'
    ? await new Promise<Awaited<ReturnType<GLTFLoader['loadAsync']>>>((resolve, reject) => loader.load(source, resolve, e => { bytes = e.loaded || bytes; }, reject))
    : (bytes = source.byteLength, await loader.parseAsync(source, ''));
  const scene = gltf.scene;
  // Normalise height to 1.7 m and put the feet on y = 0.
  const box = new THREE.Box3().setFromObject(scene), size = box.getSize(new THREE.Vector3());
  const scale = 1.7 / Math.max(.001, size.y);
  const holder = new THREE.Group(); holder.add(scene); scene.scale.multiplyScalar(scale); scene.position.y -= box.min.y * scale;
  // Clips: idle (or nothing: the bind pose), walk (or run).
  const clips = gltf.animations;
  const walk = clips.find(c => WALK.test(c.name)) || clips.find(c => RUN.test(c.name)) || null;
  const idle = clips.find(c => IDLE.test(c.name)) || null;
  // Keep clips walking in place: drop the root bone's horizontal drift.
  for (const clip of [walk, idle]) if (clip) for (const track of clip.tracks) {
    if (!/(hips|root|pelvis)[^.]*\.position$/i.test(track.name)) continue;
    const v = track.values; for (let i = 0; i < v.length; i += 3) { v[i] = v[0]; v[i + 2] = v[2]; }
  }
  // Stats and shared textures.
  let triangles = 0, vertices = 0, bones = 0, tex = '-';
  const maps = new Map<THREE.Texture, THREE.Texture>();
  scene.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry; vertices += g.attributes.position.count; triangles += (g.index ? g.index.count : g.attributes.position.count) / 3;
    if ((m as THREE.SkinnedMesh).isSkinnedMesh) bones = Math.max(bones, (m as THREE.SkinnedMesh).skeleton.bones.length);
    for (const mat of ([] as THREE.Material[]).concat(m.material)) {
      const std = mat as THREE.MeshStandardMaterial;
      for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'] as const) {
        const t = std[key]; if (!t) continue;
        if (!maps.has(t)) maps.set(t, downscale(t, textureSize));
        std[key] = maps.get(t)!;
      }
      if (std.map?.image) tex = `${(std.map.image as HTMLImageElement).width}x${(std.map.image as HTMLImageElement).height}`;
    }
  });

  return {
    info: { name, kind: 'gltf', source: typeof source === 'string' ? (source.startsWith('data:') ? `${name} (내장)` : source) : name, trianglesPerCharacter: Math.round(triangles), vertices, bones, clips: clips.map(c => c.name), textureSize: tex, fileBytes: bytes, loadMs: performance.now() - t0 },
    create(rnd) {
      const root = cloneSkinned(holder) as THREE.Group;
      const outfit = randomOutfit(rnd), meshes: THREE.Mesh[] = [], materials: THREE.Material[] = [];
      root.traverse(o => {
        const m = o as THREE.Mesh; if (!m.isMesh) return; meshes.push(m);
        // Per-character material: same textures, its own clothing tint.
        const dye = (base: THREE.Material) => {
          const mat = base.clone() as THREE.MeshStandardMaterial; materials.push(mat);
          const tint = { value: outfit.top.clone() };
          mat.onBeforeCompile = shader => {
            shader.uniforms.uTint = tint;
            shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uTint;').replace('#include <map_fragment>', `#include <map_fragment>
              { vec3 c = diffuseColor.rgb; float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
                float cloth = (1. - smoothstep(.08, .18, (hi - lo) / max(hi, .001))) * smoothstep(.35, .55, hi);
                diffuseColor.rgb = mix(c, uTint * clamp(hi * 1.1, .4, 1.1), cloth); }`);
          };
          mat.customProgramCacheKey = () => 'popup-dye';
          return mat;
        };
        m.material = Array.isArray(m.material) ? m.material.map(dye) : dye(m.material);
      });
      return makeInstanceBase(root, meshes, idle, walk, outfit.top, () => materials.forEach(m => m.dispose()));
    },
    dispose() {
      holder.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); ([] as THREE.Material[]).concat(m.material).forEach(x => x.dispose()); } });
      for (const t of new Set([...maps.keys(), ...maps.values()])) t.dispose();
    }
  };
}
