// Jaw Drop: the shocked-reaction edit. Three bass-hit punch-in zooms on the face, each landing with a
// short shake and one step darker; manga impact lines redrawn on every hit; then a huge "WHAT?!" slams in
// with a 😱, exclamation marks and a sweat drop, and a second line follows. The zoom eases back out at the end.

import { TAU, clamp, lerp, smooth, rand, easeOutBack, faceOf, memeText, IMPACT_FONT } from './toolkit.js';

const LINES = [
  'YOU DEPLOYED ON A FRIDAY?',
  'THE DEADLINE IS TODAY?',
  'IT WORKED THE FIRST TIME?',
  'THAT MEETING WAS AN HOUR?',
  'WHO DELETED THE BRANCH?',
  'THE WIFI WAS FINE THE WHOLE TIME?',
  'THIS COULD HAVE BEEN AN EMAIL?',
  'IT IS ONLY TUESDAY?',
  'YOU ARE ON MUTE?',
  'THE TESTS ACTUALLY PASSED?',
];
const HITS = [0, 450, 900];            // when each punch-in lands, in ms
const HIT_ZOOM = 0.155, SETTLE_MS = 140;
const WHAT_AT = 1000, LINE_AT = 1900, DROPS_AT = 1900, OUT_MS = 600;
const MARKS = [['!', -2.6, 1150, 0.11], ['?', -2.0, 1250, 0.1], ['!', -1.1, 1350, 0.12], ['?!', -0.5, 1450, 0.1]];
const IMPACT = ['#000', '#fff'];

let scream = null;
// The 😱 drawn once, since emoji text is slow to rasterise every frame.
function screamEmoji() {
  if (scream) return scream;
  scream = document.createElement('canvas');
  scream.width = scream.height = 160;
  const g = scream.getContext('2d');
  g.font = '128px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('😱', 80, 88);
  return scream;
}

// Largest size, up to `size`, at which `text` fits in `maxW` in the meme font.
function fitSize(c, text, size, maxW) {
  c.font = `900 ${size}px ${IMPACT_FONT}`;
  return Math.min(size, size * maxW / c.measureText(text).width);
}

// Manga speed lines pointing at (cx, cy). The seed changes on each hit so the burst looks redrawn.
function impactLines(c, w, h, cx, cy, seed, alpha) {
  if (alpha <= 0) return;
  const reach = Math.hypot(w, h), count = 64;
  c.save();
  c.globalAlpha = alpha;
  for (let i = 0; i < count; i++) {
    const r = (k) => rand(seed * 977 + i * 13 + k);
    const a = (i + r(0) * 0.8) / count * TAU, half = 0.006 + r(1) * 0.016;
    const inner = h * (0.5 + r(2) * 0.3);
    c.fillStyle = IMPACT[r(3) < 0.72 ? 0 : 1];
    c.beginPath();
    c.moveTo(cx + Math.cos(a - half) * reach, cy + Math.sin(a - half) * reach);
    c.lineTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    c.lineTo(cx + Math.cos(a + half) * reach, cy + Math.sin(a + half) * reach);
    c.fill();
  }
  c.restore();
}

// A cartoon sweat drop with its point at the top, centred on x.
function sweatDrop(c, x, y, size, alpha) {
  if (alpha <= 0) return;
  c.save();
  c.globalAlpha = alpha;
  c.translate(x, y);
  c.beginPath();
  c.moveTo(0, -size);
  c.bezierCurveTo(size * 0.2, -size * 0.45, size * 0.62, -size * 0.1, size * 0.62, size * 0.38);
  c.arc(0, size * 0.38, size * 0.62, 0, Math.PI);
  c.bezierCurveTo(-size * 0.62, -size * 0.1, -size * 0.2, -size * 0.45, 0, -size);
  c.fillStyle = '#8fd8ff';
  c.strokeStyle = 'rgba(20,70,120,0.85)';
  c.lineWidth = size * 0.09;
  c.fill();
  c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.85)';
  c.beginPath();
  c.ellipse(-size * 0.25, size * 0.3, size * 0.1, size * 0.2, 0.3, 0, TAU);
  c.fill();
  c.restore();
}

// Slam: the text starts oversized and settles with an overshoot.
function slam(c, text, x, y, size, tilt, since, alpha) {
  if (since <= 0 || alpha <= 0) return;
  const k = easeOutBack(smooth(0, 1, since / 260));
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  c.scale(lerp(2.4, 1, clamp(k)) + Math.max(0, k - 1), lerp(2.4, 1, clamp(k)) + Math.max(0, k - 1));
  memeText(c, text, 0, 0, size, alpha * smooth(0, 70, since));
  c.restore();
}

