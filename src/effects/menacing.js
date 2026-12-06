// Menacing: the room turns to a purple manga panel with speed lines, the subject glows,
// and the katakana ゴゴゴゴ rises around their head while the camera slowly pushes in.

import { TAU, smooth, rand, lerp, easeOutBack, silhouette, faceOf, handsOf } from './toolkit.js';

const JP_FONT = '"Hiragino Kaku Gothic StdN", "Hiragino Kaku Gothic ProN", "Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif';

// One ゴ in the classic lettering: purple gradient, lighter highlight, dark extrusion and outline.
let glyph = null;
function glyphSprite() {
  if (glyph) return glyph;
  const size = 200;
  glyph = document.createElement('canvas');
  glyph.width = glyph.height = size * 1.5;
  const c = glyph.getContext('2d');
  const x = glyph.width / 2, y = glyph.height / 2;
  c.font = `900 ${size}px ${JP_FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.strokeStyle = '#12001c';
  c.lineWidth = size * 0.16;
  for (let d = size * 0.08; d >= 0; d -= size * 0.02) c.strokeText('ゴ', x + d, y + d);
  c.fillStyle = '#3b0a5c';
  c.fillText('ゴ', x + size * 0.05, y + size * 0.05);
  c.fillStyle = '#f2c8ff';
  c.fillText('ゴ', x - size * 0.03, y - size * 0.03);
  const fill = c.createLinearGradient(0, y - size * 0.5, 0, y + size * 0.5);
  fill.addColorStop(0, '#c860ff');
  fill.addColorStop(0.55, '#8a1fd0');
  fill.addColorStop(1, '#4d0c86');
  c.fillStyle = fill;
  c.fillText('ゴ', x, y);
  return glyph;
}

// Manga speed lines radiating from the centre, drawn once at low resolution and scaled up.
let rays = null;
function raySprite() {
  if (rays) return rays;
  const size = 1024, r = size / 2;
  rays = document.createElement('canvas');
  rays.width = rays.height = size;
  const c = rays.getContext('2d');
  const fade = c.createRadialGradient(r, r, r * 0.08, r, r, r);
  fade.addColorStop(0, 'rgba(255,220,255,0)');
  fade.addColorStop(0.25, 'rgba(255,200,255,0.9)');
  fade.addColorStop(1, 'rgba(255,160,255,0.35)');
  c.fillStyle = fade;
  c.beginPath();
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * TAU + rand(i) * 0.05, spread = 0.004 + rand(i + 300) * 0.016;
    c.moveTo(r, r);
    c.lineTo(r + Math.cos(a - spread) * r * 1.5, r + Math.sin(a - spread) * r * 1.5);
    c.lineTo(r + Math.cos(a + spread) * r * 1.5, r + Math.sin(a + spread) * r * 1.5);
  }
  c.fill();
  return rays;
}

// Where the head is: the tracked face, else the hand covering it, else the upper centre.
function anchorOf(f) {
  const { w, h } = f;
  const face = faceOf(f.signals, w, h);
  if (face) return { x: face.eyes[0], y: face.eyes[1], size: Math.max(face.width, h * 0.12) };
  const hand = handsOf(f.signals, w, h)[0];
  if (hand) return { x: hand.palm[0], y: hand.palm[1], size: Math.max(hand.size * 1.6, h * 0.12) };
  return { x: w / 2, y: h * 0.38, size: h * 0.22 };
}

// The glyphs: two loose columns on each side of the head, staggered, rising and looping.
const GLYPHS = Array.from({ length: 14 }, (_, i) => ({
  side: i % 2 ? 1 : -1,
  column: 1.45 + (Math.floor(i / 2) % 2) * 0.8 + rand(i) * 0.3,
  start: 250 + i * 130,
  phase: rand(i + 40),
  scale: 0.55 + rand(i + 80) * 0.6,
  tilt: (rand(i + 120) - 0.5) * 0.35,
}));

export default function menacing(c, f) {
  const { w, h, t, duration, state } = f;

  // Eased anchor so tracking jitter does not shake the glyph cluster.
  const anchor = anchorOf(f);
  state.anchor ??= anchor;
  for (const key of ['x', 'y', 'size']) state.anchor[key] = lerp(state.anchor[key], anchor[key], 0.2);
  const { x: ax, y: ay } = state.anchor, unit = Math.min(state.anchor.size, h * 0.2);

  // Slow push-in on the head with a slight dutch tilt.
  const push = smooth(0, duration, t), tilt = -0.045 * smooth(0, 1800, t);
  c.fillStyle = '#16001f';
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(ax, ay);
  c.rotate(tilt);
  c.scale(1.06 + 0.1 * push, 1.06 + 0.1 * push);
  c.translate(-ax, -ay);

  // The room: dark and high contrast, washed in purple and magenta.
  c.filter = 'grayscale(1) contrast(1.5) brightness(0.55)';
  c.drawImage(f.source, 0, 0, w, h);
  c.filter = 'none';
  c.globalCompositeOperation = 'multiply';
  const wash = c.createLinearGradient(0, 0, w, h);
  wash.addColorStop(0, '#7a2cff');
  wash.addColorStop(0.5, '#b02ad8');
  wash.addColorStop(1, '#ff3fa0');
  c.fillStyle = wash;
  c.fillRect(-w * 0.1, -h * 0.1, w * 1.2, h * 1.2);

  // Speed lines bursting from behind the subject, slowly turning and pulsing.
  c.globalCompositeOperation = 'screen';
  const glow = c.createRadialGradient(ax, ay, 0, ax, ay, Math.max(w, h) * 0.7);
  glow.addColorStop(0, 'rgba(255,80,220,0.55)');
  glow.addColorStop(1, 'rgba(60,0,90,0)');
  c.fillStyle = glow;
  c.fillRect(-w * 0.1, -h * 0.1, w * 1.2, h * 1.2);
  const reach = Math.hypot(w, h) * 1.1;
  c.save();
  c.globalAlpha = (0.3 + 0.08 * Math.sin(t / 120)) * smooth(0, 400, t);
  c.translate(ax, ay);
  c.rotate(t / 9000);
  c.drawImage(raySprite(), -reach, -reach, reach * 2, reach * 2);
  c.restore();
  c.globalCompositeOperation = 'source-over';

  // Aura: the silhouette shrunk and blown back up into a soft purple halo that flickers.
  state.silhouette = silhouette(f.person, '#d36bff', state.silhouette);
  state.small ??= document.createElement('canvas');
  const small = state.small;
  if (small.width !== Math.ceil(w / 8)) { small.width = Math.ceil(w / 8); small.height = Math.ceil(h / 8); }
  const s = small.getContext('2d');
  s.clearRect(0, 0, small.width, small.height);
  s.filter = 'blur(2px)';
  s.drawImage(state.silhouette, 0, 0, small.width, small.height);
  s.filter = 'none';
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = 0.75 + 0.25 * Math.sin(t / 70) * Math.sin(t / 190);
  const swell = 1.04 + 0.015 * Math.sin(t / 150);
  c.translate(ax, ay + unit);
  c.scale(swell, swell);
  c.drawImage(small, -ax, -ay - unit, w, h);
  c.restore();

  // The subject: hard manga contrast with a faint purple cast.
  c.filter = 'contrast(1.55) saturate(0.75) brightness(1.05)';
  c.drawImage(f.person, 0, 0, w, h);
  c.filter = 'none';
  c.globalAlpha = 0.22;
  c.globalCompositeOperation = 'multiply';
  c.drawImage(state.silhouette, 0, 0);
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha = 1;

  // ゴゴゴゴ: each glyph pops in, then rises past the head, wobbling and throbbing, and loops.
  const sprite = glyphSprite();
  for (const [i, g] of GLYPHS.entries()) {
    if (t < g.start) continue;
    const life = ((t - g.start) / 2400 + g.phase) % 1;
    const pop = easeOutBack((t - g.start) / 320);
    const size = unit * g.scale * (1 + 0.07 * Math.sin(t / 110 + i)) * pop;
    const gx = ax + g.side * unit * g.column + Math.sin(t / 380 + i * 2) * unit * 0.08;
    const gy = ay + unit * (1.5 - 3.2 * life);
    c.save();
    c.globalAlpha = smooth(0, 0.12, life) * (1 - smooth(0.82, 1, life));
    c.translate(gx, gy);
    c.rotate(g.tilt + g.side * 0.12 + Math.sin(t / 260 + i) * 0.1);
    c.drawImage(sprite, -size * 0.75, -size * 0.75, size * 1.5, size * 1.5);
    c.restore();
  }
  c.restore();

  // A dark frame edge to keep the eye on the subject.
  const vignette = c.createRadialGradient(w / 2, h / 2, h * 0.4, w / 2, h / 2, Math.hypot(w, h) / 2);
  vignette.addColorStop(0, 'rgba(20,0,30,0)');
  vignette.addColorStop(1, 'rgba(20,0,30,0.7)');
  c.fillStyle = vignette;
  c.fillRect(0, 0, w, h);
}
