// Hello There: a big, warm, slightly over-the-top greeting. The picture warms up and golden rays turn
// behind the person, a speech bubble pops out beside the head and stamps "HELLO" then "THERE", a 👋
// rocks back and forth (on the waving hand when one is tracked) throwing off motion arcs and sparkles,
// and a reply subtitle slides in at the bottom.

import { TAU, clamp, lerp, smooth, rand, easeOutBack, layer, faceOf, handsOf, IMPACT_FONT } from './toolkit.js';

// Work-safe replies, one picked per run.
const REPLIES = [
  'GENERAL KENOBI!',
  "you're on mute",
  'can everyone see my screen?',
  'sorry, I was on mute',
  'hi, sorry, I am late',
  'can you hear me okay?',
];
const WORDS = ['HELLO', 'THERE'];
const WORD_AT = [450, 950], WORD_MS = 260;
const HAND_AT = 1250, REPLY_AT = 2700, WAVE_MS = 640;
const BUBBLE_OUT = 3900;
const FONT = '"Helvetica Neue", Arial, sans-serif';

let waveEmoji = null;
// The 👋 drawn once, since emoji text is slow to rasterise every frame.
function wave() {
  if (waveEmoji) return waveEmoji;
  waveEmoji = layer(192, 192);
  const g = waveEmoji.getContext('2d');
  g.font = '150px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('👋', 96, 106);
  return waveEmoji;
}

// A small four-pointed glint, drawn additively: a wide faint star under a sharp one stands in for a
// glow, because blurred shadows on this many shapes are slow.
function glint(c, x, y, r, alpha) {
  if (alpha <= 0) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.translate(x, y);
  c.rotate(TAU / 16);
  for (const [scale, tint, strength] of [[1.5, '#ffdc78', 0.35], [1, '#fff4c2', 1]]) {
    c.globalAlpha = alpha * strength;
    c.fillStyle = tint;
    c.beginPath();
    for (let k = 0; k < 4; k++) {
      const out = k * TAU / 4, side = out + TAU / 8, tip = r * scale, waist = r * scale * 0.2;
      c.lineTo(Math.cos(out) * tip, Math.sin(out) * tip);
      c.lineTo(Math.cos(side) * waist, Math.sin(side) * waist);
    }
    c.fill();
  }
  c.restore();
}

// Where the waving hand is: the tracked hand's palm, eased so tracking jitter does not shake the emoji.
// Holds its last place if the hand is lost, and null when no hand was ever seen.
function handSpot(f) {
  const { w, h, t, state } = f;
  const [hand] = handsOf(f.signals, w, h);
  if (hand) {
    const target = { x: hand.palm[0], y: hand.palm[1] };
    state.hand ??= target;
    const k = 1 - Math.exp(-Math.max(0, t - (state.handT ?? t)) / 60);
    state.hand.x = lerp(state.hand.x, target.x, k);
    state.hand.y = lerp(state.hand.y, target.y, k);
  }
  state.handT = t;
  return state.hand ?? null;
}

// Golden rays fanning out from a point, turning slowly; the person is drawn over them afterwards.
function rays(c, w, h, t, cx, cy) {
  const reach = Math.hypot(w, h), count = 12, step = TAU / count;
  const glow = c.createRadialGradient(cx, cy, 0, cx, cy, reach * 0.7);
  glow.addColorStop(0, 'rgba(255,236,160,0.5)');
  glow.addColorStop(1, 'rgba(255,200,90,0.06)');
  c.save();
  c.globalAlpha = smooth(0, 500, t) * 0.55;
  c.fillStyle = glow;
  const spin = t * 0.00012;
  // All the wedges go into one path, so the gradient is filled once rather than twelve times.
  c.beginPath();
  for (let i = 0; i < count; i++) {
    c.moveTo(cx, cy);
    c.arc(cx, cy, reach, spin + i * step, spin + i * step + step * 0.45);
    c.closePath();
  }
  c.fill();
  c.restore();
}

// Bubble and word sizes depend only on the frame, so measure once per run.
function bubbleLayout(c, w, h) {
  const rx = Math.min(h * 0.25, w * 0.2), ry = rx * 0.62;
  c.font = `900 100px ${IMPACT_FONT}`;
  const widest = Math.max(...WORDS.map((word) => c.measureText(word).width));
  const size = Math.min(ry * 0.85, 100 * rx * 1.55 / widest);
  return { w, rx, ry, size };
}

