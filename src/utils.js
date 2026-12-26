// =====================================================================
// utils.js — pure helpers + DOM helpers. No imports from own code.
// Side effect: injects print/toast CSS on first import.
// =====================================================================

export const $ = (s, r) => (r || document).querySelector(s);
export const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
export const uid = () => Math.random().toString(36).slice(2, 9);

export const num = v => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  let s = String(v == null ? '' : v).trim();
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  s = s.replace(/[R$€£\s\u00A0]/g, '');
  if (s.includes(',') && s.includes('.')) s = s.replace(/,/g, '');
  else if (s.includes(',')) s = s.replace(/,/g, '.');
  const n = parseFloat(s);
  if (!Number.isFinite(n)) return 0;
  return neg ? -n : n;
};

export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
export const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
export const parseISO = s => { const p = String(s || '').split('-').map(Number); return new Date(p[0] || 1970, (p[1] || 1) - 1, p[2] || 1); };
export const todayISO = () => iso(new Date());
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const validEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim());
export const fmtDate = s => s ? parseISO(s).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
export const daysUntil = isoDate => Math.round((parseISO(isoDate) - parseISO(todayISO())) / 86400000);

export const addMonths = (isoStr, months) => {
  const d = parseISO(isoStr);
  const t = new Date(d.getFullYear(), d.getMonth() + months, 1);
  const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  t.setDate(Math.min(d.getDate(), last));
  return iso(t);
};

export const initials = s => {
  const p = String(s || '').trim().split(/\s+/).filter(Boolean);
  if (!p.length) return 'U';
  if (p.length === 1) return p[0].slice(0, 2).toUpperCase();
  return (p[0][0] + p[p.length - 1][0]).toUpperCase();
};

export function normalizeDate(input) {
  if (!input) return null;
  const s = String(input).trim();
  let m = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) return m[1] + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[3]).padStart(2, '0');
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (m) {
    let y = m[3]; if (y.length === 2) y = (Number(y) > 70 ? '19' : '20') + y;
    return y + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[1]).padStart(2, '0');
  }
  m = s.match(/^(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})/);
  if (m) {
    const map = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
    const mo = map[m[2].slice(0, 3).toLowerCase()];
    if (mo) return m[3] + '-' + String(mo).padStart(2, '0') + '-' + String(m[1]).padStart(2, '0');
  }
  const d = new Date(s);
  return isNaN(d) ? null : iso(d);
}

import { NB } from './config.js';

export function grp(n, dp) {
  if (dp === undefined) dp = 2;
  const s = Math.abs(num(n)).toFixed(dp);
  const parts = s.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, NB);
  return parts[1] ? parts[0] + ',' + parts[1] : parts[0];
}

export function shortNum(n) {
  const a = Math.abs(n), s = n < 0 ? '-' : '';
  if (a >= 1e6) return s + (a / 1e6).toFixed(1).replace('.', ',').replace(',0', '') + 'm';
  if (a >= 1e3) return s + Math.round(a / 1e3) + 'k';
  return s + Math.round(a);
}

export function niceCeil(v) {
  if (v <= 0) return 1;
  const mag = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag;
}

export function startOfWeek(d) {
  const day = (d.getDay() + 6) % 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - day);
}

export function isoWeekNum(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dn = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - dn + 3);
  const ft = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  const fn = (ft.getUTCDay() + 6) % 7;
  ft.setUTCDate(ft.getUTCDate() - fn + 3);
  return 1 + Math.round((t - ft) / (7 * 864e5));
}

export function numberToWords(numValue) {
  const n = Math.round(numValue);
  if (n === 0) return 'Zero Rand';
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const scales = ['', 'Thousand', 'Million', 'Billion'];
  let words = '', i = 0;
  while (n > 0) {
    let chunk = n % 1000;
    if (chunk) {
      let cw = '';
      if (chunk >= 100) { cw += ones[Math.floor(chunk / 100)] + ' Hundred '; chunk %= 100; }
      if (chunk >= 20) { cw += tens[Math.floor(chunk / 10)] + ' '; chunk %= 10; }
      if (chunk > 0) cw += ones[chunk] + ' ';
      words = cw + scales[i] + ' ' + words;
    }
    n = Math.floor(n / 1000); i++;
  }
  return words.trim() + ' Rand Only';
}

// ---------- DOM helpers ----------

export function toast(msg, kind) {
  kind = kind || 'ok';
  let cont = document.getElementById('toast-container');
  if (!cont) {
    cont = document.createElement('div');
    cont.id = 'toast-container';
    cont.className = 'toast-container';
    document.body.appendChild(cont);
  }
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.textContent = msg;
  cont.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity .3s';
    setTimeout(() => el.remove(), 320);
  }, 4500);
}

export function showBanner(msg, kind) {
  let cont = document.getElementById('banner-container');
  if (!cont) {
    cont = document.createElement('div');
    cont.id = 'banner-container';
    const main = document.querySelector('main') || document.body;
    main.insertBefore(cont, main.firstChild);
  }
  cont.innerHTML = '<div class="banner-warn">' + esc(msg) + '</div>';
}

