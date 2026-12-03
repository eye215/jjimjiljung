import type * as THREE from 'three';

export type AnimRate = 'every' | '30' | '15' | 'distance';
export type Quality = 'high' | 'low';

/** Every switch the comparison panel can flip. Stored with each test result. */
export interface Settings {
  count: number;
  gather: boolean;          // 밀집 모드: everyone heads for one spot
  lod: boolean;             // far characters become one instanced low-poly proxy
  lodDistance: number;      // metres from the camera
  shadows: boolean;
  cull: boolean;            // skip drawing and animating what the camera cannot see
  animRate: AnimRate;
  quality: Quality;         // procedural model detail
  textureSize: number;      // GLB texture cap in pixels (0 = original)
  renderScale: number;      // multiplier on the device pixel ratio
  maxPixelRatio: number;    // cap on the final pixel ratio
}

export interface ModelInfo {
  name: string;
  kind: 'procedural' | 'gltf';
  source: string;           // file name or URL
  trianglesPerCharacter: number;
  vertices: number;
  bones: number;
  clips: string[];
  textureSize: string;      // e.g. "1024x1024" or "-"
  fileBytes: number;
  loadMs: number;
}

/** One character on screen; the crowd only talks to this. */
export interface CharacterInstance {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  meshes: THREE.Mesh[];
  /** The colour the far LOD proxy uses for this character. */
  proxyColor: THREE.Color;
  setMoving(moving: boolean): void;
  setShadow(on: boolean): void;
  setCulling(on: boolean): void;
  dispose(): void;
}

export interface CharacterTemplate {
  info: ModelInfo;
  create(rnd: () => number): CharacterInstance;
  dispose(): void;
}
