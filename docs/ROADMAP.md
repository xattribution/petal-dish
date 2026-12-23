# Roadmap

What to do next, in the order it pays off. Each entry says what it would take and how to tell that it worked. Nothing here is built unless it says so.

## First: measure what is only calculated

Every strength, gain and polarization figure in this project comes from calculation. These tests would replace the most important ones with numbers, and most need only a printed part and an afternoon.

| Test                  | How                                                                                                                                         | Settles                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Printed seam screws   | Fit test: which clearance turns best, whether one screw closes a gap of 1 mm, and at what torque it breaks. Then one seam in the sun for a week                     | The 1 N·m the guide asks for, and whether two screws for each seam are enough |
| Clamped hub           | One petal between plate and cap; pull and tilt it at the rim until it slips                                                                 | The 0.5 N·m for the mount bolts                                      |
| Gear drive under load | Hang a weight on a 300 mm arm fixed to the cradle, at 0°. Add weight until a tooth yields. Repeat after 72 hours at a fixed load in the sun | The 5.7 N·m the drive is allowed for good, and the 8.6 N·m in a gust |
| Drive play            | Dial gauge or a laser on the rim, push and pull at the rim with 5 N                                                                         | Whether the housing's slots are fine enough for a 3.5° beam            |
| Surface error         | Straightedge and feeler gauge across the seams, or a photo of a grid reflected in the foil                                                  | The error budget: λ/40 is 0.6 mm at 12 GHz                         |
| Reflecting surface    | Same dish with copper tape, aluminum foil, and nickel paint, one signal, signal-to-noise each time                                          | How much paint really costs                                          |
| Polarizer             | One satellite beacon of known hand; signal at both marks                                                                                    | That the marks are right, and how far apart the two hands are        |
| Aperture efficiency   | Sun noise: point at the sun, then at cold sky, and take the ratio                                                                           | The 0.30 to 0.67 the app estimates                                   |

The sun-noise test is the best value. It needs only the receiver, and it checks the surface, the feed position and the feed pattern in one number.

## Next

**Fine azimuth.** Elevation now has a gear; azimuth is still turned by hand and clamped. A 500 mm dish at 12 GHz has a 3.5° beam and loses half a decibel at 0.7° off, which is about 3 mm at the rim. The same worm can drive a ring gear under the yoke, with a clutch so the dish can still be swung round quickly. Done when both axes can be set to 0.1° with one hand.

**Aim from a satellite name.** Pick a satellite, give a position, and get azimuth, elevation and skew for the scales on the mount and the feed collar, along with the hand to set on the polarizer. The math is short and works offline. PETAL Locate already covers finding a position.

**Tracking motors.** Two NEMA 17 steppers with a coupling onto the two worms, a microcontroller, and an off-the-shelf rotator protocol such as `rotctl`, so existing tracking software can drive the mount. The worm holds the dish when the power is off. The knobs stay, so it still works without electronics. It needs the drive test above first, since a motor will find the weakest tooth.

**A feed horn that matches the dish.** Offset-dish LNBs light only part of a deep dish and give away about 1.6 dB. A printed horn lined with copper tape, sized from f/D and frequency, would get most of it back. The throat polarizer already defines the round waveguide it would connect to.

**Quick-release dish.** Three bayonet lugs between the cradle and the hub instead of four screws, for a dish that packs into a case. Done when it goes on and off by hand and repeats its aim to within 0.2°.

## Later

- **Wide-band strip polarizer.** The single-layer disc covers one band. Two layers would cover the whole Ku band with one part. It needs a second alignment and a tighter thickness tolerance.
- **Offset reflector.** Keeps the feed out of the beam and the snow out of the dish. It changes the petals from one repeated part to several, so it is a new generator more than a setting.
- **Aluminum inserts for the drive.** A laser-cut 2 mm sector screwed to the printed one, for dishes of 800 mm and up in wind.
- **Wind and gravity simulation.** A coarse finite-element model of the assembled dish, checked against the surface test, to show where material can come off.
- **STEP export.** Meshes cannot be edited in most CAD programs. It needs a different geometry kernel for export only.
- **Print profiles.** Tested Orca and PrusaSlicer profiles for ASA and PETG, once someone has printed a full kit in each and written down what they changed.

## Code

- **The feed carrier** still has a few small overhangs at its rod sockets and nut pockets, 50 to 70 mm² in all. They should print without supports but leave a rough patch; a 45° roof over each would remove them.
- **The mount's blanks** still come from OpenSCAD while everything newer is built in JavaScript. Moving them over would remove a build step and a second set of dimensions.
