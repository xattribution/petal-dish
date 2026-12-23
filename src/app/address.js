// The configuration code in the page's address. Pure.
// Returns the text to give readConfig (config.js), or '' when the fragment is not about a design. A fragment that was cut
// or garbled on the way still counts as a code, so readConfig can say that it is damaged.
export function codeInAddress(hash) {
  const raw = String(hash || '').replace(/^#/, '');
  let text = raw;
  try {
    text = decodeURIComponent(raw);
  } catch {} // a stray % sign
  return /(^|[^A-Za-z0-9])P\d+(\.|$)/i.test(text) ? text : '';
}
