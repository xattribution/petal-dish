// The parts to print, what to buy, and which part is chosen.
import { $, el, fill, facts, plural } from './dom.js';
import { weightText } from './design-facts.js';
import { colorName } from './part-colors.js';
import { filamentOf } from '../export/filament.js';
const GROUPS = [
  ['Dish', (p) => p.kind !== 'mount' && p.kind !== 'feed'],
  ['Feed', (p) => p.kind === 'feed'],
  ['Mount', (p) => p.kind === 'mount'],
];
// Within its group a part needs no "Mount" or "Feed" in front.
const nameIn = (group, name) => {
  const rest = name.split(' · '); // ledger: how the model's part names are put together; the page shows a comma
  if (rest.length > 1 && rest[0] === group) rest.shift();
  return rest.join(', ').replace(/^./, (c) => c.toUpperCase());
};
const size = (p) => p.dim.map((x) => Math.round(x)).join(' × ') + ' mm';
export function createPartsPanel({ drawer, chosen, stl }) {
  let model = null,
    selected = '',
    enabled = false;
  const list = $('parts');
  const open = (on = true) => {
    document.body.toggleAttribute('data-parts', on);
    const covers = on && drawer.matches;
    $('shade').hidden = !covers;
    $('parts-open').setAttribute('aria-expanded', String(on));
    for (const area of ['.stage', '.design', '.rail']) document.querySelector(area).inert = covers;
    const panel = $('parts-panel');
    panel.inert = drawer.matches && !on;
    if (covers) {
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
      $('parts-close').focus();
    } else {
      panel.removeAttribute('role');
      panel.removeAttribute('aria-modal');
    }
  };
  const close = () => {
    open(false);
    $('parts-open').focus();
  };
  $('parts-open').onclick = () => open();
  $('parts-close').onclick = $('shade').onclick = close;
  drawer.addEventListener('change', () => open(false));
  open(false);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.hasAttribute('data-parts') && !document.querySelector('dialog[open]'))
      close();
  });

  function detail(p) {
    const e = model.estimate?.parts?.find((x) => x.id === p.id);
    const range = (r) => (r ? `${r[0].toFixed(1)} to ${r[1].toFixed(1)} mm` : '');
    return el(
      'div',
      { class: 'part-detail' },
      facts([
        ['Size', p.dim.map((x) => x.toFixed(1)).join(' × ') + ' mm'],
        ['Weight', e ? weightText(e.grams) : '', { note: p.qty > 1 ? 'each' : '' }],
        ['Wall', range(p.wallRange)],
        ['Grip', range(p.gripRange)],
        ['Filament', filamentOf(p, model.p).name],
        ['Left out', p.printIncluded === false ? 'not on the plates' : ''],
      ]),
      el('button', { type: 'button', id: 'export-part', disabled: !enabled, onclick: () => stl(p) }, 'Download STL'),
    );
  }
  function draw() {
    const focused = document.activeElement?.closest?.('.part-row')?.dataset.id,
      rows = [];
    const groups = GROUPS.map(([name, inGroup]) => [name, model.parts.filter(inGroup)]).filter(([, of]) => of.length);
    for (const [group, members] of groups) {
      if (groups.length > 1) rows.push(el('h3', {}, group));
      for (const p of members) {
        const on = p.id === selected,
          swatch = el('span', { class: 'swatch', 'aria-hidden': 'true' });
        swatch.style.setProperty('--part', `var(${colorName(p)})`);
        rows.push(
          el(
            'button',
            {
              type: 'button',
              class: 'part-row',
              'data-id': p.id,
              'data-excluded': p.printIncluded === false,
              'aria-pressed': String(on),
              onclick: () => select(p.id === selected ? '' : p.id),
            },
            swatch,
            el('span', {}, el('b', {}, nameIn(group, p.name)), el('small', {}, size(p))),
            el('span', { class: 'qty' }, '×' + p.qty),
          ),
          on && detail(p),
        );
      }
    }
    fill(list, rows);
    if (focused) list.querySelector(`[data-id="${CSS.escape(focused)}"]`)?.focus();
  }
  function buy() {
    const groups = ['Dish', 'Feed', 'Mount']
      .map((name) => [name, (model.hardware || []).filter((r) => r.group === name)])
      .filter(([, rows]) => rows.length);
    const was = new Set([...$('hardware').querySelectorAll('details[open]')].map((d) => d.dataset.group));
    fill(
      $('hardware'),
      groups.map(([name, rows]) => {
        const count = rows.reduce((s, r) => s + (typeof r.quantity === 'number' && !r.optional ? r.quantity : 0), 0);
        return el(
          'details',
          { 'data-group': name, open: was.has(name) },
          el('summary', {}, name, el('small', {}, plural(count, 'piece'))),
          el(
            'table',
            { class: 'buy' },
            el(
              'tbody',
              {},
              rows.map((r) =>
                el(
                  'tr',
                  {},
                  el('td', {}, typeof r.quantity === 'number' ? '×' + r.quantity : r.quantity),
                  el(
                    'td',
                    {},
                    r.item.replace(/^./, (c) => c.toUpperCase()),
                    el('small', {}, r.spec),
                  ),
                ),
              ),
            ),
          ),
        );
      }),
    );
  }
  // byModule: another part of the page chose it, so it is not told again
  function select(id, byModule = false) {
    if (id === selected) return;
    selected = id;
    draw();
    chosen(id, byModule);
    list.querySelector('[aria-pressed=true]')?.scrollIntoView?.({ block: 'nearest' });
  }
  return {
    open,
    select,
    update(m) {
      model = m;
      // the selection survives a rebuild when the part still exists
      if (!m.parts.some((p) => p.id === selected)) {
        selected = '';
        chosen('');
      }
      draw();
      buy();
    },
    enable(on) {
      enabled = on;
      const b = $('export-part');
      if (b) b.disabled = !on;
    },
  };
}
