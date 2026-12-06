// Dab: the 2016 dab as a gaming montage parody. A hard punch-in with a single jolt, speed lines along the
// straight arm, a huge slanted rainbow "DAB", hit markers with floating +100s, a rainbow trail off the
// hand, a lens-flare glint, a DAB COMBO counter and one deadpan caption. It all eases back at the end.

import { TAU, clamp, lerp, smooth, rand, easeOutBack, faceOf, memeText, IMPACT_FONT } from './toolkit.js';

const LINES = [
  '2016 CALLED',
  'MEETING: DABBED ON',
  'GET DABBED ON, BACKLOG',
  'OH BABY A TRIPLE STANDUP',
  'CRITICAL HIT ON THE AGENDA',
  'NO NOTES, ONLY DABS',
  'SPRINT PLANNING: OBLITERATED',
  'ACTION ITEMS: DABBED',
  'REPLY-ALL: NEUTRALISED',
  'FRIDAY ENERGY UNLOCKED',
];
const RAINBOW = ['#ff3b3b', '#ff9d00', '#fff200', '#3dff4f', '#2bd4ff', '#a855ff'];
// Where hit markers land around the head, as an angle and a distance factor; they fire one after another.
const SPOTS = [[-2.7, 1.3], [-0.5, 1.4], [0.5, 1.25], [2.5, 1.4], [-0.1, 1.7], [3.0, 1.7]];
const MARKER_AT = 300, MARKER_GAP = 330, MARKER_LIFE = 700;
const COMBO_AT = 1200, COMBO_MS = 200, CAPTION_AT = 1800, FADE_MS = 600;
const FALLBACK = -0.6;   // up and to the right, in radians, when the arm is not tracked

// The straight arm: the wrist farthest from the nose, and the direction from its shoulder to it.
// Null unless the nose, that shoulder and wrist are tracked and the arm is clearly extended.
function straightArm(signals, w, h) {
  const pose = signals.pose;
  if (!pose || (pose[0].visibility ?? 1) < 0.5) return null;
  const at = (i) => [pose[i].x * w, pose[i].y * h];
  const nose = at(0);
  let best = null, reach = 0;
  for (const [wrist, shoulder] of [[15, 11], [16, 12]]) {
    if ([wrist, shoulder].some((i) => (pose[i].visibility ?? 1) < 0.5)) continue;
    const hand = at(wrist), d = Math.hypot(hand[0] - nose[0], hand[1] - nose[1]);
    if (d > reach) { reach = d; best = { hand, from: at(shoulder) }; }
  }
  if (!best) return null;
  const dx = best.hand[0] - best.from[0], dy = best.hand[1] - best.from[1], len = Math.hypot(dx, dy);
  // A hand resting on a keyboard or in a lap is not a dab: the straight arm is level with or above its shoulder.
  return len > h * 0.08 && dy < len * 0.3 ? { hand: best.hand, angle: Math.atan2(dy, dx) } : null;
}

// Where the arm points and where its hand is, eased so tracking jitter does not shake the trail.
function armPose(f, face) {
  const { w, h, t, state } = f;
  const arm = straightArm(f.signals, w, h);
  const target = arm ?? {
    angle: FALLBACK,
    hand: face ? [face.eyes[0] + face.width * 1.6, face.eyes[1] - face.width * 0.2] : [w * 0.62, h * 0.4],
  };
  state.arm ??= { x: target.hand[0], y: target.hand[1], dx: Math.cos(target.angle), dy: Math.sin(target.angle) };
  const k = 1 - Math.exp(-Math.max(0, t - (state.armT ?? t)) / 60);
  state.arm.x = lerp(state.arm.x, target.hand[0], k);
  state.arm.y = lerp(state.arm.y, target.hand[1], k);
  state.arm.dx = lerp(state.arm.dx, Math.cos(target.angle), k);
  state.arm.dy = lerp(state.arm.dy, Math.sin(target.angle), k);
  state.armT = t;
  return { ...state.arm, tracked: !!arm };
}

