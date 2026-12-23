import { connectionCatalog } from '../core/connections.js';
import { affine, scenePoint } from '../core/scene.js';
import { mountHardware } from '../mount/mount.js';
import { instructionPDF } from './manual.js';
import { VERSION, BUILD_ID } from '../core/version.js';
import { feedManifest, feedGuide, feedHardwareCSV } from '../feed/feed.js';
import { zip } from './zip.js';
import { JOINT } from '../core/params.js';
import { binarySTL, volume, plateSTL } from '../core/mesh.js';
import { mountHole } from '../dish/datums.js';
import { connectionCoupon, screwPlays, scaleGauge } from '../dish/coupons.js';
import { hardwareSchedule } from '../dish/hardware.js';
import { SCREW } from '../dish/seam-screw.js';
import { PACK, gapOf } from './pack.js';
import { printSettings } from './print-settings.js';
import { SEAM_MODES, and, fastening, places, seamSizes } from './fastening.js';
import { LARGE_PETALS, guide, guideSections, mountText, hubDeparture } from './guide.js';
export { guide, guideSections } from './guide.js';
import { configInfo } from '../core/config.js';
import { plate3MF } from './threemf.js';
import { partEstimate, plateEstimate } from './estimate.js';
import { shoppingCSV } from './hardware-list.js';
import { driveCoupon, driveTestGuide } from './drive-test.js';
import { filamentOf } from './filament.js';
import { kitReadme } from './readme.js';
export { hardwareRows, shoppingList } from './hardware-list.js';
export { estimateModel, partEstimate, plateEstimate } from './estimate.js';

