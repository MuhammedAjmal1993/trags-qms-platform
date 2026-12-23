// One guard for unsaved entries: links, the Back button and gesture, and closing the tab all ask first.
type Ask = (leave: () => void) => void;
let ask: Ask | null = null, at = 0, skip = false;
const idx = () => Number(window.history.state?.idx ?? 0);

/** Set by the open form while it holds unsaved entries, and cleared with null. */
export function setUnsaved(f: Ask | null) { if (f && !ask) at = idx(); ask = f; }
/** Runs a move now, or after the person has agreed to lose the entries. */
export function leaveOr(run: () => void) { if (ask) ask(() => { ask = null; run(); }); else run(); }

// This file is loaded before the router starts, so its listener hears "Back" first.
window.addEventListener('popstate', (e) => {
  if (skip) { skip = false; e.stopImmediatePropagation(); return; }
  const by = idx() - at;
  if (!ask || !by) return;
  e.stopImmediatePropagation();
  skip = true; window.history.go(-by);
  ask(() => { ask = null; window.history.go(by); });
});
window.addEventListener('beforeunload', (e) => { if (ask) e.preventDefault(); });