// Bubble centre and the point its tail aims at. The bubble sits on the side of the head with more room,
// level with the mouth, and its tail points at the mouth. With no tracked face it takes an upper corner.
function bubbleSpot(face, L, w, h, chance) {
  const pad = h * 0.03;
  if (!face) {
    const left = chance < 0.5;
    return { cx: left ? pad + L.rx : w - pad - L.rx, cy: pad + L.ry * 1.1, aim: null };
  }
  const side = face.eyes[0] < w / 2 ? 1 : -1;
  const head = Math.max(face.width, face.eyeGap * 2.4);
  const cx = clamp(face.eyes[0] + side * (head * 0.5 + h * 0.03 + L.rx), pad + L.rx, w - pad - L.rx);
  const cy = clamp(face.mouth[1] - L.ry * 1.25, pad + L.ry, h - pad - L.ry);
  // Stop the tail short of the lips so it points at them without touching.
  const gap = face.eyeGap * 0.9, dx = face.mouth[0] - cx, dy = face.mouth[1] - cy, len = Math.hypot(dx, dy) || 1;
  return { cx, cy, aim: [face.mouth[0] - dx / len * gap, face.mouth[1] - dy / len * gap] };
}

// The bubble outline: an ellipse plus a tail whose tip is at aim (a short stub pointing down without one).
function tailTip(cx, cy, L, aim) {
  return aim ?? [cx + L.rx * 0.25, cy + L.ry * 1.55];
}

function bubblePath(c, cx, cy, L, aim) {
  const tip = tailTip(cx, cy, L, aim);
  const phi = Math.atan2((tip[1] - cy) / L.ry, (tip[0] - cx) / L.rx);
  const base = (a) => [cx + L.rx * Math.cos(phi + a), cy + L.ry * Math.sin(phi + a)];
  const [b1, b2] = [base(-0.3), base(0.3)];
  c.beginPath();
  c.ellipse(cx, cy, L.rx, L.ry, 0, 0, TAU);
  c.moveTo(b1[0], b1[1]);
  c.lineTo(tip[0], tip[1]);
  c.lineTo(b2[0], b2[1]);
  c.closePath();
}

