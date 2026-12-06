// Web Shooter: the 🤟 hand shoots a web from the wrist. The picture gets a comic-book treatment (punchy
// colour, halftone dots, a panel border), action lines burst from the hand, a "THWIP!" pops beside it,
// the strands fly to an upper corner and spread into a big spider-web splat, and a yellow caption box
// lands. Only webs, comic lettering, halftone and speed lines: no characters or logos.

import { TAU, clamp, lerp, smooth, rand, easeOutBack, faceOf, handsOf, dist } from './toolkit.js';

const LINES = [
  'WITH GREAT POWER COMES GREAT MEETINGS',
  'MY SENSES ARE TINGLING',
  'FRIENDLY NEIGHBOURHOOD DEVELOPER',
  'CAUGHT THAT BUG',
  'THIS CALL COULD HAVE BEEN AN EMAIL',
  'HANGING OUT IN THE MEETING',
  'STUCK IN ANOTHER STANDUP',
  'SHIPPING FAST, STICKING FASTER',
  'NO ONE ASKED FOR THIS WEB',
  'TO BE CONTINUED...',
];
const COMIC = 'italic 900 {}px "Arial Black", Impact, "Helvetica Neue", sans-serif';
const YELLOW = '#ffd51f', RED = '#e8202a';
const SHOOT_AT = 100, SHOOT_MS = 200, SPLAT_AT = 500, SPLAT_MS = 550, CAPTION_AT = 1500, FADE_MS = 600;

const font = (size) => COMIC.replace('{}', Math.round(size));

// Prefers the hand that is actually making the sign (thumb, index and pinky out, middle folded), but any
// tracked hand will do: the effect is already running, so the gesture was seen.
function shooterHand(hands) {
  const isSign = ({ points: p }) =>
    dist(p[0], p[8]) > dist(p[0], p[5]) * 1.3 && dist(p[0], p[20]) > dist(p[0], p[17]) * 1.3 &&
    dist(p[0], p[12]) < dist(p[0], p[9]) * 1.25;
  return hands.find(isSign) ?? hands[0] ?? null;
}

// The wrist, eased so tracking jitter does not shake the web. Holds its last place if the hand is lost;
// with no hand at all the web comes from the lower right of the frame.
function wristOf(f) {
  const { w, h, t, state } = f;
  const hand = shooterHand(handsOf(f.signals, w, h));
  if (hand) {
    const target = { x: hand.points[0][0], y: hand.points[0][1], size: hand.size };
    state.wrist ??= target;
    const k = 1 - Math.exp(-Math.max(0, t - (state.wristT ?? t)) / 40);
    for (const key of ['x', 'y', 'size']) state.wrist[key] = lerp(state.wrist[key], target[key], k);
  }
  state.wristT = t;
  state.wrist ??= { x: w * 0.88, y: h * 0.93, size: h * 0.2 };
  return state.wrist;
}

// Halftone dots as a repeating tile, made once per run at a size that suits the frame.
function halftone(h) {
  const cell = Math.max(6, Math.round(h * 0.011)), tile = document.createElement('canvas');
  tile.width = tile.height = cell * 2;
  const g = tile.getContext('2d');
  g.fillStyle = '#000';
  // Two dots per tile, staggered, like a printed screen.
  for (const [x, y] of [[cell / 2, cell / 2], [cell * 1.5, cell * 1.5]]) {
    g.beginPath();
    g.arc(x, y, cell * 0.3, 0, TAU);
    g.fill();
  }
  return tile.getContext('2d').createPattern(tile, 'repeat');
}

// A point on a quadratic curve.
const bezier = (a, m, b, s) => a * (1 - s) * (1 - s) + 2 * m * s * (1 - s) + b * s * s;

