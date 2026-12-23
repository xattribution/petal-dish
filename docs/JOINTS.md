# What holds the dish together

A 500 mm dish of 8 petals takes 16 printed screws, all alike, and the four bolts that hold it on its mount. Nothing else: no nuts along the seams, no inserts, no screws at the petals' roots.

![A screwed seam from behind, with the printed key on the outer screw, the same seam in section, and the clamped hub](joints.png)

| Dish | Seam hardware with bolts before | Now | At the hub before | Now |
|---|---|---|---|---|
| 400 mm, 8 petals | 24 screws, 24 nuts, 48 washers | 16 printed screws | 8 screws, 8 washers, 8 inserts | none |
| 500 mm, 8 petals | 32 screws, 32 nuts, 64 washers | 16 printed screws | 8 screws, 8 washers, 8 inserts | none |
| 600 mm, 8 petals in 2 rings | 72 screws, 72 nuts, 144 washers | 40 printed screws | 8 screws, 8 washers, 8 inserts | none |

Everything here is calculated or measured on generated shapes. Nothing has been printed yet. **Print the fit test first.**

## Printed screws

One fat screw goes in from the side, through a plain hole with a conical seat in one petal, and threads straight into the other. Turning it draws the two together by as much as is needed and then stops hard. The cone lines the petals up.

| | |
|---|---|
| Thread | 11 mm outside, 8.8 mm core, 3.5 mm pitch, right-hand, 45° flanks so that the petal's thread prints without sagging |
| Head | a round knob for the fingers, 16 mm wide and 2.6 mm tall, and behind it a triangle for the printed key, 6.4 mm tall. No hex |
| Seat | a cone of 35° half angle, 16 mm wide at the face of a 6 mm thick land |
| Boss | 17.2 mm wide, 11 mm deep, tied to the shell by a 6 mm foot at 45° |
| Clearance | 0.3 mm on the radius. The setting **Screw clearance** changes the screw only |
| Size, weight | 27 mm long, 2.4 cm³ |
| Printing | lying on its flat side, solid, as exported. Standing up it is about half as strong. PETG if the dish is PLA |

**Where they sit.** The last screw is as close to the rim as its knob allows, because that is where a petal's angle error shows. Further in, one every 92 mm at most, counted from the hub. A seam between two rings has one in its middle.

**Turning them.** Fingers on the knob run the screw in, about three turns, and tighten it to a third or half of what it needs. The printed key does the rest: slide it onto the triangle, along the screw, rest a thumb on its back and press on the end of its lever with one finger. That is about 1 N·m, and it presses the seam with 130 to 290 N depending on friction. The key fits in six positions, so it is taken off and set back where the lever meets the dish. The lever is short, and its waist bends at about 2 N·m. The screw's core twists off at 2 to 3.5 N·m where the thread jams; in normal tightening less than half of the torque passes it. The key is in the kit and in the fit test. If it is lost, print another.

### Why not a hex key

Six small edges carry all of its force, and printed plastic gives way under them. The model below turns each drive until the plastic yields, at 35 MPa:

| Drive | Bears on | Highest stress in the head at 1 N·m | Rounds off at |
|---|---|---|---|
| 6 mm hex key in a socket, as it was | 1.7 mm from each edge | 37 MPa | 1.5 N·m, and holds 0.9 after that |
| Triangle, 6.4 mm tall, with the printed key | 5 mm on each side | 10 MPa | about 3.5 N·m, well above the 2 at which the key's lever bends |

The triangle stands on the flat the screw is printed on. With that side given it reaches further out than a square or a hex, and none of its faces hangs over. A flat tab would reach as far but needs half a turn for each stroke. The key's hole is a star of two triangles. A plain triangle would need 120° for each stroke, and beside some screws the lever only swings through 90°.

The lever stands close behind the head for a reason. One finger pushes sideways as well as around. With the lever 2.5 mm further back and a shorter triangle, the first version of the key, that push tipped it off the head at 1 N·m. Now it stays on by itself up to 1.5 N·m, and with a thumb on its back up to where the lever bends.

