// I Can't: the burnout reaction. The colour drains to a cold blue-grey, anime gloom lines hang over
// the head, "I CAN'T." lands like a weight, a tired lowercase subtitle types itself out, and a little
// soul drifts up out of the head while the whole picture trembles.

import { smooth, rand, lerp, clamp, easeOutBack, faceOf, handsOf } from './toolkit.js';

const FONT = '"Arial Black", "Helvetica Neue", Arial, sans-serif';
const SUB_FONT = '"Helvetica Neue", Arial, sans-serif';
const NAVY = '8,16,48';

// The subtitle: one is picked per run, typed out in lowercase like a fan-edit caption.
const LINES = [
  'one more meeting and i walk into the sea',
  'it worked on my machine',
  'who scheduled this for 6pm on a friday',
  'this could have been an email',
  'per my last email',
  'prod is down. again.',
  "quick sync? it's been 50 minutes",
  'the deadline was yesterday',
  'you have 214 unread messages',
  'oh my god',
];

// Where the head is, in head widths: x and y of the eyes, and the width. The face when tracked; else the
// hands, which are over the face (close together) or on top of the head (apart); else the upper centre.
function headOf(f) {
  const { w, h } = f;
  const face = faceOf(f.signals, w, h);
  if (face) return { x: face.eyes[0], y: face.eyes[1], size: Math.max(face.width, h * 0.1) };
  const hands = handsOf(f.signals, w, h);
  if (hands.length) {
    const x = hands.reduce((sum, hand) => sum + hand.palm[0], 0) / hands.length;
    const y = hands.reduce((sum, hand) => sum + hand.palm[1], 0) / hands.length;
    const size = clamp(Math.max(...hands.map((hand) => hand.size)) * 1.9, h * 0.12, h * 0.4);
    const apart = hands.length > 1 ? Math.abs(hands[0].palm[0] - hands[1].palm[0]) : 0;
    return { x, y: apart > size ? y + size * 0.5 : y - size * 0.2, size };
  }
  return { x: w / 2, y: h * 0.36, size: h * 0.24 };
}

// The manga depression mark: ragged vertical lines over a dark blue shade, fading out by the eyes.
// Soft on every side but the line ends, so no box edge shows. Drawn once; one head width is 200 px.
let gloom = null;
function gloomSprite() {
  if (gloom) return gloom;
  const unit = 200;
  gloom = document.createElement('canvas');
  gloom.width = unit * 1.5;
  gloom.height = unit * 1.35;
  const c = gloom.getContext('2d');
  const shade = c.createLinearGradient(0, 0, 0, gloom.height);
  shade.addColorStop(0, `rgba(${NAVY},0.7)`);
  shade.addColorStop(0.5, `rgba(${NAVY},0.4)`);
  shade.addColorStop(0.85, `rgba(${NAVY},0)`);
  c.fillStyle = shade;
  c.fillRect(0, 0, gloom.width, gloom.height);
  for (let i = 0; i < 70; i++) {
    // Longer towards the middle of the head, with ragged ends.
    const across = (i + rand(i) * 0.9) / 70;
    const centre = 1 - Math.abs(across - 0.5) * 2;
    const length = gloom.height * (0.4 + 0.55 * Math.sqrt(centre) * (0.45 + 0.55 * rand(i + 50)));
    const fade = c.createLinearGradient(0, 0, 0, length);
    fade.addColorStop(0, `rgba(${NAVY},0.95)`);
    fade.addColorStop(0.75, `rgba(${NAVY},0.75)`);
    fade.addColorStop(1, `rgba(${NAVY},0)`);
    c.strokeStyle = fade;
    c.lineWidth = 1.2 + rand(i + 90) * 2.8;
    c.beginPath();
    c.moveTo(across * gloom.width, 0);
    c.lineTo(across * gloom.width, length);
    c.stroke();
  }
  // Feather the sides and the top.
  c.globalCompositeOperation = 'destination-in';
  const sides = c.createLinearGradient(0, 0, gloom.width, 0);
  sides.addColorStop(0, 'rgba(0,0,0,0)');
  sides.addColorStop(0.2, '#000');
  sides.addColorStop(0.8, '#000');
  sides.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = sides;
  c.fillRect(0, 0, gloom.width, gloom.height);
  const head = c.createLinearGradient(0, 0, 0, gloom.height * 0.2);
  head.addColorStop(0, 'rgba(0,0,0,0)');
  head.addColorStop(1, '#000');
  c.fillStyle = head;
  c.fillRect(0, 0, gloom.width, gloom.height);
  return gloom;
}

