// What to buy. hardwareRows: every purchasable item of a design, one row per place it is used, from the same lists the
// CSV files are written from. shoppingList: the same rows as a shop sees them, each screw, nut or washer once with its
// total and the places it goes.
import { mountHardware } from '../mount/mount.js';
import { feedHardware } from '../feed/feed.js';
import { hardwareSchedule } from '../dish/hardware.js';
import { FASTENER } from '../core/params.js';
import { estimateModel } from './estimate.js';
import { and } from './fastening.js';
import { filamentOf } from './filament.js';

const PI = Math.PI;
export const KINDS = ['screws', 'nuts', 'washers', 'inserts', 'rods and tubes', 'other'];
const kindOf = ({ item, spec }) =>
  /tube|rod,|\brod\b.*dowel|^tripod leg/.test(spec + '|' + item) && !/screw|insert$|bolt|nut|washer/.test(item)
    ? 'rods and tubes'
    : /washer/.test(item)
      ? 'washers'
      : /insert$/.test(item)
        ? 'inserts'
        : /nut$/.test(item)
          ? 'nuts'
          : /(screw|bolt)$/.test(item)
            ? 'screws'
            : 'other';
// Front of the dish, m2: the area of the paraboloid.
export const reflectorArea = (m) => {
  const F = m.focal,
    R = m.p.diameter / 2;
  return (((8 * PI * F * F) / 3) * ((1 + (R / (2 * F)) ** 2) ** 1.5 - 1)) / 1e6;
};
function rods(m) {
  const g = m.feed;
  if (!g?.legs?.length) return [];
  const cuts = new Map();
  for (const l of g.legs) {
    const cut = l.cutLength.toFixed(1);
    cuts.set(cut, (cuts.get(cut) || 0) + 1);
  }
  return [...cuts].map(([cut, quantity]) => ({
    item: 'feed rod',
    spec: `Ø${g.rodDiameter} mm smooth solid aluminum rod, cut ${cut} mm`,
    quantity,
    note: `${((quantity * +cut) / 1000).toFixed(2)} m in all, plus the saw cuts. Mark both ends as RODS.csv says.`,
  }));
}
// [{group: 'Dish' | 'Feed' | 'Mount', kind (one of KINDS), item, spec, quantity (a number, or text such as 'as needed'),
// note, optional}]. Printed parts are not in it.
export function hardwareRows(m) {
  // where every station has a printed clip as well, the bolts are a choice
  const spareBolts = !m.connectionCounts && m.p.seamJoint === 2;
  const sets = (row) =>
    // a set of loose parts is bought as its parts
    row.item === 'optional thumb-screw set'
      ? row.spec
          .split(' + ')
          .map((spec, i) => ({ ...row, item: 'optional thumb ' + ['screw', 'nut', 'washer'][i], spec }))
      : [row];
  const from = (group, rows) =>
    rows
      .filter((row) => !/^(printed|reuse existing)/.test(row.spec))
      .flatMap(sets)
      .map(({ item, spec, quantity, note = '' }) => ({
        group,
        kind: kindOf({ item, spec }),
        item,
        spec,
        quantity,
        note,
        optional: /^optional/i.test(item) || (spareBolts && /^seam (screw|nut|washer)$/.test(item)),
      }));
  return [
    ...from('Dish', [
      ...hardwareSchedule(m),
      {
        item: 'reflecting surface',
        spec: 'aluminum foil tape with conductive adhesive, or a conductive silver or copper coating',
        quantity: `${(1.15 * reflectorArea(m)).toFixed(2)} m²`,
        note: 'Bare plastic does not reflect. The figure is the front of the dish plus 15% for overlaps; see REFLECTOR.md.',
      },
    ]),
    ...from('Feed', [
      ...rods(m),
      ...feedHardware(m),
      ...(m.feed
        ? [
            {
              item: 'antenna feed',
              spec: 'feed or receiver for your band, with its cable',
              quantity: 1,
              note: `Not part of the kit. The mount was worked out for ${m.p.feedPayload} g at the focus.`,
            },
          ]
        : []),
    ]),
    ...from('Mount', [
      ...mountHardware(m),
      ...(m.mount?.drive
        ? [
            {
              item: 'drive grease',
              spec: 'silicone or PTFE grease',
              quantity: 'a little',
              note: 'On the worm, the drive washer and the drive bolt.',
            },
          ]
        : []),
    ]),
  ];
}
// The specification as a shop lists it, so that the same thing asked for in different words is bought once.
function shopSpec(m, { kind, item, spec, note }) {
  const s = +(spec.match(/M(\d+)/) || item.match(/M(\d+)/) || [])[1],
    F = FASTENER[s],
    length = (spec.match(/M\d+ × (\d+)/) || [])[1];
  if (!F) return spec;
  if (kind === 'screws') {
    if (!length)
      return /adapter/.test(spec)
        ? `M${s} socket head screw, length from your adapter plate`
        : spec.replace(/ \(ISO \d+\)/, '').replace(' / ', ', ');
    if (/^external mount/.test(item) && !m.mount && /adapter/.test(spec))
      return `M${s} socket head screw, ${length} mm for a 12 mm adapter plate`;
    if (/set screw|headless/i.test(item + note)) return `M${s} × ${length} set screw (no head)`;
    return `M${s} × ${length} ${(spec.match(/(hex|button) head/) || ['socket head'])[0]} screw`;
  }
  if (kind === 'nuts')
    return `M${s} ${/nyloc/.test(spec) ? 'nyloc' : /wing/.test(spec) ? 'wing' : 'hex'} nut${/10511/.test(spec) ? ', thin (ISO 10511)' : ''}`;
  if (kind === 'washers') {
    const od = (spec.match(/([\d–]+) mm OD/) || [])[1] ?? F.washer;
    return `M${s} ${/fender/.test(spec) ? 'fender' : 'flat'} washer, ${od} mm OD${/^1 mm thick/.test(spec) ? ', 1 mm thick' : ''}`;
  }
  if (kind === 'inserts') {
    const pilot = ((spec + ' ' + note).match(/([\d.]+) mm pilot|Ø([\d.]+) × [\d.]+ mm blind pilot/) || []).slice(1),
      long = (spec.match(/maximum (\d+) mm|(\d+) mm long/) || []).slice(1);
    return `M${s} heat-set insert, at most ${long.find(Boolean) ?? F.insert} mm long, for a ${pilot.find(Boolean) ?? F.pilot} mm hole`;
  }
  return spec;
}
// [{kind, spec, quantity, optional (how many of them are), uses: [{group, item, quantity, optional}]}], sorted by kind, then
// size. Text quantities ('as needed') stay text.
export function shoppingList(m) {
  const list = new Map();
  for (const row of hardwareRows(m)) {
    const spec = shopSpec(m, row),
      key = row.kind + '/' + spec,
      entry = list.get(key) ?? { kind: row.kind, spec, quantity: null, optional: 0, uses: [] };
    entry.quantity =
      typeof row.quantity === 'number' && typeof entry.quantity !== 'string'
        ? (entry.quantity ?? 0) + row.quantity
        : (entry.quantity ?? row.quantity);
    if (row.optional && typeof row.quantity === 'number') entry.optional += row.quantity;
    const use = entry.uses.find((u) => u.group === row.group && u.item === row.item);
    if (use && typeof use.quantity === 'number') use.quantity += row.quantity;
    else entry.uses.push({ group: row.group, item: row.item, quantity: row.quantity, optional: row.optional });
    list.set(key, entry);
  }
  const size = (e) => (e.spec.match(/M(\d+)(?: × (\d+))?/) || []).slice(1).map((x) => +x || 0);
  return [...list.values()].sort((a, b) => {
    const [sa = 0, la = 0] = size(a),
      [sb = 0, lb = 0] = size(b);
    return KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || sa - sb || la - lb || a.spec.localeCompare(b.spec);
  });
}
const quote = (x) => '"' + String(x ?? '').replaceAll('"', '""') + '"';
const PRINTS = {
  panel: 'petals',
  hub: 'hub',
  feed: 'feed support',
  mount: 'mount',
  clip: 'clips',
  lever: 'levers',
  spring: 'springs',
  wedge: 'keys and wedges',
};
// Filament by the estimate, rounded up to 50 g; 10% more for purge, brims and one failed small part.
export function filamentRows(m) {
  const { byFilament } = estimateModel(m),
    printed = m.parts.filter((part) => part.printIncluded !== false),
    uses = (name) => [
      ...new Set(
        printed
          .filter((part) => filamentOf(part, m.p).name === name)
          .map((part) => PRINTS[part.flex ? 'spring' : part.kind]),
      ),
    ];
  return Object.entries(byFilament).map(([name, grams]) => ({
    kind: 'filament',
    spec: `${name} filament`,
    quantity: `${((Math.ceil((1.1 * grams) / 50) * 50) / 1000).toFixed(2)} kg`,
    use: `${and(uses(name))}, estimated ${grams < 1000 ? `${grams.toFixed(0)} g` : `${(grams / 1000).toFixed(2)} kg`} plus 10%`,
  }));
}
export const shoppingCSV = (m) =>
  'kind,specification,quantity,optional,used_for\n' +
  [
    ...shoppingList(m).map((e) => [
      e.kind,
      e.spec,
      e.quantity,
      e.optional || (e.uses.every((u) => u.optional) ? 'yes' : ''),
      e.uses.map((u) => u.group + ': ' + u.item + (e.uses.length > 1 ? ' ' + u.quantity : '')).join('; '),
    ]),
    ...filamentRows(m).map((e) => [e.kind, e.spec, e.quantity, '', e.use]),
  ]
    .map((row) => row.map(quote).join(','))
    .join('\n') +
  '\n';
