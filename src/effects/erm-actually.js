// Erm, Actually: nerd glasses and buck teeth on the face, a speech bubble typing out a correction,
// a sparkle on the raised finger and a bobbing 🤓 in the corner.

import { TAU, clamp, lerp, smooth, easeOutBack, faceOf, handsOf } from './toolkit.js';

const OPENER = 'Erm, actually…';
const LINES = [
  "it's pronounced GIF",
  "that's technically a regression",
  'per my last email',
  'a tomato is a fruit',
  'Pluto is a dwarf planet',
  "it's fewer, not less",
  'the plural is octopuses',
  'Frankenstein was the doctor',
  "that's correlation, not causation",
  "that's not what the docs say",
];
const FONT = '"Helvetica Neue", Arial, sans-serif';
const POP_MS = 250, TYPE_MS = 450, CHAR_MS = 55, PAUSE_MS = 350, CHAR2_MS = 32;

let nerd = null;
// The 🤓 drawn once, since emoji text is slow to rasterise every frame.
function nerdEmoji() {
  if (nerd) return nerd;
  nerd = document.createElement('canvas');
  nerd.width = nerd.height = 160;
  const g = nerd.getContext('2d');
  g.font = '128px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('🤓', 80, 88);
  return nerd;
}

// Eyes and mouth, eased a little so tracking jitter does not shake the props.
// Holds the last place if the face is lost; upper centre if it was never found.
function anchor(f) {
  const { w, h, t, state } = f;
  const face = faceOf(f.signals, w, h);
  if (face) state.seen = true;
  const target = face
    ? { x: face.eyes[0], y: face.eyes[1], mx: face.mouth[0], my: face.mouth[1], gap: Math.max(face.eyeGap, face.width * 0.42), angle: face.angle }
    : state.anchor ?? { x: w / 2, y: h * 0.36, mx: w / 2, my: h * 0.36 + h * 0.1, gap: h * 0.09, angle: 0 };
  if (!state.anchor) state.anchor = { ...target };
  const a = state.anchor;
  const k = 1 - Math.exp(-Math.max(0, t - (state.lastT ?? t)) / 35);
  state.lastT = t;
  for (const key of ['x', 'y', 'mx', 'my', 'gap', 'angle']) a[key] = lerp(a[key], target[key], k);
  return a;
}

// Thick round black frames with a glare, in units of the eye gap, centred between the eyes.
function nerdGlasses(c, a) {
  const g = a.gap, r = 0.44 * g;
  c.save();
  c.translate(a.x, a.y);
  c.rotate(a.angle);
  c.lineCap = 'round';
  c.strokeStyle = '#111';
  c.lineWidth = 0.1 * g;
  c.beginPath();
  c.moveTo(-0.5 * g - r, -0.08 * g); c.lineTo(-1.12 * g, -0.16 * g);
  c.moveTo(0.5 * g + r, -0.08 * g); c.lineTo(1.12 * g, -0.16 * g);
  c.moveTo(-0.5 * g + r * 0.9, -0.12 * g); c.quadraticCurveTo(0, -0.26 * g, 0.5 * g - r * 0.9, -0.12 * g);
  c.stroke();
  for (const side of [-1, 1]) {
    const x = side * 0.5 * g;
    c.fillStyle = 'rgba(210,230,255,0.16)';
    c.beginPath(); c.arc(x, 0, r, 0, TAU); c.fill();
    c.lineWidth = 0.13 * g;
    c.strokeStyle = '#111';
    c.stroke();
    // Glare: a curved streak and a dot on the upper left of each lens.
    c.strokeStyle = 'rgba(255,255,255,0.75)';
    c.lineWidth = 0.055 * g;
    c.beginPath(); c.arc(x, 0, r * 0.68, Math.PI * 1.08, Math.PI * 1.38); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.75)';
    c.beginPath(); c.arc(x - r * 0.18, -r * 0.6, 0.035 * g, 0, TAU); c.fill();
  }
  c.restore();
}

