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
| Head | a small three-lobed knob on a round collar, 16 mm wide and 9 mm tall. Fingers turn it; a printed key fits the same knob. No hex, no corner that could round |
| Seat | a cone of 35° half angle, 16 mm wide at the face of a 6 mm thick land |
| Boss | 17.2 mm wide, 11 mm deep, tied to the shell by a 6 mm foot at 45° |
| Clearance | 0.4 mm on the radius. The setting **Screw clearance** changes the screw only |
| Size, weight | 27 mm long, 2.4 cm³ |
| Printing | lying on its flat side, solid, as exported. Standing up it is about half as strong. PETG if the dish is PLA |

**Where they sit.** The last screw is as close to the rim as its knob allows, because that is where a petal's angle error shows. Further in, one every 92 mm at most, counted from the hub. A seam between two rings has one in its middle.

**Turning them.** By hand, dry, and **hand-tight is enough**. Press the seam shut with one hand and turn the screw with the other. In the contact model below, two screws at 40 N each close a petal as well as two at 200 N: a gap of 0.5 mm at the rim closes either way, and what stays open inside is 0.18 mm against 0.16. Only wind shows a difference: 100 N on the front of the dish opens the seams by 0.13 mm at the rim with 40 N, by 0.07 with 70 N. Fingers give about 0.4 N·m on a knob this size, which is 50 to 110 N depending on friction.

Tighten every screw once more the next day and again after the first hot day. Plastic gives way under load: count on half of the pull after a season. That is still enough.

**The key** is for screws that fingers do not reach, between narrow petals or beside the hub. Slide it onto the knob along the screw, rest a thumb on its back and push the end of its lever lightly with one finger. It goes on in six positions. Its waist bends at about 1.3 N·m, before a petal or a screw breaks: the key prints in 20 minutes, a petal in hours. More torque does nothing for the dish. It only pulls at the layers of the petal where a gap is held open.

### Why the head looks like this

| Head | Why not |
|---|---|
| Socket for a hex key | Its edges round off in plastic: at 1.5 N·m by calculation, and in the owner's experience |
| Knob with a triangle for the key | Worked on paper, but looks like the lock of a meter cabinet, and it was made for a torque nobody needs |
| Six-lobed star | The flat the screw is printed on cuts off a third of it |
| Flat tab, coin slot | Half a turn for each stroke. The shell is 1 mm away |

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

The weaker side of each is what counts: 12.2 against 11.6 MPa. So a screwed flange carries about what a bolted one does. Once the seam is shut, the same places see less than 2 MPa. How much layers bear differs more than anything else here: makers and testers give 11 to 32 MPa for ASA and 18 to 23 for PETG. At the 50 to 110 N of a hand-tight screw the same place sees 4 to 9 MPa while a gap is held open.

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
