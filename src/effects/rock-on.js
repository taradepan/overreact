// Rock On: the horns sign puts the person on a metal stage. The room goes dark and moody while slow coloured
// spotlights sweep the person (who stays bright), "ROCK ON" slams in as spiky steel lettering, lightning forks
// from the raised fingertips, flames rise along the bottom with a crowd of silhouettes throwing horns in time
// (140 bpm) and the camera head-bangs on the beat. A work-safe caption arrives late, then the lights come down.

import { TAU, clamp, lerp, smooth, rand, easeOutBack, layer, faceOf, handsOf, IMPACT_FONT, dist } from './toolkit.js';

const LINES = [
  'THIS MEETING ROCKS',
  'SHIP IT \\m/',
  'DEPLOY TO PRODUCTION AT FULL VOLUME',
  'STANDUP? MORE LIKE STAND UP AND ROCK',
  'LOUD AND CLEAR. MOSTLY LOUD.',
  'QUARTERLY REVIEW: 11 OUT OF 10',
  'THE ROADMAP GOES TO ELEVEN',
  'MERGE TO MAIN. NO MERCY.',
  'THIS CALL COULD NOT BE AN EMAIL',
  'ALL HANDS ON DECK. HORNS UP.',
];
const TITLE_AT = 200, BOLT_AT = 250, BOLT_MS = 500, FIRE_AT = 800, LINE_AT = 1800, OUT_MS = 600;
const BEAT_MS = 60000 / 140;
const BEAMS = [
  { x: 0.2, colour: [255, 40, 60], speed: 0.0011, phase: 0, swing: 0.5 },
  { x: 0.5, colour: [255, 50, 200], speed: 0.0008, phase: 2, swing: 0.4 },
  { x: 0.8, colour: [255, 170, 40], speed: 0.0013, phase: 4, swing: 0.5 },
];

const rgba = ([r, g, b], a) => `rgba(${r},${g},${b},${a})`;

let lettering = null, letteringKey = '';
// "ROCK ON" in tall steel capitals: mitred strokes for sharp corners, spikes along the top and bottom edges,
// a chrome gradient and a red glow. Rasterised once per frame size, then just scaled and drawn.
function title(w, h) {
  const key = `${w}x${h}`;
  if (lettering && letteringKey === key) return lettering;
  letteringKey = key;
  const probe = layer(8, 8, lettering).getContext('2d');
  let size = h * 0.115;
  probe.font = `900 ${size}px ${IMPACT_FONT}`;
  probe.letterSpacing = `${size * 0.04}px`;
  size = Math.min(size, size * w * 0.6 / probe.measureText('ROCK ON').width);
  const stretch = 1.35, pad = size * 0.5;
  probe.font = `900 ${size}px ${IMPACT_FONT}`;
  probe.letterSpacing = `${size * 0.04}px`;
  const textW = probe.measureText('ROCK ON').width, textH = size * stretch;
  const cv = layer(Math.ceil(textW + pad * 2), Math.ceil(textH + pad * 2), lettering);
  const g = cv.getContext('2d');
  g.translate(pad, pad + textH * 0.82);
  g.scale(1, stretch);
  g.font = `900 ${size}px ${IMPACT_FONT}`;
  g.letterSpacing = `${size * 0.04}px`;
  g.lineJoin = 'miter';
  g.miterLimit = 8;
  g.shadowColor = 'rgba(255,20,30,0.95)';
  g.shadowBlur = size * 0.35;
  g.strokeStyle = '#1a0306';
  g.lineWidth = size * 0.2;
  g.strokeText('ROCK ON', 0, 0);
  g.shadowBlur = 0;
  const chrome = g.createLinearGradient(0, -size * 0.8, 0, size * 0.02);
  chrome.addColorStop(0, '#ffffff');
  chrome.addColorStop(0.45, '#c9d3e0');
  chrome.addColorStop(0.5, '#4a5568');
  chrome.addColorStop(0.7, '#aeb9c8');
  chrome.addColorStop(1, '#eef2f7');
  g.fillStyle = chrome;
  g.fillText('ROCK ON', 0, 0);
  // Spikes: small steel triangles standing on the top edge and hanging from the bottom edge.
  g.setTransform(1, 0, 0, 1, pad, pad);
  const spikes = 14, step = textW / spikes;
  g.fillStyle = '#9aa6b6';
  g.strokeStyle = '#1a0306';
  g.lineWidth = size * 0.05;
  g.lineJoin = 'miter';
  for (let i = 0; i < spikes; i++) {
    const x = step * (i + 0.5), tall = pad * (0.35 + rand(i + 3) * 0.4);
    for (const [y, dir] of [[textH * 0.06, -1], [textH * 0.9, 1]]) {
      g.beginPath();
      g.moveTo(x - step * 0.28, y);
      g.lineTo(x, y + dir * tall);
      g.lineTo(x + step * 0.28, y);
      g.closePath();
      g.stroke();
      g.fill();
    }
  }
  lettering = cv;
  return cv;
}

