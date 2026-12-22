// Polarization: which mark selects which signal, and the sizes of the two printed polarizers. Pure: no geometry kernel,
// so the page can use it without loading WASM. docs/POLARIZATION.md explains the formulas and where they come from.
import { SettingError } from '../core/setting-error.js';
import { wavelength, rimAngle, phaseOffset, layoutOf } from './optics.js';
//
// Every angle here is counter-clockwise from the feed's probe as seen from in front of the dish, looking at it. In that
// view one rule covers every reflector layout: the bounces on the sky side of the polarizer flip the hand of the wave,
// and the feed turns over to face a second reflector, and the two effects cancel.
export const SETTINGS = ['linear', 'LHCP', 'RHCP'];
export const MARKS = { linear: 'LIN', LHCP: 'LH', RHCP: 'RH' };
// Cartridge: a plastic slab, which delays the field along it. Strips: metal strips over foil, which delay the field
// across them, so the hand is the opposite one at the same angle. LIN is the pass-through with the lower loss: the slab
// across the probe, the strips along it.
const MARK_ANGLES = {
  cartridge: { linear: 90, LHCP: -45, RHCP: 45 },
  strips: { linear: 0, LHCP: 45, RHCP: -45 },
};
// Layouts in which the feed points down at the dish, so its mouth is seen mirrored from the front.
const FACES_DISH = { prime: true, cassegrain: false, gregorian: false, disc: false };
// The mark for a wanted signal: `front` is the angle of the slab or strips seen from in front of the dish, `mouth` the
// same angle seen looking into the feed's own mouth, `text` the letters engraved there.
export function polarizerMark(layout, kind, setting) {
  if (!(layout in FACES_DISH)) throw Error(`Unknown reflector layout: ${layout}.`);
  const front = MARK_ANGLES[kind]?.[setting];
  if (front === undefined) throw Error(`Unknown polarizer or signal: ${kind}, ${setting}.`);
  return { text: MARKS[setting], front, mouth: FACES_DISH[layout] ? -front : front };
}

// The page's one-line answers to the usual mistakes, in dB.
export const linearSkew = (degrees) => {
  const a = (Math.abs(degrees) * Math.PI) / 180;
  return { loss: -20 * Math.log10(Math.cos(a)), crossPolar: 20 * Math.log10(Math.tan(a)) };
};
// How an axial ratio (dB) shares a circular signal: loss of the wanted hand, and the level of the other one.
export function axialRatioCost(dB) {
  const r = 10 ** (dB / 20),
    total = 2 * (r * r + 1);
  return { loss: -10 * Math.log10((r + 1) ** 2 / total), otherHand: 20 * Math.log10((r - 1) / (r + 1)) };
}

const lerp = (xs, ys, x) => {
  let i = 1;
  while (i < xs.length - 1 && xs[i] < x) i++;
  return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1]);
};
const steps = (x, size) => +(Math.round(x / size) * size).toFixed(3);

// THROAT CARTRIDGE: a thin sleeve that fills the feed's round throat, with a slab across it whose ends are V-notched.
// The table holds the difference between the phase constants along and across the slab, times the bore: `full` for the
// whole slab, `notch` the mean over a V notch, for two slab thicknesses (as a share of the bore) at er 2.75. The sleeve's
// wall and the air around it do not scale with the bore: `fit` holds the factor a - b / bore that brings each row to
// finite-element solutions of the printed section, within 2% from 12 to 35 mm over the whole range.
export const CARTRIDGE = { wall: 0.8, clearance: 0.3, range: [200, 250], loss: 0.21, cutoffMargin: 0.12, room: 8 };
const SLAB = {
  x: [200, 210, 220, 235, 250],
  thick: [0.12, 0.137],
  full: [
    [0.937, 0.936, 0.947, 0.976, 1.017],
    [1.012, 1.014, 1.028, 1.061, 1.106],
  ],
  notch: [
    [0.416, 0.414, 0.419, 0.435, 0.459],
    [0.447, 0.446, 0.453, 0.473, 0.501],
  ],
  fit: { full: [1.108, 2.57], notch: [1.033, 2.64] },
};
// Lowest frequency (GHz) that travels down an empty round throat of this bore (TE11 mode).
export const cutoff = (bore) => 175.7 / bore;
export function throatError(bore, GHz) {
  if (!(GHz > 0)) return 'Enter the frequency to receive. The polarizer is sized for it.';
  const x = GHz * bore,
    [lo, hi] = CARTRIDGE.range;
  if (x >= lo - 1e-9 && x <= hi + 1e-9) return null;
  return `A polarizer cartridge for ${+GHz.toFixed(3)} GHz needs a throat ${(lo / GHz).toFixed(1)} to ${(hi / GHz).toFixed(1)} mm across inside; this one is ${+bore.toFixed(2)} mm. Use a feed with that throat, or the polarizer disc.`;
}
export function cartridgeDimensions({ bore, GHz, er = 2.75, slab, notch }) {
  const problem = throatError(bore, GHz);
  if (problem) throw new SettingError(problem, GHz > 0 ? 'throatDiameter' : 'frequencyGHz');
  const t = slab ?? steps(0.124 * bore, 0.2),
    Ln = notch ?? steps(0.48 * wavelength(GHz), 1),
    contrast = (er - 1) / 1.75,
    at = (part) =>
      contrast *
      (SLAB.fit[part][0] - SLAB.fit[part][1] / bore) *
      lerp(
        SLAB.thick,
        SLAB[part].map((row) => lerp(SLAB.x, row, GHz * bore)),
        t / bore,
      ),
    full = at('full'),
    vee = at('notch'),
    Ls = (Math.PI / 2 - (2 * Ln * vee) / bore) / (full / bore);
  return {
    bore,
    sleeveOuter: bore - CARTRIDGE.clearance,
    wall: CARTRIDGE.wall,
    slab: t,
    notch: Ln,
    straight: Ls,
    total: Ls + 2 * Ln,
    er,
    cutoff: cutoff(bore),
    margin: GHz / cutoff(bore) - 1,
  };
}
// The cartridge's axial ratio (dB) against frequency, as a share of its center frequency: the worse of several bores.
const CARTRIDGE_AR = {
  q: [0.86, 0.9, 0.95, 1, 1.05, 1.1, 1.16, 1.22],
  dB: [2.1, 1.2, 1, 0.4, 0.7, 1.3, 2.3, 3.3],
};

