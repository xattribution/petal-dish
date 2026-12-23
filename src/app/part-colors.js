// Which color token a part has, in the model and in the parts list. Orange is what a hand works: knobs, screws and the turning disc.
const HAND = /^mount-(worm|azimuth-knob)|^feed-(cap$|.*(knob|dial|disc|index|cartridge))/;
export const colorName = (part, support = false) =>
  support
    ? '--part-support'
    : part.kind === 'screw' || part.hand || HAND.test(part.id)
      ? '--part-hand'
      : part.kind === 'panel'
        ? part.row % 2
          ? '--part-petal-alt'
          : '--part-petal'
        : { hub: '--part-hub', mount: '--part-mount', feed: '--part-feed' }[part.kind] || '--part-other';
