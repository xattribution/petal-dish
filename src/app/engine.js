// Geometry engine. Runs in a Web Worker so model generation and kit export never freeze the page; engine-client.js falls
// back to running this same code on the page when workers are unavailable (it then supplies __PETAL_ENGINE_PORT__).
// Messages in:  {id, op:'build', key, params, plates, quiet} | {id, op:'kit'|'pdf'|'scad'|'manifest'|'plates', key, plates}
//               | {id, op:'pack', key} | {id, op:'move', key, plates, copy, target, x, y} | {id, op:'fit', key, params, plates}
// plates: plate rows (plateRows), or null for the model's own packing. Rows sent with a build are a hand arrangement to
// keep if it still fits the new parts; 'plates' checks typed rows and returns them on the packing grid; 'move' trusts
// its rows, which are always ones the engine produced. quiet: build, but send no model back.
// Messages out: {op:'ready'} once the WASM kernel is loaded, then {id, ok:true, result} or {id, ok:false, error, field,
// suggestion, broken} (setting-error.js; broken: the kernel can no longer be trusted and needs a new worker). A long
// request ('fit', 'kit') may first send {id, progress} messages.
import { build, largestDish } from '../dish/geometry.js';
import { manualPlates, packAll, plateRows, movePlacement } from '../core/mesh.js';
import { SettingError, errorToData } from '../core/setting-error.js';
import { kit, assemblyPDF, scadSource, manifest } from '../export/exports.js';
import { estimateModel } from '../export/estimate.js';
import { hardwareRows } from '../export/hardware-list.js';
const port = globalThis.__PETAL_ENGINE_PORT__ || self;
let current = null;
// The model as the page gets it. Functions cannot cross; the only one in a model is the Cassegrain secondary's surface
// profile. `hardware` and `estimate` are what the page shows beside the model, from the same code the kit uses.
const forPage = (m) => ({
  ...m,
  ...(m.feed?.secondary
    ? {
        feed: {
          ...m.feed,
          secondary: Object.fromEntries(Object.entries(m.feed.secondary).filter(([, v]) => typeof v !== 'function')),
        },
      }
    : {}),
  hardware: hardwareRows(m),
  estimate: estimateModel(m),
});
// Exports use the model the page is showing: the latest build, with the page's manual plate arrangement if any.
const printed = (m) => m.parts.filter((p) => p.printIncluded !== false);
function exported({ key, plates }, trusted = false) {
  if (!current || current.key !== key) throw Error('The design changed. Try again.');
  const m = current.model;
  if (plates) return { ...m, plates: manualPlates(printed(m), m.p, plates, trusted), manualPacking: true };
  // The page has gone back to the packer's plates since a build that kept a hand arrangement.
  return m.manualPacking ? { ...m, plates: packAll(m.parts, m.p), manualPacking: false } : m;
}
const OPS = {
  build({ key, params, plates, quiet }) {
    current = null;
    const model = build(params);
    if (plates && model.p.packPlates) {
      try {
        model.plates = manualPlates(printed(model), model.p, plates);
        model.manualPacking = true;
      } catch {
        model.arrangementLost = true;
      }
    }
    current = { key, model };
    return quiet ? null : forPage(model);
  },
  // Largest dish on a number of plates; the model on screen supplies the accessories to pack with it.
  fit({ key, params, plates }, progress) {
    const extras =
      current && current.key === key ? current.model.parts.filter((x) => x.kind !== 'panel' && x.kind !== 'hub') : [];
    return largestDish(params, plates, extras, progress);
  },
  // Plate arrangement runs here too, where the parts' footprints from packing are already cached.
  plates: (msg) => plateRows(exported(msg).plates),
  pack: ({ key }) => plateRows(exported({ key, plates: null }).plates),
  move(msg) {
    const m = exported(msg, true),
      next = movePlacement(m.plates, msg.copy, msg.target, msg.x, msg.y, m.p);
    return next ? plateRows(next) : null;
  },
  kit: (msg, progress) => kit(exported(msg), progress),
  pdf: (msg) => assemblyPDF(exported(msg)),
  scad: (msg) => scadSource(exported(msg)),
  manifest: (msg) => manifest(exported(msg)),
};
// A WASM trap (running out of memory is one) leaves the kernel's heap in an unknown state.
const isBroken = (e) =>
  e instanceof WebAssembly.RuntimeError || (e instanceof RangeError && /memory|alloc/i.test(e.message));
const outOfMemory = (params) =>
  new SettingError(
    'The geometry engine stopped on this design, most likely for lack of memory. Use a coarser mesh spacing or a smaller dish.',
    'resolution',
    params && params.resolution < 10 ? { resolution: params.resolution < 5 ? 5 : 10 } : null,
  );
port.onmessage = async ({ data: msg }) => {
  const { id, op } = msg;
  try {
    if (!Object.hasOwn(OPS, op)) throw Error('Unknown engine request ' + op);
    const result = await OPS[op](msg, (text) => port.postMessage({ id, progress: text }));
    port.postMessage({ id, ok: true, result }, result instanceof ArrayBuffer ? [result] : []);
  } catch (e) {
    const broken = isBroken(e);
    port.postMessage({ id, ok: false, broken, ...errorToData(broken ? outOfMemory(msg.params) : e) });
  }
};
port.postMessage({ op: 'ready' });
