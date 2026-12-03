import * as THREE from 'three';
import type { CharacterInstance } from './types';

const SKINS = ['#f7d7c4', '#efc3a4', '#e0a982', '#c98d6a', '#9c6644'];
const HAIRS = ['#2b1d16', '#5a3a2a', '#8a5a3c', '#c9a27a', '#e8d6b0', '#3d3d4a'];
const pick = <T,>(list: T[], rnd: () => number) => list[Math.floor(rnd() * list.length)];
const pastel = (rnd: () => number, s: number, l: number) => new THREE.Color().setHSL(rnd(), s, l);

/** A random outfit per character: skin and hair from a palette, clothes from random hues. */
export function randomOutfit(rnd: () => number) {
  return {
    skin: new THREE.Color(pick(SKINS, rnd)), hair: new THREE.Color(pick(HAIRS, rnd)),
    top: pastel(rnd, .55, .68), bottom: pastel(rnd, .35, .6), shoes: pastel(rnd, .2, .9)
  };
}

/** Seeded generator so the same test run places the same crowd every time. */
export function seeded(seed: number) {
  let a = seed | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Idle/walk cross-fade, shadow and culling switches shared by every model kind. */
export function makeInstanceBase(root: THREE.Object3D, meshes: THREE.Mesh[], idle: THREE.AnimationClip | null, walk: THREE.AnimationClip | null, proxyColor: THREE.Color, disposeExtra: () => void): CharacterInstance {
  const mixer = new THREE.AnimationMixer(root);
  const idleAction = idle ? mixer.clipAction(idle) : null, walkAction = walk ? mixer.clipAction(walk) : null;
  idleAction?.play(); walkAction?.play();
  walkAction?.setEffectiveWeight(0); idleAction?.setEffectiveWeight(1);
  // Start each one at a different moment so a crowd does not move in lockstep.
  if (idleAction) idleAction.time = Math.random() * idle!.duration;
  if (walkAction) walkAction.time = Math.random() * walk!.duration;
  let moving = false;
  return {
    root, mixer, meshes, proxyColor,
    setMoving(next) {
      if (next === moving) return; moving = next;
      if (walkAction && idleAction) { (next ? idleAction : walkAction).fadeOut(.25); (next ? walkAction : idleAction).reset().setEffectiveWeight(1).fadeIn(.25).play(); }
    },
    setShadow(on) { for (const m of meshes) m.castShadow = on; },
    setCulling(on) { for (const m of meshes) m.frustumCulled = on; },
    dispose() { mixer.stopAllAction(); mixer.uncacheRoot(root); root.removeFromParent(); disposeExtra(); }
  };
}
