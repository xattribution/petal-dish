import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { Viewer } from '../src/app/viewer.js';
const dom = new JSDOM('<canvas tabindex="0"></canvas>', { pretendToBeVisual: true }),
  { window } = dom,
  canvas = window.document.querySelector('canvas'),
  uniforms = {};
globalThis.window = window;
globalThis.ResizeObserver = class {
  observe() {}
};
const gl = new Proxy(
  {
    getShaderParameter: () => true,
    getProgramParameter: () => true,
    getUniformLocation: (_, name) => name,
    getAttribLocation: () => 0,
    uniform1f: (name, value) => (uniforms[name] = value),
    uniform2fv: (name, value) => (uniforms[name] = [...value]),
  },
  { get: (obj, key) => obj[key] ?? (() => ({})) },
);
canvas.getContext = () => gl;
canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600 });
canvas.setPointerCapture = () => {};
const viewer = new Viewer(canvas);
viewer.model = {};
viewer.extent = 400;
viewer.center = [0, 0, 0];
viewer.draw();
const pointer = (type, id, x, y, extra = {}) => {
  const e = new window.Event(type);
  Object.assign(e, { pointerId: id, clientX: x, clientY: y, button: 0, ...extra });
  canvas.dispatchEvent(e);
};
pointer('pointerdown', 1, 100, 100, { button: 1 });
pointer('pointermove', 1, 180, 150);
pointer('pointerup', 1, 180, 150);
assert(viewer.pan[0] > 0 && viewer.pan[1] < 0);
assert.equal(viewer.yaw, -0.35);
const old = [...viewer.pan];
canvas.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowUp', shiftKey: true }));
assert(viewer.pan[1] > old[1]);
viewer.reset();
pointer('pointerdown', 1, 100, 100);
pointer('pointermove', 1, 150, 100);
pointer('pointerup', 1, 150, 100);
assert(viewer.yaw > -0.35);
assert.deepEqual(viewer.pan, [0, 0]);
const depth = uniforms.depthRange;
canvas.dispatchEvent(new window.WheelEvent('wheel', { deltaY: -3000, clientX: 400, clientY: 300, cancelable: true }));
assert(viewer.zoom > 3);
assert.equal(uniforms.depthRange, depth);
assert.deepEqual(viewer.pan, [0, 0]);
viewer.reset();
pointer('pointerdown', 1, 100, 100);
pointer('pointerdown', 2, 200, 100);
pointer('pointermove', 2, 300, 140);
assert(viewer.zoom > 1);
assert.notEqual(viewer.pan[0], 0);
pointer('pointercancel', 1, 100, 100);
pointer('pointerup', 2, 300, 140);
viewer.reset();
assert.equal(viewer.zoom, 1);
assert.deepEqual(viewer.pan, [0, 0]);
// fit() refits without turning the view.
viewer.yaw = 0.5;
viewer.zoom = 3;
viewer.pan = [5, 5];
viewer.fit();
assert.equal(viewer.zoom, 1);
assert.deepEqual(viewer.pan, [0, 0]);
assert.equal(viewer.yaw, 0.5);
// Plate labels: one per bed slot, under each bed's nearest corner, in grid order; none outside the layout view.
{
  const layer = window.document.createElement('div');
  viewer.labelLayer = layer;
  viewer.mode = 'layout';
  viewer.model = { p: { bedX: 220, bedY: 220, bedZ: 250 } };
  viewer.layoutGrid = { cols: 2, rows: 1, cell: 244 };
  viewer.grid = { cols: 2, rows: 1, cell: 244, count: 1 };
  viewer.slots = [
    { center: [-122, 0, 0], text: 'Plate 1', note: '2 parts' },
    { center: [122, 0, 0], text: '+ new plate', empty: true },
  ];
  viewer.reset();
  viewer.draw();
  const [a, b] = layer.children;
  assert.equal(layer.children.length, 2);
  assert.equal(a.children[0].textContent, 'Plate 1');
  assert.equal(a.children[1].textContent, '2 parts');
  assert(!a.children[1].hidden);
  assert(b.classList.contains('new') && !a.classList.contains('new'));
  assert(parseFloat(a.style.left) < parseFloat(b.style.left));
  assert(parseFloat(a.style.top) > 300 && parseFloat(a.style.top) < 600, a.style.top);
  assert.equal(a.style.top, b.style.top);
  viewer.dropPlate = 1;
  viewer.draw();
  assert(b.classList.contains('target'));
  viewer.dropPlate = -1;
  viewer.mode = 'assembled';
  viewer.draw();
  assert.equal(layer.children.length, 0);
  viewer.labelLayer = null;
  viewer.model = {};
}
// The scale of the floor stands in the corner below, wherever the dish and the floor are, and not when seen from below.
{
  const layer = window.document.createElement('div');
  viewer.noteLayer = layer;
  viewer.model = {};
  viewer.notes = [
    { at: [0, 0, 0], text: 'Focus' },
    { floor: true, text: '100 mm squares' },
  ];
  for (const [yaw, zoom] of [
    [0, 1],
    [2.5, 1],
    [2.5, 30],
  ]) {
    Object.assign(viewer, { yaw, zoom, pitch: 0.9, pan: [0, 0] });
    viewer.captions();
    const [focus, floor] = layer.children;
    assert.deepEqual([focus.style.left, focus.style.top], ['400px', '300px']);
    assert.deepEqual([floor.hidden, floor.style.left, floor.style.top], [false, '4px', '588px']);
  }
  viewer.pitch = 2;
  viewer.captions();
  assert(layer.children[1].hidden && !layer.children[0].hidden);
  viewer.noteLayer = null;
}
console.log(
  'PASS viewport orbit, middle/keyboard pan, pinch, expanded zoom, independent depth range, reset, refit and plate labels. WebGL calls mocked.',
);
dom.window.close();
