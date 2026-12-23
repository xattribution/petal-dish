// Undo and redo for the design: a stack of its states as strings. Pure; the page says what a state holds. It pushes one
// when the person changes something, before it is built, so a change that is still being built or was refused is a step
// like any other. What the build makes of the state (joints dropped, plates packed again) replaces it.
//   const h = createHistory({ limit: 100, within: 1000 });
//   h.push(state, field, joins)   a change. field: the number that was typed or slid, null for anything else. Changes
//                                 of one number less than `within` ms apart are one step, so typing 450 or dragging a
//                                 slider is undone at once. joins: it belongs to the step before it, whatever it is
//   h.unfinished()                the present state is no design (half typed, refused): correcting that number is still
//                                 the same step, however late
//   h.replace(state)              the present state turned out like this
//   h.undo(), h.redo()            the state to go to, or null at either end
export function createHistory({ limit = 100, within = 1000, now = () => Date.now() } = {}) {
  let states = [],
    at = -1,
    last = null; // {field, time, open} of the push that made the present state, while it can still grow
  const move = (step) => {
    if (at + step < 0 || at + step >= states.length) return null;
    at += step;
    last = null;
    return states[at];
  };
  return {
    push(state, field = null, joins = false) {
      if (state === states[at]) return;
      const time = now(),
        same = field !== null && field === last?.field && (last.open || time - last.time < within),
        // the first state can still be made over by a step that belongs to it
        grows = joins ? at >= 0 : last && same;
      states = states.slice(0, grows ? at : at + 1);
      // typed back to where the step began: no step is left
      if (grows && states.at(-1) === state) last = null;
      else {
        states = [...states, state].slice(-limit);
        last = states.length > 1 ? { field, time } : null;
      }
      at = states.length - 1;
    },
    unfinished() {
      if (last) last.open = true;
    },
    replace(state) {
      if (at < 0) return;
      states[at] = state;
      if (last) last.open = false;
      // the change came to nothing
      if (states[at - 1] === state) {
        states.splice(at--, 1);
        last = null;
      }
    },
    undo: () => move(-1),
    redo: () => move(1),
    get canUndo() {
      return at > 0;
    },
    get canRedo() {
      return at < states.length - 1;
    },
    get current() {
      return states[at] ?? null;
    },
    clear() {
      states = [];
      at = -1;
      last = null;
    },
  };
}
