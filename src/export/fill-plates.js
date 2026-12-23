// Plates filled by outline. packParts sees every part as a rectangle, so a leg that lies across the bed, a round hub or a
// slanted petal leaves room it does not use. Here the petals stay where they stand and everything else is laid out again
// by its real outline, the longest part first, for as long as that saves a plate.
import { EPS, PACK, footprint, gapOf, origin, packCell, usable } from './footprint.js';

// Spots are tried every STEP cells.
const STEP = 2,
  // from this size (mm) a part is worth more than the first free spot; a long one is also tried at every 15°
  BIG = 80,
  LONG = 1.6;
const isPetal = (x) => x.part.kind === 'panel',
  sides = ({ part }) => [Math.max(part.dim[0], part.dim[1]), Math.min(part.dim[0], part.dim[1])],
  length = (x) => Math.hypot(...sides(x));

// What is taken on one plate, per height band, with sums along each row so that a run of cells is looked up at once. A
// frame of `m` cells around the bed is taken too, beyond the half gap that a part at the edge may reach over it.
class Plate {
  constructor(placements, p, bands) {
    const c = packCell(p),
      { W, H } = usable(p),
      r = Math.ceil(gapOf(p) / 2 / c - EPS);
    Object.assign(this, { p, c, W, H, bands, placements: [], m: r + STEP + 1, changes: 0, free: new Map() });
    this.w = Math.floor(W / c + EPS) + 2 * this.m;
    this.h = Math.floor(H / c + EPS) + 2 * this.m;
    const { w, h } = this,
      edge = STEP + 1;
    this.taken = Array.from({ length: bands }, () => new Uint8Array(w * h));
    this.sums = Array.from({ length: bands }, () => new Int32Array((w + 1) * h));
    for (let k = 0; k < bands; k++)
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++)
          if (x < edge || y < edge || x >= w - edge || y >= h - edge) this.taken[k][y * w + x] = 1;
        this.sumRow(k, y);
      }
    for (const x of placements) this.add(x, ...origin(this.print(x.part, x.yaw), x.x, x.y, W, H));
  }
  print(part, yaw) {
    return footprint(part.output, yaw, this.c, gapOf(this.p));
  }
  sumRow(k, y) {
    const { w } = this,
      s = this.sums[k];
    let n = 0;
    for (let x = 0; x < w; x++) {
      s[y * (w + 1) + x] = n;
      n += this.taken[k][y * w + x];
    }
    s[y * (w + 1) + w] = n;
  }
  add(placement, ox, oy) {
    const { w, h, m } = this,
      fp = this.print(placement.part, placement.yaw);
    for (let k = 0; k < Math.min(this.bands, fp.nb); k++)
      fp.rows[k].forEach((runs, j) => {
        const y = oy + j + m;
        if (!runs || y < 0 || y >= h) return;
        for (let i = 0; i < runs.length; i += 2)
          this.taken[k].fill(
            1,
            y * w + Math.max(0, runs[i] + ox + m),
            y * w + Math.min(w - 1, runs[i + 1] + ox + m) + 1,
          );
        this.sumRow(k, y);
      });
    this.placements.push(placement);
    this.changes++;
  }
  // Whether a footprint with its cell origin at (ox, oy) meets anything.
  hits(fp, ox, oy) {
    const { w, h, m } = this;
    for (let k = 0; k < Math.min(this.bands, fp.nb); k++)
      for (let j = 0; j < fp.ny; j++) {
        const runs = fp.rows[k][j],
          y = oy + j + m;
        if (!runs) continue;
        if (y < 0 || y >= h) return true;
        for (let i = 0; i < runs.length; i += 2) {
          const row = y * (w + 1),
            a = Math.max(0, runs[i] + ox + m),
            b = Math.min(w - 1, runs[i + 1] + ox + m);
          if (this.sums[k][row + b + 1] > this.sums[k][row + a]) return true;
        }
      }
    return false;
  }
  // How many cells a footprint would touch if it were pushed STEP cells to each side: how snugly it stands there.
  touches(fp, ox, oy) {
    const { w, h, m } = this;
    let n = 0;
    for (const [dx, dy] of [
      [-STEP, 0],
      [STEP, 0],
      [0, -STEP],
      [0, STEP],
    ])
      for (let k = 0; k < Math.min(this.bands, fp.nb); k++)
        for (let j = 0; j < fp.ny; j++) {
          const runs = fp.rows[k][j],
            y = oy + j + dy + m;
          if (!runs || y < 0 || y >= h) continue;
          for (let i = 0; i < runs.length; i += 2) {
            const row = y * (w + 1),
              a = Math.max(0, runs[i] + ox + dx + m),
              b = Math.min(w - 1, runs[i + 1] + ox + dx + m);
            if (b >= a) n += this.sums[k][row + b + 1] - this.sums[k][row + a];
          }
        }
    return n;
  }
  // The free spots of a part at one rotation, as [x, y, …] in cells from the corner of the bed. A plate only gets fuller, so
  // the spots of the last call are all that has to be looked at again.
  spots(part, yaw, fp) {
    if (!this.free.has(part)) this.free.set(part, new Map());
    const byYaw = this.free.get(part),
      { size } = fp.b;
    let known = byYaw.get(yaw);
    if (!known) {
      const grid = (room) => {
          const last = Math.floor(room / this.c + EPS),
            at = [];
          for (let q = 0; q < last; q += STEP) at.push(q);
          return [...at, last];
        },
        all = [];
      if (size[0] <= this.W + EPS && size[1] <= this.H + EPS)
        for (const x of grid(this.W - size[0])) for (const y of grid(this.H - size[1])) all.push(x, y);
      byYaw.set(yaw, (known = { all, changes: -1 }));
    }
    if (known.changes !== this.changes) {
      const left = [];
      for (let i = 0; i < known.all.length; i += 2)
        if (!this.hits(fp, known.all[i] - fp.r, known.all[i + 1] - fp.r)) left.push(known.all[i], known.all[i + 1]);
      Object.assign(known, { all: left, changes: this.changes });
    }
    return known.all;
  }
  // A part as wide turned by 45° as it is straight: turning it wins no room.
  isRound(part) {
    const [a, b] = [0, 45].map((yaw) => this.print(part, yaw).b.size);
    return Math.abs(a[0] - b[0]) < this.c && Math.abs(a[1] - b[1]) < this.c;
  }
  // The best free spot for a part, or null. Small parts stand in the first column with room. Long ones lie one behind the
  // other from the corner at (0, 0), all across the same diagonal, so that legs nest. Others go where they touch most.
  best(x) {
    const [long, short] = sides(x),
      isBig = long > BIG,
      isLong = isBig && long > LONG * short,
      turns = isLong ? 24 : isBig ? (this.isRound(x.part) ? 1 : 8) : 2;
    let best = null;
    for (let i = 0; i < turns; i++) {
      const yaw = (i * (isBig ? 360 : 180)) / turns,
        fp = this.print(x.part, yaw),
        spots = isBig && !isLong ? corners(this.spots(x.part, yaw, fp)) : this.spots(x.part, yaw, fp),
        reach = isLong ? farthest(fp) : 0;
      for (let k = 0; k < spots.length; k += 2) {
        const X = spots[k],
          Y = spots[k + 1],
          score = !isBig
            ? -1000 * (X + fp.nx) - Y
            : isLong
              ? -(reach + X + Y)
              : this.touches(fp, X - fp.r, Y - fp.r) - 0.001 * (X + Y);
        if (!best || score > best.score) best = { score, yaw, fp, X, Y };
        if (!isBig) break; // the spots come column by column
      }
    }
    return best;
  }
  put(x) {
    const at = this.best(x);
    if (!at) return false;
    const { c, W, H } = this,
      { min, size } = at.fp.b;
    this.add(
      {
        ...x,
        yaw: at.yaw,
        x: at.X * c - W / 2 - min[0],
        y: at.Y * c - H / 2 - min[1],
        bounds: [at.X * c, at.Y * c, size[0], size[1]],
      },
      at.X - at.fp.r,
      at.Y - at.fp.r,
    );
    return true;
  }
}
// Of a part's free spots, those from which it cannot move on to one side and neither up or down: it touches most there.
function corners(spots) {
  const key = (x, y) => 65536 * x + y,
    free = new Set(),
    found = [];
  for (let i = 0; i < spots.length; i += 2) free.add(key(spots[i], spots[i + 1]));
  for (let i = 0; i < spots.length; i += 2) {
    const [x, y] = [spots[i], spots[i + 1]];
    if (
      !(free.has(key(x - STEP, y)) && free.has(key(x + STEP, y))) &&
      !(free.has(key(x, y - STEP)) && free.has(key(x, y + STEP)))
    )
      found.push(x, y);
  }
  return found;
}
// How far a footprint reaches along the diagonal from its own corner (cells).
const farthest = (fp) =>
  Math.max(...fp.rows.flatMap((band) => band.map((runs, j) => (runs ? runs[runs.length - 1] + j : -Infinity))));

