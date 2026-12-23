// Random designs, checked as a whole: closed meshes, parts that fit the bed, quantities that agree between the model, the
// plates and the hardware list, texts without holes, and codes that load as the same design.
//   npm run fuzz                    seeds 1, 2, 3 ... for about a minute
//   npm run fuzz -- --seconds 300   for longer
//   npm run fuzz -- --from 200      starting at another seed
//   npm run fuzz -- --seed 17       one design, with its settings
// A seed gives the same settings on every machine, as long as the settings table does not change. How many designs fit in
// the time depends on the machine; the last line says which seeds ran.
import { build, defaults, hardwareSchedule } from '../src/dish/geometry.js';
import { PARAMS, applies, validate } from '../src/core/params.js';
import { SettingError } from '../src/core/setting-error.js';
import { plateRows, manualPlates } from '../src/core/mesh.js';
import {
  PRINT_KEYS,
  modelConfig,
  configOf,
  configId,
  encodeConfig,
  readConfig,
  resolveConfig,
} from '../src/core/config.js';
import { guide, hardwareCSV, manifest } from '../src/export/exports.js';
import { hardwareRows } from '../src/export/hardware-list.js';
import { estimateModel } from '../src/export/estimate.js';

const option = (name, otherwise) => {
  const i = process.argv.indexOf('--' + name);
  return i < 0 ? otherwise : Number(process.argv[i + 1]);
};
const only = option('seed', null),
  from = option('from', 1),
  seconds = option('seconds', 60);

function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const BEDS = [
  [220, 220, 250],
  [256, 256, 256],
  [300, 300, 330],
  [325, 320, 325],
  [180, 180, 180],
];
// Small dishes on coarse meshes, so that a build takes seconds. Every other setting comes from the table: one in four of
// those that apply gets a random accepted value, so a new setting is covered as soon as it is in the table.
function settings(seed) {
  const r = random(seed),
    pick = (list) => list[Math.floor(r() * list.length)],
    p = { ...defaults, diameter: pick([260, 280, 300, 350, 400, 450, 500]), resolution: pick([8, 9, 10]) };
  [p.bedX, p.bedY, p.bedZ] = pick(BEDS);
  // what switches other settings on comes first
  p.seamJoint = pick(PARAMS.seamJoint.values);
  p.feedMode = r() < 0.4 ? 0 : pick(PARAMS.feedMode.values);
  p.mountMode = r() < 0.5 ? 1 : 0;
  if (p.feedMode && r() < 0.8) p.frequencyGHz = pick(p.feedMode === 2 ? [14.5, 24, 24] : [5.8, 10, 12, 14.5, 24]);
  const fixed = [
    'diameter',
    'resolution',
    'bedX',
    'bedY',
    'bedZ',
    'seamJoint',
    'feedMode',
    'mountMode',
    'frequencyGHz',
  ];
  for (const [k, s] of Object.entries(PARAMS)) {
    const chance = r(),
      value = r();
    if (fixed.includes(k) || chance > 0.25 || !applies(k, p)) continue;
    const list = s.values && [...s.values, ...(s.zero ? [0] : [])];
    p[k] = list
      ? list[Math.floor(value * list.length)]
      : s.whole
        ? s.min + Math.floor(value * (s.max - s.min + 1))
        : Number((s.min + value * (s.max - s.min)).toPrecision(3));
  }
  if (r() < 0.25) {
    const seam = () => ({ seamJoint: pick(PARAMS.seamJoint.values), seamBolt: pick(PARAMS.seamBolt.values) });
    p.connections = {
      families: { [pick(['radial', 'ring'])]: seam() },
      roots: { [pick([0, 1, 2])]: pick([0, 1]) },
      mounts: { [pick([0, 1, 2, 3])]: pick([0, 1]) },
    };
  }
  if (r() < 0.15) p.printSelection = { [pick(PRINT_KEYS)]: false };
  return p;
}

