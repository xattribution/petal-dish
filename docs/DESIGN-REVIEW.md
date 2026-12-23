# Design review, November 2026

> A record of its time. The joints it recommends here (wedge keys) and those it explains (clips, levers) are gone; the bolt spacing changed again. What holds the dish now is in [JOINTS.md](JOINTS.md), and why in [DECISIONS.md](DECISIONS.md).

Five independent reviews looked at PETAL: code correctness and speed, UI and UX in a real browser, printability of every exported part, and two separate studies of tool-less petal joints. This page records what they found, what changed, and what is still open.

Nothing here is a load, weather or RF rating. All numbers are calculations or measurements of generated geometry, not of printed parts.

## Why the petals need screws

The clips do hold petals that already meet. What they cannot do is pull apart edges together, and the reviews found two separate reasons the edges are apart.

### 1. The petal's angle, from uneven shrinkage

A petal prints standing on one seam flange, so one seam face lies on the bed and the other leans up at 360°/n.

- If the printer shrinks height (Z) differently from width (XY), every petal comes out with a slightly wrong included angle. Most printers do, and fiber-filled ASA does a lot.
- The hub prints flat, so its angles stay exact.
- The angle errors add up around the ring into a wedge-shaped gap: zero at the hub and largest at the rim.
- With 0.3% more shrink in Z than in XY:

| Dish | Petals | Gap per seam at the rim | Around the ring |
|---|---|---|---|
| 400 mm | 6 | 0.26 mm | 1.6 mm |
| 600 mm | 6 | 0.39 mm | 2.3 mm |
| 1000 mm | 10 | 0.71 mm | 7.1 mm |
| 1200 mm | 12 | 0.78 mm | 9.4 mm |

This looks exactly like warped petals that have to be pulled together. Closing it takes hundreds of newtons of hoop strain: within an M3 screw's preload, and far beyond a clip.

**Changed:** a new **Printing → Petal Z scale** setting scales only the side-printed parts along print Z.
- Every kit's FIT_TEST folder now has `sector-scale-gauge.stl`, the outer 14 mm of an outer petal printed exactly like the petal.
- `SECTOR-GAUGE.md` turns two caliper readings (length along the bed, and height) into the setting. See [PRINTING-LARGE-PETALS.md](PRINTING-LARGE-PETALS.md).

### 2. The clip cannot draw a gap closed

Both joint studies reached the same numbers independently.

- **What a warped edge needs.** Flattening a 1–2 mm bow over 150 mm takes 50–240 N per edge. The edge stiffness is EI ≈ 2,200–4,400 mm⁴ × 1.6–2.0 GPa.
- **What the clip gives.** It is a fixed channel with zero draw. Its clamp is about 5–6 N per jaw, from a 0.05 mm squeeze. Print error of ±0.2 mm swings that from 0 to about 32 N, and the detent pops at about 33–50 N.
- **Why no snap can do better.** At the 1–2% strain printed PETG, ASA or PCTG can take, a station-sized spring stores 20–40 N·mm. Holding 100–200 N across a 0.4 mm tolerance band needs about 80 N·mm. No clip tuning fixes that.
- **Why bolts work.** A thread pulls the walls together by any distance and stops rigidly. The bent petal itself is the spring.

## Tool-less joints: the recommendation

Both studies recommend the same architecture.

1. **A V-ridge and groove register on every seam.** The ridge is on the upper (gusset) flange face and the groove in the bed-side face, with lead-ins so the last petal still slides in radially. It lines up the front-surface step to about ±0.1 mm and turns clamp force into alignment.
2. **A keyed slot station** through both flanges. It takes:
   - **A printed T-key and a 1:12 self-locking wedge**, pushed home by thumb. This gives 70–165 N of clamp by thumb and 215–310 N by palm, with 2 mm of draw. It is the default, tool-less fastener.
   - **The same slot for the bad seams:**
     - an M4 screw with a printed Ø12 thumb nut, giving 250–500 N by fingers with unlimited draw;
     - or a 3.6 mm UV-stabilized cable tie, giving 100–200 N.
