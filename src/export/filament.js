// Which plastic each part prints in. The plates, the estimates, the shopping list and every text of the kit ask here, so
// they agree. Pure: no kernel.

// By the filament setting (params.js): name and density, g/cm3.
export const FILAMENTS = [
  { name: 'ASA', density: 1.07 },
  { name: 'PETG', density: 1.27 },
  { name: 'PCTG', density: 1.23 },
  { name: 'PLA', density: 1.24 },
];
export const TPU = { name: 'TPU 95A', density: 1.21 };
const [ASA, PETG, PCTG, PLA] = FILAMENTS;
// By the clip material setting. The third is the user's own choice, so its density is a guess.
const OTHER = { name: 'Clip plastic', density: 1.27 };
const CLIPS = [PETG, ASA, OTHER];

// The petals, the hub, the feed support and the mount.
export const dishFilament = (p) => FILAMENTS[p.filament ?? 0] ?? ASA;
export function filamentOf(part, p) {
  const dish = dishFilament(p);
  if (part.flex) return TPU;
  if (part.kind === 'clip') return CLIPS[p.clipMaterial ?? 0] ?? PETG;
  // the lever sets are designed for PCTG or PETG; keys and wedges in PLA would creep loose in the sun
  if (part.kind === 'lever') return dish === PCTG ? dish : PETG;
  if (part.kind === 'wedge' && dish === PLA) return PETG;
  return dish;
}
// The same for the clips, in the words of a sentence.
export function clipFilament(p) {
  const filament = filamentOf({ kind: 'clip' }, p);
  return filament === OTHER ? 'the plastic you chose for the clips' : `unfilled ${filament.name}`;
}
// The parts in one list per plastic, the dish's own first: a plate holds only one plastic.
export function byFilament(parts, p) {
  const groups = new Map([[dishFilament(p), []]]);
  for (const part of parts) {
    const filament = filamentOf(part, p);
    groups.set(filament, [...(groups.get(filament) ?? []), part]);
  }
  return [...groups.values()].filter((group) => group.length);
}
