# PETAL polarizer disc

A flat disc hangs in front of the focus and sends the dish's rays back down to a feed on the hub mast. Copper strips on its underside, over a sheet of plastic and foil, turn a circular signal into a linear one. A plain linear feed then receives left-hand or right-hand circular signals, or linear ones, depending on how the disc is turned. The printed parts are the same for all of them.

Three printed legs carry it. The legs hook over the rim from outside. Nothing goes through the petals, and nothing is cut or drilled.

Accessory revision 9. Print the legs, the crown and the cap from one kit: they are made for this dish and this feed. Petals of earlier versions have no gap in the front lip and do not take them.

## Where things stand

Heights run along the dish axis from the vertex of the parabola.

- Focus of the dish: 210.0 mm. Underside of the disc, with the strips: 174.3 mm. Phase center of the feed: 138.6 mm.
- Rim of the feed's cup: 138.6 mm, level with the phase center. For most open feeds that is the mouth. Keep the height within 5 mm.
- Disc: Ø134.7 mm, 5.4 wavelengths. It is the smallest that hides a feed 40 mm across in its shadow.

## Parts

- Polarizer disc. Print it on its flat back, ridges up, as exported.
- Index plate with the marks LH, LIN, RH and a scale in 5° steps. Print it with the marks up.
- 3 legs, 6 mm thick, each in 2 pieces with a sleeve, because a whole one does not fit this printer. Print them flat, as exported, without support. Keep the openings: a leg printed solid would shade about four times as much. The free leg is bent on purpose; it straightens when its tip is pressed into the crown.
- Crown. Print it upside down, as exported, without support.
- Cap. Print it head down.
- The stem of the crown has eight notches, which catch two springs on the plate every 45°. The fin on the stem is the pointer.
- Feed mast, one piece from the hub to the cup. Print it standing on its foot.

## Make the disc

1. The plastic between strips and foil must be 2.11 mm thick, within 0.1 mm. Set the layer height to 0.192 mm, which makes it 11 layers, and print with 100% infill. Measure it with calipers between the ridges at several places. At 0.1 mm off the axial ratio is about 1.2 dB, at 0.2 mm about 2 dB. Print it again if it is further off.
2. Stick one sheet of self-adhesive copper or aluminum foil on the whole flat back. Press it flat, without bubbles, and trim it at the edge. Do not leave a gap. If one sheet is too small, overlap the next one by 10 mm.
3. Turn the disc over. Lay 3 mm copper tape along every ridge, each strip touching its ridge, all on the same side of their ridges. The first strip runs through the middle. Trim the ends flush with the edge.
4. No strip may touch another strip or the foil on the back. Check a few with a multimeter: there must be no connection.
5. Pierce the three holes. Put the index plate on the foil, marks outward, with an M3 nut in each of its two pockets, and join them with two M3 × 6 screws from the strip side. A few pieces of thin double-sided tape near the edge keep the plate and disc together.

## The feed on its mast

1. Heat-set a short M3 insert in the rib below the rim of the cup.
2. Bolt the foot of the mast to the hub front with the four mount bolts. Their nuts sit on its 6 mm flange.
3. Lead the feed cable up through the hub and the mast.
4. Put the feed in the cup, looking up. Tighten the set screw in the rib of the cup.

## Fit the legs

1. Join the petals and lay the dish on its back, reflecting face up. On a mount, set the elevation to 90°.
2. Hang the disc on the stem of the crown, strips down: M4 × 45 bolt from the strip side with a washer under its head, a washer and a lock nut inside the crown. Tighten the nut only until the disc turns by hand with a light drag and clicks every 45°.
3. Put each leg together flat on a table. Slide the sleeve onto the piece without the hook, wide end toward the joint. Press the pieces together, tongue into pocket. Slide the sleeve over the joint, toward the hook, until it is tight.
4. Every petal has a gap in the middle of its front lip. The 3 legs go on every second petal, one in each gap.
5. Take a leg by its blade and hold it outside the rim, leaning about 15° outward. Pass the tail under the edge of the dish and swing the leg in until its jaw drops into the gap. It now stands by itself. Fit all legs but one this way.
6. Bring in the crown from the open side. Press the tips of the legs into its slots, over the ribs. Each tip has to go down about 8 mm: that pulls the hook tight. Then fit the last leg.
7. Screw the cap on by hand until it is tight. It locks all legs at once.
8. Mark each leg and its slot with a pen, so that each goes back to the same place.

