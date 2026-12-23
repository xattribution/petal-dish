// Which plastic each part prints in. The plates, the estimates, the shopping list and every text of the kit ask here, so
// they agree. Pure: no kernel.

// By the filament setting (params.js): name and density, g/cm3.
export const FILAMENTS = [
  { name: 'ASA', density: 1.07 },
  { name: 'PETG', density: 1.27 },
  { name: 'PCTG', density: 1.23 },
  { name: 'PLA', density: 1.24 },
];
const [ASA, PETG, , PLA] = FILAMENTS;

// The petals, the hub, the feed support and the mount.
export const dishFilament = (p) => FILAMENTS[p.filament ?? 0] ?? ASA;
// PLA screws would creep loose in the sun.
export const filamentOf = (part, p) => (part.kind === 'screw' && dishFilament(p) === PLA ? PETG : dishFilament(p));
// The parts in one list per plastic, the dish's own first: a plate holds only one plastic.
export function byFilament(parts, p) {
  const groups = new Map([[dishFilament(p), []]]);
  for (const part of parts) {
    const filament = filamentOf(part, p);
    groups.set(filament, [...(groups.get(filament) ?? []), part]);
  }
  return [...groups.values()].filter((group) => group.length);
}
