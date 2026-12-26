// =====================================================================
// app.js — wireEvents, quick-add prompts, CSV import, auth, init.
// This is the ONLY file that knows about everything else.
// =====================================================================

import { supabase } from './config.js';
import {
  $, uid, num, esc, fmtDate, todayISO, normalizeDate, addMonths, validEmail,
  getPeriodRange, toast
} from './utils.js';
import { state, setCurrentUser, resetState, seedState, emptyState } from './state.js';
import { money } from './domain.js';
import { getSupabase, saveState, recordActivity, loadState, trackMemberPresence } from './persistence.js';
import { renderAll, renderAuditTableFromState, saveSettingsFromForm, saveProfileFromForm, setTrackGran } from './views.js';
import { setRenderAll, setRenderAudit, rerender } from './runtime.js';
import {
  printInvoice, printQuote, printPayslips, printIncomeStatement, printBalanceSheet,
  printCashFlow, printAfsPack, printVat201, printEmp201, printIrp6, printUifDeclaration,
  printRoe, printFilingWorksheet
} from './print.js';
import { classifyTransaction, FILING_TYPES, followingNth } from './domain.js';
import { INCOME_CATS, EXPENSE_CATS } from './config.js';

// Register the runtime hooks — MUST happen before any user interaction.
setRenderAll(renderAll);
setRenderAudit(renderAuditTableFromState);

let importRows = [];
let importHeaders = [];
let eventsWired = false;

// ---------------- CSV import ----------------

function splitCsvLine(line) {
  const out = [], re = /("(?:[^"]|"")*"|[^,]*)(?:,|$)/g;
  let m;
  while ((m = re.exec(line)) !== null) {
    if (m[0] === '' && re.lastIndex === line.length) break;
    out.push(m[1].replace(/^"|"$/g, '').replace(/""/g, '"'));
  }
  return out;
}

function detectBankColumns(headers) {
  const lower = headers.map(h => String(h || '').toLowerCase());
  const find = patterns => {
    for (let i = 0; i < lower.length; i++) if (patterns.some(p => p.test(lower[i]))) return i;
    return -1;
  };
  return {
    dateIdx: find([/date/, /transaction date/, /posting date/, /value date/]),
    descIdx: find([/desc/, /narrative/, /reference/, /details/, /particulars/, /memo/, /transaction/]),
    amtIdx: find([/amount/, /value/, /transaction amount/]),
    debitIdx: find([/debit/, /money out/, /withdrawal/, /paid out/]),
    creditIdx: find([/credit/, /money in/, /deposit/, /paid in/]),
    balanceIdx: find([/balance/, /running balance/])
  };
}

function parseCsvText(text) {
  const lines = text.split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) throw new Error('Empty CSV');
  importHeaders = splitCsvLine(lines[0]);
  importRows = lines.slice(1).map(l => splitCsvLine(l));
}

function handleCsvFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      parseCsvText(e.target.result);
      if (!importRows.length) { toast('CSV has no data rows.', 'warn'); return; }
      renderImportPreview();
    } catch (err) { toast('CSV parse failed: ' + err.message, 'error'); }
  };
  reader.readAsText(file);
}

