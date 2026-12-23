// Segmentation: how many petals and rings a dish is split into for a given printer, from quick footprints first and the
// real petals where it is close.
import { limits, validate } from '../core/params.js';
import { SettingError } from '../core/setting-error.js';
import { bounds, patch, countPlates, gapOf, packCell } from '../core/mesh.js';
import { solidScope, solid } from '../core/solid.js';
import { legsFitPetals } from '../feed/leg-size.js';
import { backZ, rootBottom, rowBounds } from './datums.js';
import { screwRoom } from './flange.js';
import { rimBack } from './stiffeners.js';
import { printZ, sidePrint, withSupport, chooseBed } from './orient.js';
import { cutRing, panelSolid, meshedPanel } from './petal.js';
import { dishPart } from './memo.js';
const PI = Math.PI,
  TAU = 2 * PI;
// Segmentation. Automatic petal count and rings weigh print plates against pieces (segmentGoal 1, the default), or take
// the largest petals that fit the bed (segmentGoal 0: fewest pieces and seams).
const PETALS = [6, 8, 10, 12, 14, 16],
  RINGS = [1, 2, 3, 4, 5, 6, 7, 8];
// The layouts the settings allow, fewest pieces first; for the same count, fewer rings.
const candidates = (p) =>
  (p.rows ? [p.rows] : RINGS)
    .flatMap((rows) => (p.sectors ? [p.sectors] : PETALS).map((n) => ({ n, rows })))
    .sort((x, y) => x.n * x.rows - y.n * y.rows || x.rows - y.rows);
// What a flange needs for its bolts and tools: the depth of a ring, and the width of a petal where two rings meet.
const MIN_RING = 66,
  minJoint = (p) => (p.staggerRings ? 36 : 62);
const ringDepth = (p, n, rows) => (p.diameter / 2 - 45 / Math.cos(PI / n)) / rows,
  jointWidth = (p, n, b) => 2 * b * Math.tan(PI / n / (p.staggerRings ? 2 : 1)),
  usable = (p) => [p.bedX - 2 * p.margin, p.bedY - 2 * p.margin, p.bedZ - 2];
