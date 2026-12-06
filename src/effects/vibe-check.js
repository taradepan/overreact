// Vibe Check: the hang-loose sign meets the vibe check meme. The room turns into a retro sunset with a
// striped sun, palms and slow waves; a scanner sweeps the person while a vibe meter fills, then a green
// PASSED stamp slams down, 🤙 and sparkles pop from the hand, and one friendly line is announced.

import { TAU, clamp, lerp, smooth, rand, easeOutBack, layer, faceOf, handsOf } from './toolkit.js';

const LINES = [
  'IMMACULATE VIBES DETECTED',
  'VIBES: OFF THE CHARTS',
  'NO BAD DAYS, ONLY BAD WIFI',
  "SURF'S UP, DEPLOY'S UP",
  'CERTIFIED CHILL',
  'MAXIMUM MELLOW ACHIEVED',
  'ZERO STRESS, FULL SEND',
  'THIS MEETING HAS GOOD ENERGY',
  'COFFEE LEVELS: ADEQUATE',
  'MERGE CONFLICTS: NONE (TODAY)',
];
const TITLE = 'VIBE CHECK', STAMP = 'PASSED ✓';
const FONT = '"Arial Black", Impact, "Helvetica Neue", sans-serif';
const TITLE_AT = 200, SCAN_FROM = 500, SCAN_TO = 2000, STAMP_AT = 2100, LINE_AT = 2600, FADE_MS = 600;
const SPARKS = 14;

let backdrop = null, shaka = null;

// The 🤙 drawn once, since emoji text is slow to rasterise every frame.
function shakaEmoji() {
  if (shaka) return shaka;
  shaka = layer(160, 160);
  const g = shaka.getContext('2d');
  g.font = '128px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('\u{1F919}', 80, 88);
  return shaka;
}

// A palm silhouette: a leaning trunk and a crown of drooping fronds. lean is +1 or -1.
function palm(g, x, base, height, lean) {
  g.save();
  g.strokeStyle = g.fillStyle = '#1b0733';
  g.lineCap = 'round';
  g.lineWidth = height * 0.035;
  const topX = x + lean * height * 0.22, topY = base - height;
  g.beginPath();
  g.moveTo(x, base);
  g.quadraticCurveTo(x - lean * height * 0.06, base - height * 0.55, topX, topY);
  g.stroke();
  const fronds = 7;
  for (let i = 0; i < fronds; i++) {
    const a = -Math.PI * 0.95 + (Math.PI * 0.9 * i) / (fronds - 1);
    const len = height * (0.34 + 0.06 * (i % 2));
    const tx = topX + Math.cos(a) * len, ty = topY + Math.sin(a) * len * 0.55 + len * 0.35 * Math.abs(Math.cos(a));
    const mx = topX + Math.cos(a) * len * 0.55, my = topY + Math.sin(a) * len * 0.9;
    g.beginPath();
    g.moveTo(topX, topY);
    g.quadraticCurveTo(mx, my - len * 0.12, tx, ty);
    g.quadraticCurveTo(mx, my + len * 0.1, topX, topY);
    g.fill();
  }
  g.restore();
}

// Sky, striped sun, horizon haze and palms: all still, so they are painted once per frame size.
function paintBackdrop(w, h) {
  backdrop = layer(w, h, backdrop);
  const g = backdrop.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#2a0a5e');
  sky.addColorStop(0.35, '#a1288f');
  sky.addColorStop(0.62, '#ff4f87');
  sky.addColorStop(0.82, '#ff9a4a');
  sky.addColorStop(1, '#ffd36b');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);

  const sx = w / 2, sy = h * 0.6, r = h * 0.3;
  g.save();
  g.beginPath();
  g.arc(sx, sy, r, 0, TAU);
  g.clip();
  const sun = g.createLinearGradient(0, sy - r, 0, sy + r);
  sun.addColorStop(0, '#fff176');
  sun.addColorStop(0.5, '#ff9e4d');
  sun.addColorStop(1, '#ff2f8e');
  g.fillStyle = sun;
  g.fillRect(sx - r, sy - r, r * 2, r * 2);
  // Retro cut-out stripes that get thicker towards the bottom of the sun.
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 6; i++) {
    const y = sy + r * (0.05 + i * 0.16), thick = r * (0.03 + i * 0.022);
    g.fillRect(sx - r, y, r * 2, thick);
  }
  g.restore();

  const haze = g.createLinearGradient(0, sy + r * 0.2, 0, h);
  haze.addColorStop(0, 'rgba(255,120,200,0)');
  haze.addColorStop(1, 'rgba(120,30,170,0.55)');
  g.fillStyle = haze;
  g.fillRect(0, sy + r * 0.2, w, h);

  palm(g, w * 0.07, h * 1.02, h * 0.62, 1);
  palm(g, w * 0.14, h * 1.02, h * 0.42, 1);
  palm(g, w * 0.93, h * 1.02, h * 0.66, -1);
  return backdrop;
}

