// The page: one design, shown as a form, a 3D model, a parts list and downloads. This file ties them together and holds
// the design on screen; each area has a module of its own. The geometry runs in a worker (engine-client.js).
import { INTERFACE_REVISION } from '../core/interface.js';
import { VERSION, BUILD_ID } from '../core/version.js';
import { PARAMS, defaults, limits, isAllowed, validate } from '../core/params.js';
import { binarySTL, plateRows, manualPlates } from '../core/mesh.js';
import {
  modelConfig,
  configId,
  encodeConfig,
  isBaseline,
  readConfig,
  resolveConfig,
  hadRods,
  BOLTED,
  OLD_RIM,
} from '../core/config.js';
import { rfSummary } from '../feed/rf.js';
import { $, el, fill, facts, cautions, plural, download, inSight } from './dom.js';
import { setupTips } from './tips.js';
import { NAV_ICONS } from './icons.js';
import { createForm } from './form.js';
import { settingsFrom } from './form-values.js';
import { createJoints } from './joints.js';
import { createPlates } from './plates.js';
import { createShare } from './share.js';
import { createStage } from './stage.js';
import { createPartsPanel } from './parts-panel.js';
import { createHistory } from './history.js';
import { createStart } from './start.js';
import { createLargest } from './largest.js';
import { codeInAddress } from './address.js';
import { startEngine } from './engine-client.js';
import { estimateModel } from '../export/estimate.js';
import { crossSection, gainChart, loadChart, dial } from './charts.js';
import * as say from './design-facts.js';

// ---- the design on screen ----
let model = null,
  shown = null, // its configuration: {cfg, id, code}
  valid = false, // the form and the model agree, so it may be exported
  busy = false, // an export, a move or a search runs
  building = null,
  again = false,
  queued = false,
  halted = false, // a search was stopped before it began
  leave = null, // ends its wait for the build
  held = false, // a number in the form is half typed
  timer = 0,
  sequence = 0,
  changedField = null,
  pendingRows, // the plates of a loaded design until it is shown: rows, or null when it was packed automatically
  kept = { ...defaults },
  problem = null, // {text, field, fix}
  reason = null; // where the form says so: the note under the field, or the line at its foot
const history = createHistory();
const undoButtons = () => {
  $('undo').disabled = !history.canUndo;
  $('redo').disabled = !history.canRedo;
};
document.title = 'Makani Specter';
$('build-info').textContent = `Built with PETAL ${VERSION}, build ${BUILD_ID}.`;
$('undo').innerHTML = NAV_ICONS.undo;
$('redo').innerHTML = NAV_ICONS.redo;

const phone = matchMedia('(max-width:600px)'),
  narrow = matchMedia('(max-width:1000px)'),
  drawer = matchMedia('(max-width:1240px)'),
  touch = matchMedia('(pointer:coarse)');

const form = createForm({
  root: $('form-root'),
  nav: $('tabs'),
  changed(key) {
    if (key?.startsWith('bed')) start.printerChosen();
    edited(key);
    if (key === 'elevation' || key === 'azimuth') {
      stage.aim(form.value('elevation'), form.value('azimuth'));
      schedule(500);
    } else schedule();
  },
  typing(key) {
    edited(key);
    history.unfinished();
    hold();
  },
  settled: generate,
  tabShown(id, previous, byPerson) {
    document.body.dataset.tab = id;
    if (phone.matches && byPerson) document.body.toggleAttribute('data-folded', id === previous && !isFolded());
    stage.forTab(id, previous);
    overModel();
  },
});
const isFolded = () => document.body.hasAttribute('data-folded');

// Short messages over the model.
let flashTimer = 0;
function flash(text, ms = 4000) {
  $('view-flash').textContent = text;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => ($('view-flash').textContent = ''), ms);
}
const blocked = () =>
  busy || building || queued ? 'Wait for the update to finish.' : !valid ? 'Fix the settings first.' : '';