// Why a layout cannot be built, or its seams cannot lie on the bed at any angle; null if neither.
//   legs: the feed's legs cannot stand evenly on it     ring: its rings are too short     joint: too narrow where rings meet
//   seam: a seam is longer than the bed's diagonal     screw: a petal is too narrow to put in a printed screw
function layoutLimit(p, n, rows) {
  if (p.feedMode && !legsFitPetals(p, n)) return { why: 'legs' };
  const ring = ringDepth(p, n, rows);
  if (ring < MIN_RING) return { why: 'ring', size: ring };
  for (let j = 0; j < rows; j++) {
    const [a, b] = rowBounds(p, n, rows, j),
      seam = Math.min(p.diameter / 2, b / Math.cos(PI / n)) - a;
    if (seam > Math.hypot(...usable(p).slice(0, 2))) return { why: 'seam', size: seam };
    if (j < rows - 1 && jointWidth(p, n, b) < minJoint(p)) return { why: 'joint', size: jointWidth(p, n, b) };
  }
  const { families, joints } = p.connections ?? {};
  if (
    (families?.radial?.seamJoint ?? p.seamJoint) === 5 ||
    Object.values(joints ?? {}).some((choice) => choice.seamJoint === 5)
  ) {
    const { first, fits, why } = screwRoom(p, n, rows);
    if (!fits) return { why: 'screw', size: first, ring: why === 'ring' };
  }
  return null;
}
// The rear of a petal as the packer needs to see it: the shell, deepest along the edges that carry a flange or the rim
// band and at the root boss, each sloping back to the shell within EDGE mm. The petals of a nested stack touch there, so
// a plain slab as deep as the flanges would claim more plates than the real petals take.
const EDGE = 12;
function outlineBack(p, n, rows, j) {
  const h = PI / n,
    R = p.diameter / 2,
    [a, b] = rowBounds(p, n, rows, j),
    band = rimBack(p),
    flange = !p.seamJoint && n > 8 ? 14 : 17,
    normals = (p.staggerRings ? [-h / 2, h / 2] : [0]).map((t) => [Math.cos(t), Math.sin(t)]);
  return (x, y) => {
    const back = backZ(x, y, p);
    // the root boss, up to where the flanges start
    if (j === 0 && Math.hypot(x, y) < 63) return Math.min(back, rootBottom(p));
    const along = Math.max(...normals.map(([c, s]) => c * x + s * y)),
      near = (distance, depth) => depth * Math.min(1, Math.max(0, 1 - distance / EDGE)),
      deep = Math.max(
        near(x * Math.sin(h) - Math.abs(y) * Math.cos(h), flange),
        j > 0 ? near(along - a, flange) : 0,
        j < rows - 1 ? near(b - along, flange) : near(R - Math.hypot(x, y), band),
      );
    return back - deep;
  };
}
// Ring j's petal as a quick outline, side-printed but not yet turned to fit the bed.
function outline(p, n, rows, j) {
  const [a, b] = rowBounds(p, n, rows, j),
    h = PI / n,
    spec = {
      r0: Math.max(1, a - 2),
      r1: Math.min(p.diameter / 2, b / Math.cos(h)),
      a0: -h,
      a1: h,
      backFn: outlineBack(p, n, rows, j),
    };
  const mesh = solidScope(() => withSupport(p, n, rows, j, cutRing(solid(patch(spec, p)), p, n, a, b).rawMesh()));
  return sidePrint(mesh, n, printZ(p));
}
// Each ring's outline on the bed; null where the layout cannot be built or does not fit.
export function petalFootprints(p, n, rows) {
  if (layoutLimit(p, n, rows)) return null;
  const result = [];
  for (let j = 0; j < rows; j++) {
    const choice = chooseBed(outline(p, n, rows, j), p);
    if (!choice) return null;
    result.push(choice);
  }
  return result;
}
// A round part, as the packer sees it: the hub, or the plate and the cap of a clamped one.
const disc = (name, r, height) => {
  const k = 32,
    v = [],
    f = [];
  for (let i = 0; i < k; i++) {
    const a = (i * TAU) / k;
    v.push([r * Math.cos(a), r * Math.sin(a), 0], [r * Math.cos(a), r * Math.sin(a), height]);
  }
  for (let i = 0; i < k; i++) {
    const j = (i + 1) % k;
    f.push([2 * i, 2 * j, 2 * j + 1], [2 * i, 2 * j + 1, 2 * i + 1]);
    if (i > 0 && i < k - 1) f.push([0, 2 * j, 2 * i], [1, 2 * i + 1, 2 * j + 1]);
  }
  return { name, output: { v, f }, dim: [2 * r, 2 * r, height], qty: 1, kind: 'hub' };
};
const HUB = [disc('hub', 60, 16)],
  CLAMPED_HUB = [disc('hub', 60, 6), disc('hub-cap', 47, 10)];