3. **Verdict.** A printed elastic snap can't replace screws for warp correction. Tool-less positive draw (wedge keys, thumb nuts, ties) can, for typical warp, provided the register supplies the alignment. Fix the angle and the bed lift at the printer first.

**Added:** **Joints → Wedge keys** (seam mode 4), with a fit-test set. How it differs from the studies:

- **The register is in straight segments between stations, not continuous.** The last petal slides in radially. A ridge that follows the curved shell would drift off its groove during that slide by more than the flanks allow at 8 or more petals.
- **The wedge is 29 mm, not 32 mm,** so that neighboring sets fit the 34 mm station pitch.
- **Some stations get thumb screws.** Where neither orientation of a key set clears the neighboring flanges, the station takes the M4 thumb-screw option, and the kit includes the drift keeper and thumb nut for it. That is 8 of 56 stations on a 600 mm two-ring dish, all next to ring junctions. Single-ring dishes had none in the tests.
- **The kit is fixed at 0.20 mm key clearance and a 1:12 taper.** If the fit test favors another, print that FIT_TEST part in quantity.
- **Builds are slower:** about 10% on the default dish and 40% on a 1200 mm dish, from the placement checks.

All of this is untested in print. The clamp figures are hand calculations.

## Fixed in this review

- **Seam station pairing.** The two halves of a station could round to different 0.1 mm keys. Single-joint overrides then failed on some dishes, such as 600 mm with levers.
- **Joint IDs on odd diameters.** On 6-petal dishes the two petals of a seam rounded to different IDs. The editor listed phantom one-sided seams, and kit export failed whenever any override was set.
- **Faceted rear with staggered rings and clips or levers** did not build. The two halves of a ring seam now compute the same station levels.
- **Manifest and guide with overrides.** The manifest crashed when overrides removed every clip. The guide dropped the fastening steps for levers or clips brought in by an override.
- **Mixed hardware list.** Plain and small washers are now counted separately. Lever sizes whose stations all fell back to bolts no longer ship two spare levers.
- **Tripod leg sockets.** A tapered root collar now carries leg bending into the plate. It adds no overhang and keeps clear of the azimuth-nut pocket.
- **Speed:**
  - **Gregorian rod datum:** the cache no longer depends on the aiming pose, and the radius search is bounded by the steepness limit. Results are identical over a 120-configuration sweep; the sweep dropped from 201 s to 12 s, and one large dish from 23 s to 0.3 s.
  - **Pose-only rebuilds:** they reuse the feed and mount meshes. A Gregorian dish with a tripod went from about 2.9 s to 0.4 s per elevation step.
  - **The planner:** it reuses the winning petals and skips layouts whose seam is longer than the bed diagonal. 1000 mm builds went from 5.6 s to 3.3 s, with identical output.
  - **Rods over 1 m:** they are now rejected before building anything, with a hint to lower the focal ratio.
  - **Engine failure:** after a fatal error, calls fail at once instead of leaving the page on "Updating…".

## Second pass, December 2026: petals that print faster and mate better

This pass took up the open recommendations below. Every number here comes from generated geometry, from the repository's printability check or from a slicer. No part was printed, and nothing was measured on a printer or on a finished dish.

### What changed

