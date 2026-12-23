import { connectionCatalog } from '../core/connections.js';
import { INTERFACE_REVISION } from '../core/interface.js';
import { jsPDF } from 'jspdf';
import { volume } from '../core/mesh.js';
import { feedHardware } from '../feed/feed.js';
import { VERSION, BUILD_ID } from '../core/version.js';
import { configInfo } from '../core/config.js';
import { drawModel, colors } from './draw.js';
import { drivePage } from './drive-page.js';
import { estimateModel, partEstimate } from './estimate.js';
import { filamentOf } from './filament.js';
import { SEAM_MODES } from './fastening.js';
import { LAYER, layerOf, printSettings } from './print-settings.js';
import { plainName } from './threemf.js';

const clean = (s) =>
  String(s)
    .replace(/[–—−]/g, '-')
    .replace(/×/g, 'x')
    .replace(/Ø/g, 'dia. ')
    .replace(/°/g, ' deg')
    .replace(/λ/g, 'lambda')
    .replace(/δ/g, 'delta')
    .replace(/ν/g, 'nu')
    .replace(/ψ/g, 'psi')
    .replace(/θ/g, 'theta')
    .replace(/±/g, '+/-')
    .replace(/(\S)·(\S)/g, '$1*$2')
    .replace(/³/g, '3')
    .replace(/²/g, '2')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/→/g, ' -> ')
    .replace(/[≤≥]/g, (c) => (c === '≤' ? '<=' : '>='))
    .replace(/[^\x20-\x7e\n]/g, ' ');
