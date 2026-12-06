// The Snap: a flash and a shock ring from the snapping hand, a beat of stillness, then the person
// crumbles into ash that streams away sideways. The room is left behind, the dust settles, a dry
// line lands, and the person comes back.
//
// The dissolve runs on a frozen copy of the snap moment, so the ember edge, the dust and the cut-out
// always agree. Per frame the only pixel loop is over a tiny (w/3) threshold map.

import { TAU, clamp, lerp, smooth, rand, easeOutBack, layer, handsOf, IMPACT_FONT } from './toolkit.js';

const DISSOLVE_START = 900;
const DISSOLVE_END = 3600;
const RETURN_AT = 5000;
const RETURN_END = 5800;
const THR_FROM = -0.08, THR_TO = 1.04;   // the sweep threshold runs a little past 0..1 so every pixel is eaten
const PARTICLES = 1100;
const DOWNSCALE = 3;                     // the threshold map is the frame divided by this
const EDGE = 0.02, EMBER = 0.045;        // softness of the cut, and how wide the glowing rim is (in field units)
const FONT_SERIF = '"Iowan Old Style", "Palatino Linotype", Georgia, "Times New Roman", serif';

const LINES = [
  'PERFECTLY BALANCED, AS ALL SPRINTS SHOULD BE',
  'HALF THE BACKLOG: GONE',
  'THEY HAVE LEFT THE MEETING',
  'REDUCED TO ATOMS (AND ACTION ITEMS)',
  'THE STANDUP HAS BEEN HALVED',
  'NO MORE NOTES. NO MORE NEXT STEPS',
  'ANOTHER ONE BITES THE DUST',
  'THEIR CALENDAR IS NOW FREE',
  'THIS COULD HAVE BEEN AN EMAIL',
  'SCOPE CREEP: ELIMINATED',
];

// Smooth value noise on a lattice: stable, cheap, and made once.
function valueNoise(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const at = (i, j) => rand(i * 57 + j * 131 + seed);
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return lerp(lerp(at(ix, iy), at(ix + 1, iy), sx), lerp(at(ix, iy + 1), at(ix + 1, iy + 1), sx), sy);
}

// Cold, dusty grade shared by the frozen room and the frozen person.
function gradeInto(g, image, w, h, tinted) {
  g.filter = 'saturate(0.6) contrast(1.06) brightness(0.9)';
  g.drawImage(image, 0, 0, w, h);
  g.filter = 'none';
  g.globalCompositeOperation = tinted ? 'source-atop' : 'source-over';
  g.fillStyle = 'rgba(95,110,140,0.14)';
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
}

// Pushes partly transparent pixels towards opaque by stacking the canvas on itself, so a soft cut-out
// becomes a solid footprint with only its rim left feathered.
function saturate(g, canvas) {
  for (let i = 0; i < 3; i++) g.drawImage(canvas, 0, 0);
}

