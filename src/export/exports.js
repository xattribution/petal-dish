import { connectionCatalog, CONNECTION_METHODS } from '../core/connections.js';
import { affine, scenePoint } from '../core/scene.js';
import { mountHardware, mountGuide } from '../mount/mount.js';
import { instructionPDF } from './manual.js';
import { VERSION, BUILD_ID } from '../core/version.js';
import { feedManifest, feedGuide, rodCSV, feedHardwareCSV } from '../feed/feed.js';
import { zip } from './zip.js';
import {
  FASTENER,
  insertPilot,
  stockDown,
  clipStrain,
  JOINT,
  usesClips,
  usesLevers,
  usesWedges,
  seamBolt,
  WEDGE,
  wedgeKey,
} from '../core/params.js';
import { binarySTL, volume, packedPlateMesh, zAt } from '../core/mesh.js';
import { rootHole, mountHole, hubFace } from '../dish/datums.js';
import { connectionCoupon, sectorGauge } from '../dish/coupons.js';
import { hardwareSchedule, mountScrew } from '../dish/hardware.js';
import { wedgeLayout } from '../dish/wedge-key.js';
import { PACK } from './pack.js';
import { configInfo } from '../core/config.js';
// Flat hub: highest point above the parabola, at the edge of the 30 mm center opening.
const hubDeparture = (m) => (m.p.hubFlat ? hubFace(m.p, m.layout.n) - zAt(15, m.p) : 0);
const SEAM_MODES = ['bolts', 'snap clips', 'bolts or snap clips', 'seam levers', 'wedge keys'];
// Wedge-key seams (seamJoint 4): guide text shared by the single-method and mixed kits.
const wedgeStats = (m) => m.wedgeCounts || { installed: 0, flipped: 0, thumb: 0, spares: 0, stations: 0 };
const hasWedges = (m) => usesWedges(m.p) || Boolean(m.connectionCounts?.wedge || m.connectionCounts?.thumb);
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
    "Assembly. 1. Lay the petals face-down on a soft, flat surface, flanges up. Remove first-layer flare from the mating faces and the groove mouths only. 2. Bring each petal to its neighbour so the ridges on its upper flange drop into the grooves of the bed-side flange; slide outer petals in radially. 3. At every station push a key through both slots from the upper (gusset) flange, head into the window. 4. Push each wedge through the window in the key's tail, thin end first along the seam, and press it finger-tight with the thumb on its pad; do not hammer it. 5. Close the ring with the final petal sliding in radially: ridge and groove engage over its last few millimetres. Then fit its keys. 6. Tighten the seams in opposite pairs, working from the hub to the rim: re-press each wedge, then the ones on the seam opposite. Check the step across each seam with a straight edge as you go. 7. After a warm hold (a few hours in the sun, or 1 h at about 50 °C) re-press every wedge: printed plastic settles.",
    'Release. Push each wedge back out by its thin end (a fingernail or a coin on the tip), pull the key, and slide the petal out radially.',
    `Parts and materials. ${w.installed} stations take a key and a wedge${w.flipped ? ` (${w.flipped} of them go in end for end, as the assembly view shows, to clear a neighbouring flange)` : ''}; the kit has ${w.spares} spare sets. Print keys and wedges in PETG, PCTG or ASA with at least four perimeters, not in a carbon-filled grade for the wedge: its taper face must slide and hold. All print as exported, without supports: the key lies on its side so the pull runs along the layers, the wedge prints flat, the drift keeper on its outer face, the thumb nut with its pocket up.`,
    `Same-slot alternatives. M4 × 20 hex-head bolt, washer and nut: the head goes into the printed drift keeper's hex pocket on the upper flange (the keeper's boss lines the slots up), the nut is pressed into the printed Ø12 thumb nut on the bed-side flange; finger-tight gives roughly 250–500 N with unlimited draw. ${w.thumb ? `It is required at the ${w.thumb} station${w.thumb === 1 ? '' : 's'} listed in HARDWARE.csv; t` : 'T'}he kit also prints two spare keepers and thumb nuts for any station on a badly warped petal. A 3.6 mm UV-stabilised cable tie through both slots and around both flange bottoms gives about 100–200 N; replace it yearly.`,
    `Limits. The wedge keys are not load-rated: the figures here are hand calculations (a 50–80 N thumb push gives roughly 70–165 N of clamp per station), not tests. They can draw out typical warp, a bow of up to about 1–1.5 mm along a seam (at most ${L.closes.toFixed(1)} mm at a station), and the register sets the step to about ±0.1 mm. They cannot fix waviness shorter than about 75 mm, a curled corner beyond the last station, or a ring that will not close because each petal's angle is off. Fix warp and angle errors at the printer first (Z-scale compensation, brim, enclosure; docs/PRINTING-LARGE-PETALS.md). Pulling a bow flat also stresses the shell and can move the reflecting surface: measure it.`,
  ].join('\n\n');
}
// FIT_TEST procedure for wedge keys (from the joint study).
const wedgeFitTest =
  "Wedge keys: FIT_TEST has keys at 0.15, 0.20 and 0.25 mm slot clearance per side, wedges at 1:10, 1:12 and 1:15 (and a 1:12 wedge with click bumps), and shims 0.5, 1.0 and 1.5 mm thick (1, 2 and 3 notches). Print keys on their side and wedges and shims flat, as exported. 1. Hand fit: use the loosest key that does not rattle; it must pass both slots by hand. 2. Draw: put the 1.0 mm shim between the mating faces at the far end of the strips and push the 1:12 wedge by thumb; the gap at the station should close to 0.1 mm or less (feeler gauge). 3. Clamp: pull the wedge back out with a luggage scale; the clamp is about the back-out force / 0.3. 4. Step: across the faces at the station, 0.1 mm or less. 5. Self-locking: tap the strips 20 times, then hold them clamped for 1 h at 55 °C; the wedge should creep 0.5 mm or less. 6. Cycles: 20 assemblies without whitening or cracks. The kit's keys and wedges are 0.20 mm and 1:12; if another clearance or taper passes better, print that FIT_TEST part in the station quantity instead.\n";

