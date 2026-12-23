import {
  feedMesh,
  feedCylinder,
  feedTransform,
  feedPuckBody,
  feedContinuousSocket,
  feedSocketBody,
  feedIntegralSocket,
  bowlBody,
  mastBodies,
} from './feed-solids.js';
import { mountChoice } from '../core/connections.js';
import { FEED_IGNORES, memoKey } from '../core/memo-keys.js';
import { FASTENER } from '../core/params.js';
import { volume } from '../core/mesh.js';
import { hubFace } from '../dish/datums.js';
import { bowlBack } from './feed-solids.js';
import { rad } from '../core/scene.js';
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
import {
  collarLayout,
  collarBody,
  pointerBody,
  indexLayout,
  indexRingBody,
  cartridgeBody,
  skewAxes,
  COLLAR,
  INDEX,
} from './clamp-solids.js';
import { discStack, discStem, stripDiscBody, indexPlateBody } from './disc-solids.js';
export { FEED };
const FEED_TAU = 2 * Math.PI;
const fz = (r, p) => (r * r) / (4 * p.diameter * p.fd);
const datumAt = (p, r) => ({
  r,
  front: fz(r, p),
  rear: fz(r, p) - p.thickness * Math.hypot(1, r / (2 * p.diameter * p.fd)) - 3, // the shell is measured square to it
  slope: r / (2 * p.diameter * p.fd),
  holes: [],
});
// Rod cuts: up to ROD_TARGET_CUT the rods start 20 mm inside the rim; beyond that the datum moves in toward the hub
// (shorter, stiffer rods), and no rod may exceed ROD_MAX_CUT (one-meter stock). Automatic sizing picks solid stock from
// ROD_STOCK (mm).
export const ROD_TARGET_CUT = 580,
  ROD_MAX_CUT = 1000,
  ROD_STOCK = [4, 5, 6, 6.35, 8, 10, 12, 12.7];
// feedDatum: the outermost radius, in 5 mm steps from the rim inward, whose rod is at most ROD_TARGET_CUT long and no
// steeper than ROD_MAX_ANGLE (the steepest bore the petal sockets were validated for). If none is (a long focus, where the
// rise alone is most of the rod), the rim: moving in would barely shorten the rod and would narrow the support.
const datumMemo = new Map(),
  DATUM_MIN = 110;
const rodTooLong = (cut) =>
  `The feed rods would be about ${Math.round(cut)} mm long, over the ${ROD_MAX_CUT} mm limit for the compact fittings. Lower the focal ratio (f/D), choose a smaller dish, or use the Cassegrain layout.`;
