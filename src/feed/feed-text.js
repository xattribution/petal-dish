// What the kit says about the feed: manifest, hardware and the guides. Text only, from m.feed.
import { stockLength } from '../core/params.js';
import { FEED, FEED_LENGTH_HELP } from './optics.js';
import { CLAMP } from './clamp-solids.js';
import { POCKET } from './crown.js';
import { CARTRIDGE } from './polarization.js';
function collectorManifest(m) {
  const g = m.feed,
    b = g.bowl,
    t = g.mast;
  return {
    layout: 'Gregorian: concave ellipsoidal bowl beyond the prime focus, insert below it',
    primary_focus_z_mm: b.primaryFocus,
    insert_focus_z_mm: b.insertFocus,
    bowl_vertex_z_mm: b.vertex,
    bowl_rim_z_mm: b.edgeZ,
    bowl_diameter_mm: 2 * b.radius,
    bowl_minimum_diameter_mm: b.minDiameter,
    bowl_wavelengths: b.waves,
    ellipse: {
      surface: 'polar about the prime focus: t(psi) = b^2 / (a + c cos psi), psi from the dish axis',
      a_mm: b.a,
      b_mm: b.b,
      c_mm: b.c,
    },
    rim_angle_degrees: b.rimAngle,
    bowl_edge_angle_degrees: b.edgeAngle,
    insert_half_angle_degrees: b.insertAngle,
    dish_rim_at_insert_degrees: b.rimInsertAngle,
    shadow_cone_half_angle_degrees: b.shadowAngle,
    aperture_blockage_fraction: b.blockage,
    magnification: b.magnification,
    equivalent_f_over_D: b.equivalentFD,
    insert_diameter_mm: m.p.collectorDiameter,
    insert_cup_rim_z_mm: b.cupRim,
    phase_center_offset_mm: b.offset,
    bowl_apex_to_insert_mm: b.apexToInsert,
    insert_near_field_mm: b.nearField,
    mast: mastManifest(t),
  };
}
const mastManifest = (t) => ({
  height_mm: t.height,
  column_diameter_mm: 2 * t.column,
  bore_diameter_mm: 2 * t.bore,
  printed_pieces: t.joints.length + 1,
  joint_heights_mm: t.joints,
  calculated_movement_under_3_N_mm: t.movement,
});
function discManifest(m) {
  const d = m.feed.disc;
  return {
    layout: 'flat polarizer disc between the focus and the dish, feed below it looking up',
    primary_focus_z_mm: d.primaryFocus,
    strip_face_z_mm: d.faceZ,
    feed_phase_center_z_mm: d.feedZ,
    cup_rim_z_mm: d.cupRim,
    disc_diameter_mm: d.outerDiameter,
    strip_width_mm: d.strip,
    strip_pitch_mm: d.pitch,
    plastic_between_strips_and_foil_mm: d.plastic,
    plate_thickness_mm: d.plate,
    aperture_blockage_fraction: d.blockage,
    mast: mastManifest(m.feed.mast),
  };
}
// The polarizer and the skew scale as set, for the build record.
function polarizerManifest(m) {
  const { polarizer: q, collar } = m.feed;
  return {
    polarizer: q && {
      kind: q.kind === 'strips' ? 'strip disc' : 'throat cartridge',
      signal: q.setting,
      mark: q.mark,
      degrees_from_probe_seen_from_in_front: q.markDegrees,
      calculated_band_under_3_dB_axial_ratio_GHz: q.band,
      calculated_axial_ratio_dB: q.axialRatio,
      calculated_loss_dB: q.loss,
      permittivity: m.p.plasticEr,
      cartridge:
        q.kind === 'cartridge'
          ? {
              throat_mm: q.dims.bore,
              sleeve_outside_mm: q.dims.sleeveOuter,
              slab_mm: q.dims.slab,
              length_mm: q.dims.total,
              straight_length_mm: q.dims.straight,
              notch_mm: q.dims.notch,
            }
          : null,
    },
    feed_scale: collar && { kind: collar.kind, bore_mm: collar.bore, skew_degrees: collar.skew, seat_mm: collar.seat },
  };
}
const rfManifest = ({ gain, efficiency, beamwidth, blockage, support, warnings }) => ({
  note: 'calculated estimates; nothing was measured',
  gain_dBi: gain,
  aperture_efficiency: efficiency,
  beamwidth_degrees: beamwidth,
  blockage_loss_dB: blockage?.loss ?? null,
  leg_loss_dB: support?.legs ?? null,
  crown_loss_dB: support?.crown ?? null,
  warnings,
});
export function feedManifest(m) {
  if (!m.feed) return { enabled: false };
  const g = m.feed,
    s = g.secondary;
  return {
    enabled: true,
    revision: FEED.revision,
    mode: g.mode,
    support: 'flat printed legs hooked over the rim band in the middle of a petal, a slotted crown and one screw cap',
    legs: g.legCount,
    leg_azimuths_degrees: g.legs.map((l) => (l.angle * 180) / Math.PI),
    leg_thickness_mm: g.leg.thickness,
    leg_length_mm: g.leg.length,
    leg_elevation_degrees: g.leg.angle,
    leg_pieces: g.leg.pieces,
    leg_reach_outside_rim_mm: g.leg.reach.out,
    leg_reach_behind_band_mm: g.leg.reach.behind,
    free_tip_above_seat_mm: g.leg.preset,
    crown_lower_face_z_mm: g.crownFace,
    crown_radius_mm: g.crownRadius,
    stem_height_mm: g.stemHeight,
    phase_center_offset_mm: g.offset,
    provisional: g.provisional,
    frequency_GHz: m.p.frequencyGHz || null,
    wavelength_mm: g.lambda,
    surface_rms_screen_mm: g.surfaceRmsBudget,
    calculated: {
      stiffness_sideways_N_per_mm: g.stiffness.side,
      stiffness_along_axis_N_per_mm: g.stiffness.axis,
      one_leg_buckles_at_N: g.stiffness.buckling,
      carried_g: Math.round(g.load),
      movement_mm: g.movement,
      movement_budget_mm: g.targetMovement,
    },
    payload_input_g: m.p.feedPayload,
    collector: g.bowl ? collectorManifest(m) : null,
    polarizer_disc: g.disc ? discManifest(m) : null,
    ...polarizerManifest(m),
    rf_estimate: rfManifest(g.rf),
    secondary: s
      ? {
          primary_focus_z: s.primaryFocus,
          rear_focus_z: s.backFocus,
          vertex_z: s.vertex,
          vertex_ratio: s.ratio,
          diameter_mm: 2 * s.radius,
          target_diameter_mm: s.targetDiameter,
          front_surface: 'z = center + a * sqrt(1 + r^2 / b^2)',
          center: s.center,
          a: s.a,
          b: Math.sqrt(s.b2),
          flat_back_z: s.backZ,
          return_bundle_radius_mm: s.returnRadius,
        }
      : null,
    hardware: feedHardware(m),
    warnings: g.warnings,
    notes: g.notes,
  };
}
// The screw that holds a bowl or a second reflector under the crown, its washer and the insert it goes into.
const hangHardware = (g, what) => [
  {
    item: `${what} screw`,
    spec: `M4 × ${g.screw.length} socket head`,
    quantity: 1,
    note: `From inside the crown into the insert, about 5 mm deep.`,
  },
  { item: `${what} washer`, spec: 'M4 / 0.8 to 1 mm, 9 mm OD', quantity: 1, note: 'Under the head.' },
  {
    item: `${what} insert`,
    spec: 'short M4 / maximum 6 mm / compatible with 5.6 mm pilot',
    quantity: 1,
    note: '7 mm blind pocket in the flat back; seat it 0.5 mm below the surface.',
  },
];
export function feedHardware(m) {
  if (!m.feed) return [];
  const g = m.feed;
  return [
    ...(g.secondary ? hangHardware(g, 'secondary') : []),
    ...(g.bowl ? hangHardware(g, 'bowl') : []),
    ...(g.disc ? discHardware(g) : []),
    ...holdHardware(m),
  ];
}
// Bolt from the strip side through disc, plate and stem, a washer at each end and a lock nut in the crown.
export const pivotScrew = (g) => stockLength(g.disc.total + g.stemHeight - POCKET + 2 + 5 + 1);
// Tape for every strip with 10 mm to trim, in meters.
export function tapeLength(d) {
  let sum = 0;
  for (let i = -Math.floor(d.radius / d.pitch); i <= d.radius / d.pitch; i++)
    sum += 2 * Math.sqrt(Math.max(0, d.radius ** 2 - (i * d.pitch) ** 2)) + 10;
  return sum / 1000;
}
function discHardware(g) {
  const d = g.disc;
  return [
    {
      item: 'disc pivot bolt',
      spec: `M4 × ${pivotScrew(g)} socket head`,
      quantity: 1,
      note: 'Head on the strip side, through the middle of the disc, the plate and the stem of the crown.',
    },
    {
      item: 'disc pivot lock nut',
      spec: 'M4 nyloc',
      quantity: 1,
      note: 'Inside the crown. Tighten only until the disc turns with a light drag.',
    },
    {
      item: 'disc pivot washer',
      spec: 'M4 / 0.8 to 1 mm, 9 mm OD',
      quantity: 2,
      note: 'One under the head, one under the nut.',
    },
    {
      item: 'index plate screw',
      spec: `M3 × ${d.screw} button head`,
      quantity: 2,
      note: 'From the strip side into nuts in the index plate. A longer screw would touch the stem.',
    },
    { item: 'index plate nut', spec: 'M3 hex / 5.5 mm AF / 2.4 mm thickness', quantity: 2 },
    {
      item: 'copper tape',
      spec: `${d.strip} mm wide, self-adhesive, about ${Math.ceil(tapeLength(d))} m`,
      quantity: 1,
      note: `One strip per printed ridge. Width within 0.2 mm of ${d.strip} mm.`,
    },
    {
      item: 'back foil',
      spec: `self-adhesive copper or aluminum, ${Math.ceil(d.outerDiameter / 10) * 10} mm square`,
      quantity: 1,
      note: 'One unbroken sheet on the flat back of the disc.',
    },
  ];
}
// What clamps the feed and turns: collar, pointer ring, index ring, and the cup's set screw.
function holdHardware(m) {
  const { collar, polarizer } = m.feed,
    rows = [],
    clamps = [
      ...(collar?.kind === 'collar' ? ['feed collar', 'pointer ring'] : []),
      ...(polarizer?.kind === 'cartridge' ? ['index ring'] : []),
    ];
  if (collar?.kind === 'cup')
    rows.push(
      {
        item: 'feed cup set screw',
        spec: 'M3 × 8 flat point',
        quantity: 1,
        note: 'Holds the feed at its angle. Put a turn of tape on a thin-walled feed.',
      },
      {
        item: 'feed cup insert',
        spec: 'short M3 / maximum 4 mm / compatible with 4.2 mm pilot',
        quantity: 1,
        note: 'Heat-set into the rib below the rim of the cup.',
      },
    );
  if (clamps.length)
    rows.push(
      {
        item: 'feed clamp screw',
        spec: CLAMP.screw,
        quantity: clamps.length,
        note: `Pinches the slit: ${clamps.join(', ')}.`,
      },
      {
        item: 'feed clamp nut',
        spec: 'M3 hex / 5.5 mm AF / 2.4 mm thickness',
        quantity: clamps.length,
        note: 'In the pocket of the ear.',
      },
    );
  return rows;
}
export function feedHardwareCSV(m) {
  const quote = (x) => '"' + String(x ?? '').replaceAll('"', '""') + '"';
  return (
    'item,specification,quantity,grip_mm,note\n' +
    feedHardware(m)
      .map((x) => [x.item, x.spec, x.quantity, x.grip_mm?.toFixed(3), x.note].map(quote).join(','))
      .join('\n') +
    '\n'
  );
}
const fix = (x, n = 1) => x.toFixed(n);
const warningList = (g) => [...g.warnings, ...g.notes].map((w) => '- ' + w).join('\n');
// Estimates every layout ends with. `r` is m.feed.rf.
function rfSection(m) {
  const r = m.feed.rf;
  if (!r.wavelength)
    return `## What to expect as an antenna

Enter the frequency to get wavelength, beamwidth, gain and tolerances. ${r.notes.join(' ')}`;
  return `## What to expect as an antenna

These are calculated estimates. No gain, pattern or axial ratio of this design was measured.

- At ${r.frequencyGHz} GHz the wavelength is ${fix(r.wavelength, 2)} mm. The beam is about ${fix(r.beamwidth)}° wide between its half-power points. Aim within ${fix(r.aimTolerance, 2)}° to lose no more than 0.5 dB.
${r.gain ? `- Estimated gain: about ${fix(r.gain)} dBi, at an aperture efficiency of ${Math.round(100 * r.efficiency)}% (${r.efficiencyBasis}).\n` : ''}${
    r.feeds
      ? r.feeds.map((x) => `- ${x.feed}: about ${fix(x.gain)} dBi (${Math.round(100 * x.efficiency)}%).\n`).join('')
      : ''
  }- Surface error to stay under, all causes together: ${fix(r.surfaceTolerance, 2)} mm RMS (wavelength / 40).
${r.notes.map((x) => `- ${x}`).join('\n')}`;
}
const TRY_BOTH =
  'If you do not know which hand the satellite sends, try LH and then RH. The right one is more than 10 dB stronger, so there is no doubt. LH and RH mean the signal as it leaves the satellite (IEEE definition). The reflections on the way to the feed change the hand, and the marks already allow for that.';
