// Sizes of the printed legs and of the crown they meet in, all in mm. Pure: no geometry kernel, so the page can estimate
// what the legs shade without loading WASM.
//
// A leg is one flat print. Its foot hooks over the rim band in the middle of a petal, its blade runs up to the crown.
// The size follows the dish alone, because the gap in the front lip that takes the foot is in every outer petal, with or
// without a feed.
//   thick    across the leg's plane; what the wave sees
//   root, tip, chord, post, pitch   the blade: its depth at both ends, its two chords, its posts and how far apart they are
export function legSize(diameter) {
  if (diameter <= 650) return { thick: 6, root: 17, tip: 13, chord: 3.4, post: 3, pitch: 28 };
  return { thick: diameter <= 1000 ? 8 : 10, root: 26, tip: 18, chord: 5, post: 3, pitch: 36 };
}
// The foot, the same for every size.
//   jaw       how far it stands on the reflecting face, in from the rim: short enough to swing out on a deep dish
//   contact   how far down the rim's outer face it touches, before it steps back by `relief`: the room it swings in
//   spine     its thickness behind and outside the rim
//   tail      the tooth behind the band
//   above     how high the blade's lower edge starts over the face, where the jaw ends, at least
//   ray       how far that edge stays above the ray from the rim to the focus
//   play      on each side, in the gap of the front lip
//   open      how much that gap widens on each side per mm of height
//   ease      between tail and band, for the flat faces a round rim is meshed with
export const FOOT = {
  jaw: 2.4,
  contact: 5,
  relief: 5,
  spine: 9,
  tail: 6.5,
  above: 4,
  ray: 1.4,
  play: 0.15,
  open: 1.5,
  ease: 0.03,
};
// The drawn leg is bent so that its free tip stands above its seat, by this share of the blade's length: 8 mm at 500 mm.
// Pressed down, the tips push the crown up; legs that lie flat hold it down poorly, so they are bent less where they would
// lift it by more than "lift" (mm).
export const PRESET = { share: 0.03, lift: 1 };
// The blade's openings start this far from its root and end this far before its tip.
export const OPEN = { root: 22, tip: 14 };
// The crown. Radius: from `radius` up to `most` in steps of `step`, until a leg fits the printer in one piece.
//   proud      how far the seated tips stand over it, for the cap to press on
//   notch, tip   where a leg's V notch sits, and where the leg ends, in from the crown's edge
//   rib, ribHalf   height and half width of the rib in the notch
//   cap        thickness of the cap's head
//   flare, stem   radius of a stem at the crown and below
//   screw      radius of the pocket under the bore for a washer or a nut
export const CROWN = {
  radius: 28,
  step: 4,
  most: 40,
  height: 15.5,
  floor: 4,
  slot: 0.4,
  proud: 0.5,
  notch: 6.5,
  tip: 11.5,
  rib: 6,
  ribHalf: 3.4,
  cap: 6,
  flare: 15.5,
  stem: 8.5,
  screw: 4.7,
};
// The round thread of crown and cap: circles of radius r, shifted by e, turning once per lead.
export const THREAD = { r: 11, e: 0.9, lead: 5.6, clear: 0.35 };
// The rims a foot can hold on to: the frame band, whose bent foot the tail reaches behind, deep enough that the foot swings
// in, and a front lip high enough to locate the jaw. `use`: what a design gets that has another rim.
export const LEG_RIM = { band: 3, lip: 0.8, depth: 8, use: { rimBand: 3, rimLip: 1, rimDepth: 14 } };
export const legsFitRim = (p) => p.rimBand === LEG_RIM.band && p.rimLip >= LEG_RIM.lip && p.rimDepth >= LEG_RIM.depth;
// The settings to change where legs would not fit, or null.
export const rimForLegs = (p) =>
  legsFitRim(p)
    ? null
    : {
        ...(p.rimBand === LEG_RIM.band ? {} : { rimBand: LEG_RIM.use.rimBand }),
        ...(p.rimLip >= LEG_RIM.lip ? {} : { rimLip: LEG_RIM.use.rimLip }),
        ...(p.rimDepth >= LEG_RIM.depth ? {} : { rimDepth: LEG_RIM.use.rimDepth }),
      };
// Number of legs: the setting, or automatic (0): four when the petal count divides by 4 (8, 12, 16), three for 6. Every
// leg stands in the middle of a petal, so 10 and 14 petals cannot space them evenly (0 here).
export const legCount = (p, n) => p.feedLegs || (n % 4 === 0 ? 4 : n % 3 === 0 ? 3 : 0);
export function legsFitPetals(p, n) {
  const count = legCount(p, n);
  return count > 0 && n % count === 0;
}
// Half the width of the gap in the front lip at its top, where a leg's jaw goes in: 0 on a rim without one.
export const gapHalf = (p) => (legsFitRim(p) ? legSize(p.diameter).thick / 2 + FOOT.play + FOOT.open * p.rimLip : 0);