// STRIP DISC: a flat reflector, strips on a sheet of plastic over foil, facing the feed. It folds the focus back down to
// a feed on the mast, h below the disc. `lip` is the plastic outside the strips.
export const STRIPS = { lip: 1.5, loss: 0.3, tapes: [3, 4, 5, 6, 8, 10, 2, 1.5], pitch: [0.2, 0.3], margin: 1 };
// Tape width (mm) for a frequency: the most common one whose pitch, two widths, is within the calculated range. At 30 GHz
// the narrowest tape is a hair over it.
export const stripWidth = (GHz) =>
  STRIPS.tapes.find(
    (w) => (2 * w) / wavelength(GHz) >= STRIPS.pitch[0] - 1e-9 && (2 * w) / wavelength(GHz) <= STRIPS.pitch[1] + 1e-3,
  );
const tapeError = (GHz) =>
  `The polarizer disc is worked out for 3 to 30 GHz; ${+GHz.toFixed(3)} GHz would need strips of another width.`;
// `clear`: what must stay in the disc's shadow, as [radius, distance below the feed's phase center] pairs.
export function discDimensions({ diameter, fd, GHz, er = 2.75, clear, strip }) {
  if (!(GHz > 0)) throw new SettingError(throatError(0, 0), 'frequencyGHz');
  const lambda = wavelength(GHz),
    f = diameter * fd,
    psi0 = rimAngle(fd),
    s = strip ?? stripWidth(GHz);
  if (!s) throw new SettingError(tapeError(GHz), 'frequencyGHz');
  // The smallest disc in whose shadow the feed stands: dish rays inside the disc's edge never arrive, so below the focus
  // there is a dark cone, and the feed and its cup must fit in it with STRIPS.margin to spare.
  const height = (rd) => rd / Math.tan(psi0),
    shadow = (rd) => 2 * Math.atan((rd + STRIPS.lip) / (2 * f)),
    fits = (rd) =>
      clear.every(([r, drop]) => (2 * height(rd) + drop) * Math.tan(shadow(rd)) >= r + STRIPS.margin - 1e-12);
  let lo = 0,
    hi = diameter / 2;
  for (let i = 0; i < 70; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) hi = mid;
    else lo = mid;
  }
  const p = (2 * s) / lambda,
    // The depth that gives a quarter wave between the two directions, averaged over the rays that reach the disc. Fitted
    // for a rim angle of 61.5 degrees; the last factor follows the same solver to other focal ratios.
    share = (0.0901 - 0.098 * (p - 0.2)) * (2.75 / er) ** 0.47 * (1 + 0.132 * (Math.sin(psi0) ** 2 - 0.7727)),
    edges = [
      0.8813 + 0.2205 * (p - 0.2),
      0.9653 + 0.077 * (p - 0.2),
      1.032 - 0.076 * (p - 0.2),
      1.0973 - 0.218 * (p - 0.2),
    ];
  return {
    radius: hi,
    h: height(hi),
    rimAngle: (psi0 * 180) / Math.PI,
    faceZ: f - height(hi),
    feedZ: f - 2 * height(hi),
    strip: s,
    pitch: 2 * s,
    plastic: share * lambda,
    er,
    waves: (2 * hi) / lambda,
    exact: lerp([34.7, 45.2, 53.1, 61.5, 71.1, 79.6], [0.15, 0.21, 0.28, 0.4, 0.6, 0.9], (psi0 * 180) / Math.PI),
    band3: [edges[0] * GHz, edges[3] * GHz],
    band1: [edges[1] * GHz, edges[2] * GHz],
  };
}