// How to find the probe, for people who have not opened a feed before.
const PROBE =
  'The probe is the small pin inside the throat. On a feed with a rectangular waveguide flange, its direction is parallel to the short side of the opening. An LNB with two probes at right angles picks one by its supply voltage (13 V or 18 V). Switching the voltage then does the same as turning between LH and RH.';
const TURN_DISH =
  'Turning the round main dish on its axis changes nothing. Only the angle between the polarizer and the probe of the feed counts.';
function signalText(m, how) {
  const { polarizer: q } = m.feed,
    r = q.axialRatio;
  return `### Set the signal

${how}

${TRY_BOTH} They are right for this layout only: do not move the ${m.feed.disc ? 'disc' : 'cartridge and its ring'} to a dish with another feed layout.

${TURN_DISH}

### What the polarizer does, calculated

- Works from ${fix(q.band[0], 2)} to ${fix(q.band[1], 2)} GHz with an axial ratio under 3 dB, and under about 1 dB from ${fix(q.best[0], 2)} to ${fix(q.best[1], 2)} GHz.
- Axial ratio at ${m.p.frequencyGHz} GHz: about ${fix(r[0])} dB when made to size, ${fix(r[1])} dB with ${m.feed.disc ? 'plastic 0.2 mm too thick or too thin' : 'plastic whose permittivity is 0.15 off'}. 3 dB costs 0.13 dB of the wanted signal and leaves the other hand 15 dB down.
- Loss: about ${q.loss} dB. Without a polarizer a linear feed loses 3 dB on a circular signal and hears both hands alike.
- The numbers assume a relative permittivity of ${m.p.plasticEr}. Solid PETG, PCTG and ASA are usually between 2.6 and 2.9. Print with 100% infill: air in the plastic lowers the value. Do not use filament with carbon or metal in it.
- Nothing here was measured in hardware.`;
}
function cartridgeSection(m) {
  const q = m.feed.polarizer;
  if (q?.kind !== 'cartridge') return '';
  const d = q.dims;
  return `## Polarizer cartridge

A plastic slab in the throat of the feed delays one direction of the wave by a quarter of a turn. That changes a circular signal into a linear one, which the probe receives.

1. Check the feed. Its throat must be round, straight and open at the front, ${+d.bore.toFixed(2)} mm across inside, and at least ${Math.ceil(d.total + CARTRIDGE.room)} mm deep in front of the probe. Measure it. The cartridge is ${+d.sleeveOuter.toFixed(2)} mm across, ${fix(d.total)} mm long, with a ${fix(d.slab)} mm slab.
2. Print the cartridge on its flange and the index ring on its clamp end, as exported. No support.
3. Spread the index ring at its slit and lay the flange in it, letters outward. The two bumps click into the notches.
4. Slide the sleeve into the throat and the ring over the outside of the feed until the ring's inner step touches the mouth of the feed. Turn the ring so that its pointer (PROBE) stands on the line of the probe. Tighten the M3 screw. ${PROBE}

${signalText(
  m,
  `Turn the cartridge with a pen or a hex key in its two holes. It clicks every 45°. Read the letters at the ring's pointer.

- **LH**: left-hand circular.
- **RH**: right-hand circular.
- **LIN**: linear. The slab then lies across the probe and does nothing. ${m.feed.collar ? 'Set the angle of the signal by turning the whole feed.' : 'Turn the whole feed to the angle of the signal.'}

This kit is drawn with ${q.mark} set.`,
)}`;
}
function scaleSection(m) {
  const c = m.feed.collar,
    level =
      'Put the dish on its mount with the small notch in the front of the hub pointing to the side: the zero of the scale is then level with the horizon. Angles count counterclockwise as you look at the dish from in front, which is clockwise when you stand behind the dish and face the satellite.',
    error =
      'An error of 5° costs 0.03 dB and leaves the other direction 21 dB down. 10° costs 0.13 dB and leaves 15 dB.';
  if (!c) return '';
  const turn = m.feed.polarizer ? '' : `\n\n${TURN_DISH}`;
  if (c.kind === 'cup')
    return `## Feed angle

The cup has a mark every 5° around its rim, from -90 to 90. Draw a line on the feed at its probe. Turn the feed until the line stands at the angle you want, then tighten the set screw in the rib of the cup. Stand the mast so that the 0 faces ${m.feed.zeroAzimuth ? 'away from' : 'the same way as'} the small notch in the front of the hub${m.feed.disc ? ', like the pointer on the crown' : ''}.${m.feed.mast.joints.length ? ' If the 0 is a few degrees off once the joints of the mast are tight, read the angles from there.' : ''} ${level} ${error}${turn}`;
  return `## Feed collar

The collar is part of the crown and holds a round feed ${m.p.feedOuter} mm across outside.

1. Lead the cable up through the crown and push the feed in until its back rests on the step, ${fix(c.seat)} mm below the underside of the crown. Length below the crown = ${fix(c.seat)} mm + the length of the feed from its back to its mouth. The collar and rings need at least ${Math.ceil(c.minLength)} mm.
2. Fit the M3 screw and nut in the ears of the collar, and in those of the pointer ring.
3. Clamp the pointer ring on the feed, pointer upward, touching the rim of the collar, with the pointer on the line of the probe. ${PROBE}
4. Turn the feed until the pointer shows the angle you want, then tighten the pinch screw of the collar. The ring keeps the feed at the same height while you turn it.

${level} For a horizontal signal set 0, for a vertical one 90, then correct for the skew at your location. ${error}${turn}`;
}
const extraSections = (m) => [cartridgeSection(m), scaleSection(m), rfSection(m)].filter(Boolean).join('\n\n');
const COUNT = { 3: 'Three', 4: 'Four' };
// Which way a scale's zero faces, told by the notch in the front of the hub.
const fromNotch = (m) => (m.feed.zeroAzimuth ? 'away from that notch' : 'the same way as that notch');
// Fitting the legs, the same in every layout. `hang`: the step that joins what hangs under the crown to it.
function legSection(m, hang) {
  const g = m.feed,
    every = { 2: 'second', 3: 'third', 4: 'fourth' }[m.layout.n / g.legCount],
    first =
      g.legs[0].angle < 1e-6
        ? 'that the small notch in the front of the hub points at'
        : 'next to the small notch in the front of the hub, on its counterclockwise side as you look at the dish from the front',
    // what on the crown has to face a certain way
    mark = g.disc ? 'the pointer on its stem' : g.collar?.kind === 'collar' ? 'the 0 of its scale' : null,
    cut = g.leg.pieces > 1,
    steps = [
      'Join the petals and lay the dish on its back, reflecting face up. On a mount, set the elevation to 90°.',
      ...hang,
      ...(cut
        ? [
            `Put each leg together flat on a table. Slide a sleeve over the end with the pocket, narrow end first, and on past the thick part of ${g.leg.pieces > 2 ? 'every piece that has one' : 'that piece'}. Press the pieces together, tongue into pocket. Pull the sleeve back over the joint, toward the hook at the rim, until it is tight.`,
          ]
        : []),
      `Every outer petal has a gap in the middle of its front lip. The first leg goes on the petal ${first}, the others on every ${every} petal from there.`,
      'Take a leg by its blade and hold it outside the rim, leaning about 15° outward. Pass the tail under the edge of the dish and swing the leg in until its jaw drops into the gap. It now stands by itself. Fit all legs but one this way.',
      `Bring in the crown from the open side and hold it up under the tips${mark ? `, turned so that ${mark} faces ${fromNotch(m)}` : ''}. Fit the last leg. Keep a hand under the crown: nothing holds it until the cap is on.`,
      `${m.p.feedMode === 1 ? 'Lead the cable through the cap. ' : ''}Lay the cap on the tips and press it down, about ${Math.round(g.leg.preset)} mm, until every tip has dropped over the rib in its slot. That pulls the hooks tight. Screw the cap on by hand until it is tight. The gap below it is then half a millimeter all around; if it is wider, a tip still stands on its rib.`,
      'Mark each leg and its slot with a pen, so that each goes back to the same place.',
    ];
  return `## Fit the legs

${steps.map((x, i) => `${i + 1}. ${x}`).join('\n')}

To take it apart, hold the crown while you undo the cap, lift the tips out and swing the legs outward.`;
}
// What to print and how, for the parts every layout has.
function legParts(m) {
  const g = m.feed,
    cut = g.leg.pieces > 1;
  return `${g.polarizer?.kind === 'slab' || m.parts.some((q) => q.id === 'feed-cartridge') ? '- Polarizer cartridge and its index ring, printed standing, as exported.\n' : ''}- ${g.legCount} legs, ${g.leg.thickness} mm thick, ${cut ? `each in ${g.leg.pieces} pieces with ${g.leg.pieces > 2 ? `${g.leg.pieces - 1} sleeves` : 'a sleeve'}, because a whole one does not fit this printer` : 'each in one piece'}. Print them flat, as exported, without support. Keep the openings: a leg printed solid would shade about four times as much. The free leg is bent on purpose; it straightens when its tip is pressed into the crown.
- ${g.stemHeight || m.feed.collar?.kind === 'collar' ? 'Crown. Print it upside down, as exported, without support.' : 'Crown. Print it on its floor, as exported, without support.'}
- Cap. Print it head down.`;
}
function strength(m) {
  const g = m.feed;
  return `The ${g.legCount} legs hold ${Math.round(g.load)} g. Turning the dish from flat to upright moves the feed about ${fix(Math.max(0.05, g.movement), 2)} mm (calculated, with the hooks taken as loose hinges on a rim of glued petals). One leg buckles at about ${Math.round(g.stiffness.buckling)} N, so do not lift the dish by its legs. Nothing here was measured. Wind, creep and heat are not included: use PETG or ASA outdoors, not PLA.`;
}
const MAST_PRINT = (t) =>
  t.joints.length
    ? `Feed mast in ${t.joints.length + 1} pieces that screw together, because it is taller than this printer. Print each standing, as exported. Screw them together until the shoulders meet.`
    : 'Feed mast, one piece from the hub to the cup. Print it standing on its foot.';
