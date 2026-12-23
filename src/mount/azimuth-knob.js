// Hand knob for the azimuth clamp. The clamp bolt points up: its hex head sits in the pocket under the base (the nut's
// place when a socket head comes from above), and the knob on the yoke plate carries the nut. World frame, on the
// azimuth axis. Two tiers: the wide one stays under the gear sector as the dish goes overhead, the narrow one passes
// beside the sector's stop ribs. It prints as it stands and the nut drops in from above.
import { cylinder, hullPoints, revolve, unionAll } from '../core/solid.js';
import { FASTENER, stockLength } from '../core/params.js';
import { mountFrame as F } from './mount-meshes.js';
export const KNOB = { wide: 25, narrow: 18.2, step: 34.4, lobes: 8, under: 12 };
const top = F.baseT + F.yokeT;
// Bolt length and heights: pocket floor `seat` for the nut, `top` of the knob, and the bolt's tip.
export function knobStack(p) {
  const f = FASTENER[p.clampBolt],
    washer = p.clampBolt >= 10 ? 2 : 1.6,
    head = p.nutSeat ? -washer : f.nutH + 0.2, // underside of the head's bearing face
    bolt = stockLength(top + washer + KNOB.under + f.nutH + 1.5 - head),
    tip = head + bolt;
  return { bolt, washer, bottom: top + washer, tip, seat: tip - 1.5 - f.nutH, top: tip - 1 };
}
export function azimuthKnob(p) {
  const f = FASTENER[p.clampBolt],
    k = knobStack(p),
    body = revolve(
      [
        [0, k.bottom],
        [KNOB.wide - 0.6, k.bottom],
        [KNOB.wide, k.bottom + 0.6],
        [KNOB.wide, KNOB.step - 1.5],
        [KNOB.wide - 1.5, KNOB.step],
        [KNOB.narrow, KNOB.step],
        [KNOB.narrow, k.top - 1.5],
        [KNOB.narrow - 1.5, k.top],
        [0, k.top],
      ],
      96,
    ),
    turn = (r, a) => [r * Math.cos(a), r * Math.sin(a)],
    around = (n, fn) => Array.from({ length: n }, (_, i) => fn((2 * Math.PI * i) / n)),
    grips = around(KNOB.lobes, (a) => {
      const [x, y] = turn(KNOB.wide + 4.2, a);
      return cylinder([x, y, k.bottom - 1], [x, y, KNOB.step + 1], 7, 32);
    }),
    pocket = hullPoints(
      around(6, (a) => turn((f.nutAF + 0.3) / Math.sqrt(3), a)).flatMap(([x, y]) =>
        [k.seat, k.top + 1].map((z) => [x, y, z]),
      ),
    );
  return body.subtract(
    unionAll([...grips, pocket, cylinder([0, 0, k.bottom - 1], [0, 0, k.top + 1], f.clear / 2, 32)]),
  );
}
