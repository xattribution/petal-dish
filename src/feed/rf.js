// RF estimates for the page and the guide: beam, gain, what the feed has to light, and what goes wrong. Pure: no
// geometry kernel. Every gain and efficiency here is an ESTIMATE, from physical-optics runs for a 500 mm dish at f/D 0.42
// carried to other sizes by the formulas below. Nothing was measured. See docs/POLARIZATION.md and docs/FEED-OPTICS.md.
import { rad } from '../core/scene.js';
import { wavelength, lambdaOf, rimAngle, degrees, besselJ, layoutOf, phaseOffset } from './optics.js';
import {
  polarizerSummary,
  polarizerKind,
  polarizerBand,
  axialRatioAt,
  axialRatioCost,
  cartridgeFor,
  CARTRIDGE,
  discFor,
} from './polarization.js';
import { legSize } from './leg-size.js';
const dB = (x) => 10 * Math.log10(x);
const lerp = (xs, ys, x) => {
  if (x <= xs[0]) return ys[0];
  for (let i = 1; i < xs.length; i++)
    if (x <= xs[i]) return ys[i - 1] + ((ys[i] - ys[i - 1]) * (x - xs[i - 1])) / (xs[i] - xs[i - 1]);
  return ys.at(-1);
};

// Efficiencies of the reference cases (500 mm, f/D 0.42, 12.2 GHz).
export const EFFICIENCY = {
  primeMatched: 0.67, // round open feed, 0.9 to 1 wavelength across
  primeWide: 0.605, // feed 10 dB down at 45 degrees
  primeOffsetLNB: 0.465, // 10 dB down at 38 degrees: assumed typical of an LNB made for offset dishes
  disc: 0.477, // polarizer disc 0.204 of the dish across, its own loss included
  cassegrain: 0.5, // before the hub hole; a rough figure, not from a run
};
// Round open feed (TE11 mode): half-angle at which its beam is 10 dB down, against its aperture in wavelengths.
const APERTURE = {
  angle: [20, 25, 30, 35, 40, 45, 50, 55, 61.5, 68.4, 77, 86],
  waves: [2.9, 2.33, 1.95, 1.68, 1.48, 1.33, 1.2, 1.1, 0.99, 0.9, 0.8, 0.7],
};
export const apertureFor = (angle) =>
  angle < 20 ? (2.9 * Math.sin(rad(20))) / Math.sin(rad(angle)) : lerp(APERTURE.angle, APERTURE.waves, angle);
export const halfAngleFor = (waves) =>
  waves > 2.9
    ? degrees(Math.asin((2.9 * Math.sin(rad(20))) / waves))
    : lerp([...APERTURE.waves].reverse(), [...APERTURE.angle].reverse(), waves);
// Aperture efficiency of a cos^2q feed beam, 10 dB down at `beam` degrees, that lights a reflector out to `edge`,
// relative to one that is 10 dB down exactly at the edge. Within 0.2 dB of the physical-optics runs for beams from half
// to one and a half times the edge angle.
export function illumination(beam, edge) {
  const N = 300,
    relative = (b) => {
      const n = -1 / Math.log10(Math.cos(rad(Math.min(b, 88))));
      let sum = 0;
      for (let i = 0; i < N; i++) {
        const t = (rad(edge) * (i + 0.5)) / N;
        sum += Math.cos(t) ** (n / 2) * Math.tan(t / 2);
      }
      return (n + 1) * sum * sum;
    };
  return relative(beam) / relative(edge);
}
// Loss from something across the middle of the dish, `ratio` of its diameter: more than its share of the area, because
// the feed lights the middle most. For a beam 10 dB down at the rim. Below six wavelengths across, diffraction adds
// about 0.4 dB.
export const blockageLoss = (ratio, waves = Infinity) =>
  (ratio <= 0.19
    ? 0.65 * (ratio / 0.19) ** 2
    : ratio <= 0.3
      ? lerp([0.19, 0.22, 0.25, 0.3], [0.65, 0.88, 1.06, 1.58], ratio)
      : 1.58 * (ratio / 0.3) ** 2.2) + (waves < 6 ? 0.4 : 0);
