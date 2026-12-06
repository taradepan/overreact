// Salute: the 🫡 "o7" farewell. The picture goes sepia and solemn with a slow push-in and god rays
// behind the person, a big 🫡 and "o7" rise into the corner away from the saluting hand, "IT HAS BEEN
// AN HONOUR" fades up in spaced serif capitals, a second line is picked per run, and a key cap marked F
// is pressed to pay respects. A few petals of light drift down; everything eases back at the end.

import { TAU, clamp, lerp, smooth, rand, easeOutBack, faceOf, handsOf } from './toolkit.js';

const LINES = [
  'TO THE BUILD THAT ALMOST PASSED',
  'FAREWELL, FRIDAY AFTERNOON',
  'REST WELL, LEGACY CODE',
  'GODSPEED, PROD SERVER',
  'TO THE MEETING THAT WAS AN EMAIL',
  'WE WILL REMEMBER THE WIFI',
  'SO LONG, SPRINT BACKLOG',
  'FAREWELL, UNSAVED DOCUMENT',
  'TO THE LAST SLICE OF CAKE',
  'GONE BUT NOT FORGOTTEN: THE DEMO',
];
const SERIF = 'Georgia, "Times New Roman", serif';
const MONO = '"SF Mono", Menlo, Consolas, "Courier New", monospace';
const EMOJI_AT = 300, MAIN_AT = 900, LINE_AT = 1800, KEY_AT = 1900, PRESS_AT = 2600, FADE_MS = 600;
const PETALS = 16;

let salutingFace = null;
// The 🫡 drawn once, since emoji text is slow to rasterise every frame.
function emoji() {
  if (salutingFace) return salutingFace;
  salutingFace = document.createElement('canvas');
  salutingFace.width = salutingFace.height = 200;
  const g = salutingFace.getContext('2d');
  g.font = '160px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('🫡', 100, 110);
  return salutingFace;
}

// Which side of the frame the saluting hand is on: the hand whose index tip is nearest the eyes
// (or, with no face, the highest hand). 0 when no hand is tracked.
function handSide(f, face) {
  const hands = handsOf(f.signals, f.w, f.h);
  if (!hands.length) return 0;
  const key = (hand) => face ? Math.hypot(hand.points[8][0] - face.eyes[0], hand.points[8][1] - face.eyes[1]) : hand.points[8][1];
  const hand = hands.reduce((a, b) => (key(b) < key(a) ? b : a));
  return hand.palm[0] < (face ? face.eyes[0] : f.w / 2) ? -1 : 1;
}

// Text sizes depend only on the frame and the chosen line, so measure once per run.
function layout(c, w, h, line) {
  const fit = (size, weight, spacing, text, maxW) => {
    c.font = `${weight} ${size}px ${SERIF}`;
    c.letterSpacing = `${spacing * size}px`;
    const width = c.measureText(text).width;
    c.letterSpacing = '0px';
    return width > maxW ? size * maxW / width : size;
  };
  const main = fit(h * 0.075, 700, 0.12, 'IT HAS BEEN AN HONOUR', w * 0.86);
  const small = fit(h * 0.04, 600, 0.1, line, w * 0.86);
  const respects = fit(h * 0.032, 600, 0.12, 'PRESS F TO PAY RESPECTS', w * 0.5);
  c.font = `600 ${respects}px ${SERIF}`;
  c.letterSpacing = `${0.12 * respects}px`;
  const respectsW = c.measureText('PRESS F TO PAY RESPECTS').width;
  c.letterSpacing = '0px';
  return { w, h, main, small, respects, respectsW };
}

function spacedText(c, text, x, y, size, weight, spacing, colour, alpha) {
  if (alpha <= 0) return;
  c.save();
  c.font = `${weight} ${size}px ${SERIF}`;
  c.letterSpacing = `${spacing * size}px`;
  c.textAlign = 'center';
  c.fillStyle = colour;
  c.globalAlpha = alpha;
  c.shadowColor = 'rgba(30,15,0,0.85)';
  c.shadowBlur = size * 0.3;
  c.shadowOffsetY = size * 0.05;
  c.fillText(text, x + spacing * size / 2, y);
  c.restore();
}