const stage = createStage({
  narrow,
  flash,
  blocked,
  viewed: () => overModel(),
  picked: (id) => parts.select(id),
  async dropped({ copy, plate, x, y }) {
    const [id, n] = copy.split(':'),
      part = model.parts.find((q) => q.id === id),
      name = part.qty > 1 ? `${part.name}, copy ${n}` : part.name;
    const rows = await during(() =>
      engine.call('move', { key: model.key, plates: arrangement(), copy, target: plate, x, y }),
    );
    if (rows instanceof Error) return rows.message;
    if (!rows) return `${name} does not fit on plate ${plate + 1}.`;
    const problemText = arrange(rows, true, true);
    if (problemText) return problemText;
    flash(`${name} is on plate ${model.plates.findIndex((pl) => pl.placements.some((q) => q.copy === copy)) + 1}.`);
    return '';
  },
});
const parts = createPartsPanel({
  drawer,
  chosen(id) {
    stage.select(id);
    plates.choose(id);
  },
  stl: (part) =>
    exporting(() => {
      const name = `${fileTag()}-${part.id}_qty-${part.qty}.stl`;
      download(new Blob([binarySTL(part.output)], { type: 'model/stl' }), name);
      return name;
    }),
});
const joints = createJoints({
  form,
  changed(key) {
    edited(key);
    generate();
  },
  getModel: () => model,
  showJoint(j) {
    if (phone.matches) document.body.setAttribute('data-folded', '');
    stage.showJoint(j);
  },
});
const plates = createPlates({
  form,
  select: (id) => parts.select(id, true),
  async apply(rows) {
    if (blocked()) return blocked();
    const checked = await during(() => engine.call('plates', { key: model.key, plates: rows }));
    if (checked instanceof Error) return readable(checked.message);
    const text = arrange(checked, true, true);
    if (!text) stage.view('layout');
    return text;
  },
  async pack() {
    if (blocked()) return;
    const rows = await during(() => engine.call('pack', { key: model.key }));
    if (!(rows instanceof Error)) arrange(rows, false, true);
  },
});
const start = createStart({
  form,
  load: (params) => {
    fillForm({ params });
    edited(null);
    generate();
  },
  loadCode: (code) => {
    const was = history.current;
    return open(code).catch((e) => {
      flash(e.message, 8000);
      // it could not be read: the form is as it was
      if (model && history.current === was) start.draw(shown, model.p);
    });
  },
  rebuild: () => {
    edited('bedX');
    generate();
  },
});
const largest = createLargest({
  form,
  async search(params, count, step) {
    halted = false;
    const quit = new Promise((r) => (leave = r));
    if (queued) generate();
    while (building && !halted) await Promise.race([building, quit]);
    leave = null;
    if (halted) throw Error('Stopped.');
    return engine.call('fit', { key: model?.key, params, plates: count }, step);
  },
  stop() {
    halted = true;
    if (leave) leave();
    else engine.restart('Stopped.');
  },
  settings: () => read(),
  use(found) {
    for (const k of ['diameter', 'sectors', 'rows']) form.put(k, found[k]);
    form.refresh();
    edited(null);
    generate();
  },
  running(on) {
    busy = on;
    buttons();
  },
});
const share = createShare({
  shown: () => shown,
  title: () => say.titleOf(model),
  load: open,
  listed: () => start.draw(shown, model.p),
});
const engine = startEngine(globalThis.PETAL_ENGINE_SOURCE, (e) => {
  valid = false;
  problem = { text: e.message };
  showProblem();
  $('first-load').hidden = true;
  state('Stopped', true);
  buttons();
});
setupTips();
form.show('dish');

// ---- settings ----
const read = () =>
  settingsFrom(form.values(), kept, { ...joints.settings(), printSelection: printSelection() }, (k) => form.offered(k))
    .p;
const printSelection = () => {
  const p = form.prints();
  return { mount: true, feed: true, screw: true, ...p };
};
// Copies and parts are named as in the parts list, not by their id.
const readable = (text) =>
  model
    ? text.replace(/\b([a-z][\w-]*):(\d+)\b/g, (whole, id, n) => {
        const p = model.parts.find((q) => q.id === id);
        return p ? `${p.name}, copy ${n},` : whole;
      })
    : text;
function state(text, bad = false) {
  $('state').textContent = text;
  $('state').className = 'state' + (bad ? ' bad' : '');
}
function working(on) {
  if (on) {
    state('Updating');
    document.querySelector('.stage').setAttribute('aria-busy', 'true');
  } else if (!building && !queued) document.querySelector('.stage').removeAttribute('aria-busy');
}

// ---- steps to undo ----
// What the form holds, whether it works or not: its settings with the joints set one at a time and what is printed, and
// the plates arranged by hand.
const snapshot = () => JSON.stringify({ params: read(), rows: placed(), printer: start.printer() });
const placed = () => (pendingRows === undefined ? (model?.p.packPlates && arrangement()) || null : pendingRows);
function fillForm({ params, rows }) {
  joints.restore(params.connections);
  form.setPrints(params.printSelection);
  form.set(params);
  joints.draw();
  pendingRows = rows ?? null;
}
// The person changed a setting, or several at once (null): one more step to undo, before it is built. joins: the change
// finishes the step before it.
function edited(field, joins = false) {
  changedField = field;
  history.push(snapshot(), $(field)?.type === 'number' ? field : null, joins);
  undoButtons();
}

