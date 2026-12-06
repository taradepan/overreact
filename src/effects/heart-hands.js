// Heart Hands: the fan-cam 🫶 pose. The picture goes rosy and dreamy, a glowing heart outline draws
// itself where the two hands meet and beats twice, hearts stream up out of it, sparkles twinkle, a cute
// caption pops in, and near the end a ring of hearts bursts outward. Then everything thins out.

import { TAU, clamp, lerp, smooth, rand, easeOutBack, handsOf, dist } from './toolkit.js';

const LINES = [
  'LOVE THIS FOR US',
  'GREAT JOB TEAM',
  'THIS PR HAS MY HEART',
  'FRIDAY DEPLOY? LOVE THAT',
  'SENDING GOOD VIBES',
  'YOU ARE DOING GREAT',
  'TEAM LOVE ONLY',
  'WE LOVE A GOOD STANDUP',
  'SO PROUD OF US',
  'THANKS, YOU ARE THE BEST',
];
const FONT = '"Arial Rounded MT Bold", "Hiragino Maru Gothic ProN", Nunito, "Helvetica Neue", Arial, sans-serif';
const SHADES = [['#ff9ec4', '#ff5c9d'], ['#ff7aa8', '#e8265f'], ['#ffc2d9', '#ff7fb0'], ['#ff5470', '#c8143c'], ['#ffb3c8', '#ff6f9c']];
const DRAW_MS = 450, BEATS = [380, 700], STREAM_FROM = 300, STREAM_TO = 3500, BURST_AT = 2500;
const SPARKLE_FROM = 900, CAPTION_AT = 900, FADE_FROM = 3900;
const SMALL = 64;   // the bloom is drawn at 1/4 size, which is what makes it soft and cheap

// The classic parametric heart, in unit-ish coordinates (about 32 wide, 29 tall), y pointing down.
// Starting at the bottom tip means a partial walk draws both sides at once.
function heartPoint(a) {
  return [16 * Math.sin(a) ** 3, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) + 2.5];
}
function heartPath(c, x, y, size, from = 0, to = 1) {
  const s = size / 32, steps = 72;
  c.beginPath();
  for (let i = Math.floor(from * steps); i <= Math.ceil(to * steps); i++) {
    const [px, py] = heartPoint(Math.PI + Math.min(i, steps * to) / steps * TAU);
    if (i === Math.floor(from * steps)) c.moveTo(x + px * s, y + py * s);
    else c.lineTo(x + px * s, y + py * s);
  }
}

let sprites = null;
// Glossy hearts in a few shades, drawn once and stamped as particles.
function heartSprites() {
  if (sprites) return sprites;
  sprites = SHADES.map(([light, dark]) => {
    const canvas = document.createElement('canvas'), n = canvas.width = canvas.height = 96, g = canvas.getContext('2d');
    const fill = g.createRadialGradient(n * 0.38, n * 0.32, n * 0.04, n / 2, n / 2, n * 0.55);
    fill.addColorStop(0, light);
    fill.addColorStop(1, dark);
    heartPath(g, n / 2, n / 2, n * 0.9);
    g.fillStyle = fill;
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.beginPath();
    g.ellipse(n * 0.3, n * 0.3, n * 0.09, n * 0.055, -0.7, 0, TAU);
    g.fill();
    return canvas;
  });
  return sprites;
}

let bloom = null;

// Where the hand heart is: between two hands, on one hand, or low-centre when nothing is tracked.
// Eased so tracking jitter does not shake it, and it holds its last place if the hands are lost.
function heartSpot(f) {
  const { w, h, t, state } = f;
  const hands = handsOf(f.signals, w, h);
  let target = null;
  if (hands.length >= 2) {
    const [a, b] = hands;
    target = { x: (a.palm[0] + b.palm[0]) / 2, y: (a.palm[1] + b.palm[1]) / 2, size: clamp(dist(a.palm, b.palm) * 0.9 + (a.size + b.size) * 0.4, h * 0.16, h * 0.42) };
  } else if (hands.length === 1) {
    target = { x: hands[0].palm[0], y: hands[0].palm[1], size: clamp(hands[0].size * 2.4, h * 0.16, h * 0.42) };
  }
  if (!state.spot) state.spot = target ?? { x: w / 2, y: h * 0.6, size: h * 0.3 };
  if (target) {
    const k = 1 - Math.exp(-Math.max(0, t - (state.spotT ?? t)) / 60);
    for (const key of ['x', 'y', 'size']) state.spot[key] = lerp(state.spot[key], target[key], k);
  }
  state.spotT = t;
  return state.spot;
}

