// The page's side of the engine (engine-client.js) against a scripted worker: cancel, restart after a crash, building
// again what a new worker does not hold, errors that name their setting. Then the engine itself (engine.js), on its port.
import assert from 'node:assert/strict';
import { startEngine } from '../src/app/engine-client.js';
import { SettingError } from '../src/core/setting-error.js';

const later = () => new Promise((r) => setTimeout(r, 0));
const failure = (promise) =>
  promise.then(
    () => assert.fail('expected a rejection'),
    (e) => e,
  );
const workers = [];
class FakeWorker {
  constructor() {
    this.got = [];
    this.alive = true;
    workers.push(this);
  }
  postMessage(msg) {
    this.got.push(msg);
  }
  terminate() {
    this.alive = false;
  }
  say(data) {
    this.onmessage({ data });
  }
  ready() {
    this.say({ op: 'ready' });
  }
  // answers the oldest request that has no answer yet
  answer(reply = {}) {
    const msg = this.got.find((m) => !m.answered);
    msg.answered = true;
    this.say({ id: msg.id, ok: true, result: msg.op, ...reply });
    return msg;
  }
  crash() {
    this.onerror({ message: 'out of memory' });
  }
}
globalThis.Worker = FakeWorker;
const start = () => {
  const fatal = [],
    engine = startEngine('', (e) => fatal.push(e.message)),
    worker = () => workers.at(-1);
  return { engine, worker, fatal };
};
const build = (key) => ({ key, params: { diameter: key }, plates: null });

// Requests wait for the kernel; progress reaches the caller; an error keeps its setting and suggestion.
{
  const { engine, worker } = start(),
    steps = [],
    kit = engine.call('kit', { key: 1 }, (text) => steps.push(text));
  await later();
  assert.equal(worker().got.length, 0);
  worker().ready();
  await later();
  worker().say({ id: worker().got[0].id, progress: 'Writing plate 1' });
  worker().answer();
  assert.equal(await kit, 'kit');
  assert.deepEqual(steps, ['Writing plate 1']);
  const bad = failure(engine.call('build', build(1)));
  await later();
  worker().answer({ ok: false, error: 'Too wide.', field: 'diameter', suggestion: { diameter: 400 } });
  const e = await bad;
  assert(e instanceof SettingError);
  assert.deepEqual([e.message, e.field, e.suggestion], ['Too wide.', 'diameter', { diameter: 400 }]);
}
// restart() cancels: the running call rejects as cancelled, the old worker is gone and cannot answer any more. The next
// request about the design on screen builds it again first, without sending the model back.
{
  const { engine, worker } = start();
  worker().ready();
  const first = engine.call('build', build(1));
  await later();
  worker().answer();
  await first;
  const old = worker(),
    fit = failure(engine.call('fit', { key: 1 }));
  await later();
  engine.restart();
  const e = await fit;
  assert.equal(e.cancelled, true);
  assert.equal(old.alive, false);
  assert.notEqual(worker(), old);
  old.answer(); // late reply: no effect
  const kit = engine.call('kit', { key: 1 });
  worker().ready();
  await later();
  assert.deepEqual(
    worker().got.map((m) => [m.op, m.key, m.quiet]),
    [['build', 1, true]],
  );
  worker().answer();
  await later();
  assert.equal(worker().got.at(-1).op, 'kit');
  worker().answer();
  assert.equal(await kit, 'kit');
  // cancelled while the kernel still loads
  engine.restart();
  const early = failure(engine.call('build', build(2)));
  engine.restart();
  assert.equal((await early).cancelled, true);
}
// A crash: one new worker takes the same request again, unseen by the caller. A second crash is final and is reported;
// restart() makes the engine usable again.
{
  const { engine, worker, fatal } = start();
  worker().ready();
  const first = engine.call('build', build(1)),
    old = worker();
  await later();
  old.crash();
  assert.notEqual(worker(), old);
  assert.deepEqual(fatal, []);
  worker().ready();
  await later();
  worker().answer();
  assert.equal(await first, 'build');
  const second = failure(engine.call('build', build(2)));
  await later();
  worker().crash();
  worker().ready();
  await later();
  worker().crash();
  assert.match((await second).message, /engine stopped: out of memory/);
  assert.equal(fatal.length, 1);
  assert.equal(engine.dead, true);
  await failure(engine.call('build', build(3)));
  engine.restart();
  assert.equal(engine.dead, false);
  const third = engine.call('build', build(3));
  worker().ready();
  await later();
  worker().answer();
  assert.equal(await third, 'build');
}
// A reply that says the kernel is broken: that request fails with its message, and a new worker takes over.
{
  const { engine, worker } = start();
  worker().ready();
  const bad = failure(engine.call('build', build(1))),
    old = worker();
  await later();
  old.answer({ ok: false, error: 'No memory.', field: 'resolution', broken: true });
  assert.equal((await bad).field, 'resolution');
  assert.notEqual(worker(), old);
  assert.equal(engine.dead, false);
}
// No worker can start: the same source runs on the page.
{
  const { engine, worker } = start();
  worker().crash();
  assert.equal(engine.inPage, true);
}
delete globalThis.Worker;
console.log('PASS engine client');