// `extras`: other printed parts to pack with them (accessories); each plastic gets beds of its own, as packAll does.
// `enough`: how many plates there are, for whoever only asks whether they do; then the count may be too high beyond that.
export function estimatePlates(p, n, footprints, cell, extras = [], enough = 0) {
  const parts = [
    ...(p.hubClamp ? CLAMPED_HUB : HUB),
    ...footprints.map((c, j) => ({
      name: 'petal ' + (j + 1),
      output: c.mesh,
      dim: c.dim,
      qty: n,
      kind: 'panel',
      row: j,
    })),
    ...extras,
  ];
  return countPlates(parts, p, cell, enough);
}
// The real petals (flanges, root boss, ring flanges) of a layout on the bed, null where one does not fit. Built once per
// layout and kept (dishPart), so build() reuses the winner's meshes.
function realPetals(p) {
  const memo = new Map();
  return (n, rows) => {
    const k = n + ':' + rows;
    if (!memo.has(k))
      memo.set(
        k,
        Array.from({ length: rows }, (_, j) => {
          const { mesh } = p.connections
            ? { mesh: solidScope(() => panelSolid(p, n, rows, j).body.rawMesh()) }
            : dishPart(p, `panel:${j}:${n}:${rows}`, () => meshedPanel(p, n, rows, j));
          return chooseBed(sidePrint(withSupport(p, n, rows, j, mesh), n, printZ(p)), p);
        }),
      );
    const petals = memo.get(k);
    return petals.every(Boolean) ? petals : null;
  };
}
// The layout with the fewest pieces. An outline within 15 mm of the bed's limits is checked with the real petals.
function fewestPieces(p, real) {
  const near = (c) => c.dim.some((x, k) => x > usable(p)[k] - 15);
  return candidates(p).find(({ n, rows }) => {
    const outlines = petalFootprints(p, n, rows);
    return outlines && (!outlines.some(near) || real(n, rows));
  });
}
// How much work the pieces of a layout are. 8 petals count for less than 6: they stand lower (their height on the bed is
// the chord of one petal), so they sway less, lean at most 45°, and each has its center of mass over its foot. From 10
// petals on the upper flange needs a gusset and more bolts, a tenth more plastic for the whole dish.
const effort = ({ n, rows }) => (n === 6 ? 9.2 : n < 10 ? n : 1.1 * n) * rows;
// Which of two layouts to print: plates times pieces, so twice the pieces have to halve the plates. Every petal more is
// a seam in the reflector and a row of bolts: at 600 mm on a 220 mm bed, 24 petals would save one plate of six over 16
// and take 132 screws instead of 80. For the same product, fewer plates.
export const better = (x, y) => x.plates * effort(x) - y.plates * effort(y) || x.plates - y.plates || x.rows - y.rows;
// For the largest dish on a given number of plates only the plates count.
export const fewerPlates = (x, y) => x.plates - y.plates || effort(x) - effort(y) || x.rows - y.rows;
// The best layout by plates and pieces: ranked on coarse outlines and a 2 mm packing grid, the close ones again on the
// packer's own grid, then checked with the real petals, best first, until no other layout is estimated to beat the one in
// hand. Layouts with more than 3 times the pieces of the simplest one, or more than one ring beyond it, are left out.
function leastPlates(p, real) {
  const coarse = { ...p, resolution: Math.max(p.resolution, 12) },
    ranked = [];
  for (const { n, rows } of candidates(p)) {
    if (ranked.length && (n * rows > 3 * ranked[0].n * ranked[0].rows || rows > ranked[0].rows + 1)) continue;
    const outlines = petalFootprints(coarse, n, rows);
    if (outlines) ranked.push({ n, rows, outlines, plates: estimatePlates(p, n, outlines, 2) });
  }
  // close: would win if the finer grid saved it a plate
  const best = Math.min(...ranked.map((c) => c.plates * effort(c))),
    close = (c) => (c.plates - 1) * effort(c) <= best,
    refined = ranked.filter(close).map((c) => ({ ...c, plates: estimatePlates(p, c.n, c.outlines) }));
  let pick = null;
  for (const c of [...refined.sort(better), ...ranked.filter((c) => !close(c)).sort(better)]) {
    // An outline is a little larger than its petal and claims a plate too many now and then. One that would win with a
    // plate less is worth its real petals if its outlines, a little closer together, save that plate.
    if (pick && better(c, pick) >= 0) {
      if (better({ ...c, plates: c.plates - 1 }, pick) >= 0) continue;
      const closer = { ...p, plateGap: Math.max(0, gapOf(p) - 2 * packCell(p)) };
      if (better({ ...c, plates: estimatePlates(closer, c.n, c.outlines) }, pick) >= 0) continue;
    }
    const petals = real(c.n, c.rows);
    if (!petals) continue;
    const checked = { ...c, plates: estimatePlates(p, c.n, petals) };
    if (!pick || better(checked, pick) < 0) pick = checked;
  }
  return pick;
}
export function plan(p) {
  validate(p);
  const [x, y] = usable(p);
  if (Math.min(x, y) < 120)
    throw new SettingError(
      `The hub is 120 mm across and this printer has ${Math.min(x, y)} mm to use between the bed margins. Use a larger print volume or a smaller margin.`,
      x < y ? 'bedX' : 'bedY',
    );
  const real = realPetals(p),
    automatic = !(p.sectors && p.rows),
    layout = (automatic && p.segmentGoal === 1 && leastPlates(p, real)) || fewestPieces(p, real);
  if (!layout) throw noLayout(p);
  return { n: layout.n, rows: layout.rows };
}
// What to tell the person when no layout fits: what stands in the way in the layout that comes closest, and the first of a
// few changes that leads to a layout that fits.
function noLayout(p) {
  // a coarse mesh is enough to tell, and twenty layouts may have to be tried
  const works = (change) => {
      const q = { ...p, resolution: Math.max(p.resolution, 12), ...change };
      return Boolean(fewestPieces(q, realPetals(q)));
    },
    automatic = (names) => Object.fromEntries(names.map((k) => [k, 0])),
    set = ['rows', 'sectors'].filter((k) => p[k]),
    words = { rows: 'rings', sectors: 'petals', feedLegs: 'number of legs' };
  // the legs are to blame wherever the dish alone would fit
  if (p.feedMode && works({ feedMode: 0 })) {
    const name = [...(p.feedLegs ? ['feedLegs'] : []), ...set].find((k) => works({ [k]: 0 }));
    return new SettingError(
      `No layout that fits this printer has room for the feed's legs. ${p.feedLegs ? `The petal count must be a multiple of the ${p.feedLegs} legs` : 'Legs need 6, 8, 12 or 16 petals'}. ${name ? `Set the ${words[name]} to Automatic.` : 'Use a larger print volume or a smaller dish.'}`,
      name || 'feedMode',
      name ? { [name]: 0 } : null,
    );
  }
  const tried = candidates(p).map((c) => ({ ...c, ...(layoutLimit(p, c.n, c.rows) || { why: 'bed' }) })),
    why = ['bed', 'seam', 'screw', 'joint', 'ring', 'legs'].find((k) => tried.some((c) => c.why === k)),
    // for petals that do not fit the printer: of the outer petal's height and its length, the one that is further off
    [bedX, bedY, bedZ] = usable(p),
    excess = (c) =>
      Math.max(
        (p.diameter * Math.sin(PI / c.n)) / bedZ,
        (p.diameter / 2 - rowBounds(p, c.n, c.rows, c.rows - 1)[0]) / Math.hypot(bedX, bedY),
      ),
    { n, rows, size, ring } = tried.filter((c) => c.why === why).sort((x, y) => excess(x) - excess(y))[0],
    mm = (v) => `${Math.round(v)} mm`,
    layout = `${n} petals and ${rows} ${rows === 1 ? 'ring' : 'rings'}`,
    even = set.length === 2 ? 'With' : 'Even with';
  let reason,
    limit = 'bedX';
  if (why === 'ring')
    reason = `${rows} rings are too many for a ${p.diameter} mm dish: each would be ${mm(size)} deep, and flanges, bolts and tools need ${MIN_RING} mm.`;
  else if (why === 'joint')
    reason = `With ${layout} the seam between two rings is ${Math.floor(size * 10) / 10} mm wide, and its flange and fasteners need ${minJoint(p)} mm.`;
  else if (why === 'screw')
    reason = ring
      ? `With ${layout} a petal is so short that the threads of the seam between two rings stand in the way of the printed screw beside them.`
      : `With ${n} petals each is so narrow that a printed screw can only be put in from ${mm(size)} off the middle outward, too far for a ${p.diameter} mm dish.`;
  else if (why === 'seam')
    reason = `${even} ${layout} a seam is ${mm(size)} long. The longest that fits on this print bed is ${mm(Math.hypot(bedX, bedY))}.`;
  else if (why === 'bed') {
    // (the real petals are a little larger than their outlines, so all the outlines may fit: then the outer one is named)
    const outlines = Array.from({ length: rows }, (_, j) => outline(p, n, rows, j)),
      over = bounds(outlines.filter((m) => !chooseBed(m, p)).at(-1) || outlines.at(-1)).size;
    if (over[2] > bedZ) limit = 'bedZ';
    reason = `${even} ${layout} a petal is ${mm(over[0])} long, ${mm(over[1])} deep and ${mm(over[2])} high on the bed. This printer has ${bedX} × ${bedY} × ${mm(bedZ)} to use.`;
  } else reason = "The feed's legs find no place on this layout.";
  const change = [...set.map((k) => [k]), ...(set.length === 2 ? [set] : [])].map(automatic).find(works);
  if (change)
    return new SettingError(
      `${reason} Set the ${Object.keys(change)
        .map((k) => words[k])
        .join(' and ')} to Automatic.`,
      Object.keys(change)[0],
      change,
    );
  // in 50 mm steps: near enough for a suggestion
  let diameter = Math.ceil(p.diameter / 50) * 50 - 50;
  while (diameter >= limits.diameter[0] && !works({ diameter })) diameter -= 50;
  return diameter >= limits.diameter[0]
    ? new SettingError(`${reason} Use a larger print volume, or a ${diameter} mm dish.`, 'diameter', { diameter })
    : new SettingError(`${reason} Use a larger print volume.`, limit);
}
