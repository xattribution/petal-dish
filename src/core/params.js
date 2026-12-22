// Parameters, limits and validation. Pure: no geometry kernel, so the page can use it without loading WASM.
import { validateConnections } from './connections.js';
import { INTERFACE_REVISION } from './interface.js';
import { SettingError } from './setting-error.js';
import { feedProblem } from '../feed/polarization.js';
// The settings table: the one place a setting is described. defaults, limits and the checks in validate() are derived from
// it below, the memo keys in memo-keys.js, and the page can take its ranges, labels and rules from it.
//   def        the default
//   min, max   its range; whole: true where only whole numbers make sense
//   values     instead of a range: the options it takes (what each number means is in the notes under the table)
//   zero       what 0 means where it is not an amount; 0 is then allowed beside the range or the values
//   affects    what a change can reach: 'dish' (segmentation, petals, hub and how they sit on the bed), 'feed' and 'mount'
//              (their parts and figures), 'seams' (clips, levers and wedge keys, which every build makes anew), 'pose' (only
//              where things point or a mark is set), 'plates', 'text' (guide, hardware list, weights)
//   when       whether the setting applies, given the others; left out when it always does. While it is false nothing
//              may read the setting, because the memo keys then leave it out
//   only       for a mesh in `affects` that the setting reaches in fewer cases than `when` says, or in more: its own test
//   label, unit   as messages and the page name it ('M' is written before the number: M4)
//   tab        the part of the form it belongs to
// `affects`, `when` and `only` must err toward "it reaches it": a wrong "no" serves a stale mesh, a wrong "yes" only
// costs a rebuild. tests/memo.test.mjs builds every setting warm and cold and compares.
const seamList = (p) => [
  p,
  ...Object.values(p.connections?.families || {}),
  ...Object.values(p.connections?.joints || {}),
];
const anySeam = (p, methods) => seamList(p).some((c) => methods.includes(c.seamJoint));
const anyThrough = (all, single) => all === 1 || Object.values(single || {}).includes(1);
const anyInsert = (all, single) => all === 0 || Object.values(single || {}).includes(0);
const always = () => true;
const feed = (p) => p.feedMode > 0;
const collector = (p) => p.feedMode === 3;
// The quarter-wave insert for a feed's throat goes with the layouts that hold the feed by its outside.
const cartridge = (p) => p.polarizer > 0 && (p.feedMode === 1 || p.feedMode === 3);
const mount = (p) => p.mountMode > 0;
const throughRoots = (p) => anyThrough(p.rootThrough, p.connections?.roots);
const throughMounts = (p) => anyThrough(p.mountThrough, p.connections?.mounts);
const inserts = (p) =>
  p.mountMode > 0 || anyInsert(p.rootThrough, p.connections?.roots) || anyInsert(p.mountThrough, p.connections?.mounts);
const fewestPlates = (p) => p.segmentGoal === 1 && !(p.sectors && p.rows);
const support = (p) => p.rimSupport > 0;
const supportWall = (p) => p.rimSupport > 0 && p.supportStyle === 0;
// Sizes given in wavelengths, and the layouts whose optics depend on the frequency. The rods end where the optics put
// them, so these reach the petals that hold the rods; a prime-focus feed on rods of a given size does not.
const sizedByWaves = (p) => [2, 3].includes(p.feedMode) && p.autoSecondary > 0 && p.frequencyGHz > 0;
const frequencyMovesRods = (p) =>
  p.feedMode > 0 &&
  !(p.feedMode === 1 && p.rodDiameter > 0 && !p.polarizer && !(p.phaseUnits === 1 && p.phaseOffset !== 0));
