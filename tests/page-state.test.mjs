// The parts of the page that need no page: which form values count, the remembered printer, the code in the address, and
// undo.
import assert from 'node:assert/strict';
import { defaults } from '../src/core/params.js';
import { settingsFrom } from '../src/app/form-values.js';
import { printerMemory } from '../src/app/printer.js';
import { codeInAddress } from '../src/app/address.js';
import { createHistory } from '../src/app/history.js';
import { configOf, encodeConfig, readConfig } from '../src/core/config.js';

// --- form values
{
  const { filament, ...form } = defaults; // a page without a control for the filament
  const kept = { ...defaults, diameter: 500, filament: 2, ribHeight: 4 };
  assert.equal(settingsFrom(form, kept).p.filament, 2, 'a setting without a control stays as loaded');
  assert.equal(settingsFrom(form, kept).p.diameter, defaults.diameter, 'the form counts, not the last design');
  // a value that is not accepted stays, so that validate() refuses it, unless the setting does not apply
  assert(Number.isNaN(settingsFrom({ ...form, diameter: NaN }, kept).p.diameter));
  assert.deepEqual(settingsFrom({ ...form, ribs: 0, ribHeight: 99 }, kept), {
    p: { ...form, filament: 2, ribs: 0, ribHeight: 4 },
    restored: ['ribHeight'],
  });
  assert.equal(settingsFrom({ ...form, ribs: 1, ribHeight: 99 }, kept).p.ribHeight, 99);
  // or the page does not offer it
  assert.equal(settingsFrom({ ...form, gap: 9 }, kept, {}, (k) => k !== 'gap').p.gap, kept.gap);
  // an accepted value counts even where the setting does not apply
  assert.equal(settingsFrom({ ...form, ribs: 0, ribHeight: 5 }, kept).p.ribHeight, 5);
  assert.deepEqual(settingsFrom(form, kept, { printSelection: { feed: false } }).p.printSelection, { feed: false });
}
// --- printer
{
  const store = new Map(),
    storage = () => ({ getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) });
  const a = printerMemory(storage);
  assert.equal(a.get(), null);
  assert.equal(a.difference({ bedX: 300, bedY: 300, bedZ: 330 }), '');
  a.set({ bedX: 256, bedY: 256, bedZ: 256, diameter: 900 });
  a.set({ bedX: NaN, bedY: 256, bedZ: 256 });
  a.set({ bedX: 25, bedY: 256, bedZ: 256 });
  assert.deepEqual(
    printerMemory(storage).get(),
    { bedX: 256, bedY: 256, bedZ: 256 },
    'read again, and bad ones ignored',
  );
  assert.equal(store.get('petal.printer'), '[256,256,256]', 'the format earlier versions wrote');
  assert.equal(a.difference({ bedX: 256, bedY: 256, bedZ: 256 }), '');
  assert.equal(
    a.difference({ bedX: 300, bedY: 300, bedZ: 330 }),
    'This design is set for a 300 × 300 × 330 mm printer; yours is 256 × 256 × 256 mm.',
  );
  store.set('petal.printer', '{oops');
  assert.equal(printerMemory(storage).get(), null);
  const blocked = printerMemory(() => {
    throw Error('storage is off');
  });
  blocked.set({ bedX: 256, bedY: 256, bedZ: 256 });
  assert.equal(blocked.get().bedX, 256, 'kept for the page where storage is off');
}
// --- address
{
  const code = encodeConfig(configOf({ ...defaults, diameter: 500 }));
  assert.equal(codeInAddress('#' + code), code);
  assert.equal(codeInAddress('#' + encodeURIComponent(code)), code);
  for (const none of ['', '#', '#about', '#top1.', undefined]) assert.equal(codeInAddress(none), '', String(none));
  for (const broken of ['#P1.', '#P1', '#P1.%E0%A4%A', '#P1.AAAA', '#' + code.slice(0, -4), '#p1.abc%'])
    assert.throws(() => readConfig(codeInAddress(broken)), /incomplete or damaged/, broken);
  assert.throws(() => readConfig(codeInAddress('#P2.abcdefghijkl')), /newer version/);
}
// --- history
{
  let t = 0;
  const h = createHistory({ limit: 5, now: () => t });
  assert(!h.canUndo && !h.canRedo && h.undo() === null && h.redo() === null && h.current === null);
  h.push('a');
  assert(!h.canUndo);
  // typing 4, 45, 450 in one field is one step; the same field later is another; another field is another
  for (const code of ['b', 'c', 'd']) {
    t += 300;
    h.push(code, 'diameter');
  }
  assert.equal(h.undo(), 'a');
  assert.equal(h.redo(), 'd');
  t += 1500;
  h.push('e', 'diameter');
  t += 100;
  h.push('f', 'fd');
  assert.equal(h.undo(), 'e');
  assert.equal(h.undo(), 'd');
  // the build after an undo pushes the code it was given: nothing changes, and redo stays
  h.push('d');
  assert(h.canRedo);
  assert.equal(h.redo(), 'e');
  // a new change after an undo drops what was undone, and does not join the step before it
  h.undo();
  h.push('g', 'diameter');
  assert(!h.canRedo);
  assert.equal(h.undo(), 'd');
  h.redo();
  // changes without a field never join, and only the last `limit` designs are kept
  for (const code of ['h', 'i', 'j', 'k', 'l']) h.push(code);
  let n = 0;
  while (h.undo()) n++;
  assert.equal(n, 4);
  assert.equal(h.current, 'h');
  // typed and typed back within the second: no step is left
  h.clear();
  h.push('a');
  h.push('b', 'fd');
  h.push('a', 'fd');
  assert(!h.canUndo && h.current === 'a');
}
console.log('PASS page state');
