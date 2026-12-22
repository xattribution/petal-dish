// What the page says about a design, per section of the form: rows for facts() in dom.js, and cautions. Pure: from the
// model the engine sent (its figures, `estimate` and `hardware`), nothing is worked out again here.
import { plural } from './dom.js';
import { seamBolt, usesClips, usesLevers, clipStrain, FASTENER } from '../core/params.js';
import { dishFilament, filamentOf } from '../export/filament.js';
const mm = (x, digits = 0) => `${x.toFixed(digits)}\u00a0mm`; // a number stays on the line of its unit
const kg = (g) => (g < 995 ? `${Math.round(g)}\u00a0g` : `${(g / 1000).toFixed(g < 9950 ? 2 : 1)}\u00a0kg`);
export const weightText = kg;
export const hoursText = (h) => (h < 1 ? 'under 1\u00a0h' : `${Math.round(h)}\u00a0h`);
const trim = (x, digits) => String(+x.toFixed(digits));
export const printed = (m) => m.parts.filter((p) => p.printIncluded !== false);
// Plates for the whole kit: packed plates, or one print per copy when packing is off.
export const plateCount = (m) => (m.p.packPlates ? m.plates.length : printed(m).reduce((s, q) => s + q.qty, 0));
// What a plate prints in, when that is not the dish's plastic.
const ownFilament = (plate, p) => {
  const [first] = plate.placements,
    filament = first && filamentOf(first.part, p);
  return filament && filament !== dishFilament(p) ? filament.name : '';
};
export const titleOf = (m) => `${m.p.diameter} mm, ${plural(m.layout.n * m.layout.rows, 'petal')}`;
export const splitText = (m) =>
  `${m.layout.n}${m.layout.rows > 1 ? ` in each of ${m.layout.rows} rings` : ' in one ring'}`;

export const sizeFacts = (m) => [
  ['Petals', splitText(m), { note: m.p.sectors && m.p.rows ? '' : 'chosen for your printer' }],
  ['Depth', mm(m.depth)],
  ['Focus', `${mm(m.focal)} in front`],
];
export function signalFacts(m) {
  const { p } = m,
    foil = (m.hardware || []).find((r) => r.item === 'reflecting surface');
  return [
    ['Beam', p.frequencyGHz ? `${((70 * 299.792458) / p.frequencyGHz / p.diameter).toFixed(1)}° wide` : ''],
    ['Gain', m.rf?.gain ? `about ${m.rf.gain.toFixed(0)} dBi` : '', { note: m.feed ? '' : 'with a matched feed' }],
    ['Surface true to', m.rf?.surfaceTolerance ? mm(m.rf.surfaceTolerance, 1) : ''],
    ['Foil for the front', foil?.quantity, { note: 'bare plastic does not reflect' }],
  ];
}
export function seamFacts(m) {
  const { p } = m,
    c = m.connectionCounts,
    fitted = m.parts.find((q) => q.kind === 'clip' || q.id.startsWith('seam-lever-lever') || q.id === 'wedge-key-key');
  if (c)
    return [
      ['Clips', c.clip || '', { note: 'places' }],
      ['Levers', c.lever[3] + c.lever[4] || '', { note: 'places' }],
      ['Wedge keys', c.wedge || '', { note: 'places' }],
    ];
  if (usesClips(p))
    return [
      ['Clips', `${fitted.installed}, and ${fitted.spares} spare`],
      ['Jaw strain', `${(100 * clipStrain(p)).toFixed(2)}%`, { note: `your limit is ${p.clipAllowableStrain}%` }],
    ];
  if (usesLevers(p))
    return [
      ['Levers', `${fitted.installed}, and ${fitted.spares} spare`],
      ['Bolts as well', m.boltStations ? `M${p.seamBolt} at ${plural(m.boltStations, 'place')}` : ''],
    ];
  if (p.seamJoint === 4 && m.wedgeCounts)
    return [
      ['Wedge keys', `${m.wedgeCounts.installed}, and ${m.wedgeCounts.spares} spare`],
      ['Thumb screws', m.wedgeCounts.thumb ? `M4 at ${plural(m.wedgeCounts.thumb, 'place')}` : ''],
    ];
  return [['Bolt', seamBolt(p).screw.replace(' socket head', '')]];
}
export const mountPattern = (p) => [
  ['Holes', `four on a 60 mm circle`],
  ['Hole size', p.mountThrough ? mm(FASTENER[p.mountBolt].clear + 0.1, 1) : `M${p.mountBolt} inserts`],
];
export function feedFacts(m) {
  const g = m.feed;
  if (!g) return [];
  const b = g.bowl,
    t = g.mast;
  return [
    ['Efficiency', g.rf?.efficiency ? `about ${Math.round(100 * g.rf.efficiency)}%` : ''],
    ['Rods', `${g.rodCount} of ${trim(g.rodDiameter, 2)}\u00a0mm, cut to ${mm(g.cutLength, 1)}`],
    ['Bowl', b ? mm(2 * b.radius, 1) : '', { note: b?.waves ? `${b.waves.toFixed(1)} wavelengths` : '' }],
    ['Second reflector', g.secondary ? mm(2 * g.secondary.radius, 1) : ''],
    ['Disc', g.disc ? mm(g.disc.outerDiameter) : ''],
    ['Mast', t ? (t.tube ? `${trim(t.diameter, 2)} mm tube, cut to ${mm(t.cutLength, 1)}` : 'printed') : ''],
    [
      'Shadow',
      g.rf?.blockage ? `${(100 * g.rf.blockage.area).toFixed(1)}% of the dish` : '',
      { note: g.rf?.blockage ? `costs about ${g.rf.blockage.loss.toFixed(1)} dB` : '' },
    ],
  ];
}
export function polarizationFacts(m) {
  const q = m.feed?.polarizer,
    c = m.feed?.collar;
  return [
    ['Turn the feed to', c && m.p.polarization === 0 ? `${c.skew}° on its scale` : ''],
    ['Works from', q?.band ? `${q.band[0].toFixed(1)} to ${q.band[1].toFixed(1)} GHz` : ''],
    ['Costs', q ? `about ${q.loss.toFixed(1)} dB` : ''],
  ];
}
// The mark to set, for the dial: null when nothing printed turns.
export const markOf = (m) => m.feed?.polarizer?.mark ?? null;

