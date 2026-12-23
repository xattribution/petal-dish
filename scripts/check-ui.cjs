// Drives the built offline page in jsdom, with the real geometry kernel and WebGL mocked: node scripts/check-ui.cjs
// Each section opens a page of its own, so they are independent; they run in a few processes side by side.
//   node scripts/check-ui.cjs joints share   only these sections, in this process
const fs = require('fs'),
  path = require('path'),
  assert = require('assert/strict'),
  { fork } = require('child_process'),
  { JSDOM, VirtualConsole } = require('jsdom');
const { offline_file: FILE, version: VERSION } = JSON.parse(fs.readFileSync('dist/BUILD.json', 'utf8'));
const html = fs.readFileSync(path.join('dist', FILE), 'utf8');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// One open page and the ways a person works it.
function open(hash = '', { modelContext } = {}) {
  const errors = [],
    downloads = [],
    vc = new VirtualConsole();
  vc.on('jsdomError', (e) => errors.push(e.message));
  vc.on('error', (e) => errors.push(String(e)));
  const dom = new JSDOM(html, {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    url: `file:///${FILE}${hash}`,
    virtualConsole: vc,
    beforeParse(w) {
      let last = null;
      w.URL.createObjectURL = (blob) => {
        last = blob;
        return 'blob:test';
      };
      w.URL.revokeObjectURL = () => {};
      w.HTMLAnchorElement.prototype.click = function () {
        downloads.push({ name: this.download, blob: last });
      };
      w.structuredClone = structuredClone;
      const store = new Map();
      Object.defineProperty(w, 'localStorage', {
        configurable: true,
        value: {
          getItem: (k) => (store.has(k) ? store.get(k) : null),
          setItem: (k, v) => store.set(k, String(v)),
          removeItem: (k) => store.delete(k),
        },
      });
      Object.defineProperty(w.navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async (t) => (w.clip = t) },
      });
      if (modelContext) Object.defineProperty(w.document, 'modelContext', { value: modelContext });
      Object.assign(w, { TextEncoder, TextDecoder, WebAssembly, CSS: { escape: (x) => x } });
      w.matchMedia = () => ({ matches: false, addEventListener() {} });
      const known = {
        getShaderParameter: () => true,
        getProgramParameter: () => true,
        getUniformLocation: (_, name) => name,
        getAttribLocation: () => 0,
      };
      const gl = new Proxy(known, { get: (o, k) => o[k] ?? (() => ({})) });
      const canvas = w.HTMLCanvasElement.prototype;
      canvas.getContext = () => gl;
      canvas.setPointerCapture = () => {};
      canvas.getBoundingClientRect = () => ({
        left: 0,
        top: 0,
        right: 800,
        bottom: 600,
        width: 800,
        height: 600,
        x: 0,
        y: 0,
      });
      w.ResizeObserver = class {
        observe() {}
      };
      const dialog = w.HTMLDialogElement.prototype;
      dialog.showModal = function () {
        this.open = true;
      };
      dialog.close = function () {
        this.open = false;
        this.dispatchEvent(new w.Event('close'));
      };
    },
  });
  const w = dom.window,
    d = w.document,
    $ = (id) => {
      const node = d.getElementById(id);
      assert(node, 'no #' + id);
      return node;
    },
    all = (q) => [...d.querySelectorAll(q)],
    busy = () => d.querySelector('.stage').hasAttribute('aria-busy');
  // The page takes its messages away after a few seconds, which a busy machine can take to get here.
  let message = $('view-flash').textContent;
  new w.MutationObserver(() => {
    if ($('view-flash').textContent) message = $('view-flash').textContent;
  }).observe($('view-flash'), { childList: true, characterData: true, subtree: true });
  const page = {
    w,
    d,
    $,
    all,
    errors,
    downloads,
    text: (id) => $(id).textContent.replaceAll('\u00a0', ' '),
    message: () => message.replaceAll('\u00a0', ' '), // the last one shown
    click: (id) => $(id).click(),
    fire: (node, type) => node.dispatchEvent(new w.Event(type, { bubbles: true })),
    async ready() {
      for (let i = 0; i < 300 && !d.body.dataset.ready && !errors.length; i++) await wait(50);
      assert.deepEqual(errors, []);
      assert(d.body.dataset.ready, 'the page starts');
    },
    // the build after a change is over
    async settle() {
      await wait(60);
      for (let i = 0; i < 600 && busy(); i++) await wait(50);
      assert(!busy(), 'the page settles');
      await wait(20);
    },
    async set(id, value) {
      const node = $(id);
      if (node.type === 'checkbox') node.checked = Boolean(value);
      else node.value = String(value);
      page.fire(node, 'input');
      await page.settle();
    },
    // the same without waiting for the build
    type(id, value) {
      $(id).value = String(value);
      page.fire($(id), 'input');
    },
    async press(id) {
      $(id).focus();
      page.click(id);
      await page.settle();
    },
    focus: () => d.activeElement.id,
    // typed to the end: a number that is too low is not held against the person before that
    async enter(id, value) {
      await page.set(id, value);
      page.fire($(id), 'change');
      await page.settle();
    },
    async choose(id, value) {
      $(id).value = value;
      page.fire($(id), 'change');
      await page.settle();
    },
    async start(id) {
      await page.choose('start', 'preset/' + id);
      page.valid();
    },
    valid() {
      assert($('error').hidden, page.text('error'));
      assert.deepEqual(
        all('.field-error').map((e) => e.textContent),
        [],
      );
      assert(!$('export-all').disabled, 'the design can be exported');
    },
    problem: () =>
      all('.field-error')
        .map((e) => e.firstChild.textContent)
        .join(' ') || page.text('error'),
    has: (part) => all('#parts .part-row').some((b) => b.dataset.id === part),
    // a card of a setting in the form, or in the dialog for one joint at a time, by the value it stands for
    card: (key, value) => {
      const b = $(key === 'joint' ? 'connection-cards' : key + '-choices').querySelector(`[data-value="${value}"]`);
      assert(b, `no card ${value} for ${key}`);
      return b;
    },
    async pick(key, value) {
      page.card(key, value).click();
      await page.settle();
    },
    // a joint in that dialog, the first whose name starts like this
    async joint(like) {
      const select = $('connection-joint');
      select.value = [...select.options].find((o) => o.value.startsWith(like)).value;
      page.fire(select, 'change');
      return select.value;
    },
    tab: (id) => $('tab-' + id).click(),
    id: () => page.text('design-id'),
    code() {
      page.click('share-open');
      const code = $('config-code').value;
      $('share').close();
      return code;
    },
    key: (node, key, extra = {}) =>
      node.dispatchEvent(new w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra })),
    shown: (id) => !$(id).disabled && !$(id).closest('[data-key]').hidden,
    close: () => w.close(),
  };
  return page;
}

