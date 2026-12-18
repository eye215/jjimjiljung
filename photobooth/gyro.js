// "Stays in place" AR for the rear camera: the phone's orientation sensor turns the 3D camera
// by the same amount the real camera turned, so the character keeps its spot in the room
// while the phone pans and tilts (3 degrees of freedom: rotation only, no walking around it).
import * as THREE from '../vendor/three.module.min.js';

const deg = THREE.MathUtils.degToRad;
export function createGyro() {
  let listening = false, last = null, ref = null;
  const euler = new THREE.Euler(), z = new THREE.Vector3(0, 0, 1), tmp = new THREE.Quaternion(), out = new THREE.Quaternion();
  // The device frame looks down its -z; this turns "flat on the table" into "looking ahead".
  const toCamera = new THREE.Quaternion(-Math.sqrt(.5), 0, 0, Math.sqrt(.5));
  const onEvent = e => { if (e.alpha !== null || e.beta !== null) last = { a: e.alpha || 0, b: e.beta || 0, g: e.gamma || 0 }; };
  function deviceQuaternion(target) {
    const screenAngle = deg(screen.orientation?.angle ?? window.orientation ?? 0);
    euler.set(deg(last.b), deg(last.a), -deg(last.g), 'YXZ');
    return target.setFromEuler(euler).multiply(toCamera).multiply(tmp.setFromAxisAngle(z, -screenAngle));
  }
  return {
    // iOS asks for motion access; call this straight from a tap (before any await).
    request() {
      const D = window.DeviceOrientationEvent;
      if (!D) return Promise.resolve(false);
      const ask = typeof D.requestPermission === 'function' ? D.requestPermission().then(r => r === 'granted', () => false) : Promise.resolve(true);
      return ask.then(ok => { if (ok && !listening) { addEventListener('deviceorientation', onEvent); listening = true; } ref = null; return ok; });
    },
    stop() { removeEventListener('deviceorientation', onEvent); listening = false; last = ref = null; },
    recenter() { ref = null; },
    get active() { return listening && !!last; },
    // Rotation since the reference pose, in the camera's own frame (null without data).
    delta() {
      if (!listening || !last) return null;
      const q = deviceQuaternion(new THREE.Quaternion());
      if (!ref) ref = q.clone();
      return out.copy(ref).invert().multiply(q);
    }
  };
}
