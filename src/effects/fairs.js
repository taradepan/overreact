// Fairs: the deadpan OK sign. The picture barely changes, which is the joke: colours go a little flat,
// the camera creeps in, a thin ring snaps onto the finger circle with a 👌 beside it, and a plain
// subtitle types out "fairs." followed later by one more flat line. Then nothing happens, slowly.

import { TAU, clamp, lerp, smooth, easeOutBack, faceOf, handsOf, dist } from './toolkit.js';

const LINES = [
  'nothing further.',
  'that happened.',
  'moving on.',
  'noted.',
  'it is what it is.',
  'anyway.',
  'no notes.',
  'and that was that.',
  'ok then.',
  'sure.',
];
const FONT = '"Helvetica Neue", Arial, sans-serif';
const WORD = 'fairs', TYPE_AT = 500, CHAR_MS = 85, BEAT_MS = 380;   // "fairs", a beat, then the full stop
const LINE_AT = 2200, DOTS_AT = 3000, DOT_MS = 450;

let okEmoji = null;
// The 👌 drawn once, since emoji text is slow to rasterise every frame.
function okSign() {
  if (okEmoji) return okEmoji;
  okEmoji = document.createElement('canvas');
  okEmoji.width = okEmoji.height = 160;
  const g = okEmoji.getContext('2d');
  g.font = '128px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('👌', 80, 88);
  return okEmoji;
}

// An OK sign: thumb meets index, index curled short of the middle finger, other three fingers straight.
// Keeps the ring off hands that are just typing or pinching.
const isOk = ({ points: p, size }) =>
  dist(p[4], p[8]) < size * 0.4 && dist(p[0], p[8]) < dist(p[0], p[12]) * 0.85 &&
  [[9, 12], [13, 16], [17, 20]].every(([k, tip]) => dist(p[0], p[tip]) > dist(p[0], p[k]) * 1.5);

// The finger circle of the OK hand whose thumb tip and index tip are closest together, in frame pixels.
// Eased so tracking jitter does not shake the ring; holds its last place if the hand is lost.
function fingerCircle(f) {
  const { w, h, t, state } = f;
  let best = null, gap = Infinity;
  for (const hand of handsOf(f.signals, w, h)) {
    const d = dist(hand.points[4], hand.points[8]);
    if (d < gap && isOk(hand)) { gap = d; best = hand.points; }
  }
  if (best) {
    // The loop runs through the thumb and index joints: its middle is their average, its size their average reach.
    const loop = [2, 3, 4, 5, 6, 7, 8].map((i) => best[i]);
    const x = loop.reduce((sum, p) => sum + p[0], 0) / loop.length, y = loop.reduce((sum, p) => sum + p[1], 0) / loop.length;
    const target = { x, y, r: Math.max(h * 0.02, loop.reduce((sum, p) => sum + dist(p, [x, y]), 0) / loop.length * 1.25) };
    if (!state.ring) state.ring = target;
    const k = 1 - Math.exp(-Math.max(0, t - (state.ringT ?? t)) / 40);
    for (const key of ['x', 'y', 'r']) state.ring[key] = lerp(state.ring[key], target[key], k);
  }
  state.ringT = t;
  return state.ring ?? null;
}

// A small four-pointed glint, drawn additively.
function glint(c, x, y, r, alpha) {
  if (alpha <= 0) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = alpha;
  c.translate(x, y);
  c.rotate(TAU / 16);
  c.fillStyle = '#fff';
  c.shadowColor = 'rgba(255,255,255,0.9)';
  c.shadowBlur = r * 0.8;
  for (let k = 0; k < 4; k++) {
    c.beginPath();
    c.moveTo(0, -r * 0.1);
    c.lineTo(r, 0);
    c.lineTo(0, r * 0.1);
    c.fill();
    c.rotate(TAU / 4);
  }
  c.restore();
}

// Plain subtitle lettering: bold white with a soft shadow, left edge at x so typing does not shift it.
function subtitle(c, text, x, y, size, weight, alpha) {
  if (alpha <= 0 || !text) return;
  c.save();
  c.font = `${weight} ${size}px ${FONT}`;
  c.textAlign = 'left';
  c.fillStyle = `rgba(255,255,255,${alpha})`;
  c.shadowColor = `rgba(0,0,0,${0.75 * alpha})`;
  c.shadowBlur = size * 0.22;
  c.shadowOffsetY = size * 0.04;
  c.fillText(text, x, y);
  c.restore();
}

// Caption sizes and widths depend only on the frame and the chosen line, so work them out once per run.
function captionLayout(c, w, h, line) {
  const width = (size, weight, text) => { c.font = `${weight} ${size}px ${FONT}`; return c.measureText(text).width; };
  let main = h * 0.085, small = h * 0.042;
  main = Math.min(main, main * w * 0.8 / width(main, 700, `${WORD}.`));
  small = Math.min(small, small * w * 0.85 / width(small, 500, line));
  return { w, main, small, mainW: width(main, 700, `${WORD}.`), smallW: width(small, 500, line) };
}

