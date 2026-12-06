// Which memes are switched on. The popup writes this state and the engine reads it, so both use this code.
// State: { off: [id], on: [id], only: boolean }
//   only false: a meme follows its own default unless its id is in off or on.
//   only true:  set by "All Off". Nothing is on but the ids in on, so a meme that arrives in a later
//               update cannot switch itself on for someone who chose to keep a few.

export const DEFAULTS = { off: [], on: [], only: false };
export const NONE = { off: [], on: [], only: true };

export const isOn = (pack, { off = [], on = [], only = false } = {}) =>
  only ? on.includes(pack.id) : !off.includes(pack.id) && (pack.defaultOn !== false || on.includes(pack.id));

// The state after one switch is flipped by hand.
export function toggled({ off = [], on = [], only = false }, id, checked) {
  const next = { off: off.filter((other) => other !== id), on: on.filter((other) => other !== id), only };
  (checked ? next.on : next.off).push(id);
  return next;
}

// Memes that are on come first, then each group by name ("6-7" before "Dab").
export const arranged = (packs, state) =>
  [...packs].sort((a, b) => isOn(b, state) - isOn(a, state) || a.name.localeCompare(b.name, 'en', { numeric: true }));

export function matches(pack, query) {
  const term = query.trim().toLowerCase();
  return pack.name.toLowerCase().includes(term) || pack.hint.toLowerCase().includes(term);
}