// Text in lines of at most `width`, each a list of runs [text, bold]: **words** between double asterisks are bold.
function linesOf(doc, s, width) {
  if (!s.includes('**')) return doc.splitTextToSize(s, width).map((line) => [[line, false]]);
  const measure = (text, bold) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    return doc.getTextWidth(text);
  };
  return s.split('\n').flatMap((part) => {
    // a word is a list of runs too: in "**LH**: left" the first one is half bold
    const words = [[]];
    part.split('**').forEach((run, i) =>
      run.split(' ').forEach((text, k) => {
        if (k) words.push([]);
        if (text) words.at(-1).push([text, i % 2 === 1]);
      }),
    );
    const lines = [[]];
    let at = 0;
    for (const word of words.filter((w) => w.length)) {
      const long = word.reduce((sum, [text, bold]) => sum + measure(text, bold), 0),
        space = at ? measure(' ', false) : 0;
      if (at && at + space + long > width) {
        lines.push([]);
        at = 0;
      }
      word.forEach(([text, bold], k) => {
        const line = lines.at(-1),
          last = line.at(-1),
          piece = (at && !k ? ' ' : '') + text;
        if (last?.[1] === bold) last[0] += piece;
        else line.push([piece, bold]);
        at += measure(piece, bold);
      });
    }
    return lines;
  });
}
const hull = (pts) => {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]),
    lower = [],
    upper = [];
  for (const q of p) {
    while (lower.length > 1 && cross(lower.at(-2), lower.at(-1), q) <= 0) lower.pop();
    lower.push(q);
  }
  for (const q of [...p].reverse()) {
    while (upper.length > 1 && cross(upper.at(-2), upper.at(-1), q) <= 0) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
};
// Top-down bed diagrams: every copy's footprint (convex outline of its exported mesh) at its packed position, numbered
// by the part key. Two plates per row.
function platePages(doc, m, page, text, getY, setY, B) {
  page('Print plates');
  text(
    `${m.manualPacking ? 'Manual arrangement' : 'Automatic packing'}. Print the packed plates OR the individual part files, never both. Numbers match the part key; PLATES.csv has every copy's position, rotation and estimated filament. The .3mf plates carry names and settings, the .stl plates only the shapes. Empty plate numbers have no file.`,
    10,
  );
  const L = 44,
    colW = 243,
    gap = 20,
    bw = m.p.bedX,
    bh = m.p.bedY,
    scale = Math.min(colW / bw, 170 / bh),
    cellH = bh * scale + 34,
    outline = new Map();
  const shape = (part, yaw) => {
    const key = part.id + ':' + yaw;
    if (!outline.has(key)) {
      const c = Math.cos((yaw * Math.PI) / 180),
        s = Math.sin((yaw * Math.PI) / 180),
        step = Math.max(1, Math.floor(part.output.v.length / 1500));
      const pts = [];
      for (let i = 0; i < part.output.v.length; i += step) {
        const v = part.output.v[i];
        pts.push([c * v[0] - s * v[1], s * v[0] + c * v[1]]);
      }
      outline.set(key, hull(pts));
    }
    return outline.get(key);
  };
  let y = getY(),
    col = 0;
  m.plates.forEach((plate, i) => {
    if (col === 0 && y + cellH > B) {
      page('Print plates - continued');
      y = getY();
    }
    const x = L + col * (colW + gap),
      top = y + 16,
      ox = x + (bw * scale) / 2,
      oy = top + (bh * scale) / 2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(24, 68, 93);
    doc.text(
      `Plate ${i + 1}${plate.placements.length ? ', ' + filamentOf(plate.placements[0].part, m.p).name : ''}`,
      x,
      y + 8,
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(90, 105, 116);
    doc.text(`${plate.placements.length} ${plate.placements.length === 1 ? 'copy' : 'copies'}`, x + bw * scale, y + 8, {
      align: 'right',
    });
    doc.setDrawColor(150, 165, 175);
    doc.setLineWidth(0.6);
    doc.rect(x, top, bw * scale, bh * scale);
    doc.setDrawColor(205, 214, 220);
    doc.setLineWidth(0.4);
    doc.setLineDashPattern([2, 2], 0);
    doc.rect(
      x + m.p.margin * scale,
      top + m.p.margin * scale,
      (bw - 2 * m.p.margin) * scale,
      (bh - 2 * m.p.margin) * scale,
    );
    doc.setLineDashPattern([], 0);
    for (const q of plate.placements) {
      const poly = shape(q.part, q.yaw).map(([u, v]) => [ox + (u + q.x) * scale, oy - (v + q.y) * scale]);
      if (poly.length < 3) continue;
      const color = colors[q.part.kind] || colors.panel;
      doc.setFillColor(...color.map((c) => Math.round(c + (255 - c) * 0.35)));
      doc.setDrawColor(...color);
      doc.setLineWidth(0.5);
      doc.lines(
        poly.slice(1).map((pt, k) => [pt[0] - poly[k][0], pt[1] - poly[k][1]]),
        poly[0][0],
        poly[0][1],
        [1, 1],
        'FD',
        true,
      );
      const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length,
        cy = poly.reduce((a, p) => a + p[1], 0) / poly.length,
        label = String(m.parts.indexOf(q.part) + 1);
      doc.setFontSize(7);
      doc.setTextColor(20, 32, 40);
      doc.text(label, cx, cy + 2.4, { align: 'center' });
    }
    col = (col + 1) % 2;
    if (col === 0) y += cellH;
  });
  setY(col ? y + cellH : y);
}
// Hardware: one row per item; quantity, item and specification on the first line, the note in small type below.
function hardwareTable(doc, items, page, getY, setY, B) {
  const L = 44,
    R = 595.28 - 44,
    cols = [L, L + 40, L + 170];
  let y = getY();
  const head = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(90, 105, 116);
    doc.text('QTY', cols[0], y);
    doc.text('ITEM', cols[1], y);
    doc.text('SPECIFICATION', cols[2], y);
    y += 6;
    doc.setDrawColor(205, 214, 220);
    doc.setLineWidth(0.6);
    doc.line(L, y, R, y);
    y += 13;
  };
  head();
  for (const item of items) {
    doc.setFontSize(10);
    const spec = doc.splitTextToSize(clean(item.spec), R - cols[2]),
      name = doc.splitTextToSize(clean(item.item), cols[2] - cols[1] - 8);
    doc.setFontSize(8.5);
    const note = item.note ? doc.splitTextToSize(clean(item.note), R - cols[1]) : [];
    const need = Math.max(spec.length, name.length) * 13 + note.length * 11 + 10;
    if (y + need > B) {
      page('Hardware / quantities - continued');
      y = getY();
      head();
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(24, 43, 57);
    doc.text(String(item.quantity), cols[0], y);
    doc.text(name, cols[1], y, { lineHeightFactor: 1.3 });
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(40, 53, 62);
    doc.text(spec, cols[2], y, { lineHeightFactor: 1.3 });
    y += Math.max(spec.length, name.length) * 13;
    if (note.length) {
      doc.setFontSize(8.5);
      doc.setTextColor(90, 105, 116);
      doc.text(note, cols[1], y - 1, { lineHeightFactor: 1.3 });
      y += note.length * 11;
    }
    doc.setDrawColor(228, 233, 237);
    doc.setLineWidth(0.4);
    doc.line(L, y, R, y);
    y += 13;
  }
  setY(y + 6);
}
export function instructionPDF(m, { sections, reflector, hardware }) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true, putOnlyUsedFonts: true, floatPrecision: 3 });
  const config = configInfo(m);
  const W = 595.28,
    H = 841.89,
    L = 44,
    R = W - 44,
    B = H - 49;
  let y = 0;
  doc.setProperties({
    title: `PETAL ${m.p.diameter} mm - assembly instructions`,
    subject: `${VERSION} / ${BUILD_ID} / interface ${INTERFACE_REVISION}`,
    creator: 'PETAL local model export',
    author: 'PETAL',
  });
  let section = '';
  const header = (title) => {
    section = title.replace(/ - continued$/, '');
    doc.setFillColor(24, 43, 57);
    doc.rect(0, 0, W, 66, 'F');
    doc.setTextColor(255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(20);
    doc.text(title, L, 34);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(
      `PETAL ${VERSION}  |  ${m.p.diameter} mm  |  ${m.layout.n} petals x ${m.layout.rows} segment(s)  |  build ${BUILD_ID}`,
      L,
      52,
    );
    y = 91;
  };
  const page = (title) => {
    doc.addPage();
    header(title);
  };
  const text = (s, size = 10.5) => {
    const step = size * 1.4,
      style = () => {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(size);
        doc.setTextColor(40, 53, 62);
      };
    style();
    for (const line of linesOf(doc, clean(s), R - L)) {
      if (y + step > B) {
        page(section + ' - continued');
        style();
      }
      let x = L;
      for (const [run, bold] of line) {
        doc.setFont('helvetica', bold ? 'bold' : 'normal');
        doc.text(run, x, y);
        x += doc.getTextWidth(run);
      }
      y += step;
    }
    doc.setFont('helvetica', 'normal');
    y += 8;
  };
  const heading = (s) => {
    if (y + 55 > B) page(section + ' - continued');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(24, 68, 93);
    doc.text(clean(s), L, y);
    y += 21;
  };
  const row = (a, b) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(34, 52, 64);
    doc.text(clean(a), L, y);
    doc.setFont('helvetica', 'normal');
    doc.text(clean(b), L + 172, y);
    y += 21;
  };
  header('Your dish / assembly manual');
  text(
    'Bare plastic does not reflect radio waves: the front needs conductive foil or conductive paint, see Reflective finish. Print the fit strips before the whole dish. This design is an unprinted prototype; its strength and gain have not been measured.',
    10,
  );
  drawModel(doc, m, { x: L, y: 145, w: R - L, h: 310 });
  y = 478;
  heading('Generated configuration');
  row('Configuration', `${config.id} (PETAL ${VERSION})`);
  row('Dish / focal ratio', `${m.p.diameter} mm / f/D ${m.p.fd}`);
  row('Focus / dish depth', `${m.focal.toFixed(2)} mm / ${m.depth.toFixed(2)} mm`);
  row(
    'Printed parts',
    `${m.parts.filter((p) => p.printIncluded !== false).reduce((s, p) => s + p.qty, 0)} copies; ${m.parts.filter((p) => p.printIncluded === false).length} part types reused`,
  );
  row(
    'Solid CAD volume',
    `${(m.parts.reduce((s, p) => s + volume(p.mesh) * p.qty, 0) / 1000).toFixed(1)} cm3 (not sliced weight)`,
  );
  const estimate = estimateModel(m);
  row(
    'Filament / print time',
    `about ${(estimate.grams / 1000).toFixed(1)} kg / ${Math.round(estimate.hours)} h, estimated at 0.2 mm layers`,
  );
  row('Printer volume', `${m.p.bedX} x ${m.p.bedY} x ${m.p.bedZ} mm`);
  row(
    'Rear / shell',
    `${m.p.rearStyle ? 'Faceted, ' + m.p.facetSize + ' mm pitch' : 'Curved'} / ${m.p.thickness} mm thick, square to the surface`,
  );
  if (m.p.rimBand)
    row(
      'Rim band',
      `${['', 'L', 'U', 'Frame'][m.p.rimBand]}, ${m.p.rimDepth} mm wall${m.p.rimLip ? `, ${m.p.rimLip} mm front lip` : ''}`,
    );
  if (m.p.rimSupport)
    row(
      'Rim support',
      `print only: ${m.p.supportStyle === 1 ? 'lip rib' : 'wall'} ${m.p.supportWall} mm, ${m.p.supportGap} mm gap, ${m.p.tineWidth} mm tines at most ${m.p.tinePitch} mm apart`,
    );
  if (m.p.ribs)
    row(
      'Underside ribs',
      [
        m.p.ribs & 1 ? `grid ${m.p.ribHeight} mm, ${m.p.ribPitch} mm apart` : '',
        m.p.ribs & 2 ? `ring ${m.p.ringHeight} mm` : '',
      ]
        .filter(Boolean)
        .join(' + '),
    );
  row(
    'Shared beds',
    m.p.packPlates
      ? `${m.plates.length}; print these OR individual quantities`
      : 'Disabled; use individual part quantities',
  );
  row(
    'Frequency / support',
    `${m.p.frequencyGHz ? m.p.frequencyGHz + ' GHz' : 'Unspecified'} / ${m.feed ? m.feed.mode : 'No feed'}`,
  );
  y += 8;
  text(
    'Units: mm. Focus is measured from the extrapolated parabola vertex. The image shows the printed parts, not what you buy.',
    9,
  );
  if (m.warnings?.length) {
    heading('Check before printing');
    m.warnings.forEach((x) => text(x, 10));
  }
  page('Rear assembly / exploded view');
  drawModel(doc, m, { x: L, y: 95, w: 225, h: 180, rear: true });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(40, 53, 62);
  doc.text('Rear assembly', L, 290);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Part key / total quantities', L + 250, 112);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  for (const [i, p] of m.parts.slice(0, 12).entries())
    doc.text(clean(`${i + 1}. ${p.qty} x ${p.id}`), L + 250, 132 + i * 14);
  if (m.parts.length > 12) doc.text('Full part key continues on the following pages.', L + 250, 305, { maxWidth: 260 });
  doc.text('Exploded separation - not an insertion path', L, 323);
  drawModel(doc, m, { x: L, y: 336, w: R - L - 26, h: 290, exploded: true, rear: true, labels: true });
  y = 665;
  text(
    'The parts are pulled apart only to show them. The order of the steps is in the section Put the dish together.',
    9,
  );
  for (let i = 0; i < m.parts.length; i++) {
    if (i % 3 === 0) page('Printed parts / exported orientation');
    const p = m.parts[i],
      top = 94 + (i % 3) * 222;
    drawModel(doc, m, { x: L, y: top, w: 190, h: 176, part: p });
    y = top + 18;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(24, 68, 93);
    doc.text(`${i + 1}. ${clean(plainName(p))}`, L + 204, y, { maxWidth: 260 });
    y += 42;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    const e = partEstimate(p, m.p),
      s = printSettings(p, m.p),
      layer = layerOf(p, m);
    const facts = [
      p.printIncluded === false
        ? 'Reuse compatible existing parts'
        : `Print ${p.qty} ${p.qty === 1 ? 'copy' : 'copies'}${p.spares ? ` (${p.spares} spares)` : ''}`,
      p.dim.map((v) => v.toFixed(1)).join(' x ') + ' mm',
      ...(p.printIncluded === false
        ? []
        : [
            `About ${e.grams < 10 ? e.grams.toFixed(1) : Math.round(e.grams)} g and ${e.hours.toFixed(1)} h per copy`,
            `${filamentOf(p, m.p).name}: ${s.walls} walls, ${s.infill}% infill, ${s.brim ? s.brim + ' mm brim' : 'no brim'}${layer === LAYER ? '' : `, ${layer} mm layers`}`,
          ]),
      p.kind === 'panel' ? 'Flat radial flange on bed' : 'Keep the exported orientation',
      p.printIncluded === false ? 'STL excluded from kit' : `${p.id}_qty-${p.qty}.stl`,
    ];
    for (const line of facts) {
      doc.text(doc.splitTextToSize(clean(line), 260), L + 204, y);
      y += 22;
    }
    doc.setDrawColor(220, 227, 232);
    doc.line(L, top + 205, R, top + 205);
  }
  if (m.plates.length)
    platePages(
      doc,
      m,
      page,
      text,
      () => y,
      (v) => {
        y = v;
      },
      B,
    );
  page('Hardware / quantities');
  text(
    'Quantities are generated for this dish. Lengths need a real fit check; external mount and feed adapter screws depend on your actual stack.',
    10,
  );
  hardwareTable(
    doc,
    [...hardware, ...feedHardware(m)],
    page,
    () => y,
    (v) => {
      y = v;
    },
    B,
  );
  if (m.p.connections) {
    page('Connection map / matching variants');
    text(
      'Keep variant petals at these azimuths. Each seam lists its two matching pieces. CONNECTIONS.csv contains the same joint map.',
    );
    for (const j of connectionCatalog(m)) {
      const method =
        j.family === 'root' || j.family === 'mount'
          ? j.method
            ? 'through bolt'
            : 'heat-set insert'
          : SEAM_MODES[j.method];
      heading([j.label, ...(j.method === 5 ? [] : ['M' + j.size]), method].join(' / '));
      const pieces = j.parts || [{ part: j.part || 'hub', angle: j.angle || 0 }];
      text(pieces.map((p) => `${p.part} @ ${((p.angle * 180) / Math.PI).toFixed(2)} deg`).join(' + '), 9);
    }
  }
  if (m.feed) {
    const g = m.feed;
    page('Legs / feed placement');
    heading(`${g.legCount} printed legs, a crown and a cap`);
    text(
      `Each leg hooks over the rim in the middle of a petal, at ${g.legs.map((l) => ((l.angle * 180) / Math.PI).toFixed(1)).join(', ')} deg. ${g.leg.pieces > 1 ? `It is printed in ${g.leg.pieces} pieces that a sleeve joins.` : 'It is one print.'}`,
    );
    row(
      'Leg',
      `${g.leg.thickness} mm thick, ${g.leg.length.toFixed(0)} mm long, ${g.leg.angle.toFixed(1)} deg above the dish plane`,
    );
    row('Crown lower face z', `${g.crownFace.toFixed(2)} mm`);
    row('Crown', `${2 * g.crownRadius} mm across${g.stemHeight ? `, ${g.stemHeight} mm stem` : ''}`);
    if (g.bowl) {
      const b = g.bowl;
      row('Bowl vertex / rim z', `${b.vertex.toFixed(2)} / ${b.edgeZ.toFixed(2)} mm`);
      row('Bowl diameter', `${(2 * b.radius).toFixed(2)} mm`);
      row('Insert focus F2 z', `${b.insertFocus.toFixed(2)} mm (±${b.insertAngle} deg)`);
    } else if (g.disc) {
      const d = g.disc;
      row('Disc face z', `${d.faceZ.toFixed(2)} mm`);
      row('Disc diameter', `${d.outerDiameter.toFixed(1)} mm`);
      row('Plastic under the strips', `${d.plastic.toFixed(2)} mm`);
      row('Feed phase center z', `${d.feedZ.toFixed(2)} mm`);
    }
    if (g.mast)
      row(
        'Feed mast',
        `${g.mast.height.toFixed(0)} mm tall${g.mast.joints.length ? `, ${g.mast.joints.length + 1} pieces` : ', one print'}`,
      );
    if (g.provisional) row('Feed length', 'not entered yet: do not print the legs');
    row('Phase-center offset', `${g.offset.toFixed(2)} mm`);
    row('Movement by its weight', `${g.movement.toFixed(2)} mm, calculated`);
    for (const [title, list] of [
      ['Check before printing', m.feed.warnings],
      ['Notes', m.feed.notes],
    ])
      if (list.length) {
        heading(title);
        list.forEach((x) => text(x, 10));
      }
  }
  if (m.mount?.drive)
    drivePage(doc, m, {
      page,
      text,
      heading,
      left: L,
      right: R,
      setY: (v) => {
        y = v;
      },
    });
  page('Print / fit / assembly');
  for (const s of sections) {
    if (s.title === 'Feed support') {
      page('Feed-support instructions');
      for (const p of clean(s.body).split(/\n\s*\n/)) {
        if (/^#+ /.test(p)) {
          heading(p.replace(/^#+ /, ''));
        } else text(p, 10);
      }
    } else {
      heading(s.title);
      text(s.body);
    }
  }
  page('Reflective finish / RF setup');
  for (const p of clean(reflector).split(/\n\s*\n/)) {
    if (/^# /.test(p)) continue;
    if (/^## /.test(p)) heading(p.replace(/^## /, ''));
    else text(p, 10);
  }
  page('Build record / inspection');
  text(
    `Keep this manual and parameters.json with the matching kit. Interface ${INTERFACE_REVISION}. Do not mix regenerated parts with changed dimensions or clearances.`,
  );
  text('Configuration code. Paste it into PETAL under Share, Load a design, to rebuild this exact kit:', 10);
  doc.setFont('courier', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(40, 53, 62);
  for (const line of doc.splitTextToSize(config.code, R - L)) {
    if (y + 11 > B) page(section + ' - continued');
    doc.setFont('courier', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(40, 53, 62);
    doc.text(line, L, y);
    y += 11;
  }
  y += 10;
  for (const label of [
    'Filament / batch / drying',
    'Printer / nozzle / layer height',
    'Seam fit / screw clearance / measured seam step',
    m.p.hubClamp ? 'Hub clamp / petals held evenly' : 'Root bolt or insert / screw engagement',
    'Full-petal profile before assembly',
    'Profile after tightening / at different elevations',
    'Warm hold / repeat assembly results',
    'Coating adhesion / continuity / final profile',
    'Feed phase-center and RF comparison',
  ]) {
    heading(label);
    doc.setDrawColor(197, 209, 218);
    doc.line(L, y + 11, R, y + 11);
    y += 37;
  }
  for (let i = 1; i <= doc.getNumberOfPages(); i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(90, 105, 116);
    doc.text(
      `PETAL ${VERSION} / ${m.p.diameter} mm / configuration ${config.id} / interface ${INTERFACE_REVISION} - keep with the matching kit`,
      L,
      H - 25,
    );
    doc.text(`${i} / ${doc.getNumberOfPages()}`, R, H - 25, { align: 'right' });
  }
  return doc.output('arraybuffer');
}