// A rainbow of bands fanning out from the hand along the arm's direction, behind the person.
function rainbowTrail(c, arm, w, h, grow, alpha) {
  const reach = Math.hypot(w, h) * grow, spread = h * 0.07;
  const nx = -arm.dy, ny = arm.dx;
  c.save();
  c.globalAlpha = alpha * 0.7;
  c.lineCap = 'round';
  RAINBOW.forEach((colour, i) => {
    const side = (i - (RAINBOW.length - 1) / 2) / RAINBOW.length;
    c.strokeStyle = colour;
    c.lineWidth = h * 0.028;
    c.beginPath();
    c.moveTo(arm.x + nx * side * spread * 0.4, arm.y + ny * side * spread * 0.4);
    c.lineTo(arm.x + arm.dx * reach + nx * side * spread * 4, arm.y + arm.dy * reach + ny * side * spread * 4);
    c.stroke();
  });
  c.restore();
}

// Thin tapered streaks running along the arm's direction, bursting out and fading.
function speedLines(c, arm, w, h, life) {
  if (life <= 0 || life >= 1) return;
  const nx = -arm.dy, ny = arm.dx, span = Math.hypot(w, h);
  c.save();
  c.globalAlpha = (1 - life) * 0.85;
  c.fillStyle = '#fff';
  for (let i = 0; i < 28; i++) {
    const offset = (rand(i) - 0.5) * span * 0.9;
    const start = (rand(i + 50) - 0.7) * span * 0.5 + life * span * 0.35;
    const len = span * (0.12 + rand(i + 90) * 0.25), thick = h * (0.004 + rand(i + 130) * 0.007);
    const x = w / 2 + nx * offset + arm.dx * start, y = h / 2 + ny * offset + arm.dy * start;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x - arm.dx * len + nx * thick, y - arm.dy * len + ny * thick);
    c.lineTo(x - arm.dx * len - nx * thick, y - arm.dy * len - ny * thick);
    c.fill();
  }
  c.restore();
}

