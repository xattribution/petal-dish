# Feed layouts, their support and frequency sizing, accessory revision 9

![A dish with a feed at the focus, with the polarizer disc, with the collector bowl and with a Cassegrain secondary](feed-layouts.png)

## Layouts at a glance

Estimates for a 500 mm dish, f/D 0.42, at 12.2 GHz, with the shade of the legs and the crown included. They come from an aperture model, not from measurements.

| Layout | Estimated gain | Efficiency | Good for |
| --- | --- | --- | --- |
| Prime focus, matched round feed (22 to 25 mm open throat) | 33.9 dBi | 60% | Most dishes. Start here |
| Prime focus with the polarizer cartridge | 33.6 dBi | 56% | Circular signals, feed with a round throat |
| Prime focus, LNB made for an offset dish | 32.3 dBi | 41% | Using what you have |
| Collector, insert and bowl matched (57 mm at 25°) | 33.1 dBi | 50% | Feed close to the hub, cable inside the mast |
| Collector, 30 mm insert at 25° (the default) | 30.6 dBi | 28% | Higher frequencies, where 30 mm fits the beam |
| Polarizer disc, feed 40 mm across | 32.2 dBi | 41% | Circular signals with any small linear feed |
| Cassegrain | See below | | Not recommended at these sizes |

Circular and linear polarization, the feed collar and both polarizers are described in [POLARIZATION.md](POLARIZATION.md).

## Legs, crown and cap