export function scadSource(m, kernel) {
  const serial = (mesh) => JSON.stringify(mesh.v.map((v) => v.map((x) => +x.toFixed(6))));
  const config = configInfo(m);
  let text =
    '// PETAL geometry snapshot. Regenerate in PETAL after changing dimensions.\n// Configuration ' +
    config.id +
    ', load this code in PETAL to rebuild it: ' +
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

This configuration has focal length ${m.focal.toFixed(2)} mm from the parabola vertex, dish depth ${m.depth.toFixed(2)} mm, and rim half-angle ${((2 * Math.atan(1 / (4 * m.p.fd)) * 180) / Math.PI).toFixed(2)} degrees as seen from the focus. The vertex is the extrapolated center of the parabola, not the rear hub surface or rim plane. Place the feed phase center at the focus and match its illumination to that rim angle. Provide rigid, adjustable axial/lateral positioning and polarization adjustment. Route and strain-relieve the cable so it cannot move the feed. ${m.feed ? 'The printed legs, the crown and the feed’s holder are included; see FEED-SUPPORT.md. The RF feed is not supplied.' : 'Choose a layout on the Feed step to get the printed legs and the feed’s holder. The RF feed is not supplied.'}

Choose an operating band before setting surface tolerances. As an engineering starting budget, allocate no more than wavelength/50 RMS to structural/assembly error, then account separately for finish, feed and pointing. This is a proposed test criterion, not a verified capability. The app shows wavelength/40 for all causes together. Use the shortest wavelength in a band. Measure at several azimuths and elevations; systematic seam steps and defocus need attention beyond a single RMS number.

Check feed return loss if equipment is available, but also compare received level and beam pattern against a known reference with fixed polarization, cable, receiver gain and geometry. Good impedance matching alone does not prove reflector gain. Use a suitable far-field range or a properly characterized near-field method, rather than a nearby transmitter of unknown geometry. RF background: https://www.cv.nrao.edu/~sransom/web/Ch3.html

## Material references

ASA: outdoor UV/temperature suitability, with significant warping risk unless the printer environment is controlled: https://help.prusa3d.com/article/asa_1809
PCTG: manufacturer-specific material data; heat-distortion temperature is not a continuous precision-service limit: https://fiberlogy.com/en/fiberlogy-filaments/pctg/
Inserts and plastic creep: https://www.spirol.com/resources/white-papers/how-to-properly-mate-compression-limiters-and-threaded-inserts-in-plastic-assemblies/
`;
}
// 'M4 through bolts', 'M4 inserts', or both with the numbers of the petals or holes that take each.
const holeText = (h, one, through, blind) =>
  h.through && h.blind
    ? `M${h.size} ${through} at ${places(one, h.throughAt)}, ${blind} at ${places(one, h.blindAt)}`
    : `M${h.size} ${h.blind ? blind : through}`;
export function manifest(m) {
  const f = fastening(m),
    sizes = seamSizes(f);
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
    petals_at_hub: m.p.hubClamp ? 'clamped between plate and cap by the mount bolts' : 'screwed one by one',
    root_fasteners: m.p.hubClamp ? null : holeText(f.roots, 'petal', 'through bolts and nuts', 'blind inserts'),
    seam_screw: m.seams.screws
      ? {
          thread_mm: 2 * SCREW.outer,
          pitch_mm: SCREW.pitch,
          clearance_mm: m.p.screwPlay,
          installed: m.seams.screws,
          spares: m.parts.find((x) => x.id === 'seam-screw').spares,
        }
      : null,
    mount_fasteners: holeText(
      f.mounts,
      'hole',
      `through / Ø${+(2 * mountHole({ ...m.p, mountThrough: 1 }).r).toFixed(2)}`,
      'blind inserts',
    ),
    hub_front: m.p.hubFlat ? 'flat' : 'curved',
    flat_hub_departure_mm: hubDeparture(m),
    manual_packing: !!m.manualPacking,
    plate_packing: m.p.packPlates
      ? {
          clearance_mm: gapOf(m.p),
          requested_clearance_mm: m.p.plateGap ?? PACK.gap,
          height_band_mm: PACK.band,
          plates: m.plates.length,
        }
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
    seam_fastening: f.methods.length > 1 ? 'mixed' : SEAM_MODES[f.methods[0]],
    seam_methods: m.p.connections
      ? Object.fromEntries(
          f.methods.map((k) => [
            SEAM_MODES[k],
            f.seams.filter((x) => x.method === k).reduce((n, x) => n + x.joints, 0),
          ]),
        )
      : null,
    seam_bolt: sizes.length ? and(sizes.map((x) => 'M' + x)) : null,
    fastening: {
      summary: f.summary,
      seams: f.seams.map((x) => ({ ...x, method: SEAM_MODES[x.method] })),
      roots: f.roots,
      mounts: f.mounts,
    },
    hardware: [...hardwareSchedule(m), ...mountHardware(m)],
    feed_support: feedManifest(m),
    parts: m.parts.map((p) => ({
      file: p.id + '_qty-' + p.qty + '.stl',
      print_included: p.printIncluded !== false,
      quantity: p.qty,
      installed: p.installed ?? p.qty,
      spares: p.spares || 0,
      dimensions_mm: p.dim,
      // rim supports are listed on their own
      volume_cm3: volume(p.mesh) / 1000,
      ...(p.rimSupport ? { rim_support: { tines: p.rimSupport.tines, volume_cm3: p.rimSupport.volume / 1000 } } : {}),
      orientation: p.kind === 'panel' ? 'flat radial flange down' : 'use exported orientation',
      material: filamentOf(p, m.p).name,
      bed_rotation_degrees: p.bedRotation,
    })),
    packed_plates: m.plates.map((p) =>
      p.placements.map((x) => ({ copy: x.copy, part: x.part.id, yaw: x.yaw, x: x.x, y: x.y })),
    ),
    limitations: [
      'Unprinted engineering prototype; no load or RF rating.',
      'Regenerate the complete kit; incompatible with earlier dish joints and hubs.',
      `Plates keep ${gapOf(m.p)} mm between parts; a wider brim would run under the next part.`,
      'Facets approximate only the underside; RF face remains a tessellated parabola.',
    ],
  };
}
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
// Instructions for the scale gauge (see scaleGauge in coupons.js): two caliper readings give the Z scale.
export function scaleGaugeGuide(g) {
  const f = (x) => x.toFixed(2);
  return `# Scale gauge: set the petal Z scale

Petals print standing on one seam flange, so one seam face lies on the bed and the other leans up at the petal's included angle. If your printer shrinks height (Z) by a different amount than width (XY), and most do, especially with fiber-filled ASA, every petal comes out with a slightly wrong angle. The error adds up around the ring and shows as a wedge-shaped gap that grows toward the rim: the seams meet at the hub but stand open at the rim, and only screws pull them shut. Correct it here, at the printer, rather than with fasteners. If width shrinks more than height, the ring gets too full instead, and the last petal does not go in.

\`scale-gauge.stl\` is a plain triangle, ${f(g.nominal.x)} mm long and ${f(g.nominal.z)} mm high. Print it standing, as it is exported, with the filament, profile and settings of the petals and an outer brim. Let it cool on the bed and cut the brim off.

1. Measure its **length** between the two upright end faces, about 4 mm above the bed side, and its **height** from the bed side to the flat top. Read both to 0.05 mm, away from the slicer's seam.
2. Nominal at 100%: length **${f(g.nominal.x)} mm**, height **${f(g.nominal.z)} mm**. This file was exported at Z scale **${g.zScale}%**, so its modeled height is **${f(g.file.z)} mm**.
3. New Z scale % = 100 × (measured length / ${f(g.nominal.x)}) × (${f(g.file.z)} / measured height). The modeled height already includes the current setting, so this works from any starting value.
4. Enter that as **Petal Z scale**, rebuild, and print the petals. Re-check with a new gauge if you change filament or printer. Leave the slicer's shrinkage compensation as it was for the gauge.

Example: length ${f(g.nominal.x * 0.998)} and height ${f(g.file.z * 0.995)} gives ${((100 * 0.998) / 0.995).toFixed(2)}%. A reading that is 0.1 mm off changes the result by 0.1%.

The correction only scales the side-printed parts (petals, their rim supports and the seam strips) along the print's Z; flat-printed parts are unchanged. It does not fix bow from bed lift; ${LARGE_PETALS} covers that.
`;
}
const csv = (rows) =>
  rows.map((r) => r.map((v) => '"' + String(v ?? '').replaceAll('"', '""') + '"').join(',')).join('\n') + '\n';
