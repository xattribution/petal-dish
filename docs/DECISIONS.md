# Decisions

Why things are the way they are, what else was considered, and how sure we are. Newest questions first, settled ones after. Add to it when you decide something; do not delete an entry when it is overturned, mark it and point to the new one.

**How sure:** *printed* means a person made it and reported. *Checked* means tests, a slicer or an independent calculation agree. *Calculated* means one calculation says so.

## Open

### D-14 One new joint between petals, with little or no hardware

**Status:** being designed, December 2026. **Why:** see D-13. The owner ended up with "a ton of M4 bolts". Today's 500 mm dish with 8 petals takes 32 screws, 32 nuts and 64 washers along its seams (M3 by default, M4 optional).

What the joint has to do:

- **Pull, not snap.** Flattening a bow of 1 to 2 mm over 150 mm takes 50 to 240 N per edge and as much travel ([calculation](DESIGN-REVIEW.md#2-the-clip-cannot-draw-a-gap-closed)). A joint is sized so that one point alone can do it. Printed springs cannot store that (D-13). A taper, a wedge, a thread or a tight band can.
- **Survive print error:** ±0.2 mm in size, a first layer squeezed out 0.1 to 0.3 mm wider (elephant foot), shrink of 0.3 to 0.8%.
- **Leave the bed side of the petal flat** (see [how a petal prints](ARCHITECTURE.md#how-a-petal-prints)), and keep every petal the same part.
- **Work on the seams between rings,** where outer petals slide in at an angle.
- **Not creep open** in the sun: lock itself, or stay below about 8 to 10 MPa under constant load (ASA or PETG in the sun).
- **Accept a plain M4 bolt at the same spot,** so a disappointing joint never costs a printed petal.

Candidates, each worked out with real solids and print checks:

| Candidate | Idea | First thoughts |
|---|---|---|
| Tapered key | One solid printed key per point, pushed in from the back into a pocket that both flanges form. The taper draws the petals together | One loose part, nothing flexes, works on ring seams too. The pocket needs an undercut that prints without support ([limits](ARCHITECTURE.md#how-a-petal-prints)) |
| Rim band | Like a barrel hoop: one band around the rim with one tightener pulls all petals together | Least hardware of all. Pulls at the rim and does little for a bow in the middle of a seam |
| Long pin | Tongues reach through the other flange, one rod per seam locks them | One part per seam. The seam is curved, and tongues hinder the slide of outer petals |
| Seam bar | One printed bar per seam hooks over all points with one push | One part per seam. Shrink adds up along the bar, so not every point may clamp |
| Something else | One designer is free to beat the four: overlapping petals, printed threads, a two-part hub that clamps all roots | Open |

### D-15 Hold the feed or second reflector without holes in the petals

**Status:** being designed, December 2026. **Today:** three or four aluminum rods go through angled holes in the reflecting face of every second petal (every third with 12, every fourth with 16), 20 mm in from the rim or further in on large dishes. That makes two kinds of petals, holes in the reflector, and rods to cut.

Candidates: feet that clamp on the rim, probably at a seam, where they also tie two petals together; thin printed legs from the hub up to the disc or bowl, which hide in its shadow and need no rods. A feed at the focus itself looks down at the dish, so legs from the hub would stand in its beam; there the rim is the natural place. A third designer looks for a mix or something better.

## Settled

### D-13 Snap clips, levers and T-key wedges are out

**Status:** decided December 2026. **How sure:** *printed* for the clips, *judged* for the levers, *calculated* for the wedge keys. The owner printed an earlier version: the snap clips did not work. The levers ("toggles") were not worth trusting, and both felt "janky". The wedge keys, a T-key and a wedge per point, were never printed; they go too, because they need two loose parts per point and a thumb screw where a wedge has no room.

Why snaps fail, by calculation: at the 1 to 2% strain printed plastic can take, a clip that size stores 20 to 40 N·mm. Holding 100 to 200 N over a 0.4 mm error band needs about 80 N·mm. A print error of 0.2 mm moves the clamp force between 0 and 32 N. No tuning fixes that. Bolts work because a thread draws the walls together by any distance and then stops hard; the bent petal itself is the spring.

Old codes with these joints must still load and say what they became.

### D-12 A plate never mixes plastics

`src/export/filament.js` answers which plastic a part prints in, for the plates, the weights, the shopping list and the texts alike. *Checked.*

### D-11 "Largest dish" is confirmed by real builds

A quick estimate gets close, then complete builds settle it: the answer fits, and 5 mm more does not. An estimate alone was wrong by a plate in either direction, because the number of joints changes with the layout. *Checked.*

### D-10 Polarization is set between the dish and the receiver

Turning a round dish about its axis changes nothing: it is the same from every side. So the part that turns is a disc with copper strips in front of the feed, a quarter-wave slab in the feed's throat, or the feed itself in a collar with a scale. Every mark is worked out for its own layout, because each reflection swaps left and right. *Checked* by a second calculation from field vectors (`tests/polarizer.test.mjs`), not received on the air. Details: [POLARIZATION.md](POLARIZATION.md).

### D-9 The mount tilts with a worm and a gear

**Was:** a friction clamp that needed great force and rubber inserts (*printed*, the owner's complaint). **Now:** one knob, 5° per turn, 0 to 90° with printed stops. The dish cannot turn a worm back, so nothing has to be squeezed. Notches and pins were dropped: they give fixed steps, and the beam of a 500 mm dish is 3.5° wide. *Calculated:* 5.7 N·m for good, 8.6 N·m in a gust. Details: [SIMPLE-MOUNT.md](SIMPLE-MOUNT.md).

### D-8 Eight petals before six

A petal with 8 to the ring leans 45° in print, needs no gusset and stands by itself. With 6 its center of mass is outside its foot. From 10 on, the upper flange needs a gusset and its bolt seats overhang. The planner weighs print plates against pieces: twice the pieces have to halve the plates. *Checked* with a slicer. Numbers: [DESIGN-REVIEW.md](DESIGN-REVIEW.md).

### D-7 Bolts at most 60 mm apart, the last one close to the rim

Two bolts per seam left the rim open, where angle errors and lifted corners show. *Calculated.*

### D-6 Petals print standing on a seam flange

The reflecting face prints as a smooth wall instead of stair steps, and petals nest on the plate. The price: a tall thin part that wants a brim and a breakaway wall at the rim, and an angle that depends on even shrinking in height and width. *Printed.* The alternative, flat on the back, needs supports under the whole petal and leaves steps on the reflector.

### D-5 Nothing goes over the hub or the reflecting face

Petal roots sit on one hub plate and are screwed from behind into heat-set inserts, so the face stays closed. Through bolts are an option.

### D-4 Closed solids from one kernel

Manifold replaced an earlier Boolean routine that left leaks. It runs in a worker so the page never freezes. *Checked:* every exported part is closed and in one piece.

### D-3 One table of settings

Ranges, labels, what depends on what, and what must be rebuilt used to live in five places that disagreed. They now come from `PARAMS`.

### D-2 A design is a short text code

There is no server and no account, so a design travels as text in a link, a file or a printed manual. That is why old codes must load forever.

### D-1 `dist/` is committed

People install from the repository with one command and without build tools. So the built page is part of it.
