// Flex: the 💪 "power level" edit. The room goes dark and dramatic, a golden power aura flickers up around
// the person with rising streaks and rocks, a 💪 pops at the flexing bicep, a green scouter read-out races
// past 9000, "OVER 9000!" slams in with one pulse of the aura, then a work-safe line and the picture eases back.

import { clamp, lerp, smooth, rand, easeOutBack, layer, caption, faceOf } from './toolkit.js';

const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const MONO = '"SF Mono", Menlo, Consolas, "Courier New", monospace';
const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
const EMOJI_AT = 200, HUD_AT = 500, COUNT_END = 2500, SLAM_AT = 2500, LINE_AT = 3000, SINK_AT = 3900;
const PULSE_MS = 140;
const FINAL_POWER = 14230;
const GLOW = 8;                            // the aura is blurred at an eighth of the frame size, then scaled up
const LINES = [
  'GAINS: MERGED',
  'DO YOU EVEN LIFT (AND SHIFT)?',
  'LEG DAY IS IN THE BACKLOG',
  'STRONG OPINIONS, STRONGLY TYPED',
  'BENCHING THE BACKLOG',
  'PR APPROVED: 1 REP MAX',
  'DEPLOYING STRENGTH TO PROD',
  'ZERO FLAKY TESTS, ZERO FLAKY ARMS',
  'REFACTORED MY BICEPS',
  'SHIPPED ON A FRIDAY. STILL STRONG',
];
// Pose landmarks: 11/12 shoulders, 13/14 elbows, 15/16 wrists (the subject's left, then right).
const ARMS = [[11, 13, 15], [12, 14, 16]];