// Soft shafts of warm light fanning down from a point above the frame.
function rays(c, w, h, ox, t, alpha) {
  const oy = -h * 0.12, reach = h * 1.25;
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) {
    const spread = (i - 3) * 0.17 + (rand(i + 5) - 0.5) * 0.06 + Math.sin(t / 2600 + i * 1.7) * 0.012;
    const half = 0.035 + rand(i) * 0.03;
    const a = Math.PI / 2 + spread;
    const grad = c.createLinearGradient(ox, oy, ox + Math.cos(a) * reach, oy + Math.sin(a) * reach);
    grad.addColorStop(0, `rgba(255,224,150,${0.5 * alpha * (0.6 + 0.4 * rand(i + 9))})`);
    grad.addColorStop(1, 'rgba(255,224,150,0)');
    c.fillStyle = grad;
    c.beginPath();
    c.moveTo(ox, oy);
    c.lineTo(ox + Math.cos(a - half) * reach * 1.3, oy + Math.sin(a - half) * reach * 1.3);
    c.lineTo(ox + Math.cos(a + half) * reach * 1.3, oy + Math.sin(a + half) * reach * 1.3);
    c.fill();
  }
  c.restore();
}

// A few slow petals of warm light drifting down and swaying.
function petals(c, w, h, t, alpha) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < PETALS; i++) {
    const period = 7000 + rand(i + 20) * 4000, phase = rand(i + 40);
    const p = ((t / period + phase) % 1);
    const x = rand(i + 60) * w + Math.sin(t / 1100 + i) * h * 0.03;
    const y = lerp(-h * 0.05, h * 1.05, p);
    const r = h * (0.006 + rand(i + 80) * 0.007);
    c.globalAlpha = alpha * 0.55 * Math.sin(Math.PI * p);
    c.fillStyle = '#ffe6a8';
    // A wider, fainter copy underneath stands in for a glow: shadowBlur on every petal is slow.
    c.beginPath();
    c.ellipse(x, y, r * 2.2, r * 1.4, t / 900 + i, 0, TAU);
    c.globalAlpha *= 0.25;
    c.fill();
    c.globalAlpha /= 0.25;
    c.beginPath();
    c.ellipse(x, y, r, r * 0.6, t / 900 + i, 0, TAU);
    c.fill();
  }
  c.restore();
}

