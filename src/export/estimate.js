// Filament and print time, estimated from the meshes. Not a slicer: formulas fitted to parts sliced in PrusaSlicer with
// 0.2 mm layers, 0.45 mm lines, Arachne walls and gyroid infill, at speeds typical of an enclosed desktop printer (walls
// 70 to 120 mm/s, infill 160 mm/s, 3000 mm/s2). Over ten parts of a 500 mm kit sliced with the settings of
// print-settings.js, grams came out 4% low to 12% high and hours 17% low to 9% high. A faster or slower profile scales the
// hours, not the grams. Purge, skirts and failed prints are not included.
// Pure and fast: each mesh is measured once, so the page can call it on every build.
import { LINE, measure, printSettings } from './print-settings.js';

// By the filament setting (params.js): name and density, g/cm3. Springs always print in TPU.
export const FILAMENTS = [
  { name: 'ASA', density: 1.07 },
  { name: 'PETG', density: 1.27 },
  { name: 'PCTG', density: 1.23 },
  { name: 'PLA', density: 1.24 },
];
export const TPU = { name: 'TPU 95A', density: 1.21 };
export const filamentOf = (part, p) => (part.flex ? TPU : (FILAMENTS[p.filament ?? 0] ?? FILAMENTS[0]));

// Plastic: walls 0.285 cm3 per cm2 of steep surface at 6 walls, skins 0.08 per cm2 of flat surface. Time: hours per cm3 of
// wall and skin, per cm3 of infill (short strokes, so twice as slow) and per mm of height (travel and layer changes).
const FIT = { wall: 0.285, skin: 0.08, walls: 6, solidHours: 0.046, infillHours: 0.0987, layerHours: 0.00467 };
const band = (n) => (n - 1) * LINE.pitch + LINE.width;
// What one mesh takes, cm3: solid (walls, top and bottom skins) and infill.
function extruded(mesh, { walls, infill }) {
  const { volume, side, flat } = measure(mesh),
    solid = Math.min(volume, (FIT.wall * side * band(walls)) / band(FIT.walls) + FIT.skin * flat);
  return { solid, infill: ((volume - solid) * infill) / 100 };
}
const hours = ({ solid, infill, height }) =>
  FIT.solidHours * solid + FIT.infillHours * infill + FIT.layerHours * height;

// One printed copy of a part, its breakaway support included: {cm3, grams, hours, height, solid, infill}. Hours are for the copy printed
// alone.
export function partEstimate(part, p) {
  const s = printSettings(part, p),
    bodies = part.supportMeshes?.length && part.print ? [part.print, ...part.supportMeshes] : [part.output],
    { height } = measure(part.output);
  let solid = 0,
    infill = 0;
  for (const mesh of bodies) {
    const e = extruded(mesh, s);
    solid += e.solid;
    infill += e.infill;
  }
  const cm3 = solid + infill;
  return {
    cm3,
    grams: cm3 * filamentOf(part, p).density,
    hours: hours({ solid, infill, height }),
    height,
    solid,
    infill,
  };
}
// Everything on one plate, printed layer by layer: the tallest part sets the number of layers.
export function plateEstimate(plate, p) {
  const each = plate.placements.map((q) => partEstimate(q.part, p)),
    sum = (key) => each.reduce((s, e) => s + e[key], 0),
    height = Math.max(0, ...each.map((e) => e.height));
  return {
    cm3: sum('cm3'),
    grams: sum('grams'),
    hours: hours({ solid: sum('solid'), infill: sum('infill'), height }),
    height,
  };
}
// The whole design. parts: one entry per printed part, per copy, with its quantity. plates: one entry per plate, empty
// when packing is off; then the hours are the sum of the parts printed one by one. byFilament: grams by filament name.
export function estimateModel(m) {
  const printed = m.parts.filter((part) => part.printIncluded !== false),
    parts = printed.map((part) => ({ id: part.id, qty: part.qty, ...partEstimate(part, m.p) })),
    plates = (m.plates || []).map((plate) => plateEstimate(plate, m.p)),
    sum = (key) => parts.reduce((s, e) => s + e.qty * e[key], 0),
    byFilament = {};
  printed.forEach((part, i) => {
    const { name } = filamentOf(part, m.p);
    byFilament[name] = (byFilament[name] || 0) + parts[i].qty * parts[i].grams;
  });
  return {
    cm3: sum('cm3'),
    grams: sum('grams'),
    hours: plates.length ? plates.reduce((s, e) => s + e.hours, 0) : sum('hours'),
    height: Math.max(0, ...parts.map((e) => e.height)),
    filament: FILAMENTS[m.p.filament ?? 0]?.name,
    byFilament,
    parts,
    plates,
  };
}