// Spreadsheets take a file for UTF-8 only when it starts with this mark; without it they garble the × and Ø in sizes.
const BOM = '\ufeff';
const connectionsCSV = (m) =>
  'joint,family,method,size,matching_parts\n' +
  csv(
    connectionCatalog(m).map((j) => [
      j.id,
      j.family,
      j.family === 'root' || j.family === 'mount'
        ? j.method
          ? 'through bolt'
          : 'heat-set insert'
        : SEAM_MODES[j.method],
      // a printed screw has one size of its own
      j.method === 5 ? '' : 'M' + j.size,
      (j.parts || [{ part: j.part || 'hub', angle: j.angle || 0 }])
        .map((x) => x.part + ' @ ' + ((x.angle * 180) / Math.PI).toFixed(2) + ' deg')
        .join(' / '),
    ]),
  );
// One row per copy. The plate_ columns are the same on every row of a plate; part_grams is that copy alone.
const platesCSV = (m) =>
  'plate,copy,part,x_mm,y_mm,yaw_degrees,part_grams,plate_grams,plate_hours,plate_height_mm,tallest_part\n' +
  m.plates
    .flatMap((plate, i) => {
      const e = plateEstimate(plate, m.p),
        height = (q) => partEstimate(q.part, m.p).height,
        tallest = plate.placements.reduce((a, q) => (a && height(a) >= height(q) ? a : q), null);
      return plate.placements.map((q) =>
        [
          i + 1,
          q.copy,
          q.part.id,
          +q.x.toFixed(3),
          +q.y.toFixed(3),
          q.yaw,
          partEstimate(q.part, m.p).grams.toFixed(1),
          e.grams.toFixed(0),
          e.hours.toFixed(1),
          e.height.toFixed(1),
          tallest.part.id,
        ].join(','),
      );
    })
    .join('\n') +
  '\n';
