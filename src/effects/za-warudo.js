// Za Warudo: a negative-colour shockwave bursts from the palm, the world freezes into a tinted still
// while the subject keeps moving, a stopped clock looms, seconds tick by, and time snaps back.

import { TAU, smooth, clamp, lerp, easeOutBack, layer, handsOf, personCoverage } from './toolkit.js';

const EXPAND = 1200;       // the wave has covered the frame; time stops here
const NEGATIVE = 1700;     // the negative has faded into the frozen still
const RESUME = 5300;       // the wave starts to fall back into the palm
const RESUME_END = 6300;   // the world is live and in colour again
const JP_FONT = '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans JP", sans-serif';
const NEGATIVE_FILTER = 'invert(1) hue-rotate(80deg) saturate(1.8)';

// Where the wave starts: the biggest tracked palm (the one pushed at the camera), else the frame centre.
function palmPoint(f) {
  const hands = handsOf(f.signals, f.w, f.h);
  if (!hands.length) return null;
  return hands.reduce((a, b) => (b.size > a.size ? b : a)).palm;
}

// Radius that reaches the farthest corner from the wave's origin.
const coverRadius = ([x, y], w, h) => Math.max(Math.hypot(x, y), Math.hypot(w - x, y), Math.hypot(x, h - y), Math.hypot(w - x, h - y));

// Copies the camera frame once time stops, already tinted, so the stopped phase is a single drawImage.
function freeze(f) {
  const { w, h } = f;
  const still = layer(w, h), s = still.getContext('2d');
  // Duotone: grey shadows turn violet, highlights a pale yellow.
  s.filter = 'grayscale(1) contrast(1.3) brightness(0.95)';
  s.drawImage(f.source, 0, 0, w, h);
  s.filter = 'none';
  s.globalCompositeOperation = 'multiply';
  s.fillStyle = 'rgb(205,215,115)';
  s.fillRect(0, 0, w, h);
  s.globalCompositeOperation = 'lighter';
  s.fillStyle = 'rgb(48,22,92)';
  s.fillRect(0, 0, w, h);
  s.globalCompositeOperation = 'source-over';
  const vignette = s.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, Math.hypot(w, h) / 2);
  vignette.addColorStop(0, 'rgba(30,10,60,0)');
  vignette.addColorStop(1, 'rgba(30,10,60,0.7)');
  s.fillStyle = vignette;
  s.fillRect(0, 0, w, h);

  const negative = layer(w, h), n = negative.getContext('2d');
  n.filter = NEGATIVE_FILTER;
  n.drawImage(f.source, 0, 0, w, h);
  n.filter = 'none';
  return { still, negative };
}

