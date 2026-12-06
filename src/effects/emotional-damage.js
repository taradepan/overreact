// Emotional Damage: a video-game critical hit. Red flash and screen shake, the caption slams in,
// damage numbers rise off the subject's head, the health bar drains, and the screen cracks.

import { TAU, smooth, rand, lerp, clamp, easeOutBack, faceOf } from './toolkit.js';

const FONT = '"Arial Black", Impact, "Helvetica Neue", sans-serif';
const HIT_COLOURS = [[0, '#fff7a0'], [0.35, '#ffd400'], [0.7, '#ff6a00'], [1, '#e0001b']];

// Heavy italic capitals with a yellow-to-red fill, a dark red extrusion and a thick black outline.
function hitText(c, text, x, y, size) {
  c.font = `italic 900 ${size}px ${FONT}`;
  c.textAlign = 'center';
  c.lineJoin = 'round';
  c.lineWidth = size * 0.2;
  c.strokeStyle = '#000';
  for (let d = size * 0.1; d > 0; d -= size * 0.025) c.strokeText(text, x + d * 0.6, y + d);
  c.strokeText(text, x, y);
  c.fillStyle = '#7a0010';
  c.fillText(text, x + size * 0.05, y + size * 0.06);
  const fill = c.createLinearGradient(0, y - size * 0.75, 0, y);
  for (const [at, colour] of HIT_COLOURS) fill.addColorStop(at, colour);
  c.fillStyle = fill;
  c.fillText(text, x, y);
}

// The two caption lines, each on its own canvas sized to fit the frame, drawn once per run.
function captionLines(w, h) {
  return ['EMOTIONAL', 'DAMAGE'].map((text) => {
    const probe = document.createElement('canvas').getContext('2d');
    probe.font = `italic 900 100px ${FONT}`;
    const size = Math.min(h * 0.17, (w * 0.74) / (probe.measureText(text).width / 100));
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(w * 0.74 + size * 0.6);
    canvas.height = Math.ceil(size * 1.3);
    hitText(canvas.getContext('2d'), text, canvas.width / 2, size * 0.95, size);
    return { canvas, size };
  });
}

// The critical hit number with its CRITICAL! label, in two label colours so it can blink.
function critSprites(h) {
  const size = h * 0.13;
  return ['#fff', '#ffd400'].map((colour) => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(size * 4.2);
    canvas.height = Math.ceil(size * 1.9);
    const c = canvas.getContext('2d');
    hitText(c, '-9999', canvas.width / 2, size * 1.65, size);
    c.font = `italic 900 ${size * 0.32}px ${FONT}`;
    c.lineWidth = size * 0.08;
    c.strokeText('CRITICAL!', canvas.width / 2, size * 0.5);
    c.fillStyle = colour;
    c.fillText('CRITICAL!', canvas.width / 2, size * 0.5);
    return canvas;
  });
}

// Spider-web glass cracks around (x, y), drawn once per run. The centre stays clear so the face shows.
function cracks(w, h, x, y) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  const s = Math.min(w, h), hole = s * 0.12, reach = Math.hypot(w, h);
  const spokes = [];
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * TAU + (rand(i) - 0.5) * 0.3;
    const points = [];
    for (let r = hole, k = 0; r < reach; r += s * (0.05 + rand(i * 31 + k) * 0.09), k++) {
      const a = angle + (rand(i * 57 + k) - 0.5) * 0.12;
      points.push([x + Math.cos(a) * r, y + Math.sin(a) * r, r]);
    }
    spokes.push(points);
  }
  const path = new Path2D();
  for (const points of spokes) {
    path.moveTo(points[0][0], points[0][1]);
    for (const [px, py] of points) path.lineTo(px, py);
  }
  // Rings joining neighbouring spokes, denser near the impact.
  for (let ring = 0; ring < 4; ring++) {
    const r = hole * (1.3 + ring * ring * 0.9);
    for (let i = 0; i < spokes.length; i++) {
      if (rand(ring * 13 + i) < 0.3) continue;
      const a = spokes[i].find((p) => p[2] >= r), b = spokes[(i + 1) % spokes.length].find((p) => p[2] >= r * (0.9 + rand(i + ring) * 0.2));
      if (!a || !b) continue;
      path.moveTo(a[0], a[1]);
      path.quadraticCurveTo((a[0] + b[0]) / 2 + (x - (a[0] + b[0]) / 2) * 0.08, (a[1] + b[1]) / 2 + (y - (a[1] + b[1]) / 2) * 0.08, b[0], b[1]);
    }
  }
  c.lineJoin = 'round';
  c.strokeStyle = 'rgba(0,0,0,0.55)';
  c.lineWidth = s * 0.006;
  c.translate(1.5, 1.5);
  c.stroke(path);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.strokeStyle = 'rgba(255,255,255,0.85)';
  c.lineWidth = s * 0.0025;
  c.stroke(path);
  return canvas;
}