export function feedGuide(m) {
  if (!m.feed) return '';
  const g = m.feed;
  if (g.bowl) return collectorGuide(m);
  if (g.disc) return discGuide(m);
  return g.secondary ? secondaryGuide(m) : primeGuide(m);
}
const INTRO = `The legs hook over the rim from outside. Nothing goes through the petals, and nothing is cut or drilled.

Accessory revision ${FEED.revision}. Print the legs, the crown and the cap from one kit: they are made for this dish and this feed. Petals of earlier versions have no gap in the front lip and do not take them.`;
function primeGuide(m) {
  const g = m.feed;
  return `# Feed at the focus

${COUNT[g.legCount]} printed legs carry the feed at the focus, looking down into the dish. ${INTRO}

## Parts

${legParts(m)}
${
  g.collar
    ? '- Pointer ring for the feed.'
    : `- No feed collar is printed. The crown has ${g.legCount} plain M3 holes, ${2 * (g.crownRadius - 8)} mm across, midway between the legs, for an adapter of your own.`
}

${legSection(m, [g.collar ? 'Put the feed in the collar of the crown: see Feed collar.' : 'Join your feed to the crown.'])}

${strength(m)} ${m.p.feedMode === 1 ? 'Include the adapter and the cable in the weight you enter.' : ''}

## Where the feed goes

${feedLengthText(m)}

${extraSections(m)}

## Notes

${warningList(g)}
`;
}
function secondaryGuide(m) {
  const g = m.feed,
    s = g.secondary;
  return `# Cassegrain secondary

${COUNT[g.legCount]} printed legs carry a convex reflector in front of the focus. It sends the signal back through the hub to a feed behind the dish. ${INTRO}

## Parts

${legParts(m)}
- Secondary reflector. Print it on its flat back, reflecting face up, without support.

${legSection(m, [
  `Seat the M4 insert 0.5 mm deep in the back of the secondary. Hold the secondary against the stem of the crown and join them with the M4 × ${g.screw.length} screw and a washer, from inside the crown.`,
])}

${strength(m)}

## The secondary

A convex hyperboloid: vertex z = ${fix(s.vertex, 2)} mm, ${fix(2 * s.radius)} mm across, rear focus z = ${fix(s.backFocus)} mm. Cover its front with bonded aluminum or copper foil, pressed flat. Metallic paint is not known to conduct well enough. The feed behind the hub, its phase center and its beam are for you to choose.

${extraSections(m)}

## Notes

${warningList(g)}
`;
}
// Where the feed goes at prime focus, in the terms of someone holding a ruler.
function feedLengthText(m) {
  const g = m.feed,
    length = -g.offset;
  return `Put the PHASE CENTER of the feed at the focus, ${fix(m.focal)} mm from the vertex of the dish. For most open round feeds that is the mouth, or a few millimeters inside it. The feed points toward the main dish. ${g.provisional ? 'PROVISIONAL: the feed length below the crown is still 0, so the crown stands at the focus and the legs are too short. Enter the length before you print them.' : `The mouth stands ${length.toFixed(1)} mm below the underside of the crown.`} ${FEED_LENGTH_HELP} Get it right within 5 mm.`;
}
// How the mast's foot is held. With a clamped hub its bolts are those that hold the petals, put in from the front.
const footText = (m, t, g = m.feed) =>
  m.p.hubClamp
    ? `Put the dish together first${m.mount ? ' and on its mount' : ''}, without the mast. ${m.mount ? 'Set the elevation to 90°, so that it faces up.' : 'Lay it on its back with the ends of the bolts hanging free.'} Open the four bolts of the hub from the front until the ${t.flange} mm foot of the mast fits under their washers. Set the foot over the heads${g.collar ? `, the 0 of the cup a little counterclockwise of ${g.zeroAzimuth ? 'the side away from' : 'where'} the small notch in the front of the hub${g.zeroAzimuth ? '' : ' points'}` : ''}. Turn the mast clockwise until the bolts stop it${g.collar ? `: the 0 then faces ${g.zeroAzimuth ? 'away from' : 'the same way as'} the notch` : ''}. Tighten the bolts again, about 0.5 N·m.${m.mount ? '' : ' On a stand of your own hold the nuts behind it with a wrench.'}`
    : `Bolt the foot of the mast to the hub front with the four mount bolts. Their nuts sit on its ${t.flange} mm flange.`;
