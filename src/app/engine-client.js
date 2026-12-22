// Page side of the geometry engine (engine.js). The bundled engine source arrives as a string
// (globalThis.PETAL_ENGINE_SOURCE) and runs in a Web Worker from a Blob URL, which also works from file:// for the
// offline app. Without workers (or if no worker can start) the same source runs on the page instead.
//   call(op, payload, onProgress)   one request; rejects with a SettingError when a setting is to blame
//   restart(message)                stop whatever runs and start a new worker: the way to cancel. Pending calls reject
//                                   with an error whose `canceled` is true. On the page itself a running request cannot
//                                   be interrupted; its result is dropped.
//   dead                            the engine failed for good: every call rejects until restart()
// When a worker stops by itself a new one starts and its requests are sent once more. A second stop before anything was
// built is final, and onFatal is told.
// A new worker holds no model. A request about the last built design (exports, plates) builds it again first.
import { errorFromData } from '../core/setting-error.js';
export function startEngine(source, onFatal) {
  const pending = new Map();
  let seq = 0,
    inPage = false,
    worker = null,
    workersRun = false, // a worker has reported ready, so a later failure is a crash, not a browser without workers
    url = null,
    ready = null, // promise of the present engine's 'ready'
    settle = null, // its {resolve, reject}; null once settled
    dead = null,
    crashes = 0, // workers lost since the last finished build
    holds, // key of the design the present engine holds
    lastBuild = null, // {key, params, plates} of the last design the page built
    send;
  const takeAll = () => {
    const calls = [...pending.values()];
    pending.clear();
    return calls;
  };
  const rejectAll = (error) => {
    for (const c of takeAll()) c.reject(error);
  };
  const discard = () => {
    const old = worker;
    worker = null;
    old?.terminate();
  };
  // After a fatal error every later call rejects at once instead of waiting on a dead worker (the page would stay on
  // "Updating…" forever).
  const fail = (message) => {
    dead = Error(message);
    discard();
    settle?.reject(dead);
    settle = null;
    rejectAll(dead);
    onFatal?.(dead);
  };
  const crashed = (message) => {
    if (++crashes > 1) {
      fail(`The geometry engine stopped: ${message}. Change a setting to try again.`);
      return;
    }
    const waiting = settle,
      calls = takeAll();
    start();
    if (dead) {
      waiting?.reject(dead);
      for (const c of calls) c.reject(dead);
      return;
    }
    // calls still waiting for the lost worker's 'ready' wait for the new one
    if (waiting) ready.then(waiting.resolve, waiting.reject);
    for (const c of calls)
      if (c.again) c.reject(Error(`The geometry engine stopped: ${message}. Change a setting or try again.`));
      else call(c.op, c.payload, c.onProgress, true).then(c.resolve, c.reject);
  };
  const receive = (msg) => {
    if (msg?.op === 'ready') {
      workersRun ||= !inPage;
      settle?.resolve();
      settle = null;
      return;
    }
    if (msg?.op === 'fatal') {
      fail('Could not initialize geometry: ' + msg.error);
      return;
    }
    const c = pending.get(msg?.id);
    if (!c) return;
    // a long request reporting a step; the reply follows
    if (msg.progress !== undefined) {
      c.onProgress?.(msg.progress);
      return;
    }
    pending.delete(msg.id);
    if (!msg.ok) {
      c.reject(errorFromData(msg));
      // A kernel in an unknown state is replaced; what else was waiting for it is sent to the new one.
      if (msg.broken && !inPage) {
        const calls = takeAll();
        start();
        for (const x of calls) call(x.op, x.payload, x.onProgress, true).then(x.resolve, x.reject);
      }
      return;
    }
    if (c.op === 'build') {
      crashes = 0;
      const { key, params, plates, quiet } = c.payload;
      holds = key;
      if (!quiet) lastBuild = { key, params, plates };
    }
    try {
      // On the page, give the caller its own copy so page-side edits never reach the engine's cached model.
      c.resolve(inPage && c.op === 'build' ? structuredClone(msg.result) : msg.result);
    } catch (e) {
      c.reject(e);
    }
  };
  const runInPage = () => {
    inPage = true;
    const port = { onmessage: null, postMessage: (msg) => receive(msg) };
    globalThis.__PETAL_ENGINE_PORT__ = port;
    // Requests are handled on a later task, like a worker; replies are delivered immediately. A request canceled before
    // its turn is not run.
    send = (msg) => setTimeout(() => pending.has(msg.id) && port.onmessage?.({ data: msg }), 0);
    try {
      (0, eval)(source);
    } catch (e) {
      fail('Could not initialize geometry: ' + e.message);
    }
  };
  function start() {
    discard();
    dead = null;
    inPage = false;
    holds = undefined;
    ready = new Promise((resolve, reject) => (settle = { resolve, reject }));
    ready.catch(() => {}); // reported through the calls and onFatal
    try {
      if (typeof Worker !== 'function' || typeof Blob !== 'function') throw Error('no workers');
      url ??= URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
      const w = new Worker(url);
      worker = w;
      send = (msg) => w.postMessage(msg);
      w.onmessage = (e) => {
        if (w === worker) receive(e.data);
      };
      w.onerror = (e) => {
        e.preventDefault?.();
        if (w !== worker) return;
        if (workersRun) crashed(e.message || 'unknown error');
        else {
          discard();
          runInPage();
        }
      };
    } catch {
      runInPage();
    }
  }
  const request = (op, payload, onProgress, again) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject, op, payload, onProgress, again });
      if (op === 'build') holds = undefined;
      send({ id, op, ...payload });
    });
  async function call(op, payload = {}, onProgress, again = false) {
    if (dead) throw dead;
    await ready;
    if (dead) throw dead;
    if (op !== 'build' && payload.key !== undefined && payload.key !== holds && payload.key === lastBuild?.key)
      await request('build', { ...lastBuild, quiet: true });
    return request(op, payload, onProgress, again);
  }
  start();
  return {
    get inPage() {
      return inPage;
    },
    get dead() {
      return Boolean(dead);
    },
    call: (op, payload, onProgress) => call(op, payload, onProgress),
    restart(message = 'Stopped.') {
      const error = Object.assign(Error(message), { canceled: true });
      if (inPage && !dead) {
        rejectAll(error);
        return;
      }
      crashes = 0;
      const waiting = settle;
      settle = null;
      const calls = takeAll();
      start();
      waiting?.reject(error);
      for (const c of calls) c.reject(error);
    },
  };
}