// One sagging strand from (ax, ay) towards (bx, by), drawn from its start up to the fraction `reach`.
function strand(c, ax, ay, bx, by, sag, reach) {
  const mx = (ax + bx) / 2, my = (ay + by) / 2 + sag, steps = 20;
  c.beginPath();
  c.moveTo(ax, ay);
  for (let i = 1; i <= steps; i++) {
    const s = (i / steps) * reach;
    c.lineTo(bezier(ax, mx, bx, s), bezier(ay, my, by, s));
  }
  c.stroke();
}

// Strokes the current shape twice, a soft dark offset first, so the white web lifts off the picture.
function inkWeb(c, unit, draw) {
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.strokeStyle = 'rgba(0,0,0,0.4)';
  c.lineWidth = unit * 2.4;
  c.translate(unit * 1.3, unit * 1.8);
  draw();
  c.restore();
  c.save();
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.strokeStyle = 'rgba(255,255,255,0.96)';
  c.lineWidth = unit;
  draw();
  c.restore();
}

// A spider-web splat: radial spokes with concentric arcs that sag between them, growing outward.
// `reach` runs 0 to 1; each ring appears as the spokes pass it.
function splat(c, cx, cy, R, reach, seed, unit) {
  const spokes = 13, rings = 6, angle = (i) => (i / spokes) * TAU + (rand(seed + i) - 0.5) * 0.18;
  inkWeb(c, unit, () => {
    c.beginPath();
    for (let i = 0; i < spokes; i++) {
      const len = R * reach * lerp(0.85, 1, rand(seed + 50 + i));
      c.moveTo(cx, cy);
      c.lineTo(cx + Math.cos(angle(i)) * len, cy + Math.sin(angle(i)) * len);
    }
    c.stroke();
    for (let k = 1; k <= rings; k++) {
      const r = R * Math.pow(k / rings, 1.15);
      if (r > R * reach * 0.85) break;
      c.beginPath();
      for (let i = 0; i < spokes; i++) {
        const a0 = angle(i), a1 = angle(i + 1) + (i === spokes - 1 ? TAU : 0), mid = (a0 + a1) / 2;
        // The strand dips towards the centre between spokes, and a little down from its own weight.
        const sagR = r * 0.9;
        const x0 = cx + Math.cos(a0) * r, y0 = cy + Math.sin(a0) * r;
        if (i === 0) c.moveTo(x0, y0);
        c.quadraticCurveTo(cx + Math.cos(mid) * sagR, cy + Math.sin(mid) * sagR + r * 0.03,
          cx + Math.cos(a1) * r, cy + Math.sin(a1) * r);
      }
      c.stroke();
    }
  });
}

// Thin tapered streaks fanning out from the hand, the comic way to say "fast".
function actionLines(c, x, y, inner, outer, alpha, t) {
  if (alpha <= 0) return;
  const count = 34, step = Math.floor(t / 90);
  c.save();
  c.fillStyle = `rgba(255,255,255,${0.5 * alpha})`;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + (rand(i) - 0.5) * 0.1, width = lerp(0.004, 0.013, rand(i + 40));
    const r0 = inner * lerp(1, 1.5, rand(i + step * 31)), r1 = outer * lerp(0.7, 1, rand(i + 90));
    c.beginPath();
    c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
    c.lineTo(x + Math.cos(a - width) * r1, y + Math.sin(a - width) * r1);
    c.lineTo(x + Math.cos(a + width) * r1, y + Math.sin(a + width) * r1);
    c.fill();
  }
  c.restore();
}

