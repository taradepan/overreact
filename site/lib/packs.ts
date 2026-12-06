// The gestures, read from packs/: one JSON file per meme, listed in order in packs/index.json.

import { readProjectJson } from "./project.ts";

export type Gesture = {
  id: string;
  name: string;
  /** How to do the gesture. */
  hint: string;
  /** Whether the effect is switched on after install. */
  defaultOn: boolean;
  experimental: boolean;
  durationMs: number;
};

type Pack = { id: string; name: string; hint: string; defaultOn?: boolean; durationMs: number };

const EXPERIMENTAL = /^Experimental\.\s*/;

export function countGestures(gestures: Pick<Gesture, "defaultOn" | "experimental">[]) {
  return {
    total: gestures.length,
    on: gestures.filter((g) => g.defaultOn).length,
    off: gestures.filter((g) => !g.defaultOn).length,
    experimental: gestures.filter((g) => g.experimental).length,
  };
}

export function readGestures(): Gesture[] {
  return readProjectJson<string[]>("packs", "index.json").map((id) => {
    const pack = readProjectJson<Pack>("packs", `${id}.json`);
    return {
      id: pack.id,
      name: pack.name,
      hint: pack.hint.replace(EXPERIMENTAL, ""),
      defaultOn: pack.defaultOn !== false,
      experimental: EXPERIMENTAL.test(pack.hint),
      durationMs: pack.durationMs,
    };
  });
}
