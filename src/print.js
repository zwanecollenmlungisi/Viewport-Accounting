// =====================================================================
// print.js — A4 print pack + individual document printers.
// =====================================================================
import { renderIncomeStatementTable, renderBalanceSheetTable, renderCashFlowTable } from './print.js';
import { esc, fmtDate, todayISO, num } from './utils.js';
import { state } from './state.js';
import {
  money, vatSplit, computeVat201, computeEmp201, computeIrp6, computeUif, computeRoe,
  computeIncomeStatement, computeBalanceSheet, computeCashFlow, computePenalty, filingStatus,
  FILING_TYPES, penaltyConfig, getTerm
} from './domain.js';

function ensurePrintRoot() {
  let root = document.getElementById('print-root');
  if (!root) { root = document.createElement('div'); root.id = 'print-root'; document.body.appendChild(root); }
  return root;
}

export function printHtml(html) {
  const root = ensurePrintRoot();
  root.innerHTML = html;
  const go = () => requestAnimationFrame(() => setTimeout(() => window.print(), 80));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(go).catch(go);
  else setTimeout(go, 180);
}

export function printCompanyBlock(docTitle, docRef) {
  docRef = docRef || '';
  const c = state.company || {}, isSchool = c.orgType === 'school';
  const orgTypeLabel = ({ company: 'Company (Pty Ltd / CC)', sole_prop: 'Sole Proprietor', partnership: 'Partnership', npo: 'Non-Profit Organisation (NPO/NPC)', school: 'Educational Institution / School', trust: 'Trust', financial: 'Financial Services (NCR/FSP)' })[c.orgType] || c.orgType || 'Organisation';
  return '<div style="border-bottom:2.5px solid #0f172a;padding-bottom:10px;margin-bottom:14px">' +
    '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;flex-wrap:wrap">' +
      '<div>' +
        '<div style="font-size:18px;font-weight:800;letter-spacing:-.02em">' + esc(c.name || 'Organization Name') + '</div>' +
        '<div style="font-size:11px;color:#334155;margin-top:2px">' + esc(orgTypeLabel) + '</div>' +
        (c.regNo ? '<div style="font-size:11px">Reg No: <b>' + esc(c.regNo) + '</b></div>' : '') +
        (isSchool && c.emisNo ? '<div style="font-size:11px">EMIS No: <b>' + esc(c.emisNo) + '</b></div>' : '') +
        (c.npoNo ? '<div style="font-size:11px">NPO/PBO No: <b>' + esc(c.npoNo) + '</b></div>' : '') +
        (c.address ? '<div style="font-size:10.5px;color:#475569;margin-top:2px">' + esc(c.address) + '</div>' : '') +
        ((c.phone || c.email) ? '<div style="font-size:10.5px;color:#475569">' + esc(c.phone || '') + (c.phone && c.email ? ' · ' : '') + esc(c.email || '') + '</div>' : '') +
      '</div>' +
      '<div style="text-align:right;font-size:10.5px;line-height:1.6">' +
        (c.taxId ? '<div>Income Tax Ref: <b>' + esc(c.taxId) + '</b></div>' : '') +
        (c.vatNo ? '<div>VAT No: <b>' + esc(c.vatNo) + '</b></div>' : '') +
        (c.payeRef ? '<div>PAYE Ref: <b>' + esc(c.payeRef) + '</b></div>' : '') +
        ((c.uifRef || c.uifRegNo) ? '<div>UIF Ref: <b>' + esc(c.uifRef || c.uifRegNo) + '</b></div>' : '') +
        (c.coidaRef ? '<div>COIDA Ref: <b>' + esc(c.coidaRef) + '</b></div>' : '') +
        (c.ncrNo ? '<div>NCR No: <b>' + esc(c.ncrNo) + '</b></div>' : '') +
        (c.fspNo ? '<div>FSP No: <b>' + esc(c.fspNo) + '</b></div>' : '') +
      '</div>' +
    '</div>' +
    '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;padding-top:6px;border-top:1px solid #cbd5e1">' +
      '<div style="font-size:13px;font-weight:800;text-transform:uppercase;letter-spacing:.08em">' + esc(docTitle) + '</div>' +
      '<div style="font-size:10.5px;color:#334155">' + esc(docRef) + ' · Printed: ' + todayISO() + '</div>' +
    '</div>' +
    ((c.accName || c.accFirm) ? '<div style="font-size:10px;color:#475569;margin-top:4px">Prepared by: <b>' + esc(c.accName || '—') + '</b>' + (c.accDesignation ? ' · ' + esc(c.accDesignation) : (c.accBody ? ' (' + esc(c.accBody) + ')' : '')) + (c.accFirm ? ' · ' + esc(c.accFirm) : '') + (c.accNumber ? ' · No. ' + esc(c.accNumber) : '') + '</div>' : '') +
  '</div>';
}

