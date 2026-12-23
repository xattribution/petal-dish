// The printed legs that carry the feed or the second reflector, and the gap in the front lip where each one sits.
//
// A leg is a flat print, thick across its plane. Its foot hooks over the rim band from outside, in the middle of a petal:
// the jaw stands on the reflecting face in the gap of the lip, the back runs down outside the rim, and the tail reaches
// under the foot of the band. The blade is a ladder of two chords and a few posts. It must stay one: a solid blade delays
// the wave by nearly half a wavelength at 12 GHz and shades about four times as much.
// The leg is drawn bent: free, its tip stands above its seat in the crown (PRESET), so pressing it down pulls the tail
// against the band. Coordinates in the leg's plane: r from the dish axis, z along it.
import { prism, loft, hullPoints, subtractAll, unionAll } from '../core/solid.js';
import { SettingError } from '../core/setting-error.js';
import { RIM, rimSection } from '../dish/stiffeners.js';
import { legSize, FOOT, CROWN, OPEN, PRESET, legsFitRim } from './leg-size.js';

const add = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1]],
  wind = (pts) => {
    let area = 0;
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length];
      area += a[0] * b[1] - a[1] * b[0];
    });
    return area < 0 ? [...pts].reverse() : pts;
  };
// An outline whose corners [x, y, radius] are rounded, as far as their two edges allow.
function rounded(points) {
  return points.flatMap(([x, y, radius], i) => {
    if (!radius) return [[x, y]];
    const P = [x, y],
      unit = (q) => {
        const v = [q[0] - x, q[1] - y],
          l = Math.hypot(...v);
        return [v[0] / l, v[1] / l, l];
      },
      a = unit(points[(i + points.length - 1) % points.length]),
      b = unit(points[(i + 1) % points.length]),
      half = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1]))) / 2;
    if (half > 1.5) return [P];
    const d = Math.min(radius / Math.tan(half), 0.45 * a[2], 0.45 * b[2]),
      r = d * Math.tan(half),
      mid = [a[0] + b[0], a[1] + b[1]],
      ml = Math.hypot(...mid),
      O = add(P, mid, r / Math.sin(half) / ml),
      from = Math.atan2(y + d * a[1] - O[1], x + d * a[0] - O[0]);
    let turn = Math.atan2(y + d * b[1] - O[1], x + d * b[0] - O[0]) - from;
    if (turn > Math.PI) turn -= 2 * Math.PI;
    if (turn < -Math.PI) turn += 2 * Math.PI;
    const n = Math.max(1, Math.ceil(Math.abs(turn) / (Math.PI / 15)));
    return Array.from({ length: n + 1 }, (_, k) => [
      O[0] + r * Math.cos(from + (turn * k) / n),
      O[1] + r * Math.sin(from + (turn * k) / n),
    ]);
  });
}
// How a leg gives, in N per mm, from a frame model with hinged feet on a rim whose own softness was calculated with finite
// elements at 500, 800 and 1200 mm (petals taken as glued together). `along` its blade, with the rim; `bend`: a push across
// the tip. E = 2000 MPa, PETG or ASA. Calculated, not measured.
export function legSprings(p, size, length, angle) {
  const { thick, chord, root, tip } = size,
    // the rim's own stiffness where a leg stands, along the radius and along the axis
    at = Math.min(2, Math.max(0, p.diameter <= 800 ? (p.diameter - 500) / 300 : 1 + (p.diameter - 800) / 400)),
    rim = [
      [88, 70, 60],
      [19.6, 15, 12],
    ].map((k) => k[Math.floor(at)] + (at % 1) * ((k[Math.floor(at) + 1] ?? 0) - k[Math.floor(at)])),
    [c, s] = [Math.cos(angle), Math.sin(angle)],
    E = 2000,
    area = 2 * chord * thick,
    deep = area * ((root + tip) / 4 - chord / 2) ** 2,
    flat = (2 * chord * thick ** 3) / 12;
  return {
    along: 1 / ((c * c) / rim[0] + (s * s) / rim[1] + length / (E * area)),
    bend: (3 * E * deep) / length ** 3,
    buckling: (Math.PI ** 2 * E * flat) / length ** 2,
  };
}
// The outline of a leg whose crown has its lower face at height `face` and the given radius. `bent`: as printed, the tip
// PRESET above its seat; otherwise as it sits on the dish.
export function legProfile(p, face, crownRadius = CROWN.radius, bent = false, pieces = 1) {
  const m = rimSection(p),
    { R, front, bend: C } = m,
    size = legSize(p.diameter),
    q = Math.SQRT1_2,
    end = [crownRadius + 1.5, face + CROWN.floor + 6.5],
    jaw = [R - FOOT.jaw, front(R - FOOT.jaw)],
    half = (f) => (size.root + (size.tip - size.root) * f) / 2,
    rootR = R + FOOT.relief,
    focus = p.diameter * p.fd,
    // Over the end of the jaw the blade's lower edge passes above the ray from the rim to the focus, so that the wave from
    // the dish never meets a leg on its way there.
    above = Math.max(FOOT.above, front(R) + ((focus - front(R)) * FOOT.jaw) / R + FOOT.ray - jaw[1]);
  // the height of the blade's root follows from that
  let z = front(R) + size.root / 2,
    u,
    w,
    length;
  for (let i = 0; i < 100; i++) {
    length = Math.hypot(end[0] - rootR, end[1] - z);
    u = [(end[0] - rootR) / length, (end[1] - z) / length];
    w = [u[1], -u[0]];
    const f = (jaw[0] - rootR) / (end[0] - rootR),
      low = [jaw[0] - half(f) * w[0], z + (end[1] - z) * f - half(f) * w[1]];
    z += 0.7 * (jaw[1] + above - low[1] - ((jaw[0] - low[0]) * u[1]) / u[0]);
  }
  const root = [rootR, z],
    k = legSprings(p, size, length, Math.atan2(u[1], -u[0])),
    raised =
      Math.min(PRESET.share * length, (PRESET.lift * (u[1] ** 2 * k.along + k.bend)) / (k.bend * -u[0])) +
      // the play of the joints comes on top, or it would use up what is meant to pull the hook tight
      (JOINT.tilt * length * (pieces - 1)) / 2,
    preset = bent ? raised : 0,
    lift = (f) => (preset * f * f * (3 - f)) / 2,
    // a point of the blade: `f` of the way to its tip, `across` its center line
    at = (f, across) => add(add(root, u, f * length), w, across + lift(f)),
    turn = (1.5 * preset) / length,
    // the tip follows the end of the bent blade
    free = ([r, h, radius]) => {
      const v = [r - end[0], h - end[1]],
        c = Math.cos(turn),
        s = -Math.sin(turn);
      return [end[0] + v[0] * c - v[1] * s + w[0] * preset, end[1] + v[0] * s + v[1] * c + w[1] * preset, radius];
    };
  // the tip: a block that drops into the crown's slot, with a notch that sits on the rib across it
  const low = face + CROWN.floor + 1,
    top = face + CROWN.height + CROWN.proud,
    apex = face + CROWN.floor + CROWN.rib,
    slope = CROWN.ribHalf / CROWN.rib,
    notch = crownRadius - CROWN.notch,
    open = (apex - low) * slope,
    inner = crownRadius - CROWN.tip,
    tip = [
      [end[0], low],
      [notch + open, low],
      [notch + 0.5, apex - 0.5 / slope + 0.3],
      [notch - 0.5, apex - 0.5 / slope + 0.3],
      [notch - open, low],
      [inner, low, 0.8],
      [inner, top, 1.5],
      [end[0], top],
    ].map(free);
  const steps = 14,
    out = R + FOOT.relief + FOOT.spine,
    pts = [[R, front(R)], jaw, [jaw[0], jaw[1] + above, 1]];
  for (let i = 0; i < steps; i++) {
    const f = (0.97 * i) / steps,
      e = at(f, -half(f));
    if (e[0] < jaw[0] - 0.5 && e[0] > end[0] + 3) pts.push(e);
  }
  pts.push(...tip);
  for (let i = steps - 1; i > 0; i--) {
    const f = (0.97 * i) / steps,
      e = at(f, half(f));
    if (e[0] < out - 6) pts.push(e);
  }
  // the hook: down outside the rim, round the bend of the band, and in under its foot
  const upper = at(0, half(0)),
    ring = m.bendRadius + FOOT.relief,
    depth = Math.min(FOOT.contact, front(R) - C[1] - FOOT.relief),
    along = m.outer[0] + m.outer[1], // the band's end face lies on r + z = along
    arc = (radius, degrees) => {
      const a = (degrees * Math.PI) / 180;
      return [C[0] + radius * Math.cos(a), C[1] - radius * Math.sin(a)];
    },
    tail = [m.inner[0] + 0.5 - FOOT.ease * q, along - m.inner[0] - 0.5 - FOOT.ease * q],
    heel = [m.outer[0] - 0.2 - FOOT.ease * q, along - m.outer[0] + 0.2 - FOOT.ease * q];
  pts.push([out, upper[1] + ((out - upper[0]) * u[1]) / u[0], 14]);
  for (let a = 0; a <= 90; a += 10) pts.push(arc(ring + FOOT.spine, a));
  pts.push(
    [tail[0] - FOOT.tail * q, tail[1] - FOOT.tail * q, 2.5],
    tail,
    heel,
    [m.outer[0] + 0.3, m.outer[1] - 1.2],
    [m.outer[0] + FOOT.relief * q - 0.7, m.outer[1] - FOOT.relief * q, 2],
  );
  for (let a = 45; a >= 0; a -= 9) pts.push(arc(ring, a));
  pts.push([R + FOOT.relief, front(R) - depth - FOOT.relief, 2], [R, front(R) - depth]);
  return {
    points: wind(rounded(pts)),
    at,
    half,
    root,
    length,
    u,
    w,
    preset: raised,
    size,
    section: m,
    // height of the blade's lower edge at a radius, and how steeply the blade rises
    lowerEdge: (r) => {
      const f = (rootR - r) / (rootR - end[0]),
        s = Math.max(0, Math.min(1, f)),
        e = add(add(root, u, s * length), w, -half(s));
      return e[1] + ((r - e[0]) * u[1]) / u[0];
    },
    angle: (Math.atan2(u[1], -u[0]) * 180) / Math.PI,
    reach: { out: out - R, behind: Math.min(...m.outer.slice(1)) - (C[1] - ring - FOOT.spine) },
  };
}
// Joint between two pieces of a leg that is too long for the printer: a block on the blade, a hook in its middle, and a
// sleeve that slides over it toward the rim until it is tight. The sleeve goes onto the outer piece from its own end of the
// joint, before the two are hooked together: there the block is no deeper than the narrow half of the sleeve. Only the
// block on the rim's side gets deeper, and the wide half of the sleeve wedges on it.
//   half     length of the block on each side     taper   how much its depth grows per mm, on the rim's side
//   sleeve   its length    wall   of the sleeve    gap   around the hook
//   fit      of the sleeve's wide half, which wedges    slide   of its narrow half, which must pass over the outer block
//   tilt     how far (radians) the outer piece leans in the sleeve before it bears
export const JOINT = {
  half: 22,
  taper: 0.06,
  sleeve: 36,
  wall: 2,
  fit: 0.2,
  slide: 0.4,
  side: 0.3,
  gap: 0.2,
  tilt: 0.012,
};
const hookOf = (thick) =>
  thick > 6 ? { neck: 4, start: 5, end: 11, head: 7.5 } : { neck: 2.6, start: 4, end: 9, head: 5 };
