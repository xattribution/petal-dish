// Engraved letters and scale marks. Letters are single strokes on a grid 6 units high, so they stay readable at the few
// millimeters a feed part has room for.
import { hullPoints, box, unionAll } from '../core/solid.js';
import { rz, rad } from '../core/scene.js';
const GLYPHS = {
  L: [3.4, [[0, 6, 0, 0, 3.4, 0]]],
  H: [
    4,
    [
      [0, 0, 0, 6],
      [4, 0, 4, 6],
      [0, 3, 4, 3],
    ],
  ],
  I: [0, [[0, 0, 0, 6]]],
  N: [4, [[0, 0, 0, 6, 4, 0, 4, 6]]],
  R: [
    3.8,
    [
      [0, 0, 0, 6, 2.6, 6, 3.8, 5.2, 3.8, 3.9, 2.6, 3.1, 0, 3.1],
      [2, 3.1, 3.8, 0],
    ],
  ],
  P: [3.8, [[0, 0, 0, 6, 2.6, 6, 3.8, 5.2, 3.8, 3.7, 2.6, 2.9, 0, 2.9]]],
  O: [4, [[1.1, 0, 0, 1.3, 0, 4.7, 1.1, 6, 2.9, 6, 4, 4.7, 4, 1.3, 2.9, 0, 1.1, 0]]],
  B: [
    3.8,
    [
      [0, 0, 0, 6, 2.5, 6, 3.5, 5.3, 3.5, 3.8, 2.5, 3.1, 0, 3.1],
      [2.5, 3.1, 3.8, 2.3, 3.8, 0.8, 2.6, 0, 0, 0],
    ],
  ],
  E: [
    3.4,
    [
      [3.4, 6, 0, 6, 0, 0, 3.4, 0],
      [0, 3, 2.8, 3],
    ],
  ],
  0: [3.6, [[1, 0, 0, 1.2, 0, 4.8, 1, 6, 2.6, 6, 3.6, 4.8, 3.6, 1.2, 2.6, 0, 1, 0]]],
  4: [3.8, [[2.9, 0, 2.9, 6, 0, 1.8, 3.8, 1.8]]],
  5: [3.6, [[3.4, 6, 0.3, 6, 0, 3.4, 2.4, 3.7, 3.6, 2.7, 3.6, 1.2, 2.5, 0, 0, 0.2]]],
  9: [3.6, [[0.4, 0, 2.4, 0.5, 3.6, 2.6, 3.6, 4.8, 2.6, 6, 1, 6, 0, 4.8, 0, 3.8, 1, 2.8, 3.5, 3]]],
  '-': [2.6, [[0, 3, 2.6, 3]]],
};
const GAP = 1.7;
export const textWidth = (text, height) => ([...text].reduce((w, c) => w + GLYPHS[c][0] + GAP, -GAP) * height) / 6;
// The solids to cut for a line of text, centered on u = 0 with its foot at v = 0. `place(u, v, w)` puts the text on the
// part: u to the reader's right, v up, w out of the surface. On an upright wall the strokes are V grooves (`vee`), so
// their upper sides stay at 45 degrees and print without support.
export function engraving(text, height, place, { width = 0.8, depth = 0.5, vee = false } = {}) {
  const k = height / 6,
    deep = vee ? 0.46 * width : depth,
    out = [];
  let u0 = -textWidth(text, height) / 2;
  for (const c of text) {
    const [advance, lines] = GLYPHS[c];
    for (const line of lines)
      for (let i = 0; i + 3 < line.length; i += 2) {
        const pts = [];
        for (const [x, y] of [line.slice(i, i + 2), line.slice(i + 2, i + 4)]) {
          const u = u0 + k * x,
            v = k * y;
          if (vee) pts.push(place(u, v, -deep));
          for (let j = 0; j < 8; j++) {
            const a = (j * Math.PI) / 4,
              du = (width / 2) * Math.cos(a),
              dv = (width / 2) * Math.sin(a);
            for (const w of vee ? [0, 0.6] : [-deep, 0.6]) pts.push(place(u + du, v + dv, w));
          }
        }
        out.push(hullPoints(pts));
      }
    u0 += k * (advance + GAP);
  }
  return unionAll(out);
}
// Text on the outside of a round wall of radius r, around the angle `at`: upright toward +z, or toward -z when `down`.
export const onWall =
  (r, at, z, down = false) =>
  (u, v, w) => {
    const a = at + (down ? -u : u) / r;
    return [(r + w) * Math.cos(a), (r + w) * Math.sin(a), z + (down ? -v : v)];
  };
// Text on a flat face at height z, its top pointing away from the axis: seen from above, or from below.
export const onFace =
  (r, at, z, below = false) =>
  (u, v, w) => {
    const [x, y] = rz([r + v, below ? u : -u, 0], at);
    return [x, y, below ? z - w : z + w];
  };
// Scale marks: one radial box per angle (degrees), `size(angle)` its length. On a wall they run down from the rim at zTop;
// on a face at height z they run outward from r.
export const wallScale = (r, zTop, angles, size, { width = 0.7, depth = 0.5 } = {}) =>
  unionAll(
    angles.map(([a, value]) => {
      const l = size(value);
      return box([r + 0.5 - depth / 2, 0, zTop + 0.5 - l / 2], [0.5 + depth / 2, width / 2, 0.5 + l / 2]).transform(
        (q) => rz(q, a),
      );
    }),
  );
export const faceScale = (r, z, angles, size, { width = 0.8, depth = 0.6 } = {}) =>
  unionAll(
    angles.map(([a, value]) => {
      const l = size(value);
      return box([r + l / 2, 0, z + 0.5 - depth / 2], [l / 2, width / 2, 0.5 + depth / 2]).transform((q) => rz(q, a));
    }),
  );
// The skew scale around the rim of a round wall: a mark every 5 degrees from -90 to 90, counted from `zero` (radians).
// `down`: the part hangs upside down, so its angles run the other way.
export const skewScale = (r, zTop, zero = 0, down = false) =>
  wallScale(
    r,
    zTop,
    Array.from({ length: 37 }, (_, i) => -90 + 5 * i).map((d) => [zero + (down ? -rad(d) : rad(d)), d]),
    (d) => (d % 45 === 0 ? 5.5 : d % 15 === 0 ? 4 : 2.5),
  );
// The angles a scale on a wall of radius r has room to number: on a small one the outer two would run into the clamp's
// ears.
export const scaleNumbers = (r) => (r < 17 ? [-45, 0, 45] : [-90, -45, 0, 45, 90]);
