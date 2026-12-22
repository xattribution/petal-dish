// Memo keys, from the settings table (PARAMS in params.js): a memo is keyed on every setting that can reach what it holds.
// A setting is left out where the table says it cannot reach that mesh, or that it does not apply to this design (rib
// sizes without ribs, feed sizes without a feed). Anything in p that is not in the table stays in the key, so a new
// setting is safe by default. tests/memo.test.mjs compares warm and cold builds.
import { PARAMS, reaches } from './params.js';

// Settings that never reach a mesh, whatever the design. printSelection only says which parts go on the plates.
const ignores = (mesh) =>
  Object.assign(new Set(['printSelection', ...Object.keys(PARAMS).filter((k) => !PARAMS[k].affects.includes(mesh))]), {
    mesh,
  });
// Mount meshes (mount.js).
export const MOUNT_MESH_IGNORES = ignores('mount');
// Rod datum, feed parts and the feed's figures (feed.js).
export const FEED_IGNORES = ignores('feed');
// Segmentation, petals and hub (dish/). plateGap is in this key only while the segmentation is chosen by packing its
// candidates at that gap (segmentGoal 1); see `only` in the table.
export const DISH_IGNORES = ignores('dish');

// A memo key: every setting of p that can reach the memo's mesh in this design, in name order.
export const memoKey = (p, ignored) =>
  JSON.stringify(
    Object.keys(p)
      .filter((k) => !ignored.has(k) && !(k in PARAMS && !reaches(k, ignored.mesh, p)))
      .sort()
      .map((k) => [k, p[k]]),
  );
