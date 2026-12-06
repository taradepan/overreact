// Take the L: the self-deprecating loser sign. A giant red L drops in beside the head and thuds down
// (screen shake, dust), a scoreboard chip slides in and the L column ticks up 1, 2, 3, small Ls tumble
// down behind the person, and "TAKING THE L" lands with a small work-safe excuse underneath. The picture
// goes a little cool and flat, like a sad trombone.

import { TAU, clamp, lerp, smooth, rand, easeOutBack, faceOf, memeText, caption } from './toolkit.js';

const EXCUSES = [
  'on this sprint',
  'it was DNS',
  'I forgot to unmute',
  'pushed to main on a Friday',
  'the demo gods said no',
  'it worked on my machine',
  'I was on mute',
  'reply-all happened',
];
const FONT = '"Helvetica Neue", Arial, sans-serif';
const RED = '#e5303a';
const DROP_AT = 250, LAND_AT = 760;          // the big L falls, then touches down
const CHIP_AT = 1150, TICKS = [1650, 2500, 3300];   // scoreboard slides in, then the L count goes up
const RAIN_AT = 1400, CAPTION_AT = 1900;
const RAIN_COUNT = 26;

// The block letter L as one path, bottom-left corner at the origin, `s` tall.
function letterL(c, s) {
  const bar = s * 0.3, foot = s * 0.62;
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(0, -s);
  c.lineTo(bar, -s);
  c.lineTo(bar, -bar);
  c.lineTo(foot, -bar);
  c.lineTo(foot, 0);
  c.closePath();
}

// Where the giant L stands: beside the head on the side with more room, never over the face.
function bigL(w, h, face) {
  const size = h * 0.42, width = size * 0.62;
  const cx = face ? face.eyes[0] : w * 0.5;
  const reach = face ? Math.max(face.width * 0.8, face.eyeGap * 2) : 0;
  const side = cx < w / 2 ? 1 : -1;
  const edge = h * 0.04;
  const x = face ? cx + side * (reach + h * 0.03) - (side < 0 ? width : 0) : w - width - h * 0.1;
  return { size, width, side: face ? side : 1, x: clamp(x, edge, w - width - edge), base: h * 0.76 };
}

// A puff of dust that grows and fades where the L lands.
function dust(c, x, y, h, age) {
  if (age < 0 || age > 700) return;
  const k = age / 700;
  c.save();
  c.fillStyle = '#d8dde6';
  for (let i = 0; i < 9; i++) {
    const dir = i % 2 ? 1 : -1, speed = 0.5 + rand(i + 3) * 0.9;
    c.globalAlpha = 0.5 * (1 - k) * (1 - k);
    c.beginPath();
    c.arc(x + dir * h * 0.16 * speed * k * (1 + i * 0.06), y - h * 0.02 - k * h * 0.05 * rand(i + 9),
      h * (0.012 + rand(i) * 0.016) * (1 + k * 2.2), 0, TAU);
    c.fill();
  }
  c.restore();
}

// Small Ls falling and tumbling behind the person. Each keeps its own lane, speed and spin.
function rain(c, w, h, t) {
  const age = t - RAIN_AT;
  if (age < 0) return;
  c.save();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (let i = 0; i < RAIN_COUNT; i++) {
    const start = rand(i + 40) * 1700, fall = h * (0.00028 + rand(i + 80) * 0.00022);
    const run = age - start;
    if (run < 0) continue;
    const size = h * (0.05 + rand(i + 120) * 0.07);
    const y = -size + run * fall;
    if (y > h + size) continue;
    c.save();
    c.translate(rand(i + 160) * w, y);
    c.rotate((rand(i + 200) - 0.5) * 1.2 + run * (rand(i + 240) - 0.5) * 0.004);
    c.globalAlpha = 0.85 * smooth(0, 300, run);
    c.font = `900 ${size}px ${FONT}`;
    c.lineWidth = size * 0.1;
    c.lineJoin = 'round';
    c.strokeStyle = 'rgba(255,255,255,0.9)';
    c.fillStyle = RED;
    c.strokeText('L', 0, 0);
    c.fillText('L', 0, 0);
    c.restore();
  }
  c.restore();
}

