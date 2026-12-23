// The pictures of the feed's legs in docs/: node scripts/render-feed.mjs
// Draws the exact meshes of a design with a small depth-buffer renderer, so it needs nothing but Node.
//   docs/feed-layouts.png   the four layouts        docs/feed-hook.png   a leg's foot on the rim, from outside and behind
//   docs/feed-crown.png     crown, cap and disc, together and taken apart
import fs from 'node:fs';
import zlib from 'node:zlib';
import { build } from '../src/build.js';
import { explodeOffset, localPoint } from '../src/core/scene.js';

const COLORS = [
  [/^feed-leg/, '#4d7ea8'],
  [/^feed-crown/, '#3f8f7f'],
  [/^feed-cap/, '#2f5d55'],
  [/^feed-mast/, '#7a6aa8'],
  [/^feed-(bowl|disc)|^secondary/, '#a86a6a'],
  [/^feed/, '#8a8fa0'],
  [/^petal/, '#c3ccd2'],
  [/./, '#8b959c'],
];
const sub = (a, b) => a.map((x, k) => x - b[k]),
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit = (a) => a.map((x) => x / (Math.hypot(...a) || 1));

// One view of a list of {v, f, color} into an RGB image of w × h, drawn at twice the size and averaged.
function view(items, { eye, at, fov = 34 }, w, h) {
  const S = 2,
    W = w * S,
    H = h * S,
    depth = new Float32Array(W * H).fill(1e9),
    owner = new Int16Array(W * H).fill(-1),
    color = new Float32Array(W * H * 3).fill(1),
    normal = new Float32Array(W * H * 3),
    F = unit(sub(at, eye)),
    R = unit(cross(F, [0, 0, 1])),
    U = cross(R, F),
    zoom = H / 2 / Math.tan((fov * Math.PI) / 360),
    sun = unit([0.35, -0.5, 0.9]);
  items.forEach((item, n) => {
    const base = [1, 3, 5].map((i) => parseInt(item.color.slice(i, i + 2), 16) / 255),
      V = item.v.map((q) => {
        const d = sub(q, eye),
          z = dot(d, F);
        return [W / 2 + (zoom * dot(d, R)) / z, H / 2 - (zoom * dot(d, U)) / z, 1 / z];
      });
    for (const [i, j, k] of item.f) {
      const [a, b, c] = [V[i], V[j], V[k]];
      if (a[2] <= 0 || b[2] <= 0 || c[2] <= 0) continue;
      let N = unit(cross(sub(item.v[j], item.v[i]), sub(item.v[k], item.v[i])));
      if (dot(N, sub(eye, item.v[i])) < 0) N = N.map((x) => -x);
      const light = 0.35 + 0.48 * Math.max(0, dot(N, sun)) + 0.3 * Math.max(0, -dot(N, F)),
        area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
      if (Math.abs(area) < 1e-9) continue;
      const span = (m, max) => [
        Math.max(0, Math.floor(Math.min(a[m], b[m], c[m]))),
        Math.min(max - 1, Math.ceil(Math.max(a[m], b[m], c[m]))),
      ];
      const [x0, x1] = span(0, W),
        [y0, y1] = span(1, H);
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const s = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / area,
            t = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / area;
          if (s < -1e-6 || t < -1e-6 || s + t > 1 + 1e-6) continue;
          const z = 1 / (a[2] + s * (b[2] - a[2]) + t * (c[2] - a[2])),
            p = y * W + x;
          if (z >= depth[p]) continue;
          depth[p] = z;
          owner[p] = n;
          for (let m = 0; m < 3; m++) {
            color[3 * p + m] = Math.min(1, base[m] * light);
            normal[3 * p + m] = N[m];
          }
        }
    }
  });
  // dark lines where the part, the depth or the direction of the surface changes
  const edge = new Uint8Array(W * H);
  for (let y = 0; y < H - 1; y++)
    for (let x = 0; x < W - 1; x++) {
      const p = y * W + x;
      for (const q of [p + 1, p + W])
        if (
          owner[p] !== owner[q] ||
          (owner[p] >= 0 &&
            (Math.abs(depth[p] - depth[q]) > 0.006 * depth[p] ||
              normal[3 * p] * normal[3 * q] +
                normal[3 * p + 1] * normal[3 * q + 1] +
                normal[3 * p + 2] * normal[3 * q + 2] <
                0.8))
        )
          edge[p] = 1;
    }
  const out = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let m = 0; m < 3; m++) {
        let sum = 0;
        for (let i = 0; i < S; i++)
          for (let j = 0; j < S; j++) {
            const p = (y * S + i) * W + x * S + j;
            sum += color[3 * p + m] * (edge[p] ? 0.35 : 1);
          }
        out[3 * (y * w + x) + m] = Math.round((255 * sum) / S / S);
      }
  return out;
}
// Images of one size, side by side, `columns` to a row, as a PNG.
function write(file, images, w, h, columns) {
  const rows = Math.ceil(images.length / columns),
    W = w * columns,
    raw = Buffer.alloc((W * 3 + 1) * h * rows, 255);
  for (let y = 0; y < h * rows; y++) raw[y * (W * 3 + 1)] = 0;
  images.forEach((image, n) => {
    for (let y = 0; y < h; y++)
      image.copy(
        raw,
        (Math.floor(n / columns) * h + y) * (W * 3 + 1) + 1 + (n % columns) * w * 3,
        y * w * 3,
        (y + 1) * w * 3,
      );
  });
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]),
      size = Buffer.alloc(4),
      sum = Buffer.alloc(4);
    size.writeUInt32BE(data.length);
    sum.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([size, body, sum]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(W, 0);
  head.writeUInt32BE(h * rows, 4);
  head[8] = 8;
  head[9] = 2;
  fs.writeFileSync(
    file,
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk('IHDR', head),
      chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
      chunk('IEND', Buffer.alloc(0)),
    ]),
  );
  console.log('wrote', file);
}
const model = (settings) =>
  build({
    diameter: 500,
    frequencyGHz: 12.2,
    ...{ bedX: 325, bedY: 320, bedZ: 325, packPlates: 0, rimSupport: 0 },
    ...settings,
  });
