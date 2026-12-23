# Printing large petals in ASA-GF, ASA-CF and PCTG

This is a plan for getting long petal prints right the first time in expensive filament. It covers what makes these parts warp, the settings that matter most on the Prusa CORE One L and the Bambu Lab H2D and H2C, what changing the shell thickness, walls or infill would do, and the rim band and ribs that stiffen the petal while it prints.

## What is at risk in this part

PETAL petals print standing on one radial flange. On a large dish that makes them tall, narrow parts:

| Dish / printer      | Petals | Largest petal, with its support | Bed contact | Contact length |
| ------------------- | ------ | ------------------------------- | ----------- | -------------- |
| 400 mm / 220 bed    | 8 × 1  | 166 × 92 × 141 mm               | 2,780 mm²   | 151 mm         |
| 600 mm / CORE One L | 8 × 1  | 266 × 124 × 212 mm              | 4,680 mm²   | 251 mm         |
| 1000 mm / H2D       | 10 × 2 | 287 × 144 × 294 mm              | 3,840 mm²   | 237 mm         |
| 1200 mm / H2D       | 12 × 2 | 297 × 228 × 300 mm              | 4,640 mm²   | 270 mm         |

These are the layouts that automatic sizing picks with default settings, taken from the generated parts with bolted seams. Printed screws and the clamped hub add up to 5 mm. The size includes the breakaway wall in front of the rim, which adds about 18 mm to the depth of the first three and 6 mm to the width of the last. Contact and length are the petal's own.

Three things follow from this shape:

- **The bed strip is narrow.** The contact averages 16 to 19 mm wide and the part stands up to 300 mm tall, a ratio of about 18 to 1. Lifting starts at the two ends of the strip.
- **Every layer is one long curved bead.** Each layer is a slice through the petal's profile, 250–300 mm long. Warping grows with the length of continuous material in a layer (Wang 2007), so this part is near the worst case for it.
- **The prints are long.** A tall part spends hours with its first layers cooling under it while new layers shrink on top, and a single lifted corner or knock ends a 10-hour print.

How much a new layer shrinks against the layers below it is roughly its expansion coefficient times the gap between its glass transition and the chamber. For ASA (Tg about 104 °C, 69 µm/m·°C) that is about 0.55% with the chamber at 25 °C and about 0.3% at 60 °C. Over a 270 mm strip that is a pull of 1.5 mm against the bed at room temperature and 0.8 mm in a 60 °C chamber. Glass or carbon fiber cuts the shrinkage along the bead to about a third (measured on CF-ABS, GF-PETG and CF-PA), but not between layers. That is why ASA-CF and ASA-GF are the right materials for the long petals, and why Prusa's CORE One profile compensates ASA-CF by 0% in XY but 0.22% in Z.

## Settings that matter most

Start from the printer maker's profile for the exact filament. These are the values in those profiles today:

| Profile             | Chamber             | Bed                   | Nozzle | Part fan  |
| ------------------- | ------------------- | --------------------- | ------ | --------- |
| CORE One L · ASA    | 60 °C (at least 50) | 110 °C                | 260 °C | 20–25%    |
| CORE One L · ASA-CF | 60 °C (at least 50) | 110 °C                | 260 °C | 15–20%    |
| CORE One · PCTG     | 35 °C               | 85 °C                 | 260 °C | 30–60%    |
| H2D / H2C · ASA     | 65 °C               | 100 °C                | 270 °C | 10–35%    |
| H2D / H2C · ASA-CF  | 60 °C               | 90 °C, textured plate | 275 °C | up to 25% |
| H2D / H2C · PCTG    | off                 | 70 °C                 | 255 °C | 10–40%    |

The CORE One L chamber reaches 60 °C and the H2D and H2C 65 °C; some ASA-GF makers ask for more than either can give, so run them at the maximum.

For the long ASA-GF and ASA-CF petals, in order of importance:

1. **Chamber at the top of its range**, and let it reach temperature before the first layer. This is the setting that does the most against warping.
2. **Dry filament.** Bambu ASA-CF: 80 °C for 8 hours. ASA-GF: 70–80 °C for 4–6 hours. PCTG: 65 °C for 4–6 hours. Keep fiber-filled spools below 20% humidity while printing.
3. **A wide brim.** A 10 mm brim raises the contact of a 170 × 10 mm strip from about 1,700 mm² to about 5,600 mm². Do not rely on _Auto_: Bambu Studio's formula gives these petals no brim at all. In PETAL, set **Gap between parts** (**Printing** step, under **Plates**) to 16–20 mm so 8–10 mm brims do not merge, or accept merged brims and cut the parts apart afterward.
4. **Plate and glue.** Prusa: smooth or satin sheet with glue stick for ASA. Bambu: Engineering, High-Temp or textured PEI with glue, with the plate type in the slicer matching the plate fitted. PCTG sticks too well: use glue as a release layer.
5. **Low fan and moderate speed.** Keep the part fan at or below the profile's value. Slow down and lower the acceleration for tall parts.
6. **Hardened nozzle.** The H2D and H2C come with hardened steel. On the CORE One L fit a hardened or ObXidian nozzle before printing CF or GF.

## Shell thickness, walls and infill

![Change from a 2.4 mm shell to 2.8 and 3.0 mm](shell-thickness.png)

| Shell  | Bending stiffness | Material, 1000 mm dish | Weight on the mount |
| ------ | ----------------- | ---------------------- | ------------------- |
| 2.4 mm | 1.00              | 3.5 L                  | 1.00                |
| 2.8 mm | 1.59              | 3.8 L (+10%)           | +10%                |
| 3.0 mm | 1.95              | 4.0 L (+15%)           | +15%                |

Material is the petals and the hub, without the breakaway walls. Weight on the mount is the torque at the elevation axis. All of it is calculated. The default is 2.5 mm, measured square to the surface. The 1000 mm dish takes five H2D plates at each of these thicknesses.

- **Thickness does little for warping itself.** A thicker shell is stiffer, so it bends less once the part comes off the bed. It also has more material shrinking in each layer, so it pulls harder on the bed strip. On balance the two roughly cancel for bed lift.
- **Where 2.8 mm pays off is stiffness in use.** 2.8 mm is 59% stiffer for 10% more filament and print time, and adds 10% to the weight on the mount. That matters most for the longest petals of a large dish, against wind and handling. 3.0 mm costs another 5% for less additional gain.
- **Make the shell all walls.** With 0.45 mm lines, a 2.5 mm shell is five to six walls and a 2.8 mm shell six to seven. Set enough walls that the slicer preview shows only walls across the shell, with no gap fill or infill inside it.
- **Do not use 100% infill.** Infill only fills the thicker parts: the root boss and the seats and bosses of the screws. Denser infill raises the residual stress, and Bambu's guidance is to stay under 50%. Use 15–25% gyroid there and more walls instead.

## Rim band and underside ribs

![Section through the rim of the default dish with the Wall, Hook and Frame bands](rim-band-section.png)

Every layer of a side-printed petal is one long curve that ends at the rim. That end is a free 2.5 mm edge standing up to 300 mm tall, so it flexes when the nozzle reaches it and turns around, and the layer lands slightly off. **Rim band** (on the **Dish** step) puts a wall behind the rim of each outer petal, square to the dish, so that every layer ends in a hook instead:

![One print layer at the rim end of a petal with no band, a Wall, a Hook and a Frame](rim-band-layers.png)

| Band            | Section                                                       | Extra material, 600 mm petal |
| --------------- | ------------------------------------------------------------- | ---------------------------- |
| None            | free edge                                                     | —                            |
| Wall (an L)     | 3 mm wall, 14 mm deep, 45° fillet to the shell                | +9%                          |
| Hook (a U)      | the wall, then a round 90° bend toward the hub and a 2 mm lip | +13%                         |
| Frame (default) | the wall, then a round 45° bend toward the hub and a 5 mm lip | +13%                         |

The extra material is for a dish of 8 petals and includes the 1 mm front lip.

