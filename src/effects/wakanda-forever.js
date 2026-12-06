// Wakanda Forever: the room sinks into a night-blue grade, rings of violet energy pulse out of the chest,
// the person's outline glows purple in front of travelling circuit lines, and silver lettering rises below.
// No character or emblem is drawn: the meme is carried by colour, light and lettering.

import { TAU, clamp, lerp, smooth, rand, layer, silhouette } from './toolkit.js';

const PULSES = [{ at: 600, power: 1 }, { at: 1700, power: 0.7 }, { at: 2700, power: 0.5 }, { at: 3600, power: 0.35 }];
const PULSE_LENGTH = 1500;   // a ring takes this long to cross the frame
const RIM_IN = 900;          // the purple outline starts to light
const TEXT_IN = 3000;        // the lettering starts to rise
const FLASH = 120;           // the single brief flash, at the first pulse
const VIOLET = '#a24bff';
const TEXT = 'WAKANDA FOREVER';

// Centre of the chest: midway between the tracked shoulders, else a fixed spot in the frame.
function chestOf(signals, w, h) {
  const pose = signals.pose;
  if (pose && pose[11] && pose[12] && (pose[11].visibility ?? 1) >= 0.5 && (pose[12].visibility ?? 1) >= 0.5) {
    return [(pose[11].x + pose[12].x) / 2 * w, (pose[11].y + pose[12].y) / 2 * h];
  }
  return [w * 0.5, h * 0.55];
}

// Angular, circuit-like paths that wander out from the chest, turning only by 45 or 90 degrees.
// Built once per run; each keeps its segment lengths so a pulse of light can travel along it.
function circuits(w, h, [cx, cy]) {
  const paths = [];
  for (let i = 0; i < 18; i++) {
    let a = (Math.round((rand(i) * 8)) / 8) * TAU, x = cx + Math.cos(a) * h * 0.25, y = cy + Math.sin(a) * h * 0.25;
    const points = [[x, y]];
    for (let s = 0; s < 7; s++) {
      const step = h * (0.08 + rand(i * 9 + s) * 0.16);
      x += Math.cos(a) * step;
      y += Math.sin(a) * step;
      points.push([x, y]);
      a += (rand(i * 31 + s * 7) < 0.5 ? -1 : 1) * (rand(i * 17 + s) < 0.6 ? TAU / 4 : TAU / 8);
    }
    paths.push({ points, speed: 0.5 + rand(i * 5) * 0.6, phase: rand(i * 3) });
  }
  return paths;
}

function tracePath(c, points) {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
}

// Faint steady lines plus short bright dashes that slide along them.
function drawCircuits(c, paths, t, alpha, unit) {
  if (alpha <= 0) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.lineJoin = 'miter';
  c.lineWidth = Math.max(1, unit * 0.26);
  paths.forEach((p) => {
    c.globalAlpha = alpha * 0.4;
    c.strokeStyle = VIOLET;
    c.setLineDash([]);
    tracePath(c, p.points);
    c.stroke();
    c.globalAlpha = alpha;
    c.strokeStyle = '#e6d2ff';
    c.setLineDash([unit * 2.2, unit * 14]);
    c.lineDashOffset = -((t / 1000) * p.speed * unit * 20 + p.phase * unit * 16);
    tracePath(c, p.points);
    c.stroke();
  });
  c.restore();
}

// One expanding ring of violet light with a soft halo.
function pulseRing(c, [x, y], r, strength, h) {
  if (r <= 0 || strength <= 0) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.lineWidth = h * 0.05 * (1 - strength * 0.4);
  c.strokeStyle = `rgba(150,70,255,${0.32 * strength})`;
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
  c.lineWidth = h * 0.008;
  c.strokeStyle = `rgba(235,215,255,${0.8 * strength})`;
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
  c.restore();
}

// Silver-white lettering with a purple glow, widest letter spacing that still fits the frame.
function drawTitle(c, w, h, rise) {
  if (rise <= 0) return;
  const size = h * 0.085;
  c.save();
  c.font = `800 ${size}px "Helvetica Neue", Arial, sans-serif`;
  const spacing = size * 0.32;
  c.letterSpacing = `${spacing}px`;
  const fit = Math.min(1, (w * 0.88) / c.measureText(TEXT).width);
  const px = size * fit;
  c.font = `800 ${px}px "Helvetica Neue", Arial, sans-serif`;
  c.letterSpacing = `${spacing * fit}px`;
  c.textAlign = 'center';
  const y = h * 0.9 + (1 - rise) * h * 0.06;
  const silver = c.createLinearGradient(0, y - px, 0, y);
  silver.addColorStop(0, '#ffffff');
  silver.addColorStop(0.55, '#d9dcea');
  silver.addColorStop(1, '#9ea3bd');
  c.globalAlpha = rise;
  c.shadowColor = 'rgba(150,70,255,0.95)';
  c.shadowBlur = px * 0.5;
  c.fillStyle = silver;
  c.fillText(TEXT, w / 2 + spacing * fit / 2, y);
  c.shadowBlur = px * 0.12;
  c.fillText(TEXT, w / 2 + spacing * fit / 2, y);
  c.restore();
}