| Change | Before | Now | Code |
|---|---|---|---|
| Shell edge at radial seams | Set back 0.2 mm, so layer 2 stuck out over layer 1 along the whole seam | Flush with the flange face, with a 0.4 mm chamfer at 45° on the front edge | `clipped()` and `chamferSeams()` in `src/dish/petal.js` |
| Bolts on a radial seam | 2 per seam up to 240 mm of length; the last one 35 mm from the rim at 400 mm and 47 mm at 500 mm | At most 60 mm apart; the first one 20 mm in, the last one 17 to 19 mm from the rim with a rim band and 13 mm without. One in the middle where an inner seam is too short for two | `boltStations()` in `src/dish/flange.js` |
| Flanges with bolts, up to 8 petals | Bed side 14 mm deep with a 4 mm fillet, upper side with a full 45° gusset | Both 17 mm deep with a 4 mm fillet | `flange()` in `src/dish/flange.js` |
| Shell thickness | Measured along the dish axis, so the rim was thinner than the hub | Measured square to the surface; 2.5 mm by default | `rearDrop()` in `src/dish/datums.js` |
| Breakaway wall at the rim | 2.5 mm thick, with 2 ribs | 1.7 mm thick, with 1 rib; it can go down to 1.6 mm | `src/dish/rim-support.js`, defaults in `src/core/params.js` |
| Automatic petals and rings | Largest petals | Plates weighed against pieces: twice the pieces have to halve the plates. 8 petals come before 6 | `better()` and `leastPlates()` in `src/dish/plan.js` |

Because the seam faces and bolt positions moved, the interface revision went from 12 to 13. Do not mix petals from the two. Clip, lever and wedge seams keep their stations and their flange section. They do get the new shell edge and shell thickness.

### What it does to the plastic and the time

All rows use bolts and default settings. Volumes include the hub and the breakaway walls. Screw counts include one hub screw per petal.

| Dish | Print bed | Before | Now |
|---|---|---|---|
| 400 mm | 220 × 220 mm | 6 petals, 4 plates, 18 screws, 888 cm³ | 8 petals, 4 plates, 32 screws, 804 cm³ |
| 500 mm | 220 × 220 mm | 6 petals, 7 plates, 18 screws, 1224 cm³ | 6 petals, 7 plates, 30 screws, 1126 cm³ |
| 500 mm | 325 × 320 mm | 6 petals, 3 plates, 18 screws, 1224 cm³ | 8 petals, 2 plates, 40 screws, 1101 cm³ |
| 600 mm | 220 × 220 mm | 8 petals in 2 rings, 6 plates, 72 screws, 1686 cm³ | 8 petals in 2 rings, 6 plates, 80 screws, 1605 cm³ |

Fewer plates were possible in two of these rows, at a price that was not worth it. At 500 mm on the small bed, 8 petals in 2 rings take 4 plates instead of 7, but 80 screws instead of 30, 1235 cm³ instead of 1126, about 2 hours more, and a ring seam through the reflector. At 600 mm, 12 petals in 2 rings save one plate and take 132 screws and 1745 cm³. You can still choose either under **How it is split**.

One 500 mm petal with its breakaway wall, sliced with the same PrusaSlicer profile (0.4 mm nozzle, 0.2 mm layers):

| Petal | Weight | Time | All petals |
|---|---|---|---|
| Before, 6 petals | 181.9 g | 9 h 02 min | 1091 g, 54.2 h |
| Now, 6 petals | 171.0 g | 8 h 15 min | 1026 g, 49.5 h |
| Now, 8 petals (chosen on a 325 mm bed) | 125.8 g | 6 h 18 min | 1006 g, 50.5 h |

Automatic sizing now tries more layouts, so the first build can take longer. Measured once on one 4-core machine, planning and building together:

| Dish | Bed | Before (largest petals) | Before (fewest plates) | Now |
|---|---|---|---|---|
| 300 mm | 220 mm | 0.9 s | 1.3 s | 0.8 s |
| 500 mm | 220 mm | 1.6 s | 5.1 s | 2.0 s |
| 800 mm | 220 mm | 3.4 s | 9.8 s | 3.4 s |
| 300 mm | 300 mm | 0.7 s | 1.4 s | 0.8 s |
| 500 mm | 300 mm | 1.3 s | 4.0 s | 1.6 s |
| 800 mm | 300 mm | 4.4 s | 12.5 s | 3.6 s |

### Why these choices

