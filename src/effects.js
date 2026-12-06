// Effects are drawn fresh every frame onto a 2D canvas. Each one lives in src/effects/<name>.js and gets:
//   f = { w, h,          frame size in pixels
//         t, duration,   ms since the effect started, and its full length
//         source,        the camera frame
//         person,        the camera frame cut out to the person (transparent elsewhere)
//         signals,       tracked hands and body for this frame (see toolkit.js: faceOf, handsOf)
//         state,         an empty object kept for one run of the effect, for anything it must remember
//         chance,        one random number in [0, 1) per run: use it for random choices (which caption),
//                        so the call and your own mirrored preview show the same one
//         pack, media }  the pack's data, and its picture or video if it names one
// Built-in effects are drawn by code; `clip` plays media a pack supplies.

import { TAU, smooth, rand } from './effects/toolkit.js';
import infiniteVoid from './effects/infinite-void.js';
import absoluteCinema from './effects/absolute-cinema.js';
import ermActually from './effects/erm-actually.js';
import zaWarudo from './effects/za-warudo.js';
import rollSafe from './effects/roll-safe.js';
import emotionalDamage from './effects/emotional-damage.js';
import menacing from './effects/menacing.js';
import dealWithIt from './effects/deal-with-it.js';
import holdUp from './effects/hold-up.js';
import iCant from './effects/i-cant.js';
import fairs from './effects/fairs.js';
import mewing from './effects/mewing.js';
import sixSeven from './effects/six-seven.js';
import heartHands from './effects/heart-hands.js';
import webShooter from './effects/web-shooter.js';
import rockOn from './effects/rock-on.js';
import salute from './effects/salute.js';
import stonks from './effects/stonks.js';
import vibeCheck from './effects/vibe-check.js';
import liveLong from './effects/live-long.js';
import dab from './effects/dab.js';
import flex from './effects/flex.js';
import theSnap from './effects/the-snap.js';
import chefsKiss from './effects/chefs-kiss.js';
import jawDrop from './effects/jaw-drop.js';
import sideEye from './effects/side-eye.js';
import sayCheese from './effects/say-cheese.js';
import mindBlown from './effects/mind-blown.js';
import shrug from './effects/shrug.js';
import takeTheL from './effects/take-the-l.js';
import wakandaForever from './effects/wakanda-forever.js';
import helloThere from './effects/hello-there.js';
import clip from './effects/clip.js';

export const EFFECTS = {
  'infinite-void': infiniteVoid,
  'absolute-cinema': absoluteCinema,
  'erm-actually': ermActually,
  'za-warudo': zaWarudo,
  'roll-safe': rollSafe,
  'emotional-damage': emotionalDamage,
  'menacing': menacing,
  'deal-with-it': dealWithIt,
  'hold-up': holdUp,
  'i-cant': iCant,
  'fairs': fairs,
  'mewing': mewing,
  'six-seven': sixSeven,
  'heart-hands': heartHands,
  'web-shooter': webShooter,
  'rock-on': rockOn,
  'salute': salute,
  'stonks': stonks,
  'vibe-check': vibeCheck,
  'live-long': liveLong,
  'dab': dab,
  'flex': flex,
  'the-snap': theSnap,
  'chefs-kiss': chefsKiss,
  'jaw-drop': jawDrop,
  'side-eye': sideEye,
  'say-cheese': sayCheese,
  'mind-blown': mindBlown,
  'shrug': shrug,
  'take-the-l': takeTheL,
  'wakanda-forever': wakandaForever,
  'hello-there': helloThere,
  'clip': clip,
};

// A pack's picture or video, loaded from packs/media/. The name must be a plain file name, so a pack
// can never point the page at another folder or another site.
const mediaCache = new Map();
function mediaFor(pack) {
  const file = pack.media?.file;
  if (typeof file !== 'string' || !/^[\w-][\w.-]*$/.test(file)) return null;
  if (!mediaCache.has(pack.id)) {
    const isVideo = /\.(mp4|webm|mov)$/i.test(file);
    const element = document.createElement(isVideo ? 'video' : 'img');
    if (isVideo) Object.assign(element, { muted: true, loop: true, playsInline: true, preload: 'auto' });
    const ready = new Promise((resolve) => {
      element.addEventListener(isVideo ? 'loadeddata' : 'load', () => resolve(true), { once: true });
      element.addEventListener('error', () => resolve(false), { once: true });
    });
    element.src = new URL(`../packs/media/${file}`, import.meta.url).href;
    mediaCache.set(pack.id, { element, ready });
  }
  return mediaCache.get(pack.id);
}