// The hand most likely making the horns: index and pinky reaching further than the middle and ring fingers.
function hornsHand(hands) {
  let best = hands[0] ?? null, score = -Infinity;
  for (const hand of hands) {
    const p = hand.points, reach = (i) => dist(p[0], p[i]);
    const s = Math.min(reach(8), reach(20)) - Math.max(reach(12), reach(16));
    if (s > score) { score = s; best = hand; }
  }
  return best;
}

// Index and pinky tips, eased so tracking jitter does not shake the bolts; held if the hand is lost.
function fingertips(f) {
  const { w, h, t, state } = f;
  const hand = hornsHand(handsOf(f.signals, w, h));
  if (hand) {
    const target = [hand.points[8], hand.points[20]];
    if (!state.tips) state.tips = target.map((p) => [...p]);
    const k = 1 - Math.exp(-Math.max(0, t - (state.tipsT ?? t)) / 40);
    state.tips.forEach((tip, i) => { tip[0] = lerp(tip[0], target[i][0], k); tip[1] = lerp(tip[1], target[i][1], k); });
  }
  state.tipsT = t;
  return state.tips ?? null;
}

// A jagged bolt from (x, y) heading up with one fork, redrawn with a new seed every few frames so it crackles.
function bolt(c, x, y, length, seed, alpha, width) {
  const path = (sx, sy, angle, len, salt) => {
    const points = [[sx, sy]];
    for (let i = 1; i <= 7; i++) {
      const [px, py] = points[i - 1], a = angle + (rand(seed + salt + i) - 0.5) * 0.9;
      points.push([px + Math.cos(a) * len / 7, py + Math.sin(a) * len / 7]);
    }
    return points;
  };
  const main = path(x, y, -Math.PI / 2 + (rand(seed) - 0.5) * 0.5, length, 0);
  const [fx, fy] = main[3];
  const fork = path(fx, fy, -Math.PI / 2 + (rand(seed + 77) > 0.5 ? 0.8 : -0.8), length * 0.5, 31);
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = alpha;
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.shadowColor = 'rgba(160,200,255,1)';
  c.shadowBlur = width * 6;
  c.strokeStyle = '#dff0ff';
  c.lineWidth = width;
  for (const points of [main, fork]) {
    c.beginPath();
    points.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
    c.stroke();
  }
  c.restore();
}

// Slow spotlight cones from the top edge. Sweeping is smooth sine motion, never a flash.
function beams(c, w, h, t, k) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const b of BEAMS) {
    const ox = w * b.x, angle = Math.PI / 2 + Math.sin(t * b.speed + b.phase) * b.swing;
    const len = h * 1.5, spread = 0.11;
    const gradient = c.createLinearGradient(ox, -h * 0.05, ox + Math.cos(angle) * len, Math.sin(angle) * len);
    gradient.addColorStop(0, rgba(b.colour, 0.55 * k));
    gradient.addColorStop(1, rgba(b.colour, 0.05 * k));
    c.fillStyle = gradient;
    c.beginPath();
    c.moveTo(ox - h * 0.01, -h * 0.05);
    c.lineTo(ox + Math.cos(angle - spread) * len, Math.sin(angle - spread) * len);
    c.lineTo(ox + Math.cos(angle + spread) * len, Math.sin(angle + spread) * len);
    c.lineTo(ox + h * 0.01, -h * 0.05);
    c.fill();
  }
  c.restore();
}