// "I CAN'T." on its own canvas, sized to fit the frame, drawn once per run.
function titleSprite(w, h) {
  const text = "I CAN'T.";
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d');
  c.font = `900 100px ${FONT}`;
  const size = Math.min(h * 0.15, (w * 0.8) / (c.measureText(text).width / 100));
  canvas.width = Math.ceil(w * 0.8 + size * 0.5);
  canvas.height = Math.ceil(size * 1.4);
  c.font = `900 ${size}px ${FONT}`;
  c.textAlign = 'center';
  c.lineJoin = 'round';
  c.shadowColor = 'rgba(0,0,0,0.6)';
  c.shadowBlur = size * 0.2;
  c.shadowOffsetY = size * 0.05;
  c.lineWidth = size * 0.12;
  c.strokeStyle = `rgb(${NAVY})`;
  c.strokeText(text, canvas.width / 2, size * 1.05);
  c.shadowColor = 'transparent';
  c.fillStyle = '#fff';
  c.fillText(text, canvas.width / 2, size * 1.05);
  return canvas;
}

// The subtitle's size and lines: one line if it reads at a decent size, else broken in two near the middle.
function subtitleLayout(c, text, w, h) {
  c.font = `500 100px ${SUB_FONT}`;
  const fit = (lines) => Math.min(h * 0.05, ...lines.map((line) => (w * 0.88) / (c.measureText(line).width / 100)));
  const single = [text];
  if (fit(single) >= h * 0.036 || !text.includes(' ')) return { lines: single, size: fit(single) };
  const middle = text.length / 2;
  const spaces = [...text.matchAll(/ /g)].map((m) => m.index);
  const cut = spaces.reduce((best, at) => (Math.abs(at - middle) < Math.abs(best - middle) ? at : best));
  const lines = [text.slice(0, cut), text.slice(cut + 1)];
  return { lines, size: fit(lines) };
}

