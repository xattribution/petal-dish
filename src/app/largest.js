// "How large a dish fits on N plates": runs the engine's search and offers its answer.
import { validate } from '../core/params.js';
import { el, fill, plural } from './dom.js';
//   search(params, plates, step)   the engine's search; step(text) reports progress
//   stop()                         give it up
//   settings()                     what the search is about
export function createLargest({ form, search, stop, settings, use, running }) {
  let busy = false;
  const count = el('input', {
      type: 'number',
      id: 'plateBudget',
      min: 1,
      max: 40,
      step: 1,
      value: '4',
      inputmode: 'numeric',
    }),
    go = el('button', { type: 'button', id: 'fit-plates' }, 'Find'),
    status = el('p', { class: 'status', id: 'fit-status', role: 'status' }),
    answer = el('div', { class: 'buttons' });
  fill(
    form.slots['largest-dish'],
    el(
      'div',
      { class: 'field row' },
      el('label', { class: 'name', for: 'plateBudget' }, 'Largest dish on'),
      el('span', { class: 'number' }, count, el('span', { class: 'unit' }, 'plates'), go),
    ),
    status,
    answer,
  );
  // What an answer is about; it goes away when any of it changes. The page calls forget() for changes that are not typed.
  const question = () => JSON.stringify([count.value, settings()]);
  let asked = '';
  const forget = () => {
    if (!busy && asked && asked !== question()) {
      asked = '';
      fill(answer);
      status.textContent = '';
    }
  };
  document.addEventListener('input', forget);
  go.onclick = async () => {
    if (busy) {
      stop();
      return;
    }
    const plates = Number(count.value);
    if (!Number.isInteger(plates) || plates < 1 || plates > 40) {
      status.textContent = 'Enter a number of plates from 1 to 40.';
      return;
    }
    let p;
    try {
      p = validate(settings());
    } catch (e) {
      status.textContent = e.message;
      return;
    }
    asked = question();
    const was = asked;
    busy = true;
    running(true);
    fill(answer);
    go.textContent = 'Stop';
    status.textContent = 'Searching.';
    try {
      const r = await search(p, plates, (text) => (status.textContent = text));
      if (question() !== was) {
        asked = question();
        status.textContent = 'The settings changed while this ran. Find again.';
        return;
      }
      status.textContent = `${r.diameter} mm: ${r.sectors} petals${r.rows > 1 ? ` in each of ${r.rows} rings` : ''} on ${plural(r.plates, 'plate')}.`;
      fill(
        answer,
        el(
          'button',
          {
            type: 'button',
            id: 'use-largest',
            onclick: () => {
              fill(answer);
              status.textContent = '';
              go.focus();
              use(r);
            },
          },
          `Use ${r.diameter} mm`,
        ),
      );
    } catch (e) {
      status.textContent = e.message;
    } finally {
      busy = false;
      running(false);
      go.textContent = 'Find';
    }
  };
  return { forget };
}