// Layered flickering tongues along the bottom edge, each layer a little brighter and shorter than the last.
function flames(c, w, h, t, rise) {
  if (rise <= 0) return;
  const layers = [['#7a0a05', '#d9300a', 1, 0.0], ['#d9300a', '#ff8a14', 0.72, 1.7], ['#ff9a1e', '#ffe27a', 0.45, 3.1]];
  const tongues = Math.ceil(w / (h * 0.07));
  c.save();
  for (const [bottom, top, scale, seed] of layers) {
    const peak = h * 0.3 * rise * scale;
    const gradient = c.createLinearGradient(0, h, 0, h - peak * 1.3);
    gradient.addColorStop(0, bottom);
    gradient.addColorStop(1, top);
    c.fillStyle = gradient;
    c.beginPath();
    c.moveTo(0, h);
    for (let i = 0; i <= tongues; i++) {
      const x = (i / tongues) * w;
      const flicker = 0.55 + 0.45 * Math.sin(t * 0.011 + i * 1.9 + seed * 5) * Math.sin(t * 0.0067 + i * 0.7 + seed);
      const tipY = h - peak * (0.45 + 0.55 * rand(i * 3 + seed * 11)) * flicker;
      const dx = (w / tongues) * 0.5;
      c.quadraticCurveTo(x - dx * 0.2, h - peak * 0.3, x + Math.sin(t * 0.004 + i + seed) * dx * 0.3, tipY);
      c.quadraticCurveTo(x + dx * 0.9, h - peak * 0.25, x + dx * 2, h);
    }
    c.lineTo(w, h);
    c.closePath();
    c.fill();
  }
  c.restore();
}

// One crowd member: head, shoulders and a raised arm throwing the horns (fist plus two spikes).
function fan(c, x, y, s, lift, flip) {
  c.save();
  c.translate(x, y);
  c.scale(flip * s, s);
  c.beginPath();
  c.ellipse(0, -1.25, 0.34, 0.4, 0, 0, TAU);          // head
  c.moveTo(-0.8, 0.5);
  c.quadraticCurveTo(-0.8, -0.75, 0, -0.75);          // shoulders
  c.quadraticCurveTo(0.8, -0.75, 0.8, 0.5);
  c.closePath();
  c.fill();
  c.lineWidth = 0.24;
  c.lineCap = 'round';
  c.strokeStyle = c.fillStyle;
  c.beginPath();
  c.moveTo(0.5, -0.5);
  c.lineTo(0.78, -1.4 - lift);                        // arm
  c.stroke();
  c.beginPath();
  c.arc(0.8, -1.65 - lift, 0.24, 0, TAU);             // fist
  c.fill();
  c.beginPath();
  c.moveTo(0.64, -1.75 - lift); c.lineTo(0.56, -2.3 - lift); c.lineTo(0.78, -1.82 - lift);   // index
  c.moveTo(0.84, -1.82 - lift); c.lineTo(1.02, -2.25 - lift); c.lineTo(0.98, -1.72 - lift);  // pinky
  c.fill();
  c.restore();
}

function crowd(c, w, h, t, rise) {
  if (rise <= 0) return;
  c.save();
  c.fillStyle = '#06020a';
  for (const [size, base, shift, offset] of [[0.06, 1.03, 0.5, 0.35], [0.08, 1.1, 0, 0]]) {
    const unit = h * size, gap = unit * 1.45, count = Math.ceil(w / gap) + 1;
    for (let i = 0; i < count; i++) {
      const phase = (t - FIRE_AT) / BEAT_MS + rand(i + base * 9) * 0.12 + offset;
      const hop = Math.abs(Math.sin(Math.PI * phase)) * unit * 0.28;
      const lift = Math.sin(TAU * phase) * 0.12;
      const y = h * base + (1 - rise) * unit * 3 - hop;
      fan(c, (i + shift) * gap + rand(i) * unit * 0.2, y - unit * 0.1, unit, lift, rand(i + 5) > 0.5 ? 1 : -1);
    }
  }
  c.restore();
}

// Caption: white Impact with a black outline, fitted once to the frame width.
function drawCaption(c, f, text, alpha) {
  const { w, h, state } = f;
  if (!state.cap || state.cap.w !== w) {
    let size = h * 0.062;
    c.save();
    c.font = `900 ${size}px ${IMPACT_FONT}`;
    size = Math.min(size, size * w * 0.88 / c.measureText(text).width);
    c.restore();
    state.cap = { w, size };
  }
  const { size } = state.cap, face = faceOf(f.signals, w, h);
  // Chest height by default; if the head is low in the frame, go up under the title instead.
  const y = face && face.eyes[1] > h * 0.7 - size * 1.5 ? h * 0.3 : h * 0.7;
  c.save();
  c.globalAlpha *= alpha;
  c.font = `900 ${size}px ${IMPACT_FONT}`;
  c.textAlign = 'center';
  c.lineJoin = 'round';
  c.lineWidth = size * 0.16;
  c.strokeStyle = '#12020a';
  c.fillStyle = '#fff';
  c.shadowColor = 'rgba(255,30,60,0.8)';
  c.shadowBlur = size * 0.4;
  c.strokeText(text, w / 2, y);
  c.shadowBlur = 0;
  c.fillText(text, w / 2, y);
  c.restore();
}

