// Hold Up: the record-scratch freeze frame. The picture stops dead in stark black and white, the camera
// punches in on the face with one jolt, "HOLD UP" slams in and "WAIT A MINUTE" lands under it, then
// question marks pop round the head, the raised palms glow and a meeting-room punchline appears,
// until colour and motion come back.

import { TAU, clamp, lerp, smooth, rand, easeOutBack, layer, memeText, grainTile, faceOf, handsOf, fit } from './toolkit.js';

const PUNCHLINES = [
  'THAT WAS NOT IN THE TICKET',
  'WHO APPROVED THIS',
  'SAY THAT ESTIMATE AGAIN',
  'WE ARE DOING WHAT NOW',
  'SINCE WHEN IS THAT A REQUIREMENT',
  'THIS COULD HAVE BEEN AN EMAIL',
  'WHO MERGED TO MAIN ON A FRIDAY',
  'DID YOU JUST SAY "QUICK CHANGE"',
  'IT WORKED ON WHOSE MACHINE',
  'WHAT DO YOU MEAN "BY TOMORROW"',
];
const TITLE_AT = 100;      // "HOLD UP" slams in
const WAIT_AT = 1200;      // "WAIT A MINUTE" lands
const EXTRAS_AT = 2200;    // question marks, palm glow and the punchline
const RELEASE = 600;       // colour and motion return over the last this-many ms
const ZOOM = 1.14;

// The frozen frame, once: stark black and white with crushed edges, so every later frame is one drawImage.
function freeze(f) {
  const { w, h } = f;
  const still = layer(w, h), s = still.getContext('2d');
  s.filter = 'grayscale(1) contrast(1.7) brightness(1.05)';
  s.drawImage(f.source, 0, 0, w, h);
  s.filter = 'none';
  const vignette = s.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) / 2);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.6)');
  s.fillStyle = vignette;
  s.fillRect(0, 0, w, h);
  return still;
}

// Draws one block of fitted lines centred on x, first baseline at y, popping from `from` scale to 1.
function block(c, { lines, size }, x, y, pop, alpha) {
  lines.forEach((line, i) => {
    const by = y + i * size * 1.02;
    c.save();
    c.translate(x, by - size * 0.4);
    c.scale(pop, pop);
    memeText(c, line, 0, size * 0.4, size, alpha);
    c.restore();
  });
}

// A soft ring of light around a raised palm.
function palmGlow(c, [x, y], r, alpha) {
  if (alpha <= 0) return;
  c.save();
  c.globalAlpha = alpha;
  // A soft halo on both sides of a thin bright line, so it reads as a ring even over pale skin.
  const g = c.createRadialGradient(x, y, r * 0.8, x, y, r * 1.2);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r * 1.2, 0, TAU);
  c.arc(x, y, r * 0.8, 0, TAU, true);
  c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.5)';
  c.lineWidth = r * 0.05;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.stroke();
  c.strokeStyle = '#fff';
  c.lineWidth = r * 0.025;
  c.stroke();
  c.restore();
}