function renderImportPreview() {
  let modal = document.getElementById('importModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'importModal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.6);display:flex;align-items:center;justify-content:center;z-index:99999;padding:20px';
    modal.innerHTML = '<div style="background:#fff;border-radius:12px;padding:20px;max-width:960px;width:100%;max-height:82vh;overflow:auto;box-shadow:0 20px 60px rgba(0,0,0,.35)">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><h3 style="margin:0">Import bank statement</h3><button id="importClose" class="icon">✕</button></div>' +
      '<p class="muted" id="importMsg" style="margin:0 0 12px"></p>' +
      '<div id="importPreview"></div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button id="importCancel" class="btn">Cancel</button><button id="importApply" class="btn primary">Import</button></div>' +
      '</div>';
    document.body.appendChild(modal);
    $('#importCancel').onclick = () => modal.remove();
    $('#importClose').onclick = () => modal.remove();
    $('#importApply').onclick = () => applyImport();
  }
  const cols = detectBankColumns(importHeaders);
  const preview = $('#importPreview');
  const detected = [];
  if (cols.dateIdx >= 0) detected.push('date');
  if (cols.descIdx >= 0) detected.push('description');
  if (cols.amtIdx >= 0) detected.push('amount');
  if (cols.debitIdx >= 0) detected.push('debit');
  if (cols.creditIdx >= 0) detected.push('credit');
  if ($('#importMsg')) $('#importMsg').textContent = importRows.length + ' row(s) detected · columns: ' + (detected.join(', ') || 'none');
  let table = '<div class="table-wrap"><table><thead><tr><th>#</th><th>Date</th><th>Description</th><th class="r">Amount</th><th>Type</th><th>Category</th><th>Skip</th></tr></thead><tbody>';
  importRows.slice(0, 200).forEach((row, i) => {
    const dateRaw = cols.dateIdx >= 0 ? row[cols.dateIdx] : '';
    const dateNorm = normalizeDate(dateRaw) || '';
    const desc = cols.descIdx >= 0 ? row[cols.descIdx] : '';
    let amt = 0;
    if (cols.amtIdx >= 0) amt = num(row[cols.amtIdx]);
    else if (cols.debitIdx >= 0 && cols.creditIdx >= 0) amt = num(row[cols.creditIdx]) - num(row[cols.debitIdx]);
    const cls = classifyTransaction(desc, amt);
    const type = amt < 0 ? 'expense' : 'income';
    table += '<tr data-import-row="' + i + '">' +
      '<td>' + (i + 1) + '</td>' +
      '<td>' + esc(dateNorm || dateRaw || '—') + '</td>' +
      '<td>' + esc(desc) + '</td>' +
      '<td class="r">' + money(amt) + '</td>' +
      '<td><select data-import-type="' + i + '"><option value="income"' + (type === 'income' ? ' selected' : '') + '>Income</option><option value="expense"' + (type === 'expense' ? ' selected' : '') + '>Expense</option></select></td>' +
      '<td><input data-import-cat="' + i + '" value="' + esc(cls.category) + '" list="' + (type === 'income' ? 'incomeCats' : 'expenseCats') + '"></td>' +
      '<td><input type="checkbox" data-import-skip="' + i + '"></td></tr>';
  });
  table += '</tbody></table></div>' +
    '<datalist id="incomeCats">' + INCOME_CATS.map(c => '<option value="' + esc(c) + '">').join('') + '</datalist>' +
    '<datalist id="expenseCats">' + EXPENSE_CATS.map(c => '<option value="' + esc(c) + '">').join('') + '</datalist>';
  if (preview) preview.innerHTML = table;
}

function applyImport() {
  const cols = detectBankColumns(importHeaders);
  let added = 0;
  importRows.forEach((row, i) => {
    const skipEl = document.querySelector('[data-import-skip="' + i + '"]');
    if (skipEl && skipEl.checked) return;
    const dateRaw = cols.dateIdx >= 0 ? row[cols.dateIdx] : '';
    const dateNorm = normalizeDate(dateRaw) || todayISO();
    const desc = cols.descIdx >= 0 ? row[cols.descIdx] : 'Imported';
    let amt = 0;
    if (cols.amtIdx >= 0) amt = num(row[cols.amtIdx]);
    else if (cols.debitIdx >= 0 && cols.creditIdx >= 0) amt = num(row[cols.creditIdx]) - num(row[cols.debitIdx]);
    if (!amt) return;
    const typeEl = document.querySelector('[data-import-type="' + i + '"]');
    const catEl = document.querySelector('[data-import-cat="' + i + '"]');
    const type = typeEl ? typeEl.value : (amt < 0 ? 'expense' : 'income');
    const category = catEl ? catEl.value : (amt < 0 ? 'Other Expenses' : 'Other Income');
    const entry = { id: uid(), date: dateNorm, desc, category, amount: Math.abs(amt), vatCode: 'std', method: 'Imported' };
    if (type === 'income') state.incomes.push(entry);
    else state.expenses.push(entry);
    added++;
  });
  const modal = document.getElementById('importModal');
  if (modal) modal.remove();
  importRows = []; importHeaders = [];
  saveState();
  rerender();
  recordActivity('csv_import', 'Imported ' + added + ' rows from bank statement');
  toast('Imported ' + added + ' row(s)', 'ok');
}

// ---------------- Quick-add prompts ----------------

