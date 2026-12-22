# PETAL compact rod support, prime focus

Accessory revision 8: rods fasten directly into the underside of the selected petals, 20 mm inside the rim. There are no rim shoes, backing plates or paired mounting bolts. Regenerate the mount petals, carrier and rod cuts as a matching kit; earlier rods and petals do not interchange. The seam and hub interface is revision 13. Changing rod count may change segmentation.

## Rods and attachment

4 × Ø6.35 mm smooth SOLID aluminum rods; PROVISIONAL cut 218.41 mm each. Do not cut them yet: the length of the feed below the carrier has not been entered. The petal has an angled through-hole and a small continuous underside saddle, chamfered into the shell. A side M3×12 headless set screw bears on the rod through a short M3 heat-set insert (maximum 4 mm long, compatible with the 4.2 mm pilot). The carrier retains its hex nuts. No printed threads or extra petal mounting bolts.

Rod elevation is 39.52°. The lower face crossing is solved from the dish curvature, not a fixed shoe height. Cut = datum span − lower face crossing − upper entrance + 36 mm. Mark 18 mm from each rod end. At the petal, align the mark with the center of the front opening; the through-hole has no floor and the rear end may protrude. This insertion mark is not a claim of 18 mm continuous plastic bearing. At the carrier, retain 16–19 mm engagement without bottoming the rod. RODS.csv gives the actual angles, positions and cuts. Trial-fit long stock before final trimming.

## Printing and assembly

The integrated saddle is designed for the petal's existing side-print orientation. Its compact circular tapers blend into the underside. The rod bore has 45° roof shoulders and a 0.8 mm bridge aligned to print-up. The side screw and insert pilot are circular, nearly vertical in the print orientation. Keep this exported orientation. Nominal diametral rod clearance is 0.35 mm; print one mount petal and verify fit first. The circular lower arc locates the rod; the short roof relief clears the full specified diameter.

Heat-set the short M3 insert from the side, recessed 0.5 mm; then insert the rod through the petal and fit the side screw. Keep the screw loose while aligning the carrier with a height/centering jig. Fit the fourth rod last without preload. Tighten progressively and mark the rods to reveal slip. Petal inserts and carrier hex nuts are distinct items in FEED-HARDWARE.csv.

The carrier prints top-face down. Its rod sockets and nut pockets have a few small overhangs; they should print without support but come out rough, so add local support there if you like. The new petal socket's support-free geometry does not certify the carrier or secondary as support-free. PCTG and ASA still require a fit/slip/temperature test of the printed joint; resin data alone does not rate the assembled part. Use locally solid socket walls and a suitable material profile. Avoid hollow tubing with point screws unless separately engineered for crushing and stiffness.

The carrier has 4 M3 adapter holes on 24 mm BCD and a 12 mm cable opening. The feed collar in this kit bolts to them. Strain-relieve the cable along a rod. Measure height/centering/tilt before and after tightening and warm soaking.

## Frequency and optical meaning

Frequency is unknown; enter it to enable wavelength-based dimensions and accuracy guidance.

Frequency alone does not move the focus of a fixed parabola. Prime focus remains f = D × f/D = 168.000 mm. A phase-center offset can be entered in mm or wavelengths ONLY when supported by the chosen feed design; scaling a generic unknown feed is not valid. The puck lower-face datum is z=168.000 mm; phase-center offset is 0.000 mm along +z.

Put the PHASE CENTER of the feed at the focus. For most open round feeds that is the mouth, or a few millimeters inside it. The feed points toward the main dish. The feed length below the carrier is still 0, so the carrier stands at the focus and the rod cuts are provisional. Feed length below the carrier: measure from the underside of the carrier down to the open mouth of the feed, in mm. PETAL puts that mouth at the focus. An error of 5 mm costs about 0.15 dB at 12 GHz, 8 mm about 0.4 dB and 12 mm about 0.9 dB (calculated). Get it right within 5 mm.

Auto rod sizing screens 4, 5, 6, 6.35, 8, 10, 12 and 12.7 mm SOLID aluminum using E=69 GPa and a deliberately conservative single cantilever with everything the rods carry, 100 g as entered for the feed, applied transversely over the exposed span: δ=FL³/(3EI). Selected-rod result 0.360 mm. Include the adapter and cable in the entered weight. Wind, joint compliance, resonance and creep are excluded. This is not an allowable-load calculation or an RF guarantee. Manual diameter overrides retain an over-budget warning.

## Feed collar

The collar bolts under the carrier and holds a round feed 40 mm across outside.

1. Heat-set 4 short M3 inserts into the narrow end of the collar. Screw the collar to the underside of the carrier, scale downward, with 4 M3 × 20 screws from the top of the carrier.
2. Push the feed in until its back rests on the step, 19.0 mm below the carrier. The cable leaves through the middle. Length below the carrier = 19.0 mm + the length of the feed from its back to its mouth. The collar and rings need at least 45 mm.
3. Clamp the pointer ring on the feed, pointer upward, touching the rim of the collar, with the pointer on the line of the probe. The probe is the small pin inside the throat. On a feed with a rectangular waveguide flange, its direction is parallel to the short side of the opening. An LNB with two probes at right angles picks one by its supply voltage (13 V or 18 V). Switching the voltage then does the same as turning between LH and RH.
4. Turn the feed until the pointer shows the angle you want, then tighten the pinch screw of the collar. The ring keeps the feed at the same height while you turn it.

On the PETAL mount the zero of the scale is level with the horizon when the dish points at it. Angles count counterclockwise as you look at the dish from in front, which is clockwise when you stand behind the dish and face the satellite. For a horizontal signal set 0, for a vertical one 90, then correct for the skew at your location. An error of 5° costs 0.03 dB and leaves the other direction 21 dB down. 10° costs 0.13 dB and leaves 15 dB.

Turning the round main dish on its axis changes nothing. Only the angle between the polarizer and the probe of the feed counts.

## What to expect as an antenna

Enter the frequency to get wavelength, beamwidth, gain and tolerances. The feed has to light the dish out to ±61.5° and be about 10 dB weaker there than straight ahead. A round open feed 0.9 to 1 wavelength across inside does that at f/D 0.42. An LNB made for an offset dish has a narrower beam. It lights only the middle of this dish and costs about 1.6 dB (estimate).

## Notes

- The feed length below the carrier is not entered yet (it is 0), so the rod cut list is provisional. Do not cut rods from it.
- Prototype: no wind, payload or RF performance rating. Small radial screws require physical slip and warm-creep tests.
- Fit the fourth rod last without preload; never use it to pull a warped petal into alignment.
- No frequency is entered, so wavelengths, gain and RF tolerances are left out.

Surface seams/wrinkles count toward the RF error budget. Test one assembled leg for slip and creep, then the complete assembly at several elevations before committing to a full outdoor installation.