export function getPeriodRange() {
  const preset = ($('#periodPreset') && $('#periodPreset').value) || 'month';
  const today = new Date(), y = today.getFullYear(), m = today.getMonth();
  let from = iso(new Date(y, m, 1)), to = iso(today);
  if (preset === 'quarter') from = iso(new Date(y, Math.floor(m / 3) * 3, 1));
  else if (preset === 'year') from = iso(new Date(y, 0, 1));
  else if (preset === 'taxyear') { const sy = m >= 2 ? y : y - 1; from = iso(new Date(sy, 2, 1)); to = iso(new Date(sy + 1, 2, 0)); }
  else if (preset === 'all') { from = '1970-01-01'; to = '9999-12-31'; }
  else if (preset === 'custom') {
    from = ($('#periodFrom') && $('#periodFrom').value) || from;
    to = ($('#periodTo') && $('#periodTo').value) || to;
  }
  return { from, to };
}

export function syncPeriodInputs() {
  const preset = $('#periodPreset') && $('#periodPreset').value;
  if (preset !== 'custom') {
    const r = getPeriodRange();
    if ($('#periodFrom')) $('#periodFrom').value = r.from;
    if ($('#periodTo')) $('#periodTo').value = r.to;
  }
}

export function filterRange(list, from, to) {
  return (list || []).filter(x => !x.date || (x.date >= from && x.date <= to));
}

export function sumAmt(list) {
  return (list || []).reduce((a, x) => a + num(x.amount), 0);
}

export function priorRangeOf(from, to) {
  const f = parseISO(from), t = parseISO(to);
  return {
    from: iso(new Date(f.getFullYear() - 1, f.getMonth(), f.getDate())),
    to: iso(new Date(t.getFullYear() - 1, t.getMonth(), t.getDate()))
  };
}

export function csvEscape(v) {
  const s = String(v == null ? '' : v);
  return /[,"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export function toCsv(headers, rows) {
  return [headers.join(',')].concat(rows.map(r => r.map(csvEscape).join(','))).join('\r\n');
}

export function downloadText(filename, text, mime) {
  const blob = new Blob([text], { type: mime || 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);
}

export function downloadJson(filename, obj) {
  downloadText(filename, JSON.stringify(obj, null, 2), 'application/json');
}

// ---------- Style injection (side effect on import) ----------

(function injectStyles() {
  const css = `
@page { size: A4 portrait; margin: 12mm 12mm 14mm 12mm; }
@media print {
  html, body { height: auto !important; min-height: 0 !important; overflow: visible !important; background: #fff !important; }
  body > *:not(#print-root) { display: none !important; }
  #print-root { display: block !important; width: auto; }
  .print-doc, .afs-page { height: auto !important; min-height: 0 !important; max-height: none !important; overflow: visible !important; page-break-after: auto; break-inside: auto; }
  .afs-page { page-break-after: always; break-after: page; }
  .afs-page:last-child { page-break-after: auto; break-after: auto; }
  table { page-break-inside: auto; break-inside: auto; }
  thead { display: table-header-group; }
  tfoot { display: table-footer-group; }
  tr { page-break-inside: avoid; break-inside: avoid; }
  .card, .kpi, .sub-grid > div, .snapshot-cell { page-break-inside: avoid; break-inside: avoid; }
  svg { max-width: 100%; height: auto; }
  a[href]:after { content: ""; }
  .no-print { display: none !important; }
}
#print-root { display: none; }
@media print { #print-root { display: block; } }
#print-root .print-doc { font-family: 'Segoe UI', Arial, sans-serif; color: #0f172a; font-size: 12px; line-height: 1.45; }
#print-root .print-doc table { width: 100%; border-collapse: collapse; margin: 8px 0 14px; font-size: 11.5px; }
#print-root .print-doc th { background: #f1f5f9; text-align: left; padding: 6px 8px; border-bottom: 1.5px solid #0f172a; font-weight: 800; font-size: 10.5px; text-transform: uppercase; letter-spacing: .04em; }
#print-root .print-doc td { padding: 5px 8px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
#print-root .print-doc td.r, #print-root .print-doc th.r { text-align: right; font-variant-numeric: tabular-nums; }
#print-root .print-doc tr.tot td { font-weight: 800; border-top: 1.5px solid #0f172a; border-bottom: 2px solid #0f172a; padding-top: 7px; }
#print-root .print-doc tr.sub td { font-weight: 700; background: #f8fafc; }
#print-root .print-doc .foot { font-size: 9.5px; color: #64748b; margin-top: 14px; padding-top: 6px; border-top: 1px solid #cbd5e1; }
#print-root .afs-page { padding: 4mm 0; }
#print-root .afs-page h2 { font-size: 14px; font-weight: 800; text-transform: uppercase; letter-spacing: .06em; margin: 0 0 10px; padding-bottom: 5px; border-bottom: 1.5px solid #0f172a; }
#print-root .afs-page h3 { font-size: 11.5px; font-weight: 800; margin: 12px 0 5px; text-transform: uppercase; letter-spacing: .04em; color: #334155; }

.toast-container { position: fixed; bottom: 20px; right: 20px; z-index: 99999; display: flex; flex-direction: column; gap: 8px; }
.toast { padding: 10px 16px; border-radius: 8px; color: #fff; font-size: 13px; font-weight: 600; box-shadow: 0 4px 12px rgba(0,0,0,.25); animation: toastIn .2s ease; max-width: 380px; word-wrap: break-word; }
.toast.ok { background: #047857; }
.toast.warn { background: #b45309; }
.toast.error { background: #b91c1c; }
@keyframes toastIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
.banner-warn { background: #fef3c7; border: 1px solid #f59e0b; color: #78350f; padding: 10px 14px; border-radius: 8px; margin: 10px 0; font-size: 13px; font-weight: 600; }
`;
  const style = document.createElement('style');
  style.id = 'viewport-print-css';
  style.textContent = css;
  document.head.appendChild(style);
})();