// ---- building ----
function schedule(ms = 260) {
  valid = held = false;
  queued = true;
  working(true);
  buttons();
  clearTimeout(timer);
  timer = setTimeout(generate, ms);
}
// A number that is not usable yet (5 on the way to 500) waits, without an error, until the person leaves the field.
function hold() {
  clearTimeout(timer);
  held = true;
  queued = false;
  valid = false;
  working(false);
  if (!building && !problem) state('Waiting for a number');
  buttons();
}
// One build at a time: changes made while one runs are folded into a single one after it.
function generate() {
  clearTimeout(timer);
  queued = held = false;
  if (building) {
    again = true;
    return building;
  }
  let p;
  try {
    const asked = settingsFrom(form.values(), kept, { ...joints.settings(), printSelection: printSelection() }, (k) =>
      form.offered(k),
    );
    for (const k of asked.restored) form.put(k, asked.p[k]);
    p = validate(asked.p);
  } catch (e) {
    failed(e);
    return Promise.resolve(null);
  }
  if (engine.dead) engine.restart();
  const key = ++sequence;
  working(true);
  valid = false;
  buttons();
  // A hand arrangement goes along; the engine keeps it if every copy still fits where it was put.
  // A loaded design brings its own plates, or none, so an undone move is not put back.
  const rows = p.packPlates ? placed() : null;
  building = engine
    .call('build', { key, params: p, plates: rows })
    .then(
      (m) => ({ m }),
      (error) => ({ error }),
    )
    .then(({ m, error }) => {
      building = null;
      // changed meanwhile, or lost when a search was stopped
      if (again || error?.canceled) {
        again = false;
        return generate();
      }
      if (error) {
        failed(error);
        return null;
      }
      m.key = key;
      display(m);
      return m;
    });
  return building;
}
const arrangement = () => (model?.manualPacking ? plateRows(model.plates) : null);

function failed(e) {
  valid = false;
  const field = e.field && e.field in defaults ? e.field : null;
  problem = { text: readable(e.message), field, fix: fixFor(e.suggestion, field) };
  history.unfinished();
  start.showBed();
  largest.forget();
  joints.failed(problem.text);
  $('first-load').hidden = true;
  state(model ? 'Showing the last design that works' : 'Needs a change', true);
  showProblem();
  working(false);
  buttons();
}
function fixFor(suggestion, field) {
  const entries = Object.entries(suggestion || {}).filter(([k, v]) => k in defaults && isAllowed(k, v));
  if (!entries.length) return null;
  return {
    label: 'Set ' + entries.map(([k, v]) => `${form.nameOf(k).toLowerCase()} to ${form.describe(k, v)}`).join(' and '),
    run(e) {
      for (const [k, v] of entries) form.change(k, v);
      form.refresh();
      edited(null, true);
      generate();
      // The button is gone. A tap does not go on in the field: that would open the keyboard over the model.
      if (!e.detail || !touch.matches) form.focus(field ?? entries[0][0]);
    },
  };
}
// Under the field when there is one, else at the foot of the form.
function showProblem() {
  form.clearError();
  const foot = $('error'),
    under = problem?.field ? form.showError(problem.field, problem.text, problem.fix) : null;
  foot.hidden = !problem || Boolean(under);
  foot.textContent = problem?.text ?? '';
  reason = problem && (under ?? foot);
  overModel();
}
// While that is out of sight (another tab, a closed section, scrolled away, a folded form) it also stands over the model,
// with a way to the field.
let overText = '';
function overModel() {
  const at = $('view-error'),
    away = Boolean(reason) && !inSight(reason),
    text = [away && problem.text, stage.glError].filter(Boolean).join(' ');
  if (text === overText) return;
  overText = text;
  at.hidden = !text;
  fill(
    at,
    text && el('p', {}, text),
    away &&
      reason !== $('error') &&
      el(
        'button',
        {
          type: 'button',
          onclick: () => {
            document.body.removeAttribute('data-folded');
            // the fields for the aim stand over the assembled view
            if (problem.field === 'elevation' || problem.field === 'azimuth') {
              form.show('mount');
              stage.view('assembled');
            }
            form.reveal(problem.field);
            overModel();
          },
        },
        'Show the setting',
      ),
  );
}
for (const type of ['toggle', 'scroll', 'resize']) addEventListener(type, overModel, true);

