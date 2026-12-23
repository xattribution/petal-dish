# Work log

What was done, why, how it was checked, and what is open. Newest first. Add an entry before you stop working; keep it short and honest. Reasons for decisions belong in [DECISIONS.md](DECISIONS.md).

## 2026-12-23: new petal joint, feed support off the petals (in progress)

**Asked for by the owner,** after printing an earlier version: remove the joints that did not work, design a better one with less hardware, and find a way to hold the second reflector that does not drill through the petals. Then: document the project so that other agents can follow it.

**Branch:** `gen/busy-ritchie-3poczg`, [pull request 19](https://github.com/xattribution/petal-dish/pull/19). The pull request was ready before this work began. **Do not print petals from it yet:** both changes alter the petal.

**Done so far**

- Clips, levers and wedge keys are removed from the sources in a local copy (branch `strip-joints`, not pushed, because tests and old codes do not work there yet). It lands here together with the new joint. Six bolted designs came out identical: every mesh, plate and screw count, compared by hash. This branch still contains the old joints.
- These documents, corrected after an agent without any background read them against the code. `scripts/export-parts.mjs` writes the parts in print position.

**Running:** five designs for the joint (four named ones and one free) and three for the feed support (rim, hub, free), each with solids, print checks and loads, then judged by reviewers who try to break them. Requirements and candidates: D-14 and D-15.

**Next**

1. Pick a joint, check its lips and pocket with a finite element model (gmsh and scikit-fem) at 300 N per point, stress to stay below 10 MPa for good and with a factor of 2 to breaking across layers, build it into the flanges, with a fit test and the bolt as a fallback at the same spot.
2. Pick the feed support per layout and build it, so that every petal of a ring is the same part.
3. Old codes load and say what their joints became. Raise the interface revision if bolted petals change.
4. Update tests, guides, pictures and the page, then run `npm test`, `test:ui`, `test:pdf`, `test:scad`, `test:hosting`, `test:collector`, `test:feed-envelope`, `fuzz` and `format:check`, and record the results in [VALIDATION.md](VALIDATION.md).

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
