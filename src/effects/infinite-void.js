// Infinite Void: the room bleaches to white, black ink bursts out from behind the subject, streaks of
// light rush past on black and whiten to a flash, then the void: a black disc inside a wide swirling
// ring, a pale band of cloud streaming away from it and the subject gone cold. White ink ends it.

import { TAU, smooth, rand, lerp, clamp, easeOutBack, layer, caption, silhouette, faceOf, handsOf, personCoverage } from './toolkit.js';

const KANJI_FONT = '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", "Songti SC", serif';
const BLEACH = 450, BURST_END = 1250, WHITEN = 3050, VOID = 3400;
// Streak colours on black, each with its line width as a share of the frame's short side.
const STREAKS = [
  ['rgba(120,60,255,0.9)', 0.007], ['rgba(205,80,255,0.9)', 0.0045], ['rgba(255,70,165,0.9)', 0.006],
  ['rgba(230,30,70,0.9)', 0.003], ['rgba(240,225,255,0.95)', 0.002], ['rgba(150,60,220,0.7)', 0.012],
];

// Everything that never changes is drawn once per frame size and reused.
let cache = null;
function assets(w, h) {
  if (cache && cache.w === w && cache.h === h) return cache;
  const s = Math.min(w, h), r = s * 0.19, R = s * 0.46;   // the black disc and the ring's bright edge
  cache = { w, h, r, R, glow: glowSprite(), blots: [blotShape(1), blotShape(2)] };
  cache.swirl = swirlSprite(r, R);
  cache.rim = rimSprite(r, R, cache.swirl.width);
  cache.cloud = cloudSprite();
  cache.splats = [3, 4, 5].map(splatSprite);
  cache.titles = [titleCard('領域展開', h * 0.075), titleCard('無量空処', h * 0.11)];
  return cache;
}

// A soft white-to-blue glow, drawn with 'lighter'.
function glowSprite() {
  const g = layer(128, 128), c = g.getContext('2d');
  const r = c.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.12, 'rgba(225,250,255,0.9)');
  r.addColorStop(0.35, 'rgba(90,190,255,0.35)');
  r.addColorStop(1, 'rgba(40,60,255,0)');
  c.fillStyle = r;
  c.fillRect(0, 0, 128, 128);
  return g;
}

// An ink blot: a ragged radius for each direction, with spikes, and loose droplets around it.
// Made from the seed alone, so the call and the mirrored preview get the same blot.
function blotShape(seed) {
  const N = 240, k = seed * 5000, radii = new Float32Array(N);
  const wave = (a, freq, o) => {
    const x = a * freq, i = Math.floor(x), u = x - i;
    return lerp(rand(k + o + i % freq), rand(k + o + (i + 1) % freq), u * u * (3 - 2 * u));
  };
  for (let i = 0; i < N; i++) {
    const a = i / N, spike = rand(k + 900 + Math.floor(a * 60)) > 0.78 ? 0.4 * rand(k + 1000 + i) : 0;
    radii[i] = 0.5 + 0.28 * wave(a, 5, 0) + 0.2 * wave(a, 13, 100) + 0.12 * wave(a, 31, 300) + spike;
  }
  const drops = [];
  for (let i = 0; i < 70; i++) {
    const at = rand(k + 2000 + i), reach = radii[Math.floor(at * N)] * (0.95 + 0.6 * rand(k + 2100 + i));
    drops.push([at * TAU, reach, 0.008 + 0.045 * rand(k + 2200 + i) ** 2]);
  }
  return { radii, drops };
}

// Traces a blot of size R around (x, y) as one path; sx and sy stretch it.
function blotPath(c, { radii, drops }, x, y, R, sx = 1, sy = 1) {
  c.beginPath();
  for (let i = 0; i < radii.length; i++) {
    const a = i / radii.length * TAU;
    c.lineTo(x + Math.cos(a) * R * radii[i] * sx, y + Math.sin(a) * R * radii[i] * sy);
  }
  c.closePath();
  for (const [a, reach, size] of drops) {
    const dx = x + Math.cos(a) * R * reach * sx, dy = y + Math.sin(a) * R * reach * sy;
    c.moveTo(dx + R * size, dy);
    c.arc(dx, dy, R * size, 0, TAU);
  }
}