function meshFaults({ v, f }) {
  if (!v.every((q) => q.every(Number.isFinite))) return ['a vertex is not a number'];
  const edges = new Map();
  let volume = 0;
  for (const [a, b, c] of f) {
    if (a === b || b === c || a === c) return ['a face has no area'];
    for (const [i, j] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const k = Math.min(i, j) * v.length + Math.max(i, j);
      edges.set(k, (edges.get(k) || 0) + (i < j ? 1 : -1));
    }
    const [A, B, C] = [v[a], v[b], v[c]];
    volume +=
      A[0] * (B[1] * C[2] - B[2] * C[1]) + A[1] * (B[2] * C[0] - B[0] * C[2]) + A[2] * (B[0] * C[1] - B[1] * C[0]);
  }
  const open = [...edges.values()].filter((n) => n !== 0).length;
  return [...(open ? [`${open} open edges`] : []), ...(volume / 6 > 1 ? [] : [`volume ${volume / 6} mm3`])];
}
// Numbers that are none, and texts with a hole in them, anywhere in an object.
// Refusals that are no limit of the design but a failure of the geometry: the person can only try another mesh spacing.
const BROKEN = /unresolved seam|do not pair/;
const HOLE = /.{0,40}(\bNaN\b|\bundefined\b|\bInfinity\b|\[object|\bnull\b).{0,40}/;
function holes(x, path = '', out = []) {
  if (typeof x === 'number' && !Number.isFinite(x)) out.push(`${path} is ${x}`);
  else if (typeof x === 'string' && HOLE.test(x)) out.push(`${path}: ${x.match(HOLE)[0]}`);
  else if (x && typeof x === 'object') for (const k in x) holes(x[k], path ? path + '.' + k : k, out);
  return out;
}

function faults(m) {
  const out = [],
    say = (text) => out.push(text),
    p = m.p,
    printed = m.parts.filter((q) => q.printIncluded !== false);
  for (const q of m.parts) {
    for (const k of ['mesh', 'output']) for (const fault of meshFaults(q[k])) say(`${q.id}.${k}: ${fault}`);
    if (!Number.isInteger(q.qty) || q.qty < 1) say(`${q.id}: quantity ${q.qty}`);
    const shown = m.instances.filter((x) => x.part === q).length;
    if (shown !== (q.installed ?? q.qty)) say(`${q.id}: ${shown} shown of ${q.installed ?? q.qty}`);
    const room = [p.bedX - 2 * p.margin, p.bedY - 2 * p.margin, p.bedZ];
    if (!q.dim.every((x, i) => x > 0 && x <= room[i] + 0.01)) say(`${q.id}: ${q.dim} mm does not fit the bed`);
  }
  if (m.instances.some((x) => !m.parts.includes(x.part))) say('a shown part is not in the parts list');
  if (new Set(m.parts.map((q) => q.id)).size !== m.parts.length) say('two parts have one name');
  if (p.packPlates) {
    const placed = m.plates.flatMap((plate) => plate.placements.map((x) => x.part.id));
    for (const q of m.parts) {
      const n = placed.filter((id) => id === q.id).length,
        want = q.printIncluded === false ? 0 : q.qty;
      if (n !== want) say(`${q.id}: ${n} on the plates of ${want}`);
    }
    try {
      if (manualPlates(printed, p, plateRows(m.plates)).length !== m.plates.length) say('plates get lost by hand');
    } catch (e) {
      say('the packing is refused as a hand arrangement: ' + e.message);
    }
  }
  // Hardware: one fastener set per bolted seam station, one screw per petal root unless the hub is clamped, and a printed
  // screw at every other station.
  const rows = hardwareSchedule(m),
    count = (item) => rows.filter((h) => h.item === item).reduce((s, h) => s + h.quantity, 0),
    screws = count('seam screw'),
    roots = p.hubClamp ? 0 : m.layout.n,
    seamScrew = m.parts.find((q) => q.kind === 'screw'),
    stations =
      m.instances
        .filter((x) => x.part.kind === 'panel')
        .reduce((s, x) => s + x.part.spec.flanges.reduce((k, f) => k + f.stations.length, 0), 0) / 2;
  if (count('root screw') !== roots) say(`${count('root screw')} root screws for ${m.layout.n} petals`);
  if (count('external mount screw') !== 4) say(`${count('external mount screw')} bolts at the mount`);
  if (screws + (seamScrew?.installed ?? 0) !== stations)
    say(`${screws} bolts and ${seamScrew?.installed ?? 0} printed screws for ${stations} places`);
  if (count('printed seam screw') !== (seamScrew?.qty ?? 0))
    say(`${count('printed seam screw')} printed screws listed`);
  if (count('seam nut') !== screws || count('seam washer') !== 2 * screws)
    say(`${screws} seam screws, ${count('seam nut')} nuts, ${count('seam washer')} washers`);
  if (m.bolts !== screws + roots) say(`${m.bolts} bolts in the model, ${screws} + ${roots} in the list`);
  const list = hardwareRows(m);
  for (const h of [...rows, ...list])
    if (typeof h.quantity === 'number' && !(Number.isInteger(h.quantity) && h.quantity > 0))
      say(`${h.item}: quantity ${h.quantity}`);
  // Texts and figures.
  const facts = manifest(m);
  for (const [name, x] of Object.entries({
    guide: guide(m),
    'hardware file': hardwareCSV(m),
    'hardware list': list,
    estimate: estimateModel(m),
    manifest: facts,
  }))
    for (const hole of holes(x, name).slice(0, 3)) say(hole);
  // A code, and a kit's parameters.json without one, load as this design.
  const cfg = modelConfig(m),
    id = configId(cfg),
    read = readConfig('https://example.invalid/#' + encodeConfig(cfg)),
    { params } = resolveConfig(read);
  if (configId(read) !== id || configId(configOf(params)) !== id) say('the code loads as another design');
  for (const k in defaults)
    if (params[k] !== Number(p[k].toPrecision(12))) say(`${k} ${p[k]} comes back from the code as ${params[k]}`);
  if (configId(readConfig(JSON.stringify({ ...facts, configuration: undefined }))) !== id)
    say('parameters.json loads as another design');
  return out;
}

// One design: what the settings check and the build may refuse, with a message for people, is no fault. A suggestion
// that came with a refusal must be a step forward.
function design(seed) {
  let p = settings(seed),
    refused = null;
  for (let i = 0; i < 6; i++) {
    let m;
    try {
      validate(p);
      m = build(p);
    } catch (e) {
      const plain =
        [Error, SettingError].includes(e.constructor) && /^[A-Z0-9].*[.)]$/s.test(e.message) && !HOLE.test(e.message);
      if (BROKEN.test(e.message)) return { p, faults: [e.message] };
      if (!plain) return { p, faults: ['stopped with: ' + (e.stack || e.message).split('\n').slice(0, 4).join(' ')] };
      if (refused === e.message) return { p, faults: ['the suggestion changed nothing: ' + e.message] };
      refused = e.message;
      if (!e.suggestion) return { p, refused };
      p = { ...p, ...e.suggestion };
      continue;
    }
    try {
      return { p, m, faults: faults(m) };
    } catch (e) {
      return { p, faults: ['a check stopped with: ' + e.stack.split('\n').slice(0, 4).join(' ')] };
    }
  }
  return { p, refused };
}

