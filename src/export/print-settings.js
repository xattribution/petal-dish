// Starting slicer settings per part, by what the part has to do and how it stands on the bed. The 3MF plates carry them,
// the estimates assume them and docs/PRINTING.md explains them, so all three read them from here. Pure: no kernel.
import { gapOf } from './pack.js';

// One 0.45 mm line, and the distance between lines laid side by side in a 0.2 mm layer (their edges are round and overlap).
export const LINE = { width: 0.45, pitch: 0.407 };
// Walls per side that fill a section of thickness t (mm) with lines and leave no infill in it.
export const wallsToFill = (t) => Math.max(2, Math.round(((t - LINE.width) / LINE.pitch + 1) / 2));

// Volume (cm3), steep and flat surface (cm2), contact with the bed (mm2) and height (mm) of a mesh as it prints.
const measured = new WeakMap();
export function measure(mesh) {
  const known = measured.get(mesh);
  if (known) return known;
  let lo = Infinity,
    hi = -Infinity;
  for (const f of mesh.f)
    for (const i of f) {
      const z = mesh.v[i][2];
      if (z < lo) lo = z;
      if (z > hi) hi = z;
    }
  let volume = 0,
    side = 0,
    flat = 0,
    contact = 0;
  for (const [i, j, k] of mesh.f) {
    const a = mesh.v[i],
      b = mesh.v[j],
      c = mesh.v[k],
      ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      wx = c[0] - a[0],
      wy = c[1] - a[1],
      wz = c[2] - a[2],
      nx = uy * wz - uz * wy,
      ny = uz * wx - ux * wz,
      nz = ux * wy - uy * wx,
      area = Math.sqrt(nx * nx + ny * ny + nz * nz) / 2;
    volume += (a[0] * nx + a[1] * ny + (a[2] - lo) * nz) / 6;
    if (Math.abs(nz) < 1.4 * area) side += area;
    else flat += area;
    if (nz < -1.98 * area && a[2] < lo + 0.05 && b[2] < lo + 0.05 && c[2] < lo + 0.05) contact += area;
  }
  const m = { volume: volume / 1000, side: side / 100, flat: flat / 100, contact, height: hi - lo };
  measured.set(mesh, m);
  return m;
}

const SETTINGS = {
  panel: {
    walls: 6,
    infill: 15,
    why: 'the shell and the seam flanges print as walls only; infill is left to the bosses',
  },
  hub: { walls: 6, infill: 40, why: 'every root and mount bolt bears on it' },
  mount: { walls: 6, infill: 40, why: 'clamp faces, gear teeth and insert walls must be solid' },
  screw: { walls: 6, infill: 100, why: 'it carries the pull of the seam; no voids' },
  feed: { walls: 4, infill: 30, why: 'threads, slots and clamp ears' },
};
// The pieces of a feed's leg.
const leg = { ...SETTINGS.feed, infill: 100, why: 'its two chords carry everything, and are walls all through' };
// Parts that need other settings than the rest of their kind, by id.
const dielectric = { ...SETTINGS.feed, infill: 100, why: 'the signal passes through it; air inside changes the phase' };
const OWN = {
  'feed-disc': dielectric,
  'feed-cartridge': dielectric,
  'mount-worm': { ...SETTINGS.mount, infill: 100, why: 'its thread carries the dish' },
};
// Layer height (mm). The plastic between the disc's strips and its foil is a whole number of layers of the disc's own.
export const LAYER = 0.2;
export const layerOf = (part, m) => (part.id === 'feed-disc' ? +m.feed.disc.layer.toFixed(3) : LAYER);
// {walls, infill (%), brim (mm, 0 for none), why}. A brim holds down parts that stand tall on a small foot, the petals above
// all. It is as wide as the gap to the next part allows: neighboring brims then meet and hold each other, but none runs
// under another part or, with a narrow margin, off the bed.
export function printSettings(part, p) {
  const s = OWN[part.id] ?? (/^feed-leg/.test(part.id) ? leg : SETTINGS[part.kind]) ?? SETTINGS.feed,
    { height, contact } = measure(part.output),
    // a foot under 2 cm2 holds little, however low the part: the sleeve of a leg in two pieces
    tall = (height > 60 || contact < 200) && height > 2.5 * Math.sqrt(contact);
  return {
    walls: part.kind === 'panel' ? Math.max(s.walls, wallsToFill(p.thickness)) : s.walls,
    infill: s.infill,
    brim: tall ? Math.floor(Math.min(8, gapOf(p), p.margin)) : 0,
    why: s.why,
  };
}
