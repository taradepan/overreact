// Absolute Cinema: the room becomes a dark studio backdrop, the subject is lit in hard black and white,
// and the caption lands on a black band below, over a pose with the hands raised.

import { clamp, lerp, smooth, easeOutBack, layer, faceOf, handsOf, grainTile, rand } from './toolkit.js';

const FINGERS = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [0, 17, 18, 19, 20], [5, 9, 13, 17]];
const ARMS = [[13, 15], [14, 16]];           // elbow and wrist on each side
const BAND = 0.2;                            // caption band height, as a share of the frame
const LAND = 520, DROP = 380;                // when the band starts to rise, and how long it takes
const MASK = 4;                              // the limb mask is drawn at a quarter size: cheaper, and soft when scaled up
let cutout = null, mask = null, fill = null;

// A canvas kept between frames: cleared rather than reallocated when the size has not changed.
// Its context keeps its settings between frames, so the blend mode is put back too.
function scratch(canvas, w, h) {
  if (!canvas || canvas.width !== w || canvas.height !== h) return layer(w, h, canvas);
  const g = canvas.getContext('2d');
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, w, h);
  return canvas;
}

// The person cut-out often misses raised hands, which are the whole point of this pose. So the subject is
// the segmentation mask plus capsules drawn along the tracked arms and fingers, filled from the camera.
function subject(f, w, h) {
  mask = scratch(mask, Math.ceil(w / MASK), Math.ceil(h / MASK));
  const m = mask.getContext('2d');
  const pose = f.signals.pose;
  const seen = (i) => pose && (pose[i].visibility ?? 1) > 0.5;
  const at = (i) => [pose[i].x * w / MASK, pose[i].y * h / MASK];
  const shoulders = seen(11) && seen(12) ? Math.hypot(at(11)[0] - at(12)[0], at(11)[1] - at(12)[1]) : h * 0.25 / MASK;
  const shoulderY = seen(11) && seen(12) ? (at(11)[1] + at(12)[1]) / 2 : null;
  // Only raised hands and forearms: hands at rest are inside the cut-out already, and filling them in
  // would pull bits of the room along.
  const hands = handsOf(f.signals, w / MASK, h / MASK).filter((hand) => shoulderY !== null && hand.points[0][1] < shoulderY);
  let limbs = false;

  m.strokeStyle = m.fillStyle = '#fff';
  m.lineCap = m.lineJoin = 'round';
  for (const [e, wr] of ARMS) {
    if (!seen(e) || !seen(wr)) continue;
    const elbow = at(e), wrist = at(wr);
    if (elbow[1] - wrist[1] < shoulders * 0.25) continue;
    limbs = true;
    m.lineWidth = shoulders * 0.2;
    m.beginPath();
    m.moveTo(...elbow);
    m.lineTo(...wrist);
    m.stroke();
    // No tracked hand at this wrist: guess a soft, hand-sized blob just past it, along the forearm.
    const near = hands.some((hand) => Math.hypot(hand.points[0][0] - wrist[0], hand.points[0][1] - wrist[1]) < shoulders * 0.5);
    if (!near) {
      const x = wrist[0] + (wrist[0] - elbow[0]) * 0.3, y = wrist[1] + (wrist[1] - elbow[1]) * 0.3, r = shoulders * 0.16;
      const blob = m.createRadialGradient(x, y, r * 0.4, x, y, r);
      blob.addColorStop(0, '#fff');
      blob.addColorStop(1, 'rgba(255,255,255,0)');
      m.fillStyle = blob;
      m.fillRect(x - r, y - r, r * 2, r * 2);
      m.fillStyle = '#fff';
    }
  }
  for (const hand of hands) {
    limbs = true;
    m.lineWidth = hand.size * 0.32;
    for (const chain of FINGERS) {
      m.beginPath();
      chain.forEach((i, n) => (n ? m.lineTo : m.moveTo).call(m, ...hand.points[i]));
      m.stroke();
    }
    m.beginPath();
    [0, 1, 5, 9, 13, 17].forEach((i, n) => (n ? m.lineTo : m.moveTo).call(m, ...hand.points[i]));
    m.fill();
  }

  // The person, with the soft edge pulled in a couple of pixels (intersected with itself, shifted),
  // so a bright room does not glow around the hair once the grade lifts the contrast.
  cutout = scratch(cutout, w, h);
  const o = cutout.getContext('2d');
  o.drawImage(f.person, 0, 0, w, h);
  o.globalCompositeOperation = 'destination-in';
  o.drawImage(f.person, 2, 2, w, h);
  o.drawImage(f.person, -2, -2, w, h);
  if (limbs) {
    fill = scratch(fill, w, h);
    const l = fill.getContext('2d');
    l.drawImage(mask, 0, 0, w, h);
    l.globalCompositeOperation = 'source-in';
    l.drawImage(f.source, 0, 0, w, h);
    o.globalCompositeOperation = 'destination-over';
    o.drawImage(fill, 0, 0);
  }
  o.globalCompositeOperation = 'source-over';
  return cutout;
}

