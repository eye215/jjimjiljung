// 기본 저폴리곤 캐릭터: a skinned chibi built in code (no download), with its own skeleton and
// idle/walk clips, so the crowd works before any GLB is loaded. Every instance shares the
// geometry buffers and gets its own colour attribute (random outfit) and its own skeleton.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { CharacterInstance, CharacterTemplate, Quality } from './types';
import { makeInstanceBase, randomOutfit } from './shared';

type BoneName = 'hips' | 'spine' | 'head' | 'armL' | 'foreL' | 'armR' | 'foreR' | 'legL' | 'shinL' | 'legR' | 'shinR';
const BONES: [BoneName, BoneName | null, [number, number, number]][] = [
  ['hips', null, [0, .62, 0]], ['spine', 'hips', [0, .2, 0]], ['head', 'spine', [0, .32, 0]],
  ['armL', 'spine', [.25, .26, 0]], ['foreL', 'armL', [.16, -.16, 0]], ['armR', 'spine', [-.25, .26, 0]], ['foreR', 'armR', [-.16, -.16, 0]],
  ['legL', 'hips', [.1, -.04, 0]], ['shinL', 'legL', [0, -.28, 0]], ['legR', 'hips', [-.1, -.04, 0]], ['shinR', 'legR', [0, -.28, 0]]
];
// Part → [bone, colour slot]; colour slots are picked per character.
type Slot = 'skin' | 'top' | 'bottom' | 'hair' | 'shoes';

function buildGeometry(quality: Quality, boneIndex: Record<BoneName, number>, world: Record<BoneName, THREE.Vector3>) {
  const seg = quality === 'high' ? 18 : 7, ring = quality === 'high' ? 12 : 5;
  const parts: THREE.BufferGeometry[] = [];
  const slots: Slot[] = [];
  const add = (g: THREE.BufferGeometry, bone: BoneName, slot: Slot, at: [number, number, number], scale: [number, number, number] = [1, 1, 1]) => {
    g = g.index ? g.toNonIndexed() : g;
    g.scale(...scale); g.translate(...at);
    const n = g.attributes.position.count;
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(n * 4).fill(0).map((_, i) => (i % 4 === 0 ? boneIndex[bone] : 0)), 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Array(n * 4).fill(0).map((_, i) => (i % 4 === 0 ? 1 : 0)), 4));
    g.deleteAttribute('uv');
    parts.push(g); slots.push(slot);
  };
  const w = (b: BoneName) => world[b].toArray() as [number, number, number];
  const off = (b: BoneName, x: number, y: number, z: number): [number, number, number] => { const p = world[b]; return [p.x + x, p.y + y, p.z + z]; };
  // A big round head (2-head-tall chibi), hair cap, eyes are left to the texture-free style.
  add(new THREE.SphereGeometry(.3, seg, ring + 2), 'head', 'skin', off('head', 0, .17, 0), [1, .95, .95]);
  add(new THREE.SphereGeometry(.315, seg, ring + 2, 0, Math.PI * 2, 0, Math.PI * .55), 'head', 'hair', off('head', 0, .2, -.01));
  add(new THREE.SphereGeometry(.035, 6, 4), 'head', 'hair', off('head', .1, .17, .27)); add(new THREE.SphereGeometry(.035, 6, 4), 'head', 'hair', off('head', -.1, .17, .27));
  add(new THREE.CylinderGeometry(.2, .23, .34, seg, 1), 'spine', 'top', off('spine', 0, .05, 0), [1, 1, .85]);
  add(new THREE.CylinderGeometry(.23, .21, .16, seg, 1), 'hips', 'bottom', off('hips', 0, -.02, 0), [1, 1, .85]);
  for (const [arm, fore, side] of [['armL', 'foreL', 1], ['armR', 'foreR', -1]] as const) {
    add(new THREE.CapsuleGeometry(.065, .1, Math.max(2, ring / 2), seg / 2), arm, 'top', off(arm, side * .07, -.07, 0), [1, 1, 1]);
    add(new THREE.SphereGeometry(.075, seg / 2, ring), fore, 'skin', w(fore));
  }
  for (const [leg, shin] of [['legL', 'shinL'], ['legR', 'shinR']] as const) {
    add(new THREE.CapsuleGeometry(.08, .12, Math.max(2, ring / 2), seg / 2), leg, 'bottom', off(leg, 0, -.13, 0));
    add(new THREE.CapsuleGeometry(.07, .12, Math.max(2, ring / 2), seg / 2), shin, 'skin', off(shin, 0, -.1, 0));
    add(new THREE.SphereGeometry(.09, seg / 2, ring), shin, 'shoes', off(shin, 0, -.26, .03), [1, .6, 1.4]);
  }
  const counts = parts.map(p => p.attributes.position.count);
  const merged = mergeGeometries(parts, false)!;
  merged.computeVertexNormals(); merged.computeBoundingSphere();
  return { geometry: merged, slots, counts };
}

