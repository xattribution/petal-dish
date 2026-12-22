// Designs saved on this device, newest first: [{name, id, code, app, at}] in localStorage.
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
// false when this browser keeps nothing
export function storeDesigns(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 100)));
    return true;
  } catch {
    return false;
  }
}
