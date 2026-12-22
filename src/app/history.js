// Undo and redo for the design: a stack of configuration codes (encodeConfig in config.js). Pure; the page pushes the
// code of every design it shows and loads the code that undo() or redo() returns.
//   const h = createHistory({ limit: 100, within: 1000 });
//   h.push(code, field)   after each build; field names the setting that changed (null for a load, a reset, a drag)
//   h.undo(), h.redo()    the code to load, or null at either end. The build that follows pushes that same code, which
//                         changes nothing.
// Changes of one field less than `within` ms apart are one step, so typing 450 or dragging a slider is undone at once.
export function createHistory({ limit = 100, within = 1000, now = () => Date.now() } = {}) {
  let codes = [],
    at = -1,
    last = null; // {field, time} of the push that made the present entry, while it can still grow
  const move = (step) => {
    if (at + step < 0 || at + step >= codes.length) return null;
    at += step;
    last = null;
    return codes[at];
  };
  return {
    push(code, field = null) {
      if (code === codes[at]) return;
      const time = now(),
        grows = last && field !== null && field === last.field && time - last.time < within;
      codes = codes.slice(0, grows ? at : at + 1);
      // typed back to where the step began: no step is left
      if (grows && codes.at(-1) === code) last = null;
      else {
        codes = [...codes, code].slice(-limit);
        last = codes.length > 1 ? { field, time } : null;
      }
      at = codes.length - 1;
    },
    undo: () => move(-1),
    redo: () => move(1),
    get canUndo() {
      return at > 0;
    },
    get canRedo() {
      return at < codes.length - 1;
    },
    get current() {
      return codes[at] ?? null;
    },
    clear() {
      codes = [];
      at = -1;
      last = null;
    },
  };
}