// Starts loading every pack's media ahead of time. Resolves once each has loaded or failed.
export const preloadMedia = (packs) => Promise.all(packs.map((pack) => mediaFor(pack)?.ready));

// Owns the output canvas: passes the camera through, or cross-fades into the running effect.
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const maskCanvas = document.createElement('canvas');
  const person = document.createElement('canvas');
  const scene = document.createElement('canvas');
  let maskImage = null;
  let run = { id: null, elapsed: 0, state: {}, chance: 0 };   // the effect currently playing and what it remembers

  return {
    // data: person confidence per pixel, 0..1.
    setMask(data, width, height) {
      if (maskCanvas.width !== width || maskCanvas.height !== height) {
        maskCanvas.width = width;
        maskCanvas.height = height;
        maskImage = null;
      }
      const m = maskCanvas.getContext('2d');
      maskImage ??= m.createImageData(width, height);
      for (let i = 0; i < data.length; i++) maskImage.data[i * 4 + 3] = smooth(0.3, 0.7, data[i]) * 255;
      m.putImageData(maskImage, 0, 0);
    },

    // The mask another renderer holds, flipped left to right: for drawing the mirror image of its frame.
    // Far cheaper than building the mask a second time.
    setMirroredMask(from) {
      const mask = from.mask;
      maskCanvas.width = mask.width;   // setting the size also clears the canvas and its transform
      maskCanvas.height = mask.height;
      maskImage = null;
      const m = maskCanvas.getContext('2d');
      m.setTransform(-1, 0, 0, 1, mask.width, 0);
      m.drawImage(mask, 0, 0);
    },
    get mask() { return maskCanvas; },

    // active: { pack, elapsed, startedAt? } | null. Two renderers given the same startedAt make the same random choices.
    draw(source, width, height, active, signals) {
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      ctx.drawImage(source, 0, 0, width, height);
      if (!active) { run.id = null; return; }

      // Setting the size also clears the layer.
      person.width = scene.width = width;
      person.height = scene.height = height;
      const p = person.getContext('2d');
      p.filter = 'blur(2px)';
      p.drawImage(maskCanvas, 0, 0, width, height);
      p.filter = 'none';
      p.globalCompositeOperation = 'source-in';
      p.drawImage(source, 0, 0, width, height);
      p.globalCompositeOperation = 'source-over';

      const t = active.elapsed, duration = active.pack.durationMs;
      const media = mediaFor(active.pack)?.element ?? null;
      if (run.id !== active.pack.id || run.startedAt !== active.startedAt || t < run.elapsed) {
        run = { id: active.pack.id, startedAt: active.startedAt, elapsed: t, state: {}, chance: rand(active.startedAt ?? Math.random() * 1e6) };
        if (media?.play) { media.currentTime = 0; media.play().catch(() => {}); }
      }
      run.elapsed = t;
      EFFECTS[active.pack.effect](scene.getContext('2d'), { w: width, h: height, t, duration, source, person, signals, state: run.state, chance: run.chance, pack: active.pack, media });
      ctx.globalAlpha = Math.min(smooth(0, 300, t), 1 - smooth(duration - 400, duration, t));
      ctx.drawImage(scene, 0, 0);
      ctx.globalAlpha = 1;
    },

    // Debug view: dots on every tracked hand and body point.
    drawLandmarks(signals) {
      const { width, height } = canvas;
      const dot = (l, colour, size) => { ctx.fillStyle = colour; ctx.beginPath(); ctx.arc(l.x * width, l.y * height, size, 0, TAU); ctx.fill(); };
      for (const hand of signals.hands) for (const l of hand) dot(l, '#39ff88', height * 0.006);
      for (const l of signals.pose ?? []) if (l.visibility > 0.5) dot(l, '#ffc400', height * 0.008);
    },
  };
}