// A stand-in for the room behind the person: the sharp frame everywhere except the person's outline
// (grown a little), which is filled with blurred colour borrowed from the pixels around it.
function buildRoom(f, graded, footprint, sw, sh) {
  const { w, h } = f;
  const room = layer(w, h), r = room.getContext('2d');
  r.drawImage(graded, 0, 0);

  // The person's footprint, grown so no hair or sleeve fringe survives.
  const hole = layer(sw, sh), hg = hole.getContext('2d');
  const grow = sw * 0.007;
  for (let i = 0; i < 12; i++) hg.drawImage(footprint, Math.cos((i / 12) * TAU) * grow, Math.sin((i / 12) * TAU) * grow);
  hg.drawImage(footprint, 0, 0);
  saturate(hg, hole);

  // Surrounding colour only: the frame minus the footprint. Blurs of this fade out inside the hole, so
  // stacking wide to narrow blurs fills it from the outside in.
  const around = layer(sw, sh), a = around.getContext('2d');
  a.drawImage(graded, 0, 0, sw, sh);
  a.globalCompositeOperation = 'destination-out';
  a.drawImage(hole, 0, 0);

  // Underlay: the average colour of the surroundings as a solid fill (read back un-premultiplied),
  // so none of the person's own colour shows through and the fill is fully opaque.
  const fill = layer(sw, sh), g = fill.getContext('2d');
  const mean = layer(1, 1), mg = mean.getContext('2d', { willReadFrequently: true });
  mg.imageSmoothingQuality = 'high';
  mg.drawImage(around, 0, 0, 1, 1);
  const [mr, mgr, mb] = mg.getImageData(0, 0, 1, 1).data;
  g.fillStyle = `rgb(${mr},${mgr},${mb})`;
  g.fillRect(0, 0, sw, sh);
  for (const [radius, times] of [[0.3, 4], [0.14, 3], [0.06, 2], [0.02, 1]]) {
    g.filter = `blur(${sw * radius}px)`;
    for (let i = 0; i < times; i++) g.drawImage(around, 0, 0);
  }
  g.filter = 'none';
  // Feather the hole's edge so the smudge melts into the sharp room.
  const soft = layer(sw, sh), s = soft.getContext('2d');
  s.filter = `blur(${sw * 0.005}px)`;
  s.drawImage(hole, 0, 0);
  s.filter = 'none';
  saturate(s, soft);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(soft, 0, 0);
  r.imageSmoothingQuality = 'high';
  r.drawImage(fill, 0, 0, w, h);
  return room;
}