export default function iCant(c, f) {
  const { w, h, t, duration, state } = f;
  const s = Math.min(w, h);

  // Eased head so tracking jitter does not wobble the gloom.
  const head = headOf(f);
  state.head ??= head;
  for (const key of ['x', 'y', 'size']) state.head[key] = lerp(state.head[key], head[key], 0.2);
  const { x: hx, y: hy, size: unit } = state.head;
  const top = hy - unit * 0.9;
  state.line ??= LINES[Math.floor(f.chance * LINES.length)];
  state.title ??= titleSprite(w, h);
  state.subtitle ??= subtitleLayout(c, state.line, w, h);

  // A faint, constant tremble, with one small thud as the caption lands.
  const frame = Math.floor(t / 50);
  const thud = t >= 760 ? Math.exp(-(t - 760) / 180) : 0;
  const amp = s * (0.0016 + 0.004 * thud);
  const dx = (rand(frame) * 2 - 1) * amp, dy = (rand(frame + 400) * 2 - 1) * amp;

  // Slow push-in on the head while the colour drains.
  const drain = smooth(0, 600, t);
  const zoom = 1.02 + 0.08 * smooth(0, duration, t);
  c.fillStyle = '#05080f';
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(hx + dx, hy + dy);
  c.scale(zoom, zoom);
  c.translate(-hx, -hy);

  // The room sinks darker than the person, then everything turns cold blue-grey.
  c.filter = `saturate(${lerp(1, 0.1, drain)}) brightness(${lerp(1, 0.6, drain)}) contrast(${lerp(1, 1.1, drain)})`;
  c.drawImage(f.source, 0, 0, w, h);
  c.filter = `saturate(${lerp(1, 0.2, drain)}) brightness(${lerp(1, 0.95, drain)}) contrast(${lerp(1, 1.12, drain)})`;
  c.drawImage(f.person, 0, 0, w, h);
  c.filter = 'none';
  c.globalCompositeOperation = 'multiply';
  c.globalAlpha = drain;
  c.fillStyle = '#8fa3c6';
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha = 1;

  drawGloom(c, f, state, hx, top, unit);
  drawSweat(c, t, hx, top, unit);
  drawSoul(c, t, hx, top, unit);
  c.restore();

  // A heavy vignette closing in.
  const reach = Math.hypot(w, h) / 2;
  const vignette = c.createRadialGradient(w / 2, h * 0.45, reach * lerp(0.9, 0.3, drain), w / 2, h * 0.45, reach);
  vignette.addColorStop(0, 'rgba(4,8,22,0)');
  vignette.addColorStop(1, `rgba(4,8,22,${0.9 * drain})`);
  c.fillStyle = vignette;
  c.fillRect(0, 0, w, h);

  // "I CAN'T." drops in from slightly too big and settles like a weight.
  if (t >= 700) {
    const k = easeOutBack((t - 700) / 320), scale = lerp(1.35, 1, k);
    const sprite = state.title;
    c.save();
    c.globalAlpha = smooth(700, 820, t);
    c.translate(w / 2 + dx, h * 0.74 + dy - (1 - k) * h * 0.04);
    c.scale(scale, scale);
    c.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
    c.restore();
  }
  drawSubtitle(c, f, state);
}

// The gloom lines, kept to the person so they sit on the head, not the wall behind it. They hang down
// from above the head in the first 700 ms, then sway a little.
function drawGloom(c, f, state, hx, top, unit) {
  const { w, h, t } = f;
  const drop = smooth(150, 850, t);
  if (drop <= 0) return;
  state.mask ??= document.createElement('canvas');
  const mask = state.mask;
  if (mask.width !== w || mask.height !== h) { mask.width = w; mask.height = h; }
  const m = mask.getContext('2d');
  m.globalCompositeOperation = 'copy';
  m.drawImage(f.person, 0, 0, w, h);
  m.globalCompositeOperation = 'source-in';
  const sprite = gloomSprite(), scale = unit / 200;
  const sw = sprite.width * scale, sh = sprite.height * scale;
  const x = hx - sw / 2 + Math.sin(t / 700) * unit * 0.03, y = top - unit * 0.35;
  // Revealed top-down, like the lines are being drawn down over the face.
  m.drawImage(sprite, 0, 0, sprite.width, sprite.height * drop, x, y, sw, sh * drop);
  m.globalCompositeOperation = 'source-over';
  c.drawImage(mask, 0, 0);
}

