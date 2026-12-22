// Line drawings for the choice cards and the navigation. Colors are CSS variables, so a selected card (solid accent) redraws
// them in its ink: --icon-line for what stays, --icon-hw for the part the choice is about, --icon-hw2 for a second part.
const svg = (body, box = '0 0 120 64') => `<svg viewBox="${box}" aria-hidden="true">${body}</svg>`;
const line = (d, w = 4) => `<path d="${d}" fill="none" stroke="var(--icon-line)" stroke-width="${w}"/>`;
const hw = (d, w = 5) => `<path d="${d}" fill="none" stroke="var(--icon-hw)" stroke-width="${w}"/>`;
const hw2 = (d, w = 5) => `<path d="${d}" fill="none" stroke="var(--icon-hw2)" stroke-width="${w}"/>`;
const solid = (d, v = '--icon-hw') => `<path d="${d}" fill="var(${v})"/>`;

const FLANGES = line('M12 43h96M38 43V20h18v23m8 0V20h18v23');
export const seamIcon = (method) =>
  svg(
    FLANGES +
      [
        hw('M24 30h72m-65-8v16m58-16v16', 6),
        hw2('M30 25V12h60v13', 8),
        hw('M24 30h72', 6) + hw2('M30 20V9h60v11', 6),
        hw2('M24 30h66l17-20M22 23v14', 7),
        hw('M30 30h52M30 22v16', 6) + solid('M84 23l24 3v8l-24 3z', '--icon-hw2'),
      ][method],
  );
export const hubIcon = (through) =>
  svg(
    line('M14 22h92M14 40h92') +
      (through ? hw('M60 10v44M50 10h20M50 54h20', 6) : hw('M60 40V24', 10) + hw2('M60 56V36', 4)),
  );
// Feeds: the dish from the side, opening upward.
const DISH = line('M12 14Q60 82 108 14');
const RODS = line('M24 27L52 13M96 27L68 13', 2);
export const feedIcon = (mode) =>
  svg(
    DISH +
      [
        '',
        RODS + solid('M52 6h16v14h-16z'),
        RODS + solid('M46 6h28v6h-28z') + line('M60 47V32', 3) + solid('M54 24h12v10h-12z', '--icon-hw2'),
        RODS + hw('M45 15Q60 -3 75 15', 5) + line('M60 47V32', 3) + solid('M54 26h12v9h-12z', '--icon-hw2'),
        '',
      ][mode === 2 ? 4 : mode === 4 ? 2 : mode] +
      (mode === 2 ? RODS + hw('M46 8Q60 22 74 8', 5) + solid('M54 46h12v12h-12z', '--icon-hw2') : ''),
  );
// Mount bases: a small dish on its pivot, and what stands under it.
const AIMED = line('M50 6Q46 42 84 40', 4) + line('M58 32V46', 5);
export const baseIcon = (base) =>
  svg(
    {
      none: line('M36 14Q60 58 84 14') + '',
      0:
        AIMED +
        hw('M42 48h32', 5) +
        `<path d="M58 52v12" stroke="var(--icon-line)" stroke-width="5" stroke-dasharray="3 3"/>`,
      1: AIMED + solid('M36 46h44v11h-44z'),
      2: AIMED + hw('M44 47h28', 6) + hw('M48 49L32 64M58 49V64M68 49L84 64', 4),
    }[base],
  );
export const driveIcon = (geared) =>
  svg(
    geared
      ? `<path d="M22 58A34 34 0 0 1 72 28" fill="none" stroke="var(--icon-line)" stroke-width="5" stroke-dasharray="5 3"/>` +
          hw('M88 60V22', 9) +
          line('M82 34l12 5M82 44l12 5M82 54l12 5', 2) +
          solid('M74 8h28v12h-28z')
      : line('M24 40a22 22 0 1 0 44 0a22 22 0 1 0 -44 0', 4) +
          solid('M38 40a8 8 0 1 0 16 0a8 8 0 1 0 -16 0') +
          solid('M60 34L98 14l6 12L62 44z'),
  );
// Navigation: 24 px outlines in the text color.
const nav = (body) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
export const NAV_ICONS = {
  dish: nav('<path d="M3 7q9 18 18 0M12 16v4M8 20h8"/>'),
  joints: nav('<path d="M8 4v16M16 4v16M4 12h16M4 9v6M20 9v6"/>'),
  feed: nav('<path d="M3 9q9 18 18 0M6 12l5-6M18 12l-5-6"/><rect x="9.5" y="3" width="5" height="4"/>'),
  mount: nav('<path d="M8 3q-1 9 10 9M11 10v6M5 20h12M7 16h8l1 4H6z"/>'),
  printing: nav('<path d="M4 3v18h16V3M4 7h16M12 7v3M10 10h4l-2 3z"/><path d="M8 18h8"/>'),
  undo: nav('<path d="M8 5L4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3"/>'),
  redo: nav('<path d="M16 5l4 4-4 4M20 9H10a6 6 0 0 0 0 12h3"/>'),
};