function addIncomePrompt() {
  const date = normalizeDate(prompt('Date (YYYY-MM-DD):', todayISO()) || '');
  if (!date) return;
  const desc = prompt('Description:'); if (!desc) return;
  const amount = num(prompt('Amount (net of VAT if applicable):') || 0);
  if (!amount) return;
  const category = prompt('Category:', 'Sales') || 'Sales';
  state.incomes.push({ id: uid(), date, desc, category, amount, vatCode: 'std', method: 'EFT' });
  saveState(); rerender();
  recordActivity('income_add', desc + ' ' + money(amount));
}
function addExpensePrompt() {
  const date = normalizeDate(prompt('Date (YYYY-MM-DD):', todayISO()) || '');
  if (!date) return;
  const desc = prompt('Description:'); if (!desc) return;
  const amount = num(prompt('Amount:') || 0);
  if (!amount) return;
  const category = prompt('Category:', 'Other Expenses') || 'Other Expenses';
  state.expenses.push({ id: uid(), date, desc, category, amount, vatCode: 'std', method: 'EFT' });
  saveState(); rerender();
  recordActivity('expense_add', desc + ' ' + money(amount));
}
function addInvoicePrompt() {
  const invNo = prompt('Invoice number:', 'INV-' + String((state.invoices || []).length + 1).padStart(3, '0'));
  if (!invNo) return;
  const client = prompt('Client name:'); if (!client) return;
  const amount = num(prompt('Amount:') || 0); if (!amount) return;
  const date = normalizeDate(prompt('Invoice date:', todayISO()) || '') || todayISO();
  const dueDate = normalizeDate(prompt('Due date:', addMonths(date, 1)) || '') || addMonths(date, 1);
  state.invoices.push({ id: uid(), invNo, client, date, dueDate, amount, paid: false });
  saveState(); rerender();
  recordActivity('invoice_add', invNo + ' ' + money(amount));
}
function addQuotePrompt() {
  const quoteNo = prompt('Quote number:', 'QT-' + String((state.quotes || []).length + 1).padStart(3, '0'));
  if (!quoteNo) return;
  const client = prompt('Client name:'); if (!client) return;
  const amount = num(prompt('Amount:') || 0); if (!amount) return;
  const date = normalizeDate(prompt('Quote date:', todayISO()) || '') || todayISO();
  const dueDate = normalizeDate(prompt('Valid until:', addMonths(date, 1)) || '') || addMonths(date, 1);
  state.quotes.push({ id: uid(), quoteNo, client, date, dueDate, amount, status: 'open' });
  saveState(); rerender();
  recordActivity('quote_add', quoteNo);
}
function addBillPrompt() {
  const billNo = prompt('Bill number:', 'SUP-' + String((state.bills || []).length + 1).padStart(3, '0'));
  if (!billNo) return;
  const supplier = prompt('Supplier name:'); if (!supplier) return;
  const amount = num(prompt('Amount:') || 0); if (!amount) return;
  const date = normalizeDate(prompt('Bill date:', todayISO()) || '') || todayISO();
  const dueDate = normalizeDate(prompt('Due date:', addMonths(date, 1)) || '') || addMonths(date, 1);
  state.bills.push({ id: uid(), billNo, supplier, category: 'Other Expenses', date, dueDate, amount, paid: false });
  saveState(); rerender();
  recordActivity('bill_add', billNo);
}
function addProductPrompt() {
  const name = prompt('Product name:'); if (!name) return;
  state.products.push({ id: uid(), name, sku: prompt('SKU:', '') || '', qty: num(prompt('Quantity:', '0') || 0), cost: num(prompt('Cost:', '0') || 0), price: num(prompt('Price:', '0') || 0) });
  saveState(); rerender();
  recordActivity('product_add', name);
}
function addEmployeePrompt() {
  const name = prompt('Employee name:'); if (!name) return;
  state.employees.push({ id: uid(), name, idNo: prompt('ID number:', '') || '', role: prompt('Role:', '') || '', gross: num(prompt('Monthly gross:', '0') || 0), isDirector: /^y/i.test(prompt('Director? (y/n):', 'n') || 'n') });
  saveState(); rerender();
  recordActivity('employee_add', name);
}
function addAssetPrompt() {
  const name = prompt('Asset name:'); if (!name) return;
  state.assets.push({ id: uid(), name, category: prompt('Category:', 'Equipment') || 'Equipment', date: normalizeDate(prompt('Acquired (YYYY-MM-DD):', todayISO()) || '') || todayISO(), cost: num(prompt('Cost:', '0') || 0), life: num(prompt('Useful life (years):', '5') || 5), salvage: num(prompt('Salvage value:', '0') || 0) });
  saveState(); rerender();
  recordActivity('asset_add', name);
}
function addPartnerPrompt() {
  const name = prompt('Partner name:'); if (!name) return;
  state.partners.push({ id: uid(), name, share: num(prompt('Share %:', '0') || 0), contribution: num(prompt('Contribution:', '0') || 0), agreement: prompt('Agreement:', '') || '' });
  saveState(); rerender();
  recordActivity('partner_add', name);
}
function addSupplierPrompt() {
  const name = prompt('Supplier name:'); if (!name) return;
  state.suppliers.push({ id: uid(), name, category: prompt('Category:', '') || '', contact: prompt('Contact:', '') || '', terms: prompt('Terms:', '30 days') || '30 days' });
  saveState(); rerender();
  recordActivity('supplier_add', name);
}
function addDrawingPrompt() {
  const date = normalizeDate(prompt('Date:', todayISO()) || '') || todayISO();
  const partner = prompt('Partner:'); if (!partner) return;
  const amount = num(prompt('Amount:') || 0); if (!amount) return;
  const desc = prompt('Description:', 'Drawings') || 'Drawings';
  state.drawings.push({ id: uid(), date, partner, desc, amount });
  saveState(); rerender();
  recordActivity('drawing_add', partner + ' ' + money(amount));
}
function addFilingPrompt() {
  const type = prompt('Filing type (VAT201 / EMP201 / IRP6-1 / IRP6-2 / ITR14 / UIF / COIDA-ROE):', 'VAT201');
  if (!type || !FILING_TYPES[type]) { toast('Unknown filing type', 'warn'); return; }
  const period = prompt('Period (e.g. 2025-02 or 2025):', todayISO().slice(0, 7)) || '';
  const amount = num(prompt('Amount due:') || 0);
  const dueDate = normalizeDate(prompt('Due date:', FILING_TYPES[type].due(period || todayISO())) || '') || FILING_TYPES[type].due(period || todayISO());
  state.filings.push({ id: uid(), type, period, amount, dueDate, status: 'submitted', paymentRef: '' });
  saveState(); rerender();
  recordActivity('filing_add', type + ' ' + period);
}