// ---- showing a design ----
function display(m) {
  const before = model;
  model = m;
  model.rf = m.feed?.rf ?? rfSummary(m.p);
  kept = Object.fromEntries(Object.keys(defaults).map((k) => [k, m.p[k]]));
  valid = !queued && !held;
  pendingRows = undefined;
  problem = null;
  $('error').hidden = true;
  showProblem();
  const dropped = joints.prune(valid);
  form.showPrints(new Set(m.parts.map((p) => p.kind)));
  $('elevation').min = $('elevation-range').min = m.mount?.elevationRange[0] ?? 0;
  $('elevation').max = $('elevation-range').max = m.mount?.elevationRange[1] ?? 90;
  // the slider could not go past its old ends
  if (Number.isFinite(form.value('elevation'))) $('elevation-range').value = form.value('elevation');
  tell(before);
  parts.update(m);
  stage.show(m);
  remember();
  if (valid) history.replace(snapshot());
  undoButtons();
  largest.forget();
  document.body.dataset.ready = 'true';
  $('first-load').hidden = true;
  working(false);
  if (!queued) state(held ? 'Waiting for a number' : '');
  buttons();
  if (m.arrangementLost) flash('The arrangement made by hand no longer fits, so the plates were packed again.');
  // choices for single joints this dish does not have are gone: build once more, so the code and the kit match the page
  if (dropped) {
    flash(
      `${plural(dropped, 'choice')} for single joints ${dropped === 1 ? 'was' : 'were'} dropped: this dish does not have ${dropped === 1 ? 'that joint' : 'those joints'}.`,
    );
    schedule();
  }
}
// Everything the page says about the design in words and pictures.
function tell(before = null) {
  const m = model,
    slot = form.slots,
    care = say.cautionsFor(m),
    was = (a, b) => (before && changedField && a !== b ? `was ${b}` : '');
  $('model-title').textContent = say.titleOf(m);
  const figures = (x) =>
    x && {
      plates: String(say.plateCount(x)),
      weight: say.weightText(x.estimate.grams),
      time: say.hoursText(x.estimate.hours),
    };
  const now = figures(m),
    old = figures(before);
  fill(
    $('readout'),
    [
      [m.p.packPlates ? 'Plates' : 'Prints', 'plates'],
      ['Filament', 'weight'],
      ['Print time', 'time'],
    ].map(([name, k]) =>
      el(
        'div',
        {},
        el('dt', {}, name),
        el('dd', { id: 'figure-' + k }, now[k], el('small', {}, was(now[k], old?.[k]))),
      ),
    ),
  );
  const drawing = (html) => {
    const box = el('div', { innerHTML: html });
    return html ? box.firstElementChild : null;
  };
  fill(slot['size-facts'], drawing(crossSection(m)), facts(say.sizeFacts(m)), cautions(care.dish));
  fill(slot['signal-facts'], drawing(gainChart(m)), facts(say.signalFacts(m)));
  fill(slot['seam-facts'], facts(say.seamFacts(m)));
  fill(slot['feed-facts'], facts(say.feedFacts(m)), cautions(care.feed), notes(say.feedNotes(m)));
  fill(slot['polarization-facts'], dial(say.markOf(m)), facts(say.polarizationFacts(m)));
  fill(slot['stand-facts'], facts(m.mount ? say.standFacts(m) : say.mountPattern(m.p)), cautions(care.stand));
  fill(slot['elevation-facts'], facts(say.elevationFacts(m)), loadChart(say.loadBars(m)));
  fill(slot['print-facts'], facts(say.printFacts(m)));
  $('knob-turns').textContent = m.mount?.drive ? `${+m.mount.drive.turns.toFixed(1)} turns` : '';
  plates.update(m);
}
const notes = (texts) =>
  texts.length
    ? el(
        'details',
        { class: 'inner' },
        el('summary', {}, 'Notes on this feed'),
        texts.map((t) => el('p', {}, t)),
      )
    : null;