- The band's end face sits on the bed with the flange, so the bed contact becomes an L at the end of the strip, where lifting starts.
- Assembled, the bands of all the outer petals form one frame around the dish, which also stiffens the rim in use.
- The wall depth is adjustable (6–30 mm); the foot of a Hook or a Frame adds about 6 mm behind it.
- A **front lip** carries the wall on above the reflecting face, 1 mm by default (0–3 mm), so the edge is braced from both sides. By calculation the outer 30 mm of a Frame rim is about 5% stiffer with a 1 mm lip and 17% with a 3 mm lip. It covers only the outer 3 mm of the aperture (3% of a 400 mm dish, 1% of a 1000 mm dish), where the feed puts little energy, so the gain cost is under 0.05 dB with a typical feed. It also gives the rim a hard edge and a clean stop for foil or coating.
- The wall stays square to the dish with any petal count. With 6 petals its inner face reaches 60° from vertical near the top of the side print (45° with 8 petals, less with more). It is a short face on the hidden inside of a thick wall and prints without support; expect a slightly rougher surface there.
- The last seam screw or bolt sits as close to the rim as the band's foot allows.

**Underside ribs** (on the **Dish** step, off by default):

- **Diamond grid:** low ribs, 2.5 mm tall and 50 mm apart by default, across the underside of every petal, mirrored on each petal so the ribs meet the next petal's at the seams. On a 600 mm, 8-petal dish they add about 7% material.
- **Center ring:** one ring rib, 3 mm tall by default (2–6 mm), half way along each petal (each ring of petals on a larger dish). It stiffens a long petal where it is least supported, and braces each print layer at mid-length. By calculation a 60 mm wide strip of a 2.5 mm shell is about 2.3 times as stiff with the 3 mm ring on it.
- **Grid and ring:** both together. All ribs have 45° sides, so they print without supports in any direction, and they stop short of seam hardware and of the place behind the rim where a feed's leg swings in.

![Rear of a 600 mm dish with the frame band, diamond ribs and center ring](stiffeners-rear.png)

## Breakaway rim support

![A 400 mm petal in print orientation with the rim support in front of its rim, and a section through one tine](rim-support.png)

The rim band holds each layer's end from behind. **Breakaway wall at the rim** (on the **Printing** step, on by default) holds it from the front: a wall printed in front of the rim of each outer petal, joined to the rim's front edge by small tines that snap off. It is in the same STL as the petal and is not part of the dish. Its settings are under **Support shape**:

|                             | Default                                                        | Range           |
| --------------------------- | -------------------------------------------------------------- | --------------- |
| Style                       | Wall                                                           | Wall or Lip rib |
| Thickness (wall or lip rib) | 1.7 mm                                                         | 1.6–8 mm        |
| Lean of the inner edge      | 12° from vertical                                              | 0–30°           |
| Ribs, square to the wall    | 1                                                              | 0–4             |
| Gap to the rim              | 0.2 mm                                                         | 0.15–0.8 mm     |
| Tine width at the rim       | 1.0 mm (1.6 mm at the wall)                                    | 0.4–2 mm        |
| Tine height                 | 0.5 mm, two layers or more                                     | 0.2–1.5 mm      |
| Tine spacing                | at most 2 mm along the rim, from 1 mm above the bed to the top | 1–12 mm         |

- The wall is solid and stands on the bed. Its face is vertical, parallel to the rim's front edge, which is at one depth all the way up. Its outer edge follows the rim. Its inner edge runs from the rim's top almost straight down to the bed, so the wall is widest at the bed. Every layer is one solid island, so the nozzle never travels across a window and leaves strings. Nothing on it is steeper than 45°, and each tine is a bridge of about 1 mm.
- **Ribs** stand square to the wall on its outer face, so the wall also resists pushes across its face, not only along it. The first runs along the inner edge, making an L in plan; the others spread across the foot. Each is a thin triangle, deepest at the bed (12% of its height, 6–16 mm) and running back into the wall at its top.
- **Lip rib** (the other **Style**, not recommended: by calculation it steadies the rim only a little) drops the wall and keeps only a rib along the rim's front edge, square to it, tied to it by the same tines. It stands 6–12 mm out at the bed (6% of its height) and 4 mm at the top, and widens near the top of a 6-petal rim so its inner side leans no more than 45°. On the default 400 mm dish it uses 5.4 cm³ per petal instead of 8.9 cm³ and needs 3 plates instead of 4. Automatic sizing then picks 6 petals instead of 8.

![The lip rib on a petal of a 400 mm dish with 6 petals](rim-support-lip-rib.png)