export function scadSource(m, kernel) {
  const serial = (mesh) => JSON.stringify(mesh.v.map((v) => v.map((x) => +x.toFixed(6))));
  const config = configInfo(m);
  let text =
    '// PETAL geometry snapshot. Regenerate in PETAL after changing dimensions.\n// Configuration ' +
    config.id +
    ' · load this code in PETAL to rebuild it: ' +
    config.code +
    '\n// Parameters: ' +
    JSON.stringify(m.p) +
    '\npart = "assembly"; // [assembly,' +
    m.parts.map((p) => p.id).join(',') +
    ']\nprinting = true;\n';
  m.parts.forEach((p, i) => {
    text += `module assembly_${i}(){polyhedron(points=${serial(p.mesh)},faces=${JSON.stringify(p.mesh.f.map((f) => [...f].reverse()))},convexity=20); }\n`;
    text += `module print_${i}(){polyhedron(points=${serial(p.output)},faces=${JSON.stringify(p.output.f.map((f) => [...f].reverse()))},convexity=20); }\n`;
    text += `if(part=="${p.id}"){if(printing)print_${i}();else assembly_${i}();}\n`;
  });
  text += 'if(part=="assembly"){\n';
  for (const inst of m.instances)
    text += `multmatrix(${JSON.stringify([...affine((q) => scenePoint(m, inst, q)), [0, 0, 0, 1]])})assembly_${m.parts.indexOf(inst.part)}();\n`;
  return text + '}\n';
}

