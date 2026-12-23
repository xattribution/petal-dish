// What a part lays over nothing, layer by layer as a slicer cuts it. An overhang check on the mesh does not see it, because
// an edge or a point in mid-air has no area.
//   island   touches nothing below when it begins, however small; `size`: how tall it is when it joins something held
//   ledge    reaches further than a line past the layer below and is held on one side only; `size`: how far
//   ring     a ceiling around a hole: the line around the hole is laid first and rests on nothing; `size`: how far it is
//            from the edge
//   bridge   the same, but held on both sides: it prints, up to about 10 mm; `size`: its length between them
//   import { overAir } from './air.mjs'      overAir(mesh) -> [{kind, size, z, area, at: [x, y]}], free ones first
//   node scripts/air.mjs '{"diameter": 500}' [part id]
import { solid, solidScope } from '../src/core/solid.js';

const LINE = 0.45,
  mid = (b, k) => +((b.min[k] + b.max[k]) / 2).toFixed(1);
const area2 = (p) => p.reduce((s, [x, y], i) => s + x * p[(i + 1) % p.length][1] - y * p[(i + 1) % p.length][0], 0),
  inside = ([x, y], p) =>
    p.reduce((is, [a, b], i) => {
      const [c, d] = p[(i + 1) % p.length];
      return b > y !== d > y && x < a + ((y - b) * (c - a)) / (d - b) ? !is : is;
    }, false);
export function overAir(mesh, { layer = 0.2 } = {}) {
  const found = [];
  solidScope(() => {
    const body = solid(mesh).raw,
      top = body.boundingBox().max[2],
      trash = [],
      keep = (x) => (trash.push(x), x),
      meets = (a, b) => {
        const [p, q] = [a.bounds(), b.bounds()];
        if (q.min[0] > p.max[0] || q.max[0] < p.min[0] || q.min[1] > p.max[1] || q.max[1] < p.min[1]) return false;
        const both = a.intersect(b),
          area = both.area();
        both.delete();
        return area > 1e-4;
      };
    let below = null,
      held = [],
      islands = [];
    for (let z = layer / 2; z < top; z += layer) {
      // what is narrower than 0.1 mm no slicer lays, so it holds nothing up either
      const here = keep(keep(body.slice(z)).offset(-0.05, 'Miter', 4)).offset(0.05, 'Miter', 4),
        regions = here.decompose(),
        up = +(z + layer / 2).toFixed(1);
      if (below) {
        const [nowHeld, nowFree] = [[], []];
        for (const c of regions) {
          const from = islands.filter((i) => meets(c, i.c)),
            b = c.bounds();
          if (held.some((h) => meets(c, h))) {
            nowHeld.push(c);
            for (const i of from.filter((x) => !x.joined)) {
              i.joined = true;
              found.push({ kind: 'island', size: +(up - layer - i.z).toFixed(1), z: i.z, area: i.area, at: i.at });
            }
          } else {
            const first = from.sort((x, y) => x.z - y.z)[0];
            nowFree.push({
              c,
              z: first?.z ?? +(up - layer).toFixed(1),
              at: first?.at ?? [mid(b, 0), mid(b, 1)],
              area: c.area(),
            });
          }
        }
        const near = below.offset(LINE, 'Miter', 4),
          loose = here.subtract(near);
        for (const piece of loose.area() > 0.05 ? loose.decompose() : []) {
          const area = piece.area();
          // half a square millimeter is one millimeter of one line: a blob at most
          if (area > 0.5) {
            // between its holds? then what it touches lies all around it
            const wide = keep(piece.offset(LINE + 0.15, 'Miter', 4)),
              touch = keep(wide.intersect(below)),
              between = keep(keep(touch.hull()).intersect(piece)).area() / area > 0.6,
              rests = touch.toPolygons().flat(),
              ring = piece.toPolygons().some(
                (p) =>
                  area2(p) < -2 &&
                  !rests.some((q) =>
                    inside(
                      q,
                      p.map(([x, y]) => [x, y]),
                    ),
                  ),
              ),
              b = piece.bounds(),
              long = Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1]);
            let [far, beyond] = [LINE, long + 1];
            while (beyond - far > 0.1) {
              const half = (far + beyond) / 2,
                rest = keep(piece.subtract(keep(below.offset(half, 'Round', 2, 32))));
              if (rest.area() < 0.002) beyond = half;
              else far = half;
            }
            found.push({
              kind: ring ? 'ring' : between ? 'bridge' : 'ledge',
              size: +(between ? 2 * far : far).toFixed(1),
              z: up,
              area,
              at: [mid(b, 0), mid(b, 1)],
            });
          }
          piece.delete();
        }
        near.delete();
        loose.delete();
        for (const x of [...held, ...islands.map((i) => i.c)]) x.delete();
        for (const x of trash.splice(0)) x.delete();
        [held, islands] = [nowHeld, nowFree];
        below.delete();
      } else held = regions;
      below = here;
    }
    for (const i of islands)
      found.push({ kind: 'island', size: +(top - i.z).toFixed(1), z: i.z, area: i.area, at: i.at });
    for (const x of [below, ...held, ...islands.map((i) => i.c)]) x?.delete();
  });
  return found.sort((a, b) => (a.kind === 'bridge') - (b.kind === 'bridge') || b.size - a.size);
}

// Throws where a part would not print: a ledge of 1 mm, a point that hangs for half a millimeter before anything holds it, a
// bridge longer than 10 mm.
export function nothingHangs(parts, name) {
  const limit = { ledge: 1, ring: 1, island: 0.5, bridge: 10.5 };
  let bridge = 0;
  for (const p of parts)
    for (const x of overAir(p.print || p.output)) {
      if (x.size > limit[x.kind])
        throw Error(`${JSON.stringify(name)} ${p.id}: ${x.kind} of ${x.size} mm at z ${x.z} (${x.at})`);
      if (x.kind === 'bridge') bridge = Math.max(bridge, x.size);
    }
  console.log(`PASS nothing hangs in ${parts.length} parts, bridges up to ${bridge} mm: ${JSON.stringify(name)}`);
}

if (process.argv[1]?.endsWith('air.mjs')) {
  const { build } = await import('../src/build.js'),
    { connectionCoupon, scaleGauge } = await import('../src/dish/coupons.js'),
    m = build({ packPlates: 0, ...JSON.parse(process.argv[2] || '{}') });
  for (const p of [...m.parts, ...connectionCoupon(m), scaleGauge(m)].filter(
    (x) => !process.argv[3] || x.id === process.argv[3],
  )) {
    const list = overAir(p.print || p.output);
    console.log(
      `${p.id}: ${list.length}`,
      list
        .slice(0, 5)
        .map((x) => `${x.kind} ${x.size} mm at z ${x.z} (${x.at})`)
        .join(', '),
    );
  }
}