// Two buck teeth hanging just below the upper lip. The pose's mouth points sit a little above the lip line.
function buckTeeth(c, a) {
  const g = a.gap, tw = 0.17 * g, th = 0.27 * g;
  c.save();
  c.translate(a.mx, a.my);
  c.rotate(a.angle);
  c.translate(0, 0.1 * g);
  c.fillStyle = '#fffdf4';
  c.strokeStyle = '#3a3a3a';
  c.lineWidth = 0.022 * g;
  c.lineJoin = 'round';
  for (const x of [-tw - 0.008 * g, 0.008 * g]) {
    c.beginPath();
    c.roundRect(x, 0, tw, th, [0, 0, tw * 0.35, tw * 0.35]);
    c.fill();
    c.stroke();
  }
  c.restore();
}

// Splits text into lines no wider than max.
function wrap(c, text, max) {
  const lines = [];
  for (const word of text.split(' ')) {
    const last = lines[lines.length - 1];
    if (last !== undefined && c.measureText(`${last} ${word}`).width <= max) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

// The speech bubble beside the head, on the side with more room, typing its lines.
function bubble(c, f, a) {
  const { w, h, t, state } = f;
  const margin = h * 0.04, clear = 1.35 * a.gap;
  const size1 = h * 0.062, size2 = h * 0.04;
  const rightRoom = w - margin - (a.x + clear), leftRoom = a.x - clear - margin;
  // Prefer the side away from the raised finger, which is usually beside the head.
  const away = state.tip ? (state.tip[0] > a.x ? -1 : 1) : 0;
  if (!state.side) state.side = away && (away > 0 ? rightRoom : leftRoom) > w * 0.25 ? away : rightRoom >= leftRoom ? 1 : -1;
  // Swap sides only when the user has moved well over, so the bubble does not flicker.
  else if ((state.side > 0 ? rightRoom : leftRoom) < w * 0.15 && (state.side > 0 ? leftRoom : rightRoom) > w * 0.3) state.side = -state.side;
  const room = state.side > 0 ? rightRoom : leftRoom;

  // Lay out at full size, then shrink to fit the room beside the head.
  c.font = `700 ${size1}px ${FONT}`;
  const w1 = c.measureText(OPENER).width;
  c.font = `500 ${size2}px ${FONT}`;
  const lines = wrap(c, state.line, Math.max(w1, w * 0.3));
  const textW = Math.max(w1, ...lines.map((l) => c.measureText(l).width));
  const pad = size1 * 0.5;
  const fullW = textW + pad * 2, fullH = pad * 2 + size1 + size2 * 0.5 + lines.length * size2 * 1.25;
  const s = clamp(room / fullW, 0.6, 1);
  const bw = fullW * s, bh = fullH * s;

  // No room beside the head: sit above it if that fits, otherwise beside it as best we can.
  const headTop = a.y - 1.7 * a.gap;
  let x, y, tipX, tipY;
  if (room < fullW * 0.6 && headTop - margin > bh) {
    x = a.x - bw / 2; y = headTop - bh;
    tipX = a.x; tipY = headTop + 0.3 * a.gap;
  } else {
    x = state.side > 0 ? a.x + clear : a.x - clear - bw;
    y = a.y - 0.9 * a.gap - bh * 0.5;
    tipX = a.x + state.side * 1.05 * a.gap; tipY = a.y + 0.55 * a.gap;
  }
  x = clamp(x, margin, w - margin - bw);
  y = clamp(y, margin, h - margin - bh);

  // Pop in from the tail.
  const pop = easeOutBack(smooth(0, 1, (t - POP_MS) / 300));
  if (pop <= 0) return;
  const cx = clamp(tipX, x + bw * 0.2, x + bw * 0.8), cy = tipY < y ? y : y + bh;
  c.save();
  c.translate(cx, cy);
  c.scale(pop, pop);
  c.translate(-cx, -cy);
  c.beginPath();
  c.roundRect(x, y, bw, bh, bh * 0.22);
  const base = clamp(tipX, x + bw * 0.15, x + bw * 0.85), edge = tipY < y ? y : y + bh, spread = bw * 0.07;
  c.moveTo(base - spread, edge);
  c.lineTo(tipX, tipY);
  c.lineTo(base + spread, edge);
  // Stroke at double width, then fill over it: the seam between box and tail disappears.
  c.shadowColor = 'rgba(0,0,0,0.35)';
  c.shadowBlur = h * 0.02;
  c.lineWidth = h * 0.01;
  c.lineJoin = 'round';
  c.strokeStyle = '#111';
  c.stroke();
  c.shadowColor = 'transparent';
  c.fillStyle = '#fff';
  c.fill();

  // Type the opener, pause, then type the correction.
  c.textBaseline = 'alphabetic';
  c.fillStyle = '#111';
  c.font = `700 ${size1 * s}px ${FONT}`;
  const typed1 = Math.floor((t - TYPE_MS) / CHAR_MS);
  if (typed1 > 0) c.fillText(OPENER.slice(0, typed1), x + pad * s, y + (pad + size1 * 0.82) * s);
  const start2 = TYPE_MS + OPENER.length * CHAR_MS + PAUSE_MS;
  let typed2 = Math.floor((t - start2) / CHAR2_MS);
  c.font = `500 ${size2 * s}px ${FONT}`;
  c.fillStyle = '#333';
  lines.forEach((line, i) => {
    if (typed2 <= 0) return;
    c.fillText(line.slice(0, typed2), x + pad * s, y + (pad + size1 + size2 * 0.5 + size2 * (1.25 * i + 0.95)) * s);
    typed2 -= line.length + 1;
  });
  c.restore();
}

// The raised index fingertip, eased; null when no hand has one up this frame.
function raisedTip(f) {
  const { w, h, state } = f;
  let tip = null, best = 0;
  for (const hand of handsOf(f.signals, w, h)) {
    // The index points up while the middle finger stays folded.
    const p = hand.points, rise = p[5][1] - p[8][1] - Math.max(0, p[9][1] - p[12][1]);
    if (rise > hand.size * 0.5 && rise > best) { best = rise; tip = hand.points[8]; }
  }
  if (!tip) return null;
  state.tip = state.tip ? [lerp(state.tip[0], tip[0], 0.5), lerp(state.tip[1], tip[1], 0.5)] : tip;
  return state.tip;
}

// A twinkling four-point star on the fingertip.
function sparkle(c, f, [x, y]) {
  const { h, t } = f;
  const size = h * 0.045 * (0.8 + 0.2 * Math.sin(t / 90)) * smooth(150, 450, t);
  if (size <= 0) return;
  c.save();
  c.translate(x, y - h * 0.02);
  c.rotate(t / 900);
  c.shadowColor = 'rgba(255,230,120,0.9)';
  c.shadowBlur = h * 0.03;
  c.fillStyle = '#fffbe0';
  for (const [r, a] of [[size, 0], [size * 0.55, Math.PI / 4]]) {
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const rr = i % 2 ? r * 0.18 : r, ang = a + i * Math.PI / 4;
      c.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    c.fill();
  }
  c.restore();
}

export default function ermActually(c, f) {
  const { w, h, t, state } = f;
  state.line ??= LINES[Math.floor(f.chance * LINES.length)];
  const a = anchor(f);
  nerdEmoji();   // rasterise the emoji now, under the fade-in, not mid-effect

  c.drawImage(f.source, 0, 0, w, h);
  if (state.seen) buckTeeth(c, a);
  nerdGlasses(c, a);
  const tip = raisedTip(f);
  bubble(c, f, a);
  if (tip) sparkle(c, f, tip);

  // The 🤓 bobbing in the bottom corner on the bubble's side.
  const size = h * 0.14, bob = Math.sin(t / 220) * h * 0.012;
  const pop = easeOutBack(smooth(0, 1, (t - 600) / 350));
  if (pop > 0) {
    const ex = state.side > 0 ? w - h * 0.04 - size / 2 : h * 0.04 + size / 2, ey = h * 0.94 - size / 2 + bob;
    c.save();
    c.translate(ex, ey);
    c.rotate(Math.sin(t / 300) * 0.12);
    c.scale(pop, pop);
    c.drawImage(nerdEmoji(), -size / 2, -size / 2, size, size);
    c.restore();
  }
}
