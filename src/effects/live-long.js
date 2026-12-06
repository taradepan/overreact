// Live Long and Prosper: the split-finger salute. The room becomes deep space, the stars stretch into warp
// streaks from behind the head, a pale-blue sci-fi title fades up with a 🖖, one golden teleport shimmer
// rises through the person, and a "ship computer" status line types out. Then space fades back to the room.
// Nothing here copies any franchise art: it is a starfield, streaks, a shimmer and lettering.

import { TAU, clamp, lerp, smooth, rand, layer, silhouette, faceOf } from './toolkit.js';

const LINES = [
  "CAPTAIN'S LOG: MEETING ON SCHEDULE",
  'FASCINATING.',
  'BEAMING UP TO THE NEXT CALL',
  'LOGIC DICTATES WE SHIP IT',
  'WARP SPEED TO THE WEEKEND',
  'ALL SYSTEMS NOMINAL',
  'COFFEE LEVELS: CRITICAL',
  'RESISTANCE IS FUTILE. SO IS THIS AGENDA',
  'ENGAGE.',
  'SCANNING FOR ACTION ITEMS',
];
const TITLE = 'LIVE LONG AND PROSPER';
const TITLE_FONT = '"Avenir Next", Futura, "Century Gothic", "Helvetica Neue", Arial, sans-serif';
const MONO_FONT = '"SF Mono", Menlo, Consolas, "Courier New", monospace';
const STARS = 170;
const WARP_FROM = 300, WARP_TO = 1500, SETTLE_TO = 2500;
const TITLE_AT = 600, LINE_AT = 2200, CHAR_MS = 38;
const SHIMMER_FROM = 1800, SHIMMER_TO = 3200, FADE_OUT = 600;

let emoji = null;
// The 🖖 drawn once, since emoji text is slow to rasterise every frame.
function salute() {
  if (emoji) return emoji;
  emoji = document.createElement('canvas');
  emoji.width = emoji.height = 160;
  const g = emoji.getContext('2d');
  g.font = '128px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('🖖', 80, 88);
  return emoji;
}

// Area under smooth(a, b, x) from time 0 to t: the distance the stars have travelled, so speeding up never
// makes them jump.
function travelled(a, b, t) {
  const x = clamp((t - a) / (b - a));
  return (b - a) * (x ** 3 - x ** 4 / 2) + Math.max(0, t - b);
}

// Stars drift outward from the origin, then stretch into streaks as the warp speed rises and settles.
function starfield(c, w, h, t, ox, oy, alpha) {
  const reach = Math.hypot(Math.max(ox, w - ox), Math.max(oy, h - oy));
  const speed = smooth(WARP_FROM, WARP_TO, t) - 0.3 * smooth(WARP_TO, SETTLE_TO, t);
  const dist = 0.00005 * t + 0.0022 * (travelled(WARP_FROM, WARP_TO, t) - 0.3 * travelled(WARP_TO, SETTLE_TO, t));
  const radius = (u) => Math.max(0, u) ** 1.7 * reach;
  c.save();
  c.globalAlpha = alpha;
  c.lineCap = 'round';
  for (let i = 0; i < STARS; i++) {
    const angle = rand(i * 3) * TAU, depth = 0.35 + 0.65 * rand(i * 3 + 1);
    const u = (rand(i * 3 + 2) + dist * depth) % 1;
    const head = radius(u), tail = radius(u - (0.015 + 0.34 * speed) * depth);
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const bright = clamp(0.25 + u * 1.2) * (0.55 + 0.45 * depth);
    c.strokeStyle = `rgba(${200 + 55 * depth | 0},${220 + 35 * depth | 0},255,${bright})`;
    c.lineWidth = Math.max(1, h * 0.0022 * (0.5 + depth + u));
    c.beginPath();
    c.moveTo(ox + cos * tail, oy + sin * tail);
    c.lineTo(ox + cos * head, oy + sin * head);
    c.stroke();
  }
  c.restore();
}

