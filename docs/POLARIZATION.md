# Receiving circular and linear signals

This page explains the polarizers and the feed angle scale: which part to choose, how to set it, how the sizes are worked out, and what is not known. Accessory revision 8.

Every figure here is calculated. No axial ratio, gain, loss or band was measured in hardware.

## Which part to choose

A satellite sends its signal with a polarization. It can be linear, at some angle, or circular, turning left-hand or right-hand. A simple feed has one straight probe and receives linear signals along that probe. On a circular signal it loses 3 dB and hears both hands alike.

| You have | Use | Settings |
| --- | --- | --- |
| Linear signal, round feed at prime focus | Feed collar | Turn the feed in the collar |
| Linear signal, feed on the hub mast | Scale on the feed cup | Turn the feed in the cup |
| Circular signal, feed with a round, straight, open throat | Polarizer cartridge (prime focus or collector) | LH, RH, LIN |
| Circular signal, any other small linear feed | Polarizer disc (its own feed layout) | LH, RH, LIN, or any linear angle |

A flat LNB, a closed cap or a horn that widens from the throat does not take the cartridge. The disc does not care what the feed looks like, as long as it is small and lights the whole disc.

**Turning the round main dish changes nothing.** The dish is the same from every side. Only the angle between the polarizer and the probe of the feed counts.

## Setting it

1. Find the probe. It is the small pin inside the throat. On a rectangular waveguide flange, its direction is parallel to the short side of the opening.
2. Line the pointer up with the probe. On the cartridge it is the pointer of the index ring, marked PROBE. On the disc it is the fin on the stem of the crown.
3. Turn the polarizer until the mark you want stands at the pointer: LH, RH or LIN. It clicks every 45°.
4. If you do not know the hand, try LH and then RH. The right one is more than 10 dB stronger.

LH and RH follow the IEEE definition and mean the signal as it leaves the satellite. Some older texts on optics use the opposite names.

For a linear signal use LIN and set the angle with the feed. With the disc, turn the feed to the angle and turn the disc by the same angle. Angles count counterclockwise as seen from in front of the dish. An error of 5° costs 0.03 dB and leaves the other direction 21 dB down; 10° costs 0.13 dB and leaves 15 dB; 20° costs 0.54 dB and leaves 9 dB.

The printed parts are identical for all settings. The `polarization` and `feedSkew` settings only turn the parts in the view and change the text.

## Why the marks differ between layouts

A reflection swaps the hand of a circular wave. At prime focus the signal is reflected once, in a collector or a Cassegrain twice, and on the strip disc the polarizer is itself a reflector. The feed also faces down at prime focus and up in the other layouts, so its mouth is seen mirrored. The marks take all of this into account. Do not move a cartridge and its ring to a dish with another feed layout.

Angles of the slab or the strips from the probe, counterclockwise as seen from in front of the dish:

| Signal | Cartridge slab | Cartridge slab, seen in the feed's own mouth at prime focus | Disc strips |
| --- | --- | --- | --- |
| Left-hand circular | -45° | +45° | +45° |
| Right-hand circular | +45° | -45° | -45° |
| Linear | 90° | 90° | 0° |

`tests/polarizer.test.mjs` derives these again from field vectors, for every layout and both hands.

## Throat cartridge

A plastic slab stands across a thin sleeve that slides into the throat. The part of the wave along the slab travels slower than the part across it. The slab is long enough for a difference of a quarter of a period, which turns a circular wave into a linear one. The V notches at both ends keep reflections low.

`slab thickness = 0.124 × bore`, `notch = 0.48 λ`, `straight part = (90° - the share of both notches) / (difference per mm)`

The difference per mm comes from a table of waveguide solutions for `frequency × bore` from 200 to 250 GHz mm and is scaled with `(permittivity - 1)`. The sleeve wall (0.8 mm) and the air around it (0.15 mm) are the same in every size. They take a larger share of a small throat and weaken the slab there, so a factor for the bore corrects the table. Outside the range PETAL refuses and names the throat that would fit. Below it the wave hardly travels down the throat (the cutoff is at 175.7 GHz mm). Above it the sizes were not calculated. A second wave type can travel in the throat from 229.5 GHz mm; a centered slab does not excite it.

