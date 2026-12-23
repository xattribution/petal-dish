// Writes every part of a design as STL, in its print position, to tmp/print: for check-printability.py, a slicer or a
// look at one part. The files in an exported kit are the same.
//   node scripts/export-parts.mjs                         the default dish
//   node scripts/export-parts.mjs '{"diameter": 500}'     settings that differ from the defaults
//   python3 scripts/check-printability.py tmp/print/petal-*.stl     (needs numpy and trimesh)
import fs from 'node:fs';
import { binarySTL, build } from '../src/dish/geometry.js';

const FOLDER = 'tmp/print',
  model = build(JSON.parse(process.argv[2] ?? '{}'));
fs.rmSync(FOLDER, { recursive: true, force: true });
fs.mkdirSync(FOLDER, { recursive: true });
for (const part of model.parts) {
  const file = `${FOLDER}/${part.id}.stl`;
  fs.writeFileSync(file, Buffer.from(binarySTL(part.output)));
  console.log(`${file}  ${part.dim.map((x) => x.toFixed(0)).join(' x ')} mm  ${part.qty} needed`);
}
