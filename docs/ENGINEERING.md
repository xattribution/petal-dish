# Integral-flange design decisions

PETAL 6.0 is a test-article candidate, not a qualified structure.

## Load path and fit

The shell has continuous edge walls. With up to 8 petals both side flanges are 17 mm deep with a 4 mm fillet; otherwise 14 mm or a little more, with a 45° gusset on the upper one. Where an upper flange starts at a ring joint it ramps up to its full depth. The walls are 3 mm thick. At each fastening point the upper flange carries a land with the seat, and the bed-side flange a threaded boss with a foot, or both carry the flat pads of a bolt. Root bosses span the hub end from seam to seam. Cross-flanges join the side flanges at their ends.

Mating faces are flat, with no keys. The cones of the printed screws center two petals on each other, and the hub sets their height at the inner end. Radial insertion between fixed neighbors is sampled by computer collision checks. Accumulated shrinkage, layer ridges and thermal distortion remain physical risks. Do not force a ring closed with screws.

[JOINTS.md](JOINTS.md) has the screws, the clamped hub, their loads and the reasons for their number.

Side flanges stop outside the Ø120 hub plate. Petal root bosses span the whole hub end, seam to seam, and bear on the plate. A clamped hub holds the petals by their noses between plate and cap. Its front is flat and level with the middle of the petals' inner edges, so the petals' corners stand up to 1 mm above it.

With a **screwed hub** each root takes a short blind M4 insert and an M4 × 12 from the hub rear, so the reflecting face stays closed, or a through bolt whose head sits in a recessed seat in the front. Roots and the four hub-to-mount bolts take M3, M4 or M5; holes, seats, insert pilots and screw lengths follow the size. An optional hub clearance (up to 0.6 mm) moves the hub's edges in and enlarges its root holes by the same amount, so the seams, not the hub, set the petals' positions. The flat front of this hub sits level with the petals at the hub's corners, where the inner petal edge is highest, and chamfers down to meet each petal along its edge. It stands above the parabola by up to zAt(45 / cos(π/n)) − zAt(15), about 3.2 mm on the default dish. The curved front follows the parabola.

The surface departure of a flat front is reported against the chosen frequency in the page and in the instructions. Feed shadowing is not guaranteed to hide it. Neither hub is an independently qualified overturning-moment connection. Mount and feed loads still need creep and temperature tests.

## Print orientation

Petals stand on the bed-side radial flange. The primary curved underside becomes side-facing instead of plate-facing. The chosen orientation provides a long contact strip but makes a tall thin wall: brim adhesion, vibration and layer-direction bending remain concerns. Upper-edge details, root-boss transitions and bore roofs need slicer inspection. A 45° gusset in assembly coordinates is not by itself proof of a support-free print in every orientation.

Optional underside facets use a square lattice of tangent planes, never intruding into the nominal shell. Maximum added vertical material is pitch²/(8f), about 0.30 mm for 20 mm pitch and f=168 mm. Crease lines are inserted into the mesh. The reflective front is still a tessellated parabola; coarse triangle spacing can consume a high-frequency surface-error budget.

Minimum supported dish diameter is 260 mm with the present hub and flange hardware. The planner may reject other dimension/bed combinations. This is preferable to exporting overlapping or inaccessible hardware. Segmentation uses straight chord boundaries, maintaining flat printable cross-flanges. **Balance**, the default, weighs print plates against pieces: it ranks the layouts by a packed-plate estimate, packs the real petals of the best ones, and lets a layout with twice the pieces win only if it halves the plates. **Largest petals** takes the fewest sectors and rings that fit the bed. Both are fit heuristics, not a globally optimal packing or stiffness calculation.

## Plate packing

Each copy stands on the bed in its print orientation. Its space on a plate is its outline in every 4 mm height band, on a grid of 1 mm for beds up to 320 mm (1.5 mm up to 480 mm, 3 mm beyond), grown by half the 6 mm gap. Two parts clash only where their outlines meet in the same band. Side-printed petals lean, so copies that lean the same way can stand much closer than their bounding boxes: identical petals are packed as nested stacks. Everything else is first laid out as rectangles and then, where that can save a plate, once more by its outline: the longest parts first, across the bed if they have to, the small ones into what is left. Without the breakaway wall, automatic sizing puts the default 400 mm dish on three 220 mm beds. With the wall it takes four. Both have 8 petals. Moving a part by drag and drop uses the same outlines: it lands at the free spot nearest the drop point, trying its own rotation first, then 180°, 90° and the other 15° steps; if no spot is free the target plate is repacked with it, as long as everything still fits on that plate.

## Numerical checks and remaining gates

Regression tests exercise the printed screws (seated without overlap, biting when pushed further, free on the way in, right-handed thread on every petal), the clamped hub (even contact, one petal free to leave), oriented closed meshes, connected solids, actual print bounds, packing separation (every pair of parts on a plate sliced every 1 mm and kept 6 mm apart), hub/root clearances, flat seam seats with washer and nut clearance, root and mount through bores and seats, insert-pilot roofs, sampled radial seam insertion, inter-segment mating, feed geometry and independent secondary reflection/path calculations. Binary STL reload and OpenSCAD comparison independently check exports. Offline DOM tests exercise the embedded kernel, options, errors and instructions; they do not qualify WebGL rendering.

Manifold solid operations replace the earlier BSP Boolean code. Each petal and the hub are built in their own scope, so their intermediate WASM solids are freed before the next part starts. Mesh output keeps the kernel's vertices and welds only exact duplicates. The kernel works in double precision, so two surfaces a few micrometers apart can share a point once written as Float32; welding them would pinch the surface, so those vertices move 0.2 µm apart into the solid instead. Collinear triangles are then repaired before STL export. These numerical checks cannot establish layer adhesion or dimensional accuracy.

Before a full dish: a pair of seam strips with the three screws, one full petal, then the hub's clamp. Measure profile and seam steps before and after tightening, multiple assembly cycles, several elevations and warm settling. Check the cone, the thread and the root of the flange for cracks, and whether a feed's leg stays tight on the rim. RF gain, wind, service temperature and outdoor life remain unmeasured. Do not interpret a part-count reduction as proof of greater strength.

## Integrated aiming mount

The geared drive, the azimuth knob and the tripod sockets are built in `src/mount/`. The mount's other parts are bundled as blanks (no holes) from `cad/STL/blank` by `scripts/pack-mount.py`, and the app cuts the holes, counterbores and pockets for the selected sizes; regenerate that asset after changing mount CAD. Shared scene transforms drive the viewer, PDF and SCAD assembly. The generator checks mount/dish interference at the selected pose and reports below-base clearance, including the elevation-range envelope. This does not certify the continuous collision path, hardware, cables or a user stand.