// The ID and the address follow the design.
function remember() {
  const cfg = modelConfig(model),
    code = encodeConfig(cfg);
  shown = { cfg, id: configId(cfg), code };
  $('design-id').textContent = shown.id;
  $('share-open').setAttribute('aria-label', 'Share, save or load design ' + shown.id);
  share.redraw();
  start.draw(shown, model.p);
  keepAddress();
}
// The address always holds the code of the design on screen (nothing for the defaults), so a reload or a copied address
// keeps it.
function keepAddress() {
  if (!shown) return;
  const want = isBaseline(shown.cfg) ? '' : '#' + shown.code;
  if (location.hash === want) return;
  try {
    globalThis.history.replaceState(globalThis.history.state, '', want || location.pathname + location.search);
  } catch {
    // some browsers refuse that for a page opened from a file
    try {
      location.replace(want || '#');
    } catch {}
  }
}
// A new arrangement of the plates, by hand or from the packer. It is part of the design, so the ID and the code follow.
function arrange(rows, byHand, trusted) {
  try {
    model.plates = manualPlates(say.printed(model), model.p, rows, trusted);
  } catch (e) {
    return readable(e.message);
  }
  model.manualPacking = byHand;
  model.estimate = estimateModel(model);
  edited(null);
  tell(null);
  stage.show(model);
  remember();
  buttons();
  return '';
}
// Runs one engine request with the page locked against others; resolves to its result, or to the error. When the design
// changed meanwhile the answer is about another one.
async function during(request) {
  const key = model.key;
  busy = true;
  buttons();
  try {
    const result = await request();
    return model.key === key && !building && !queued ? result : Error('The design changed. Try again.');
  } catch (e) {
    return e;
  } finally {
    busy = false;
    buttons();
  }
}

// ---- loading ----
// Read and check a design without touching the form, so a bad code leaves everything as it was.
function prepare(text) {
  const cfg = readConfig(text);
  return { cfg, ...resolveConfig(cfg) };
}
async function load({ cfg, params, rows, unknown, replaced }) {
  const put = (design, joins = false) => {
    fillForm(design);
    edited(null, joins);
    return generate();
  };
  const seams = replaced.filter((x) => x !== OLD_RIM),
    rim = replaced.includes(OLD_RIM);
  let m = await put({ params, rows }),
    bolted = false;
  // The printed screws that took the place of an old joint may not fit petals that narrow or that short. Then bolts work.
  if (!m && seams.length) {
    m = await put(resolveConfig(cfg, BOLTED), true);
    bolted = Boolean(m);
    if (!m) await put({ params, rows }, true);
  }
  const old = [];
  if (seams.length)
    old.push(
      `Its ${seams.join(' and ')} became ${bolted ? 'bolts: printed screws do not fit its petals' : 'printed screws: this version no longer has them'}.`,
    );
  if (rim || hadRods(cfg))
    old.push(
      `Its feed now has printed legs${params.feedMode > 2 ? ' and a printed mast' : ''} instead of metal ones${rim ? ', and its rim got a frame band and a front lip for the legs' : ''}.`,
    );
  if (!m) throw Error([problem?.text || 'This design does not build.', ...old].join(' '));
  const text = [`Loaded ${shown.id}.`];
  if (unknown.length) text.push(`Left out ${unknown.join(', ')}, which this version does not have.`);
  text.push(...old);
  if (cfg.noArrangement || (rows && !m.manualPacking)) text.push('The plates were packed again.');
  if (configId(cfg) !== shown.id) text.push(`Its ID was ${configId(cfg)} where the code was made.`);
  text.push(start.printerDifference(params));
  if (cfg.app && (cfg.app !== VERSION || cfg.revision !== INTERFACE_REVISION))
    text.push(
      `Made with ${cfg.app === VERSION ? 'an earlier build of ' : ''}version ${cfg.app}, whose parts may differ.`,
    );
  return text.filter(Boolean).join(' ');
}
async function open(text) {
  const ready = prepare(text);
  if (busy) throw Error('Wait for the update to finish.');
  flash(await load(ready), 6000);
}
function step(state) {
  if (!state) return;
  const to = JSON.parse(state);
  fillForm(to);
  start.undone(to.printer);
  changedField = null;
  const at = document.activeElement?.id;
  undoButtons();
  // a button that is off gives up the focus
  if ((at === 'undo' || at === 'redo') && $(at).disabled) $(at === 'undo' ? 'redo' : 'undo').focus();
  generate();
}
$('undo').onclick = () => step(history.undo());
$('redo').onclick = () => step(history.redo());
addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || document.querySelector('dialog[open]')) return;
  const key = e.key.toLowerCase();
  if (key !== 'z' && key !== 'y') return;
  if (/^(textarea|text)$/.test(document.activeElement?.type)) return;
  e.preventDefault();
  $(key === 'y' || e.shiftKey ? 'redo' : 'undo').click();
});
// Another code pasted into this tab's address loads without a reload.
addEventListener('hashchange', () => {
  const code = codeInAddress(location.hash);
  if (code && code !== shown?.code)
    open(code).catch((e) => {
      flash(e.message, 12000);
      keepAddress();
    });
});

