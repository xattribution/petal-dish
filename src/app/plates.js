// The plates in the Printing tab: what is on each, and moving one copy by numbers.
import { $, el, facts, fill } from './dom.js';
import { plateRows } from '../core/mesh.js';
import { plateRowsFor, weightText, hoursText } from './design-facts.js';
const FIELDS = [
  ['plate', 'Plate', '1'],
  ['x', 'X', '0.5'],
  ['y', 'Y', '0.5'],
  ['yaw', 'Angle', 'any'],
];
//   apply(rows)  check and show this arrangement; resolves to an error text, or '' when it was applied
//   pack()       go back to the packer's arrangement
//   select(id)   show a part in the model
export function createPlates({ form, apply, pack, select }) {
  let model = null,
    chosen = '',
    open = false,
    sending = false,
    at = '', // where the chosen copy stands
    fields = []; // the inputs shown now
  const list = form.slots['plate-list'],
    editor = form.slots['copy-editor'];
  const status = el('p', { class: 'status', id: 'plate-status', role: 'status' });
  const nameOf = (r) => {
    const part = model.parts.find((q) => q.id === r.part);
    // ledger: how the model's part names are put together; the page shows a comma
    return `${(part?.name ?? r.part).replaceAll(' · ', ', ')}${part?.qty > 1 ? `, copy ${r.copy.split(':')[1]}` : ''}`;
  };
  function drawList() {
    const rows = plateRowsFor(model);
    if (!rows.length) {
      fill(
        list,
        facts([
          ['Prints', `${model.parts.reduce((s, q) => s + (q.printIncluded === false ? 0 : q.qty), 0)}, one part each`],
        ]),
      );
      return;
    }
    const heaviest = Math.max(...rows.map((r) => r.hours || 0));
    fill(
      list,
      el(
        'table',
        { class: 'plates' },
        el(
          'thead',
          {},
          el(
            'tr',
            {},
            ['Plate', 'Weight', 'Time', 'Height'].map((t) => el('th', { scope: 'col' }, t)),
          ),
        ),
        el(
          'tbody',
          {},
          rows.map((r, i) => {
            const bar = el('i', { class: 'bar', 'aria-hidden': 'true' });
            bar.style.width = `${(100 * (r.hours || 0)) / (heaviest || 1)}%`;
            return el(
              'tr',
              {},
              el(
                'th',
                { scope: 'row' },
                String(i + 1),
                el('small', {}, r.parts + (r.filament ? ', ' + r.filament : '')),
              ),
              el('td', {}, r.grams ? weightText(r.grams) : ''),
              el('td', {}, r.hours ? hoursText(r.hours) : '', bar),
              el('td', {}, r.height ? `${Math.round(r.height)}\u00a0mm` : ''),
            );
          }),
        ),
      ),
    );
  }
  function drawEditor() {
    // numbers typed for this copy and not sent yet stay when the plates are drawn again
    const was = chosen,
      typed = sending ? [] : fields.filter(([, , input, shown]) => input.value !== shown);
    if (!model.p.packPlates) {
      fill(editor);
      return;
    }
    const rows = plateRows(model.plates).sort((a, b) => a.plate - b.plate),
      row = rows.find((r) => r.copy === chosen) ?? rows[0];
    chosen = row.copy;
    const pick = el(
      'select',
      {
        id: 'plate-copy',
        onchange: () => {
          chosen = pick.value;
          fields = [];
          select(rows.find((r) => r.copy === chosen).part);
          drawEditor();
        },
      },
      [...new Set(rows.map((r) => r.plate))].map((n) =>
        el(
          'optgroup',
          { label: 'Plate ' + n },
          rows.filter((r) => r.plate === n).map((r) => el('option', { value: r.copy }, nameOf(r))),
        ),
      ),
    );
    pick.value = chosen;
    const inputs = FIELDS.map(([key, name, step]) => {
      const shown = key === 'x' || key === 'y' ? Number(row[key].toFixed(1)) : row[key],
        input = el('input', {
          type: 'number',
          step,
          id: 'place-' + key,
          'data-place': key,
          value: String(shown),
          min: key === 'plate' ? 1 : null,
        });
      return [key, name, input, String(shown)];
    });
    const place = JSON.stringify([row.plate, row.x, row.y, row.yaw]);
    if (was === chosen && place === at)
      for (const [key, , input] of typed) inputs.find((x) => x[0] === key)[2].value = input.value;
    at = place;
    fields = inputs;
    // Two decimals of a position are not worth showing, but an untouched one keeps its exact value.
    const send = async () => {
      const next = rows.map((r) =>
        r.copy === chosen
          ? {
              ...r,
              ...Object.fromEntries(
                inputs.map(([key, , input, shown]) => [
                  key,
                  input.value.trim() === '' ? NaN : input.value === shown ? r[key] : Number(input.value),
                ]),
              ),
            }
          : r,
      );
      status.textContent = 'Checking.';
      sending = true;
      const problem = await apply(next.map(({ copy, plate, x, y, yaw }) => ({ copy, plate, x, y, yaw })));
      sending = false;
      status.textContent = problem || `${nameOf(row)} moved.`;
    };
    // it is off once the plates are packed, and a button that is off gives up the focus
    const again = async () => {
      await pack();
      if ($('auto-plates').disabled) $('apply-plates').focus();
    };
    const box = el(
      'details',
      { class: 'inner', open: open, ontoggle: () => (open = box.open) },
      el('summary', {}, 'Move one part by numbers'),
      el('label', { class: 'field row' }, el('span', { class: 'name' }, 'Part'), pick),
      el(
        'div',
        { class: 'field place' },
        inputs.map(([, name, input]) => el('label', {}, el('span', { class: 'name' }, name), input)),
      ),
      el(
        'div',
        { class: 'buttons' },
        el('button', { type: 'button', id: 'apply-plates', onclick: send }, 'Move'),
        el(
          'button',
          { type: 'button', id: 'auto-plates', disabled: !model.manualPacking, onclick: again },
          'Pack again',
        ),
      ),
      status,
    );
    fill(editor, box);
  }
  return {
    update(m) {
      model = m;
      status.textContent = '';
      drawList();
      drawEditor();
    },
    say: (text) => (status.textContent = text),
    choose(part) {
      if (!model?.p.packPlates || !part || chosen.startsWith(part + ':')) return;
      const row = plateRows(model.plates).find((r) => r.part === part);
      if (!row) return;
      chosen = row.copy;
      fields = [];
      drawEditor();
    },
  };
}
