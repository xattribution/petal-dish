import fs from 'node:fs';
import { INTERFACE_REVISION } from '../src/core/interface.js';
import { build, defaults } from '../src/dish/geometry.js';
import { guide, reflectorGuide } from '../src/export/exports.js';
import { feedGuide, rodCSV, feedHardwareCSV } from '../src/feed/feed.js';
const m = build(defaults);
fs.mkdirSync('docs', { recursive: true });
fs.writeFileSync('docs/DEFAULT-ASSEMBLY.md', guide(m));
fs.writeFileSync('docs/REFLECTOR.md', reflectorGuide(m));
for (const [name, feed] of Object.entries({
  PRIME: { feedMode: 1 },
  CASSEGRAIN: { feedMode: 2 },
  GREGORIAN: { feedMode: 3 },
  DISC: { feedMode: 4, diameter: 500, frequencyGHz: 12.2, rodDiameter: 0 }, // the disc is too large for a 400 mm dish
})) {
  const f = build({ ...defaults, ...feed });
  fs.writeFileSync('docs/DEFAULT-' + name + '-SUPPORT.md', feedGuide(f));
  fs.writeFileSync('docs/DEFAULT-' + name + '-RODS.csv', rodCSV(f));
  fs.writeFileSync('docs/DEFAULT-' + name + '-HARDWARE.csv', feedHardwareCSV(f));
}
console.log(`Wrote the default guides in docs/, interface revision ${INTERFACE_REVISION}.`);