export function bankDetailsBlock(c) {
  if (!c.bankName && !c.bankAccountNo && !c.bankAccountName) return '';
  return '<div style="border:1px solid #cbd5e1;padding:10px;border-radius:6px;font-size:11px">' +
    '<div style="font-weight:800;margin-bottom:4px">Banking Details</div>' +
    '<div>Bank: <b>' + esc(c.bankName || '—') + '</b></div>' +
    '<div>Account Name: <b>' + esc(c.bankAccountName || c.name || '—') + '</b></div>' +
    '<div>Account No: <b>' + esc(c.bankAccountNo || '—') + '</b></div>' +
    '<div>Branch Code: <b>' + esc(c.bankBranchCode || '—') + '</b>' + (c.bankBranchName ? ' · ' + esc(c.bankBranchName) : '') + '</div>' +
    '</div>';
}

export function printInvoice(id) {
  const inv = (state.invoices || []).find(x => x.id === id); if (!inv) return;
  const c = state.company || {}, rate = num(c.vatRate) || 15;
  const split = c.vatEnabled ? vatSplit(inv.amount, 'std', rate, !!c.vatInclusive) : { net: num(inv.amount), vat: 0, gross: num(inv.amount) };
  printHtml('<div class="print-doc">' +
    printCompanyBlock('TAX INVOICE', inv.invNo) +
    '<div style="display:flex;justify-content:space-between;gap:20px;margin-bottom:14px;flex-wrap:wrap">' +
      '<div style="font-size:11.5px"><div style="font-weight:800;text-transform:uppercase;font-size:10.5px;color:#475569">Bill To</div><div style="font-size:14px;font-weight:700;margin-top:2px">' + esc(inv.client) + '</div></div>' +
      '<div style="font-size:11px;text-align:right;line-height:1.6"><div>Invoice No: <b>' + esc(inv.invNo) + '</b></div><div>Invoice Date: <b>' + esc(fmtDate(inv.date)) + '</b></div><div>Due Date: <b>' + esc(fmtDate(inv.dueDate)) + '</b></div><div>Status: <b style="text-transform:uppercase">' + esc(filingStatus({ status: inv.paid ? 'paid' : 'submitted', dueDate: inv.dueDate })) + '</b></div></div>' +
    '</div>' +
    '<table><thead><tr><th>Description</th><th class="r">Amount</th></tr></thead><tbody>' +
      '<tr><td>Professional services / goods — ' + esc(inv.invNo) + '</td><td class="r">' + money(split.net) + '</td></tr>' +
      (c.vatEnabled ? '<tr><td>VAT (' + rate + '%)</td><td class="r">' + money(split.vat) + '</td></tr>' : '') +
      '<tr class="tot"><td>Total Due</td><td class="r">' + money(split.gross) + '</td></tr>' +
    '</tbody></table>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:16px">' +
      bankDetailsBlock(c) +
      '<div style="border:1px solid #cbd5e1;padding:10px;border-radius:6px;font-size:11px"><div style="font-weight:800;margin-bottom:4px">Responsible Person</div><div>Name: ' + esc(c.accName || c.directors || '—') + '</div><div>Designation: ' + esc(c.accDesignation || 'Director / Management') + '</div><div>Email: ' + esc(c.email || '—') + '</div><div>Phone: ' + esc(c.phone || '—') + '</div></div>' +
    '</div>' +
    '<div class="foot">Reference on payment: ' + esc(inv.invNo) + '. Due by ' + esc(fmtDate(inv.dueDate)) + '.</div>' +
  '</div>');
}