let face = null;
// A clock face with ticks and Roman numerals, drawn once; the hands are added every frame.
function clockFace(r) {
  if (face && face.r === r) return face.canvas;
  const size = Math.ceil(r * 2.2), g = layer(size, size), c = g.getContext('2d'), m = size / 2;
  c.strokeStyle = c.fillStyle = 'rgba(255,240,200,1)';
  c.lineWidth = r * 0.025;
  c.beginPath(); c.arc(m, m, r, 0, TAU); c.stroke();
  c.lineWidth = r * 0.008;
  c.beginPath(); c.arc(m, m, r * 0.93, 0, TAU); c.stroke();
  c.beginPath(); c.arc(m, m, r * 0.62, 0, TAU); c.stroke();
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * TAU, long = i % 5 === 0;
    c.lineWidth = r * (long ? 0.018 : 0.006);
    c.beginPath();
    c.moveTo(m + Math.cos(a) * r * 0.93, m + Math.sin(a) * r * 0.93);
    c.lineTo(m + Math.cos(a) * r * (long ? 0.84 : 0.89), m + Math.sin(a) * r * (long ? 0.84 : 0.89));
    c.stroke();
  }
  const numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  c.font = `600 ${r * 0.11}px "Times New Roman", Georgia, serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  numerals.forEach((text, i) => {
    const a = (i / 12) * TAU - TAU / 4;
    c.save();
    c.translate(m + Math.cos(a) * r * 0.74, m + Math.sin(a) * r * 0.74);
    c.rotate(a + TAU / 4);
    c.fillText(text, 0, 0);
    c.restore();
  });
  face = { r, canvas: g };
  return g;
}

// The stopped clock: hands frozen at 10:09, the second hand jolts every second but cannot move on.
function stoppedClock(c, x, y, r, since, alpha, scale = 1) {
  if (alpha <= 0) return;
  const g = clockFace(r), phase = Math.max(0, since) % 1000;
  const jolt = 0.06 * Math.exp(-phase / 70) * Math.sin(phase / 9);
  c.save();
  c.globalAlpha = alpha;
  c.translate(x, y);
  c.scale(scale, scale);
  c.drawImage(g, -g.width / 2, -g.height / 2);
  c.strokeStyle = 'rgba(255,240,200,1)';
  c.lineCap = 'round';
  const hand = (angle, length, width) => {
    c.lineWidth = r * width;
    c.beginPath();
    c.moveTo(-Math.sin(angle) * r * 0.1, Math.cos(angle) * r * 0.1);
    c.lineTo(Math.sin(angle) * r * length, -Math.cos(angle) * r * length);
    c.stroke();
  };
  hand((10.15 / 12) * TAU, 0.5, 0.035);
  hand((9 / 60) * TAU, 0.78, 0.022);
  c.strokeStyle = 'rgba(255,215,80,1)';
  hand((42 / 60) * TAU + jolt, 0.88, 0.008);
  c.fillStyle = 'rgba(255,215,80,1)';
  c.beginPath(); c.arc(0, 0, r * 0.03, 0, TAU); c.fill();
  c.restore();
}

// The wave's edge: a wobbling ring of magenta, yellow and white light.
function waveRing(c, [x, y], r, t, s) {
  if (r <= 0) return;
  c.save();
  c.beginPath();
  for (let i = 0; i <= 72; i++) {
    const a = (i / 72) * TAU;
    const rr = r * (1 + 0.012 * Math.sin(a * 7 + t / 40) + 0.008 * Math.sin(a * 13 - t / 25));
    c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.globalCompositeOperation = 'lighter';
  c.lineJoin = 'round';
  for (const [colour, width] of [['rgba(255,40,200,0.45)', 0.07], ['rgba(255,220,60,0.8)', 0.025], ['rgba(255,255,255,1)', 0.007]]) {
    c.strokeStyle = colour;
    c.lineWidth = s * width;
    c.stroke();
  }
  c.restore();
}

// The subject keeps moving in stopped time: the live cut-out, or with no cut-out, the live camera
// through a soft window around the tracked hand.
function liveSubject(c, f) {
  if (personCoverage(f) > 0.01) { c.drawImage(f.person, 0, 0, f.w, f.h); return; }
  const hands = handsOf(f.signals, f.w, f.h);
  if (!hands.length) return;
  const { w, h } = f, st = f.state, hand = hands.reduce((a, b) => (b.size > a.size ? b : a));
  const [x, y] = hand.palm, r = Math.min(hand.size * 1.8, Math.min(w, h) * 0.6);
  st.window = layer(w, h, st.window);
  const g = st.window.getContext('2d');
  g.drawImage(f.source, 0, 0, w, h);
  g.globalCompositeOperation = 'destination-in';
  const mask = g.createRadialGradient(x, y, r * 0.6, x, y, r);
  mask.addColorStop(0, 'rgba(0,0,0,1)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = mask;
  g.fillRect(0, 0, w, h);
  c.drawImage(st.window, 0, 0);
}

function circleClip(c, [x, y], r) {
  c.beginPath();
  c.arc(x, y, Math.max(0, r), 0, TAU);
  c.clip();
}

// JoJo-style lettering: yellow with a thick dark violet outline and a hard drop shadow, slightly slanted.
function jojoText(c, text, x, y, size, alpha, align = 'center', family = '"Arial Black", Impact, sans-serif') {
  if (alpha <= 0) return;
  c.save();
  c.globalAlpha = alpha;
  c.translate(x, y);
  c.transform(1, 0, -0.18, 1, 0, 0);
  c.font = `900 ${size}px ${family}`;
  c.textAlign = align;
  c.lineJoin = 'round';
  c.lineWidth = size * 0.18;
  c.strokeStyle = '#000';
  c.strokeText(text, size * 0.06, size * 0.06);
  c.strokeStyle = '#2a0a4a';
  c.strokeText(text, 0, 0);
  const fill = c.createLinearGradient(0, -size * 0.8, 0, 0);
  fill.addColorStop(0, '#fff6a0');
  fill.addColorStop(1, '#ffb000');
  c.fillStyle = fill;
  c.fillText(text, 0, 0);
  c.restore();
}

// A black narration box with white text, like the anime's on-screen narration.
function narration(c, text, x, y, size, alpha) {
  if (alpha <= 0) return;
  c.save();
  c.globalAlpha = alpha;
  c.font = `700 ${size}px "Helvetica Neue", Arial, sans-serif`;
  c.letterSpacing = `${size * 0.12}px`;
  const tw = c.measureText(text).width, pad = size * 0.5;
  c.fillStyle = 'rgba(0,0,0,0.75)';
  c.fillRect(x - tw - pad * 2, y - size - pad * 0.6, tw + pad * 2, size + pad * 1.4);
  c.fillStyle = '#fff';
  c.textAlign = 'right';
  c.fillText(text, x - pad, y);
  c.restore();
}

export default function zaWarudo(c, f) {
  const { w, h, t } = f;
  const s = Math.min(w, h), st = f.state;
  st.origin ??= palmPoint(f) ?? [w / 2, h / 2];
  const origin = st.origin, full = coverRadius(origin, w, h);
  // Time stops once the wave has passed: keep that frame (as a copy) for the rest of the run.
  if (t >= EXPAND && !st.frozen) st.frozen = freeze(f);
  const frozen = st.frozen;

  if (t < EXPAND || !frozen) {
    // The shout: live room outside the wave, a hue-shifted negative inside it.
    const r = full * 1.05 * smooth(150, EXPAND, t);
    c.drawImage(f.source, 0, 0, w, h);
    // Just outside the edge the room bulges, as if seen through a lens.
    c.save();
    c.beginPath();
    c.arc(origin[0], origin[1], r * 1.12 + s * 0.02, 0, TAU);
    c.arc(origin[0], origin[1], r, 0, TAU);
    c.clip('evenodd');
    c.translate(origin[0], origin[1]);
    c.scale(0.93, 0.93);
    c.drawImage(f.source, -origin[0], -origin[1], w, h);
    c.restore();
    c.save();
    circleClip(c, origin, r);
    c.filter = NEGATIVE_FILTER;
    c.drawImage(f.source, 0, 0, w, h);
    c.filter = 'none';
    c.restore();
    waveRing(c, origin, r, t, s);
  } else if (t < RESUME) {
    // Time has stopped: the frozen still, the negative fading out of it, the clock, and the live subject.
    c.drawImage(frozen.still, 0, 0);
    const neg = 1 - smooth(EXPAND, NEGATIVE, t);
    if (neg > 0) { c.globalAlpha = neg; c.drawImage(frozen.negative, 0, 0); c.globalAlpha = 1; }
    const k = smooth(EXPAND + 200, NEGATIVE + 200, t);
    stoppedClock(c, w / 2, h * 0.47, h * 0.42, t - NEGATIVE, 0.45 * k, 1.25 - 0.25 * easeOutBack(k));
    c.globalAlpha = 1 - neg;
    liveSubject(c, f);
    c.globalAlpha = 1;
  } else {
    // Time resumes: colour comes back from the edges as the wave falls back into the palm.
    const live = palmPoint(f) ?? origin, p = smooth(RESUME, RESUME_END, t);
    const centre = [lerp(origin[0], live[0], p), lerp(origin[1], live[1], p)];
    const r = coverRadius(centre, w, h) * 1.05 * (1 - p) ** 1.6;
    c.drawImage(f.source, 0, 0, w, h);
    if (r > 0.5) {
      c.save();
      circleClip(c, centre, r);
      c.drawImage(frozen.still, 0, 0);
      stoppedClock(c, w / 2, h * 0.47, h * 0.42, t - NEGATIVE, 0.45);
      liveSubject(c, f);
      c.restore();
      waveRing(c, centre, r, t, s);
    }
  }

  // Captions: the shout, then the narration while time is stopped, then the famous line as it resumes.
  const out = 1 - smooth(RESUME_END - 300, RESUME_END, t);
  const shout = easeOutBack(clamp((t - 150) / 350));
  if (t > 150) {
    c.save();
    c.translate(w * 0.05, h * 0.17);
    c.rotate(-0.05);
    c.scale(shout, shout);
    jojoText(c, 'ザ・ワールド', 0, 0, h * 0.1, out, 'left', JP_FONT);
    jojoText(c, 'THE WORLD!', h * 0.01, h * 0.08, h * 0.05, out, 'left');
    c.restore();
  }
  const stopped = smooth(NEGATIVE, NEGATIVE + 300, t) * (1 - smooth(RESUME - 200, RESUME, t));
  jojoText(c, 'TIME HAS STOPPED', w / 2, h * 0.9, h * 0.075, stopped);
  const seconds = Math.floor((t - NEGATIVE) / 1000);
  if (seconds >= 1 && t < RESUME) {
    const pop = smooth(0, 150, (t - NEGATIVE) % 1000);
    narration(c, `${seconds} SECOND${seconds > 1 ? 'S HAVE' : ' HAS'} PASSED`, w * 0.96, h * 0.12, h * 0.036, pop);
  }
  const resumes = smooth(RESUME, RESUME + 300, t) * out;
  jojoText(c, 'そして時は動き出す', w / 2, h * 0.84, h * 0.07, resumes, 'center', JP_FONT);
  jojoText(c, 'AND TIME BEGINS TO MOVE AGAIN', w / 2, h * 0.93, h * 0.04, resumes);
}