function drawBubble(c, f, spot, L) {
  const { t, h } = f;
  const pop = easeOutBack(smooth(0, 1, t / 380)) * (1 - smooth(BUBBLE_OUT, BUBBLE_OUT + 400, t));
  if (pop <= 0.01) return;
  const outline = Math.max(3, h * 0.008);
  // Scale about the tail tip so the bubble seems to pop out of the mouth.
  const tip = tailTip(spot.cx, spot.cy, L, spot.aim);
  c.save();
  c.translate(tip[0], tip[1]);
  c.scale(pop, pop);
  c.translate(-tip[0], -tip[1]);
  // A hard offset shadow: a blurred one over this much of the frame is the costliest thing in the effect.
  c.shadowColor = 'rgba(0,0,0,0.3)';
  c.shadowOffsetY = h * 0.01;
  bubblePath(c, spot.cx, spot.cy, L, spot.aim);
  c.lineJoin = 'round';
  c.lineWidth = outline * 2;
  c.strokeStyle = '#1b1b2a';
  c.stroke();
  c.shadowColor = 'transparent';
  c.fillStyle = '#fff';
  c.fill();   // fills over the inner half of the stroke, so ellipse and tail read as one outline

  // Each word is stamped in: it lands big and settles, a little tilted, like a rubber stamp.
  c.font = `900 ${L.size}px ${IMPACT_FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  WORDS.forEach((word, i) => {
    const k = smooth(0, 1, (t - WORD_AT[i]) / WORD_MS);
    if (k <= 0) return;
    const y = spot.cy + (i === 0 ? -L.size * 0.1 : L.size * 0.98) - L.size * 0.0;
    c.save();
    c.translate(spot.cx, y - L.size * 0.32);
    c.rotate((i === 0 ? -0.05 : 0.04) + (1 - k) * 0.12);
    const s = lerp(1.7, 1, k);
    c.scale(s, s);
    c.globalAlpha = k;
    c.fillStyle = i === 0 ? '#1b1b2a' : '#e8590c';
    c.fillText(word, 0, L.size * 0.32);
    c.restore();
  });
  c.restore();
}

// Curved motion arcs on whichever side the hand is swinging towards, plus sparkles flung off at each turn.
function waveFx(c, f, x, y, size) {
  const { t, h } = f;
  const phase = (t - HAND_AT) / WAVE_MS * TAU;
  const fade = smooth(HAND_AT, HAND_AT + 300, t) * (1 - smooth(BUBBLE_OUT, BUBBLE_OUT + 500, t));
  if (fade <= 0) return;
  c.save();
  c.lineCap = 'round';
  c.strokeStyle = '#fff6cf';
  for (const dir of [-1, 1]) {
    // The arcs belong to the side the rocking emoji is heading for: strongest as it passes the middle.
    const swing = Math.max(0, dir * Math.cos(phase));
    for (let ring = 0; ring < 3; ring++) {
      c.globalAlpha = fade * swing * (0.85 - ring * 0.22);
      c.lineWidth = Math.max(2, h * (0.008 - ring * 0.002));
      c.beginPath();
      const r = size * (0.78 + ring * 0.22), mid = dir > 0 ? 0 : Math.PI;
      c.arc(x, y + size * 0.1, r, mid - 0.55, mid + 0.55);
      c.stroke();
    }
  }
  c.restore();
  // One sparkle burst per half swing, each throwing a few glints outward.
  const burst = Math.floor(phase / Math.PI);
  for (let b = Math.max(0, burst - 1); b <= burst; b++) {
    const age = (phase - b * Math.PI) / Math.PI;
    if (age < 0 || age > 1) continue;
    for (let k = 0; k < 4; k++) {
      const seed = b * 7 + k, angle = -Math.PI / 2 + (rand(seed) - 0.5) * 3.2, reach = size * (0.7 + rand(seed + 40) * 0.5 + age * 0.6);
      glint(c, x + Math.cos(angle) * reach, y + Math.sin(angle) * reach, h * (0.02 + rand(seed + 80) * 0.025) * Math.sin(Math.PI * age), fade);
    }
  }
}

function drawWave(c, f, face, spot, L) {
  const { w, h, t } = f;
  const pop = easeOutBack(smooth(0, 1, (t - HAND_AT) / 380)) * (1 - smooth(BUBBLE_OUT, BUBBLE_OUT + 500, t));
  if (pop <= 0.01) return;
  const size = h * 0.27, hand = handSpot(f);
  // Without a tracked hand the emoji sits on the far side of the bubble from the head, below it.
  let x, y;
  if (hand) {
    x = hand.x;
    y = hand.y - size * 0.1;
  } else {
    const away = face ? (face.eyes[0] < w / 2 ? 1 : -1) : spot.cx < w / 2 ? 1 : -1;
    x = spot.cx + away * L.rx * 0.2;
    y = spot.cy + L.ry + size * 0.85;
  }
  x = clamp(x, size * 0.6, w - size * 0.6);
  y = clamp(y, size * 0.6, h - size * 0.6);
  // A wave pivots at the wrist, so the emoji rocks about its bottom edge.
  const rock = Math.sin((t - HAND_AT) / WAVE_MS * TAU) * 0.45;
  c.save();
  c.translate(x, y + size * 0.4);
  c.rotate(rock);
  c.scale(pop, pop);
  c.drawImage(wave(), -size / 2, -size * 0.9, size, size);
  c.restore();
  waveFx(c, f, x, y, size * 0.7);
}

// The reply subtitle slides up from the bottom edge.
function drawReply(c, f) {
  const { w, h, t, state } = f;
  const k = smooth(REPLY_AT, REPLY_AT + 380, t);
  if (k <= 0) return;
  if (!state.reply || state.reply.w !== w) {
    let size = h * 0.062;
    c.font = `700 ${size}px ${FONT}`;
    size = Math.min(size, size * w * 0.88 / c.measureText(state.line).width);
    state.reply = { w, size };
  }
  const { size } = state.reply;
  c.save();
  c.font = `700 ${size}px ${FONT}`;
  c.textAlign = 'center';
  c.globalAlpha = k;
  c.fillStyle = '#fff';
  c.shadowColor = 'rgba(0,0,0,0.85)';
  c.shadowBlur = size * 0.25;
  c.shadowOffsetY = size * 0.05;
  c.fillText(state.line, w / 2, h - h * 0.05 + (1 - easeOutBack(k)) * h * 0.06);
  c.restore();
}

export default function helloThere(c, f) {
  const { w, h, t, state } = f;
  state.line ??= REPLIES[Math.floor(f.chance * REPLIES.length)];
  wave();   // rasterise the emoji now, under the fade-in, not when it pops
  const face = faceOf(f.signals, w, h);
  if (!state.layout || state.layout.w !== w) state.layout = bubbleLayout(c, w, h);
  state.spot ??= bubbleSpot(face, state.layout, w, h, f.chance);
  const L = state.layout, spot = state.spot;

  c.drawImage(f.source, 0, 0, w, h);
  rays(c, w, h, t, face ? face.eyes[0] : w / 2, face ? face.eyes[1] : h * 0.4);
  c.drawImage(f.person, 0, 0, w, h);
  // A light warm grade over everything, as a plain colour wash: blend modes and filters over the whole frame are slow.
  c.fillStyle = `rgba(255,176,70,${0.13 * smooth(0, 500, t)})`;
  c.fillRect(0, 0, w, h);

  drawBubble(c, f, spot, L);
  drawWave(c, f, face, spot, L);
  drawReply(c, f);
}