// Everything that depends on the snap moment, built once on the first frame.
function setup(f) {
  const { w, h } = f, sw = Math.round(w / DOWNSCALE), sh = Math.round(h / DOWNSCALE);
  const st = f.state;

  const graded = layer(w, h);
  gradeInto(graded.getContext('2d'), f.source, w, h, false);
  const vignette = graded.getContext('2d').createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, Math.hypot(w, h) / 2);
  vignette.addColorStop(0, 'rgba(20,18,16,0)');
  vignette.addColorStop(1, 'rgba(20,18,16,0.5)');
  graded.getContext('2d').fillStyle = vignette;
  graded.getContext('2d').fillRect(0, 0, w, h);

  st.person = layer(w, h);
  gradeInto(st.person.getContext('2d'), f.person, w, h, true);

  // The person's footprint and the room colours at the small size, read once.
  const personSmall = layer(sw, sh), p = personSmall.getContext('2d', { willReadFrequently: true });
  p.drawImage(f.person, 0, 0, sw, sh);
  const alpha = p.getImageData(0, 0, sw, sh).data;
  const colourSmall = layer(sw, sh), cg = colourSmall.getContext('2d', { willReadFrequently: true });
  cg.drawImage(f.person, 0, 0, sw, sh);
  const colour = cg.getImageData(0, 0, sw, sh).data;

  let x0 = sw, x1 = 0, y0 = sh, y1 = 0, count = 0;
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      if (alpha[(y * sw + x) * 4 + 3] < 100) continue;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); count++;
    }
  }
  st.empty = count < 20;

  // The sweep field: low values are eaten first. It runs from the right edge of the person to the left
  // and from the feet upward, broken up by noise so the front is ragged and comes away in clumps.
  const field = new Float32Array(sw * sh);
  let lo = Infinity, hi = -Infinity;
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const nx = (x - x0) / Math.max(1, x1 - x0), ny = (y - y0) / Math.max(1, y1 - y0);
      const sweep = 0.8 * (1 - nx) + 0.2 * (1 - ny);
      const nz = 0.5 * valueNoise(x / 9, y / 9, 3) + 0.3 * valueNoise(x / 4, y / 4, 17) + 0.2 * valueNoise(x / 1.8, y / 1.8, 41);
      const v = 0.6 * sweep + 0.4 * nz;
      field[y * sw + x] = v;
      if (alpha[(y * sw + x) * 4 + 3] >= 100) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    }
  }
  for (let i = 0; i < field.length; i++) field[i] = (field[i] - lo) / Math.max(1e-6, hi - lo);
  st.field = field;
  st.sw = sw; st.sh = sh;
  st.mask = layer(sw, sh);
  st.embers = layer(sw, sh);
  st.scratch = layer(w, h);

  // Dust: each grain starts on a person pixel at the moment the sweep reaches it, so the cloud comes
  // from exactly where the body is being eaten. Everything else about a grain is a constant of its index.
  const grains = [];
  for (let i = 0; i < PARTICLES && !st.empty; i++) {
    let px = 0, py = 0, tries = 0;
    do {
      px = Math.floor(rand(i * 3.1 + tries * 7.7) * sw);
      py = Math.floor(rand(i * 5.3 + tries * 2.9 + 1) * sh);
      tries++;
    } while (alpha[(py * sw + px) * 4 + 3] < 100 && tries < 60);
    const k = (py * sw + px) * 4, v = field[py * sw + px];
    const ember = rand(i + 900) < 0.14;
    // Ash takes a good part of its colour from the body it came off, so a red jumper sheds reddish dust.
    const mix = 0.18, base = [112, 102, 92];
    const shade = 0.65 + rand(i + 20) * 0.5;   // one brightness per grain, so ash stays grey-brown instead of confetti
    const rgb = ember ? [255, 140 + rand(i + 5) * 90, 40 + rand(i + 6) * 40]
      : [0, 1, 2].map((c) => Math.round(lerp(base[c], colour[k + c] * 0.7, mix) * shade));
    grains.push({
      x: (px + rand(i + 31)) * DOWNSCALE, y: (py + rand(i + 32)) * DOWNSCALE,
      born: DISSOLVE_START + clamp((v - THR_FROM) / (THR_TO - THR_FROM)) * (DISSOLVE_END - DISSOLVE_START),
      life: ember ? 0.7 + rand(i + 7) * 0.9 : 1.3 + rand(i + 8) * 1.7,
      size: (ember ? 0.003 : 0.0025 + Math.pow(rand(i + 9), 3) * 0.011) * h,
      wind: 0.22 + rand(i + 10) * 0.6, lift: 0.02 + rand(i + 11) * 0.14,
      wobble: 0.01 + rand(i + 12) * 0.03, speed: 2 + rand(i + 13) * 4, phase: rand(i + 14) * TAU,
      colour: `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`, ember,
    });
  }
  st.grains = grains;

  // The cut-out's alpha is soft and patchy where the tracker is unsure, so the footprint is a hard threshold of it.
  const footprint = layer(sw, sh), fg = footprint.getContext('2d');
  const solid = fg.createImageData(sw, sh);
  for (let i = 0; i < sw * sh; i++) solid.data[i * 4 + 3] = alpha[i * 4 + 3] >= 60 ? 255 : 0;
  fg.putImageData(solid, 0, 0);
  st.room = buildRoom(f, graded, footprint, sw, sh);
  st.line = LINES[Math.floor(f.chance * LINES.length)];

  // Where the snap happened: the highest tracked hand, else right of centre at about chest height.
  const hands = handsOf(f.signals, w, h);
  st.hand = hands.length
    ? hands.reduce((a, b) => (b.palm[1] < a.palm[1] ? b : a)).points[8]
    : [w * 0.68, h * 0.5];
}

