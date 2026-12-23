// The design form, drawn from form-layout.js. It holds the settings as the controls show them and knows which apply; what
// they mean is up to the model. Every setting's control has the setting's name as its id. A choice drawn as cards or
// segments keeps its value in a hidden select of that id, so anything that sets the select and fires 'input' works too.
import { PARAMS, limits, defaults, isAllowed, applies } from '../core/params.js';
import { TABS } from './form-layout.js';
import { NAV_ICONS } from './icons.js';
import { $, el, rove, arrowKeys } from './dom.js';
import { tip, wireTips } from './tips.js';
const INCH = 25.4;
const same = (a, b) => String(a) === String(b);
const nameOf = (f) => f.name ?? PARAMS[f.key]?.label;

//   root, nav        where the panels and the tab buttons go
//   changed(key)     a setting has a new usable value
//   typing(key)      a number is being typed that is not usable yet
//   settled(key)     the person left such a number: explain it
export function createForm({ root, nav, changed, typing, settled, tabShown }) {
  const slots = {},
    places = {}, // setting -> {field, box, tab, group}
    groups = [],
    panels = {},
    prints = {}; // what is printed, by accessory
  let current = '',
    settings = { ...defaults };
  const scroll = {};

  // ---- one control per kind ----
  const fire = (node) => node.dispatchEvent(new Event('input', { bubbles: true }));
  const holder = (key, options) =>
    el(
      'select',
      { id: key, hidden: true },
      options.map(([v, text]) => el('option', { value: v }, text)),
    );
  // A radio group that shows and sets one hidden select.
  function radios(key, options, { cards, label }) {
    const select = holder(
        key,
        options.map((o) => (cards ? [o.value, o.name] : o)),
      ),
      group = el(
        'div',
        { class: cards ? 'cards' : 'segments', role: 'radiogroup', 'aria-label': label, id: key + '-choices' },
        options.map((o) => {
          const [value, text] = cards ? [o.value, o.name] : o;
          const b = el('button', {
            type: 'button',
            role: 'radio',
            title: o.title,
            'data-value': value,
            onclick: () => {
              if (same(select.value, value)) return;
              select.value = String(value);
              fire(select);
            },
          });
          if (cards) b.innerHTML = o.icon;
          b.append(el('span', {}, text));
          return b;
        }),
      );
    arrowKeys(group);
    return [group, select];
  }
  const check = (group, on) => {
    for (const b of group.children) b.setAttribute('aria-checked', String(on(b)));
    rove(group);
  };
  const number = (key, step, extra = {}) => {
    const [min, max] = limits[key],
      lowest = PARAMS[key].zero ? PARAMS[key].min : min,
      unit = PARAMS[key].unit;
    return el(
      'span',
      { class: 'number' },
      el('input', {
        type: 'number',
        id: key,
        // the arrow keys count their steps from here
        min: lowest > 0 && step > lowest ? step : lowest,
        max,
        step: step ?? 'any',
        inputmode: min < 0 ? null : 'decimal',
        ...extra,
      }),
      unit && unit !== 'M' && !extra.plain ? el('span', { class: 'unit' }, unit) : null,
    );
  };
  function drawField(f, tab, group) {
    if (f.slot) return (slots[f.slot] = el('div', { class: 'slot', id: f.slot }));
    if (f.print) {
      const input = el('input', { type: 'checkbox', role: 'switch', checked: true, 'data-print': f.print });
      input.onchange = () => {
        prints[f.print] = input.checked;
        changed(null);
      };
      return el(
        'label',
        { class: 'field row print-toggle', 'data-for': f.print, hidden: true },
        el('span', { class: 'name' }, f.name),
        input,
      );
    }
    if (f.triple) {
      const box = el(
        'div',
        { class: 'field triple', hidden: true }, // the print volume: start.js shows it when no known printer is chosen
        f.triple.map((key, i) => {
          const one = el('label', { 'data-key': key }, el('span', { class: 'name' }, f.names[i]), number(key, 1));
          places[key] = { field: { key }, box: one, tab, group };
          return one;
        }),
      );
      return box;
    }
    const keys = f.keys ?? [f.key];
    if (f.keys) {
      // one choice that sets several settings
      const cards = el(
        'div',
        { class: 'cards', role: 'radiogroup', 'aria-label': f.name, id: f.id },
        f.options.map((o) => {
          const b = el('button', {
            type: 'button',
            role: 'radio',
            onclick: () => {
              if (matches(o.set)) return;
              for (const [k, v] of Object.entries(o.set)) $(k).value = String(v);
              fire($(Object.keys(o.set).at(-1)));
            },
          });
          b.innerHTML = o.icon;
          b.append(el('span', {}, o.name));
          return b;
        }),
      );
      const matches = (set) => Object.entries(set).every(([k, v]) => same($(k).value, v));
      arrowKeys(cards);
      const holders = f.keys.map((k) =>
        holder(
          k,
          PARAMS[k].values.map((v) => [v, String(v)]),
        ),
      );
      const box = el('div', { class: 'field stack', 'data-key': f.keys[0] }, cards, holders);
      for (const k of f.keys)
        places[k] = {
          field: { key: k, name: f.name },
          box,
          tab,
          group,
          draw: () => check(cards, (b) => matches(f.options[[...cards.children].indexOf(b)].set)),
        };
      return box;
    }
    const key = f.key,
      name = nameOf(f),
      heading = (id) =>
        f.bare ? null : el(id ? 'label' : 'span', { class: 'name', for: id }, el('span', {}, name), tip(f.tip));
    let box,
      draw = () => {};
    if (f.as === 'switch') {
      box = el(
        'label',
        { class: 'field row' },
        el('span', { class: 'name' }, el('span', {}, name), tip(f.tip)),
        el('input', { type: 'checkbox', role: 'switch', id: key }),
      );
    } else if (f.as === 'segments' || f.as === 'cards') {
      const [group, select] = radios(key, f.options, { cards: f.as === 'cards', label: name }),
        short = f.as === 'segments' && f.options.reduce((s, o) => s + o[1].length, 0) + name.length < 24;
      box = el(
        'div',
        { class: 'field ' + (short ? 'row' : 'stack') },
        f.as === 'cards' ? null : heading(),
        group,
        select,
      );
      draw = () => check(group, (b) => same(b.dataset.value, select.value));
    } else if (f.as === 'select') {
      box = el(
        'div',
        { class: 'field row' },
        heading(key),
        el(
          'select',
          { id: key },
          f.options.map(([v, text]) => el('option', { value: v }, text)),
        ),
      );
    } else {
      const input = number(key, f.step ?? f.slider, { placeholder: f.placeholder, plain: f.stock || f.units });
      if (f.stock)
        input.append(
          el(
            'select',
            { id: key + '-units', class: 'unit', 'aria-label': name + ' unit' },
            el('option', { value: 'mm' }, 'mm'),
            el('option', { value: 'in' }, 'in'),
          ),
        );
      if (f.units)
        input.append(
          el(
            'select',
            { id: f.units[0], class: 'unit', 'aria-label': name + ' unit' },
            f.units[1].map(([v, text]) => el('option', { value: v }, text)),
          ),
        );
      const row = el('div', { class: 'row' }, heading(key), input);
      box = el(
        'div',
        { class: 'field' + (f.slider ? ' stack' : '') },
        row,
        f.slider &&
          el('input', {
            type: 'range',
            id: key + '-range',
            min: limits[key][0],
            max: limits[key][1],
            step: f.slider,
            'aria-label': name,
          }),
      );
      if (f.units)
        places[f.units[0]] = { field: { key: f.units[0], name, unitOf: key, size: f.units[2] }, box, tab, group };
    }
    box.dataset.key = key;
    places[key] = { field: f, box, tab, group, draw };
    return box;
  }

  // ---- panels ----
  for (const t of TABS) {
    const panel = el('div', {
      class: 'panel-page',
      id: 'page-' + t.id,
      role: 'tabpanel',
      'aria-labelledby': 'tab-' + t.id,
      hidden: true,
    });
    for (const g of t.groups) {
      const group = { ...g, tab: t.id };
      const heading = [el('h2', {}, g.title), tip(g.tip)];
      const body = el(
        'div',
        { class: 'group-body' },
        g.fields.map((f) => drawField(f, t.id, group)),
      );
      group.box = g.closed
        ? el('details', { class: 'group' }, el('summary', {}, heading), body)
        : el('section', { class: 'group' }, el('div', { class: 'group-head' }, heading), body);
      groups.push(group);
      panel.append(group.box);
    }
    const next = TABS[TABS.indexOf(t) + 1];
    panel.append(
      (slots['next-' + t.id] = el(
        'button',
        { type: 'button', class: 'next', id: 'next-' + t.id, onclick: () => next && show(next.id) },
        next ? 'Continue to ' + next.title : 'Download the print kit',
      )),
    );
    panels[t.id] = panel;
    root.append(panel);
    nav.append(
      el('button', {
        type: 'button',
        role: 'tab',
        id: 'tab-' + t.id,
        'data-tab': t.id,
        'aria-controls': 'page-' + t.id,
        innerHTML: NAV_ICONS[t.id],
        onclick: () => show(t.id, true),
      }),
    );
    nav.lastChild.append(el('span', {}, t.title));
  }
  arrowKeys(nav);
  const scroller = root.closest('.scroller') || root;
  function show(id, byPerson = false) {
    if (current) scroll[current] = scroller.scrollTop;
    const previous = current;
    current = id;
    for (const [k, p] of Object.entries(panels)) p.hidden = k !== id;
    for (const b of nav.children) b.setAttribute('aria-selected', String(b.dataset.tab === id));
    rove(nav);
    if (previous !== id) scroller.scrollTop = scroll[id] ?? 0;
    tabShown?.(id, previous, byPerson);
  }

  // ---- values ----
  const scale = (key) => ($(key + '-units')?.value === 'in' ? INCH : 1);
  const lastScale = {};
  // An inch value is shown with 12 digits; back in mm it is the size it stands for, not a hair below its limit.
  const rounded = (mm) => Math.round(mm * 1e6) / 1e6;
  // A length measured the other way for some designs is typed as a plain length: `reversed` says when.
  const sign = (key, p) => (places[key]?.field.reversed?.(p ?? { feedMode: Number($('feedMode').value) }) ? -1 : 1);
  const value = (key) => {
    const node = $(key);
    if (node.type === 'checkbox') return Number(node.checked);
    if (node.value.trim() === '') return places[key]?.field.placeholder ? 0 : NaN;
    const v = Number(node.value) * scale(key) * sign(key) + 0; // + 0: never -0
    return places[key]?.field.stock ? rounded(v) : v;
  };
  const values = () => Object.fromEntries(Object.keys(defaults).map((k) => [k, value(k)]));
  // The unit of a number changes to `to`: the length stays, so the number changes with it. While the size of the other unit
  // is not known the number says nothing, and the field goes back to its default.
  function convert(key, to) {
    const { unitOf, size } = places[key].field,
      node = $(unitOf);
    if (to === settings[key] || node.value.trim() === '') return;
    const mm = size(values()),
      v = Number(node.value);
    node.value = mm ? Number((to ? v / mm : v * mm).toFixed(to ? 5 : 2)) : defaults[unitOf];
  }
  // Show a value, as it is.
  function put(key, v, p) {
    const node = $(key),
      f = places[key]?.field ?? {};
    if (node.type === 'checkbox') node.checked = Boolean(v);
    else if (v === null)
      node.value = ''; // a step back to a field that was left empty
    else if (f.placeholder) node.value = v || '';
    else if (f.stock) node.value = Number(((v || defaults[key]) / scale(key)).toPrecision(12));
    else node.value = v * sign(key, p) + 0;
    const range = $(key + '-range');
    if (range && v !== null) range.value = v;
  }
  const offered = (key, p = values()) => {
    const at = places[key];
    return !at || ((at.field.show?.(p) ?? true) && (at.group.show?.(p) ?? true));
  };
  // Show what applies to the design in the form. A field that does not apply is hidden and disabled.
  function refresh() {
    const p = values();
    settings = p;
    for (const g of groups) g.box.hidden = g.show ? !g.show(p) : false;
    const visible = new Map();
    for (const [key, at] of Object.entries(places)) {
      const on = applies(key, p) && offered(key, p);
      $(key).disabled = !on;
      const range = $(key + '-range');
      if (range) range.disabled = !on;
      visible.set(at.box, visible.get(at.box) || on);
      if (at.field.unitOf) for (const o of $(key).options) o.disabled = o.value !== '0' && !at.field.size(p);
      at.draw?.();
    }
    for (const [box, on] of visible) box.hidden = !on;
    // a group with nothing left in it goes too
    for (const g of groups)
      if (!g.box.hidden && !g.fields.some((f) => f.slot))
        g.box.hidden = ![...g.box.querySelector('.group-body').children].some((c) => !c.hidden);
  }

  // ---- events ----
  const input = (key) => {
    const v = value(key);
    if (document.activeElement === $(key) && $(key).type === 'number' && !isAllowed(key, v)) {
      typing(key);
      return;
    }
    const range = $(key + '-range');
    if (range) range.value = v;
    refresh();
    changed(key);
  };
  function wire(key) {
    const node = $(key),
      range = $(key + '-range'),
      units = $(key + '-units'),
      auto = $(key + '-auto');
    node.addEventListener('input', () => {
      if (places[key]?.field.unitOf) convert(key, value(key));
      input(key);
    });
    if (node.type === 'number')
      node.addEventListener('change', () => {
        if (!isAllowed(key, value(key))) settled(key);
      });
    range?.addEventListener('input', () => {
      node.value = range.value;
      refresh();
      changed(key);
    });
    lastScale[key] = 1;
    units?.addEventListener('input', () => {
      const s = scale(key);
      if (node.value.trim() !== '')
        node.value = Number((rounded(Number(node.value) * lastScale[key]) / s).toPrecision(12));
      lastScale[key] = s;
      // the arrow keys step by 1/16 in, counted from `min`
      node.step = s === INCH ? 1 / 16 : 'any';
      node.min = s === INCH ? Math.ceil((PARAMS[key].min / s) * 16) / 16 : PARAMS[key].min;
      node.max = Number((PARAMS[key].max / s).toPrecision(12));
      changed(key);
    });
    auto?.addEventListener('input', () => {
      refresh();
      changed(key);
    });
  }
  // The settings with controls outside the form (the aim, on the stage) are wired and read the same way.
  for (const key of Object.keys(defaults)) wire(key);
  root.closest('form')?.addEventListener('submit', (e) => e.preventDefault());
  wireTips(root);

  // ---- messages ----
  const field = (key) => places[key]?.box ?? $(key)?.closest('[data-key]');
  function clearError() {
    for (const e of document.querySelectorAll('.field-error')) e.remove();
    for (const e of document.querySelectorAll('[aria-invalid]')) e.removeAttribute('aria-invalid');
  }
  // Says under the field what is wrong with it, with a button that puts it right when there is a way to. Returns the note.
  function showError(key, text, fix) {
    clearError();
    const box = field(key);
    if (!box) return null;
    $(key).setAttribute('aria-invalid', 'true');
    const note = el(
      'p',
      { class: 'field-error', role: 'alert' },
      el('span', {}, text),
      fix && el('button', { type: 'button', onclick: fix.run }, fix.label),
    );
    (box.closest('.triple') ?? box).after(note);
    return note;
  }
  // The control of a setting: its number, list or switch, or the chosen one of its cards.
  function focus(key) {
    const node = $(key),
      target = node?.hidden ? places[key].box.querySelector('[tabindex="0"]') : node;
    target?.focus({ preventScroll: true });
  }
  return {
    slots,
    show,
    values,
    value,
    put,
    // The page changes a setting for the person, as they would do it by hand.
    change(key, v) {
      if (places[key]?.field.unitOf) convert(key, v);
      put(key, v);
    },
    refresh,
    offered,
    clearError,
    showError,
    focus,
    set(p) {
      for (const k in defaults) if (k in p) put(k, p[k], p);
      refresh();
    },
    nameOf: (key) => (places[key] && nameOf(places[key].field)) || PARAMS[key]?.label || key,
    // The words a setting's value has on the page: 'Flat', '12 mm'.
    describe(key, v) {
      const f = places[key]?.field ?? {},
        option = f.options?.map((o) => (Array.isArray(o) ? o : [o.value, o.name])).find(([x]) => same(x, v));
      if (option) return option[1];
      if (PARAMS[key].zero && v === 0) return PARAMS[key].zero;
      v = v * sign(key) + 0;
      const unit = PARAMS[key].unit;
      return unit === 'M' ? 'M' + v : unit === '°' ? v + '°' : unit ? `${v} ${unit}` : String(v);
    },
    // Bring a setting into view: its tab, the closed section around it, then focus.
    reveal(key) {
      const at = places[key];
      if (at) {
        show(at.tab);
        for (let d = at.box.closest('details'); d; d = d.parentElement?.closest('details')) d.open = true;
        at.box.scrollIntoView?.({ block: 'center' });
      }
      focus(key);
    },
    prints: () => ({ ...prints }),
    setPrints(next) {
      for (const node of root.querySelectorAll('[data-print]')) {
        const on = next?.[node.dataset.print] !== false;
        node.checked = on;
        prints[node.dataset.print] = on;
      }
    },
    // A print switch is shown only for parts this design has.
    showPrints(kinds) {
      for (const node of root.querySelectorAll('.print-toggle')) node.hidden = !kinds.has(node.dataset.for);
    },
  };
}
