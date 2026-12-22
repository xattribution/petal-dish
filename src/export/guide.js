// The assembly guide's text (ASSEMBLY.md, and the text pages of ASSEMBLY.pdf). It describes the joints as they are built:
// every statement about a fastener comes from fastening(m), so a design whose joints differ reads right too.
import { mountHardware, mountGuide } from '../mount/mount.js';
import { VERSION } from '../core/version.js';
import { feedGuide } from '../feed/feed.js';
import { FASTENER, insertPilot, stockDown, clipStrain, JOINT, seamBolt, WEDGE, wedgeKey } from '../core/params.js';
import { zAt } from '../core/mesh.js';
import { rootHole, mountHole, hubFace } from '../dish/datums.js';
import { mountScrew, rootScrew } from '../dish/hardware.js';
import { wedgeLayout } from '../dish/wedge-key.js';
import { clipFilament, dishFilament, filamentOf } from './filament.js';
import { gapOf } from './pack.js';
import { printSettings } from './print-settings.js';
import { and, fastening, places, seamSizes } from './fastening.js';
// The kit does not hold the repository's documents, so its texts say where this one is.
export const LARGE_PETALS = 'docs/PRINTING-LARGE-PETALS.md in the PETAL repository';
// Flat hub: highest point above the parabola, at the edge of the 30 mm center opening.
export const hubDeparture = (m) => (m.p.hubFlat ? hubFace(m.p, m.layout.n) - zAt(15, m.p) : 0);
// Wedge-key seams (seamJoint 4): guide text shared by the single-method and mixed kits.
export const wedgeStats = (m) => m.wedgeCounts || { installed: 0, flipped: 0, thumb: 0, spares: 0, stations: 0 };
export const hasWedges = (m) => fastening(m).methods.includes(4);
const wedgeFit = (m) => {
  const L = wedgeLayout(),
    k = wedgeKey();
  return `Seams are held by tool-less wedge keys on the clip/lever stations: 5 mm flat walls with a ${WEDGE.slotU} × ${WEDGE.slotY} mm slot through both flanges (with a 90° gable on the slot's print-up side where the side print needs one) and a ${WEDGE.lug.depth} mm lug deepening each wall under the slot. A printed T-key (${k.u.toFixed(1)} × ${k.y.toFixed(1)} mm, ${WEDGE.clear} mm per side in the slot) goes through both slots from the upper (gusset) flange; its head bears on that flange inside the gusset window, and its tail stands beyond the bed-side flange with a window in it. A printed 1:${WEDGE.taper} wedge slides along the seam on the bed-side flange's outer face through that window: pushed in thin end first it draws the walls together, closing a gap of up to ${L.closes.toFixed(1)} mm with ${L.reserve.toFixed(1)} mm in reserve, and stays put because 1:${WEDGE.taper} (${((Math.atan(1 / WEDGE.taper) * 180) / Math.PI).toFixed(1)}°) is self-locking. A V-register lines the petals up: straight ridges on the upper flange's mating face (${WEDGE.ridge.h} mm high, ${WEDGE.ridge.flank}° flanks) sit in grooves in the bed-side face (${WEDGE.ridge.clear} mm per flank, a V bottom and a ${WEDGE.ridge.relief} mm mouth relief for first-layer flare), in segments between the stations, each level enough for the final petal to slide in radially. FIT_TEST has keys at three slot clearances, wedges at three tapers and three shims: see FIT_TEST/README.md and Wedge-key seams below.`;
};
const wedgeAccess = (m) => {
  const w = wedgeStats(m);
  return (
    "To fit a wedge key, push the key through both slots from the upper-flange side until its head sits on the flange inside the gusset window, then push the wedge, thin end first, through the window in the key's tail along the bed-side flange and press it finger-tight with the thumb on its pad. To release, push the wedge back out by its thin end, then pull the key. " +
    (w.thumb
      ? `${w.thumb} ring-junction ${w.thumb === 1 ? 'station has' : 'stations have'} no room for a wedge and ${w.thumb === 1 ? 'takes' : 'take'} the thumb-screw option: an M4 × 20 hex-head bolt through the printed drift keeper (head in its hex pocket, boss in the slots) with a washer and the printed Ø12 thumb nut (M4 nut pressed in) on the bed-side flange, turned finger-tight. `
      : '')
  );
};
export function wedgeGuide(m) {
  const w = wedgeStats(m),
    L = wedgeLayout();
  return [
    "Assembly. 1. Lay the petals face-down on a soft, flat surface, flanges up. Remove first-layer flare from the mating faces and the groove mouths only. 2. Bring each petal to its neighbor so the ridges on its upper flange drop into the grooves of the bed-side flange; slide outer petals in radially. 3. At every station push a key through both slots from the upper (gusset) flange, head into the window. 4. Push each wedge through the window in the key's tail, thin end first along the seam, and press it finger-tight with the thumb on its pad; do not hammer it. 5. Close the ring with the final petal sliding in radially: ridge and groove engage over its last few millimeters. Then fit its keys. 6. Tighten the seams in opposite pairs, working from the hub to the rim: re-press each wedge, then the ones on the seam opposite. Check the step across each seam with a straight edge as you go. 7. After a warm hold (a few hours in the sun, or 1 h at about 50 °C) re-press every wedge: printed plastic settles.",
    'Release. Push each wedge back out by its thin end (a fingernail or a coin on the tip), pull the key, and slide the petal out radially.',
    `Parts and materials. ${w.installed} stations take a key and a wedge${w.flipped ? ` (${w.flipped} of them go in end for end, as the assembly view shows, to clear a neighboring flange)` : ''}; the kit has ${w.spares} spare sets. Print keys and wedges in PETG, PCTG or ASA with at least four perimeters, not in a carbon-filled grade for the wedge: its taper face must slide and hold. All print as exported, without supports: the key lies on its side so the pull runs along the layers, the wedge prints flat, the drift keeper on its outer face, the thumb nut with its pocket up.`,
    `Same-slot alternatives. M4 × 20 hex-head bolt, washer and nut: the head goes into the printed drift keeper's hex pocket on the upper flange (the keeper's boss lines the slots up), the nut is pressed into the printed Ø12 thumb nut on the bed-side flange; finger-tight gives roughly 250–500 N with unlimited draw. ${w.thumb ? `It is required at the ${w.thumb} station${w.thumb === 1 ? '' : 's'} listed in HARDWARE.csv; t` : 'T'}he kit also prints two spare keepers and thumb nuts for any station on a badly warped petal. A 3.6 mm UV-stabilized cable tie through both slots and around both flange bottoms gives about 100–200 N; replace it yearly.`,
    `Limits. The wedge keys are not load-rated: the figures here are hand calculations (a 50–80 N thumb push gives roughly 70–165 N of clamp per station), not tests. They can draw out typical warp, a bow of up to about 1–1.5 mm along a seam (at most ${L.closes.toFixed(1)} mm at a station), and the register sets the step to about ±0.1 mm. They cannot fix waviness shorter than about 75 mm, a curled corner beyond the last station, or a ring that will not close because each petal's angle is off. Fix warp and angle errors at the printer first (Z-scale compensation, brim, enclosure; ${LARGE_PETALS}). Pulling a bow flat also stresses the shell and can move the reflecting surface: measure it.`,
  ].join('\n\n');
}
// One sentence per screw size where a design uses both.
const bySize = (sizes, text) => and(sizes.map((s) => text(s, seamBolt({ seamBolt: s }))));
const M = (sizes) => and(sizes.map((s) => 'M' + s));
// How the stations of one seam method are made and what to try on the fit strips.
function seamFit(m, f, method) {
  const p = m.p,
    sizes = seamSizes(f, [method]),
    several = f.methods.length > 1;
  switch (method) {
    case 0:
      return `Every seam bolt clamps between two flat seats square to the bolt, one on each flange (${bySize(sizes, (s, B) => `Ø${2 * B.seatR} mm for M${s}`)}); the nut is loose, not captured. Bores are ${bySize(sizes, (s, B) => `Ø${2 * B.holeR} mm for M${s}`)}. Test the real ${M(sizes)} hardware on the coupon before printing the whole dish.`;
    case 1:
      return `${several ? 'Some seams' : 'Seams'} are held by printed snap clips: solid blocks with a channel that snap straight up over both flange walls from behind. With clips the flange wall is a uniform 5 mm, one flat face per petal. Each clip jaw carries a ${p.clipDetent.toFixed(1)} mm cylindrical bump straight across its full width that clicks into a matching groove across each wall, cut slightly wider than the clip. Two low vertical ridges either side of the clip stop it sliding along the seam or twisting. The clips squeeze ${p.clipFit.toFixed(2)} mm per side, and they also line the two petals up. FIT_TEST has unique available squeeze settings: try each on the strips and set the squeeze to the one that snaps on firmly without whitening.`;
    case 2:
      return `Each ${several ? 'bolt-or-clip ' : ''}station takes either an ${M(sizes)} bolt (flat seats on both flanges, loose nut) or a printed snap clip (its bumps click into the grooves across the walls). FIT_TEST has unique available squeeze settings around the ${p.clipFit.toFixed(2)} mm squeeze: try them on the strips before printing the set.`;
    case 3:
      return `${several ? 'Some seams' : 'Seams'} are held by screwless seam levers at stations with 5 mm flat walls, bores (${bySize(sizes, (s, B) => `Ø${2 * B.holeR} mm for the M${s} lever set`)}) and guide ridges either side. A draw bar passes through both flanges; a keeper with a TPU spring sits on its neck behind the far flange; the lever's cam pulls the bar about 1.1 mm and goes over-center onto a flat when the handle flips down. Each station still has its bolt hole and clip window, so any station can take an ${M(sizes)} bolt or a clip instead.${m.boltStations ? ` ${m.boltStations} ring-junction stations have no room for a lever and take bolts.` : ''} Try one lever set on the seam strips first.`;
    default:
      return wedgeFit(m);
  }
}
function seamAccess(m, f, method) {
  const sizes = seamSizes(f, [method]),
    screws = `Use ${bySize(sizes, (s, B) => B.screw)} seam screws with a washer under the head and under the nut${method === 3 ? ' at the junction stations' : ''}. Each nut sits loose on a flat seat; hold it with a ${bySize(sizes, (s, B) => B.driver + ' mm')} nut driver or wrench and drive the screw from the other side. `,
    clip = `To fit a clip, push it straight up over both flanges from behind until both bumps click into the grooves; stop if it needs impact, cracks or whitens; adjust detent/squeeze and reprint. To remove one, spring one jaw outward with a flat screwdriver until its bump clears the groove, then pull the clip down. Clips hold the seam closed but do not clamp it like a bolt; ${method === 2 ? 'use bolts at stations that need a firm clamp. ' : 'for a firm clamp, regenerate with bolts or both. '}`;
  switch (method) {
    case 0:
      return screws;
    case 1:
      return clip;
    case 2:
      return screws + clip;
    case 3:
      return (
        (m.boltStations ? screws : '') +
        'To fit a seam lever, push the draw bar through both flange holes from the lever side, slide the keeper with its spring up onto the bar neck from behind the dish, push the lever slot onto the cross pin with the handle sticking straight out, then flip the handle down along the flange until it snaps over-center. Release in reverse. Levers hold the seam closed with spring preload; use bolts where a seam should be permanent. '
      );
    default:
      return wedgeAccess(m);
  }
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
  return `The petal roots and hub mount need no heat-set inserts${m.feed ? ' (the feed support has its own M3 inserts)' : ''}${aiming ? `; the aiming mount needs ${aiming.quantity} M${p.jointBolt} inserts` : ''}.`;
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
const clipPlates = (m) =>
  filamentOf({ kind: 'clip' }, m.p) !== dishFilament(m.p)
    ? `, not in the plastic of the dish${m.p.packPlates ? '; no plate holds both' : ''}`
    : ', like the dish. If the filament of your dish has fibers in it, print the clips apart, from their own file';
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
export function guideSections(m) {
  const f = fastening(m),
    has = (k) => f.methods.includes(k),
    [clips, levers, wedges] = [has(1) || has(2), has(3), has(4)];
  return [
    {
      title: 'New interface: print a test first',
      body:
        'PETAL uses integral flanges and one rear hub, interface revision ' +
        JOINT.revision +
        '. Do not mix older petals, saddles, caps or hubs with this kit. The first article is a geometric prototype, not a validated antenna or outdoor load-bearing structure. Start with ' +
        (m.connectionCounts
          ? 'one strip A and one strip B of every seam method and screw size in FIT_TEST'
          : 'two copies of FIT_TEST/seam-strip-print-two.stl') +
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
        (!m.p.seamJoint && m.layout.n <= 8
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
        'Avoid sequential-by-object printing unless the slicer confirms toolhead clearance. The upper flange, bores and clip recesses still require layer-preview inspection; pointed roofs reduce unsupported spans but are not a universal support-free guarantee. Use localized supports if your slicer/material requires them. Hub prints flat rear down.' +
        (levers
          ? ' Seam lever parts print as exported with no supports: the lever stands on its clamping flat, the bar lies flat so the shaft runs along the extrusion lines, the keeper prints back face down. Print levers, bars and keepers in ' +
            filamentOf({ kind: 'lever' }, m.p).name +
            ' and the springs in TPU 95A' +
            (m.p.packPlates ? '; each plate holds parts of one plastic only' : '') +
            '. Tune clamp force with the spring (TPU walls/infill), not the cam.'
          : '') +
        (wedges
          ? ' Wedge-key parts print as exported with no supports: the key on its side, the wedge flat, the drift keeper on its outer face, the thumb nut with its pocket up. Print them in PETG, PCTG or ASA, not a carbon-filled grade for the wedge.'
          : '') +
        (clips
          ? ' Seam clips print on their broad side, with the jaw profile in the layer plane. Print them in ' +
            clipFilament(m.p) +
            clipPlates(m) +
            '. A reinforced material is not automatically suitable for snaps. The strain budget is a user-supplied design limit, not a material certification. Qualify cycling, retention and warm creep on the coupons.'
          : ''),
    },
    {
      title: 'Fit and fasteners',
      body: `Remove first-layer flare only from mating edges; ${wedges ? 'the mating faces are flat apart from the V-register (ridges on the upper flange, grooves in the bed-side one).' : 'the mating faces are flat, with no keys.'} ${f.summary} ${f.methods.map((k) => seamFit(m, f, k)).join(' ')} ${rootFit(m.p, f.roots)} ${mountFit(m, f.mounts)} ${insertText(m, f)} The hub front is ${m.p.hubFlat ? 'flat, level with the petals at the hub corners and chamfered down to them along each edge' : 'curved, following the dish'}.${m.p.hubFlat ? ` It stands up to ${hubDeparture(m).toFixed(2)} mm above the parabola near the center opening, which sits in the feed\'s shadow; choose Curved if the hub area must follow the parabola.` : ''}`,
    },
    {
      title: 'Assembly without pulling in warp',
      body:
        (m.p.staggerRings && m.layout.rows > 1
          ? 'Adjacent rings are offset by half a petal, making three-panel junctions. Assemble the innermost ring loosely, then add outer segments one at a time, sliding radially inward. Each outer segment connects to two inner neighbors across paired polygon facets. Mating faces are flat: support the front profile in a jig and align both mating pads before snugging the screws. Do not bolt complete rings together under force. '
          : 'If petals are segmented, join each radial strip first using its integral cross-flanges. Then bring complete petals together by sliding radially inward from outside the rim. ') +
        'The flat mating faces meet as the edges approach. Keep all fasteners loose. The final petal also approaches radially; do not try to snap it into a closed ring from the front. Flat pads establish contact; bolts retain. Use a profile jig for repeatable alignment. Place the shape in a measured support jig, check seam steps, then lightly snug opposite seams in several passes. Install the rear hub after the petal ring closes freely. ' +
        (m.p.hubFloat
          ? `The hub has ${m.p.hubFloat} mm of extra clearance at its edges and root holes: snug every seam first so the petals set the surface, then tighten the root bolts. `
          : '') +
        'Never use bolts to bend a warped petal until its seam disappears' +
        (wedges ? ' (wedge keys may draw a small bow closed, within the limits under Wedge-key seams)' : '') +
        '. Reprint or correct the process if faces do not sit flat, pads do not seat or the final petal needs force. Full-length flanges increase stiffness but thermal shrinkage and accumulated print error still require measurement.',
    },
    {
      title: 'Hardware and access',
      body:
        f.methods.map((k) => seamAccess(m, f, k)).join('') +
        'Work from behind the dish, and verify tool access before fitting rods. ' +
        rootAccess(m.p, f.roots) +
        mountAccess(m, f.mounts) +
        'No qualified torque is specified: snug by hand and stop if plastic compresses, whitening appears, or a seam moves. Recheck after a warm hold; printed plastic creeps.',
    },
    {
      title: 'RF surface and accuracy',
      body: `Apply continuous conductive foil or a specified conductive coating; see REFLECTOR.md for preparation and source references. Keep flange seats, detent grooves, registers and bores clean. Align before bridging seams with removable foil strips. The parabola focus is ${m.focal.toFixed(2)} mm from the extrapolated vertex, not from the hub back. Frequency does not move that geometric focus. Feed phase-center position, illumination, surface error and pointing determine RF performance. Mesh spacing is a geometric approximation too: reduce it for short wavelengths and measure the final coated dish. No calculated focal point or closed STL establishes measured gain.`,
    },
    {
      title: 'Inspection before a full article',
      body: 'Record seam steps and dish profile before tightening, after tightening, at several elevations, and after thermal settling. A joint that fits a coupon does not prove a full petal will stay true. Check screw bearing on the flat seats, flange-root cracking, seat flatness and tool access on the test parts. Test repeated assembly and mark screws/rods to reveal movement. Wind, water, UV, creep and transport loads are not qualified. Keep a foil-covered dish away from direct sunlight during handling because it can concentrate heat.',
    },
    ...(clips
      ? [
          {
            title: 'Clip strain and material',
            body: `Estimated jaw strain ${(100 * clipStrain(m.p)).toFixed(2)}%, against your ${m.p.clipAllowableStrain}% budget. Material selection: ${['unfilled PETG', 'unfilled ASA', 'user-qualified material'][m.p.clipMaterial]}. This beam estimate does not model layer defects or fatigue. Start with fit and repeated-assembly coupons; do not use tensile elongation at break as a safe repeated-flexing limit.`,
          },
        ]
      : []),
    ...(wedges ? [{ title: 'Wedge-key seams', body: wedgeGuide(m) }] : []),
    ...(m.mount ? [{ title: 'Aiming mount', body: mountText(m) }] : []),
    ...(m.feed ? [{ title: 'Rod support', body: feedGuide(m) }] : []),
    ...(m.connectionCounts ? [{ title: 'Connection choices', body: CHOICES }] : []),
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
