// Joints set one at a time: the choices that differ from the form's defaults, and the dialog that edits them.
import { connectionCatalog, ownChoices, sameSeam } from '../core/connections.js';
import { SEAM_JOINTS } from './form-layout.js';
import { seamIcon, hubIcon } from './icons.js';
import { $, el, plural, rove, arrowKeys, fill } from './dom.js';
const hubFamily = (f) => f === 'root' || f === 'mount';
const NAMES = { radial: 'every petal seam', ring: 'every seam between rings' };
export function createJoints({ form, changed, getModel, showJoint }) {
  let opener = null; // the button that opened the dialog
  let set = {}; // {families, joints, roots, mounts}, as the model takes it (core/connections.js)
  const dialog = $('joints-dialog'),
    cards = $('connection-cards'),
    summary = $('connection-summary');
  const catalogOf = () => (getModel() ? connectionCatalog(getModel()) : []);
  const tidy = () => {
    for (const k of Object.keys(set)) if (!Object.keys(set[k]).length) delete set[k];
  };
  const GENERAL = ['seamJoint', 'seamBolt', 'rootThrough', 'mountThrough'],
    general = () => Object.fromEntries(GENERAL.map((k) => [k, form.value(k)]));
  // Whether a joint of the catalog is fastened another way than the form says for all of its kind. Choosing the same by
  // hand is no difference.
  const differs = (j, all = general()) =>
    j.family === 'root'
      ? (set.roots?.[j.index] ?? all.rootThrough) !== all.rootThrough
      : j.family === 'mount'
        ? (set.mounts?.[j.index] ?? all.mountThrough) !== all.mountThrough
        : !sameSeam({ ...all, ...set.families?.[j.family], ...set.joints?.[j.id] }, all);
  const differingFamilies = (all = general()) =>
    Object.keys(set.families ?? {}).filter((f) => !sameSeam({ ...all, ...set.families[f] }, all));

  function current() {
    const scope = $('connection-scope').value,
      catalog = catalogOf(),
      j = catalog.find((x) => x.id === $('connection-joint').value);
    return { scope, j, family: scope === 'specific' ? j?.family : scope, catalog };
  }
  function method({ scope, j, family }) {
    const own = scope === 'specific' ? j : null;
    if (hubFamily(family))
      return (
        set[family === 'root' ? 'roots' : 'mounts']?.[own?.index] ??
        form.value(family === 'root' ? 'rootThrough' : 'mountThrough')
      );
    return set.joints?.[own?.id]?.seamJoint ?? set.families?.[family]?.seamJoint ?? form.value('seamJoint');
  }
  // A choice for a whole family that is the default, or the petal seams of a one-ring dish (which are every seam), sets
  // the default itself instead of an exception that would hide the default.
  function commit(value, size) {
    const { scope, j, family } = current(),
      m = getModel(),
      group = family === 'root' ? 'roots' : 'mounts';
    let key = null;
    if (hubFamily(family)) {
      if (scope === 'specific') (set[group] ??= {})[j.index] = value;
      else {
        key = family === 'root' ? 'rootThrough' : 'mountThrough';
        form.put(key, value);
        delete set[group];
      }
    } else if (scope === 'specific') (set.joints ??= {})[j.id] = { seamJoint: value, seamBolt: size };
    else if (family === 'radial' && m && m.layout.rows < 2) {
      key = 'seamJoint';
      form.put('seamJoint', value);
      form.put('seamBolt', size);
      delete set.families?.radial;
    } else if (value === form.value('seamJoint') && size === form.value('seamBolt')) delete set.families?.[family];
    else (set.families ??= {})[family] = { seamJoint: value, seamBolt: size };
    tidy();
    form.refresh();
    changed(key);
    draw();
  }
  // Whether "Same as the others" would change something.
  function isOwn({ scope, j, family }) {
    const all = general();
    if (scope !== 'specific') return differingFamilies(all).includes(family);
    if (!j || hubFamily(family)) return Boolean(j) && differs(j, all);
    const others = { ...all, ...set.families?.[family] };
    return !sameSeam({ ...others, ...set.joints?.[j.id] }, others);
  }

  let drawn = '';
  function draw() {
    const now = current(),
      { scope, j, family, catalog } = now,
      hub = hubFamily(family),
      screw = hub && 'M' + form.value(family === 'root' ? 'rootBolt' : 'mountBolt'),
      which = hub ? family + screw : 'seam';
    $('specific-choice').hidden = scope !== 'specific';
    $('connection-preview').hidden = scope !== 'specific';
    // a whole hub family has no default above it: its choice is the default
    $('connection-inherit').hidden = hub && scope !== 'specific';
    $('connection-inherit').disabled = !isOwn(now);
    if (which !== drawn) {
      drawn = which;
      fill(
        cards,
        (hub
          ? [`${screw} insert`, `${screw} through bolt`].map((name, value) => ({ name, value, icon: hubIcon(value) }))
          : SEAM_JOINTS.map((way) => ({ ...way, icon: seamIcon(way.value) }))
        ).map(({ name, value, icon }) => {
          const b = el('button', { type: 'button', role: 'radio', 'data-value': value, innerHTML: icon });
          b.append(el('span', {}, name));
          // a printed screw keeps the general bolt size, so that it is the same joint as every other one
          b.onclick = () => commit(value, value === 5 ? form.value('seamBolt') : Number($('connection-size').value));
          return b;
        }),
      );
    }
    const on = method(now);
    // a printed screw has one size
    $('connection-size-label').hidden = hub || on === 5;
    [...cards.children].forEach((b) => b.setAttribute('aria-checked', String(Number(b.dataset.value) === on)));
    rove(cards);
    if (!hub)
      $('connection-size').value = String(
        (scope === 'specific' && set.joints?.[j?.id]?.seamBolt) ||
          (set.families?.[family]?.seamBolt ?? form.value('seamBolt')),
      );
    summary.classList.remove('is-error');
    summary.textContent =
      !hub && family === 'radial' && scope !== 'specific' && getModel()?.layout.rows < 2
        ? 'This dish has one ring, so this is every seam.'
        : '';
    overview(catalog);
  }
  // Under the seam cards: how many seams do not follow them. In the last section: all joints.
  function overview(catalog = catalogOf()) {
    const all = general(),
      other = catalog.filter((j) => differs(j, all)),
      own = other.filter((j) => !hubFamily(j.family)).length,
      families = differingFamilies(all).map((f) => NAMES[f]);
    const place = form.slots['seam-overrides'];
    fill(
      place,
      own > 0 &&
        el(
          'div',
          { class: 'notice' },
          el(
            'p',
            {},
            `${plural(own, 'seam')} ${own === 1 ? 'is' : 'are'} set differently${families.length ? ` (${families.join(', ')})` : ''}.`,
          ),
          el('button', { type: 'button', id: 'seam-overrides-edit', onclick: () => open(seamScope()) }, 'Show'),
          el('button', { type: 'button', id: 'seam-overrides-clear', onclick: clearSeams }, 'Clear'),
        ),
    );
    const n = other.length;
    fill(
      form.slots['joint-overview'],
      el(
        'div',
        { class: 'field row' },
        el(
          'span',
          { class: 'name', id: 'joint-count' },
          n
            ? `${n} of ${plural(catalog.length, 'joint')} set by hand`
            : `${plural(catalog.length, 'joint')}, all as above`,
        ),
        el('button', { type: 'button', id: 'open-overrides', onclick: () => open() }, 'Change one'),
      ),
    );
  }
  const seamScope = () => {
    const f = differingFamilies();
    return f.includes('radial') ? 'radial' : f.includes('ring') ? 'ring' : 'specific';
  };
  function clearSeams() {
    delete set.families;
    delete set.joints;
    changed(null);
    draw();
    $('open-overrides').focus();
  }
  function open(scope = $('connection-scope').value) {
    opener = document.activeElement?.id;
    $('connection-scope').value = scope;
    draw();
    dialog.showModal();
  }
  arrowKeys(cards);
  $('joints-close').onclick = () => dialog.close();
  // the button that opened it may have been drawn again since
  dialog.addEventListener('close', () => {
    const at = document.activeElement;
    if (at === document.body || dialog.contains(at)) ($(opener) ?? $('open-overrides')).focus({ preventScroll: true });
  });
  $('connection-scope').onchange = $('connection-joint').onchange = () => draw();
  $('connection-size').onchange = () => commit(method(current()), Number($('connection-size').value));
  $('connection-preview').onclick = () => {
    const { j } = current();
    if (!j) return;
    showJoint(j);
    dialog.close();
  };
  $('connection-inherit').onclick = () => {
    const { scope, j, family } = current(),
      group = family === 'root' ? 'roots' : family === 'mount' ? 'mounts' : 'joints';
    if (scope === 'specific') delete set[group]?.[hubFamily(family) ? j.index : j.id];
    else delete set.families?.[family];
    tidy();
    changed(null);
    draw();
    cards.querySelector('[tabindex="0"]')?.focus();
  };
  $('connection-clear').onclick = () => {
    if (!Object.keys(set).length) return;
    set = {};
    changed(null);
    draw();
  };
  return {
    settings() {
      const connections = ownChoices(set, general(), sameSeam);
      return connections ? { connections: structuredClone(connections) } : {};
    },
    restore(connections) {
      set = structuredClone(connections || {});
      tidy();
    },
    draw,
    // After each build: list its joints, drop the choices whose joint it does not have (another petal or ring count moves
    // the joints, a clamped hub has none), and return how many went. Not while the form is already ahead of this build (settled is false).
    prune(settled) {
      const m = getModel(),
        select = $('connection-joint'),
        old = select.value,
        catalog = connectionCatalog(m),
        ids = new Set(catalog.map((j) => j.id));
      // a choice that has become the general one is none, and does not come back with the next change
      if (settled) set = ownChoices(set, general(), sameSeam) ?? {};
      let dropped = 0;
      for (const [group, id] of [
        ['joints', (x) => x],
        ['roots', (i) => 'root:' + i],
        ['mounts', (i) => 'mount:' + i],
      ])
        for (const x of Object.keys(set[group] || {}))
          if (settled && !ids.has(id(x))) {
            delete set[group][x];
            dropped++;
          }
      // and a dish with one ring no seams between rings
      if (settled && m.layout.rows < 2 && set.families?.ring) {
        delete set.families.ring;
        dropped++;
      }
      tidy();
      fill(
        select,
        catalog.map((j) => el('option', { value: j.id }, j.label)),
      );
      if (ids.has(old)) select.value = old;
      // a dish with one ring has no seams between rings, and a clamped hub nothing to choose
      const scope = $('connection-scope');
      for (const [family, there] of [
        ['ring', m.layout.rows > 1],
        ['root', !m.p.hubClamp],
        ['mount', !m.p.hubClamp],
      ]) {
        const option = scope.querySelector(`[value=${family}]`);
        option.hidden = option.disabled = !there;
        if (!there && scope.value === family) scope.value = 'radial';
      }
      draw();
      return dropped;
    },
    // A build that failed after a change made in the dialog says why there, not only behind it.
    failed(text) {
      if (!dialog.open) return;
      summary.textContent = text;
      summary.classList.add('is-error');
    },
  };
}