export function printQuote(id) {
  const q = (state.quotes || []).find(x => x.id === id); if (!q) return;
  const c = state.company || {}, rate = num(c.vatRate) || 15;
  const split = c.vatEnabled ? vatSplit(q.amount, 'std', rate, !!c.vatInclusive) : { net: num(q.amount), vat: 0, gross: num(q.amount) };
  printHtml('<div class="print-doc">' +
    printCompanyBlock('QUOTATION', q.quoteNo) +
    '<div style="display:flex;justify-content:space-between;gap:20px;margin-bottom:14px;flex-wrap:wrap">' +
      '<div style="font-size:11.5px"><div style="font-weight:800;text-transform:uppercase;font-size:10.5px;color:#475569">Prepared For</div><div style="font-size:14px;font-weight:700;margin-top:2px">' + esc(q.client) + '</div></div>' +
      '<div style="font-size:11px;text-align:right;line-height:1.6"><div>Quote No: <b>' + esc(q.quoteNo) + '</b></div><div>Date: <b>' + esc(fmtDate(q.date)) + '</b></div><div>Valid Until: <b>' + esc(fmtDate(q.dueDate)) + '</b></div></div>' +
    '</div>' +
    '<table><thead><tr><th>Description</th><th class="r">Amount</th></tr></thead><tbody>' +
      '<tr><td>Quotation for services / goods — ' + esc(q.quoteNo) + '</td><td class="r">' + money(split.net) + '</td></tr>' +
      (c.vatEnabled ? '<tr><td>VAT (' + rate + '%)</td><td class="r">' + money(split.vat) + '</td></tr>' : '') +
      '<tr class="tot"><td>Total Quoted</td><td class="r">' + money(split.gross) + '</td></tr>' +
    '</tbody></table>' +
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:16px">' +
      bankDetailsBlock(c) +
      '<div style="border:1px solid #cbd5e1;padding:10px;border-radius:6px;font-size:11px"><div style="font-weight:800;margin-bottom:4px">Responsible Person</div><div>Name: ' + esc(c.accName || c.directors || '—') + '</div><div>Designation: ' + esc(c.accDesignation || 'Director / Management') + '</div><div>Email: ' + esc(c.email || '—') + ' · Phone: ' + esc(c.phone || '—') + '</div></div>' +
    '</div>' +
    '<div class="foot">This quotation is valid until ' + esc(fmtDate(q.dueDate)) + '.</div>' +
  '</div>');
}

import { calcPayroll } from './domain.js';

export function printPayslips(empId) {
  const emps = state.employees || [], list = empId ? emps.filter(e => e.id === empId) : emps;
  if (!list.length) return alert('No employee selected.');
  const pages = list.map(emp => {
    const c = calcPayroll(emp, emps);
    return '<div style="page-break-after:always;break-after:page;padding-bottom:16px">' +
      printCompanyBlock('EMPLOYEE PAYSLIP', (emp.name || '') + ' · ' + todayISO()) +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px;font-size:11.5px;border:1px solid #cbd5e1;padding:10px;border-radius:6px">' +
        '<div class="sub-grid" style="margin:0">' +
          '<div><span class="k">Employee</span><span class="v">' + esc(emp.name || '—') + '</span></div>' +
          '<div><span class="k">ID Number</span><span class="v">' + esc(emp.idNo || '—') + '</span></div>' +
          '<div><span class="k">Role</span><span class="v">' + esc(emp.role || '—') + '</span></div>' +
          '<div><span class="k">Pay date</span><span class="v">' + fmtDate(todayISO()) + '</span></div>' +
        '</div>' +
      '</div>' +
      '<table><thead><tr><th>Description</th><th class="r">Amount</th></tr></thead><tbody>' +
        '<tr><td>Gross salary</td><td class="r">' + money(c.gross) + '</td></tr>' +
        '<tr><td>PAYE (employees\' tax)</td><td class="r">(' + money(c.paye) + ')</td></tr>' +
        '<tr><td>UIF — employee (1%)</td><td class="r">(' + money(c.uifEmployee) + ')</td></tr>' +
        '<tr class="tot"><td>Net Pay</td><td class="r">' + money(c.net) + '</td></tr>' +
        '<tr class="sub"><td>Employer UIF (1%)</td><td class="r">' + money(c.uifEmployer) + '</td></tr>' +
        '<tr class="sub"><td>SDL</td><td class="r">' + money(c.sdl) + '</td></tr>' +
        '<tr class="sub"><td>Cost to Company</td><td class="r">' + money(c.ctc) + '</td></tr>' +
      '</tbody></table>' +
      bankDetailsBlock(state.company || {}) +
      '<div class="foot">Payslip generated ' + todayISO() + '. This is a computer-generated payslip and does not require a signature.</div>' +
    '</div>';
  }).join('');
  printHtml(pages);
}