// The white X-shaped crosshair of a hit marker, with a black edge so it reads on any background.
function hitMarker(c, x, y, r) {
  c.save();
  c.translate(x, y);
  c.lineCap = 'round';
  for (const [colour, width] of [['#000', r * 0.3], ['#fff', r * 0.16]]) {
    c.strokeStyle = colour;
    c.lineWidth = width;
    c.beginPath();
    for (let k = 0; k < 4; k++) {
      const a = TAU / 8 + k * TAU / 4;
      c.moveTo(Math.cos(a) * r * 0.35, Math.sin(a) * r * 0.35);
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.stroke();
  }
  c.restore();
}

function plusHundred(c, x, y, size, alpha) {
  c.save();
  c.globalAlpha *= alpha;
  c.font = `italic 900 ${size}px ${IMPACT_FONT}`;
  c.textAlign = 'center';
  c.lineJoin = 'round';
  c.lineWidth = size * 0.2;
  c.strokeStyle = '#000';
  c.fillStyle = '#ffe600';
  c.strokeText('+100', x, y);
  c.fillText('+100', x, y);
  c.restore();
}

// Hit markers go off one at a time around the head, each once, with a +100 rising from it.
function hitMarkers(c, t, w, h, centre, scale) {
  SPOTS.forEach(([angle, far], k) => {
    const age = t - MARKER_AT - k * MARKER_GAP;
    if (age < 0 || age > MARKER_LIFE) return;
    const x = clamp(centre[0] + Math.cos(angle) * scale * far * 1.4, h * 0.08, w - h * 0.08);
    const y = clamp(centre[1] + Math.sin(angle) * scale * far, h * 0.25, h * 0.8);
    const fade = 1 - smooth(MARKER_LIFE - 200, MARKER_LIFE, age);
    c.save();
    c.globalAlpha = fade;
    hitMarker(c, x, y, h * 0.05 * Math.max(0.01, easeOutBack(smooth(0, 160, age))));
    plusHundred(c, x + h * 0.05, y - h * 0.05 - age / MARKER_LIFE * h * 0.08, h * 0.05, smooth(0, 120, age));
    c.restore();
  });
}

// A glint of light sliding across: a soft horizontal streak and a four-pointed star, added to the picture.
function lensFlare(c, w, h, p) {
  if (p <= 0 || p >= 1) return;
  const x = lerp(-w * 0.1, w * 1.1, p), y = h * 0.3, env = Math.sin(Math.PI * p) * 0.75, r = h * 0.12;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = env;
  c.translate(x, y);
  const streak = c.createRadialGradient(0, 0, 0, 0, 0, w * 0.35);
  streak.addColorStop(0, 'rgba(255,255,255,0.9)');
  streak.addColorStop(0.3, 'rgba(150,220,255,0.35)');
  streak.addColorStop(1, 'rgba(150,220,255,0)');
  c.fillStyle = streak;
  c.save();
  c.scale(1, 0.05);
  c.beginPath();
  c.arc(0, 0, w * 0.35, 0, TAU);
  c.fill();
  c.restore();
  c.fillStyle = '#fff';
  c.shadowColor = '#bfe8ff';
  c.shadowBlur = r * 0.6;
  for (let k = 0; k < 4; k++) {
    c.beginPath();
    c.moveTo(0, -r * 0.08);
    c.lineTo(r * (k % 2 ? 0.7 : 1), 0);
    c.lineTo(0, r * 0.08);
    c.fill();
    c.rotate(TAU / 4);
  }
  c.restore();
}

// Huge italic rainbow capitals with a black outline and a hard drop shadow, sized to fit the frame.
function bigWord(c, text, x, y, angle, size, maxWidth, scale, alpha) {
  if (scale <= 0) return;
  c.save();
  c.globalAlpha *= alpha;
  c.translate(x, y);
  c.rotate(angle);
  c.scale(scale, scale);
  c.font = `italic 900 ${size}px ${IMPACT_FONT}`;
  const fit = Math.min(1, maxWidth / c.measureText(text).width), width = c.measureText(text).width * fit;
  c.scale(fit, fit);
  c.textAlign = 'center';
  c.lineJoin = 'round';
  c.lineWidth = size * 0.17;
  const paint = c.createLinearGradient(-width / fit / 2, 0, width / fit / 2, 0);
  RAINBOW.forEach((colour, i) => paint.addColorStop(i / (RAINBOW.length - 1), colour));
  c.strokeStyle = '#000';
  c.fillStyle = '#000';
  c.fillText(text, size * 0.05, size * 0.06);
  c.strokeText(text, 0, 0);
  c.fillStyle = paint;
  c.fillText(text, 0, 0);
  c.restore();
}

// The combo counter, bumping a little each time it ticks up.
function comboCounter(c, t, x, y, size, alpha) {
  const n = clamp(Math.floor((t - COMBO_AT) / COMBO_MS) + 1, 0, 9);
  if (n < 1) return;
  const bump = 1 + 0.3 * (1 - smooth(0, 150, (t - COMBO_AT) % COMBO_MS)) * (n < 9 ? 1 : 0);
  c.save();
  c.globalAlpha *= alpha;
  c.translate(x, y);
  c.rotate(-0.06);
  c.textAlign = 'center';
  c.lineJoin = 'round';
  c.font = `italic 900 ${size * 0.5}px ${IMPACT_FONT}`;
  c.lineWidth = size * 0.12;
  c.strokeStyle = '#000';
  c.fillStyle = '#fff';
  c.strokeText('DAB COMBO', 0, -size * 0.95);
  c.fillText('DAB COMBO', 0, -size * 0.95);
  c.scale(bump, bump);
  c.font = `italic 900 ${size}px ${IMPACT_FONT}`;
  c.lineWidth = size * 0.16;
  c.fillStyle = n === 9 ? '#ff9d00' : '#3dff4f';
  c.strokeText(`x${n}`, 0, 0);
  c.fillText(`x${n}`, 0, 0);
  c.restore();
}

export default function dab(c, f) {
  const { w, h, t, duration, state } = f;
  state.line ??= LINES[Math.floor(f.chance * LINES.length)];
  const face = faceOf(f.signals, w, h);
  const arm = armPose(f, face);
  const out = 1 - smooth(duration - FADE_MS, duration, t);   // everything eases back at the end

  // Punch-in about the head with one short jolt, then a slow creep; the zoom relaxes in the last 600 ms.
  const ax = face ? face.eyes[0] : w / 2, ay = face ? face.eyes[1] : h * 0.42;
  const zoom = 1 + out * (0.1 * easeOutBack(smooth(0, 160, t)) + 0.04 * smooth(160, duration, t));
  const jolt = Math.sin(t / 22) * Math.exp(-t / 60) * h * 0.012;
  const view = (x, y) => [ax + (x - ax) * zoom, ay + (y - ay) * zoom];
  const transform = () => {
    c.translate(jolt, -jolt * 0.6);
    c.translate(ax, ay);
    c.scale(zoom, zoom);
    c.translate(-ax, -ay);
  };

  c.save();
  transform();
  c.drawImage(f.source, 0, 0, w, h);
  // Saturation up by blending a fully saturated colour in 'saturation' mode: much cheaper than a canvas filter.
  c.globalCompositeOperation = 'saturation';
  c.fillStyle = `rgba(255,0,0,${0.35 * out})`;
  c.fillRect(-w, -h, w * 3, h * 3);
  c.globalCompositeOperation = 'source-over';
  rainbowTrail(c, arm, w, h, easeOutBack(smooth(250, 650, t)), smooth(250, 400, t) * out);
  c.drawImage(f.person, 0, 0, w, h);
  c.restore();

  speedLines(c, arm, w, h, clamp(t / 700));

  // Hit markers sit around the head, in screen space under the zoom.
  const head = face ? view(...face.eyes) : [w / 2, h * 0.42];
  const reach = face ? Math.max(face.width * 1.5, face.eyeGap * 3.4) * zoom : h * 0.28;
  c.save();
  c.globalAlpha = out;
  hitMarkers(c, t, w, h, head, Math.max(reach, h * 0.2));
  c.restore();

  lensFlare(c, w, h, (t - 1200) / 600);

  // DAB sits at the frame edge on the side away from the arm, so arm and face stay clear; it leans upwards
  // like the arm does, and the combo counter rides above it.
  const side = arm.dx >= 0 ? -1 : 1, maxWidth = w * 0.26;
  const lean = -clamp(Math.abs(Math.atan2(arm.dy, Math.abs(arm.dx))), 0.15, 0.4);
  const wordX = side < 0 ? w * 0.03 + maxWidth / 2 : w * 0.97 - maxWidth / 2, wordY = h * 0.55;
  bigWord(c, 'DAB', wordX, wordY, lean, h * 0.3, maxWidth, easeOutBack(smooth(100, 380, t)), out);
  comboCounter(c, t, wordX, wordY - h * 0.3, h * 0.09, out);

  // Caption, picked once per run, low in the frame and well below the eyes; it settles in from slightly large.
  const cap = smooth(CAPTION_AT, CAPTION_AT + 250, t) * out;
  if (cap > 0) {
    if (!state.capSize) {
      c.font = `900 ${h * 0.065}px ${IMPACT_FONT}`;
      state.capSize = h * 0.065 * Math.min(1, w * 0.88 / c.measureText(state.line).width);
    }
    c.save();
    c.translate(w / 2, h * 0.92);
    c.scale(lerp(1.15, 1, cap), lerp(1.15, 1, cap));
    memeText(c, state.line, 0, 0, state.capSize, cap);
    c.restore();
  }
}