let flexEmoji = null;
// The 💪 drawn once, since emoji text is slow to rasterise every frame.
function bicep() {
  if (flexEmoji) return flexEmoji;
  flexEmoji = layer(160, 160);
  const g = flexEmoji.getContext('2d');
  g.font = `128px ${EMOJI_FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('💪', 80, 88);
  return flexEmoji;
}

// Where the flexed bicep is: just above the midpoint of shoulder and elbow on the arm whose wrist is
// highest above its elbow. Eased so tracking jitter does not shake the emoji; null if never tracked.
function bicepSpot(f) {
  const { w, h, t, state } = f;
  const pose = f.signals.pose;
  let best = null, lift = 0;
  if (pose) {
    for (const [s, e, wr] of ARMS) {
      if ([s, e, wr].some((i) => (pose[i].visibility ?? 1) < 0.5)) continue;
      const up = (pose[e].y - pose[wr].y) * h;
      if (up > lift) { lift = up; best = [s, e]; }
    }
  }
  if (best) {
    const [s, e] = best;
    const arm = Math.hypot((pose[s].x - pose[e].x) * w, (pose[s].y - pose[e].y) * h);
    const target = {
      x: (pose[s].x + pose[e].x) / 2 * w, y: (pose[s].y + pose[e].y) / 2 * h - Math.max(arm * 0.45, h * 0.06),
    };
    if (!state.bicep) state.bicep = target;
    const k = 1 - Math.exp(-Math.max(0, t - (state.bicepT ?? t)) / 60);
    state.bicep.x = lerp(state.bicep.x, target.x, k);
    state.bicep.y = lerp(state.bicep.y, target.y, k);
  }
  state.bicepT = t;
  return state.bicep ?? null;
}

// Small scratch canvases for the aura: a blurred gold silhouette and a tighter white-hot one.
let gold = null, hot = null, tmp = null;
function blurredSilhouette(person, colour, blur, sw, sh, out) {
  const s = layer(sw, sh, tmp);
  tmp = s;
  const g = s.getContext('2d');
  g.drawImage(person, 0, 0, sw, sh);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = colour;
  g.fillRect(0, 0, sw, sh);
  const o = out.getContext('2d');
  o.clearRect(0, 0, sw, sh);
  o.filter = `blur(${blur}px)`;
  o.drawImage(s, 0, 0);
  o.filter = 'none';
}

// A flame-like aura: the blurred silhouette drawn a few times, each stretched upwards about the feet with
// its own flicker, so the outline licks upward instead of glowing evenly.
function aura(c, f, strength) {
  if (strength <= 0) return;
  const { w, h, t } = f;
  const sw = Math.ceil(w / GLOW), sh = Math.ceil(h / GLOW);
  if (!gold || gold.width !== sw || gold.height !== sh) { gold = layer(sw, sh, gold); hot = layer(sw, sh, hot); }
  blurredSilhouette(f.person, '#ffb21a', 3.5, sw, sh, gold);
  blurredSilhouette(f.person, '#fff4c2', 1.2, sw, sh, hot);
  c.save();
  c.globalCompositeOperation = 'lighter';
  const tongue = (image, grow, lick, alpha, phase) => {
    const flicker = 0.5 + 0.5 * Math.sin(t / 70 + phase) * Math.sin(t / 130 + phase * 2.3);
    const sx = 1 + grow * (0.7 + 0.3 * flicker), sy = 1 + (grow + lick * flicker) * 1.3;
    c.save();
    c.globalAlpha = clamp(alpha * strength * (0.75 + 0.25 * flicker), 0, 1);
    c.translate(w / 2, h);
    c.scale(sx, sy);
    c.translate(-w / 2, -h);
    c.drawImage(image, 0, 0, w, h);
    c.restore();
  };
  tongue(gold, 0.1, 0.1, 0.9, 0);
  tongue(hot, 0.02, 0.05, 0.75, 4.2);
  c.restore();
}

// Thin energy streaks and little rocks drifting upwards, placed by a stable hash so they keep their paths.
function debris(c, f, alpha) {
  if (alpha <= 0) return;
  const { w, h, t } = f;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';
  for (let i = 0; i < 24; i++) {
    const x = w * lerp(0.22, 0.78, rand(i)), speed = lerp(0.5, 1.1, rand(i + 50)), len = h * lerp(0.08, 0.2, rand(i + 90));
    const p = ((t / 1000) * speed * 0.9 + rand(i + 20)) % 1;
    const y = h * (1.05 - p * 1.2);
    c.globalAlpha = alpha * Math.sin(Math.PI * p) * 0.8;
    c.strokeStyle = '#ffd75a';
    c.lineWidth = Math.max(1.5, h * 0.003);
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x, y + len);
    c.stroke();
  }
  c.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 16; i++) {
    const p = ((t / 1000) * lerp(0.15, 0.35, rand(i + 200)) + rand(i + 130)) % 1;
    const x = w * lerp(0.15, 0.85, rand(i + 160)) + Math.sin(t / 500 + i) * h * 0.012, y = h * (1.02 - p * 1.0);
    const r = h * lerp(0.006, 0.016, rand(i + 240));
    c.globalAlpha = alpha * Math.sin(Math.PI * p);
    c.fillStyle = rand(i + 300) > 0.5 ? '#6b5a3a' : '#e8c06a';
    c.save();
    c.translate(x, y);
    c.rotate(t / 400 * (rand(i + 330) - 0.5) * 3 + i);
    c.beginPath();
    c.moveTo(-r, -r * 0.4);
    c.lineTo(r * 0.3, -r);
    c.lineTo(r, r * 0.2);
    c.lineTo(-r * 0.2, r);
    c.closePath();
    c.fill();
    c.restore();
  }
  c.restore();
}

// Scouter targeting brackets: four thin green corners with a tick at each side, around the head.
function targeting(c, face, h, alpha) {
  const r = Math.max(face.width * 0.95, h * 0.08), len = r * 0.4;
  const [x, y] = face.eyes;
  c.save();
  c.globalAlpha = alpha;
  c.strokeStyle = '#47ff7a';
  c.lineWidth = Math.max(1.5, h * 0.004);
  c.shadowColor = 'rgba(71,255,122,0.8)';
  c.shadowBlur = h * 0.01;
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    c.beginPath();
    c.moveTo(x + sx * r, y + sy * (r - len));
    c.lineTo(x + sx * r, y + sy * r);
    c.lineTo(x + sx * (r - len), y + sy * r);
    c.stroke();
  }
  c.restore();
}

// Fits text to a width: the given size, or smaller.
function fit(c, text, size, weight, max, family) {
  c.font = `${weight} ${size}px ${family}`;
  const width = c.measureText(text).width;
  if (width > max) c.font = `${weight} ${size * max / width}px ${family}`;
}

// The read-out panel in a top corner: label, racing number, and a bar that fills with it.
function readout(c, f, side, count, alpha) {
  const { w, h } = f;
  const pw = Math.min(w * 0.3, h * 0.55), ph = pw * 0.36, pad = h * 0.04;
  const x = side < 0 ? pad : w - pad - pw, y = pad;
  c.save();
  c.globalAlpha = alpha;
  c.fillStyle = 'rgba(0,25,10,0.55)';
  c.fillRect(x, y, pw, ph);
  c.strokeStyle = '#47ff7a';
  c.lineWidth = Math.max(1.5, h * 0.004);
  c.strokeRect(x, y, pw, ph);
  c.shadowColor = 'rgba(71,255,122,0.8)';
  c.shadowBlur = h * 0.012;
  c.fillStyle = '#47ff7a';
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  fit(c, 'POWER LEVEL', ph * 0.2, 700, pw * 0.88, MONO);
  c.fillText('POWER LEVEL', x + pw * 0.06, y + ph * 0.28);
  fit(c, '999,999', ph * 0.42, 700, pw * 0.88, MONO);
  c.fillText(count.toLocaleString('en-US'), x + pw * 0.06, y + ph * 0.68);
  c.shadowBlur = 0;
  c.fillRect(x + pw * 0.06, y + ph * 0.8, (pw * 0.88) * clamp(count / 9000), ph * 0.07);
  c.restore();
}

// "OVER 9000!": bold italic capitals, yellow with a red outline, slammed in with overshoot.
function slam(c, f, y, pop) {
  const { w, h } = f;
  const text = 'OVER 9000!';
  const family = `Impact, "Arial Black", ${FONT}`;
  // Fit the full-size lettering to the frame first, then scale by the pop so the width never overshoots it.
  fit(c, text, Math.min(h * 0.16, w * 0.12), 900, w * 0.78, family);
  const px = parseFloat(c.font.match(/([\d.]+)px/)[1]) * pop;
  if (px < 2) return;
  c.save();
  c.font = `italic 900 ${px}px ${family}`;
  c.textAlign = 'center';
  c.lineJoin = 'round';
  c.translate(w / 2, y);
  c.rotate(-0.05);
  c.lineWidth = px * 0.16;
  c.strokeStyle = '#d4100a';
  c.shadowColor = 'rgba(255,170,0,0.9)';
  c.shadowBlur = px * 0.3;
  c.strokeText(text, 0, 0);
  c.shadowBlur = 0;
  const fill = c.createLinearGradient(0, -px * 0.8, 0, 0);
  fill.addColorStop(0, '#fff6a0');
  fill.addColorStop(1, '#ffc800');
  c.fillStyle = fill;
  c.fillText(text, 0, 0);
  c.restore();
}

export default function flex(c, f) {
  const { w, h, t, duration, state } = f;
  state.line ??= LINES[Math.floor(f.chance * LINES.length)];
  bicep();   // rasterise the emoji now, under the fade-in, not when it pops
  const face = faceOf(f.signals, w, h);
  const spot = bicepSpot(f);

  // The picture goes dramatic at once and eases back over the last 600 ms.
  const grade = smooth(0, 300, t) * (1 - smooth(SINK_AT, duration, t));
  // One short pulse of the aura as the number locks.
  const pulse = Math.sin(Math.PI * clamp((t - SLAM_AT) / PULSE_MS));
  const aurFade = smooth(0, 350, t) * (1 - smooth(SINK_AT, duration, t));

  // A smooth rumble of a few pixels that settles with the aura.
  const rumble = h * 0.004 * grade;
  c.save();
  c.translate(Math.sin(t / 23) * rumble + Math.sin(t / 51) * rumble * 0.6, Math.sin(t / 31 + 1) * rumble);
  c.scale(1.02, 1.02);   // a little over-scale so the shake never shows the frame edge
  c.translate(-w * 0.01, -h * 0.01);
  // Darkened with a plain overlay: a filter on the full-size camera frame costs more than the whole budget allows.
  c.drawImage(f.source, 0, 0, w, h);
  c.fillStyle = `rgba(10,5,0,${0.55 * grade})`;
  c.fillRect(0, 0, w, h);

  aura(c, f, aurFade * (0.8 + 0.9 * pulse));
  c.drawImage(f.person, 0, 0, w, h);
  debris(c, f, aurFade);

  // 💪 pops at the bicep, or the upper left when the body is not tracked.
  const pop = easeOutBack(smooth(0, 1, (t - EMOJI_AT) / 380));
  if (pop > 0) {
    const size = h * 0.15 * (1 + 0.07 * Math.sin(t / 160)) * pop;
    const m = h * 0.03 + size / 2;
    const ex = clamp(spot ? spot.x : w * 0.22, m, w - m), ey = clamp(spot ? spot.y : h * 0.3, m, h - m);
    c.save();
    c.translate(ex, ey);
    c.rotate(lerp(0.4, 0, smooth(0, 1, pop)) + Math.sin(t / 300) * 0.05);
    c.globalAlpha = 1 - smooth(SINK_AT, duration, t);
    c.drawImage(flexEmoji, -size / 2, -size / 2, size, size);
    c.restore();
  }
  c.restore();

  // Scouter HUD: bracket on the head, panel in the top corner away from the head.
  const hudIn = smooth(HUD_AT, HUD_AT + 250, t) * (1 - smooth(SINK_AT, duration, t));
  if (hudIn > 0) {
    if (face) targeting(c, face, h, hudIn);
    const p = clamp((t - HUD_AT) / (COUNT_END - HUD_AT));
    // Cubic, so the number accelerates and passes 9000 shortly before the lock.
    const count = Math.round(FINAL_POWER * p * p * p);
    const side = face && face.eyes[0] < w * 0.4 ? 1 : -1;
    readout(c, f, side, count, hudIn);
  }

  // The slam, then the work-safe line under it.
  const fade = 1 - smooth(SINK_AT, duration, t);
  c.save();
  c.globalAlpha = fade;
  slam(c, f, h * 0.8, easeOutBack(smooth(0, 1, (t - SLAM_AT) / 260)));
  c.restore();
  if (t > LINE_AT) {
    c.font = `800 ${h * 0.05}px ${FONT}`;
    const size = Math.min(h * 0.05, h * 0.05 * w * 0.9 / c.measureText(state.line).width);
    caption(c, state.line, w / 2, h * 0.9, size, 800, size * 0.08, smooth(LINE_AT, LINE_AT + 300, t) * fade);
  }
}
