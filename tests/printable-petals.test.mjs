// No petal and no fit strip begins in mid-air, for every number of petals, flat and deep dishes, screws and bolts.
import { build, defaults } from '../src/dish/geometry.js';
import { connectionCoupon, scaleGauge } from '../src/dish/coupons.js';
import { nothingHangs } from '../scripts/air.mjs';

const big = { bedX: 350, bedY: 350, bedZ: 350 },
  huge = { bedX: 420, bedY: 420, bedZ: 420 };
for (const c of [
  {},
  { ...big, diameter: 500, sectors: 6, rows: 1 },
  { ...big, diameter: 600, sectors: 6, rows: 2, staggerRings: 0, fd: 0.25, rimBand: 0 },
  { ...big, diameter: 700, sectors: 8, rows: 2, fd: 0.8 },
  { ...big, diameter: 400, sectors: 10, rows: 1, fd: 0.25 },
  { ...huge, diameter: 1000, sectors: 10, rows: 2, fd: 0.25, rimBand: 2 },
  { ...big, diameter: 600, sectors: 12, rows: 2 },
  { ...big, diameter: 380, sectors: 12, rows: 1, ribs: 3, ribHeight: 6, ringHeight: 6 },
  { ...big, diameter: 500, sectors: 14, rows: 1, rimBand: 0 },
  { ...big, diameter: 400, sectors: 16, rows: 1, fd: 0.8 },
  { diameter: 500, bedX: 325, bedY: 320, bedZ: 325, hubClamp: 0 },
  { ...big, diameter: 600, sectors: 12, rows: 2, seamJoint: 0, seamBolt: 3 },
]) {
  const m = build({ ...defaults, packPlates: 0, ...c }),
    strips = connectionCoupon(m).filter((x) => x.id.includes('-strip-'));
  nothingHangs([...m.parts.filter((x) => x.kind === 'panel'), ...strips, scaleGauge(m)], c);
}