function renderIncomeStatementTable(is) {
  const revCats = Object.keys(is.revByCat).sort();
  const expCats = Object.keys(is.expByCat).sort((a, b) => is.expByCat[b] - is.expByCat[a]);
  return '<div class="table-wrap"><table><thead><tr><th>' + esc(getTerm('revenue')) + '</th><th class="r">' + esc(state.company.currency || 'R') + '</th></tr></thead><tbody>' +
    revCats.map(k => '<tr><td>' + esc(k) + '</td><td class="r">' + money(is.revByCat[k]) + '</td></tr>').join('') +
    '<tr class="sub"><td>Total ' + esc(getTerm('revenue').toLowerCase()) + '</td><td class="r">' + money(is.revenue) + '</td></tr>' +
    '</tbody></table></div>' +
    '<div class="table-wrap"><table><thead><tr><th>Operating expenses</th><th class="r">' + esc(state.company.currency || 'R') + '</th></tr></thead><tbody>' +
    expCats.map(k => '<tr><td>' + esc(k) + '</td><td class="r">' + money(is.expByCat[k]) + '</td></tr>').join('') +
    '<tr class="sub"><td>Total expenses</td><td class="r">' + money(is.expenses) + '</td></tr>' +
    '<tr class="tot"><td>' + esc(getTerm('profit')) + '</td><td class="r">' + money(is.profit) + '</td></tr>' +
    '</tbody></table></div>';
}

function renderBalanceSheetTable(bs) {
  const row = (label, val, cls) => '<tr class="' + (cls || '') + '"><td>' + label + '</td><td class="r">' + (val === null ? '' : money(val)) + '</td></tr>';
  return '<div class="table-wrap"><table><thead><tr><th>Statement of Financial Position</th><th class="r">' + esc(state.company.currency || 'R') + '</th></tr></thead><tbody>' +
    row('<b>ASSETS</b>', null, 'sub') +
    row('Non-current assets', null) +
    row('&nbsp;&nbsp;Property, plant &amp; equipment (NBV)', bs.ppeNbv) +
    row('&nbsp;&nbsp;Other non-current assets', bs.otherNca) +
    row('<i>Total non-current assets</i>', bs.totalNonCurrentAssets, 'sub') +
    row('Current assets', null) +
    row('&nbsp;&nbsp;Inventory', bs.inventory) +
    row('&nbsp;&nbsp;Trade receivables', bs.tradeReceivables) +
    row('&nbsp;&nbsp;Cash and cash equivalents', bs.cash) +
    row('<i>Total current assets</i>', bs.totalCurrentAssets, 'sub') +
    row('<b>TOTAL ASSETS</b>', bs.totalAssets, 'tot') +
    row('<b>EQUITY AND LIABILITIES</b>', null, 'sub') +
    row('Equity', null) +
    row('&nbsp;&nbsp;' + esc(getTerm('retained')), bs.retainedEarnings) +
    row('<i>Total equity</i>', bs.totalEquity, 'sub') +
    row('Non-current liabilities', null) +
    row('&nbsp;&nbsp;Long-term loans', bs.longTermLoans) +
    row('&nbsp;&nbsp;Deferred tax', bs.deferredTax) +
    row('<i>Total non-current liabilities</i>', bs.totalNonCurrentLiabilities, 'sub') +
    row('Current liabilities', null) +
    row('&nbsp;&nbsp;Trade payables', bs.tradePayables) +
    row('<i>Total current liabilities</i>', bs.totalCurrentLiabilities, 'sub') +
    row('<i>Total liabilities</i>', bs.totalLiabilities, 'sub') +
    row('<b>TOTAL EQUITY AND LIABILITIES</b>', bs.totalEquity + bs.totalLiabilities, 'tot') +
    '</tbody></table></div>' +
    (Math.abs(bs.balanceCheck) > 1 ? '<p class="muted" style="color:#b45309">Reconciliation difference: ' + money(bs.balanceCheck) + '.</p>' : '<p class="muted" style="color:#047857">Balance sheet reconciles.</p>');
}

