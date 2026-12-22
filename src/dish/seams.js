// Seam stations on the assembled dish: their frames and count, the seam levers' parts and the check for room around them, and
// the hardware of a dish with per-joint connections. build.js fits a dish with one seam type throughout.
import { SettingError } from '../core/setting-error.js';
import { printMesh } from '../core/mesh.js';
import { solidScope, solid } from '../core/solid.js';
import { affine, rz } from '../core/scene.js';
import { leverMeshes } from './lever-meshes.js';
import { chooseBed } from './orient.js';
import { clipSolid } from './clip.js';
import { placeWedges } from './wedge-placement.js';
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
// Lever sets are checked against only the petals whose bounds they reach, one petal at a time (petals meet
// only at faces, so their overlaps add), each test in its own scope so temporary solids are freed at once.
// Testing every station against a union of the whole dish was slow and exhausted WASM memory on large dishes.
export function leverProbe(panels) {
  const base = new Map(),
    items = panels.map((i) => {
      if (!base.has(i.part)) base.set(i.part, solid(i.part.mesh));
      const s = base.get(i.part).transform((q) => rz(q, i.a)),
        { min, max } = s.raw.boundingBox();
      return { s, min, max };
    });
  return (set, F, a, g) =>
    solidScope(() => {
      const L = typeof g === 'function' ? g : (q) => [g * q[0], q[1], g * q[2]],
        shape = set.transform((q) => rz(F(...L(q)), a)),
        b = shape.raw.boundingBox(),
        near = items.filter(
          (x) => x.min.every((v, k) => v <= b.max[k] + 0.01) && x.max.every((v, k) => v >= b.min[k] - 0.01),
        );
      let overlap = 0;
      for (const x of near) if ((overlap += shape.intersect(x.s).raw.volume()) > 0.05) return true;
      return false;
    });
}
export function installConnections(m, add) {
  const { p, parts, instances } = m,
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
  const counts = { clip: 0, lever: { 3: 0, 4: 0 }, bolts: { 3: 0, 4: 0 }, small: { 3: 0, 4: 0 }, wedge: 0, thumb: 0 },
    fitted = {};
  for (const pair of stations.values()) {
    const f = pair[0].f;
    if (f.joint === 1 || f.joint === 2) counts.clip++;
    if (f.joint === 3) counts.lever[f.bolt]++;
    if (f.joint === 0 || f.joint === 2) counts.bolts[f.bolt]++;
    if (f.joint === 2) counts.small[f.bolt]++;
  } // small: bolts on Both-style stations, which need the small washers
  if (counts.clip)
    fitted.clip = [
      add(
        'seam-clip',
        'Seam clip',
        clipSolid(p.clipFit, p.clipDetent, (X, Y, U) => [X, U, Y]).mesh(),
        counts.clip + Math.max(2, Math.ceil(counts.clip / 10)),
        [],
        'clip',
        -1,
      ),
    ];
  const both = counts.lever[3] && counts.lever[4];
  for (const size of [3, 4])
    if (counts.lever[size])
      fitted[size] = addLevers({ ...p, seamBolt: size }, parts, counts.lever[size], both ? '-M' + size : '');
  const collides = counts.lever[3] || counts.lever[4] ? leverProbe(panels) : null,
    leverSets = {};
  for (const size of [3, 4])
    if (fitted[size]) leverSets[size] = fitted[size].map((part) => solid(part.mesh)).reduce((a, b) => a.union(b));
  for (const pair of stations.values()) {
    const { ins, f, F } = pair[0],
      set = f.joint === 1 || f.joint === 2 ? fitted.clip : f.joint === 3 ? fitted[f.bolt] : null;
    if (!set) continue;
    let g = 1;
    if (f.joint === 3) {
      const shape = leverSets[f.bolt];
      if (collides(shape, F, ins.a, 1)) {
        g = -1;
        if (collides(shape, F, ins.a, -1)) {
          counts.lever[f.bolt]--;
          counts.bolts[f.bolt]++;
          counts.small[f.bolt]++;
          m.boltStations = (m.boltStations || 0) + 1;
          continue;
        }
      }
    }
    for (const part of set)
      instances.push({
        part,
        a: ins.a,
        matrix: part.kind === 'clip' ? affine(([x, u, y]) => F(x, y, u)) : affine(([x, y, u]) => F(g * x, y, g * u)),
      });
  }
  for (const [key, set] of Object.entries(fitted)) {
    const installed = key === 'clip' ? counts.clip : counts.lever[key],
      spares = Math.max(2, Math.ceil(installed / 10));
    for (const part of set) {
      part.installed = installed;
      part.spares = spares;
      part.qty = installed + spares;
    }
    // every station of this lever size fell back to a bolt: ship no lever parts (not two spares for nothing)
    if (!installed) for (const part of set) parts.splice(parts.indexOf(part), 1);
  }
  const wedges = [...stations.values()]
    .filter((pair) => pair[0].f.joint === 4)
    .map((pair) => pair.find((x) => x.f.male));
  if (wedges.some((x) => !x)) throw Error('A wedge-key seam needs one upper flange.');
  if (wedges.length) {
    const w = placeWedges(m, wedges);
    counts.wedge = w.installed;
    counts.thumb = w.thumb;
    m.wedgeCounts = w;
  }
  m.connectionCounts = counts;
  m.bolts = m.layout.n + counts.bolts[3] + counts.bolts[4];
}
// Seam lever (cad/seam-lever.scad): four printed parts per station, bundled for the selected bolt size.
export const LEVER_PARTS = [
  ['lever', 'Seam lever · lever'],
  ['bar', 'Seam lever · draw bar'],
  ['keeper', 'Seam lever · keeper'],
  ['spring', 'Seam lever · spring (TPU)'],
];
export function addLevers(p, parts, seams, suffix = '') {
  const set = leverMeshes['M' + p.seamBolt],
    qty = seams + Math.max(2, Math.ceil(seams / 10));
  return LEVER_PARTS.map(([key, name]) => {
    const src = set[key],
      mesh = { v: src.installed.v.map((q) => [...q]), f: src.installed.f },
      choice = chooseBed(printMesh({ v: src.print.v.map((q) => [...q]), f: src.print.f }), p);
    if (!choice) throw new SettingError(name + ' does not fit the print volume.', 'bedX');
    const part = {
      id: 'seam-lever-' + key + suffix,
      name: name + suffix,
      mesh,
      print: choice.mesh,
      output: choice.mesh,
      dim: choice.dim,
      qty,
      kind: 'lever',
      row: -1,
      spec: {
        hole_d: set.hole_d,
        material: key === 'spring' ? 'TPU 95A' : 'PCTG or PETG',
        source_sha256: leverMeshes.source_sha256,
      },
      flex: key === 'spring',
      angle: 90,
      bedRotation: choice.yaw,
      supportMeshes: [],
    };
    parts.push(part);
    return part;
  });
}
