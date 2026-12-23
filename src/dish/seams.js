// Seam stations on the assembled dish: their frames and count, and the hardware of a dish with per-joint connections.
import { rz } from '../core/scene.js';
// Station frame from the exported flange spec: (X across the seam, Y toward the shell, U along the seam) -> dish coordinates.
export function stationFrame(f, i) {
  const { o, e, v } = f.frame,
    s = f.stations[i],
    z = f.levels[i],
    a = f.tilts[i],
    c = Math.cos(a),
    sn = Math.sin(a);
  return (X, Y, U) => {
    const ss = s + U * c - Y * sn;
    return [o[0] + ss * e[0] + X * v[0], o[1] + ss * e[1] + X * v[1], z + U * sn + Y * c];
  };
}
export const seamStations = (parts) =>
  parts
    .filter((p) => p.kind === 'panel')
    .reduce((sum, p) => sum + p.qty * p.spec.flanges.reduce((a, f) => a + f.stations.length, 0), 0) / 2;
export function installConnections(m) {
  const { instances } = m,
    panels = instances.filter((i) => i.part.kind === 'panel'),
    stations = new Map();
  // Pair the two halves of each station by distance (0.2 mm), not by a rounded key: the same station computed from two
  // petals can land either side of a rounding boundary. Stations sit tens of mm apart, so the tolerance is unambiguous.
  const cells = new Map(),
    cell = (c) => c.map((v) => Math.floor(v)),
    near = (c) => {
      const [i, j, l] = cell(c);
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++)
          for (let d = -1; d <= 1; d++)
            for (const g of cells.get([i + a, j + b, l + d].join(',')) || [])
              if (Math.hypot(g.center[0] - c[0], g.center[1] - c[1], g.center[2] - c[2]) < 0.2) return g;
      return null;
    };
  for (const ins of panels)
    for (const f of ins.part.spec.flanges)
      for (let k = 0; k < f.stations.length; k++) {
        const F = stationFrame(f, k),
          center = rz(F(0, 0, 0), ins.a);
        let g = near(center);
        if (!g) {
          g = { center, list: [] };
          const key = cell(center).join(',');
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(g);
          stations.set(stations.size, g.list);
        }
        g.list.push({ ins, f, k, F });
      }
  for (const pair of stations.values())
    if (pair.length !== 2 || pair[0].f.joint !== pair[1].f.joint || pair[0].f.bolt !== pair[1].f.bolt)
      throw Error('Connection choices do not match across a seam.');
  const counts = { bolts: { 3: 0, 4: 0 } };
  for (const pair of stations.values()) counts.bolts[pair[0].f.bolt]++;
  m.connectionCounts = counts;
  m.bolts = m.layout.n + counts.bolts[3] + counts.bolts[4];
}