// The depth of the block at the joint, for every joint of a leg the same, so that one kind of sleeve fits all.
const jointDepth = (size, places) => (places.length ? size.root + (size.tip - size.root) * places[0] + 0.4 : 0);
// The same at `x` along the blade, toward the tip.
const depthAt = (depth, x) => depth + JOINT.taper * Math.max(0, -x);
const hookPoints = (thick, gap) => {
  const h = hookOf(thick);
  return rounded([
    [-gap - 1, -h.neck - gap],
    [h.start - gap, -h.neck - gap],
    [h.start - gap, -h.head - gap, 0.8],
    [h.end + gap, -h.head - gap, 1.2],
    [h.end + gap, h.head + gap, 1.2],
    [h.start - gap, h.head + gap, 0.8],
    [h.start - gap, h.neck + gap],
    [-gap - 1, h.neck + gap],
  ]);
};
// The frame of the joint at `f`: x along the blade toward the tip, y across it.
function jointFrame(profile, f) {
  const a = profile.at(f - 0.01, 0),
    b = profile.at(f + 0.01, 0),
    l = Math.hypot(b[0] - a[0], b[1] - a[1]),
    x = [(b[0] - a[0]) / l, (b[1] - a[1]) / l],
    y = [x[1], -x[0]],
    o = profile.at(f, 0);
  return ([s, t]) => [o[0] + s * x[0] + t * y[0], o[1] + s * x[1] + t * y[1]];
}
const blockPoints = (depth) =>
  [
    [-JOINT.half, -1],
    [0, -1],
    [JOINT.half, -1],
    [JOINT.half, 1],
    [0, 1],
    [-JOINT.half, 1],
  ].map(([x, side]) => [x, (side * depthAt(depth, x)) / 2]);