export default function wakandaForever(c, f) {
  const { w, h, t, duration, state } = f;
  const unit = h / 100;
  const chest = (state.chest ??= chestOf(f.signals, w, h));
  // Follow the body gently once tracked, so rings stay on the chest if the person sways.
  const live = chestOf(f.signals, w, h);
  chest[0] = lerp(chest[0], live[0], 0.15);
  chest[1] = lerp(chest[1], live[1], 0.15);
  state.paths ??= circuits(w, h, chest);

  // Night grade fades in fast and out at the end.
  const night = smooth(0, 500, t) * (1 - smooth(duration - 700, duration, t));

  // Camera as the backdrop, graded deep blue.
  c.drawImage(f.source, 0, 0, w, h);
  c.save();
  c.globalCompositeOperation = 'multiply';
  c.fillStyle = `rgba(${lerp(255, 38, night)},${lerp(255, 44, night)},${lerp(255, 105, night)},1)`;
  c.fillRect(0, 0, w, h);
  c.restore();

  const lines = smooth(RIM_IN, RIM_IN + 700, t) * (1 - smooth(duration - 900, duration, t));
  drawCircuits(c, state.paths, t, lines * 0.9, unit);

  // The person, kept bright, over a blurred purple copy that makes the outline glow.
  const rim = smooth(RIM_IN, RIM_IN + 600, t) * (1 - smooth(duration - 900, duration, t));
  // Gentle breathing so the glow reads as energy without strobing.
  const breathe = 0.85 + 0.15 * Math.sin(t / 380);
  if (rim > 0) {
    const sil = (state.sil = silhouette(f.person, VIOLET, state.sil));
    const glow = (state.glow = layer(w, h, state.glow));
    const g = glow.getContext('2d');
    g.filter = `blur(${h * 0.03}px)`;
    g.drawImage(sil, 0, 0);
    g.filter = `blur(${h * 0.008}px)`;
    g.drawImage(sil, 0, 0);
    g.filter = 'none';
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = rim * breathe;
    c.drawImage(glow, 0, 0);
    c.globalAlpha = rim * breathe * 0.6;
    c.drawImage(glow, 0, 0);
    c.restore();
  }
  c.save();
  c.filter = `brightness(${lerp(1, 0.9, night)}) saturate(${lerp(1, 0.9, night)})`;
  c.drawImage(f.person, 0, 0);
  c.restore();

  // Rings over the person, thin enough not to hide the face.
  PULSES.forEach(({ at, power }) => {
    const p = (t - at) / PULSE_LENGTH;
    if (p < 0 || p > 1) return;
    const reach = Math.hypot(Math.max(chest[0], w - chest[0]), Math.max(chest[1], h - chest[1]));
    const eased = 1 - Math.pow(1 - p, 2.2);
    pulseRing(c, chest, eased * reach, power * (1 - smooth(0.55, 1, p)), h);
    // A soft bloom at the chest as each ring leaves.
    c.save();
    c.globalCompositeOperation = 'lighter';
    const bloom = c.createRadialGradient(chest[0], chest[1], 0, chest[0], chest[1], h * 0.35);
    const k = power * (1 - smooth(0, 0.35, p));
    bloom.addColorStop(0, `rgba(170,100,255,${0.45 * k})`);
    bloom.addColorStop(1, 'rgba(170,100,255,0)');
    c.fillStyle = bloom;
    c.fillRect(0, 0, w, h);
    c.restore();
  });

  // The only flash: one soft violet-white wash as the first ring bursts.
  const flash = clamp(1 - Math.abs(t - PULSES[0].at - FLASH / 2) / (FLASH / 2));
  if (flash > 0) {
    c.save();
    c.fillStyle = `rgba(225,205,255,${0.3 * flash})`;
    c.fillRect(0, 0, w, h);
    c.restore();
  }

  drawTitle(c, w, h, smooth(TEXT_IN, TEXT_IN + 800, t) * (1 - smooth(duration - 500, duration, t)));
}
