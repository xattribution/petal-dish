# Decisions

Why things are the way they are, what else was considered, and how sure we are. Newest first. Add to it when you decide something; do not delete an entry when it is overturned, mark it and point to the new one.

**How sure:** *printed* means a person made it and reported. *Checked* means tests, a slicer or an independent calculation agree. *Calculated* means one calculation says so.

## Settled

### D-19 The printed screw has a knob for the fingers and a triangle for a printed key

**Status:** decided December 2026. **How sure:** *calculated*, and *checked* on solids for 16 dishes. Not printed yet.

**Was:** a socket for a 6 mm hex key in the end of the knob. The owner: "in plastic Allen is terrible", it will be rounded. The calculation agrees: the socket's edges yield at 1.5 N·m and then hold only 0.9, and the screw needs 1. **Now:** the 9 mm of the head are split. The 2.6 mm next to the seat stay a round knob with grips. Behind it stands a triangle, and a printed key with a star-shaped hole and a short lever turns it. The petals did not change.

| Considered | Why not |
|---|---|
| Triangle over the whole height | Strongest and simplest, but fingers get about half the torque of the knob |
| Round knob with a cross slot and a printed cross key | Best for fingers, but only two walls carry the load, with twice the stress, and it takes 90° for each stroke |
| Flat tab, like a thumb screw | Good for fingers. Needs 180° for each stroke, and the shell, 1 mm away, does not allow that |
| Square, or a 7.7 mm hex on the outside | The flat the screw is printed on keeps them small: half the margin or less, and hardly anything for fingers |
| Holes for a rod | Any rod works, also one that is long enough to twist the screw off |
| Coin or screwdriver slot | Thin tools chew the edges, 180° for each stroke |
| A key with a plain triangular hole | 120° for each stroke. Beside the rim band and in the gussets of dishes with 10 petals and more the lever swings through 90° |
| A lever further back, where it swings freely | One finger tips the key off the head at 1 N·m |

What the reviewers added: the lever close behind the head and the cup's rim on the knob, so that the key does not tip; a slim neck; rounder corners for a thicker wall in the key; and a waist in the lever that bends before the screw breaks.

### D-18 Everything but the petals is laid out on the plates by its outline

**Status:** decided December 2026. **How sure:** *checked* on 28 designs for four printers: 159 plates became 145, never more.

The packer stacks petals by their real outline but saw every other part as a rectangle. A leg that only fits across the bed is a rectangle as large as the bed, so four legs took four plates. Now the petals stay where they are and the rest is laid out once more by outline, longest first: long parts one behind the other across the same diagonal, round ones where they touch most, small ones in the first free column. It costs up to two seconds and the answer is kept until a part changes.

**Tried and dropped:** finer turns than 15° and other orders of the parts. They took longer and saved nothing in any of the 28.

### D-17 A plate and a cap clamp the petals at the hub

**Status:** decided December 2026. **How sure:** *checked* on generated solids, *calculated* loads. **Was:** one screw and one heat-set insert for each petal.

The four mount bolts pass through the hub anyway. Now they also hold the petals: each one ends in a hooked nose between a plate and a cap. That saves 8 screws, 8 washers and 8 inserts, and the roots stay free to slide until the seams are shut, which closes them better. The mount adds nothing: its four nuts move from the plate into pockets in the back of the cradle. They have to lie in pockets there, because two of them stand 5 mm from the cheek, where no wrench fits; a reviewer found that. A dish of 500 mm now needs 12 bought pieces instead of 168. The holes for root screws and the pilots for inserts stay in the parts as a reserve. Two of the five joint designs found this independently; it works with any joint.

Watch: the cap creeps if the bolts get full torque. Therefore it meets the plate after a quarter of a millimeter, and the guide says 0.5 N·m.

### D-16 Two fasteners for each seam instead of four

**Status:** decided December 2026, replaces D-7. **How sure:** *calculated,* by one contact model that three people ran with their own cases, also on a finer mesh.

A petal is stiff in its own surface. Two fasteners at 200 N leave 0.16 mm of a 0.5 mm wedge gap, four leave 0.14 mm. What two cannot close, four at 500 N hardly close either. What matters is that the last one sits close to the rim. So the rule is: the last one as close to the rim as it fits, further in one every 92 mm at most, one in the middle of each seam between rings. Bolted seams follow the same rule.