// The engine on a port of the test's own.
const replies = new Map(),
  progress = [],
  port = {
    postMessage(msg) {
      if (msg.progress !== undefined) progress.push(msg.progress);
      else if (msg.id !== undefined) replies.get(msg.id)(msg);
    },
  };
globalThis.__PETAL_ENGINE_PORT__ = port;
await import('../src/app/engine.js');
const { defaults } = await import('../src/core/params.js'),
  { plateRows } = await import('../src/core/mesh.js');
let id = 0;
const ask = (op, payload) =>
  new Promise((resolve) => {
    replies.set(++id, resolve);
    port.onmessage({ data: { id, op, ...payload } });
  });
const small = { ...defaults, diameter: 260, resolution: 10, rimSupport: 0 };
{
  const r = await ask('build', { key: 1, params: { ...small, diameter: 5000 } });
  assert.deepEqual(
    [r.ok, r.error, r.field, r.suggestion],
    [false, 'Dish diameter must be 260 to 1200 mm.', 'diameter', { diameter: 1200 }],
  );
}
{
  const { ok, error, result: m } = await ask('build', { key: 2, params: small });
  assert(ok, error);
  assert(m.estimate.grams > 0 && m.estimate.hours > 0, 'the page gets the estimate with the model');
  assert(m.hardware.length > 0, 'and the hardware rows');
  structuredClone(m); // it can cross to the page
  assert.equal((await ask('build', { key: 3, params: small, quiet: true })).result, null);
  // A build that kept a hand arrangement, and then "pack automatically": exports follow the packer again.
  const own = plateRows(m.plates),
    apart = own.map((r, i) => ({ ...r, plate: i + 1 }));
  const kept = await ask('build', { key: 4, params: small, plates: apart });
  assert.equal(kept.result.manualPacking, true);
  assert.equal(kept.result.plates.length, apart.length);
  assert.deepEqual((await ask('pack', { key: 4 })).result, own);
  const plain = (await ask('manifest', { key: 4, plates: null })).result,
    hand = (await ask('manifest', { key: 4, plates: apart })).result;
  assert.equal(plain.packed_plates.length, m.plates.length);
  assert.equal(hand.packed_plates.length, apart.length);
  assert.notEqual(plain.configuration.id, hand.configuration.id);
  assert((await ask('kit', { key: 4, plates: null })).ok);
  assert(progress.length > 0, 'the kit reports its steps');
  assert.match((await ask('kit', { key: 9 })).error, /design changed/);
  assert.match((await ask('toString', {})).error, /Unknown engine request/);
}
console.log('PASS engine');
