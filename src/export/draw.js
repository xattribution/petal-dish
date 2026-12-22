// Shaded vector views for the manual, drawn from the exported triangles. No WebGL, screenshots or network.
import { affine, dishPoint, scenePoint } from '../core/scene.js';
import { simplified, solid, solidScope } from '../core/solid.js';

const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const RAD = Math.PI / 180;
export const colors = {
  panel: [105, 147, 174],
  hub: [194, 143, 67],
  feed: [74, 144, 119],
  mount: [85, 115, 150],
  clip: [219, 142, 65],
  lever: [196, 86, 72],
  wedge: [214, 158, 46],
};
const SAMPLES = 2; // depth samples per point of page size
const COARSE = 0.25; // how far a drawn surface may lie from the exported one, points

// A mesh as flat arrays, no finer than the page can show: most of a petal's triangles are smaller than a printed dot.
const drawn = new WeakMap();
function forPage(mesh, tolerance) {
  const step = tolerance > 0.015 ? 4 ** Math.floor(Math.log2(tolerance) / 2) : 0, // few steps, so views share a mesh
    known = drawn.get(mesh) ?? new Map();
  drawn.set(mesh, known);
  if (!known.has(step)) {
    const m = step ? solidScope(() => simplified(solid(mesh), step).rawMesh()) : mesh;
    known.set(step, { v: Float64Array.from(m.v.flat()), f: Uint32Array.from(m.f.flat()) });
  }
  return known.get(step);
}
const moved = ([a, b, c], x, y, z) => [
  a[0] * x + a[1] * y + a[2] * z + a[3],
  b[0] * x + b[1] * y + b[2] * z + b[3],
  c[0] * x + c[1] * y + c[2] * z + c[3],
];
// The azimuth, of four, that shows the most of a part: a petal standing on its flange is seen across its face, not edge on.
function bestAzimuth({ v, f }, el) {
  const eyes = [0, 1, 2, 3].map((k) => {
    const az = -Math.PI / 3 + (k * Math.PI) / 2;
    return { az, e: [Math.cos(az) * Math.cos(el), Math.sin(az) * Math.cos(el), Math.sin(el)], sum: 0 };
  });
  for (const [i, j, k] of f) {
    const a = v[i],
      b = v[j],
      c = v[k],
      ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      wx = c[0] - a[0],
      wy = c[1] - a[1],
      wz = c[2] - a[2],
      nx = uy * wz - uz * wy,
      ny = uz * wx - ux * wz,
      nz = ux * wy - uy * wx;
    for (const q of eyes) q.sum += Math.abs(q.e[0] * nx + q.e[1] * ny + q.e[2] * nz);
  }
  return eyes.reduce((a, q) => (q.sum > a.sum * 1.05 ? q : a)).az;
}