| Throat | Frequency | Slab | Notch | Straight | Total | Under 3 dB axial ratio |
| --- | --- | --- | --- | --- | --- | --- |
| 28.5 mm | 7.5 GHz | 3.6 mm | 19 mm | 29.9 mm | 67.9 mm | 6.90 to 9.00 GHz |
| 20 mm | 11.7 GHz | 2.4 mm | 12 mm | 23.1 mm | 47.1 mm | 10.06 to 14.04 GHz |
| 20 mm | 12.2 GHz | 2.4 mm | 12 mm | 22.1 mm | 46.1 mm | 10.49 to 14.50 GHz |
| 17.475 mm | 12.2 GHz | 2.2 mm | 12 mm | 19.8 mm | 43.8 mm | 11.26 to 14.64 GHz |
| 16 mm | 14 GHz | 2.0 mm | 10 mm | 19.0 mm | 39.0 mm | 12.30 to 16.80 GHz |

The throat has to be round and straight for the length of the cartridge plus 8 mm in front of the probe. Estimated loss: 0.21 dB.

The index ring clamps on the outside of the feed. The flange of the cartridge clicks into it at eight positions. Both print without support.

## Polarizer disc

The disc is a flat mirror in front of the focus, facing the dish. It folds the focus down to a feed on the hub mast. Its face carries copper strips on a sheet of plastic over foil. The part of the wave along the strips returns with another delay than the part across them. With the right plastic thickness the difference is a quarter of a period.

- Focal length `f`, disc a distance `h` below the focus: strips at `f - h`, phase center of the feed at `f - 2h`.
- The disc is the smallest one that hides the feed and its cup in its own shadow. A slimmer feed gives a smaller disc. On a 500 mm dish of f/D 0.42 at 12.2 GHz: 107 mm across the strips for a feed 24 mm across, 132 mm for 40 mm (110 and 135 mm over the plastic edge). It is up to 9 mm smaller when the phase center of the feed lies 10 mm or more above its cup.
- Pitch is twice the tape width, between 0.2 and 0.3 wavelengths.

| Frequency | Tape | Pitch | Plastic | Under 3 dB axial ratio | Under 1 dB |
| --- | --- | --- | --- | --- | --- |
| 7.5 GHz | 4 mm | 8 mm | 3.60 mm | 6.61 to 8.23 GHz | 7.24 to 7.74 GHz |
| 10.7 GHz | 3 mm | 6 mm | 2.49 mm | 9.46 to 11.71 GHz | 10.34 to 11.03 GHz |
| 11.7 GHz | 3 mm | 6 mm | 2.22 mm | 10.40 to 12.75 GHz | 11.32 to 12.04 GHz |
| 12.2 GHz | 3 mm | 6 mm | 2.11 mm | 10.87 to 13.27 GHz | 11.82 to 12.55 GHz |
| 14.5 GHz | 3 mm | 6 mm | 1.68 mm | 13.07 to 15.63 GHz | 14.10 to 14.86 GHz |

**The plastic thickness matters most.** At 12.2 GHz, 0.1 mm too much or too little gives an axial ratio of about 1.2 dB, 0.2 mm about 2 dB. PETAL suggests a layer height that divides the thickness evenly. Measure the print with calipers before you lay the tape.

**What the disc costs.** The feed lights the middle of the disc most, and the disc shades the middle of the dish. With a feed 40 mm across on a 500 mm dish the estimate is about 32.2 dBi at 12.2 GHz, against 33.9 dBi for a matched feed at prime focus, the shade of the legs included. The cartridge costs about 0.3 dB. Use the cartridge where the feed takes one.

## Axial ratio in plain terms

An axial ratio of 0 dB is a perfect circle. The loss is small long before the other hand is well suppressed.

| Axial ratio | Loss of the wanted hand | Level of the other hand |
| --- | --- | --- |
| 1 dB | 0.01 dB | -24.8 dB |
| 2 dB | 0.06 dB | -18.8 dB |
| 3 dB | 0.13 dB | -15.3 dB |

These are for the polarizer alone. The feed, the dish surface and the legs add their own share.

## Plastic

The sizes assume a relative permittivity of 2.75. Solid PETG, PCTG and ASA are usually between 2.6 and 2.9. Print the cartridge and the disc with 100% infill. Air in the part lowers the value. Do not use filament filled with carbon or metal. If you know the value for your filament, enter it under plastic permittivity.

## What was checked and what was not

- Calculated: a waveguide model of the cartridge, a periodic-strip model of the disc, and an aperture model of the dish. The app uses tables and formulas fitted to them.
- Checked by the tests: marks against field vectors, sizes against the solved cases, closed and printable meshes, room to turn, equal prints for LH and RH.
- Not calculated: reflections between the feed and the disc, the effect of the legs on the polarization, the edges of the strips at the rim of the disc.
- Not measured: anything. Compare both marks on a real signal before you rely on the numbers.
