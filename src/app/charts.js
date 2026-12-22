// The page's drawings of a design: its cross-section with the signal's path, gain against frequency, and what the mount
// has to hold. SVG and HTML as text or elements; colors come from the page's tokens.
import { gainAt } from '../feed/rf.js';
import { rayAt, secondReflector } from './signal-path.js';
import { el } from './dom.js';

// Cross-section: the dish, the second reflector if there is one, the path of four rays and the focus.
export function crossSection(m) {
  const R = m.p.diameter / 2,
    f = m.focal,
    mirrorAt = secondReflector(m.feed),
    second = m.feed?.bowl?.profile ?? m.feed?.secondary?.profile,
    disc = m.feed?.disc,
    tops = [f, disc?.faceZ ?? 0, ...(second ?? []).map((q) => q[1])],
    top = Math.max(...tops) + 0.12 * R,
    fz = mirrorAt?.feed ?? f,
    bottom = Math.min(0, fz) - 0.04 * R,
    rays = [-0.94, -0.55, 0.55, 0.94].map((k) => rayAt(k * R, f, mirrorAt, top)),
    W = 280,
    H = 112,
    scale = Math.min((W - 100) / (2 * R), H / (top - bottom)),
    X = (x) => +(W / 2 + x * scale).toFixed(1),
    Y = (z) => +(H - (z - bottom) * scale).toFixed(1),
    line = (pts) => pts.map(([x, z], i) => `${i ? 'L' : 'M'}${X(x)} ${Y(z)}`).join(''),
    dish = Array.from({ length: 41 }, (_, i) => {
      const x = -R + (R * i) / 20;
      return [x, (x * x) / (4 * f)];
    });
  const mirror = second
    ? line([...[...second].reverse().map(([r, z]) => [-r, z]), ...second])
    : disc
      ? line([
          [-disc.radius, disc.faceZ],
          [disc.radius, disc.faceZ],
        ])
      : '';
  return `<svg class="section" viewBox="0 0 ${W} ${H + 4}" role="img" aria-label="Cross-section: focus ${Math.round(f)} mm in front of the dish">${rays
    .map((r) => `<path class="ray" d="${line(r)}"/>`)
    .join(
      '',
    )}<path class="dish" d="${line(dish)}"/>${mirror ? `<path class="mirror" d="${mirror}"/>` : ''}<circle class="focus" cx="${X(0)}" cy="${Y(fz)}" r="3.5"/><text x="${X(R) + 4}" y="${Y(R ** 2 / (4 * f)) + 4}">${Math.round(m.depth)} mm</text></svg>`;
}

// Estimated gain from half to one and a half times the design's frequency.
export function gainChart(m) {
  const GHz = m.p.frequencyGHz;
  if (!(GHz > 0)) return '';
  const points = Array.from({ length: 41 }, (_, i) => {
    const f = GHz * (0.5 + i / 40);
    return [f, gainAt(m.p, f, m.feed)];
  }).filter(([, g]) => g !== null && Number.isFinite(g));
  if (points.length < 3) return '';
  const W = 280,
    H = 84,
    pad = 16,
    lo = Math.floor(Math.min(...points.map((q) => q[1])) - 1),
    hi = Math.ceil(Math.max(...points.map((q) => q[1])) + 1),
    X = (f) => +(4 + ((f / GHz - 0.5) * (W - 8)) / 1).toFixed(1),
    Y = (g) => +(H - pad - ((g - lo) / (hi - lo)) * (H - pad - 14)).toFixed(1),
    here = gainAt(m.p, GHz, m.feed),
    short = (f) => String(+f.toFixed(1));
  return `<svg class="gain" viewBox="0 0 ${W} ${H}" role="img" aria-label="Estimated gain from ${short(GHz * 0.5)} to ${short(GHz * 1.5)} GHz; ${here?.toFixed(0)} dBi at ${GHz} GHz"><path class="axis" d="M4 ${H - pad}H${W - 4}"/><path class="line" d="${points.map(([f, g], i) => `${i ? 'L' : 'M'}${X(f)} ${Y(g)}`).join('')}"/>${here === null ? '' : `<path class="drop" d="M${X(GHz)} ${Y(here)}V${H - pad}"/><circle cx="${X(GHz)}" cy="${Y(here)}" r="4"/><text class="value" x="${X(GHz)}" y="${Y(here) - 8}" text-anchor="middle">${here.toFixed(0)} dBi</text>`}<text x="4" y="${H - 3}">${short(GHz * 0.5)}</text><text x="${X(GHz)}" y="${H - 3}" text-anchor="middle">${short(GHz)} GHz</text><text x="${W - 4}" y="${H - 3}" text-anchor="end">${short(GHz * 1.5)}</text></svg>`;
}

// What turns the dish about its elevation axis, against what the drive or clamp holds.
export function loadChart(bars) {
  if (!bars) return null;
  const share = (x) => `${((100 * x) / bars.max).toFixed(1)}%`;
  const chart = el(
    'div',
    { class: 'loads', role: 'img' },
    bars.rows.map(({ name, parts }) => {
      const total = parts.reduce((a, b) => a + b, 0);
      const track = el(
        'span',
        { class: 'track' },
        parts.map((x, i) => {
          const s = el('i', { class: total > bars.hold ? 'over' : i ? 'wind' : 'weight' });
          s.style.width = share(x);
          return s;
        }),
      );
      return el('div', {}, el('span', { class: 'bar-name' }, name), track, el('b', {}, total.toFixed(1)));
    }),
    el(
      'div',
      { class: 'limit' },
      el('span', { class: 'bar-name' }, 'Holds'),
      el('span', { class: 'track' }),
      el('b', {}, `${bars.hold.toFixed(1)} N·m`),
    ),
  );
  chart.style.setProperty('--limit', share(bars.hold));
  chart.setAttribute(
    'aria-label',
    `Turning moment on the elevation axis: ${bars.rows.map((r) => `${r.name} ${r.parts.reduce((a, b) => a + b, 0).toFixed(1)}`).join(', ')}; the mount holds ${bars.hold.toFixed(1)} newton meters`,
  );
  return chart;
}

// The polarizer's mark as a dial: the three detents, the one to set filled in.
export function dial(mark) {
  if (!mark) return null;
  const marks = ['LH', 'LIN', 'RH'];
  return el(
    'div',
    { class: 'dial', role: 'img', 'aria-label': `Set the disc or cartridge to ${mark}` },
    el('span', { class: 'dial-name' }, 'Set the mark to'),
    el(
      'span',
      { class: 'dial-marks' },
      marks.map((x) => el('b', { class: x === mark && 'on' }, x)),
    ),
  );
}
