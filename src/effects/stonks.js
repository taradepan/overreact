// Stonks: the room becomes a deep blue trading board of scrolling ticker numbers, an orange arrow zig-zags
// up behind the person, "STONKS" lands lower right beside a ticking green counter, and a work-safe tagline
// follows. The person is cut out and stands in front of it all, with a cool rim so they sit in the scene.

import { clamp, lerp, smooth, rand, easeOutBack, layer, handsOf } from './toolkit.js';

const LINES = [
  'PRODUCTIVITY IS UP',
  'QUARTERLY VIBES: BULLISH',
  'STORY POINTS TO THE MOON',
  'COFFEE BUDGET WELL SPENT',
  'MEETING COULD BE AN EMAIL: HOLD',
  'SYNERGY AT ALL TIME HIGH',
  'BUGS DOWN, MORALE UP',
  'INBOX ZERO IS COMING',
  'ROADMAP LOOKS BULLISH',
  'LUNCH BREAK: BUY',
];
const FONT = '"Helvetica Neue", Arial, sans-serif';
const BOARD_OUT = 600, ARROW_AT = 200, ARROW_MS = 700, WORD_AT = 900, LINE_AT = 2000, COUNT_MS = 1300;
// The arrow's corners as fractions of the frame: up, a small dip, up, a small dip, a big up.
const ZIG = [[0.05, 0.9], [0.26, 0.56], [0.34, 0.66], [0.55, 0.34], [0.63, 0.45], [0.9, 0.12]];

let board = null, floatUp = null;

// One tall tile of ticker rows (two screens high so it can scroll forever), drawn once per frame size.
function drawBoard(w, h) {
  const tileH = h * 2;
  board = layer(w, tileH, board);
  const back = board.getContext('2d');
  const sky = back.createLinearGradient(0, 0, 0, tileH);
  sky.addColorStop(0, '#05163a');
  sky.addColorStop(0.5, '#0a2a66');
  sky.addColorStop(1, '#05163a');
  back.fillStyle = sky;
  back.fillRect(0, 0, w, tileH);

  // The rows are drawn sharp on a layer of their own and blurred onto the board in one go: a blur on each
  // piece of text held up the picture for about a second the first time the meme ran.
  const sharp = layer(w, tileH), g = sharp.getContext('2d');
  const size = h * 0.034, rowH = size * 1.9, cols = Math.max(4, Math.round(w / (size * 7)));
  g.font = `600 ${size}px "SF Mono", Menlo, Consolas, monospace`;
  g.textBaseline = 'middle';
  const rows = Math.round(tileH / rowH);   // a whole number of rows, so the wrap at the tile seam is invisible
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const seed = r * 31 + k * 7;
      const up = rand(seed) > 0.3, x = (k + 0.2) * w / cols, y = (r + 0.5) * tileH / rows;
      const digits = (rand(seed + 1) * 900 + 100).toFixed(1);
      const pct = `${up ? '+' : '-'}${(rand(seed + 2) * 9).toFixed(2)}%`;
      g.fillStyle = up ? '#38e07b' : '#ff5f6d';
      g.globalAlpha = 0.45 + rand(seed + 3) * 0.45;
      g.beginPath();   // the little triangle: up when the number is green, down when red
      const t = size * 0.34, cy = y;
      g.moveTo(x, cy + (up ? t : -t));
      g.lineTo(x + t * 2, cy + (up ? t : -t));
      g.lineTo(x + t, cy + (up ? -t : t));
      g.fill();
      g.fillStyle = '#bfe0ff';
      g.fillText(digits, x + size * 0.95, y);
      g.fillStyle = up ? '#38e07b' : '#ff5f6d';
      g.fillText(pct, x + size * 0.95 + g.measureText(digits).width + size * 0.4, y);
    }
  }
  back.filter = `blur(${Math.max(1, h * 0.0025)}px)`;   // blurred once here, not on every frame
  back.drawImage(sharp, 0, 0);
  back.filter = 'none';
}

