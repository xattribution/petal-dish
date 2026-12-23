// The assembly guide's text (ASSEMBLY.md, and the text pages of ASSEMBLY.pdf). It describes the joints as they are built:
// every statement about a fastener comes from fastening(m), so a design whose joints differ reads right too.
import { mountHardware, mountGuide } from '../mount/mount.js';
import { VERSION } from '../core/version.js';
import { feedGuide, feedHardware } from '../feed/feed.js';
import { FASTENER, insertPilot, stockDown, stockLength, JOINT, seamBolt } from '../core/params.js';
import { zAt } from '../core/mesh.js';
import { rootHole, mountHole, hubFace } from '../dish/datums.js';
import { mountScrew, rootScrew } from '../dish/hardware.js';
import { BUSH, KEY_LEG, SCREW } from '../dish/seam-screw.js';
import { screwKeyRoom } from '../dish/seams.js';
import { filamentOf } from './filament.js';
import { gapOf } from './pack.js';
import { printSettings } from './print-settings.js';
import { and, fastening, places, seamSizes } from './fastening.js';
// The kit does not hold the repository's documents, so its texts say where this one is.
export const LARGE_PETALS = 'docs/PRINTING-LARGE-PETALS.md in the PETAL repository';
// Flat hub: highest point above the parabola, at the edge of the 30 mm center opening.
export const hubDeparture = (m) => (m.p.hubFlat ? hubFace(m.p, m.layout.n) - zAt(15, m.p) : 0);
// One sentence per screw size where a design uses both.
const bySize = (sizes, text) => and(sizes.map((s) => text(s, seamBolt({ seamBolt: s }))));
const M = (sizes) => and(sizes.map((s) => 'M' + s));
// How a seam is made, by its method. A short paragraph each.
function seamFit(m, f, method) {
  if (method === 5) {
    const screw = m.parts.find((x) => x.id === 'seam-screw');
    return `**Printed screws.** ${screw.installed} screws with an ${2 * SCREW.outer} mm thread turn straight into the petals${screw.printIncluded === false ? '. They are left out of this kit: use the ones you have' : `; the kit has ${screw.spares} spare`}. A cone under the knob sits in a cone in the petal and lines the two up, so nothing has to be measured. Print the screws lying on their flat side, solid, in ${filamentOf(screw, m.p).name}: standing up they are half as strong. If they turn too hard or wobble, change **Screw clearance** and print new screws. The petals stay as they are. A plain M4 × ${BUSH.bolt} bolt fits the same holes with the two bushes from FIT_TEST, M4-bush-seat in the cone and M4-bush-boss on the threaded end.`;
  }
  const sizes = seamSizes(f, [method]);
  return `**Bolts.** ${bySize(sizes, (s, B) => B.screw)} screws with a washer under the head and under the nut. Each nut lies loose on a flat seat. Hold it with a ${bySize(sizes, (s, B) => B.driver + ' mm')} wrench or nut driver and turn the screw from the other side.`;
}
// The petal roots and the hub mount. Where a design mixes through bolts and inserts, both are described, each with the
// numbers of its petals or holes.
const split = (h) => h.through > 0 && h.blind > 0;
const petals = (h, list) => (split(h) ? ` (${places('petal', list)})` : '');
const holes = (h, list) => (split(h) ? ` (${places('hole', list)})` : '');
const rootFit = (p, h) =>
  [
    h.through
      ? `Petal roots${petals(h, h.throughAt)} take M${h.size} through bolts: each root has a Ø${+(2 * rootHole({ ...p, rootThrough: 1 }).seatR).toFixed(1)} mm flat seat ${p.rootSeat ? 'spot-faced into the front; the head and washer stand above the reflecting face.' : 'recessed into the front so the head and washer sit below the reflecting face.'}`
      : '',
    h.blind
      ? `Petal roots${petals(h, h.blindAt)} take blind M${h.size} heat-set inserts, so the reflecting face above them stays closed.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');
const mountFit = (m, h) => {
  const p = m.p,
    seat = +(2 * mountHole({ ...p, mountThrough: 1 }).seatR).toFixed(1),
    mast = m.feed?.mast;
  return [
    h.through
      ? mast
        ? `The M${h.size} hub mount bolts${holes(h, h.throughAt)} pass fully through the hub and the ${mast.flange} mm mast foot on its front; the washers and nuts sit on top of the foot${p.mountSeat ? '' : `, and the Ø${seat} mm seats in the hub front under it stay empty`}.`
        : p.mountSeat
          ? `The M${h.size} hub mount bolts${holes(h, h.throughAt)} pass fully through; the washers and nuts sit on the hub front${p.hubFlat ? '' : ' on flat spot faces'}.`
          : `The M${h.size} hub mount bolts${holes(h, h.throughAt)} pass fully through, with Ø${seat} mm seats 5 mm deep in the hub front for the washers and nuts.`
      : '',
    h.blind ? `The hub mount${holes(h, h.blindAt)} uses blind M${h.size} heat-set inserts.` : '',
  ]
    .filter(Boolean)
    .join(' ');
};
function insertText(m, { roots, mounts }) {
  const p = m.p,
    sizes = [...new Set([...(roots.blind ? [roots.size] : []), ...(mounts.blind ? [mounts.size] : [])])];
  if (sizes.length)
    return `Insert pockets are ${sizes.map((s) => `Ø${insertPilot(p, s).toFixed(2)} × ${FASTENER[s].insert + 1} mm for short M${s} inserts, maximum ${FASTENER[s].insert} mm long`).join('; ')}, seated 0.5 mm below the entry. Insert pilot requirements depend on the exact insert and filament: verify the supplier specification and use an insert scrap before installation. Heat-set while supporting the boss, never by loading the RF face. Let it cool fully.`;
  const aiming = mountHardware(m).find((x) => x.item === 'mount heat-set insert');
  return `The petal roots and hub mount need no heat-set inserts${feedHardware(m).some((x) => /insert$/.test(x.item)) ? ' (the feed support has its own)' : ''}${aiming ? `; the aiming mount needs ${aiming.quantity} M${p.jointBolt} inserts` : ''}.`;
}
function rootAccess(p, h) {
  const blind = rootScrew({ ...p, rootThrough: 0 });
  return (
    (h.through
      ? `Root screws${petals(h, h.throughAt)} are M${h.size} × ${rootScrew({ ...p, rootThrough: 1 })} socket heads from the front, head and washer ${p.rootSeat ? 'on the spot face' : 'in the recessed seat'}, with a washer and nut on the hub rear face. `
      : '') +
    (h.blind
      ? `M${h.size} × ${blind} root screws${petals(h, h.blindAt)} go from the hub rear, with one 1 mm washer, into the petal inserts; nominal ${blind - 7} mm entry. `
      : '')
  );
}
const mountAccess = (m, h) => {
  const p = m.p,
    F = FASTENER[h.size];
  return (
    (h.through
      ? `The external mount keeps the clear 30 mm center hole and has ${split(h) ? h.through : 'four'} Ø${+(2 * mountHole({ ...p, mountThrough: 1 }).r).toFixed(2)} mm through bore${h.through > 1 ? 's' : ''}${holes(h, h.throughAt)} on a 60 mm bolt circle for M${h.size}. Put the heads behind the adapter and the washers and nuts ${m.feed?.mast ? `on top of the ${m.feed.mast.flange} mm mast foot, which these bolts also clamp to the hub` : p.mountSeat ? 'on the hub front' : `in the Ø${+(2 * mountHole({ ...p, mountThrough: 1 }).seatR).toFixed(1)} mm front seats (washers ${F.washer} mm OD or less)`}. Select screw length as ${mountScrew(m)} mm plus the adapter thickness, rounded up. Install front hardware before applying removable foil patches; keep bores and hardware accessible. `
      : '') +
    (h.blind
      ? `The external mount keeps a clear 30 mm center hole and ${split(h) ? h.blind : 'four'} blind M${h.size} insert${h.blind > 1 ? 's' : ''}${holes(h, h.blindAt)} on a 60 mm bolt circle; select mount screw length from the actual adapter stack, targeting ${F.insert - 2}–${F.insert - 1} mm entry. `
      : '')
  );
};
// The mount's own text knows one kind of hub fastener; it gets the one this design has.
export function mountText(m) {
  if (!m.mount) return '';
  const h = fastening(m).mounts,
    text = mountGuide({ ...m, p: { ...m.p, mountThrough: h.through ? 1 : 0 } });
  return split(h)
    ? `${text}\n\nThis hub mixes fasteners: mount ${places('hole', h.throughAt)} for through bolts, ${places('hole', h.blindAt)} for screws into inserts (M${h.size} × ${stockDown(12 + 1 + FASTENER[h.size].insert - 0.5)} with one 1 mm washer through the 12 mm cradle).`
    : text;
}
const CHOICES =
  'Some joints in this kit differ from the general setting. CONNECTIONS.csv lists every joint with its method, screw size and the petal variants that meet there; HARDWARE.csv has the quantities. Keep variant petals at their listed azimuths. Test each seam method and screw size with its own fit strips before printing the full kit.';
// Petal walls, and brims: what the 3MF plates set, or what to set without them, and how wide a brim may get.
const petalWalls = (m) =>
  printSettings(
    m.parts.find((x) => x.kind === 'panel'),
    m.p,
  ).walls;
function brimText(m) {
  const p = m.p,
    gap = gapOf(p),
    brims = m.parts.filter((x) => x.kind === 'panel').map((x) => printSettings(x, p).brim),
    brim = Math.max(...brims),
    wide = `${brim === 8 ? 'an' : 'a'} ${brim} mm brim`,
    who = brims.every(Boolean) ? 'the petals' : 'the tall petals (see the table in README.md)';
  return (
    (brim
      ? p.packPlates
        ? `The 3MF plates set ${wide} on ${who}; set the same if you slice the STL files. `
        : `Give ${who} ${wide} in your slicer. `
      : 'Petals this low need no brim if the first layer sticks well. ') +
    (p.packPlates
      ? `Packed parts stand ${gap} mm apart at every height${gap !== p.plateGap && p.plateGap !== undefined ? ` (the ${p.plateGap} mm you set, rounded up to the packing grid)` : ''}, so side-printed petals that lean the same way nest closely and the brims of two neighbors merge into one. Raise the gap between parts before you use a brim wider than ${gap} mm: it would run under the next part. `
      : '')
  );
}
// The steps at the table, for the joints this design has.
function assembly(m, f) {
  const p = m.p,
    screws = f.methods.includes(5),
    bolts = f.methods.includes(0),
    rings = m.layout.rows > 1,
    M = p.mountBolt,
    mast = m.feed?.mast,
    // the screw nearest the hub has the least room for a key, between the two flanges of its petal
    tight = screws && screwKeyRoom(m) < KEY_LEG,
    seat = Math.round((zAt(p.diameter / 2, p) + (p.rimBand ? p.rimLip : 0) - zAt(45, p)) / 5) * 5;
  const steps = [
    'Scrape the first-layer edge off the seam faces of every petal. The rest of the faces stays as printed.',
    ...(p.hubClamp
      ? [
          `Push the four M${M} bolts with washers through the cap from the front. Stand the cap, front down, in the middle of a table on a jar or box about ${seat} mm tall.${mast ? ' The mast comes later.' : ''}`,
          `Lay the ${rings ? 'petals of the inner ring' : 'petals'} face down around it, each nose on the rim of the cap.${rings ? ' Prop up their outer ends.' : ' Their rims lie on the table.'}`,
          'Put the plate over the bolts, pockets up, and turn a nut onto each one until it drops into its pocket. Leave everything loose: the petals must still move.',
        ]
      : [
          `${f.roots.through ? 'Push the root screws with their washers through the petals from the front; a strip of tape holds each one. ' : ''}Lay the ${rings ? 'petals of the inner ring' : 'petals'} face down on a soft, flat table.`,
          `Put the hub on them and start all root ${f.roots.through ? (f.roots.blind ? 'screws and nuts' : 'nuts') : 'screws'}. Leave them loose: the petals must still move.`,
        ]),
    [
      `At every seam ${rings ? 'of this ring ' : ''}start the fasteners by hand, the one at the outer end first.`,
      screws ? 'A printed screw goes in from the side with the cone and takes about three turns.' : '',
      bolts && screws ? 'Seams with plain holes take bolts and nuts.' : '',
    ]
      .filter(Boolean)
      .join(' '),
    ...(rings
      ? [
          `Slide in the petals of the next ring one by one, straight toward the center, and start their fasteners. ${p.staggerRings ? 'Each one bridges a seam of the ring inside it.' : ''}`.trim(),
        ]
      : []),
    'Run a fingertip along the front edge of each seam. The two faces should feel level. Shift the petals where they do not.',
    `Tighten the outer fasteners, then the inner ones, always the seam across from the last one next.${screws ? ` For printed screws hold a 6 mm hex key near its bend and turn with two fingers, about 1 N·m. A long lever breaks them.${tight ? ' The ones next to the hub have little room behind them: they need a key with a ball end.' : ''}` : ''}`,
    ...(p.hubClamp && m.mount
      ? [
          `Leave the dish face down and take the four nuts off again: the bolts now take the mount as well. Set the cradle over them, its ${p.mountSides === 2 ? 'cheeks' : 'cheek'} already fitted, and turn the nuts into the pockets in its back. A strip of tape over each keeps it there.${m.feed ? ' The small notch in the front of the hub has to point to the side, toward the cheek or away from it.' : ''}`,
        ]
      : []),
    p.hubClamp
      ? 'Turn the dish over and tighten the four bolts from the front: snug, about 0.5 N·m. The nuts cannot turn in their pockets.'
      : `Tighten the root screws. ${rootAccess(p, f.roots).trim()}`,
    ...(p.hubClamp
      ? m.mount
        ? []
        : [
            `To fix the dish to a stand of your own, lay it face down, take the nuts off, put the ends of the bolts through the stand and turn the nuts on behind it, each with a washer.${m.feed ? ' The small notch in the front of the hub has to point to the side, level.' : ''}`,
          ]
      : [mountAccess(m, f.mounts).trim()]),
    ...(p.hubClamp && mast ? ['The mast comes last: see The feed on its mast.'] : []),
    `After the first hot day tighten ${screws ? 'every screw' : 'everything'} once more. Printed plastic settles.`,
  ];
  return [
    steps.map((text, i) => `${i + 1}. ${text}`).join('\n'),
    `**To change one petal,** ${m.feed ? 'take off the leg that stands on it, ' : ''}${p.hubClamp ? 'undo the four bolts until the cap comes up by 4 mm' : 'take out its root screw'}, take out the fasteners of its seams and slide it outward.${rings ? ' An inner petal comes out only after the petals in front of it.' : ''}`,
    '**If a seam stays open,** do not force it. Screws close a wedge of about half a millimeter at the rim and a slight bow. A petal that is bent more, or a ring that does not close, is a matter of the printer: see Petal Z scale and FIT_TEST/SECTOR-GAUGE.md. A band around the rim does not close the seams either; it presses only on the outer ends.',
  ].join('\n\n');
}
export function guideSections(m) {
  const f = fastening(m);
  return [
    {
      title: 'New interface: print a test first',
      body:
        'PETAL uses integral flanges and one rear hub, interface revision ' +
        JOINT.revision +
        '. Do not mix older petals, saddles, caps or hubs with this kit. The first article is a geometric prototype, not a validated antenna or outdoor load-bearing structure. Start with ' +
        'the strips A and B of every kind of seam in FIT_TEST' +
        ' in their exported orientations. These are sections of the real petal, including both flange edges and a fastening station. They intentionally retain the petal width so the upper flange prints in the same orientation as the full part. They do not test full-length warping or the hub.',
    },
    {
      title: 'Materials and side printing',
      body:
        'Use dry PETG for an indoor fit article; use ASA for outdoor trials only with a controlled enclosure and a verified material profile. For long ASA, ASA-CF or ASA-GF petals run the chamber at the top of its range (50–65 °C) with a low part fan, dry the filament first, and print one of the longest petals alone before full plates (' +
        LARGE_PETALS +
        '). PLA can establish fit but is a poor choice for a warm, sunlit dish. Start with a 0.4 mm nozzle, 0.2 mm layers and ' +
        petalWalls(m) +
        ' walls of 0.45 mm on the petals, so that the shell and the flanges print as walls without infill between them; ' +
        (m.p.packPlates ? 'the 3MF plates already set these walls' : 'set these walls in your slicer') +
        '. Preview thin walls and use locally solid root bosses. Exported petals stand on their flat radial flange; the curved underside is sideways. ' +
        (m.layout.n <= 8
          ? 'A ramped inner end and a root boss that reaches the bed'
          : 'A full-depth gusset on the upper flange, a ramped inner end and a root boss that reaches the bed') +
        ' keep broad surfaces from printing in mid-air. The underside is a smooth curved shell by default; optional small tangent-plane facets add material without changing the RF face. ' +
        (m.p.rimBand
          ? `Each outer petal has a band behind its rim, square to the dish: a ${m.p.rimDepth} mm wall${['', ' alone', ' whose foot bends 90° toward the hub', ' whose foot bends 45° toward the hub'][m.p.rimBand]}${m.p.rimLip ? `, standing ${m.p.rimLip} mm above the reflecting face` : ''}. In the side print every layer ends in it instead of a free edge, so the tall rim edge does not flex when the nozzle turns there, and its end adds bed contact. Assembled, the bands form one frame around the dish. `
          : '') +
        (m.p.ribs
          ? `${[m.p.ribs & 1 ? `Low diamond-grid ribs (${m.p.ribHeight} mm, ${m.p.ribPitch} mm apart)` : '', m.p.ribs & 2 ? `a ${m.p.ringHeight} mm ring rib half way along each petal` : ''].filter(Boolean).join(' and ').replace(/^a /, 'A ')} stiffen the underside; their 45° sides print without supports. `
          : '') +
        (m.p.rimSupport
          ? ((q) =>
              q
                ? `Each outer petal prints with a breakaway rim support in the same file: ${m.p.supportStyle === 1 ? `a ${m.p.supportWall} mm rib square to the rim's front edge, following it and` : `a solid ${m.p.supportWall} mm wall${m.p.supportRibs ? ` with ${m.p.supportRibs} rib${m.p.supportRibs > 1 ? 's' : ''} square to it` : ''}`} standing ${m.p.supportGap} mm in front of the rim's front edge, joined to it by ${q.tines} tines (${m.p.tineHeight} mm tall, ${m.p.tineWidth} mm wide at the rim, at most ${m.p.tinePitch} mm apart along it). It holds the tall rim edge still when the nozzle turns there. Let the petal cool on the bed, then twist the wall away from the rim starting at the top; the tines break at the rim. Trim any nub flush with a sharp blade. It adds about ${(q.volume / 1000).toFixed(1)} cm³ per petal and is not part of the dish. `
                : '')(m.parts.find((p) => p.rimSupport)?.rimSupport)
          : '') +
        brimText(m) +
        'Avoid sequential-by-object printing unless the slicer confirms toolhead clearance. The upper flange and bores still require layer-preview inspection; pointed roofs reduce unsupported spans but are not a universal support-free guarantee. Use localized supports if your slicer/material requires them. ' +
        (m.p.hubClamp
          ? 'The plate and the cap of the hub print on their front faces, as exported.'
          : 'The hub prints flat, rear side down.'),
    },
    {
      title: 'What holds the dish',
      body: [
        f.summary,
        ...f.methods.map((k) => seamFit(m, f, k)),
        m.p.hubClamp
          ? `**Clamped hub.** Every petal has a hooked nose at its inner end. A plate behind and a cap in front hold all of them at once, drawn together by the four M${m.p.mountBolt} mount bolts. No screws and no inserts in the petals. Should you ever want them, the plate has the holes and each petal the pilot for an M${m.p.rootBolt} root screw with a heat-set insert.`
          : `**Screwed hub.** ${[rootFit(m.p, f.roots), mountFit(m, f.mounts), insertText(m, f)].join(' ')} The hub front is ${m.p.hubFlat ? 'flat, level with the petals at the hub corners and chamfered down to them along each edge' : 'curved, following the dish'}.`,
      ].join('\n\n'),
    },
    { title: 'Put the dish together', body: assembly(m, f) },
    {
      title: 'RF surface and accuracy',
      body: `Apply continuous conductive foil or a specified conductive coating; see REFLECTOR.md for preparation and source references. Keep flange seats and bores clean. Align before bridging seams with removable foil strips. The parabola focus is ${m.focal.toFixed(2)} mm from the extrapolated vertex, not from the hub back. Frequency does not move that geometric focus. Feed phase-center position, illumination, surface error and pointing determine RF performance. Mesh spacing is a geometric approximation too: reduce it for short wavelengths and measure the final coated dish. No calculated focal point or closed STL establishes measured gain.`,
    },
    {
      title: 'Inspection before a full article',
      body: `Record seam steps and dish profile before tightening, after tightening, at several elevations, and after thermal settling. A joint that fits a coupon does not prove a full petal will stay true. ${f.methods.includes(5) ? 'Check the cone, the thread and the root of the flange for white marks and cracks, and that the hex key turns freely.' : 'Check screw bearing on the flat seats, flange-root cracking, seat flatness and tool access on the test parts.'} Test repeated assembly and mark screws to reveal movement. Wind, water, UV, creep and transport loads are not qualified. Keep a foil-covered dish away from direct sunlight during handling because it can concentrate heat.`,
    },
    ...(m.mount ? [{ title: 'Aiming mount', body: mountText(m) }] : []),
    ...(m.feed ? [{ title: 'Feed support', body: feedGuide(m) }] : []),
    ...(m.p.connections ? [{ title: 'Connection choices', body: CHOICES }] : []),
  ];
}
export const guide = (m) =>
  '# PETAL ' +
  VERSION +
  ': print and assembly\n\n' +
  guideSections(m)
    .map((x) => '## ' + x.title + '\n\n' + x.body)
    .join('\n\n') +
  '\n';