// ---------------- Event wiring ----------------

export function wireEvents() {
  if (eventsWired) return;
  eventsWired = true;

  document.addEventListener('click', e => {
    const t = e.target;

    const del = (attr, bucket, label) => {
      const btn = t.closest('[' + attr + ']');
      if (!btn) return false;
      const id = btn.getAttribute(attr);
      state[bucket] = (state[bucket] || []).filter(x => x.id !== id);
      saveState(); rerender();
      recordActivity('delete', label + ' ' + id);
      return true;
    };
    if (del('data-del-income', 'incomes', 'income')) return;
    if (del('data-del-expense', 'expenses', 'expense')) return;
    if (del('data-del-inv', 'invoices', 'invoice')) return;
    if (del('data-del-quote', 'quotes', 'quote')) return;
    if (del('data-del-bill', 'bills', 'bill')) return;
    if (del('data-del-product', 'products', 'product')) return;
    if (del('data-del-emp', 'employees', 'employee')) return;
    if (del('data-del-asset', 'assets', 'asset')) return;
    if (del('data-del-partner', 'partners', 'partner')) return;
    if (del('data-del-supplier', 'suppliers', 'supplier')) return;
    if (del('data-del-drawing', 'drawings', 'drawing')) return;
    if (del('data-filing-del', 'filings', 'filing')) return;

    const payInv = t.closest('[data-paid-inv]');
    if (payInv) { const inv = (state.invoices || []).find(x => x.id === payInv.getAttribute('data-paid-inv')); if (inv) { inv.paid = true; inv.paidAt = todayISO(); saveState(); rerender(); recordActivity('invoice_paid', inv.invNo); } return; }
    const payBill = t.closest('[data-paid-bill]');
    if (payBill) { const b = (state.bills || []).find(x => x.id === payBill.getAttribute('data-paid-bill')); if (b) { b.paid = true; b.paidAt = todayISO(); saveState(); rerender(); recordActivity('bill_paid', b.billNo); } return; }
    const payFiling = t.closest('[data-filing-pay]');
    if (payFiling) { const f = (state.filings || []).find(x => x.id === payFiling.getAttribute('data-filing-pay')); if (f) { f.status = 'paid'; f.paidAt = todayISO(); saveState(); rerender(); recordActivity('filing_paid', f.type + ' ' + f.period); } return; }

    const pr = (attr, fn) => {
      const btn = t.closest('[' + attr + ']');
      if (!btn) return false;
      fn(btn.getAttribute(attr));
      return true;
    };
    if (pr('data-print-inv', printInvoice)) return;
    if (pr('data-print-quote', printQuote)) return;
    if (pr('data-print-payslip', printPayslips)) return;
    if (pr('data-filing-print', id => { const f = (state.filings || []).find(x => x.id === id); if (f) printFilingWorksheet(f); })) return;

    const printBtn = t.closest('[data-print]');
    if (printBtn) {
      const kind = printBtn.getAttribute('data-print');
      const dispatch = { 'income-statement': printIncomeStatement, 'balance-sheet': printBalanceSheet, 'cash-flow': printCashFlow, 'afs': printAfsPack, 'vat201': printVat201, 'emp201': printEmp201, 'irp6': printIrp6, 'uif': printUifDeclaration, 'roe': printRoe };
      if (dispatch[kind]) dispatch[kind]();
      return;
    }

    if (t.id === 'saveSettingsBtn' || t.id === 'setSave') { saveSettingsFromForm(); return; }
    if (t.id === 'saveProfileBtn' || t.id === 'profSave') { saveProfileFromForm(); return; }

    if (t.id === 'addIncomeBtn') { addIncomePrompt(); return; }
    if (t.id === 'addExpenseBtn') { addExpensePrompt(); return; }
    if (t.id === 'addInvoiceBtn') { addInvoicePrompt(); return; }
    if (t.id === 'addQuoteBtn') { addQuotePrompt(); return; }
    if (t.id === 'addBillBtn') { addBillPrompt(); return; }
    if (t.id === 'addProductBtn') { addProductPrompt(); return; }
    if (t.id === 'addEmployeeBtn') { addEmployeePrompt(); return; }
    if (t.id === 'addAssetBtn') { addAssetPrompt(); return; }
    if (t.id === 'addPartnerBtn') { addPartnerPrompt(); return; }
    if (t.id === 'addSupplierBtn') { addSupplierPrompt(); return; }
    if (t.id === 'addDrawingBtn') { addDrawingPrompt(); return; }
    if (t.id === 'addFilingBtn') { addFilingPrompt(); return; }
    if (t.id === 'importCsvBtn') { const inp = $('#csvFileInput'); if (inp) inp.click(); return; }

    if (t.id === 'trackDaily') { setTrackGran('daily'); return; }
    if (t.id === 'trackWeekly') { setTrackGran('weekly'); return; }
    if (t.id === 'trackMonthly') { setTrackGran('monthly'); return; }
    if (t.id === 'trackYearly') { setTrackGran('yearly'); return; }
    if (t.classList && t.classList.contains('track-gran')) { setTrackGran(t.getAttribute('data-gran') || 'daily'); return; }
  });

  document.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'periodPreset') { rerender(); return; }
    if (t.id === 'periodFrom' || t.id === 'periodTo') { if ($('#periodPreset')) $('#periodPreset').value = 'custom'; rerender(); return; }
    if (t.type === 'file' && t.id === 'csvFileInput') { handleCsvFile(t.files[0]); return; }

    const inlineField = (attr, rowAttr, bucket, rerenderFn) => {
      const field = t.getAttribute(attr);
      if (!field) return false;
      const row = t.closest('[' + rowAttr + ']');
      if (!row) return false;
      const id = row.getAttribute(rowAttr);
      const item = (state[bucket] || []).find(x => x.id === id);
      if (!item) return false;
      item[field] = t.type === 'checkbox' ? t.checked : (t.type === 'number' ? num(t.value) : t.value);
      saveState();
      if (rerenderFn) rerenderFn();
      return true;
    };
    if (inlineField('data-efield', 'data-eid', 'employees', rerender)) return;
    if (inlineField('data-pfield', 'data-pid', 'products', rerender)) return;
    if (inlineField('data-asfield', 'data-asid', 'assets', rerender)) return;
    if (inlineField('data-ptfield', 'data-ptid', 'partners', rerender)) return;
    if (inlineField('data-spfield', 'data-spid', 'suppliers', rerender)) return;
    if (inlineField('data-drwfield', 'data-drwid', 'drawings', rerender)) return;

    if (t.id && /^(set|company|acc)/i.test(t.id)) {
      setTimeout(() => { if ($('#saveSettingsBtn') || t.closest('[data-settings-form]')) saveSettingsFromForm(); }, 800);
    }
  });
}