export const PARAMS = {
  zScale: { def: 100, min: 97, max: 103, affects: ['dish'], label: 'Petal Z scale', unit: '%', tab: 'printing' },
  segmentGoal: {
    def: 1,
    values: [0, 1],
    affects: ['dish'],
    when: (p) => !(p.sectors && p.rows),
    label: 'Automatic sizing',
    tab: 'dish',
  },
  rootBolt: {
    def: 4,
    values: [3, 4, 5],
    affects: ['dish'],
    label: 'Petal-to-hub screw size',
    unit: 'M',
    tab: 'joints',
  },
  mountBolt: {
    def: 4,
    values: [3, 4, 5],
    affects: ['dish', 'feed', 'mount'],
    label: 'Hub-to-mount screw size',
    unit: 'M',
    tab: 'joints',
  },
  jointBolt: {
    def: 4,
    values: [3, 4, 5],
    affects: ['mount'],
    when: mount,
    label: 'Mount joint screw size',
    unit: 'M',
    tab: 'mount',
  },
  clampBolt: {
    def: 8,
    values: [6, 8, 10],
    affects: ['mount'],
    when: mount,
    label: 'Clamp bolt size',
    unit: 'M',
    tab: 'mount',
  },
  standBolt: {
    def: 5,
    values: [4, 5, 6],
    affects: ['mount'],
    when: (p) => p.mountMode > 0 && p.mountBase !== 2,
    label: 'Stand screw size',
    unit: 'M',
    tab: 'mount',
  },
  legBolt: {
    def: 0,
    values: [3, 4, 5, 6],
    zero: 'automatic',
    affects: ['mount'],
    when: (p) => p.mountMode > 0 && p.mountBase === 2,
    label: 'Leg cross bolt size',
    unit: 'M',
    tab: 'mount',
  },
  rootSeat: { def: 0, values: [0, 1], affects: ['dish'], when: throughRoots, label: 'Root seats', tab: 'joints' },
  mountSeat: {
    def: 0,
    values: [0, 1],
    affects: ['dish', 'feed'],
    when: throughMounts,
    label: 'Mount seats',
    tab: 'joints',
  },
  headSeat: { def: 0, values: [0, 1], affects: ['mount'], when: mount, label: 'Clamp heads', tab: 'mount' },
  nutSeat: {
    def: 0,
    values: [0, 1],
    affects: ['mount'],
    when: (p) => p.mountMode > 0 && p.mountBase !== 0,
    label: 'Azimuth nut',
    tab: 'mount',
  },
  standSeat: {
    def: 0,
    values: [0, 1],
    affects: ['mount'],
    when: (p) => p.mountMode > 0 && p.mountBase === 0,
    label: 'Stand seats',
    tab: 'mount',
  },
  hubFloat: { def: 0, min: 0, max: 0.6, affects: ['dish'], label: 'Hub fit clearance', unit: 'mm', tab: 'joints' },
  feedMode: { def: 0, values: [0, 1, 2, 3, 4], affects: ['dish', 'feed'], label: 'Feed', tab: 'feed' },
  feedLegs: {
    def: 0,
    values: [3, 4],
    zero: 'automatic',
    affects: ['dish', 'feed'],
    when: feed,
    label: 'Rod count',
    tab: 'feed',
  },
  rodDiameter: {
    def: 6.35,
    min: 2,
    max: 12.7,
    zero: 'automatic',
    affects: ['dish', 'feed'],
    when: feed,
    label: 'Rod diameter',
    unit: 'mm',
    tab: 'feed',
  },
  rodClearance: {
    def: 0.35,
    min: 0.15,
    max: 0.7,
    affects: ['dish', 'feed'],
    when: feed,
    label: 'Socket clearance',
    unit: 'mm',
    tab: 'feed',
  },
  // The payload picks the rod stock when that is automatic; otherwise it only enters the figures.
  feedPayload: {
    def: 100,
    min: 1,
    max: 2000,
    affects: ['dish', 'feed', 'text'],
    when: feed,
    only: { dish: (p) => p.feedMode === 1 && !p.rodDiameter }, // the other layouts carry parts PETAL weighs itself
    label: 'Feed weight',
    unit: 'g',
    tab: 'feed',
  },
  phaseUnits: {
    def: 0,
    values: [0, 1],
    affects: ['dish', 'feed'],
    when: feed,
    label: 'Phase center units',
    tab: 'feed',
  },
  autoSecondary: {
    def: 1,
    values: [0, 1],
    affects: ['dish', 'feed'],
    when: (p) => p.feedMode === 2 || p.feedMode === 3,
    label: 'Reflector sizing',
    tab: 'feed',
  },
  secondaryWaves: {
    def: 4,
    min: 2,
    max: 10,
    affects: ['dish', 'feed'],
    when: sizedByWaves,
    label: 'Second reflector diameter',
    unit: 'wavelengths',
    tab: 'feed',
  },
  phaseOffset: {
    def: 0,
    min: -150,
    max: 150,
    affects: ['dish', 'feed'],
    when: feed,
    label: 'Feed length',
    tab: 'feed',
  },
  secondaryPosition: {
    def: 0.82,
    min: 0.6,
    max: 0.95,
    affects: ['dish', 'feed'],
    when: (p) => p.feedMode === 2 && !sizedByWaves(p),
    label: 'Manual vertex / focus',
    tab: 'feed',
  },
  backFocus: {
    def: -20,
    min: -200,
    max: -5,
    affects: ['dish', 'feed'],
    when: (p) => p.feedMode === 2,
    label: 'Rear feed focus z',
    unit: 'mm',
    tab: 'feed',
  },
  frequencyGHz: {
    def: 0,
    min: 0,
    max: 100,
    affects: ['dish', 'feed', 'text'],
    only: { dish: frequencyMovesRods },
    label: 'Frequency',
    unit: 'GHz',
    tab: 'feed',
  },
  diameter: {
    def: 400,
    min: 260,
    max: 1200,
    affects: ['dish', 'feed', 'mount'],
    label: 'Dish diameter',
    unit: 'mm',
    tab: 'dish',
  },
  fd: { def: 0.42, min: 0.25, max: 0.8, affects: ['dish', 'feed', 'mount'], label: 'Focal ratio (f/D)', tab: 'dish' },
  thickness: {
    def: 2.5,
    min: 1.6,
    max: 6,
    affects: ['dish', 'feed', 'mount'],
    label: 'Shell thickness',
    unit: 'mm',
    tab: 'dish',
  },
  bedX: {
    def: 220,
    min: 140,
    max: 1000,
    affects: ['dish', 'plates'],
    label: 'Printer width',
    unit: 'mm',
    tab: 'dish',
  },
  bedY: {
    def: 220,
    min: 140,
    max: 1000,
    affects: ['dish', 'plates'],
    label: 'Printer depth',
    unit: 'mm',
    tab: 'dish',
  },
  bedZ: {
    def: 250,
    min: 60,
    max: 1000,
    affects: ['dish', 'plates'],
    label: 'Printer height',
    unit: 'mm',
    tab: 'dish',
  },
  margin: { def: 8, min: 2, max: 20, affects: ['dish', 'plates'], label: 'Bed margin', unit: 'mm', tab: 'dish' },
  gap: {
    def: 0.4,
    min: 0.2,
    max: 1,
    affects: ['dish', 'feed'],
    label: 'Face seam gap',
    unit: 'mm',
    tab: 'dish',
  },
  resolution: {
    def: 5,
    min: 2,
    max: 10,
    affects: ['dish', 'feed'],
    label: 'Mesh spacing',
    unit: 'mm',
    tab: 'dish',
  },
  sectors: {
    def: 0,
    values: [6, 8, 10, 12, 14, 16],
    zero: 'automatic',
    affects: ['dish', 'feed'],
    label: 'Petals',
    tab: 'dish',
  },
  rows: {
    def: 0,
    min: 1,
    max: 8,
    whole: true,
    zero: 'automatic',
    affects: ['dish', 'feed'],
    label: 'Rings',
    tab: 'dish',
  },
  rearStyle: { def: 0, values: [0, 1], affects: ['dish', 'feed'], label: 'Rear construction', tab: 'dish' },
  facetSize: {
    def: 20,
    min: 10,
    max: 30,
    affects: ['dish', 'feed'],
    when: (p) => p.rearStyle > 0,
    label: 'Facet grid pitch',
    unit: 'mm',
    tab: 'dish',
  },
  packPlates: {
    def: 1,
    values: [0, 1],
    affects: ['plates'],
    label: 'Pack parts onto shared plates',
    tab: 'printing',
  },
  staggerRings: { def: 1, values: [0, 1], affects: ['dish', 'feed'], label: 'Stagger adjacent rings', tab: 'dish' },
  // With "fewest print plates" the segmentation is chosen by packing its candidates at this gap.
  plateGap: {
    def: 6,
    min: 3,
    max: 30,
    affects: ['plates', 'dish'],
    when: (p) => p.packPlates > 0 || fewestPlates(p),
    only: { dish: fewestPlates },
    label: 'Gap between parts',
    unit: 'mm',
    tab: 'printing',
  },
  seamJoint: { def: 0, values: [0, 1, 2, 3, 4], affects: ['dish', 'seams'], label: 'Seam method', tab: 'joints' },
  clipFit: {
    def: 0.05,
    min: 0,
    max: 0.1,
    affects: ['seams'],
    when: (p) => anySeam(p, [1, 2]),
    label: 'Squeeze per side',
    unit: 'mm',
    tab: 'joints',
  },
  // Lever stations have the clip's window and grooves too.
  clipDetent: {
    def: 0.3,
    min: 0.3,
    max: 2,
    affects: ['dish', 'seams'],
    when: (p) => anySeam(p, [1, 2, 3]),
    label: 'Detent depth',
    unit: 'mm',
    tab: 'joints',
  },
  clipMaterial: {
    def: 0,
    values: [0, 1, 2],
    affects: ['plates', 'text'],
    when: (p) => anySeam(p, [1, 2]),
    label: 'Clip material',
    tab: 'joints',
  },
  clipAllowableStrain: {
    def: 1.5,
    min: 0.2,
    max: 10,
    affects: ['text'],
    when: (p) => anySeam(p, [1, 2]),
    label: 'Strain budget',
    unit: '%',
    tab: 'joints',
  },
  mountMode: { def: 0, values: [0, 1], affects: ['mount'], label: 'Mount', tab: 'mount' },
  mountDrive: { def: 1, values: [0, 1], affects: ['mount'], when: mount, label: 'Elevation drive', tab: 'mount' },
  azimuthKnob: {
    def: 1,
    values: [0, 1],
    affects: ['mount'],
    when: (p) => p.mountMode > 0 && p.mountBase > 0,
    label: 'Azimuth knob',
    tab: 'mount',
  },
  mountBase: { def: 1, values: [0, 1, 2], affects: ['mount'], when: mount, label: 'Azimuth base', tab: 'mount' },
  mountArcLock: {
    def: 0,
    values: [0, 1],
    affects: ['mount'],
    when: (p) => p.mountMode > 0 && !p.mountDrive,
    label: 'Elevation lock',
    tab: 'mount',
  },
  mountSides: { def: 0, values: [0, 1, 2], affects: ['mount'], when: mount, label: 'Elevation arm', tab: 'mount' },
  azimuth: {
    def: 0,
    min: -180,
    max: 180,
    affects: ['pose'],
    when: mount,
    label: 'Azimuth',
    unit: '°',
    tab: 'mount',
  },
  elevation: {
    def: 30,
    min: -10,
    max: 100,
    affects: ['pose'],
    when: mount,
    label: 'Elevation',
    unit: '°',
    tab: 'mount',
  },
  // The petals' records name the size at every seam, also where the method has no bolt.
  seamBolt: {
    def: 3,
    values: [3, 4],
    affects: ['dish', 'seams'],
    when: (p) => anySeam(p, [0, 2, 3]),
    only: { dish: always },
    label: 'Seam bolt size',
    unit: 'M',
    tab: 'joints',
  },
  hubFlat: { def: 1, values: [0, 1], affects: ['dish', 'feed'], label: 'Hub front', tab: 'dish' },
  rootThrough: { def: 0, values: [0, 1], affects: ['dish'], label: 'Petal-to-hub fastening', tab: 'joints' },
  mountThrough: { def: 1, values: [0, 1], affects: ['dish', 'feed'], label: 'Hub-to-mount fastening', tab: 'joints' },
  insertDiameter: {
    def: 5.6,
    min: 5.2,
    max: 6,
    affects: ['dish', 'feed', 'mount'],
    when: inserts,
    label: 'Heat-set insert hole',
    unit: 'mm',
    tab: 'joints',
  },
  collectorDiameter: {
    def: 30,
    min: 8,
    max: 120,
    affects: ['dish', 'feed'],
    when: collector,
    label: 'Insert diameter',
    unit: 'mm',
    tab: 'feed',
  },
  collectorAngle: {
    def: 25,
    min: 10,
    max: 60,
    affects: ['dish', 'feed'],
    when: collector,
    label: 'Insert beam half-angle',
    unit: '°',
    tab: 'feed',
  },
  bowlDiameter: {
    def: 90,
    min: 56,
    max: 400,
    affects: ['dish', 'feed'],
    when: (p) => p.feedMode === 3 && !p.autoSecondary,
    label: 'Bowl diameter',
    unit: 'mm',
    tab: 'feed',
  },
  mastDiameter: {
    def: 16,
    min: 6,
    max: 25.4,
    affects: ['dish', 'feed'],
    when: (p) => p.feedMode === 3 || p.feedMode === 4,
    label: 'Mast tube diameter',
    unit: 'mm',
    tab: 'feed',
  },
  legDiameter: {
    def: 20,
    min: 8,
    max: 25.4,
    affects: ['mount'],
    when: (p) => p.mountMode > 0 && p.mountBase === 2,
    label: 'Leg diameter',
    unit: 'mm',
    tab: 'mount',
  },
  legSplay: {
    def: 20,
    min: 10,
    max: 30,
    affects: ['mount'],
    when: (p) => p.mountMode > 0 && p.mountBase === 2,
    label: 'Leg splay',
    unit: '°',
    tab: 'mount',
  },
  rimBand: { def: 3, values: [0, 1, 2, 3], affects: ['dish'], label: 'Rim band', tab: 'dish' },
  rimDepth: {
    def: 14,
    min: 6,
    max: 30,
    affects: ['dish'],
    when: (p) => p.rimBand > 0,
    label: 'Rim wall depth',
    unit: 'mm',
    tab: 'dish',
  },
  rimLip: {
    def: 1,
    min: 0,
    max: 3,
    affects: ['dish'],
    when: (p) => p.rimBand > 0,
    label: 'Front lip',
    unit: 'mm',
    tab: 'dish',
  },
  ribs: { def: 0, values: [0, 1, 2, 3], affects: ['dish'], label: 'Underside ribs', tab: 'dish' },
  ribHeight: {
    def: 2.5,
    min: 1,
    max: 6,
    affects: ['dish'],
    when: (p) => Boolean(p.ribs & 1),
    label: 'Rib height',
    unit: 'mm',
    tab: 'dish',
  },
  ribPitch: {
    def: 50,
    min: 25,
    max: 120,
    affects: ['dish'],
    when: (p) => Boolean(p.ribs & 1),
    label: 'Rib spacing',
    unit: 'mm',
    tab: 'dish',
  },
  ringHeight: {
    def: 3,
    min: 2,
    max: 6,
    affects: ['dish'],
    when: (p) => Boolean(p.ribs & 2),
    label: 'Ring height',
    unit: 'mm',
    tab: 'dish',
  },
  rimSupport: { def: 1, values: [0, 1], affects: ['dish'], label: 'Breakaway rim support', tab: 'printing' },
  supportStyle: { def: 0, values: [0, 1], affects: ['dish'], when: support, label: 'Support style', tab: 'printing' },
  supportGap: {
    def: 0.2,
    min: 0.15,
    max: 0.8,
    affects: ['dish'],
    when: support,
    label: 'Support gap to rim',
    unit: 'mm',
    tab: 'printing',
  },
  supportWall: {
    def: 1.7,
    min: 1.6,
    max: 8,
    affects: ['dish'],
    when: support,
    label: 'Support thickness',
    unit: 'mm',
    tab: 'printing',
  },
  supportLean: {
    def: 12,
    min: 0,
    max: 30,
    affects: ['dish'],
    when: supportWall,
    label: 'Support lean',
    unit: '°',
    tab: 'printing',
  },
  supportRibs: {
    def: 1,
    min: 0,
    max: 4,
    whole: true,
    affects: ['dish'],
    when: supportWall,
    label: 'Support ribs',
    tab: 'printing',
  },
  tinePitch: {
    def: 2,
    min: 1,
    max: 12,
    affects: ['dish'],
    when: support,
    label: 'Tine spacing',
    unit: 'mm',
    tab: 'printing',
  },
  tineWidth: {
    def: 1,
    min: 0.4,
    max: 2,
    affects: ['dish'],
    when: support,
    label: 'Tine width',
    unit: 'mm',
    tab: 'printing',
  },
  tineHeight: {
    def: 0.5,
    min: 0.2,
    max: 1.5,
    affects: ['dish'],
    when: support,
    label: 'Tine height',
    unit: 'mm',
    tab: 'printing',
  },
  polarizer: {
    def: 0,
    values: [0, 1],
    affects: ['dish', 'feed'],
    when: (p) => p.feedMode === 1 || p.feedMode === 3,
    label: 'Polarizer',
    tab: 'feed',
  },
  polarization: { def: 0, values: [0, 1, 2], affects: ['pose'], when: feed, label: 'Polarization', tab: 'feed' },
  feedSkew: {
    def: 0,
    min: -90,
    max: 90,
    affects: ['pose'],
    when: (p) => p.feedMode > 0 && !p.polarization,
    label: 'Polarization angle',
    unit: '°',
    tab: 'feed',
  },
  feedCollar: {
    def: 1,
    values: [0, 1],
    affects: ['dish', 'feed'],
    when: (p) => p.feedMode > 0 && p.feedMode !== 2,
    label: 'Feed collar',
    tab: 'feed',
  },
  feedOuter: {
    def: 40,
    min: 16,
    max: 60,
    affects: ['dish', 'feed'],
    when: (p) => p.feedMode === 1 || p.feedMode === 4,
    label: 'Feed outside diameter',
    unit: 'mm',
    tab: 'feed',
  },
  throatDiameter: {
    def: 20,
    min: 12,
    max: 35,
    affects: ['dish', 'feed'],
    when: cartridge,
    label: 'Feed throat diameter',
    unit: 'mm',
    tab: 'feed',
  },
  plasticEr: {
    def: 2.75,
    min: 2.4,
    max: 3.2,
    affects: ['dish', 'feed'],
    when: (p) => cartridge(p) || p.feedMode === 4,
    label: 'Plastic permittivity',
    tab: 'feed',
  },
  filament: { def: 0, values: [0, 1, 2, 3], affects: ['plates', 'text'], label: 'Filament', tab: 'printing' },
};
const allowed = (s) => s.values ?? [s.min, s.max];
export const defaults = Object.fromEntries(Object.entries(PARAMS).map(([k, s]) => [k, s.def]));
// Smallest and largest accepted number: for sliders, and for a first check. isAllowed knows the gaps between.
export const limits = Object.fromEntries(
  Object.entries(PARAMS).map(([k, s]) => {
    const all = s.zero ? [0, ...allowed(s)] : allowed(s);
    return [k, [Math.min(...all), Math.max(...all)]];
  }),
);
export const isAllowed = (k, v) => {
  const s = PARAMS[k];
  if (!Number.isFinite(v)) return false;
  if (s.zero && v === 0) return true;
  if (s.values) return s.values.includes(v);
  return v >= s.min && v <= s.max && (!s.whole || Number.isInteger(v));
};
export const applies = (k, p) => (PARAMS[k].when ?? always)(p);
// Whether a change of setting k can alter the meshes behind a memo ('dish', 'feed' or 'mount') in a design like p.
export const reaches = (k, mesh, p) =>
  PARAMS[k].affects.includes(mesh) && (PARAMS[k].only?.[mesh] ?? PARAMS[k].when ?? always)(p);