// Rewrites the two small threshold maps for this moment: the person's remaining shape (white, soft
// edge) and its glowing ember rim. Colour is per pixel, which is why this is a loop; it is tiny.
function updateMasks(st, thr, t) {
  const { sw, sh, field } = st;
  const m = st.mask.getContext('2d'), e = st.embers.getContext('2d');
  st.maskImage ??= m.createImageData(sw, sh);
  st.emberImage ??= e.createImageData(sw, sh);
  const mask = new Uint32Array(st.maskImage.data.buffer), ember = new Uint32Array(st.emberImage.data.buffer);
  const flicker = t / 70;
  for (let i = 0; i < field.length; i++) {
    const d = field[i] - thr;
    if (d <= 0) { mask[i] = 0; ember[i] = 0; continue; }
    const a = Math.min(1, d / EDGE);
    mask[i] = ((a * 255) << 24) | 0xffffff;
    const rim = 1 - Math.min(1, d / EMBER);
    if (rim <= 0) { ember[i] = 0; continue; }
    // Hot white-yellow at the very edge, cooling to deep orange further in, with a slow shimmer.
    const heat = rim * rim * (0.8 + 0.2 * Math.sin(flicker + i * 0.37));
    const r = 255, g = 50 + 190 * heat, b = 10 + 110 * heat * heat;
    ember[i] = ((Math.min(1, rim * 1.4) * a * 255) << 24) | (b << 16) | (g << 8) | r;
  }
  m.putImageData(st.maskImage, 0, 0);
  e.putImageData(st.emberImage, 0, 0);
}

// The person as far as it has been eaten, plus the ember rim, onto c.
function drawPerson(c, f, thr) {
  const { w, h, state: st, t } = f;
  if (thr > THR_TO) return;
  if (thr <= THR_FROM) { c.drawImage(st.person, 0, 0); return; }
  updateMasks(st, thr, t);
  const s = st.scratch.getContext('2d');
  s.imageSmoothingQuality = 'high';
  s.globalCompositeOperation = 'source-over';
  s.clearRect(0, 0, w, h);
  s.drawImage(st.person, 0, 0);
  s.globalCompositeOperation = 'destination-in';
  s.drawImage(st.mask, 0, 0, w, h);
  c.drawImage(st.scratch, 0, 0);

  // Ember rim: the same silhouette, recoloured by the rim map, added on top as light.
  s.globalCompositeOperation = 'source-over';
  s.clearRect(0, 0, w, h);
  s.drawImage(st.person, 0, 0);
  s.globalCompositeOperation = 'source-in';
  s.drawImage(st.embers, 0, 0, w, h);
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.drawImage(st.scratch, 0, 0);
  c.restore();
}

// Ash and embers. A grain's place is a pure function of its age: it is carried sideways by a wind
// that builds up, rises, and wobbles more the older it gets.
function drawDust(c, f) {
  const { t, h } = f;
  c.save();
  for (const g of f.state.grains) {
    const age = (t - g.born) / 1000;
    if (age < 0 || age > g.life) continue;
    const u = age / g.life;
    const alpha = Math.min(1, age * 6) * (1 - u) * (1 - u * 0.4);
    const sway = Math.sin(age * g.speed + g.phase) * g.wobble * h * Math.min(1.5, age * 2);
    const x = g.x + h * g.wind * Math.pow(age, 1.35) + Math.cos(age * g.speed * 0.7 + g.phase) * g.wobble * h * 0.5 * age;
    const y = g.y - h * g.lift * age + sway;
    c.globalAlpha = alpha * (g.ember ? 0.95 : 0.85);
    c.globalCompositeOperation = g.ember ? 'lighter' : 'source-over';
    c.fillStyle = g.colour;
    const size = g.size * (g.ember ? 1 - u * 0.5 : 1 + u * 0.3);
    // Stretched along the wind so the cloud reads as streaming rather than as falling squares.
    c.beginPath();
    c.ellipse(x, y, size * 1.4, size * 0.7, -0.25, 0, TAU);
    c.fill();
  }
  c.restore();
}

