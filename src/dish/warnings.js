// What the person should know before printing a dish that builds but is harder to print than it needs to be: m.warnings, a
// list of short texts for the app, the manual and the kit.
import { usesClips } from '../core/params.js';
// The convex outline of points in the plane, counterclockwise.
function outline(points) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    side = (list) => {
      const out = [];
      for (const q of list) {
        while (out.length > 1) {
          const [a, b] = out.slice(-2);
          if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break;
          out.pop();
        }
        out.push(q);
      }
      return out.slice(0, -1);
    };
  return [...side(sorted), ...side(sorted.reverse())];
}
// How far a part's center of mass lies inside the edge of its foot, the outline of what touches the bed (mm; negative:
// outside, so the part tips over unless the bed holds it).
export function footing({ v, f }) {
  let volume = 0,
    x = 0,
    y = 0;
  const foot = new Set();
  for (const t of f) {
    const [a, b, c] = t.map((i) => v[i]),
      w = a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
    volume += w;
    x += (w * (a[0] + b[0] + c[0])) / 4;
    y += (w * (a[1] + b[1] + c[1])) / 4;
    for (const q of [a, b, c]) if (q[2] < 0.05) foot.add(q);
  }
  x /= volume;
  y /= volume;
  const edge = outline(foot);
  return Math.min(
    ...edge.map((a, i) => {
      const b = edge[(i + 1) % edge.length];
      return ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / Math.hypot(b[0] - a[0], b[1] - a[1]);
    }),
  );
}
export function dishWarnings(m) {
  const { p, parts, layout } = m,
    petals = parts.filter((x) => x.kind === 'panel'),
    clips = p.connections ? parts.some((x) => x.kind === 'clip') : usesClips(p),
    out = [];
  if (clips && layout.n >= 10)
    out.push(
      `Clips with ${layout.n} petals: the clip windows in the upper flange have undersides steeper than 45° that print in the air and may sag. Use bolts or wedge keys, or 8 petals.`,
    );
  if (!p.rimSupport) {
    const low = petals.map((q) => [footing(q.print), q]).sort((a, b) => a[0] - b[0])[0];
    if (low && low[0] < 2)
      out.push(
        `Without the rim support, ${low[1].name.toLowerCase()} can tip over on the bed: its center of mass is ${low[0] < 0 ? `${(-low[0]).toFixed(1)} mm outside` : `only ${low[0].toFixed(1)} mm inside`} the edge of its foot. Turn the rim support on, or print with a brim.`,
      );
  }
  if (m.wedgeCounts?.open)
    out.push(
      `${m.wedgeCounts.open} seam stations have no room for a wedge key or a thumb screw, because four petals meet beside them. Offset the rings by half a petal, or use bolts.`,
    );
  return out;
}
