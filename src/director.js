// Decides which effect is on screen. A gesture held for the pack's holdMs starts its effect, which
// runs for durationMs; it fires again only after a release and a cooldown.
// Tracking drops the odd frame, so a gesture counts as gone only after graceMs without a match.
// Where one gesture contains another (a finger at the temple is also a raised finger), the narrower
// pack lists the wider one in "overrides". Some triggers are movements, so the matcher also gets
// the last few seconds of frames.

import { matchTrigger } from './triggers.js';

const HISTORY_MS = 3000;

export function createDirector(packs, { match = matchTrigger, cooldownMs = 1500, graceMs = 200 } = {}) {
  const recent = [];              // { now, signals } for the last HISTORY_MS, oldest first
  const heldSince = new Map();    // pack id -> time the gesture was first seen in this hold
  const needsRelease = new Set(); // pack ids that fired and are still being held
  const lastSeen = new Map();     // pack id -> time of the latest matching frame
  let active = null;              // { pack, startedAt }
  let cooldownUntil = 0;

  function end(now) {
    active = null;
    cooldownUntil = now + cooldownMs;
    heldSince.clear();
  }

  function start(pack, now) {
    active = { pack, startedAt: now };
    needsRelease.add(pack.id);
  }

  return {
    recent,   // read-only, for the debug view
    update(signals, now) {
      if (active && now - active.startedAt >= active.pack.durationMs) end(now);

      // A pack can name others it overrides: while its own gesture matches, theirs do not count.
      recent.push({ now, signals });
      while (now - recent[0].now > HISTORY_MS) recent.shift();
      const matching = packs.filter((pack) => match(signals, pack.trigger, recent));
      const overridden = new Set(matching.flatMap((pack) => pack.overrides ?? []));

      const progress = {};
      for (const pack of packs) {
        const matched = matching.includes(pack) && !overridden.has(pack.id);
        if (matched) {
          lastSeen.set(pack.id, now);
          if (!heldSince.has(pack.id) && !needsRelease.has(pack.id)) heldSince.set(pack.id, now);
        } else if (now - (lastSeen.get(pack.id) ?? -Infinity) > graceMs) {
          heldSince.delete(pack.id);
          needsRelease.delete(pack.id);
        }
        const held = heldSince.has(pack.id) ? now - heldSince.get(pack.id) : 0, holdMs = pack.trigger.holdMs;
        progress[pack.id] = holdMs ? Math.min(1, held / holdMs) : Number(heldSince.has(pack.id));
        if (!active && now >= cooldownUntil && heldSince.has(pack.id) && held >= holdMs) start(pack, now);
      }
      return { active: active && { pack: active.pack, elapsed: now - active.startedAt, startedAt: active.startedAt }, progress };
    },
    // The running effect, for a frame that must not count as a look at the gesture (see extension/hook.js).
    current(now) {
      if (active && now - active.startedAt >= active.pack.durationMs) end(now);
      return active && { pack: active.pack, elapsed: now - active.startedAt, startedAt: active.startedAt };
    },
    // target: a pack id from this director's list, or a pack itself (a preview of one that is switched off).
    force(target, now) {
      const pack = typeof target === 'string' ? packs.find((p) => p.id === target) : target;
      if (pack) active = { pack, startedAt: now };
    },
    stop(now) {
      if (active) end(now);
    },
  };
}