// A four-pointed twinkle, drawn additively.
function twinkle(c, x, y, r, alpha) {
  if (alpha <= 0) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = alpha;
  c.translate(x, y);
  c.fillStyle = '#ffe3ef';
  c.beginPath();
  for (let k = 0; k < 4; k++) {
    const a = k * TAU / 4;
    c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    c.lineTo(Math.cos(a + TAU / 8) * r * 0.16, Math.sin(a + TAU / 8) * r * 0.16);
  }
  c.fill();
  c.restore();
}

function stamp(c, shade, x, y, size, alpha, tilt) {
  if (alpha <= 0.01) return;
  c.globalAlpha = alpha;
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.drawImage(heartSprites()[shade], -size / 2, -size / 2, size, size);
  c.restore();
}

// The caption is sized once per run so it fits the frame at any aspect ratio.
function captionSize(c, w, h, line) {
  c.font = `800 ${h * 0.085}px ${FONT}`;
  c.letterSpacing = '0px';
  return Math.min(h * 0.085, h * 0.085 * w * 0.86 / c.measureText(line).width);
}

export default function heartHands(c, f) {
  const { w, h, t, state } = f;
  state.line ??= LINES[Math.floor(f.chance * LINES.length)];
  const fade = 1 - smooth(FADE_FROM, f.duration, t);   // thins out the extras at the end
  const grade = smooth(0, 350, t) * lerp(1, 0.55, 1 - fade);
  const spot = heartSpot(f);

  // Rosy, brighter picture, with a soft bloom from a small blurred copy.
  c.filter = `saturate(${lerp(1, 1.18, grade)}) brightness(${lerp(1, 1.06, grade)}) contrast(${lerp(1, 0.94, grade)})`;
  c.drawImage(f.source, 0, 0, w, h);
  c.filter = 'none';
  bloom = bloom ?? document.createElement('canvas');
  const bh = SMALL, bw = Math.round(SMALL * w / h);
  bloom.width = bw;
  bloom.height = bh;
  const b = bloom.getContext('2d');
  b.filter = 'brightness(1.25) saturate(1.4) blur(2px)';
  b.drawImage(f.source, 0, 0, bw, bh);
  c.save();
  c.globalCompositeOperation = 'screen';
  c.globalAlpha = 0.4 * grade;
  c.drawImage(bloom, 0, 0, w, h);
  c.globalCompositeOperation = 'soft-light';
  c.globalAlpha = 0.45 * grade;
  c.fillStyle = '#ff7eb0';
  c.fillRect(0, 0, w, h);
  c.restore();
  const vig = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) / 2);
  vig.addColorStop(0, 'rgba(120,10,60,0)');
  vig.addColorStop(1, `rgba(120,10,60,${0.38 * grade})`);
  c.fillStyle = vig;
  c.fillRect(0, 0, w, h);

  // The hand heart: draws itself, then beats twice.
  const beat = BEATS.reduce((sum, at) => sum + Math.sin(Math.PI * clamp((t - at) / 260)), 0);
  const size = spot.size * (1 + 0.1 * beat);
  const drawn = smooth(0, DRAW_MS, t);
  c.save();
  c.globalAlpha = 0.95 * (0.35 + 0.65 * fade);
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = '#ffd6e8';
  // The glow is a wide translucent stroke under the thin bright one: a canvas shadow blur is far slower.
  heartPath(c, spot.x, spot.y, size, 0, drawn);
  c.save();
  c.globalAlpha *= 0.3;
  c.strokeStyle = '#ff3d8f';
  c.lineWidth = h * (0.03 + 0.012 * beat);
  c.stroke();
  c.restore();
  c.lineWidth = Math.max(3, h * 0.008);
  c.stroke();
  if (t > DRAW_MS) {
    c.globalAlpha *= 0.16 + 0.1 * beat;
    c.fillStyle = '#ff5c9d';
    heartPath(c, spot.x, spot.y, size);
    c.fill();
  }
  c.restore();

  // Hearts streaming up out of the heart, wobbling, fading in near the top.
  for (let i = 0; i < 40; i++) {
    const born = STREAM_FROM + (STREAM_TO - STREAM_FROM) * i / 40 + rand(i) * 40, life = 1900 + rand(i + 50) * 900;
    const age = (t - born) / life;
    if (age < 0 || age > 1) continue;
    const rise = spot.y + h * 0.05 - (spot.y + h * 0.05) * 0.92 * age * (0.65 + rand(i + 9) * 0.35);
    const x = spot.x + (rand(i + 20) - 0.5) * size * 0.7 + Math.sin(age * 7 + i) * h * 0.035 + (rand(i + 70) < 0.5 ? -1 : 1) * (0.3 + rand(i + 71)) * age * h * 0.35;
    const alpha = smooth(0, 0.12, age) * (1 - smooth(0.65, 1, age)) * fade;
    stamp(c, i % SHADES.length, x, rise, h * (0.035 + rand(i + 30) * 0.05), alpha, Math.sin(age * 5 + i) * 0.35);
  }

  // The burst: a ring of hearts leaves the hand heart once.
  const burst = (t - BURST_AT) / 1100;
  if (burst > 0 && burst < 1) {
    const reach = h * 0.55 * (1 - (1 - burst) ** 3);
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TAU + rand(i + 3) * 0.2, r = reach * (0.85 + rand(i + 4) * 0.3);
      stamp(c, i % SHADES.length, spot.x + Math.cos(a) * r, spot.y + Math.sin(a) * r, h * (0.07 + 0.03 * rand(i)) * (1 - burst * 0.4), (1 - smooth(0.4, 1, burst)) * fade, a + Math.PI / 2);
    }
  }
  c.globalAlpha = 1;

  // Sparkles, anywhere in the frame, each on its own twinkle rhythm.
  for (let i = 0; i < 22; i++) {
    const phase = (t - SPARKLE_FROM) / (700 + rand(i) * 500) + rand(i + 1) * 3, local = phase - Math.floor(phase);
    const k = Math.sin(Math.PI * local);
    const seed = i * 7 + Math.floor(phase);   // a new spot each time it twinkles
    twinkle(c, w * (0.04 + 0.92 * rand(seed)), h * (0.05 + 0.9 * rand(seed + 1)), h * (0.025 + 0.03 * rand(i + 2)) * k, k * smooth(SPARKLE_FROM, SPARKLE_FROM + 300, t) * fade);
  }

  // Caption: rounded white letters in a pink outline, pops in with overshoot, along the bottom.
  const size2 = captionSize(c, w, h, state.line), pop = easeOutBack(smooth(0, 1, (t - CAPTION_AT) / 450));
  if (pop > 0) {
    c.save();
    c.globalAlpha = smooth(0, 150, t - CAPTION_AT) * (0.3 + 0.7 * fade);
    c.translate(w / 2, h - h * 0.07);
    c.rotate(-0.025);
    c.scale(pop, pop);
    c.font = `800 ${size2}px ${FONT}`;
    c.textAlign = 'center';
    c.lineJoin = 'round';
    c.lineWidth = size2 * 0.2;
    c.strokeStyle = '#ff3d85';
    c.shadowColor = 'rgba(160,0,70,0.55)';
    c.shadowBlur = size2 * 0.3;
    c.shadowOffsetY = size2 * 0.06;
    c.strokeText(state.line, 0, 0);
    c.shadowColor = 'transparent';
    c.fillStyle = '#fff';
    c.fillText(state.line, 0, 0);
    c.restore();
  }
}
