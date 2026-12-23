// Fit test for the elevation drive: three teeth of the gear and the threaded part of the worm, cut from the kit's own
// parts and printed the way those print. Two small pieces show whether the printer and filament leave the play the drive
// needs, before the cheek and the worm are printed.
import { DRIVE, degreesPerTurn, sectorSpan } from '../mount/drive.js';
import { printMesh } from '../core/mesh.js';
import { apply } from '../core/scene.js';
import { prism, solid, solidScope } from '../core/solid.js';

const TEETH = 3,
  INNER = 46.8; // radius the slice starts at: outside the scale's digits, so none is cut in half
export const DRIVE_TEST = { teeth: TEETH, files: ['drive-gear-slice', 'drive-worm-stub'] };

// The two parts the test stands for, or null where this kit does not print them.
export function driveParts(m) {
  const part = (id) => m.parts.find((q) => q.id === id && q.printIncluded !== false),
    parts = { cheek: part('mount-cheek'), worm: part('mount-worm') };
  return m.mount?.drive && parts.cheek && parts.worm ? parts : null;
}
export function driveCoupon(m) {
  const parts = driveParts(m);
  if (!parts) return [];
  const { cheek, worm } = parts;
  return solidScope(() => {
    const model = (q) => solid(q.mesh).transform((v) => apply(q.mesh.toModel, v)),
      side = cheek.spec.variant.endsWith('-left') ? -1 : 1,
      // the ends run down the middle of a tooth space, like the ends of the gear itself
      start = sectorSpan()[0] + 9 * degreesPerTurn,
      polar = (r, k) => {
        const a = ((start + k * degreesPerTurn) * Math.PI) / 180;
        return [r * Math.cos(a), r * Math.sin(a)];
      },
      outer = DRIVE.tipR + 2,
      wedge = prism([polar(INNER, 0), polar(outer, 0), polar(outer, TEETH), polar(INNER, TEETH)], 0, 60).transform(
        ([y, z, x]) => [side * x, y, z],
      );
    return [
      // like the cheek: outer face down, scale up
      ['drive-gear-slice', model(cheek).intersect(wedge), ([x, y, z]) => [side * z, y, -side * x]],
      // like the worm: knob end down, here standing on the upper bearing
      ['drive-worm-stub', model(worm).trim([0, 0, -1], -DRIVE.journal.z[1]), ([x, y, z]) => [x, -y, -z]],
    ].map(([id, s, orient]) => {
      const mesh = s.mesh(),
        output = printMesh({ v: mesh.v.map(orient), f: mesh.f });
      return { id, qty: 1, mesh, output };
    });
  });
}
export const driveTestGuide = () =>
  `Elevation drive: print drive-gear-slice.stl and drive-worm-stub.stl once each, with the filament of the mount: the slice with the settings of the cheek, the stub with those of the worm.

1. Scrape any first-layer flare off the gear's teeth and brush the thread clean.
2. Push an M${DRIVE.bolt} bolt through the stub and hold it by the bolt.
3. Lay the slice's teeth into the thread, its flat side square to the stub. All ${TEETH} teeth must sink in to the root without rocking.
4. Turn the stub. The slice must move one tooth, ${degreesPerTurn}° of elevation, for each full turn, without a hard spot. A light scrape goes away with grease and a few turns.
5. If it binds, the lines print too wide. Calibrate the flow, set the slicer's XY size compensation to about -0.1 mm, keep the seam off the tooth flanks, and test again before you print the cheek and the worm.

This test has not been printed yet.
`;