export function standFacts(m) {
  const g = m.mount;
  if (!g) return [];
  const t = g.tripod,
    drop = Math.ceil(g.sweepStandClearance);
  if (t)
    return [
      ['Legs', `${Math.ceil(t.minLegLength)} mm or longer`],
      ['Feet', `on a ${Math.round(2 * t.footRadius)} mm circle`],
      ['Bolts', `M${t.bolt.size} × ${t.bolt.length}`],
      ['Clear of the legs', t.blocked ? `above ${t.clearFrom}°` : 'at every angle', t.blocked ? { tone: 'warn' } : {}],
      [
        'Tips over at',
        `${(t.tipSpeed ?? 0).toFixed(1)} m/s wind`,
        {
          tone: t.tipSpeed < 10 ? 'warn' : '',
          note: t.ballast > 0 ? `hang ${Math.ceil(t.ballast)} kg under the center for 10 m/s` : '',
        },
      ],
    ];
  return drop <= 0
    ? [['Stand', 'a flat table will do']]
    : [
        [
          'Dish hangs below the ' + (g.base ? 'base' : 'plate'),
          mm(drop),
          { tone: 'warn', note: 'use a post or a table edge taller than that' },
        ],
      ];
}
export function elevationFacts(m) {
  const g = m.mount;
  if (!g) return [];
  const beam = m.rf?.beamwidth,
    l = g.loads;
  return [
    [
      'One turn of the knob',
      g.drive ? `${g.drive.degreesPerTurn}°` : '',
      { note: g.drive && beam ? `your beam is ${beam.toFixed(1)}° wide` : '' },
    ],
    ['Range', g.drive ? '' : `${g.elevationRange[0]}° to ${g.elevationRange[1]}°`],
    [
      l.holdsWeight ? 'Holds to about' : 'Holds the dish',
      l.holdsWeight ? `${Math.floor(l.windLimit)} m/s wind` : 'not for good',
      {
        tone: l.holdsWeight ? '' : 'warn',
        note: l.holdsWeight ? 'calculated, not tested' : 'support it from behind or choose a smaller dish',
      },
    ],
  ];
}
// Bars for what turns the dish against what holds it, N·m.
export function loadBars(m) {
  const l = m.mount?.loads;
  if (!l) return null;
  const rows = [
      { name: 'Weight', parts: [l.gravity] },
      ...l.wind.map((w) => ({ name: `Wind ${w.speed} m/s`, parts: [l.gravity, w.torque] })),
    ],
    max = Math.max(l.hold, ...rows.map((r) => r.parts.reduce((a, b) => a + b, 0)));
  return { rows, hold: l.hold, max: max * 1.05 };
}
export function printFacts(m) {
  const e = m.estimate;
  if (!e) return [];
  return [
    ...Object.entries(e.byFilament).map(([name, g]) => [name, kg(g)]),
    ['Print time', `about ${hoursText(e.hours)}`, { note: 'depends on your printer and profile' }],
    ['Tallest part', mm(e.height), { note: `of ${m.p.bedZ} mm` }],
  ];
}
export const cautionsFor = (m) => ({
  feed: m.feed?.warnings || [],
  dish: m.warnings || [],
  stand: m.mount?.tripod && !m.mount.tripod.poseClear ? ['The dish meets a leg where it points now.'] : [],
});
export const feedNotes = (m) => [...(m.feed?.rf?.notes || []), ...(m.feed?.notes || [])];
// Plates for the list and the labels on the bed.
export const plateRowsFor = (m) =>
  (m.p.packPlates ? m.plates : []).map((plate, i) => {
    const e = m.estimate?.plates?.[i],
      kinds = new Map();
    for (const q of plate.placements) {
      const one = { panel: 'petal', mount: 'mount part', feed: 'feed part', hub: 'hub' }[q.part.kind] ?? 'small part';
      kinds.set(one, (kinds.get(one) || 0) + 1);
    }
    return {
      name: 'Plate ' + (i + 1),
      parts: [...kinds].map(([one, n]) => (one === 'hub' && n === 1 ? 'hub' : plural(n, one))).join(', '),
      count: plate.placements.length,
      filament: ownFilament(plate, m.p),
      grams: e?.grams,
      hours: e?.hours,
      height: e?.height,
    };
  });
export const plateNote = (r) =>
  [plural(r.count, 'part'), r.grams && kg(r.grams), r.height && `${Math.round(r.height)} mm tall`]
    .filter(Boolean)
    .join(', ');
