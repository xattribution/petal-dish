// Designs saved on this device, newest first: [{name, id, code, app, at}] in localStorage.
import { configId, encodeConfig, readConfig } from '../core/config.js';
const KEY = 'petal.configurations';
export function savedDesigns() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list)
      ? list
          .filter((x) => x && typeof x.name === 'string' && typeof x.code === 'string' && typeof x.id === 'string')
          .sort((a, b) => String(b.at).localeCompare(String(a.at)))
      : [];
  } catch {
    return [];
  }
}
// The ID and the code this version gives an entry. The stored ones may be from a version that made them differently.
export function identity(entry) {
  try {
    const cfg = readConfig(entry.code);
    return { id: configId(cfg), code: encodeConfig(cfg) };
  } catch {
    return { id: entry.id, code: entry.code };
  }
}
// The entries of a list that are the design on screen, {id, code}: those that also point the same way, or else those
// that print the same parts.
export function sameAs(shown, list) {
  const known = list.map(identity),
    by = (key) => list.filter((_, i) => known[i][key] === shown[key]),
    exact = by('code');
  return exact.length ? exact : by('id');
}
// false when this browser keeps nothing
export function storeDesigns(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 100)));
    return true;
  } catch {
    return false;
  }
}