function renderCashFlowTable(cf) {
  const row = (label, val, cls) => '<tr class="' + (cls || '') + '"><td>' + label + '</td><td class="r">' + (val === null ? '' : money(val)) + '</td></tr>';
  return '<div class="table-wrap"><table><thead><tr><th>Statement of Cash Flows</th><th class="r">' + esc(state.company.currency || 'R') + '</th></tr></thead><tbody>' +
    row('Cash flows from operating activities', null, 'sub') +
    row('&nbsp;&nbsp;' + esc(getTerm('profit')), cf.profit) +
    row('&nbsp;&nbsp;Adjustments: depreciation (non-cash)', cf.dep) +
    row('<i>Net cash from operating activities</i>', cf.profit + cf.dep, 'sub') +
    row('Cash flows from investing activities', null, 'sub') +
    row('&nbsp;&nbsp;(Acquisitions of PPE / other)', 0) +
    row('<i>Net cash used in investing activities</i>', 0, 'sub') +
    row('Cash flows from financing activities', null, 'sub') +
    row('&nbsp;&nbsp;(Drawings)', 0) +
    row('<i>Net cash from financing activities</i>', 0, 'sub') +
    row('<b>Net increase / (decrease) in cash</b>', cf.netChange, 'tot') +
    row('Cash at beginning of period', cf.openingCash) +
    row('<b>Cash at end of period</b>', cf.closingCash, 'tot') +
    '</tbody></table></div>';
}

import { getPeriodRange } from './utils.js';

export function printIncomeStatement() {
  const r = getPeriodRange();
  printHtml('<div class="print-doc">' + printCompanyBlock('STATEMENT OF COMPREHENSIVE INCOME', r.from + ' to ' + r.to) + renderIncomeStatementTable(computeIncomeStatement(r.from, r.to)) + '<div class="foot">' + esc(state.company.assuranceLevel || '') + '</div></div>');
}
export function printBalanceSheet() {
  const r = getPeriodRange();
  printHtml('<div class="print-doc">' + printCompanyBlock('STATEMENT OF FINANCIAL POSITION', 'as at ' + r.to) + renderBalanceSheetTable(computeBalanceSheet(r.to)) + '<div class="foot">' + esc(state.company.assuranceLevel || '') + '</div></div>');
}
export function printCashFlow() {
  const r = getPeriodRange();
  printHtml('<div class="print-doc">' + printCompanyBlock('STATEMENT OF CASH FLOWS', r.from + ' to ' + r.to) + renderCashFlowTable(computeCashFlow(r.from, r.to)) + '<div class="foot">' + esc(state.company.assuranceLevel || '') + '</div></div>');
}

