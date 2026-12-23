// The printer of the person at this device: the print volume they chose in the form, never one that came with a loaded
// design. Kept in localStorage where that works, and for the life of the page where it does not.
import { isAllowed } from '../core/params.js';
const KEY = 'petal.printer',
  FIELDS = ['bedX', 'bedY', 'bedZ'];
const checked = (v) =>
  Array.isArray(v) && v.length === 3 && v.every((x, i) => isAllowed(FIELDS[i], x))
    ? Object.fromEntries(FIELDS.map((k, i) => [k, v[i]]))
    : null;
export function printerMemory(storage = () => globalThis.localStorage) {
  let own = null;
  try {
    own = checked(JSON.parse(storage().getItem(KEY) || 'null'));
  } catch {}
  return {
    // {bedX, bedY, bedZ}, or null when none was chosen yet
    get: () => own && { ...own },
    // Called when the person changes the print volume; an incomplete or impossible one is not remembered.
    set(p) {
      const v = checked(FIELDS.map((k) => p[k]));
      if (!v && Object.keys(p).length) return;
      own = v;
      try {
        storage().setItem(KEY, JSON.stringify(v && Object.values(v)));
      } catch {}
    },
    // A sentence for a loaded design made for another printer; empty when it is the same or none is remembered.
    difference(p) {
      if (!own || FIELDS.every((k) => own[k] === p[k])) return '';
      const size = (q) => FIELDS.map((k) => q[k]).join(' × ');
      return `This design is set for a ${size(p)} mm printer; yours is ${size(own)} mm.`;
    },
  };
}
