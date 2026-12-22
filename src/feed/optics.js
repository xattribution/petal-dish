// Basic feed optics shared by the geometry, the polarizer sizing and the RF estimates. Pure: no geometry kernel, so the
// page can use it without loading WASM.
import { SettingError } from '../core/setting-error.js';
export const FEED = { revision: 8, engagement: 18, minEngagement: 16, maxEngagement: 19, puckRadius: 22 };
export const C = 299.792458; // mm GHz
export const wavelength = (GHz) => C / GHz;
export const lambdaOf = (p) => (p.frequencyGHz > 0 ? wavelength(p.frequencyGHz) : null);
// Half-angle (radians) from the focus to the dish rim: what a feed at the focus has to light.
export const rimAngle = (fd) => 2 * Math.atan(1 / (4 * fd));
export const degrees = (radians) => (radians * 180) / Math.PI;
// Reflector layout by feedMode.
export const LAYOUTS = ['none', 'prime', 'cassegrain', 'gregorian', 'disc'];
export const layoutOf = (p) => LAYOUTS[p.feedMode] ?? 'none';

// Phase-center offset in mm, signed as stored: at prime focus from the carrier's lower face, in the other layouts from
// the rim of the feed's cup, positive away from the dish.
export function phaseOffset(p) {
  if (p.feedMode === 2) return 0;
  if (p.phaseUnits !== 1) return p.phaseOffset;
  const lambda = lambdaOf(p);
  if (lambda === null)
    throw new SettingError('Enter a frequency to give the feed length in wavelengths.', 'frequencyGHz', {
      phaseUnits: 0,
    });
  return p.phaseOffset * lambda;
}
// The same number the way a person measures it. At prime focus the feed hangs under the carrier, so the length from the
// carrier down to the feed's mouth is a positive number and the stored offset is its negative.
export const feedLength = (p) => -phaseOffset(p);
export const offsetForFeedLength = (mm) => (mm ? -mm : 0);
export const FEED_LENGTH_HELP =
  'Feed length below the carrier: measure from the underside of the carrier down to the open mouth of the feed, in mm. PETAL puts that mouth at the focus. An error of 5 mm costs about 0.15 dB at 12 GHz, 8 mm about 0.4 dB and 12 mm about 0.9 dB (calculated).';
export const seatHelp = (p) =>
  p.feedMode === 1
    ? FEED_LENGTH_HELP
    : 'Feed height above the cup: measure from the rim of the cup up to the open mouth of the feed, in mm.';

// Bessel functions of the first kind, by the trapezoid rule on Bessel's integral (exact to rounding for these small
// arguments).
export function besselJ(n, x) {
  const N = 64 + 4 * Math.ceil(Math.abs(x));
  let sum = 0;
  for (let i = 0; i < N; i++) {
    const t = (2 * Math.PI * i) / N;
    sum += Math.cos(n * t - x * Math.sin(t));
  }
  return sum / N;
}
