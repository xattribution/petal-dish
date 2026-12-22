// Wedge keys on the assembled dish: their printed parts, and which way round each set goes in, or the thumb-screw option
// where none fits. The solids themselves are in wedge-key.js.
import { SettingError } from '../core/setting-error.js';
import { WEDGE } from '../core/params.js';
import { printMesh } from '../core/mesh.js';
import { solidScope, solid } from '../core/solid.js';
import { affine, rz } from '../core/scene.js';
import { keySolid, wedgeSolid, keeperSolid, thumbNutSolid, PRINT as WEDGE_PRINT } from './wedge-key.js';
import { chooseBed } from './orient.js';
// Wedge keys: a T-key and a wedge per station (plus spares by the lever rule), shown installed. A set that would hit a
// neighbouring flange (ring junctions) is turned end for end; where neither way fits, the station takes the thumb-screw
// option (M4 x 20 through a printed drift keeper into a printed thumb nut), whose two printed parts are always in the kit
// with two spare sets. The thumb screws go in after all wedge sets; a set of another seam in the way of one is turned end
// for end, or becomes a thumb screw as well. Parts are Y-symmetric about the slot centre, so the local map also cancels a
// left-handed frame.
export const WEDGE_PARTS = [
  ['key', 'Wedge key \u00b7 T-key', () => keySolid(), WEDGE_PRINT.key],
  ['wedge', 'Wedge key \u00b7 1:12 wedge', () => wedgeSolid(), WEDGE_PRINT.wedge],
  ['keeper', 'Thumb-screw option \u00b7 drift keeper', keeperSolid, WEDGE_PRINT.keeper],
  ['thumb-nut', 'Thumb-screw option \u00b7 \u00d812 thumb nut', thumbNutSolid, WEDGE_PRINT.nut],
];
function wedgeParts(p, parts) {
  const existing = parts.filter((x) => x.kind === 'wedge');
  if (existing.length) return existing;
  return WEDGE_PARTS.map(([key, name, make, orient]) => {
    const solidPart = make(),
      mesh = solidPart.mesh(),
      choice = chooseBed(printMesh({ v: mesh.v.map(orient), f: mesh.f }), p);
    if (!choice) throw new SettingError(name + ' does not fit the print volume.', 'bedX');
    const part = {
      id: 'wedge-key-' + key,
      name,
      mesh,
      print: choice.mesh,
      output: choice.mesh,
      dim: choice.dim,
      qty: 0,
      kind: 'wedge',
      row: -1,
      spec: {
        material: key === 'wedge' ? 'PETG, PCTG or ASA (not a carbon-filled grade)' : 'PETG, PCTG or ASA',
        slot_mm: [WEDGE.slotU, WEDGE.slotY],
        clearance_mm: WEDGE.clear,
        taper: '1:' + WEDGE.taper,
      },
      angle: 90,
      bedRotation: choice.yaw,
      supportMeshes: [],
    };
    parts.push(part);
    return part;
  });
}
export function placeWedges(m, list) {
  const { p, parts, instances } = m,
    panels = instances.filter((i) => i.part.kind === 'panel'),
    [key, wedge, keeper, nut] = wedgeParts(p, parts),
    yc = WEDGE.yc,
    tr = WEDGE.travel;
  // Each set is probed with the wedge `travel` mm either side of its seated place (print tolerance, seating), against the
  // assembled petals and against the other sets: on a seam, sets whose wedges point the same way need about 33 mm, pad to
  // pad 30 mm, tip to tip 37 mm. Along each seam the orientations are chosen together (fewest thumb-screw stations, then
  // fewest turned sets); a station where no orientation fits takes the thumb-screw option.
  const W0 = solid(wedge.mesh),
    env = [-tr, tr]
      .map((du) => W0.transform((q) => [q[0], q[1], q[2] + du]))
      .reduce((a, b) => a.union(b))
      .union(solid(key.mesh)),
    screw = solid(keeper.mesh).union(solid(nut.mesh));
  const base = new Map(),
    items = panels.map((i) => {
      if (!base.has(i.part)) base.set(i.part, solid(i.part.mesh));
      const s = base.get(i.part).transform((q) => rz(q, i.a)),
        { min, max } = s.raw.boundingBox();
      return { s, min, max };
    });
  const boxOf = (s) => {
      const b = s.raw.boundingBox();
      return { min: b.min, max: b.max };
    },
    near = (a, b) => a.min.every((v, k) => v <= b.max[k] + 0.01) && a.max.every((v, k) => v >= b.min[k] - 0.01);
  const hits = (shape, others) => {
    const b = boxOf(shape);
    let overlap = 0;
    for (const x of others)
      if (near(b, x) && (overlap += solidScope(() => shape.intersect(x.s).raw.volume())) > 0.05) return true;
    return false;
  };
  const clear = (s) => (hits(s, items) ? null : { s, ...boxOf(s) }),
    clash = (a, b) => a && b && near(a, b) && solidScope(() => a.s.intersect(b.s).raw.volume()) > 0.05;
  const frameOf = ({ ins, F }) => {
    const o = F(0, 0, 0),
      d = [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ].map((q) => F(...q).map((x, k) => x - o[k])),
      det = Math.sign(
        d[0][0] * (d[1][1] * d[2][2] - d[1][2] * d[2][1]) -
          d[0][1] * (d[1][0] * d[2][2] - d[1][2] * d[2][0]) +
          d[0][2] * (d[1][0] * d[2][1] - d[1][1] * d[2][0]),
      );
    const L = (g) => (q) => [q[0], g * det > 0 ? q[1] : 2 * yc - q[1], g * q[2]];
    return {
      L,
      world: (set, g) => set.transform((q) => rz(F(...L(g)(q)), ins.a)),
      matrix: (g) => affine((q) => F(...L(g)(q))),
    };
  };
  // group the stations by seam (consecutive entries of one flange of one petal)
  const seams = [];
  for (const st of list) {
    const last = seams[seams.length - 1];
    if (last && last[0].ins === st.ins && last[0].f === st.f) last.push(st);
    else seams.push([st]);
  }
  // Every station, in order: the shape of its set for each orientation 1 and -1, and 0 for the thumb screw (null where it
  // hits a petal), and the chosen one, `o`, undefined while the station is empty.
  const all = [],
    meets = (a, except) => all.filter((x) => x !== except && clash(x.shape[x.o], a));
  for (const seam of seams) {
    const info = seam.map((st) => {
      const fr = frameOf(st);
      return { st, fr, shape: { 1: clear(fr.world(env, 1)), '-1': clear(fr.world(env, -1)) } };
    });
    all.push(...info);
    // dynamic programme over the seam: state = orientation 1, -1 or 0 (thumb screw)
    const cost = (o) => (o === 0 ? 100 : o < 0 ? 1 : 0);
    let best = [1, -1, 0].map((o) => (o && !info[0].shape[o] ? null : { c: cost(o), path: [o] }));
    for (let i = 1; i < info.length; i++)
      best = [1, -1, 0].map((o) => {
        if (o && !info[i].shape[o]) return null;
        let pick = null;
        for (const prev of best) {
          if (!prev) continue;
          const po = prev.path[prev.path.length - 1];
          if (o && po && clash(info[i - 1].shape[po], info[i].shape[o])) continue;
          const c = prev.c + cost(o);
          if (!pick || c < pick.c) pick = { c, path: [...prev.path, o] };
        }
        return pick;
      });
    const path = best.filter(Boolean).sort((a, b) => a.c - b.c)[0].path;
    path.forEach((o0, i) => {
      const { shape } = info[i];
      let o = o0;
      // sets on other seams (junctions)
      if (o && meets(shape[o]).length) {
        const alt = -o;
        o =
          shape[alt] &&
          !meets(shape[alt]).length &&
          !(i > 0 && path[i - 1] && clash(info[i - 1].shape[path[i - 1]], shape[alt])) &&
          !(i < path.length - 1 && path[i + 1] && clash(info[i + 1].shape[path[i + 1]], shape[alt]))
            ? alt
            : 0;
        path[i] = o;
      }
      if (o) info[i].o = o;
    });
  }
  const thumbShape = (x) => {
    if (x.shape[0] === undefined) x.shape[0] = clear(x.fr.world(screw, 1));
    return x.shape[0];
  };
  const makeRoom = (box) => {
    const moved = [];
    for (const x of meets(box)) {
      const was = x.o,
        o = [-was, 0].find((g) => {
          const other = g ? x.shape[g] : thumbShape(x);
          return other && !clash(other, box) && !meets(other, x).length;
        });
      if (!was || o === undefined) {
        for (const [y, before] of moved) y.o = before;
        return false;
      }
      x.o = o;
      moved.push([x, was]);
    }
    return true;
  };
  for (const x of all) if (x.o === undefined && thumbShape(x) && makeRoom(x.shape[0])) x.o = 0;
  for (const { st, fr, o } of all)
    if (o !== undefined)
      for (const part of o ? [key, wedge] : [keeper, nut])
        instances.push({ part, a: st.ins.a, matrix: fr.matrix(o || 1) });
  const count = (test) => all.filter((x) => test(x.o)).length,
    installed = count((o) => o),
    thumb = count((o) => o === 0);
  if (!installed)
    throw new SettingError('No seam has room for a wedge key. Use bolts or clips.', 'seamJoint', { seamJoint: 0 });
  const spares = Math.max(2, Math.ceil(installed / 10));
  for (const part of [key, wedge]) {
    part.installed = installed;
    part.spares = spares;
    part.qty = installed + spares;
  }
  for (const part of [keeper, nut]) {
    part.installed = thumb;
    part.spares = 2;
    part.qty = thumb + 2;
  }
  // open: stations with no room for either. Where the rings are not offset, four petals meet at a corner, and of the two
  // stations beside it only one can be fastened.
  return {
    installed,
    flipped: count((o) => o < 0),
    thumb,
    open: count((o) => o === undefined),
    spares,
    stations: list.length,
  };
}
