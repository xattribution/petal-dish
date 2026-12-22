// Which color token a part has, in the model and in the parts list. Orange is what a hand works: knobs, the turning disc,
// clips, levers and wedges.
const HAND = /^mount-(worm|azimuth-knob)|^feed-.*(knob|dial|disc|index|cartridge)/;
export const colorName = (part, support = false) =>
  support
    ? '--part-support'
    : ['clip', 'lever', 'wedge'].includes(part.kind) || part.hand || HAND.test(part.id)
      ? '--part-hand'
      : part.kind === 'panel'
        ? part.row % 2
          ? '--part-petal-alt'
          : '--part-petal'
        : { hub: '--part-hub', mount: '--part-mount', feed: '--part-feed' }[part.kind] || '--part-other';
