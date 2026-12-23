// Settings from the form's values. Pure, so a page can use it whatever its controls are.
import { defaults, isAllowed, applies } from '../core/params.js';
//   values   what the controls hold, by setting (NaN for an empty one); a setting without a control is left out
//   kept     a valid value for every setting: the design on screen
//   extras   what else the model takes (connections, printSelection)
//   offered  whether the page offers the setting for this design. A closed tab still offers its settings.
// A value the setting does not accept blocks the build, wherever its control is. Only a setting that does not apply to
// this design goes back to its kept value; `restored` names those, for the page to write into their controls.
export function settingsFrom(values, kept, extras = {}, offered = () => true) {
  const p = { ...extras },
    restored = [];
  for (const k in defaults) p[k] = k in values ? values[k] : kept[k];
  const raw = { ...p };
  for (const k in values)
    if (!isAllowed(k, values[k]) && (!offered(k) || !applies(k, raw))) {
      p[k] = kept[k];
      restored.push(k);
    }
  return { p, restored };
}