// Scoreboard chip "W 0 | L n". The L count rolls up like a flip counter when it ticks.
function scoreboard(c, w, h, t, fromLeft) {
  const slide = easeOutBack(smooth(0, 1, (t - CHIP_AT) / 450));
  if (slide <= 0) return;
  const ch = h * 0.085, cw = Math.min(h * 0.42, w * 0.45), pad = h * 0.03;
  const home = fromLeft ? pad : w - cw - pad;
  const x = lerp(fromLeft ? -cw : w, home, slide), y = pad;
  c.save();
  c.fillStyle = 'rgba(14,16,24,0.88)';
  c.strokeStyle = 'rgba(255,255,255,0.85)';
  c.lineWidth = Math.max(2, h * 0.004);
  c.beginPath();
  c.roundRect(x, y, cw, ch, ch * 0.2);
  c.fill();
  c.stroke();
  c.beginPath();
  c.roundRect(x, y, cw, ch, ch * 0.2);
  c.clip();
  c.fillStyle = 'rgba(229,48,58,0.9)';
  c.fillRect(x + cw / 2, y, cw / 2, ch);

  const size = ch * 0.62;
  c.font = `800 ${size}px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = '#fff';
  c.fillText('W 0', x + cw * 0.25, y + ch / 2 + size * 0.04);

  // Count: rolls the old number up and out while the new one comes up from below.
  const n = TICKS.filter((tick) => t >= tick).length;
  const roll = smooth(0, 1, (t - TICKS[Math.max(0, n - 1)]) / 260);
  c.fillText('L', x + cw * 0.6, y + ch / 2 + size * 0.04);
  const nx = x + cw * 0.82;
  const shift = n === 1 ? 0 : 1;
  c.save();
  c.beginPath();
  c.rect(nx - size, y, size * 2, ch);
  c.clip();
  const prev = n === 0 ? 0 : n - 1;
  c.globalAlpha = 1 - roll * shift;
  c.fillText(String(prev), nx, y + ch / 2 + size * 0.04 - roll * ch * 0.7 * shift);
  c.globalAlpha = n === 0 ? 0 : Math.max(roll, 1 - shift);
  c.fillText(String(n), nx, y + ch / 2 + size * 0.04 + (1 - roll) * ch * 0.7 * shift);
  c.restore();
  c.restore();
}

// The big L falls from above the frame, tilting upright, and bounces once on an imaginary floor.
function drawBigL(c, h, L, t) {
  if (t < DROP_AT) return;
  const fall = clamp((t - DROP_AT) / (LAND_AT - DROP_AT)), since = t - LAND_AT;
  const bounce = since > 0 ? Math.abs(Math.sin(since / 110 * Math.PI / 2)) * Math.exp(-since / 140) * h * 0.04 : 0;
  c.save();
  c.translate(L.x, lerp(-L.size, L.base, fall * fall) - bounce);
  c.rotate(L.side * lerp(0.35, 0, fall) + (since > 0 ? Math.sin(since / 60) * Math.exp(-since / 120) * 0.04 : 0));
  letterL(c, L.size);
  c.shadowColor = 'rgba(0,0,0,0.5)';
  c.shadowBlur = h * 0.025;
  c.shadowOffsetY = h * 0.01;
  c.fillStyle = RED;
  c.fill();
  c.shadowColor = 'transparent';
  c.lineJoin = 'round';
  c.lineWidth = h * 0.012;
  c.strokeStyle = '#fff';
  c.stroke();
  // A lighter strip down the bar gives the block some bevel.
  c.fillStyle = 'rgba(255,255,255,0.18)';
  c.fillRect(L.size * 0.035, -L.size * 0.95, L.size * 0.06, L.size * 0.9);
  c.restore();
}

export default function takeTheL(c, f) {
  const { w, h, t, state } = f;
  state.excuse ??= EXCUSES[Math.floor(f.chance * EXCUSES.length)];
  const face = faceOf(f.signals, w, h);
  const L = bigL(w, h, face);

  // Screen shake when the L lands: a few quick decaying kicks.
  const since = t - LAND_AT;
  const shake = since > 0 && since < 420 ? (1 - since / 420) * h * 0.016 : 0;
  c.save();
  c.translate(Math.sin(since * 0.09) * shake, Math.cos(since * 0.13) * shake * 0.8);
  // Scale up a touch so the shake never shows the frame edge.
  c.translate(w / 2, h / 2);
  c.scale(1.03, 1.03);
  c.translate(-w / 2, -h / 2);

  // Cool, flat grade that deepens as the bad news sinks in.
  const grade = smooth(0, 700, t);
  c.filter = `saturate(${lerp(1, 0.6, grade)}) contrast(${lerp(1, 0.95, grade)}) brightness(${lerp(1, 0.94, grade)})`;
  c.drawImage(f.source, 0, 0, w, h);
  c.filter = 'none';
  c.fillStyle = `rgba(30,50,90,${0.14 * grade})`;
  c.fillRect(0, 0, w, h);

  rain(c, w, h, t);

  // The person stays in front of the rain and the letter.
  c.drawImage(f.person, 0, 0, w, h);
  drawBigL(c, h, L, t);
  dust(c, L.x + L.width * 0.3, L.base, h, since);
  dust(c, L.x + L.width * 0.7, L.base, h, since);
  c.restore();

  // Scoreboard on the side away from the big L.
  scoreboard(c, w, h, t, L.side > 0);

  // Caption: pops in with a little overshoot, then the excuse fades in underneath.
  const pop = easeOutBack(smooth(0, 1, (t - CAPTION_AT) / 350));
  if (pop > 0) {
    const text = 'TAKING THE L';
    c.save();
    c.font = `900 ${h * 0.11}px Impact, "Arial Black", ${FONT}`;
    const fit = Math.min(1, (w * 0.86) / c.measureText(text).width);
    c.restore();
    const size = h * 0.11 * fit, small = Math.min(h * 0.045, w * 0.04);
    c.save();
    c.translate(w / 2, h * 0.865);
    c.scale(pop, pop);
    memeText(c, text, 0, 0, size);
    c.restore();
    c.save();
    c.font = `600 ${small}px ${FONT}`;
    const sf = Math.min(1, (w * 0.86) / c.measureText(state.excuse).width);
    c.restore();
    caption(c, state.excuse, w / 2, h * 0.865 + small * 1.8, small * sf, 600, 0, smooth(0, 1, (t - CAPTION_AT - 500) / 400));
  }
}
