// What the kit says about the feed: manifest, rod cuts, hardware and the guides. Text only, from m.feed.
import { INTERFACE_REVISION } from '../core/interface.js';
import { stockLength } from '../core/params.js';
import { FEED, FEED_LENGTH_HELP } from './optics.js';
import { finBolt, finWidth } from './feed-solids.js';
import { COLLAR, CLAMP } from './clamp-solids.js';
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
const mastManifest = (t) =>
  t.tube
    ? {
        tube_diameter_mm: t.diameter,
        cut_length_mm: t.cutLength,
        lower_end_z_mm: t.footTop,
        upper_end_z_mm: t.tubeTop,
      }
    : { printed_pedestal: true, top_z_mm: t.tubeTop };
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
const rfManifest = ({ gain, efficiency, beamwidth, blockage, warnings }) => ({
  note: 'calculated estimates; nothing was measured',
  gain_dBi: gain,
  aperture_efficiency: efficiency,
  beamwidth_degrees: beamwidth,
  blockage_loss_dB: blockage?.loss ?? null,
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
    legs: m.feed.rodCount,
    rod_diameter_mm: g.rodDiameter,
    stock: 'smooth solid aluminum rod (screen assumes E = 69 GPa)',
    cut_length_mm: g.cutLength,
    socket_end_span_mm: g.pivotDistance,
    nominal_insertion_each_end_mm: 18,
    carrier_engagement_range_mm: [16, 19],
    petal_attachment: 'integrated underside through-bore and short M3 heat-set insert side screw',
    petal_bore_roof: '45-degree shoulders and 0.8 mm bridge relative to petal print-up',
    carrier_lower_face_z_mm: g.carrierFace,
    phase_center_offset_mm: g.offset,
    frequency_GHz: m.p.frequencyGHz || null,
    wavelength_mm: g.lambda,
    surface_rms_screen_mm: g.surfaceRmsBudget,
    rod_deflection_screen_mm: g.screenDeflection,
    rod_deflection_budget_mm: g.targetDeflection,
    payload_input_g: m.p.feedPayload,
    rod_load_g: Math.round(g.rodLoad),
    puck_core_diameter_mm: 44,
    lower_bore_entrance_mm: g.lowerEntrance,
    upper_bore_entrance_mm: g.upperEntrance,
    adapter_bolt_circle_mm: 24,
    adapter_bolts: `${m.feed.rodCount} × M3 midway between rods; ${g.collar?.kind === 'collar' ? 'the feed collar bolts here' : 'feed-specific adapter required'}`,
    rod_cuts_provisional: g.provisional,
    legs_geometry: g.legs,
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
export function rodCSV(m) {
  if (!m.feed) return '';
  const g = m.feed;
  return (
    'leg,stock,diameter_mm,datum_span_mm,lower_face_crossing_mm,upper_bore_entrance_mm,lower_insertion_mark_mm,upper_insertion_mark_mm,cut_length_mm,cut_length_inches,azimuth_degrees,rod_elevation_degrees,lower_rod_end_z_mm,upper_rod_end_z_mm,status\n' +
    m.feed.legs
      .map((l) =>
        [
          l.number,
          'smooth solid aluminum',
          m.feed.rodDiameter,
          l.pivotDistance.toFixed(3),
          g.lowerEntrance.toFixed(3),
          g.upperEntrance.toFixed(3),
          FEED.engagement,
          +g.upperEngagement.toFixed(2),
          l.cutLength.toFixed(3),
          (l.cutLength / 25.4).toFixed(4),
          ((l.angle * 180) / Math.PI).toFixed(3),
          m.feed.rodAngle.toFixed(3),
          l.lowerRodEnd[2].toFixed(3),
          l.upperRodEnd[2].toFixed(3),
          g.provisional ? 'provisional: enter the feed length before cutting' : 'final',
        ].join(','),
      )
      .join('\n') +
    '\n' +
    (g.mast?.tube
      ? [
          'mast',
          'tube with the insert cable inside',
          g.mast.diameter,
          '',
          '',
          '',
          '',
          '',
          g.mast.cutLength.toFixed(3),
          (g.mast.cutLength / 25.4).toFixed(4),
          '',
          90,
          g.mast.footTop.toFixed(3),
          g.mast.tubeTop.toFixed(3),
          'final',
        ].join(',') + '\n'
      : '')
  );
}
const PETAL_ROWS = (n) => [
  {
    item: 'petal rod-retention screw',
    spec: 'M3 × 12',
    quantity: n,
    note: 'Headless side set screw into a short M3 insert; rounded tip against solid rod.',
  },
  {
    item: 'petal retention insert',
    spec: 'short M3 / maximum 4 mm / compatible with 4.2 mm pilot',
    quantity: n,
    note: 'Heat-set from the side, recessed 0.5 mm. Test insert fit before printing the dish.',
  },
];
// The secondary's screw, from the top of the carrier 5 mm into the blind insert: a stock length, with enough 1 mm
// washers under the head that it does not go deeper.
export function secondaryScrew(g) {
  const length = stockLength(g.stemHeight + 25);
  return { length, washers: length - g.stemHeight - 21 };
}
export function feedHardware(m) {
  if (!m.feed) return [];
  const g = m.feed,
    n = g.rodCount,
    screw = g.secondary && secondaryScrew(g);
  if (g.bowl) return [...collectorHardware(m), ...holdHardware(m)];
  return [
    ...PETAL_ROWS(n),
    {
      item: 'carrier rod-retention screw',
      spec: 'M3 × 10',
      quantity: n,
      note: 'Real M3 hex nut in carrier side pocket.',
    },
    {
      item: 'carrier retention nut',
      spec: 'M3 hex / 5.5 mm AF / 2.4 mm thickness',
      quantity: n,
      note: 'Carrier pocket allows 5.8 mm AF.',
    },
    ...(g.secondary
      ? [
          {
            item: 'secondary screw',
            spec: `M4 × ${screw.length}`,
            quantity: 1,
            note: `${g.stemHeight + 16} mm puck/stem stack + ${screw.washers} mm metal washer/spacer stack; nominal 5 mm entry.`,
          },
          {
            item: 'M4 washer',
            spec: '1 mm thick',
            quantity: screw.washers,
            note: `${screw.washers} mm total metal spacer/washer stack`,
          },
          {
            item: 'secondary insert',
            spec: 'short M4 / maximum 6 mm / compatible with 5.6 mm pilot',
            quantity: 1,
            note: '7 mm blind pocket; insert 0.5 mm below the flat back',
          },
        ]
      : []),
    ...(g.disc ? [...discHardware(g), ...mastHardware(g.mast, 'feed cup')] : []),
    ...holdHardware(m),
  ];
}
// How the mast's foot is held. With a clamped hub its bolts are those that hold the petals, put in from the front.
const footText = (m, t) => {
  const foot = t.tube ? 'mast foot' : 'pedestal';
  return m.p.hubClamp
    ? `Put the ${foot} on the front of the hub's cap before you clamp the petals: the four mount bolts go through it first, heads and washers on its ${t.flange} mm flange.`
    : `Bolt the ${foot} to the hub front with the four mount through bolts. The nuts sit on top of its ${t.flange} mm flange.`;
};
const mastHardware = (t, cup) =>
  t.tube
    ? [
        {
          item: cup === 'feed cup' ? 'feed mast tube' : 'insert mast tube',
          spec: `Ø${t.diameter} mm tube, cut ${t.cutLength.toFixed(1)} mm`,
          quantity: 1,
          note: `Aluminum or rigid conduit. The ${cup === 'feed cup' ? 'feed' : 'insert'} cable runs inside it and out through the hub center.`,
        },
        {
          item: 'mast set screw',
          spec: 'M3 × 8 cup point',
          quantity: 2,
          note: `One in the mast foot, one in the ${cup}, each into a short M3 insert.`,
        },
        {
          item: 'mast retention insert',
          spec: 'short M3 / maximum 4 mm / compatible with 4.2 mm pilot',
          quantity: 2,
          note: 'Heat-set into the rib on each socket.',
        },
      ]
    : [];
// Bolt from the strip side through disc, plate, stem and carrier, a washer at each end and a lock nut on top.
export const pivotScrew = (g) => stockLength(g.disc.total + g.stemHeight + 16 + 2 + 5 + 1);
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
      note: 'Head on the strip side, through the middle of the disc, the plate, the stem and the carrier.',
    },
    {
      item: 'disc pivot lock nut',
      spec: 'M4 nyloc',
      quantity: 1,
      note: 'On top of the carrier. Tighten only until the disc turns with a light drag.',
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
  if (collar?.kind === 'collar')
    rows.push(
      {
        item: 'feed collar screw',
        spec: `M3 × ${COLLAR.screw} socket head`,
        quantity: m.feed.rodCount,
        note: 'Down through the carrier into the collar, one washer under each head.',
      },
      { item: 'feed collar washer', spec: 'M3 / 0.5 mm', quantity: m.feed.rodCount },
      {
        item: 'feed collar insert',
        spec: 'short M3 / maximum 4 mm / compatible with 4.2 mm pilot',
        quantity: m.feed.rodCount,
        note: 'Heat-set into the narrow end of the collar, recessed 0.5 mm.',
      },
    );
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
function collectorHardware(m) {
  const g = m.feed,
    n = m.feed.rodCount,
    bolt = finBolt(g.rodDiameter),
    W = finWidth(g.rodDiameter),
    width = W.hi - W.lo,
    len = stockLength(width + (bolt.size === 3 ? 1 : 0.6) + bolt.size * 1.4 + 1);
  return [
    ...PETAL_ROWS(n),
    {
      item: 'bowl rod bolt',
      spec: `M${bolt.size} × ${len} socket head`,
      quantity: n,
      note: `Across each rod seat's flat faces (${width.toFixed(1)} mm) and through the rod. Fit the rod, then drill Ø${bolt.size + 0.2} through it using the seat's cross hole as the guide.`,
    },
    { item: 'bowl rod nut', spec: `M${bolt.size} nyloc`, quantity: n },
    {
      item: 'bowl rod washer',
      spec: `M${bolt.size}`,
      quantity: 2 * n,
      note: 'One under the head, one under the nut, on the flat fin faces.',
    },
    ...mastHardware(g.mast, 'insert cup'),
  ];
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
      'On the PETAL mount the zero of the scale is level with the horizon when the dish points at it. Angles count counterclockwise as you look at the dish from in front, which is clockwise when you stand behind the dish and face the satellite.',
    error =
      'An error of 5° costs 0.03 dB and leaves the other direction 21 dB down. 10° costs 0.13 dB and leaves 15 dB.';
  if (!c) return '';
  const turn = m.feed.polarizer ? '' : `\n\n${TURN_DISH}`;
  if (c.kind === 'cup')
    return `## Feed angle

The cup has a mark every 5° around its rim, from -90 to 90. Draw a line on the feed at its probe. Turn the feed until the line stands at the angle you want, then tighten the set screw in the rib of the cup. Turn the cup on the mast so that its 0 ${m.feed.disc ? 'points the same way as the pointer on the carrier' : 'is level'}. ${level} ${error}${turn}`;
  return `## Feed collar

The collar bolts under the carrier and holds a round feed ${m.p.feedOuter} mm across outside.

1. Heat-set ${m.feed.rodCount} short M3 inserts into the narrow end of the collar. Screw the collar to the underside of the carrier, scale downward, with ${m.feed.rodCount} M3 × ${COLLAR.screw} screws from the top of the carrier.
2. Push the feed in until its back rests on the step, ${fix(c.seat)} mm below the carrier. The cable leaves through the middle. Length below the carrier = ${fix(c.seat)} mm + the length of the feed from its back to its mouth. The collar and rings need at least ${Math.ceil(c.minLength)} mm.
3. Clamp the pointer ring on the feed, pointer upward, touching the rim of the collar, with the pointer on the line of the probe. ${PROBE}
4. Turn the feed until the pointer shows the angle you want, then tighten the pinch screw of the collar. The ring keeps the feed at the same height while you turn it.

${level} For a horizontal signal set 0, for a vertical one 90, then correct for the skew at your location. ${error}${turn}`;
}
const extraSections = (m) => [cartridgeSection(m), scaleSection(m), rfSection(m)].filter(Boolean).join('\n\n');
export function feedGuide(m) {
  if (!m.feed) return '';
  const g = m.feed;
  if (g.bowl) return collectorGuide(m);
  if (g.disc) return discGuide(m);
  return `# PETAL compact rod support, ${g.mode === 'cassegrain' ? 'Cassegrain' : 'prime focus'}\n\nAccessory revision ${FEED.revision}: rods fasten directly into the underside of the selected petals${g.datum.r < m.p.diameter / 2 - 20.5 ? `, ${Math.round(g.datum.r)} mm from the dish axis, which keeps each rod at most ${Math.round(g.cutLength)} mm long` : ', 20 mm inside the rim'}. There are no rim shoes, backing plates or paired mounting bolts. Regenerate the mount petals, carrier and rod cuts as a matching kit; earlier rods and petals do not interchange. The seam and hub interface is revision ${INTERFACE_REVISION}. Changing rod count may change segmentation.\n\n## Rods and attachment\n\n${m.feed.rodCount} × Ø${g.rodDiameter} mm smooth SOLID aluminum rods; ${g.provisional ? 'PROVISIONAL' : 'nominal'} cut ${g.cutLength.toFixed(2)} mm each.${g.provisional ? ' Do not cut them yet: the length of the feed below the carrier has not been entered.' : ''} The petal has an angled through-hole and a small continuous underside saddle, chamfered into the shell. A side M3×12 headless set screw bears on the rod through a short M3 heat-set insert (maximum 4 mm long, compatible with the 4.2 mm pilot). The carrier retains its hex nuts. No printed threads or extra petal mounting bolts.\n\nRod elevation is ${g.rodAngle.toFixed(2)}°. The lower face crossing is solved from the dish curvature, not a fixed shoe height. Cut = datum span − lower face crossing − upper entrance + 36 mm. Mark 18 mm from each rod end. At the petal, align the mark with the center of the front opening; the through-hole has no floor and the rear end may protrude. This insertion mark is not a claim of 18 mm continuous plastic bearing. At the carrier, retain 16–19 mm engagement without bottoming the rod. RODS.csv gives the actual angles, positions and cuts. Trial-fit long stock before final trimming.\n\n## Printing and assembly\n\nThe integrated saddle is designed for the petal's existing side-print orientation. Its compact circular tapers blend into the underside. The rod bore has 45° roof shoulders and a 0.8 mm bridge aligned to print-up. The side screw and insert pilot are circular, nearly vertical in the print orientation. Keep this exported orientation. Nominal diametral rod clearance is ${m.p.rodClearance.toFixed(2)} mm; print one mount petal and verify fit first. The circular lower arc locates the rod; the short roof relief clears the full specified diameter.\n\nHeat-set the short M3 insert from the side, recessed 0.5 mm; then insert the rod through the petal and fit the side screw. Keep the screw loose while aligning the carrier with a height/centering jig. Fit the fourth rod last without preload. Tighten progressively and mark the rods to reveal slip. Petal inserts and carrier hex nuts are distinct items in FEED-HARDWARE.csv.\n\nThe carrier prints top-face down. Its rod sockets and nut pockets have a few small overhangs; they should print without support but come out rough, so add local support there if you like. The new petal socket's support-free geometry does not certify the carrier or secondary as support-free. PCTG and ASA still require a fit/slip/temperature test of the printed joint; resin data alone does not rate the assembled part. Use locally solid socket walls and a suitable material profile. Avoid hollow tubing with point screws unless separately engineered for crushing and stiffness.\n\nThe carrier has ${m.feed.rodCount} M3 adapter holes on 24 mm BCD and ${g.secondary ? 'a central M4 clearance hole' : 'a 12 mm cable opening'}. ${g.collar ? 'The feed collar in this kit bolts to them.' : 'A feed-specific adapter and its hardware remain separate.'} Strain-relieve the cable along a rod. Measure height/centering/tilt before and after tightening and warm soaking.\n\n## Frequency and optical meaning\n\n${g.lambda ? `Frequency ${m.p.frequencyGHz} GHz gives wavelength ${g.lambda.toFixed(3)} mm. Surface RMS screening target λ/40 = ${g.surfaceRmsBudget.toFixed(3)} mm, including printing, assembly and metallization errors. This is a design budget, not measured accuracy. The rod screening budget is min(1 mm, λ/50) = ${g.targetDeflection.toFixed(3)} mm.` : 'Frequency is unknown; enter it to enable wavelength-based dimensions and accuracy guidance.'}\n\nFrequency alone does not move the focus of a fixed parabola. Prime focus remains f = D × f/D = ${m.focal.toFixed(3)} mm. A phase-center offset can be entered in mm or wavelengths ONLY when supported by the chosen feed design; scaling a generic unknown feed is not valid. The puck lower-face datum is z=${g.carrierFace.toFixed(3)} mm; phase-center offset is ${g.offset.toFixed(3)} mm along +z.\n\n${g.secondary ? `The secondary is a convex hyperboloid toward the main dish: vertex z=${g.secondary.vertex.toFixed(3)} mm, diameter ${(2 * g.secondary.radius).toFixed(3)} mm, rear focus z=${g.secondary.backFocus.toFixed(3)} mm. Automatic mode targets the entered secondary wavelength count (minimum 56 mm mechanical diameter), solves its position and then recalculates rod lengths and angles. Above 25% dish diameter it rejects the combination; choose prime focus or a larger dish. These are engineering screening limits, not optimized RF dimensions. Its back is flat, with one blind Ø5.6×7 mm insert pocket in the middle. Install a short M4 insert at least 0.5 mm recessed, maximum 6 mm long; use M4×${secondaryScrew(g).length} with a ${secondaryScrew(g).washers} mm metal washer/spacer stack through the ${g.stemHeight + 16} mm puck/stem stack. Verify actual engagement and leave the reflective face intact. The secondary prints on its flat back, reflecting face up, without support. The rear RF feed, phase center, polarization and illumination must be designed separately.` : feedLengthText(m)}\n\nAuto rod sizing screens 4, 5, 6, 6.35, 8, 10, 12 and 12.7 mm SOLID aluminum using E=69 GPa and a deliberately conservative single cantilever with everything the rods carry, ${Math.round(g.rodLoad)} g${g.secondary ? ' for the carrier and the secondary' : ' as entered for the feed'}, applied transversely over the exposed span: δ=FL³/(3EI). Selected-rod result ${g.screenDeflection.toFixed(3)} mm. ${g.secondary ? '' : 'Include the adapter and cable in the entered weight. '}Wind, joint compliance, resonance and creep are excluded. This is not an allowable-load calculation or an RF guarantee. Manual diameter overrides retain an over-budget warning.\n\n${extraSections(m)}\n\n## Notes\n\n${warningList(g)}\n\n${g.secondary ? 'Coat the dish-facing secondary surface with continuous bonded aluminum/copper foil or a verified conductive coating; ordinary metallic paint is not sufficient evidence of RF conductivity. Keep datums, bores and the flat back clean. ' : ''}Surface seams/wrinkles count toward the RF error budget. Test one assembled leg for slip and creep, then the complete assembly at several elevations before committing to a full outdoor installation.\n`;
}
// Where the feed goes at prime focus, in the terms of someone holding a ruler.
function feedLengthText(m) {
  const g = m.feed,
    length = -g.offset;
  return `Put the PHASE CENTER of the feed at the focus. For most open round feeds that is the mouth, or a few millimeters inside it. The feed points toward the main dish. ${g.provisional ? 'The feed length below the carrier is still 0, so the carrier stands at the focus and the rod cuts are provisional.' : `The mouth stands ${length.toFixed(1)} mm below the underside of the carrier.`} ${FEED_LENGTH_HELP} Get it right within 5 mm.`;
}
function collectorGuide(m) {
  const g = m.feed,
    b = g.bowl,
    t = g.mast,
    f = (x) => x.toFixed(1),
    bolt = finBolt(g.rodDiameter);
  return `# PETAL Gregorian collector

The dish gathers, the bowl folds the focus back down, and the insert sits under the bowl looking up. Rays from the dish converge on the prime focus F1 (z = ${f(b.primaryFocus)} mm), cross it, strike the concave bowl just beyond it and reflect down to the second focus F2 (z = ${f(b.insertFocus)} mm). Put the insert's phase center at F2. The insert, its cup and the mast all stand inside the bowl's shadow, so the only aperture blockage is the bowl itself: ${(100 * b.blockage).toFixed(1)}%.

## How the bowl is shaped

The bowl is a section of a prolate ellipsoid whose two foci are F1 and F2 (the Gregorian condition). Any ray through one focus reflects through the other, so the fold is exact for every ray from the dish. About F1, the surface is t(ψ) = b² / (a + c·cos ψ) with a = ${b.a.toFixed(3)}, b = ${b.b.toFixed(3)} and c = ${b.c.toFixed(3)} mm; ψ is measured from the dish axis.

It is re-solved on every build from the dish diameter and f/D:

- Rim: the bowl edge sits at the dish rim angle ${f(b.rimAngle)}° plus 3° spill margin (${f(b.edgeAngle)}°), so every ray from the dish lands on the bowl.
- Focus spacing: F1 to F2 is ${f(b.primaryFocus - b.insertFocus)} mm, set so the rim ray reaches the insert at ±${b.insertAngle}°.
- Size: the smallest bowl whose shadow still covers the insert cup, or N wavelengths when a frequency is set, or the entered diameter. This one is Ø${f(2 * b.radius)} mm (minimum Ø${f(b.minDiameter)})${b.waves ? `, ${b.waves.toFixed(1)} λ` : ''}.

A deeper dish or a narrower insert angle spreads F1 and F2 further apart, so a smaller bowl still shades the insert. A larger insert needs a larger bowl.

Magnification M = (1 + e) / (1 − e) = ${b.magnification.toFixed(2)}, with eccentricity e = c / a = ${(b.c / b.a).toFixed(3)}. The insert sees the system as an f/D ${b.equivalentFD.toFixed(2)} dish: the dish rim arrives at ±${f(b.rimInsertAngle)}° and the bowl edge at ±${b.insertAngle}°. Choose an insert whose −10 dB beam edge is near ±${b.insertAngle}°.

## Parts

- Collector bowl, Ø${f(2 * b.radius)} mm, 3 mm shell. The wall thickens into ${m.feed.rodCount} rod seats between the flat top and the rim, so nothing hangs below the rim. Prints on its flat top with the reflecting face up; no supports.
${
  t.tube
    ? `- Mast foot: bolts to the hub front through the four mount holes. Prints flange down.
- Insert cup: Ø${m.p.collectorDiameter} mm bore, ${f(t.cupDepth)} mm deep, on the mast tube. Prints socket down.
- Mast tube: Ø${t.diameter} mm, cut ${f(t.cutLength)} mm. Aluminum or rigid conduit; the insert cable runs inside it.`
    : `- Insert pedestal: one printed column from the hub front to the insert cup (this dish is too deep for a tube). Prints flange down.`
}

## Assembly

1. Heat-set the M3 inserts: one in each petal rod socket${t.tube ? ' and one in the rib of the mast foot and insert cup' : ''}${g.collar ? ', and one in the rib under the rim of the cup' : ''}.
2. ${footText(m, t)}
${
  t.tube
    ? `3. Feed the insert cable through the tube, seat the tube in the foot and the cup, and snug both set screws.
4. Seat the insert in the cup with its phase center ${f(b.offset)} mm above the cup rim (z = ${f(b.insertFocus)} mm).`
    : `3. Feed the insert cable up through the hub center and pedestal.
4. Seat the insert in the cup with its phase center ${f(b.offset)} mm above the cup rim (z = ${f(b.insertFocus)} mm).`
}
5. Mark each of the ${m.feed.rodCount} × Ø${g.rodDiameter} mm rods (cut ${f(g.cutLength)} mm) 18 mm from the petal end and ${+g.upperEngagement.toFixed(1)} mm from the bowl end. Fit them into the petals, then push them into the bowl's rod seats up to the marks. Center the bowl over the hub, drill each rod Ø${bolt.size + 0.2} through the seat's cross hole, then fit the M${bolt.size} bolts with a washer on each flat face and a nyloc.
6. Line the bowl's concave face with bonded aluminum or copper foil, seams pressed flat.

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

Accessory revision ${FEED.revision}. Print the mount petals, carrier, disc, plate and cup as one kit, and cut the rods from RODS.csv.

## Where things stand

Heights run along the dish axis from the vertex of the parabola.

- Focus of the dish: ${fix(d.primaryFocus)} mm. Underside of the disc, with the strips: ${fix(d.faceZ)} mm. Phase center of the feed: ${fix(d.feedZ)} mm.
- Rim of the feed's cup: ${fix(d.cupRim)} mm, ${d.offset ? `${fix(Math.abs(d.offset))} mm ${d.offset > 0 ? 'below' : 'above'} the phase center` : 'level with the phase center. For most open feeds that is the mouth'}. Keep the height within 5 mm.
- Disc: Ø${fix(d.outerDiameter)} mm, ${fix(d.waves)} wavelengths. It is the smallest that hides a feed ${m.p.feedOuter} mm across in its shadow.

## Parts

- Polarizer disc. Print it on its flat back, ridges up, as exported.
- Index plate with the marks LH, LIN, RH and a scale in 5° steps. Print it with the marks up.
- Feed carrier with a stem. Eight notches in the stem catch two springs on the plate every 45°. The fin on the stem is the pointer. The rod sockets of the carrier may need a little support in the slicer.
${
  t.tube
    ? `- Mast foot, feed cup and a tube Ø${t.diameter} mm, cut ${fix(t.cutLength)} mm.`
    : '- Feed pedestal: one printed column from the hub to the cup, because this dish is too deep for a tube.'
}
- ${g.rodCount} solid aluminum rods Ø${g.rodDiameter} mm, cut ${fix(g.cutLength)} mm. Mark 18 mm from each end.

## Make the disc

1. The plastic between strips and foil must be ${fix(d.plastic, 2)} mm thick, within 0.1 mm. Set the layer height to ${d.layer.toFixed(3)} mm, which makes it ${layers} layers, and print with 100% infill. Measure it with calipers between the ridges at several places. At 0.1 mm off the axial ratio is about 1.2 dB, at 0.2 mm about 2 dB. Print it again if it is further off.
2. Stick one sheet of self-adhesive copper or aluminum foil on the whole flat back. Press it flat, without bubbles, and trim it at the edge. Do not leave a gap. If one sheet is too small, overlap the next one by 10 mm.
3. Turn the disc over. Lay ${d.strip} mm copper tape along every ridge, each strip touching its ridge, all on the same side of their ridges. The first strip runs through the middle. Trim the ends flush with the edge.
4. No strip may touch another strip or the foil on the back. Check a few with a multimeter: there must be no connection.
5. Pierce the three holes. Put the index plate on the foil, marks outward, with an M3 nut in each of its two pockets, and join them with two M3 × ${d.screw} screws from the strip side. A few pieces of thin double-sided tape near the edge keep the plate and disc together.

## Assemble

1. Heat-set an M3 insert in each petal rod socket${t.tube ? ', in the rib of the mast foot and in the rib of the cup' : ''}${g.collar ? '. The cup takes a second one, in the rib under its rim' : ''}.
2. ${footText(m, t)}
3. ${t.tube ? 'Run the feed cable through the tube. Seat the tube in the foot and the cup, and tighten both set screws.' : 'Run the feed cable up through the hub and the pedestal.'} Put the feed in the cup, looking up.
4. Hang the disc on the stem of the carrier, strips down: M4 × ${pivotScrew(g)} bolt from the strip side with a washer under its head, a washer and a lock nut on top of the carrier. Tighten the nut only until the disc turns by hand with a light drag and clicks every 45°.
5. Fit the rods into the petals and the carrier. Center the disc over the hub and check that it is square to the axis before you tighten the rod screws.

## Polarizer

${signalText(
  m,
  `First set the feed: turn it in its cup until its probe lies along the line of the pointer on the carrier. ${PROBE}

Then turn the disc by its edge. No tools are needed. Read the mark at the pointer.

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