// Follow-up hits: [text, start ms, size as a fraction of h, offset from the head in face widths].
const NUMBERS = [['-999', 750, 0.07, 1.5, 0.1], ['-420', 1000, 0.06, 2.3, 0.9], ['-1337', 1250, 0.065, 1.3, 1.5], ['-69', 1500, 0.055, 2.5, -0.5], ['-9001', 1750, 0.06, 1.7, 2.2]];

export default function emotionalDamage(c, f) {
  const { w, h, t, state } = f;
  const s = Math.min(w, h);

  // Head position, eased so tracking jitter does not wobble the numbers.
  const face = faceOf(f.signals, w, h);
  const head = face ? [face.eyes[0], face.eyes[1] - face.width * 0.6] : [w / 2, h * 0.3];
  const faceWidth = Math.max(face ? face.width : s * 0.22, s * 0.14);
  state.head ??= head;
  state.head = [lerp(state.head[0], head[0], 0.3), lerp(state.head[1], head[1], 0.3)];
  state.impact ??= face ? face.nose : [w / 2, h * 0.38];
  state.lines ??= captionLines(w, h);
  state.cracks ??= cracks(w, h, state.impact[0], state.impact[1]);
  state.crit ??= critSprites(h);
  // The side of the head with more room, for the damage numbers.
  state.side ??= head[0] < w / 2 ? 1 : -1;

  // Screen shake: a big kick at the hit, smaller ones as each caption line lands.
  const kick = (at, size) => (t >= at ? size * Math.exp(-(t - at) / 160) : 0);
  const shake = s * (kick(0, 0.06) + kick(450, 0.025) + kick(650, 0.03));
  const frame = Math.floor(t / 33);
  const dx = (rand(frame) * 2 - 1) * shake, dy = (rand(frame + 500) * 2 - 1) * shake;

  // Camera: inverted for the first frames of the hit, then losing colour in the aftermath.
  const drain = smooth(600, 1400, t);
  c.save();
  c.translate(w / 2 + dx, h / 2 + dy);
  c.rotate((rand(frame + 900) * 2 - 1) * shake * 0.0008);
  c.scale(1.08, 1.08);
  c.filter = t < 70 ? 'invert(1) contrast(1.4)' : `saturate(${lerp(1.15, 0.4, drain)}) contrast(${lerp(1.3, 1.1, drain)})`;
  c.drawImage(f.source, -w / 2, -h / 2, w, h);
  c.filter = 'none';
  c.restore();

  const flash = 1 - smooth(0, 320, t);
  if (flash > 0) {
    c.fillStyle = t < 70 ? `rgba(255,255,255,${0.6 * flash})` : `rgba(255,0,0,${0.75 * flash})`;
    c.fillRect(0, 0, w, h);
  }

  // Impact lines: black focus lines converging on the hit, gone within half a second.
  const lines = 1 - smooth(150, 500, t);
  if (lines > 0) {
    c.save();
    c.translate(state.impact[0] + dx, state.impact[1] + dy);
    c.fillStyle = `rgba(0,0,0,${0.85 * lines})`;
    c.beginPath();
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU + rand(i + frame * 7) * 0.12, spread = 0.008 + rand(i + 70) * 0.02;
      const r0 = s * (0.32 + rand(i + frame * 3) * 0.25) * (1.6 - lines * 0.6);
      c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      c.lineTo(Math.cos(a - spread) * w * 1.5, Math.sin(a - spread) * w * 1.5);
      c.lineTo(Math.cos(a + spread) * w * 1.5, Math.sin(a + spread) * w * 1.5);
    }
    c.fill();
    c.restore();
  }

  // Red vignette, pulsing like a low-health warning.
  const pulse = drain * (0.55 + 0.25 * Math.sin(t / 140));
  if (pulse > 0) {
    const vignette = c.createRadialGradient(w / 2, h / 2, s * 0.35, w / 2, h / 2, Math.hypot(w, h) / 2);
    vignette.addColorStop(0, 'rgba(160,0,0,0)');
    vignette.addColorStop(1, `rgba(200,0,0,${pulse})`);
    c.fillStyle = vignette;
    c.fillRect(0, 0, w, h);
  }

  // Cracked glass: appears at the hit and stays.
  if (t > 60) {
    c.globalAlpha = 0.9;
    c.drawImage(state.cracks, dx * 0.5, dy * 0.5);
    c.globalAlpha = 1;
  }

  drawHealthBar(c, w, h, t);
  drawNumbers(c, f, state, faceWidth);

  // The caption: each line slams in from huge with an overshoot, slightly rotated.
  state.lines.forEach(({ canvas, size }, i) => {
    const start = 200 + i * 200, k = easeOutBack((t - start) / 280);
    if (t < start) return;
    const scale = lerp(3.2, 1, k);
    const x = w / 2 + (i ? size * 0.25 : -size * 0.2);
    const y = h * 0.7 + i * size * 0.95;
    c.save();
    c.globalAlpha = smooth(start, start + 90, t);
    c.translate(x + dx * 0.4, y + dy * 0.4);
    c.rotate(-0.08);
    c.scale(scale, scale);
    c.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
    c.restore();
  });
}