export function printAfsPack() {
  const r = getPeriodRange();
  const is = computeIncomeStatement(r.from, r.to);
  const bs = computeBalanceSheet(r.to);
  const cf = computeCashFlow(r.from, r.to);
  const c = state.company || {};
  const cover = '<div class="afs-page">' +
    '<h2>Annual Financial Statements</h2>' +
    '<div style="font-size:16px;font-weight:800;margin:12px 0 4px">' + esc(c.name || 'Organisation') + '</div>' +
    '<div style="font-size:11.5px;color:#334155;margin-bottom:18px">' + esc(c.regNo ? 'Reg No: ' + c.regNo : '') + '</div>' +
    '<table><tbody>' +
      '<tr><td>Financial year</td><td class="r">' + esc(r.from) + ' — ' + esc(r.to) + '</td></tr>' +
      '<tr><td>Reporting framework</td><td class="r">IFRS for SMEs</td></tr>' +
      '<tr><td>Assurance</td><td class="r">' + esc(c.accReportType || 'Compilation Report') + '</td></tr>' +
      '<tr><td>Prepared by</td><td class="r">' + esc(c.accName || '—') + (c.accFirm ? ' · ' + esc(c.accFirm) : '') + '</td></tr>' +
      (c.accBody ? '<tr><td>Professional body</td><td class="r">' + esc(c.accBody) + (c.accNumber ? ' · No. ' + esc(c.accNumber) : '') + '</td></tr>' : '') +
      (c.accReportDate ? '<tr><td>Report date</td><td class="r">' + esc(c.accReportDate) + '</td></tr>' : '') +
    '</tbody></table>' +
    (c.accBasis ? '<h3>Basis of preparation</h3><p style="font-size:11px">' + esc(c.accBasis) + '</p>' : '') +
    (c.accOpinion ? '<h3>Accountant\'s opinion</h3><p style="font-size:11px">' + esc(c.accOpinion) + '</p>' : '') +
    '<div class="foot">' + esc(c.assuranceLevel || '') + '</div>' +
  '</div>';
  const incPage = '<div class="afs-page"><h2>Statement of Comprehensive Income</h2>' + renderIncomeStatementTable(is) + '</div>';
  const bsPage = '<div class="afs-page"><h2>Statement of Financial Position</h2>' + renderBalanceSheetTable(bs) + '</div>';
  const cfPage = '<div class="afs-page"><h2>Statement of Cash Flows</h2>' + renderCashFlowTable(cf) + '</div>';
  const assetRowsHtml = bs.assetRows.map(r2 =>
    '<tr><td>' + esc(r2.a.name || '') + '</td><td>' + esc(r2.a.category || '') + '</td><td>' + esc(r2.a.date || '') + '</td><td class="r">' + money(r2.a.cost) + '</td><td class="r">' + money(r2.d.accum) + '</td><td class="r">' + money(r2.d.nbv) + '</td></tr>'
  ).join('');
  const notesPage = '<div class="afs-page"><h2>Notes to the Financial Statements</h2>' +
    '<h3>1. Property, plant and equipment</h3>' +
    '<table><thead><tr><th>Asset</th><th>Category</th><th>Acquired</th><th class="r">Cost</th><th class="r">Accum. dep.</th><th class="r">NBV</th></tr></thead><tbody>' +
    (assetRowsHtml || '<tr><td colspan="6" class="empty">None</td></tr>') + '</tbody></table>' +
    '<h3>2. Related parties</h3><p style="font-size:11px">' +
    ((state.partners || []).map(p => esc(p.name) + ' — ' + num(p.share) + '% share' + (p.contribution ? ' · contribution ' + money(p.contribution) : '')).join('; ') || 'None disclosed.') + '</p>' +
    '<h3>3. Going concern</h3><p style="font-size:11px">The financial statements have been prepared on the going-concern basis.</p>' +
    '<div class="foot">' + esc(c.accCity || '') + ' · ' + esc(c.accReportDate || todayISO()) + '</div>' +
  '</div>';
  printHtml(cover + incPage + bsPage + cfPage + notesPage);
}

export function printVat201() {
  const r = getPeriodRange();
  const v = computeVat201(r.from, r.to), c = state.company || {};
  printHtml('<div class="print-doc">' + printCompanyBlock('VAT201 — VAT RETURN WORKSHEET', r.from + ' to ' + r.to) +
    '<table><thead><tr><th>Field</th><th class="r">Amount</th></tr></thead><tbody>' +
    '<tr><td>1. Standard rate supplies (excl. VAT)</td><td class="r">' + money(v.stdIn) + '</td></tr>' +
    '<tr><td>2. Zero-rated supplies</td><td class="r">' + money(v.zeroIn) + '</td></tr>' +
    '<tr><td>3. Exempt supplies</td><td class="r">' + money(v.exemptIn) + '</td></tr>' +
    '<tr class="sub"><td>4. Total supplies</td><td class="r">' + money(v.totalSupplies) + '</td></tr>' +
    '<tr><td>5. Output VAT</td><td class="r">' + money(v.outputTax) + '</td></tr>' +
    '<tr><td>6. Standard rate supplies (expenses, excl. VAT)</td><td class="r">' + money(v.stdInExp) + '</td></tr>' +
    '<tr><td>7. Input VAT</td><td class="r">' + money(v.inputTax) + '</td></tr>' +
    '<tr class="tot"><td>VAT payable / (refundable)</td><td class="r">' + money(v.vatPayable) + '</td></tr>' +
    '</tbody></table>' +
    '<p style="font-size:11px">VAT registration number: <b>' + esc(c.vatNo || '—') + '</b>. Rate applied: ' + v.rate + '%.</p>' +
    '<div class="foot">Worksheet only — not a submission. Use the SARS eFiling portal to submit VAT201.</div></div>');
}

