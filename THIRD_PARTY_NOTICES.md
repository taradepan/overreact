# Third-Party Notices

Overreact includes or depends on the following third-party work.

## Shipped in the extension

### MediaPipe Tasks Vision 1.3.0

- What: hand, face and pose detection and person segmentation (JavaScript and WebAssembly).
- From: `@mediapipe/tasks-vision` on npm, © Google LLC and the MediaPipe authors.
- Licence: Apache-2.0. The package's `LICENSE` and `NOTICE` files are copied unmodified into the
  built extension under `node_modules/@mediapipe/tasks-vision/`.
- Note: the library can send usage metrics to Google (see its `NOTICE`). The frame it runs in
  refuses every request that is not for the extension's own files, and the extension's content
  security policy (`connect-src 'self'`) blocks the same, so no metrics are sent. The build refuses
  to run if that policy is removed.

### MediaPipe models

- Files: `models/hand_landmarker.task`, `models/pose_landmarker_full.task`,
  `models/face_landmarker.task`, `models/selfie_segmenter.tflite`.
- From: Google, downloaded unmodified from `https://storage.googleapis.com/mediapipe-models/`
  (exact paths and SHA-256 sums are in `models/SHA256SUMS`).
- Licence: Apache-2.0, as stated on Google's model pages
  (`https://huggingface.co/litert-community`: MediaPipe-HandLandmarker-Full,
  MediaPipe-PoseLandmarker-Full, MediaPipe-FaceLandmarker, MediaPipe-ImageSegmenter-Selfie-Square).

## Development only (not shipped)

### Playwright Core 1.65.2

- What: drives a browser in the end-to-end tests.
- Licence: Apache-2.0, © Microsoft Corporation.

### Test fixture

- `test/fixtures/landmarks.json` holds hand, face and pose coordinates measured by MediaPipe on
  photos from Wikimedia Commons. Two samples (`poseAbsoluteCinema`, `handRollSafe`) were measured
  on meme template images listed by imgflip.com. The file contains numbers only; no image is included.

## Names and trademarks

Google Meet is a trademark of Google LLC. Use of this trademark is subject to Google Permissions.
Overreact is not affiliated with or endorsed by Google.
Some effects refer to well-known memes, films and shows by name. All artwork is drawn by code in
this project; no third-party images or audio are included.

The popup's display font (`extension/fonts/OverreactDisplay.woff2`) is Mona Sans by the Mona Sans
Project Authors (https://github.com/github/mona-sans), cut down to Latin letters and renamed as its
licence requires. SIL Open Font License 1.1: see `extension/fonts/OFL.txt`.
