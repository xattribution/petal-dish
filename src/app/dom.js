// Small helpers for building the page.
export const $ = (id) => document.getElementById(id);
// el('p', {class: 'x', onclick: fn, 'aria-label': 'y'}, ...children): attributes, except on… (handlers) and the listed
// properties. Children: elements or text; empty ones and false are left out, so `when && el(…)` works.
const PROPERTIES = new Set(['textContent', 'innerHTML', 'value', 'checked', 'disabled', 'hidden', 'tabIndex', 'open']);
const present = (children) => children.flat(2).filter((c) => c !== undefined && c !== null && c !== '' && c !== false);
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') || PROPERTIES.has(k)) node[k] = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...present(children));
  return node;
}
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
// Facts as a list of names and values. rows: [name, value, {tone: 'warn' | 'good', note}]; rows without a value are left out.
export function facts(rows) {
  const shown = rows.filter((r) => r && r[1] !== undefined && r[1] !== null && r[1] !== '');
  if (!shown.length) return null;
  return el(
    'dl',
    { class: 'facts' },
    shown.map(([name, value, { tone, note } = {}]) =>
      el(
        'div',
        { class: tone && `is-${tone}` },
        el('dt', {}, name),
        el('dd', {}, value, note && el('small', {}, note)),
      ),
    ),
  );
}
// What needs care: an icon and a sentence each.
export const cautions = (texts) =>
  texts.length
    ? el(
        'ul',
        { class: 'cautions' },
        texts.map((t) => el('li', {}, t)),
      )
    : null;
// Replaces what is in a node. Focus stays with the control it was on when the new content has one with the same ID.
export function fill(node, ...children) {
  if (!node) return;
  const id = node.contains(document.activeElement) && document.activeElement.id;
  node.replaceChildren(...present(children));
  if (id) $(id)?.focus({ preventScroll: true });
}
// Whether a note in the form can be read now: its tab and its section are open, and it is not scrolled away.
export function inSight(node) {
  if (node.closest('[hidden], details:not([open])') || !(node.checkVisibility?.() ?? true)) return false;
  const at = node.getBoundingClientRect(),
    room = (node.closest('.scroller') ?? document.documentElement).getBoundingClientRect(),
    line = Math.min(at.height, 20);
  return at.top + line <= room.bottom && at.bottom - line >= room.top;
}
// Roving focus for tab lists and radio groups: the chosen item is the group's one stop in the tab order. Arrow keys, Home
// and End move to another item and choose it.
const items = (group) => [...group.querySelectorAll('[role=tab],[role=radio]')].filter((b) => !b.hidden && !b.disabled);
const chosen = (b) => b.getAttribute('aria-checked') === 'true' || b.getAttribute('aria-selected') === 'true';
export function rove(group) {
  const list = items(group),
    on = list.find(chosen) || list[0];
  for (const b of list) b.tabIndex = b === on ? 0 : -1;
}
export function arrowKeys(group) {
  group.addEventListener('keydown', (e) => {
    const list = items(group),
      i = list.indexOf(document.activeElement);
    if (i < 0) return;
    const next = {
      ArrowRight: i + 1,
      ArrowDown: i + 1,
      ArrowLeft: i - 1,
      ArrowUp: i - 1,
      Home: 0,
      End: list.length - 1,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const b = list[(next + list.length) % list.length];
    b.focus();
    if (!chosen(b)) b.click();
  });
}
export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