// The mast, for the disc and the bowl.
function mastSteps(m, seat) {
  const t = m.feed.mast,
    g = m.feed;
  return [
    ...(t.joints.length ? ['Screw the pieces of the mast together until their shoulders meet.'] : []),
    ...(g.collar ? ['Heat-set a short M3 insert in the rib below the rim of the cup.'] : []),
    footText(m, t),
    'Lead the feed cable up through the hub and the mast.',
    `${seat}${g.collar ? ' Tighten the set screw in the rib of the cup.' : ''}`,
  ]
    .map((x, i) => `${i + 1}. ${x}`)
    .join('\n');
}
function collectorGuide(m) {
  const g = m.feed,
    b = g.bowl,
    t = g.mast,
    f = (x) => x.toFixed(1);
  return `# PETAL Gregorian collector

The dish gathers, the bowl folds the focus back down, and the insert sits under the bowl looking up. Rays from the dish converge on the prime focus F1 (z = ${f(b.primaryFocus)} mm), cross it, strike the concave bowl just beyond it and reflect down to the second focus F2 (z = ${f(b.insertFocus)} mm). Put the insert's phase center at F2. The insert, its cup and the mast all stand inside the bowl's shadow, so the only aperture blockage in the middle is the bowl itself: ${(100 * b.blockage).toFixed(1)}%. ${COUNT[g.legCount]} printed legs carry it. ${INTRO}

## How the bowl is shaped

The bowl is a section of a prolate ellipsoid whose two foci are F1 and F2 (the Gregorian condition). Any ray through one focus reflects through the other, so the fold is exact for every ray from the dish. About F1, the surface is t(ψ) = b² / (a + c·cos ψ) with a = ${b.a.toFixed(3)}, b = ${b.b.toFixed(3)} and c = ${b.c.toFixed(3)} mm; ψ is measured from the dish axis.

It is re-solved on every build from the dish diameter and f/D:

- Rim: the bowl edge sits at the dish rim angle ${f(b.rimAngle)}° plus 3° spill margin (${f(b.edgeAngle)}°), so every ray from the dish lands on the bowl.
- Focus spacing: F1 to F2 is ${f(b.primaryFocus - b.insertFocus)} mm, set so the rim ray reaches the insert at ±${b.insertAngle}°.
- Size: the smallest bowl whose shadow still covers the insert cup, or N wavelengths when a frequency is set, or the entered diameter. This one is Ø${f(2 * b.radius)} mm (minimum Ø${f(b.minDiameter)})${b.waves ? `, ${b.waves.toFixed(1)} λ` : ''}.

A deeper dish or a narrower insert angle spreads F1 and F2 further apart, so a smaller bowl still shades the insert. A larger insert needs a larger bowl.

Magnification M = (1 + e) / (1 − e) = ${b.magnification.toFixed(2)}, with eccentricity e = c / a = ${(b.c / b.a).toFixed(3)}. The insert sees the system as an f/D ${b.equivalentFD.toFixed(2)} dish: the dish rim arrives at ±${f(b.rimInsertAngle)}° and the bowl edge at ±${b.insertAngle}°. Choose an insert whose −10 dB beam edge is near ±${b.insertAngle}°.

## Parts

${legParts(m)}
- Collector bowl, Ø${f(2 * b.radius)} mm, 3 mm shell. Print it on its flat top, reflecting face up, without support.
- ${MAST_PRINT(t)}

## The feed on its mast

${mastSteps(m, `Seat the insert in the cup with its phase center ${f(b.offset)} mm above the cup rim (z = ${f(b.insertFocus)} mm).`)}

${legSection(m, [
  `Line the bowl's concave face with bonded aluminum or copper foil, seams pressed flat. Seat the M4 insert 0.5 mm deep in its flat top. Stand the crown${g.stemHeight ? ' with its stem' : ''} on the bowl and join them with the M4 × ${g.screw.length} screw and a washer, from inside the crown.`,
])}

