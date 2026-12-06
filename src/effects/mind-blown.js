// Mind Blown: one white flash and a zoom punch as the hands burst away from the head, a shockwave and
// debris thrown from the top of the skull, the room dissolving into a slowly swirling nebula behind the
// person, "MIND = BLOWN" slamming in low in the frame, and a wisp of smoke rising from the head.

import { TAU, smooth, clamp, lerp, rand, easeOutBack, layer, faceOf, cover, IMPACT_FONT } from './toolkit.js';

const FLASH = 130;          // the only flash; everything after it changes slowly
const SPACE_IN = 250;       // the room starts giving way to space
const SPACE_FULL = 1100;
const TITLE_AT = 650;       // the lettering slams in
const SMOKE_AT = 2300;
const DEBRIS_LIFE = 2400;
const SUBTITLES = [
  'wait, that actually works',
  'the meeting could have been an email',
  'it was a typo all along',
  'so that is why it was failing',
  'I have so many questions now',
];
const DEBRIS = 30;
const SPRITE = 96;
const EMOJI = ['\u{1F4A1}', '❓', '❗', '✨'];

let sprites = null;
// The emoji debris, rasterised once into one strip: emoji text is far too slow to draw every frame.
function emojiSprites() {
  if (sprites) return sprites;
  sprites = layer(SPRITE * EMOJI.length, SPRITE);
  const s = sprites.getContext('2d');
  s.font = `${SPRITE * 0.8}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  s.textAlign = 'center';
  s.textBaseline = 'middle';
  EMOJI.forEach((e, i) => s.fillText(e, SPRITE * (i + 0.5), SPRITE / 2 + SPRITE * 0.04));
  return sprites;
}

let smokePuff = null;
// A soft grey blob, drawn once and stamped for the smoke.
function puffSprite() {
  if (smokePuff) return smokePuff;
  smokePuff = layer(64, 64);
  const s = smokePuff.getContext('2d'), g = s.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(235,225,255,0.9)');
  g.addColorStop(1, 'rgba(235,225,255,0)');
  s.fillStyle = g;
  s.fillRect(0, 0, 64, 64);
  return smokePuff;
}

// Two layers of deep space, painted once and rotated against each other every frame for the swirl:
// a soft nebula and a field of stars. They are square and large enough to cover the frame at any angle.
function space(f) {
  const size = Math.ceil(Math.hypot(f.w, f.h));
  if (f.state.space?.size === size) return f.state.space;
  const nebula = layer(size >> 1, size >> 1), n = nebula.getContext('2d'), half = size >> 1;
  n.fillStyle = '#070824';
  n.fillRect(0, 0, half, half);
  n.globalCompositeOperation = 'lighter';
  const blobs = [[0.3, 0.35, 0.55, '90,40,200'], [0.72, 0.3, 0.45, '30,90,220'], [0.55, 0.75, 0.5, '170,40,190'], [0.2, 0.8, 0.35, '40,60,190']];
  for (const [x, y, r, rgb] of blobs) {
    const g = n.createRadialGradient(x * half, y * half, 0, x * half, y * half, r * half);
    g.addColorStop(0, `rgba(${rgb},0.75)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    n.fillStyle = g;
    n.fillRect(0, 0, half, half);
  }
  const stars = layer(size, size), s = stars.getContext('2d');
  for (let i = 0; i < 260; i++) {
    const x = rand(i * 3 + 1) * size, y = rand(i * 3 + 2) * size, big = rand(i * 3 + 3);
    const r = (0.6 + big * big * 2.2) * size / 1400 * 1.6;
    s.fillStyle = `rgba(255,255,${230 + Math.floor(big * 25)},${0.5 + big * 0.5})`;
    s.beginPath(); s.arc(x, y, r, 0, TAU); s.fill();
  }
  return (f.state.space = { size, nebula, stars });
}

// Where the explosion starts: just above the top of the head, or 50 % across and 30 % down if untracked.
function headTop(f) {
  const face = faceOf(f.signals, f.w, f.h);
  if (!face) return { x: f.w * 0.5, y: f.h * 0.3, r: f.h * 0.14 };
  const up = face.eyeGap * 1.7;
  return {
    x: face.eyes[0] + Math.sin(face.angle) * up,
    y: face.eyes[1] - Math.cos(face.angle) * up,
    r: clamp(face.eyeGap * 1.6, f.h * 0.07, f.h * 0.3),
  };
}

