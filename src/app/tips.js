// Info tips: one floating bubble on the page, so a scrolling panel never clips it. Hover, focus or a tap shows it.
// A tip inside a field's label describes that field instead of joining its name: the control points at it with
// aria-describedby, the tip leaves the tab order, and keyboard focus on the control shows the bubble.
import { el } from './dom.js';
export const tip = (text) => (text ? el('span', { class: 'tip', tabindex: 0, 'data-tip': text, role: 'img' }) : null);
let count = 0;
export function wireTips(root = document) {
  for (const t of root.querySelectorAll('.tip:not([data-wired])')) {
    t.dataset.wired = '';
    t.setAttribute('aria-label', t.dataset.tip);
    const host = t.closest('[data-key]') || t.closest('label'),
      control = host?.querySelector('input:not([type=range]):not([hidden]),select:not([hidden]),[role=radiogroup]');
    if (!control) continue;
    t.id ||= `tip-${++count}`;
    control.setAttribute(
      'aria-describedby',
      [control.getAttribute('aria-describedby'), t.id].filter(Boolean).join(' '),
    );
    t.setAttribute('aria-hidden', 'true');
    t.removeAttribute('tabindex');
  }
}
export function setupTips() {
  wireTips();
  const bubble = el('div', { class: 'tip-bubble', role: 'tooltip', hidden: true });
  document.body.append(bubble);
  const tipOf = (e) => (e.target instanceof Element ? e.target.closest('.tip') : null);
  const tipFor = (node) => {
    const described = node instanceof Element && node.closest('[aria-describedby]'),
      id =
        described &&
        described
          .getAttribute('aria-describedby')
          .split(' ')
          .find((x) => x.startsWith('tip-'));
    return id ? document.getElementById(id) : null;
  };
  const show = (t, above = false) => {
    // an open dialog is above everything else on the page, so the bubble has to be inside it
    (t.closest('dialog') || document.body).append(bubble);
    bubble.textContent = t.dataset.tip;
    bubble.hidden = false;
    const r = t.getBoundingClientRect(),
      b = bubble.getBoundingClientRect();
    let y = above && r.top - b.height - 8 >= 8 ? r.top - b.height - 8 : r.bottom + 8;
    if (y + b.height > innerHeight - 8) y = r.top - b.height - 8;
    bubble.style.left = Math.min(innerWidth - b.width - 8, Math.max(8, r.left + r.width / 2 - b.width / 2)) + 'px';
    bubble.style.top = Math.max(8, y) + 'px';
  };
  const hide = () => (bubble.hidden = true);
  document.addEventListener('pointerover', (e) => {
    const t = tipOf(e);
    if (t && e.pointerType !== 'touch') show(t);
  });
  document.addEventListener('pointerout', (e) => {
    if (tipOf(e) && document.activeElement !== tipOf(e)) hide();
  });
  // Tabbing onto a described field shows its tip above the label, clear of the field itself.
  let keyboard = false;
  document.addEventListener(
    'keydown',
    (e) => (e.key === 'Tab' ? (keyboard = true) : e.key === 'Escape' && hide()),
    true,
  );
  document.addEventListener('pointerdown', () => (keyboard = false), true);
  document.addEventListener('focusin', (e) => {
    const own = tipOf(e),
      t = own || (keyboard && tipFor(e.target));
    if (t) show(t, !own);
    else hide();
  });
  document.addEventListener('focusout', (e) => {
    if (tipOf(e) || tipFor(e.target)) hide();
  });
  // A tap on a tip shows it instead of focusing the field or opening the section it sits in.
  let open = null;
  document.addEventListener('click', (e) => {
    const t = tipOf(e);
    if (t) {
      e.preventDefault();
      if (open === t && !bubble.hidden && e.pointerType === 'touch') hide();
      else show(t);
      open = t;
    } else if (!keyboard) hide();
  });
  document.addEventListener('scroll', hide, true);
}
