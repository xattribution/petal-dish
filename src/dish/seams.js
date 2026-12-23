// The seams of the assembled dish: where their stations are, that both petals agree on each, what holds it, and the printed
// screws in their places.
import { affine, rz } from '../core/scene.js';
import { SCREW, keyPlace, keySolid, screwPlace, screwPrint, screwSolid } from './seam-screw.js';
import { solidScope } from '../core/solid.js';
import { dishPart } from './memo.js';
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
// On radial seams a screw goes in from the upper petal, on ring seams from the outer one (flange.js).
const takesHead = (f) => (f.family === 'radial' ? f.male : !f.male);
export const spareScrews = (n) => Math.max(2, Math.ceil(n / 10));
// Fits every seam of the dish and counts what it takes: m.seams = {screws, bolts: {3: n, 4: n}}, and
// where the key is shown: m.tools. add: build.js's, for a new part.
export function fitSeams(m, add) {
  const { p, instances } = m,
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
  const fitted = { screws: 0, bolts: { 3: 0, 4: 0 } },
    screwed = [];
  for (const pair of stations.values())
    if (pair[0].f.joint === 5) screwed.push(pair.find((x) => takesHead(x.f)));
    else fitted.bolts[pair[0].f.bolt]++;
  if (screwed.length) {
    fitted.screws = screwed.length;
    const spares = spareScrews(screwed.length),
      part = add(
        'seam-screw',
        'Seam screw',
        dishPart(p, `screw:${p.screwPlay}`, () => solidScope(() => screwSolid(p.screwPlay).mesh())),
        screwed.length + spares,
        [],
        'screw',
        -1,
        { thread: `${2 * SCREW.outer} × ${SCREW.pitch} mm` },
        screwPrint,
      );
    Object.assign(part, { installed: screwed.length, spares });
    // the key that tightens them, shown on the outermost screw of one seam
    const key = add(
        'screw-key',
        'Screw key',
        dishPart(p, 'screw-key', () => solidScope(() => keySolid().mesh())),
        1,
        [],
        'screw',
        -1,
      ),
      [first] = screwed,
      at = screwed.filter((x) => x.ins === first.ins && x.f === first.f).reduce((a, b) => (b.k > a.k ? b : a));
    key.installed = 0;
    m.tools.push({ part: key, a: at.ins.a, row: at.ins.part.row, matrix: affine(keyPlace(at.f, at.k)) });
    for (const { ins, f, k } of screwed)
      instances.push({ part, a: ins.a, row: ins.part.row, matrix: affine(screwPlace(f, k)) });
  }
  m.seams = fitted;
  // metal screws in the dish itself: the seams', and one for each petal at the hub
  m.bolts = fitted.bolts[3] + fitted.bolts[4] + (p.hubClamp ? 0 : m.layout.n);
}