// Simple keyframed idle (breathing, arms swaying) and walk (legs, arms, bob).
function buildClips(bones: Record<BoneName, THREE.Bone>) {
  const q = (x: number, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z)).toArray();
  const track = (bone: BoneName, times: number[], values: number[][]) => new THREE.QuaternionKeyframeTrack(`${bones[bone].name}.quaternion`, times, values.flat());
  const idle = new THREE.AnimationClip('idle', 2, [
    track('spine', [0, 1, 2], [q(0), q(.04), q(0)]), track('head', [0, 1, 2], [q(0, .06), q(.03, -.06), q(0, .06)]),
    track('armL', [0, 1, 2], [q(0, 0, -.9), q(0, 0, -.8), q(0, 0, -.9)]), track('armR', [0, 1, 2], [q(0, 0, .9), q(0, 0, .8), q(0, 0, .9)])
  ]);
  const t = [0, .2, .4, .6, .8];
  const swing = (a: number) => [q(a), q(0), q(-a), q(0), q(a)];
  const walk = new THREE.AnimationClip('walk', .8, [
    track('legL', t, swing(.6)), track('legR', t, swing(-.6)),
    track('shinL', t, [q(0), q(.5), q(.1), q(.1), q(0)]), track('shinR', t, [q(.1), q(.1), q(0), q(.5), q(.1)]),
    track('armL', t, [q(-.5, 0, -1.1), q(0, 0, -1.1), q(.5, 0, -1.1), q(0, 0, -1.1), q(-.5, 0, -1.1)]),
    track('armR', t, [q(.5, 0, 1.1), q(0, 0, 1.1), q(-.5, 0, 1.1), q(0, 0, 1.1), q(.5, 0, 1.1)]),
    new THREE.VectorKeyframeTrack(`${bones.hips.name}.position`, t, [0, .62, 0, 0, .65, 0, 0, .62, 0, 0, .65, 0, 0, .62, 0])
  ]);
  return { idle, walk };
}

export function createProceduralTemplate(quality: Quality): CharacterTemplate {
  const t0 = performance.now();
  const bones = {} as Record<BoneName, THREE.Bone>, boneIndex = {} as Record<BoneName, number>, world = {} as Record<BoneName, THREE.Vector3>;
  BONES.forEach(([name, parent, at], i) => {
    const b = new THREE.Bone(); b.name = `bone_${name}`; b.position.set(...at); bones[name] = b; boneIndex[name] = i;
    if (parent) bones[parent].add(b);
  });
  bones.hips.updateMatrixWorld(true);
  for (const [name] of BONES) world[name] = bones[name].getWorldPosition(new THREE.Vector3());
  const { geometry, slots, counts } = buildGeometry(quality, boneIndex, world);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, metalness: 0 });
  const skeleton = new THREE.Skeleton(BONES.map(([n]) => bones[n]));
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.add(bones.hips); mesh.bind(skeleton);
  const template = new THREE.Group(); template.add(mesh);
  const clips = buildClips(bones);
  const triangles = geometry.attributes.position.count / 3;

  return {
    info: { name: `기본 저폴리곤 (${quality === 'high' ? '고품질' : '저품질'})`, kind: 'procedural', source: 'built-in', trianglesPerCharacter: triangles, vertices: geometry.attributes.position.count, bones: BONES.length, clips: ['idle', 'walk'], textureSize: '-', fileBytes: 0, loadMs: performance.now() - t0 },
    create(rnd): CharacterInstance {
      const root = cloneSkinned(template) as THREE.Group;
      const skinned = root.children[0] as THREE.SkinnedMesh;
      // Own colour attribute (random outfit), shared everything else.
      const outfit = randomOutfit(rnd);
      const colors = new Float32Array(geometry.attributes.position.count * 3);
      let v = 0;
      slots.forEach((slot, i) => { const c = outfit[slot]; for (let k = 0; k < counts[i]; k++, v++) c.toArray(colors, v * 3); });
      const g = new THREE.BufferGeometry();
      for (const [name, attr] of Object.entries(geometry.attributes)) g.setAttribute(name, attr);
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3)); g.boundingSphere = geometry.boundingSphere;
      skinned.geometry = g;
      return makeInstanceBase(root, [skinned], clips.idle, clips.walk, outfit.top, () => g.dispose());
    },
    dispose() { geometry.dispose(); material.dispose(); }
  };
}