// Axial ratio (dB) of a sized polarizer at another frequency. An estimate for a part made to size.
export function axialRatioAt(kind, dims, center, GHz) {
  const q = GHz / center;
  if (kind === 'cartridge') return Math.max(0.3, lerp(CARTRIDGE_AR.q, CARTRIDGE_AR.dB, q));
  return Math.max(
    dims.exact,
    lerp([...[dims.band3[0], dims.band1[0]], center, ...[dims.band1[1], dims.band3[1]]], [3, 1, dims.exact, 1, 3], GHz),
  );
}
// A disc whose plastic is `error` mm off its thickness.
export const axialRatioForThickness = (dims, GHz, error) =>
  Math.hypot(dims.exact, (255 * Math.abs(error)) / wavelength(GHz));
// Where the axial ratio stays under 3 dB (`band`) and under 1 dB (`best`). The cartridge's low end is set by the
// throat's cutoff, below which it reflects the signal, and the high end by the throat's TE21 mode (291.5 / bore). TM01
// travels from 229.5 / bore, but a centered slab does not excite it.
export function polarizerBand(kind, dims, center) {
  if (kind === 'strips') return { band: dims.band3, best: dims.band1 };
  const floor = (1 + CARTRIDGE.cutoffMargin) * dims.cutoff;
  return {
    band: [Math.min(center, Math.max(floor, 0.86 * center)), Math.min(1.2 * center, 290 / dims.bore)],
    best: [Math.min(center, Math.max(floor, 0.93 * center)), 1.07 * center],
  };
}

// The feed's outside diameter: the collector takes an insert that fits its cup, the other layouts any round feed.
export const feedDiameter = (p) => (p.feedMode === 3 ? p.collectorDiameter : p.feedOuter);
// Wall of the feed's cup on the mast.
export const CUP_WALL = 2.5;
export const cartridgeFor = (p) =>
  cartridgeDimensions({ bore: p.throatDiameter, GHz: p.frequencyGHz, er: p.plasticEr });
export const discFor = (p) =>
  discDimensions({
    diameter: p.diameter,
    fd: p.fd,
    GHz: p.frequencyGHz,
    er: p.plasticEr,
    clear: [
      [p.feedOuter / 2, 0],
      [p.feedOuter / 2 + CUP_WALL, phaseOffset(p)],
    ],
  });
// Which polarizer a design has: 'strips' (the disc), 'cartridge' or null. The cartridge needs a feed that these parts
// hold by its outside, so it goes with prime focus and the collector.
export const polarizerKind = (p) =>
  p.feedMode === 4 ? 'strips' : p.polarizer && (p.feedMode === 1 || p.feedMode === 3) ? 'cartridge' : null;
// What is wrong with the feed settings before anything is built, as a SettingError, or null. validate() throws it.
export function feedProblem(p) {
  const kind = polarizerKind(p);
  if (!kind) return null;
  if (!(p.frequencyGHz > 0)) return new SettingError(throatError(p.throatDiameter, 0), 'frequencyGHz');
  if (kind === 'strips')
    return stripWidth(p.frequencyGHz) ? null : new SettingError(tapeError(p.frequencyGHz), 'frequencyGHz');
  const feed = feedDiameter(p);
  if (feed < p.throatDiameter + 2 - 1e-9)
    return new SettingError(
      `A feed ${+feed.toFixed(2)} mm across outside cannot have a ${+p.throatDiameter.toFixed(2)} mm throat. Measure both: the outside where the clamp goes, and the inside at the open mouth.`,
      p.feedMode === 3 ? 'collectorDiameter' : 'feedOuter',
    );
  const problem = throatError(p.throatDiameter, p.frequencyGHz);
  return problem ? new SettingError(problem, 'throatDiameter') : null;
}
// Everything the page and the guide say about the polarizer, for the signal chosen in the settings.
export function polarizerSummary(p, dims) {
  const kind = polarizerKind(p);
  if (!kind) return null;
  const d = dims ?? (kind === 'strips' ? discFor(p) : cartridgeFor(p)),
    GHz = p.frequencyGHz,
    setting = SETTINGS[p.polarization],
    mark = polarizerMark(layoutOf(p), kind, setting),
    { band, best } = polarizerBand(kind, d, GHz);
  return {
    kind,
    setting,
    mark: mark.text,
    markDegrees: mark.front,
    markDegreesFromMouth: mark.mouth,
    band,
    best,
    // From the calculated value for a part made to size, to the one for a realistic error: plastic 0.2 mm off its
    // thickness (disc), or a permittivity 0.15 off the entered one (cartridge).
    axialRatio: kind === 'strips' ? [d.exact, axialRatioForThickness(d, GHz, 0.2)] : [0.4, 2.6],
    loss: kind === 'strips' ? STRIPS.loss : CARTRIDGE.loss,
    dims: d,
    estimate: true,
  };
}
