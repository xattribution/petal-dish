// Everything that holds a feed or a second reflector in front of the dish: optics first, then the printed legs, the crown
// they meet in and what hangs below it, then the mast on the hub.
import { bowlBody, bowlRear, BOWL } from './feed-solids.js';
import { mountChoice } from '../core/connections.js';
import { FEED_IGNORES, memoKey } from '../core/memo-keys.js';
import { volume, rotateBed } from '../core/mesh.js';
import { affine } from '../core/scene.js';
import { SettingError } from '../core/setting-error.js';
import { FEED, wavelength, lambdaOf, phaseOffset, offsetForFeedLength } from './optics.js';
import {
  CARTRIDGE,
  cartridgeFor,
  discFor,
  polarizerKind,
  polarizerSummary,
  polarizerMark,
  SETTINGS,
  CUP_WALL,
} from './polarization.js';
import { rfSummary } from './rf.js';
import { rad } from '../core/scene.js';
import {
  collarLayout,
  collarParts,
  pointerBody,
  indexLayout,
  indexRingBody,
  cartridgeBody,
  skewAxes,
  COLLAR,
  INDEX,
} from './clamp-solids.js';
import { discStack, discStem, stripDiscBody, indexPlateBody } from './disc-solids.js';
import { mastGeometry, mastBodies, cupDepthFor } from './mast.js';
import { crownBody, capBody, capPlace, plainStem, stemFlare, hangScrew, POCKET } from './crown.js';
import { planLeg, legProfile, legPieces, sleeveBody, sleevePlace, standing } from './rim-leg.js';
import { legSize, legCount, legsFitPetals, CROWN, PRESET } from './leg-size.js';
export { FEED, mastGeometry, legCount, legsFitPetals };
const FEED_TAU = 2 * Math.PI;
const fz = (r, p) => (r * r) / (4 * p.diameter * p.fd);
function hyperbola(p, ratio) {
  const f = p.diameter * p.fd,
    g = p.backFocus,
    zv = f * ratio,
    zc = (f + g) / 2,
    c = (f - g) / 2,
    a = zv - zc,
    b2 = c * c - a * a;
  if (!(g < 0 && a > 0 && a < c && b2 > 0))
    throw new SettingError(
      'Secondary vertex must lie between the two-focus midpoint and primary focus.',
      'secondaryPosition',
    );
  const surface = (r) => zc + a * Math.sqrt(1 + (r * r) / b2),
    R = p.diameter / 2,
    depth = fz(R, p);
  let lo = 0,
    hi = R;
  for (let i = 0; i < 70; i++) {
    const r = (lo + hi) / 2;
    if (surface(r) < f + ((depth - f) * r) / R) lo = r;
    else hi = r;
  }
  const intercept = (lo + hi) / 2,
    radius = intercept * 1.04,
    edgeZ = surface(radius),
    // a flat back: 10 mm behind the vertex for the insert, and at least 1.5 mm of plastic at the edge
    backZ = Math.max(zv + 10, edgeZ + 1.5),
    returnRadius = (intercept * (fz(60, p) - g)) / (surface(intercept) - g);
  const profile = Array.from({ length: 41 }, (_, i) => {
    const r = (radius * i) / 40;
    return [r, surface(r)];
  });
  return {
    primaryFocus: f,
    backFocus: g,
    vertex: zv,
    center: zc,
    c,
    a,
    b2,
    interceptRadius: intercept,
    radius,
    edgeZ,
    backZ,
    returnRadius,
    // half-angle over which the feed at the rear focus sees the dish's rays return
    feedAngle: (Math.atan2(intercept, surface(intercept) - g) * 180) / Math.PI,
    surface,
    ratio,
    profile,
  };
}
export function cassegrainGeometry(p) {
  let s,
    target = null;
  if (p.autoSecondary && p.frequencyGHz > 0) {
    target = Math.max(56, p.secondaryWaves * wavelength(p.frequencyGHz));
    if (target > p.diameter * 0.25)
      throw new SettingError(
        'Requested wavelength-sized secondary exceeds 25% of dish diameter. Use prime focus, a larger dish, or manual secondary geometry for an explicitly experimental layout.',
        'secondaryWaves',
      );
    let lo = Math.max(0.5001, (p.diameter * p.fd + p.backFocus) / (2 * p.diameter * p.fd) + 0.001),
      hi = 0.98;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (hyperbola(p, mid).radius * 2 > target) lo = mid;
      else hi = mid;
    }
    s = hyperbola(p, (lo + hi) / 2);
  } else s = hyperbola(p, p.secondaryPosition);
  if (s.radius < 28 - 1e-7 || s.radius > p.diameter * 0.125 + 1e-7)
    throw new SettingError(
      'Secondary must be at least 56 mm across and no more than 25% of the dish diameter for this compact support.',
      'secondaryPosition',
    );
  if (s.returnRadius > 13.5)
    throw new SettingError(
      'Returned ray bundle does not clear the 30 mm hub with 1.5 mm radial margin. Move the rear focus toward the vertex.',
      'backFocus',
    );
  return { ...s, targetDiameter: target };
}
// Gregorian collector: a concave ellipsoidal bowl just beyond the prime focus reflects the dish's rays down to a
// receive insert below the focus. Foci: F1 = the dish focus, F2 = the insert's phase center.
//  - The bowl's rim catches the dish's rim ray (plus a 3° spill margin), so it re-shapes itself with D and f/D.
//  - The insert sits where its cone of collection (half-angle θ) just reaches the bowl rim, so the bowl fills its beam.
//  - The insert must hide inside the bowl's own shadow: dish rays within the bowl's radius never arrive, so the cone
//    below F1 that they would have filled is dark (Wade, "Multiple reflector dish antennas": the feed's blockage angle
//    must be smaller than the subreflector's). The bowl is the smallest one that satisfies this, or N wavelengths
//    across when a frequency is set, whichever is larger.
//  - The insert cup stands on a mast from the hub inside the same dark cone; the bowl hangs from the crown.
export const GREGORIAN = { lip: 1.5, spill: 3, cupWall: CUP_WALL, maxFraction: 0.3 };
const deg = (r) => (r * 180) / Math.PI;
function requireMastSeat(p) {
  if (!p.hubFlat)
    throw new SettingError(
      'The feed mast seats on a flat hub front. Set Hub front to Flat; the hub sits in the shadow of the reflector above it, so nothing is lost.',
      'hubFlat',
      { hubFlat: 1 },
    );
  for (let i = 0; i < 4; i++)
    if (!mountChoice(p, i))
      throw new SettingError(
        'The feed mast bolts through the hub’s four mount holes. Set Hub to mount to through bolts.',
        'mountThrough',
        // no help where a single hole was set to an insert by hand
        p.mountThrough || Object.values(p.connections?.mounts ?? {}).includes(0) ? null : { mountThrough: 1 },
      );
}
export function gregorianGeometry(p) {
  requireMastSeat(p);
  const G = GREGORIAN,
    f = p.diameter * p.fd,
    R = p.diameter / 2,
    psi0 = 2 * Math.atan(R / (2 * f)),
    psiE = psi0 + (G.spill * Math.PI) / 180,
    theta = (p.collectorAngle * Math.PI) / 180;
  const lambda = lambdaOf(p),
    // With a polarizer the insert has to stand out of its cup: for the index ring clamped around it, and because the
    // cartridge needs a throat of its own length.
    needed = polarizerKind(p)
      ? Math.max(
          indexLayout(p).clamp + 1,
          Math.ceil(cartridgeFor(p).total + CARTRIDGE.room - cupDepthFor(p.collectorDiameter)),
        )
      : -Infinity,
    offset = Math.max(phaseOffset(p), needed);
  if (theta >= psiE - 1e-6)
    throw new SettingError(
      `The insert must collect over a narrower cone than this dish’s ${deg(psi0).toFixed(1)}° rim angle. Lower the insert half-angle or choose a deeper dish.`,
      'collectorAngle',
    );
  const insertR = p.collectorDiameter / 2 + G.cupWall,
    above = Math.max(0, -offset) + 2;
  const shadowAngle = (re) => 2 * Math.atan((re + G.lip) / (2 * f)),
    depthFor = (re) => re * (1 / Math.tan(theta) - 1 / Math.tan(psiE));
  const clearance = (re) => (depthFor(re) - above) * Math.tan(shadowAngle(re)) - (insertR + 1);
  let lo = 0,
    hi = R;
  for (let i = 0; i < 70; i++) {
    const mid = (lo + hi) / 2;
    if (clearance(mid) < 0) lo = mid;
    else hi = mid;
  }
  const minRadius = Math.max(hi, 28),
    re = !p.autoSecondary ? p.bowlDiameter / 2 : Math.max(minRadius, lambda ? (p.secondaryWaves * lambda) / 2 : 0);
  if (re < minRadius - 1e-6)
    throw new SettingError(
      `A ${p.bowlDiameter} mm bowl cannot hide a ${p.collectorDiameter} mm insert collecting ±${p.collectorAngle}°. Use at least ${Math.ceil(2 * minRadius)} mm, a smaller insert or a narrower angle.`,
      'bowlDiameter',
      Math.ceil(2 * minRadius) <= G.maxFraction * p.diameter ? { bowlDiameter: Math.ceil(2 * minRadius) } : null,
    );
  if (2 * re > G.maxFraction * p.diameter + 1e-6)
    throw new SettingError(
      `This layout needs a ${Math.ceil(2 * re)} mm bowl, over ${100 * G.maxFraction}% of the dish. Use a smaller insert, a narrower insert angle${lambda && re > minRadius + 1e-6 ? ', fewer bowl wavelengths' : ''} or a larger dish.`,
      'collectorDiameter',
    );
  const delta = depthFor(re),
    g = f - delta,
    c = delta / 2,
    zc = (f + g) / 2,
    te = re / Math.sin(psiE),
    ze = f + te * Math.cos(psiE),
    a = (te + Math.hypot(re, ze - g)) / 2,
    b2 = a * a - c * c,
    zv = zc + a;
  // Polar form about F1 (angle from +z): t(ψ) = b² / (a + c cos ψ); ψ = 0 is the bowl vertex.
  const profile = Array.from({ length: 97 }, (_, i) => {
    const psi = (psiE * i) / 96,
      t = b2 / (a + c * Math.cos(psi));
    return [t * Math.sin(psi), f + t * Math.cos(psi)];
  });
  // Ellipse magnification (1+e)/(1−e): every ray keeps tan(ψ/2) / tan(θ/2) constant, so the dish rim reaches the insert inside its edge.
  const magnification = Math.tan(psiE / 2) / Math.tan(theta / 2),
    rimInsertAngle = deg(2 * Math.atan(Math.tan(psi0 / 2) / magnification));
  return {
    primaryFocus: f,
    insertFocus: g,
    center: zc,
    a,
    c,
    b: Math.sqrt(b2),
    vertex: zv,
    radius: re,
    edgeZ: ze,
    rimAngle: deg(psi0),
    edgeAngle: deg(psiE),
    insertAngle: p.collectorAngle,
    rimInsertAngle,
    shadowAngle: deg(shadowAngle(re)),
    outerRadius: re + G.lip,
    blockage: ((re + G.lip) / R) ** 2,
    magnification,
    equivalentFD: magnification * p.fd,
    insertRadius: insertR,
    offset,
    neededOffset: offset > phaseOffset(p) ? needed : null,
    cupRim: g - offset,
    apexToInsert: zv - g,
    profile,
    minDiameter: 2 * minRadius,
    waves: lambda ? (2 * re) / lambda : null,
    nearField: lambda ? (2 * p.collectorDiameter ** 2) / lambda : null,
  };
}
// Polarizer disc: a flat reflector between the focus and the dish, which folds the focus back down to a feed on the mast.
// Sizes come from discDimensions (polarization.js); this adds the printed stack behind the strips and the feed's cup.
export function discGeometry(p) {
  requireMastSeat(p);
  const d = discFor(p),
    stack = discStack(d),
    offset = phaseOffset(p),
    f = p.diameter * p.fd;
  if (2 * stack.outer > GREGORIAN.maxFraction * p.diameter + 1e-6)
    throw new SettingError(
      `This layout needs a ${Math.ceil(2 * stack.outer)} mm disc, over ${100 * GREGORIAN.maxFraction}% of the dish. Use a slimmer feed or a larger dish.`,
      'feedOuter',
    );
  if (d.radius < DISC_MIN)
    throw new SettingError(
      'This disc would be too small for its marks and detents. Use a larger dish or a larger focal ratio.',
      'diameter',
    );
  return {
    ...d,
    ...stack,
    diameter: 2 * d.radius,
    outerDiameter: 2 * stack.outer,
    backZ: d.faceZ + stack.total,
    primaryFocus: f,
    offset,
    cupRim: d.feedZ - offset,
    shadowAngle: deg(2 * Math.atan(stack.outer / (2 * f))),
    blockage: (2 * stack.outer) ** 2 / p.diameter ** 2,
    profile: [
      [0, d.faceZ],
      [d.radius, d.faceZ],
    ],
  };
}
const DISC_MIN = 35;
// Optics that fix how high the crown stands: wavelength, the second reflector if there is one, and the feed's offset.
//   hung   what hangs under the crown: its flat back, the points [r, z] of its rear edge that the legs pass over, by how
//          much, and how short a stem may be. `flush`: it may also hang without one
function feedContext(p) {
  const secondary = p.feedMode === 2 ? cassegrainGeometry(p) : null,
    bowl = p.feedMode === 3 ? gregorianGeometry(p) : null,
    disc = p.feedMode === 4 ? discGeometry(p) : null;
  const hung = secondary
    ? {
        backZ: secondary.backZ,
        edge: [[secondary.radius, Math.max(secondary.edgeZ + 3, secondary.backZ)]],
        clear: 4,
        least: 10,
      }
    : disc
      ? { backZ: disc.backZ, edge: [[disc.outer, disc.backZ]], clear: 12, least: 30 }
      : bowl
        ? {
            backZ: bowl.vertex + BOWL.top,
            edge: bowlRear(bowl).map(([r, z]) => [r, z + bowl.vertex]),
            clear: 3,
            least: 10,
            flush: true,
          }
        : null;
  return { lambda: lambdaOf(p), secondary, bowl, disc, hung, offset: bowl ? bowl.offset : phaseOffset(p) };
}
// The stem between the crown and what hangs from it, for a crown of this radius: as short as lets the legs clear the edge
// of the hung part, in 5 mm steps. A stem of a few millimeters would leave no seat for the screw's head.
function stemFor(p, { hung }, radius) {
  if (!hung) return 0;
  const clears = (stem) => {
    const { lowerEdge } = legProfile(p, hung.backZ + stem, radius);
    return hung.edge.every(([r, z]) => r + 2 < radius + 1.5 || lowerEdge(r + 2) >= z + hung.clear);
  };
  if (hung.flush && clears(0)) return 0;
  for (let stem = hung.least; stem <= 400; stem += 5) if (clears(stem)) return stem;
  throw new SettingError(
    p.feedMode === 4
      ? 'The legs cannot pass the edge of the polarizer disc. Use a slimmer feed or a larger dish.'
      : 'The legs cannot pass the edge of the second reflector. Make it smaller, or use a larger dish.',
    p.feedMode === 4 ? 'feedOuter' : p.feedMode === 3 ? 'collectorAngle' : 'secondaryPosition',
  );
}
const crownFaceFor = (p, ctx, radius) =>
  ctx.hung ? ctx.hung.backZ + stemFor(p, ctx, radius) : p.diameter * p.fd - ctx.offset;
