// What one build keeps for the next: the segmentation, the petal and hub meshes, and how each of those meshes sits on the
// bed.
import { DISH_IGNORES, memoKey } from '../core/memo-keys.js';
// The dish's solids do not depend on the aiming mount, its pose or the plate options, so a change to only those reuses
// the last build's segmentation, petal meshes and hub mesh (one dish is kept).
let dishMemo = { key: null, map: new Map() };
// print orientation of a reused petal or hub mesh (the same output object also keeps the packer's cached footprints)
export const bedChoices = new WeakMap();
export function dishPart(p, name, fn) {
  const key = memoKey(p, DISH_IGNORES);
  if (dishMemo.key !== key) dishMemo = { key, map: new Map() };
  if (!dishMemo.map.has(name)) dishMemo.map.set(name, fn());
  return dishMemo.map.get(name);
}