export function printEmp201() {
  const r = getPeriodRange();
  const e = computeEmp201(r.from, r.to);
  printHtml('<div class="print-doc">' + printCompanyBlock('EMP201 — PAYROLL RETURN WORKSHEET', r.from + ' to ' + r.to) +
    '<table><thead><tr><th>Employee</th><th>ID</th><th class="r">Gross</th><th class="r">PAYE</th><th class="r">UIF (emp)</th><th class="r">SDL</th><th class="r">Net</th></tr></thead><tbody>' +
    e.employees.map(x => '<tr><td>' + esc(x.name) + '</td><td>' + esc(x.idNo) + '</td><td class="r">' + money(x.gross) + '</td><td class="r">' + money(x.paye) + '</td><td class="r">' + money(x.uif) + '</td><td class="r">' + money(x.sdl) + '</td><td class="r">' + money(x.net) + '</td></tr>').join('') +
    '<tr class="tot"><td colspan="2">Total</td><td class="r">' + money(e.totals.gross) + '</td><td class="r">' + money(e.totals.paye) + '</td><td class="r">' + money(e.totals.uif) + '</td><td class="r">' + money(e.totals.sdl) + '</td><td class="r">' + money(e.totals.net) + '</td></tr>' +
    '<tr class="sub"><td colspan="2">Total due to SARS (PAYE + UIF × 2 + SDL)</td><td colspan="5" class="r"><b>' + money(e.total) + '</b></td></tr>' +
    '</tbody></table>' +
    '<p style="font-size:11px">PAYE ref: <b>' + esc(e.refs.payeRef) + '</b> · UIF ref: <b>' + esc(e.refs.uifRef) + '</b> · SDL ref: <b>' + esc(e.refs.sdlRef) + '</b></p>' +
    '<div class="foot">Worksheet only — not a submission.</div></div>');
}

export function printIrp6() {
  const r = getPeriodRange();
  const i = computeIrp6(r.from, r.to);
  printHtml('<div class="print-doc">' + printCompanyBlock('IRP6 — PROVISIONAL TAX WORKSHEET', r.from + ' to ' + r.to) +
    '<table><tbody>' +
    '<tr><td>Period</td><td class="r">' + esc(i.from) + ' — ' + esc(i.to) + ' (' + i.months + ' months)</td></tr>' +
    '<tr><td>Profit for period</td><td class="r">' + money(i.profit) + '</td></tr>' +
    '<tr><td>Annualised profit</td><td class="r">' + money(i.annualised) + '</td></tr>' +
    '<tr><td>Basis</td><td class="r">' + esc(i.basis) + '</td></tr>' +
    '<tr><td>Estimated annual tax</td><td class="r">' + money(i.annualTax) + '</td></tr>' +
    '<tr class="tot"><td>First period (50%)</td><td class="r">' + money(i.firstPeriod) + '</td></tr>' +
    '<tr class="tot"><td>Second period (50%)</td><td class="r">' + money(i.secondPeriod) + '</td></tr>' +
    '</tbody></table>' +
    '<p style="font-size:11px">' + esc(i.disclaimer) + '</p>' +
    '<div class="foot">Worksheet only — not a submission.</div></div>');
}