// Title and status sizes depend only on the frame and the chosen line, so work them out once per run.
function textLayout(c, w, h, line) {
  const measure = (font, spacing, text) => { c.font = font; c.letterSpacing = `${spacing}px`; return c.measureText(text).width; };
  let title = h * 0.058;
  const fit = (size) => measure(`300 ${size}px ${TITLE_FONT}`, size * 0.32, TITLE);
  title = Math.min(title, title * w * 0.88 / fit(title));
  let status = h * 0.03;
  const fitStatus = (size) => measure(`500 ${size}px ${MONO_FONT}`, size * 0.08, line);
  status = Math.min(status, status * w * 0.88 / fitStatus(status));
  c.letterSpacing = '0px';
  return { w, title, status, titleW: fit(title), statusW: fitStatus(status) };
}

// One pass of golden-white light with sparkling particles, drawn to a scratch layer and masked to the person.
function shimmer(c, f, band, glow) {
  const { w, h, t, person } = f;
  const progress = smooth(SHIMMER_FROM, SHIMMER_TO, t);
  const cy = lerp(h * 1.08, -h * 0.12, progress), bandH = h * 0.26;
  const fade = Math.sin(Math.PI * clamp((t - SHIMMER_FROM) / (SHIMMER_TO - SHIMMER_FROM)));
  const g = band.getContext('2d');
  g.globalCompositeOperation = 'source-over';
  const light = g.createLinearGradient(0, cy - bandH, 0, cy + bandH * 0.4);
  light.addColorStop(0, 'rgba(255,235,170,0)');
  // Kept soft: at full strength the band bleaches a face to white as it passes.
  light.addColorStop(0.7, 'rgba(255,236,180,0.3)');
  light.addColorStop(0.92, 'rgba(255,255,245,0.5)');
  light.addColorStop(1, 'rgba(255,255,245,0)');
  g.fillStyle = light;
  g.fillRect(0, cy - bandH, w, bandH * 1.4);
  // Sparkles: thin vertical streaks that trail below the leading edge and twinkle.
  for (let i = 0; i < 110; i++) {
    const x = rand(i * 5 + 40) * w, lag = rand(i * 5 + 41) * bandH * 1.6, len = h * (0.02 + 0.06 * rand(i * 5 + 42));
    const y = cy + lag - bandH * 0.3;
    const twinkle = 0.5 + 0.5 * Math.sin(t * 0.02 + i * 2.1);
    g.fillStyle = `rgba(255,${230 + 25 * rand(i) | 0},${170 + 60 * rand(i + 9) | 0},${(1 - lag / (bandH * 1.6)) * twinkle})`;
    g.fillRect(x, y, Math.max(1.5, h * 0.003), len);
    g.fillRect(x - h * 0.004, y + len * 0.5, h * 0.011, Math.max(1.5, h * 0.003));
  }
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(person, 0, 0);
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = fade * 0.5;
  c.drawImage(band, 0, 0);
  // A wide blurred second pass gives the soft glow without a per-pixel loop.
  c.filter = `blur(${h * 0.012}px)`;
  c.globalAlpha = fade * 0.2;
  c.drawImage(band, 0, 0);
  c.restore();
  c.filter = 'none';
}