// How firmly the legs hold the crown, N per mm, and what one of them carries before it buckles. From a frame model with
// hinged feet on a rim whose own softness was calculated with finite elements at 500 mm (petals taken as glued together)
// and scaled to other sizes. E = 2000 MPa, PETG or ASA. Calculated, not measured.
function legStiffness(p, profile, count) {
  const { thick, chord, root, tip } = profile.size,
    // the rim's own stiffness where a leg stands, along the radius and along the axis: 500, 800 and 1200 mm
    at = Math.min(2, Math.max(0, p.diameter <= 800 ? (p.diameter - 500) / 300 : 1 + (p.diameter - 800) / 400)),
    rim = [
      [88, 70, 60],
      [19.6, 15, 12],
    ].map((k) => k[Math.floor(at)] + (at % 1) * ((k[Math.floor(at) + 1] ?? 0) - k[Math.floor(at)])),
    a = rad(profile.angle),
    [c, s] = [Math.cos(a), Math.sin(a)],
    L = profile.length,
    E = 2000,
    area = 2 * chord * thick,
    deep = area * ((root + tip) / 4 - chord / 2) ** 2,
    flat = (2 * chord * thick ** 3) / 12,
    along = 1 / ((c * c) / rim[0] + (s * s) / rim[1] + L / (E * area));
  return {
    side: 0.82 * (count / 2) * c * c * along,
    axis: count * (s * s * along + (3 * E * deep) / L ** 3),
    buckling: (Math.PI ** 2 * E * flat) / L ** 2,
  };
}
export function feedGeometry(p, layout, settle = true) {
  if (!p.feedMode) return null;
  const count = legCount(p, layout.n);
  if (!legsFitPetals(p, layout.n))
    throw new SettingError(
      'The legs do not fit these petals: each stands in the middle of its own. Use automatic petals.',
      'sectors',
      { sectors: 0 },
    );
  const ctx = feedContext(p),
    { lambda, secondary, bowl, disc, offset } = ctx,
    mast = bowl
      ? mastGeometry(p, bowl.cupRim, p.collectorDiameter, layout.n, bowl.shadowAngle)
      : disc
        ? mastGeometry(p, disc.cupRim, p.feedOuter, layout.n, disc.shadowAngle)
        : null,
    plan = planLeg(p, (radius) => crownFaceFor(p, ctx, radius), count),
    profile = legProfile(p, plan.face, plan.radius),
    stemHeight = stemFor(p, ctx, plan.radius),
    outer = layout.rows - 1,
    phase = p.staggerRings ? ((outer % 2) * Math.PI) / layout.n : 0,
    legs = Array.from({ length: count }, (_, i) => ({ number: i + 1, angle: phase + (i * FEED_TAU) / count }));
  // warnings: something to act on in this design. notes: what holds for every design of the kind.
  const warnings = [],
    notes = [
      'Prototype: no wind, payload or RF performance rating. The hook, the crown and the thread have not been printed. Print one leg and one petal first, and leave them loaded in the sun for a week.',
      'Print the legs as they are, with openings. A leg printed solid would shade about four times as much.',
    ];
  if (!lambda) notes.push('No frequency is entered, so wavelengths, gain and RF tolerances are left out.');
  if (p.feedMode === 1 && offset === 0)
    warnings.push(
      'The feed length below the crown is not entered yet (it is 0), so the crown stands at the focus and the legs are too short. Do not print them yet.',
    );
  if (secondary) {
    notes.push(
      'Hyperbolic ray geometry is not electromagnetic validation. A frequency-specific rear feed remains required.',
    );
    if (lambda && (2 * secondary.radius) / lambda < 5)
      warnings.push(
        'Secondary is below five wavelengths: diffraction requires full-wave or hybrid electromagnetic analysis.',
      );
  }
  if (bowl) {
    notes.push(
      'Ellipsoidal ray geometry is not an electromagnetic validation; measure the assembled collector against a reference antenna.',
    );
    if (bowl.waves !== null && bowl.waves < 5)
      warnings.push(
        `The bowl is ${bowl.waves.toFixed(1)} wavelengths across. Below about 5 λ diffraction dominates and much of the bowl’s gain is lost; prime focus will outperform it at this frequency.`,
      );
    else if (bowl.waves !== null && bowl.waves < 10)
      warnings.push(
        `The bowl is ${bowl.waves.toFixed(1)} wavelengths across. Dual reflectors work best above about 10 λ; expect some diffraction loss.`,
      );
    if (bowl.neededOffset !== null)
      warnings.push(
        `The cartridge needs an insert at least ${Math.ceil(bowl.offset + mast.cupDepth)} mm long from its back to its mouth. The cup is placed for that length. Enter the real height of the mouth above the cup rim when it is more than ${bowl.offset} mm.`,
      );
    if (bowl.nearField !== null && bowl.apexToInsert < bowl.nearField)
      warnings.push(
        `The bowl is inside the insert’s near field at this frequency (${bowl.apexToInsert.toFixed(0)} mm, wants ${bowl.nearField.toFixed(0)} mm), so its efficiency is less certain than the estimate suggests.`,
      );
    if (bowl.blockage > 0.05)
      notes.push(`The bowl shades ${(100 * bowl.blockage).toFixed(1)}% of the dish. A larger dish loses less to it.`);
  }
  if (disc) {
    if (p.plasticEr < 2.5 || p.plasticEr > 3)
      warnings.push(
        'The strip disc was calculated for a plastic permittivity of 2.5 to 3.0. Measure the axial ratio before relying on it.',
      );
    if (disc.blockage > 0.05)
      notes.push(
        `The disc shades ${(100 * disc.blockage).toFixed(1)}% of the dish. A slimmer feed lets it shrink, and so does a larger dish.`,
      );
  }
  const g = {
    legCount: count,
    mode: ['', 'prime-focus', 'cassegrain', 'gregorian-collector', 'polarizer-disc'][p.feedMode],
    bowl,
    disc,
    mast,
    legs,
    leg: {
      thickness: profile.size.thick,
      length: profile.length,
      angle: profile.angle,
      reach: profile.reach,
      pieces: plan.places.length + 1,
      places: plan.places,
      turns: plan.turns.map((t) => t.turn),
      preset: PRESET * profile.length,
    },
    crownFace: plan.face,
    crownRadius: plan.radius,
    crownTop: plan.face + CROWN.height + CROWN.proud + CROWN.cap,
    phase,
    secondary,
    stemHeight,
    screw: secondary || bowl ? hangScrew(stemHeight) : null,
    offset,
    lambda,
    // how far the feed may move: 1 mm or lambda / 50
    targetMovement: Math.min(1, lambda === null ? 1 : lambda / 50),
    stiffness: legStiffness(p, profile, count),
    surfaceRmsBudget: lambda ? lambda / 40 : null,
    warnings,
    notes,
  };
  g.hold = feedHold(p, g, layout, profile, settle);
  return g;
}
// How the feed is held and where its polarizer sits. Printed parts depend on this; the settings that only turn them do not
// (see feedPose).
function feedHold(p, g, layout, profile, settle) {
  if (p.feedMode === 2) return null;
  const axes = skewAxes(g),
    // the depth below the crown's lower face at which the legs have come down to radius r
    below = (r) => (r <= g.crownRadius + 1.5 ? 0 : Math.max(0, g.crownFace - profile.lowerEdge(r))),
    cartridge = polarizerKind(p) === 'cartridge' ? cartridgeFor(p) : null,
    ring = cartridge ? indexLayout(p) : null,
    collar = p.feedCollar && p.feedMode === 1 ? collarLayout(p, g, below) : null;
  let mouthZ = null,
    need = null,
    least = null;
  if (p.feedMode === 1) {
    // The mouth is at the focus, but no nearer to the crown than the parts around the feed allow. A feed that is shorter,
    // or whose length is not entered yet, is drawn at that length.
    need = Math.max(
      (collar ? collar.height + COLLAR.ring : 0) + (ring ? ring.clamp + 1 : 0),
      cartridge ? (collar ? collar.seat : below(p.feedOuter / 2 + 1)) + cartridge.total + CARTRIDGE.room : 0,
      // the legs have to be outside the index ring's ears where these begin
      ring ? below(ring.reach + 1.5) + ring.clamp : 0,
    );
    const length = -g.offset;
    // A longer feed lifts the crown and the legs get steeper, so the parts need more room: name a length that is still
    // enough once it is entered.
    least = Math.ceil(need);
    if (settle)
      try {
        const at = (mm) => feedGeometry({ ...p, phaseUnits: 0, phaseOffset: -mm }, layout, false).hold.need;
        for (let q = at(least); q > least; q = at(least)) least = Math.ceil(q);
      } catch {
        // the legs do not reach that far
      }
    if (length !== 0 && length < need)
      g.warnings.push(
        `The feed is too short for the parts around it. They need its mouth at least ${least} mm below the crown; ${length > 0 ? `${+length.toFixed(1)} mm is entered` : 'the entered phase center is above the crown'}.`,
      );
    mouthZ = g.crownFace - Math.max(length, need);
    if (collar) collar.minLength = least;
  } else mouthZ = g.mast.cupRim + g.offset;
  return { zero: axes.zero, collar, cartridge, ring, mouthZ, need, least };
}
// The angle of each part that turns, in radians about the dish axis, counterclockwise seen from in front of the dish.
// A circular signal has no skew angle: the probe then stands at the scale's zero.
export function feedPose(p, g) {
  const zero = g.hold?.zero ?? 0,
    probe = zero + (p.polarization ? 0 : rad(p.feedSkew)),
    kind = polarizerKind(p),
    mark = kind
      ? polarizerMark(g.disc ? 'disc' : g.bowl ? 'gregorian' : 'prime', kind, SETTINGS[p.polarization])
      : null;
  return { fixed: 0, zero, probe, polarizer: probe + (mark ? rad(mark.front) : 0) };
}
const transform = (mesh, fn) => ({ v: mesh.v.map(fn), f: mesh.f });
const flip = (mesh) => transform(mesh, ([x, y, z]) => [x, -y, -z]);
const lift = (mesh, z) => transform(mesh, ([x, y, q]) => [x, y, q + z]);
// Solid plastic, g per mm3, for what the legs carry: on the heavy side.
const DENSITY = 1.27e-3;
// How far the feed moves when the dish turns from lying flat to upright: everything at the crown, and the feed itself at
// prime focus, pulling sideways or along the axis.
function legMovement(p, g, hung) {
  const load = hung + (p.feedMode === 1 ? p.feedPayload : 0),
    force = (load / 1000) * 9.80665;
  return { load, movement: Math.max(force / g.stiffness.side, force / g.stiffness.axis) };
}
// What the page, the guide and the exports read: the memoized geometry plus everything that follows the settings which
// only turn parts, worked out anew on every build. Plain data, so it can cross from the worker to the page.
function describeFeed(p, g, hung) {
  const pose = feedPose(p, g),
    degrees = (a) => (a * 180) / Math.PI,
    { hold, ...rest } = g,
    kind = polarizerKind(p),
    dims = kind === 'strips' ? g.disc : hold?.cartridge,
    polarizer = kind
      ? { ...polarizerSummary(p, dims), probeAzimuth: degrees(pose.probe), azimuth: degrees(pose.polarizer) }
      : null,
    collar =
      p.feedCollar && hold
        ? {
            kind: hold.collar ? 'collar' : 'cup',
            zeroAzimuth: degrees(hold.zero),
            skew: p.polarization ? 0 : p.feedSkew,
            bore: hold.collar ? 2 * hold.collar.bore : 2 * g.mast.cupBore,
            // how far below the crown (collar) or below the cup's rim (cup) the back of the feed rests
            seat: hold.collar ? hold.collar.seat : g.mast.cupDepth,
            minLength: hold.collar ? hold.collar.minLength : null,
            height: hold.collar ? hold.collar.height : null,
          }
        : null,
    rf = rfSummary(p, { ...g, polarizer: { dims } }),
    carried = legMovement(p, g, hung),
    loose =
      carried.movement > g.targetMovement
        ? [
            `The legs may let the feed move ${carried.movement.toFixed(1)} mm under the ${Math.round(carried.load)} g it carries (calculated). The aim is ${g.targetMovement.toFixed(1)} mm. ${g.leg.angle < 15 ? 'They lie almost flat: a longer feed or a larger focal ratio makes them stand steeper.' : 'A smaller focal ratio makes them shorter.'}`,
          ]
        : [];
  return {
    ...rest,
    ...carried,
    polarizer,
    collar,
    rf,
    feedMouth: hold?.mouthZ ?? null,
    provisional: p.feedMode === 1 && g.offset === 0,
    warnings: [...rf.warnings, ...g.warnings, ...loose],
  };
}
let feedMemo = { key: null };
export function appendFeedParts(m, api) {
  if (!m.p.feedMode) return;
  const { patch, printMesh, bounds } = api,
    p = m.p;
  // The feed parts never depend on the aiming pose, the mount or the signal chosen: such a rebuild replays the parts made
  // last time and only turns them. `turn` names the angle in feedPose that a part follows; `places` gives the copies of a
  // part of which there are several, each with its angle and, where it is not at angle 0 in its mesh, a matrix.
  const key = memoKey(p, FEED_IGNORES);
  const place = (g, id, name, mesh, printing, turn = 'fixed', places = null) => {
    const pm = printing || printMesh(mesh),
      dim = bounds(pm).size;
    // The legs and the mast are cut to fit; what is left is as wide as the optics ask for.
    const wide = Math.max(dim[0], dim[1]);
    if (dim[0] > p.bedX - 2 * p.margin + 1e-6 || dim[1] > p.bedY - 2 * p.margin + 1e-6 || dim[2] > p.bedZ - 2)
      throw new SettingError(
        dim[2] > p.bedZ - 2
          ? `${name}: ${Math.ceil(dim[2])} mm tall. This needs a printer at least ${Math.ceil(dim[2] + 2)} mm high.`
          : `${name}: ${Math.ceil(wide)} mm across. With ${p.margin} mm of margin this needs a print bed at least ${Math.ceil(wide + 2 * p.margin)} mm wide and deep, a ${p.feedMode === 2 ? 'smaller second reflector' : 'slimmer feed'} or a smaller dish.`,
        dim[2] > p.bedZ - 2 ? 'bedZ' : p.bedX <= p.bedY ? 'bedX' : 'bedY',
      );
    const part = {
      id,
      name,
      mesh,
      print: pm,
      output: pm,
      supportMeshes: [],
      dim,
      qty: places?.length ?? 1,
      kind: 'feed',
      row: -1,
      angle: 0,
      bedRotation: 0,
      spec: { holes: [] },
    };
    m.parts.push(part);
    for (const at of places ?? [{ a: feedPose(p, g)[turn] }]) m.instances.push({ part, ...at });
    return part;
  };
  const layout = m.layout.n + 'x' + m.layout.rows;
  if (feedMemo.key === key && feedMemo.layout === layout) {
    m.feed = describeFeed(p, feedMemo.g, feedMemo.hung);
    for (const args of feedMemo.adds) place(feedMemo.g, ...args);
    return;
  }
  const g = feedGeometry(p, m.layout),
    adds = [],
    add = (...args) => {
      adds.push(args);
      return place(g, ...args);
    };
  // Each part is built in its own frame for Float32 precision and lifted into place after meshing.
  addLegs(p, g, { add, printMesh });
  const { collar, cartridge, ring, mouthZ } = g.hold ?? {};
  addCrown(p, g, { add, printMesh });
  if (g.bowl) {
    const bm = lift(bowlBody(g.bowl).mesh(), g.bowl.vertex);
    add('feed-bowl', 'Collector bowl', bm, printMesh(flip(bm)));
  }
  if (g.secondary) {
    const mesh = secondaryMesh(p, g.secondary, patch);
    add('secondary-reflector', 'Secondary reflector', mesh, printMesh(flip(mesh)));
  }
  if (g.disc) {
    const d = g.disc,
      sheet = stripDiscBody(d, d).mesh(),
      up = d.faceZ + d.plastic;
    add('feed-disc', 'Polarizer disc', lift(flip(sheet), up), printMesh(sheet), 'polarizer');
    add('feed-index-plate', 'Polarizer index plate', lift(indexPlateBody(d).mesh(), up), null, 'polarizer');
  }
  if (g.mast) {
    // the four mount holes sit a quarter turn apart, so the mast can stand with its scale's zero on either side
    const pieces = mastBodies(p, g.mast),
      turn = p.feedCollar ? 'zero' : 'fixed';
    pieces.forEach((s, i) => {
      const [id, name] =
        pieces.length === 1
          ? ['feed-mast', 'Feed mast']
          : i === 0
            ? ['feed-mast-foot', 'Feed mast, foot']
            : i === pieces.length - 1
              ? ['feed-mast-cup', 'Feed mast, cup']
              : [`feed-mast-middle-${i}`, `Feed mast, middle ${i}`];
      add(id, name, lift(s.mesh(), g.mast.footZ), null, turn);
    });
  }
  if (collar) {
    const rm = pointerBody(collar).mesh();
    add(
      'feed-pointer',
      'Feed pointer ring',
      lift(rm, g.crownFace - collar.height - COLLAR.ring),
      printMesh(rm),
      'probe',
    );
  }
  if (cartridge) {
    const rm = indexRingBody(ring).mesh(),
      qm = cartridgeBody(p, ring, cartridge).mesh(),
      down = p.feedMode === 1,
      // the flange turns between the feed's mouth and the ring's lip, with half the play on each side
      rest = INDEX.flange + INDEX.play / 2;
    add(
      'feed-index-ring',
      'Polarizer index ring',
      down ? lift(flip(rm), mouthZ + ring.clamp) : lift(rm, mouthZ - ring.clamp),
      printMesh(rm),
      'probe',
    );
    add(
      'feed-cartridge',
      'Polarizer cartridge',
      down ? lift(qm, mouthZ - rest) : lift(flip(qm), mouthZ + rest),
      printMesh(qm),
      'polarizer',
    );
  }
  // what the legs carry, as solid plastic
  const hung = m.parts.filter((q) => HUNG.includes(q.id)).reduce((sum, q) => sum + volume(q.mesh) * DENSITY, 0);
  m.feed = describeFeed(p, g, hung);
  feedMemo = { key, layout, g, adds, hung };
}
const HUNG = ['feed-crown', 'feed-cap', 'feed-bowl', 'secondary-reflector', 'feed-disc', 'feed-index-plate'];
// The legs: drawn as they sit on the dish, printed flat and bent the way they are when free.
function addLegs(p, g, { add, printMesh }) {
  const { places, turns } = g.leg,
    size = legSize(p.diameter),
    seated = legProfile(p, g.crownFace, g.crownRadius),
    free = legProfile(p, g.crownFace, g.crownRadius, true),
    at = g.legs.map(({ angle }) => ({ a: angle })),
    printed = legPieces(free, places).map((s, i) => printMesh(rotateBed(s.mesh(), turns[i])));
  legPieces(seated, places).forEach((s, i) => {
    const [id, name] = !places.length
      ? ['feed-leg', 'Feed leg']
      : i === 0
        ? ['feed-leg-hook', 'Feed leg, hook half']
        : i === places.length
          ? ['feed-leg-tip', 'Feed leg, tip half']
          : [`feed-leg-middle-${i}`, `Feed leg, middle ${i}`];
    add(
      id,
      places.length > 1 ? name.replace('half', 'end') : name,
      s.transform(standing(size)).mesh(),
      printed[i],
      'fixed',
      at,
    );
  });
  if (places.length) {
    const s = sleeveBody(size, places);
    add(
      'feed-leg-sleeve',
      'Feed leg sleeve',
      s.mesh(),
      null,
      'fixed',
      g.legs.flatMap(({ angle }) => places.map((f) => ({ a: angle, matrix: affine(sleevePlace(seated, f)) }))),
    );
  }
}
// The crown with what is printed below it, and the cap.
function addCrown(p, g, { add, printMesh }) {
  const { collar } = g.hold ?? {},
    base = { angles: g.legs.map((l) => l.angle), thick: g.leg.thickness, radius: g.crownRadius },
    parts = collar ? collarParts(collar) : null,
    stem = g.stemHeight,
    below = parts
      ? parts.add
      : g.disc
        ? discStem(stem, g.hold.zero).union(stemFlare(12))
        : stem
          ? plainStem(stem)
          : null,
    cable = p.feedMode === 1 ? COLLAR.cable : 2.3;
  let s = crownBody({
    ...base,
    hole: cable,
    below,
    pocket: g.screw ? g.screw.pocket : POCKET,
    adapters: p.feedMode === 1 && !collar ? g.legs.map((l) => l.angle + Math.PI / g.legCount) : [],
  });
  for (const cut of parts?.cuts ?? []) s = s.subtract(cut);
  const mesh = lift(s.mesh(), g.crownFace);
  add(
    'feed-crown',
    collar ? 'Crown with feed collar' : g.disc ? 'Crown with disc stem' : stem ? 'Crown with stem' : 'Crown',
    mesh,
    printMesh(below ? flip(mesh) : mesh),
  );
  const cap = capBody(g.crownRadius).mesh();
  add('feed-cap', 'Crown cap', lift(transform(cap, capPlace), g.crownFace), printMesh(cap));
}
// The Cassegrain secondary, with the blind pocket for its insert: 7 mm deep at the center, whatever the thickness there.
function secondaryMesh(p, s, patch) {
  const pocket = 1 - 7 / (s.backZ - s.vertex),
    h = { r0: 0, r1: 2.8, a0: 0, a1: FEED_TAU },
    front = (x, y) => s.surface(Math.hypot(x, y)),
    back = () => s.backZ;
  return patch(
    {
      r0: 0,
      r1: s.radius,
      a0: 0,
      a1: FEED_TAU,
      levels: [front, (x, y) => front(x, y) + pocket * (back() - front(x, y)), back],
      layers: [{}, { holes: [h] }],
      gridBoxes: [h],
    },
    p,
  );
}
export { feedManifest, feedHardware, feedHardwareCSV, feedGuide } from './feed-text.js';