const started = Date.now(),
  spent = () => (Date.now() - started) / 1000,
  refusals = new Map();
let seed = only ?? from,
  built = 0,
  failed = 0;
do {
  const r = design(seed),
    changed = Object.fromEntries(Object.entries(r.p).filter(([k, v]) => v !== defaults[k]));
  if (r.m) built++;
  if (r.refused) refusals.set(r.refused, [...(refusals.get(r.refused) || []), seed]);
  if (r.faults?.length) {
    failed++;
    console.log(`FAULT seed ${seed}: ${JSON.stringify(changed)}`);
    for (const text of r.faults.slice(0, 12)) console.log('  ' + text);
  } else if (only !== null)
    console.log(r.refused ? 'refused: ' + r.refused : `${r.m.layout.n} × ${r.m.layout.rows}`, JSON.stringify(changed));
  seed++;
} while (only === null && spent() < seconds);
for (const [text, seeds] of refusals) console.log(`refused seed ${seeds.join(', ')}: ${text}`);
console.log(
  `${failed ? 'FAIL' : 'PASS'} seeds ${only ?? from} to ${seed - 1} in ${spent().toFixed(0)} s: ${built} built, ${[...refusals.values()].flat().length} refused, ${failed} with faults`,
);
process.exit(failed ? 1 : 0);