const fitTestReadme = (m, f, drive) => {
  const parts = [
    'These strips are real pieces of your petals around one fastener. Print strip A and strip B, hold their flat faces together at the angle of the dish, and join them. Do not press them flat on a table.',
  ];
  const petal = printSettings(
    m.parts.find((x) => x.kind === 'panel'),
    m.p,
  );
  parts.push(
    `Settings: the strips take those of a petal, ${petal.walls} walls and ${petal.infill}% infill, with an outer brim of 8 mm, because one of them is tall on a narrow foot.${f.methods.includes(5) ? ' The screws and the key take 6 walls, 100% infill and no brim.' : ''} STL files carry no settings, so enter them in the slicer.`,
  );
  if (f.methods.includes(5))
    parts.push(
      `## Printed screws\n\nPrint seam-screw-strip-A and -B, the three screws and the screw key. The screws differ in the clearance of the thread. One dot in the end of the head means ${screwPlays(m.p)[0].toFixed(2)} mm, two dots ${screwPlays(m.p)[1].toFixed(2)} mm, three dots ${screwPlays(m.p)[2].toFixed(2)} mm. This kit is set to ${m.p.screwPlay.toFixed(2)} mm.\n\n` +
        [
          'Start each screw by hand. The right one turns freely with two fingers and does not rattle.',
          'Hold the strips together with nothing between them and turn that screw hand-tight. The two faces should be level, and no paper should slip in beside the screw. On the dish it goes the same way: press the seam shut first, then tighten. The screw holds it, it does not have to pull it closed.',
          'The screw key is for screws your fingers do not reach. It should slide onto the head by hand and turn it. If it does not go on, scrape the first-layer edge off the flat side of the screw.',
          'Take it apart and join it ten times. It should turn as freely as before.',
          'If a screw with another number fits best, enter that number as **Screw clearance** and print only new screws. The petals do not change.',
          'Look at the free rear edge of the strip that printed leaning: it should be flat. If it curls up, raise the part fan a little. Then bend that flange with pliers until it breaks. If it snaps off easily and leaves smooth layers, they did not bond: lower the part fan or print hotter. For ASA go in steps of 5 to 10% and stay near your profile. Repeat this test for another filament or printer.',
        ]
          .map((text, i) => `${i + 1}. ${text}`)
          .join('\n') +
        '\n\nM4-bush-seat and M4-bush-boss let a plain M4 bolt use the same holes. Print one pair for each place that needs it.',
    );
  if (f.methods.includes(0))
    parts.push(
      `## Bolts\n\nJoin seam-bolt strips A and B with one ${and(seamSizes(f).map((s) => 'M' + s))} screw, two washers and a nut. The nut must reach its seat with the wrench you have.`,
    );
  if (m.p.connections) parts.push('CONNECTIONS.csv says which seam takes which.');
  if (drive) parts.push(driveTestGuide());
  return `# Fit test\n\n${parts.join('\n\n')}\n`;
};
// Mesh files are most of the kit. Packing them harder costs a second and saves two percent.
const MESH = { level: 2 };
// The whole kit as a ZIP. `progress`, if given, is called with a short text before each slow step.
export function kit(m, progress) {
  const say = typeof progress === 'function' ? progress : () => {},
    f = fastening(m),
    entries = [],
    add = (name, data, options) => entries.push({ name, data, ...options });
  say('Writing the parts');
  for (const p of m.parts) if (p.printIncluded !== false) add(`${p.id}_qty-${p.qty}.stl`, binarySTL(p.output), MESH);
  say('Writing the test prints');
  const drive = driveCoupon(m),
    gauge = scaleGauge(m);
  for (const c of [...connectionCoupon(m), gauge, ...drive]) add(`FIT_TEST/${c.id}.stl`, binarySTL(c.output), MESH);
  add('FIT_TEST/SCALE-GAUGE.md', scaleGaugeGuide(gauge));
  add('FIT_TEST/README.md', fitTestReadme(m, f, drive.length > 0));
  const meshes = new Map(),
    used = m.plates.filter((plate) => plate.placements.length).length;
  for (const [i, plate] of m.plates.entries()) {
    if (!plate.placements.length) continue;
    say(`Writing print plates (${i + 1} of ${used})`);
    add(`PACKED/plate-${i + 1}.stl`, plateSTL(plate), MESH);
    // a 3MF file is a ZIP itself
    add(`PACKED/plate-${i + 1}.3mf`, plate3MF(m, plate, `PETAL ${m.p.diameter} mm, plate ${i + 1}`, meshes), {
      stored: true,
    });
  }
  say('Drawing the manual');
  add('ASSEMBLY.pdf', assemblyPDF(m), { stored: true });
  say('Writing the lists');
  add('README.md', kitReadme(m));
  add('SHOPPING-LIST.csv', BOM + shoppingCSV(m));
  add('CONNECTIONS.csv', connectionsCSV(m));
  add('PLATES.csv', platesCSV(m));
  add('parameters.json', JSON.stringify(manifest(m), null, 2));
  add('ASSEMBLY.md', guide(m));
  add('REFLECTOR.md', reflectorGuide(m));
  add('HARDWARE.csv', BOM + hardwareCSV(m));
  add('petal-snapshot.scad', scadSource(m), MESH);
  if (m.mount) add('MOUNT.md', mountText(m));
  if (m.feed) {
    add('FEED-SUPPORT.md', feedGuide(m));
    add('FEED-HARDWARE.csv', BOM + feedHardwareCSV(m));
  }
  say('Packing the kit');
  return zip(entries);
}
