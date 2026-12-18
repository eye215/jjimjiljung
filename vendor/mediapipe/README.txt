MediaPipe Tasks Vision 1.4.0 (npm @mediapipe/tasks-vision), Apache License 2.0 (LICENSE, NOTICE).
Used only by the AI photo booth PoC (photobooth/). Copied unchanged:
  vision_bundle.mjs                      <- package/vision_bundle.mjs
  wasm/vision_wasm_internal.{js,wasm}    <- package/wasm/
Models (Apache 2.0, from storage.googleapis.com/mediapipe-models, downloaded 2026-12-18):
  models/face_landmarker.task            face_landmarker/float16/1
  models/pose_landmarker_lite.task       pose_landmarker_lite/float16/1
  models/gesture_recognizer.task         gesture_recognizer/float16/1
Privacy note: the bundle posts anonymous usage statistics to odml.pa.googleapis.com every
60 s. photobooth/tracker.js (guardNetwork) refuses every cross-origin request on the booth
page, so nothing is sent. Camera frames are never uploaded by the library.