export default function rockOn(c, f) {
  const { w, h, t, duration, state } = f;
  state.line ??= LINES[Math.floor(f.chance * LINES.length)];
  const out = 1 - smooth(duration - OUT_MS, duration, t);
  const dark = smooth(0, 400, t) * out;
  const fire = smooth(FIRE_AT, FIRE_AT + 600, t) * out;
  const beat = (t - FIRE_AT) / BEAT_MS;
  // Head-bang: a few pixels of smooth vertical bob plus a hair of zoom, only once the beat starts.
  const bang = smooth(FIRE_AT, FIRE_AT + 500, t) * out;
  const dy = Math.sin(TAU * beat) * h * 0.007 * bang;
  const zoom = 1.02 + 0.006 * Math.cos(TAU * beat) * bang;
  const view = ([x, y]) => [w / 2 + (x - w / 2) * zoom, h / 2 + (y - h / 2) * zoom + dy];
  const pose = () => {
    c.translate(w / 2, h / 2 + dy);
    c.scale(zoom, zoom);
    c.translate(-w / 2, -h / 2);
  };

  // Dark moody room: the camera frame dimmed and pushed towards purple, with the person added back at full light.
  c.save();
  pose();
  c.filter = `brightness(${lerp(1, 0.32, dark)}) saturate(${lerp(1, 0.7, dark)})`;
  c.drawImage(f.source, 0, 0, w, h);
  c.restore();
  c.filter = 'none';
  c.fillStyle = `rgba(40,0,70,${0.35 * dark})`;
  c.fillRect(0, 0, w, h);
  beams(c, w, h, t, dark);

  c.save();
  pose();
  c.drawImage(f.person, 0, 0, w, h);
  c.restore();
  c.filter = 'none';

  // Heat glow behind the crowd, then flames, then the crowd in front.
  if (fire > 0) {
    const glow = c.createLinearGradient(0, h, 0, h * 0.55);
    glow.addColorStop(0, `rgba(255,90,20,${0.5 * fire})`);
    glow.addColorStop(1, 'rgba(255,90,20,0)');
    c.fillStyle = glow;
    c.fillRect(0, h * 0.55, w, h * 0.45);
  }
  flames(c, w, h, t, fire);
  crowd(c, w, h, t, fire);

  // Lightning from the raised index and pinky tips, once and briefly.
  const tips = fingertips(f), bolts = clamp((t - BOLT_AT) / BOLT_MS, 0, 1);
  if (tips && bolts > 0 && bolts < 1) {
    const alpha = Math.sin(Math.PI * bolts) * 0.9, seed = Math.floor(t / 70) * 13;
    tips.forEach((tip, i) => {
      const [x, y] = view(tip);
      bolt(c, x, y, h * 0.22, seed + i * 101, alpha, Math.max(2, h * 0.006));
    });
  }

  // "ROCK ON" slams in with overshoot, shakes a little as it lands, then rides the beat.
  const slam = t - TITLE_AT;
  if (slam > 0) {
    const art = title(w, h), pop = easeOutBack(smooth(0, 320, slam));
    const shake = Math.max(0, 1 - slam / 350) * h * 0.012 * Math.sin(slam * 0.09);
    const k = pop * lerp(1, 0.001, 1 - out) * (1 + 0.025 * Math.max(0, Math.cos(TAU * beat)) * bang);
    c.save();
    c.globalAlpha = smooth(0, 120, slam) * out;
    // Slide sideways off the head if the lettering would sit on the eyes.
    const face = faceOf(f.signals, w, h), half = art.width * k / 2;
    let x = w / 2;
    if (face && face.eyes[1] < h * 0.34 && Math.abs(face.eyes[0] - x) < half + face.eyeGap * 1.5) {
      const room = face.eyes[0] < w / 2 ? w - half - face.eyeGap * 2 : half + face.eyeGap * 2;
      state.titleX = clamp(face.eyes[0] < w / 2 ? Math.max(room, x) : Math.min(room, x), half, w - half);
    }
    x = lerp(x, state.titleX ?? x, smooth(0, 300, slam));
    c.translate(x + shake, h * 0.02 + art.height / 2 * k + dy);
    c.scale(k, k);
    c.drawImage(art, -art.width / 2, -art.height / 2);
    c.restore();
  }

  drawCaption(c, f, state.line, smooth(LINE_AT, LINE_AT + 300, t) * out);
}
