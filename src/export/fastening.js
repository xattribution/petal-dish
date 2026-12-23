// What holds this design together, joint by joint. A design has one default fastener for all seams, one for the petal roots
// and one for the hub mount, and any joint may differ. Everything the kit writes about fasteners (guide, manifest, README,
// test instructions, manual) takes it from here, never from the default settings.
import { connectionCatalog } from '../core/connections.js';

// by the value of seamJoint
export const SEAM_MODES = { 0: 'bolts', 5: 'printed screws' };
const SEAM_HARDWARE = { 0: (s) => `M${s} bolts`, 5: () => 'printed screws' };
const sized = (method) => method === 0;
export const and = (list) =>
  list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1];

// {seams: [{method, size (null for a joint without screws), joints, stations}], methods, roots, mounts, summary}, seams most
// common first. roots and mounts: {size, count, through, blind, throughAt, blindAt}, the last two the numbers of the petals
// or mount holes that take a through bolt or an insert.
export function fastening(m) {
  const all = connectionCatalog(m),
    kinds = new Map();
  for (const j of all) {
    if (j.family !== 'radial' && j.family !== 'ring') continue;
    const size = sized(j.method) ? j.size : null,
      key = j.method + '/' + size,
      kind = kinds.get(key) ?? { method: j.method, size, joints: 0, stations: 0 };
    kind.joints++;
    kind.stations += j.stations;
    kinds.set(key, kind);
  }
  const seams = [...kinds.values()].sort((a, b) => b.joints - a.joints || a.method - b.method || a.size - b.size),
    holes = (family, size) => {
      const list = all.filter((j) => j.family === family),
        at = (through) => list.filter((j) => !!j.method === through).map((j) => j.index + 1);
      return {
        size,
        count: list.length,
        through: at(true).length,
        blind: at(false).length,
        throughAt: at(true),
        blindAt: at(false),
      };
    },
    f = {
      clamp: Boolean(m.p.hubClamp),
      seams,
      methods: [...new Set(seams.map((s) => s.method))],
      roots: holes('root', m.p.rootBolt),
      mounts: holes('mount', m.p.mountBolt),
    };
  return { ...f, summary: summary(f) };
}
// Screw sizes in use at the seams of the given methods, smallest first.
export const seamSizes = (f, methods = [0]) =>
  [...new Set(f.seams.filter((s) => methods.includes(s.method) && s.size).map((s) => s.size))].sort();
const inserts = (h) => [
  ...(h.through ? [`${h.through} M${h.size} through bolt${h.through > 1 ? 's' : ''}`] : []),
  ...(h.blind
    ? [`${h.blind} M${h.size} ${h.blind > 1 ? 'screws into heat-set inserts' : 'screw into a heat-set insert'}`]
    : []),
];
// 'petals 2 and 4', 'hole 1'
export const places = (one, list) => `${one}${list.length > 1 ? 's' : ''} ${and(list)}`;
const summary = ({ clamp, seams, roots, mounts }) =>
  `Seams: ${and(seams.map((s) => `${seams.length > 1 ? `${s.joints} with ` : ''}${SEAM_HARDWARE[s.method](s.size)}`))}. ` +
  (clamp
    ? `Petals to hub: held between a plate and a cap by the four M${mounts.size} mount bolts.`
    : `Petals to hub: ${and(inserts(roots))}. Hub to mount: ${and(inserts(mounts))}.`);