export default function fairs(c, f) {
  const { w, h, t, duration, state } = f;
  state.line ??= LINES[Math.floor(f.chance * LINES.length)];
  okSign();   // rasterise the emoji now, under the fade-in, not when it pops
  const face = faceOf(f.signals, w, h);
  const ring = fingerCircle(f);

  // A very slow push towards the face, slightly muted. Scaling about a point inside the frame never
  // uncovers the edges.
  const ax = clamp(face ? face.eyes[0] : ring ? ring.x : w / 2, 0, w);
  const ay = clamp(face ? face.eyes[1] : ring ? ring.y : h * 0.4, 0, h);
  const zoom = lerp(1, 1.07, smooth(0, duration, t));
  const view = (x, y) => [ax + (x - ax) * zoom, ay + (y - ay) * zoom];
  c.save();
  c.translate(ax, ay);
  c.scale(zoom, zoom);
  c.translate(-ax, -ay);
  c.filter = 'saturate(0.7) contrast(0.95) brightness(0.97)';
  c.drawImage(f.source, 0, 0, w, h);
  c.restore();
  c.filter = 'none';

  const vig = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) / 2);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.42)');
  c.fillStyle = vig;
  c.fillRect(0, 0, w, h);

  // The ring snaps in from a little wider, then just stays there.
  let emojiAt = null;
  if (ring) {
    const [rx, ry] = view(ring.x, ring.y);
    const r = ring.r * zoom * lerp(1.45, 1, smooth(0, 220, t));
    c.save();
    c.globalAlpha = smooth(0, 120, t) * lerp(1, 0.8, smooth(600, 1400, t));
    c.strokeStyle = '#fff';
    c.lineWidth = Math.max(2, h * 0.005);
    c.shadowColor = 'rgba(255,255,255,0.8)';
    c.shadowBlur = h * 0.012;
    c.beginPath();
    c.arc(rx, ry, r, 0, TAU);
    c.stroke();
    c.restore();
    const pulse = Math.sin(Math.PI * clamp((t - 220) / 500));
    glint(c, rx + r * Math.cos(-Math.PI / 4), ry + r * Math.sin(-Math.PI / 4), h * 0.035 * (0.5 + pulse * 0.5), pulse);
    // The emoji goes on the far side of the hand from the face.
    const side = face ? (rx < view(...face.eyes)[0] ? -1 : 1) : rx < w / 2 ? -1 : 1;
    emojiAt = [rx + side * (r + h * 0.11), ry - r * 0.4];
  } else if (face) {
    // No OK sign tracked: sit beside the head, on the side with more room.
    const [fx, fy] = view(...face.eyes), clear = Math.max(face.width, face.eyeGap * 2.4) * zoom;
    emojiAt = [fx + (fx < w / 2 ? 1 : -1) * (clear + h * 0.08), fy];
  }

  // Caption layout: "fairs." above, the second line under it, both clear of the bottom edge.
  if (!state.layout || state.layout.w !== w) state.layout = captionLayout(c, w, h, state.line);
  const L = state.layout, pad = h * 0.055;
  const smallY = h - pad, mainY = smallY - L.small * 1.45;

  // Without a hand or face, the emoji takes the lower right corner, above the caption.
  const size = h * 0.15;
  emojiAt ??= [w - h * 0.04 - size / 2, mainY - L.main - size * 0.7];
  const ex = clamp(emojiAt[0], h * 0.03 + size / 2, w - h * 0.03 - size / 2);
  const ey = clamp(emojiAt[1], h * 0.03 + size / 2, mainY - L.main - size * 0.5);
  const pop = easeOutBack(smooth(0, 1, (t - 150) / 380));
  if (pop > 0) {
    c.save();
    c.translate(ex, ey);
    c.rotate(lerp(-0.35, 0, smooth(150, 650, t)));
    c.scale(pop, pop);
    c.drawImage(okSign(), -size / 2, -size / 2, size, size);
    c.restore();
  }

  // "fairs", a beat, then the full stop.
  const typed = clamp(Math.floor((t - TYPE_AT) / CHAR_MS) + 1, 0, WORD.length);
  const stop = t >= TYPE_AT + WORD.length * CHAR_MS + BEAT_MS ? '.' : '';
  subtitle(c, WORD.slice(0, typed) + stop, (w - L.mainW) / 2, mainY, L.main, 700, 1);
  subtitle(c, state.line, (w - L.smallW) / 2, smallY, L.small, 500, 0.92 * smooth(LINE_AT, LINE_AT + 450, t));

  // The awkward silence: three dots appear slowly above the head.
  const dots = clamp(Math.floor((t - DOTS_AT) / DOT_MS) + 1, 0, 3);
  if (dots > 0) {
    const [hx, hy] = face ? view(face.eyes[0], face.eyes[1] - Math.max(face.eyeGap * 2.6, face.width * 1.1)) : [w / 2, h * 0.12];
    const gap = h * 0.03, y = clamp(hy, h * 0.06, h);
    c.save();
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.shadowColor = 'rgba(0,0,0,0.5)';
    c.shadowBlur = h * 0.01;
    for (let i = 0; i < dots; i++) {
      const a = smooth(0, 250, t - DOTS_AT - i * DOT_MS);
      c.globalAlpha = a;
      c.beginPath();
      c.arc(clamp(hx, gap * 2, w - gap * 2) + (i - 1) * gap, y, h * 0.008, 0, TAU);
      c.fill();
    }
    c.restore();
  }
}
