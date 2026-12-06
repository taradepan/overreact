// Chef's Kiss: over-the-top fine-dining approval. The picture goes warm and golden, a procedural toque drops
// onto the head and follows it, "MWAH!" pops by the lips while kisses and sparkles drift up, the title
// lands, five gold stars fill in, a PERFECTION rosette thumps down and one work-friendly compliment appears.

import { TAU, clamp, lerp, smooth, rand, easeOutBack, faceOf } from './toolkit.js';

const LINES = [
  'THIS PULL REQUEST: MWAH',
  'PERFECTLY SEASONED SLIDES',
  'COMPLIMENTS TO THE DEVELOPER',
  'A DELICATE BLEND OF COFFEE AND DEADLINES',
  'THE SPREADSHEET HAS NOTES OF CITRUS',
  'AN AMBITIOUS CALENDAR, EXPERTLY PLATED',
  'THIS STANDUP: A TASTING MENU',
  'FRESHLY BAKED QUARTERLY GOALS',
  'A BOLD, FULL-BODIED SYNC',
  'THE WIFI IS ABSOLUTELY DIVINE',
];
const SERIF = 'Georgia, "Times New Roman", serif';
const SCRIPT = '"Snell Roundhand", "Brush Script MT", "Apple Chancery", cursive';
const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
const MWAH_AT = 300, TITLE_AT = 900, STARS_AT = 1700, STAR_MS = 170, STAMP_AT = 2650, LINE_AT = 2400;
const PUFF_FROM = 300, PUFF_EVERY = 90, PUFF_COUNT = 22, PUFF_LIFE = 1500;
const SIDE_STAMP_OFFSET = 0.62;   // stamp radius, in units of face width, kept from the head

let hatArt = null, stampArt = null, kissArt = null, sparkleArt = null;