// Slow wavy lines along the bottom, drifting sideways.
function waves(c, w, h, t) {
  c.save();
  c.lineWidth = Math.max(2, h * 0.006);
  c.lineJoin = 'round';
  for (let i = 0; i < 4; i++) {
    const y = h * (0.86 + i * 0.04), amp = h * (0.008 + i * 0.004);
    c.strokeStyle = i % 2 ? 'rgba(255,140,220,0.8)' : 'rgba(80,240,255,0.75)';
    c.beginPath();
    for (let x = 0; x <= w; x += w / 48) {
      const yy = y + Math.sin(x / (h * 0.12) + t / 900 * (i % 2 ? -1 : 1) + i * 1.7) * amp;
      x === 0 ? c.moveTo(x, yy) : c.lineTo(x, yy);
    }
    c.stroke();
  }
  c.restore();
}

// The chunky italic title with a chrome-to-pink fill and a dark outline, wobbling gently.
function title(c, w, h, t) {
  const a = smooth(TITLE_AT, TITLE_AT + 350, t);
  if (a <= 0) return;
  let size = h * 0.11;
  c.save();
  c.font = `900 ${size}px ${FONT}`;
  c.letterSpacing = `${size * 0.04}px`;
  size = Math.min(size, size * w * 0.84 / c.measureText(TITLE).width);
  c.font = `900 ${size}px ${FONT}`;
  c.letterSpacing = `${size * 0.04}px`;
  c.globalAlpha = a;
  c.textAlign = 'center';
  c.translate(w / 2, h * 0.04 + size * lerp(0.4, 1, easeOutBack(smooth(TITLE_AT, TITLE_AT + 450, t))));
  c.rotate(Math.sin(t / 420) * 0.025);
  c.transform(1, 0, -0.2, 1, 0, 0);   // italic slant
  const fill = c.createLinearGradient(0, -size * 0.8, 0, size * 0.1);
  fill.addColorStop(0, '#ffffff');
  fill.addColorStop(0.45, '#bfe9ff');
  fill.addColorStop(0.55, '#ff7ad9');
  fill.addColorStop(1, '#ff2f9a');
  c.lineJoin = 'round';
  c.lineWidth = size * 0.16;
  c.strokeStyle = '#2a0a5e';
  c.strokeText(TITLE, 0, 0);
  c.fillStyle = fill;
  c.fillText(TITLE, 0, 0);
  c.restore();
}

// The scan line and the glow trail it leaves above itself.
function scanner(c, w, h, t) {
  const p = (t - SCAN_FROM) / (SCAN_TO - SCAN_FROM);
  if (p <= 0 || p >= 1) return;
  const y = h * smooth(0, 1, p), trail = h * 0.14;
  c.save();
  c.globalCompositeOperation = 'lighter';
  const glow = c.createLinearGradient(0, y - trail, 0, y);
  glow.addColorStop(0, 'rgba(80,240,255,0)');
  glow.addColorStop(1, 'rgba(80,240,255,0.32)');
  c.fillStyle = glow;
  c.fillRect(0, y - trail, w, trail);
  c.shadowColor = '#4ff0ff';
  c.shadowBlur = h * 0.03;
  c.fillStyle = '#c8fbff';
  c.fillRect(0, y - h * 0.004, w, h * 0.008);
  c.restore();
}

