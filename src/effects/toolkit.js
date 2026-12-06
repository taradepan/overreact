// Shared drawing helpers for effects. Built-in effects are drawn by code; `clip` plays media a pack supplies.

export const IMPACT_FONT = 'Impact, "Arial Black", "Helvetica Neue", sans-serif';
export const TAU = Math.PI * 2;
export const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const lerp = (a, b, t) => a + (b - a) * t;
// 0 below a, 1 above b, smooth in between.
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// Stable pseudo-random number in [0, 1) for a given integer, so particles keep their place between frames.
export const rand = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
// Overshoots 1 a little, then settles: for things that slam or pop into place.
export const easeOutBack = (t) => { const x = clamp(t) - 1; return 1 + 2.70158 * x * x * x + 1.70158 * x * x; };

// A scratch canvas, sized to the frame. Setting the size also clears it.
export function layer(w, h, reuse) {
  const canvas = reuse ?? document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

// Centred white caption with a soft shadow.
export function caption(c, text, x, y, size, weight, spacing, alpha, family = '"Helvetica Neue", Arial, sans-serif') {
  c.save();
  c.font = `${weight} ${size}px ${family}`;
  c.letterSpacing = `${spacing}px`;
  c.textAlign = 'center';
  c.fillStyle = `rgba(255,255,255,${alpha})`;
  c.shadowColor = `rgba(0,0,0,${0.8 * alpha})`;
  c.shadowBlur = size * 0.25;
  c.fillText(text, x + spacing / 2, y);
  c.restore();
}

// Classic meme lettering: white capitals with a black outline, centred on x, baseline at y.
export function memeText(c, text, x, y, size, alpha = 1) {
  c.save();
  c.globalAlpha *= alpha;
  c.font = `900 ${size}px ${IMPACT_FONT}`;
  c.textAlign = 'center';
  c.lineJoin = 'round';
  c.lineWidth = size * 0.14;
  c.strokeStyle = '#000';
  c.fillStyle = '#fff';
  c.strokeText(text, x, y);
  c.fillText(text, x, y);
  c.restore();
}

// Draws an image or video so it fills w x h, cropping the overflow.
export function cover(c, image, w, h) {
  const iw = image.videoWidth || image.naturalWidth || image.width, ih = image.videoHeight || image.naturalHeight || image.height;
  if (!iw || !ih) return;
  const scale = Math.max(w / iw, h / ih);
  c.drawImage(image, (w - iw * scale) / 2, (h - ih * scale) / 2, iw * scale, ih * scale);
}

// The person layer filled with one flat colour: the base for outlines, glows and shadows.
export function silhouette(person, colour, reuse) {
  const out = layer(person.width, person.height, reuse);
  const o = out.getContext('2d');
  o.drawImage(person, 0, 0);
  o.globalCompositeOperation = 'source-in';
  o.fillStyle = colour;
  o.fillRect(0, 0, out.width, out.height);
  return out;
}

let grain = null;
// A 128 px tile of film grain; draw it as a repeating pattern at a new offset each frame.
export function grainTile() {
  if (grain) return grain;
  grain = layer(128, 128);
  const g = grain.getContext('2d'), image = g.createImageData(128, 128);
  for (let i = 0; i < image.data.length; i += 4) {
    image.data[i] = image.data[i + 1] = image.data[i + 2] = Math.random() * 255;
    image.data[i + 3] = 255;
  }
  g.putImageData(image, 0, 0);
  return grain;
}

const VISIBLE = 0.5;
// Where the face is, in pixels, from the body tracker. null when the face is not tracked.
// left/right are the subject's own left and right. angle is the head's roll: 0 when the eyes are level.
export function faceOf(signals, w, h) {
  const pose = signals.pose;
  if (!pose || [0, 2, 5, 7, 8].some((i) => (pose[i].visibility ?? 1) < VISIBLE)) return null;
  const at = (i) => [pose[i].x * w, pose[i].y * h];
  const leftEye = at(2), rightEye = at(5), leftEar = at(7), rightEar = at(8);
  // In an unmirrored frame the subject's left eye is on the viewer's right, so this runs left to right on screen.
  const across = [leftEye[0] - rightEye[0], leftEye[1] - rightEye[1]];
  return {
    nose: at(0), leftEye, rightEye, leftEar, rightEar,
    eyes: [(leftEye[0] + rightEye[0]) / 2, (leftEye[1] + rightEye[1]) / 2],
    mouth: [(pose[9].x + pose[10].x) / 2 * w, (pose[9].y + pose[10].y) / 2 * h],
    eyeGap: Math.hypot(across[0], across[1]),
    width: Math.hypot(leftEar[0] - rightEar[0], leftEar[1] - rightEar[1]),
    angle: Math.atan2(across[1], across[0]),
  };
}

// Tracked hands in pixels: 21 points each (0 wrist, 4 thumb tip, 8 index tip, 12 middle tip, 16 ring tip,
// 20 pinky tip; 5, 9, 13, 17 are the knuckles), plus the palm centre and palm length.
export function handsOf(signals, w, h) {
  return signals.hands.map((hand) => {
    const points = hand.map((l) => [l.x * w, l.y * h]);
    const palm = [(points[0][0] + points[9][0]) / 2, (points[0][1] + points[9][1]) / 2];
    return { points, palm, size: Math.hypot(points[9][0] - points[0][0], points[9][1] - points[0][1]) };
  });
}

// Distance between two [x, y] points.
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Fits a line of meme text to the frame width: shrinks it, and if that would make it too small,
// breaks it at the space nearest the middle into two lines. Returns { lines, size }.
export function fit(c, text, w, base) {
  c.font = `900 ${base}px ${IMPACT_FONT}`;
  const room = w * 0.92;
  const scaled = (lines) => Math.min(base, ...lines.map((l) => base * room / c.measureText(l).width));
  const one = scaled([text]);
  if (one >= base * 0.8 || !text.includes(' ')) return { lines: [text], size: one };
  let cut = -1;
  for (let i = 0; i < text.length; i++) if (text[i] === ' ' && Math.abs(i - text.length / 2) < Math.abs(cut - text.length / 2)) cut = i;
  const lines = [text.slice(0, cut), text.slice(cut + 1)];
  return { lines, size: Math.min(base * 0.85, scaled(lines)) };
}

// Share of the frame the person cut-out covers, read from a tiny copy twice a second (a full-frame
// read would be far too slow). A hand close to the camera is often not part of the cut-out.
export function personCoverage(f) {
  const st = f.state;
  if (st.coverage !== undefined && f.t - st.coveredAt < 500) return st.coverage;
  st.probe ??= layer(32, 18);
  const p = st.probe.getContext('2d', { willReadFrequently: true });
  p.clearRect(0, 0, 32, 18);
  p.drawImage(f.person, 0, 0, 32, 18);
  const data = p.getImageData(0, 0, 32, 18).data;
  let sum = 0;
  for (let i = 3; i < data.length; i += 4) sum += data[i];
  st.coverage = sum / (255 * 32 * 18);
  st.coveredAt = f.t;
  return st.coverage;
}
