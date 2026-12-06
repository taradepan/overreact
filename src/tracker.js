// Wraps MediaPipe Tasks Vision: hand landmarks, body pose, a person mask and face expressions, all on-device.
// Runtime and models are loaded from this project, never from a CDN.

import { FilesetResolver, HandLandmarker, PoseLandmarker, ImageSegmenter, FaceLandmarker } from '../node_modules/@mediapipe/tasks-vision/vision_bundle.mjs';

const ROOT = new URL('..', import.meta.url);

export async function createTracker({ delegate = 'GPU' } = {}) {
  const vision = await FilesetResolver.forVisionTasks(new URL('node_modules/@mediapipe/tasks-vision/wasm', ROOT).href);
  const options = (model, extra) => ({
    baseOptions: { modelAssetPath: new URL(`models/${model}`, ROOT).href, delegate },
    runningMode: 'VIDEO',
    ...extra,
  });
  const [hands, pose, segmenter] = await Promise.all([
    HandLandmarker.createFromOptions(vision, options('hand_landmarker.task', { numHands: 2 })),
    PoseLandmarker.createFromOptions(vision, options('pose_landmarker_full.task', { numPoses: 1 })),
    ImageSegmenter.createFromOptions(vision, options('selfie_segmenter.tflite', { outputConfidenceMasks: true, outputCategoryMask: false })),
  ]);

  // The face model costs time on every frame, so it is loaded and run only while a meme that reads
  // expressions is switched on.
  let face = null, faceLoading = null, faceWanted = false;
  const expressions = (source, now) => {
    const scores = face.detectForVideo(source, now).faceBlendshapes[0]?.categories;
    return scores ? { blend: Object.fromEntries(scores.map((c) => [c.categoryName, c.score])) } : null;
  };

  return {
    useFace(wanted) {
      faceWanted = wanted;
      if (wanted) {
        faceLoading ??= FaceLandmarker.createFromOptions(vision, options('face_landmarker.task', { numFaces: 1, outputFaceBlendshapes: true }))
          .then((model) => { face = model; }, (error) => console.error('face model failed to load', error));
      }
    },
    // -> { aspect, hands: [[{x,y,z} x21]], pose: [{x,y,z,visibility} x33] | null, face: { blend } | null }
    detect(source, width, height, now) {
      return {
        aspect: width / height,
        hands: hands.detectForVideo(source, now).landmarks,
        pose: pose.detectForVideo(source, now).landmarks[0] ?? null,
        face: faceWanted && face ? expressions(source, now) : null,
      };
    },
    // Calls use(data, width, height) with person confidence per pixel (1 = person).
    // The data is only valid during the call.
    segment(source, now, use) {
      const result = segmenter.segmentForVideo(source, now);
      const mask = result.confidenceMasks[0];
      use(mask.getAsFloat32Array(), mask.width, mask.height);
      result.close();
    },
  };
}
