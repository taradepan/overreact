// Loads the meme packs listed in packs/index.json. A pack is data: a trigger, an effect name and timing.

export async function loadPacks(effects) {
  const json = async (name) => {
    const response = await fetch(new URL(`../packs/${name}.json`, import.meta.url));
    if (!response.ok) throw new Error(`could not load packs/${name}.json (${response.status})`);
    return response.json();
  };
  const packs = await Promise.all((await json('index')).map(json));
  return packs.filter((pack) => effects[pack.effect]);
}
