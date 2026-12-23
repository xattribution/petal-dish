// Test prints: the scale gauge for the printer's Z scale, and the fit strips to try before a whole dish.
import { jointKey } from '../core/connections.js';
import { printMesh } from '../core/mesh.js';
import { solidScope, solid, loft, prism } from '../core/solid.js';
import { rz } from '../core/scene.js';
import { printZ, sidePrint } from './orient.js';
import { backZ } from './datums.js';
import { stationFrame } from './seams.js';
import { boltBushes, keySolid, screwPrint, screwSolid } from './seam-screw.js';
const PI = Math.PI;
// What to take off a leaning flange that is cut through at `from` along its seam: the cut end would begin as an edge in
// mid-air, as long as the flange is deep. So the flange grows out of the shell from there, at 45° in print.
function hanging({ o, e, v }, from, p, n) {
  const slope = 0.95 * Math.sin((2 * PI) / n),
    at = (s, t) => [o[0] + s * e[0] + t * v[0], o[1] + s * e[1] + t * v[1]],
    root = backZ(...at(from, 0), p),
    deep = 40;
  return loft(
    [-2, 40].map((t) =>
      [
        [from - 3, root + 3 * slope],
        [from - 3, root - deep],
        [from + deep / slope, root - deep],
      ].map(([s, z]) => [...at(s, t), z]),
    ),
  );
}
// Scale gauge: a triangle as long as it is high, printed standing. Its length (X) and its height (Z) are two caliper
// readings, and their ratio is the Z scale that keeps every petal's included angle, so that the ring closes without a wedge
// gap at the rim. Both fit a 150 mm caliper. A slice of a petal does not do: its two ends lie at different heights, so no
// caliper reaches both. nominal: the lengths at 100% (no shrink).
export function scaleGauge(m) {
  const { bedX, bedZ, margin } = m.p,
    side = Math.min(100, 10 * Math.floor((Math.min(bedX - 2 * margin, bedZ) - 10) / 10)),
    bar = 6,
    edge = 1, // the lower edges are cut back, so that a wide first layer is not measured
    slant = side + bar - bar * Math.SQRT2,
    outline = [
      [edge, 0],
      [side - edge, 0],
      [side, edge],
      [side, bar + 2],
      [bar + 2, side],
      [0, side],
      [0, edge],
    ],
    window = [
      [bar, bar],
      [slant + 2 - bar, bar],
      [bar, slant + 2 - bar],
    ];
  return solidScope(() => {
    const flat = (points, y) => prism(points, -y, y).transform(([x, z, y]) => [x, -y, z]),
      mesh = flat(outline, 5).subtract(flat(window, 6)).mesh(),
      zs = printZ(m.p),
      output = printMesh({ v: mesh.v.map(([x, y, z]) => [x, y, z * zs]), f: mesh.f });
    return {
      id: 'scale-gauge',
      qty: 1,
      mesh,
      output,
      nominal: { x: side, z: side },
      file: { x: side, z: side * zs },
      zScale: m.p.zScale ?? 100,
    };
  });
}
// How far a fit strip reaches past its station, along the seam and across it.
const REACH = { 0: [12, 16], 5: [17, 23] };
const METHOD = { 0: (bolt) => `bolt-M${bolt}`, 5: () => 'screw' };
// The clearances of the three test screws: the kit's own and one on each side of it, inside what the setting allows.
// Far enough apart to tell: printers differ by more than a tenth of a millimeter.
export const screwPlays = ({ screwPlay: set }) => {
  const [low, high] = [Math.max(0.1, set - 0.15), Math.min(0.6, set + 0.15)];
  const plays =
    low === set ? [set, set + 0.15, set + 0.3] : high === set ? [set - 0.3, set - 0.15, set] : [low, set, high];
  return plays.map((x) => +x.toFixed(2));
};
// A pair of strips, one from each side of a seam, for every kind of joint in the dish: real pieces of the petals around one
// station, in the position the petals print in. A screwed seam adds the screw with less, the set and more play, and the two
// bushes for a plain M4 bolt in the same holes.
export function connectionCoupon(m) {
  return solidScope(() => {
    const seen = new Set(),
      result = [],
      n = m.layout.n,
      up = [Math.sin(PI / n), Math.cos(PI / n)],
      dot = (a, b) => a[0] * b[0] + a[1] * b[1],
      panels = m.instances.filter((i) => i.part.kind === 'panel');
    for (const ins of panels)
      for (const f of ins.part.spec.flanges) {
        const name = METHOD[f.joint](f.bolt);
        if (seen.has(name)) continue;
        seen.add(name);
        const id = jointKey(f.frame, f.start, f.end, ins.a),
          world = rz(stationFrame(f, 0)(0, 0, 0), ins.a);
        let member = 0;
        for (const other of panels)
          for (const g of other.part.spec.flanges) {
            if (jointKey(g.frame, g.start, g.end, other.a) !== id) continue;
            const k = g.stations.findIndex(
              (_, index) =>
                Math.hypot(...rz(stationFrame(g, index)(0, 0, 0), other.a).map((v, i) => v - world[i])) < 0.15,
            );
            if (k < 0) throw Error('Fit strips cannot find the matching station.');
            const t = g.stations[k],
              { o, e, v } = g.frame,
              center = [o[0] + t * e[0], o[1] + t * e[1]],
              // Nothing is cut off toward the bed: the strip stands on the same flange as the whole petal.
              radial = g.family === 'radial',
              along = radial ? [1, 0] : e,
              down = radial ? v : e,
              [length, width] = REACH[g.joint],
              // the leaning strip starts further down: it needs the way to grow to its full depth before the fastener
              low = radial && g.male ? length + 14 : length;
            let cut = solid(other.part.mesh);
            for (const [axis, reach] of [
              [along, length],
              [v, width],
            ])
              for (const side of [1, -1]) {
                const d = axis.map((x) => side * x);
                if (axis !== down || dot(d, up) > 0)
                  cut = cut.trim([-d[0], -d[1], 0], -dot(center, d) - (axis === along && side < 0 ? low : reach));
              }
            if (radial && g.male) cut = cut.subtract(hanging(g.frame, t - low / Math.cos(PI / n), m.p, n));
            const crop = cut.largest().mesh();
            result.push({
              id: `seam-${name}-strip-${member++ ? 'B' : 'A'}`,
              qty: 1,
              mesh: crop,
              output: sidePrint(crop, n, printZ(m.p)),
            });
          }
        if (member !== 2) throw Error('Fit strips must contain both sides of a seam.');
      }
    if (m.seams.screws) {
      const small = (id, body, turn = (q) => q) => {
          const mesh = body.mesh();
          result.push({ id, qty: 1, mesh, output: printMesh({ v: mesh.v.map(turn), f: mesh.f }) });
        },
        plays = screwPlays(m.p),
        bush = boltBushes();
      plays.forEach((play, i) => small(`seam-screw-play-${play.toFixed(2)}`, screwSolid(play, i + 1), screwPrint));
      small('screw-key', keySolid());
      small('M4-bush-seat', bush.seat);
      small('M4-bush-boss', bush.plug);
    }
    return result;
  });
}