// Feed layouts: 0 none, 1 prime focus, 2 Cassegrain (convex secondary), 3 Gregorian collector (concave bowl + insert mast),
// 4 polarizer disc (a flat strip-grid reflector that turns on its center, facing a small feed on the mast).
// Polarization: polarizer 1 adds a quarter-wave cartridge for a feed with a round throat (throatDiameter, its bore). The
// signal to receive is polarization: 0 linear, 1 left-hand circular, 2 right-hand circular (IEEE, as the satellite sends
// it); feedSkew is the angle of a linear signal. Both only say where the marks are set: the printed parts are the same.
// feedCollar 1 prints a split collar with a degree scale for a feed feedOuter across. plasticEr: the relative
// permittivity of the plastic the polarizer is printed in.
// filament, for the weights and the shopping list: 0 ASA, 1 PETG, 2 PCTG, 3 PLA.
// azimuthKnob 1: the azimuth bolt points up and takes a printed hand knob; 0: a socket head from above.
// Rod count (feedLegs): 0 automatic (4 rods when the petal count divides by 4, else 3), or 3 or 4.
// Stiffeners (stiffeners.js): rimBand 0 none, 1 L (a wall behind the rim, square to the dish), 2 U (its foot bent 90°
// toward the hub), 3 frame (its foot bent 45° toward the hub, the default); rimDepth the wall's depth along the dish
// axis; rimLip its height above the reflecting face at the rim. ribs (bits): 1 a diamond grid of ribHeight tall ribs
// ribPitch apart, 2 a ring rib ringHeight tall half way along each petal, 3 both.
// Rim support (rim-support.js, print only): rimSupport 1 adds a breakaway wall in front of each outer petal's rim in the
// side print, supportWall thick, its inner edge leaning supportLean degrees, supportGap from the rim's front edge, tied to it by tines tineWidth wide every
// tinePitch or closer, and supportRibs ribs square to the wall on its outer face.
// Mount bases: 0 none (yoke screws to a stand), 1 printed azimuth base, 2 base with three tapered leg sockets.
// Elevation drive (mountDrive): 0 friction clamp, set by hand and held by a wing nut; 1 worm and gear sector, 0 to 90°.
// Elevation arm (mountSides), seen from behind the dish: 0 right, 1 left (mirror image), 2 both sides (a U).
// Snap clip: a solid trapezoid block with a channel that snaps straight up over both flange walls from behind.
// In clip modes the flange wall is a uniform 5 mm, so each petal presents one flat face. Each clip jaw carries a
// cylindrical bump straight across its full width; it clicks into a matching cylindrical groove in each wall, cut
// slightly wider than the clip. Two low vertical ridges on each wall either side of the clip stop it sliding along
// the seam or twisting. Detent depth sizes both the bump and the groove.
// Clip spots are tilted to follow the shell along the seam, so the clip's top sits just under the shell.
// Profile: X across the seam, Y toward the shell, Y = 0 at the station level (flange bottom near -7, shell at 7).
export const CLIP = {
  width: 10,
  detentR: 2.6,
  detentY: 3,
  tip: 2.5,
  root: 4,
  top: 6.75,
  floor: -9.5,
  bottom: -14.5,
  fillet: 1.5,
  clear: 0.4,
  ridge: { top: 1, h: 1, maxRamp: 4 },
  wall: 5,
};
export const clipOuter = (a0, Y) =>
  a0 + CLIP.root + ((CLIP.tip - CLIP.root) * (Y - CLIP.floor)) / (CLIP.top - CLIP.floor);