// A small white splat that flies past in the rush.
function splatSprite(seed) {
  const g = layer(256, 256), c = g.getContext('2d');
  c.fillStyle = '#fff';
  blotPath(c, blotShape(seed), 128, 128, 55);
  c.fill();
  return g;
}

// The ring around the black disc: dark near the disc, pale towards its edge, streaked with wisps
// that wind inwards. Turned slowly when drawn.
function swirlSprite(r, R) {
  const size = Math.ceil(R * 2.7), g = layer(size, size), c = g.getContext('2d'), m = size / 2;
  const from = r * 0.95, to = R * 1.3, at = (x) => (x - from) / (to - from);
  const body = c.createRadialGradient(m, m, from, m, m, to);
  body.addColorStop(0, 'rgba(22,30,52,0.96)');
  body.addColorStop(at(R * 0.62), 'rgba(84,100,138,0.94)');
  body.addColorStop(at(R * 0.86), 'rgba(176,192,220,0.95)');
  body.addColorStop(at(R * 0.985), 'rgba(238,246,255,1)');
  body.addColorStop(at(R), 'rgba(255,255,255,1)');
  body.addColorStop(at(R * 1.04), 'rgba(130,180,215,0.45)');
  body.addColorStop(1, 'rgba(60,110,150,0)');
  c.fillStyle = body;
  c.fillRect(0, 0, size, size);

  // Keep the uneven light and the wisps between the disc and the bright edge.
  c.beginPath();
  c.arc(m, m, R * 0.97, 0, TAU);
  c.arc(m, m, r, 0, TAU, true);
  c.clip();
  for (let i = 0; i < 6; i++) {
    const a = rand(i + 40) * TAU, x = m + Math.cos(a) * R * 0.6, y = m + Math.sin(a) * R * 0.6;
    const patch = c.createRadialGradient(x, y, 0, x, y, R * 0.55), tone = i % 2 ? '8,12,30' : '235,242,255';
    patch.addColorStop(0, `rgba(${tone},0.3)`);
    patch.addColorStop(1, `rgba(${tone},0)`);
    c.fillStyle = patch;
    c.fillRect(0, 0, size, size);
  }
  c.filter = `blur(${r * 0.03}px)`;   // drawn once, so a blur costs nothing per frame
  c.lineCap = 'round';
  for (let i = 0; i < 200; i++) {
    const k = i * 9 + 7000, start = rand(k) * TAU, sweep = 0.5 + rand(k + 1) * 2.1;
    const rad = lerp(r * 1.1, R * 0.95, rand(k + 2)), light = rand(k + 3) > 0.45;
    c.strokeStyle = light ? `rgba(235,242,255,${0.06 + 0.24 * rand(k + 4)})` : `rgba(8,12,30,${0.1 + 0.3 * rand(k + 4)})`;
    c.lineWidth = r * (0.02 + 0.12 * rand(k + 5));
    c.beginPath();
    for (let j = 0; j <= 14; j++) {
      const u = j / 14, a = start + sweep * u, d = rad * (1 - 0.28 * u);
      c.lineTo(m + Math.cos(a) * d, m + Math.sin(a) * d);
    }
    c.stroke();
  }
  c.filter = 'none';
  return g;
}

// The ring's bright edge: warm at the top and bottom, blue at the sides. It does not turn.
function rimSprite(r, R, size) {
  const g = layer(size, size), c = g.getContext('2d'), m = size / 2;
  const hue = c.createConicGradient(0, m, m);
  ['190,235,255', '255,255,255', '255,224,150', '255,255,255', '150,220,255', '255,255,255', '255,214,140', '255,255,255', '190,235,255']
    .forEach((rgb, i) => hue.addColorStop(i / 8, `rgb(${rgb})`));
  c.strokeStyle = hue;
  c.shadowColor = 'rgba(190,225,255,0.9)';
  for (const [at, width, blur, alpha] of [[1, 0.06, 0.3, 1], [0.955, 0.02, 0.1, 0.5]]) {
    c.globalAlpha = alpha;
    c.shadowBlur = r * blur;
    c.lineWidth = r * width;
    c.beginPath(); c.arc(m, m, R * at, 0, TAU); c.stroke();
  }
  return g;
}

