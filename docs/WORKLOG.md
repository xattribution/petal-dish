# Work log

What was done, why, how it was checked, and what is open. Newest first. Add an entry before you stop working; keep it short and honest. Reasons for decisions belong in [DECISIONS.md](DECISIONS.md).

## 2026-12-23: made for a printer, not for the model

**Asked for by the owner:** nothing weird, and proof that it works in practice: research into real printing problems, not only calculation.

**What changed** (reasons in D-19 and D-20)

1. The seam screw has an ordinary three-lobed knob and is turned by hand. The key is optional and bends early. The triangle of a few hours before is gone.
2. Screw clearance 0.4 mm instead of 0.3, the fit test tries 0.25, 0.4 and 0.55. The thread's edges are lifted off the bed.
3. Plastic that began in mid-air is gone: at the leaning flange next to the hub in every petal, behind the screw heads with 10 petals and more, under bolt pads, on the leaning fit strip, in the worm's housing and in the crown.
4. Looser fits where a printer needs them: the worm's bearings, the hook and sleeve of a leg in pieces, the crown's slots.
5. The gauge for the Petal Z scale is a triangle that a caliper can measure. The old one could not be measured. It is called `scale-gauge.stl` now.
6. The fit test no longer asks for closing a 1 mm gap. It names the slicer settings for the strips. The hub and one leg are tried on the first petal.
7. Guide, fit test and printing notes: press the seam shut and tighten by hand, dry; tighten again the next day and after the first hot day; brim by hand in Bambu Studio; look at a petal again after two days; no silicone grease.

**New tools:** `scripts/air.mjs` lists what a slicer would lay over nothing, `tests/printable.test.mjs` and `tests/printable-petals.test.mjs` run it on every part. Petals changed, so prints of the hours before do not count; nobody made any.