export default function holdUp(c, f) {
  const { w, h, t, duration } = f;
  const st = f.state, s = Math.min(w, h);

  // Everything about the frozen moment is taken on the first frame, so the overlays stay on the still.
  if (!st.still) {
    st.still = freeze(f);
    st.line = PUNCHLINES[Math.floor(f.chance * PUNCHLINES.length)];
    st.face = faceOf(f.signals, w, h);
    // Only hands held up, fingers above the wrist, get a glow: not a hand resting on a keyboard.
    st.palms = handsOf(f.signals, w, h)
      .filter((hand) => hand.points[0][1] - hand.points[12][1] > hand.size)
      .map((hand) => ({ at: hand.palm, r: hand.size }));
    st.grain = c.createPattern(grainTile(), 'repeat');
  }
  const face = st.face;

  // Punch in on the face with a little overshoot, and ease back out as the freeze releases.
  const release = smooth(duration - RELEASE, duration, t);
  const ax = face ? clamp(face.eyes[0], 0, w) : w / 2, ay = face ? clamp(face.eyes[1], 0, h * 0.6) : h * 0.4;
  const zoom = lerp(1, ZOOM, easeOutBack(t / 220)) * (1 - release) + release;
  // One short jolt as the record scratches. Scaling about a point in the frame never uncovers the edges,
  // and the jolt is kept within what the zoom has cropped off on either side.
  const room = (zoom - 1) * Math.min(ax, w - ax);
  const jolt = clamp(Math.exp(-t / 60) * Math.sin(t / 12) * s * 0.03, -room, room);
  const view = ([x, y]) => [ax + (x - ax) * zoom, ay + (y - ay) * zoom];
  c.save();
  c.translate(ax + jolt, ay);
  c.scale(zoom, zoom);
  c.translate(-ax, -ay);
  c.drawImage(st.still, 0, 0, w, h);
  // Freeze releases: the live camera in colour fades back over the still, framed the same way.
  if (release > 0) {
    c.globalAlpha = release;
    c.drawImage(f.source, 0, 0, w, h);
  }
  c.restore();

  // Film grain on the still, so it reads as a paused frame rather than a filter.
  c.save();
  c.globalCompositeOperation = 'overlay';
  c.globalAlpha = 0.22 * (1 - release);
  c.translate(rand(Math.floor(t / 50)) * 128, rand(Math.floor(t / 50) + 7) * 128);
  c.fillStyle = st.grain;
  c.fillRect(-128, -128, w + 256, h + 256);
  c.restore();

  // The one flash: a white hit on the scratch, gone within 120 ms.
  const flash = 0.55 * (1 - smooth(0, 120, t));
  if (flash > 0) {
    c.fillStyle = `rgba(255,255,255,${flash})`;
    c.fillRect(0, 0, w, h);
  }

  // Text layout depends only on the line and the frame size, so work it out once per run.
  if (!st.layout || st.layout.w !== w) {
    st.layout = {
      w,
      title: fit(c, 'HOLD UP', w, h * 0.19),
      wait: fit(c, 'WAIT A MINUTE', w, h * 0.09),
      punch: fit(c, st.line, w, h * 0.075),
    };
  }
  const { title, wait, punch } = st.layout;
  const pad = h * 0.04;
  const titleY = pad + title.size * 0.88;
  const waitY = titleY + title.size * 0.12 + wait.size * 0.98;

  // The pause sign in the corner, as on a stopped player.
  const paused = smooth(0, 150, t) * (1 - release);
  if (paused > 0) {
    const ps = s * 0.035, px = w - pad - ps * 1.6, py = h - pad - ps * 1.6 - punch.size * punch.lines.length * 1.05;
    c.save();
    c.globalAlpha = 0.85 * paused * (0.75 + 0.25 * Math.cos(t / 300));
    c.fillStyle = '#fff';
    c.strokeStyle = '#000';
    c.lineWidth = ps * 0.12;
    for (const dx of [0, ps * 0.9]) { c.fillRect(px + dx, py, ps * 0.6, ps * 1.6); c.strokeRect(px + dx, py, ps * 0.6, ps * 1.6); }
    c.restore();
  }

  // Raised palms glow, behind the lettering.
  const extras = smooth(EXTRAS_AT, EXTRAS_AT + 250, t) * (1 - release);
  for (const palm of st.palms) palmGlow(c, view(palm.at), palm.r * zoom * 1.4 * (0.95 + 0.05 * Math.sin(t / 180)), extras);

  // Question marks pop round the head one after another and bob. They sit beside the head, outside any
  // raised palm, and the whole group moves down together if the head is up under the lettering.
  if (t > EXTRAS_AT) {
    const [hx, hy] = face ? view(face.eyes) : [w / 2, h * 0.45];
    const unit = s * 0.15;
    const head = face ? Math.max(face.width, face.eyeGap * 2.5) * zoom * 0.8 : s * 0.2;
    const reach = (side) => st.palms.reduce((r, palm) => {
      const dx = (view(palm.at)[0] - hx) * side;
      return dx > 0 ? Math.max(r, dx + palm.r * zoom * 1.3) : r;
    }, head) + unit * 0.4;
    const top = Math.max(hy - unit * 0.3, waitY + unit * 0.9);
    // [side, step outwards, row, tilt, size]
    const marks = [[-1, 0, 0, -0.3, 1], [1, 0, 0.1, 0.28, 0.9], [-1, -0.25, 1.05, -0.12, 0.65], [1, -0.2, 1.1, 0.18, 0.7]];
    marks.forEach(([side, step, row, tilt, scale], i) => {
      const k = t - EXTRAS_AT - i * 110;
      if (k <= 0) return;
      const size = unit * scale;
      const x = clamp(hx + side * (reach(side) + step * unit), size * 0.5, w - size * 0.5);
      const y = Math.min(top + row * unit + Math.sin(t / 260 + i * 1.7) * size * 0.06, h - size * 0.2);
      c.save();
      c.translate(x, y);
      c.rotate(tilt + Math.sin(t / 340 + i) * 0.08);
      const pop = easeOutBack(k / 260);
      c.scale(pop, pop);
      memeText(c, '?', 0, size * 0.35, size, 1 - release);
      c.restore();
    });
  }

  // "HOLD UP" slams down from oversized with a hard overshoot.
  const out = 1 - release;
  if (t > TITLE_AT) {
    const k = (t - TITLE_AT) / 260;
    const slam = lerp(1.9, 1, easeOutBack(k));
    block(c, title, w / 2, titleY, Math.min(slam, 1.9), smooth(0, 0.25, k) * out);
  }
  // "WAIT A MINUTE" drops in under it.
  if (t > WAIT_AT) {
    const k = (t - WAIT_AT) / 300;
    block(c, wait, w / 2, waitY - (1 - smooth(0, 1, k)) * wait.size * 0.5, lerp(0.6, 1, easeOutBack(k)), smooth(0, 0.3, k) * out);
  }
  // The punchline lands at the bottom.
  if (t > EXTRAS_AT + 200) {
    const k = (t - EXTRAS_AT - 200) / 320;
    const n = punch.lines.length;
    block(c, punch, w / 2, h - pad - punch.size * (0.14 + (n - 1) * 1.02), lerp(0.5, 1, easeOutBack(k)), smooth(0, 0.3, k) * out);
  }
}