// The "THWIP!" comic burst: a jagged yellow star with a red offset shadow and black outline.
function burst(c, x, y, R, tilt, scale, alpha) {
  if (scale <= 0 || alpha <= 0) return;
  const points = 13, outline = (r) => {
    c.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const a = (i / (points * 2)) * TAU, rr = r * (i % 2 ? lerp(0.58, 0.68, rand(i)) : lerp(0.95, 1.05, rand(i + 20)));
      c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr);
    }
    c.closePath();
  };
  c.save();
  c.globalAlpha *= alpha;
  c.translate(x, y);
  c.rotate(tilt);
  c.scale(scale, scale);
  c.lineJoin = 'miter';
  c.lineWidth = R * 0.06;
  c.strokeStyle = '#000';
  c.save();
  c.translate(R * 0.07, R * 0.08);
  c.fillStyle = RED;
  outline(R);
  c.fill();
  c.stroke();
  c.restore();
  c.fillStyle = YELLOW;
  outline(R);
  c.fill();
  c.stroke();
  // Lettering sized to fit the burst's inner circle.
  const size = R * 0.46;
  c.font = font(size);
  const fit = Math.min(1, R * 1.12 / c.measureText('THWIP!').width);
  c.font = font(size * fit);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.rotate(-0.06);
  c.lineWidth = size * fit * 0.2;
  c.strokeStyle = '#fff';
  c.strokeText('THWIP!', 0, 0);
  c.fillStyle = RED;
  c.fillText('THWIP!', 0, 0);
  c.restore();
}

// Caption lines and sizes depend only on the frame and the chosen text, so work them out once per run.
// Long lines split in two at the word nearest the middle.
function captionLayout(c, w, h, text) {
  const width = (size, s) => { c.font = font(size); return c.measureText(s).width; };
  let size = h * 0.062, lines = [text];
  if (width(size, text) > w * 0.8) {
    const words = text.split(' ');
    let best = 1;
    for (let i = 1; i < words.length; i++) {
      const gap = (n) => Math.abs(words.slice(0, n).join(' ').length - words.slice(n).join(' ').length);
      if (gap(i) < gap(best)) best = i;
    }
    lines = [words.slice(0, best).join(' '), words.slice(best).join(' ')];
  }
  const widest = Math.max(...lines.map((s) => width(size, s)));
  size = Math.min(size, size * w * 0.8 / widest);
  return { w, h, size, lines, widest: Math.max(...lines.map((s) => width(size, s))) };
}

// Comic caption box: yellow, black border, hard shadow, black italic capitals, slightly crooked.
function captionBox(c, L, cx, bottom, scale, alpha) {
  if (scale <= 0 || alpha <= 0) return;
  const padX = L.size * 0.6, padY = L.size * 0.42, lineH = L.size * 1.12;
  const bw = L.widest + padX * 2, bh = lineH * L.lines.length + padY * 2 - (lineH - L.size) * 0.5;
  c.save();
  c.globalAlpha *= alpha;
  c.translate(cx, bottom - bh / 2);
  c.rotate(-0.03);
  c.scale(scale, scale);
  c.fillStyle = '#000';
  c.fillRect(-bw / 2 + L.size * 0.14, -bh / 2 + L.size * 0.14, bw, bh);
  c.fillStyle = YELLOW;
  c.fillRect(-bw / 2, -bh / 2, bw, bh);
  c.lineWidth = L.size * 0.09;
  c.strokeStyle = '#000';
  c.strokeRect(-bw / 2, -bh / 2, bw, bh);
  c.fillStyle = '#111';
  c.font = font(L.size);
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  L.lines.forEach((s, i) => c.fillText(s, 0, -bh / 2 + padY + L.size * 0.86 + i * lineH));
  c.restore();
}