export default function liveLong(c, f) {
  const { w, h, t, duration, state, person } = f;
  state.line ??= LINES[Math.floor(f.chance * LINES.length)];
  state.band = layer(w, h, state.band);
  state.rim ??= layer(w, h);
  state.tint = layer(w, h, state.tint);
  salute();   // rasterise now, under the fade-in

  // The warp point sits behind the head, eased so tracking jitter does not shake the streaks.
  const face = faceOf(f.signals, w, h);
  const target = face ? face.eyes : [w / 2, h * 0.4];
  state.origin ??= [...target];
  const k = 1 - Math.exp(-Math.max(0, t - (state.lastT ?? t)) / 120);
  state.origin = state.origin.map((v, i) => lerp(v, target[i], k));
  state.lastT = t;
  const [ox, oy] = state.origin;

  const space = smooth(0, 150, t) * (1 - smooth(duration - FADE_OUT, duration, t));

  c.drawImage(f.source, 0, 0, w, h);

  // Deep blue-black space with a faint glow at the warp point that only brightens, never flashes.
  c.save();
  c.globalAlpha = space;
  const sky = c.createRadialGradient(ox, oy, 0, ox, oy, Math.hypot(w, h) * 0.6);
  const warp = smooth(WARP_FROM, WARP_TO, t);
  sky.addColorStop(0, `rgb(${lerp(10, 40, warp)},${lerp(16, 70, warp)},${lerp(40, 130, warp)})`);
  sky.addColorStop(1, 'rgb(2,4,14)');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  c.restore();
  starfield(c, w, h, t, ox, oy, space);

  // The person in front, graded cool, with a soft blue rim so the cut-out sits in the scene.
  c.save();
  c.globalAlpha = space;
  c.globalCompositeOperation = 'lighter';
  c.filter = `blur(${h * 0.012}px)`;
  c.globalAlpha = space * 0.45;
  c.drawImage(silhouette(person, 'rgb(70,130,255)', state.rim), 0, 0);
  c.restore();
  c.filter = 'none';
  const tint = state.tint.getContext('2d');
  tint.filter = 'saturate(0.85) brightness(0.97)';
  tint.drawImage(person, 0, 0);
  tint.filter = 'none';
  tint.globalCompositeOperation = 'source-atop';
  tint.fillStyle = 'rgba(70,120,230,0.2)';
  tint.fillRect(0, 0, w, h);
  c.save();
  c.globalAlpha = space;
  c.drawImage(state.tint, 0, 0);
  c.restore();

  if (t > SHIMMER_FROM && t < SHIMMER_TO) shimmer(c, f, state.band, space);

  // Lettering. The title and the 🖖 above it fade up together; the status line types out under it.
  if (!state.layout || state.layout.w !== w) state.layout = textLayout(c, w, h, state.line);
  const L = state.layout, titleY = h * 0.87, statusY = h * 0.945;
  // A dark band keeps the lettering readable over bright streaks and the person's clothes.
  const scrim = c.createLinearGradient(0, h * 0.72, 0, h);
  scrim.addColorStop(0, 'rgba(2,5,18,0)');
  scrim.addColorStop(1, `rgba(2,5,18,${0.7 * space})`);
  c.fillStyle = scrim;
  c.fillRect(0, h * 0.72, w, h * 0.28);
  const titleA = smooth(TITLE_AT, TITLE_AT + 700, t) * space;
  if (titleA > 0) {
    const size = h * 0.085;
    c.save();
    c.globalAlpha = titleA;
    c.drawImage(salute(), w / 2 - size / 2, titleY - L.title * 1.2 - size, size, size);
    c.font = `300 ${L.title}px ${TITLE_FONT}`;
    c.letterSpacing = `${L.title * 0.32}px`;
    c.textAlign = 'center';
    c.shadowColor = 'rgba(120,180,255,0.9)';
    c.shadowBlur = L.title * 0.7;
    c.fillStyle = 'rgba(200,225,255,0.9)';
    c.fillText(TITLE, w / 2 + L.title * 0.16, titleY);
    c.shadowBlur = 0;
    c.fillStyle = 'rgba(240,248,255,0.95)';
    c.fillText(TITLE, w / 2 + L.title * 0.16, titleY);
    c.restore();
  }
  const typed = clamp(Math.floor((t - LINE_AT) / CHAR_MS) + 1, 0, state.line.length);
  if (typed > 0 && space > 0) {
    c.save();
    c.globalAlpha = space;
    c.font = `500 ${L.status}px ${MONO_FONT}`;
    c.letterSpacing = `${L.status * 0.08}px`;
    c.textAlign = 'left';
    c.shadowColor = 'rgba(0,0,0,0.8)';
    c.shadowBlur = L.status * 0.3;
    c.fillStyle = 'rgba(255,214,140,0.95)';
    const cursor = typed < state.line.length || Math.floor(t / 400) % 2 ? '_' : '';
    c.fillText(state.line.slice(0, typed) + cursor, (w - L.statusW) / 2, statusY);
    c.restore();
  }
  c.letterSpacing = '0px';
}