// Bolt height in the station frame: with both bolts and clips, the bolt sits low and the detent high so the seat stays flat.
export const boltY = (p) => (p.seamJoint >= 2 ? -2.2 : 0);
// Seam fastening modes: 0 bolts, 1 snap clips, 2 both (hole and clip window), 3 seam levers (same stations as 2),
// 4 wedge keys (tool-less: a printed T-key through a slot in both walls, drawn tight by a printed 1:12 wedge).
export const usesClips = (p) => p.seamJoint === 1 || p.seamJoint === 2;
export const usesLevers = (p) => p.seamJoint === 3;
export const usesWedges = (p) => p.seamJoint === 4;
export const seamHoles = (p) => p.seamJoint !== 1 && p.seamJoint !== 4;
// Wedge-key station (mode 4), in the station frame of the upper ("male", full gusset) flange: X across the seam into the
// male petal (the bed-side "female" wall is X -5…0), Y toward the shell, U along the seam. Same stations, 5 mm walls and
// gusset windows as the clip modes. Slot through both walls, centred at Y = yc; the key's head bears on the male outer
// face inside the window, its tail passes the female wall, and the wedge slides along the seam on the female outer face
// between that face and the key window's outboard edge (c from the face at zero gap). Taper 1:12 is self-locking (4.8°
// against a 7–17° friction angle); draw = run / taper (2.0 mm), closing gaps up to c - tip (1.6 mm) with 0.4 mm reserve.
// The thumb pad starts where the taper ends, so it stops the wedge against the key's tail once the reserve is used.
// Lugs deepen both walls under the slot. The V-register: a ridge on the male mating face, a groove in the female one,
// in straight segments between the stations, each tilted from horizontal by at most ridge.maxTilt of the final petal's
// slide (see wedgeRegister in wedge-key.js). Every part is Y-symmetric about yc, so turning a set end for end (180° about
// the slot axis) is the same as mirroring it along the seam.
export const WEDGE = {
  slotU: 6.4,
  slotY: 6.7,
  yc: 0.5,
  clear: 0.2,
  head: { t: 3, u: 10, half: 5.5 },
  window: { y: 3, inboard: 0.4 },
  c: 2.5,
  tail: 4,
  chamfer: 1,
  taper: 12,
  tip: 0.9,
  run: 24,
  wy: 2.7,
  pad: { x: 11, u: 5, r: 1.5 },
  travel: 2,
  lug: { depth: 3, half: 10, flush: 1 },
  ridge: { h: 0.8, top: 0.4, flank: 50, clear: 0.1, relief: 0.3, reliefDepth: 0.25, minFlat: 3 },
  thumbNut: { d: 12, length: 7, nutAF: 7.2, nutDepth: 3.4, hole: 4.5, washer: 1 },
  keeper: { t: 5, headAF: 7.2, pocketDepth: 3, boss: 1 },
};
export const wedgeKey = (clear = WEDGE.clear) => ({ u: WEDGE.slotU - 2 * clear, y: WEDGE.slotY - 2 * clear });
// Any seam with clips, levers or both, globally or through a per-joint choice: the clip mount needs elevation ≥ -7.5°.
export const seamHardware = (p) => seamList(p).some((c) => Boolean(c.seamJoint));
// Seam bolt size: M3 (Ø3.4 bore, Ø10 seats) or M4 (Ø4.5 bore, Ø11 seats, larger pads).
export const SEAM_BOLT = {
  3: {
    holeR: 1.7,
    seatR: 5,
    padW: 6,
    padH: 5,
    screw: 'M3 × 16 socket head',
    nut: 'M3 / 5.5 mm AF',
    washer: 'M3 / 0.5 mm',
    smallWasher: 'M3 / 6 mm OD (DIN 433)',
    driver: 5.5,
  },
  4: {
    holeR: 2.25,
    seatR: 5.5,
    padW: 6.5,
    padH: 5.5,
    screw: 'M4 × 20 socket head',
    nut: 'M4 / 7 mm AF',
    washer: 'M4 / 0.8 mm, 9 mm OD (DIN 125)',
    smallWasher: 'M4 / 8 mm OD (DIN 433)',
    driver: 7,
  },
};
export const seamBolt = (p) => SEAM_BOLT[p.seamBolt] || SEAM_BOLT[3];
// Peak jaw strain while the bump rides over the wall: tapered cantilever from the channel floor, loaded at the detent.
export function clipStrain(p) {
  const C = CLIP,
    a0 = 5 - p.clipFit,
    yl = C.detentY,
    N = 400;
  let d = 0,
    em = 0;
  const h = (Y) => clipOuter(a0, Y) - a0;
  for (let i = 0; i < N; i++) {
    const Y = C.floor + ((yl - C.floor) * (i + 0.5)) / N,
      x = yl - Y,
      H = h(Y);
    d += (((x * x) / (H ** 3 / 12)) * (yl - C.floor)) / N;
  }
  const P = (p.clipDetent + p.clipFit) / d;
  for (let i = 0; i <= N; i++) {
    const Y = C.floor + ((yl - C.floor) * i) / N;
    em = Math.max(em, (6 * P * (yl - Y)) / h(Y) ** 2);
  }
  return em;
}
// Insert pilots scale with the "Insert pilot" setting, which is the M4 value.
// Seats (0 recessed, the default; 1 plain): rootSeat and mountSeat are the through-bolt seats on the dish front (plain keeps
// only a flat spot face where the surface slopes), headSeat the cheek's hex head pockets, nutSeat the base's azimuth nut
// pocket, standSeat the yoke plate's stand screw counterbores (no base).
// hubFloat: extra clearance (mm) between the hub's edges and the petals, added to the hub's root holes, so the petals
// line up on their seams before the root bolts clamp them to the hub. The mount holes do not move.
// Metric fastener table (mm): clearance hole (ISO 273 medium for M3–M6; M8 and M10 near the fine series), washer OD (ISO 7089), heat-set insert pilot and longest short insert,
// hex nut across flats and height (ISO 4032), hex head height (ISO 4017), socket head Ø and height (ISO 4762). Counterbores are the socket head + 1 mm wide, + 0.5 mm deep.
export const FASTENER = {
  3: { clear: 3.4, washer: 7, pilot: 4.2, insert: 4, nutAF: 5.5, nutH: 2.4, headK: 2, capD: 5.5, capK: 3 },
  4: { clear: 4.5, washer: 9, pilot: 5.6, insert: 6, nutAF: 7, nutH: 3.2, headK: 2.8, capD: 7, capK: 4 },
  5: { clear: 5.5, washer: 10, pilot: 6.4, insert: 7, nutAF: 8, nutH: 4.7, headK: 3.5, capD: 8.5, capK: 5 },
  6: { clear: 6.6, washer: 12, pilot: 8, insert: 8, nutAF: 10, nutH: 5.2, headK: 4, capD: 10, capK: 6 },
  8: { clear: 8.5, washer: 16, nutAF: 13, nutH: 6.8, headK: 5.3, capD: 13, capK: 8 },
  10: { clear: 10.5, washer: 20, nutAF: 16, nutH: 8.4, headK: 6.4, capD: 16, capK: 10 },
};
export const insertPilot = (p, m) => +(FASTENER[m].pilot + (p.insertDiameter - FASTENER[4].pilot)).toFixed(2);
// Shortest stock length (ISO 4762 / 10642 / 4017 series) at least `need` long.
export const stockLength = (need) =>
  [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 90, 100].find(
    (l) => l >= need - 1e-9,
  ) ?? Math.ceil(need / 10) * 10;
