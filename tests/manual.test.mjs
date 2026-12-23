import assert from 'node:assert/strict';
import fs from 'node:fs';
import { inflateSync } from 'node:zlib';
import { build, defaults } from '../src/dish/geometry.js';
import { assemblyPDF, kit } from '../src/export/exports.js';
import { BUILD_ID } from '../src/core/version.js';
import { configInfo } from '../src/core/config.js';
fs.mkdirSync('tmp/pdfs', { recursive: true });
const cases = [
  ['default', { mountMode: 1 }],
  [
    'custom',
    {
      diameter: 600,
      bedX: 300,
      bedY: 300,
      bedZ: 300,
      feedMode: 1,
      feedLegs: 4,
      frequencyGHz: 10,
      rearStyle: 1,
      hubClamp: 0,
      seamJoint: 0,
      mountThrough: 1,
      rootThrough: 1,
      hubFlat: 0,
      rows: 2,
      mountMode: 1,
      elevation: 20,
    },
  ],
  ['secondary', { feedMode: 2, frequencyGHz: 24 }],
  ['collector', { feedMode: 3, frequencyGHz: 24, mountMode: 1, mountBase: 2 }],
  [
    'mixed',
    {
      diameter: 600,
      bedX: 300,
      bedY: 300,
      bedZ: 300,
      rows: 2,
      sectors: 8,
      hubClamp: 0,
      connections: {
        families: { radial: { seamJoint: 0, seamBolt: 4 }, ring: { seamJoint: 5 } },
        roots: { 0: 1 },
        mounts: { 1: 0 },
      },
      printSelection: { screw: false },
    },
  ],
  ['rings', { diameter: 600, rows: 2 }],
];
// The strings of a PDF, page after page, without where they stand. A compressed page may end in any byte, also in a
// carriage return, so only the line feed before "endstream" is not part of it.
const strings = (pdf) =>
  [
    ...Buffer.from(pdf)
      .toString('latin1')
      .matchAll(/stream\r?\n([\s\S]*?)\nendstream/g),
  ]
    .map(([, stream]) => inflateSync(Buffer.from(stream, 'latin1')).toString('latin1'))
    .flatMap((page) =>
      [...page.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map(([, words]) => words.replace(/\\(.)/g, '$1')),
    );
for (const [name, changes] of cases) {
  if (process.argv[2] && process.argv[2] !== name) continue;
  const m = build({ ...defaults, ...changes }),
    pdf = assemblyPDF(m);
  assert.equal(new TextDecoder().decode(pdf.slice(0, 5)), '%PDF-');
  // **bold** in the texts is set in bold, and what the manual sends the person to is on the page
  const text = strings(pdf);
  assert(text.length > 300 && text.includes('Print / fit / assembly'), name);
  assert.deepEqual(
    text.filter((x) => x.includes('**') || /Configuration, Load/.test(x)),
    [],
    name,
  );
  assert(
    text.some((x) => /^To change one petal,$/.test(x)),
    `${name}: bold words are a run of their own`,
  );
  fs.writeFileSync(`tmp/pdfs/${name}.pdf`, Buffer.from(pdf));
  fs.writeFileSync(
    `tmp/pdfs/${name}.json`,
    JSON.stringify({
      config: configInfo(m),
      diameter: m.p.diameter,
      parts: m.parts.map((p) => ({ id: p.id, qty: p.qty, printIncluded: p.printIncluded })),
      feed: m.feed ? { legs: m.feed.legCount, crown: m.feed.crownFace.toFixed(2) } : null,
      build: BUILD_ID,
    }),
  );
  console.log('PASS PDF generation', name, pdf.byteLength);
}
if (!process.argv[2]) {
  const archive = Buffer.from(await kit(build(defaults)).arrayBuffer());
  fs.writeFileSync('tmp/pdfs/kit.zip', archive);
  console.log('PASS model export includes PDF fixture for ZIP validation');
}