// White flash, then a pair of thin shock rings that spread from the hand.
function drawSnapBurst(c, f) {
  const { t, w, h } = f, [hx, hy] = f.state.hand;
  // The renderer fades the whole effect in over 300 ms, so the flash sits just inside that: under 150 ms long.
  const flash = Math.sin(clamp((t - 40) / 140) * Math.PI);
  if (flash > 0) {
    c.fillStyle = `rgba(255,255,255,${flash})`;
    c.fillRect(0, 0, w, h);
  }
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';
  for (const delay of [0, 110]) {
    const u = clamp((t - delay) / 650);
    if (u <= 0 || u >= 1) continue;
    const r = lerp(0.02, 0.42, 1 - Math.pow(1 - u, 3)) * h;
    c.strokeStyle = `rgba(235,240,255,${0.8 * (1 - u)})`;
    c.lineWidth = h * 0.012 * (1 - u) + 1;
    c.beginPath();
    c.arc(hx, hy, r, 0, TAU);
    c.stroke();
  }
  c.restore();
}

// "SNAP" in comic capitals popping beside the hand, tilted, kept inside the frame.
function drawSnapWord(c, f) {
  const { t, w, h, state: st } = f;
  const alpha = smooth(0, 90, t) * (1 - smooth(650, 950, t));
  if (alpha <= 0) return;
  const size = h * 0.07;
  c.save();
  c.font = `900 ${size}px ${IMPACT_FONT}`;
  st.snapWidth ??= c.measureText('SNAP').width;
  const x = clamp(st.hand[0] + h * 0.1, st.snapWidth / 2 + h * 0.03, w - st.snapWidth / 2 - h * 0.03);
  const y = clamp(st.hand[1] - h * 0.08, size * 1.2, h - size);
  const pop = easeOutBack(clamp(t / 220));
  c.globalAlpha = alpha;
  c.translate(x, y);
  c.rotate(-0.16);
  c.scale(pop, pop);
  c.lineJoin = 'round';
  c.lineWidth = size * 0.16;
  c.strokeStyle = '#111';
  c.fillStyle = '#ffe14a';
  c.textAlign = 'center';
  c.strokeText('SNAP', 0, 0);
  c.fillText('SNAP', 0, 0);
  c.restore();
}

// Film-subtitle line in the lower third, with a soft shadow; shrinks to fit narrow frames.
function subtitle(c, f, text, alpha, family, style, spacing) {
  if (alpha <= 0) return;
  const { w, h } = f;
  let size = h * 0.062;
  c.save();
  c.font = `${style} ${size}px ${family}`;
  c.letterSpacing = `${spacing * size}px`;
  const width = c.measureText(text).width;
  const max = w * 0.9;
  if (width > max) {
    size *= max / width;
    c.font = `${style} ${size}px ${family}`;
    c.letterSpacing = `${spacing * size}px`;
  }
  c.textAlign = 'center';
  c.fillStyle = `rgba(255,255,255,${alpha})`;
  c.shadowColor = `rgba(0,0,0,${0.9 * alpha})`;
  c.shadowBlur = size * 0.3;
  c.fillText(text, w / 2, h * 0.88);
  c.restore();
}

export default function theSnap(c, f) {
  const { t, w, h } = f, st = f.state;
  if (!st.room) setup(f);

  c.drawImage(st.room, 0, 0);
  const u = clamp((t - DISSOLVE_START) / (DISSOLVE_END - DISSOLVE_START));
  const thr = st.empty ? THR_TO + 1 : lerp(THR_FROM, THR_TO, u);
  drawPerson(c, f, thr);
  drawDust(c, f);

  // The person fades back in: the live frame returns over the stand-in.
  const back = smooth(RETURN_AT, RETURN_END, t);
  if (back > 0) {
    c.globalAlpha = back;
    c.drawImage(f.source, 0, 0, w, h);
    c.globalAlpha = 1;
  }

  drawSnapBurst(c, f);
  drawSnapWord(c, f);
  subtitle(c, f, "I DON'T FEEL SO GOOD...", smooth(500, 900, t) * (1 - smooth(3300, 3700, t)), FONT_SERIF, 'italic 400', 0.03);
  subtitle(c, f, st.line, smooth(3700, 4000, t) * (1 - smooth(5200, 5600, t)), '"Helvetica Neue", Arial, sans-serif', '700', 0.04);
}
