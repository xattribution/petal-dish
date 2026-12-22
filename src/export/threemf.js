// 3MF plates: one file per plate, every printed copy its own named object at its packed position. A slicer then lists
// "Petal 1 #2" instead of one welded lump, so a failed copy can be canceled mid-print and a part can be moved or given
// other settings. The form below is the one that PrusaSlicer and OrcaSlicer both read without surprises:
// - each copy is written out as its own <object>: OrcaSlicer names only the first of several shared instances;
// - one mesh per object, never <components>: PrusaSlicer splits those into separate objects. A petal and its breakaway
//   support are two closed shells in that mesh, and PrusaSlicer is told which triangles belong to which;
// - walls, infill and brim are in two sidecar files, one for PrusaSlicer and one for the Bambu Studio family. A part that
//   needs no brim says so: a brim from the user's own profile may be wider than the gap to the next part. A solid part
//   names a straight infill pattern (zig-zag is Bambu's word for rectilinear), because gyroid leaves gaps even at 100%.
//   Only the polarizer disc carries a layer height, because its thickness depends on it;
// - there is no print profile inside and the application is named as it is: a file that looks like a slicer's own project
//   replaces the user's printer, filament and temperatures.
import { VERSION } from '../core/version.js';
import { weldedMesh } from '../core/mesh.js';
import { zipBytes } from './zip.js';
import { LAYER, layerOf, printSettings } from './print-settings.js';
export { printSettings } from './print-settings.js';

const xml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const num = (x) => String(+x.toFixed(4));
const HEAD = '<?xml version="1.0" encoding="UTF-8"?>\n';
// Printers and G-code show plain ASCII only, so a separator in a part's name becomes a space and Ø12 becomes D12.
export const plainName = (part) =>
  part.name
    .replace(/\s*·\s*/g, ' ')
    .replace(/Ø\s*/g, 'D')
    .replace(/([a-z])-(?=[a-z])/g, '$1 ');
const copyName = ({ part, copy }) =>
  plainName(part) + (part.qty > 1 && copy ? ' #' + String(copy).split(':').pop() : '');

// The bodies of a part as it prints: its own mesh and, where it has one, its breakaway support.
const bodies = (part) =>
  part.supportMeshes?.length
    ? [
        ['part', part.print],
        ...part.supportMeshes.map((mesh, i) => ['breakaway support' + (i ? ' ' + (i + 1) : ''), mesh]),
      ]
    : [['part', part.output]];
// The <mesh> element shared by every copy of a part, standing on z = 0, and each body's first and last triangle.
function meshBlock(part) {
  const list = bodies(part).map(([name, mesh]) => [name, weldedMesh(mesh)]),
    lo = list.reduce((z, [, mesh]) => mesh.v.reduce((a, q) => Math.min(a, q[2]), z), Infinity),
    vertices = [],
    triangles = [],
    volumes = [];
  for (const [name, { v, f }] of list) {
    const at = vertices.length,
      first = triangles.length;
    for (const [x, y, z] of v) vertices.push(`<vertex x="${num(x)}" y="${num(y)}" z="${num(z - lo)}"/>`);
    for (const [a, b, c] of f) triangles.push(`<triangle v1="${a + at}" v2="${b + at}" v3="${c + at}"/>`);
    volumes.push({ name, first, last: triangles.length - 1 });
  }
  return {
    volumes,
    text: `<mesh><vertices>${vertices.join('')}</vertices><triangles>${triangles.join('')}</triangles></mesh></object>\n`,
  };
}

// One plate as a .3mf file (bytes). Plate coordinates put the bed center at 0; 3MF puts the bed's front left corner there.
// `meshes`: a Map kept by the caller across the plates of a kit, so that each part's mesh is written once.
export function plate3MF(m, plate, title = 'Plate', meshes = new Map()) {
  const p = m.p,
    objects = [],
    items = [],
    prusa = [],
    bambu = [];
  plate.placements.forEach((q, i) => {
    const { part } = q,
      id = i + 1,
      name = xml(copyName(q)),
      s = printSettings(part, p),
      layer = layerOf(part, m),
      a = (q.yaw * Math.PI) / 180,
      c = Math.cos(a),
      n = Math.sin(a);
    if (!meshes.has(part)) meshes.set(part, meshBlock(part));
    const { text, volumes } = meshes.get(part);
    objects.push(`<object id="${id}" type="model" name="${name}">`, text);
    // Row vectors: [x y z 1] times this matrix, a turn about Z and then the shift.
    items.push(
      `<item objectid="${id}" transform="${[c, n, 0, -n, c, 0, 0, 0, 1, q.x + p.bedX / 2, q.y + p.bedY / 2, 0].map((x) => +x.toFixed(6)).join(' ')}"/>\n`,
    );
    const set = (key, value) => `<metadata type="object" key="${key}" value="${value}"/>`,
      vol = (key, value) => `<metadata type="volume" key="${key}" value="${value}"/>`;
    prusa.push(
      `<object id="${id}" instances_count="1">${set('name', name)}${set('perimeters', s.walls)}${set('fill_density', s.infill + '%')}${s.infill === 100 ? set('fill_pattern', 'rectilinear') : ''}${layer === LAYER ? '' : set('layer_height', layer)}${set('perimeter_generator', 'arachne')}${set('brim_type', s.brim ? 'outer_only' : 'no_brim')}${set('brim_width', s.brim)}${volumes
        .map(
          (v) =>
            `<volume firstid="${v.first}" lastid="${v.last}">${vol('name', volumes.length > 1 ? v.name : name)}${vol('volume_type', 'ModelPart')}</volume>`,
        )
        .join('')}</object>\n`,
    );
    const put = (key, value) => `<metadata key="${key}" value="${value}"/>`;
    bambu.push(
      `<object id="${id}">${put('name', name)}${put('extruder', 1)}${put('wall_loops', s.walls)}${put('sparse_infill_density', s.infill + '%')}${s.infill === 100 ? put('sparse_infill_pattern', 'zig-zag') : ''}${layer === LAYER ? '' : put('layer_height', layer)}${put('wall_generator', 'arachne')}${put('brim_type', s.brim ? 'outer_only' : 'no_brim')}${put('brim_width', s.brim)}</object>\n`,
    );
  });
  return zipBytes([
    {
      name: '[Content_Types].xml',
      data:
        HEAD +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="text/xml"/></Types>',
    },
    {
      name: '_rels/.rels',
      data:
        HEAD +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',
    },
    {
      name: '3D/3dmodel.model',
      level: 2,
      data: [
        HEAD +
          '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:slic3rpe="http://schemas.slic3r.org/3mf/2017/06">' +
          `<metadata name="slic3rpe:Version3mf">1</metadata><metadata name="Title">${xml(title)}</metadata><metadata name="Application">PETAL ${xml(VERSION)}</metadata>\n<resources>\n`,
        ...objects,
        `</resources>\n<build>\n${items.join('')}</build></model>\n`,
      ].join(''),
    },
    { name: 'Metadata/Slic3r_PE_model.config', data: `${HEAD}<config>\n${prusa.join('')}</config>\n` },
    { name: 'Metadata/model_settings.config', data: `${HEAD}<config>\n${bambu.join('')}</config>\n` },
  ]);
}
