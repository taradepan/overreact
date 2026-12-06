// Roll Safe: the classic image macro. The room stays, the camera eases in on the face, the setup appears
// on top and the "think about it" punchline lands at the bottom a beat later, with a glint at the temple.

import { TAU, clamp, lerp, smooth, easeOutBack, memeText, faceOf, handsOf, fit } from './toolkit.js';

const JOKES = [
  ["CAN'T MISS A DEADLINE", 'IF YOU NEVER GIVE AN ESTIMATE'],
  ["CAN'T HAVE BUGS IN PRODUCTION", 'IF YOU NEVER DEPLOY'],
  ["CAN'T BE LATE TO THE MEETING", 'IF YOU NEVER ACCEPT THE INVITE'],
  ["CAN'T GET ASSIGNED ACTION ITEMS", 'IF YOU STAY ON MUTE THE WHOLE CALL'],
  ["CAN'T FAIL CODE REVIEW", 'IF YOU NEVER OPEN A PULL REQUEST'],
  ["CAN'T BREAK THE BUILD", 'IF YOU NEVER COMMIT'],
  ["CAN'T HAVE MERGE CONFLICTS", 'IF YOU NEVER PULL'],
  ["CAN'T GO OVER BUDGET", 'IF THERE IS NO BUDGET'],
  ["CAN'T GET ASKED A QUESTION", "IF YOU SAY \"LET'S TAKE THIS OFFLINE\""],
  ["CAN'T HAVE UNREAD EMAILS", 'IF YOU NEVER OPEN YOUR INBOX'],
];
const TOP_AT = 250, PUNCH_AT = 1500;   // when the setup appears, and when the punchline lands

// A four-pointed glint with a soft halo, drawn additively.
function glint(c, x, y, r, spin, alpha) {
  if (alpha <= 0) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = alpha;
  const halo = c.createRadialGradient(x, y, 0, x, y, r * 0.9);
  halo.addColorStop(0, 'rgba(255,255,240,0.9)');
  halo.addColorStop(0.3, 'rgba(255,240,190,0.35)');
  halo.addColorStop(1, 'rgba(255,240,190,0)');
  c.fillStyle = halo;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.translate(x, y);
  c.rotate(spin);
  c.fillStyle = '#fff';
  for (const [len, thin] of [[r, r * 0.09], [r * 0.5, r * 0.06]]) {
    for (let k = 0; k < 4; k++) {
      c.beginPath();
      c.moveTo(0, -thin);
      c.lineTo(len, 0);
      c.lineTo(0, thin);
      c.fill();
      c.rotate(TAU / 4);
    }
    c.rotate(TAU / 8);
  }
  c.restore();
}

export default function rollSafe(c, f) {
  const { w, h, t, duration } = f;
  f.state.joke ??= JOKES[Math.floor(f.chance * JOKES.length)];
  const face = faceOf(f.signals, w, h);

  // Ease in towards the face. Scaling about a point inside the frame never uncovers the edges.
  const ax = face ? clamp(face.eyes[0], 0, w) : w / 2, ay = face ? clamp(face.eyes[1], 0, h) : h / 2;
  const zoom = lerp(1, 1.1, smooth(0, duration, t));
  const view = (x, y) => [ax + (x - ax) * zoom, ay + (y - ay) * zoom];
  c.save();
  c.translate(ax, ay);
  c.scale(zoom, zoom);
  c.translate(-ax, -ay);
  c.filter = 'contrast(1.18) saturate(1.1) brightness(1.03)';
  c.drawImage(f.source, 0, 0, w, h);
  c.restore();
  c.filter = 'none';

  // Glint on the fingertip at the temple: the hand whose index tip is nearest the face.
  const hands = handsOf(f.signals, w, h);
  if (hands.length) {
    const near = ([x, y]) => (face ? Math.hypot(x - face.eyes[0], y - face.eyes[1]) : 0);
    const tip = hands.map((hand) => hand.points[8]).sort((a, b) => near(a) - near(b))[0];
    const [gx, gy] = view(...tip);
    // A fingertip far from the head is not tapping the temple: no glint there.
    const atTemple = !face || near(tip) < Math.max(face.width, face.eyeGap * 3) * 1.6;
    // Twinkles once as the setup appears, and flares when the punchline lands.
    const pulse = (at, len) => Math.max(0, Math.sin(Math.PI * clamp((t - at) / len)));
    const flare = Math.max(pulse(TOP_AT + 300, 700), pulse(PUNCH_AT - 50, 600) * 1.3, 0.25 * smooth(PUNCH_AT + 500, PUNCH_AT + 700, t));
    if (atTemple) glint(c, gx, gy, h * 0.07 * (0.6 + flare * 0.6), t / 500, clamp(flare * 1.2));
  }

  // Text layout depends only on the joke and the frame size, so work it out once per run.
  if (!f.state.layout || f.state.layout.w !== w) {
    const base = h * 0.105;
    f.state.layout = { w, top: fit(c, f.state.joke[0], w, base), bottom: fit(c, f.state.joke[1], w, base) };
  }
  const { top, bottom } = f.state.layout;
  const pad = h * 0.05;

  // Setup: pops in at the top.
  const a1 = smooth(TOP_AT, TOP_AT + 200, t);
  if (a1 > 0) {
    const s = lerp(0.85, 1, easeOutBack((t - TOP_AT) / 300));
    top.lines.forEach((line, i) => {
      const y = pad + top.size * (0.88 + i * 1.02);
      c.save();
      c.translate(w / 2, y - top.size * 0.4);
      c.scale(s, s);
      memeText(c, line, 0, top.size * 0.4, top.size, a1);
      c.restore();
    });
  }

  // Punchline: punches in at the bottom, overshooting a little (never past the frame edge) and settling.
  const a2 = smooth(PUNCH_AT, PUNCH_AT + 120, t);
  if (a2 > 0) {
    const s = lerp(0.5, 1, easeOutBack((t - PUNCH_AT) / 320));
    const n = bottom.lines.length;
    bottom.lines.forEach((line, i) => {
      const y = h - pad - bottom.size * (0.14 + (n - 1 - i) * 1.02);
      c.save();
      c.translate(w / 2, y - bottom.size * 0.4);
      c.scale(s, s);
      memeText(c, line, 0, bottom.size * 0.4, bottom.size, a2);
      c.restore();
    });
  }
}