export default function absoluteCinema(c, f) {
  const { w, h, t, duration } = f;
  const face = faceOf(f.signals, w, h);
  const fx = face ? face.eyes[0] : w / 2, fy = face ? face.eyes[1] : h * 0.35;
  const band = h * BAND;

  // Slow push-in on the face for the whole run. Lift the subject if the face sits low, but never so far
  // that the cut-off bottom of the body shows above the band.
  const zoom = lerp(1.02, 1.15, smooth(0, duration, t));
  const lift = clamp(fy - h * 0.36, 0, (zoom - 1) * (h - fy) + band * 0.8);
  // The band lands with a thud: a short, decaying jolt of the picture.
  const hit = t - (LAND + DROP * 0.55);
  const shake = hit > 0 && hit < 260 ? Math.sin(hit / 18) * h * 0.006 * (1 - hit / 260) : 0;
  const sx = fx, sy = fy - lift + shake;

  // Studio backdrop: flat dark grey, a soft pool of light behind the subject.
  c.fillStyle = '#141414';
  c.fillRect(0, 0, w, h);
  const pool = c.createRadialGradient(sx + w * 0.04, sy, 0, sx + w * 0.04, sy, h * 0.95);
  pool.addColorStop(0, '#5c5c5c');
  pool.addColorStop(0.45, '#3a3a3a');
  pool.addColorStop(1, 'rgba(20,20,20,0)');
  c.fillStyle = pool;
  c.fillRect(0, 0, w, h);

  const person = subject(f, w, h);

  // Hard cut in: the first frames are overexposed and snap down to the final grade.
  const flash = 1 - smooth(150, 450, t);
  c.save();
  c.translate(sx, sy);
  c.scale(zoom, zoom);
  c.translate(-fx, -fy);
  c.filter = `grayscale(1) contrast(${1.35 + flash}) brightness(${1.2 + flash * 0.8})`;
  c.drawImage(person, 0, 0, w, h);
  c.restore();
  c.filter = 'none';

  // Key light and vignette in one pass: bright around the face, falling off into the corners and the body.
  const vignette = c.createRadialGradient(sx, sy, h * 0.2, sx, sy + h * 0.1, Math.hypot(w, h) * 0.6);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.75)');
  c.fillStyle = vignette;
  c.fillRect(0, 0, w, h);

  // Film grain: a noise tile at a new offset each frame, the same in the call and in the mirrored preview.
  c.save();
  c.globalAlpha = 0.13;
  c.globalCompositeOperation = 'overlay';
  c.translate(-rand(f.t) * 128, -rand(f.t + 1) * 128);
  c.fillStyle = c.createPattern(grainTile(), 'repeat');
  c.fillRect(0, 0, w + 128, h + 128);
  c.restore();

  // The caption band rises from below with a little overshoot, then the letters settle into place.
  const rise = easeOutBack((t - LAND) / DROP);
  if (t > LAND) {
    const top = h - band * rise;
    c.fillStyle = '#000';
    c.fillRect(0, top, w, h - top + band);
    const settle = smooth(LAND + DROP * 0.5, LAND + DROP * 0.5 + 600, t);
    const size = band * 0.36;
    c.save();
    c.font = `700 ${size}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
    const spacing = size * lerp(0.42, 0.3, settle);
    c.letterSpacing = `${spacing}px`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = `rgba(255,255,255,${smooth(LAND + DROP * 0.4, LAND + DROP * 0.4 + 250, t)})`;
    c.fillText('ABSOLUTE CINEMA', w / 2 + spacing / 2, top + band * 0.52);
    c.restore();
  }
}