- Each tine narrows from 1.6 mm at the wall to the tine width where it meets the rim, 0.25 mm in from the rim's outer edge. With ASA-CF and ASA-GF the fibers lie along each bead, so a bead is strong along its length; the narrow neck makes the break happen at the rim instead of pulling material out of the lip.
- The numbers follow published designed-in supports: a 0.2–0.4 mm standoff, contact tines about one nozzle bead wide and one layer tall, a few millimeters apart.
- **Removal:** let the petal cool on the bed. Then twist the wall away from the rim, starting at the top. Trim any nub flush with a sharp blade.
- **Tuning:** in prints of an earlier revision, tines 0.6 mm wide and 0.3 mm tall, one every 4 mm of height, let go near the top, where the rim leans over and 4 mm of height is up to 8 mm of rim. Tines are now spaced along the rim, 1 mm wide and 0.5 mm tall, at most 2 mm apart: about six times the connection. If the support still lets go, raise the tine height or width; if the nubs are hard to clean up, lower the width first.
- **Material and plates:** the wall sits where the next petal in a nested stack would be, so it spreads stacks apart. The lean is the trade-off:

| Dish               | Petals | Lean | Ribs        | Support per petal | Plates (without the support) |
| ------------------ | ------ | ---- | ----------- | ----------------- | ---------------------------- |
| 400 mm, 220 mm bed | 8      | 12°  | 1 (default) | 8.9 cm³           | 4 (3)                        |
| 400 mm, 220 mm bed | 8      | 12°  | 0           | 7.1 cm³           | 4 (3)                        |
| 400 mm, 220 mm bed | 8      | 30°  | 0           | 3.8 cm³           | 4 (3)                        |
| 400 mm, 220 mm bed | 6      | 12°  | 1           | 18.9 cm³          | 4 (3)                        |
| 600 mm, CORE One L | 8      | 12°  | 1 (default) | 18.0 cm³          | 3 (3)                        |
| 600 mm, CORE One L | 8      | 12°  | 0           | 15.2 cm³          | 3 (3)                        |
| 600 mm, CORE One L | 6      | 12°  | 1           | 40.0 cm³          | 4 (2)                        |

Taken from generated kits with the default 1.7 mm wall and the petal count of the row. When the count is automatic, a change to the support can also change the number of petals.

**Brim: in the slicer.** A brim drawn into the model would be tied to one first-layer height, and the gap that lets a brim peel cleanly (0.1 mm) is finer than the slicer resolves in a mesh. The slicer's brim is cleaner and adjustable:

- PrusaSlicer: Print settings → Skirt and brim: Brim type _Outer brim only_, Brim width 5–8 mm, Brim separation gap 0.1 mm.
- Bambu Studio and OrcaSlicer: Brim type _Outer_, Brim width 5–8 mm, Brim-object gap 0.1 mm.

The brim also runs around the support's foot and into the space between it and the rim at the bed, and peels off with the rest.

## Seams that meet at the hub but gap at the rim

If the seams close at the hub but stand open toward the rim, and only screws pull them shut, the cause is usually the petal's angle, not warp.

- **Why it happens.** A petal prints standing on one seam flange: that seam face lies on the bed and the other leans up at 360°/n.
  - Printers rarely shrink height (Z) by the same amount as width (XY). Fiber-filled ASA shrinks about a third as much along the bead as between layers.
  - So the leaning face ends up at a slightly different angle on every petal. The hub prints flat, so its angles stay exact.
  - The errors add up around the ring. With 0.3% more shrink in Z than in XY, the gap at the rim is about 0.3 mm per seam on a 400 mm dish of 8 petals and about 0.8 mm per seam on a 1200 mm dish of 12. That is 2.4 mm around the whole ring at 400 mm and 9 mm at 1200 mm.
  - No seam fastener should pull that shut. It stresses the shell and the seams.
- **The fix: Petal Z scale**, under **Correct for your printer** on the **Printing** step. Every kit's FIT_TEST folder has `scale-gauge.stl`: a standing triangle, 100 mm long and 100 mm high, which a 150 mm caliper can measure both ways.
  1. Print it with the petal filament and profile.
  2. Measure its length and its height.
  3. Work out the new value with the formula in `SCALE-GAUGE.md`, which uses the nominal and modeled sizes for your dish. Enter it and regenerate.
- **What gets scaled.** Only side-printed parts change (petals, their rim supports and the seam strips), and only along print Z. Re-check when you change filament, printer or chamber temperature.