// Fighting-game health bar: drains from full to empty with a lagging white chunk, then flashes.
function drawHealthBar(c, w, h, t) {
  const x = w * 0.18, y = h * 0.05, bw = w * 0.64, bh = h * 0.04;
  const appear = smooth(80, 250, t);
  if (appear <= 0) return;
  const hp = 1 - smooth(300, 1300, t), lag = 1 - smooth(550, 1600, t);
  const empty = hp <= 0, blink = empty && Math.floor(t / 180) % 2 === 0;   // under 3 blinks a second: others in the call see this too
  c.save();
  c.globalAlpha = appear;
  c.fillStyle = 'rgba(0,0,0,0.75)';
  c.fillRect(x - 6, y - 6, bw + 12, bh + 12);
  c.fillStyle = '#3a0006';
  c.fillRect(x, y, bw, bh);
  c.fillStyle = '#fff';
  c.fillRect(x, y, bw * lag, bh);
  const g = c.createLinearGradient(0, y, 0, y + bh);
  const colour = hp > 0.5 ? ['#b6ff6a', '#2fa800'] : hp > 0.2 ? ['#ffe866', '#d89a00'] : ['#ff7a6a', '#c00010'];
  g.addColorStop(0, colour[0]);
  g.addColorStop(1, colour[1]);
  c.fillStyle = g;
  c.fillRect(x, y, bw * hp, bh);
  c.lineWidth = 3;
  c.strokeStyle = blink ? '#ff1a1a' : '#fff';
  c.strokeRect(x - 2, y - 2, bw + 4, bh + 4);
  if (blink) {
    c.fillStyle = 'rgba(255,40,40,0.55)';
    c.fillRect(x, y, bw, bh);
  }
  c.font = `italic 900 ${bh * 1.15}px ${FONT}`;
  c.lineJoin = 'round';
  c.lineWidth = bh * 0.22;
  c.strokeStyle = '#000';
  c.fillStyle = '#ffd400';
  c.textAlign = 'right';
  c.strokeText('HP', x - 14, y + bh * 0.95);
  c.fillText('HP', x - 14, y + bh * 0.95);
  c.textAlign = 'left';
  c.font = `900 ${bh * 0.75}px ${FONT}`;
  c.fillStyle = empty ? (blink ? '#ff3030' : '#fff') : '#fff';
  const label = `${Math.round(9999 * hp)} / 9999`;
  c.strokeText(label, x + bw + 14, y + bh * 0.82);
  c.fillText(label, x + bw + 14, y + bh * 0.82);
  c.restore();
}

// The critical hit number pops out of the head and rises; smaller hits follow around it.
function drawNumbers(c, f, state, faceWidth) {
  const { w, h, t } = f;
  const head = state.head, side = state.side;
  const start = 380;
  if (t >= start) {
    // Pops out of the head, flies up beside it, then keeps drifting upward.
    const k = easeOutBack((t - start) / 300), fly = smooth(start, start + 350, t);
    const sprite = state.crit[Math.floor(t / 180) % 2];
    const tx = clamp(head[0] + side * (faceWidth * 1.1 + sprite.width * 0.42), sprite.width * 0.45, w - sprite.width * 0.45);
    const ty = Math.max(head[1], h * 0.22) - h * 0.08 * smooth(start, start + 2600, t);
    const scale = lerp(0.15, 1, k);
    c.save();
    c.globalAlpha = 1 - smooth(3000, 3500, t);
    c.translate(lerp(head[0], tx, fly), lerp(head[1] + faceWidth * 0.5, ty, fly));
    c.rotate(-0.06 * side);
    c.scale(scale, scale);
    c.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
    c.restore();
  }
  for (const [text, at, sizeOf, ox, oy] of NUMBERS) {
    if (t < at) continue;
    const life = (t - at) / 1100;
    if (life > 1) continue;
    const size = h * sizeOf;
    // Follow-up hits land on the other side of the head, below the critical number.
    const x = head[0] - side * faceWidth * ox, y = head[1] + faceWidth * oy - h * 0.14 * life;
    const pop = lerp(0.3, 1, easeOutBack(life * 5));
    c.save();
    c.globalAlpha = 1 - smooth(0.6, 1, life);
    c.translate(x, y);
    c.scale(pop, pop);
    c.font = `italic 900 ${size}px ${FONT}`;
    c.textAlign = 'center';
    c.lineJoin = 'round';
    c.lineWidth = size * 0.2;
    c.strokeStyle = '#000';
    c.strokeText(text, 0, 0);
    c.fillStyle = '#ff3b2f';
    c.fillText(text, 0, 0);
    c.restore();
  }
}
