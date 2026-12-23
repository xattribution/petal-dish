# Printing a PETAL kit

One page of starting settings. For long petals in ASA or fiber-filled filament, read [Printing large petals](PRINTING-LARGE-PETALS.md) as well. These settings come from the part shapes and from sliced test files. The parts have not been printed with them yet.

## Order

1. **Fit strips** in `FIT_TEST`, with the printed screws or your bolts. `FIT_TEST/README.md` says what to look for.
2. **Scale gauge**, `FIT_TEST/scale-gauge.stl`. Two caliper readings give the Petal Z scale. Enter it and build the kit again before you print any petal.
3. **Drive test**, if the mount has the geared drive: `drive-gear-slice.stl` and `drive-worm-stub.stl`.
4. **One petal.** Watch the first three layers and check that the brim holds. Afterward both ends of its foot must have stayed on the bed, and the breakaway support comes off by hand. Lay a straightedge on both seam faces, and again two days later: ASA can bend after it has cooled. Then print the hub, the hub cap and one leg of the feed, and try them on that petal: its nose sits firmly between hub and cap, and the leg hooks over the rim. All of these are parts of the kit.
5. **The rest**, from the plates in `PACKED` or from the single part files. They are the same parts, so do not print both.

Use one filament, one printer and one set of settings for all petals. A petal from another batch may not match its neighbors.

## Settings for every material

0.4 mm nozzle, 0.2 mm layers, 0.45 mm lines. The polarizer disc takes a layer height of its own, near 0.2 mm. The kit's `README.md` and `FEED-SUPPORT.md` give it.

| Part                         | Walls                         | Infill | Brim                      |
| ---------------------------- | ----------------------------- | ------ | ------------------------- |
| Petals                       | 6, more for a shell over 5 mm | 15%    | up to 8 mm                |
| Hub and mount                | 6                             | 40%    | only on tall narrow parts |
| Seam screws and their key    | 6                             | 100%   | none                      |
| Worm of the mount            | 6                             | 100%   | none                      |
| Feed support                 | 4                             | 30%    | none                      |
| Legs of the feed             | 4                             | 100%   | none                      |
| Polarizer disc and cartridge | 4                             | 100%   | none                      |

- **Walls.** Six walls fill the shell and the seam flanges completely, so infill is left only in the bosses. Look at the preview: there should be no infill inside the shell.
- **100% infill.** Choose a straight pattern such as rectilinear. Gyroid leaves gaps even at 100%.
- **Brim.** Tall parts on a small foot get one, also the sleeve of a leg in two pieces. The legs get none: it would fill the hook and the notch at the tip. It is never wider than the gap between parts or the bed margin, so it cannot run under the next part. For petals 8 mm is better than 6 where it costs no plate: set **Gap between parts** to 8 mm. With the STL files set the brim yourself, _Outer brim only_, 8 mm: Bambu Studio's _Auto_ gives these petals none. With the default 6 mm gap the brims of two neighbors join. Cut them apart after printing, or set **Gap between parts** to 16 mm or more to keep 8 mm brims separate.
- **Supports.** None. The petals bring their own breakaway rim support. Turn automatic supports off. The crown of the feed's legs prints upside down when something hangs below it, so that nothing starts in the air.
- **Orientation.** Keep it. Every part file lies the way it has to print. Switch off automatic orienting.
- **Overhangs.** Keep the profile's slowdown for overhangs and short layers. If the nozzle ticks against a curled edge or the top of a petal wobbles, lower speed and acceleration and turn on the option for curled overhangs.
- **Walls of the STL files.** Set the wall generator to Arachne. The 3MF plates carry it.

## Settings by material

|                          | ASA                                      | PETG                       | PCTG                           | PLA                 |
| ------------------------ | ---------------------------------------- | -------------------------- | ------------------------------ | ------------------- |
| Use                      | outdoors, in a light color               | indoors and first articles | indoors, tougher than PETG     | fit tests only      |
| Chamber                  | 50 to 65 °C, warmed up first             | closed is not needed       | off, up to 35 °C               | open                |
| Draft                    | keep the door closed until it has cooled | keep out of a direct draft | keep out of a direct draft     | not sensitive       |
| Part fan                 | low, 10 to 25%                           | medium                     | 10 to 60%, as the profile says | as the profile says |
| Drying                   | yes                                      | yes                        | 65 °C for 4 to 6 hours         | if it strings       |
| Density used for weights | 1.07 g/cm³                               | 1.27 g/cm³                 | 1.23 g/cm³                     | 1.24 g/cm³          |

Take temperatures and speeds from the profile for your exact filament. PETG and PCTG can stick too well to a smooth sheet: use a textured one or a release layer. PLA softens in a warm car or in the sun, so do not leave a PLA dish outdoors.

Everything prints in the plastic of the dish, except that the seam screws of a PLA dish print in PETG: PLA screws would creep loose in the sun. A plate never mixes plastics. The kit's `README.md` names the filament of every part and every plate.

## What the 3MF plates carry

Each `PACKED/plate-N.3mf` holds one bed, already arranged. Every copy is its own object with a name such as `Petal 1 #2`. The breakaway support of a petal is a separate volume of that object. Each object carries its walls, infill and brim. The polarizer disc also carries its layer height. The file carries no printer, filament, temperature or speed, so choose your own profile first.

| Slicer       | State                                                                                                                                                           |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PrusaSlicer  | Version 2.7.2 loads the plates and slices them with these walls, infill and brims. Checked from the command line. On screen it may center the plate as a group. |
| OrcaSlicer   | Version 2.3.2 loaded a test file of the same form from the command line. The plates of this version have not been tried in it.                                  |
| Bambu Studio | Not tried. It is likely to say that the file is not from Bambu Lab and may load the shapes only. Compare its walls, infill and brim with the table above.       |

The `.stl` plates hold the same arrangement as one shape, without names or settings.

## Weight and time

The app, `PLATES.csv` and the kit's `README.md` give filament and hours for every plate. They are estimates for 0.2 mm layers at ordinary speeds. Against PrusaSlicer, ten single parts were within 13% in filament and 17% in time, and a mixed plate of five parts within 4% and 5%. A fast printer needs less time, and a slow profile for tall ASA parts needs more.
