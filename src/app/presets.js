// Starting points: settings that differ from the defaults. The person's printer always stays.
import { defaults } from '../core/params.js';
export const PRESETS = [
  { id: 'dish', name: 'Dish only, 400 mm', p: {} },
  {
    id: 'portable',
    name: 'Dish, feed and tripod, 400 mm',
    p: { feedMode: 1, mountMode: 1, mountBase: 2 },
  },
  {
    id: 'specter',
    name: 'Makani Specter, 500 mm',
    p: {
      diameter: 500,
      frequencyGHz: 12.2,
      feedMode: 4,
      polarization: 2,
      mountMode: 1,
      mountBase: 1,
      elevation: 45,
      plateGap: 8, // room for an 8 mm brim; it costs no plate at this size
    },
  },
];
export const presetSettings = (preset, printer) => ({ ...defaults, ...preset.p, ...printer });
const AIM = new Set(['azimuth', 'elevation', 'polarization', 'feedSkew']);
const BED = new Set(['bedX', 'bedY', 'bedZ']);
// The preset a design still is, whatever its printer and aim; '' when it is none of them.
export const presetOf = (p) =>
  p.connections || Object.values(p.printSelection || {}).includes(false)
    ? ''
    : (PRESETS.find((preset) =>
        Object.keys(defaults).every((k) => AIM.has(k) || BED.has(k) || p[k] === (preset.p[k] ?? defaults[k])),
      )?.id ?? '');
// Print volumes: width, depth, height. The two H2 printers at the volume one nozzle reaches.
export const PRINTERS = [
  ['Prusa CORE One L', [300, 300, 330]],
  ['Prusa CORE One L with INDX', [298, 275, 330]],
  ['Bambu Lab H2D', [325, 320, 325]],
  ['Bambu Lab H2C', [325, 320, 320]],
];
export const VOLUMES = [
  [220, 220, 250],
  [256, 256, 256],
  [300, 300, 300],
  [350, 350, 350],
];
