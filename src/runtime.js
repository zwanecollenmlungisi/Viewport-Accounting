// =====================================================================
// runtime.js — the ONLY cycle-breaker in the app.
// Registers the render callbacks so saveState / recordActivity can
// trigger re-renders without importing views.js (which would cycle).
// =====================================================================

let renderAllFn = null;
let renderAuditFn = null;

export function setRenderAll(fn) { renderAllFn = fn; }
export function setRenderAudit(fn) { renderAuditFn = fn; }

export function rerender() {
  if (renderAllFn) renderAllFn();
}

export function rerenderAudit() {
  if (renderAuditFn) renderAuditFn();
}