**How it was checked:** the research read makers' data sheets, papers, slicer sources and forum posts. Most web pages were closed to this session, so many numbers come from search excerpts, not from the page. Then the parts were rebuilt from the slicers' own beads and put together, with every wall made fatter until they touched. See [VALIDATION.md](VALIDATION.md#as-printed-from-the-slicers-beads).

**Checks run:** all 33 test files, the 21 page sections, manual, hosting, feed envelope, SCAD, collector and random designs. The four plates of the 500 mm kit and the test pieces slice without warnings.

**Not checked:** still nothing printed. Bambu Studio itself was not run, only its line widths and walls in OrcaSlicer. First to print: the fit strips, the three screws and `scale-gauge.stl`.

## 2026-12-23: the printed screw loses its hex socket

**Asked for by the owner:** a hex key rounds off in plastic. The head needs a shape that can be tightened by hand or with some driver, but not hex.

**What changed**

1. The screw's head is a round knob for the fingers and, behind it, a triangle for a printed key (D-19). Its height and the petals are as before, so the interface revision stays 14.
2. The key is a new part, `screw-key`, one in every kit with printed screws and one in the fit test.
3. Guides, fit test and page name the key. The warning about screws that need a ball-end key is gone: the printed key reaches all of them.

**How it was decided:** three independent studies: where each drive rounds off, what fingers can do on so small a head and where they reach it, and a rival whose job was to beat the triangle. The first version had no knob; the study of the hand showed that this costs half of the finger torque. The second had the lever far back, where it swings freely; the study of the mechanics showed that one finger would tip the key off. Both are in D-19. A reviewer then measured the key's hole: a convex hull had turned its straight walls into a taper, so only the triangle's edge would have carried the load. The stress models had assumed straight walls. The test now measures the gap along the depth.

**How it was checked:** `tests/seam-screw.test.mjs` puts the key on every kind of screw of 16 dishes, turns it and takes it off. The smallest swing is 90°, and 60° are enough. It also keeps the lever close enough behind the head. See [VALIDATION.md](VALIDATION.md).

**Note:** the kit has one part more, so a plate arrangement made by hand with printed screws earlier on this branch is packed again. The page says so. Nothing of that was released.

**Not checked:** nothing was printed. How the key feels, whether 0.2 mm of play is right for it and where its lever really bends are for the fit test.

## 2026-12-23: printed screws, clamped hub, legs over the rim

**Asked for by the owner,** after printing an earlier version: remove the joints that did not work, design a better one with less hardware, and find a way to hold the second reflector that does not drill through the petals. Then: document the project so that other agents can follow it.

**Branch:** `gen/busy-ritchie-3poczg`, [pull request 19](https://github.com/xattribution/petal-dish/pull/19). Interface revision 14: petals, hubs and feeds of older kits do not fit.

**What changed**

1. Snap clips, levers and wedge keys are gone (D-13). Old codes with them load with printed screws and say so.
2. Petals are joined by fat printed screws, two for each seam (D-14, D-16). M4 bolts fit the same holes with two printed bushes; bolted seams stay an option.
3. The four mount bolts also clamp the petals between a plate and a cap, and their four nuts hold the mount too, in pockets in the back of its cradle (D-17).
4. The feed or second reflector stands on printed legs that hook over the rim. No rods, no holes, one kind of petal (D-15). The mast is printed too.
5. Everything but the petals is laid out on the plates by its outline, one plate in ten fewer (D-18). Automatic petals take two rings where that halves the plates. The search for the largest dish is several times faster and finds larger ones.
6. `scripts/export-parts.mjs` writes the parts in print position, `scripts/render-joints.mjs` and `scripts/render-feed.mjs` draw them.

| 500 mm dish, 325 mm bed | Before | Now |
|---|---|---|
| Bought pieces, dish alone | 168 | 12 |
| Bought pieces, with turning disc and geared mount | 239 | 58 |
| Kinds of petal with a feed | 2 | 1 |
| Plates, dish alone and whole kit | 2 and 4 | 2 and 4 |
| Plastic, dish alone and whole kit | 1101 and 2096 cm³ | 1148 and 2248 cm³ |

**How it was decided:** five designs for the joint and three for the feed support, each as solids with print checks and loads, then judged by reviewers who rebuilt the critical parts with their own code and tried to break them.

**How it was checked:** all 31 test files, 21 sections of the page in jsdom, the page in Chromium at four sizes, manual, installer, SCAD, collector rays, feed parts, mount and random designs. All plates of the 500 mm kit with disc and mount were sliced. Then two rounds of independent review, each finding repeated by a second reviewer. The first gave 55 reports, some of them the same fault seen twice, all real. The worst no test had seen: sleeves that could not be slid onto a leg, and screws whose way in was blocked on some layouts picked by hand. The second round looked only at the fixes and gave 19 more, three of them important: hub bolts that had become too short for their nuts, bolts without thread where the nut sits, and a largest-dish search that said nothing fits. All are fixed but the plate count of the planner under Open, which is only eased. Numbers: [VALIDATION.md](VALIDATION.md).

**Not checked:** nothing of this was printed or loaded. Bambu Studio, OrcaSlicer, Firefox, Safari and real phones were not tried.

**Print first,** in this order: the fit test (two strips and three screws), one leg with one outer petal, then the rest.

**Open**

- With 14 and 16 petals two slivers of 0.1 mm² on each petal have no support.
- A leg that only fits across a bed of 256 mm shares a plate with one other. Two pieces would save a plate and cost three parts instead of one.
- The planner counts plates for the petals and the hub only. Legs, mast and mount parts are packed afterward and can make another number of petals come out better.
- Bolts and printed screws mixed by hand in one short ring are refused more often than they have to be.

**Lessons**

- Fixes need their own review, again: shortening a bolt by 5 mm to save a nut would have cost the clamp.
- Put the assembled dish together in a test, every part in its place and on its way in. That test found the screws that hit a rib, the thread that cut the shell and the bush that hit the petal. Tests of single parts had passed.
- Follow the steps of the guide on the solids, not only the finished dish. The mast had to hang through the table, and two nuts sat where no wrench reaches.
- A part without a name is still a part: the packer mixed up two nameless ones, and only the estimate against the real count showed it.

## 2026-12-22: version 6.0

**Asked for:** a full review and a big improvement of everything: CAD, printing, the page, code structure, a roadmap; a reflector that can be set for left-hand and right-hand signals; and a mount that does not need great force and rubber inserts.

**What changed,** in the order of the commits:

1. Sources moved from `dist/` to `src/`, and the 2,200-line geometry file was split. `npm run golden` proved that no part changed.
2. Geared mount, 0 to 90° (D-9), and a hand knob for azimuth.
3. Dish: even shell thickness, more bolts, no ledge in print, layouts weighed by plates and pieces (D-6 to D-8). Interface revision 13.
4. Feed: polarizer disc, throat cartridge, collar with a scale (D-10).
5. Kit: 3MF plates, times and weights, settings per part, one answer for each part's plastic (D-12).
6. Page: five steps, starting designs, undo and redo, a layout for phones and folding phones.
7. Largest dish on a number of plates (D-11).

**How it was checked:** all 29 test files, 21 sections of the page, manual, installer, SCAD, collector rays, feed parts, random designs. Independent reviewers then looked for faults and a second reviewer repeated each finding: 67 confirmed and fixed, then 20 in the fixes, then 7 in the fixes to those.

**Not checked:** nothing was printed or loaded. Bambu Studio, OrcaSlicer, Firefox, Safari and real phones were not tried.

**Lessons**

- Fixes need their own review. Four of the last seven faults came from the fixes before them.
- An estimate must be confirmed by the real thing before it is shown as an answer.
- A joint that looks right on paper is not a joint. Print the fit test first.

## 2026-11: still interface revision 12

Wedge keys, the petal Z scale with its sector gauge, tripod sockets, the first overhaul of the page, and a design review that first explained why the snap clips do not hold. See [DESIGN-REVIEW.md](DESIGN-REVIEW.md).
