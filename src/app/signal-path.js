// How a signal travels from the sky over the dish to the feed, as polylines in the dish's frame (boresight +z, vertex at
// the origin). Straight lines from geometry; no diffraction, no blockage. Pure, for the preview.
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// The point along a ray from a (toward d) where g changes sign, in the plane of the axis: [r, z].
function meet(a, d, g, far) {
  let lo = 0,
    hi = far,
    s = Math.sign(g(a));
  const at = (t) => [a[0] + d[0] * t, a[1] + d[1] * t];
  if (Math.sign(g(at(hi))) === s) return null;
  for (let i = 0; i < 50; i++) {
    const t = (lo + hi) / 2;
    if (Math.sign(g(at(t))) === s) lo = t;
    else hi = t;
  }
  return at(hi);
}
// One ray in the axis plane: down from the sky at radius r, off the dish, off the second reflector if there is one, to
// the feed. mirror: null, {flat: z, feed: z} or {vertex: z, feed: z} for a curved one with its foci at the prime focus
// and the feed.
export function rayAt(r, focal, mirror, top) {
  const hit = [r, (r * r) / (4 * focal)],
    F = [0, focal],
    path = [[r, top], hit];
  if (!mirror) return [...path, F];
  const l = dist(hit, F),
    d = [(F[0] - hit[0]) / l, (F[1] - hit[1]) / l],
    feed = [0, mirror.feed];
  let at;
  if (mirror.flat !== undefined) at = meet(hit, d, (q) => q[1] - mirror.flat, l);
  else {
    const v = [0, mirror.vertex],
      // in front of the focus the two distances differ by a constant (hyperbola), behind it they add up to one (ellipse)
      sign = mirror.vertex < focal ? -1 : 1,
      c = dist(v, feed) + sign * dist(v, F);
    at = meet(sign < 0 ? hit : F, d, (q) => dist(q, feed) + sign * dist(q, F) - c, l * 1.5);
  }
  return at ? [...path, at, feed] : [...path, F];
}
export function secondReflector(feed) {
  if (feed?.disc) return { flat: feed.disc.faceZ, feed: feed.disc.feedZ };
  if (feed?.bowl) return { vertex: feed.bowl.vertex, feed: feed.bowl.insertFocus };
  if (feed?.secondary) return { vertex: feed.secondary.vertex, feed: feed.secondary.backFocus };
  return null;
}
export function signalPath(m, around = 8, radii = [0.5, 0.94]) {
  const R = m.p.diameter / 2,
    mirror = secondReflector(m.feed),
    top = Math.max(m.focal * 1.35, (R * R) / (4 * m.focal) + R * 0.5);
  return radii.flatMap((k) => {
    const ray = rayAt(k * R, m.focal, mirror, top);
    return Array.from({ length: around }, (_, i) => {
      const a = ((i + 0.5) * 2 * Math.PI) / around;
      return ray.map(([r, z]) => [r * Math.cos(a), r * Math.sin(a), z]);
    });
  });
}
