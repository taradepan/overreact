// Say Cheese: a peace sign takes a photo. A viewfinder locks onto the face, one short flash, and the
// frozen moment drops in as an instant-film print with a handwritten caption while the live room dims behind it.

import { smooth, clamp, lerp, easeOutBack, layer, faceOf } from './toolkit.js';

const FOCUS_START = 100;   // the focus square starts closing in
const LOCK = 600;          // focus locked, the square turns green
const FLASH = 760;         // peak of the one flash
const FLASH_HALF = 65;     // the flash lasts twice this (130 ms)
const DROP = 820;          // the print starts to fall
const DROP_END = 1400;     // ...and has landed
const WRITE = 1500;        // the caption starts being written
const WRITE_END = 2300;
const STICKER = 2350;      // stamp and sticker pop on

const CAPTIONS = ['core memory unlocked', 'team offsite 2026', 'proof I was in the meeting', 'new profile pic', 'best day ever'];
const HAND = '"Marker Felt", "Bradley Hand", "Segoe Print", "Comic Sans MS", cursive';
const RATIO = 1.2;         // print height / print width
const SIDE = 0.06;         // side and top border, as a share of the print width
const BOTTOM = 0.22;       // the thick bottom border

// Print size that fits the frame with room to spare for the tilt and the shadow.
function printSize(w, h) {
  const width = Math.min(h * 0.86 / RATIO, w * 0.8);
  return { W: width, H: width * RATIO };
}

// Horizontal extent of the picture inside the frame: sources that are not 16:9 arrive with black bars,
// which must not end up in the print. Found once, from a tiny copy.
function pictureSpan(f) {
  const probe = layer(64, 36), p = probe.getContext('2d', { willReadFrequently: true });
  p.drawImage(f.source, 0, 0, 64, 36);
  const data = p.getImageData(0, 0, 64, 36).data;
  const lit = (x) => { let sum = 0; for (let y = 0; y < 36; y++) sum += data[(y * 64 + x) * 4] + data[(y * 64 + x) * 4 + 1] + data[(y * 64 + x) * 4 + 2]; return sum > 36 * 24; };
  let a = 0, b = 63;
  while (a < 31 && !lit(a)) a++;
  while (b > 32 && !lit(b)) b--;
  return [a / 64 * f.w, (b + 1) / 64 * f.w];
}

// Crops the camera around the face (or the frame centre) into the print's photo window, once.
function developPhoto(f, face, W, H) {
  const pw = Math.round(W * (1 - 2 * SIDE)), ph = Math.round(H - W * (SIDE + BOTTOM));
  const photo = layer(pw, ph), p = photo.getContext('2d');
  const [left, right] = pictureSpan(f);
  const cw = Math.min(f.h * 0.9 * pw / ph, right - left), ch = cw * ph / pw;
  const cx = clamp(face ? face.eyes[0] : (left + right) / 2, left + cw / 2, right - cw / 2);
  const cy = clamp(face ? face.eyes[1] + ch * 0.08 : f.h / 2, ch / 2, f.h - ch / 2);
  p.filter = 'contrast(1.08) saturate(1.1) sepia(0.12)';
  p.drawImage(f.source, cx - cw / 2, cy - ch / 2, cw, ch, 0, 0, pw, ph);
  p.filter = 'none';
  // Soft vignette and a faint glossy sheen, like a real instant print.
  const v = p.createRadialGradient(pw / 2, ph / 2, ph * 0.35, pw / 2, ph / 2, ph * 0.8);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(40,20,0,0.35)');
  p.fillStyle = v;
  p.fillRect(0, 0, pw, ph);
  return photo;
}

// The peace-sign emoji, rasterised once because emoji text is slow to draw.
function sticker(size) {
  const g = layer(Math.ceil(size * 1.4), Math.ceil(size * 1.4)), c = g.getContext('2d');
  c.font = `${size}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('✌️', g.width / 2, g.height / 2);
  return g;
}

// Corner brackets and a focus square that closes in on the face and turns green when locked.
function viewfinder(c, f, face, alpha) {
  const { w, h, t } = f, s = Math.min(w, h), m = s * 0.06;
  c.save();
  c.globalAlpha = alpha;
  c.lineCap = 'round';
  c.lineWidth = Math.max(2, s * 0.006);
  c.strokeStyle = 'rgba(255,255,255,0.9)';
  const arm = s * 0.07;
  for (const [x, y, dx, dy] of [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]]) {
    c.beginPath();
    c.moveTo(x + dx * arm, y);
    c.lineTo(x, y);
    c.lineTo(x, y + dy * arm);
    c.stroke();
  }
  const [fx, fy] = face ? face.eyes : [w / 2, h * 0.42];
  const size = (face ? Math.max(face.width * 1.9, s * 0.22) : s * 0.34) * lerp(1.7, 1, smooth(FOCUS_START, LOCK, t));
  const locked = smooth(LOCK - 40, LOCK + 60, t);
  c.strokeStyle = locked > 0.5 ? '#7dff8a' : 'rgba(255,255,255,0.95)';
  c.lineWidth = Math.max(2, s * 0.007) * (1 + locked * 0.4);
  const half = size / 2 * (1 + 0.04 * Math.sin(locked * Math.PI)), tick = size * 0.18;
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    c.beginPath();
    c.moveTo(fx + dx * half, fy + dy * (half - tick));
    c.lineTo(fx + dx * half, fy + dy * half);
    c.lineTo(fx + dx * (half - tick), fy + dy * half);
    c.stroke();
  }
  c.restore();
}

// The live room behind the print: drawn small and scaled up (a cheap blur), then dimmed.
function dimmedRoom(c, f, amount) {
  const { w, h } = f, st = f.state;
  st.small ??= layer(Math.ceil(w / 6), Math.ceil(h / 6));
  const g = st.small.getContext('2d');
  g.filter = 'blur(2px)';
  g.drawImage(f.source, 0, 0, st.small.width, st.small.height);
  c.save();
  c.imageSmoothingQuality = 'high';
  c.drawImage(st.small, 0, 0, w, h);
  c.fillStyle = `rgba(20,15,30,${0.45 * amount})`;
  c.fillRect(0, 0, w, h);
  c.restore();
}

// Marker handwriting, revealed left to right as if being written; the size shrinks to fit the border.
function writeCaption(c, text, W, H, progress) {
  const maxWidth = W * (1 - 2 * SIDE) * 0.95;
  let size = W * BOTTOM * 0.42;
  c.font = `700 ${size}px ${HAND}`;
  size = Math.min(size, size * maxWidth / c.measureText(text).width);
  c.save();
  c.font = `700 ${size}px ${HAND}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const y = H / 2 - W * BOTTOM * 0.64, width = c.measureText(text).width;
  c.beginPath();
  c.rect(-width / 2 - size * 0.2, y - size, (width + size * 0.4) * progress, size * 2);
  c.clip();
  c.rotate(-0.012);
  c.fillStyle = '#1d2b4f';
  c.fillText(text, 0, y);
  c.restore();
}