Fingers alone reach about 0.4 to 0.5 N·m on a 16 mm knob, by a model fitted to torques quoted for small knobs, not measured. That is why the round part stayed: a triangle over the whole height would leave them half of that. The lower knob costs them a fifth.

**If it does not fit.** The fit test prints three screws with different clearance. Enter the number of the one that turns best and print new screws. A petal never has to be printed again for that.

**A plain M4 bolt fits the same holes.** `FIT_TEST` has two bushes: a cone for the seat and a plug for the mouth of the thread. With them an M4 × 25 bolt, two washers and a nut hold the seam.

### Why two in the right places are enough

A contact model of one 500 mm petal, with its seams closed all around, left these gaps at the reflecting face:

| The seam starts with | 2 × 200 N | 4 × 200 N | 4 × 500 N |
|---|---|---|---|
| a wedge of 0.5 mm at the rim (uneven shrinking) | 0.16 mm, none at the rim | 0.14 mm | 0.13 mm |
| both ends 1 mm open | 0.36 mm at the rim | 0.31 mm | 0.22 mm |
| the middle 1 mm open | 0.93 mm | 0.86 mm | 0.73 mm |

A petal is stiff in its own surface. Two fasteners close what can be closed, and four times the force hardly helps with the rest. A petal that is bent by a millimeter needs a better print, not more screws: see [PRINTING-LARGE-PETALS.md](PRINTING-LARGE-PETALS.md). That is why bolted seams also take half as many as before.

### How strong it is

While a gap is being pulled shut the flange is loaded worst, across its layers. The same finite element model, at 150 N:

| | Threaded side | Seat side |
|---|---|---|
| Printed screw | 9.5 MPa | 12.2 MPa |
| M3 bolt in the same flange | 11.6 MPa | 10.0 MPa |

The weaker side of each is what counts: 12.2 against 11.6 MPa. So a screwed flange carries about what a bolted one does. Once the seam is shut, the same places see less than 2 MPa. Layers of ASA or PETG part at roughly 20 to 25 MPa.

## The clamped hub

Every petal ends in a hooked nose. A plate behind and a cap in front hold all noses at once. The cap's sloping rim presses them down on the plate and pulls them inward. The four mount bolts draw the two together; their heads lie in the front of the cap.

- **Four bolts, four nuts, four washers,** and they hold the mount too. While you put the dish together, and whenever it is off its mount, the nuts lie in pockets behind the plate. On the mount they lie in pockets in the back of the cradle. The bolts are always turned from the front, so no wrench is needed. A dish alone takes M4 × 18, on the mount M4 × 30, with a feed's mast M4 × 40. Longer bolts than the list says do no harm; shorter ones lose their nut when you open the hub to change a petal.
- **A small groove** in the front edge of the cap shows which way is level on the mount. The first leg of a feed and the zero of every angle scale are set by it.
- **One petal** comes out when the bolts are opened by 4 mm. The others stay.
- **About 0.5 N·m is enough.** The cap meets the plate at the bolts after a quarter of a millimeter, so a bolt pulled too hard does not bend it.
- **As a reserve** the plate has holes for M4 root screws and every petal the pilot for an insert.
- The front of the cap is flat and lies level with the petals' inner edges.

Choose **Screwed** on the **Joints** step for the hub of earlier versions, with one screw for each petal.

## Bolts

M3 or M4 screws with loose nuts and washers, at the same places. The proven way, for whoever prefers it. Single seams can differ from the rest: **Joints**, **One joint at a time**.

## What was tried before

Snap clips, clips together with bolts, cam levers and a T-key with a wedge. They are gone; [DECISIONS.md](DECISIONS.md) says why, and what else was considered: a push-in key, a cord around the back, a rod through each seam, a bar along each seam. A design saved with one of the old joints still loads. It gets printed screws and says so.
