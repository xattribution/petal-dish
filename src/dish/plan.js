// Segmentation: how many petals and rings a dish is split into for a given printer, from quick footprints first and the
// real petals where it is close.
import { validate } from '../core/params.js';
import { patch, packParts } from '../core/mesh.js';
import { solidScope, solid, cylinder } from '../core/solid.js';
import { feedFits } from '../feed/feed.js';
import { backZ, rowBounds } from './datums.js';
import { printZ, sidePrint, withSupport, chooseBed } from './orient.js';
import { panelSolid, meshedPanel } from './petal.js';
import { dishPart } from './memo.js';
const PI = Math.PI,
  TAU = 2 * PI;
// Segmentation. Automatic petal count and rings either use the largest petals that fit the bed (fewest pieces and
// seams; segmentGoal 0) or the layout that packs onto the fewest shared print beds (segmentGoal 1), which may use more,
// smaller petals. Plate counts are estimated from each ring's side-printed footprint plus the hub.
export function petalFootprints(p, n, rows) {
  if (!feedFits(p, n, rows)) return null;
  const h = PI / n,
    R = p.diameter / 2,
    span = (R - 45 / Math.cos(h)) / rows;
  if (span < 66 || 45 * Math.tan(h) < 8.5) return null;
  {
    const diag = Math.hypot(p.bedX - 2 * p.margin, p.bedY - 2 * p.margin);
    for (let j = 0; j < rows; j++) {
      const [a, b] = rowBounds(p, n, rows, j);
      if (Math.min(R, b / Math.cos(h)) - a > diag) return null;
    }
  } // a seam longer than the bed's diagonal never fits: skip building it
  const result = [];
  for (let j = 0; j < rows; j++) {
    const [a, b] = rowBounds(p, n, rows, j),
      r1 = Math.min(R, b / Math.cos(h));
    if (rows > 1 && j < rows - 1 && (p.staggerRings ? 2 * b * Math.tan(h / 2) < 36 : 2 * b * Math.tan(h) < 62))
      return null;
    const spec = { r0: Math.max(1, a - 2), r1, a0: -h, a1: h, backFn: (x, y) => backZ(x, y, p) - 17 };
    // inner edge as clipped() cuts it: with staggered rings an outer petal's inner edge is a V that reaches r = a
    const m = solidScope(() => {
      let s = solid(patch(spec, p));
      if (p.staggerRings && a > 45.001) {
        let inner = cylinder([0, 0, -100], [0, 0, p.diameter], p.diameter, 32);
        for (const t of [-h / 2, h / 2]) inner = inner.trim([-Math.cos(t), -Math.sin(t), 0], -a);
        s = s.subtract(inner);
      } else s = s.trim([1, 0, 0], a);
      return withSupport(p, n, rows, j, s.rawMesh());
    });
    const choice = chooseBed(sidePrint(m, n, printZ(p)), p);
    if (!choice) return null;
    result.push(choice);
  }
  return result;
}
const HUB_FOOTPRINT = (() => {
  const k = 32,
    v = [],
    f = [];
  for (let i = 0; i < k; i++) {
    const a = (i * TAU) / k;
    v.push([60 * Math.cos(a), 60 * Math.sin(a), 0], [60 * Math.cos(a), 60 * Math.sin(a), 16]);
  }
  for (let i = 0; i < k; i++) {
    const j = (i + 1) % k;
    f.push([2 * i, 2 * j, 2 * j + 1], [2 * i, 2 * j + 1, 2 * i + 1]);
    if (i > 0 && i < k - 1) f.push([0, 2 * j, 2 * i], [1, 2 * i + 1, 2 * j + 1]);
  }
  return { v, f };
})();
// `extras`: other printed parts to pack with them (accessories); TPU parts get beds of their own, as packAll does.
export function estimatePlates(p, n, footprints, cell, extras = []) {
  const parts = [
      { name: 'hub', output: HUB_FOOTPRINT, dim: [120, 120, 16], qty: 1 },
      ...footprints.map((c, j) => ({
        name: 'petal ' + (j + 1),
        output: c.mesh,
        dim: c.dim,
        qty: n,
        kind: 'panel',
        row: j,
      })),
      ...extras.filter((x) => !x.flex),
    ],
    flex = extras.filter((x) => x.flex);
  return packParts(parts, p, cell).length + (flex.length ? packParts(flex, p, cell).length : 0);
}
export function plan(p) {
  validate(p);
  if (Math.min(p.bedX, p.bedY) - 2 * p.margin < 120) throw Error('The 120 mm hub needs more usable bed space.');
  const rowsList = p.rows ? [p.rows] : [1, 2, 3, 4, 5, 6, 7, 8],
    nList = p.sectors ? [p.sectors] : [6, 8, 10, 12, 14, 16];
  // The real petals (flanges, root boss, ring flanges) are checked whenever the estimate comes within 15 mm of the bed.
  // the real petals of a candidate, built once per layout and kept (dishPart) so build() reuses the winner's meshes
  const realMemo = new Map(),
    real = (n, rows) => {
      const k = n + ':' + rows;
      if (!realMemo.has(k))
        realMemo.set(
          k,
          Array.from({ length: rows }, (_, j) => {
            const { mesh } = p.connections
              ? { mesh: solidScope(() => panelSolid(p, n, rows, j, false).body.rawMesh()) }
              : dishPart(p, `panel:${j}:false:${n}:${rows}`, () => meshedPanel(p, n, rows, j, false));
            return chooseBed(sidePrint(withSupport(p, n, rows, j, mesh), n, printZ(p)), p);
          }),
        );
      return realMemo.get(k);
    },
    fitsReal = (n, rows) => real(n, rows).every(Boolean),
    near = (fp) =>
      fp.some(
        (c) =>
          c.dim[0] > p.bedX - 2 * p.margin - 15 || c.dim[1] > p.bedY - 2 * p.margin - 15 || c.dim[2] > p.bedZ - 2 - 15,
      );
  // Fewest pieces first; for the same count, fewer rings.
  const order = rowsList
    .flatMap((rows) => nList.map((n) => ({ n, rows })))
    .sort((x, y) => x.n * x.rows - y.n * y.rows || x.rows - y.rows);
  let best;
  for (const c of order) {
    const fp = petalFootprints(p, c.n, c.rows);
    if (!fp || (near(fp) && !fitsReal(c.n, c.rows))) continue;
    best = { n: c.n, rows: c.rows, choices: [] };
    break;
  }
  if (!best) {
    if (p.feedMode) {
      let fits = false;
      try {
        plan({ ...p, feedMode: 0 });
        fits = true;
      } catch {}
      if (fits)
        throw Error(
          p.feedLegs
            ? `No petal count fits both your printer and ${p.feedLegs} rods: the petal count must be a multiple of the rod count${p.sectors ? '' : ', and petals must stay wide enough at the hub'}. Try automatic rods${p.sectors ? ' or automatic petals' : ''}, or a larger print volume.`
            : `No petal count fits both your printer and the rod support: rods need 6, 8, 12 or 16 petals${p.sectors ? '' : ' wide enough at the hub'}. ${p.sectors ? 'Try automatic petals or' : 'Try'} a larger print volume.`,
        );
    }
    throw Error(
      `No side-printed layout fits.${p.sectors || p.rows ? ' Use automatic segmentation,' : ' Use'} a larger print volume or a smaller dish. Flange joints need enough room for hardware and tools.`,
    );
  }
  if (p.segmentGoal === 1 && (!p.sectors || !p.rows)) {
    // Rank candidates on coarse footprints (the packer's per-height footprints on a 2 mm grid), then confirm the winner at
    // full detail.
    const coarse = { ...p, resolution: Math.max(p.resolution, 12) },
      ranked = [];
    for (const rows of rowsList.filter((r) => r <= best.rows + 2))
      for (const n of nList) {
        if (rows * n > 3 * best.n * best.rows) continue;
        const fp = petalFootprints(coarse, n, rows);
        if (fp) ranked.push({ n, rows, plates: estimatePlates(p, n, fp, 2) });
      }
    const least = Math.min(...ranked.map((c) => c.plates)),
      close = ranked.filter((c) => c.plates <= least + 1 || (c.n === best.n && c.rows === best.rows));
    let pick = null;
    for (const c of close) {
      const fp = petalFootprints(p, c.n, c.rows);
      if (!fp) continue;
      const plates = estimatePlates(p, c.n, fp, 2);
      if (
        !pick ||
        plates < pick.plates ||
        (plates === pick.plates &&
          (c.n * c.rows < pick.n * pick.rows || (c.n * c.rows === pick.n * pick.rows && c.rows < pick.rows)))
      )
        pick = { n: c.n, rows: c.rows, plates };
    }
    // A different layout has to earn its extra petals: check both with the real petals before switching.
    if (pick && !(pick.n === best.n && pick.rows === best.rows)) {
      const fp = real(pick.n, pick.rows),
        base = real(best.n, best.rows);
      if (fp.every(Boolean)) {
        const b = estimatePlates(p, pick.n, fp);
        if (!base.every(Boolean)) return { n: pick.n, rows: pick.rows, choices: [], estimatedPlates: b };
        const a = estimatePlates(p, best.n, base);
        return b < a
          ? { n: pick.n, rows: pick.rows, choices: [], estimatedPlates: b }
          : { ...best, estimatedPlates: a };
      }
      return best;
    }
    if (pick) return { ...best, estimatedPlates: pick.plates };
  }
  return best;
}