// What the printed legs shade. The wave from the sky crosses each leg on its way to the dish. A leg's effective width is
// its thickness times a factor that grows with the frequency: at 6 GHz the wave hardly notices the thin ladder, at 20 GHz
// it shades nearly twice its own width. From a volume-integral solution of the ladder's section, both polarizations, the
// wave 55 degrees from the leg, plastic of permittivity 2.75; 15% are added for the posts. Checked against the exact
// series for a round plastic rod. Calculated for dry plastic, not measured.
const LADDER = {
  GHz: [2, 4, 6, 8, 10, 12.2, 15, 18, 22, 26, 30],
  thin: [0.01, 0.03, 0.09, 0.19, 0.4, 0.85, 1.33, 1.35, 1.68, 1.98, 2.3],
  thick: [0.01, 0.07, 0.25, 0.7, 1.25, 1.42, 1.8, 2.06, 2.8, 3.25, 3.25],
};
export const legWidth = (thick, GHz) => 1.15 * thick * lerp(LADDER.GHz, thick > 6 ? LADDER.thick : LADDER.thin, GHz);
// A joint between two pieces of a leg is solid over about 26 mm and shades three and a half times as much there.
const JOINT_EXTRA = 2.5 * 26;
// A closed film of water 0.05 mm thick all over the legs makes their loss this many times as large at 12 GHz.
export const WET = 2.7;
// Loss in dB of `count` legs that run from radius r0 to the rim, beyond what the middle shades anyway, for a feed 10 dB
// down at the rim. `joints`: how many joints each leg has.
export function legLoss({ diameter, fd, count, GHz, r0, joints = 0 }) {
  const N = 400,
    R = diameter / 2,
    F = diameter * fd,
    edge = rimAngle(fd),
    taper = -0.5 / Math.log10(Math.cos(Math.min(edge, rad(88)))),
    width = legWidth(legSize(diameter).thick, GHz) * (1 + (joints * JOINT_EXTRA) / (R - r0));
  let all = 0,
    middle = 0,
    line = 0;
  for (let i = 0; i < N; i++) {
    const r = ((i + 0.5) / N) * R,
      psi = 2 * Math.atan(r / (2 * F)),
      E = Math.max(0, Math.cos(psi)) ** taper * Math.cos(psi / 2) ** 2;
    all += E * 2 * Math.PI * r;
    if (r < r0) middle += E * 2 * Math.PI * r;
    else line += E;
  }
  return -20 * Math.log10(Math.max(0.05, 1 - (count * width * line) / (all - middle)));
}
// Share of a focused signal that passes a round hole of radius r at the focus (encircled energy of the Airy pattern),
// for rays that converge from `edge` degrees off the axis.
export function holeFraction(r, lambda, edge) {
  const v = ((2 * Math.PI) / lambda) * r * Math.sin(rad(edge));
  return 1 - besselJ(0, v) ** 2 - besselJ(1, v) ** 2;
}
export const HUB_HOLE = 15; // mm, radius of the hub's center hole
export const CASSEGRAIN_LIMIT = 0.7;