${strength(m)}

## Checks

- Heights run along the dish axis from the paraboloid vertex; the hub front is at z = ${f(t.footZ)} mm.
- Bowl vertex z = ${f(b.vertex)} mm, rim z = ${f(b.edgeZ)} mm.
- Bowl apex to insert: ${f(b.apexToInsert)} mm.${b.nearField ? ` The insert's far field starts at ${f(b.nearField)} mm.` : ''}
- Shadow cone half-angle from the prime focus: ${f(b.shadowAngle)}°. Keep everything under the bowl inside it.

${extraSections(m)}

## Notes

${warningList(g)}
`;
}

function discGuide(m) {
  const g = m.feed,
    d = g.disc,
    t = g.mast,
    layers = Math.round(d.plastic / d.layer);
  return `# PETAL polarizer disc

A flat disc hangs in front of the focus and sends the dish's rays back down to a feed on the hub mast. Copper strips on its underside, over a sheet of plastic and foil, turn a circular signal into a linear one. A plain linear feed then receives left-hand or right-hand circular signals, or linear ones, depending on how the disc is turned. The printed parts are the same for all of them.

${COUNT[g.legCount]} printed legs carry it. ${INTRO}

## Where things stand

Heights run along the dish axis from the vertex of the parabola.

- Focus of the dish: ${fix(d.primaryFocus)} mm. Underside of the disc, with the strips: ${fix(d.faceZ)} mm. Phase center of the feed: ${fix(d.feedZ)} mm.
- Rim of the feed's cup: ${fix(d.cupRim)} mm, ${d.offset ? `${fix(Math.abs(d.offset))} mm ${d.offset > 0 ? 'below' : 'above'} the phase center` : 'level with the phase center. For most open feeds that is the mouth'}. Keep the height within 5 mm.
- Disc: Ø${fix(d.outerDiameter)} mm, ${fix(d.waves)} wavelengths. It is the smallest that hides a feed ${m.p.feedOuter} mm across in its shadow.