- **8 petals before 6.** On the bed a petal is as tall as its chord at the rim. At 500 mm that is 177 mm with 8 petals and 217 mm with 6. With 8, no face of a bolted petal leans more than 45°, and the center of mass stands 5 mm inside the foot. With 6 it is 0.3 mm outside, so the petal leans on its breakaway wall. The app warns when that wall is switched off for a petal that needs it.
- **Not more than 8 as a rule.** From 10 petals on, the upper flange leans more than 45°. It keeps its gusset, and its bolt seats remain real overhangs.
- **17 mm deep flanges on radial seams only.** On the ring seams of a two-ring dish the same depth would take one more plate at 500 mm on a 220 mm bed. Those stay at 14 mm, or a little more on deep dishes where the bolt sits lower.
- **The last bolt.** A nut, a washer and a nut driver fit beside all three rim bands, with M3 and with M4. A straight hex driver does not, because the band is in the way after about 50 mm. Use an L-shaped or ball-end key there. The hardware list says so.
- **The lip rib stays, but is not recommended.** It takes less plastic than the wall. By calculation it steadies the rim only a little.
- **Layouts that cannot be built now say why.** The message names the ring that is too short, the seam that is too long or the petal that is too big, with its size and a change that works. Too many rings no longer ask for a larger printer.

### Also fixed

- A petal's flange was triangulated with folded end faces. With the deeper flange that made some dishes with aligned rings fail with "Mesh has an unresolved seam".
- On deep dishes with several rings, the nut on the hub side of a ring seam ran into the shell. This showed at f/D 0.25. The bolt now sits lower there, and both flanges reach past its washer.
- On two-ring dishes with wedge keys and 10 or 12 petals, the ends of the ring seam's ridge started in mid-air. They now end where their wall ends.

## Open recommendations: where each one stands

| Item | Verdict | Where |
|---|---|---|
| Same flange section on both seam edges | **Done differently, up to 8 petals.** Both edges get the lighter section, 3 mm deeper. Adding a gusset to the bed side would have cost plastic on every petal. From 10 petals on the edges still differ. Whether the petals bow less was not measured | `flange()` in `src/dish/flange.js` |
| More bolt stations, one near the rim | **Done** | `boltStations()` in `src/dish/flange.js` |
| Upper-flange bolt seats at 10+ petals | **Dropped.** About 95 mm² per bolt at 54° from vertical with 10 petals. A roof at 45° would eat the flange under the nut, and an insert would add a part to every seam bolt. Automatic petals count 10 or more as a tenth more work, so they are chosen only where they save enough plates | seats in `src/dish/flange.js` |
| Reflector edge ledge on the bed seam | **Done.** The printability check finds no ledge on bolted petals at 400, 500 or 600 mm. Before, it found one of 275 to 376 mm² on each. Wedge-key petals keep small ledges at the grooves, 73 mm² at 400 mm and up to 151 mm² at 600 mm | `clipped()` and `chamferSeams()` in `src/dish/petal.js` |
| Rim band at 6 petals | **Shape kept; 8 petals preferred.** Its inner face reaches 60.3° from vertical on 74 mm² of a 600 mm petal, and the check's limit was 60.0°. The limit is now 61° and says why. A lower band would brace the rim less just where 6 petals need it | `src/dish/stiffeners.js`, limit in `scripts/check-printability.py` |
| Clips at 10+ petals | **New: warned about.** 640 mm² around the clip windows is steeper than 45° at 400 mm and 10 petals. With 8 petals it is 40 mm² | `src/dish/warnings.js` |
| Cassegrain secondary | **Open.** Not part of this pass | `src/feed/feed.js` |
| Kit export speed | **Open.** Not part of this pass | `src/export/manual.js`, `src/export/exports.js` |
| Try printing outer petals rim-down | **Dropped.** The foot would be 114 mm², against 3,700 mm² on the seam, and 5,315 mm² would be steeper than 60° | none |
