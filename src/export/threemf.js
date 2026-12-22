// 3MF plates. One file per plate holds every part on it as a named, separate object at its packed position, so a slicer
// shows "Petal 1", not one welded lump: a part can be moved, excluded or given its own settings. The format is the 3MF
// core specification (a ZIP with three XML files), which PrusaSlicer, OrcaSlicer, Bambu Studio and Cura all open.
// Metadata/Slic3r_PE_model.config adds each object's walls, infill and brim where PrusaSlicer looks for them; other
// slicers ignore it. No printer, filament or temperature is set: those belong to the user's own profiles.
import { zipBytes } from './zip.js';
import { gapOf } from './pack.js';

const xml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const num = (x) => String(+x.toFixed(4));

// Starting values by kind of part, with the reason, also printed in the kit's guide. `tall` parts stand on a narrow
// flange and need a brim; it stops at half the gap between parts so neighbors on the plate stay separate.
const SETTINGS = {
  panel: {
    walls: 4,
    infill: 20,
    tall: true,
    why: 'shell and flanges print as solid walls; infill only fills the bosses',
  },
  hub: { walls: 5, infill: 40, why: 'carries every root and mount bolt' },
  mount: { walls: 6, infill: 40, why: 'clamp faces, gear teeth and insert walls must be solid' },
  feed: { walls: 4, infill: 30, why: 'clamp ears and rod sockets' },
  clip: { walls: 6, infill: 100, why: 'the jaws bend; leave no voids' },
  lever: { walls: 6, infill: 100, why: 'small, highly loaded' },
  wedge: { walls: 6, infill: 100, why: 'small, highly loaded' },
};
export function printSettings(part, p) {
  const kind = part.kind in SETTINGS ? part.kind : 'panel',
    s = SETTINGS[kind],
    z = part.dim?.[2] ?? 0;
  return { walls: s.walls, infill: s.infill, brim: s.tall && z > 60 ? Math.min(8, gapOf(p) / 2) : 0, why: s.why };
}

// Vertices in use only: a slicer sizes an object from its vertex list, and leftovers would shift it.
function objectXML(id, name, mesh) {
  const at = new Int32Array(mesh.v.length).fill(-1),
    v = [],
    t = [];
  const index = (i) => {
    if (at[i] < 0) {
      at[i] = v.length;
      const q = mesh.v[i];
      v.push(`<vertex x="${num(q[0])}" y="${num(q[1])}" z="${num(q[2])}"/>`);
    }
    return at[i];
  };
  for (const [a, b, c] of mesh.f) t.push(`<triangle v1="${index(a)}" v2="${index(b)}" v3="${index(c)}"/>`);
  return {
    triangles: t.length,
    text: `<object id="${id}" type="model" name="${xml(name)}"><mesh><vertices>${v.join('')}</vertices><triangles>${t.join('')}</triangles></mesh></object>`,
  };
}

// One plate as a .3mf file (bytes). Plate coordinates put the bed center at 0; 3MF puts the bed's front left corner there.
export function plate3MF(m, plate, title = 'Plate') {
  const p = m.p,
    ids = new Map(),
    objects = [],
    items = [],
    config = [];
  for (const { part, x, y, yaw } of plate.placements) {
    if (!ids.has(part)) {
      const id = ids.size + 1,
        o = objectXML(id, part.name, part.output),
        s = printSettings(part, p),
        meta = (type, key, value) => `<metadata type="${type}" key="${key}" value="${xml(value)}"/>`;
      ids.set(part, id);
      objects.push(o.text);
      config.push({
        id,
        part,
        text:
          [
            meta('object', 'name', part.name),
            meta('object', 'perimeters', s.walls),
            meta('object', 'fill_density', s.infill + '%'),
            ...(s.brim ? [meta('object', 'brim_type', 'outer_only'), meta('object', 'brim_width', s.brim)] : []),
          ].join('') +
          `<volume firstid="0" lastid="${o.triangles - 1}">${meta('volume', 'name', part.name)}${meta('volume', 'volume_type', 'ModelPart')}</volume>`,
      });
    }
    const a = (yaw * Math.PI) / 180,
      c = Math.cos(a),
      s = Math.sin(a);
    // Row vectors: [x y z 1] · M, rotation about Z, then the shift.
    items.push({
      part,
      text: `<item objectid="${ids.get(part)}" transform="${[c, s, 0, -s, c, 0, 0, 0, 1, x + p.bedX / 2, y + p.bedY / 2, 0].map(num).join(' ')}" partnumber="${xml(part.id)}" printable="1"/>`,
    });
  }
  const count = (part) => items.filter((i) => i.part === part).length;
  const model =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">' +
    `<metadata name="Title">${xml(title)}</metadata><metadata name="Application">PETAL</metadata>` +
    `<resources>${objects.join('')}</resources><build>${items.map((i) => i.text).join('')}</build></model>`;
  return zipBytes([
    {
      name: '[Content_Types].xml',
      data: '<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="text/xml"/></Types>',
    },
    {
      name: '_rels/.rels',
      data: '<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>',
    },
    { name: '3D/3dmodel.model', data: model },
    {
      name: 'Metadata/Slic3r_PE_model.config',
      data:
        '<?xml version="1.0" encoding="UTF-8"?>\n<config>' +
        config.map((c) => `<object id="${c.id}" instances_count="${count(c.part)}">${c.text}</object>`).join('') +
        '</config>',
    },
  ]);
}