To take it apart, undo the cap, lift the tips out and swing the legs outward.

The 3 legs hold 185 g. Turning the dish from flat to upright moves the feed about 0.05 mm (calculated, with the hooks taken as loose hinges on a rim of glued petals). One leg buckles at about 34 N, so do not lift the dish by its legs. Nothing here was measured. Wind, creep and heat are not included: use PETG or ASA outdoors, not PLA.

## Polarizer

### Set the signal

First set the feed: turn it in its cup until its probe lies along the line of the pointer on the crown. The probe is the small pin inside the throat. On a feed with a rectangular waveguide flange, its direction is parallel to the short side of the opening. An LNB with two probes at right angles picks one by its supply voltage (13 V or 18 V). Switching the voltage then does the same as turning between LH and RH.

Then turn the disc by its edge, and hold the crown with the other hand. No tools are needed. Read the mark at the pointer.

- **LH**: left-hand circular.
- **RH**: right-hand circular.
- **LIN**: linear, along the pointer. For a linear signal at another angle, turn the feed to that angle in its cup and turn the disc by the same angle on its scale. Between the clicks the lock nut holds it, so give it a little more drag. Within about 8° of a click leave the disc in the click.

This kit is drawn with LIN set.

If you do not know which hand the satellite sends, try LH and then RH. The right one is more than 10 dB stronger, so there is no doubt. LH and RH mean the signal as it leaves the satellite (IEEE definition). The reflections on the way to the feed change the hand, and the marks already allow for that. They are right for this layout only: do not move the disc to a dish with another feed layout.

Turning the round main dish on its axis changes nothing. Only the angle between the polarizer and the probe of the feed counts.

### What the polarizer does, calculated

- Works from 10.87 to 13.27 GHz with an axial ratio under 3 dB, and under about 1 dB from 11.82 to 12.55 GHz.
- Axial ratio at 12.2 GHz: about 0.4 dB when made to size, 2.1 dB with plastic 0.2 mm too thick or too thin. 3 dB costs 0.13 dB of the wanted signal and leaves the other hand 15 dB down.
- Loss: about 0.3 dB. Without a polarizer a linear feed loses 3 dB on a circular signal and hears both hands alike.
- The numbers assume a relative permittivity of 2.75. Solid PETG, PCTG and ASA are usually between 2.6 and 2.9. Print with 100% infill: air in the plastic lowers the value. Do not use filament with carbon or metal in it.
- Nothing here was measured in hardware.

## Feed angle

The cup has a mark every 5° around its rim, from -90 to 90. Draw a line on the feed at its probe. Turn the feed until the line stands at the angle you want, then tighten the set screw in the rib of the cup. Stand the mast so that the 0 points the same way as the pointer on the crown. On the PETAL mount the zero of the scale is level with the horizon when the dish points at it. Angles count counterclockwise as you look at the dish from in front, which is clockwise when you stand behind the dish and face the satellite. An error of 5° costs 0.03 dB and leaves the other direction 21 dB down. 10° costs 0.13 dB and leaves 15 dB.

## What to expect as an antenna

These are calculated estimates. No gain, pattern or axial ratio of this design was measured.

- At 12.2 GHz the wavelength is 24.57 mm. The beam is about 3.4° wide between its half-power points. Aim within 0.70° to lose no more than 0.5 dB.
- Estimated gain: about 32.2 dBi, at an aperture efficiency of 41% (a feed that lights the whole disc; the disc, its shadow and its loss are included).
- Surface error to stay under, all causes together: 0.61 mm RMS (wavelength / 40).
- The feed looks up at the disc and has to light it out to ±61.5°, about 10 dB down there. A round open feed 22 to 25 mm across inside does that.
- The fold costs about 1.9 dB against the same feed at prime focus (estimate). In return any small linear feed receives either hand.
- The disc covers 7.3% of the dish, but it costs about 1.7 dB (estimate), because the feed lights the middle most.
- The 3 printed legs cost about 0.24 dB at 12.2 GHz (calculated for dry plastic, included in the gain). Rain on them can cost about 0.4 dB more.

## Notes

- Prototype: no wind, payload or RF performance rating. The hook, the crown and the thread have not been printed. Print one leg and one petal first, and leave them loaded in the sun for a week.
- Print the legs as they are, with openings. A leg printed solid would shade about four times as much.
- The disc shades 7.3% of the dish. A slimmer feed lets it shrink, and so does a larger dish.