// The pieces of a leg as point sets, for the size of the bed they need.
function pieceOutlines(profile, places) {
  const { root, u, length, size } = profile,
    depth = jointDepth(size, places),
    f = ([r, z]) => ((r - root[0]) * u[0] + (z - root[1]) * u[1]) / length;
  if (!places.length) return [profile.points];
  return [...places, 1].map((to, i) => {
    const from = i ? places[i - 1] : -Infinity,
      last = i === places.length,
      inside = profile.points.filter((q) => (last || f(q) <= to) && f(q) >= from),
      edges = [from, to]
        .filter((x, k) => Number.isFinite(x) && !(k && last))
        .flatMap((x) => {
          const frame = jointFrame(profile, x);
          return [
            ...blockPoints(depth).filter(([s]) => (x === from ? s > 0 : s < 0)),
            [0, -depth / 2],
            [0, depth / 2],
          ].map(frame);
        }),
      hook = last ? [] : hookPoints(size.thick, 0).map(jointFrame(profile, to));
    return [...inside, ...edges, ...hook];
  });
}
// The turn on the bed (degrees) at which an outline fits W × H, and with `copies` the one at which most of them fit side by
// side, shifted along one edge of the bed the way the plate packer stacks equal parts; among those, the smallest space.
// `share`: the larger of width / W and depth / H.
export function bedTurn(points, W, H, copies = 1, gap = 6) {
  let best = { share: Infinity, turn: 0, count: 0, space: Infinity };
  for (let turn = 0; turn < 180; turn += 1) {
    const c = Math.cos((turn * Math.PI) / 180),
      s = Math.sin((turn * Math.PI) / 180),
      v = points.map(([x, y]) => [c * x - s * y, s * x + c * y]),
      lo = [0, 1].map((k) => Math.min(...v.map((q) => q[k]))),
      size = [0, 1].map((k) => Math.max(...v.map((q) => q[k])) - lo[k]),
      room = [W, H],
      share = Math.max(size[0] / W, size[1] / H);
    if (share > 1 + 1e-9) {
      if (!best.count && share < best.share) best = { ...best, share, turn };
      continue;
    }
    let here = { share, turn, count: 1, space: size[0] * size[1] };
    if (copies > 1)
      for (const k of [0, 1]) {
        // the widest line of the outline along k sets how close two copies come
        const rows = Math.ceil(size[1 - k] / 4),
          from = new Float64Array(rows + 2).fill(Infinity),
          to = new Float64Array(rows + 2).fill(-Infinity);
        v.forEach((a, i) => {
          const b = v[(i + 1) % v.length],
            steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
          for (let t = 0; t <= steps; t++) {
            const at = a[k] + ((b[k] - a[k]) * t) / steps,
              row = Math.floor((a[1 - k] + ((b[1 - k] - a[1 - k]) * t) / steps - lo[1 - k]) / 4);
            for (let r = Math.max(0, row - 1); r <= row + 1 && r <= rows; r++) {
              if (at < from[r]) from[r] = at;
              if (at > to[r]) to[r] = at;
            }
          }
        });
        let pitch = 0;
        for (let r = 0; r <= rows; r++) pitch = Math.max(pitch, to[r] - from[r]);
        pitch += gap + 1;
        const count = Math.min(copies, 1 + Math.floor((room[k] - size[k]) / pitch)),
          space = ((size[k] + (count - 1) * pitch) * size[1 - k]) / count;
        if (count > here.count || (count === here.count && space < here.space)) here = { ...here, count, space };
      }
    if (here.count > best.count || (here.count === best.count && here.space < best.space)) best = here;
  }
  return { ...best, fits: best.count > 0 };
}
// The leg as it is printed: in one piece with the smallest crown that lets it fit the printer, else cut into as few pieces
// as fit. `faceFor(radius)`: the height of the crown's lower face for a crown of that radius.
const MAX_PIECES = 6;
export function planLeg(p, faceFor, copies = 4) {
  const W = p.bedX - 2 * p.margin,
    H = p.bedY - 2 * p.margin,
    plan = (radius, places) => {
      const face = faceFor(radius),
        bent = legProfile(p, face, radius, true, places.length + 1),
        turns = pieceOutlines(bent, places).map((points) => bedTurn(points, W, H, copies));
      return { radius, face, places, turns, fits: turns.every((t) => t.fits) };
    };
  for (let radius = CROWN.radius; radius <= CROWN.most; radius += CROWN.step) {
    const one = plan(radius, []);
    if (one.fits) return one;
  }
  for (let pieces = 2; pieces <= MAX_PIECES; pieces++) {
    const places = Array.from({ length: pieces - 1 }, (_, i) => (i + 1) / pieces),
      { length } = legProfile(p, faceFor(CROWN.radius));
    if (length / pieces < 2 * JOINT.half + 14) break;
    const cut = plan(CROWN.radius, places);
    if (cut.fits) return cut;
  }
  const beyond = faceFor(CROWN.radius) - p.diameter * p.fd;
  if (p.feedMode === 1 && beyond > p.diameter / 2)
    throw new SettingError(
      `The feed is ${Math.round(beyond)} mm long, so the crown would stand that far beyond the focus and no legs reach it. Check the feed length and its unit.`,
      'phaseOffset',
    );
  throw new SettingError(
    `The legs that carry the feed do not fit a print bed of ${W} × ${H} mm. Use a larger printer or a smaller dish.`,
    'bedX',
  );
}
// The openings of the ladder, between the root and the tip and clear of the joints.
function openings(profile, places) {
  const { length, size } = profile,
    clear = hookOf(size.thick).end + 4,
    stops = [
      [OPEN.root, null],
      ...places.flatMap((f) => [
        [null, f * length - 6],
        [f * length + clear, null],
      ]),
      [null, length - OPEN.tip],
    ],
    out = [];
  for (let i = 0; i < stops.length; i += 2) {
    const a = stops[i][0],
      b = stops[i + 1][1],
      cells = Math.max(1, Math.round((b - a) / size.pitch));
    if (b - a < 8) continue;
    for (let k = 0; k < cells; k++) {
      const from = (a + ((b - a) * k) / cells + size.post / 2) / length,
        to = (a + ((b - a) * (k + 1)) / cells - size.post / 2) / length,
        slant = 2 / length,
        q = (f, side, more) => profile.at(f, side * (profile.half(f) - size.chord - more));
      out.push(
        wind([
          q(from, -1, 2),
          q(from + slant, -1, 0),
          q(to - slant, -1, 0),
          q(to, -1, 2),
          q(to, 1, 2),
          q(to - slant, 1, 0),
          q(from + slant, 1, 0),
          q(from, 1, 2),
        ]),
      );
    }
  }
  return out;
}
// The pieces of a leg, lying flat: x = r, y = z, from z = 0 to its thickness.
export function legPieces(profile, places = []) {
  const { size, points } = profile,
    T = size.thick,
    slab = (pts, more = 0) => prism(wind(pts), -more, T + more),
    depth = jointDepth(size, places),
    frames = places.map((f) => jointFrame(profile, f));
  let whole = slab(points);
  if (places.length) whole = whole.union(unionAll(frames.map((frame) => slab(blockPoints(depth).map(frame)))));
  whole = subtractAll(
    whole,
    openings(profile, places).map((pts) => slab(pts, 1)),
  );
  if (!places.length) return [whole];
  const far = 4 * profile.section.R,
    beyond = frames.map((frame) =>
      slab(
        [
          [0, -far],
          [far, -far],
          [far, far],
          [0, far],
        ].map(frame),
        1,
      ),
    ),
    hook = frames.map((frame) => (gap) => slab(hookPoints(T, gap).map(frame), gap ? 1 : 0));
  return [...places, 1].map((_, i) => {
    let s = whole;
    if (i > 0) s = s.intersect(beyond[i - 1]).subtract(hook[i - 1](JOINT.gap));
    if (i < places.length) s = s.subtract(beyond[i]).union(hook[i](0));
    return s;
  });
}
// The sleeve, standing on its wide end: x across the leg's thickness, y across the blade, z toward the tip.
export function sleeveBody(size, places) {
  const depth = jointDepth(size, places),
    L = JOINT.sleeve,
    ring = (z, more) => {
      const x = size.thick / 2 + JOINT.side / 2 + more,
        y = Math.max(depthAt(depth, z - L / 2) + JOINT.fit, depth + JOINT.slide) / 2 + more,
        c = more ? 1 : 0;
      return c
        ? [
            [x, y - c],
            [x - c, y],
            [-x + c, y],
            [-x, y - c],
            [-x, -y + c],
            [-x + c, -y],
            [x - c, -y],
            [x, -y + c],
          ].map((q) => [...q, z])
        : [
            [x, y],
            [-x, y],
            [-x, -y],
            [x, -y],
          ].map((q) => [...q, z]);
    };
  return loft([0, L / 2, L].map((z) => ring(z, JOINT.wall))).subtract(
    loft([-1, L / 2 - (JOINT.slide - JOINT.fit) / JOINT.taper, L + 1].map((z) => ring(z, 0))),
  );
}
// Where that sleeve sits on a leg, as a map from its own frame to the leg's plane (x = r, y across, z along the axis).
export function sleevePlace(profile, f) {
  const frame = jointFrame(profile, f);
  return ([x, y, z]) => {
    const [r, h] = frame([z - JOINT.sleeve / 2, y]);
    return [r, -x, h];
  };
}
// From the flat print to the dish: the leg that stands at angle 0.
export const standing =
  (size) =>
  ([r, z, t]) => [r, size.thick / 2 - t, z];
// The gap in the front lip at the middle of a petal's rim, where a leg's jaw stands: as wide as the leg at the reflecting
// face, which stays whole, and wider above, which guides the jaw in. The sides open by FOOT.open, so that the upper one
// still leans less than 45 degrees when the petal prints on its side. null where no leg could sit.
export function lipGap(p) {
  if (!legsFitRim(p)) return null;
  const { R, front } = rimSection(p),
    half = legSize(p.diameter).thick / 2 + FOOT.play,
    slope = (front(R) - front(R - RIM.wall)) / RIM.wall,
    up = p.rimLip + 1;
  return hullPoints(
    [R - RIM.wall - 0.2, R + 3].flatMap((r) => {
      const z = front(R) + (r - R) * slope;
      return [-1, 1].flatMap((side) => [
        [r, side * half, z],
        [r, side * (half + FOOT.open * up), z + up],
        [r, side * (half + FOOT.open * up), z + up + 4],
      ]);
    }),
  );
}
