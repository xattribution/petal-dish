// The largest dish that prints on a given number of plates. Apart from plan.js because it checks its answer with a full
// build, which itself starts from the plan.
import { defaults, limits, validate } from './core/params.js';
import { packAll } from './core/mesh.js';
import { fewerPlates, petalFootprints, estimatePlates, plan } from './dish/plan.js';
import { build } from './build.js';
import { legCount } from './feed/leg-size.js';
// Largest dish whose kit packs onto `plates` beds, with any petal count and rings and every other setting as given.
// Estimates get close: a binary search on the diameter in 5 mm steps over the petals' coarse footprints on the packer's own
// grid, the hub, and accessories, at first those of the model on screen, `extras`. Real builds then settle it. Each one
// also gives the estimates accessories of the right size, and once one size fits and a larger one does not, the search
// closes in between them: the answer fits, and 5 mm more does not. `progress(text)` reports each step.
// Returns {diameter, sectors, rows, plates}.
export function largestDish(input, plates, extras = [], progress = () => {}) {
  const base = validate({ ...defaults, ...input, sectors: 0, rows: 0, packPlates: 1 }),
    [minD, maxD] = limits.diameter,
    printable = (parts) => parts.filter((x) => x.printIncluded !== false),
    footprints = new Map(),
    count = (n) => `${n} ${n === 1 ? 'plate' : 'plates'}`;
  let latest = printable(extras);
  // They come from a dish with another number of petals, perhaps, and so with another number of legs.
  const accessories = (p, n) => {
    const legs = latest.find((x) => x.id === 'feed-leg' || x.id === 'feed-leg-hook')?.qty;
    return legs && legs !== legCount(p, n)
      ? latest.map((x) => (x.id.startsWith('feed-leg') ? { ...x, qty: (x.qty / legs) * legCount(p, n) } : x))
      : latest;
  };
  const footprintsAt = (p, n, rows) => {
    const key = [p.diameter, n, rows].join();
    if (!footprints.has(key))
      footprints.set(key, petalFootprints({ ...p, resolution: Math.max(p.resolution, 12) }, n, rows));
    return footprints.get(key);
  };
  // The layouts of a size with the plates each is estimated to take, the best first. With `one` it stops at the first that
  // fits: that settles whether a size does.
  const layouts = (D, one) => {
    const p = validate({ ...base, diameter: D }),
      found = [];
    let pick = null;
    if (Math.min(p.bedX, p.bedY) - 2 * p.margin < 120) return found;
    for (let rows = 1; rows <= 8; rows++) {
      for (const n of [6, 8, 10, 12, 14, 16]) {
        const fp = footprintsAt(p, n, rows);
        if (!fp) continue;
        const layout = { n, rows, plates: estimatePlates(p, n, fp, undefined, accessories(p, n), plates) };
        if (one && layout.plates <= plates) return [layout];
        found.push(layout);
        if (!pick || fewerPlates(layout, pick) < 0) pick = layout;
      }
      if (pick && rows >= pick.rows + 1) break;
    }
    return found.sort(fewerPlates);
  };
  // A size this design cannot be built at does not fit either.
  let refused = null;
  const fits = (D) => {
    let b = null;
    try {
      [b = null] = layouts(D, true);
    } catch (e) {
      refused ??= e;
    }
    progress(`${D} mm: ${b ? count(b.plates) : 'no layout'}`);
    return Boolean(b && b.plates <= plates);
  };
  const middle = (lo, hi) => Math.round((lo + hi) / 10) * 5;
  // The largest size up to `hi` that fits by the estimate, given that `lo` does.
  const largest = (lo, hi) => {
    if (fits(hi)) return hi;
    while (hi - lo > 5) {
      const mid = middle(lo, hi);
      if (fits(mid)) lo = mid;
      else hi = mid;
    }
    return lo;
  };
  let hit = null, // the largest dish that was built and fits
    built = false, // whether the last size tried could be built at all, on however many plates
    problem = null; // else why not
  // A real build: every part, real meshes, the full packer. The layouts that fit by the estimate first, at most three, then
  // the one that fitted last, the one on screen, and the one the app picks by itself.
  const attempt = (D) => {
    const tried = new Set(),
      likely = (sorted(D) ?? []).filter((x, i) => !i || x.plates <= plates).slice(0, 3);
    built = false;
    problem = null;
    for (const layout of [
      ...likely,
      hit && { n: hit.sectors, rows: hit.rows },
      input.sectors && input.rows && { n: input.sectors, rows: input.rows },
      'plan',
    ].filter(Boolean))
      try {
        const { n, rows } = layout === 'plan' ? plan({ ...base, diameter: D }) : layout,
          name = `${n} petals × ${rows} ${rows === 1 ? 'ring' : 'rings'}`;
        if (tried.has(name)) continue;
        tried.add(name);
        progress(`Checking ${D} mm with ${name}`);
        const m = build({ ...base, diameter: D, sectors: n, rows });
        built = true;
        latest = printable(m.parts.filter((x) => x.kind !== 'panel' && x.kind !== 'hub'));
        if (m.plates.length <= plates) return { diameter: D, sectors: n, rows, plates: m.plates.length };
      } catch (e) {
        problem = e; // this layout cannot be built at this size
      }
    return null;
  };
  const sorted = (D) => {
    try {
      return layouts(D);
    } catch {
      return null;
    }
  };
  // The dish on screen first: if it fits, the answer is that or a larger one.
  hit = attempt(base.diameter);
  // Some designs (a second reflector, a polarizer disc) need more than the smallest dish: start where they begin to work.
  let least = hit?.diameter ?? minD,
    ok = Boolean(hit) || fits(least);
  const tooSmall = refused;
  while (!ok && refused && least < maxD) {
    refused = null;
    least += 5;
    ok = fits(least);
  }
  if (!ok && refused) throw tooSmall;
  // The accessories on screen may be those of a much larger dish: a real build decides. And a size may look possible to the
  // estimate and not build: then the smallest that does is what counts.
  // A printer too small for any petal is not helped by a larger dish.
  const larger = () => !built && !/^bed/.test(problem?.field ?? '');
  while (!ok && !(hit = attempt(least)) && larger() && least < maxD) least += 5;
  if (!ok && !hit) {
    if (!built) throw problem;
    const own = packAll(latest, base).length;
    throw Error(
      `Even a ${least} mm dish needs more than ${count(plates)} on this printer with these settings${own ? `; the accessories alone take ${own}` : ''}.`,
    );
  }
  let low = least,
    high = maxD + 5, // too large, once a build has failed there
    failed = false,
    step = 5,
    down = 5;
  for (let D = largest(least, maxD); ;) {
    const found = attempt(D);
    if (found) {
      hit = found;
      low = D;
    } else if (!hit && larger() && D <= least && least + 5 < high) {
      D = least += 5; // too small to be built: go up to the first size that can be
      continue;
    } else {
      high = D;
      failed = true;
    }
    if (hit ? high - low <= 5 : high <= least) break;
    if (hit && failed) D = middle(low, high);
    else if (hit) {
      // the estimates may count a plate too many: a real build of the next size decides
      D = Math.max(largest(low, maxD), Math.min(low + step, maxD));
      step *= 2;
    } else {
      // they count one too few: go down in growing steps, then close in from below as above
      D = fits(least) && high - down > least ? largest(least, high - down) : least;
      down *= 2;
    }
  }
  if (hit) return hit;
  if (!built) throw problem;
  throw Error(`No dish of ${least} mm or more fits ${count(plates)} once built.`);
}
