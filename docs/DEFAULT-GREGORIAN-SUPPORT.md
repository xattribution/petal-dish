# PETAL Gregorian collector

The dish gathers, the bowl folds the focus back down, and the insert sits under the bowl looking up. Rays from the dish converge on the prime focus F1 (z = 168.0 mm), cross it, strike the concave bowl just beyond it and reflect down to the second focus F2 (z = 96.8 mm). Put the insert's phase center at F2. The insert, its cup and the mast all stand inside the bowl's shadow, so the only aperture blockage in the middle is the bowl itself: 4.9%. Four printed legs carry it. The legs hook over the rim from outside. Nothing goes through the petals, and nothing is cut or drilled.

Accessory revision 9. Print the legs, the crown and the cap from one kit: they are made for this dish and this feed. Petals of earlier versions have no gap in the front lip and do not take them.

## How the bowl is shaped

The bowl is a section of a prolate ellipsoid whose two foci are F1 and F2 (the Gregorian condition). Any ray through one focus reflects through the other, so the fold is exact for every ray from the dish. About F1, the surface is t(ψ) = b² / (a + c·cos ψ) with a = 74.101, b = 64.999 and c = 35.581 mm; ψ is measured from the dish axis.

It is re-solved on every build from the dish diameter and f/D:

- Rim: the bowl edge sits at the dish rim angle 61.5° plus 3° spill margin (64.5°), so every ray from the dish lands on the bowl.
- Focus spacing: F1 to F2 is 71.2 mm, set so the rim ray reaches the insert at ±25°.
- Size: the smallest bowl whose shadow still covers the insert cup, or N wavelengths when a frequency is set, or the entered diameter. This one is Ø85.3 mm (minimum Ø85.3).

A deeper dish or a narrower insert angle spreads F1 and F2 further apart, so a smaller bowl still shades the insert. A larger insert needs a larger bowl.

Magnification M = (1 + e) / (1 − e) = 2.85, with eccentricity e = c / a = 0.480. The insert sees the system as an f/D 1.20 dish: the dish rim arrives at ±23.6° and the bowl edge at ±25°. Choose an insert whose −10 dB beam edge is near ±25°.

## Parts

- 4 legs, 6 mm thick, each in one piece. Print them flat, as exported, without support. Keep the openings: a leg printed solid would shade about four times as much. The free leg is bent on purpose; it straightens when its tip is pressed into the crown.
- Crown. Print it on its floor, as exported, without support.
- Cap. Print it head down.
- Collector bowl, Ø85.3 mm, 3 mm shell. Print it on its flat top, reflecting face up, without support.
- Feed mast, one piece from the hub to the cup. Print it standing on its foot.

## The feed on its mast

1. Heat-set a short M3 insert in the rib below the rim of the cup.
2. Put the dish together first, without the mast. Lay it on its back with the ends of the bolts hanging free. Open the four bolts of the hub from the front until the 6 mm foot of the mast fits under their washers. Set the foot over the heads, the 0 of the cup a little counterclockwise of where the small notch in the front of the hub points. Turn the mast clockwise until the bolts stop it: the 0 then faces the same way as the notch. Tighten the bolts again, about 0.5 N·m. On a stand of your own hold the nuts behind it with a wrench.
3. Lead the feed cable up through the hub and the mast.
4. Seat the insert in the cup with its phase center 0.0 mm above the cup rim (z = 96.8 mm). Tighten the set screw in the rib of the cup.

## Fit the legs

1. Join the petals and lay the dish on its back, reflecting face up. On a mount, set the elevation to 90°.
2. Line the bowl's concave face with bonded aluminum or copper foil, seams pressed flat. Seat the M4 insert 0.5 mm deep in its flat top. Stand the crown on the bowl and join them with the M4 × 10 screw and a washer, from inside the crown.
3. Every outer petal has a gap in the middle of its front lip. The first leg goes on the petal that the small notch in the front of the hub points at, the others on every second petal from there.
4. Take a leg by its blade and hold it outside the rim, leaning about 15° outward. Pass the tail under the edge of the dish and swing the leg in until its jaw drops into the gap. It now stands by itself. Fit all legs but one this way.
5. Bring in the crown from the open side and hold it up under the tips. Fit the last leg. Keep a hand under the crown: nothing holds it until the cap is on.
6. Lay the cap on the tips and press it down, about 7 mm, until every tip has dropped over the rib in its slot. That pulls the hooks tight. Screw the cap on by hand until it is tight. The gap below it is then half a millimeter all around; if it is wider, a tip still stands on its rib.
7. Mark each leg and its slot with a pen, so that each goes back to the same place.

To take it apart, hold the crown while you undo the cap, lift the tips out and swing the legs outward.

The 4 legs hold 126 g. Turning the dish from flat to upright moves the feed about 0.05 mm (calculated, with the hooks taken as loose hinges on a rim of glued petals). One leg buckles at about 44 N, so do not lift the dish by its legs. Nothing here was measured. Wind, creep and heat are not included: use PETG or ASA outdoors, not PLA.

## Checks

- Heights run along the dish axis from the paraboloid vertex; the hub front is at z = 3.0 mm.
- Bowl vertex z = 206.5 mm, rim z = 188.3 mm.
- Bowl apex to insert: 109.7 mm.
- Shadow cone half-angle from the prime focus: 15.0°. Keep everything under the bowl inside it.

## Feed angle

The cup has a mark every 5° around its rim, from -90 to 90. Draw a line on the feed at its probe. Turn the feed until the line stands at the angle you want, then tighten the set screw in the rib of the cup. Stand the mast so that the 0 faces the same way as the small notch in the front of the hub. Put the dish on its mount with the small notch in the front of the hub pointing to the side: the zero of the scale is then level with the horizon. Angles count counterclockwise as you look at the dish from in front, which is clockwise when you stand behind the dish and face the satellite. An error of 5° costs 0.03 dB and leaves the other direction 21 dB down. 10° costs 0.13 dB and leaves 15 dB.

Turning the round main dish on its axis changes nothing. Only the angle between the polarizer and the probe of the feed counts.

## What to expect as an antenna

Enter the frequency to get wavelength, beamwidth, gain and tolerances. The bowl covers 4.9% of the dish, but it costs about 0.9 dB (estimate), because the feed lights the middle most.

## Notes

- Prototype: no wind, payload or RF performance rating. The hook, the crown and the thread have not been printed. Print one leg and one petal first, and leave them loaded in the sun for a week.
- Print the legs as they are, with openings. A leg printed solid would shade about four times as much.
- No frequency is entered, so wavelengths, gain and RF tolerances are left out.
- Ellipsoidal ray geometry is not an electromagnetic validation; measure the assembled collector against a reference antenna.
