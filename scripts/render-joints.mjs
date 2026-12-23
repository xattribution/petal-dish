// Meshes for docs/joints.png, straight from the generator: node scripts/render-joints.mjs && python3 scripts/render-joints.py
import { mkdirSync, writeFileSync } from 'node:fs';
import { build } from '../src/dish/geometry.js';
import { cylinder, solid, solidScope, unionAll } from '../src/core/solid.js';
import { rz } from '../src/core/scene.js';
import { keyPlace, keySolid, screwPlace, screwSolid } from '../src/dish/seam-screw.js';

const m = build({ diameter: 500, bedX: 325, bedY: 320, bedZ: 325, packPlates: 0 }),
  panel = m.parts.find((q) => q.kind === 'panel'),
  { n } = m.layout,
  seam = panel.spec.flanges.find((f) => f.family === 'radial' && f.male),
  petal = (k) => solid(panel.mesh).transform((q) => rz(q, (2 * Math.PI * k) / n));
const views = {};
const view = (name, parts, camera) => (views[name] = { ...camera, parts });
const mesh = (color, body) => {
  const { v, f } = body.mesh();
  return { color, v, f };
};
solidScope(() => {
  const screws = seam.stations.map((_, k) => screwSolid(m.p.screwPlay).transform(screwPlace(seam, k))),
    put = screwPlace(seam, seam.stations.length - 1),
    at = put([0, 0, 0]),
    tip = put([0, 0, 1]),
    axis = tip.map((x, i) => x - at[i]),
    along = [-axis[1], axis[0], 0].map((x) => x / Math.hypot(axis[0], axis[1])),
    // pushed 0.4 mm too far the screw bites into the neighbor it threads into
    bite = screws.at(-1).transform((q) => q.map((x, i) => x + axis[i] * 0.4)),
    here = petal(0),
    there = [petal(1), petal(-1)].reduce((a, b) =>
      a.intersect(bite).raw.volume() > b.intersect(bite).raw.volume() ? a : b,
    );
  const key = keySolid().transform(keyPlace(seam, seam.stations.length - 1));
  view('seam', [mesh('petal', here), mesh('next', there), ...screws.map((s) => mesh('screw', s)), mesh('key', key)], {
    center: at.map((x, i) => x * (i < 2 ? 0.84 : 1)),
    span: 170,
    look: [axis[0] * -0.55 + along[0] * 0.25, axis[1] * -0.55 + along[1] * 0.25, -0.75],
  });
  const cut = (s) =>
    s.trim(
      along,
      along.reduce((t, x, i) => t + x * at[i], 0),
    );
  view('section', [mesh('petal', cut(here)), mesh('next', cut(there)), mesh('screw', cut(screws.at(-1)))], {
    center: at.map((x, i) => x + axis[i] * 8),
    span: 62,
    look: along.map((x) => -x),
    plane: along,
  });
  const c = Math.SQRT1_2,
    across = [c, -c, 0],
    hub = m.parts.filter((q) => q.kind === 'hub'),
    half = (s) => s.trim(across, 0),
    low = Math.min(...hub.find((q) => q.id === 'hub').mesh.v.map((q) => q[2])),
    // the mount bolts are bought: plain stand-ins, heads in the cap's seats and nuts in the plate's pockets
    bolts = [1, 3].map((k) => {
      const [x, y] = [
        30 * Math.cos((k * Math.PI) / 4 + (k - 1) * (Math.PI / 4)),
        30 * Math.sin((k * Math.PI) / 4 + (k - 1) * (Math.PI / 4)),
      ];
      return unionAll([
        cylinder([x, y, low - 14], [x, y, low + 13], 2, 32),
        cylinder([x, y, low + 12], [x, y, low + 16], 3.5, 32),
        cylinder([x, y, low], [x, y, low + 3.2], 4, 6),
      ]);
    });
  view(
    'hub',
    [
      ...Array.from({ length: n }, (_, k) => petal(k)).map((s, k) => [k % 2 ? 'next' : 'petal', half(s)]),
      ...bolts.map((s) => ['bolt', s]),
      ...hub.map((q) => [q.id === 'hub-cap' ? 'cap' : 'plate', half(solid(q.mesh))]),
    ]
      .filter(([, s]) => s.raw.volume() > 1)
      .map(([color, s]) => mesh(color, s)),
    { center: [0, 0, 11], span: 170, look: [-c, c, 0.32], plane: across },
  );
});
mkdirSync('tmp/joints', { recursive: true });
writeFileSync('tmp/joints/scene.json', JSON.stringify(views));