// An emoji drawn once into a small canvas, since emoji text is slow to rasterise every frame.
function emojiArt(char) {
  const art = document.createElement('canvas');
  art.width = art.height = 128;
  const g = art.getContext('2d');
  g.font = `100px ${EMOJI}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(char, 64, 70);
  return art;
}

// The chef's toque on a 512 px canvas, hat width 400 centred, band bottom edge at y = 420.
function hat() {
  if (hatArt) return hatArt;
  hatArt = document.createElement('canvas');
  hatArt.width = hatArt.height = 512;
  const g = hatArt.getContext('2d');
  const shade = (x, y, r) => {
    const grad = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.7, '#f3f3f3');
    grad.addColorStop(1, '#c9ccd2');
    return grad;
  };
  // Puffs behind the body, back to front, so the crown reads as soft folds of cloth.
  for (const [x, y, r] of [[-110, 190, 95], [110, 190, 95], [0, 110, 120], [-70, 120, 90], [70, 120, 90], [0, 200, 110]]) {
    g.fillStyle = shade(x + 256, y, r);
    g.beginPath();
    g.arc(x + 256, y, r, 0, TAU);
    g.fill();
  }
  const body = g.createLinearGradient(56, 0, 456, 0);
  body.addColorStop(0, '#d5d8de');
  body.addColorStop(0.25, '#ffffff');
  body.addColorStop(0.7, '#f1f1f1');
  body.addColorStop(1, '#bfc3ca');
  g.fillStyle = body;
  g.beginPath();
  g.roundRect(76, 230, 360, 190, 26);
  g.fill();
  g.strokeStyle = 'rgba(120,125,135,0.35)';
  g.lineWidth = 4;
  for (let i = -3; i <= 3; i++) {   // pleats
    g.beginPath();
    g.moveTo(256 + i * 48, 250);
    g.quadraticCurveTo(256 + i * 52, 330, 256 + i * 46, 392);
    g.stroke();
  }
  g.fillStyle = 'rgba(0,0,0,0.12)';   // seam where the band meets the pleats
  g.fillRect(76, 372, 360, 6);
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(110,115,125,0.55)';
  g.beginPath();
  g.roundRect(76, 230, 360, 190, 26);
  g.stroke();
  return hatArt;
}

// Scalloped gold rosette with a red centre, drawn once; the lettering is added on top.
function stamp() {
  if (stampArt) return stampArt;
  stampArt = document.createElement('canvas');
  stampArt.width = stampArt.height = 400;
  const g = stampArt.getContext('2d');
  g.translate(200, 200);
  const scallops = 28;
  g.fillStyle = '#e0a526';
  g.strokeStyle = '#7a4c08';
  g.lineWidth = 6;
  g.beginPath();
  for (let i = 0; i < scallops; i++) {
    const a = (i / scallops) * TAU;
    g.arc(Math.cos(a) * 176, Math.sin(a) * 176, 22, 0, TAU);
  }
  g.fill();
  g.stroke();
  const gold = g.createRadialGradient(-40, -50, 20, 0, 0, 180);
  gold.addColorStop(0, '#ffe58a');
  gold.addColorStop(1, '#d4991b');
  g.fillStyle = gold;
  g.beginPath();
  g.arc(0, 0, 176, 0, TAU);
  g.fill();
  g.fillStyle = '#8f1226';
  g.beginPath();
  g.arc(0, 0, 134, 0, TAU);
  g.fill();
  g.strokeStyle = '#ffe9a8';
  g.lineWidth = 5;
  g.stroke();
  g.fillStyle = '#ffe9a8';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `900 italic 100px ${SERIF}`;
  const word = 'PERFECTION';
  const size = Math.min(100, 100 * 224 / g.measureText(word).width);
  g.font = `900 italic ${size}px ${SERIF}`;
  g.fillText(word, 0, 6);
  g.font = `700 44px ${SERIF}`;
  g.fillText('★  ★  ★', 0, -62);
  g.fillText('★  ★  ★', 0, 74);
  return stampArt;
}

// A five-pointed star outline around (x, y) with outer radius r.
function starPath(c, x, y, r) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * TAU) / 10, d = i % 2 ? r * 0.45 : r;
    c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  c.closePath();
}

// Text sized to fit maxW, returning the size actually used.
function fitSize(c, text, font, size, maxW) {
  c.font = font(size);
  return Math.min(size, size * maxW / c.measureText(text).width);
}

// Where things hang off the head. Falls back to frame-relative spots when the face is not tracked.
function headOf(face, w, h) {
  if (face) return face;
  return { eyes: [w / 2, h * 0.36], mouth: [w / 2, h * 0.5], eyeGap: h * 0.1, width: h * 0.3, angle: 0 };
}

// Eases the toque towards the head each frame, so tracking jitter does not shake it. Its band's lower edge
// sits at the hairline, 0.6 face widths above the eye line along the head's tilted "up".
function hatPose(face, t, state) {
  const up = [Math.sin(face.angle), -Math.cos(face.angle)];
  const target = {
    x: face.eyes[0] + up[0] * face.width * 0.6, y: face.eyes[1] + up[1] * face.width * 0.6,
    angle: face.angle, size: face.width * 1.2,
  };
  const k = state.hat ? 1 - Math.exp(-Math.max(0, t - state.hatT) / 70) : 1;
  state.hat ??= { ...target };
  for (const key of Object.keys(target)) state.hat[key] = lerp(state.hat[key], target[key], k);
  state.hatT = t;
  return state.hat;
}

export default function chefsKiss(c, f) {
  const { w, h, t, duration, state } = f;
  state.line ??= LINES[Math.floor(f.chance * LINES.length)];
  kissArt ??= emojiArt('\u{1F48B}');
  sparkleArt ??= emojiArt('✨');
  const tracked = faceOf(f.signals, w, h);
  const head = headOf(tracked, w, h);
  const ease = 1 - smooth(duration - 600, duration, t);   // everything settles back at the end
  const grade = smooth(0, 350, t) * ease;

  // Warm restaurant light: golden grade, then a soft brown vignette.
  c.filter = `sepia(${0.35 * grade}) saturate(${1 + 0.25 * grade}) brightness(${1 + 0.04 * grade})`;
  c.drawImage(f.source, 0, 0, w, h);
  c.filter = 'none';
  c.fillStyle = `rgba(255,170,70,${0.12 * grade})`;
  c.fillRect(0, 0, w, h);
  const vig = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.38, w / 2, h / 2, Math.hypot(w, h) / 2);
  vig.addColorStop(0, 'rgba(40,10,0,0)');
  vig.addColorStop(1, `rgba(40,10,0,${0.5 * grade})`);
  c.fillStyle = vig;
  c.fillRect(0, 0, w, h);

  // The toque drops with a little bounce, then follows the head.
  if (tracked) {
    const pose = hatPose(tracked, t, state);
    const drop = 1 - easeOutBack(smooth(0, 500, t));
    const scale = pose.size / 400;
    c.save();
    c.globalAlpha = smooth(0, 120, t) * ease;
    c.translate(pose.x, pose.y - drop * h * 0.7);
    c.rotate(pose.angle);
    c.scale(scale, scale);
    c.fillStyle = 'rgba(0,0,0,0.22)';   // a soft shadow on the forehead, cheaper than a blurred drop shadow
    c.beginPath();
    c.ellipse(0, 10, 190, 26, 0, 0, TAU);
    c.fill();
    c.drawImage(hat(), -256, -420);
    c.restore();
  }

  // Kisses and sparkles float outward and upward from the lips, a handful at a time.
  const [mx, my] = head.mouth;
  for (let i = 0; i < PUFF_COUNT; i++) {
    const age = t - PUFF_FROM - i * PUFF_EVERY;
    if (age < 0 || age > PUFF_LIFE) continue;
    const p = age / PUFF_LIFE;
    // Start beside the lips and fly outward and upward away from the face, so they never cross the eyes.
    const sign = i % 2 ? 1 : -1;
    const dir = -Math.PI / 2 + sign * (0.8 + 0.5 * rand(i * 3 + 1));
    const dist = h * (0.15 + 0.2 * rand(i * 3 + 2)) * (1 - (1 - p) * (1 - p));
    const size = h * (i % 3 ? 0.07 : 0.05) * (0.8 + 0.5 * rand(i * 3 + 3)) * easeOutBack(smooth(0, 0.15, p));
    c.save();
    c.globalAlpha = (1 - smooth(0.6, 1, p)) * ease;
    c.translate(mx + sign * head.width * 0.35 + Math.cos(dir) * dist, my + Math.sin(dir) * dist - h * 0.05 * p);
    c.rotate((rand(i * 3 + 4) - 0.5) * 0.9 + p * (rand(i) - 0.5));
    c.drawImage(i % 3 ? kissArt : sparkleArt, -size / 2, -size / 2, size, size);
    c.restore();
  }

  // "MWAH!" beside the mouth, on the side with more room.
  const mwahAge = t - MWAH_AT;
  if (mwahAge > 0 && t < TITLE_AT + 400) {
    const size = clamp(head.width * 0.5, h * 0.04, h * 0.1);
    c.font = `italic 700 ${size}px ${SCRIPT}`;
    const half = c.measureText('MWAH!').width / 2;
    const side = mx < w / 2 ? 1 : -1;
    const x = clamp(mx + side * (head.width * 0.45 + half), half + h * 0.03, w - half - h * 0.03);
    const y = clamp(my + size * 0.2, size, h - size);
    const pop = easeOutBack(smooth(0, 1, mwahAge / 320));
    c.save();
    c.globalAlpha = (1 - smooth(TITLE_AT, TITLE_AT + 350, t)) * ease;
    c.translate(x, y);
    c.rotate(side * 0.16);
    c.scale(pop, pop);
    c.textAlign = 'center';
    c.lineJoin = 'round';
    c.lineWidth = size * 0.16;
    c.strokeStyle = '#fff';
    c.fillStyle = '#e8245f';
    c.shadowColor = 'rgba(0,0,0,0.45)';
    c.shadowBlur = size * 0.2;
    c.strokeText('MWAH!', 0, 0);
    c.fillText('MWAH!', 0, 0);
    c.restore();
  }

  // Lower third: title, star row, compliment. The title keeps below the lips and well off the eyes.
  // The strip is fixed at the bottom; when the lips are low the title shrinks rather than covering them.
  const stripTop = head.mouth[1] + head.width * 0.3, titleBase = h * 0.835;
  let titleSize = fitSize(c, "chef's kiss", (s) => `italic 700 ${s}px ${SERIF}`, h * 0.1, w * 0.8);
  titleSize = Math.max(h * 0.06, Math.min(titleSize, (titleBase - stripTop) / 0.8));
  const titleY = titleBase;
  const titlePop = easeOutBack(smooth(0, 1, (t - TITLE_AT) / 420));
  if (titlePop > 0) {
    c.save();
    c.globalAlpha = smooth(TITLE_AT, TITLE_AT + 120, t) * ease;
    c.translate(w / 2, titleY);
    c.rotate(-0.04);
    c.scale(titlePop, titlePop);
    c.font = `italic 700 ${titleSize}px ${SERIF}`;
    c.textAlign = 'center';
    c.lineJoin = 'round';
    c.lineWidth = titleSize * 0.13;
    c.strokeStyle = '#6e0f1f';
    c.shadowColor = 'rgba(0,0,0,0.5)';
    c.shadowBlur = titleSize * 0.2;
    c.shadowOffsetY = titleSize * 0.05;
    c.strokeText("chef's kiss", 0, 0);
    c.shadowColor = 'transparent';
    c.fillStyle = '#fff1d0';
    c.fillText("chef's kiss", 0, 0);
    c.restore();
  }

  // Stars fill in one at a time, the empty ones already sketched as dim outlines.
  const starR = h * 0.032, starY = h * 0.875, gap = starR * 2.5;
  for (let i = 0; i < 5; i++) {
    const x = w / 2 + (i - 2) * gap, lit = easeOutBack(smooth(0, 1, (t - STARS_AT - i * STAR_MS) / 260));
    const show = smooth(STARS_AT - 200, STARS_AT, t) * ease;
    if (show <= 0) continue;
    c.save();
    c.globalAlpha = show;
    c.lineJoin = 'round';
    starPath(c, x, starY, starR);
    c.lineWidth = starR * 0.18;
    c.strokeStyle = 'rgba(255,230,160,0.55)';
    c.stroke();
    if (lit > 0) {
      c.translate(x, starY);
      c.scale(lit, lit);
      c.translate(-x, -starY);
      const gold = c.createLinearGradient(x, starY - starR, x, starY + starR);
      gold.addColorStop(0, '#fff2a0');
      gold.addColorStop(1, '#e49b12');
      starPath(c, x, starY, starR);
      c.fillStyle = gold;
      c.shadowColor = 'rgba(255,200,60,0.8)';
      c.shadowBlur = starR * 0.6;
      c.fill();
      c.shadowColor = 'transparent';
      c.strokeStyle = '#7a4c08';
      c.stroke();
    }
    c.restore();
  }

  const lineSize = fitSize(c, state.line, (s) => `700 ${s}px ${SERIF}`, h * 0.04, w * 0.9);
  const lineAlpha = smooth(LINE_AT, LINE_AT + 400, t) * ease;
  if (lineAlpha > 0) {
    c.save();
    c.font = `700 ${lineSize}px ${SERIF}`;
    c.letterSpacing = `${lineSize * 0.06}px`;
    c.textAlign = 'center';
    c.fillStyle = `rgba(255,241,208,${lineAlpha})`;
    c.lineJoin = 'round';
    c.lineWidth = lineSize * 0.22;
    c.strokeStyle = `rgba(80,8,20,${lineAlpha})`;
    c.strokeText(state.line, w / 2, h * 0.95);
    c.fillText(state.line, w / 2, h * 0.95);
    c.restore();
  }

  // The rosette thumps down beside the head, slightly crooked.
  const thump = smooth(0, 1, (t - STAMP_AT) / 240);
  if (thump > 0) {
    const r = h * 0.14;
    const side = head.eyes[0] < w / 2 ? 1 : -1;
    const x = clamp(head.eyes[0] + side * (head.width * SIDE_STAMP_OFFSET + r * 1.4), r * 1.2, w - r * 1.2);
    const y = clamp(head.eyes[1] - head.eyeGap * 0.3, r * 1.2, h * 0.62 - r);
    const squash = 1 + 0.12 * Math.sin(Math.PI * clamp((t - STAMP_AT - 240) / 160));
    const s = lerp(1.9, 1, thump) * (r * 2 / 400);
    c.save();
    c.globalAlpha = thump * ease;
    c.translate(x, y);
    c.rotate(side * -0.2);
    c.scale(s * squash, s / squash);
    c.drawImage(stamp(), -200, -200);
    c.restore();
  }
}
