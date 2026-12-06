// Shrug: the picture goes a little flat and tilts as if the whole frame shrugs, then a drawn
// ¯\_(ツ)_/¯ bounces in. The face floats above the head and the two arm strokes hang off the
// tracked hands, so the person becomes the body of the kaomoji. Question marks and "idk"s drift up
// from the open hands, and a deadpan caption lands last. Everything is strokes, so it looks the same
// on every machine.

import { TAU, clamp, lerp, smooth, easeOutBack, memeText, faceOf, handsOf, IMPACT_FONT } from './toolkit.js';

const LINES = ['IT IS WHAT IT IS', 'NOT MY DEPARTMENT', 'WORKS ON MY MACHINE', 'ASK ME AFTER COFFEE', 'NO IDEA, HONESTLY', 'SOUNDS LIKE A TOMORROW PROBLEM'];
const FACE_AT = 350, ARMS_AT = 550, CAPTION_AT = 1900;
const TAGS = ['?', 'idk', '?', '?', 'idk', '?'];
const TAG_FIRST = 900, TAG_EVERY = 330, TAG_LIFE = 1500;
const BOB_MS = 1000;   // one shrug per second

// White stroke over a thicker black one, so the lines read on any background.
function outlined(c, width, draw) {
  c.save();
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = '#000';
  c.lineWidth = width * 1.75;
  draw();
  c.stroke();
  c.strokeStyle = '#fff';
  c.lineWidth = width;
  draw();
  c.stroke();
  c.restore();
}

// "(ツ)" in a box about 2 units wide and 2 tall around the origin, scaled by u pixels per unit.
function face(c, u, width) {
  outlined(c, width, () => {
    c.beginPath();
    c.arc(0.15 * u, 0, 1.1 * u, Math.PI - 0.8, Math.PI + 0.8);
    c.moveTo(-0.15 * u + 1.1 * u * Math.cos(-0.8), 1.1 * u * Math.sin(-0.8));
    c.arc(-0.15 * u, 0, 1.1 * u, -0.8, 0.8);
    // The two short ticks and the long sweeping stroke of ツ.
    c.moveTo(-0.45 * u, -0.45 * u);
    c.lineTo(-0.3 * u, -0.12 * u);
    c.moveTo(-0.05 * u, -0.5 * u);
    c.lineTo(0.1 * u, -0.2 * u);
    c.moveTo(0.45 * u, -0.5 * u);
    c.quadraticCurveTo(0.35 * u, 0.25 * u, -0.35 * u, 0.55 * u);
  });
}

// One arm of the kaomoji: the high bar at the hand (ox, oy), a slope, then the low bar in to x = ix.
// side is -1 for the arm on the left of the picture, 1 for the right.
function arm(c, side, ox, oy, ix, drop, width, grow) {
  const inward = -side, bar = Math.max(drop * 0.8, Math.abs(ix - ox) * 0.3);
  const pivot = [ix, oy + drop];
  c.save();
  c.translate(pivot[0], pivot[1]);
  c.scale(grow, grow);
  c.translate(-pivot[0], -pivot[1]);
  outlined(c, width, () => {
    c.beginPath();
    c.moveTo(ox, oy);
    c.lineTo(ox + inward * bar, oy);
    c.lineTo(ox + inward * (bar + drop * 0.55), oy + drop);
    c.lineTo(ix, oy + drop);
  });
  c.restore();
}

// Where the kaomoji goes: face centre and size, plus per side the outer arm (or hand) x and y and the
// inner x against the face's brackets. Sits on the chest line below the eyes so the real face stays
// clear; with no tracking it falls back to a centred kaomoji in the upper third.
function layout(f) {
  const { w, h, signals } = f;
  const fc = faceOf(signals, w, h);
  const hands = handsOf(signals, w, h);
  const pose = signals.pose;
  const cx = fc ? fc.eyes[0] : w / 2;
  const unit = fc ? clamp(fc.width * 1.0, h * 0.09, h * 0.14) : h * 0.12;
  const drop = unit * 0.75;
  const shoulder = (i) => (pose && (pose[i].visibility ?? 1) >= 0.5 ? [pose[i].x * w, pose[i].y * h] : null);
  const sl = shoulder(11), sr = shoulder(12);
  const half = sl && sr ? Math.abs(sl[0] - sr[0]) / 2 : fc ? fc.width * 1.5 : unit * 1.4;

  // The hand farthest out on each side of the body.
  const outermost = (side) => hands
    .filter((hd) => (hd.palm[0] - cx) * side > half * 0.3)
    .sort((a, b) => (b.palm[0] - a.palm[0]) * side)[0];
  // Without a tracked hand the arm ends level with the chest line instead.
  const chest = fc ? fc.eyes[1] + fc.width * 2.3 : h * 0.2;
  const arms = [-1, 1].map((side) => {
    const hand = outermost(side) ?? outermost(-side);
    const reach = hand ? Math.abs(hand.palm[0] - cx) : unit * 3.4;
    return {
      side, hand: !!hand,
      ox: cx + side * clamp(reach, unit * 3.3, w / 2 - unit),
      oy: hand ? clamp(hand.palm[1] - unit * 0.6, unit, h - unit * 2) : chest,
      ix: cx + side * unit * 1.3,
    };
  });
  const line = (arms[0].oy + arms[1].oy) / 2 + drop / 2;
  return { cx, fy: fc ? Math.max(line, chest + unit * 0.2) : line, unit, drop, arms };
}