export default function jawDrop(c, f) {
  const { w, h, t, duration, state } = f;
  state.line ??= LINES[Math.floor(f.chance * LINES.length)];
  screamEmoji();   // rasterise now, under the fade-in, not when it bounces
  const face = faceOf(f.signals, w, h);
  const eyes = face ? face.eyes : [w / 2, h * 0.4];
  const eyeGap = face ? face.eyeGap : h * 0.08, headW = face ? face.width : h * 0.26;
  const ax = clamp(eyes[0], 0, w), ay = clamp(eyes[1], 0, h);

  // Everything eases back out over the last stretch.
  const out = 1 - smooth(duration - OUT_MS, duration, t);
  // Each hit pushes the zoom out past its level and back; `step` counts the hits landed so far (0 to 3).
  let step = 0, darker = 0, shakeX = 0, shakeY = 0;
  HITS.forEach((at, k) => {
    const since = t - at;
    step += easeOutBack(clamp(since / SETTLE_MS));
    darker += smooth(0, SETTLE_MS, since);
    if (since > 0) {
      const amp = h * 0.014 * Math.exp(-since / 85);
      shakeX += amp * Math.sin(since * 0.9 + k * 2.1);
      shakeY += amp * Math.cos(since * 1.3 + k);
    }
  });
  const hold = smooth(HITS[2] + 300, duration - OUT_MS, t);   // slow creep while the face is held
  const zoom = 1 + ((step * HIT_ZOOM + hold * 0.035) * out);
  const drift = h * 0.004 * out;
  // Scaling about a point inside the frame never uncovers the edges, but a shake can: keep it inside the slack.
  const slackX = (zoom - 1), dx = clamp(shakeX * out + Math.sin(t / 700) * drift, -(w - ax) * slackX, ax * slackX);
  const dy = clamp(shakeY * out + Math.cos(t / 900) * drift, -(h - ay) * slackX, ay * slackX);
  const view = (x, y) => [ax + (x - ax) * zoom + dx, ay + (y - ay) * zoom + dy];

  c.save();
  c.translate(ax + dx, ay + dy);
  c.scale(zoom, zoom);
  c.translate(-ax, -ay);
  c.filter = `contrast(${1 + 0.07 * darker * out}) saturate(${1 + 0.06 * darker * out})`;
  c.drawImage(f.source, 0, 0, w, h);
  c.restore();
  c.filter = 'none';

  // Vignette that steps darker on each hit, with a red-magenta cast at the edges that builds with it.
  const [fx, fy] = view(eyes[0], eyes[1]);
  const level = darker / HITS.length * out;
  const edge = Math.hypot(Math.max(fx, w - fx), Math.max(fy, h - fy));
  const vig = c.createRadialGradient(fx, fy, Math.min(w, h) * 0.3, fx, fy, edge);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, `rgba(0,0,0,${0.18 + 0.4 * level})`);
  c.fillStyle = vig;
  c.fillRect(0, 0, w, h);
  const tint = c.createRadialGradient(fx, fy, Math.min(w, h) * 0.4, fx, fy, edge);
  tint.addColorStop(0, 'rgba(210,0,90,0)');
  tint.addColorStop(1, `rgba(210,0,90,${0.4 * level})`);
  c.fillStyle = tint;
  c.fillRect(0, 0, w, h);

  // Impact lines: a fresh burst on each hit, fading in fast and staying, thicker with every hit.
  const latest = HITS.filter((at) => t >= at).length;
  if (latest > 0) {
    impactLines(c, w, h, fx, fy, latest, 0.5 * smooth(0, 90, t - HITS[latest - 1]) * out);
  }

  // The head's size on screen sets how far from the face the marks and drops sit.
  const reach = Math.max(headW * 0.95, eyeGap * 2.3) * zoom;
  // The big words go where the eyes are not: above if the head is low enough, else below the face.
  state.top ??= eyes[1] > h * 0.38;
  const whatSize = fitSize(c, 'WHAT?!', h * 0.21, w * 0.8);
  const lineSize = fitSize(c, state.line, h * 0.075, w * 0.9);
  const whatY = state.top ? Math.max(whatSize * 0.95, fy - reach * 1.3) : h * 0.82;
  const lineY = h - h * 0.05;
  slam(c, 'WHAT?!', w / 2, Math.min(whatY, state.top ? h * 0.3 : h), whatSize, -0.07, t - WHAT_AT, out);
  slam(c, state.line, w / 2, lineY, lineSize, 0.015, t - LINE_AT, out);

  // Exclamation and question marks pop around the head, each a beat after the last.
  for (const [mark, angle, at, scale] of MARKS) {
    const since = t - at;
    if (since <= 0) continue;
    const size = h * scale * 1.5, k = clamp(easeOutBack(smooth(0, 1, since / 240)), 0, 1.3);
    const mx = clamp(fx + Math.cos(angle) * reach * 1.15, size, w - size);
    const my = clamp(fy + Math.sin(angle) * reach * 1.15, size, h - size);
    c.save();
    c.translate(mx, my);
    c.rotate(Math.sin(angle * 5) * 0.35 + Math.sin(t / 130 + angle) * 0.04);
    c.scale(k, k);
    memeText(c, mark, 0, size * 0.35, size, out);
    c.restore();
  }

  // 😱 bounces in on the right and settles.
  const eSince = t - WHAT_AT - 120;
  if (eSince > 0) {
    const size = h * 0.17, x = w - size * 0.8, base = h * 0.58;
    const bounce = Math.abs(Math.sin(eSince / 190)) * Math.exp(-eSince / 450) * h * 0.12;
    c.save();
    c.globalAlpha = out * smooth(0, 80, eSince);
    c.translate(x, base - bounce);
    c.rotate(0.18 + Math.sin(eSince / 120) * 0.1 * Math.exp(-eSince / 500));
    c.drawImage(scream, -size / 2, -size / 2, size, size);
    c.restore();
  }

  // Two sweat drops slide down beside the temple, offset so they never fall in step.
  const side = eyes[0] < w / 2 ? 1 : -1;
  [[0, 1], [700, 0.7]].forEach(([delay, s]) => {
    const since = t - DROPS_AT - delay;
    if (since <= 0) return;
    const life = (since % 1500) / 1500, size = eyeGap * 0.45 * zoom * s;
    sweatDrop(c, fx + side * (reach * 0.78 + delay * 0.02), fy - eyeGap * 0.8 * zoom + life * eyeGap * 2.6 * zoom, size, Math.sin(Math.PI * life) * out);
  });
}
