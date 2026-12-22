// The dialog that shares, saves and loads a design as a configuration code (core/config.js).
import { VERSION, BUILD_ID } from '../core/version.js';
import { configId, readConfig } from '../core/config.js';
import { $, el, fill, download } from './dom.js';
import { savedDesigns, storeDesigns } from './saved.js';
const savedDate = (at) => {
  const d = new Date(at);
  if (Number.isNaN(+d)) return '';
  const year = d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' };
  return d.toLocaleDateString('en-US', { ...year, month: 'short', day: 'numeric' });
};
//   shown()   the design on screen, {cfg, id, code}, or null before the first one
//   title()   a name to offer for it
//   load(text) read and show a design; resolves to a note, or throws
//   listed()  the saved designs changed
export function createShare({ shown, title, load, listed }) {
  const dialog = $('share'),
    say = (text) => ($('config-status').textContent = text);
  function draw() {
    const now = shown();
    if (!now) return;
    $('config-id').textContent = now.id;
    $('config-app').textContent = 'PETAL ' + VERSION;
    $('config-code').value = now.code;
    // a page opened from a file has no address another device could open
    $('copy-link').hidden = location.protocol === 'file:';
    fill(
      $('config-list'),
      savedDesigns().map((entry) => {
        // The stored ID may be from a version that made IDs differently; the code says which design it is.
        let id = entry.id;
        try {
          id = configId(readConfig(entry.code));
        } catch {}
        return el(
          'li',
          { 'aria-current': id === now.id ? 'true' : null },
          el(
            'button',
            { type: 'button', class: 'load', onclick: () => read(entry.code) },
            el('span', {}, entry.name),
            el('small', {}, [id, savedDate(entry.at)].filter(Boolean).join(', ')),
          ),
          el(
            'button',
            {
              type: 'button',
              class: 'icon close',
              'aria-label': 'Delete ' + entry.name,
              onclick: () => {
                storeDesigns(savedDesigns().filter((x) => !(x.name === entry.name && x.at === entry.at)));
                draw();
                listed();
                say(`Deleted ${entry.name}.`);
              },
            },
            '×',
          ),
        );
      }),
    );
  }
  async function copy(text, what) {
    try {
      await navigator.clipboard.writeText(text);
      say(what + ' copied.');
    } catch {
      $('config-code').focus();
      $('config-code').select();
      say('This browser blocked copying. The code is selected; copy it with the keyboard.');
    }
  }
  async function read(text) {
    say('Loading.');
    try {
      await load(text);
      $('config-input').value = '';
      dialog.close();
    } catch (e) {
      say(e.message);
    }
  }
  $('share-open').onclick = () => {
    say('');
    draw();
    dialog.showModal();
  };
  $('copy-code').onclick = () => copy(shown().code, 'Code');
  $('copy-link').onclick = () => copy(location.href.split('#')[0] + '#' + shown().code, 'Link');
  $('load-config').onclick = () => read($('config-input').value);
  $('save-config').onclick = () => {
    const now = shown(),
      name = $('config-name').value.trim() || title(),
      others = savedDesigns().filter((x) => x.name !== name);
    const kept = storeDesigns([
      { name, id: now.id, code: now.code, app: VERSION, at: new Date().toISOString() },
      ...others,
    ]);
    if (!kept) {
      say('This browser is not keeping saved designs. Use Save file instead.');
      return;
    }
    $('config-name').value = '';
    draw();
    listed();
    say(`Saved ${name}.`);
  };
  $('config-name').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    $('save-config').click();
  });
  // The file carries the code (which loads it) and, for reading, the changed settings and any hand arrangement.
  $('export-config').onclick = () => {
    const now = shown(),
      name = $('config-name').value.trim() || now.id,
      c = now.cfg,
      file = name.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || now.id;
    const text = JSON.stringify(
      {
        petal_configuration: 1,
        name,
        id: now.id,
        app: VERSION,
        build: BUILD_ID,
        saved: new Date().toISOString(),
        code: now.code,
        changed_settings: c.p,
        ...(c.c ? { connections: c.c } : {}),
        ...(c.s ? { left_off_plates: c.s } : {}),
        ...(c.pl ? { plates: c.pl.map(([copyId, plate, x, y, yaw]) => ({ copy: copyId, plate, x, y, yaw })) } : {}),
      },
      null,
      2,
    );
    download(new Blob([text + '\n'], { type: 'application/json' }), `PETAL-${file}.json`);
    say('File saved.');
  };
  $('import-config').onclick = () => $('config-file').click();
  $('config-file').onchange = () => {
    const file = $('config-file').files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      $('config-file').value = '';
      read(String(reader.result));
    };
    reader.onerror = () => say('That file could not be read.');
    reader.readAsText(file);
  };
  return { redraw: () => dialog.open && draw() };
}