// Codes made by version 6.0, which still had these joints.
const OLD = {
  clips:
    'P1.gwib6RnAhKFpxjsvPwnsFeSsAvQ3RACciwz0gNKgQHAGZthEkOegweBSlFkGCYeizFwnYIEDjn0g2wcYslDh4NKCgvwioClALlK6APOQSkgQH6ISnFcM9IDhDhUIykwCxhdCQXhiDkiDnrkOcso10gMGcklmXqpHamZ6BtjVUIGAzJJkYNYAGgjihWemgDKKYW0tAA',
  levers:
    'P1.gwib6RnAhKFpxjsvPwnsFbxWoHoO7FdQqDgDc3AiyLfQcHEpyiyDBExRZq4TsAQCJwcg2wcY1FDh4NKCgvwiYNIAcpESCjjZIBWZIFmISnDmMdADRgRUICgzCRiBCAXhiTkgDXrmOshJ2UgPGOolmXmpHqmZ6RlAGwxgAgGZJcnAvAI0EMQLz0wB5RzD2loA',
  // levers in the petals' seams, snap clips between the rings
  mixed: 'P1.gwib6RkAhTHjERoPuGLRsLYW1SVGpmYwl8CYQJeAmWhBggg8oJGQNAUMUiSzwTZBE51FbS0A',
  // snap clips and sixteen petals too narrow for a printed screw; levers in petals too large for the printer
  narrow:
    'P1.gwib6RnAhKFpxjsvPwnNK2CzQZ52BmbQRJBnoN52Kcosg_i7KDPXCVjAgGMbyPYBhiRUOLi0oCC_CBjzIC44CQEZSAkCzIOmMUMzEAepnARJQvSDc4yBHjD0oQJBmUlQsyD88MQckAY9cx3k9GukBwzqksy8VI_UzPQMoHUGMIGAzJJkYAYBGgjihWemgLKLYW0tAA',
  // a feed on metal rods over a rim that also suits the printed legs
  rods: 'P1.gwib6RnAhBE6TEFmITxpAuSgpBxDIz1gKBRl5joByxRwBAPZPsDAszKsrQUA',
  tooLarge:
    'P1.gwib6RnAhKFpxjsvPwnNK5Ygs0GedgZm0ESQZ6DedinKLIP4uygz1wlYwIBjG8j2AYYkVDi4tKAgvwgY8yAuOAkBGUgJApw8oGnMDMRGKiZBKiHawRnGQA8Y-FCBoMwkqFEQfnhiDkiDnrkOcvI10gOGdElmXqpHamZ6BtA2A5hAQGZJMjB_AA0E8cIzU0C5xbC2FgA',
  oneSeam:
    'P1.VVRBDoIwEPwQrVAQ0KN6MNGD0QNnUKKbKJAGvfXvzrYl0Ft32m67Mzvr4FzGgK2OszDMzVYkZbqJRJGrlViXKhIqS0Jhs0DY1Jjpc777Tl3fWFKYrz28XTMPnrGDpp-jTNNnh9lkGwXrM0Tw8O07DL1GboTB-OTY7VkjxRKieOBKDWqYD1T1my_IIlq2tZJQYKSuPbb0fOGFeAIuNN7hGyTkqKIHuygx5g8',
};
const SECTIONS = {
  // Every kind of setting works through its control, and the page says what it leads to.
  async form(p) {
    const { build } = await import('../src/build.js'),
      plain = build({});
    assert.match(p.text('build-info'), new RegExp(`PETAL ${VERSION.replace('.', '\\.')}, build [0-9a-f]{12}`));
    assert.equal(p.text('model-title'), `400 mm, ${plain.layout.n * plain.layout.rows} petals`);
    assert.equal(p.text('figure-plates'), String(plain.plates.length));
    assert.match(p.text('figure-weight'), /^\d+ g$/);
    assert.equal(p.all('#parts .part-row').length, plain.parts.length);
    assert(p.d.querySelector('#size-facts svg'));
    p.valid();
    // a clamped hub has nothing to set but its bolts; the rest comes with the screwed one
    const screwed = ['hubFlat', 'hubFloat', 'rootThrough', 'rootBolt', 'rootSeat', 'mountThrough'];
    for (const k of screwed) assert(!p.shown(k), k + ' with a clamped hub');
    assert(p.shown('mountBolt') && p.shown('mountSeat'));
    for (const [k, v] of [
      ['rearStyle', 1],
      ['mountBolt', 3],
      ['mountSeat', 1],
      ['hubClamp', 0],
      ['hubFlat', 0],
      ['hubFlat', 1],
      ['hubFloat', 0.3],
      ['segmentGoal', 0],
      ['rootThrough', 1],
      ['rootSeat', 1],
      ['rootBolt', 3],
      ['mountThrough', 0],
      ['mountBolt', 5],
    ]) {
      await p.set(k, v);
      p.valid();
    }
    for (const k of screwed) assert(k === 'rootSeat' || p.shown(k), k + ' with a screwed hub');
    assert(!p.shown('mountSeat'), 'inserts have no nut seats');
    assert.match(p.text('stand-facts'), /60 mm circle.*M5 inserts/);
    assert.match(p.text('hardware'), /M3/);
    // the slider and the number are one setting
    await p.set('diameter-range', 420);
    assert.equal(p.$('diameter').value, '420');
    await p.set('diameter', 400);
    assert.equal(p.$('diameter-range').value, '400');
    // a depth of three digits has room beside the drawing, about 40 units wide
    await p.set('diameter', 1000);
    await p.set('fd', 0.3);
    const depth = p.d.querySelector('#size-facts .section text');
    assert.match(depth.textContent, /^\d{3} mm$/);
    assert(Number(depth.getAttribute('x')) <= 280 - 40, depth.getAttribute('x'));
    await p.start('dish');
    // the note on the floor's squares stays inside the model, however wide it is
    const floor = p.d.querySelector('.scene-note.floor');
    Object.defineProperty(floor, 'offsetWidth', { value: 700 });
    p.click('show-size');
    await wait(100);
    assert.equal(p.d.querySelector('.scene-note.floor'), floor);
    assert(parseFloat(floor.style.left) <= 800 - 700 - 8, floor.style.left);
    p.click('show-size');
    // a tip describes its field and leaves the tab order
    const tip = p.d.querySelector('[data-key=thickness] .tip');
    assert.equal(tip.getAttribute('aria-hidden'), 'true');
    assert(!tip.hasAttribute('tabindex'));
    assert(p.$('thickness').getAttribute('aria-describedby').split(' ').includes(tip.id));
  },
  async stiffness(p) {
    assert.equal(p.$('rimBand').value, '3');
    assert(p.shown('rimDepth') && !p.shown('ribHeight') && !p.shown('ringHeight'));
    for (const [ribs, grid, ring] of [
      [1, true, false],
      [2, false, true],
      [3, true, true],
    ]) {
      await p.set('ribs', ribs);
      p.valid();
      assert.equal(p.shown('ribHeight'), grid);
      assert.equal(p.shown('ringHeight'), ring);
    }
    for (const band of [2, 1, 0]) {
      await p.set('rimBand', band);
      p.valid();
    }
    assert(!p.shown('rimDepth'));
    await p.start('dish');
    // the breakaway wall and its own section
    const base = p.id(),
      section = p.$('supportWall').closest('.group');
    assert(p.$('rimSupport').checked && !section.hidden);
    await p.set('rimSupport', 0);
    p.valid();
    assert(section.hidden && p.$('supportWall').disabled);
    assert.notEqual(p.id(), base);
    await p.set('rimSupport', 1);
    assert.equal(p.id(), base);
    await p.set('tinePitch', 6);
    p.valid();
    assert.notEqual(p.id(), base);
  },
  async seams(p) {
    const base = p.id();
    assert.equal(p.$('seamJoint').value, '5');
    assert.match(
      p.text('seam-facts'),
      /^Printed screws\d+, and \d+ spareTurned withfingers; a printed key is in the kit$/,
    );
    assert(p.has('seam-screw') && p.shown('screwPlay') && !p.shown('seamBolt'));
    assert(!p.d.querySelector('.print-toggle[data-for=screw]').hidden);
    // another clearance is another screw, not another petal
    await p.set('screwPlay', 0.5);
    p.valid();
    assert.notEqual(p.id(), base);
    await p.set('screwPlay', 2);
    assert.match(p.problem(), /^Screw clearance must be 0\.1 to 0\.6 mm/);
    assert(p.$('export-all').disabled);
    await p.set('screwPlay', 0.4);
    p.valid();
    assert.equal(p.id(), base);
    // screws that are there already: off the plates, and out of the weight
    const include = p.d.querySelector('[data-print=screw]'),
      weight = p.text('figure-weight');
    include.checked = false;
    p.fire(include, 'change');
    await p.settle();
    p.valid();
    assert.notEqual(p.text('figure-weight'), weight);
    assert.deepEqual((await resolved(p, 'printSelection')).screw, false);
    include.checked = true;
    p.fire(include, 'change');
    await p.settle();
    assert.equal(p.id(), base);
    await p.set('seamJoint', 0);
    p.valid();
    assert.match(p.text('seam-facts'), /^Bolts\d+ M4 × 20$/);
    assert.match(p.text('hardware'), /M4 × 20/);
    assert(!p.has('seam-screw') && !p.shown('screwPlay') && p.shown('seamBolt'));
    assert(p.d.querySelector('.print-toggle[data-for=screw]').hidden);
    await p.set('seamBolt', 3);
    p.valid();
    assert.match(p.text('hardware'), /M3 × 16/);
    // the cards: a click drives the setting, one tab stop, arrow keys, and focus stays on the chosen one
    p.tab('joints');
    const cards = [...p.$('seamJoint-choices').children];
    assert.deepEqual(
      cards.map((b) => [b.dataset.value, b.textContent]),
      [
        ['5', 'Printed screws'],
        ['0', 'Bolts'],
      ],
    );
    assert.deepEqual(
      cards.map((b) => b.tabIndex),
      [-1, 0],
    );
    cards[0].click();
    await p.settle();
    p.valid();
    assert.equal(p.$('seamJoint').value, '5');
    assert.deepEqual(
      cards.map((b) => b.getAttribute('aria-checked')),
      ['true', 'false'],
    );
    assert.deepEqual(
      cards.map((b) => b.tabIndex),
      [0, -1],
    );
    cards[0].focus();
    p.key(cards[0], 'ArrowRight');
    assert.equal(p.$('seamJoint').value, '0');
    await p.settle();
    p.valid();
    assert.equal(p.d.activeElement, cards[1]);
    assert.equal(cards[1].tabIndex, 0);
    p.key(cards[1], 'ArrowLeft');
    await p.settle();
    assert.equal(p.$('seamJoint').value, '5');
    assert.equal(p.d.activeElement, cards[0]);
    // the hub's cards
    assert.deepEqual(
      [...p.$('hubClamp-choices').children].map((b) => [b.dataset.value, b.textContent]),
      [
        ['1', 'Clamped'],
        ['0', 'Screwed'],
      ],
    );
    assert(p.has('hub-cap'));
    await p.pick('hubClamp', 0);
    p.valid();
    assert(!p.has('hub-cap') && p.has('hub') && p.shown('rootThrough'));
    assert.match(p.text('hardware'), /insert/);
    await p.pick('hubClamp', 1);
    p.valid();
    assert(p.has('hub-cap') && !p.shown('rootThrough'));
    assert.doesNotMatch(p.text('hardware'), /insert/);
    await p.set('seamBolt', 4);
    assert.equal(p.id(), base);
    // the steps: one tab stop too
    const tab = p.$('tab-joints');
    tab.focus();
    p.key(tab, 'ArrowDown');
    assert.equal(p.d.activeElement.id, 'tab-feed');
    assert(!p.$('page-feed').hidden && p.$('page-joints').hidden);
    assert.equal(p.$('page-feed').getAttribute('aria-labelledby'), 'tab-feed');
    p.click('next-feed');
    assert(!p.$('page-mount').hidden, 'the button at the foot leads to the next step');
  },
  // One joint at a time.
  async joints(p) {
    const open = async (scope, like) => {
        p.click('open-overrides');
        await p.choose('connection-scope', scope);
        if (like) await p.joint(like);
      },
      pick = (value) => p.pick('joint', value),
      offered = () => [...p.$('connection-scope').options].filter((o) => !o.disabled).map((o) => o.value),
      base = p.id();
    assert.match(p.text('joint-count'), /all as above$/);
    // a clamped hub holds all petals at once, and one ring has no seams between rings
    assert.deepEqual(offered(), ['radial', 'specific']);
    assert([...p.$('connection-joint').options].every((o) => o.value.startsWith('seam:')));
    // with one ring the petal seams are every seam: the choice sets the default, not an exception that hides it
    await open('radial');
    assert(!p.$('connection-inherit').hidden && p.$('connection-inherit').disabled);
    assert(p.$('connection-size-label').hidden, 'a printed screw has one size');
    await pick(0);
    p.valid();
    assert.equal(p.$('seamJoint').value, '0');
    assert(!p.$('connection-size-label').hidden);
    assert.equal(p.text('seam-overrides'), '');
    assert.match(p.text('joint-count'), /all as above$/);
    await pick(5);
    assert.equal(p.$('seamJoint').value, '5');
    p.click('joints-close');
    assert.equal(p.id(), base);
    // a screwed hub: every petal and every hole of the mount can differ
    await p.pick('hubClamp', 0);
    p.valid();
    const screwed = p.id();
    assert.deepEqual(offered(), ['radial', 'root', 'mount', 'specific']);
    await open('root');
    assert(p.$('connection-inherit').hidden, 'a whole hub family has no default to go back to');
    // one root screw becomes a petal of its own
    await open('specific', 'root:0');
    await pick(1);
    p.valid();
    assert(p.all('#parts .part-row').some((b) => b.dataset.id.includes('variant')));
    p.click('connection-inherit');
    await p.settle();
    assert.equal(p.id(), screwed);
    await pick(1);
    await p.joint('mount:1');
    await pick(0);
    p.valid();
    assert.match(p.text('joint-count'), /^2 of \d+ joints set by hand$/);
    p.click('joints-close');
    // the hub clamped again: what was chosen for one petal and one hole goes, and the page says so
    await p.pick('hubClamp', 1);
    await p.settle();
    p.valid();
    assert.match(p.message(), /2 choices for single joints were dropped/);
    assert.equal(p.id(), base);
    assert.match(p.text('joint-count'), /all as above$/);
    // one seam: the notice under the cards leads to it and clears it
    await open('specific', 'seam:');
    await pick(0);
    p.valid();
    assert(p.has('seam-screw') && /Bolts/.test(p.text('seam-facts')), 'the others keep their screws');
    p.click('joints-close');
    assert.match(p.text('seam-overrides'), /^1 seam is set differently\./);
    p.click('seam-overrides-edit');
    assert(p.$('joints-dialog').open);
    assert.equal(p.$('connection-scope').value, 'specific');
    p.click('joints-close');
    p.click('seam-overrides-clear');
    await p.settle();
    p.valid();
    assert.equal(p.text('seam-overrides'), '');
    assert.equal(p.id(), base);
    // a focal ratio keeps the choice; another ring count drops it with the joint, and says so
    await open('specific', 'seam:');
    await pick(0);
    p.click('joints-close');
    await p.set('fd', 0.45);
    p.valid();
    assert.notEqual(p.text('seam-overrides'), '');
    await p.set('rows', 2);
    await p.settle();
    p.valid();
    assert.equal(p.text('seam-overrides'), '');
    assert.match(p.message(), /1 choice for single joints was dropped/);
    assert.equal(await resolved(p, 'connections'), undefined);
    // every seam between two rings: the notice and the line below count the same joints
    await p.set('diameter', 600);
    await p.set('sectors', 8);
    p.valid();
    await open('ring');
    await pick(0);
    p.click('joints-close');
    p.valid();
    assert.match(p.text('seam-overrides'), /^16 seams are set differently \(every seam between rings\)\./);
    assert.match(p.text('joint-count'), /^16 of 32 joints set by hand$/);
    const variants = () => p.all('#parts .part-row').filter((b) => b.dataset.id.includes('variant')).length;
    assert(variants() > 0);
    // once every other seam is bolted too, none is different, and no petal is a variant
    await p.pick('seamJoint', 0);
    p.valid();
    assert.equal(p.text('seam-overrides'), '');
    assert.match(p.text('joint-count'), /all as above$/);
    assert.equal(variants(), 0);
    assert.equal(await resolved(p, 'connections'), undefined);
    await open('ring');
    assert(p.$('connection-inherit').disabled);
    p.click('joints-close');
  },
  async feed(p) {
    await p.set('feedMode', 1);
    p.valid();
    const legs = () => Number(/Legs(\d), printed/.exec(p.text('feed-facts'))[1]);
    assert.equal(legs(), Number(/, (\d+) petals/.exec(p.text('model-title'))[1]) % 4 ? 3 : 4);
    // the arrow keys count the weight in whole tens
    p.$('feedPayload').stepUp();
    assert.equal(p.$('feedPayload').value, '110');
    p.$('feedPayload').stepDown();
    // the legs hook over the rim: another rim is refused, and the button under the message puts it right
    await p.set('rimBand', 1);
    assert.match(p.problem(), /hook over the rim/);
    p.d.querySelector('.field-error button').click();
    await p.settle();
    p.valid();
    assert.equal(p.$('rimBand').value, '3');
    // a feed length in wavelengths is the same length: 60 mm at 12.2 GHz are 2.44 of them. Without a frequency there are none
    const wavelengths = () => [...p.$('phaseUnits').options].find((o) => o.value === '1');
    assert(wavelengths().disabled);
    await p.set('frequencyGHz', 12.2);
    await p.set('phaseOffset', 60);
    p.valid();
    const long = p.text('feed-facts');
    assert(!wavelengths().disabled);
    await p.set('phaseUnits', 1);
    p.valid();
    assert.equal(p.$('phaseOffset').value, '2.44169');
    assert.equal(p.text('feed-facts'), long);
    await p.set('phaseUnits', 0);
    p.valid();
    assert.equal(p.$('phaseOffset').value, '60');
    // the frequency goes while the length is given in wavelengths: the way out does not call it that many millimeters
    await p.set('phaseUnits', 1);
    await p.set('frequencyGHz', 0);
    assert.match(p.problem(), /Enter a frequency/);
    p.d.querySelector('.field-error button').click();
    await p.settle();
    p.valid();
    assert.deepEqual([p.$('phaseUnits').value, p.$('phaseOffset').value], ['0', '0']);
    // stock sizes in inches or millimeters are the same leg of a tripod
    const stand = async (i) => {
      p.$('mount-cards').children[i].click();
      await p.settle();
      p.valid();
    };
    await stand(2);
    await p.set('legDiameter', 19.05);
    p.valid();
    const facts = p.text('stand-facts');
    await p.set('legDiameter-units', 'in');
    assert.equal(Number(p.$('legDiameter').value), 0.75);
    assert.equal(p.text('stand-facts'), facts);
    await p.set('legDiameter', 0.375);
    p.valid();
    await p.set('legDiameter-units', 'mm');
    assert.equal(Number(p.$('legDiameter').value), 9.525);
    // the largest size is allowed in both units
    await p.set('legDiameter', 25.4);
    await p.set('legDiameter-units', 'in');
    p.valid();
    await p.set('legDiameter-units', 'mm');
    p.valid();
    assert.equal(p.$('legDiameter').value, '25.4');
    await stand(0);
    // the frequency sizes the second reflector of a Cassegrain, up to where it no longer fits
    await p.set('feedMode', 2);
    await p.set('frequencyGHz', 20);
    p.valid();
    const at20 = p.text('feed-facts');
    await p.set('frequencyGHz', 24);
    p.valid();
    assert.notEqual(p.text('feed-facts'), at20);
    assert(p.d.querySelector('#signal-facts svg.gain'));
    await p.set('frequencyGHz', 2.4);
    assert.notEqual(p.problem(), '');
    assert(p.$('export-all').disabled);
    await p.start('dish');
    // a collector stands on the flat hub front, which a clamped hub always has
    await p.set('hubFlat', 0);
    await p.set('hubClamp', 0);
    await p.set('hubFlat', 0);
    await p.set('feedMode', 3);
    assert.match(p.problem(), /flat/i);
    p.d.querySelector('.field-error button').click();
    await p.settle();
    p.valid();
    assert.equal(p.$('hubFlat').value, '1', 'the button under the message puts it right');
    assert.match(p.text('feed-facts'), /Bowl/);
    assert(p.shown('collectorDiameter') && p.shown('collectorAngle') && !p.shown('secondaryWaves'));
    await p.set('autoSecondary', 0);
    p.valid();
    assert(p.shown('bowlDiameter'));
    // leaving the feed parts off the plates
    const include = p.d.querySelector('[data-print=feed]'),
      plates = p.text('figure-weight');
    include.checked = false;
    p.fire(include, 'change');
    await p.settle();
    p.valid();
    assert.notEqual(p.text('figure-weight'), plates);
    // a design from before the legs, with rods and no rim band, loads with the rim they need, and the page says so
    const { encodeConfig } = await import('../src/core/config.js');
    p.w.location.hash = '#' + encodeConfig({ p: { feedMode: 1, rodDiameter: 8 } });
    await p.settle();
    p.valid();
    assert.match(
      p.message(),
      /Its feed now has printed legs instead of metal ones, and its rim got a frame band and a front lip for the legs\./,
    );
    assert(!/Left out/.test(p.message()), p.message());
    assert.equal(p.$('rimBand').value, '3');
    // with the rim it needs and a mast; a design of today says nothing of the kind
    p.w.location.hash = '#' + OLD.rods;
    await p.settle();
    p.valid();
    assert.match(p.message(), /Its feed now has printed legs and a printed mast instead of metal ones\./);
    await p.start('dish');
    p.w.location.hash =
      '#' + encodeConfig({ p: { hubClamp: 1, feedMode: 4, frequencyGHz: 12.2, diameter: 500, rimBand: 3, rimLip: 1 } });
    await p.settle();
    p.valid();
    assert.doesNotMatch(p.message(), /printed legs/);
  },
  // Left-hand, linear and right-hand: the page says which mark to set.
  async polarization(p) {
    await p.start('specter');
    const mark = () => p.d.querySelector('#polarization-facts .on')?.textContent;
    const seen = {};
    for (const v of [1, 0, 2]) {
      await p.set('polarization', v);
      p.valid();
      seen[v] = mark();
    }
    assert.deepEqual(seen, { 1: 'LH', 0: 'LIN', 2: 'RH' });
    assert.match(p.text('polarization-facts'), /GHz/);
    const id = p.id();
    await p.set('polarization', 1);
    assert.equal(p.id(), id, 'the hand is a way to set the parts, not another design');
    assert.equal(p.$('start').value, 'preset/specter');
    await p.set('feedMode', 1);
    await p.set('polarizer', 1);
    p.valid();
    assert(p.shown('throatDiameter') && mark());
  },
  async mount(p) {
    p.tab('mount');
    assert(p.$('aim').hidden, 'nothing to aim without a mount');
    const cards = [...p.$('mount-cards').children],
      stand = async (i) => {
        cards[i].click();
        await p.settle();
        p.valid();
      };
    await stand(1);
    assert.equal(p.$('mountMode').value + p.$('mountBase').value, '11');
    assert(p.has('mount-upright') && p.has('mount-base') && !p.$('aim').hidden);
    assert.match(p.text('stand-facts'), /Dish hangs below the base/);
    assert.match(p.text('elevation-facts'), /One turn of the knob5°/);
    assert.equal(p.all('#elevation-facts .loads .track').length, 5);
    assert(!p.shown('mountArcLock'), 'the gear needs no second lock');
    // the friction clamp, its arc lock and its range
    await p.set('mountDrive', 0);
    p.valid();
    await p.set('mountArcLock', 1);
    p.valid();
    for (const joint of [0, 5]) {
      await p.set('seamJoint', joint);
      assert.equal(p.$('elevation').min, '-10', 'no joint stands so far out that the clamp has to stop earlier');
      await p.set('elevation', -10);
      p.valid();
    }
    await p.set('elevation', 30);
    await p.set('mountArcLock', 0);
    await p.set('mountDrive', 1);
    for (const [k, v] of [
      ['mountSides', 2],
      ['clampBolt', 10],
      ['jointBolt', 3],
      ['headSeat', 1],
      ['azimuthKnob', 0],
    ]) {
      await p.set(k, v);
      p.valid();
    }
    assert(p.has('mount-cheek-left'), 'both sides adds the left arm');
    await stand(3);
    assert(!p.has('mount-base') && p.shown('standSeat') && !p.shown('nutSeat'));
    assert.match(p.text('stand-facts'), /below the plate/);
    await stand(2);
    assert(p.has('mount-base') && p.shown('legDiameter') && !p.shown('standBolt'));
    assert.match(p.text('stand-facts'), /Legs\d+ mm or longer.*Tips over at/);
    await p.set('legDiameter-units', 'in');
    assert.equal(Number(p.$('legDiameter').value), Number((20 / 25.4).toPrecision(12)));
    await p.set('legDiameter-units', 'mm');
    assert.equal(Number(p.$('legDiameter').value), 20);
    const at20 = p.text('stand-facts');
    // the ends of the range are allowed in inches too, and so is what the button under a refused size sets
    for (const mm of [8, 25.4]) {
      await p.set('legDiameter', mm);
      await p.set('legDiameter-units', 'in');
      p.valid();
      await p.enter('legDiameter', mm === 8 ? 0.3 : 2);
      assert.match(p.problem(), /^Leg diameter must be 8 to 25\.4 mm\./);
      p.d.querySelector('.field-error button').click();
      await p.settle();
      p.valid();
      await p.set('legDiameter-units', 'mm');
      p.valid();
      assert.equal(p.$('legDiameter').value, String(mm));
    }
    // the arrow keys step by 1/16 in, and an empty field stays empty when the unit changes
    await p.set('legDiameter-units', 'in');
    await p.set('legDiameter', 0.75);
    p.$('legDiameter').stepUp();
    assert.equal(p.$('legDiameter').value, '0.8125');
    await p.set('legDiameter', '');
    await p.set('legDiameter-units', 'mm');
    assert.equal(p.$('legDiameter').value, '');
    await p.set('legDiameter', 20);
    p.valid();
    await p.set('legSplay-range', 28);
    assert.equal(p.$('legSplay').value, '28');
    assert.notEqual(p.text('stand-facts'), at20);
    // turning the dish keeps its ID; the code carries the aim
    const id = p.id(),
      code = p.code();
    await p.set('elevation-range', 60);
    p.valid();
    assert.equal(p.$('elevation').value, '60');
    assert.equal(p.text('knob-turns'), '12 turns');
    assert.equal(p.id(), id);
    assert.notEqual(p.code(), code);
    assert.equal(await resolved(p, 'elevation'), 60);
    // the friction clamp goes past 90 degrees, and the slider goes along when such a design is loaded
    await p.set('mountDrive', 0);
    await p.set('elevation', 100);
    p.valid();
    const steep = p.code();
    await p.start('dish');
    p.w.location.hash = '#' + steep;
    await wait(20);
    await p.settle();
    p.valid();
    assert.equal(p.$('elevation').value, '100');
    assert.equal(p.$('elevation-range').value, '100');
    await stand(0);
    assert(p.$('aim').hidden);
  },
  // Numbers that do not work: held while typed, explained under the field, and one click puts them right.
  async errors(p) {
    const dia = p.$('diameter');
    dia.focus();
    dia.value = '5';
    p.fire(dia, 'input');
    await wait(500);
    assert.equal(p.problem(), '');
    assert(!dia.hasAttribute('aria-invalid'));
    assert.equal(p.text('state'), 'Waiting for a number');
    assert(p.$('export-all').disabled);
    p.fire(dia, 'change');
    await wait(50);
    assert.match(p.problem(), /^Dish diameter must be 260 to 1200 mm\./);
    assert.equal(dia.getAttribute('aria-invalid'), 'true');
    assert(p.$('view-error').hidden, 'the message is under the field, not twice');
    dia.value = '400';
    p.fire(dia, 'input');
    await p.settle();
    p.valid();
    assert(!dia.hasAttribute('aria-invalid'));
    dia.blur();
    await p.set('diameter', 5000);
    assert.match(p.problem(), /^Dish diameter/);
    p.d.querySelector('.field-error button').click();
    await p.settle();
    assert.equal(dia.value, '1200');
    await p.start('dish');
    // still in the way after its tab is closed, and the message leads back to it
    const base = p.id();
    await p.set('thickness', 99);
    p.tab('printing');
    await p.set('plateGap', 8);
    assert.match(p.problem(), /^Shell thickness must be 1\.6 to 6 mm\./);
    assert(p.$('export-all').disabled);
    assert.match(p.text('view-error'), /Shell thickness/);
    p.$('view-error').querySelector('button').click();
    assert(!p.$('page-dish').hidden && p.$('view-error').hidden);
    assert.equal(p.d.activeElement.id, 'thickness');
    await p.set('thickness', 2.4);
    await p.start('dish');
    // in a closed section of the open tab: named over the model, with a way to it
    await p.set('frequencyGHz', 3);
    p.tab('feed');
    const section = p.$('secondaryWaves').closest('details');
    assert(!section.open);
    await p.set('feedMode', 2);
    assert.match(p.problem(), /secondary exceeds 25% of dish diameter/);
    assert.match(p.text('view-error'), /secondary exceeds 25% of dish diameter/);
    p.$('view-error').querySelector('button').click();
    assert(section.open && p.$('view-error').hidden);
    assert.equal(p.focus(), 'secondaryWaves');
    section.open = false;
    p.fire(section, 'toggle');
    assert(!p.$('view-error').hidden, 'and again when the section is closed');
    section.open = true;
    p.tab('dish');
    await p.start('dish');
    // the aim stands under the model on every tab, so its message is there once; one click puts it right
    await p.set('mountMode', 1);
    for (const [aim, stop] of [
      [200, '90'],
      [-50, '0'],
    ]) {
      await p.enter('elevation', aim);
      assert.match(p.problem(), /elevation must be between 0 and 90°/);
      assert.equal(p.all('.field-error').length, 1);
      assert(p.$('view-error').hidden, 'the message is under the aim, not twice');
      p.d.querySelector('.field-error button').click();
      await p.settle();
      p.valid();
      assert.equal(p.$('elevation').value, stop);
    }
    // over the plates the aim is hidden: the button brings its field back
    await p.enter('elevation', 200);
    p.tab('printing');
    assert.equal(p.d.querySelector('[data-view][aria-pressed=true]').dataset.view, 'layout');
    p.$('view-error').querySelector('button').click();
    assert.equal(p.d.querySelector('[data-view][aria-pressed=true]').dataset.view, 'assembled');
    assert(!p.$('page-mount').hidden, 'a phone shows the aim with the mount only');
    assert.equal(p.focus(), 'elevation');
    await p.press('undo');
    p.valid();
    await p.start('dish');
    // one that does not apply goes back to the design's value, in the form too
    await p.set('ribs', 1);
    const kept = p.$('ribHeight').value;
    await p.set('ribHeight', 99);
    await p.set('ribs', 0);
    p.valid();
    assert.equal(p.$('ribHeight').value, kept);
    await p.start('dish');
    assert.equal(p.id(), base);
  },
  // Codes: copy, save, load from a paste, the list, a file and the address.
  async share(p) {
    const base = p.id();
    assert.match(base, /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
    assert.equal(p.w.location.hash, '', 'the plain dish needs no code in the address');
    await p.set('diameter', 500);
    await p.set('mountMode', 1);
    const first = p.id();
    assert.notEqual(first, base);
    p.click('share-open');
    assert.equal(p.text('config-id'), first);
    const code = p.$('config-code').value;
    assert(code.startsWith('P1.') && code.length < 260, code);
    assert.equal(p.w.location.hash, '#' + code);
    p.click('copy-code');
    await wait(20);
    assert.equal(p.w.clip, code);
    p.$('config-name').value = 'Test A';
    p.click('save-config');
    assert.match(p.text('config-status'), /Saved Test A/);
    assert.equal(p.$('config-list').children.length, 1);
    assert.equal(p.$('config-list').children[0].getAttribute('aria-current'), 'true');
    assert(
      [...p.$('start').options].some((o) => o.textContent === 'Test A'),
      'a saved design is a place to start',
    );
    await p.set('diameter', 450);
    assert.equal(p.$('config-list').children[0].getAttribute('aria-current'), null);
    for (const [text, says] of [
      ['hello', /Paste a PETAL code/],
      ['P1.AAAAAAAA', /damaged/],
    ]) {
      p.$('config-input').value = text;
      p.click('load-config');
      await wait(20);
      assert.match(p.text('config-status'), says);
      assert.equal(p.$('diameter').value, '450', 'a bad code changes nothing');
    }
    const loaded = async () => {
      await p.settle();
      p.valid();
      assert.equal(p.$('diameter').value, '500');
      assert.equal(p.$('mountMode').value, '1');
      assert.equal(p.id(), first);
      await p.set('diameter', 420);
    };
    p.$('config-input').value = `Here: https://example.invalid/petal/#${code.slice(0, 20)}\n${code.slice(20)} thanks`;
    p.click('load-config');
    await p.settle();
    assert(!p.$('share').open, p.text('config-status'));
    assert.match(p.message(), new RegExp('Loaded ' + first));
    await loaded();
    p.click('share-open');
    p.$('config-list').querySelector('.load').click();
    await loaded();
    await p.choose('start', 'saved/0');
    await loaded();
    p.w.location.hash = '#' + code;
    await loaded();
    p.click('share-open');
    p.$('config-list').querySelector('.load').click();
    await p.settle();
    p.click('export-config');
    const file = p.downloads.at(-1),
      saved = JSON.parse(await file.blob.text());
    assert(file.name.endsWith('.json'), file.name);
    assert.deepEqual([saved.code, saved.id, saved.changed_settings.diameter], [code, first, 500]);
    await p.set('diameter', 410);
    Object.defineProperty(p.$('config-file'), 'files', {
      configurable: true,
      value: [new p.w.File([JSON.stringify(saved)], 'design.json', { type: 'application/json' })],
    });
    p.fire(p.$('config-file'), 'change');
    await wait(100);
    await loaded();
    p.click('share-open');
    p.$('config-list').querySelector('.close').click();
    assert.equal(p.$('config-list').children.length, 0);
    p.$('share').close();
    await p.start('dish');
    assert.equal(p.id(), base);
    // an address that was cut or garbled says so and changes nothing
    for (const bad of ['#P1.%E0%A4%A', '#P1.']) {
      p.w.location.hash = bad;
      await wait(60);
      assert.match(p.message(), /incomplete or damaged/, bad);
      assert.equal(p.w.location.hash, '', 'the address is that of the design on screen again');
    }
    p.w.location.hash = '#' + code;
    await loaded();
    const here = p.w.location.hash;
    assert.equal(here, '#' + p.code());
    p.w.location.hash = '#' + code.slice(0, -5);
    await wait(60);
    assert.match(p.message(), /incomplete or damaged/);
    assert.equal(p.w.location.hash, here);
    await p.start('dish');
    // a code of version 6.0 with snap clips and levers, and one seam of its own: loaded with printed screws, and it says so
    for (const [old, says, one] of [
      [OLD.clips, /Its snap clips became printed screws: this version no longer has them\./, false],
      [OLD.levers, /Its seam levers became printed screws/, false],
      [OLD.mixed, /Its seam levers and snap clips became printed screws/, false],
      [OLD.oneSeam, /Its seam levers became printed screws/, true],
    ]) {
      p.w.location.hash = '#' + old;
      await wait(20);
      await p.settle();
      p.valid();
      assert.match(p.message(), says);
      assert.doesNotMatch(p.message(), /Left out|clipFit|clipDetent/);
      assert.equal(p.$('hubClamp').value, '0', 'its hub stays as it was');
      assert.equal(p.$('seamJoint').value, one ? '0' : '5');
      assert(p.has('seam-screw') && p.has('hub') && !p.has('hub-cap'));
      assert.equal(p.text('seam-overrides') !== '', one);
      assert.equal(/all as above$/.test(p.text('joint-count')), !one);
      assert.equal(
        p.all('#parts .part-row').some((b) => b.dataset.id.includes('variant')),
        one,
      );
      // what is shared from here on is the design as it is now
      p.click('share-open');
      assert.notEqual(p.$('config-code').value, old);
      p.$('share').close();
      await p.start('dish');
      await p.choose('bedPreset', '220,220,250'); // one of them was for another printer
      assert.equal(p.id(), base);
    }
    // where the petals are too narrow for printed screws, the old joints become bolts; that is one step to undo
    p.w.location.hash = '#' + OLD.narrow;
    await wait(20);
    await p.settle();
    p.valid();
    assert.match(p.message(), /Its snap clips became bolts: printed screws do not fit its petals\./);
    assert.deepEqual([p.$('seamJoint').value, p.text('model-title')], ['0', '300 mm, 16 petals']);
    await p.press('undo');
    await p.settle();
    p.valid();
    assert.equal(p.id(), base);
    // and a design that is refused all the same says what became of its joints too
    p.w.location.hash = '#' + OLD.tooLarge;
    await wait(20);
    await p.settle();
    assert.match(p.message(), /a seam is 405 mm long.* Its seam levers became printed screws: this version no longer/);
    assert.match(p.problem(), /a seam is 405 mm long/);
    assert.equal(p.$('seamJoint').value, '5');
    await p.start('dish');
    assert.equal(p.id(), base);
    const second = open('#P1.AAAA%');
    await second.ready();
    assert.match(second.message(), /incomplete or damaged/);
    assert.equal(second.id(), base);
    second.close();
  },
  async undo(p) {
    assert(p.$('undo').disabled && p.$('redo').disabled);
    const base = p.id();
    await p.set('diameter', 450);
    await wait(1050);
    await p.set('seamJoint', 0);
    const last = p.id();
    p.click('undo');
    await p.settle();
    assert.equal(p.$('seamJoint').value, '5');
    assert.equal(p.$('diameter').value, '450');
    p.key(p.d.body, 'z', { ctrlKey: true });
    await p.settle();
    assert.equal(p.id(), base);
    assert(p.$('undo').disabled);
    p.key(p.d.body, 'z', { ctrlKey: true, shiftKey: true });
    await p.settle();
    p.key(p.d.body, 'y', { ctrlKey: true });
    await p.settle();
    p.valid();
    assert.equal(p.id(), last);
    assert(p.$('redo').disabled);
    await p.start('dish');
    p.click('undo');
    await p.settle();
    assert.equal(p.id(), last, 'starting over can be undone');
  },
  // One step for one change, whatever became of it: refused, still being built, or changed by its build.
  async steps(p) {
    const base = p.id(),
      step = async (way, ...expected) => {
        assert(!p.$(way).disabled, way);
        p.click(way);
        await p.settle();
        await p.settle();
        assert.deepEqual([p.$('diameter').value, p.$('rimBand').value, p.$('rows').value], expected);
      };
    // the first change is refused
    await p.set('diameter', 5000);
    assert.notEqual(p.problem(), '');
    await step('undo', '400', '3', '0');
    p.valid();
    assert.equal(p.id(), base);
    assert(p.$('undo').disabled);
    await step('redo', '5000', '3', '0');
    assert.match(p.problem(), /^Dish diameter/);
    await step('undo', '400', '3', '0');
    // undo while the change is still being built takes back that one only, and redo brings it back
    await p.set('rimBand', 1);
    p.type('diameter', 440);
    await step('undo', '400', '1', '0');
    p.valid();
    await step('redo', '440', '1', '0');
    p.valid();
    const wide = p.id();
    // after a refused number too; the button that puts it right makes one step with it
    await wait(1050);
    await p.set('diameter', 5000);
    await step('undo', '440', '1', '0');
    p.valid();
    assert.equal(p.id(), wide);
    await p.set('diameter', 5000);
    p.d.querySelector('.field-error button').click();
    await p.settle();
    p.valid();
    assert.equal(p.$('diameter').value, '1200');
    await step('undo', '440', '1', '0');
    assert.equal(p.id(), wide);
    // a number half typed
    p.$('diameter').focus();
    p.type('diameter', 4);
    assert.equal(p.text('state'), 'Waiting for a number');
    p.key(p.$('diameter'), 'z', { ctrlKey: true });
    await p.settle();
    p.valid();
    assert.equal(p.$('diameter').value, '440');
    assert.equal(p.id(), wide);
    p.$('diameter').blur();
    // a change that drops the choice for one joint: every step before it can be reached
    p.click('open-overrides');
    await p.choose('connection-scope', 'specific');
    await p.joint('seam:');
    await p.pick('joint', 0);
    p.click('joints-close');
    p.valid();
    const own = p.id();
    assert.notEqual(own, wide);
    await p.set('rows', 2);
    await p.settle();
    p.valid();
    assert.match(p.message(), /1 choice for single joints was dropped/);
    const rings = p.id();
    await step('undo', '440', '1', '0');
    assert.equal(p.id(), own);
    assert.match(p.text('seam-overrides'), /^1 seam is set differently/);
    await step('undo', '440', '1', '0');
    assert.equal(p.id(), wide);
    await step('undo', '400', '1', '0');
    await step('undo', '400', '3', '0');
    assert.equal(p.id(), base);
    assert(p.$('undo').disabled);
    for (const expected of [
      ['400', '1', '0'],
      ['440', '1', '0'],
      ['440', '1', '0'],
      ['440', '1', '2'],
    ])
      await step('redo', ...expected);
    assert.equal(p.id(), rings);
    assert(p.$('redo').disabled);
  },
  // Going back brings all of the state back: the joints' own texts, an emptied number, the printer.
  async back(p) {
    const undo = async () => {
        await p.press('undo');
        await p.settle();
      },
      feed = () => p.$('feedOuter').value;
    // a joint set by hand while the design is refused
    await p.set('diameter', 5000);
    await wait(1050);
    const before = [p.text('joint-count'), p.text('seam-overrides')];
    p.click('open-overrides');
    await p.choose('connection-scope', 'specific');
    p.$('connection-joint').selectedIndex = 2;
    p.fire(p.$('connection-joint'), 'change');
    await p.pick('joint', 0);
    p.click('joints-close');
    assert.notDeepEqual([p.text('joint-count'), p.text('seam-overrides')], before);
    await undo();
    assert.equal(p.$('diameter').value, '5000');
    assert.deepEqual([p.text('joint-count'), p.text('seam-overrides')], before);
    await undo();
    p.valid();
    // a number that was emptied, before a start that fills it
    await p.set('feedMode', 1);
    await wait(1050);
    await p.enter('feedOuter', '');
    assert.notEqual(p.problem(), '');
    assert.equal(feed(), '');
    await wait(1050);
    await p.start('portable');
    assert.equal(feed(), '40');
    await undo();
    assert.equal(feed(), '');
    assert.notEqual(p.problem(), '');
    // the printer: the boxes for its size close, and the next start keeps the one that was there before
    await p.start('dish');
    await wait(1050);
    const boxes = p.$('bedX').closest('.triple');
    await p.choose('bedPreset', 'custom');
    assert(!boxes.hidden);
    await p.set('bedX', 235);
    p.$('bedX').focus();
    p.key(p.$('bedX'), 'z', { ctrlKey: true });
    await p.settle();
    assert(boxes.hidden);
    assert.equal(p.focus(), 'bedPreset', 'the boxes close under the keyboard');
    await p.start('portable');
    assert.equal(p.$('bedX').value, '220');
    await wait(1050);
    await p.choose('bedPreset', '350,350,350');
    await undo();
    await p.start('dish');
    assert.equal(p.$('bedX').value, '220');
    // the keyboard moves on when the last step is undone
    while (!p.$('undo').disabled) await undo();
    assert.equal(p.focus(), 'redo');
    while (!p.$('redo').disabled) await p.press('redo');
    assert.equal(p.focus(), 'undo');
  },
  // What the person does while the page still works on the last change counts too.
  async quick(p) {
    // a screw size and then a style, for one joint
    p.click('open-overrides');
    await p.choose('connection-scope', 'specific');
    p.$('connection-joint').selectedIndex = 2;
    p.fire(p.$('connection-joint'), 'change');
    const joint = p.$('connection-joint').value;
    p.$('connection-size').value = '3';
    p.fire(p.$('connection-size'), 'change');
    assert.equal(p.$('connection-size').value, '3');
    await p.pick('joint', 0);
    p.click('joints-close');
    p.valid();
    assert.deepEqual((await resolved(p, 'connections')).joints[joint], { seamBolt: 3, seamJoint: 0 });
    await p.start('dish');
    // a position on a plate
    p.tab('printing');
    const x = () => p.d.querySelector('[data-place=x]'),
      was = x().value;
    p.type('filament', 1);
    x().value = '33';
    await p.settle();
    assert.equal(x().value, '33');
    p.$('plate-copy').selectedIndex = 1;
    p.fire(p.$('plate-copy'), 'change');
    assert.notEqual(x().value, '33');
    p.$('plate-copy').selectedIndex = 0;
    p.fire(p.$('plate-copy'), 'change');
    assert.equal(x().value, was);
    // a search for the largest dish works with the design as changed
    const found = async () => {
      for (let i = 0; i < 1200 && p.text('fit-plates') === 'Stop'; i++) await wait(100);
      return p.text('fit-status');
    };
    await p.set('resolution', 10); // it builds many dishes
    await p.set('rimSupport', 0);
    await p.set('mountMode', 1);
    p.$('plateBudget').value = '3';
    p.type('mountMode', 0);
    p.click('fit-plates');
    await wait(0);
    const early = await found();
    assert.match(early, /^\d+ mm: .* 3 plates/);
    await p.settle();
    p.click('fit-plates');
    await wait(0);
    assert.equal(await found(), early);
    // stopped while it waits for the update: at once, and the update is made
    p.type('mountMode', 1);
    p.click('fit-plates');
    await wait(0);
    assert.equal(p.text('fit-plates'), 'Stop');
    p.click('fit-plates');
    await wait(0);
    assert.equal(p.text('fit-plates'), 'Find');
    assert.equal(p.text('fit-status'), 'Stopped.');
    await p.settle();
    p.valid();
    assert(p.has('mount-base'));
    // with every part printed by itself the answer is still about plates
    await p.set('packPlates', 0);
    p.$('plateBudget').value = '1';
    p.click('fit-plates');
    assert.match(await found(), /needs more than 1 plate .*; the accessories alone take \d/);
  },
  // The keyboard stays where it was when a control draws its own section again.
  async focus(p) {
    await p.set('diameter', 5000);
    const fix = p.d.querySelector('.field-error button');
    fix.focus();
    fix.click();
    assert.equal(p.focus(), 'diameter');
    await p.settle();
    await p.start('dish');
    // the plates
    p.tab('printing');
    const pick = p.$('plate-copy');
    pick.focus();
    pick.selectedIndex = pick.options.length - 1;
    const chosen = pick.value;
    p.fire(pick, 'change');
    assert.equal(p.focus(), 'plate-copy');
    assert.equal(p.$('plate-copy').value, chosen);
    const plate = p.d.querySelector('[data-place=plate]');
    plate.value = String(Number(p.text('figure-plates')) + 1);
    await p.press('apply-plates');
    for (let i = 0; i < 100 && p.$('auto-plates').disabled; i++) await wait(50);
    assert.equal(p.focus(), 'apply-plates');
    await p.press('auto-plates');
    for (let i = 0; i < 100 && p.focus() !== 'apply-plates'; i++) await wait(50);
    assert(p.$('auto-plates').disabled);
    assert.equal(p.focus(), 'apply-plates');
    // the joints
    p.tab('joints');
    await p.pick('hubClamp', 0);
    await p.press('open-overrides');
    p.$('joints-close').focus();
    p.click('joints-close');
    assert.equal(p.focus(), 'open-overrides');
    p.click('open-overrides');
    await p.choose('connection-scope', 'specific');
    const cards = p.$('connection-cards');
    await p.joint('root:0');
    p.card('joint', 1).focus();
    await p.pick('joint', 1);
    await p.press('connection-inherit');
    assert(cards.contains(p.d.activeElement) && p.d.activeElement.getAttribute('aria-checked') === 'true');
    await p.joint('seam:');
    await p.pick('joint', 0);
    p.click('joints-close');
    await p.press('seam-overrides-clear');
    assert.equal(p.focus(), 'open-overrides');
    // the saved designs
    p.click('share-open');
    for (const name of ['One', 'Two', 'Three']) {
      p.$('config-name').value = name;
      p.click('save-config');
      await wait(5);
    }
    const bins = () => [...p.$('config-list').querySelectorAll('.close')];
    assert.deepEqual(
      bins().map((b) => b.getAttribute('aria-label')),
      ['Delete Three', 'Delete Two', 'Delete One'],
    );
    for (const [at, next] of [
      [1, 'Delete One'],
      [1, 'Delete Three'],
      [0, null],
    ]) {
      bins()[at].focus();
      bins()[at].click();
      assert.equal(p.d.activeElement.getAttribute('aria-label'), next);
    }
    assert.equal(p.focus(), 'save-config');
  },
  // Which saved design is on screen.
  async saved(p) {
    const save = (name) => {
        p.click('share-open');
        p.$('config-name').value = name;
        p.click('save-config');
        p.$('share').close();
      },
      option = (name) => [...p.$('start').options].find((o) => o.textContent === name).value,
      shown = () => p.$('start').selectedOptions[0].textContent,
      current = () => {
        p.click('share-open');
        const names = [...p.$('config-list').querySelectorAll('[aria-current=true] .load span')].map(
          (n) => n.textContent,
        );
        p.$('share').close();
        return names;
      };
    // two that differ only in where they point
    await p.set('mountMode', 1);
    const id = p.id();
    save('East');
    await wait(5);
    await p.set('elevation', 45);
    assert.equal(p.id(), id);
    save('West');
    for (const [name, elevation] of [
      ['East', '30'],
      ['West', '45'],
      ['East', '30'],
    ]) {
      await p.choose('start', option(name));
      p.valid();
      assert.equal(p.$('elevation').value, elevation);
      assert.equal(shown(), name);
      assert.deepEqual(current(), [name]);
    }
    // turned since: still one of them, by its parts
    await p.set('elevation', 60);
    assert.match(shown(), /^(East|West)$/);
    // saved by a version that gave it another ID
    const key = 'petal.configurations',
      list = JSON.parse(p.w.localStorage.getItem(key)).filter((x) => x.name === 'West');
    list[0].id = 'AAAA-AAAA';
    p.w.localStorage.setItem(key, JSON.stringify(list));
    await p.start('dish');
    await p.choose('start', option('West'));
    p.valid();
    assert.equal(shown(), 'West');
    assert.deepEqual(current(), ['West']);
    assert.doesNotMatch(p.text('config-list'), /AAAA/);
    assert.match(p.text('config-list'), new RegExp(id));
    // one that cannot be opened: the list goes back to what is shown
    list.push({ ...list[0], id: 'BBBB-BBBB', name: 'Broken', code: list[0].code.slice(0, -6) });
    p.w.localStorage.setItem(key, JSON.stringify(list));
    await p.start('dish');
    await p.choose('start', option('Broken'));
    assert.match(p.message(), /incomplete or damaged/);
    assert.equal(shown(), 'Dish only, 400 mm');
    // one that can be read but not built: the form holds it, so the list keeps its name
    const { configOf, encodeConfig } = await import('../src/core/config.js'),
      { defaults } = await import('../src/core/params.js'),
      refused = { ...defaults, feedMode: 4, diameter: 300, frequencyGHz: 4 };
    list.push({ ...list[0], id: 'CCCC-CCCC', name: 'Refused', code: encodeConfig(configOf(refused)) });
    p.w.localStorage.setItem(key, JSON.stringify(list));
    await p.start('dish');
    await p.choose('start', option('Refused'));
    assert.notEqual(p.problem(), '');
    assert.equal(p.$('feedMode').value, '4');
    assert.equal(shown(), 'Refused');
  },
  // The printer stays the person's own, whatever is loaded.
  async printer(p) {
    const { configOf, encodeConfig } = await import('../src/core/config.js'),
      { defaults } = await import('../src/core/params.js'),
      stored = () => JSON.parse(p.w.localStorage.getItem('petal.printer')),
      base = p.id(),
      bed = () => ['bedX', 'bedY', 'bedZ'].map((k) => p.$(k).value).join();
    await p.choose('bedPreset', '325,320,325');
    p.valid();
    assert.equal(bed(), '325,320,325');
    assert.equal(p.$('bedPreset').selectedOptions[0].textContent, 'Bambu Lab H2D');
    assert(p.$('bedX').closest('.triple').hidden, 'a known printer needs no numbers');
    // nor while the dish is updated or refused
    p.type('diameter', 420);
    assert(p.$('bedX').closest('.triple').hidden);
    await wait(300);
    assert(p.$('bedX').closest('.triple').hidden);
    await p.settle();
    await p.set('diameter', 5000);
    assert.notEqual(p.problem(), '');
    assert(p.$('bedX').closest('.triple').hidden);
    await p.start('dish');
    assert.equal(bed(), '325,320,325', 'starting over keeps the printer');
    await p.choose('bedPreset', '220,220,250');
    assert.equal(p.id(), base);
    await p.choose('bedPreset', 'custom');
    assert(!p.$('bedX').closest('.triple').hidden);
    p.type('diameter', 420);
    assert(!p.$('bedX').closest('.triple').hidden, 'another size stays open');
    await p.settle();
    assert(!p.$('bedX').closest('.triple').hidden);
    await p.set('diameter', 400);
    const code = encodeConfig(configOf({ ...defaults, bedX: 300, bedY: 310, bedZ: 330, filament: 2 }));
    p.w.location.hash = '#' + code;
    await p.settle();
    p.valid();
    assert.equal(bed(), '300,310,330');
    assert.match(p.message(), /set for a 300 × 310 × 330 mm printer; yours is 220 × 220 × 250 mm/);
    assert.deepEqual(stored(), [220, 220, 250]);
    assert.equal(p.code(), code);
    await p.start('dish');
    assert.equal(bed(), '220,220,250');
    assert.equal(p.id(), base);
  },
  async plates(p) {
    const { readConfig } = await import('../src/core/config.js'),
      base = p.id(),
      before = p.w.location.hash,
      count = () => Number(p.text('figure-plates')),
      moved = () => readConfig(p.code()).pl;
    // the Printing step shows the plates, and gives the view back
    const view = () => p.d.querySelector('[data-view][aria-pressed=true]').dataset.view;
    p.tab('printing');
    assert.equal(view(), 'layout');
    await wait(100);
    const labels = [...p.$('plate-labels').children],
      n = count();
    assert.equal(labels.length, n + 1);
    assert.match(labels[0].textContent, /^Plate 1\d+ parts?, .*mm tall$/);
    assert(labels.at(-1).classList.contains('new'));
    for (const l of labels) assert.match(l.style.left + l.style.top, /^(-?\d+(\.\d+)?px){2}$/);
    assert(parseFloat(labels[0].style.left) < parseFloat(labels[1].style.left));
    assert.equal(p.all('.plates tbody tr').length, n);
    p.tab('dish');
    assert.equal(view(), 'assembled');
    await wait(60);
    assert.equal(p.$('plate-labels').children.length, 0);
    p.d.querySelector('[data-view=layout]').click();
    p.tab('printing');
    p.tab('dish');
    assert.equal(view(), 'layout', 'a view the person picked stays');
    // moving a part by numbers makes another design; packing again goes back
    p.tab('printing');
    const field = (k) => p.d.querySelector(`[data-place=${k}]`),
      send = async () => {
        p.click('apply-plates');
        await wait(50);
        for (let i = 0; i < 100 && /Checking/.test(p.text('plate-status')); i++) await wait(50);
      };
    assert.equal(moved(), undefined);
    field('x').value = '999';
    await send();
    assert.match(p.text('plate-status'), /outside/);
    assert.equal(p.id(), base, 'a place that does not work changes nothing');
    field('x').value = field('x').defaultValue;
    await p.set('plateGap', 6);
    p.$('plate-copy').value = [...p.$('plate-copy').options].at(-1).value;
    p.fire(p.$('plate-copy'), 'change');
    field('plate').value = String(n + 1);
    await send();
    assert.match(p.text('plate-status'), /moved\.$|^$/, p.text('plate-status'));
    assert.notEqual(p.id(), base);
    assert(moved().length > 1);
    assert.equal(p.w.location.hash, '#' + p.code());
    const byHand = p.id(),
      place = () => ['plate', 'x', 'y', 'yaw'].map((k) => field(k).value).join(),
      moving = p.$('plate-copy').value,
      choose = (copy) => {
        p.$('plate-copy').value = copy;
        p.fire(p.$('plate-copy'), 'change');
      },
      table = (q) => q.all('.plates tbody tr').map((r) => r.textContent),
      again = open('#' + p.code());
    await again.ready();
    assert.deepEqual(table(p), table(again), 'weights, times and heights are those of the plates as they are now');
    again.close();
    p.click('undo');
    await p.settle();
    assert.equal(p.id(), base, 'a move can be undone');
    assert.equal(p.text('plate-status'), '', 'the note on the move goes with it');
    assert.equal(moved(), undefined);
    p.click('redo');
    await p.settle();
    assert.equal(p.id(), byHand, 'and made again');
    field('yaw').value = String(Number(field('yaw').value) + 180);
    await send();
    assert.match(p.text('plate-status'), /moved\.$/);
    field('x').value = '999';
    await send();
    assert.match(p.text('plate-status'), /outside/);
    p.click('auto-plates');
    for (let i = 0; i < 100 && p.id() !== base; i++) await wait(50);
    assert.equal(p.id(), base);
    const packed = place();
    choose(p.$('plate-copy').options[0].value);
    assert.notEqual(p.$('plate-copy').value, moving);
    field('x').value = '33';
    field('plate').value = '9';
    p.all('#parts .part-row')
      .find((b) => b.dataset.id === moving.split(':')[0])
      .click();
    assert.equal(p.$('plate-copy').value, moving);
    const clicked = place();
    choose(p.$('plate-copy').options[0].value);
    choose(moving);
    assert.equal(packed, place(), 'packed again, the numbers are those of its new place');
    assert.equal(clicked, place(), 'numbers typed for one part stay out of the next one');
    assert.equal(p.text('plate-status'), '');
    assert.equal(p.w.location.hash, before);
    assert.equal(count(), n);
    await p.set('packPlates', 0);
    p.valid();
    assert.equal(p.all('.plates').length, 0);
  },
  // A click on the model selects the part under it, in any view; the single STL is named like the kit's.
  async model(p) {
    const canvas = p.$('canvas'),
      click = (x, y) => {
        for (const type of ['pointerdown', 'pointerup'])
          canvas.dispatchEvent(Object.assign(new p.w.Event(type), { pointerId: 1, clientX: x, clientY: y, button: 0 }));
      },
      picked = () => p.all('#parts .part-row').find((b) => b.getAttribute('aria-pressed') === 'true');
    click(400, 300);
    assert(picked(), 'a click on the dish selects a part');
    assert.match(p.d.querySelector('.part-detail').textContent, /Size.*Weight/);
    p.click('export-part');
    await wait(200);
    assert.match(p.downloads[0].name, new RegExp(`^PETAL-400mm-${p.id()}-${picked().dataset.id}_qty-\\d+\\.stl$`));
    assert.equal(p.text('export-status'), `${p.downloads[0].name} is in your downloads.`);
    click(4, 4);
    assert(!picked(), 'a click on empty space clears the selection');
    p.d.querySelector('[data-view=exploded]').click();
    await wait(50);
    assert(!p.$('explosion-control').hidden);
    for (let i = 0; i < 35 && !picked(); i++) click(100 * (1 + (i % 7)), 100 * (1 + Math.floor(i / 7)));
    assert(picked(), 'the exploded view selects too');
    p.click('show-size');
    p.click('show-signal');
    assert.equal(p.$('show-size').getAttribute('aria-pressed'), 'true');
    p.click('export-pdf');
    for (let i = 0; i < 200 && p.downloads.length < 2; i++) await wait(50);
    const pdf = p.downloads[1];
    assert.match(pdf.name, /^PETAL-400mm-[0-9A-Z]{4}-[0-9A-Z]{4}-assembly\.pdf$/);
    assert.equal(pdf.blob.type, 'application/pdf');
    assert.equal(
      Buffer.from(await pdf.blob.arrayBuffer())
        .subarray(0, 5)
        .toString(),
      '%PDF-',
    );
    p.click('help-open');
    assert(p.$('help').open);
  },
  // "Largest dish on N plates": the answer is offered, not forced, and one about other settings is dropped.
  async largest(p) {
    await p.set('resolution', 10); // it builds many dishes
    await p.set('rimSupport', 0);
    p.$('plateBudget').value = '3';
    p.click('fit-plates');
    assert.equal(p.text('fit-plates'), 'Stop');
    for (let i = 0; i < 400 && p.text('fit-plates') === 'Stop'; i++) await wait(100);
    assert.match(p.text('fit-status'), /^\d+ mm: \d+ petals.* on [1-3] plates?\.$/);
    assert.equal(p.$('diameter').value, '400');
    p.click('use-largest');
    await p.settle();
    p.valid();
    assert(Number(p.$('diameter').value) >= 400, 'the 400 mm dish fits three plates, so the answer is at least that');
    assert(Number(p.text('figure-plates')) <= 3);
    // too few plates for any dish: it says so and offers nothing
    await p.set('rimSupport', 0);
    p.$('plateBudget').value = '2';
    p.click('fit-plates');
    for (let i = 0; i < 400 && p.text('fit-plates') === 'Stop'; i++) await wait(100);
    assert.match(p.text('fit-status'), /^No dish of 260 mm or more fits 2 plates/);
    assert.equal(p.d.getElementById('use-largest'), null);
    await p.start('dish');
    p.$('plateBudget').value = '4';
    p.click('fit-plates');
    p.$('margin').value = '9';
    p.fire(p.$('margin'), 'input');
    for (let i = 0; i < 400 && p.text('fit-plates') === 'Stop'; i++) await wait(100);
    assert.match(p.text('fit-status'), /settings changed.*Find again/);
    await p.settle();
    p.valid();
    assert.equal(p.$('diameter').value, '400');
  },
  // An answer goes away with the settings it was about, also when they do not change in the form's own fields.
  async answers(p) {
    const find = async () => {
        p.$('plateBudget').value = '1';
        await p.press('fit-plates');
        for (let i = 0; i < 400 && p.text('fit-plates') === 'Stop'; i++) await wait(100);
        assert.match(p.text('fit-status'), /^\d+ mm: /);
        assert(p.$('use-largest'));
      },
      gone = (why) => {
        assert.equal(p.text('fit-status'), '', why);
        assert.equal(p.d.getElementById('use-largest'), null, why);
      };
    await p.set('resolution', 10); // it builds many dishes
    await p.set('rimSupport', 0);
    await p.choose('bedPreset', '325,320,325');
    await find();
    await p.choose('bedPreset', '350,350,350');
    gone('another printer');
    await find();
    p.click('undo');
    await p.settle();
    gone('undo');
    await find();
    await p.start('portable');
    gone('another start');
    p.click('undo');
    await p.settle();
    // the button that takes the answer is gone afterwards
    await find();
    await p.press('use-largest');
    p.valid();
    assert.equal(p.focus(), 'fit-plates');
    // Stopping gives up the search, not a change that waits for it. Without workers a search cannot be interrupted, only
    // called off before its turn: so everything here happens at once.
    const sent = async () => {
      for (let i = 0; i < 20; i++) await null;
    };
    p.click('fit-plates');
    await sent();
    p.type('thickness', 3);
    p.fire(p.$('thickness'), 'change');
    await sent();
    p.click('fit-plates');
    await sent();
    assert.equal(p.text('fit-status'), 'Stopped.');
    await p.settle();
    p.valid();
    assert.equal(await resolved(p, 'thickness'), 3);
  },
  // The tools a browser agent may use go through the same form.
  async agent() {
    const tools = {},
      p = open('', { modelContext: { registerTool: async (t) => (tools[t.name] = t) } });
    await p.ready();
    const done = await tools.configure_dish_geometry.execute({ diameter: 450, seamJoint: 0 });
    assert.equal(done.diameter, 450);
    await p.settle();
    p.valid();
    assert.equal(p.$('diameter').value, '450');
    assert.equal(p.$('seamJoint').value, '0');
    assert(await tools.inspect_dish_geometry.execute({}));
    await assert.rejects(tools.configure_dish_geometry.execute({ nonsense: 1 }), /Unknown setting/);
    p.close();
  },
};
// A setting as the page's own address has it.
async function resolved(p, key) {
  const { readConfig, resolveConfig } = await import('../src/core/config.js');
  return resolveConfig(readConfig(p.code())).params[key];
}

async function run(names) {
  for (const name of names) {
    const own = SECTIONS[name].length > 0,
      p = own ? open() : null,
      since = Date.now();
    try {
      await p?.ready();
      await SECTIONS[name](p);
      if (p) assert.deepEqual(p.errors, []);
      console.log(`PASS ${name} (${((Date.now() - since) / 1000).toFixed(1)} s)`);
    } catch (e) {
      console.error(`FAIL ${name}`, e);
      process.exitCode = 1;
    }
    p?.close();
  }
}
const asked = process.argv.slice(2);
if (asked.length) run(asked).then(() => setTimeout(() => process.exit(), 50));
else {
  const queue = Object.keys(SECTIONS),
    next = () => {
      const name = queue.shift();
      if (name)
        fork(__filename, [name]).on('exit', (code) => {
          if (code) process.exitCode = 1;
          next();
        });
    };
  for (let i = 0; i < 3; i++) next();
}