// The room dissolves into the swirling nebula: drawn over the camera, under the person.
function drawSpace(c, f, amount) {
  const { w, h, t } = f, sp = space(f);
  c.save();
  c.globalAlpha = amount * 0.92;
  c.translate(w / 2, h / 2);
  c.rotate(t / 9000);
  c.scale(2, 2);
  c.drawImage(sp.nebula, -sp.nebula.width / 2, -sp.nebula.height / 2);
  c.restore();
  c.save();
  c.globalAlpha = amount;
  c.translate(w / 2, h / 2);
  c.rotate(-t / 6500);
  c.drawImage(sp.stars, -sp.size / 2, -sp.size / 2);
  c.restore();
}

// A five-pointed star centred on the origin.
function starPath(c, r) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.45 : r;
    c.lineTo(Math.cos(i * TAU / 10 - TAU / 4) * rr, Math.sin(i * TAU / 10 - TAU / 4) * rr);
  }
  c.closePath();
}

// A ring of light that expands from the burst and thins as it goes.
function shockwave(c, o, t, s) {
  for (const [delay, width] of [[0, 0.05], [160, 0.025]]) {
    const k = clamp((t - delay) / 1000);
    if (k <= 0 || k >= 1) continue;
    const r = s * 2.4 * (1 - (1 - k) ** 3);
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = `rgba(255,${Math.round(lerp(255, 160, k))},${Math.round(lerp(255, 255, k))},${(1 - k) * 0.9})`;
    c.lineWidth = s * width * (1 - k * 0.7);
    c.beginPath(); c.arc(o.x, o.y, r, 0, TAU); c.stroke();
    c.restore();
  }
}

// Stars, shards and emoji flung up and out in an arc that gravity then bends back down.
function debris(c, o, t, s) {
  if (t > DEBRIS_LIFE) return;
  const strip = emojiSprites();
  for (let i = 0; i < DEBRIS; i++) {
    const angle = -TAU / 4 + (rand(i + 40) - 0.5) * TAU * 0.6;
    const speed = s * (0.9 + rand(i + 80) * 1.5);
    const sec = t / 1000;
    const x = o.x + Math.cos(angle) * speed * sec * (1.1 - sec * 0.1);
    const y = o.y + Math.sin(angle) * speed * sec + s * 0.9 * sec * sec;
    const alpha = 1 - smooth(DEBRIS_LIFE * 0.6, DEBRIS_LIFE, t);
    const size = s * (0.05 + rand(i + 120) * 0.07);
    const spin = (rand(i + 160) - 0.5) * 8 * sec;
    c.save();
    c.globalAlpha = alpha;
    c.translate(x, y);
    c.rotate(spin);
    const kind = i % 6;
    if (kind < 2) {
      c.drawImage(strip, (i >> 1 & 3) * SPRITE, 0, SPRITE, SPRITE, -size * 1.4, -size * 1.4, size * 2.8, size * 2.8);
    } else if (kind < 4) {
      starPath(c, size);
      c.fillStyle = i % 2 ? '#ffe36b' : '#ff9bf0';
      c.fill();
    } else {
      c.beginPath();
      c.moveTo(-size * 0.3, -size); c.lineTo(size * 0.5, 0); c.lineTo(-size * 0.2, size); c.lineTo(-size * 0.5, 0.1 * size);
      c.closePath();
      c.fillStyle = i % 2 ? '#8fd8ff' : '#fff';
      c.fill();
    }
    c.restore();
  }
}