// A small green up-arrow, drawn once and reused for the floating ones.
function arrowSprite() {
  if (floatUp) return floatUp;
  floatUp = document.createElement('canvas');
  floatUp.width = floatUp.height = 64;
  const g = floatUp.getContext('2d');
  g.fillStyle = '#3df08a';
  g.beginPath();
  g.moveTo(32, 6);
  g.lineTo(58, 36);
  g.lineTo(40, 36);
  g.lineTo(40, 58);
  g.lineTo(24, 58);
  g.lineTo(24, 36);
  g.lineTo(6, 36);
  g.fill();
  return floatUp;
}

// The thumb tip, eased so tracking jitter does not shake the arrows; holds its last place if the hand is lost.
function thumbOf(f) {
  const { w, h, t, state } = f;
  const hand = handsOf(f.signals, w, h)[0];
  if (hand) {
    const target = hand.points[4];
    if (!state.thumb) state.thumb = target.slice();
    const k = 1 - Math.exp(-Math.max(0, t - (state.thumbT ?? t)) / 60);
    state.thumb[0] = lerp(state.thumb[0], target[0], k);
    state.thumb[1] = lerp(state.thumb[1], target[1], k);
    state.hasHand = true;
  }
  state.thumbT = t;
  return state.thumb ?? null;
}

// Traces the zig-zag up to a fraction of its length; returns the tip and the heading there.
function tracePath(c, w, h, share) {
  const pts = ZIG.map(([x, y]) => [x * w, y * h]);
  const lens = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  let left = share * lens.reduce((a, b) => a + b, 0), tip = pts[0], heading = -1;
  c.moveTo(...pts[0]);
  for (let i = 0; i < lens.length; i++) {
    const part = clamp(left / lens[i]);
    tip = [lerp(pts[i][0], pts[i + 1][0], part), lerp(pts[i][1], pts[i + 1][1], part)];
    heading = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]);
    c.lineTo(...tip);
    left -= lens[i];
    if (left <= 0) break;
  }
  return { tip, heading };
}

function drawArrow(c, w, h, share, alpha) {
  if (share <= 0) return null;
  c.save();
  c.globalAlpha = alpha;
  c.lineCap = c.lineJoin = 'round';
  c.shadowColor = 'rgba(255,140,0,0.7)';
  c.shadowBlur = h * 0.03;
  c.strokeStyle = '#ff8a1c';
  c.lineWidth = h * 0.05;
  c.beginPath();
  const { tip, heading } = tracePath(c, w, h, share);
  c.stroke();
  c.strokeStyle = '#ffc233';   // a lighter core gives the stroke some body
  c.lineWidth = h * 0.02;
  c.beginPath();
  tracePath(c, w, h, share);
  c.stroke();
  // The head sits on the tip, so it follows the line as it draws.
  c.fillStyle = '#ff8a1c';
  c.translate(...tip);
  c.rotate(heading);
  const s = h * 0.075;
  c.beginPath();
  c.moveTo(s * 0.7, 0);
  c.lineTo(-s * 0.5, -s * 0.8);
  c.lineTo(-s * 0.2, 0);
  c.lineTo(-s * 0.5, s * 0.8);
  c.closePath();
  c.fill();
  c.restore();
  return tip;
}

// Fits one line of text inside maxW by shrinking the size.
function fit(c, text, size, weight, maxW) {
  c.font = `${weight} ${size}px ${FONT}`;
  return Math.min(size, size * maxW / c.measureText(text).width);
}

