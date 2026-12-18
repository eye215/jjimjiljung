// Camera + MediaPipe recognition, on its own loop (separate from rendering).
// Everything runs in this browser tab: the video never leaves the device, and the library's
// built-in usage logging is blocked (see guardNetwork) so nothing is sent anywhere.
const BASE = new URL('../vendor/mediapipe/', import.meta.url).href;

// MediaPipe Tasks posts anonymous usage stats to a Google endpoint every minute. The booth
// promises "no server", so any request leaving this site from now on is refused.
let guarded = false;
export function guardNetwork() {
  if (guarded) return; guarded = true;
  const native = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    if (url.origin !== location.origin && url.protocol !== 'blob:' && url.protocol !== 'data:') return Promise.reject(new TypeError('Blocked by photo booth privacy guard: ' + url.origin));
    return native(input, init);
  };
  if (navigator.sendBeacon) navigator.sendBeacon = () => false;
}

export async function openCamera(video, facing = 'user') {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no-camera-api'), { code: 'unsupported' });
  // Video only: the booth never asks for the microphone.
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 }, frameRate: { ideal: 30, max: 30 } } });
  video.srcObject = stream; video.muted = true; video.playsInline = true;
  await video.play();
  if (!video.videoWidth) await new Promise(r => video.addEventListener('loadedmetadata', r, { once: true }));
  return stream;
}
export function closeCamera(video, stream) {
  stream?.getTracks().forEach(t => t.stop());
  if (video) { video.pause(); video.srcObject = null; }
}

// Loads the three tasks. `want` selects which ones (face, pose, hands).
export async function createTracker(want = { face: true, pose: true, hands: true }, onProgress = () => {}) {
  guardNetwork();
  const vision = await import('../vendor/mediapipe/vision_bundle.mjs');
  const { FilesetResolver, FaceLandmarker, PoseLandmarker, GestureRecognizer } = vision;
  onProgress('엔진 준비 중');
  const fileset = await FilesetResolver.forVisionTasks(BASE + 'wasm');
  const make = async (Task, file, options) => {
    for (const delegate of ['GPU', 'CPU']) {
      try { return { task: await Task.createFromOptions(fileset, { baseOptions: { modelAssetPath: BASE + 'models/' + file, delegate }, runningMode: 'VIDEO', ...options }), delegate }; }
      catch (error) { if (delegate === 'CPU') throw error; console.warn(`${file}: GPU delegate failed, using CPU`, error); }
    }
  };
  const tasks = {};
  if (want.face) { onProgress('얼굴 인식 모델'); tasks.face = await make(FaceLandmarker, 'face_landmarker.task', { numFaces: 1, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true }); }
  if (want.pose) { onProgress('몸 인식 모델'); tasks.pose = await make(PoseLandmarker, 'pose_landmarker_lite.task', { numPoses: 1 }); }
  if (want.hands) { onProgress('손 인식 모델'); tasks.hands = await make(GestureRecognizer, 'gesture_recognizer.task', { numHands: 2 }); }

  const stats = { hz: 0, inferMs: 0, latencyMs: 0, delegate: Object.fromEntries(Object.entries(tasks).map(([k, v]) => [k, v.delegate])), ticks: 0 };
  let timer = 0, running = false, lastTs = -1, tick = 0, interval = 50, lastTick = 0;
  const latest = { face: null, pose: null, hands: null, at: 0 };

  function step(video, onResult) {
    if (!running) return;
    const start = performance.now();
    if (video.readyState >= 2 && video.videoWidth) {
      let ts = Math.round(start); if (ts <= lastTs) ts = lastTs + 1; lastTs = ts;
      try {
        if (tasks.face) latest.face = readFace(tasks.face.task.detectForVideo(video, ts));
        if (tasks.pose) latest.pose = readPose(tasks.pose.task.detectForVideo(video, ts));
        // Hands are the most expensive; every other tick is plenty for held gestures.
        if (tasks.hands && tick % 2 === 0) latest.hands = readHands(tasks.hands.task.recognizeForVideo(video, ts));
      } catch (error) { console.warn('recognition failed', error); }
      latest.at = performance.now(); tick++;
      const ms = latest.at - start;
      stats.inferMs = stats.inferMs ? stats.inferMs * .9 + ms * .1 : ms;
      stats.latencyMs = stats.inferMs + interval / 2; // capture → result, on average
      const gap = start - lastTick; lastTick = start; if (gap > 0 && gap < 2000) stats.hz = stats.hz ? stats.hz * .9 + 1000 / gap * .1 : 1000 / gap;
      stats.ticks++;
      onResult(latest);
    }
    // Adaptive rate: leave the main thread ~40% idle for rendering; 15–30 Hz on most phones.
    interval = Math.min(200, Math.max(33, stats.inferMs * 1.6));
    timer = setTimeout(() => step(video, onResult), Math.max(4, interval - (performance.now() - start)));
  }
  return {
    stats, latest,
    start(video, onResult) { if (running) return; running = true; step(video, onResult); },
    stop() { running = false; clearTimeout(timer); latest.face = latest.pose = latest.hands = null; },
    close() { this.stop(); for (const t of Object.values(tasks)) try { t.task.close(); } catch { /* already closed */ } }
  };
}

// ---- Result readers: plain numbers only, nothing kept beyond the latest frame. ----
function readFace(result) {
  const m = result.facialTransformationMatrixes?.[0]?.data, shapes = result.faceBlendshapes?.[0]?.categories;
  if (!m || !shapes) return null;
  const s = Object.fromEntries(shapes.map(c => [c.categoryName, c.score]));
  // Column-major rotation part: yaw (turn), pitch (nod), roll (tilt) in the camera's frame.
  const r00 = m[0], r10 = m[1], r20 = m[2], r21 = m[6], r22 = m[10];
  return {
    yaw: Math.atan2(-r20, Math.hypot(r21, r22)), pitch: Math.atan2(r21, r22), roll: Math.atan2(r10, r00),
    blinkL: s.eyeBlinkLeft ?? 0, blinkR: s.eyeBlinkRight ?? 0,
    smile: ((s.mouthSmileLeft ?? 0) + (s.mouthSmileRight ?? 0)) / 2,
    jaw: s.jawOpen ?? 0, pucker: s.mouthPucker ?? 0, funnel: s.mouthFunnel ?? 0,
    browUp: s.browInnerUp ?? 0, cheek: ((s.cheekSquintLeft ?? 0) + (s.cheekSquintRight ?? 0)) / 2,
    // Face box in normalised image coords (for cheek-heart detection).
    box: faceBox(result.faceLandmarks?.[0])
  };
}
function faceBox(points) {
  if (!points) return null; let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
  for (const p of points) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  return { x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
}
function readPose(result) {
  const world = result.worldLandmarks?.[0], image = result.landmarks?.[0];
  if (!world || !image) return null;
  return { world: world.map(p => ({ x: p.x, y: p.y, z: p.z, v: p.visibility ?? 1 })), image: image.map(p => ({ x: p.x, y: p.y, v: p.visibility ?? 1 })) };
}
function readHands(result) {
  const out = [];
  (result.landmarks || []).forEach((points, i) => {
    const g = result.gestures?.[i]?.[0];
    out.push({ gesture: g && g.score > .55 ? g.categoryName : 'None', score: g?.score ?? 0, side: result.handedness?.[i]?.[0]?.categoryName, points: points.map(p => ({ x: p.x, y: p.y, z: p.z })) });
  });
  return out;
}