### D-15 The feed or second reflector stands on legs that hook over the rim

**Status:** decided and built December 2026. **How sure:** *checked* on solids, *calculated* loads and signal. Not printed yet: print one leg and one outer petal first. **Was:** three or four aluminum rods through holes in the reflecting face of every second petal, two kinds of petal, 35 bought pieces.

Flat printed legs hook over the rim band from outside, in the middle of a petal, meet in a slotted crown above the dish, and one printed cap locks them all. No rods, no cutting, no hole in the reflector, one kind of petal. It was the owner's idea to mount it on the outside of the dish. A 500 mm dish with the feed at its focus now needs 4 bought pieces for the feed instead of 36, and with the turning disc 12 instead of 37. The price is print time: about 80 to 130 g more plastic, and on small beds a plate or two more. How it is built: [FEED-OPTICS.md](FEED-OPTICS.md#legs-crown-and-cap).

- **In the middle of a petal, not at a seam.** A foot at a seam needs a pocket in both flanges. The pocket takes away the very stiffness that makes the seam attractive, and it would tie the legs to the joint.
- **The legs must be ladders.** A solid plastic blade, edge-on to the signal, delays the wave by nearly half a period and costs 0.9 dB with four legs. As a ladder it costs 0.29 dB with its posts, about what the four rods cost it replaces (0.31 dB).
- **Every outer petal has the gap for a jaw,** with or without a feed. A dish can get its feed later, and a spare petal fits everywhere.
- **The rim has to be a frame.** The hook needs the band, a front lip and 8 mm of rim wall. Other rims are refused with a feed, and older designs get the frame when they load.
- **A leg stays in one piece where the printer allows,** even if it only fits across the bed. Two pieces with a sleeve save a plate, but they are three parts instead of one in the hand.
- **The mast is printed too.** The metal tube and its two clamps are gone.
- **Considered: standing it on the hub.** Four thin ribs from the feed's mast to the disc have even fewer parts and never touch the petals. But they cross the signal close to the focus. Dry they cost 0.1 dB, with a film of rain about 1 dB. And a feed at the focus itself cannot be held that way. It stays an option for the disc.

### D-14 Petals are joined by fat printed screws

**Status:** decided December 2026. **How sure:** *checked* on solids for 6 to 16 petals, *calculated* loads. Not printed yet. The first thing to print is the fit test.

One printed screw goes through a cone in one petal into a thread in the other. It pulls any gap, stops hard, cannot pop off, and everyone knows how to use it. 16 alike replace 128 bought pieces on a 500 mm dish. If it fits badly, a new screw takes minutes; the petal stays. A plain M4 bolt fits the same holes with two printed bushes. How it is turned: D-19. Details and numbers: [JOINTS.md](JOINTS.md).

Five designs were worked out as solids, with print checks and loads. Two reviewers rebuilt the critical parts of the best ones with their own code and tried to break them. Both put this one first (8 of 10).

| Design | Why not |
|---|---|
| **Push-in key:** one tapered C-shaped key at each point, from behind into an undercut pocket | Draws well and nothing flexes. But 32 loose keys instead of 32 bolts, 15% more plastic, 12 hours more printing. The flange splits at about two thirds of a bolt's pull. A key printed 0.3 mm too small bottoms out: it feels tight and holds nothing |
| **Rod through each seam:** tongues through the other flange, a 4 mm fiberglass rod weaves through them and springs | Fewest parts. But the friction of all points adds up on one rod, about 350 N with a mallet. One tight hole jams it. A point that stays open cannot be tightened |
| **Cord around the back:** petals as staves of a barrel, one cord, one windlass | A band at the rim, the obvious version, presses only the outer 50 mm and opens the rest. A cord at 0.8 of the radius works, but its tension fades unseen, and eight loose petals wait on a jar until it bites |
| **Bar along each seam:** a ladder that hooks over all points with one push | One push cannot serve four points: ordinary print error spreads their clamp from 30 to 270 N, least at the rim. It cuts away half of the flange |

What the reviewers added: 45° thread flanks and a thicker core, so the thread prints in the petal and the screw survives a strong hand; a foot under the threaded boss, which would otherwise split off; roofs over the threads of the seams between rings. Left out against one reviewer's advice: a ridge and groove along the seam. The cones line the petals up at each screw and the hub at the root, and flat faces are easy to clean.

