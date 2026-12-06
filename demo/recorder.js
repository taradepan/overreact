// Records what the tracker saw for a few seconds, so a gesture that will not fire (or fires by mistake)
// can be replayed and tuned offline with scripts/replay.mjs. A recording holds tracked points and
// expression scores as numbers: never a picture. Used by the demo page only.
//
// Recording: { memecam: 1, aspect, frames: [{ t, hands: [[[x, y, z] x21], ...], pose: [[x, y, z, visibility] x33] | null,
//              blend: { <score name>: 0..1 } | null }] }   t is ms since the recording started.

// Four decimals of a frame-relative position is well under a pixel, and keeps the file small.
const round = (n) => Math.round(n * 1e4) / 1e4;

export function createRecorder({ lengthMs = 6000 } = {}) {
  let startedAt = null, frames = [], aspect = null;
  return {
    start(now) {
      startedAt = now;
      frames = [];
    },
    // Takes one frame. -> null when not recording, { left } (ms) while recording, { done: recording }
    // with the frame that reaches lengthMs.
    add(now, signals) {
      if (startedAt === null) return null;
      const t = now - startedAt;
      aspect = signals.aspect;
      frames.push({
        t: round(t),
        hands: signals.hands.map((hand) => hand.map((l) => [l.x, l.y, l.z].map(round))),
        pose: signals.pose && signals.pose.map((l) => [l.x, l.y, l.z, l.visibility ?? 1].map(round)),
        blend: signals.face && Object.fromEntries(Object.entries(signals.face.blend).map(([name, score]) => [name, round(score)])),
      });
      if (t < lengthMs) return { left: lengthMs - t };
      startedAt = null;
      return { done: { memecam: 1, aspect, frames } };
    },
  };
}

// A recording as [[now, signals], ...], ready to feed to a director frame by frame.
export function framesOf(recording) {
  return recording.frames.map((frame) => [frame.t, {
    aspect: recording.aspect,
    hands: frame.hands.map((hand) => hand.map(([x, y, z]) => ({ x, y, z }))),
    pose: frame.pose && frame.pose.map(([x, y, z, visibility]) => ({ x, y, z, visibility })),
    face: frame.blend && { blend: frame.blend },
  }]);
}
