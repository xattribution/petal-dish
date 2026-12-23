// What one build keeps for the next: the segmentation, the petal and hub meshes, and how each of those meshes sits on the
// bed.
import { DISH_IGNORES, memoKey } from '../core/memo-keys.js';
// The dish's solids do not depend on the aiming mount, its pose or the plate options, so a change to only those reuses
// the last build's segmentation, petal meshes and hub mesh (one dish is kept).
const planMemo = { key: null, map: new Map() },
  dishMemo = { key: null, map: new Map() };
// print orientation of a reused petal or hub mesh (the same output object also keeps the packer's cached footprints)
export const bedChoices = new WeakMap();
export function dishPart(p, name, fn) {
  // plateGap and the feed only help to choose the segmentation, so the meshes, which are named by their layout, survive a
  // change of them
  const key = memoKey(name === 'plan' ? p : { ...p, plateGap: 0, feedMode: 0 }, DISH_IGNORES),
    memo = name === 'plan' ? planMemo : dishMemo;
  if (memo.key !== key) Object.assign(memo, { key, map: new Map() });
  if (!memo.map.has(name)) memo.map.set(name, fn());
  return memo.map.get(name);
}