// Everything but the petals laid out again on fewer than `limit` plates, or null.
function layOut(petals, loose, p, limit) {
  const bands = Math.max(...loose.map((x) => Math.ceil(x.part.dim[2] / PACK.band))),
    plates = petals.map((placements) => new Plate(placements, p, bands));
  for (const x of loose) {
    if (plates.some((plate) => plate.put(x))) continue;
    if (plates.length + 1 >= limit) return null;
    plates.push(new Plate([], p, bands));
    if (!plates.at(-1).put(x)) return null;
  }
  return plates.map(({ placements }) => ({ placements }));
}

// A change that leaves the parts alone (the pose of the mount, a price) asks for the same plates again.
const kept = new Map(),
  KEEP = 8;
const print = (part) => {
  let h = 2166136261;
  for (const q of part.output.v) for (const s of q) h = Math.imul(h ^ Math.round(s * 1000), 16777619);
  return [part.name, part.kind, part.output.v.length, h].join(':');
};

export const holdsPetal = (plate) => plate.placements.some(isPetal);
// The plates of one plastic, on fewer beds where that is possible; with `enough`, on that many or as they are.
export function fillPlates(plates, p, enough = 0) {
  const petals = plates.map((plate) => plate.placements.filter(isPetal)).filter((x) => x.length),
    loose = plates.flatMap((plate) => plate.placements.filter((x) => !isPetal(x)));
  if (plates.length < 2 || plates.length === petals.length || !loose.length) return plates;
  const parts = [...new Set(plates.flatMap((plate) => plate.placements.map((x) => x.part)))],
    key = JSON.stringify([
      [p.bedX, p.bedY, p.margin, gapOf(p), enough],
      parts.map(print),
      plates.map((plate) => plate.placements.map((x) => [parts.indexOf(x.part), x.x, x.y, x.yaw])),
    ]);
  if (!kept.has(key)) {
    loose.sort((a, b) => length(b) - length(a) || (a.part.name < b.part.name ? -1 : a.part.name > b.part.name ? 1 : 0));
    let best = enough ? layOut(petals, loose, p, enough + 1) : null;
    while (!enough) {
      const next = layOut(petals, loose, p, (best ?? plates).length);
      if (!next) break;
      best = next;
      if (best.length === petals.length) break;
    }
    if (kept.size >= KEEP) kept.delete(kept.keys().next().value);
    kept.set(
      key,
      best?.map((plate) => plate.placements.map(({ part, ...x }) => ({ ...x, part: parts.indexOf(part) }))),
    );
  }
  const found = kept.get(key);
  return found
    ? found.map((placements) => ({ placements: placements.map((x) => ({ ...x, part: parts[x.part] })) }))
    : plates;
}