## Annealing

- **ASA and ASA-CF:** skip it. Prusa's tests found almost no strength gain for ASA and bad warping from 110 °C. Bambu allows 80–90 °C for 6–12 hours for its ASA-CF but warns that larger parts can deform.
- **PCTG:** never. It softens from about 64–76 °C, so the 2.5 mm shell would sag.

## A test plan that wastes the least filament

1. Print the seam strips A and B, the three screws and their key from `FIT_TEST` in the real material and settings. Check that the mating faces sit flat and the hardware fits.
2. Print the scale gauge (`FIT_TEST/scale-gauge.stl`), measure it, and set **Petal Z scale** from `SCALE-GAUGE.md` before printing any petal.
3. Print one of the longest petals alone, with the brim, at the settings above. After it cools, check the bed strip and the seam faces with a straightedge, and compare the two flanges' lengths.
4. Only then print full plates. For the first runs in a new material, put fewer petals on a plate: a part that lets go can knock over the ones nested next to it.

## Sources

- Polymaker, warping: https://wiki.polymaker.com/printing-tips/material-science/warping and https://wiki.polymaker.com/printing-tips/common-printing-issues/warping
- Stratasys ASA data sheet (Tg, CTE): https://pocc.techpark.uconn.edu/wp-content/uploads/sites/2880/2020/10/MDS_FDM_ASA_0920a.pdf
- Residual strain in printed ABS and anisotropic expansion of CF-PA: https://www.ncbi.nlm.nih.gov/pmc/articles/PMC11433601/
- Expansion of CF-ABS and GF-PETG along and across the bead: https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9031978/
- Infill density and residual stress (simulation): https://pmc.ncbi.nlm.nih.gov/articles/PMC10347020
- Continuous length and warping (Wang 2007, "bricking"): https://www2.uned.es/egi/publicaciones/congresos/Bricking_A_new_slicing_method_to_reduce_warping.pdf
- PrusaSlicer profiles: https://github.com/prusa3d/PrusaSlicer/tree/master/resources/presets/prusa-research-fff/PrusaResearch
- Bambu Studio profiles: https://github.com/bambulab/BambuStudio/tree/master/resources/profiles/BBL/filament
- Bambu chamber temperature: https://wiki.bambulab.com/en/software/bambu-studio/chamber-temperature
- Bambu warping and plates: https://wiki.bambulab.com/en/filament-acc/filament/print-quality/warping-falling-off-collapsing
- Bambu automatic brim: https://github.com/bambulab/BambuStudio/blob/master/src/libslic3r/Brim.cpp
- Prusa ASA and satin sheet: https://help.prusa3d.com/article/asa_5078 and https://help.prusa3d.com/article/satin-steel-sheet_196526
- Prusa nozzles for abrasive filament: https://help.prusa3d.com/article/prusa-nozzle-types-for-nextruder-printers_928993
- Designed-in support fins and tines (gap, tine size and spacing): https://github.com/gittrahan/support-fins/wiki and https://hackaday.com/2026/09/23/forget-trees-add-fins-to-your-3d-prints-instead/
- Slant 3D's support fins with sprue tips: https://weblog.masukomi.org/2024/03/11/manual-support-fins-for-3d-printing/
- Clough42's separate-body support: https://hackaday.com/2026/01/22/touchless-support-leaves-no-mark/
- Prusa skirt and brim: https://help.prusa3d.com/article/skirt-and-brim_133969
- OrcaSlicer brim settings: https://www.orcaslicer.com/wiki/print_settings/others/others_settings_brim
- Prusa annealing tests: https://blog.prusa3d.com/how-to-improve-your-3d-prints-with-annealing_31088/
- Bambu ASA-CF data sheet (third-party mirror): https://www.lesimprimantes3d.fr/dl/Bambus_ASA-CF_Technical_Data_Sheet.pdf
- Siraya ASA-GF: https://siraya.tech/pages/siraya-tech-asa-gf-filament-user-manual
- PCTG data sheet (heat deflection): https://nexa3d.com/wp-content/uploads/2024/07/TDS-Essentium-PCTG.pdf
- Spectrum PCTG guide: https://shop.spectrumfilaments.com/Material-Guide-PCTG-blog-eng-1760884613.html