// The meter fills with the scan, then holds at 100%.
function meter(c, w, h, t, alpha) {
  const p = smooth(SCAN_FROM, SCAN_TO, t), shown = Math.round(p * 100);
  const bw = Math.min(w * 0.5, h * 0.9), bh = h * 0.035, x = (w - bw) / 2, y = h * 0.93;
  const a = alpha * smooth(SCAN_FROM - 150, SCAN_FROM + 150, t);
  if (a <= 0) return;
  c.save();
  c.globalAlpha = a;
  c.fillStyle = 'rgba(30,5,60,0.7)';
  c.strokeStyle = '#4ff0ff';
  c.lineWidth = Math.max(2, h * 0.004);
  c.beginPath();
  c.roundRect(x, y, bw, bh, bh / 2);
  c.fill();
  const fill = c.createLinearGradient(x, 0, x + bw, 0);
  fill.addColorStop(0, '#4ff0ff');
  fill.addColorStop(1, '#ff4fd8');
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, Math.max(bh, bw * p), bh, bh / 2);
  c.fill();
  c.beginPath();
  c.roundRect(x, y, bw, bh, bh / 2);
  c.stroke();
  c.font = `900 ${h * 0.04}px ${FONT}`;
  c.textAlign = 'center';
  c.fillStyle = '#fff';
  c.lineJoin = 'round';
  c.lineWidth = h * 0.008;
  c.strokeStyle = '#2a0a5e';
  const label = `VIBES ${shown}%`;
  c.strokeText(label, w / 2, y - h * 0.012);
  c.fillText(label, w / 2, y - h * 0.012);
  c.restore();
}

// The PASSED stamp: slams in oversized, overshoots, settles at a tilt. Double border with a rough edge.
function stamp(c, w, h, t, face) {
  const k = (t - STAMP_AT) / 380;
  if (k <= 0) return;
  // The stamp goes to whichever side the face is not on.
  const size = Math.min(h * 0.1, w * 0.07), side = face && face.eyes[0] > w / 2 ? 0.27 : 0.73;
  c.save();
  c.font = `900 ${size}px ${FONT}`;
  const bw = c.measureText(STAMP).width + size * 1.1, bh = size * 1.7;
  const cx = clamp(w * (face ? side : 0.5), bw / 2 + h * 0.02, w - bw / 2 - h * 0.02);
  const cy = h * 0.6;
  const scale = lerp(2.4, 1, easeOutBack(clamp(k)));
  c.translate(cx, cy);
  c.rotate(-0.12);
  c.scale(scale, scale);
  c.globalAlpha = clamp(k * 3);
  c.strokeStyle = c.fillStyle = '#2bff7a';
  c.lineWidth = size * 0.12;
  c.beginPath();
  c.roundRect(-bw / 2, -bh / 2, bw, bh, size * 0.2);
  c.stroke();
  c.lineWidth = size * 0.04;
  c.beginPath();
  c.roundRect(-bw / 2 + size * 0.14, -bh / 2 + size * 0.14, bw - size * 0.28, bh - size * 0.28, size * 0.12);
  c.stroke();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(STAMP, 0, size * 0.04);
  // Rough ink: scratch the stamp with specks of the background showing through.
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 40; i++) {
    c.globalAlpha = 0.6;
    c.fillRect((rand(i) - 0.5) * bw, (rand(i + 99) - 0.5) * bh, size * (0.03 + rand(i + 7) * 0.08), size * 0.03);
  }
  c.restore();
}

// Smoothed hand position, for the emoji burst. null until a hand has been seen.
function handSpot(f) {
  const { w, h, t, state } = f;
  const [hand] = handsOf(f.signals, w, h);
  if (hand) {
    const target = { x: hand.palm[0], y: hand.palm[1], r: Math.max(hand.size, h * 0.08) };
    if (!state.hand) state.hand = target;
    const k = 1 - Math.exp(-Math.max(0, t - (state.handT ?? t)) / 80);
    for (const key of ['x', 'y', 'r']) state.hand[key] = lerp(state.hand[key], target[key], k);
  }
  state.handT = t;
  return state.hand ?? { x: w * 0.85, y: h * 0.7, r: h * 0.1 };
}