export default function stonks(c, f) {
  const { w, h, t, duration, state } = f;
  state.line ??= LINES[Math.floor(f.chance * LINES.length)];
  if (!board || board.width !== w || board.height !== h * 2) drawBoard(w, h);
  const thumb = thumbOf(f);

  c.drawImage(f.source, 0, 0, w, h);
  const fade = smooth(0, 300, t) * (1 - smooth(duration - BOARD_OUT, duration, t));

  // The board: slightly blurred, tilted and enlarged so the tilt never shows an edge, scrolling upwards.
  c.save();
  c.globalAlpha = fade;
  c.translate(w / 2, h / 2);
  c.rotate(-0.045);
  c.scale(1.18, 1.18);
  c.translate(-w / 2, -h / 2);
  const scroll = (t * h * 0.00003) % (h * 2);
  c.drawImage(board, 0, -scroll);
  c.drawImage(board, 0, h * 2 - scroll);
  const glow = c.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, Math.hypot(w, h) * 0.6);
  glow.addColorStop(0, 'rgba(20,70,160,0)');
  glow.addColorStop(1, 'rgba(0,8,30,0.6)');
  c.fillStyle = glow;
  c.fillRect(-w, -h, w * 3, h * 3);
  c.restore();

  // The arrow goes behind the person.
  const share = smooth(0, 1, (t - ARROW_AT) / ARROW_MS);
  const tip = drawArrow(c, w, h, share, fade);

  // Person in front, with a cool rim.
  c.save();
  c.globalAlpha = fade;
  c.shadowColor = 'rgba(90,170,255,0.85)';
  c.shadowBlur = h * 0.012;
  c.drawImage(f.person, 0, 0, w, h);
  c.restore();
  c.save();
  c.globalAlpha = 1 - fade;   // as the board fades the person is simply part of the camera picture again
  c.drawImage(f.person, 0, 0, w, h);
  c.restore();

  // The counter beside the arrow tip, ticking up and kept inside the frame.
  if (tip && t > WORD_AT) {
    const value = 420.69 * smooth(0, 1, (t - WORD_AT) / COUNT_MS), text = `+${value.toFixed(2)}%`;
    const size = fit(c, '+420.69%', h * 0.07, 800, w * 0.26);
    c.save();
    c.globalAlpha = fade * smooth(0, 200, t - WORD_AT);
    c.font = `800 ${size}px ${FONT}`;
    c.textAlign = 'right';
    c.fillStyle = '#3df08a';
    c.shadowColor = 'rgba(0,0,0,0.8)';
    c.shadowBlur = size * 0.25;
    c.fillText(text, clamp(tip[0] - h * 0.05, size * 5, w - w * 0.02), clamp(tip[1] + size * 0.4, size, h * 0.5));
    c.restore();
  }

  // "STONKS", large white italic, landing with overshoot.
  const pop = easeOutBack(smooth(0, 1, (t - WORD_AT) / 350));
  if (pop > 0) {
    const size = fit(c, 'STONKS', h * 0.17, 900, w * 0.5), x = w - w * 0.04, y = h * 0.8;
    c.save();
    c.globalAlpha = fade;
    c.translate(x, y);
    c.rotate(lerp(0.2, -0.04, smooth(0, 1, (t - WORD_AT) / 350)));
    c.scale(pop, pop);
    c.font = `italic 900 ${size}px ${FONT}`;
    c.textAlign = 'right';
    c.fillStyle = '#fff';
    c.shadowColor = 'rgba(0,0,0,0.65)';
    c.shadowBlur = size * 0.2;
    c.shadowOffsetY = size * 0.06;
    c.fillText('STONKS', 0, 0);
    c.restore();

    const small = fit(c, state.line, h * 0.04, 700, w * 0.6);
    c.save();
    c.globalAlpha = fade * smooth(LINE_AT, LINE_AT + 400, t);
    c.font = `italic 700 ${small}px ${FONT}`;
    c.textAlign = 'right';
    c.fillStyle = '#d6ecff';
    c.shadowColor = 'rgba(0,0,0,0.8)';
    c.shadowBlur = small * 0.3;
    c.fillText(state.line, x, y + small * 1.7);
    c.restore();
  }

  // Small green up-arrows drifting up from the thumb, only when a hand was tracked.
  if (state.hasHand && thumb && t > LINE_AT - 500) {
    const sprite = arrowSprite(), size = h * 0.05;
    c.save();
    for (let i = 0; i < 5; i++) {
      const age = ((t - (LINE_AT - 500)) / 1400 + i / 5) % 1;
      c.globalAlpha = fade * Math.sin(Math.PI * age);
      const x = thumb[0] + (rand(i + 5) - 0.5) * h * 0.14, y = thumb[1] - h * 0.04 - age * h * 0.28;
      c.drawImage(sprite, clamp(x, 0, w - size), clamp(y, 0, h - size), size, size);
    }
    c.restore();
  }
}
