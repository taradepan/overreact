// Deal With It: 8-bit sunglasses slide down from the top, land on the eyes, then the caption pops in.

import { clamp, lerp, faceOf } from './toolkit.js';

const FALL_MS = 1800;   // the GIF's slow, straight descent
const WORD_MS = 160;    // gap between caption words popping in

// The glasses on a pixel grid: # black, w white highlight. Lens centres sit 14 columns apart.
const GLASSES = [
  '################################',
  '   ##########################   ',
  '   ###w########  ###w########   ',
  '   ##w#########  ##w#########   ',
  '    ##########    ##########    ',
  '     ########      ########     ',
];
const LENS_GAP = 14;
const EYE_ROW = 2.8;   // the sprite row that lines up with the eyes

// A 5x7 bitmap font with just the letters the caption needs.
const FONT = {
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
};

let glassesSprite = null;
function glasses() {
  if (glassesSprite) return glassesSprite;
  glassesSprite = document.createElement('canvas');
  glassesSprite.width = GLASSES[0].length;
  glassesSprite.height = GLASSES.length;
  const g = glassesSprite.getContext('2d');
  GLASSES.forEach((row, y) => [...row].forEach((cell, x) => {
    if (cell === ' ') return;
    g.fillStyle = cell === 'w' ? '#fff' : '#000';
    g.fillRect(x, y, 1, 1);
  }));
  return glassesSprite;
}

// The caption at one pixel per font pixel, white with a one-pixel black outline.
// Also records where each word starts and ends, so words can pop in one by one.
let captionSprite = null;
function captionArt() {
  if (captionSprite) return captionSprite;
  const words = ['DEAL', 'WITH', 'IT'];
  const spans = [];
  let x = 1;
  const cells = [];
  for (const word of words) {
    const start = x - 1;
    for (const letter of word) {
      const rows = FONT[letter];
      rows.forEach((row, y) => [...row].forEach((on, dx) => { if (on === '#') cells.push([x + dx, y + 1]); }));
      x += rows[0].length + 1;
    }
    spans.push([start, x]);
    x += 3;
  }
  const canvas = document.createElement('canvas');
  canvas.width = x - 3 + 1;
  canvas.height = 9;
  const g = canvas.getContext('2d');
  g.fillStyle = '#000';
  for (const [cx, cy] of cells) g.fillRect(cx - 1, cy - 1, 3, 3);
  g.fillStyle = '#fff';
  for (const [cx, cy] of cells) g.fillRect(cx, cy, 1, 1);
  captionSprite = { canvas, spans };
  return captionSprite;
}

// Where the eyes are, eased a little so tracking jitter does not shake the glasses.
// Holds the last place if the face is lost; upper centre if it was never found.
function anchor(f) {
  const { w, h, t, state } = f;
  const face = faceOf(f.signals, w, h);
  const target = face
    ? { x: face.eyes[0], y: face.eyes[1], gap: Math.max(face.eyeGap, face.width * 0.42), angle: face.angle }
    : state.anchor ?? { x: w / 2, y: h * 0.36, gap: h * 0.09, angle: 0 };
  if (!state.anchor) state.anchor = { ...target };
  const a = state.anchor;
  const k = 1 - Math.exp(-Math.max(0, t - (state.lastT ?? t)) / 35);
  state.lastT = t;
  a.x = lerp(a.x, target.x, k);
  a.y = lerp(a.y, target.y, k);
  a.gap = lerp(a.gap, target.gap, k);
  a.angle = lerp(a.angle, target.angle, k);
  return a;
}

export default function dealWithIt(c, f) {
  const { w, h, t } = f;
  const a = anchor(f);
  const sprite = glasses();
  const unit = a.gap / LENS_GAP;
  const since = t - FALL_MS;

  // A short zoom punch on landing, back to 1 well before the renderer's fade-out.
  const punch = since < 0 ? 0 : clamp(since / 70) * Math.exp(-since / 260);
  const zoom = 1 + 0.045 * punch;
  c.save();
  c.translate(a.x, a.y);
  c.scale(zoom, zoom);
  c.translate(-a.x, -a.y);
  c.drawImage(f.source, 0, 0, w, h);

  // Straight down from above the frame; a tiny bounce on landing, then locked to the eyes.
  const top = -sprite.height * unit * 1.5;
  let y = lerp(top, a.y, clamp(t / FALL_MS));
  if (since > 0) y -= unit * 1.4 * Math.abs(Math.sin(since / 240 * Math.PI)) * Math.exp(-since / 180);
  c.translate(a.x, y);
  c.rotate(a.angle);
  c.imageSmoothingEnabled = false;
  c.drawImage(sprite, -sprite.width / 2 * unit, -EYE_ROW * unit, sprite.width * unit, sprite.height * unit);
  c.restore();

  // The caption, word by word from the moment the glasses land, in crisp pixel capitals.
  if (since < 0) return;
  const art = captionArt();
  const px = Math.max(2, Math.round(Math.min(h * 0.016, w * 0.85 / art.canvas.width)));
  const left = Math.round((w - art.canvas.width * px) / 2), bottom = Math.round(h * 0.95);
  c.imageSmoothingEnabled = false;
  art.spans.forEach(([x0, x1], i) => {
    if (since < i * WORD_MS) return;
    const sw = Math.min(x1 + 1, art.canvas.width) - x0;
    c.drawImage(art.canvas, x0, 0, sw, art.canvas.height, left + x0 * px, bottom - art.canvas.height * px, sw * px, art.canvas.height * px);
  });
  c.imageSmoothingEnabled = true;
}