const items = (m, pick = () => true, explode = 0) =>
  m.instances.filter(pick).map((i) => {
    const off = explodeOffset(m, i);
    return {
      v: i.part.mesh.v.map((q) => localPoint(i, q).map((x, k) => x + explode * off[k])),
      f: i.part.mesh.f,
      color: COLORS.find(([name]) => name.test(i.part.id))[1],
    };
  });
const [prime, secondary, bowl, disc] = [{ feedMode: 1, phaseOffset: -60 }, { feedMode: 2 }, { feedMode: 3 }, { feedMode: 4 }].map(model), // prettier-ignore
  whole = { eye: [560, -820, 640], at: [0, 0, 128], fov: 25 };
write(
  'docs/feed-layouts.png',
  [prime, disc, bowl, secondary].map((m) => view(items(m), whole, 640, 480)),
  640,
  480,
  2,
);
const foot = items(prime);
write(
  'docs/feed-hook.png',
  [
    view(foot, { eye: [335, -185, 135], at: [247, 0, 65], fov: 24 }, 560, 480),
    view(foot, { eye: [325, -175, -55], at: [245, 0, 55], fov: 24 }, 560, 480),
  ],
  560,
  480,
  2,
);
const middle = (i) => i.part.kind === 'feed' && !/^feed-mast/.test(i.part.id),
  z = disc.feed.crownFace;
write(
  'docs/feed-crown.png',
  [
    view(items(disc, middle), { eye: [170, -340, z + 90], at: [0, 0, z - 25], fov: 30 }, 560, 520),
    view(items(disc, middle, 1), { eye: [330, -560, z + 330], at: [0, 0, z + 45], fov: 28 }, 560, 520),
  ],
  560,
  520,
  2,
);
