// What the mount has to hold: the dish's weight about the elevation axis and the wind on it, against what the elevation
// drive or clamp can take. Estimates for comparing designs, not ratings: nothing here was measured on a printed mount.
// Pure: no geometry kernel.
import { DRIVE } from './drive.js';
const { PI, cos, sin, sqrt, max } = Math,
  deg = PI / 180,
  G = 9.80665;
// Drag, side-force and moment coefficients of a solid paraboloid, on q·area (and diameter, for the moment about its
// vertex): the worst wind direction for each, as tower design tables give them.
export const WIND = { air: 1.225, drag: 1.55, side: 0.47, moment: 0.146, speeds: [10, 15, 20] };
// Friction clamp: a wing nut turned hard by hand (1.5 N·m on M8, nut factor 0.2) on plastic (0.25) at the faces' mean
// friction radius. Gear: bending at the root of one tooth carrying everything over 10 mm of its width. ASA breaks near
// 36 MPa in the layer plane; a third of that is allowed in a gust and 8 MPa for good, because plastic creeps.
export const HOLD = { preload: { 6: 1250, 8: 940, 10: 750 }, friction: 0.25, radius: 21.7, gust: 12, sustained: 8 };
const TOOTH = (() => {
  const m = DRIVE.module,
    root = (PI * m) / 2 + 2 * 1.25 * m * Math.tan(DRIVE.flank * deg);
  return { height: 2.25 * m, root, width: 10 };
})();
export const toothStress = (torque) =>
  (6 * ((torque * 1000) / DRIVE.pitchR) * TOOTH.height) / (TOOTH.width * TOOTH.root ** 2);
const torqueFor = (stress) => stress / toothStress(1);
const area = (d) => (PI * (d / 1000) ** 2) / 4,
  pressure = (v) => (WIND.air * v * v) / 2;

// masses: [[x, y, z] in the cradle frame about the elevation axis, grams]; vertex: how far the dish's vertex stands ahead
// of the axis, mm. Torques in N·m.
export function elevationLoads({ masses, range, diameter, vertex, drive, clamps, clampBolt }) {
  const total = masses.reduce((s, [, g]) => s + g, 0) / 1000,
    at = (k) => masses.reduce((s, [q, g]) => s + g * q[k], 0) / 1000 / total,
    ahead = at(1),
    above = at(2);
  let gravity = 0;
  for (let e = range[0]; e <= range[1]; e++)
    gravity = max(gravity, Math.abs(((total * G) / 1000) * (ahead * cos(e * deg) - above * sin(e * deg))));
  const wind = (v) => pressure(v) * area(diameter) * (WIND.moment * diameter + WIND.side * vertex) * 1e-3,
    hold = drive ? torqueFor(HOLD.gust) : (clamps * HOLD.friction * HOLD.preload[clampBolt] * HOLD.radius) / 1000,
    sustained = drive ? torqueFor(HOLD.sustained) : hold,
    spare = hold - gravity;
  return {
    mass: total,
    ahead,
    gravity,
    wind: WIND.speeds.map((speed) => ({ speed, torque: wind(speed) })),
    hold,
    sustained,
    by: drive ? 'gear' : 'friction',
    // the wind at which weight and wind together reach what the mount holds
    windLimit: spare > 0 ? sqrt(spare / wind(1)) : 0,
    holdsWeight: gravity <= sustained,
  };
}
// A tripod under a dish faced by the wind: the speed that tips it as built, and the ballast under its center for 10 m/s.
export function tipping({ mass, footRadius, axisHeight, comOffset, diameter }) {
  const edge = footRadius / 2 / 1000,
    arm = axisHeight / 1000,
    push = (v) => pressure(v) * area(diameter) * WIND.drag * arm,
    keep = mass * G * max(0, edge - comOffset / 1000);
  return {
    tipSpeed: sqrt(keep / push(1)),
    ballast: max(0, (push(10) - keep) / (G * edge)),
  };
}
