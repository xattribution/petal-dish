// A refusal the person can act on: which setting to look at, and a value (or several) that would be accepted.
//   throw new SettingError('The hub front must be flat for this feed.', 'hubFlat', { hubFlat: 1 });
// field: the name in PARAMS (params.js) of the setting to change, or null when no single one is to blame.
// suggestion: {name: value, ...} to offer as a one-click fix, or null.
export class SettingError extends Error {
  constructor(message, field = null, suggestion = null) {
    super(message);
    this.name = 'SettingError';
    this.field = field;
    this.suggestion = suggestion;
  }
}
// Errors cross between the worker and the page as plain objects.
export const errorToData = (e) => ({
  error: e?.message || String(e),
  field: e?.field ?? null,
  suggestion: e?.suggestion ?? null,
});
export const errorFromData = ({ error, field, suggestion }) =>
  field || suggestion ? new SettingError(error, field, suggestion) : Error(error);