export const ROD_MAX_ANGLE = 62;
// The memo ignores the aiming pose, the mount and plate packing, which never move the datum: without that, every elevation
// step on a large Gregorian dish re-ran the whole search (about 30 s).
export function feedDatum(p) {
  const key = memoKey(p, FEED_IGNORES);
  if (datumMemo.has(key)) return datumMemo.get(key);
  const rim = p.diameter / 2 - 20;
  let r = rim;
  if (p.feedMode) {
    const ctx = feedContext(p),
      span = (x) => {
        try {
          return rodSpan(p, datumAt(p, x), ctx, p.rodDiameter || 8);
        } catch {
          return null;
        }
      },
      angle = (s) => (Math.asin((s.upperZ - s.lowerZ) / s.distance) * 180) / Math.PI,
      ok = (s) => s && s.cut <= ROD_TARGET_CUT && angle(s) <= ROD_MAX_ANGLE;
    // Scan the 5 mm grid from the rim inward for the first radius that qualifies, as before, but only as far as the rod
    // stays shallow enough: moving in always steepens the rod (its length is not monotone), so a binary search finds the
    // innermost shallow-enough radius first. That cuts the scan from up to 90 full seat searches (a minute on long-focus
    // Gregorian dishes) to a handful. A radius with no rod at all counts as too steep: the seat fails far in.
    const xs = [];
    for (let x = rim; x >= DATUM_MIN; x -= 5) xs.push(x);
    const seen = new Map(),
      at = (i) => {
        if (!seen.has(i)) seen.set(i, span(xs[i]));
        return seen.get(i);
      },
      steep = (i) => {
        const q = at(i);
        return !q || angle(q) > ROD_MAX_ANGLE;
      };
    if (!ok(at(0)) && !steep(0)) {
      let lo = 0,
        hi = xs.length - 1;
      if (!steep(hi)) lo = hi;
      else
        while (hi - lo > 1) {
          const mid = (lo + hi) >> 1;
          if (steep(mid)) hi = mid;
          else lo = mid;
        }
      for (let i = 1; i <= lo; i++)
        if (ok(at(i))) {
          r = xs[i];
          break;
        }
    } else if (!at(0))
      for (let i = 1; i < xs.length; i++)
        if (ok(at(i))) {
          r = xs[i];
          break;
        } // no rod at the rim itself: scan it all, as before
    // Too long a rod is known here, before any petal is built: say so now, and what to change (it used to surface only
    // after a full build).
    const fin = seen.get(xs.indexOf(r)) ?? span(r);
    if (fin && fin.cut > ROD_MAX_CUT + 1e-6) throw new SettingError(rodTooLong(fin.cut), 'fd');
  }
  const d = datumAt(p, r);
  if (datumMemo.size > 64) datumMemo.clear();
  datumMemo.set(key, d);
  return d;
}
// The datum for a layout and the ring that carries the rod sockets: the outermost ring that can hold a socket at or inside
// feedDatum's radius, with 23 mm each way along the petal for the socket and 8 mm more to the ring seams, flanges and
// gussets. A datum that would land on a ring seam moves in to the ring below. Ring edges are taken conservatively: the inner
// one at the full radius's share, 45 + (R − 45)·j/rows, a few mm outside the polygon's true edge, the outer one at the flat.
export function rodDatum(p, n, rows) {
  const cap = feedDatum(p).r,
    R = p.diameter / 2,
    end = R * Math.cos(Math.PI / n);
  for (let j = rows - 1; j >= 0; j--) {
    const inner = 45 + ((R - 45) * j) / rows,
      outer = j === rows - 1 ? Infinity : 45 + ((end - 45) * (j + 1)) / rows,
      lo = Math.max(78, inner + 8) + 23,
      hi = Math.min(cap, outer - 8 - 23);
    if (hi > lo) return { row: j, d: datumAt(p, hi) };
  }
  return null;
}
export const feedRow = (p, n, rows) => rodDatum(p, n, rows)?.row ?? -1;
// Rod count: the setting, or automatic (0): four rods when the petal count divides by 4 (8, 12, 16), three for 6.
// Rods land on matching petals, so 10 and 14 petals cannot carry evenly spaced rods (0 here).
export const rodCount = (p, n) => p.feedLegs || (n % 4 === 0 ? 4 : n % 3 === 0 ? 3 : 0);
export function feedFits(p, n, rows) {
  if (!p.feedMode) return true;
  const legs = rodCount(p, n);
  if (!legs || n % legs) return false;
  const at = rodDatum(p, n, rows);
  // Beside the rod's socket a bolt's driver needs 27 mm from the seam to the middle of the petal, a printed screw on its way
  // in 43 mm, and more beside a thick rod.
  const beside = p.seamJoint === 5 ? 43.3 + 0.6 * Math.max(0, p.rodDiameter - 6.35) : 27;
  return !!at && at.d.r * Math.sin(Math.PI / n) > beside;
}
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
//  - The insert cup stands on a tube mast from the hub inside the same dark cone; the rods socket into the bowl.
export const GREGORIAN = {
  wall: 3,
  lip: 1.5,
  spill: 3,
  cupWall: CUP_WALL,
  cupFloor: 3,
  flange: 6,
  footR: 38,
  coax: 6,
  maxFraction: 0.3,
};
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
        p.mountThrough ? null : { mountThrough: 1 },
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
// Collector rod seat: the bowl wall thickens where each rod goes in, between the flat top and the rim. Nothing hangs
// below the rim. The rod runs just above the back cone, enters at the rim and ends inside the thickened wall:
//  - its bore keeps 1.5 mm of wall over the reflecting face and 1.5 mm under the flat top;
//  - the cross bolt sits where the rod clears the back cone, so its washers bear on flat faces in open air;
//  - the seat is the rod collar swept at 45° up to the flat top, so in print (bowl on its top) it stands on the bed
//    and every face under it is 45° or steeper.
export const SEAT = {
  wall: 2.5,
  floor: 1.5,
  gap: 0.5,
  front: 1.5,
  roof: 1,
  mouth: 1,
  washerGap: 0.5,
  minEngagement: 8,
};
export function collectorSeat(p, bowl, datum, rodD) {
  const rb = (rodD + p.rodClearance) / 2,
    ha = rb + SEAT.wall,
    hb = ha,
    washer = rodD >= 6 ? 7 : 5,
    k = Math.max(0.8, Math.min(2, ha - washer / 2 - 0.25)),
    re = bowl.radius;
  const cap = bowl.vertex + GREGORIAN.wall,
    front = bowl.profile,
    end = SEAT.floor + SEAT.gap,
    target = Math.max(10, Math.ceil(1.6 * rodD));
  const back = bowlBack(bowl.profile, GREGORIAN.wall, cap),
    backAt = (r) => {
      if (r > re) return -Infinity;
      for (let i = 1; i < back.length; i++)
        if (back[i][0] >= r) {
          const [r0, z0] = back[i - 1],
            [r1, z1] = back[i];
          return z0 + ((z1 - z0) * (r - r0)) / (r1 - r0 || 1);
        }
      return back.at(-1)[1];
    };
  // (a, b): a along the rod's outward-up normal in its radial plane, b tangential. Chamfered square.
  const section = [
    [ha, hb - k],
    [ha - k, hb],
    [-(ha - k), hb],
    [-ha, hb - k],
    [-ha, -(hb - k)],
    [-(ha - k), -hb],
    [ha - k, -hb],
    [ha, -(hb - k)],
  ];
  // One seat for a given rod angle, mouth radius and engagement: the lowest axis that clears everything, or null.
  const place = (alpha, rm, engagement) => {
    const c = Math.cos(alpha),
      s = Math.sin(alpha),
      t = s / c,
      ax = [c, -s],
      u1 = [s, c];
    const rEnd = rm - engagement * c,
      rBolt = rm - (engagement / 2) * c,
      rB = rEnd - end * c,
      L = (rm - rB) / c;
    // axis height at r: zr + (re − r)·tan α; every clearance only improves as the axis rises, so bisect for the lowest
    const ok = (zr) => {
      const zB = zr + (re - rB) * t,
        apex = [rB - rb * Math.SQRT2 * u1[0], zB - rb * Math.SQRT2 * u1[1]];
      // the bore apex (toward the reflecting face) keeps SEAT.front of wall over the face
      for (const [r, f] of front) {
        const w = [r - apex[0], f - apex[1]],
          q = Math.max(SEAT.floor, Math.min(L, w[0] * ax[0] + w[1] * ax[1]));
        if (Math.hypot(w[0] - q * ax[0], w[1] - q * ax[1]) < SEAT.front) return false;
      }
      // the washer circle on each flat side face (b = ±hb) sits in open air, clear of the bowl's back
      const zb = zr + (re - rBolt) * t;
      for (let j = 0; j < 48; j++) {
        const a = (j * Math.PI) / 24,
          r = rBolt + (washer / 2) * (Math.cos(a) * c + Math.sin(a) * s),
          z = zb + (washer / 2) * (-Math.cos(a) * s + Math.sin(a) * c);
        if (z < backAt(Math.hypot(r, hb)) + SEAT.washerGap) return false;
      }
      // the rod leaving the mouth clears the rim
      for (const zc of [bowl.edgeZ, bowl.edgeZ + GREGORIAN.wall]) {
        const w = [re - rm, zc - (zr - (rm - re) * t)],
          q = Math.max(0, w[0] * ax[0] + w[1] * ax[1]);
        if (Math.hypot(w[0] - q * ax[0], w[1] - q * ax[1]) < rodD / 2 + 0.5) return false;
      }
      return true;
    };
    let lo = bowl.edgeZ - 60,
      hi = cap + 60;
    if (!ok(hi)) return null;
    for (let j = 0; j < 60; j++) {
      const mid = (lo + hi) / 2;
      if (ok(mid)) hi = mid;
      else lo = mid;
    }
    const zB = hi + (re - rB) * t;
    if (zB + rb * c > cap - SEAT.roof) return null; // the rod end must stay under the flat top
    return { topRadius: rB, upperZ: zB, engagement, length: L, bolt: (rBolt - rB) / c, end, mouthRadius: rm };
  };
  // Keep the mouth as close to the rim as the bowl allows, and the engagement as long as fits (down to 8 mm).
  const fit = (alpha) => {
    for (let m = SEAT.mouth; m <= 30; m += 0.5)
      for (let e = target; e >= SEAT.minEngagement; e -= 0.5) {
        const q = place(alpha, re + m, e);
        if (q) return q;
      }
    return null;
  };
  let alpha = Math.atan2(bowl.edgeZ - datum.rear, datum.r - re),
    seat = null;
  for (let i = 0; i < 30; i++) {
    seat = fit(alpha);
    if (!seat) break;
    const next = Math.atan2(seat.upperZ - datum.rear, datum.r - seat.topRadius);
    if (Math.abs(next - alpha) < 1e-9) break;
    alpha = next;
  }
  if (!seat)
    throw new SettingError(
      'The rods cannot reach into this bowl’s wall. Use a narrower insert angle or a larger bowl.',
      'collectorAngle',
    );
  return { ...seat, alpha, rb, ha, hb, chamfer: k, cap, section, washer, ...SEAT };
}
const cupDepthFor = (feed) => Math.min(25, Math.max(8, 0.4 * feed));
// Feed mast: a user tube from a foot bolted on the hub front to the cup of a feed `feed` mm across, whose rim is at
// cupRim. Heights along the dish axis.
export function mastGeometry(p, cupRim, feed, n) {
  const G = GREGORIAN,
    bore = (p.mastDiameter + 0.4) / 2,
    footZ = hubFace(p, n),
    footTop = footZ + G.flange,
    footSocket = Math.max(25, 1.6 * p.mastDiameter),
    cupSocket = Math.max(20, 1.2 * p.mastDiameter);
  const cupDepth = cupDepthFor(feed),
    cupFloorTop = cupRim - cupDepth,
    tubeTop = cupFloorTop - G.cupFloor,
    footSocketTop = footTop + footSocket,
    cupRadius = feed / 2 + G.cupWall,
    coaxR = Math.max(1.5, Math.min(G.coax, bore - 1.5)),
    socketAF = (w, b = bore) => 2 * b + 2 * w,
    footAF = [socketAF(5), socketAF(3)],
    cupAF = [socketAF(3), socketAF(4.5)];
  // The 45 degree flare from the cup down to its socket. Under a wide cup it ends below the socket, with the same wall
  // around the tube; the tube then runs through all of it.
  const apothem = (z) => (cupAF[0] + (cupAF[1] - cupAF[0]) * Math.max(0, z / cupSocket + 1)) / 2;
  let cupFlare = Math.max(0, cupRadius - apothem(0));
  for (let i = 0; i < 4; i++) cupFlare = Math.max(0, cupRadius - apothem(-cupFlare) + 0.3);
  const cupBottom = tubeTop - Math.max(cupSocket, cupFlare),
    // Deep dishes leave no room for a tube: the cup then stands on a printed column on the foot (one part).
    tubed = cupBottom >= footSocketTop + 5,
    refuse = (what) => {
      throw new SettingError(
        p.feedMode === 4
          ? `The feed ${what}. Use a larger focal ratio, a smaller feed or a larger dish.`
          : `The insert ${what}. Widen the insert half-angle or use a smaller insert.`,
        p.feedMode === 4 ? 'fd' : 'collectorAngle',
      );
    };
  if (tubeTop < footTop + 8) refuse('would sit inside the hub');
  // Over a pedestal the flare comes down toward the four mount nuts. Above the flange each needs a washer, the nut and
  // up to 6.5 mm of screw end.
  const F = FASTENER[p.mountBolt],
    nutAt = 30 - F.washer / 2; // the washer's edge toward the axis, on the 60 mm bolt circle
  if (!tubed && cupRadius > nutAt && tubeTop - (cupRadius - nutAt) < footTop + 1 + F.nutH + 6.5)
    refuse('stands so close to the hub that its cup would cover the mount nuts');
  return {
    tube: tubed,
    diameter: p.mastDiameter,
    bore,
    coaxR,
    lower: [0, 0, footTop],
    upper: [0, 0, tubeTop],
    cutLength: tubed ? tubeTop - footTop : 0,
    footZ,
    footTop,
    footSocket,
    footSocketTop,
    cupSocket,
    cupBottom,
    tubeTop,
    cupFloorTop,
    cupRim,
    cupDepth,
    cupBore: feed / 2 + 0.2,
    cupRadius,
    cupFlare,
    // The cup's set screw, below the tube's end: in the middle of the socket, or lower where the flare is in its way.
    cupScrew: Math.max(cupSocket / 2, cupFlare - 5),
    footAF,
    cupAF,
    flange: G.flange,
    flangeRadius: G.footR,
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
// Optics that fix the rods' upper ends: wavelength, the second reflector if there is one, and the feed's offset.
function feedContext(p) {
  const secondary = p.feedMode === 2 ? cassegrainGeometry(p) : null,
    bowl = p.feedMode === 3 ? gregorianGeometry(p) : null,
    disc = p.feedMode === 4 ? discGeometry(p) : null;
  // What hangs under the carrier on a stem: its radius, its back and the highest point of its edge.
  const hung = secondary
    ? { radius: secondary.radius, backZ: secondary.backZ, top: Math.max(secondary.edgeZ + 3, secondary.backZ) }
    : disc
      ? { radius: disc.outer, backZ: disc.backZ, top: disc.backZ }
      : null;
  return { lambda: lambdaOf(p), secondary, bowl, disc, hung, offset: bowl ? bowl.offset : phaseOffset(p) };
}
// What the rods carry, grams: the feed at prime focus, the printed parts on the rods in the other layouts, where the feed
// stands on the hub instead. The parts are not built yet when the rod is chosen, so they are estimated from their radius,
// on the heavy side (up to 40% over the solid weight; tests/feed-notes.test.mjs compares).
const rodLoad = (p, { bowl, hung }) =>
  bowl ? 0.0325 * bowl.radius ** 2 : hung ? 92 + 0.033 * hung.radius ** 2 : p.feedPayload;
// One rod from a petal datum d to its upper end, for rod diameter rodD: span, the solved front-face crossing and the cut.
function rodSpan(p, d, { hung, bowl, disc, offset }, rodD) {
  // Collector rods end in sockets just outside the bowl rim, where no ray reaches (behind or beyond the bowl).
  const seat = bowl ? collectorSeat(p, bowl, d, rodD) : null,
    lowerZ = d.rear,
    topRadius = seat ? seat.topRadius : 18;
  // the carrier stands high enough that the rod passes rodD/2 + 2 mm above the edge of what hangs under it, rodD/2 + 3 mm
  // outside it
  if (hung && d.r - hung.radius - 3 - rodD / 2 < 20)
    throw new SettingError(
      disc
        ? 'The disc would hide the rods. Use a slimmer feed or a larger dish.'
        : 'The second reflector would hide the rods. Make it smaller, or use a larger dish.',
      disc ? 'feedOuter' : 'secondaryPosition',
    );
  const requiredFace = hung
    ? lowerZ + ((hung.top + 3 + rodD / 2 - lowerZ) * (d.r - topRadius)) / (d.r - hung.radius - 3 - rodD / 2) - 8
    : 0;
  const stemHeight = hung ? Math.max(30, 5 * Math.ceil((requiredFace - hung.backZ) / 5)) : 0;
  const carrierFace = bowl ? bowl.vertex : hung ? hung.backZ + stemHeight : p.diameter * p.fd - offset,
    upperZ = seat ? seat.upperZ : carrierFace + 8;
  const distance = Math.hypot(d.r - topRadius, upperZ - lowerZ),
    ux = (d.r - topRadius) / distance,
    uz = (upperZ - lowerZ) / distance;
  // The lower datum lies under the petal. Solve the actual curved-face crossing,
  // rather than borrowing the former separate shoe's fixed 22 mm entrance.
  let lo = 0,
    hi = distance;
  for (let i = 0; i < 64; i++) {
    const t = (lo + hi) / 2;
    if (lowerZ + uz * t < fz(d.r - ux * t, p)) lo = t;
    else hi = t;
  }
  const lowerEntrance = (lo + hi) / 2,
    upperEntrance = seat ? seat.length : 22,
    upperEngagement = seat ? seat.engagement : FEED.engagement;
  return {
    seat,
    lowerZ,
    topRadius,
    stemHeight,
    carrierFace,
    upperZ,
    distance,
    lowerEntrance,
    upperEntrance,
    upperEngagement,
    cut: distance - lowerEntrance - upperEntrance + FEED.engagement + upperEngagement,
  };
}
export function feedGeometry(p, layout, settle = true) {
  if (!p.feedMode) return null;
  const at = rodDatum(p, layout.n, layout.rows);
  if (!at)
    throw new SettingError(
      'The rod sockets do not fit on any ring of this layout. Use automatic segmentation.',
      'sectors',
    );
  const d = at.d,
    row = at.row,
    ctx = feedContext(p),
    { lambda, secondary, bowl, disc, hung, offset } = ctx,
    mast = bowl
      ? mastGeometry(p, bowl.cupRim, p.collectorDiameter, layout.n)
      : disc
        ? mastGeometry(p, disc.cupRim, p.feedOuter, layout.n)
        : null;
  let span = rodSpan(p, d, ctx, p.rodDiameter || 8);
  const check = (s) => {
    if (s.cut > ROD_MAX_CUT + 1e-6) throw new SettingError(rodTooLong(s.cut), 'fd');
    if (s.upperZ - s.lowerZ < 15 || s.distance < 60)
      throw new SettingError(
        `The rods would be too short or too flat: they need to rise 15 mm and span 60 mm. Use a larger focal ratio or a larger dish.`,
        'fd',
      );
  };
  check(span);
  const deflectionAt = (s, diameter, load) =>
    (load * (s.distance - s.lowerEntrance - s.upperEntrance) ** 3) / (3 * 69000 * ((Math.PI * diameter ** 4) / 64));
  // Conservative single-rod cantilever screening, NOT a full truss/load model.
  // E=69 GPa; everything the rods carry acts transversely on one rod; 1 mm or lambda/50 target.
  const targetDeflection = Math.min(1, lambda === null ? 1 : lambda / 50),
    carried = rodLoad(p, ctx),
    load = (carried / 1000) * 9.80665;
  // When no stock is stiff enough by this cautious measure, the thickest is used and the warning below says so.
  const diameter =
    p.rodDiameter || ROD_STOCK.find((dd) => deflectionAt(span, dd, load) <= targetDeflection) || ROD_STOCK.at(-1);
  // a collector seat and the clearance over what hangs under the carrier depend on the rod: redo the span for the stock chosen
  if ((bowl || hung) && !p.rodDiameter && diameter !== 8) {
    span = rodSpan(p, d, ctx, diameter);
    check(span);
  }
  const {
      seat,
      lowerZ,
      topRadius,
      stemHeight,
      carrierFace,
      upperZ,
      distance,
      lowerEntrance,
      upperEntrance,
      upperEngagement,
      cut,
    } = span,
    deflection = (dd) => deflectionAt(span, dd, load);
  const phase = p.staggerRings ? ((row % 2) * Math.PI) / layout.n : 0,
    count = rodCount(p, layout.n),
    legs = Array.from({ length: count }, (_, i) => {
      const angle = phase + (i * FEED_TAU) / count;
      const lower = [d.r * Math.cos(angle), d.r * Math.sin(angle), lowerZ],
        upper = [topRadius * Math.cos(angle), topRadius * Math.sin(angle), upperZ],
        axis = upper.map((v, k) => (v - lower[k]) / distance);
      return {
        number: i + 1,
        angle,
        lower,
        upper,
        lowerRodEnd: lower.map((v, k) => v + axis[k] * (lowerEntrance - FEED.engagement)),
        upperRodEnd: upper.map((v, k) => v - axis[k] * (upperEntrance - upperEngagement)),
        lowerFaceCrossing: lower.map((v, k) => v + axis[k] * lowerEntrance),
        pivotDistance: distance,
        lowerEntrance,
        upperEntrance,
        cutLength: cut,
      };
    });
  if (hung) {
    const rr = hung.radius + diameter / 2 + 1,
      z = lowerZ + ((upperZ - lowerZ) * (d.r - rr)) / (d.r - topRadius);
    if (z < hung.top + diameter / 2 + 1)
      throw new SettingError(
        disc
          ? 'The rods would touch the edge of the polarizer disc. Use a slimmer feed or a larger dish.'
          : 'The rods would touch the edge of the second reflector. Make it smaller, move it, or use a larger dish.',
        disc ? 'feedOuter' : 'secondaryPosition',
      );
  }
  // warnings: something to act on in this design. notes: what holds for every design of the kind.
  const warnings = [],
    notes = [
      'Prototype: no wind, payload or RF performance rating. Small radial screws require physical slip and warm-creep tests.',
    ];
  if (count === 4)
    notes.push('Fit the fourth rod last without preload; never use it to pull a warped petal into alignment.');
  if (!lambda) notes.push('No frequency is entered, so wavelengths, gain and RF tolerances are left out.');
  if (p.feedMode === 1 && offset === 0)
    warnings.push(
      'The feed length below the carrier is not entered yet (it is 0), so the rod cut list is provisional. Do not cut rods from it.',
    );
  if (deflection(diameter) > targetDeflection)
    warnings.push(
      `${+diameter.toFixed(2)} mm rods may bend ${deflection(diameter).toFixed(1)} mm under ${Math.round(carried)} g by a cautious estimate that puts it all on one rod. The aim is ${targetDeflection.toFixed(1)} mm. ${p.rodDiameter ? 'Use thicker rods, or let PETAL choose them.' : 'Thicker solid rod is not offered; expect the feed to move a little in wind.'}`,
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
    rodCount: count,
    mode: ['', 'prime-focus', 'cassegrain', 'gregorian-collector', 'polarizer-disc'][p.feedMode],
    bowl,
    disc,
    mast,
    seat,
    upperEngagement,
    topRadius,
    legs,
    datum: d,
    carrierFace,
    upperZ,
    lowerZ,
    cutLength: cut,
    lowerEntrance,
    upperEntrance,
    pivotDistance: distance,
    rodAngle: (Math.atan2(upperZ - lowerZ, d.r - topRadius) * 180) / Math.PI,
    phase,
    secondary,
    stemHeight,
    offset,
    rodDiameter: diameter,
    lambda,
    targetDeflection,
    screenDeflection: deflection(diameter),
    surfaceRmsBudget: lambda ? lambda / 40 : null,
    warnings,
    notes,
    rodLoad: carried,
  };
  g.hold = feedHold(p, g, layout, settle);
  return g;
}
// How the feed is held and where its polarizer sits. Printed parts depend on this; the settings that only turn them do not
// (see feedPose).
function feedHold(p, g, layout, settle) {
  if (p.feedMode === 2) return null;
  const axes = skewAxes(g),
    cartridge = polarizerKind(p) === 'cartridge' ? cartridgeFor(p) : null,
    ring = cartridge ? indexLayout(p) : null,
    collar = p.feedCollar && p.feedMode === 1 ? collarLayout(p, g) : null;
  let mouthZ = null,
    need = null,
    least = null;
  if (p.feedMode === 1) {
    // The mouth is at the focus, but no nearer to the carrier than the parts around the feed allow. A feed that is
    // shorter, or whose length is not entered yet, is drawn at that length.
    const a = rad(g.rodAngle),
      sleeves = 22 * Math.sin(a) + (g.rodDiameter / 2 + 2.5) * Math.cos(a) - (g.upperZ - g.carrierFace);
    need = Math.max(
      (collar ? collar.height + COLLAR.ring : 0) + (ring ? ring.clamp + 1 : 0),
      cartridge ? (collar ? collar.seat : p.feedOuter > 32 ? sleeves : 0) + cartridge.total + CARTRIDGE.room : 0,
      // the rods have to be 1 mm outside the ring's ears where these begin
      ring
        ? (ring.reach + 1 + g.rodDiameter / 2 / Math.sin(a) - g.topRadius) * Math.tan(a) -
            (g.upperZ - g.carrierFace) +
            ring.clamp
        : 0,
    );
    const length = -g.offset;
    // A longer feed lifts the carrier and the rods get steeper, so the parts need more room: name a length that is still
    // enough once it is entered.
    least = Math.ceil(need);
    if (settle)
      try {
        const at = (mm) => feedGeometry({ ...p, phaseUnits: 0, phaseOffset: -mm }, layout, false).hold.need;
        for (let q = at(least); q > least; q = at(least)) least = Math.ceil(q);
      } catch {
        // the rods do not reach that far
      }
    if (length !== 0 && length < need)
      g.warnings.push(
        `The feed is too short for the parts around it. They need its mouth at least ${least} mm below the carrier; ${length > 0 ? `${+length.toFixed(1)} mm is entered` : 'the entered phase center is above the carrier'}.`,
      );
    mouthZ = g.carrierFace - Math.max(length, need);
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
function socketFrame(A, B, azimuth = 0) {
  const dx = B[0] - A[0],
    dz = B[2] - A[2],
    L = Math.hypot(dx, dz),
    u = dx / L,
    w = dz / L;
  return ([x, y, z]) => {
    const X = A[0] + w * x + u * z,
      Y = A[1] + y;
    return [
      Math.cos(azimuth) * X - Math.sin(azimuth) * Y,
      Math.sin(azimuth) * X + Math.cos(azimuth) * Y,
      A[2] - u * x + w * z,
    ];
  };
}
export function petalRodSocket(p, layout, backFn) {
  const g = feedGeometry(p, layout);
  return feedIntegralSocket(p, g, layout.n, backFn);
}
// What the page, the guide and the exports read: the memoized geometry plus everything that follows the settings which
// only turn parts, worked out anew on every build. Plain data, so it can cross from the worker to the page.
function describeFeed(p, g) {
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
            // how far below the carrier (collar) or below the cup's rim (cup) the back of the feed rests
            seat: hold.collar ? hold.collar.seat : g.mast.cupDepth,
            minLength: hold.collar ? hold.collar.minLength : null,
            height: hold.collar ? hold.collar.height : null,
          }
        : null,
    rf = rfSummary(p, { ...g, polarizer: { dims } });
  return {
    ...rest,
    polarizer,
    collar,
    rf,
    feedMouth: hold?.mouthZ ?? null,
    provisional: p.feedMode === 1 && g.offset === 0,
    warnings: [...rf.warnings, ...g.warnings],
  };
}
let feedMemo = { key: null };
export function appendFeedParts(m, api) {
  if (!m.p.feedMode) return;
  const { patch, printMesh, bounds } = api,
    p = m.p;
  // The feed parts never depend on the aiming pose, the mount or the signal chosen: such a rebuild replays the parts made
  // last time (about 2.9 s per elevation step on a Gregorian dish before) and only turns them. `turn` names the angle in
  // feedPose that a part follows.
  const key = memoKey(p, FEED_IGNORES);
  const place = (g, id, name, mesh, printing, turn = 'fixed') => {
    const pm = printing || printMesh(mesh),
      dim = bounds(pm).size;
    if (dim[0] > p.bedX - 2 * p.margin || dim[1] > p.bedY - 2 * p.margin || dim[2] > p.bedZ - 2)
      throw new SettingError(name + ' does not fit the print volume.', 'bedX');
    const part = {
      id,
      name,
      mesh,
      print: pm,
      output: pm,
      supportMeshes: [],
      dim,
      qty: 1,
      kind: 'feed',
      row: -1,
      angle: 0,
      bedRotation: 0,
      spec: { holes: [] },
    };
    m.parts.push(part);
    m.instances.push({ part, a: feedPose(p, g)[turn] });
    return part;
  };
  const layout = m.layout.n + 'x' + m.layout.rows;
  if (feedMemo.key === key && feedMemo.layout === layout) {
    m.feed = describeFeed(p, feedMemo.g);
    for (const args of feedMemo.adds) place(feedMemo.g, ...args);
    return;
  }
  const g = feedGeometry(p, m.layout),
    adds = [],
    add = (...args) => {
      adds.push(args);
      return place(g, ...args);
    },
    lift = (mesh, z) => transform(mesh, ([x, y, q]) => [x, y, q + z]);
  // Each part is built in its own frame for Float32 precision and lifted into place after meshing.
  if (g.bowl) {
    const bowl = bowlBody(p, g);
    if (pieces(bowl) > 1)
      throw new SettingError(
        'The rods are too thick for this bowl: their seats would not reach its wall. Use thinner rods or a wider insert angle.',
        'rodDiameter',
      );
    const bm = lift(feedMesh(bowl), g.bowl.vertex);
    add('feed-bowl', 'Collector bowl with rod sockets', bm, printMesh(flip(bm)));
  } else addCarrier(p, g, { add, lift, patch, printMesh });
  if (g.disc) {
    const d = g.disc,
      sheet = feedMesh(stripDiscBody(d, d)),
      up = d.faceZ + d.plastic;
    add('feed-disc', 'Polarizer disc', lift(flip(sheet), up), printMesh(sheet), 'polarizer');
    add('feed-index-plate', 'Polarizer index plate', lift(feedMesh(indexPlateBody(d)), up), null, 'polarizer');
  }
  if (g.mast) {
    const mm = g.mast,
      { foot, cup } = mastBodies(p, mm),
      turn = p.feedCollar ? 'zero' : 'fixed',
      what = g.disc ? 'Feed' : 'Collector';
    if (mm.tube) {
      add('feed-mast-foot', what + ' mast foot', lift(feedMesh(foot), mm.footZ));
      add('feed-insert-cup', g.disc ? 'Feed cup' : 'Collector insert cup', lift(feedMesh(cup), mm.tubeTop), null, turn);
    } else {
      // the pedestal's four bolts sit a quarter turn apart, so it can stand with its scale's zero on either side
      const pm = lift(feedMesh(foot), mm.footZ);
      add('feed-insert-pedestal', what + (g.disc ? ' pedestal' : ' insert pedestal'), pm, null, turn);
    }
  }
  const { collar, cartridge, ring, mouthZ } = g.hold ?? {};
  if (collar) {
    const cm = feedMesh(collarBody(p, g, collar)),
      rm = feedMesh(pointerBody(collar));
    add('feed-collar', 'Feed collar with angle scale', lift(flip(cm), g.carrierFace), printMesh(cm));
    add(
      'feed-pointer',
      'Feed pointer ring',
      lift(rm, g.carrierFace - collar.height - COLLAR.ring),
      printMesh(rm),
      'probe',
    );
  }
  if (cartridge) {
    const rm = feedMesh(indexRingBody(ring)),
      qm = feedMesh(cartridgeBody(p, ring, cartridge)),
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
  m.feed = describeFeed(p, g);
  feedMemo = { key, layout, g, adds };
}
// Separate bodies in a solid that should be one.
function pieces(s) {
  const all = s.raw.decompose(),
    n = all.length;
  for (const x of all) x.delete();
  return n;
}
// The carrier the rods meet in, and at a Cassegrain the secondary under it.
function addCarrier(p, g, { add, lift, patch, printMesh }) {
  const sleeve = feedSocketBody(g.rodDiameter),
    drop = g.secondary || g.disc ? -g.stemHeight : null,
    upperSocket = feedContinuousSocket(g.rodDiameter, p.rodClearance, -1),
    core = feedPuckBody(0, drop !== null);
  let puck = core;
  const cuts = drop === null ? [feedCylinder([0, 0, -19], [0, 0, 0], 16, 64)] : [];
  // Load carrier nuts outward/upward, away from its center and secondary stem.
  for (const { angle } of g.legs) {
    const fn = socketFrame([18, 0, 8], [g.datum.r, 0, g.lowerZ - g.carrierFace], angle);
    puck = puck.union(core.union(feedTransform(sleeve, fn)).hull());
    cuts.push(...upperSocket.cuts.map((c) => feedTransform(c, fn)));
  }
  cuts.push(feedCylinder([0, 0, drop === null ? -20 : drop - 1], [0, 0, 20], drop === null ? 6 : 2.3, 32));
  for (let i = 0; i < g.rodCount; i++) {
    const a = g.phase + ((i + 0.5) * FEED_TAU) / g.rodCount,
      x = 12 * Math.cos(a),
      y = 12 * Math.sin(a);
    cuts.push(feedCylinder([x, y, -1], [x, y, 17], 1.7, 20));
  }
  if (g.secondary) puck = puck.union(feedCylinder([0, 0, drop], [0, 0, 1], 9, 32));
  if (g.disc) puck = puck.union(discStem(g.stemHeight, g.hold.zero));
  for (const c of cuts) puck = puck.subtract(c);
  // Thick rods at a shallow angle push their sockets past the carrier's top, which has to lie flat on the bed.
  if (puck.raw.boundingBox().max[2] > 16.001) puck = puck.trim([0, 0, -1], -16);
  const pm = lift(feedMesh(puck), g.carrierFace);
  add('feed-puck', 'Feed carrier', pm, printMesh(flip(pm)));
  if (g.secondary) {
    const s = g.secondary,
      // the blind pocket for the insert: 7 mm deep at the center, whatever the thickness there
      pocket = 1 - 7 / (s.backZ - s.vertex);
    const h = { r0: 0, r1: 2.8, a0: 0, a1: FEED_TAU },
      front = (x, y) => s.surface(Math.hypot(x, y)),
      back = () => s.backZ,
      mesh = patch(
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
    add('secondary-reflector', 'Secondary reflector', mesh, printMesh(flip(mesh)));
  }
}
export { feedManifest, rodCSV, feedHardware, feedHardwareCSV, feedGuide } from './feed-text.js';