// A band of pale cloud, thick and bright at its left end, thin and broken at its right.
// Low resolution: stretching it over the frame makes it soft for free.
function cloudSprite() {
  const W = 512, H = 192, g = layer(W, H), c = g.getContext('2d');
  const tones = ['228,240,255', '150,210,232', '70,135,165', '245,250,255'];
  const puff = (x, y, rad, rgb, alpha) => {
    const grad = c.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, `rgba(${rgb},${alpha})`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = grad;
    c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  };
  for (let i = 0; i < 90; i++) {
    const k = i * 11 + 4000, u = rand(k) ** 1.4, spread = H * 0.36 * (1 - 0.65 * u);
    puff(u * W, H / 2 + (rand(k + 1) * 2 - 1) * spread * rand(k + 5), (12 + rand(k + 2) * 40) * (1 - 0.55 * u), tones[i % 4], 0.12 + 0.3 * rand(k + 3));
  }
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 26; i++) {
    const k = i * 5 + 6000;
    puff((0.25 + 0.75 * rand(k)) * W, H / 2 + (rand(k + 1) - 0.5) * H * 0.5, 6 + rand(k + 2) * 16, '0,0,0', 0.5 + 0.4 * rand(k + 3));
  }
  c.globalCompositeOperation = 'destination-in';
  const fade = c.createLinearGradient(0, 0, W, 0);
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(0.08, 'rgba(0,0,0,1)');
  fade.addColorStop(0.6, 'rgba(0,0,0,1)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = fade;
  c.fillRect(0, 0, W, H);
  return g;
}

