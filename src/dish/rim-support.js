// Breakaway rim support: print only, never part of the assembled dish.
// In the side print every outer petal's rim is a tall edge that rises from the bed and leans in toward the hub, and its
// front (the front lip, or the reflecting face without one) is the part's front-most edge, at one depth all the way up.
// The support is a solid wall supportWall thick standing on the bed just in front of that edge, its face vertical and
// parallel to it, supportGap away. Its outer edge follows the rim; its inner edge runs from the rim's top almost straight
// down to the bed, leaning supportLean out (12° by default), so the wall is wide at the bed and every layer is one solid
// island (no travel across a window, no strings). Optional ribs stand square to the wall on its outer face (supportRibs).
// The other shape (supportStyle 1) keeps only a rib along the rim's front edge, square to it; it takes less plastic but
// steadies the rim far less (calculated, not measured), so it is there to choose and not recommended.
// Tines, tineHeight tall (0.5 mm, two layers or more, by default), bridge the gap: each narrows from the wall to tineWidth
// where it meets the rim's front, so it snaps there and leaves only a small nub on the rim's outer edge. They run from
// 1 mm above the bed to the top, evenly along the rim, never more than tinePitch apart except at the gap in the front lip,
// where a feed's leg stands: there the rim's front is further back and stays free.
// Everything prints without support: the outer edge steps in as it rises, the inner edge leans at most 30°, and a tine is a
// bridge of about 1 mm.
// Coordinates: built in the side print's own frame (X' along the bed, Y' the dish axis toward the back, Z' up, the
// petal's lower seam on the bed) and returned in the petal's frame, so it follows the petal through sidePrint.
import { solid, prism, hullPoints } from '../core/solid.js';
import { zAt, mergeMeshes } from '../core/mesh.js';
import { gapHalf } from '../feed/leg-size.js';
// bow: the narrowest the wall gets at the bed, inside the rim; top: its width
// inside the rim at the top; tineH: a tine's height; root: how far a tine starts inside the wall; bite: how far it
// reaches into the rim; edge: how far it stays inside the rim's outer edge; seam: how far tines stay from the seam faces;
// notch: how far they stay from the gap in the front lip at the rim's middle, where the rim's front stands back.
export const SUPPORT = { bow: 5, top: 4, root: 0.3, bite: 0.5, edge: 0.25, seam: 0.8, notch: 0.5 };
// The support for one outer petal, from its mesh (in the petal's frame). Returns {solid, tines, height} with the solid in
// the petal's frame, or null when the rim is too short. tines:false leaves the tines out (for fit checks).
export function rimSupport(p, n, mesh, { tines: withTines = true } = {}) {
  const h = Math.PI / n,
    c = Math.cos(h),
    s = Math.sin(h),
    R = p.diameter / 2,
    S = SUPPORT,
    T = p.supportWall,
    toLocal = ([X, Y, Z]) => [c * X + s * Z, -s * X + c * Z, -Y];
  // bed level and the rim's front edge, the petal's front-most point
  let Zb = Infinity,
    Yf = Infinity;
  for (const i of new Set(mesh.f.flat())) {
    const [x, y, z] = mesh.v[i],
      Z = s * x + c * y;
    if (Z < Zb) Zb = Z;
    if (-z < Yf) Yf = -z;
  }
  const top = 2 * h,
    Zt = R * Math.sin(top) - 0.2,
    H = Zt - Zb;
  if (H < 20) return null;
  const XR = (Z) => Math.sqrt(R * R - Z * Z),
    face = Yf - p.supportGap;
  let support;
  if (p.supportStyle === 1) {
    // Lip rib: a fin square to the rim's front edge, following the rim from the bed to the top. It is supportWall thick inside
    // the rim, its inner side kept from leaning more than 45° (taken from the top down, so it widens near the top of a
    // 6-petal rim), and it stands out in front of the edge 6–12 mm at the bed (6% of its height), 4 mm at the top.
    const rho = R - T,
      inner = [];
    let prev = Infinity,
      Z = Zt;
    for (; Z > Zb + 1e-9; Z -= 1) {
      const x = Math.min(Z < rho ? Math.sqrt(rho * rho - Z * Z) : -Infinity, prev + 1);
      inner.push([x, Z]);
      prev = x;
    }
    inner.push([Math.min(Math.sqrt(rho * rho - Zb * Zb), prev + (Z + 1 - Zb)), Zb]);
    const outline = [],
      steps = Math.max(8, Math.ceil(H / 2));
    for (let i = 0; i <= steps; i++) {
      const z = Zb + (H * i) / steps;
      outline.push([XR(z), z]);
    }
    outline.push(...inner);
    const Db = Math.max(6, Math.min(12, 0.06 * H)),
      Dt = 4,
      k = (Db - Dt) / H,
      l = Math.hypot(1, k);
    support = prism(outline, 0, Db)
      .transform(([x, y, z]) => [x, face - z, y])
      .trim([0, 1 / l, -k / l], (face - Db - k * Zb) / l)
      .transform(toLocal);
  } else {
    // inner edge: from S.top inside the rim at the top, straight down to the bed leaning supportLean out (at least S.bow wide there)
    const Lt = XR(Zt) - S.top,
      Lb = Math.min(Lt + H * Math.tan((p.supportLean * Math.PI) / 180), XR(Zb) - S.bow);
    const outline = [
        [Lb, Zb],
        [XR(Zb), Zb],
      ],
      steps = Math.max(8, Math.ceil(H / 2));
    for (let i = 1; i < steps; i++) {
      const Z = Zb + (H * i) / steps;
      outline.push([XR(Z), Z]);
    }
    outline.push([XR(Zt), Zt], [Lt, Zt]);
    const wall = prism(outline, 0, T);
    // prism z (0..T) is the depth in front of the face
    support = wall.transform(([x, y, z]) => toLocal([x, face - z, y]));
    // ribs square to the wall on its outer face, so it also resists pushes across its face: the first along the inner edge
    // (an L in plan), the others spread across the foot, all leaning like that edge. Each is a triangle, deepest at the
    // bed (12% of its height, 6–16 mm) and running back into the wall at its top, so its outer edge steps in as it rises.
    if (p.supportRibs) {
      const tl = Math.tan((p.supportLean * Math.PI) / 180),
        back = face - T,
        ribs = [];
      for (let k = 0; k < p.supportRibs; k++) {
        const x0 = Lb + ((XR(Zb) - Lb) * k) / p.supportRibs,
          x = (Z) => x0 - (Z - Zb) * tl;
        let top = Zt;
        if (k) {
          top = Zb;
          while (top < Zt && x(top) + T < XR(top) - 2) top += 1;
          top = Zb + 0.85 * (top - Zb);
        }
        const h = top - Zb;
        if (h < 10) continue;
        const D = Math.max(6, Math.min(16, 0.12 * h)),
          q = (X, Y, Z) => toLocal([X, Y, Z]);
        ribs.push(
          hullPoints([
            q(x0, back + 0.5, Zb),
            q(x0 + T, back + 0.5, Zb),
            q(x0, back - D, Zb),
            q(x0 + T, back - D, Zb),
            q(x(top), back + 0.5, top),
            q(x(top) + T, back + 0.5, top),
          ]),
        );
      }
      if (ribs.length) support = support.union(ribs.reduce((a, b) => a.union(b)));
    }
  }
  let count = 0;
  if (withTines) {
    // the rim's front at radius r (it falls back from the edge as r gets smaller)
    const zR = zAt(R, p),
      front = (r) => Yf + zR - zAt(r, p),
      tw = p.tineWidth,
      W0 = Math.max(1.2, tw + 0.6),
      T2 = p.tineHeight / 2,
      t2 = Math.sin(top),
      c2 = Math.cos(top),
      // half the stretch of rim, up from its middle and down, that has no tines: a tine there would end short of the plastic
      notch = gapHalf(p) ? gapHalf(p) + S.notch : 0,
      clear = (Z) => R * Math.abs(Math.asin(Math.min(1, Z / R)) - h) >= notch;
    // a tine at height Zk: its narrow end sits S.edge inside the rim's outer edge, clear of both seam faces
    const at = (Zk) => {
      const Z0 = Zk - T2,
        Z1 = Zk + T2,
        xr = XR(Z1) - S.edge,
        x0 = xr - tw;
      return {
        Z0,
        Z1,
        xr,
        x0,
        ok: Z0 >= Zb + S.seam && Z1 <= Zt - 0.3 && -t2 * x0 + c2 * Z1 <= -S.seam && clear(Z0) && clear(Z1),
      };
    };
    const tine = ({ Z0, Z1, xr, x0 }) => {
      const near = front(Math.hypot(xr, Z1)) - 0.02,
        far = front(Math.hypot(x0, Z0)) + S.bite,
        rect = (y, a, b) => [
          [a, y, Z0],
          [b, y, Z0],
          [a, y, Z1],
          [b, y, Z1],
        ],
        wide = Math.min(xr - tw / 2 + W0 / 2, XR(Z1));
      const taper = hullPoints([...rect(face - S.root, wide - W0, wide), ...rect(near, x0, xr)].map(toLocal)),
        stub = hullPoints([...rect(near - 0.05, x0, xr), ...rect(far, x0, xr)].map(toLocal));
      return taper.union(stub).mesh();
    };
    // evenly spaced along the rim (not by height: near the top of a leaning rim each millimeter of height is up to two of
    // rim) from just above the bed to as high as a tine stays on the rim, never further apart than tinePitch
    const Zf = Zb + 1;
    let Zl = Zt - 0.5 - T2;
    while (Zl > Zf && !at(Zl).ok) Zl -= 0.05;
    if (Zl > Zf) {
      const a0 = Math.asin(Zf / R),
        a1 = Math.asin(Zl / R),
        k = Math.ceil((R * (a1 - a0)) / p.tinePitch - 1e-9) + 1,
        parts = [];
      for (let i = 0; i < k; i++) {
        const t = at(R * Math.sin(a0 + ((a1 - a0) * i) / (k - 1)));
        if (t.ok) parts.push(tine(t));
      }
      count = parts.length;
      if (count) support = support.union(solid(mergeMeshes(parts)));
    }
  }
  return { solid: support, tines: count, height: H };
}