// What the layout's optics need at one wavelength. `g` is the result of feedGeometry, or null for the page before a
// build: the collector then has no bowl size, and its blockage is left out.
function optics(p, g, lambda) {
  const rim = degrees(rimAngle(p.fd)),
    layout = layoutOf(p),
    D = p.diameter;
  if (layout === 'cassegrain') {
    const s = g?.secondary;
    if (!s) return { layout, rim, edge: null, efficiency: null };
    const edge = s.feedAngle,
      hole = lambda ? holeFraction(HUB_HOLE, lambda, edge) : null;
    return {
      layout,
      rim,
      edge,
      hole,
      horn: lambda ? apertureFor(edge) * lambda : null,
      efficiency: hole === null ? null : EFFICIENCY.cassegrain * hole,
      basis: 'a rough 50% for the reflectors, times the share of the signal that passes the hub hole',
      blocked: 2 * s.radius,
    };
  }
  if (layout === 'gregorian') {
    const edge = p.collectorAngle,
      mouth = polarizerKind(p) ? p.throatDiameter : p.collectorDiameter,
      beam = lambda ? halfAngleFor(mouth / lambda) : null,
      blocked = g?.bowl ? 2 * g.bowl.outerRadius : null;
    return {
      layout,
      rim,
      edge,
      mouth,
      beam,
      match: lambda ? illumination(beam, edge) : null,
      efficiency: lambda
        ? lerp([17.85, 20.35, 24.5], [0.51, 0.525, 0.555], D / lambda) * Math.min(1, illumination(beam, edge))
        : null,
      basis: 'a bowl and insert that match give 0.51 to 0.56; this insert is compared with the beam the bowl needs',
      blocked,
    };
  }
  if (layout === 'disc') {
    const d = g?.disc ?? (p.frequencyGHz > 0 ? discFor(p) : null),
      ratio = d ? (2 * d.radius) / D : null;
    return {
      layout,
      rim,
      edge: rim,
      efficiency: ratio === null ? null : EFFICIENCY.disc * 10 ** ((blockageLoss(0.204) - blockageLoss(ratio)) / 10),
      basis: 'a feed that lights the whole disc; the disc, its shadow and its loss are included',
      blocked: d ? 2 * d.radius + 3 : null,
    };
  }
  const throat = polarizerKind(p) === 'cartridge' && lambda ? halfAngleFor(p.throatDiameter / lambda) : null;
  return {
    layout,
    rim,
    edge: rim,
    beam: throat,
    efficiency: EFFICIENCY.primeMatched * (throat ? Math.min(1, illumination(throat, rim)) : 1),
    basis: throat ? 'the open throat as the feed' : 'a round open feed 0.9 to 1 wavelength across',
    blocked: null,
  };
}
// The legs and, at prime focus, the crown in front of the feed: {legs, crown, loss, wet, count} in dB, or null without a
// frequency or before a build: the figures above are for the reflectors and the feed alone.
function supportLoss(p, g, GHz, blocked) {
  if (!g?.legCount || !(GHz > 0)) return null;
  const count = g.legCount,
    radius = g.crownRadius,
    r0 = Math.max(radius, (blocked ?? 0) / 2),
    legs = legLoss({ diameter: p.diameter, fd: p.fd, count, GHz, r0, joints: g.leg.pieces - 1 }),
    // the crown of a prime focus shades like any disc in the middle; behind a second reflector it is in the shadow already
    crown = blocked ? 0 : blockageLoss((2 * radius) / p.diameter);
  return { count, legs, crown, loss: legs + crown, wet: legs * (WET - 1) };
}
const directivity = (D, lambda) => dB(((Math.PI * D) / lambda) ** 2);
// 70 lambda / D, in degrees between the half-power points.
export const beamwidth = (D, lambda) => (70 * lambda) / D;

// Estimated gain (dBi) at one frequency, for a chart. The dish and the polarizer keep the size they were made; the feed
// is taken as matched at every frequency, except the collector's insert and an open throat, whose size is known. A
// polarizer outside its band sends part of the signal to the other hand. `rms` is the surface error in mm.
export function gainAt(p, GHz, geometry = null, rms = 0) {
  if (!(GHz > 0)) return null;
  const lambda = wavelength(GHz),
    o = optics(p, geometry, lambda);
  if (!o.efficiency) return null;
  let gain =
    directivity(p.diameter, lambda) +
    dB(o.efficiency) -
    (supportLoss(p, geometry, GHz, o.blocked)?.loss ?? 0) -
    4.343 * ((4 * Math.PI * rms) / lambda) ** 2;
  const kind = p.frequencyGHz > 0 ? polarizerKind(p) : null;
  if (kind) {
    const d = kind === 'strips' ? (geometry?.disc ?? discFor(p)) : cartridgeFor(p);
    if (kind === 'cartridge') {
      if (GHz < 1.01 * d.cutoff) return null;
      gain -= 0.21;
    }
    if (p.polarization) gain -= axialRatioCost(Math.min(40, axialRatioAt(kind, d, p.frequencyGHz, GHz))).loss;
  }
  return gain;
}

