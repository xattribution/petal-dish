const fs = require('fs'),
  assert = require('assert/strict'),
  { JSDOM, VirtualConsole } = require('jsdom');
const errors = [],
  vc = new VirtualConsole();
vc.on('jsdomError', (e) => errors.push(e.message));
vc.on('error', (e) => errors.push(String(e)));
const dom = new JSDOM(fs.readFileSync('dist/petal-5.3-offline.html', 'utf8'), {
  runScripts: 'dangerously',
  pretendToBeVisual: true,
  url: 'file:///petal-5.3-offline.html',
  virtualConsole: vc,
  beforeParse(w) {
    w.__downloads = [];
    w.URL.createObjectURL = (blob) => {
      w.__lastBlob = blob;
      return 'blob:test';
    };
    w.URL.revokeObjectURL = () => {};
    w.HTMLAnchorElement.prototype.click = function () {
      w.__downloads.push({ name: this.download, blob: w.__lastBlob });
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
      value: {
        writeText: async (t) => {
          w.__clip = t;
        },
      },
    });
    w.TextEncoder = TextEncoder;
    w.TextDecoder = TextDecoder;
    w.WebAssembly = WebAssembly;
    w.matchMedia = () => ({ matches: false, addEventListener() {} });
    const gl = new Proxy(
      {
        getShaderParameter: () => true,
        getProgramParameter: () => true,
        getUniformLocation: (_, name) => name,
        getAttribLocation: () => 0,
      },
      { get: (o, k) => o[k] ?? (() => ({})) },
    );
    w.HTMLCanvasElement.prototype.getContext = () => gl;
    w.HTMLCanvasElement.prototype.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      right: 800,
      bottom: 600,
      width: 800,
      height: 600,
      x: 0,
      y: 0,
    });
    w.HTMLCanvasElement.prototype.setPointerCapture = () => {};
    w.ResizeObserver = class {
      observe() {}
    };
    w.confirm = () => true;
    w.HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    w.HTMLDialogElement.prototype.close = function () {
      this.open = false;
      this.dispatchEvent(new w.Event('close'));
    };
  },
});
const w = dom.window,
  d = w.document,
  wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  for (let i = 0; i < 100 && !d.body.dataset.ready && !errors.length; i++) await wait(100);
  assert.equal(errors.length, 0, errors.join('\n'));
  assert(d.body.dataset.ready);
  assert.equal(d.getElementById('app-version').textContent, '5.3');
  assert(d.getElementById('build-info').textContent.startsWith('5.3 · '));
  const change = async (id, value) => {
    const x = d.getElementById(id);
    x.value = String(value);
    x.dispatchEvent(new w.Event('input', { bubbles: true }));
    await wait(800);
  };
  const valid = () => assert(d.getElementById('error').hidden, d.getElementById('error').textContent);
  valid();
  assert(d.getElementById('count-stat').textContent.startsWith('7'));
  assert(!d.getElementById('jointStyle'));
  assert(!d.getElementById('supports'));
  assert(d.getElementById('packPlates').checked);
  await change('rearStyle', 1);
  valid();
  await change('clipDetent', 0.3);
  valid();
  await change('feedMode', 1);
  valid();
  assert(d.getElementById('feed-result').textContent.includes('rods'));
  const mmCut = d.getElementById('feed-result').textContent;
  await change('rodUnits', 'in');
  valid();
  assert.equal(Number(d.getElementById('rodDiameter').value), 0.25);
  assert.equal(d.getElementById('feed-result').textContent, mmCut);
  await change('rodDiameter', 0.3125);
  valid();
  assert(d.getElementById('feed-result').textContent.includes('Ø7.9375'));
  await change('rodUnits', 'mm');
  valid();
  assert.equal(Number(d.getElementById('rodDiameter').value), 7.9375);
  await change('rodDiameter', 6.35);
  await change('feedMode', 2);
  valid();
  await change('frequencyGHz', 20);
  valid();
  const cut = d.getElementById('feed-result').textContent;
  await change('frequencyGHz', 24);
  valid();
  assert.notEqual(cut, d.getElementById('feed-result').textContent);
  await change('frequencyGHz', 2.4);
  assert(!d.getElementById('error').hidden);
  assert(d.getElementById('export-all').disabled);
  d.getElementById('reset').click();
  await wait(800);
  valid();
  assert(d.getElementById('mount-style').textContent.includes('through'));
  await change('mountThrough', 0);
  valid();
  assert(d.getElementById('mount-style').textContent.includes('inserts'));
  assert(d.getElementById('hardware-type').textContent.includes('inserts'));
  await change('rootThrough', 1);
  valid();
  assert(!d.getElementById('root-seat-field').hidden);
  await change('rootSeat', 1);
  valid();
  await change('rootSeat', 0);
  valid();
  assert(d.getElementById('hardware-type').textContent.includes('M4 × 20'));
  await change('hubFlat', 0);
  valid();
  await change('seamJoint', 1);
  valid();
  assert(d.getElementById('hardware-type').textContent.includes('Snap-clip'));
  assert(!d.getElementById('clipFit').disabled && !d.getElementById('clipDetent').disabled);
  await change('seamJoint', 2);
  valid();
  assert(d.getElementById('staggerRings').checked);
  await change('seamBolt', 4);
  valid();
  assert(
    d.getElementById('hardware-type').textContent.includes('M4 × 20'),
    d.getElementById('hardware-type').textContent,
  );
  await change('seamJoint', 3);
  valid();
  assert(d.getElementById('clip-result').textContent.includes('lever sets'));
  assert(
    d.getElementById('clipFit').disabled &&
      d.getElementById('clipMaterial').disabled &&
      !d.getElementById('seamBolt').disabled,
  );
  assert(d.getElementById('hardware-type').textContent.includes('Seam levers'));
  assert([...d.querySelectorAll('#parts .part-row')].some((b) => b.dataset.id === 'seam-lever-spring'));
  await change('seamJoint', 1);
  valid();
  assert(d.getElementById('seamBolt').disabled);
  await change('seamBolt', 3);
  await change('seamJoint', 2);
  valid();
  await change('mountMode', 1);
  valid();
  assert(d.getElementById('mount-result').textContent.includes('Clearance below the base'));
  await change('elevation', 0);
  valid();
  assert(d.getElementById('mount-result').textContent.includes('the base'));
  assert([...d.querySelectorAll('#parts .part-row')].some((b) => b.dataset.id === 'mount-upright'));
  await change('mountBase', 0);
  valid();
  assert(d.getElementById('mount-result').textContent.includes('yoke plate'));
  assert(!d.getElementById('stand-seat-field').hidden && d.getElementById('nut-seat-field').hidden);
  await change('standSeat', 1);
  valid();
  await change('standSeat', 0);
  valid();
  assert(![...d.querySelectorAll('#parts .part-row')].some((b) => b.dataset.id === 'mount-base'));
  await change('mountArcLock', 1);
  valid();
  await change('mountBase', 1);
  await change('mountArcLock', 0);
  valid();
  await change('mountSides', 2);
  valid();
  assert(
    [...d.querySelectorAll('#parts .part-row')].some((b) => b.dataset.id === 'mount-cheek-left'),
    'both sides adds the left arms',
  );
  await change('mountSides', 1);
  valid();
  await change('mountSides', 0);
  valid();
  await change('mountBase', 2);
  valid();
  assert(!d.getElementById('leg-settings').hidden);
  assert(d.getElementById('stand-fields').hidden);
  await change('nutSeat', 1);
  valid();
  assert(d.getElementById('mount-result').textContent.includes('Legs'));
  await change('nutSeat', 0);
  await change('legBolt', 6);
  valid();
  assert(d.getElementById('mount-result').textContent.includes('Legs'));
  await change('legBolt', 0);
  valid();
  assert(d.getElementById('mount-result').textContent.includes('Legs'));
  assert([...d.querySelectorAll('#parts .part-row')].some((b) => b.dataset.id === 'mount-base'));
  await change('legUnits', 'in');
  valid();
  assert.equal(Number(d.getElementById('legDiameter').value), Number((20 / 25.4).toPrecision(12)));
  await change('legUnits', 'mm');
  valid();
  assert.equal(Number(d.getElementById('legDiameter').value), 20);
  const legsAt20 = d.getElementById('mount-result').textContent;
  await change('legSplay-range', 28);
  valid();
  assert.equal(d.getElementById('legSplay').value, '28');
  assert.notEqual(d.getElementById('mount-result').textContent, legsAt20);
  await change('legSplay', 20);
  valid();
  assert.equal(d.getElementById('legSplay-range').value, '20');
  await change('mountBase', 1);
  valid();
  assert(d.getElementById('leg-settings').hidden);
  assert(!d.getElementById('stand-fields').hidden && d.getElementById('stand-seat-field').hidden);
  await change('headSeat', 1);
  valid();
  await change('headSeat', 0);
  await change('clampBolt', 10);
  valid();
  await change('jointBolt', 3);
  valid();
  await change('mountBolt', 5);
  valid();
  assert.equal(d.getElementById('mount-pattern').textContent, 'Mount pattern: 4 × M5 on a 60 mm bolt circle');
  await change('rootBolt', 3);
  valid();
  assert(
    /M3 × \d+ roots/.test(d.getElementById('hardware-type').textContent),
    d.getElementById('hardware-type').textContent,
  );
  await change('clampBolt', 8);
  await change('jointBolt', 4);
  await change('mountBolt', 4);
  await change('rootBolt', 4);
  valid();
  await change('segmentGoal', 1);
  valid();
  await change('segmentGoal', 0);
  valid();
  await change('hubFloat', 0.3);
  valid();
  await change('hubFloat', 0);
  valid();
  await change('feedMode', 3);
  assert(!d.getElementById('error').hidden && d.getElementById('error').textContent.includes('Flat'));
  await change('hubFlat', 1);
  await change('mountThrough', 1);
  valid();
  assert(!d.getElementById('mount-seat-field').hidden);
  await change('mountSeat', 1);
  valid();
  await change('mountSeat', 0);
  valid();
  assert(d.getElementById('feed-result').textContent.includes('Bowl Ø'));
  assert(
    !d.getElementById('collector-settings').hidden &&
      !d.getElementById('mast-field').hidden &&
      d.getElementById('secondary-settings').hidden &&
      !d.getElementById('prime-settings').hidden,
  );
  assert.equal(d.getElementById('sizing-label').textContent, 'Bowl sizing');
  assert(d.getElementById('profile').innerHTML.includes('F2'));
  await change('mastUnits', 'in');
  valid();
  assert.equal(Number(d.getElementById('mastDiameter').value), Number((16 / 25.4).toPrecision(12)));
  await change('mastUnits', 'mm');
  await change('autoSecondary', 0);
  valid();
  assert(!d.getElementById('bowl-field').hidden);
  assert(d.getElementById('feed-result').textContent.includes('Bowl Ø90'));
  await change('autoSecondary', 1);
  await change('feedMode', 0);
  await change('hubFlat', 0);
  await change('mountThrough', 0);
  valid();
  await change('clipDetent', 2);
  assert(!d.getElementById('error').hidden);
  assert(d.getElementById('export-all').disabled);
  await change('clipDetent', 0.3);
  valid();
  const copy = d.querySelector('#plate-rows fieldset'),
    plate = copy.querySelector('[data-key=plate]');
  plate.value = String(Number(d.getElementById('packing-result').textContent.split(' ')[0]) + 1);
  plate.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert(d.getElementById('export-all').disabled);
  d.getElementById('apply-plates').click();
  await wait(1500);
  assert(
    d.getElementById('plate-status').textContent.includes('applied'),
    d.getElementById('plate-status').textContent,
  );
  assert(!d.getElementById('export-all').disabled);
  const xx = d.querySelector('#plate-rows [data-key=x]');
  xx.value = '999';
  xx.dispatchEvent(new w.Event('input', { bubbles: true }));
  d.getElementById('apply-plates').click();
  await wait(1500);
  assert(
    d.getElementById('plate-status').textContent.includes('outside'),
    d.getElementById('plate-status').textContent,
  );
  assert(d.getElementById('export-all').disabled);
  d.getElementById('auto-plates').click();
  await wait(1500);
  assert(!d.getElementById('export-all').disabled);
  assert(
    /^\d+ plates?$/.test(d.getElementById('packing-result').textContent),
    d.getElementById('packing-result').textContent,
  );
  // a value left out of range in a field that does not apply falls back to the last valid one; errors name the field by its label
  await change('rearStyle', 0);
  await change('facetSize', 99);
  valid();
  await change('facetSize', 20);
  await change('diameter', 5000);
  assert(
    d.getElementById('error').textContent.startsWith('Dish diameter must be between 260 and 1200 mm.'),
    d.getElementById('error').textContent,
  );
  assert.equal(d.getElementById('diameter').getAttribute('aria-invalid'), 'true');
  assert(d.getElementById('view-error').textContent.includes('Dish diameter'));
  await change('diameter', 400);
  valid();
  // largest dish on a number of plates (default settings: no accessories; the rim support off, since it spreads the nested petals)
  d.getElementById('reset').click();
  await wait(1500);
  valid();
  d.getElementById('rimSupport').click();
  await wait(1500);
  valid();
  d.getElementById('plateBudget').value = '2';
  d.getElementById('fit-plates').click();
  for (let i = 0; i < 120 && !/mm · \d+ petals/.test(d.getElementById('fit-status').textContent); i++) await wait(500);
  assert(
    /mm · \d+ petals × \d+ rings? · [12] plates?$/.test(d.getElementById('fit-status').textContent),
    d.getElementById('fit-status').textContent,
  );
  await wait(2500);
  valid();
  assert(
    Number(d.getElementById('diameter').value) >= 400,
    'the default 400 mm dish fits two 220 mm plates, so the answer is at least that',
  );
  assert(Number(d.getElementById('packing-result').textContent.split(' ')[0]) <= 2);
  d.getElementById('reset').click();
  await wait(1500);
  valid();
  // printer presets
  const preset = d.getElementById('bedPreset');
  preset.value = '325,320,325';
  preset.dispatchEvent(new w.Event('change'));
  await wait(1500);
  valid();
  assert.deepEqual(
    ['bedX', 'bedY', 'bedZ'].map((k) => d.getElementById(k).value),
    ['325', '320', '325'],
  );
  assert.equal(preset.selectedOptions[0].textContent, 'Bambu Lab H2D · 325 × 320 × 325');
  d.getElementById('reset').click();
  await wait(1500);
  valid();
  assert.equal(d.getElementById('bedX').value, '325', 'reset keeps the printer');
  preset.value = '220,220,250';
  preset.dispatchEvent(new w.Event('change'));
  await wait(1500);
  valid();
  // seam method cards: the wedge-key card drives #seamJoint, the clip-fit inputs stay disabled and the keys join the parts
  {
    const cards = [...d.querySelectorAll('#seam-cards .connection-card')];
    assert.equal(cards.length, 5);
    assert(cards[4].textContent.includes('Wedge keys'));
    cards[4].click();
    await wait(800);
    for (let i = 0; i < 200 && d.getElementById('fit-badge').textContent === 'Updating…'; i++) await wait(100);
    await wait(300);
    valid();
    assert.equal(d.getElementById('seamJoint').value, '4');
    assert.equal(
      cards[4].isConnected
        ? cards[4].getAttribute('aria-checked')
        : d.querySelectorAll('#seam-cards .connection-card')[4].getAttribute('aria-checked'),
      'true',
    );
    for (const id of ['clipDetent', 'clipFit', 'clipAllowableStrain', 'clipMaterial'])
      assert(d.getElementById(id).disabled, id);
    assert(d.getElementById('seam-bolt-field').hidden);
    assert([...d.querySelectorAll('#parts .part-row')].some((b) => b.dataset.id === 'wedge-key-wedge'));
    assert(!d.querySelector('.accessory-toggle[data-for=wedge]').hidden);
    assert(
      d.getElementById('clip-result').textContent.includes('wedge keys'),
      d.getElementById('clip-result').textContent,
    );
    d.getElementById('reset').click();
    await wait(1500);
    valid();
    assert.equal(d.getElementById('seamJoint').value, '0');
  }
  // field tips describe their control and leave the tab order
  const tip = d.querySelector('label[for=thickness] .tip');
  assert.equal(tip.getAttribute('aria-hidden'), 'true');
  assert(!tip.hasAttribute('tabindex'));
  assert(d.getElementById('thickness').getAttribute('aria-describedby').split(' ').includes(tip.id));
  d.getElementById('export-pdf').click();
  await wait(2400);
  assert.equal(w.__downloads.length, 1);
  assert.match(w.__downloads[0].name, /^PETAL-400mm-[0-9A-Z]{4}-[0-9A-Z]{4}-assembly\.pdf$/);
  assert.equal(w.__downloads[0].blob.type, 'application/pdf');
  const buffer = await new Promise((resolve, reject) => {
    const reader = new w.FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsArrayBuffer(w.__downloads[0].blob);
  });
  assert.equal(new TextDecoder().decode(buffer.slice(0, 5)), '%PDF-');
  d.getElementById('reset').click();
  await wait(800);
  d.querySelector('[data-category=Connections]').click();
  assert(!d.getElementById('category-connections').hidden);
  d.getElementById('open-overrides').click();
  assert(d.getElementById('connections-editor').open);
  const scope = d.getElementById('connection-scope');
  scope.value = 'specific';
  scope.dispatchEvent(new w.Event('change'));
  const target = d.getElementById('connection-joint');
  target.value = 'root:0';
  target.dispatchEvent(new w.Event('change'));
  d.querySelectorAll('#connection-cards button')[1].click();
  await wait(800);
  valid();
  assert([...d.querySelectorAll('#parts .part-row')].some((b) => b.dataset.id.includes('variant')));
  d.getElementById('connections-editor').close();
  d.querySelector('[data-category=Accessories]').click();
  const include = d.querySelector('[data-accessory=feed]');
  include.checked = false;
  include.dispatchEvent(new w.Event('change'));
  await wait(800);
  valid();
  d.getElementById('guide-toggle').click();
  assert(d.getElementById('guide').open);
  assert(d.getElementById('guide-content').textContent.includes('PDF'));
  // Configuration codes: header ID, dialog, copy, save, load (code, list, file, link), bad codes and automatic rods.
  const settle = async () => {
    await wait(300);
    for (let i = 0; i < 200 && d.getElementById('fit-badge').textContent === 'Updating…'; i++) await wait(100);
    await wait(200);
  };
  const $ = (id) => d.getElementById(id),
    click = (id) => $(id).click(),
    idOf = () => $('config-toggle-id').textContent;
  d.getElementById('reset').click();
  await settle();
  valid();
  assert.match(idOf(), /^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/);
  assert(!$('config-toggle').disabled);
  const base = idOf();
  d.querySelector('[data-category=Accessories]').click();
  assert.equal($('feedLegs').value, '0');
  await change('feedMode', 1);
  await settle();
  valid();
  const rods = Number($('feed-result').textContent.match(/^(\d) rods/)[1]);
  const petals = Number($('model-title').textContent.match(/· (\d+) petals/)[1]);
  assert.equal(rods, petals % 4 ? 3 : 4);
  await change('feedMode', 0);
  d.querySelector('[data-category=Shape]').click();
  await change('diameter', 500);
  await change('mountMode', 1);
  await settle();
  valid();
  const first = idOf();
  assert.notEqual(first, base);
  assert(w.location.hash.startsWith('#P1.'));
  click('config-toggle');
  assert($('config-dialog').open);
  assert.equal($('config-id').textContent, first);
  const code = $('config-code').value;
  assert(code.startsWith('P1.') && code.length < 170, code);
  assert.equal(w.location.hash, '#' + code);
  click('copy-code');
  await wait(50);
  assert.equal(w.__clip, code);
  $('config-name').value = 'Test A';
  click('save-config');
  assert.equal($('config-list').children.length, 1);
  assert.equal($('config-list').children[0].getAttribute('aria-current'), 'true');
  assert($('config-status').textContent.includes('Saved'));
  await change('diameter', 450);
  await settle();
  assert.notEqual(idOf(), first);
  assert.equal($('config-list').children[0].getAttribute('aria-current'), null);
  $('config-input').value = 'hello';
  click('load-config');
  await wait(50);
  assert($('config-status').textContent.includes('Paste a PETAL code'), $('config-status').textContent);
  $('config-input').value = 'P1.AAAAAAAA';
  click('load-config');
  await wait(50);
  assert($('config-status').textContent.includes('damaged'), $('config-status').textContent);
  assert.equal(Number($('diameter').value), 450);
  $('config-input').value =
    'Here: https://example.invalid/petal/#' + code.slice(0, 20) + '\n' + code.slice(20) + ' thanks';
  click('load-config');
  await settle();
  assert(!$('config-dialog').open, $('config-status').textContent);
  assert.equal(Number($('diameter').value), 500);
  assert.equal($('mountMode').value, '1');
  assert.equal(idOf(), first);
  assert($('view-flash').textContent.includes('Loaded ' + first));
  await change('diameter', 420);
  await settle();
  click('config-toggle');
  $('config-list').querySelector('.config-load').click();
  await settle();
  assert.equal(Number($('diameter').value), 500);
  assert.equal(idOf(), first);
  click('config-toggle');
  w.__downloads.length = 0;
  click('export-config');
  assert(w.__downloads[0].name.endsWith('.json'), w.__downloads[0].name);
  const saved = JSON.parse(await w.__downloads[0].blob.text());
  assert.equal(saved.code, code);
  assert.equal(saved.id, first);
  assert.equal(saved.changed_settings.diameter, 500);
  await change('diameter', 410);
  await settle();
  const input = $('config-file');
  Object.defineProperty(input, 'files', {
    configurable: true,
    value: [new w.File([JSON.stringify(saved)], 'design.json', { type: 'application/json' })],
  });
  input.dispatchEvent(new w.Event('change'));
  await settle();
  assert.equal(Number($('diameter').value), 500);
  assert.equal(idOf(), first);
  await change('diameter', 430);
  await settle();
  w.location.hash = '#' + code;
  await settle();
  assert.equal(Number($('diameter').value), 500);
  assert.equal(idOf(), first);
  click('config-toggle');
  $('config-list').querySelector('.config-delete').click();
  assert.equal($('config-list').children.length, 0);
  $('config-dialog').close();
  d.getElementById('reset').click();
  await settle();
  assert.equal(idOf(), base);
  // Stiffeners: the frame band is on by default; depth shows only with a band, rib fields only with ribs.
  d.querySelector('[data-category=Shape]').click();
  assert.equal($('rimBand').value, '3');
  assert(!$('rim-fields').hidden);
  assert.equal($('rimLip').value, '1');
  assert($('rib-fields').hidden);
  assert($('ring-field').hidden);
  await change('ribs', 1);
  await settle();
  valid();
  assert(!$('rib-fields').hidden);
  assert($('ring-field').hidden);
  await change('ribs', 2);
  await settle();
  valid();
  assert($('rib-fields').hidden);
  assert(!$('ring-field').hidden);
  await change('ribs', 3);
  await settle();
  valid();
  assert(!$('rib-fields').hidden && !$('ring-field').hidden);
  await change('rimLip', 3);
  await settle();
  valid();
  await change('rimBand', 2);
  await settle();
  valid();
  await change('rimBand', 3);
  await settle();
  valid();
  await change('rimBand', 0);
  await settle();
  valid();
  assert($('rim-fields').hidden);
  d.getElementById('reset').click();
  await settle();
  assert.equal(idOf(), base);
  assert.equal($('rimBand').value, '3');
  assert($('rib-fields').hidden);
  d.querySelector('[data-category=Print]').click();
  assert($('rimSupport').checked);
  assert(!$('support-fields').hidden);
  $('rimSupport').click();
  await wait(800);
  await settle();
  valid();
  assert($('support-fields').hidden);
  assert($('supportWall').disabled && $('tinePitch').disabled);
  assert.notEqual(idOf(), base);
  $('rimSupport').click();
  await wait(800);
  await settle();
  valid();
  assert(!$('support-fields').hidden);
  assert.equal(idOf(), base);
  await change('tinePitch', 6);
  await settle();
  valid();
  assert.notEqual(idOf(), base);
  d.getElementById('reset').click();
  await settle();
  assert.equal(idOf(), base);
  // Typing passes through out-of-range values (5 on the way to 500) without an error; the field's change explains it,
  // outlines the field and shows it over the model too; a valid value clears all three.
  d.querySelector('[data-category=Shape]').click();
  {
    const dia = $('diameter');
    dia.focus();
    dia.value = '5';
    dia.dispatchEvent(new w.Event('input', { bubbles: true }));
    await wait(800);
    valid();
    assert(!dia.hasAttribute('aria-invalid'));
    assert($('view-error').hidden);
    assert.equal($('fit-badge').textContent, 'Waiting for input');
    assert($('export-all').disabled);
    dia.dispatchEvent(new w.Event('change', { bubbles: true }));
    await wait(100);
    assert(!$('error').hidden);
    assert($('error').textContent.startsWith('Dish diameter must be between 260 and 1200 mm.'), $('error').textContent);
    assert.equal(dia.getAttribute('aria-invalid'), 'true');
    assert(!$('view-error').hidden && $('view-error').textContent.includes('Dish diameter'));
    assert.equal($('view-error').querySelector('button').textContent, 'Show setting');
    dia.value = '400';
    dia.dispatchEvent(new w.Event('input', { bubbles: true }));
    await settle();
    valid();
    assert(!dia.hasAttribute('aria-invalid'));
    assert($('view-error').hidden);
    dia.blur();
  }
  // The stage shows the plate count and a readable title; the parts badge shows the plates instead of "Fits bed".
  {
    const n = Number($('packing-result').textContent.split(' ')[0]);
    assert(n >= 1);
    assert($('plates-stat').textContent.startsWith(n + ' 220 × 220'), $('plates-stat').textContent);
    assert.equal($('fit-badge').textContent, n + (n === 1 ? ' plate' : ' plates'));
    assert.equal($('model-title').textContent, '400 mm · 6 petals');
    assert.match($('count-stat').textContent, /^7 2 different$/);
    assert(!d.querySelector('.stage').hasAttribute('aria-busy'));
    // Plate numbers over the Plates view, the empty slot as "+ new plate", and a caption that explains the drag
    d.querySelector('[data-view=layout]').click();
    await wait(100);
    const labels = [...$('plate-labels').children];
    assert.equal(labels.length, n + 1);
    assert.equal(labels[0].querySelector('span').textContent, 'Plate 1');
    assert.match(labels[0].querySelector('small').textContent, /^\d+ parts?$/);
    assert.equal(labels.at(-1).querySelector('span').textContent, '+ new plate');
    assert(labels.at(-1).classList.contains('new'));
    for (const l of labels)
      assert(
        /^-?\d+(\.\d+)?px$/.test(l.style.left) && /^-?\d+(\.\d+)?px$/.test(l.style.top),
        l.style.left + ' ' + l.style.top,
      );
    assert(parseFloat(labels[0].style.left) < parseFloat(labels[1].style.left));
    assert($('view-caption').textContent.includes('drag a part onto another plate'), $('view-caption').textContent);
    d.querySelector('[data-view=assembled]').click();
    await wait(100);
    assert.equal($('plate-labels').children.length, 0);
  }
  // A click on the model selects the part under it (any view) and a click on empty space clears it; the single STL is
  // named like the kit's, with the size and ID tag.
  {
    const c = $('canvas'),
      ev = (type, x, y) => {
        const e = new w.Event(type);
        Object.assign(e, { pointerId: 1, clientX: x, clientY: y, button: 0 });
        c.dispatchEvent(e);
      },
      picked = () => [...d.querySelectorAll('#parts .part-row')].find((b) => b.getAttribute('aria-pressed') === 'true');
    ev('pointerdown', 400, 300);
    ev('pointerup', 400, 300);
    assert(picked(), 'a click on the dish selects a part');
    assert(!$('export-part').disabled);
    w.__downloads.length = 0;
    click('export-part');
    await wait(300);
    assert.match(
      w.__downloads[0].name,
      new RegExp('^PETAL-400mm-' + idOf() + '-' + picked().dataset.id + '_qty-\\d+\\.stl$'),
    );
    assert.equal($('export-status').textContent, 'Exported ' + w.__downloads[0].name + '.');
    ev('pointerdown', 4, 4);
    ev('pointerup', 4, 4);
    assert(!picked(), 'a click on empty space clears the selection');
    d.querySelector('[data-view=exploded]').click();
    await wait(50);
    for (const [x, y] of [
      [400, 300],
      [470, 300],
      [400, 370],
      [330, 300],
      [400, 230],
    ]) {
      ev('pointerdown', x, y);
      ev('pointerup', x, y);
      if (picked()) break;
    }
    assert(picked(), 'exploded view selects too');
    d.querySelector('[data-view=assembled]').click();
    ev('pointerdown', 4, 4);
    ev('pointerup', 4, 4);
  }
  // Tabs and seam cards: one tab stop each, arrow keys move and choose, and focus stays on the chosen card after the rebuild.
  {
    d.querySelector('[data-category=Shape]').click();
    assert.deepEqual(
      [...d.querySelectorAll('[role=tab]')].map((t) => t.tabIndex),
      [0, -1, -1, -1],
    );
    assert.equal($('category-shape').getAttribute('aria-labelledby'), 'tab-shape');
    assert($('bedPreset').closest('#category-shape'), 'the printer is on the first tab');
    const tab = $('tab-shape');
    tab.focus();
    tab.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    assert.equal(d.activeElement.id, 'tab-connections');
    assert(!$('category-connections').hidden);
    const cards = [...d.querySelectorAll('#seam-cards [role=radio]')];
    assert.deepEqual(
      cards.map((b) => b.tabIndex),
      [0, -1, -1, -1, -1],
    );
    cards[0].focus();
    cards[0].dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    assert.equal($('seamJoint').value, '1');
    await settle();
    valid();
    assert.equal(d.activeElement, cards[1], 'focus stays on the chosen card');
    assert.equal(cards[1].getAttribute('aria-checked'), 'true');
    assert.equal(cards[1].tabIndex, 0);
    cards[1].dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    await settle();
    valid();
    assert.equal($('seamJoint').value, '0');
  }
  // Joint overrides: on a one-ring dish the petal seam family is every seam, so it sets the default seam cards instead of
  // hiding them behind an override; a single-joint override shows the notice under the cards, which can clear it.
  {
    click('open-overrides');
    const scope = $('connection-scope');
    scope.value = 'radial';
    scope.dispatchEvent(new w.Event('change'));
    assert(!$('connection-inherit').hidden && $('connection-inherit').disabled);
    d.querySelectorAll('#connection-cards button')[1].click();
    await settle();
    valid();
    assert.equal($('seamJoint').value, '1');
    assert($('seam-overrides').hidden);
    assert.equal(d.querySelectorAll('#seam-cards [aria-checked=true]').length, 1);
    assert.equal(d.querySelectorAll('#seam-cards button')[1].getAttribute('aria-checked'), 'true');
    assert.equal($('connections-overview').textContent.split(' · ')[1], 'all use the defaults above');
    d.querySelectorAll('#connection-cards button')[0].click();
    await settle();
    valid();
    assert.equal($('seamJoint').value, '0');
    scope.value = 'root';
    scope.dispatchEvent(new w.Event('change'));
    assert($('connection-inherit').hidden, 'a whole hub family has no default to go back to');
    scope.value = 'specific';
    scope.dispatchEvent(new w.Event('change'));
    const joint = $('connection-joint');
    joint.value = [...joint.options].find((o) => o.value.startsWith('seam:')).value;
    joint.dispatchEvent(new w.Event('change'));
    d.querySelectorAll('#connection-cards button')[1].click();
    await settle();
    valid();
    assert(!$('connection-inherit').disabled);
    $('connections-editor').close();
    assert(!$('seam-overrides').hidden);
    assert.match($('seam-overrides-text').textContent, /^1 seam is set individually and ignores this default\.$/);
    click('seam-overrides-edit');
    assert($('connections-editor').open);
    assert.equal(scope.value, 'specific');
    $('connections-editor').close();
    click('seam-overrides-clear');
    await settle();
    valid();
    assert($('seam-overrides').hidden);
    assert.equal(idOf(), base);
  }
  // A clip override on one joint sets the clip mount's elevation floor even with bolted default seams; an f/D change keeps
  // joint overrides, and a new ring count drops the ones whose joint vanished (then rebuilds without them).
  {
    click('open-overrides');
    const scope = $('connection-scope'),
      joint = $('connection-joint');
    scope.value = 'specific';
    scope.dispatchEvent(new w.Event('change'));
    joint.value = [...joint.options].find((o) => o.value.startsWith('seam:')).value;
    joint.dispatchEvent(new w.Event('change'));
    d.querySelectorAll('#connection-cards button')[1].click();
    await settle();
    valid();
    $('connections-editor').close();
    assert.equal($('seamJoint').value, '0');
    assert.equal($('elevation').min, '-7.5');
    await change('fd', 0.45);
    await settle();
    valid();
    assert(!$('seam-overrides').hidden, 'f/D keeps joint overrides');
    await change('rows', 2);
    await settle();
    await settle();
    valid();
    assert($('seam-overrides').hidden, 'a new ring count drops overrides whose joint vanished');
    assert.equal($('elevation').min, '-10');
    assert.equal($('connections-overview').textContent.split(' · ')[1], 'all use the defaults above');
    d.getElementById('reset').click();
    await settle();
    valid();
    assert.equal(idOf(), base);
  }
  assert.equal(errors.length, 0, errors.join('\n'));
  console.log(
    'PASS embedded offline kernel, form generation, facets, feed frequency, validation (held while typing), reset, configuration codes, rim support, instructions, plate count and labels, click selection, roving focus, the seam override notice and joint override pruning. WebGL mocked.',
  );
  w.close();
})().catch((e) => {
  console.error(e);
  w.close();
  process.exitCode = 1;
});