// Smoke curling up from the top of the head, each puff drifting and swelling as it rises.
function smoke(c, o, t, s) {
  if (t < SMOKE_AT) return;
  const puff = puffSprite(), life = 1800;
  for (let i = 0; i < 7; i++) {
    const age = ((t - SMOKE_AT) - i * 450) % life;
    if (t - SMOKE_AT - i * 450 < 0 || age < 0) continue;
    const k = age / life;
    const x = o.x + Math.sin(k * 5 + i) * s * 0.18 * k + (rand(i + 7) - 0.5) * s * 0.1;
    const y = o.y - s * (0.1 + k * 1.1);
    const r = s * (0.16 + k * 0.34);
    c.globalAlpha = Math.sin(k * Math.PI) * 0.85 * smooth(SMOKE_AT, SMOKE_AT + 600, t);
    c.drawImage(puff, x - r, y - r, r * 2, r * 2);
  }
  c.globalAlpha = 1;
}

// "MIND = BLOWN" in chunky letters that slam in, then the work-safe subtitle beneath it.
function lettering(c, f) {
  const { w, h, t } = f;
  const k = t - TITLE_AT;
  if (k < 0) return;
  const text = 'MIND = BLOWN';
  let size = h * 0.17;
  c.font = `900 ${size}px ${IMPACT_FONT}`;
  size = Math.min(size, size * (w * 0.84) / c.measureText(text).width);
  const pop = easeOutBack(k / 260);
  const shake = k < 400 ? Math.sin(k / 22) * (1 - k / 400) * h * 0.008 : 0;
  const x = w / 2 + shake, y = h * 0.86;
  c.save();
  c.globalAlpha = clamp(k / 120);
  c.translate(x, y - size * 0.35);
  c.scale(pop, pop);
  c.translate(0, size * 0.35);
  c.font = `900 ${size}px ${IMPACT_FONT}`;
  c.textAlign = 'center';
  c.lineJoin = 'round';
  c.lineWidth = size * 0.16;
  c.strokeStyle = '#1a0a3a';
  c.strokeText(text, 0, 0);
  const g = c.createLinearGradient(0, -size * 0.8, 0, 0);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(1, '#ffd84a');
  c.fillStyle = g;
  c.fillText(text, 0, 0);
  c.restore();

  const sub = f.state.subtitle;
  const subSize = h * 0.06;
  c.save();
  c.globalAlpha = smooth(TITLE_AT + 500, TITLE_AT + 900, t);
  c.font = `700 ${subSize}px "Helvetica Neue", Arial, sans-serif`;
  const sw = c.measureText(sub).width, y2 = h * 0.86 + h * 0.08;
  const shrink = Math.min(1, (w * 0.86) / sw);
  c.translate(w / 2, y2);
  c.scale(shrink, shrink);
  c.textAlign = 'center';
  c.lineJoin = 'round';
  c.lineWidth = subSize * 0.22;
  c.strokeStyle = 'rgba(10,5,35,0.9)';
  c.strokeText(sub, 0, 0);
  c.fillStyle = '#fff';
  c.fillText(sub, 0, 0);
  c.restore();
}

export default function mindBlown(c, f) {
  const { w, h, t } = f;
  f.state.subtitle ??= SUBTITLES[Math.floor(f.chance * SUBTITLES.length)];
  const o = headTop(f), s = h * 0.5;

  // Zoom punch: the picture jumps in and settles back, centred on the burst.
  const punch = 1 + 0.07 * Math.exp(-t / 140) * (1 - smooth(0, 20, -t));
  c.save();
  c.translate(o.x, o.y);
  c.scale(punch, punch);
  c.translate(-o.x, -o.y);

  cover(c, f.source, w, h);
  const spaceAmount = smooth(SPACE_IN, SPACE_FULL, t);
  if (spaceAmount > 0) drawSpace(c, f, spaceAmount);

  shockwave(c, o, t, s);
  debris(c, o, t, s);

  // The person stays in front, lifted off the nebula by a violet glow.
  c.save();
  c.shadowColor = `rgba(150,110,255,${0.8 * spaceAmount})`;
  c.shadowBlur = h * 0.025;
  c.drawImage(f.person, 0, 0, w, h);
  c.restore();

  smoke(c, o, t, s);
  c.restore();

  lettering(c, f);

  // The single flash, gone in 130 ms.
  if (t < FLASH) {
    c.fillStyle = `rgba(255,255,255,${0.9 * (1 - t / FLASH) ** 1.5})`;
    c.fillRect(0, 0, w, h);
  }
}