![A leg's foot hooked over the rim, from outside and from behind](feed-hook.png)

Three or four flat printed legs carry the feed or the second reflector in every layout. A leg hooks over the rim band from outside, in the middle of a petal. Nothing goes through the petals, nothing at the rim is bought, and nothing is cut to length. The reasons, and what was tried before, are in [DECISIONS.md](DECISIONS.md), D-15.

- **Petal.** Every outer petal has a gap in the middle of its front lip, 6.3 mm wide at the reflecting face and wider above (8.3 and 10.3 mm from 650 and 1000 mm dish diameter on). The leg's jaw stands in it. The gap is there with or without a feed, so all petals of a ring are the same part.
- **Foot.** The jaw stands on the outer 2.4 mm of the reflecting face. The back of the hook runs down outside the rim, and the tail reaches behind the foot of the band. To put it on, lean the leg about 15° outward, pass the tail behind the band and swing it in. The foot reaches 14 mm outside the rim and 12 mm behind the band; the mount's clearance checks include it.
- **Blade.** A ladder of two chords and a few posts. **It must not be solid.** A solid blade delays the wave by nearly half a wavelength at 12 GHz and shades about four times as much. Its lower edge stays at least 1.4 mm above the ray from the rim to the focus.
- **Preload.** The free leg is drawn bent: its tip stands above its seat by 3% of the blade's length, 8 to 9 mm at 500 mm. Pressing the tip into the crown pulls the tail against the band. The tips push back and lift the crown a little. Legs that lie flat on a deep dish hold it down poorly, so they are bent less: the lift stays under 1 mm (calculated).
- **Crown and cap.** Each tip drops into a slot of the crown, over a rib. The cap screws down on all tips at once. Crown and cap share a round printed thread. Until the cap is on, a hand has to hold the crown: the slots are open upward. What hangs below is printed with the crown: the collar of a feed at the focus, or the stem of the disc or the secondary. The bowl and the secondary hang on one M4 screw.
- **Rim.** Legs need the frame rim band, a front lip of at least 0.8 mm and a rim wall at least 8 mm deep. PETAL refuses other rims with a feed and offers these. Older designs get them when they are loaded, and the page says so.
- **Number.** Four legs with 8, 12 or 16 petals, three with 6. Each stands in the middle of a petal, so 10 and 14 petals cannot space them evenly, and automatic segmentation skips those counts while a feed is on. You can fix the number at 3 or 4.

![Crown, cap and polarizer disc, joined and taken apart](feed-crown.png)

**Long legs and small printers.** The crown grows from 56 to at most 80 mm across, in steps of 8 mm, if that lets a leg fit the bed in one piece. Otherwise the leg is cut into pieces of equal length. A tongue on one piece presses into a pocket of the next, and a printed sleeve slides over the joint. It goes onto the outer piece from the joint, narrow end first, before the two are pressed together. Then it comes back over the joint toward the rim, where the block gets deeper, and wedges. A 500 mm dish at f/D 0.42 takes whole legs on a 300 mm bed and legs in two pieces on a 220 mm bed; on 256 mm it depends on the layout and the length of the feed.

**The mast.** With the disc or the bowl the feed stands on a printed mast, one part from the hub to the cup: a foot on the four mount bolts, with keyholes so that it goes on after the hub is clamped, a round column 30 mm across (40 mm from 800 mm dish diameter) with a bore of 14 or 20 mm for the cable, and the cup. A mast taller than the printer is cut into pieces that screw together with the same round thread. It stands in the shadow of what hangs above it.

## Frequency is an input, not a complete antenna design

For frequency ν in GHz, wavelength in mm is `λ = 299.792458 / ν`. The primary focal length is `f = D × f/D`. **Changing frequency alone does not move the focus of an unchanged parabola.**

| Generator control | What changes |
| --- | --- |
| Frequency + automatic secondary sizing | Target secondary diameter, solved hyperbola position, height of the crown and shape of the legs |
| Frequency + automatic bowl sizing (collector) | Bowl diameter in wavelengths when that exceeds the smallest bowl that shades the insert; ellipse, F2, legs and mast follow |
| Actual feed phase offset in mm | Height of the crown at prime focus and shape of the legs |
| Known feed phase offset in wavelengths | Converts the supplied feed-specific offset using frequency, then recalculates crown and legs |
| Frequency in either optical mode | Reports wavelength and surface-error screening budget |

Any of these can change the legs, the crown and what hangs below it, never the petals. Print legs, crown and cap from one kit.

The phase offset in wavelengths is for a **known, scalable feed design**. It is not a universal horn/patch/helix phase-center model. Entering frequency does not synthesize an RF feed. Default zero offset means the actual feed datum has not been supplied.

## Prime focus and secondary optics

A prime-focus antenna places the actual feed's phase center at the parabola focus, facing the main dish. The crown's lower face is at `f − phase offset`, with positive offset along +z away from the main reflector. All coordinates refer to the extrapolated parabola vertex, not the rim or rear hub.

**Feed length below the crown.** Measure from the underside of the crown down to the open mouth of the feed, in mm. The phase offset is that length with a minus sign: a mouth 85 mm below the crown is an offset of -85 mm. Keep it within 5 mm: 5 mm off costs about 0.15 dB at 12 GHz, 8 mm about 0.4 dB and 12 mm about 0.9 dB (calculated). While the offset is 0 the crown stands at the focus and the kit marks the legs as provisional. Do not print them before you have entered it.

**Which feed fits.** A dish of f/D 0.42 has its rim at 61.5° from the axis, seen from the focus. A feed is matched when it is about 10 dB weaker there than straight ahead. For a round open waveguide that takes an opening about 0.9 to 1 wavelength across, 22 to 25 mm at 12.2 GHz. Deeper dishes need smaller openings, flatter ones larger.

**Feed collar.** The collar is part of the crown and clamps a round feed with one M3 screw. The cable leaves through the crown and the cap. Without the collar the crown has plain M3 holes midway between the legs, for an adapter of your own. A scale from -90° to 90° in steps of 5° and a pointer ring set the angle of the probe. The pointer ring also keeps the feed at its height while you turn it.

A Cassegrain uses a **convex hyperbolic secondary**, with one hyperbola focus at the primary focus and the other at the rear feed's phase center. An arbitrary flat disc or small parabola at the main focus is not interchangeable with this system.

For primary focus f, rear focus g<0 and secondary vertex v:

- `center = (f+g)/2`, `c = (f−g)/2`, `a = v−center`, `b² = c²−a²`.
- Reflecting surface: `z(r) = center + a √(1+r²/b²)`.
- Intersect the primary rim-to-focus ray with this surface; extend its radius by 4% as a geometric margin.

Automatic sizing targets the entered diameter in wavelengths (default **4λ**), subject to a **56 mm mechanical minimum** and a **25% primary-diameter ceiling**. Bisection solves the secondary vertex for that diameter. The program then recomputes all support coordinates. It does not optimize taper, blockage or sidelobes. The 25% ceiling is a prototype packaging limit; a smaller secondary-to-primary ratio can be preferable electromagnetically.

For a 400 mm dish, a 4λ secondary is approximately 500 mm across at 2.4 GHz: automatic mode rejects that combination. Prime focus is the practical starting point at that scale. At 15 GHz the target is about 80 mm; at 20 GHz it is about 60 mm. These examples still need appropriate feed design and electromagnetic analysis. Below five wavelengths the UI specifically flags diffraction; this is not an absolute RF pass/fail threshold.

The returned ray bundle must clear the 30 mm hub with 1.5 mm radial margin. That is a condition for rays. A real focused spot is wider: at 12.2 GHz only about 17% of the signal of a 500 mm dish fits through the 30 mm hole (a loss of 7.7 dB), and the horn behind it would have to be about 108 mm across. PETAL reports this share and warns below 70%. Use prime focus instead. The check does not certify physical clearance for a rear horn, connector or cable. A stem between the crown and the secondary, in steps of 5 mm, keeps the legs clear of its edge. It is part of the crown.

The secondary has a flat back, at least 10 mm behind the vertex and 1.5 mm behind the edge, with one blind short-M4-insert pocket. It prints on that back, reflecting face up, without support. No screw breaks the reflecting face. The M4 screw goes in from inside the crown. Its seat is as deep as its stock length asks for, so it enters the insert 5 to 5.7 mm with one washer.

## Gregorian collector

The collector layout uses the dish to gather rather than to radiate. A concave bowl hangs just beyond the prime focus, facing the dish. Rays from the dish converge on F1, cross it, reflect off the bowl and come back down to a second focus F2 below it. The receiving insert sits at F2, looking up into the bowl, on a printed mast from the hub. The bowl hangs under the crown.

![Gregorian collector cross-sections for f/D 0.3, 0.42 and 0.6](gregorian-collector.png)

**Why an ellipsoid.** A reflector that sends every ray through one point to a second point is an ellipsoid with those two points as foci. With F1 at the dish focus and F2 at the insert's phase center, every dish ray folds to the insert. This is the Gregorian dual reflector; the Cassegrain mode uses a convex hyperboloid instead and puts the feed behind the dish. About F1, with ψ measured from the dish axis (ψ = 0 at the bowl vertex):

`t(ψ) = b² / (a + c·cos ψ)`, with `c = |F1F2| / 2`, `a = (|PF1| + |PF2|) / 2` at any surface point P, and `b² = a² − c²`.

**How it follows the dish.** Every build re-solves the bowl from D and f/D:

- Rim angle `ψ0 = 2·atan(D / 4f)`. The bowl edge sits at `ψ0 + 3°`, so it catches every dish ray with a little spill margin.
- The insert half-angle θ is the angle at F2 to the bowl edge. For a bowl radius `r`, the focus spacing is `|F1F2| = r·(cot θ − cot ψE)`.
- Magnification `M = (1 + e) / (1 − e) = tan(ψE / 2) / tan(θ / 2)`, with `e = c / a`. The insert sees an equivalent dish of `f/D × M`, so a deep dish can be fed by an ordinary moderate-beam insert.

A deeper dish (larger ψ0) or a narrower insert beam spreads F1 and F2 apart. A wider insert beam pulls F2 up toward the bowl; a larger insert needs a larger bowl.

**Sizing rule: hide the insert in the bowl's shadow.** Dish rays inside the bowl's radius never reach the dish, so a cone below F1, of half-angle `2·atan((r + lip) / 2f)`, carries no energy. The insert cup and mast go inside that cone, so the bowl is the only blocking object. This is the minimum-blockage condition for dual reflectors (Wade: the feed's blockage should not exceed the subreflector's). Auto sizing bisects for the smallest bowl that shades the insert cup with 1 mm to spare, or the entered number of wavelengths when a frequency is set, whichever is larger. Manual sizing takes your diameter and rejects one that cannot hide the insert.

**RF guidance.** These are ray-optics rules; diffraction is not modeled.

| Check | Rule used | What the app does |
| --- | --- | --- |
| Bowl size | Above ~10 λ works well; 5–10 λ loses some gain to diffraction; below ~5 λ prime focus usually wins | Warns below 10 λ and below 5 λ |
| Blockage | Area fraction `((r + lip) / R)²` | Reports it; warns above 5%; refuses bowls over 30% of D |
| Insert far field | Bowl at least `2d² / λ` from the insert | Warns when the bowl is closer |
| Insert beam | −10 dB edge near ±θ | θ is the input; the dish rim lands slightly inside it. Warns when the insert's width does not give that beam at the entered frequency, and names the width that would |

At 10 GHz a 400 mm, f/D 0.42 dish gets a 4 λ (120 mm) bowl by default, which the app flags. At 24 GHz the same 4 λ is a 50 mm target, so the shadow rule sets the size (about 85 mm, 6.8 λ). Larger dishes and higher frequencies are where the collector makes sense.

**Match the insert to the angle.** Width and half-angle are not independent. An open round insert 30 mm across is 10 dB down at about 49° at 12.2 GHz, not at 25°. With both set to 30 mm and 25° most of the signal misses the insert's beam and the estimate falls to 30% efficiency. 25° takes an opening of about 57 mm at 12.2 GHz.

**Mechanics.** The reflecting face is the exact ellipsoid; a ray cast against the printed mesh finds it within 0.01 mm everywhere inside the rim. The bowl prints on its flat top with the reflecting face up and no supports: the back follows the face at 3 mm or a 45° cone, whichever is steeper. Its flat top stands 10 mm above the vertex, at least 36 mm across, with a blind pocket for the M4 insert. The crown stands on it, or on a stem of 10 mm or more where the legs would touch the back of the bowl; a shorter stem would leave no seat for the head of the screw. The mast bolts to the flat hub front on the four hub-to-mount through bolts. The cup takes an M3 set screw into a short heat-set insert. The cable runs inside the mast and out through the hub center. If a wide cup would stand so low that it covers the four mount nuts, PETAL refuses the design.

## Mechanical and RF screening

**How firmly the legs hold.** Even with every foot as a loose hinge, the legs and the rigid crown make a frame. For 500 mm and four legs a frame model gives about 40 N/mm sideways and 50 N/mm along the axis; PETAL uses a formula fitted to it. The softness of the rim comes from a finite element model of half a dish with its petals bonded together, E = 2000 MPa. For the disc on a 500 mm dish that is 0.04 mm between lying flat and standing upright. PETAL warns when the feed would move more than 1 mm or λ/50. The weight is that of the printed parts at the crown, plus the entered weight of the feed at prime focus. One leg buckles at 20 to 35 N at 500 mm. At f/D 0.25 the legs lie flat and hold the feed poorly along the axis; a longer feed or a larger focal ratio helps.

**What the legs shade.** The wave from the sky crosses them. Calculated with a volume integral over the ladder's section, both polarizations, dry plastic of permittivity 2.75, with 15% added for the posts. For legs in one piece; the sleeves of cut legs add about a quarter, which the figure in the kit includes. Checked against the exact series for a round plastic rod.

| 500 mm dish, prime focus | 5.8 GHz | 10 GHz | 12.2 GHz | 20 GHz |
| --- | --- | --- | --- | --- |
| Three legs | 0.02 dB | 0.10 dB | 0.21 dB | 0.38 dB |
| Four legs | 0.03 dB | 0.13 dB | 0.29 dB | 0.52 dB |

Behind a bowl, secondary or disc it is a little less. The crown in front of a feed at the focus costs about 0.23 dB more; behind a second reflector it is in the shadow already. **Rain:** a closed film of water 0.05 mm thick all over the legs would make their loss about 2.7 times as large at 12 GHz. Real plastic sheds drops, so that is an upper end. The gain on the page includes legs and crown, dry.

Not calculated: wind, creep, heat, the effect of the legs on the polarization, scatter into sidelobes. Nothing was printed or measured. Before you trust it, print one leg and one outer petal, press the tip down and leave them loaded in the sun for a week.

The displayed surface-RMS budget is λ/40. In the Ruze random-error approximation, that corresponds to roughly 0.43 dB surface-error loss alone; systematic petal distortion, gaps, blockage and feed losses are additional effects. The share of the area that a bowl, secondary or disc covers understates its cost, because the feed lights the middle most: 0.65 dB at 0.19 of the dish diameter, 1.06 dB at 0.25 and 1.58 dB at 0.30, plus about 0.4 dB when it is under six wavelengths across (estimates). This budget is not a measurement of the printed surface or a complete focus-position tolerance.

Print the legs flat, the cap head down, a crown with a stem or collar upside down, and the secondary and the bowl on their flat backs, all as exported. None of them needs support. The legs print with 100% infill: their chords are then walls all through. PETG is useful for indoor fit tests; ASA can be appropriate for outdoor UV exposure with an enclosed printer. PLA softens in the sun. Check alignment at the actual service temperature.

Cover the dish-facing reflector surfaces with continuous, well-bonded aluminum/copper foil or a verified conductive coating. Ordinary metallic-looking paint is not an RF conductivity specification. Foil wrinkles, seams, adhesive thickness and assembly steps all consume the surface-error budget. Mask mounting datums and bores; fit first and coat afterward. Verify electrical continuity, then measure RF performance with stable feed alignment.

## Sources and verification scope

- [Paul Wade, W1GHZ: Multiple Reflector Dish Antennas](https://www.w1ghz.org/antbook/conf/Multiple_reflector_antennas.pdf): Gregorian ellipse foci, magnification and eccentricity, subreflector size and feed blockage.
- [T. L. Wilson: Techniques of Radio Astronomy](https://arxiv.org/abs/1111.1183): dual-reflector systems, aperture blockage and efficiency.
- [MathWorks: Cassegrain geometry and electromagnetic analysis](https://www.mathworks.com/help/antenna/ug/design-and-analyze-cassegrain-antenna.html): separate horn design; example 4λ secondary; hybrid solvers and diffraction considerations.
- [NRAO: surface errors and the Ruze approximation](https://naic.nrao.edu/arecibo/phil/sysperf/misc/surfaceErrorsRuze.html).
- [RF HAMDESIGN: three-leg accessory examples](https://www.rfhamdesign.com/products/parabolicdishkit/accessories/index.php).
- [Prusa material guide](https://help.prusa3d.com/filament-material-guide): PETG and ASA printing/material considerations.
- [Manifold](https://github.com/elalish/manifold): Boolean geometry kernel used by the online and offline app; see `THIRD-PARTY-NOTICES.md`.

Automated checks cover closed meshes, winding, quantities, print bounds, one body per part, the seat of the legs on petals of 6 to 16 per ring from 260 to 1200 mm, the way the hook goes on, clearance to the mount, wavelength sizing, fixed primary focus, exports, independent hyperbola reflection/path checks and ellipse ray traces to F2 for several dish shapes. Sampled mesh interference checks and OpenSCAD comparisons complement them. These are geometry/software checks, not a slicer, physical load test, electromagnetic simulation or measured antenna qualification.