const mm = (x) => (x < 10 ? x.toFixed(1) : String(Math.round(x)));
const pct = (x) => `${Math.round(100 * x)}%`;
// Everything the page shows about a design as an antenna. Lengths in mm, angles in degrees, gain in dBi, losses in dB.
// Fields that need a frequency are null without one.
export function rfSummary(p, geometry = null) {
  const lambda = lambdaOf(p),
    GHz = p.frequencyGHz,
    o = optics(p, geometry, lambda),
    kind = polarizerKind(p),
    polarizer = kind && lambda ? polarizerSummary(p, geometry?.polarizer?.dims) : null,
    width = lambda ? beamwidth(p.diameter, lambda) : null,
    warnings = [],
    notes = [];
  // every feed on this dish looks past the same legs and crown
  const support = lambda ? supportLoss(p, geometry, GHz, o.blocked) : null,
    shaded = support ? 10 ** (-support.loss / 10) : 1,
    gainFor = (efficiency) => (lambda && efficiency ? directivity(p.diameter, lambda) + dB(efficiency) : null),
    // the cartridge's loss is not in the feed's efficiency; the disc's figure already holds its own
    bare = o.efficiency && kind === 'cartridge' ? o.efficiency * 10 ** -0.021 : o.efficiency,
    efficiency = bare ? bare * shaded : bare;
  const blockage = o.blocked
    ? {
        area: (o.blocked / p.diameter) ** 2,
        loss: blockageLoss(o.blocked / p.diameter, lambda ? o.blocked / lambda : Infinity),
        estimate: true,
      }
    : null;
  const aperture = lambda && o.edge ? [0.91, 1.01].map((k) => k * apertureFor(o.edge) * lambda) : null;
  let feeds = null;
  if (o.layout === 'prime' || o.layout === 'none') {
    // The two other feeds are referred to the same beam at this dish's own rim angle.
    const other = (base, beam) => (base * illumination(beam, o.rim)) / illumination(beam, 61.525);
    feeds = [
      ['Round open feed of the size above', EFFICIENCY.primeMatched],
      ['Feed 10 dB down at 45°', other(EFFICIENCY.primeWide, 45)],
      ['LNB made for an offset dish (10 dB down at 38°, assumed)', other(EFFICIENCY.primeOffsetLNB, 38)],
    ].map(([feed, e]) => ({
      feed,
      efficiency: Math.min(e, EFFICIENCY.primeMatched) * shaded,
      gain: gainFor(e * shaded),
      estimate: true,
    }));
    notes.push(
      `The feed has to light the dish out to ±${o.rim.toFixed(1)}° and be about 10 dB weaker there than straight ahead.` +
        (aperture
          ? ` A round open feed ${mm(aperture[0])} to ${mm(aperture[1])} mm across inside does that at ${GHz} GHz.`
          : ' A round open feed 0.9 to 1 wavelength across inside does that at f/D 0.42.'),
      `An LNB made for an offset dish has a narrower beam. It lights only the middle of this dish and costs about ${dB(feeds[0].efficiency / feeds[2].efficiency).toFixed(1)} dB (estimate).`,
    );
  }
  if (o.layout === 'disc') {
    notes.push(
      `The feed looks up at the disc and has to light it out to ±${o.rim.toFixed(1)}°, about 10 dB down there.` +
        (aperture ? ` A round open feed ${mm(aperture[0])} to ${mm(aperture[1])} mm across inside does that.` : ''),
    );
    const d = polarizer?.dims;
    if (d) {
      notes.push(
        `The fold costs about ${dB(EFFICIENCY.primeMatched / bare).toFixed(1)} dB against the same feed at prime focus (estimate). In return any small linear feed receives either hand.`,
      );
      if (d.waves < 3)
        warnings.push(
          `The disc is only ${d.waves.toFixed(1)} wavelengths across. The estimates were made for discs of 3 wavelengths and more.`,
        );
    }
  }
  if (o.layout === 'cassegrain' && o.hole !== null && o.hole !== undefined) {
    const text = `At ${GHz} GHz only about ${pct(o.hole)} of the focused signal fits through the 30 mm hub hole (${dB(o.hole).toFixed(1)} dB), and the horn behind it has to be about ${mm(o.horn)} mm across.`;
    if (o.hole < CASSEGRAIN_LIMIT)
      warnings.push(`${text} This layout will not work as an antenna at this size and frequency. Use prime focus.`);
    else notes.push(text);
  }
  if (o.layout === 'gregorian' && lambda) {
    const fit = apertureFor(o.edge) * lambda,
      loss = -dB(Math.min(1, o.match));
    if (loss > 0.3)
      warnings.push(
        `The insert and its angle do not match. A ${mm(o.mouth)} mm ${kind ? 'open throat' : 'insert'} collects over about ±${Math.round(o.beam)}° at ${GHz} GHz, but the bowl fills only ±${+o.edge.toFixed(1)}°. That costs about ${loss.toFixed(1)} dB (estimate). ±${+o.edge.toFixed(1)}° needs an insert ${mm(fit)} mm across at the mouth${o.beam < o.rim - 3 && o.beam <= 60 ? `, or set the angle to ${Math.round(o.beam)}°` : ''}.`,
      );
    const prime = EFFICIENCY.primeMatched;
    if (bare < prime)
      notes.push(
        `Prime focus with a matched feed is about ${dB(prime / bare).toFixed(1)} dB better than this collector (estimate).`,
      );
  }
  if (blockage)
    notes.push(
      `The ${o.layout === 'disc' ? 'disc' : o.layout === 'gregorian' ? 'bowl' : 'secondary'} covers ${(100 * blockage.area).toFixed(1)}% of the dish, but it costs about ${blockage.loss.toFixed(1)} dB (estimate), because the feed lights the middle most.`,
    );
  if (support)
    notes.push(
      `The ${support.count} printed legs cost about ${support.legs.toFixed(2)} dB at ${GHz} GHz${support.crown ? ` and the crown in front of the feed about ${support.crown.toFixed(2)} dB` : ''} (calculated for dry plastic, included in the gain). Rain on them can cost about ${support.wet.toFixed(1)} dB more.`,
    );
  if (kind === 'cartridge')
    warnings.push(
      `The cartridge needs a straight round throat, open at the front, ${lambda ? `at least ${Math.ceil(polarizer.dims.total + CARTRIDGE.room)} mm deep` : 'longer than the cartridge,'} in front of the probe. A horn that widens from the throat, a flat LNB or a closed cap does not take it.`,
    );
  if (p.polarizer && !kind && p.feedMode)
    warnings.push(
      p.feedMode === 4
        ? 'The disc is the polarizer here. No cartridge is made.'
        : 'The polarizer cartridge is made for prime focus and the collector only.',
    );
  if (p.polarization && !kind && p.feedMode)
    warnings.push(
      `A linear feed loses 3 dB on a circular signal and hears both hands alike. ${o.layout === 'cassegrain' ? 'Use' : 'Add a polarizer, or use'} a feed made for that hand.`,
    );
  return {
    layout: o.layout,
    estimate: true,
    frequencyGHz: GHz || null,
    wavelength: lambda,
    beamwidth: width,
    // pointing error that costs 0.5 dB, from the parabolic main lobe 12 (error / beamwidth)^2
    aimTolerance: width ? width * Math.sqrt(0.5 / 12) : null,
    surfaceTolerance: lambda ? lambda / 40 : null,
    // feed position error along the axis that costs about 0.15 dB
    focusTolerance: lambda ? 0.2 * lambda : null,
    efficiency: lambda ? efficiency : null,
    efficiencyBasis: o.basis ?? null,
    gain: gainFor(efficiency),
    feeds,
    rimAngle: o.rim,
    feedAngle: o.edge,
    feedAperture: aperture,
    feedBeam: o.beam ?? null,
    blockage,
    support,
    hubHole: o.hole ? { fraction: o.hole, loss: -dB(o.hole), horn: o.horn } : null,
    phaseOffset: p.phaseUnits === 1 && !lambda ? null : phaseOffset(p),
    polarizer: polarizer && {
      loss: polarizer.loss,
      axialRatio: polarizer.axialRatio,
      band: polarizer.band,
      best: polarizer.best,
    },
    notes,
    warnings,
  };
}