// A vertical column of characters with a soft dark halo, so it reads over the cloud and the subject.
function titleCard(text, size) {
  const chars = [...text], step = size * 1.08;
  const g = layer(Math.ceil(size * 1.6), Math.ceil(step * chars.length + size * 0.6)), c = g.getContext('2d');
  c.font = `900 ${size}px ${KANJI_FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'top';
  c.fillStyle = '#fff';
  c.shadowColor = 'rgba(0,0,30,0.95)';
  c.shadowBlur = size * 0.18;
  chars.forEach((ch, i) => c.fillText(ch, g.width / 2, size * 0.3 + i * step));
  c.shadowColor = 'rgba(150,210,255,0.8)';
  c.shadowBlur = size * 0.08;
  chars.forEach((ch, i) => c.fillText(ch, g.width / 2, size * 0.3 + i * step));
  return g;
}

// Where the sign is: between the crossed fingertips of the tracked hand, else the frame centre.
function signPoint(f) {
  const hands = handsOf(f.signals, f.w, f.h);
  if (!hands.length) return [f.w / 2, f.h / 2];
  const gap = (hd) => Math.hypot(hd.points[8][0] - hd.points[12][0], hd.points[8][1] - hd.points[12][1]) / hd.size;
  const p = hands.reduce((a, b) => (gap(b) < gap(a) ? b : a)).points;
  return [(p[8][0] + p[12][0] + p[6][0]) / 3, (p[8][1] + p[12][1] + p[6][1]) / 3];
}

// The face, unless the "eyes" sit inside a tracked hand: on a hand close-up the body tracker sees a face in the knuckles.
function trustedFace(f) {
  const face = faceOf(f.signals, f.w, f.h);
  if (!face) return null;
  for (const hand of handsOf(f.signals, f.w, f.h)) {
    const xs = hand.points.map((p) => p[0]), ys = hand.points.map((p) => p[1]);
    if (face.eyes[0] > Math.min(...xs) && face.eyes[0] < Math.max(...xs) && face.eyes[1] > Math.min(...ys) && face.eyes[1] < Math.max(...ys)) return null;
  }
  return face;
}

function sprite(c, img, x, y, size, alpha) {
  if (alpha <= 0) return;
  c.globalAlpha = alpha;
  c.drawImage(img, x - size / 2, y - size / 2, size, size);
  c.globalAlpha = 1;
}

// The rush: streaks on black flying away from a vanishing point, with white splats among them.
// Each streak keeps its place on screen and only its direction follows the point, so the point
// can leave the frame and the streaks then run side by side. `white` turns it all to light.
function rush(c, a, [vx, vy], t, s, w, h, white) {
  const sec = t / 1000;
  c.fillStyle = '#040107';
  c.fillRect(0, 0, w, h);
  // A streak or splat: its direction from the point, and how far along that line it is now.
  const along = (i, speed) => {
    const dx = (rand(i) * 1.3 - 0.15) * w - vx, dy = (rand(i + 300) * 1.3 - 0.15) * h - vy, d = Math.hypot(dx, dy) || 1;
    const reach = clamp(d / (s * 0.5), 0.15, 2.4);
    return [dx / d, dy / d, d + ((rand(i + 900) + sec * speed) % 1 - 0.5) * s * 0.9 * reach, reach];
  };
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';
  STREAKS.forEach(([colour, width], group) => {
    c.strokeStyle = colour;
    c.lineWidth = s * width * (1 + 2 * white);
    c.beginPath();
    for (let i = group; i < 240; i += STREAKS.length) {
      const [ux, uy, mid, reach] = along(i, 1.1 + 1.5 * rand(i + 1200));
      const len = s * (0.06 + 0.5 * rand(i + 600)) * reach, r0 = Math.max(mid - len / 2, s * 0.03), r1 = mid + len / 2;
      if (r1 <= r0) continue;
      c.moveTo(vx + ux * r0, vy + uy * r0);
      c.lineTo(vx + ux * r1, vy + uy * r1);
    }
    c.stroke();
  });
  c.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 6; i++) {
    const [ux, uy, mid, reach] = along(i + 5000, 0.7 + 0.5 * rand(i + 5100));
    if (mid < s * 0.1) continue;
    c.save();
    c.translate(vx + ux * mid, vy + uy * mid);
    c.rotate(Math.atan2(uy, ux));
    c.scale(2.2, 0.75);
    sprite(c, a.splats[i % a.splats.length], 0, 0, s * (0.1 + 0.12 * rand(i + 5200)) * reach, 0.95);
    c.restore();
  }
  if (white > 0) {
    const glare = c.createRadialGradient(vx, vy, 0, vx, vy, Math.hypot(w, h) * (0.15 + white));
    glare.addColorStop(0, `rgba(255,255,255,${white})`);
    glare.addColorStop(1, 'rgba(255,240,250,0)');
    c.fillStyle = glare;
    c.fillRect(0, 0, w, h);
  }
}

// The void: near-black, the turning ring with its fixed bright edge, the black disc, and the cloud
// band leaving the ring. `side` is the side of the subject the disc sits on (0: straight behind).
function voidScene(c, a, [hx, hy], side, t, w, h, settle) {
  const sec = t / 1000, zoom = (1.25 - 0.25 * settle) * (1 + 0.01 * Math.sin(sec * 2));
  c.fillStyle = '#02050b';
  c.fillRect(0, 0, w, h);
  const haze = c.createRadialGradient(hx, hy, a.R * 0.8, hx, hy, Math.max(w, h));
  haze.addColorStop(0, 'rgba(60,95,120,0.4)');
  haze.addColorStop(1, 'rgba(5,10,20,0)');
  c.fillStyle = haze;
  c.fillRect(0, 0, w, h);

  c.save();
  c.translate(hx, hy);
  c.scale(zoom, zoom);
  const half = a.swirl.width / 2;
  c.save();
  c.rotate(-sec * 0.25);
  c.drawImage(a.swirl, -half, -half);
  c.restore();
  c.globalCompositeOperation = 'lighter';
  c.drawImage(a.rim, -half, -half);
  c.globalCompositeOperation = 'source-over';
  // The band streams away from the subject's far side; with the disc straight behind, both ways.
  for (const dir of side ? [-side] : [-1, 1]) {
    c.save();
    c.scale(dir, 1);
    c.rotate(-0.08);
    const len = w, tall = h * 0.5, drift = Math.sin(sec * 0.7 + dir);
    c.drawImage(a.cloud, a.R * 0.45, -tall / 2, len, tall);
    c.globalAlpha = 0.5 + 0.25 * drift;
    c.drawImage(a.cloud, a.R * 0.45 + len * 0.05 * drift, -tall * 0.4, len * 1.1, tall * 0.8);
    c.globalAlpha = 1;
    c.restore();
  }
  c.fillStyle = '#000';
  c.beginPath(); c.arc(0, 0, a.r, 0, TAU); c.fill();
  c.restore();
}

// No cut-out: show the camera through a soft round window around the hand, so the user stays in the scene.
function handWindow(c, f, [x, y], s, tint) {
  const { w, h } = f, st = f.state;
  const hands = handsOf(f.signals, w, h);
  const [hx, hy] = hands.length ? hands[0].palm : [x, y];
  const r = Math.min(hands.length ? hands[0].size * 1.8 : s * 0.35, s * 0.6);
  st.window = layer(w, h, st.window);
  const g = st.window.getContext('2d');
  g.drawImage(f.source, 0, 0, w, h);
  g.globalCompositeOperation = 'destination-in';
  const mask = g.createRadialGradient(hx, hy, r * 0.6, hx, hy, r);
  mask.addColorStop(0, 'rgba(0,0,0,1)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = mask;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = tint;
  g.fillRect(0, 0, w, h);
  c.drawImage(st.window, 0, 0);
}

// The subject in the void: drained of colour and cold, with a thin pale edge of light.
function coldPerson(c, f, s) {
  const { w, h } = f, st = f.state;
  st.cold = layer(w, h, st.cold);
  const g = st.cold.getContext('2d');
  g.drawImage(f.person, 0, 0, w, h);
  // 'color' keeps each pixel's brightness and takes the fill's hue: one cheap pass, no filter.
  g.globalCompositeOperation = 'color';
  g.fillStyle = '#93a9cf';
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(f.person, 0, 0, w, h);

  st.rim = silhouette(f.person, '#d6ecff', st.rim);
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = 0.5;
  const d = s * 0.004;
  for (const [dx, dy] of [[0, -d], [-d, 0], [d, 0]]) c.drawImage(st.rim, dx, dy);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  c.drawImage(st.cold, 0, 0);
}

// A small blue light on each tracked eye.
function eyes(c, a, face, alpha) {
  if (!face) return;
  c.globalCompositeOperation = 'lighter';
  for (const [x, y] of [face.leftEye, face.rightEye]) {
    sprite(c, a.glow, x, y, face.eyeGap * 0.6, 0.4 * alpha);
    sprite(c, a.glow, x, y, face.eyeGap * 0.25, 0.9 * alpha);
  }
  c.globalCompositeOperation = 'source-over';
}

// Draws one big pre-rendered layer per frame, invisibly, while the room bleaches, so the browser
// uploads them before they are needed instead of stalling on all of them at once.
function warmUp(c, a, st) {
  const all = [a.swirl, a.rim, a.cloud, ...a.splats, ...a.titles];
  st.warmed ??= 0;
  if (st.warmed >= all.length) return;
  c.globalAlpha = 0.004;
  c.drawImage(all[st.warmed++], 0, 0, 1, 1);
  c.globalAlpha = 1;
}

export default function infiniteVoid(c, f) {
  const { w, h, t } = f;
  const s = Math.min(w, h), a = assets(w, h);
  const st = f.state;
  const face = trustedFace(f);
  // Remember where the sign was made and where the subject was, so the ink has one centre.
  if (!st.sign || t < BLEACH) {
    st.sign = signPoint(f);
    st.origin = face ? face.eyes : st.sign;
  }
  const cutOut = personCoverage(f) > 0.01;

  if (t < BLEACH) {
    // The room bleaches to white; the subject keeps their colour.
    c.drawImage(f.source, 0, 0, w, h);
    c.fillStyle = `rgba(250,246,248,${0.94 * smooth(0, BLEACH * 0.8, t)})`;
    c.fillRect(0, 0, w, h);
    c.drawImage(f.person, 0, 0, w, h);
    warmUp(c, a, st);
    return;
  }

  // Which side of the subject the disc sits on: the one with more room. Chosen once, from the tracked
  // face, so the call and the mirrored preview agree. No face: straight behind, in the middle.
  if (st.side === undefined) {
    st.side = face ? (face.eyes[0] > w / 2 ? -1 : 1) : 0;
    st.hole = [face ? clamp(face.eyes[0] + st.side * w * 0.3, w * 0.2, w * 0.8) : w / 2, h * 0.45];
  }
  const { side, hole, origin } = st;

  if (t < VOID) {
    // The rush. Its vanishing point starts behind the subject, swings far out to the disc's side and
    // comes back to where the disc will be as everything whitens.
    const out = smooth(1400, 2100, t) - smooth(2600, WHITEN, t), home = smooth(2600, WHITEN, t);
    const vp = [lerp(origin[0], hole[0], home) + side * w * 2.4 * out, lerp(origin[1], hole[1], home)];
    const white = smooth(WHITEN, VOID, t);
    rush(c, a, vp, t, s, w, h, white);

    if (t < BURST_END) {
      // The bleached room is still there outside the growing ink blot.
      const k = (t - BLEACH) / (BURST_END - BLEACH);
      st.room = layer(w, h, st.room);
      const g = st.room.getContext('2d');
      g.drawImage(f.source, 0, 0, w, h);
      g.fillStyle = 'rgba(250,246,248,0.94)';
      g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'destination-out';
      blotPath(g, a.blots[0], origin[0], origin[1], s * (0.04 + 3 * k ** 1.8));
      g.fill();
      c.drawImage(st.room, 0, 0);
    }

    const shade = 0.22 * smooth(BLEACH, BURST_END, t);
    if (cutOut) {
      const p = f.person.getContext('2d');
      p.globalCompositeOperation = 'source-atop';
      p.fillStyle = `rgba(45,10,80,${shade})`;
      p.fillRect(0, 0, w, h);
      p.globalCompositeOperation = 'source-over';
      c.drawImage(f.person, 0, 0, w, h);
    } else if (t >= BURST_END) handWindow(c, f, st.sign, s, `rgba(45,10,80,${shade})`);
    eyes(c, a, face, smooth(BLEACH, BURST_END, t));
    if (white > 0) { c.fillStyle = `rgba(255,255,255,${white * white})`; c.fillRect(0, 0, w, h); }
    return;
  }

  voidScene(c, a, hole, side, t, w, h, smooth(VOID, VOID + 900, t));

  // The end: white ink spreads along the cloud band, behind the subject.
  const inkOut = smooth(f.duration - 850, f.duration - 100, t);
  if (inkOut > 0) {
    c.save();
    c.translate(hole[0] - side * w * 0.3, hole[1]);
    c.scale(-side || 1, 1);
    c.rotate(-0.08);
    c.fillStyle = '#f4f8ff';
    blotPath(c, a.blots[1], 0, 0, s * (0.03 + 0.42 * inkOut), 3.4, 0.5);
    c.fill();
    c.restore();
  }

  if (cutOut) coldPerson(c, f, s);
  else handWindow(c, f, st.sign, s, 'rgba(70,115,190,0.3)');
  eyes(c, a, face, 1);

  const flash = 1 - smooth(VOID, VOID + 450, t);
  if (flash > 0) { c.fillStyle = `rgba(255,255,255,${flash})`; c.fillRect(0, 0, w, h); }

  // Title cards on the side away from the disc: 領域展開 first, then 無量空処 slams in larger, to its
  // left, as the columns are read. With the disc in the middle they take one edge each.
  const t1 = t - VOID - 250, t2 = t - VOID - 1000;
  const [x1, x2] = side < 0 ? [0.95, 0.86] : side > 0 ? [0.16, 0.07] : [0.93, 0.08];
  if (t1 > 0) {
    const card = a.titles[0], k = smooth(0, 300, t1);
    c.globalAlpha = k;
    c.drawImage(card, w * x1 - card.width / 2, h * 0.06 + (1 - k) * h * 0.03);
    c.globalAlpha = 1;
    caption(c, 'DOMAIN EXPANSION', w / 2, h * 0.87, h * 0.03, 600, h * 0.014, k);
  }
  if (t2 > 0) {
    const card = a.titles[1], pop = easeOutBack(clamp(t2 / 350)), k = smooth(0, 150, t2);
    const cw = card.width * (1.6 - 0.6 * pop), ch = card.height * (1.6 - 0.6 * pop);
    c.globalAlpha = k;
    c.drawImage(card, w * x2 - cw / 2, h * 0.47 - ch / 2, cw, ch);
    c.globalAlpha = 1;
    caption(c, 'INFINITE VOID', w / 2, h * 0.95, h * 0.075, 800, h * 0.006, k);
    // A white hit as the name lands.
    const hit = 0.4 * (1 - smooth(0, 250, t2));
    if (hit > 0) { c.fillStyle = `rgba(255,255,255,${hit})`; c.fillRect(0, 0, w, h); }
  }
}