// A keyboard key cap that sinks when pressed (0 up, 1 fully down); x, y is its centre.
function keyCap(c, x, y, size, press, alpha) {
  const depth = size * 0.1, sink = depth * 0.8 * press, r = size * 0.16;
  c.save();
  c.globalAlpha = alpha;
  c.translate(x - size / 2, y - size / 2);
  c.fillStyle = '#4a3f33';
  c.beginPath();
  c.roundRect(0, depth - sink, size, size, r);
  c.fill();
  c.fillStyle = '#f4ecdc';
  c.shadowColor = 'rgba(0,0,0,0.5)';
  c.shadowBlur = size * 0.15;
  c.beginPath();
  c.roundRect(0, sink, size, size - depth, r);
  c.fill();
  c.shadowColor = 'transparent';
  c.fillStyle = '#2a2118';
  c.font = `700 ${size * 0.55}px ${SERIF}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('F', size / 2, sink + (size - depth) / 2 + size * 0.03);
  c.restore();
}

export default function salute(c, f) {
  const { w, h, t, duration, state } = f;
  state.line ??= LINES[Math.floor(f.chance * LINES.length)];
  emoji();   // rasterise now, under the fade-in, not when it rises
  if (!state.layout || state.layout.w !== w || state.layout.h !== h) state.layout = layout(c, w, h, state.line);
  const L = state.layout;
  const face = faceOf(f.signals, w, h);
  const side = handSide(f, face);
  const ease = 1 - smooth(duration - FADE_MS, duration, t);

  // A slow dignified push toward the face, graded warm and slightly flat.
  const ax = clamp(face ? face.eyes[0] : w / 2, 0, w), ay = clamp(face ? face.eyes[1] : h * 0.4, 0, h);
  const zoom = 1 + 0.08 * smooth(0, duration, t) * ease;
  const draw = (image) => {
    c.save();
    c.translate(ax, ay);
    c.scale(zoom, zoom);
    c.translate(-ax, -ay);
    c.drawImage(image, 0, 0, w, h);
    c.restore();
  };
  draw(f.source);

  // Light from above sits behind the person, so redraw them over the rays.
  const lightIn = smooth(0, 700, t) * ease;
  rays(c, w, h, face ? lerp(w / 2, face.eyes[0], 0.6) : w / 2, t, lightIn);
  draw(f.person);

  // Grading as a colour overlay rather than a canvas filter: a filter on two full-frame draws is slow.
  const grade = smooth(0, 500, t) * ease;
  c.save();
  c.globalCompositeOperation = 'color';
  c.globalAlpha = 0.55 * grade;
  c.fillStyle = '#b08440';
  c.fillRect(0, 0, w, h);
  c.restore();

  const vig = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) / 2);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, `rgba(20,8,0,${0.5 * smooth(0, 500, t) * ease})`);
  c.fillStyle = vig;
  c.fillRect(0, 0, w, h);

  petals(c, w, h, t, smooth(600, 1400, t) * ease);

  // The 🫡 rises into the upper corner away from the saluting hand, and "o7" sits beside it.
  const size = h * 0.2, pad = h * 0.04;
  const corner = side > 0 ? -1 : 1;   // -1 left, 1 right
  const rise = smooth(EMOJI_AT, EMOJI_AT + 600, t);
  const ex = corner < 0 ? pad + size / 2 : w - pad - size / 2;
  const ey = pad + size / 2 + (1 - rise) * h * 0.12;
  const pop = easeOutBack(smooth(EMOJI_AT, EMOJI_AT + 450, t)) * ease;
  if (pop > 0) {
    c.save();
    c.globalAlpha = clamp(rise * 2);
    c.translate(ex, ey);
    c.scale(pop, pop);
    c.drawImage(emoji(), -size / 2, -size / 2, size, size);
    c.restore();
    c.save();
    c.globalAlpha = clamp(rise * 2) * ease;
    c.font = `700 ${h * 0.065}px ${MONO}`;
    c.textAlign = corner < 0 ? 'left' : 'right';
    c.fillStyle = '#fff3d6';
    c.shadowColor = 'rgba(30,15,0,0.85)';
    c.shadowBlur = h * 0.02;
    c.fillText('o7', ex - corner * (size / 2 + h * 0.02), ey + h * 0.022);
    c.restore();
  }

  // Main caption in the lower third, with the picked line under it.
  const cx = w / 2, mainY = h * 0.755, lineY = mainY + L.small * 1.9;
  const mainA = smooth(MAIN_AT, MAIN_AT + 600, t) * ease;
  spacedText(c, 'IT HAS BEEN AN HONOUR', cx, mainY + (1 - mainA) * h * 0.012, L.main, 700, 0.12, '#fff1d0', mainA);
  const lineA = smooth(LINE_AT, LINE_AT + 500, t) * ease;
  spacedText(c, state.line, cx, lineY, L.small, 600, 0.1, '#ffe2a6', lineA);

  // The key cap and its small text, pressed once.
  const keyA = smooth(KEY_AT, KEY_AT + 400, t) * ease;
  if (keyA > 0) {
    const key = h * 0.07, gap = key * 0.4, keyY = h * 0.925 - key / 2;
    const left = cx - (key + gap + L.respectsW) / 2;
    const press = Math.sin(Math.PI * clamp((t - PRESS_AT) / 260));
    keyCap(c, left + key / 2, keyY, key, press, keyA);
    c.save();
    c.textAlign = 'left';
    spacedText(c, 'PRESS F TO PAY RESPECTS', left + key + gap + L.respectsW / 2, keyY + L.respects * 0.3, L.respects, 600, 0.12, '#fff1d0', keyA);
    c.restore();
  }
}