// 🤙 and sparkles fly out from the hand, fanning outwards to keep clear of the face. Everything is a pure function of the time since the pop.
function burst(c, f, spot) {
  const { w, h, t } = f, k = t - STAMP_AT;
  if (k <= 0) return;
  const emoji = shakaEmoji(), size = h * 0.11;
  for (let i = 0; i < 3; i++) {
    const p = easeOutBack(smooth(0, 1, (k - i * 90) / 420));
    if (p <= 0) continue;
    const a = (spot.x < w / 2 ? Math.PI : 0) + (i - 1) * 0.7, dist = spot.r * (1.1 + i * 0.25) + h * 0.05;
    const x = clamp(spot.x + Math.cos(a) * dist, size, w - size), y = clamp(spot.y + Math.sin(a) * dist - (k / 1000) * h * 0.02, size, h - size);
    c.save();
    c.translate(x, y);
    c.rotate((i - 1) * 0.4 + Math.sin(t / 300 + i) * 0.08);
    c.scale(p, p);
    c.drawImage(emoji, -size / 2, -size / 2, size, size);
    c.restore();
  }
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = '#fff';
  for (let i = 0; i < SPARKS; i++) {
    const life = k / 1100 - rand(i) * 0.3;
    if (life <= 0 || life >= 1) continue;
    const a = rand(i + 40) * TAU, dist = spot.r * 0.6 + life * h * (0.08 + rand(i + 80) * 0.14);
    const r = h * 0.014 * (1 - life) * (0.6 + rand(i + 120));
    c.save();
    c.translate(spot.x + Math.cos(a) * dist, spot.y + Math.sin(a) * dist);
    c.rotate(life * 2);
    c.beginPath();
    for (let j = 0; j < 4; j++) {
      c.lineTo(Math.cos(j * TAU / 4) * r * 2.2, Math.sin(j * TAU / 4) * r * 2.2);
      c.lineTo(Math.cos(j * TAU / 4 + TAU / 8) * r * 0.5, Math.sin(j * TAU / 4 + TAU / 8) * r * 0.5);
    }
    c.fill();
    c.restore();
  }
  c.restore();
}

// The announced line, fitted to the frame width, just above the meter.
function announce(c, w, h, t, line) {
  const a = smooth(LINE_AT, LINE_AT + 300, t);
  if (a <= 0) return;
  let size = h * 0.05;
  c.save();
  c.font = `900 ${size}px ${FONT}`;
  size = Math.min(size, size * w * 0.9 / c.measureText(line).width);
  c.font = `900 ${size}px ${FONT}`;
  c.globalAlpha = a;
  c.textAlign = 'center';
  c.lineJoin = 'round';
  c.lineWidth = size * 0.2;
  c.strokeStyle = '#2a0a5e';
  const y = h * 0.84 + (1 - a) * h * 0.02;
  c.strokeText(line, w / 2, y);
  c.fillStyle = '#fff6a8';
  c.fillText(line, w / 2, y);
  c.restore();
}

export default function vibeCheck(c, f) {
  const { w, h, t, duration, state } = f;
  state.line ??= LINES[Math.floor(f.chance * LINES.length)];
  shakaEmoji();   // rasterise now, under the fade-in, not when it pops
  const face = faceOf(f.signals, w, h);
  const spot = handSpot(f);

  c.drawImage(f.source, 0, 0, w, h);
  // The scene fades in quickly and back out over the last stretch, showing the room again.
  const scene = smooth(0, 300, t) * (1 - smooth(duration - FADE_MS, duration - 80, t));
  if (scene > 0) {
    c.save();
    c.globalAlpha = scene;
    c.drawImage(!backdrop || backdrop.width !== w || backdrop.height !== h ? paintBackdrop(w, h) : backdrop, 0, 0);
    waves(c, w, h, t);
    c.drawImage(f.person, 0, 0, w, h);
    // A light warm grade over the whole picture, so the person sits in the sunset. A colour blend is far
    // cheaper than a per-frame canvas filter on the person.
    c.globalCompositeOperation = 'soft-light';
    c.fillStyle = 'rgba(255,150,100,0.35)';
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
    scanner(c, w, h, t);
    meter(c, w, h, t, 1);
    title(c, w, h, t);
    stamp(c, w, h, t, face);
    announce(c, w, h, t, state.line);
    burst(c, f, spot);
    c.restore();
  }
}
