import { SettingError } from './setting-error.js';
// Endpoints rounded to 0.1 mm. They are snapped to 1e-6 mm first: with 6 petals the endpoints often fall exactly on an
// x.x5 boundary, and the two petals sharing a seam reach it from either side (±1e-13), which split one seam into two IDs.
export function jointKey(frame, start, end, angle) {
  const { o, e } = frame,
    c = Math.cos(angle),
    s = Math.sin(angle),
    points = [start, end]
      .map((t) => {
        const x = o[0] + t * e[0],
          y = o[1] + t * e[1];
        return [c * x - s * y, s * x + c * y].map((v) => Math.round(Math.round(v * 1e6) / 1e5)).join(',');
      })
      .sort();
  return 'seam:' + points.join('/');
}
export function seamChoice(p, frame, start, end, angle = 0) {
  const family = frame.o[0] === 0 && frame.o[1] === 0 ? 'radial' : 'ring',
    id = jointKey(frame, start, end, angle),
    config = p.connections;
  return {
    family,
    id,
    ...{ seamJoint: p.seamJoint, seamBolt: p.seamBolt },
    ...config?.families?.[family],
    ...config?.joints?.[id],
  };
}
// Whether a seam of one family is joined by printed screws somewhere: petal to petal (radial) or between two rings (ring).
// `from` and `to` narrow it to the seams whose middle lies that far from the axis.
export function screwed(p, family, from = 0, to = Infinity) {
  const { families, joints } = p.connections ?? {};
  if ((families?.[family]?.seamJoint ?? p.seamJoint) === 5) return true;
  return Object.entries(joints ?? {}).some(([id, choice]) => {
    if (choice.seamJoint !== 5) return false;
    // the ID holds both ends in tenths of a millimeter; a radial seam points away from the axis
    const [a, b] = id
        .replace('seam:', '')
        .split('/')
        .map((q) => q.split(',').map((x) => x / 10)),
      middle = Math.hypot(a[0] + b[0], a[1] + b[1]) / 2,
      radial = Math.abs(a[0] * b[1] - a[1] * b[0]) < 0.02 * Math.hypot(...a) * Math.hypot(...b);
    return radial === (family === 'radial') && middle >= from && middle <= to;
  });
}
export const rootChoice = (p, index) => p.connections?.roots?.[index] ?? p.rootThrough;
export const mountChoice = (p, index) => p.connections?.mounts?.[index] ?? p.mountThrough;
// Whether two choices for a seam say the same. A printed screw has one size, so the bolt size beside it says nothing.
export const sameSeam = (a, b) => a.seamJoint === b.seamJoint && (a.seamJoint === 5 || a.seamBolt === b.seamBolt);
// The choices of `config` (p.connections) that differ from the design's own settings p, or undefined when none does.
// `same` compares two seams, to the last number unless told otherwise. A joint's ID does not say which family it belongs
// to, so single joints are left alone while a family differs.
export function ownChoices(config, p, same = (a, b) => a.seamJoint === b.seamJoint && a.seamBolt === b.seamBolt) {
  const seam = ({ seamJoint, seamBolt } = {}) => ({
      seamJoint: seamJoint ?? p.seamJoint,
      seamBolt: seamBolt ?? p.seamBolt,
    }),
    differing = (group, differs) =>
      Object.fromEntries(Object.entries(group ?? {}).filter(([, choice]) => differs(choice))),
    other = (choice) => !same(seam(choice), seam()),
    families = differing(config?.families, other),
    own = {
      families,
      joints: differing(config?.joints, Object.keys(families).length ? () => true : other),
      roots: differing(config?.roots, (v) => v !== p.rootThrough),
      mounts: differing(config?.mounts, (v) => v !== p.mountThrough),
    },
    left = Object.entries(own).filter(([, group]) => Object.keys(group).length);
  return left.length ? Object.fromEntries(left) : undefined;
}
// Joint choices have no field of their own in the form, so these errors name none.
export function validateConnections(config) {
  if (config === undefined) return;
  if (!config || typeof config !== 'object' || Array.isArray(config))
    throw new SettingError('Invalid connection settings.');
  for (const key of Object.keys(config))
    if (!['families', 'joints', 'roots', 'mounts'].includes(key)) throw new SettingError('Unknown connection group.');
  for (const group of Object.values(config))
    if (!group || typeof group !== 'object' || Array.isArray(group))
      throw new SettingError('Invalid connection group.');
  for (const key of ['families', 'joints'])
    for (const [id, choice] of Object.entries(config[key] || {})) {
      if (key === 'families' && !['radial', 'ring'].includes(id)) throw new SettingError('Unknown seam family.');
      if (
        !choice ||
        typeof choice !== 'object' ||
        Object.keys(choice).some((k) => !['seamJoint', 'seamBolt'].includes(k))
      )
        throw new SettingError('Invalid seam choice.');
      if (choice.seamJoint !== undefined && ![0, 5].includes(choice.seamJoint))
        throw new SettingError('Choose an available seam method.');
      if (choice.seamBolt !== undefined && ![3, 4].includes(choice.seamBolt))
        throw new SettingError('Choose M3 or M4 seam hardware.');
    }
  for (const key of ['roots', 'mounts'])
    for (const [id, value] of Object.entries(config[key] || {}))
      if (!/^\d+$/.test(id) || ![0, 1].includes(value)) throw new SettingError('Choose inserts or through bolts.');
}
export function connectionCatalog(m) {
  const seams = new Map(),
    roots = [];
  for (const ins of m.instances.filter((i) => i.part.kind === 'panel')) {
    for (const f of ins.part.spec.flanges) {
      const id = jointKey(f.frame, f.start, f.end, ins.a);
      if (!seams.has(id))
        seams.set(id, {
          id,
          family: f.family || (f.frame.o.every((x) => x === 0) ? 'radial' : 'ring'),
          row: ins.part.row,
          method: f.joint ?? m.p.seamJoint,
          size: f.bolt ?? m.p.seamBolt,
          parts: [],
          stations: f.stations.length,
        });
      seams.get(id).parts.push({ part: ins.part.id, angle: ins.a });
    }
    if (ins.part.row === 0) {
      const index = Math.round(ins.a / ((2 * Math.PI) / m.layout.n)) % m.layout.n;
      roots.push({
        id: 'root:' + index,
        family: 'root',
        index,
        method: rootChoice(m.p, index),
        size: m.p.rootBolt,
        part: ins.part.id,
        angle: ins.a,
      });
    }
  }
  const joints = [...seams.values()];
  joints.sort((a, b) => a.family.localeCompare(b.family) || a.row - b.row || a.id.localeCompare(b.id));
  const numbering = { radial: 0, ring: 0 };
  joints.forEach(
    (j) =>
      (j.label =
        j.family === 'radial'
          ? `Petal seam ${++numbering.radial}, ring ${j.row + 1}`
          : `Ring ${j.row + 1} to ring ${j.row + 2}, seam ${++numbering.ring}`),
  );
  // a clamped hub holds all petals at once: there is nothing to choose at one of them
  if (m.p.hubClamp) return joints;
  roots.sort((a, b) => a.index - b.index);
  roots.forEach((j) => (j.label = `Petal ${j.index + 1} to hub`));
  return [
    ...joints,
    ...roots,
    ...Array.from({ length: 4 }, (_, index) => ({
      id: 'mount:' + index,
      family: 'mount',
      index,
      method: mountChoice(m.p, index),
      size: m.p.mountBolt,
      label: `Hub to mount ${index + 1}`,
    })),
  ];
}
