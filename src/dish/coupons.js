// Test prints: the sector gauge for the printer's Z scale, and the fit strips, clips, keys and wedges to try before a whole
// dish.
import { jointKey } from '../core/connections.js';
import { usesClips, usesWedges } from '../core/params.js';
import { bounds, printMesh } from '../core/mesh.js';
import { solidScope, solid, cylinder } from '../core/solid.js';
import { rz } from '../core/scene.js';
import { keySolid, wedgeSolid, shimSolid, PRINT as WEDGE_PRINT } from './wedge-key.js';
import { printZ, sidePrint } from './orient.js';
import { clipSolid } from './clip.js';
import { stationFrame } from './seams.js';
const PI = Math.PI;
// Sector gauge: the outer 14 mm of an outer petal, printed exactly like the petal. Its length along the bed (X) shows
// the printer's XY scale and its height (Z) the Z scale, so the two calipered numbers give the Z scale that keeps every
// petal's included angle, and the ring closes without a wedge gap at the rim. nominal: the extents at 100% (no shrink).
export function sectorGauge(m) {
  return solidScope(() => {
    const n = m.layout.n,
      R = m.p.diameter / 2,
      part = m.parts.filter((p) => p.kind === 'panel').sort((a, b) => b.row - a.row)[0];
    const band = solid(part.mesh)
        .subtract(
          cylinder(
            [0, 0, -m.p.diameter],
            [0, 0, m.p.diameter],
            R - 14,
            Math.max(96, Math.ceil((PI * m.p.diameter) / m.p.resolution)),
          ),
        )
        .mesh(),
      ideal = bounds(sidePrint(band, n)).size,
      output = sidePrint(band, n, printZ(m.p));
    return {
      id: 'sector-scale-gauge',
      qty: 1,
      mesh: band,
      output,
      nominal: { x: ideal[0], z: ideal[2] },
      file: { x: bounds(output).size[0], z: bounds(output).size[2] },
      zScale: m.p.zScale ?? 100,
    };
  });
}
// Fit-test parts for wedge keys: keys at three slot clearances, wedges at three tapers (and one with click bumps),
// and shims to set a gap between the strips.
function wedgeCoupons() {
  const out = [],
    add = (id, s, orient) => {
      const mesh = s.mesh();
      out.push({ id, qty: 1, mesh, output: printMesh({ v: mesh.v.map(orient), f: mesh.f }) });
    };
  for (const c of [0.15, 0.2, 0.25]) add(`wedge-key-clearance-${c.toFixed(2)}`, keySolid(c), WEDGE_PRINT.key);
  for (const t of [10, 12, 15]) add(`wedge-taper-1to${t}`, wedgeSolid(t), WEDGE_PRINT.wedge);
  add('wedge-taper-1to12-click-bumps', wedgeSolid(12, true), WEDGE_PRINT.wedge);
  [0.5, 1, 1.5].forEach((t, i) => add(`shim-${t.toFixed(1)}mm`, shimSolid(t, i + 1), WEDGE_PRINT.shim));
  return out;
}
export function connectionCoupon(m) {
  if (m.connectionCounts) return mixedCoupons(m);
  return solidScope(() => {
    const part = m.parts.find((p) => p.kind === 'panel'),
      f = part.spec.flanges[0],
      c = Math.cos(PI / m.layout.n),
      lo = f.stations[0] * c - 9,
      // bolts: two whole stations, so the strips also show the pitch; the others: to the middle of the seam
      hi = (m.p.seamJoint ? f.key : (f.stations[1] ?? f.stations[0])) * c + 9;
    const cropped = solid(part.mesh).trim([1, 0, 0], lo).trim([-1, 0, 0], -hi).mesh();
    const clips = usesClips(m.p)
      ? [
          ...new Set(
            [Math.max(0, m.p.clipFit - 0.05), m.p.clipFit, Math.min(0.1, m.p.clipFit + 0.05)].map((x) => +x.toFixed(3)),
          ),
        ].map((fit) => {
          const mesh = clipSolid(fit, m.p.clipDetent, (X, Y, U) => [X, U, Y]).mesh();
          return {
            id: `seam-clip-fit-${fit.toFixed(2)}`,
            qty: 1,
            mesh,
            output: printMesh({ v: mesh.v.map(([x, y, z]) => [x, z, -y]), f: mesh.f }),
          };
        })
      : [];
    return [
      { id: 'seam-strip-print-two', qty: 2, mesh: cropped, output: sidePrint(cropped, m.layout.n, printZ(m.p)) },
      ...clips,
      ...(usesWedges(m.p) ? wedgeCoupons() : []),
    ];
  });
}
function mixedCoupons(m) {
  return solidScope(() => {
    const seen = new Set(),
      result = [],
      panels = m.instances.filter((i) => i.part.kind === 'panel');
    let clips = false,
      wedges = false;
    for (const ins of panels)
      for (const f of ins.part.spec.flanges) {
        const signature = f.joint + '-M' + f.bolt;
        if (seen.has(signature)) continue;
        seen.add(signature);
        clips ||= f.joint === 1 || f.joint === 2;
        wedges ||= f.joint === 4;
        const id = jointKey(f.frame, f.start, f.end, ins.a),
          world = rz(stationFrame(f, Math.floor(f.stations.length / 2))(0, 0, 0), ins.a);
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
              dot = (a, b) => a[0] * b[0] + a[1] * b[1];
            // 12 mm to either side of the bolt along the seam (a radial seam: along the petal's middle, x) and 16 mm across
            // it, but nothing is cut off toward the bed: the strip stands on the same flange as the whole petal.
            const up = [Math.sin(PI / m.layout.n), Math.cos(PI / m.layout.n)],
              radial = Math.abs(e[0]) > 0.5,
              along = radial ? [1, 0] : e,
              down = radial ? v : e;
            let cut = solid(other.part.mesh);
            for (const [axis, reach] of [
              [along, 12],
              [v, 16],
            ])
              for (const side of [1, -1]) {
                const d = axis.map((x) => side * x);
                if (axis !== down || dot(d, up) > 0) cut = cut.trim([-d[0], -d[1], 0], -dot(center, d) - reach);
              }
            const crop = cut.largest().mesh();
            result.push({
              id: 'seam-' + signature + '-strip-' + (member++ ? 'B' : 'A'),
              qty: 1,
              mesh: crop,
              output: sidePrint(crop, m.layout.n, printZ(m.p)),
            });
          }
        if (member !== 2) throw Error('Fit strips must contain both sides of a seam.');
      }
    if (clips)
      for (const fit of [
        ...new Set(
          [Math.max(0, m.p.clipFit - 0.05), m.p.clipFit, Math.min(0.1, m.p.clipFit + 0.05)].map((x) => +x.toFixed(3)),
        ),
      ]) {
        const mesh = clipSolid(fit, m.p.clipDetent, (X, Y, U) => [X, U, Y]).mesh();
        result.push({
          id: `seam-clip-fit-${fit.toFixed(2)}`,
          qty: 1,
          mesh,
          output: printMesh({ v: mesh.v.map(([x, y, z]) => [x, z, -y]), f: mesh.f }),
        });
      }
    if (wedges) result.push(...wedgeCoupons());
    return result;
  });
}