// ---------------- Auth ----------------

function showLoginScreen() {
  if (document.getElementById('loginOverlay')) return;
  const overlay = document.createElement('div');
  overlay.id = 'loginOverlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.7);display:flex;align-items:center;justify-content:center;z-index:99999;padding:20px';
  overlay.innerHTML = '<div style="background:#fff;border-radius:14px;padding:28px;max-width:420px;width:100%;box-shadow:0 20px 60px rgba(0,0,0,.4)">' +
    '<div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#007a4d;margin-bottom:6px">Viewport Accounting</div>' +
    '<h2 style="margin:0 0 6px;font-size:22px">Sign in</h2>' +
    '<p style="margin:0 0 18px;color:#64748b;font-size:13px">Enter your email and we\'ll send a magic link. No password needed.</p>' +
    '<input id="loginEmail" type="email" placeholder="you@company.co.za" style="width:100%;padding:10px 12px;border:1px solid #cbd5e1;border-radius:8px;font-size:14px;margin-bottom:10px;box-sizing:border-box">' +
    '<button id="loginBtn" style="width:100%;padding:11px 12px;background:#007a4d;color:#fff;border:none;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer">Send magic link</button>' +
    '<button id="loginDemo" style="width:100%;padding:11px 12px;background:#f1f5f9;color:#0f172a;border:none;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer;margin-top:10px">Continue with demo data</button>' +
    '<p id="loginMsg" style="margin:12px 0 0;font-size:12px;color:#64748b;text-align:center;min-height:16px"></p>' +
    '</div>';
  document.body.appendChild(overlay);
  document.getElementById('loginBtn').onclick = async () => {
    const email = document.getElementById('loginEmail').value.trim();
    if (!validEmail(email)) { document.getElementById('loginMsg').textContent = 'Enter a valid email address.'; return; }
    const sb = await getSupabase();
    if (!sb) { document.getElementById('loginMsg').textContent = 'Authentication is not configured.'; return; }
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.href } });
    document.getElementById('loginMsg').textContent = error ? ('Error: ' + error.message) : 'Check your inbox for the magic link.';
  };
  document.getElementById('loginDemo').onclick = () => {
    resetState(seedState());
    setCurrentUser({ id: 'local', name: 'Demo User', email: '' });
    overlay.remove();
    renderAll();
    toast('Demo mode — data saved locally only', 'ok');
  };
}