// Anime sweat drops beside the head, each sliding slowly down and fading.
const DROPS = [[2400, 0.62, 0.35, 1], [2800, -0.6, 0.2, 0.8], [3300, 0.7, 0.05, 0.7]];
function drawSweat(c, t, hx, top, unit) {
  for (const [at, side, from, scale] of DROPS) {
    if (t < at) continue;
    const life = (t - at) / 2000;
    if (life > 1) continue;
    const r = unit * 0.085 * scale * lerp(0.4, 1, easeOutBack(life * 5));
    const x = hx + side * unit, y = top + unit * (from + 0.25 * smooth(0, 1, life));
    c.save();
    c.globalAlpha = 1 - smooth(0.7, 1, life);
    c.translate(x, y);
    c.beginPath();
    c.moveTo(0, -r * 2.2);
    c.quadraticCurveTo(r * 1.1, -r * 0.6, r, 0);
    c.arc(0, 0, r, 0, Math.PI);
    c.quadraticCurveTo(-r * 1.1, -r * 0.6, 0, -r * 2.2);
    c.fillStyle = '#cfe8ff';
    c.fill();
    c.lineWidth = Math.max(1.5, r * 0.18);
    c.strokeStyle = `rgb(${NAVY})`;
    c.stroke();
    c.fillStyle = '#fff';
    c.beginPath();
    c.ellipse(-r * 0.35, -r * 0.2, r * 0.18, r * 0.35, 0.3, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
}

// The soul leaving the body: a pale wisp with sleepy eyes floats up out of the top of the head,
// its tail still trailing back down to it.
function drawSoul(c, t, hx, top, unit) {
  const start = 2500;
  if (t < start) return;
  const rise = smooth(start, start + 2800, t), appear = smooth(start, start + 500, t);
  const r = unit * 0.26;
  // Rises as far as it can while staying inside the frame.
  const room = Math.max(top - r * 2.8, 0);
  const x = hx + Math.sin((t - start) / 450) * unit * 0.12 + rise * unit * 0.2;
  const y = top - r * 0.4 - Math.min(unit * 1.3, room) * rise - r * appear;
  const tipX = lerp(hx, x, 0.5) + Math.sin((t - start) / 300) * r * 0.5;
  const tipY = Math.min(top, y + r * 3.2);
  c.save();
  c.globalAlpha = 0.85 * appear;
  c.shadowColor = 'rgba(200,225,255,0.9)';
  c.shadowBlur = r * 0.8;
  c.fillStyle = 'rgba(236,244,255,0.85)';
  c.beginPath();
  c.arc(x, y, r, Math.PI * 0.85, Math.PI * 2.15);
  c.quadraticCurveTo(x + r * 0.9, lerp(y, tipY, 0.6), tipX, tipY);
  c.quadraticCurveTo(x - r * 0.6, lerp(y, tipY, 0.5), x - r * Math.cos(Math.PI * 0.15), y + r * Math.sin(Math.PI * 0.15));
  c.fill();
  // Closed, drooping eyes: two little downward arcs.
  c.shadowColor = 'transparent';
  c.strokeStyle = `rgba(${NAVY},0.8)`;
  c.lineWidth = Math.max(1.5, r * 0.09);
  c.lineCap = 'round';
  for (const side of [-1, 1]) {
    c.beginPath();
    c.arc(x + side * r * 0.35, y - r * 0.05, r * 0.15, Math.PI * 0.15, Math.PI * 0.85);
    c.stroke();
  }
  c.restore();
}

// The subtitle types itself out from 1.8 s, a letter every 45 ms, with a caret while it types.
function drawSubtitle(c, f, state) {
  const { w, h, t } = f;
  const start = 1800;
  if (t < start) return;
  const { lines, size } = state.subtitle;
  let shown = Math.floor((t - start) / 45);
  const typing = shown < lines.join(' ').length;
  c.save();
  c.font = `500 ${size}px ${SUB_FONT}`;
  c.textAlign = 'left';
  c.lineJoin = 'round';
  c.lineWidth = size * 0.16;
  c.strokeStyle = 'rgba(0,0,0,0.85)';
  c.fillStyle = '#fff';
  const bottom = h * 0.95 - (lines.length - 1) * size * 1.2;
  lines.forEach((line, i) => {
    const part = line.slice(0, Math.max(shown, 0));
    const here = typing && shown >= 0 && shown <= line.length;
    shown -= line.length + 1;
    // Laid out from the full line's left edge, so the text does not slide while it types.
    const x = (w - c.measureText(line).width) / 2, y = bottom + i * size * 1.2;
    c.strokeText(part, x, y);
    c.fillText(part, x, y);
    if (here) {
      const caret = x + c.measureText(part).width + size * 0.08;
      c.fillRect(caret, y - size * 0.8, size * 0.08, size * 0.95);
    }
  });
  c.restore();
}
