# PETAL 6.0: print and assembly

## New interface: print a test first

PETAL uses integral flanges and one rear hub, interface revision 14. Do not mix older petals, saddles, caps or hubs with this kit. The first article is a geometric prototype, not a validated antenna or outdoor load-bearing structure. Start with the strips A and B of every kind of seam in FIT_TEST in their exported orientations. These are sections of the real petal, including both flange edges and a fastening station. They intentionally retain the petal width so the upper flange prints in the same orientation as the full part. They do not test full-length warping or the hub.

## Materials and side printing

Use dry PETG for an indoor fit article; use ASA for outdoor trials only with a controlled enclosure and a verified material profile. For long ASA, ASA-CF or ASA-GF petals run the chamber at the top of its range (50–65 °C) with a low part fan, dry the filament first, and print one of the longest petals alone before full plates (docs/PRINTING-LARGE-PETALS.md in the PETAL repository). PLA can establish fit but is a poor choice for a warm, sunlit dish. Start with a 0.4 mm nozzle, 0.2 mm layers and 6 walls of 0.45 mm on the petals, so that the shell and the flanges print as walls without infill between them; the 3MF plates already set these walls. Preview thin walls and use locally solid root bosses. Exported petals stand on their flat radial flange; the curved underside is sideways. A ramped inner end and a root boss that reaches the bed keep broad surfaces from printing in mid-air. The underside is a smooth curved shell by default; optional small tangent-plane facets add material without changing the RF face. Each outer petal has a band behind its rim, square to the dish: a 14 mm wall whose foot bends 45° toward the hub, standing 1 mm above the reflecting face. In the side print every layer ends in it instead of a free edge, so the tall rim edge does not flex when the nozzle turns there, and its end adds bed contact. Assembled, the bands form one frame around the dish. Each outer petal prints with a breakaway rim support in the same file: a solid 1.7 mm wall with 1 rib square to it standing 0.2 mm in front of the rim's front edge, joined to it by 72 tines (0.5 mm tall, 1 mm wide at the rim, at most 2 mm apart along it). It holds the tall rim edge still when the nozzle turns there. Let the petal cool on the bed, then twist the wall away from the rim starting at the top; the tines break at the rim. Trim any nub flush with a sharp blade. It adds about 8.9 cm³ per petal and is not part of the dish. The 3MF plates set a 6 mm brim on the petals; set the same if you slice the STL files. Packed parts stand 6 mm apart at every height, so side-printed petals that lean the same way nest closely and the brims of two neighbors merge into one. Raise the gap between parts before you use a brim wider than 6 mm: it would run under the next part. Avoid sequential-by-object printing unless the slicer confirms toolhead clearance. The upper flange and bores still require layer-preview inspection; pointed roofs reduce unsupported spans but are not a universal support-free guarantee. Use localized supports if your slicer/material requires them. The plate and the cap of the hub print on their front faces, as exported.

## What holds the dish

Seams: printed screws. Petals to hub: held between a plate and a cap by the four M4 mount bolts.

**Printed screws.** 16 screws with an 11 mm thread turn straight into the petals; the kit has 2 spare. A cone under the head sits in a cone in the petal and lines the two up, so nothing has to be measured. Print the screws lying on their flat side, solid, in ASA: standing up they are half as strong. If they turn too hard or wobble, change **Screw clearance** and print new screws. The petals stay as they are. A plain M4 × 25 bolt fits the same holes with the two bushes from FIT_TEST, M4-bush-seat in the cone and M4-bush-boss on the threaded end.

**Clamped hub.** Every petal has a hooked nose at its inner end. A plate behind and a cap in front hold all of them at once, drawn together by the four M4 mount bolts. No screws and no inserts in the petals. Should you ever want them, the plate has the holes and each petal the pilot for an M4 root screw with a heat-set insert.

## Put the dish together

1. Scrape the first-layer edge off the seam faces of every petal. The rest of the faces stays as printed.
2. Push the four M4 bolts with washers through the cap from the front. Stand the cap, front down, in the middle of a table on a jar or box about 60 mm tall.
3. Lay the petals face down around it, each nose on the rim of the cap. Their rims lie on the table.
4. Put the plate over the bolts, pockets up, and turn a nut onto each one until it drops into its pocket. Leave everything loose: the petals must still move.
5. At every seam start the fasteners by hand, the one at the outer end first. A printed screw goes in from the side with the cone and takes about three turns.
6. Run a fingertip along the front edge of each seam. The two faces should feel level. Shift the petals where they do not.
7. Tighten the outer fasteners, then the inner ones, always the seam across from the last one next. Press the seam shut with one hand and turn its printed screws clockwise with the other. Hand-tight is enough: a screw is not there to pull a wide gap shut. Where your fingers do not reach, slide the screw key onto the head from the side the screw went in, rest a thumb on its back and push the end of its lever lightly with one finger. It goes on in six positions. Leave the screws dry.
8. Turn the dish over and tighten the four bolts from the front: snug, about 0.5 N·m. The nuts cannot turn in their pockets.
9. To fix the dish to a stand of your own, lay it face down, take the nuts off, put the ends of the bolts through the stand and turn the nuts on behind it, each with a washer.
10. Tighten every screw once more the next day, and again after the first hot day. Printed plastic settles.

**To change one petal,** undo the four bolts until the cap comes up by 4 mm, take out the fasteners of its seams and slide it outward.

**If a seam stays open,** do not force it. Screws close a wedge of about half a millimeter at the rim and a slight bow. A petal that is bent more, or a ring that does not close, is a matter of the printer: see Petal Z scale and FIT_TEST/SCALE-GAUGE.md. A band around the rim does not close the seams either; it presses only on the outer ends.

## RF surface and accuracy

Apply continuous conductive foil or a specified conductive coating; see REFLECTOR.md for preparation and source references. Keep flange seats and bores clean. Align before bridging seams with removable foil strips. The parabola focus is 168.00 mm from the extrapolated vertex, not from the hub back. Frequency does not move that geometric focus. Feed phase-center position, illumination, surface error and pointing determine RF performance. Mesh spacing is a geometric approximation too: reduce it for short wavelengths and measure the final coated dish. No calculated focal point or closed STL establishes measured gain.

## Inspection before a full article

Record seam steps and dish profile before tightening, after tightening, at several elevations, and after thermal settling. A joint that fits a coupon does not prove a full petal will stay true. Check the cone, the thread and the root of the flange for white marks and cracks, and that the screw still turns with two fingers. Test repeated assembly and mark screws to reveal movement. Wind, water, UV, creep and transport loads are not qualified. Keep a foil-covered dish away from direct sunlight during handling because it can concentrate heat.
