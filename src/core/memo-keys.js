// Which settings each memoised result ignores. Every set lists settings that do NOT affect a result, so a setting missing
// from a set only costs a needless rebuild, while one wrongly added would serve a stale mesh: a new setting is safe by
// default, and one is added here only once nothing behind that memo reads it.

// Where parts are aimed, placed and packed: read after every mesh exists, never by a mesh.
const PLACEMENT = [
  'azimuth',
  'elevation',
  'polarization',
  'feedSkew',
  'printSelection',
  'packPlates',
  'plateGap',
  'filament',
];
// The aiming mount's own options. The hub's mount bolts (mountBolt, mountSeat, mountThrough) are not among them: the hub
// and the collector's mast foot are drilled for those.
const MOUNT = [
  'mountMode',
  'mountDrive',
  'azimuthKnob',
  'mountBase',
  'mountArcLock',
  'mountSides',
  'clampBolt',
  'jointBolt',
  'standBolt',
  'legBolt',
  'headSeat',
  'nutSeat',
  'standSeat',
  'legDiameter',
  'legSplay',
];
// Mount meshes (mount.js): independent of the pose and the plates only.
export const MOUNT_MESH_IGNORES = new Set(PLACEMENT);
// Rod datum and feed parts (feed.js): independent of the pose, the plates and the mount.
export const FEED_IGNORES = new Set([...PLACEMENT, ...MOUNT]);
// Segmentation, petals and hub (dish/): as the feed, except plateGap. With segmentGoal 1 the segmentation is chosen by
// packing its candidates at that gap, so it belongs in the key.
export const DISH_IGNORES = new Set([...PLACEMENT, ...MOUNT].filter((k) => k !== 'plateGap'));

// A memo key: every setting of p except the ignored ones, in name order.
export const memoKey = (p, ignored) =>
  JSON.stringify(
    Object.keys(p)
      .filter((k) => !ignored.has(k))
      .sort()
      .map((k) => [k, p[k]]),
  );