### D-13 Snap clips, levers and T-key wedges are out

**Status:** decided December 2026. **How sure:** *printed* for the clips, *judged* for the levers, *calculated* for the wedge keys. The owner printed an earlier version: the snap clips did not work. The levers ("toggles") were not worth trusting, and both felt "janky". The wedge keys, a T-key and a wedge per point, were never printed; they go too, because they need two loose parts per point and a thumb screw where a wedge has no room.

Why snaps fail, by calculation: at the 1 to 2% strain printed plastic can take, a clip that size stores 20 to 40 N·mm. Holding 100 to 200 N over a 0.4 mm error band needs about 80 N·mm. A print error of 0.2 mm moves the clamp force between 0 and 32 N. No tuning fixes that. Bolts work because a thread draws the walls together by any distance and then stops hard; the bent petal itself is the spring.

Old codes with these joints still load, get printed screws and say so. The numbers 1 to 4 of `seamJoint` are never used again.

### D-12 A plate never mixes plastics

`src/export/filament.js` answers which plastic a part prints in, for the plates, the weights, the shopping list and the texts alike. *Checked.*

### D-11 "Largest dish" is confirmed by real builds

A quick estimate gets close, then complete builds settle it: the answer fits, and 5 mm more does not. An estimate alone was wrong by a plate in either direction, because the number of joints changes with the layout. *Checked.*

### D-10 Polarization is set between the dish and the receiver

Turning a round dish about its axis changes nothing: it is the same from every side. So the part that turns is a disc with copper strips in front of the feed, a quarter-wave slab in the feed's throat, or the feed itself in a collar with a scale. Every mark is worked out for its own layout, because each reflection swaps left and right. *Checked* by a second calculation from field vectors (`tests/polarizer.test.mjs`), not received on the air. Details: [POLARIZATION.md](POLARIZATION.md).

### D-9 The mount tilts with a worm and a gear

**Was:** a friction clamp that needed great force and rubber inserts (*printed*, the owner's complaint). **Now:** one knob, 5° per turn, 0 to 90° with printed stops. The dish cannot turn a worm back, so nothing has to be squeezed. Notches and pins were dropped: they give fixed steps, and the beam of a 500 mm dish is 3.5° wide. *Calculated:* 5.7 N·m for good, 8.6 N·m in a gust. Details: [SIMPLE-MOUNT.md](SIMPLE-MOUNT.md).

### D-8 Eight petals before six

A petal with 8 to the ring leans 45° in print, needs no gusset and stands by itself. With 6 its center of mass is outside its foot. From 10 on, the upper flange needs a gusset and its bolt seats overhang. The planner weighs print plates against pieces: twice the pieces have to halve the plates, and where 6 and 8 petals come out about even, 8 win. *Checked* with a slicer. Numbers: [DESIGN-REVIEW.md](DESIGN-REVIEW.md).

### D-7 Bolts at most 60 mm apart, the last one close to the rim (replaced by D-16)

Two bolts per seam left the rim open, where angle errors and lifted corners show. *Calculated.*

### D-6 Petals print standing on a seam flange

The reflecting face prints as a smooth wall instead of stair steps, and petals nest on the plate. The price: a tall thin part that wants a brim and a breakaway wall at the rim, and an angle that depends on even shrinking in height and width. *Printed.* The alternative, flat on the back, needs supports under the whole petal and leaves steps on the reflector.

### D-5 The reflecting face stays closed

Nothing goes through a petal's front. Petals are held from behind and at their inner ends (D-17). Through bolts at the roots remain an option of the screwed hub.

### D-4 Closed solids from one kernel

Manifold replaced an earlier Boolean routine that left leaks. It runs in a worker so the page never freezes. *Checked:* every exported part is closed and in one piece.

### D-3 One table of settings

Ranges, labels, what depends on what, and what must be rebuilt used to live in five places that disagreed. They now come from `PARAMS`.

### D-2 A design is a short text code

There is no server and no account, so a design travels as text in a link, a file or a printed manual. That is why old codes must load forever.

### D-1 `dist/` is committed

People install from the repository with one command and without build tools. So the built page is part of it.