// ---- downloads ----
function buttons() {
  const ready = valid && !busy;
  for (const id of ['export-all', 'export-scad', 'export-pdf', 'help-pdf']) $(id).disabled = !ready;
  form.slots['next-printing'].disabled = !ready;
  $('share-open').disabled = !shown;
  parts.enable(ready);
  stage.enable(ready);
}
const fileTag = () => `PETAL-${model.p.diameter}mm-${shown.id}`;
// make() returns the file's name, and a note if there is one; the line under the buttons says how it went.
async function exporting(make) {
  if (!valid || busy) return;
  busy = true;
  buttons();
  const status = $('export-status');
  status.textContent = 'Preparing the files.';
  try {
    await new Promise((r) => setTimeout(r, 30));
    const [name, note = ''] = [].concat(await make((text) => (status.textContent = text)));
    status.textContent = `${name} is in your downloads. ${note}`.trim();
  } catch (e) {
    status.textContent = readable(e.message);
  } finally {
    busy = false;
    buttons();
  }
}
const fromEngine = (op, progress) => engine.call(op, { key: model.key, plates: arrangement() }, progress);
const file = (op, suffix, type, note) => () =>
  exporting(async (progress) => {
    const name = `${fileTag()}-${suffix}`,
      data = await fromEngine(op, progress);
    download(data instanceof Blob ? data : new Blob([data], { type }), name);
    return [name, note];
  });
$('export-all').onclick = file('kit', 'print-kit.zip', 'application/zip', 'Print the fit pieces first.');
$('export-scad').onclick = file('scad', 'snapshot.scad', 'text/plain');
$('export-pdf').onclick = file('pdf', 'assembly.pdf', 'application/pdf');
form.slots['next-printing'].onclick = () => {
  if (drawer.matches) parts.open();
  $('export-all').click();
};
$('help-pdf').onclick = () => {
  $('help').close();
  if (drawer.matches) parts.open();
  $('export-pdf').click();
};
$('help-open').onclick = () => $('help').showModal();
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => b.closest('dialog').close();

// ---- start ----
{
  let code = '',
    ready = null;
  try {
    code = codeInAddress(location.hash);
    ready = code ? prepare(code) : null;
  } catch (e) {
    flash(e.message, 12000);
  }
  if (ready)
    load(ready).then(
      (text) => flash(text, 6000),
      (e) => flash(e.message, 12000),
    );
  else {
    fillForm({ params: { ...defaults, ...start.printer() } });
    edited(null);
    generate();
  }
}

// Optional interface for a browser agent. It goes through the visible form, like a person.
if (document.modelContext?.registerTool) {
  const abort = new AbortController();
  addEventListener('pagehide', () => abort.abort(), { once: true });
  const register = (tool) => {
    try {
      Promise.resolve(document.modelContext.registerTool(tool, { signal: abort.signal })).catch(() => {});
    } catch {}
  };
  register({
    name: 'inspect_dish_geometry',
    description: 'Read the dimensions, print parts and quantities of the dish on screen. Downloads nothing.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, untrustedContentHint: false },
    execute: async () => (valid ? fromEngine('manifest') : { error: 'The form has invalid settings.' }),
  });
  register({
    name: 'configure_dish_geometry',
    description: 'Change settings in the visible form and rebuild the dish. Downloads nothing.',
    inputSchema: {
      type: 'object',
      properties: Object.fromEntries(
        Object.entries(limits).map(([k, [minimum, maximum]]) => [
          k,
          { type: 'number', minimum, maximum, description: PARAMS[k].label },
        ]),
      ),
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, untrustedContentHint: false },
    async execute(input) {
      if (!input || typeof input !== 'object' || Array.isArray(input)) throw Error('Expected an object.');
      for (const k in input) if (!(k in defaults)) throw Error(`Unknown setting: ${k}`);
      form.set(validate({ ...read(), ...input }));
      edited(null);
      if (building) await building;
      const m = await generate();
      if (!m) throw Error(problem?.text || 'The dish could not be built.');
      return { diameter: m.p.diameter, petals: m.layout.n, rings: m.layout.rows, unique_parts: m.parts.length };
    },
  });
}
