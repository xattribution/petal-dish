export const rad = (d) => (d * Math.PI) / 180;
export const rz = (q, a) => [Math.cos(a) * q[0] - Math.sin(a) * q[1], Math.sin(a) * q[0] + Math.cos(a) * q[1], q[2]];
export const rx = (q, a) => [q[0], Math.cos(a) * q[1] - Math.sin(a) * q[2], Math.sin(a) * q[1] + Math.cos(a) * q[2]];
export const affine = (fn) => {
  const o = fn([0, 0, 0]),
    b = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ].map((q) => fn(q).map((x, k) => x - o[k]));
  return [0, 1, 2].map((k) => [b[0][k], b[1][k], b[2][k], o[k]]);
};
export const apply = (mat, q) => (mat ? mat.map((r) => r[0] * q[0] + r[1] * q[1] + r[2] * q[2] + r[3]) : q);
export const localPoint = (i, q) => rz(apply(i.matrix, q), i.a || 0);
// Exploded mount, mm: how far each part moves sideways (x, away from the clamp faces), back (y) and up (z) in the
// azimuth-turned frame, and forward along the boresight. The order along every joint stays as assembled: base, yoke,
// upright (up); upright, cheek (sideways); cheek, cradle, then the dish (forward).
const MOUNT_EXPLODE = {
  base: { z: -60 },
  yoke: { z: -30 },
  'azimuth-knob': { z: 12 },
  upright: { x: 40 },
  housing: { x: 40, y: -45 },
  worm: { x: 40, y: -45, z: 65 },
  cheek: {},
  cradle: { forward: 30 },
};
const DISH_FORWARD = 60;
// The same for the feed's parts, in the dish's frame, by how far each comes off along the axis: the legs also move out from
// the rim, the way they are fitted.
const FEED_EXPLODE = [
  [/^feed-cap/, 1.6],
  [/^feed-crown/, 1.25],
  [/^feed-(index-plate|bowl)|^secondary/, 1],
  [/^feed-disc/, 0.8],
  [/^feed-(pointer|index-ring|cartridge)/, 0.75],
  [/^feed-mast/, 0.35],
];
const feedExplode = (id, a, s) =>
  /^feed-leg/.test(id)
    ? [Math.cos(a) * s, Math.sin(a) * s, 0.9 * s]
    : [0, 0, s * (FEED_EXPLODE.find(([name]) => name.test(id))?.[1] ?? 1)];
export function dishPoint(m, q) {
  if (!m.p.mountMode) return q;
  const offset = 75 + 16 - 45 ** 2 / (4 * m.focal);
  let v = rx(q, -Math.PI / 2);
  v[1] += offset;
  v = rx(v, rad(m.p.elevation));
  v[2] += 94;
  return rz(v, rad(-m.p.azimuth));
}
// How a mount part moves when the aim changes from the model's own to `to` ({elevation, azimuth}): the cradle and cheek
// tilt with the dish, the worm turns in place, the rest only follows the azimuth, and the base stays.
export function aimMotion(m, part, to) {
  const { elevation, azimuth } = m.p,
    name = part.id.replace(/^mount-|-left$/g, '');
  if (name === 'base') return (q) => q;
  const tilt = rad(to.elevation - elevation),
    w = m.mount.drive?.worm,
    still = (q) => rz(q, rad(azimuth)),
    turned = (q) => rz(q, rad(-to.azimuth));
  if (name === 'cheek' || name === 'cradle')
    return (q) => {
      const v = still(q),
        r = rx([v[0], v[1], v[2] - 94], tilt);
      return turned([r[0], r[1], r[2] + 94]);
    };
  if (name === 'worm' && w) {
    const spin = (-(to.elevation - elevation) * 2 * Math.PI) / m.mount.drive.degreesPerTurn;
    return (q) => {
      const v = still(q),
        r = rz([v[0] - w[0], v[1] - w[1], v[2]], spin);
      return turned([r[0] + w[0], r[1] + w[1], r[2]]);
    };
  }
  return (q) => turned(still(q));
}
// Exploded views move every instance rigidly: this is its world-space offset at full separation.
// Petals move out along their petal's azimuth (including the petal at azimuth 0).
export function explodeOffset(m, i) {
  const p = i.part;
  if (p.kind === 'mount') {
    const name = p.id.replace(/^mount-|-left$/g, ''),
      { x = 0, y = 0, z = 0, forward = 0 } = MOUNT_EXPLODE[name] || {},
      side = p.id.endsWith('-left') || m.p.mountSides === 1 ? -1 : 1,
      // with one arm its base and yoke stay under the upright
      carried = m.p.mountSides !== 2 && ['base', 'yoke', 'azimuth-knob'].includes(name) ? MOUNT_EXPLODE.upright.x : 0,
      f = rx([0, forward, 0], rad(m.p.elevation));
    return rz([side * (x + carried), y + f[1], z + f[2]], rad(-m.p.azimuth));
  }
  const a = i.a ?? 0,
    s = m.p.diameter * 0.16,
    delta =
      p.kind === 'hub'
        ? // the cap of a clamped hub comes off in front, everything else of it behind
          [0, 0, p.id === 'hub-cap' ? 0.45 * s : -s]
        : p.kind === 'feed'
          ? feedExplode(p.id, a, s)
          : [Math.cos(a) * s, Math.sin(a) * s, s * 0.3 * (Math.max(0, i.row ?? p.row) + 1)],
    o = dishPoint(m, [0, 0, 0]);
  // on a mount the whole dish moves forward, so that the hub stays in front of the cradle
  if (m.p.mountMode) delta[2] += DISH_FORWARD + s;
  return dishPoint(m, delta).map((x, k) => x - o[k]);
}
export function scenePoint(m, i, q, explode = 0) {
  const v = localPoint(i, q),
    w = i.part.kind === 'mount' ? v : dishPoint(m, v);
  if (!explode) return w;
  const o = explodeOffset(m, i);
  return w.map((x, k) => x + o[k] * explode);
}
export function sceneBounds(m, explode = 0) {
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (const i of m.instances) {
    const o = explode ? explodeOffset(m, i) : [0, 0, 0];
    for (const q of i.part.mesh.v) {
      const v = scenePoint(m, i, q);
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], v[k] + o[k] * explode);
        max[k] = Math.max(max[k], v[k] + o[k] * explode);
      }
    }
  }
  return { min, max, size: max.map((x, k) => x - min[k]) };
}
