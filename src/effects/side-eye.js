// Side Eye: "Bombastic side eye. Criminal offensive side eye." Letterbox bars, a cold desaturated picture that
// pushes in on the eyes, a dark spaghetti-western strip that leaves only the eyes lit, the two lines of the
// meme stamped in word by word, 👀 and 🤨 sliding in, a JUDGEMENT meter filling to GUILTY and one work-safe
// aside in the bottom bar. Bars and grade ease back out at the end.

import { clamp, lerp, smooth, layer, faceOf, IMPACT_FONT } from './toolkit.js';

const SMALL = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
const LINES = [
  'WHO SCHEDULED THIS FOR 5 PM',
  '"QUICK CALL"',
  'THAT IS NOT WHAT THE TICKET SAYS',
  'I SAW THAT COMMIT MESSAGE',
  'YOU ARE ON MUTE. AGAIN.',
  'THIS COULD HAVE BEEN AN EMAIL',
  'SO YOU "TESTED IT LOCALLY"',
  'THE DEMO WORKED YESTERDAY, HUH',
  'NO ONE READ THE DOC, DID THEY',
  'AND THE BUILD IS RED. INTERESTING.',
];
const BARS = 0.09;                         // letterbox bar height, as a share of the frame
const STRIP = 200, WORDS = 500, WORD_MS = 300, CRIMINAL = 1700, ICONS = 1700, METER = 1700, METER_MS = 900, ASIDE = 2600;
const OUT_MS = 600;
const WORD_LIST = ['BOMBASTIC', 'SIDE', 'EYE'];
const RED = '#ff2a2a';