// x, y, w, h: the frame on the page. part: one part alone, as it prints. only: a test for the parts to draw of the
// assembly. view: {az, el} in degrees, where to look from. labels: numbered callouts by the part key.
export function drawModel(
  doc,
  m,
  { x, y, w, h, exploded = false, rear = false, part = null, labels = false, only = null, view = null },
) {
  const el = (view ? view.el : rear ? -38 : 30) * RAD,
    az = view ? view.az * RAD : part ? bestAzimuth(part.output, el) : -Math.PI / 3,
    eye = [Math.cos(az) * Math.cos(el), Math.sin(az) * Math.cos(el), Math.sin(el)],
    right = [-Math.sin(az), Math.cos(az), 0],
    up = [-Math.cos(az) * Math.sin(el), -Math.sin(az) * Math.sin(el), Math.cos(el)],
    project = (v) => [dot(v, right), -dot(v, up), dot(v, eye)],
    instances = (part ? [{ part }] : m.instances)
      .filter((i) => !only || only(i.part))
      .map((i) => ({
        part: i.part,
        mesh: part ? part.output : i.part.mesh,
        matrix: affine((v) => project(part ? v : scenePoint(m, i, v, exploded ? 1 : 0))),
      })),
    lo = [Infinity, Infinity],
    hi = [-Infinity, -Infinity],
    centers = new Map();
  if (!instances.length) return;
  for (const i of instances) {
    const { v } = i.mesh,
      sum = [0, 0, 0];
    for (const [px, py, pz] of v) {
      const q = moved(i.matrix, px, py, pz);
      for (let n = 0; n < 3; n++) sum[n] += q[n] / v.length;
      for (let n = 0; n < 2; n++) {
        if (q[n] < lo[n]) lo[n] = q[n];
        if (q[n] > hi[n]) hi[n] = q[n];
      }
    }
    if (!centers.has(i.part.id)) centers.set(i.part.id, sum);
  }
  const scale = Math.min(w / (hi[0] - lo[0]), h / (hi[1] - lo[1])) * 0.93,
    cx = x + w / 2 - ((lo[0] + hi[0]) / 2) * scale,
    cy = y + h / 2 - ((lo[1] + hi[1]) / 2) * scale,
    pt = (v) => [cx + v[0] * scale, cy + v[1] * scale];

  // Hidden-surface pass: every front-facing triangle goes into a depth buffer, and only those that are nearest at some
  // sample are written to the PDF, far to near. Hidden structure never reaches the file, which keeps large dishes small.
  const W = Math.ceil(w * SAMPLES),
    H = Math.ceil(h * SAMPLES),
    depth = new Float32Array(W * H).fill(-Infinity),
    owner = new Int32Array(W * H).fill(-1),
    triangles = []; // kept as [ax, ay, bx, by, cx, cy, depth, light, part kind]
  for (const i of instances) {
    const { v, f } = forPage(i.mesh, COARSE / scale),
      P = new Float64Array(v.length);
    for (let k = 0; k < v.length; k += 3) {
      const q = moved(i.matrix, v[k], v[k + 1], v[k + 2]);
      P[k] = cx + q[0] * scale;
      P[k + 1] = cy + q[1] * scale;
      P[k + 2] = q[2] * scale;
    }
    for (let n = 0; n < f.length; n += 3) {
      const a = 3 * f[n],
        b = 3 * f[n + 1],
        c = 3 * f[n + 2],
        ax = P[a],
        ay = P[a + 1],
        az = P[a + 2],
        ux = P[b] - ax,
        uy = P[b + 1] - ay,
        uz = P[b + 2] - az,
        wx = P[c] - ax,
        wy = P[c + 1] - ay,
        wz = P[c + 2] - az,
        nz = ux * wy - uy * wx;
      if (nz >= -1e-9) continue;
      const nx = uy * wz - uz * wy,
        ny = uz * wx - ux * wz,
        length = Math.sqrt(nx * nx + ny * ny + nz * nz),
        id = triangles.length,
        // in samples from the frame's corner
        sx = (ax - x) * SAMPLES,
        sy = (ay - y) * SAMPLES,
        sux = ux * SAMPLES,
        suy = uy * SAMPLES,
        swx = wx * SAMPLES,
        swy = wy * SAMPLES,
        area = sux * swy - suy * swx,
        x1 = Math.max(0, Math.floor(sx + Math.min(0, sux, swx))),
        x2 = Math.min(W - 1, Math.ceil(sx + Math.max(0, sux, swx))),
        y1 = Math.max(0, Math.floor(sy + Math.min(0, suy, swy))),
        y2 = Math.min(H - 1, Math.ceil(sy + Math.max(0, suy, swy)));
      let hit = false,
        nearest = false;
      const mark = (k, z) => {
        if (z < depth[k]) return;
        depth[k] = z;
        owner[k] = id;
        nearest = true;
      };
      for (let py = y1; py <= y2; py++)
        for (let px = x1; px <= x2; px++) {
          const X = px + 0.5 - sx,
            Y = py + 0.5 - sy,
            s = (X * swy - Y * swx) / area,
            t = (sux * Y - suy * X) / area;
          if (s < -1e-9 || t < -1e-9 || s + t > 1 + 1e-9) continue;
          hit = true;
          mark(py * W + px, az + s * uz + t * wz);
        }
      // a triangle smaller than one sample still marks the sample it sits on
      if (!hit)
        mark(
          Math.min(H - 1, Math.max(0, Math.floor(sy + (suy + swy) / 3))) * W +
            Math.min(W - 1, Math.max(0, Math.floor(sx + (sux + swx) / 3))),
          az + (uz + wz) / 3,
        );
      if (nearest)
        triangles.push([
          ax,
          ay,
          P[b],
          P[b + 1],
          P[c],
          P[c + 1],
          az + (uz + wz) / 3,
          0.62 + 0.38 * Math.abs((nx * 0.25 - ny * 0.4 - nz * 0.88) / length),
          i.part.kind,
        ]);
    }
  }
  const keep = new Uint8Array(triangles.length);
  for (const i of owner) if (i >= 0) keep[i] = 1;
  doc.setLineWidth(0.3);
  doc.setLineJoin('round'); // mitered corners stick out of thin triangles like hairs
  let last = '';
  for (const t of triangles.filter((_, i) => keep[i]).sort((a, b) => a[6] - b[6])) {
    const color = (colors[t[8]] || colors.panel).map((c) => Math.round(Math.min(255, c * t[7])));
    if (color.join() !== last) {
      doc.setFillColor(...color);
      doc.setDrawColor(...color);
      last = color.join();
    }
    doc.triangle(t[0], t[1], t[2], t[3], t[4], t[5], 'FD');
  }
  doc.setLineJoin('miter');
  if (!part && !exploded && !only && m.feed) {
    doc.setDrawColor(49, 85, 69);
    doc.setLineWidth(1.3);
    for (const l of [...m.feed.legs, ...(m.feed.mast?.tube ? [m.feed.mast] : [])])
      doc.line(...pt(project(dishPoint(m, l.lower))), ...pt(project(dishPoint(m, l.upper))));
  }
  if (labels) {
    const entries = [...centers.entries()].slice(0, labels === true ? 12 : labels);
    entries.forEach(([id, v], i) => {
      const target = pt(v),
        lx = x + w - 12,
        ly = y + 14 + i * Math.min(25, (h - 28) / Math.max(1, entries.length - 1));
      doc.setDrawColor(80, 91, 100);
      doc.setLineWidth(0.6);
      doc.line(target[0], target[1], lx - 10, ly);
      doc.setFillColor(30, 47, 61);
      doc.circle(lx, ly, 9, 'F');
      doc.setTextColor(255);
      doc.setFontSize(9);
      doc.text(String(m.parts.findIndex((p) => p.id === id) + 1), lx, ly + 3, { align: 'center' });
    });
  }
}