export function printUifDeclaration() {
  const r = getPeriodRange(), u = computeUif(r.from, r.to);
  printHtml('<div class="print-doc">' + printCompanyBlock('UIF DECLARATION', r.from + ' to ' + r.to) +
    '<table><thead><tr><th>Employee</th><th>ID</th><th class="r">Gross</th><th class="r">Employee 1%</th><th class="r">Employer 1%</th><th class="r">Total</th></tr></thead><tbody>' +
    u.employees.map(x => '<tr><td>' + esc(x.name) + '</td><td>' + esc(x.idNo) + '</td><td class="r">' + money(x.gross) + '</td><td class="r">' + money(x.employee) + '</td><td class="r">' + money(x.employer) + '</td><td class="r">' + money(x.total) + '</td></tr>').join('') +
    '<tr class="tot"><td colspan="2">Total</td><td class="r">' + money(u.totals.gross) + '</td><td class="r">' + money(u.totals.employee) + '</td><td class="r">' + money(u.totals.employer) + '</td><td class="r">' + money(u.totals.total) + '</td></tr>' +
    '</tbody></table><div class="foot">Worksheet only — submit via uFiling.</div></div>');
}

export function printRoe() {
  const roe = computeRoe();
  printHtml('<div class="print-doc">' + printCompanyBlock('COIDA — RETURN OF EARNINGS WORKSHEET', roe.from + ' — ' + roe.to) +
    '<table><thead><tr><th>Employee</th><th>ID</th><th>Director?</th><th class="r">Annual earnings</th></tr></thead><tbody>' +
    roe.employees.map(x => '<tr><td>' + esc(x.name) + '</td><td>' + esc(x.idNo) + '</td><td>' + (x.isDirector ? 'Yes' : 'No') + '</td><td class="r">' + money(x.annual) + '</td></tr>').join('') +
    '<tr class="sub"><td colspan="3">Employee earnings</td><td class="r">' + money(roe.employeeEarnings) + '</td></tr>' +
    '<tr class="sub"><td colspan="3">Director earnings</td><td class="r">' + money(roe.directorEarnings) + '</td></tr>' +
    '<tr class="tot"><td colspan="3">Total earnings</td><td class="r">' + money(roe.totalEarnings) + '</td></tr>' +
    '</tbody></table>' +
    '<p style="font-size:11px">COIDA ref: <b>' + esc(roe.refs.coidaRef) + '</b> · Industry code: <b>' + esc(roe.refs.industryCode) + '</b></p>' +
    '<div class="foot">Worksheet only — submit via CF Online.</div></div>');
}

export function printFilingWorksheet(f) {
  const p = computePenalty(f);
  printHtml('<div class="print-doc">' + printCompanyBlock('FILING WORKSHEET', (FILING_TYPES[f.type] ? FILING_TYPES[f.type].label : f.type) + ' · ' + (f.period || '')) +
    '<table><tbody>' +
    '<tr><td>Type</td><td class="r">' + esc(FILING_TYPES[f.type] ? FILING_TYPES[f.type].label : f.type) + '</td></tr>' +
    '<tr><td>Period</td><td class="r">' + esc(f.period || '—') + '</td></tr>' +
    '<tr><td>Due date</td><td class="r">' + esc(f.dueDate || '—') + '</td></tr>' +
    '<tr><td>Amount</td><td class="r">' + money(f.amount) + '</td></tr>' +
    '<tr><td>Status</td><td class="r">' + esc(filingStatus(f)) + '</td></tr>' +
    (f.paymentRef ? '<tr><td>Payment reference</td><td class="r">' + esc(f.paymentRef) + '</td></tr>' : '') +
    (p.daysLate > 0 ? '<tr class="sub"><td>Days late</td><td class="r">' + p.daysLate + '</td></tr>' : '') +
    (p.penalty > 0 ? '<tr><td>Late payment penalty</td><td class="r">' + money(p.penalty) + '</td></tr>' : '') +
    (p.interest > 0 ? '<tr><td>Interest</td><td class="r">' + money(p.interest) + '</td></tr>' : '') +
    (p.total > 0 ? '<tr class="tot"><td>Total exposure</td><td class="r">' + money(p.total) + '</td></tr>' : '') +
    '</tbody></table>' +
    (p.basis ? '<p style="font-size:11px">' + esc(p.basis) + '</p>' : '') +
    '<div class="foot">Worksheet only — not a submission.</div></div>');
}
// in print.js, change these three declarations to `export function`
export function renderIncomeStatementTable(is) { ... }
export function renderBalanceSheetTable(bs) { ... }
export function renderCashFlowTable(cf) { ... }