// Emoji rasterised once each, since emoji text is slow to draw every frame.
const sprites = {};
function emoji(char) {
  if (sprites[char]) return sprites[char];
  const sprite = layer(160, 160);
  const g = sprite.getContext('2d');
  g.font = `128px ${EMOJI_FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(char, 80, 88);
  sprites[char] = sprite;
  return sprite;
}

// Where the eyes are, how much room the head takes either side, and how tall the eye band is. Frame-relative when the face is lost.
function anchor(f) {
  const { w, h } = f;
  const face = faceOf(f.signals, w, h);
  // A tracker that lost the head can report every landmark at one point: treat that as no face.
  if (!face || face.eyeGap < h * 0.01 || face.width < h * 0.03 || face.mouth[1] <= face.eyes[1]) return { x: w / 2, y: h * 0.38, clear: w * 0.26, face: false };
  return {
    x: clamp(face.eyes[0], 0, w), y: clamp(face.eyes[1], h * 0.12, h * 0.6), nose: face.nose[0], face: true,
    // 0.8 face widths from the nose keeps the emoji off the face; the band holds both eyes and the brows.
    clear: Math.max(face.width * 0.8, face.eyeGap * 2, h * 0.2),
    half: Math.max(face.width * 0.55, face.eyeGap * 1.2) / 2,
  };
}

// Bold outlined lettering with its left edge at x, so a word can stamp in without moving the others.
function stamp(c, text, x, y, size, fill, alpha) {
  c.save();
  c.globalAlpha *= alpha;
  c.font = `${size}px ${IMPACT_FONT}`;
  c.textAlign = 'left';
  c.lineJoin = 'round';
  c.lineWidth = size * 0.14;
  c.strokeStyle = '#000';
  c.fillStyle = fill;
  c.strokeText(text, x, y);
  c.fillText(text, x, y);
  c.restore();
}

// The largest size, up to max, at which every string fits within width.
function fitSize(c, texts, max, width, family = IMPACT_FONT) {
  c.font = `${max}px ${family}`;
  const widest = Math.max(...texts.map((s) => c.measureText(s).width));
  return Math.min(max, max * width / widest);
}

// "BOMBASTIC SIDE EYE": each word drops in a little oversized and settles.
function bombastic(c, w, y, size, t, alpha) {
  c.font = `${size}px ${IMPACT_FONT}`;
  const space = size * 0.28, widths = WORD_LIST.map((s) => c.measureText(s).width);
  let x = (w - widths.reduce((a, b) => a + b, 0) - space * (WORD_LIST.length - 1)) / 2;
  WORD_LIST.forEach((word, i) => {
    const age = (t - WORDS - i * WORD_MS) / 160;
    if (age > 0) {
      const pop = lerp(1.6, 1, smooth(0, 1, age));
      c.save();
      c.translate(x + widths[i] / 2, y - size * 0.35);
      c.scale(pop, pop);
      stamp(c, word, -widths[i] / 2, size * 0.35, size, '#fff', clamp(age * 2) * alpha);
      c.restore();
    }
    x += widths[i] + space;
  });
}

// Darkens everything but a band across the eyes, with soft edges, like a stare shot.
function eyeStrip(c, w, h, y, half, amount) {
  if (amount <= 0) return;
  const soft = half * 0.5, top = clamp((y - half - soft) / h), bottom = clamp((y + half + soft) / h);
  const shade = c.createLinearGradient(0, 0, 0, h);
  const dark = `rgba(0,0,0,${0.5 * amount})`, clear = 'rgba(0,0,0,0)';
  shade.addColorStop(0, dark);
  shade.addColorStop(top, dark);
  shade.addColorStop(clamp((y - half) / h), clear);
  shade.addColorStop(clamp((y + half) / h), clear);
  shade.addColorStop(bottom, dark);
  shade.addColorStop(1, dark);
  c.fillStyle = shade;
  c.fillRect(0, 0, w, h);
  // Thin rules on the band edges sell the framing.
  c.save();
  c.globalAlpha = 0.3 * amount;
  c.fillStyle = '#fff';
  c.fillRect(0, y - half, w, Math.max(1, h * 0.002));
  c.fillRect(0, y + half, w, Math.max(1, h * 0.002));
  c.restore();
}

// The JUDGEMENT meter: an outlined track filling from amber to red, with its tick label under it.
function meter(c, w, y, h, fill, alpha) {
  const width = w * 0.46, x = (w - width) / 2, bh = h * 0.026;
  c.save();
  c.globalAlpha = alpha;
  c.textBaseline = 'alphabetic';
  const label = h * 0.024;
  c.font = `700 ${label}px ${SMALL}`;
  c.letterSpacing = `${label * 0.2}px`;
  c.textAlign = 'left';
  c.fillStyle = '#fff';
  c.shadowColor = 'rgba(0,0,0,0.8)';
  c.shadowBlur = label * 0.4;
  c.fillText('JUDGEMENT', x, y - bh * 0.5);
  c.textAlign = 'right';
  c.fillStyle = fill >= 1 ? RED : '#fff';
  c.fillText(`${Math.round(fill * 100)}%`, x + width, y - bh * 0.5);
  c.shadowColor = 'transparent';
  c.fillStyle = 'rgba(0,0,0,0.65)';
  c.fillRect(x, y, width, bh);
  const grad = c.createLinearGradient(x, 0, x + width, 0);
  grad.addColorStop(0, '#ffd34d');
  grad.addColorStop(1, RED);
  c.fillStyle = grad;
  c.fillRect(x, y, width * fill, bh);
  c.strokeStyle = 'rgba(255,255,255,0.8)';
  c.lineWidth = Math.max(1.5, h * 0.003);
  c.strokeRect(x, y, width, bh);
  c.textAlign = 'center';
  c.font = `700 ${label}px ${SMALL}`;
  c.fillStyle = fill >= 1 ? RED : '#fff';
  c.shadowColor = 'rgba(0,0,0,0.8)';
  c.shadowBlur = label * 0.4;
  c.fillText('SUSPICIOUS → GUILTY', w / 2, y + bh + label * 1.5);
  c.restore();
}

export default function sideEye(c, f) {
  const { w, h, t, duration, state } = f;
  state.line ??= LINES[Math.floor(f.chance * LINES.length)];
  emoji('👀');
  emoji('🤨');
  const a = anchor(f);
  const out = 1 - smooth(duration - OUT_MS, duration, t);
  const grade = smooth(0, 500, t) * out;
  const bar = h * BARS * grade;

  // Slow push-in on the eyes, easing back with the grade at the end.
  const zoom = 1 + 0.1 * smooth(0, duration - OUT_MS, t) * out;
  c.save();
  c.translate(a.x, a.y);
  c.scale(zoom, zoom);
  c.translate(-a.x, -a.y);
  c.filter = `saturate(${1 - 0.3 * grade}) contrast(${1 + 0.05 * grade})`;
  c.drawImage(f.source, 0, 0, w, h);
  c.filter = 'none';
  c.restore();

  // Cold tint, then the eye strip (in zoomed coordinates, so it stays on the eyes).
  c.save();
  c.globalCompositeOperation = 'multiply';
  c.fillStyle = `rgba(${Math.round(255 - 35 * grade)},${Math.round(255 - 15 * grade)},255,1)`;
  c.fillRect(0, 0, w, h);
  c.restore();
  // Only when the face is tracked: a guessed band could land on the chin.
  if (a.face) eyeStrip(c, w, h, a.y, a.half * zoom, smooth(STRIP, STRIP + 500, t) * out);

  // The meter sits between the eye strip and the headline, clear of both.
  const size = fitSize(c, ['CRIMINAL OFFENSIVE SIDE EYE'], h * 0.1, w * 0.92);
  const line2 = h * (1 - BARS) - size * 0.55, line1 = line2 - size * 1.05;
  const meterY = clamp(a.y + h * 0.17, h * 0.55, line1 - size - h * 0.07);

  // 👀 and 🤨 slide in on the side of the head with more room.
  const side = a.face && a.x >= w / 2 ? -1 : 1;
  const icon = h * 0.12, edge = h * 0.03 + icon / 2;
  const iconX = clamp((a.nose ?? a.x) + side * (a.clear + icon / 2), edge, w - edge);
  const slide = 1 - (1 - smooth(ICONS, ICONS + 450, t)) ** 3;
  // Placed as a pair, so eyes near the top of the frame do not push 🤨 down onto 👀.
  const eyesY = clamp(a.y - icon * 0.1, bar + icon * 1.55, h - bar - icon * 0.6);
  [['👀', eyesY, 0], ['🤨', eyesY - icon * 0.95, 120]].forEach(([char, y, delay]) => {
    const k = (1 - (1 - smooth(ICONS + delay, ICONS + delay + 450, t)) ** 3) * out;
    if (k <= 0) return;
    const x = lerp(side > 0 ? w + icon : -icon, iconX, k);
    c.save();
    c.translate(x, y + Math.sin(t / 500 + delay) * icon * 0.03);
    c.drawImage(emoji(char), -icon / 2, -icon / 2, icon, icon);
    c.restore();
  });

  const fill = smooth(METER, METER + METER_MS, t);
  if (slide > 0) meter(c, w, meterY, h, fill, slide * out);

  // Headline: "BOMBASTIC SIDE EYE" stamped in, then the red line lands with a short shake.
  bombastic(c, w, line1, size * 0.82, t, out);
  const age = t - CRIMINAL;
  if (age > 0) {
    const land = lerp(1.5, 1, smooth(0, 200, age));
    const shake = Math.exp(-age / 90) * Math.sin(age / 18) * size * 0.08;
    const text = 'CRIMINAL OFFENSIVE SIDE EYE';
    c.save();
    c.font = `${size}px ${IMPACT_FONT}`;
    const tw = c.measureText(text).width;
    c.translate(w / 2 + shake, line2 - size * 0.35);
    c.scale(land, land);
    stamp(c, text, -tw / 2, size * 0.35, size, RED, clamp(age / 120) * out);
    c.restore();
  }

  // Letterbox bars, with the aside in the bottom one.
  c.fillStyle = '#000';
  c.fillRect(0, 0, w, bar);
  c.fillRect(0, h - bar, w, bar);
  const band = h * BARS;
  if (t > ASIDE) {
    const small = fitSize(c, [state.line], band * 0.42, w * 0.78, SMALL);
    c.save();
    c.font = `700 ${small}px ${SMALL}`;
    c.letterSpacing = `${small * 0.1}px`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#fff';
    c.globalAlpha = smooth(ASIDE, ASIDE + 300, t) * out;
    c.fillText(state.line, w / 2, h - bar + band * 0.52 * grade);
    c.restore();
  }
}
