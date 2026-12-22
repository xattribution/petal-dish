// README.md of the kit: what to know before printing, what the files are, the order to print them in and with which
// settings. Everything specific to the design is generated, so it cannot disagree with the parts beside it.
import { VERSION } from '../core/version.js';
import { estimateModel, filamentOf } from './estimate.js';
import { fastening } from './fastening.js';
import { DRIVE_TEST } from './drive-test.js';
import { gapOf } from './pack.js';
import { printSettings } from './print-settings.js';
import { plainName } from './threemf.js';

const time = (h) =>
  h < 1 ? `${Math.max(5, Math.round((60 * h) / 5) * 5)} min` : `${h < 10 ? h.toFixed(1) : Math.round(h)} h`;
const table = (head, rows) => [head, head.map(() => '---'), ...rows].map((r) => '| ' + r.join(' | ') + ' |').join('\n');

function settingsTable(m) {
  const groups = new Map();
  for (const part of m.parts) {
    if (part.printIncluded === false) continue;
    const s = printSettings(part, m.p),
      material = filamentOf(part, m.p).name,
      key = [s.walls, s.infill, s.brim, material].join();
    if (!groups.has(key)) groups.set(key, { ...s, material, parts: [], why: new Set() });
    groups.get(key).parts.push(part.id);
    groups.get(key).why.add(s.why);
  }
  return table(
    ['Parts', 'Filament', 'Walls', 'Infill', 'Brim', 'Why'],
    [...groups.values()].map((g) => [
      g.parts.join(', '),
      g.material,
      g.walls,
      g.infill + '%',
      g.brim ? g.brim + ' mm' : 'none',
      [...g.why].join('; '),
    ]),
  );
}
function plateTable(m, estimate) {
  return table(
    ['Plate', 'Parts', 'Filament', 'Time', 'Tallest part'],
    m.plates.flatMap((plate, i) => {
      if (!plate.placements.length) return [];
      const n = new Map();
      for (const q of plate.placements) n.set(q.part, (n.get(q.part) || 0) + 1);
      const e = estimate.plates[i];
      return [
        [
          i + 1,
          [...n].map(([part, k]) => `${k} × ${plainName(part)}`).join(', '),
          `${Math.round(e.grams)} g`,
          time(e.hours),
          `${Math.round(e.height)} mm`,
        ],
      ];
    }),
  );
}
export function kitReadme(m) {
  const p = m.p,
    e = estimateModel(m),
    packed = m.plates.some((plate) => plate.placements.length),
    petal = m.parts.find((x) => x.kind === 'panel' && x.printIncluded !== false),
    drive = Boolean(m.mount?.drive),
    checks = [...(m.warnings || []), ...(m.feed?.warnings || [])],
    steps = [
      `The fit strips in FIT_TEST, with the fasteners this design uses. FIT_TEST/README.md says what to look for.`,
      'FIT_TEST/sector-scale-gauge.stl. Two caliper readings tell you whether your printer needs a different Petal Z scale. Set it before you print any petal: FIT_TEST/SECTOR-GAUGE.md.',
      ...(drive
        ? [
            `FIT_TEST/${DRIVE_TEST.files[0]}.stl and FIT_TEST/${DRIVE_TEST.files[1]}.stl, before the cheek and the worm of the mount.`,
          ]
        : []),
      ...(petal ? [`One petal alone (${petal.id}_qty-${petal.qty}.stl). Check that it stayed flat on the bed.`] : []),
      packed
        ? 'The plates in PACKED, or the single part files. They are the same parts: do not print both.'
        : 'The part files, each in the quantity in its name.',
    ];
  return `# PETAL ${p.diameter} mm dish

**Bare plastic does not reflect radio waves.** The front of the dish does nothing until it is covered with conductive foil or conductive paint. Read REFLECTOR.md before you print: the finish decides how the surface has to be prepared.

This is a prototype. No strength, wind load or gain has been measured.

${checks.length ? `## Check before printing\n\n${checks.map((t) => '- ' + t).join('\n')}\n\n` : ''}## Print in this order

${steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}

## Settings

0.2 mm layers, 0.4 mm nozzle, 0.45 mm lines.

${settingsTable(m)}

${
  packed
    ? `The .3mf plates carry these walls, infill and brims for each part. They carry no printer, filament, temperature or speed: choose your own profile. The .stl plates carry nothing, so set the table yourself. Parts on a plate stand ${gapOf(p)} mm apart; a wider brim would run under the next part.

PrusaSlicer opens the .3mf plates with every copy named. OrcaSlicer loaded a file of the same form from its command line. Bambu Studio has not been tried. It is likely to say that the file is not from Bambu Lab and may load the shapes only, so compare its settings with the table.

## Plates

${plateTable(m, e)}

`
    : ''
}The whole kit takes about ${(e.grams / 1000).toFixed(1)} kg of filament and ${time(e.hours)} of printing. These are estimates from the part shapes. For ten test parts they were within 13% of PrusaSlicer's filament and within 17% of its time, at 0.2 mm layers. Your own slicer's figures are the better ones.

## Buy

SHOPPING-LIST.csv has every screw, nut, washer, insert and rod once, with the total and where it goes. ${fastening(m).summary}

## Files

${table(
  ['File', 'What it is'],
  [
    ['*_qty-N.stl', 'one part each, turned the way it prints; print N of it'],
    ...(packed
      ? [
          ['PACKED/', 'the same parts arranged on your bed: .3mf with names and settings, .stl without'],
          ['PLATES.csv', 'where every copy stands, with filament and time for each plate'],
        ]
      : []),
    ['FIT_TEST/', 'small test prints and how to read them'],
    ['ASSEMBLY.pdf, ASSEMBLY.md', 'assembly, with drawings in the PDF'],
    ['REFLECTOR.md', 'foil, paint and setting up the feed'],
    ...(m.mount ? [['MOUNT.md', `building the mount${drive ? ' and reading its elevation scale' : ''}`]] : []),
    ...(m.feed ? [['FEED-SUPPORT.md, RODS.csv', 'the feed support and its rod cuts']] : []),
    ['SHOPPING-LIST.csv', 'what to buy'],
    [
      m.feed ? 'HARDWARE.csv, FEED-HARDWARE.csv' : 'HARDWARE.csv',
      'the same hardware by the place it is used, with notes',
    ],
    ['CONNECTIONS.csv', 'every joint with its fastener'],
    ['parameters.json', 'the settings of this design and its configuration code; keep it'],
    ['petal-snapshot.scad', 'the finished shapes for OpenSCAD'],
  ],
)}

Made by PETAL ${VERSION}.
`;
}
