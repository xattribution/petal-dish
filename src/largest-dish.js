// The largest dish that prints on a given number of plates. Apart from plan.js because it checks its answer with a full
// build, which itself starts from the plan.
import { defaults, limits, validate } from './core/params.js';
import { packByFilament } from './core/mesh.js';
import { fewerPlates, petalFootprints, estimatePlates } from './dish/plan.js';
import { build } from './build.js';
// Largest dish whose kit packs onto `plates` beds, with any petal count and rings and every other setting as given.
// Binary search on the diameter in 5 mm steps, on packed estimates (the petals' coarse footprints on the packer's own grid,
// the hub, and the accessories of the model on screen, `extras`); the answer is then built for real and stepped down while it needs more
// beds. `progress(text)` reports each step. Returns {diameter, sectors, rows, plates}.
export function largestDish(input, plates, extras = [], progress = () => {}) {
  const base = validate({ ...defaults, ...input, sectors: 0, rows: 0 }),
    [minD, maxD] = limits.diameter,
    printed = extras.filter((x) => x.printIncluded !== false);
  const best = (D) => {
    const p = validate({ ...base, diameter: D }),
      coarse = { ...p, resolution: Math.max(p.resolution, 12) };
    let pick = null;
    if (Math.min(p.bedX, p.bedY) - 2 * p.margin < 120) return null;
    for (let rows = 1; rows <= 8; rows++) {
      for (const n of [6, 8, 10, 12, 14, 16]) {
        const fp = petalFootprints(coarse, n, rows);
        if (!fp) continue;
        const found = { n, rows, plates: estimatePlates(p, n, fp, undefined, printed) };
        if (!pick || fewerPlates(found, pick) < 0) pick = found;
      }
      if (pick && rows >= pick.rows + 1) break;
    }
    return pick;
  };
  const fits = (D) => {
    const b = best(D);
    progress(`${D} mm: ${b ? b.plates + (b.plates === 1 ? ' plate' : ' plates') : 'no layout'}`);
    return b && b.plates <= plates ? b : null;
  };
  let lo = minD,
    hi = maxD,
    at = fits(lo);
  if (!at) {
    const own = packByFilament(printed, base).length;
    throw Error(
      `Even a ${minD} mm dish needs more than ${plates} ${plates === 1 ? 'plate' : 'plates'} on this printer with these settings${own ? `; the accessories alone take ${own}` : ''}.`,
    );
  }
  const top = fits(hi);
  if (top) {
    lo = hi;
    at = top;
  } else
    while (hi - lo > 5) {
      const mid = Math.round((lo + hi) / 10) * 5,
        b = fits(mid);
      if (b) {
        lo = mid;
        at = b;
      } else hi = mid;
    }
  // confirm with a real build: every part, real meshes, the full packer
  for (let D = lo; D >= minD; D -= 5) {
    const b = D === lo ? at : fits(D);
    if (!b) continue;
    progress(`Checking ${D} mm with ${b.n} petals × ${b.rows} ${b.rows === 1 ? 'ring' : 'rings'}`);
    // The estimate's layout first, then the one the app picks by itself: the estimate counts the clips and levers of the
    // model on screen, not those of the layout it ranks.
    for (const [sectors, rows] of [
      [b.n, b.rows],
      [0, 0],
    ]) {
      let m;
      try {
        m = build({ ...base, diameter: D, sectors, rows });
      } catch {
        continue;
      }
      if (m.plates.length <= plates)
        return { diameter: D, sectors: m.layout.n, rows: m.layout.rows, plates: m.plates.length };
    }
  }
  throw Error(`No dish of ${minD} mm or more fits ${plates} ${plates === 1 ? 'plate' : 'plates'} once built.`);
}
