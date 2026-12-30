// The design being edited, with undo/redo.
// change(fn) edits the design and records one undo step.
// begin() … end() wraps a drag or slider so the whole gesture is one undo step.

export function createStore(initial) {
  let design = structuredClone(initial);
  const undo = [], redo = [];
  const listeners = new Set();
  let gesture = null;
  const emit = (why) => listeners.forEach((fn) => fn(design, why));

  return {
    get design() { return design; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    change(fn, why = 'edit') {
      const before = gesture ? null : structuredClone(design);
      fn(design);
      if (before) {
        undo.push(before);
        if (undo.length > 200) undo.shift();
        redo.length = 0;
      }
      emit(why);
    },
    begin() { if (!gesture) gesture = structuredClone(design); },
    end() {
      if (!gesture) return;
      const before = gesture; gesture = null;
      if (JSON.stringify(before) !== JSON.stringify(design)) {
        undo.push(before);
        redo.length = 0;
      }
      emit('commit');
    },
    /** Swap in a whole new design (preset, load, random). */
    replace(next, why = 'replace') {
      undo.push(structuredClone(design));
      redo.length = 0;
      design = structuredClone(next);
      emit(why);
    },
    /** Load a design with no undo step (used once at start-up). */
    load(next) {
      design = structuredClone(next);
      emit('replace');
    },
    undo() {
      if (!undo.length) return;
      redo.push(structuredClone(design));
      design = undo.pop();
      emit('undo');
    },
    redo() {
      if (!redo.length) return;
      undo.push(structuredClone(design));
      design = redo.pop();
      emit('redo');
    },
    get canUndo() { return undo.length > 0; },
    get canRedo() { return redo.length > 0; },
  };
}