export default function webShooter(c, f) {
  const { w, h, t, duration, state } = f;
  const face = faceOf(f.signals, w, h);
  const wrist = wristOf(f);

  // The web lands in an upper corner on the side away from the face (or on the hand's side if there is
  // no face), picked once so it does not hop around if tracking flickers.
  state.side ??= face ? (face.eyes[0] < w / 2 ? 1 : -1) : wrist.x < w / 2 ? -1 : 1;
  state.line ??= LINES[Math.floor(f.chance * LINES.length)];
  state.dots ??= halftone(h);
  const side = state.side;

  // The whole treatment eases in at the start and back out over the last 600 ms.
  const env = smooth(0, 160, t) * (1 - smooth(duration - FADE_MS, duration, t));

  // Comic-book grade: harder contrast, richer colour, halftone dots and a thin panel border.
  c.filter = `contrast(${lerp(1, 1.28, env)}) saturate(${lerp(1, 1.55, env)})`;
  c.drawImage(f.source, 0, 0, w, h);
  c.filter = 'none';
  c.save();
  c.globalCompositeOperation = 'multiply';
  c.globalAlpha = 0.22 * env;
  c.fillStyle = state.dots;
  c.fillRect(0, 0, w, h);
  c.restore();

  const unit = Math.max(2.5, h * 0.0075);
  const landing = { x: side > 0 ? w * 0.9 : w * 0.1, y: h * 0.14 };
  const splatR = h * 0.5;

  // Action lines from the wrist, bursting at the start and thinning out.
  actionLines(c, wrist.x, wrist.y, Math.max(h * 0.1, wrist.size * 0.7), Math.hypot(w, h),
    smooth(0, 120, t) * (1 - smooth(900, 1700, t)) * env, t);

  c.save();
  c.globalAlpha = env;

  // The web landing: a big splat in the upper corner, a small one stuck to the opposite lower corner.
  const reach = smooth(SPLAT_AT, SPLAT_AT + SPLAT_MS, t);
  if (reach > 0) splat(c, landing.x, landing.y, splatR, reach, 3, unit);
  const reach2 = smooth(SPLAT_AT + 350, SPLAT_AT + 800, t);
  if (reach2 > 0) splat(c, side > 0 ? w * 0.06 : w * 0.94, h * 0.95, h * 0.26, reach2, 9, unit * 0.7);

  // Strands from the wrist to the landing point, a few sagging lines that shoot out fast and stay taut.
  const shot = smooth(SHOOT_AT, SHOOT_AT + SHOOT_MS, t);
  const strands = [[0, 0.07], [-0.07, 0.11], [0.06, 0.04]];
  if (shot > 0) {
    inkWeb(c, unit * 0.8, () => {
      strands.forEach(([spread, sag], i) => {
        const bx = landing.x + side * -spread * h * 0.5 + (rand(i + 5) - 0.5) * h * 0.04;
        const by = landing.y + spread * h * 0.5;
        strand(c, wrist.x, wrist.y, bx, by, h * sag * (1 - shot * 0.55), shot);
      });
    });
  }

  // "THWIP!" pops beside the hand, on whichever side of the strands has more room and less face.
  const R = h * 0.15;
  const dx = landing.x - wrist.x, dy = landing.y - wrist.y, len = Math.hypot(dx, dy) || 1;
  const pick = [1, -1].map((s) => {
    const x = wrist.x + dx / len * h * 0.12 + (-dy / len) * s * h * 0.2, y = wrist.y + dy / len * h * 0.12 + (dx / len) * s * h * 0.2;
    const cx = clamp(x, R * 1.1, w - R * 1.1), cy = clamp(y, R * 1.1, h - R * 1.1);
    // Staying clear of the face counts as much as staying inside the frame.
    const onFace = face ? Math.max(0, R * 2.2 - dist([cx, cy], face.mouth)) : 0;
    return { cx, cy, off: Math.hypot(cx - x, cy - y) + onFace };
  }).sort((a, b) => a.off - b.off)[0];
  burst(c, pick.cx, pick.cy, R, -0.14, easeOutBack(smooth(SHOOT_AT, SHOOT_AT + 260, t)),
    1 - smooth(1100, 1400, t));

  // Caption box at the bottom, clear of the eyes, popping in with a little overshoot.
  if (!state.layout || state.layout.w !== w || state.layout.h !== h) state.layout = captionLayout(c, w, h, state.line);
  captionBox(c, state.layout, w / 2, h - h * 0.065, easeOutBack(smooth(CAPTION_AT, CAPTION_AT + 280, t)), 1);
  c.restore();

  // Panel border on top of everything.
  c.save();
  c.strokeStyle = `rgba(0,0,0,${env})`;
  c.lineWidth = h * 0.012;
  c.strokeRect(h * 0.006, h * 0.006, w - h * 0.012, h * 0.988);
  c.restore();
}