export const stockDown = (max) =>
  [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 30, 35, 40, 45, 50].filter((l) => l <= max + 1e-9).pop();
export const JOINT = { revision: INTERFACE_REVISION, wall: 3, depth: 14, boss: 5, insertDepth: 7, insertMaxLength: 6 };
// "3 or 4", "M6, M8 or M10"
const orList = (list) => (list.length > 1 ? list.slice(0, -1).join(', ') + ' or ' + list.at(-1) : String(list[0]));
// What a setting accepts, as a sentence: "Dish diameter must be 260 to 1200 mm."
export function allowedText(k) {
  const s = PARAMS[k],
    unit = !s.unit || s.unit === 'M' ? '' : /^[°%]/.test(s.unit) ? s.unit : ' ' + s.unit,
    range = s.values
      ? orList(s.values.map((v) => (s.unit === 'M' ? 'M' : '') + v))
      : `${s.whole ? 'a whole number from ' : ''}${s.min} to ${s.max}`;
  return `${s.label} must be ${range}${unit}${s.zero ? `, or 0 for ${s.zero}` : ''}.`;
}
// The accepted value nearest to v, or the default when v is not a number.
const nearest = (k, v) => {
  const s = PARAMS[k];
  if (!Number.isFinite(v)) return s.def;
  if (s.values) return s.values.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
  const x = Math.min(s.max, Math.max(s.min, v));
  return s.whole ? Math.round(x) : x;
};
export function validate(p) {
  validateConnections(p.connections);
  // Before the table: these ranges are narrower, so its nearest elevation would be refused next.
  if (p.mountMode && p.mountDrive && (p.elevation < 0 || p.elevation > 90))
    throw new SettingError(
      'With the geared drive, elevation must be between 0 and 90°: the drive runs between those stops.',
      'elevation',
      { elevation: p.elevation < 0 ? 0 : 90 },
    );
  if (p.mountMode && seamHardware(p) && p.elevation < -7.5)
    throw new SettingError(
      'With clips, levers or wedge keys, elevation must be -7.5° or more: they need the room under the cradle.',
      'elevation',
      { elevation: -7.5 },
    );
  for (const k in PARAMS) if (!isAllowed(k, p[k])) throw new SettingError(allowedText(k), k, { [k]: nearest(k, p[k]) });
  if (p.feedMode && p.sectors && (p.feedLegs ? p.sectors % p.feedLegs : p.sectors % 4 && p.sectors % 3))
    throw p.feedLegs
      ? new SettingError('Petal count must be divisible by the rod count.', 'feedLegs', { feedLegs: 0, sectors: 0 })
      : new SettingError('Rods need 6, 8, 12 or 16 petals, or automatic petals.', 'sectors', { sectors: 0 });
  const problem = feedProblem(p);
  if (problem) throw problem;
  if (anySeam(p, [1, 2]) && clipStrain(p) * 100 > p.clipAllowableStrain) {
    const softer = { clipDetent: PARAMS.clipDetent.min };
    throw new SettingError(
      `Clip strain ${(100 * clipStrain(p)).toFixed(2)}% is over your ${p.clipAllowableStrain}% budget. Lower the detent depth or the squeeze, or enter a higher budget if your material allows it.`,
      'clipDetent',
      clipStrain({ ...p, ...softer }) * 100 <= p.clipAllowableStrain ? softer : null,
    );
  }
  return p;
}
