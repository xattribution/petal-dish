// The snap clip's solid. `map` places its profile (X across the seam, Y toward the shell, U along the seam), so the same
// code makes the clip as fitted and as printed.
import { CLIP, clipOuter } from '../core/params.js';
import { cylinder, loft } from '../core/solid.js';
export function clipSolid(fit, detent, map) {
  const C = CLIP,
    a0 = 5 - fit,
    parts = [],
    ext = (poly) => loft([-C.width / 2, C.width / 2].map((U) => poly.map(([X, Y]) => map(X, Y, U))));
  for (const g of [1, -1]) {
    const m = (pts) => pts.map(([X, Y]) => [g * X, Y]);
    parts.push(
      ext(
        m([
          [a0, C.floor],
          [clipOuter(a0, C.floor), C.floor],
          [clipOuter(a0, C.top), C.top],
          [a0, C.top],
        ]),
      ),
    );
    parts.push(
      ext(
        m([
          [a0 + 0.02, C.floor + C.fillet],
          [a0 + 0.02, C.floor - 0.02],
          [a0 - C.fillet, C.floor - 0.02],
        ]),
      ),
    );
  }
  const b = (Y) => clipOuter(a0, Y);
  parts.push(
    ext([
      [-b(C.floor), C.floor],
      [b(C.floor), C.floor],
      [b(C.bottom), C.bottom],
      [-b(C.bottom), C.bottom],
    ]),
  );
  for (const g of [1, -1]) {
    const X = g * (a0 + C.detentR - detent);
    parts.push(
      cylinder(map(X, C.detentY, -C.width / 2), map(X, C.detentY, C.width / 2), C.detentR, 64).intersect(
        ext([
          [g * (a0 - detent - 0.1), C.detentY - C.detentR - 0.1],
          [g * (a0 + 0.3), C.detentY - C.detentR - 0.1],
          [g * (a0 + 0.3), C.detentY + C.detentR + 0.1],
          [g * (a0 - detent - 0.1), C.detentY + C.detentR + 0.1],
        ]),
      ),
    );
  }
  return parts.reduce((x, y) => x.union(y));
}
