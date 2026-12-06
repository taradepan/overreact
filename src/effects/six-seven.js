// 6-7: a huge 6 and 7 ride above the two hands as they weigh up and down, the whole picture bobs
// in time, SIX and SEVEN slam in on alternate beats, little 67 stickers pop up, then it all settles
// into a tiny "(it means nothing)".

import { TAU, clamp, lerp, smooth, rand, easeOutBack, caption, memeText, handsOf, IMPACT_FONT } from './toolkit.js';

const BEAT = 400;                         // one shouted word per beat: 2.5 swings a second
const FIRST = 400;                        // the first word lands once the renderer's fade-in is done
const WORDS = ['SIX', 'SEVEN', 'SIX', 'SEVEN', 'SIX', 'SEVEN'];
const TOGETHER = FIRST + WORDS.length * BEAT;   // then "6 7" together, pulsing on the beat
const SETTLE = 4000;                      // the bounce dies down from here
const STICKERS = 12;
const STICKER_COLOURS = ['#ff6a00', '#00c2ff', '#ff2d95', '#ffd400'];

// A digit in orange with a white rim and a thick dark outline, plus flat magenta and cyan copies
// for the RGB split. Drawn once per run.
function digitSprites(text, size) {
  const main = document.createElement('canvas');
  main.width = Math.ceil(size * 0.95);
  main.height = Math.ceil(size * 1.2);
  const c = main.getContext('2d');
  const x = main.width / 2, y = main.height / 2;
  c.font = `900 ${size}px ${IMPACT_FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = size * 0.17;
  c.strokeStyle = '#1a0830';
  c.strokeText(text, x, y);
  c.lineWidth = size * 0.07;
  c.strokeStyle = '#fff';
  c.strokeText(text, x, y);
  const fill = c.createLinearGradient(0, y - size * 0.4, 0, y + size * 0.4);
  fill.addColorStop(0, '#ffc23a');
  fill.addColorStop(0.55, '#ff7a00');
  fill.addColorStop(1, '#e84a00');
  c.fillStyle = fill;
  c.fillText(text, x, y);
  const ghosts = ['#ff1f8f', '#00d5ff'].map((colour) => {
    const ghost = document.createElement('canvas');
    ghost.width = main.width;
    ghost.height = main.height;
    const g = ghost.getContext('2d');
    g.drawImage(main, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = colour;
    g.fillRect(0, 0, ghost.width, ghost.height);
    return ghost;
  });
  return { main, ghosts };
}

// A little "67" badge in one colour, drawn once per run.
function stickerSprite(colour, size) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(size * 2);
  canvas.height = Math.ceil(size * 1.3);
  const c = canvas.getContext('2d');
  const pad = size * 0.08;
  c.beginPath();
  c.roundRect(pad, pad, canvas.width - pad * 2, canvas.height - pad * 2, size * 0.3);
  c.fillStyle = colour;
  c.fill();
  c.lineWidth = pad * 1.4;
  c.strokeStyle = '#1a0830';
  c.stroke();
  c.font = `900 ${size * 0.85}px ${IMPACT_FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = size * 0.14;
  c.strokeText('67', canvas.width / 2, canvas.height / 2);
  c.fillStyle = '#fff';
  c.fillText('67', canvas.width / 2, canvas.height / 2);
  return canvas;
}

// Where the 6 and the 7 want to be: sitting on the left and right palms as if being weighed, or either side of
// the centre when a hand is missing. tracked says whether each one sits on a real hand.
function targets(f, size) {
  const { w, h } = f;
  const spots = [[w * 0.27, h * 0.3], [w * 0.73, h * 0.3]];
  const tracked = [false, false];
  const hands = handsOf(f.signals, w, h).sort((a, b) => a.palm[0] - b.palm[0]);
  const above = (hand) => [hand.palm[0], hand.palm[1] - hand.size * 0.5 - size * 0.5];
  if (hands.length >= 2) {
    spots[0] = above(hands[0]);
    spots[1] = above(hands[hands.length - 1]);
    tracked[0] = tracked[1] = true;
  } else if (hands.length === 1) {
    const side = hands[0].palm[0] < w / 2 ? 0 : 1;
    spots[side] = above(hands[0]);
    tracked[side] = true;
  }
  return { spots, tracked };
}

export default function sixSeven(c, f) {
  const { w, h, t, state } = f;
  const size = Math.min(h * 0.3, w * 0.3);
  state.digits ??= ['6', '7'].map((text) => digitSprites(text, size));
  state.stickers ??= STICKER_COLOURS.map((colour) => stickerSprite(colour, h * 0.06));
  if (!state.wordSize) {
    c.save();
    c.font = `900 100px ${IMPACT_FONT}`;
    state.wordSize = Math.min(h * 0.14, (w * 0.8) / (c.measureText('SEVEN').width / 100));
    c.restore();
  }

  // The rhythm: seesaw swings once every two beats; energy fades it all out for the ending.
  const energy = 1 - smooth(SETTLE, SETTLE + 400, t);
  const swing = Math.cos(((t - FIRST) / (BEAT * 2)) * TAU);   // 1 when the 6 is up, -1 when the 7 is
  const sinceBeat = (((t - FIRST) % BEAT) + BEAT) % BEAT;
  const pulse = t >= FIRST ? Math.exp(-sinceBeat / 110) * energy : 0;

  // The picture bobs once per beat with a small zoom kick, drawn enlarged so no edge ever shows.
  const bob = -h * 0.014 * Math.cos(((t - FIRST) / BEAT) * TAU) * energy;
  const zoom = 1.06 + 0.025 * pulse;
  c.save();
  c.translate(w / 2, h / 2 + bob);
  c.scale(zoom, zoom);
  c.drawImage(f.source, -w / 2, -h / 2, w, h);
  c.restore();
  const onScreen = ([x, y]) => [w / 2 + (x - w / 2) * zoom, h / 2 + bob + (y - h / 2) * zoom];

  drawStickers(c, f, state);
  drawDigits(c, f, state, size, swing, pulse, energy, onScreen);
  drawWords(c, f, state.wordSize, pulse);

  const end = smooth(SETTLE + 100, SETTLE + 350, t);
  if (end > 0) caption(c, '(it means nothing)', w / 2, h * 0.92, Math.max(14, h * 0.045), 600, 1, end);
}

// The 6 and the 7: they follow the hands, bob in opposite phase on top of that, and pop in at the start.
function drawDigits(c, f, state, size, swing, pulse, energy, onScreen) {
  const { w, h, t } = f;
  const { spots, tracked } = targets(f, size);
  // Eased so tracking jitter does not shake them, but quick enough to ride the weighing hands.
  const k = 1 - Math.exp(-Math.max(0, t - (state.lastT ?? t)) / 45);
  state.lastT = t;
  state.at ??= spots.map((p) => [...p]);
  state.at.forEach((p, i) => { p[0] = lerp(p[0], spots[i][0], k); p[1] = lerp(p[1], spots[i][1], k); });

  const half = [size * 0.45, size * 0.65];   // the sprite's half size, with room for the stretch
  const points = state.at.map((p, i) => {
    const [x, y] = onScreen(p);
    const sway = (i ? -swing : swing) * h * (tracked[i] ? 0.025 : 0.07) * energy;
    return [clamp(x, half[0], w - half[0]), clamp(y - sway, half[1], h - half[1])];
  });
  // Hands close together would stack the digits: push them apart around their middle.
  const gap = points[1][0] - points[0][0], need = size * 0.85;
  if (gap < need) {
    const mid = clamp((points[0][0] + points[1][0]) / 2, half[0] + need / 2, w - half[0] - need / 2);
    points[0][0] = mid - need / 2;
    points[1][0] = mid + need / 2;
  }

  const pop = easeOutBack(t / 350);
  state.digits.forEach(({ main, ghosts }, i) => {
    const up = i ? -swing : swing;
    const split = size * (0.02 + 0.03 * pulse);
    c.save();
    c.translate(points[i][0], points[i][1]);
    c.rotate((i ? 0.08 : -0.08) + up * 0.06 * energy);
    // Stretch a little on the way up, squash on the way down, like a bouncing ball.
    c.scale(pop * (1 - up * 0.04 * energy), pop * (1 + up * 0.06 * energy));
    c.globalAlpha = 0.75;
    c.drawImage(ghosts[0], -main.width / 2 - split, -main.height / 2);
    c.drawImage(ghosts[1], -main.width / 2 + split, -main.height / 2);
    c.globalAlpha = 1;
    c.drawImage(main, -main.width / 2, -main.height / 2);
    c.restore();
  });
}

// SIX and SEVEN slam in at the bottom on alternate beats, then "6 7" together until it settles.
function drawWords(c, f, size, pulse) {
  const { w, h, t } = f;
  if (t < FIRST) return;
  const beat = Math.floor((t - FIRST) / BEAT);
  const together = t >= TOGETHER;
  const start = together ? TOGETHER : FIRST + beat * BEAT;
  const text = together ? '6 7' : WORDS[beat];
  // Impact's space is thin, so the finale gets extra letter spacing to keep the 6 and 7 apart.
  const spacing = together ? size * 0.15 : 0;
  const k = easeOutBack((t - start) / 170);
  const side = together ? 0 : beat % 2 ? 1 : -1;
  const scale = lerp(1.9, 1, k) * (together ? 1 + 0.08 * pulse : 1);
  c.save();
  c.translate(w / 2 + side * w * 0.05 + spacing / 2, h * 0.93 - size * 0.35);
  c.letterSpacing = `${spacing}px`;
  c.rotate(side * 0.06);
  c.scale(scale, scale);
  memeText(c, text, 0, size * 0.35, size, smooth(start, start + 60, t) * (1 - smooth(SETTLE, SETTLE + 200, t)));
  c.restore();
}

// Little 67 badges popping in, alternating between the outer thirds so they stay off the face,
// each in a fixed random place, then fading.
function drawStickers(c, f, state) {
  const { w, h, t } = f;
  for (let i = 0; i < STICKERS; i++) {
    const age = t - (500 + i * 230);
    const life = age / 1400;
    if (age < 0 || life > 1) continue;
    const sprite = state.stickers[i % state.stickers.length];
    const x = (i % 2 ? lerp(0.7, 0.92, rand(i * 3 + 1)) : lerp(0.08, 0.3, rand(i * 3 + 1))) * w, y = lerp(0.12, 0.7, rand(i * 7 + 2)) * h;
    const scale = lerp(0.2, 1, easeOutBack(age / 220));
    c.save();
    c.globalAlpha = 1 - smooth(0.65, 1, life);
    c.translate(x, y);
    c.rotate((rand(i * 11 + 5) - 0.5) * 0.7 + (rand(i + 40) - 0.5) * life * 0.6);
    c.scale(scale, scale);
    c.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
    c.restore();
  }
}
