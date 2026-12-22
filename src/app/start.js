// Where a design starts: a preset or a saved one, and the person's printer.
import { $, el, fill } from './dom.js';
import { PRESETS, PRINTERS, VOLUMES, presetSettings, presetOf } from './presets.js';
import { savedDesigns, sameAs } from './saved.js';
import { printerMemory } from './printer.js';
const BED = ['bedX', 'bedY', 'bedZ'];
//   load(p)          show these settings, with no joint set by hand
//   loadCode(code)   show a saved design
//   rebuild()        the print volume changed
export function createStart({ form, load, loadCode, rebuild }) {
  const memory = printerMemory();
  const from = el('select', { id: 'start', 'aria-label': 'Start from' }),
    bed = el(
      'select',
      { id: 'bedPreset', 'aria-label': 'Your printer' },
      el(
        'optgroup',
        { label: 'Printers' },
        PRINTERS.map(([name, v]) => el('option', { value: v.join() }, name)),
      ),
      el(
        'optgroup',
        { label: 'Print volume' },
        VOLUMES.map((v) => el('option', { value: v.join() }, v.join(' × ') + ' mm')),
      ),
      el('option', { value: 'custom' }, 'Another size'),
    );
  fill(form.slots['start-from'], from);
  fill(form.slots.printer, bed);
  const settings = () => Object.fromEntries(BED.map((k) => [k, form.value(k)]));
  const showBed = () => {
    const now = BED.map((k) => form.value(k)).join();
    bed.value = [...bed.options].some((o) => o.value === now) ? now : 'custom';
    $('bedX').closest('.triple').hidden = bed.value !== 'custom' && !typed;
  };
  let typed = false;
  bed.onchange = () => {
    typed = bed.value === 'custom';
    if (typed) {
      showBed();
      bed.value = 'custom';
      $('bedX').focus();
      return;
    }
    bed.value.split(',').forEach((v, i) => form.put(BED[i], Number(v)));
    memory.set(settings());
    showBed();
    rebuild();
  };
  from.onchange = () => {
    const [kind, id] = from.value.split('/');
    if (kind === 'preset')
      load(
        presetSettings(
          PRESETS.find((x) => x.id === id),
          memory.get() ?? settings(),
        ),
      );
    else if (kind === 'saved') loadCode(savedDesigns()[Number(id)].code);
  };
  return {
    showBed,
    printer: () => memory.get() ?? {},
    printerDifference: (p) => memory.difference(p),
    // An undo or redo: the size boxes close, and the printer is the one that was remembered then.
    undone(printer) {
      const boxes = $('bedX').closest('.triple'),
        inside = boxes.contains(document.activeElement);
      typed = false;
      memory.set(printer);
      showBed();
      if (inside && boxes.hidden) bed.focus();
    },
    printerChosen() {
      memory.set(settings());
      typed = true;
      showBed();
    },
    // Which start the design on screen still is; 'Your design' once it is none of them.
    //   shown  its {id, code};   p  its settings
    draw(shown, p) {
      const preset = presetOf(p),
        saved = savedDesigns(),
        mine = saved.indexOf(sameAs(shown, saved)[0]);
      fill(
        from,
        el('option', { value: 'own', hidden: true }, 'Your own settings'),
        el(
          'optgroup',
          { label: 'Presets' },
          PRESETS.map((x) => el('option', { value: 'preset/' + x.id }, x.name)),
        ),
        saved.length &&
          el(
            'optgroup',
            { label: 'Saved on this device' },
            saved.map((x, i) => el('option', { value: 'saved/' + i }, x.name)),
          ),
      );
      from.value = mine >= 0 ? 'saved/' + mine : preset ? 'preset/' + preset : 'own';
      showBed();
    },
  };
}