export function reflectorGuide(m) {
  return `# Reflector surface and RF setup

PETAL prints a support structure. The frequency, feed, conductive finish and mount determine whether the assembled system works as an antenna. There is no measured gain or RF rating for this design.

## Recommended first article: a continuous foil face

Use a thin aluminum foil tape whose adhesive is explicitly conductive, for example 3M 1170. 3M 1181 copper foil tape is another conductive-adhesive option, but copper adds more mass. These are examples of material construction, not qualified PETAL finishes or outdoor lifetime guarantees. Ordinary HVAC tape may have insulating adhesive; overlapping it does not guarantee electrical contact between strips.

Sources: https://www.3m.com/3M/en_US/p/d/b5005158003/ and https://www.3m.com/3M/en_US/p/d/b5005158005/

1. Print an adhesion/coating scrap from the actual filament. Check the tape and any primer after a warm hold and gentle peel. Do not assume adhesion to an injection-molded plastic transfers to a printed surface.
2. Dry-fit, mark and measure the uncoated assembly. Complete heat-setting before applying the conductive finish. Lightly remove burrs; do not sand the parabola into a different shape.
3. Apply narrow strips to each front petal, burnishing gently from the center outward. Start around 10–20 mm strip width and reduce it where compound curvature causes wrinkles. Avoid stretching foil tight across gaps or unsupported holes. Keep overlaps small and consistent; record their height if operating at short wavelengths.
4. Mask flange datums, bearing faces and bores. Cover the central hub front with the same finish. Do not bridge a pocket with foil that a screw will tear during service.
5. Assemble and align first. Bridge seams with removable strips afterward, without pulling petals together. Remove these strips before disassembly. Do not use a continuous skin as an alignment clamp.
6. With power disconnected, check foil-to-foil continuity across strips, hub and seams at many points. Compare against the meter’s shorted-lead baseline; intermittent or unexpectedly high resistance needs investigation. DC continuity is a useful workmanship check, not proof of RF efficiency.
7. Recheck surface shape, adhesion and continuity after thermal cycling and repeated assembly. Corrosion, water ingress and differential expansion require an outdoor finishing plan. Do not assume a generic clearcoat is RF-neutral or compatible with the tape. Keep a specular foil-covered dish pointed away from the Sun during handling; concentrated sunlight near the focus can heat the feed or fixture.

## Conductive paints

A specified silver or silver-coated-copper conductive coating is an alternative when foil wrinkles are unacceptable. Examples are MG Chemicals 842AR and 843AR. They are designed as conductive shielding coatings; that does not establish antenna-reflector performance on PETAL. Follow the current technical data and safety sheets, verify dry-film thickness and sheet resistance, and test solvent/primer compatibility on the actual ASA, ABS or PCTG print. Solvent attack, shrinkage and poor adhesion can ruin surface accuracy. Metallic-looking craft paint, ordinary graphite paint and carbon-filled filament are not automatically suitable low-loss reflectors.

Sources: https://mgchemicals.com/products/conductive-paint/conductive-acrylic-paints/silver-conductive-paint/ and https://mgchemicals.com/products/conductive-paint/conductive-acrylic-paint/copper-conductive-paint/

## Perforations and mesh

This version has no perforation mode. Conductive mesh must be chosen for the intended wavelength; openings, wire size, conductivity and surface accuracy all matter. Do not equate percent open area with gain loss. A continuous foil covering over printed holes needs support against sagging and will largely block airflow. Reference: https://www.gmrt.ncra.tifr.res.in/doc/WEBLF/LFRA/node173.html

## Feed and alignment

This configuration has focal length ${m.focal.toFixed(2)} mm from the parabola vertex, dish depth ${m.depth.toFixed(2)} mm, and rim half-angle ${((2 * Math.atan(1 / (4 * m.p.fd)) * 180) / Math.PI).toFixed(2)} degrees as seen from the focus. The vertex is the extrapolated center of the parabola, not the rear hub surface or rim plane. Place the feed phase center at the focus and match its illumination to that rim angle. Provide rigid, adjustable axial/lateral positioning and polarization adjustment. Route and strain-relieve the cable so it cannot move the feed. ${m.feed ? 'Support parts and rod cuts are included; see FEED-SUPPORT.md. The RF feed and its specific adapter remain separate.' : 'Enable the optional rod support to generate mounting parts and rod cuts. The RF feed is not supplied.'}

Choose an operating band before setting surface tolerances. As an engineering starting budget, allocate no more than wavelength/50 RMS to structural/assembly error, then account separately for finish, feed and pointing. This is a proposed test criterion, not a verified capability. Use the shortest wavelength in a band. Measure at several azimuths and elevations; systematic seam steps and defocus need attention beyond a single RMS number.

Check feed return loss if equipment is available, but also compare received level and beam pattern against a known reference with fixed polarization, cable, receiver gain and geometry. Good impedance matching alone does not prove reflector gain. Use a suitable far-field range or a properly characterized near-field method, rather than a nearby transmitter of unknown geometry. RF background: https://www.cv.nrao.edu/~sransom/web/Ch3.html

## Material references

ASA: outdoor UV/temperature suitability, with significant warping risk unless the printer environment is controlled: https://help.prusa3d.com/article/asa_1809
PCTG: manufacturer-specific material data; heat-distortion temperature is not a continuous precision-service limit: https://fiberlogy.com/en/fiberlogy-filaments/pctg/
Inserts and plastic creep: https://www.spirol.com/resources/white-papers/how-to-properly-mate-compression-limiters-and-threaded-inserts-in-plastic-assemblies/
`;
}
export function manifest(m) {
  return {
    configuration: configInfo(m),
    connections: connectionCatalog(m),
    print_selection: m.p.printSelection || {},
    generator: 'PETAL ' + VERSION + ' prototype',
    build: BUILD_ID,
    units: 'mm',
    interface_revision: JOINT.revision,
    parameters: m.p,
    segmentation: m.layout,
    ring_phases_degrees: m.ringPhases.map((a) => (a * 180) / Math.PI),
    root_fasteners: `M${m.p.rootBolt} ${m.p.rootThrough ? 'through bolts and nuts' : 'blind inserts'}`,
    mount_fasteners: m.p.mountThrough
      ? `M${m.p.mountBolt} through / Ø${+(2 * mountHole(m.p).r).toFixed(2)}`
      : `M${m.p.mountBolt} blind inserts`,
    hub_front: m.p.hubFlat ? 'flat' : 'curved',
    flat_hub_departure_mm: hubDeparture(m),
    manual_packing: !!m.manualPacking,
    plate_packing: m.p.packPlates
      ? { clearance_mm: m.p.plateGap ?? PACK.gap, height_band_mm: PACK.band, plates: m.plates.length }
      : null,
    rim_support: m.p.rimSupport
      ? {
          shape: m.p.supportStyle === 1 ? 'lip rib' : 'wall',
          wall_mm: m.p.supportWall,
          lean_degrees: m.p.supportLean,
          ribs: m.p.supportRibs,
          gap_mm: m.p.supportGap,
          tine_height_mm: m.p.tineHeight,
          tine_width_mm: m.p.tineWidth,
          tine_pitch_max_mm: m.p.tinePitch,
          print_only: true,
        }
      : null,
    focus_mm: m.focal,
    depth_mm: m.depth,
    center_hole_mm: 30,
    mount_bcd_mm: 60,
    mount: m.mount || { enabled: false },
    seam_fastening:
      m.connectionCounts && seamMethods(m).length > 1 ? 'mixed' : SEAM_MODES[seamMethods(m)[0] ?? m.p.seamJoint],
    seam_methods: m.connectionCounts
      ? Object.fromEntries(
          seamMethods(m).map((k) => [
            SEAM_MODES[k],
            connectionCatalog(m).filter((j) => (j.family === 'radial' || j.family === 'ring') && j.method === k).length,
          ]),
        )
      : null,
    seam_bolt: m.p.seamJoint === 1 || m.p.seamJoint === 4 ? null : 'M' + m.p.seamBolt,
    wedge_keys: hasWedges(m)
      ? ((w) => ({
          slot_mm: [WEDGE.slotU, WEDGE.slotY],
          key_mm: [wedgeKey().u, wedgeKey().y],
          taper: '1:' + WEDGE.taper,
          closes_gap_mm: +wedgeLayout().closes.toFixed(2),
          reserve_mm: +wedgeLayout().reserve.toFixed(2),
          register: { ridge_mm: WEDGE.ridge.h, flank_deg: WEDGE.ridge.flank, clearance_mm: WEDGE.ridge.clear },
          installed: w.installed,
          spares: w.spares,
          end_for_end: w.flipped,
          thumb_screw_stations: w.thumb,
        }))(wedgeStats(m))
      : null,
    seam_levers: m.parts.some((p) => p.id.startsWith('seam-lever-lever'))
      ? {
          source: 'cad/seam-lever.scad',
          hole_mm: m.parts.find((p) => p.id.startsWith('seam-lever-lever'))?.spec.hole_d,
          installed: m.parts.find((p) => p.id.startsWith('seam-lever-lever'))?.installed,
          spares: m.parts.find((p) => p.id.startsWith('seam-lever-lever'))?.spares,
          bolt_stations: m.boltStations || 0,
        }
      : null,
    clip: m.parts.some((p) => p.kind === 'clip')
      ? {
          material: ['unfilled PETG', 'unfilled ASA', 'user-qualified'][m.p.clipMaterial],
          estimated_strain_percent: 100 * clipStrain(m.p),
          budget_percent: m.p.clipAllowableStrain,
          installed: m.parts.find((p) => p.kind === 'clip').installed,
          spares: m.parts.find((p) => p.kind === 'clip').spares,
        }
      : null,
    hardware: [...hardwareSchedule(m), ...mountHardware(m)],
    feed_support: feedManifest(m),
    parts: m.parts.map((p) => ({
      file: p.id + '_qty-' + p.qty + '.stl',
      print_included: p.printIncluded !== false,
      quantity: p.qty,
      installed: p.installed ?? p.qty,
      spares: p.spares || 0,
      dimensions_mm: p.dim,
      volume_cm3: volume(p.mesh) / 1000,
      ...(p.rimSupport ? { rim_support: { tines: p.rimSupport.tines, volume_cm3: p.rimSupport.volume / 1000 } } : {}),
      orientation: p.kind === 'panel' ? 'flat radial flange down' : 'use exported orientation',
      ...(p.spec?.material ? { material: p.spec.material } : {}),
      bed_rotation_degrees: p.bedRotation,
    })),
    packed_plates: m.plates.map((p) =>
      p.placements.map((x) => ({ copy: x.copy, part: x.part.id, yaw: x.yaw, x: x.x, y: x.y })),
    ),
    limitations: [
      'Unprinted engineering prototype; no load or RF rating.',
      'Regenerate the complete kit; incompatible with earlier dish joints and hubs.',
      'Packing uses geometry bounds; add at most 3 mm brims between parts or disable packing.',
      'Facets approximate only the underside; RF face remains a tessellated parabola.',
    ],
  };
}
// Seam methods actually used in a model, most common first (overrides can mix them).
export function seamMethods(m) {
  if (!m.connectionCounts) return [m.p.seamJoint];
  const n = new Map();
  for (const j of connectionCatalog(m))
    if (j.family === 'radial' || j.family === 'ring') n.set(j.method, (n.get(j.method) || 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([k]) => k);
}
export function guideSections(m) {
  if (m.connectionCounts) {
    // Write the guide around the most common method (bolts + clips together read as "Both"), then add the fastening steps
    // of every other method the overrides bring in, so levers or clips from an override are never left without instructions.
    const used = seamMethods(m),
      primary = used.includes(0) && used.includes(1) ? 2 : used[0],
      covered = new Set(primary === 2 ? [0, 1, 2] : [primary]);
    const base = guideSections({ ...m, connectionCounts: null, p: { ...m.p, seamJoint: primary } }),
      extra = used
        .filter((k) => !covered.has(k))
        .map((k) => {
          const s = guideSections({ ...m, connectionCounts: null, p: { ...m.p, seamJoint: k } }).find(
            (x) => x.title === 'Hardware and access',
          );
          return { title: 'Also in this kit: ' + CONNECTION_METHODS[k], body: s.body };
        });
    const wedge =
      hasWedges(m) && !base.some((s) => s.title === 'Wedge-key seams')
        ? [{ title: 'Wedge-key seams', body: wedgeFit(m) + ' ' + wedgeAccess(m) + '\n\n' + wedgeGuide(m) }]
        : [];
    return base.concat(extra, wedge, [
      {
        title: 'Connection choices',
        body:
          'This kit has connection overrides. CONNECTIONS.csv identifies each joint, method, hardware size and matching print variant. HARDWARE.csv lists the actual quantities. Keep variant petals at their listed azimuths. Use M' +
          m.p.rootBolt +
          ' root and M' +
          m.p.mountBolt +
          ' mount bolts: through bolts where selected, short inserts only in the selected blind pilots. Test each selected seam method and hardware size before printing the full kit.',
      },
    ]);
  }
  return [
    {
      title: 'New interface · print a test first',
      body:
        'PETAL uses integral flanges and one rear hub, interface revision ' +
        JOINT.revision +
        '. Do not mix older petals, saddles, caps or hubs with this kit. The first article is a geometric prototype, not a validated antenna or outdoor load-bearing structure. Start with two copies of FIT_TEST/seam-strip-print-two.stl in their exported orientations. These are sections of the real petal, including both flange edges and a fastening station. They intentionally retain the petal width so the upper flange prints in the same orientation as the full part. They do not test full-length warping or the hub.',
    },
    {
      title: 'Materials and side printing',
      body:
        'Use dry PETG for an indoor fit article; use ASA for outdoor trials only with a controlled enclosure and a verified material profile. For long ASA, ASA-CF or ASA-GF petals run the chamber at the top of its range (50–65 °C) with a low part fan, dry the filament first, and print one of the longest petals alone before full plates (docs/PRINTING-LARGE-PETALS.md). PLA can establish fit but is a poor choice for a warm, sunlit dish. Start with a 0.4 mm nozzle, 0.2 mm layers and at least four perimeters; preview thin walls and use locally solid flange pads and root bosses. Exported petals stand on their flat radial flange; the curved underside is sideways. A full-depth upper-flange gusset, ramped inner end and bed-connected root boss reduce broad unsupported projections. The underside is a smooth curved shell by default; optional small tangent-plane facets add material without changing the RF face. ' +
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
        'Add a 3–6 mm brim for full petals and check adhesion. Packed copies keep ' +
        (m.p.plateGap ?? 6) +
        ' mm apart at every height, so side-printed petals that lean the same way nest closely; at the bed the gap is also ' +
        (m.p.plateGap ?? 6) +
        ' mm, so brims wider than ' +
        (m.p.plateGap ?? 6) / 2 +
        ' mm merge with their neighbors. Tall ASA petals hold better with a wider brim: raise the gap between parts in Print, or let the brims merge. Avoid sequential-by-object printing unless the slicer confirms toolhead clearance. The upper flange, bores and clip recesses still require layer-preview inspection; pointed roofs reduce unsupported spans but are not a universal support-free guarantee. Use localized supports if your slicer/material requires them. Hub prints flat rear down.' +
        (usesLevers(m.p)
          ? ' Seam lever parts print as exported with no supports: the lever stands on its clamping flat, the bar lies flat so the shaft runs along the extrusion lines, the keeper prints back face down. Print levers, bars and keepers in PCTG or PETG and the springs in TPU 95A; the springs are packed on their own plate. Tune clamp force with the spring (TPU walls/infill), not the cam.'
          : '') +
        (usesWedges(m.p)
          ? ' Wedge-key parts print as exported with no supports: the key on its side, the wedge flat, the drift keeper on its outer face, the thumb nut with its pocket up. Print them in PETG, PCTG or ASA, not a carbon-filled grade for the wedge.'
          : '') +
        (usesClips(m.p)
          ? ' Seam clips print on their broad side, with the jaw profile in the layer plane. Use the selected unfilled clip material or a material qualified for repeated flexing, separately from the rigid dish/mount material. A reinforced material is not automatically suitable for snaps. The strain budget is a user-supplied design limit, not a material certification. Qualify cycling, retention and warm creep on the coupons.'
          : ''),
    },
    {
      title: 'Fit and fasteners',
      body: ((B) =>
        `Remove first-layer flare only from mating edges; ${usesWedges(m.p) ? 'the mating faces are flat apart from the V-register (ridges on the upper flange, grooves in the bed-side one).' : 'the mating faces are flat, with no keys.'} ${[`Every seam bolt clamps between two flat Ø${2 * B.seatR} mm seats square to the bolt, one on each flange; the nut is loose, not captured. Bores are Ø${2 * B.holeR} mm for M${m.p.seamBolt}. Test the real M${m.p.seamBolt} hardware on the coupon before printing the whole dish.`, `Seams are held by printed snap clips: solid blocks with a channel that snap straight up over both flange walls from behind. With clips the flange wall is a uniform 5 mm, one flat face per petal. Each clip jaw carries a ${m.p.clipDetent.toFixed(1)} mm cylindrical bump straight across its full width that clicks into a matching groove across each wall, cut slightly wider than the clip. Two low vertical ridges either side of the clip stop it sliding along the seam or twisting. The clips squeeze ${m.p.clipFit.toFixed(2)} mm per side, and they also line the two petals up. FIT_TEST has unique available squeeze settings: try each on the strips and set the squeeze to the one that snaps on firmly without whitening.`, `Each station takes either an M${m.p.seamBolt} bolt (flat seats on both flanges, loose nut) or a printed snap clip (its bumps click into the grooves across the walls). FIT_TEST has unique available squeeze settings around the ${m.p.clipFit.toFixed(2)} mm squeeze: try them on the strips before printing the set.`, `Seams are held by screwless seam levers (cad/seam-lever.scad) on the Both-style stations: 5 mm flat walls, Ø${2 * B.holeR} mm bores for the M${m.p.seamBolt} lever set, and guide ridges either side. A draw bar passes through both flanges; a keeper with a TPU spring sits on its neck behind the far flange; the lever's cam pulls the bar about 1.1 mm and goes over-center onto a flat when the handle flips down. Each station still has its bolt hole and clip window, so any station can take an M${m.p.seamBolt} bolt or a clip instead.${m.boltStations ? ` ${m.boltStations} ring-junction stations have no room for a lever and take bolts.` : ''} Try one lever set on the seam strips first.`, wedgeFit(m)][m.p.seamJoint]} ${m.p.rootThrough ? `Petal roots take M${m.p.rootBolt} through bolts: each root has a Ø${+(2 * rootHole(m.p).seatR).toFixed(1)} mm flat seat ${m.p.rootSeat ? 'spot-faced into the front; the head and washer stand above the reflecting face.' : 'recessed into the front so the head and washer sit below the reflecting face.'}` : 'Petal roots take blind heat-set inserts, so the reflecting face above them stays closed.'} ${m.p.mountThrough ? (m.p.mountSeat ? `The M${m.p.mountBolt} hub mount bolts pass fully through; the washers and nuts sit on the hub front${m.p.hubFlat ? '' : ' on flat spot faces'}.` : `The M${m.p.mountBolt} hub mount bolts pass fully through, with Ø${+(2 * mountHole(m.p).seatR).toFixed(1)} mm seats 5 mm deep in the hub front for the washers and nuts.`) : `The hub mount uses blind M${m.p.mountBolt} heat-set inserts.`} ${m.p.rootThrough && m.p.mountThrough ? `The petal roots and hub mount need no heat-set inserts${[m.feed ? ' (the feed support has its own M3 inserts)' : '', m.p.mountMode ? `; the split aiming mount needs ${m.p.mountSides === 2 ? 'fourteen' : 'seven'} M${m.p.jointBolt} inserts` : ''].join('')}.` : `Insert pockets are ${[...new Set([...(m.p.rootThrough ? [] : [m.p.rootBolt]), ...(m.p.mountThrough ? [] : [m.p.mountBolt])])].map((s) => `Ø${insertPilot(m.p, s).toFixed(2)} × ${FASTENER[s].insert + 1} mm for short M${s} inserts, maximum ${FASTENER[s].insert} mm long`).join('; ')}, seated 0.5 mm below the entry. Insert pilot requirements depend on the exact insert and filament: verify the supplier specification and use an insert scrap before installation. Heat-set while supporting the boss, never by loading the RF face. Let it cool fully.`} The hub front is ${m.p.hubFlat ? 'flat, level with the petals at the hub corners and chamfered down to them along each edge' : 'curved, following the dish'}.${m.p.hubFlat ? ` It stands up to ${hubDeparture(m).toFixed(2)} mm above the parabola near the center opening, which sits in the feed's shadow; choose Curved if the hub area must follow the parabola.` : ''}`)(
        seamBolt(m.p),
      ),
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
        (usesWedges(m.p) ? ' (wedge keys may draw a small bow closed, within the limits under Wedge-key seams)' : '') +
        '. Reprint or correct the process if faces do not sit flat, pads do not seat or the final petal needs force. Full-length flanges increase stiffness but thermal shrinkage and accumulated print error still require measurement.',
    },
    {
      title: 'Hardware and access',
      body:
        (m.p.seamJoint === 0 || m.p.seamJoint === 2 || m.boltStations
          ? `Use ${seamBolt(m.p).screw} seam screws with a washer under the head and under the nut${m.p.seamJoint === 3 ? ' at the junction stations' : ''}. Each nut sits loose on a flat seat; hold it with a ${seamBolt(m.p).driver} mm nut driver or wrench and drive the screw from the other side. `
          : '') +
        (usesLevers(m.p)
          ? 'To fit a seam lever, push the draw bar through both flange holes from the lever side, slide the keeper with its spring up onto the bar neck from behind the dish, push the lever slot onto the cross pin with the handle sticking straight out, then flip the handle down along the flange until it snaps over-center. Release in reverse. Levers hold the seam closed with spring preload; use bolts where a seam should be permanent. '
          : '') +
        (usesClips(m.p)
          ? 'To fit a clip, push it straight up over both flanges from behind until both bumps click into the grooves; stop if it needs impact, cracks or whitens; adjust detent/squeeze and reprint. To remove one, spring one jaw outward with a flat screwdriver until its bump clears the groove, then pull the clip down. Clips hold the seam closed but do not clamp it like a bolt; ' +
            (m.p.seamJoint === 2
              ? 'use bolts at stations that need a firm clamp. '
              : 'for a firm clamp, regenerate with bolts or both. ')
          : '') +
        (usesWedges(m.p) ? wedgeAccess(m) : '') +
        'Work from behind the dish, and verify tool access before fitting rods. ' +
        (m.p.rootThrough
          ? `Root screws are ${hardwareSchedule({ ...m, connectionCounts: null }).find((h) => h.item === 'root screw').spec}s from the front, head and washer ${m.p.rootSeat ? 'on the spot face' : 'in the recessed seat'}, with a washer and nut on the hub rear face. `
          : `M${m.p.rootBolt} × ${stockDown(6.5 + FASTENER[m.p.rootBolt].insert)} root screws go from the hub rear, with one 1 mm washer, into the petal inserts; nominal ${stockDown(6.5 + FASTENER[m.p.rootBolt].insert) - 7} mm entry. `) +
        (m.p.mountThrough
          ? `The external mount keeps the clear 30 mm center hole and has four Ø${+(2 * mountHole(m.p).r).toFixed(2)} mm through bores on a 60 mm bolt circle for M${m.p.mountBolt}. Put the heads behind the adapter and the washers and nuts ${m.feed?.mast ? `on top of the ${m.feed.mast.flange} mm collector mast foot, which these bolts also clamp to the hub` : m.p.mountSeat ? 'on the hub front' : `in the Ø${+(2 * mountHole(m.p).seatR).toFixed(1)} mm front seats (washers ${FASTENER[m.p.mountBolt].washer} mm OD or less)`}. Select screw length as ${mountScrew(m)} mm plus the adapter thickness, rounded up. Install front hardware before applying removable foil patches; keep bores and hardware accessible.`
          : `The external mount keeps a clear 30 mm center hole and four blind M${m.p.mountBolt} inserts on a 60 mm bolt circle; select mount screw length from the actual adapter stack, targeting ${FASTENER[m.p.mountBolt].insert - 2}–${FASTENER[m.p.mountBolt].insert - 1} mm entry.`) +
        ' No qualified torque is specified: snug by hand and stop if plastic compresses, whitening appears, or a seam moves. Recheck after a warm hold; printed plastic creeps.',
    },
    {
      title: 'RF surface and accuracy',
      body: `Apply continuous conductive foil or a specified conductive coating; see REFLECTOR.md for preparation and source references. Keep flange seats, detent grooves, registers and bores clean. Align before bridging seams with removable foil strips. The parabola focus is ${m.focal.toFixed(2)} mm from the extrapolated vertex, not from the hub back. Frequency does not move that geometric focus. Feed phase-center position, illumination, surface error and pointing determine RF performance. Mesh spacing is a geometric approximation too: reduce it for short wavelengths and measure the final coated dish. No calculated focal point or closed STL establishes measured gain.`,
    },
    {
      title: 'Inspection before a full article',
      body: 'Record seam steps and dish profile before tightening, after tightening, at several elevations, and after thermal settling. A joint that fits a coupon does not prove a full petal will stay true. Check screw bearing on the flat seats, flange-root cracking, seat flatness and tool access on the test parts. Test repeated assembly and mark screws/rods to reveal movement. Wind, water, UV, creep and transport loads are not qualified. Keep a foil-covered dish away from direct sunlight during handling because it can concentrate heat.',
    },
    ...(usesClips(m.p)
      ? [
          {
            title: 'Clip strain and material',
            body: `Estimated jaw strain ${(100 * clipStrain(m.p)).toFixed(2)}%, against your ${m.p.clipAllowableStrain}% budget. Material selection: ${['unfilled PETG', 'unfilled ASA', 'user-qualified material'][m.p.clipMaterial]}. This beam estimate does not model layer defects or fatigue. Start with fit and repeated-assembly coupons; do not use tensile elongation at break as a safe repeated-flexing limit.`,
          },
        ]
      : []),
    ...(usesWedges(m.p) ? [{ title: 'Wedge-key seams', body: wedgeGuide(m) }] : []),
    ...(m.mount ? [{ title: 'Aiming mount', body: mountGuide(m) }] : []),
    ...(m.feed ? [{ title: 'Rod support', body: feedGuide(m) }] : []),
  ];
}
export const guide = (m) =>
  '# PETAL ' +
  VERSION +
  ' — print and assembly\n\n' +
  guideSections(m)
    .map((x) => '## ' + x.title + '\n\n' + x.body)
    .join('\n\n') +
  '\n';
export function hardwareCSV(m) {
  const q = (x) => '"' + String(x ?? '').replaceAll('"', '""') + '"';
  return (
    'item,specification,quantity,note\n' +
    [...hardwareSchedule(m), ...mountHardware(m)]
      .map((x) => [x.item, x.spec, x.quantity, x.note].map(q).join(','))
      .join('\n') +
    '\n'
  );
}
export const assemblyPDF = (m) =>
  instructionPDF(m, {
    sections: guideSections(m),
    reflector: reflectorGuide(m),
    hardware: [...hardwareSchedule(m), ...mountHardware(m)],
  });
// Instructions for the sector gauge (see sectorGauge in geometry.js): two caliper readings give the Z scale.
export function sectorGaugeGuide(g) {
  const f = (x) => x.toFixed(2);
  return `# Sector gauge: set the petal Z scale

Petals print standing on one seam flange, so one seam face lies on the bed and the other leans up at the petal's included angle. If your printer shrinks height (Z) by a different amount than width (XY), and most do, especially with fibre-filled ASA, every petal comes out with a slightly wrong angle. The error adds up around the ring and shows as a wedge-shaped gap that grows toward the rim: the seams meet at the hub but stand open at the rim, and only screws pull them shut. Correct it here, at the printer, rather than with fasteners.

\`sector-scale-gauge.stl\` is the outer 14 mm of an outer petal, oriented exactly as the petal prints. Print it with the same filament, profile and settings as the petals.

1. Measure its **length along the bed** (X, the largest horizontal span, just above the first layer to skip elephant's foot) and its **height** (Z, from the bed face to the top).
2. Nominal at 100%: length **${f(g.nominal.x)} mm**, height **${f(g.nominal.z)} mm**. This file was exported at Z scale **${g.zScale}%**, so its modelled height is **${f(g.file.z)} mm**.
3. New Z scale % = 100 × (measured length / ${f(g.nominal.x)}) × (${f(g.file.z)} / measured height). The modelled height already includes the current setting, so this works from any starting value.
4. Enter that under **Plates → Petal Z scale**, regenerate, and print the petals. Re-check with a new gauge if you change filament or printer.

Example: length ${f(g.nominal.x * 0.998)} and height ${f(g.file.z * 0.995)} → ${((100 * 0.998) / 0.995).toFixed(2)}%.

The correction only scales the side-printed parts (petals, their rim supports and the seam strips) along the print's Z; flat-printed parts are unchanged. It does not fix bow from bed lift; see docs/PRINTING-LARGE-PETALS.md for that.
`;
}
export function kit(m) {
  const entries = m.parts
    .filter((p) => p.printIncluded !== false)
    .map((p) => ({ name: `${p.id}_qty-${p.qty}.stl`, data: binarySTL(p.output) }));
  for (const c of connectionCoupon(m)) entries.push({ name: 'FIT_TEST/' + c.id + '.stl', data: binarySTL(c.output) });
  {
    const g = sectorGauge(m);
    entries.push(
      { name: 'FIT_TEST/' + g.id + '.stl', data: binarySTL(g.output) },
      { name: 'FIT_TEST/SECTOR-GAUGE.md', data: sectorGaugeGuide(g) },
    );
  }
  entries.push({
    name: 'FIT_TEST/README.md',
    data: m.connectionCounts
      ? 'Print ONE copy of each matching A/B seam-strip pair to test every selected method and size. Filenames use method numbers: 0 bolts, 1 clips, 2 both, 3 levers, 4 wedge keys; M3/M4 identifies the bore size. See CONNECTIONS.csv and ASSEMBLY.md.\n'
      : 'Print TWO copies of the seam strip. These retain the real side-print orientation. Bring their neighboring edges together at the dish angle, align the flat faces and fit ' +
        [
          `one M${m.p.seamBolt} screw`,
          'a clip',
          `one M${m.p.seamBolt} screw or a clip`,
          'one seam lever set from the kit',
          'one key and one wedge from FIT_TEST',
        ][m.p.seamJoint] +
        '; do not flatten them against a table.' +
        (usesClips(m.p)
          ? ' The seam-clip-fit files are the same clip at distinct available squeeze settings (mm per side): print them flat as exported, try each, and set Clip squeeze to the one that clicks firmly without whitening.'
          : '') +
        ' See ASSEMBLY.md.\n' +
        (hasWedges(m) ? wedgeFitTest : ''),
  });
  for (const [i, plate] of m.plates.entries())
    if (plate.placements.length)
      entries.push({ name: `PACKED/plate-${i + 1}.stl`, data: binarySTL(packedPlateMesh(plate)) });
  entries.push(
    {
      name: 'CONNECTIONS.csv',
      data:
        'joint,family,method,size,matching_parts\n' +
        connectionCatalog(m)
          .map((j) =>
            [
              j.id,
              j.family,
              j.family === 'root' || j.family === 'mount'
                ? j.method
                  ? 'through bolt'
                  : 'heat-set insert'
                : SEAM_MODES[j.method],
              'M' + j.size,
              (j.parts || [{ part: j.part || 'hub', angle: j.angle || 0 }])
                .map((x) => x.part + ' @ ' + ((x.angle * 180) / Math.PI).toFixed(2) + ' deg')
                .join(' / '),
            ]
              .map((v) => '"' + String(v).replaceAll('"', '""') + '"')
              .join(','),
          )
          .join('\n'),
    },
    {
      name: 'PLATES.csv',
      data:
        'plate,copy,part,x_mm,y_mm,yaw_degrees\n' +
        m.plates
          .flatMap((p, i) => p.placements.map((x) => [i + 1, x.copy, x.part.id, x.x, x.y, x.yaw].join(',')))
          .join('\n'),
    },
    { name: 'ASSEMBLY.pdf', data: assemblyPDF(m) },
    { name: 'parameters.json', data: JSON.stringify(manifest(m), null, 2) },
    { name: 'ASSEMBLY.md', data: guide(m) },
    { name: 'REFLECTOR.md', data: reflectorGuide(m) },
    { name: 'HARDWARE.csv', data: hardwareCSV(m) },
    { name: 'petal-snapshot.scad', data: scadSource(m) },
  );
  if (m.mount) entries.push({ name: 'MOUNT.md', data: mountGuide(m) });
  if (m.feed)
    entries.push(
      { name: 'FEED-SUPPORT.md', data: feedGuide(m) },
      { name: 'RODS.csv', data: rodCSV(m) },
      { name: 'FEED-HARDWARE.csv', data: feedHardwareCSV(m) },
    );
  return new Blob([zip(entries)], { type: 'application/zip' });
}