## Parts

- Polarizer disc. Print it on its flat back, ridges up, as exported.
- Index plate with the marks LH, LIN, RH and a scale in 5° steps. Print it with the marks up.
${legParts(m)}
- The stem of the crown has eight notches, which catch two springs on the plate every 45°. The fin on the stem is the pointer.
- ${MAST_PRINT(t)}

## Make the disc

1. The plastic between strips and foil must be ${fix(d.plastic, 2)} mm thick, within 0.1 mm. Set the layer height to ${d.layer.toFixed(3)} mm, which makes it ${layers} layers, and print with 100% infill. Measure it with calipers between the ridges at several places. At 0.1 mm off the axial ratio is about 1.2 dB, at 0.2 mm about 2 dB. Print it again if it is further off.
2. Stick one sheet of self-adhesive copper or aluminum foil on the whole flat back. Press it flat, without bubbles, and trim it at the edge. Do not leave a gap. If one sheet is too small, overlap the next one by 10 mm.
3. Turn the disc over. Lay ${d.strip} mm copper tape along every ridge, each strip touching its ridge, all on the same side of their ridges. The first strip runs through the middle. Trim the ends flush with the edge.
4. No strip may touch another strip or the foil on the back. Check a few with a multimeter: there must be no connection.
5. Pierce the three holes. Put the index plate on the foil, marks outward, with an M3 nut in each of its two pockets, and join them with two M3 × ${d.screw} screws from the strip side. A few pieces of thin double-sided tape near the edge keep the plate and disc together.

## The feed on its mast

${mastSteps(m, 'Put the feed in the cup, looking up.')}

${legSection(m, [
  `Hang the disc on the stem of the crown, strips down: M4 × ${pivotScrew(g)} bolt from the strip side with a washer under its head, a washer and a lock nut inside the crown. Tighten the nut only until the disc turns by hand with a light drag and clicks every 45°.`,
])}

${strength(m)}

## Polarizer

${signalText(
  m,
  `First set the feed: turn it in its cup until its probe lies along the line of the pointer on the crown. ${PROBE}

Then turn the disc by its edge, and hold the crown with the other hand. No tools are needed. Read the mark at the pointer.

- **LH**: left-hand circular.
- **RH**: right-hand circular.
- **LIN**: linear, along the pointer. For a linear signal at another angle, turn the feed to that angle in its cup and turn the disc by the same angle on its scale. Between the clicks the lock nut holds it, so give it a little more drag. Within about 8° of a click leave the disc in the click.

This kit is drawn with ${g.polarizer.mark} set${g.collar?.skew ? ` and the feed turned ${g.collar.skew}°` : ''}.`,
)}

${extraSections(m)}

## Notes

${warningList(g)}
`;
}