// Small "?" and "idk" tags that drift up from the open hands and fade.
function tags(c, f, arms, unit) {
  const { h, t } = f;
  const first = Math.max(0, Math.floor((t - TAG_FIRST - TAG_LIFE) / TAG_EVERY) + 1);
  const last = Math.floor((t - TAG_FIRST) / TAG_EVERY);
  for (let j = first; j <= last; j++) {
    const age = (t - TAG_FIRST - j * TAG_EVERY) / TAG_LIFE;
    const a = arms[j % 2];
    const x = a.ox + Math.sin(j * 1.9 + age * 5) * unit * 0.35 + a.side * unit * 0.4 * age;
    const y = a.oy - unit * 0.5 - age * h * 0.28;
    const label = TAGS[j % TAGS.length];
    const size = unit * (label === '?' ? 1.1 + (j % 3) * 0.15 : 0.7);
    c.save();
    c.translate(clamp(x, size, f.w - size), Math.max(y, size * 1.1));   // stay inside the frame when the hands are high
    c.rotate(Math.sin(j * 2.3) * 0.3);
    c.scale(easeOutBack(smooth(0, 0.15, age)), easeOutBack(smooth(0, 0.15, age)));
    c.globalAlpha = smooth(0, 0.12, age) * (1 - smooth(0.65, 1, age));
    c.font = `900 ${size}px ${IMPACT_FONT}`;
    c.textAlign = 'center';
    c.lineJoin = 'round';
    c.lineWidth = size * 0.16;
    c.strokeStyle = '#000';
    c.fillStyle = '#fff';
    c.strokeText(label, 0, 0);
    c.fillText(label, 0, 0);
    c.restore();
  }
}

export default function shrug(c, f) {
  const { w, h, t, duration, state } = f;
  state.line ??= LINES[Math.floor(f.chance * LINES.length)];

  // The whole frame shrugs: a little flat, tilting about a degree or two with the bob. The scale hides
  // the corners the tilt would uncover.
  const env = smooth(0, 450, t) * (1 - smooth(duration - 700, duration, t));
  const bob = Math.sin((t / BOB_MS) * TAU);
  c.save();
  c.translate(w / 2, h / 2);
  c.rotate(0.032 * env * bob);
  c.scale(1.09, 1.09);
  c.translate(-w / 2, -h / 2);
  c.filter = `saturate(${lerp(1, 0.62, env)}) contrast(${lerp(1, 0.94, env)})`;
  c.drawImage(f.source, 0, 0, w, h);
  c.restore();
  c.filter = 'none';

  const L = layout(f);
  const width = L.unit * 0.2;
  const lift = -Math.sin(Math.PI * (t / BOB_MS % 1)) * L.unit * 0.22;   // the shoulders go up and come back down

  // The face drops in with a bounce, then the arms swing out to either side of it.
  const facePop = easeOutBack(smooth(0, 380, t - FACE_AT));
  if (facePop > 0) {
    c.save();
    c.translate(L.cx, L.fy + lift * 0.6);
    c.scale(facePop, facePop);
    c.rotate((1 - facePop) * -0.4);
    face(c, L.unit, width);
    c.restore();
  }
  const armPop = easeOutBack(smooth(0, 380, t - ARMS_AT));
  if (armPop > 0) for (const a of L.arms) arm(c, a.side, a.ox, a.oy + lift, a.ix, L.drop, width, Math.max(armPop, 0.001));

  tags(c, f, L.arms.map((a) => ({ ...a, oy: a.oy + lift })), L.unit);

  // The caption, shrunk until it fits, low in the frame and clear of the faces.
  const text = state.line, ct = t - CAPTION_AT;
  if (ct > 0) {
    c.font = `900 100px ${IMPACT_FONT}`;
    const size = Math.min(h * 0.09, (100 * w * 0.9) / c.measureText(text).width);
    const pop = easeOutBack(smooth(0, 300, ct));
    c.save();
    c.translate(w / 2, h - h * 0.06);
    c.scale(pop, pop);
    memeText(c, text, 0, 0, size, smooth(0, 150, ct));
    c.restore();
  }
}
