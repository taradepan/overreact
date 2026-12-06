// Mewing: the "🤫🧏 can't talk, mewing" sigma edit. Letterbox bars, a dark desaturated room, a slow push-in,
// a shush emoji at the lips, a bright line tracing the jaw, then "+1000 AURA" and a cold glow around the subject.

import { clamp, lerp, smooth, rand, easeOutBack, layer, faceOf, handsOf, grainTile } from './toolkit.js';

const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
const BARS = 0.1;                          // letterbox bar height, as a share of the frame
const SHUSH = 300, TRACE = 1400, TRACE_MS = 800, MEWING = TRACE + TRACE_MS, AURA = 2600;
const STREAK = 247, COUNT_MS = 1400;
const JAW_POINTS = 48;
const GLOW = 8;                            // the aura is blurred at an eighth of the frame size, then scaled up

// Emoji rasterised once each, since emoji text is slow to draw every frame.
const sprites = {};
function emoji(char) {
  if (sprites[char]) return sprites[char];
  const sprite = layer(160, 160);
  const g = sprite.getContext('2d');
  g.font = `128px ${EMOJI_FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(char, 80, 88);
  sprites[char] = sprite;
  return sprite;
}

// Face points and the shushing fingertip, eased so tracking jitter does not shake the props.
// Holds the last place when tracking drops out; upper centre if the face was never found.
function anchor(f) {
  const { w, h, t, state } = f;
  const face = faceOf(f.signals, w, h);
  const prev = state.anchor;
  let target;
  if (face) {
    // Down the face: along nose to mouth, which follows a nodding head; the roll angle when that is too short.
    let dx = face.mouth[0] - face.nose[0], dy = face.mouth[1] - face.nose[1];
    const len = Math.hypot(dx, dy);
    if (len < face.width * 0.05) { dx = -Math.sin(face.angle); dy = Math.cos(face.angle); } else { dx /= len; dy /= len; }
    target = {
      x: face.eyes[0], y: face.eyes[1], mx: face.mouth[0], my: face.mouth[1],
      // The jaw starts just below each ear rather than at the ear itself.
      rx: face.rightEar[0] + dx * face.width * 0.12, ry: face.rightEar[1] + dy * face.width * 0.12,
      lx: face.leftEar[0] + dx * face.width * 0.12, ly: face.leftEar[1] + dy * face.width * 0.12,
      cx: face.mouth[0] + dx * face.width * 0.45, cy: face.mouth[1] + dy * face.width * 0.45,
      size: Math.max(face.width, h * 0.1),
    };
    state.face = true;
  } else {
    target = prev ?? { x: w / 2, y: h * 0.36, mx: w / 2, my: h * 0.36 + h * 0.08, size: h * 0.18 };
  }

  // The index fingertip nearest the mouth, if any hand is up near it.
  let tip = null, best = Infinity;
  for (const hand of handsOf(f.signals, w, h)) {
    const d = Math.hypot(hand.points[8][0] - target.mx, hand.points[8][1] - target.my);
    if (d < best && d < target.size * 1.2) { best = d; tip = hand.points[8]; }
  }
  target = { ...target, tx: tip ? tip[0] : prev?.tx ?? target.mx, ty: tip ? tip[1] : prev?.ty ?? target.my };

  if (!prev) state.anchor = { ...target };
  const a = state.anchor;
  const k = 1 - Math.exp(-Math.max(0, t - (state.lastT ?? t)) / 40);
  state.lastT = t;
  for (const key of Object.keys(target)) a[key] = lerp(a[key] ?? target[key], target[key], k);
  return a;
}

// Ear, down to the chin, up to the other ear, as a polyline so it can be traced a fraction at a time.
function jawPath(a) {
  // Each half bows outward under the cheek: the control point sits level with the chin, below the ear.
  const half = (x0, y0) => [lerp(x0, a.cx, 0.15), lerp(y0, a.cy, 0.85)];
  const [qx1, qy1] = half(a.rx, a.ry), [qx2, qy2] = half(a.lx, a.ly);
  const points = [];
  const n = JAW_POINTS / 2;
  for (let i = 0; i <= n; i++) {
    const s = i / n, u = 1 - s;
    points.push([u * u * a.rx + 2 * u * s * qx1 + s * s * a.cx, u * u * a.ry + 2 * u * s * qy1 + s * s * a.cy]);
  }
  for (let i = 1; i <= n; i++) {
    const s = i / n, u = 1 - s;
    points.push([u * u * a.cx + 2 * u * s * qx2 + s * s * a.lx, u * u * a.cy + 2 * u * s * qy2 + s * s * a.ly]);
  }
  return points;
}

// The jaw line: traced once with a glint at its head, then a slower glint keeps running along it.
function jawLine(c, a, t) {
  const drawn = smooth(TRACE, TRACE + TRACE_MS, t);
  if (drawn <= 0) return;
  const points = jawPath(a), last = points.length - 1;
  const end = Math.max(1, Math.round(drawn * last));
  c.save();
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = 'rgba(235,240,255,0.9)';
  c.shadowColor = 'rgba(170,190,255,0.9)';
  c.shadowBlur = a.size * 0.06;
  c.lineWidth = Math.max(2, a.size * 0.016);
  c.beginPath();
  points.slice(0, end + 1).forEach((p, i) => (i ? c.lineTo : c.moveTo).call(c, p[0], p[1]));
  c.stroke();

  // The glint rides the tip while tracing, then sweeps ear to ear every 1.6 s.
  const sweep = t < TRACE + TRACE_MS ? drawn : ((t - TRACE - TRACE_MS) / 1600) % 1;
  const at = sweep * last, i = Math.min(last - 1, Math.floor(at)), s = at - i;
  const gx = lerp(points[i][0], points[i + 1][0], s), gy = lerp(points[i][1], points[i + 1][1], s);
  const r = a.size * 0.06;
  const glint = c.createRadialGradient(gx, gy, 0, gx, gy, r);
  glint.addColorStop(0, 'rgba(255,255,255,0.95)');
  glint.addColorStop(0.25, 'rgba(200,215,255,0.5)');
  glint.addColorStop(1, 'rgba(160,180,255,0)');
  c.shadowColor = 'transparent';
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = glint;
  c.fillRect(gx - r, gy - r, r * 2, r * 2);
  c.restore();
}

// A soft purple-blue glow around the person's outline, from a small blurred silhouette scaled back up.
let shape = null, glow = null;
function aura(c, f, alpha) {
  const { w, h } = f;
  const sw = Math.ceil(w / GLOW), sh = Math.ceil(h / GLOW);
  if (!shape || shape.width !== sw || shape.height !== sh) { shape = layer(sw, sh, shape); glow = layer(sw, sh, glow); }
  const s = shape.getContext('2d');
  s.globalCompositeOperation = 'source-over';
  s.clearRect(0, 0, sw, sh);
  s.drawImage(f.person, 0, 0, sw, sh);
  s.globalCompositeOperation = 'source-in';
  const tint = s.createLinearGradient(0, 0, 0, sh);
  tint.addColorStop(0, '#8f7bff');
  tint.addColorStop(1, '#4a5cff');
  s.fillStyle = tint;
  s.fillRect(0, 0, sw, sh);
  const g = glow.getContext('2d');
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, sw, sh);
  g.filter = 'blur(4px)';
  g.drawImage(shape, 0, 0);
  g.filter = 'none';
  // Cut the person back out, so the glow stays outside the outline and never tints the face where the
  // cut-out is see-through. One pass leaves glow wherever the mask is soft, so it is cut three times.
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 3; i++) g.drawImage(shape, 0, 0);
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = alpha;
  c.drawImage(glow, 0, 0, w, h);
  c.restore();
}

// Text at a size that fits max width: the given size, or smaller.
function fitFont(c, text, size, weight, max, family = FONT) {
  c.font = `${weight} ${size}px ${family}`;
  const width = c.measureText(text).width;
  if (width > max) c.font = `${weight} ${size * max / width}px ${family}`;
}

export default function mewing(c, f) {
  const { w, h, t, duration } = f;
  const a = anchor(f);
  const bar = h * BARS * smooth(0, 500, t);
  const grade = smooth(0, 500, t);

  // Slow push-in on the face for the whole run.
  const zoom = lerp(1.0, 1.12, smooth(0, duration, t));
  c.save();
  c.translate(a.x, a.y);
  c.scale(zoom, zoom);
  c.translate(-a.x, -a.y);

  // The room: almost black and white, crushed dark.
  c.filter = `grayscale(${0.9 * grade}) contrast(${1 + 0.4 * grade}) brightness(${1 - 0.6 * grade})`;
  c.drawImage(f.source, 0, 0, w, h);
  c.filter = 'none';

  const glowIn = smooth(AURA, AURA + 700, t);
  if (glowIn > 0) aura(c, f, 0.85 * glowIn);

  // The subject: desaturated too, but lit, with harder contrast.
  c.filter = `grayscale(${0.6 * grade}) contrast(${1 + 0.3 * grade}) brightness(${1 - 0.05 * grade})`;
  c.drawImage(f.person, 0, 0, w, h);
  c.filter = 'none';

  if (f.state.face) jawLine(c, a, t);

  // 🤫 pops beside the fingertip and settles, out past the cheek so it does not cover the jaw line. It sits
  // on the side of the face nearer the frame's centre, so it never leaves the picture.
  const side = a.x < w / 2 ? 1 : -1;
  const pop = easeOutBack((t - SHUSH) / 380);
  if (pop > 0) {
    const size = clamp(a.size * 0.5, h * 0.07, h * 0.16) * pop;
    const ex = a.tx + side * a.size * 0.85, ey = a.ty - a.size * 0.1 + Math.sin(t / 600) * a.size * 0.02;
    c.save();
    c.translate(ex, ey);
    c.rotate(side * -0.12 * (1 - smooth(0, 1, pop)) + Math.sin(t / 900) * 0.04);
    c.drawImage(emoji('🤫'), -size / 2, -size / 2, size, size);
    c.restore();
  }
  c.restore();

  // Vignette, then fine grain at a new place each frame.
  const vignette = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.55);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, `rgba(0,0,0,${0.7 * grade})`);
  c.fillStyle = vignette;
  c.fillRect(0, 0, w, h);
  c.save();
  c.globalAlpha = 0.1 * grade;
  c.globalCompositeOperation = 'overlay';
  const frame = Math.floor(t / 40);
  c.translate(-rand(frame) * 128, -rand(frame + 1000) * 128);
  c.fillStyle = c.createPattern(grainTile(), 'repeat');
  c.fillRect(0, 0, w + 128, h + 128);
  c.restore();

  // +1000 AURA rises from beside the head in gold, on the side away from the emoji.
  const rise = smooth(AURA, AURA + 1800, t);
  if (t > AURA) {
    const size = Math.min(h * 0.075, w * 0.1);
    const text = '+1000 AURA';
    c.save();
    c.font = `900 ${size}px ${FONT}`;
    const tw = c.measureText(text).width;
    const margin = w * 0.04;
    const x = clamp(a.x - side * a.size * 1.1, margin + tw / 2, w - margin - tw / 2);
    const y = clamp(a.y - a.size * lerp(0.2, 1.1, rise), h * BARS + size * 1.2, h - h * BARS - size * 0.4);
    c.globalAlpha = smooth(AURA, AURA + 400, t);
    c.textAlign = 'center';
    const gold = c.createLinearGradient(0, y - size, 0, y);
    gold.addColorStop(0, '#fff3b8');
    gold.addColorStop(0.5, '#ffd34d');
    gold.addColorStop(1, '#c98a12');
    c.shadowColor = 'rgba(255,190,60,0.6)';
    c.shadowBlur = size * 0.4;
    c.fillStyle = gold;
    c.fillText(text, x, y);
    c.restore();
  }

  // Letterbox bars, with the caption in the bottom one and the streak counter in the top one.
  c.fillStyle = '#000';
  c.fillRect(0, 0, w, bar);
  c.fillRect(0, h - bar, w, bar);
  const band = h * BARS;
  c.save();
  c.textBaseline = 'middle';
  c.fillStyle = '#fff';
  // A caption line, optionally followed by an emoji; the pair is centred together.
  const line = (text, alpha, icon) => {
    if (alpha <= 0) return;
    const size = band * 0.42, y = h - bar + band * 0.52;
    c.letterSpacing = `${size * 0.12}px`;
    fitFont(c, text, size, 300, w * 0.7);
    const tw = c.measureText(text).width, iconSize = icon ? band * 0.62 : 0, gap = icon ? size * 0.4 : 0;
    const x = (w - tw - gap - iconSize) / 2;
    c.globalAlpha = alpha;
    c.textAlign = 'left';
    c.fillText(text, x, y);
    if (icon) c.drawImage(emoji(icon), x + tw + gap, y - iconSize / 2, iconSize, iconSize);
  };
  line("can't talk.", smooth(SHUSH, SHUSH + 300, t) * (1 - smooth(MEWING - 150, MEWING + 150, t)));
  line('mewing.', smooth(MEWING, MEWING + 300, t), '🧏');
  if (t > AURA) {
    const days = Math.max(1, Math.round(STREAK * (1 - (1 - clamp((t - AURA) / COUNT_MS)) ** 3)));
    const text = `MEWING STREAK: ${days} ${days === 1 ? 'DAY' : 'DAYS'}`;
    const size = band * 0.26;
    c.letterSpacing = `${size * 0.15}px`;
    c.textAlign = 'right';
    fitFont(c, text, size, 500, w * 0.6);
    c.globalAlpha = 0.85 * smooth(AURA, AURA + 300, t);
    c.fillText(text, w * 0.96, bar - band * 0.48);
  }
  c.restore();
}
