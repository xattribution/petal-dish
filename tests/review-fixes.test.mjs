import assert from 'node:assert/strict';
import { build, connectionCoupon } from '../src/dish/geometry.js';
import { connectionCatalog } from '../src/core/connections.js';
import { manifest, guide } from '../src/export/exports.js';
// Joint IDs: with 6 petals, odd diameters put seam endpoints exactly on a 0.05 mm rounding boundary; both petals
// sharing a seam must still produce the same ID, so overrides and fit strips work.
for (const diameter of [341, 383]) {
  const m = build({ diameter, sectors: 6 }),
    seams = connectionCatalog(m).filter((j) => j.family === 'radial');
  assert.equal(seams.length, 6, diameter + ' mm: six radial seams');
  assert(
    seams.every((j) => j.parts.length === 2),
    diameter + ' mm: every seam two-sided',
  );
  assert(
    connectionCoupon(build({ diameter, sectors: 6, connections: { families: { radial: { seamJoint: 0 } } } })).length >
      0,
  );
}
console.log('PASS joint IDs pair across odd diameters; fit strips export with overrides');
// Faceted rear + staggered rings: both halves of a ring seam use the same station levels, for screws and for bolts, on a
// deep dish too, where the screws sit lower.
for (const seamJoint of [5, 0])
  for (const o of [{}, { fd: 0.25, facetSize: 30, rows: 2 }]) {
    const m = build({ diameter: 560, rearStyle: 1, seamJoint, packPlates: 0, bedX: 300, bedY: 300, bedZ: 300, ...o });
    assert(m.seams.screws + m.seams.bolts[4] > m.layout.n, 'every station has found its other half');
  }
console.log('PASS faceted rear with staggered rings, screws and bolts');
// Overrides that remove every screw, or bring in screws: manifest and guide follow the kit, not the global choice.
{
  const m = build({ seamJoint: 5, connections: { families: { radial: { seamJoint: 0 } } } }),
    x = manifest(m);
  assert.equal(x.seam_screw, null);
  assert.equal(x.seam_fastening, 'bolts');
  assert(!/printed screw/i.test(guide(m)), 'no word of screws that are not there');
}
{
  const m = build({ seamJoint: 0, connections: { families: { radial: { seamJoint: 5, seamBolt: 3 } } } }),
    g = guide(m),
    x = manifest(m);
  assert(/\*\*Printed screws\.\*\*/.test(g) && !/\*\*Bolts\.\*\*/.test(g), 'screws in the guide');
  assert(x.seam_screw.installed > 0 && x.seam_screw.clearance_mm === m.p.screwPlay);
  assert.equal(x.seam_fastening, 'printed screws');
  assert.equal(x.seam_bolt, null, 'and no bolt size');
}
console.log('PASS manifest and guide describe the hardware the overrides actually use');