// Orange date stamp in the bottom corner, like a point-and-shoot's burned-in date.
function dateStamp(c, text, W, H, alpha) {
  c.save();
  c.globalAlpha = alpha;
  c.font = `700 ${W * 0.034}px "Courier New", monospace`;
  c.textAlign = 'right';
  c.fillStyle = '#ff8a1f';
  c.shadowColor = 'rgba(255,120,0,0.6)';
  c.shadowBlur = W * 0.01;
  c.fillText(text, W / 2 - W * SIDE - W * 0.01, H / 2 - W * 0.028);
  c.restore();
}

export default function sayCheese(c, f) {
  const { w, h, t } = f, st = f.state;
  const face = faceOf(f.signals, w, h);
  const { W, H } = printSize(w, h);

  // The picture is taken at the flash and never re-captured.
  if (t >= FLASH && !st.photo) {
    st.photo = developPhoto(f, face, W, H);
    st.caption = CAPTIONS[Math.floor(f.chance * CAPTIONS.length)];
    const d = new Date();
    st.date = `'${String(d.getFullYear()).slice(2)} ${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getDate()).padStart(2, '0')}`;
    st.sticker = sticker(W * 0.2);
  }

  const printed = st.photo && t >= DROP;
  if (printed) dimmedRoom(c, f, smooth(DROP, DROP_END, t));
  else c.drawImage(f.source, 0, 0, w, h);

  if (!printed) viewfinder(c, f, face, 1 - smooth(FLASH - 120, FLASH, t));

  if (printed) {
    const u = clamp((t - DROP) / (DROP_END - DROP)), fall = 1 - easeOutBack(u);
    const tilt = -0.05 + 0.22 * fall + 0.012 * Math.sin(Math.max(0, t - DROP_END) / 260) * Math.exp(-Math.max(0, t - DROP_END) / 500);
    c.save();
    c.translate(w / 2, h / 2 - fall * h * 0.9);
    c.rotate(tilt);
    c.scale(lerp(1.08, 1, u), lerp(1.08, 1, u));
    c.shadowColor = 'rgba(0,0,0,0.55)';
    c.shadowBlur = h * 0.05;
    c.shadowOffsetY = h * 0.025;
    c.fillStyle = '#fbf8f0';
    c.fillRect(-W / 2, -H / 2, W, H);
    c.shadowColor = 'transparent';
    c.drawImage(st.photo, -W / 2 + W * SIDE, -H / 2 + W * SIDE);
    c.strokeStyle = 'rgba(0,0,0,0.12)';
    c.lineWidth = 1;
    c.strokeRect(-W / 2 + W * SIDE, -H / 2 + W * SIDE, st.photo.width, st.photo.height);

    writeCaption(c, st.caption, W, H, smooth(WRITE, WRITE_END, t));
    const pop = easeOutBack(clamp((t - STICKER) / 350));
    dateStamp(c, st.date, W, H, smooth(STICKER, STICKER + 250, t) * 0.9);
    if (pop > 0) {
      c.save();
      c.translate(W / 2 - W * 0.12, H / 2 - W * (BOTTOM + 0.02));
      c.rotate(0.22);
      c.scale(pop, pop);
      c.drawImage(st.sticker, -st.sticker.width / 2, -st.sticker.height / 2);
      c.restore();
    }
    c.restore();
  }

  // The one flash: a quick triangle of white, 130 ms in all.
  const flash = 1 - Math.abs(t - FLASH) / FLASH_HALF;
  if (flash > 0) {
    c.fillStyle = `rgba(255,255,255,${flash * 0.95})`;
    c.fillRect(0, 0, w, h);
  }
}