async function onSignedIn(user) {
  const ov = document.getElementById('loginOverlay');
  if (ov) ov.remove();
  const name = (user.user_metadata && user.user_metadata.full_name) || user.email || 'User';
  setCurrentUser({ id: user.id, email: user.email || '', name });
  await loadState(user.id);
  wireEvents();
  renderAll();
  trackMemberPresence();
  recordActivity('sign_in', name + ' signed in');
  if (!state.company.name) toast('Welcome! Complete your company details in Settings.', 'ok');
}

// ---------------- Bootstrap ----------------

let initRan = false;
export async function init() {
  if (initRan) return;
  initRan = true;

  const sb = await getSupabase();
  if (sb) {
    const sessRes = await sb.auth.getSession();
    const session = sessRes && sessRes.data && sessRes.data.session;
    if (session && session.user) await onSignedIn(session.user);
    else showLoginScreen();
// ✅ GOOD: synchronous listener, async work deferred
supabase.auth.onAuthStateChange((event, session) => {
  // Defer out of the auth lock
  setTimeout(() => {
    handleAuthChange(event, session);
  }, 0);
});

async function handleAuthChange(event, session) {
  try {
    if (!session) {
      showAuthScreen();
      hideBoot();
      return;
    }
    await loadUserData(session.user.id); // safe: outside the lock
    hideBoot();
    showApp();
  } catch (err) {
    console.error('[auth] failed:', err);
    showAuthScreen(); // fallback instead of spinning forever
    hideBoot();
  } finally {
    // ensure loader is always hidden
    hideBoot();
  }
}
  } else {
    resetState(seedState());
    setCurrentUser({ id: 'local', name: 'Demo User', email: '' });
    wireEvents();
    renderAll();
  }

  wireEvents();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
