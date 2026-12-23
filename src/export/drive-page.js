// Manual page for the geared elevation drive: the drive as built, and how to read its two scales.
import { DRIVE, degreesPerTurn } from '../mount/drive.js';
import { drawModel } from './draw.js';

const RAD = Math.PI / 180;
const INK = [34, 52, 64],
  PART = [214, 223, 232],
  EDGE = [85, 115, 150],
  POINT = [186, 74, 52];
const EXAMPLE = 43; // degrees: the reading both drawings show
const SHOWN = ['yoke', 'upright', 'cheek', 'housing', 'worm'];

// Polygon from absolute points.
const polygon = (doc, pts, style = 'FD') =>
  doc.lines(
    pts.slice(1).map((q, i) => [q[0] - pts[i][0], q[1] - pts[i][1]]),
    ...pts[0],
    [1, 1],
    style,
    true,
  );
const label = (doc, s, x, y, size = 9, align = 'center') => {
  doc.setFontSize(size);
  doc.text(s, x, y + size * 0.35, { align });
};
// The gear's scale at the housing's pointer, as seen from the open side of the mount. Higher marks stand above the
// pointer and come down to it as the dish rises. side 1: the arm is on the right and the pointer comes in from the right.
function gearScale(doc, cx, cy, k, side) {
  const [r0, r1] = DRIVE.scale.ticks,
    at = (r, el) => [
      cx + side * k * (r * Math.cos((el - EXAMPLE) * RAD) - r0),
      cy - k * r * Math.sin((el - EXAMPLE) * RAD),
    ],
    span = Array.from({ length: 25 }, (_, i) => EXAMPLE - 24 + 2 * i);
  doc.setFillColor(...PART);
  doc.setDrawColor(...EDGE);
  doc.setLineWidth(0.8);
  polygon(doc, [...span.map((el) => at(DRIVE.tipR, el)), ...[...span].reverse().map((el) => at(37, el))]);
  doc.setDrawColor(...INK);
  doc.setTextColor(...INK);
  doc.setFont('helvetica', 'bold');
  for (let el = 25; el <= 60; el += 5) {
    const ten = el % 10 === 0;
    doc.setLineWidth(ten ? 1.3 : 0.8);
    doc.line(...at(ten ? r0 - 1.5 : r0 + 2, el), ...at(r1, el));
    if (ten) label(doc, String(el), ...at(DRIVE.scale.digits, el), 11);
  }
  const [tx, ty] = at(-DRIVE.nose.tip, EXAMPLE);
  doc.setFillColor(...POINT);
  doc.setDrawColor(...POINT);
  doc.triangle(
    tx,
    ty,
    tx + side * k * 14,
    ty - k * DRIVE.nose.half,
    tx + side * k * 14,
    ty + k * DRIVE.nose.half,
    'FD',
  );
}
// Where a mark of the knob stands, degrees counterclockwise from the post as seen from above. The numbers run
// counterclockwise, so turning the knob clockwise brings the next higher one to the post.
const turnOf = (degree) => ((degree - (EXAMPLE % degreesPerTurn)) * 360) / degreesPerTurn;
// The knob from above. The post that marks the reading stands behind it, at the bottom of the picture.
function knobScale(doc, cx, cy, r) {
  const marks = DRIVE.knob.marks,
    step = 360 / marks,
    at = (q, a) => [cx + q * Math.sin(a * RAD), cy + q * Math.cos(a * RAD)],
    rim = [];
  for (let a = 0; a < 360; a += 3) {
    // the grip's flutes lie halfway between the marks
    const phase = (((a - turnOf(0)) % step) + step) % step,
      off = Math.abs(phase - step / 2);
    rim.push(at(r * (off < 9 ? 0.9 + 0.1 * (off / 9) ** 2 : 1), a));
  }
  doc.setFillColor(...PART);
  doc.setDrawColor(...EDGE);
  doc.setLineWidth(0.8);
  polygon(doc, rim);
  doc.setDrawColor(...INK);
  doc.setTextColor(...INK);
  doc.setFont('helvetica', 'bold');
  for (let i = 0; i < marks; i++) {
    const a = turnOf(i / 2);
    doc.setLineWidth(i % 2 ? 0.8 : 1.3);
    doc.line(...at(r * (i % 2 ? 0.88 : 0.82), a), ...at(r * 0.98, a));
    if (i % 2 === 0) label(doc, String(i / 2), ...at(r * 0.66, a), 12);
  }
  doc.setLineWidth(0.8);
  polygon(
    doc,
    Array.from({ length: 6 }, (_, i) => at(r * 0.3, 60 * i)),
    'S',
  );
  const [px, py] = at(r * 1.04, 0);
  doc.setFillColor(...POINT);
  doc.setDrawColor(...POINT);
  doc.triangle(px, py, px - 9, py + 20, px + 9, py + 20, 'FD');
}

export function drivePage(doc, m, { page, text, heading, left, right, setY }) {
  const side = m.p.mountSides === 1 ? -1 : 1,
    width = right - left,
    [gearX, knobX] = [left + width * 0.25, left + width * 0.75],
    name = (part) => part.id.replace(/^mount-|-left$|-dual$/g, '');
  page('Elevation drive / reading the scales');
  drawModel(doc, m, {
    x: left,
    y: 84,
    w: width,
    h: 250,
    // with an arm on each side the drive is on the right one, so the left arm would only hide it
    only: (part) =>
      part.kind === 'mount' && SHOWN.includes(name(part)) && (m.p.mountSides === 1 || !part.id.endsWith('-left')),
    view: { az: (side > 0 ? 226 : 314) - m.p.azimuth, el: 28 },
  });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...INK);
  label(
    doc,
    `The drive from behind, on the ${side > 0 ? 'right' : 'left'} arm, without the dish. The knob is on top. The gear's scale faces the open side.`,
    left,
    346,
    9,
    'left',
  );
  gearScale(doc, gearX, 474, 3.2, side);
  knobScale(doc, knobX, 462, 66);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...INK);
  label(doc, '1. Gear: 40 has passed the pointer', gearX, 590, 10);
  label(doc, '2. Knob: 3 stands at the post', knobX, 590, 10);
  setY(620);
  heading(`Together: 40 + 3 = ${EXAMPLE} degrees of elevation`);
  text(
    `The gear has a mark every 5° and a number every 10°. Take the mark at the pointer or the first one below it. The knob gives the rest: its numbers 0 to 4 are single degrees, and the short marks between them are half degrees. Clockwise, seen from above, raises the dish. One full turn is ${degreesPerTurn}°.`,
  );
  text(
    `The scales count from the mount's own base. They show the true elevation only when the base stands level, and only when the knob read 0 with the gear at 0 as you set the housing. The accuracy of the printed scale has not been measured: for a narrow beam, find the target by its signal. The gear stops just below ${DRIVE.range[0]}° and just above ${DRIVE.range[1]}°. Do not force the knob there.`,
  );
}
