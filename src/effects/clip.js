// Clip: the simplest kind of meme. The pack names a picture or video in packs/media/ and it plays
// behind the subject (or over the whole frame with "over": true). No drawing code needed.

import { cover } from './toolkit.js';

export default function clip(c, f) {
  const { w, h } = f;
  if (f.media) cover(c, f.media, w, h);
  else { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); }
  if (!f.pack.media?.over) c.drawImage(f.person, 0, 0, w, h);
}
