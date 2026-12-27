// =====================================================================
// print.js — Professional IFRS for SMEs AFS Pack & Document Printers
// =====================================================================
import { esc, fmtDate, todayISO, num, getPeriodRange, iso, parseISO } from './utils.js';
import { state } from './state.js';
import {
  money, vatSplit, computeVat201, computeEmp201, computeIrp6, computeUif, computeRoe,
  computeIncomeStatement, computeBalanceSheet, computeCashFlow, computePenalty, filingStatus,
  FILING_TYPES, getTerm, calcPayroll
} from './domain.js';

// ---------------------------------------------------------------------
// Inject professional A4 print stylesheet once
// ---------------------------------------------------------------------
function ensurePrintStyles() {
  if (document.getElementById('viewport-professional-print-css')) return;
  const style = document.createElement('style');
  style.id = 'viewport-professional-print-css';
  style.textContent = `
    @page { size: A4; margin: 16mm 14mm 18mm 14mm; }
    #print-root { display: none; }
    @media print {
      body > *:not(#print-root) { display: none !important; }
      #print-root { display: block !important; font-family: "Segoe UI", Arial, Helvetica, sans-serif; color: #0f172a; font-size: 10.5px; line-height: 1.45; }
      .no-print { display: none !important; }
      .afs-page, .print-doc { page-break-after: always; break-after: page; padding: 0; margin: 0; }
      .afs-page:last-child, .print-doc:last-child { page-break-after: auto; break-after: auto; }
      .afs-cover { min-height: 250mm; display: flex; flex-direction: column; justify-content: space-between; border: 2px solid #0f172a; padding: 20mm 16mm; box-sizing: border-box; }
      table { width: 100%; border-collapse: collapse; margin: 8px 0 12px; font-size: 10px; }
      th, td { padding: 4px 6px; vertical-align: top; text-align: left; }
      thead th { border-bottom: 2px solid #0f172a; border-top: 1px solid #0f172a; font-weight: 800; text-transform: uppercase; font-size: 9px; letter-spacing: .04em; }
      tbody tr td { border-bottom: 1px solid #e2e8f0; }
      .r, .num { text-align: right !important; font-variant-numeric: tabular-nums; white-space: nowrap; }
      tr.sub td { font-weight: 700; border-top: 1px solid #94a3b8; }
      tr.tot td { font-weight: 800; border-top: 1.5px solid #0f172a; border-bottom: 3px double #0f172a; background: #f8fafc; }
      tr.grand td { font-weight: 800; border-top: 2px solid #0f172a; border-bottom: 2.5px solid #0f172a; font-size: 10.5px; }
      .afs-header { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1.5px solid #0f172a; padding-bottom: 4px; margin-bottom: 10px; font-size: 9.5px; }
      .afs-footer { margin-top: 8px; padding-top: 4px; border-top: 1px solid #cbd5e1; font-size: 8.5px; color: #475569; display: flex; justify-content: space-between; }
      h2 { font-size: 14px; font-weight: 800; margin: 0 0 4px; text-transform: uppercase; letter-spacing: .04em; color: #0f172a; }
      h3 { font-size: 11.5px; font-weight: 800; margin: 12px 0 4px; color: #0f172a; }
      h4 { font-size: 10.5px; font-weight: 700; margin: 8px 0 3px; color: #1e293b; }
      p { margin: 4px 0; }
      .muted { color: #475569; font-size: 9.5px; }
      .sign-block { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 24px; }
      .sign-line { border-top: 1px solid #0f172a; margin-top: 32px; padding-top: 4px; font-size: 9.5px; }
    }
  `;
  document.head.appendChild(style);
}

function ensurePrintRoot() {
  ensurePrintStyles();
  let root = document.getElementById('print-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'print-root';
    document.body.appendChild(root);
  }
  return root;
}

export function printHtml(html) {
  const root = ensurePrintRoot();
  root.innerHTML = html;
  const go = () => requestAnimationFrame(() => setTimeout(() => window.print(), 80));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(go).catch(go);
  else setTimeout(go, 180);
}

// ---------------------------------------------------------------------
// Date & period helpers
// ---------------------------------------------------------------------
function shiftYear(dateStr, years) {
  try {
    const d = parseISO(dateStr) || new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const nd = new Date(d.getTime());
    nd.setFullYear(nd.getFullYear() + years);
    return iso(nd);
  } catch (_) {
    return dateStr;
  }
}

function safeNum(v) {
  const n = Number(v);
  return isFinite(n) ? n : 0;
}

// ---------------------------------------------------------------------
// Document Header & Company Block
// ---------------------------------------------------------------------
export function printCompanyBlock(docTitle, docRef) {
  docRef = docRef || '';
  const c = state.company || {}, isSchool = c.orgType === 'school';
  const orgTypeLabel = ({
    company: 'Company (Pty Ltd / CC)',
    sole_prop: 'Sole Proprietor',
    partnership: 'Partnership',
    npo: 'Non-Profit Organisation (NPO/NPC)',
    school: 'Educational Institution / School',
    trust: 'Trust',
    financial: 'Financial Services (NCR/FSP)'
  })[c.orgType] || c.orgType || 'Organisation';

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

// ---------------------------------------------------------------------
// Individual Document Printers (Invoice, Quote, Payslip)
// ---------------------------------------------------------------------
export function printInvoice(id) {
  const inv = (state.invoices || []).find(x => x.id === id);
  if (!inv) return;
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
    '<div class="sign-block"><div class="sign-line">Authorised Signatory</div><div class="sign-line">Date</div></div>' +
    '<div class="foot" style="margin-top:12px">Reference on payment: ' + esc(inv.invNo) + '. Due by ' + esc(fmtDate(inv.dueDate)) + '.</div>' +
  '</div>');
}

export function printQuote(id) {
  const q = (state.quotes || []).find(x => x.id === id);
  if (!q) return;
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
    '<div class="sign-block"><div class="sign-line">Accepted by (Client)</div><div class="sign-line">Date</div></div>' +
    '<div class="foot" style="margin-top:12px">This quotation is valid until ' + esc(fmtDate(q.dueDate)) + '.</div>' +
  '</div>');
}

export function printPayslips(empId) {
  const emps = state.employees || [], list = empId ? emps.filter(e => e.id === empId) : emps;
  if (!list.length) return alert('No employee selected.');
  const pages = list.map(emp => {
    const c = calcPayroll(emp, emps);
    return '<div class="print-doc" style="page-break-after:always;break-after:page;padding-bottom:16px">' +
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

// ---------------------------------------------------------------------
// IFRS for SMEs Statement Renderers (with comparative columns)
// ---------------------------------------------------------------------
export function renderIncomeStatementTable(is, priorIs) {
  const revCats = Object.keys(is?.revByCat || {}).sort();
  const expCats = Object.keys(is?.expByCat || {}).sort((a, b) => safeNum(is.expByCat[b]) - safeNum(is.expByCat[a]));
  const pRev = priorIs?.revByCat || {};
  const pExp = priorIs?.expByCat || {};
  const curr = state.company?.currency || 'R';

  return '<div class="table-wrap"><table class="stmt-table"><thead><tr>' +
    '<th>Statement of Comprehensive Income</th><th style="width:70px">Note</th><th class="r">Current Period (' + esc(curr) + ')</th><th class="r">Prior Period (' + esc(curr) + ')</th>' +
    '</tr></thead><tbody>' +
    '<tr><td><b>Revenue</b></td><td></td><td></td><td></td></tr>' +
    (revCats.length ? revCats.map(k => '<tr><td>&nbsp;&nbsp;' + esc(k) + '</td><td>3</td><td class="r">' + money(is.revByCat[k]) + '</td><td class="r">' + money(pRev[k] || 0) + '</td></tr>').join('') : '<tr><td>&nbsp;&nbsp;Sales / Service revenue</td><td>3</td><td class="r">' + money(is?.revenue || 0) + '</td><td class="r">' + money(priorIs?.revenue || 0) + '</td></tr>') +
    '<tr class="sub"><td>Total Revenue</td><td></td><td class="r">' + money(is?.revenue || 0) + '</td><td class="r">' + money(priorIs?.revenue || 0) + '</td></tr>' +
    '<tr><td><b>Operating Expenses</b></td><td></td><td></td><td></td></tr>' +
    (expCats.length ? expCats.map(k => '<tr><td>&nbsp;&nbsp;' + esc(k) + '</td><td>3</td><td class="r">' + money(is.expByCat[k]) + '</td><td class="r">' + money(pExp[k] || 0) + '</td></tr>').join('') : '<tr><td>&nbsp;&nbsp;Operating expenses</td><td>3</td><td class="r">' + money(is?.expenses || 0) + '</td><td class="r">' + money(priorIs?.expenses || 0) + '</td></tr>') +
    '<tr class="sub"><td>Total Operating Expenses</td><td></td><td class="r">' + money(is?.expenses || 0) + '</td><td class="r">' + money(priorIs?.expenses || 0) + '</td></tr>' +
    '<tr class="tot"><td>' + esc(getTerm('profit') || 'Profit / (Loss) for the Period') + '</td><td></td><td class="r">' + money(is?.profit || 0) + '</td><td class="r">' + money(priorIs?.profit || 0) + '</td></tr>' +
    '<tr><td>Other comprehensive income</td><td></td><td class="r">' + money(0) + '</td><td class="r">' + money(0) + '</td></tr>' +
    '<tr class="grand"><td>Total Comprehensive Income for the Period</td><td></td><td class="r">' + money(is?.profit || 0) + '</td><td class="r">' + money(priorIs?.profit || 0) + '</td></tr>' +
    '</tbody></table></div>';
}

export function renderBalanceSheetTable(bs, priorBs) {
  const row = (label, currVal, priorVal, cls, note) => '<tr class="' + (cls || '') + '"><td>' + label + '</td><td>' + (note || '') + '</td><td class="r">' + (currVal === null || currVal === undefined ? '' : money(currVal)) + '</td><td class="r">' + (priorVal === null || priorVal === undefined ? '' : money(priorVal)) + '</td></tr>';
  const curr = state.company?.currency || 'R';
  const p = priorBs || {};

  return '<div class="table-wrap"><table class="stmt-table"><thead><tr>' +
    '<th>Statement of Financial Position</th><th style="width:60px">Note</th><th class="r">As at Period End (' + esc(curr) + ')</th><th class="r">Prior Period (' + esc(curr) + ')</th>' +
    '</tr></thead><tbody>' +
    row('<b>ASSETS</b>', null, null, 'sub') +
    row('Non-current assets', null, null) +
    row('&nbsp;&nbsp;Property, plant and equipment (NBV)', bs?.ppeNbv, p.ppeNbv, '', '4') +
    row('&nbsp;&nbsp;Other non-current assets', bs?.otherNca, p.otherNca, '', '4') +
    row('<i>Total non-current assets</i>', bs?.totalNonCurrentAssets, p.totalNonCurrentAssets, 'sub') +
    row('Current assets', null, null) +
    row('&nbsp;&nbsp;Inventories', bs?.inventory, p.inventory, '', '5') +
    row('&nbsp;&nbsp;Trade and other receivables', bs?.tradeReceivables, p.tradeReceivables, '', '5') +
    row('&nbsp;&nbsp;Cash and cash equivalents', bs?.cash, p.cash, '', '6') +
    row('<i>Total current assets</i>', bs?.totalCurrentAssets, p.totalCurrentAssets, 'sub') +
    row('<b>TOTAL ASSETS</b>', bs?.totalAssets, p.totalAssets, 'grand') +
    row('<b>EQUITY AND LIABILITIES</b>', null, null, 'sub') +
    row('Equity', null, null) +
    row('&nbsp;&nbsp;Share capital / Partner contributions', state.company?.openingRetainedEarnings || 0, state.company?.openingRetainedEarnings || 0, '', '7') +
    row('&nbsp;&nbsp;' + esc(getTerm('retained') || 'Retained earnings / Accumulated surplus'), bs?.retainedEarnings, p.retainedEarnings, '', '7') +
    row('<i>Total equity</i>', bs?.totalEquity, p.totalEquity, 'sub') +
    row('Non-current liabilities', null, null) +
    row('&nbsp;&nbsp;Long-term borrowings / loans', bs?.longTermLoans, p.longTermLoans, '', '8') +
    row('&nbsp;&nbsp;Deferred tax liability', bs?.deferredTax, p.deferredTax, '', '9') +
    row('<i>Total non-current liabilities</i>', bs?.totalNonCurrentLiabilities, p.totalNonCurrentLiabilities, 'sub') +
    row('Current liabilities', null, null) +
    row('&nbsp;&nbsp;Trade and other payables', bs?.tradePayables, p.tradePayables, '', '8') +
    row('<i>Total current liabilities</i>', bs?.totalCurrentLiabilities, p.totalCurrentLiabilities, 'sub') +
    row('<i>Total liabilities</i>', bs?.totalLiabilities, p.totalLiabilities, 'sub') +
    row('<b>TOTAL EQUITY AND LIABILITIES</b>', (bs?.totalEquity || 0) + (bs?.totalLiabilities || 0), (p.totalEquity || 0) + (p.totalLiabilities || 0), 'grand') +
    '</tbody></table></div>' +
    (bs && Math.abs(safeNum(bs.balanceCheck)) > 1
      ? '<p class="muted" style="color:#b45309">Reconciliation difference: ' + money(bs.balanceCheck) + '. Please verify opening balances and asset values.</p>'
      : '<p class="muted" style="color:#047857">Balance sheet reconciles in accordance with IFRS for SMEs Section 4.</p>');
}

export function renderCashFlowTable(cf, priorCf) {
  const row = (label, val, pVal, cls) => '<tr class="' + (cls || '') + '"><td>' + label + '</td><td class="r">' + (val === null || val === undefined ? '' : money(val)) + '</td><td class="r">' + (pVal === null || pVal === undefined ? '' : money(pVal)) + '</td></tr>';
  const curr = state.company?.currency || 'R';
  const p = priorCf || {};

  return '<div class="table-wrap"><table class="stmt-table"><thead><tr>' +
    '<th>Statement of Cash Flows</th><th class="r">Current Period (' + esc(curr) + ')</th><th class="r">Prior Period (' + esc(curr) + ')</th>' +
    '</tr></thead><tbody>' +
    row('Cash flows from operating activities', null, null, 'sub') +
    row('&nbsp;&nbsp;' + esc(getTerm('profit') || 'Profit for the period'), cf?.profit, p.profit) +
    row('&nbsp;&nbsp;Adjustments for depreciation', cf?.dep, p.dep) +
    row('<i>Net cash from operating activities</i>', safeNum(cf?.profit) + safeNum(cf?.dep), safeNum(p.profit) + safeNum(p.dep), 'sub') +
    row('Cash flows from investing activities', null, null, 'sub') +
    row('&nbsp;&nbsp;Acquisition of property, plant and equipment', 0, 0) +
    row('<i>Net cash used in investing activities</i>', 0, 0, 'sub') +
    row('Cash flows from financing activities', null, null, 'sub') +
    row('&nbsp;&nbsp;Partner drawings / dividends', 0, 0) +
    row('<i>Net cash from financing activities</i>', 0, 0, 'sub') +
    row('<b>Net increase / (decrease) in cash and cash equivalents</b>', cf?.netChange, p.netChange, 'tot') +
    row('Cash and cash equivalents at beginning of period', cf?.openingCash, p.openingCash) +
    row('<b>Cash and cash equivalents at end of period</b>', cf?.closingCash, p.closingCash, 'grand') +
    '</tbody></table></div>';
}

export function renderEquityChangesTable(is, bs) {
  const curr = state.company?.currency || 'R';
  const opening = safeNum(state.company?.openingRetainedEarnings);
  const profit = safeNum(is?.profit);
  const drawings = (state.drawings || []).reduce((s, d) => s + safeNum(d.amount), 0);
  const closing = opening + profit - drawings;
  return '<div class="table-wrap"><table class="stmt-table"><thead><tr>' +
    '<th>Statement of Changes in Equity</th><th class="r">Share Capital / Contributions</th><th class="r">Retained Earnings</th><th class="r">Total Equity (' + esc(curr) + ')</th>' +
    '</tr></thead><tbody>' +
    '<tr><td>Balance at beginning of period</td><td class="r">' + money(opening) + '</td><td class="r">' + money(0) + '</td><td class="r">' + money(opening) + '</td></tr>' +
    '<tr><td>Total comprehensive income / (loss) for the period</td><td class="r">' + money(0) + '</td><td class="r">' + money(profit) + '</td><td class="r">' + money(profit) + '</td></tr>' +
    '<tr><td>Partner drawings / distributions</td><td class="r">' + money(0) + '</td><td class="r">(' + money(drawings) + ')</td><td class="r">(' + money(drawings) + ')</td></tr>' +
    '<tr class="grand"><td>Balance at end of period</td><td class="r">' + money(opening) + '</td><td class="r">' + money(profit - drawings) + '</td><td class="r">' + money(closing) + '</td></tr>' +
    '</tbody></table></div>';
}

export function renderBankReconciliationTable(bs) {
  const bankBal = safeNum(state.company?.bankBalance);
  const bookCash = safeNum(bs?.cash);
  const diff = bankBal - bookCash;
  const curr = state.company?.currency || 'R';
  return '<div class="table-wrap"><table class="stmt-table"><thead><tr><th>Bank Reconciliation Statement</th><th class="r">Amount (' + esc(curr) + ')</th></tr></thead><tbody>' +
    '<tr><td>Balance per bank statement</td><td class="r">' + money(bankBal) + '</td></tr>' +
    '<tr><td>Balance per cash book / general ledger</td><td class="r">' + money(bookCash) + '</td></tr>' +
    '<tr class="tot"><td>Unreconciled difference</td><td class="r">' + money(diff) + '</td></tr>' +
    '</tbody></table></div>';
}

// ---------------------------------------------------------------------
// Individual Statements Print
// ---------------------------------------------------------------------
export function printIncomeStatement() {
  const r = getPeriodRange();
  const pFrom = shiftYear(r.from, -1), pTo = shiftYear(r.to, -1);
  const is = computeIncomeStatement(r.from, r.to);
  let priorIs = null;
  try { priorIs = computeIncomeStatement(pFrom, pTo); } catch (_) {}
  printHtml('<div class="print-doc">' +
    printCompanyBlock('STATEMENT OF COMPREHENSIVE INCOME', r.from + ' to ' + r.to) +
    renderIncomeStatementTable(is, priorIs) +
    '<div class="foot">' + esc(state.company.assuranceLevel || 'Prepared in accordance with IFRS for SMEs') + '</div></div>');
}

export function printBalanceSheet() {
  const r = getPeriodRange();
  const pTo = shiftYear(r.to, -1);
  const bs = computeBalanceSheet(r.to);
  let priorBs = null;
  try { priorBs = computeBalanceSheet(pTo); } catch (_) {}
  printHtml('<div class="print-doc">' +
    printCompanyBlock('STATEMENT OF FINANCIAL POSITION', 'as at ' + r.to) +
    renderBalanceSheetTable(bs, priorBs) +
    '<div class="foot">' + esc(state.company.assuranceLevel || 'Prepared in accordance with IFRS for SMEs') + '</div></div>');
}

export function printCashFlow() {
  const r = getPeriodRange();
  const pFrom = shiftYear(r.from, -1), pTo = shiftYear(r.to, -1);
  const cf = computeCashFlow(r.from, r.to);
  let priorCf = null;
  try { priorCf = computeCashFlow(pFrom, pTo); } catch (_) {}
  printHtml('<div class="print-doc">' +
    printCompanyBlock('STATEMENT OF CASH FLOWS', r.from + ' to ' + r.to) +
    renderCashFlowTable(cf, priorCf) +
    '<div class="foot">' + esc(state.company.assuranceLevel || 'Prepared in accordance with IFRS for SMEs') + '</div></div>');
}

// ---------------------------------------------------------------------
// Full IFRS for SMEs Annual Financial Statements Pack (Cover to Notes)
// ---------------------------------------------------------------------
export function printAfsPack() {
  const r = getPeriodRange();
  const pFrom = shiftYear(r.from, -1), pTo = shiftYear(r.to, -1);
  const is = computeIncomeStatement(r.from, r.to);
  const bs = computeBalanceSheet(r.to);
  const cf = computeCashFlow(r.from, r.to);
  let priorIs = null, priorBs = null, priorCf = null;
  try { priorIs = computeIncomeStatement(pFrom, pTo); } catch (_) {}
  try { priorBs = computeBalanceSheet(pTo); } catch (_) {}
  try { priorCf = computeCashFlow(pFrom, pTo); } catch (_) {}

  const c = state.company || {};
  const vat = computeVat201(r.from, r.to);
  const emp = computeEmp201(r.from, r.to);
  const irp = computeIrp6(r.from, r.to);
  const assets = bs?.assetRows || (state.assets || []).map(a => {
    const cost = safeNum(a.cost), life = Math.max(1, safeNum(a.life || 5)), salvage = safeNum(a.salvage);
    const annual = Math.max(0, (cost - salvage) / life);
    return { a, d: { annual, accum: annual, nbv: Math.max(0, cost - annual) } };
  });

  // Page 1: Cover Page
  const coverPage = '<div class="afs-page"><div class="afs-cover">' +
    '<div>' +
      '<div style="font-size:10px;font-weight:800;letter-spacing:.18em;text-transform:uppercase;color:#475569">Annual Financial Statements</div>' +
      '<div style="height:3px;width:60px;background:#0f172a;margin:8px 0 24px"></div>' +
      '<h1 style="font-size:26px;font-weight:800;letter-spacing:-.02em;margin:0 0 6px">' + esc(c.name || 'Organisation') + '</h1>' +
      '<div style="font-size:12px;color:#334155">' + (c.regNo ? 'Registration No: ' + esc(c.regNo) : '') + '</div>' +
      (c.taxId ? '<div style="font-size:12px;color:#334155">Income Tax Ref: ' + esc(c.taxId) + '</div>' : '') +
      (c.vatNo ? '<div style="font-size:12px;color:#334155">VAT Registration No: ' + esc(c.vatNo) + '</div>' : '') +
    '</div>' +
    '<div style="margin:28px 0;padding:16px;border-left:4px solid #0f172a;background:#f8fafc">' +
      '<div style="font-size:15px;font-weight:800">FOR THE FINANCIAL YEAR ENDED ' + esc(fmtDate(r.to)).toUpperCase() + '</div>' +
      '<div style="font-size:11px;color:#475569;margin-top:4px">Reporting Period: ' + esc(r.from) + ' to ' + esc(r.to) + '</div>' +
      '<div style="font-size:11px;color:#475569;margin-top:2px">Framework: International Financial Reporting Standard for Small and Medium-sized Entities (IFRS for SMEs)</div>' +
    '</div>' +
    '<div>' +
      '<table style="font-size:10px;margin:0 0 16px"><tbody>' +
        '<tr><td>Assurance / Report Level</td><td class="r"><b>' + esc(c.accReportType || 'Compilation Report') + '</b></td></tr>' +
        '<tr><td>Prepared by</td><td class="r">' + esc(c.accName || '—') + (c.accFirm ? ' (' + esc(c.accFirm) + ')' : '') + '</td></tr>' +
        '<tr><td>Professional Body / Membership</td><td class="r">' + esc(c.accBody || '—') + (c.accNumber ? ' · ' + esc(c.accNumber) : '') + '</td></tr>' +
        '<tr><td>Place & Date of Report</td><td class="r">' + esc(c.accCity || '—') + ' · ' + esc(c.accReportDate || todayISO()) + '</td></tr>' +
      '</tbody></table>' +
      '<div style="font-size:9px;color:#64748b">' + esc(c.assuranceLevel || 'These financial statements have been prepared in accordance with IFRS for SMEs.') + '</div>' +
    '</div>' +
  '</div></div>';

  // Page 2: Table of Contents
  const tocPage = '<div class="afs-page">' +
    '<div class="afs-header"><span>' + esc(c.name || 'Organisation') + '</span><span>Annual Financial Statements — ' + esc(r.to) + '</span></div>' +
    '<h2>Table of Contents</h2>' +
    '<table><tbody>' +
      '<tr><td>Corporate Information & General Details</td><td class="r">3</td></tr>' +
      '<tr><td>Directors\' / Governing Body Responsibilities and Approval</td><td class="r">4</td></tr>' +
      '<tr><td>Accountant\'s / Independent Compilation Report</td><td class="r">5</td></tr>' +
      '<tr><td>Statement of Comprehensive Income</td><td class="r">6</td></tr>' +
      '<tr><td>Statement of Financial Position</td><td class="r">7</td></tr>' +
      '<tr><td>Statement of Changes in Equity</td><td class="r">8</td></tr>' +
      '<tr><td>Statement of Cash Flows</td><td class="r">9</td></tr>' +
      '<tr><td>Bank Reconciliation Statement</td><td class="r">10</td></tr>' +
      '<tr><td>Notes to the Financial Statements (1 – 11)</td><td class="r">11 – 16</td></tr>' +
    '</tbody></table>' +
    '<div class="afs-footer"><span>IFRS for SMEs</span><span>Page 2</span></div>' +
  '</div>';

  // Page 3: Corporate Information
  const corpPage = '<div class="afs-page">' +
    '<div class="afs-header"><span>' + esc(c.name || 'Organisation') + '</span><span>Corporate Information</span></div>' +
    '<h2>Corporate Information</h2>' +
    '<table><tbody>' +
      '<tr><td style="width:35%"><b>Registered Name</b></td><td>' + esc(c.name || '—') + '</td></tr>' +
      '<tr><td><b>Entity Type</b></td><td>' + esc(c.orgType || 'Company') + '</td></tr>' +
      '<tr><td><b>Country of Incorporation</b></td><td>' + esc(c.country || 'South Africa') + '</td></tr>' +
      '<tr><td><b>Registration Number</b></td><td>' + esc(c.regNo || '—') + '</td></tr>' +
      '<tr><td><b>Income Tax Reference</b></td><td>' + esc(c.taxId || '—') + '</td></tr>' +
      '<tr><td><b>VAT Registration Number</b></td><td>' + esc(c.vatNo || '—') + '</td></tr>' +
      '<tr><td><b>PAYE / UIF / SDL / COIDA</b></td><td>' + [c.payeRef, c.uifRef, c.sdlRef, c.coidaRef].filter(Boolean).join(' · ') || '—' + '</td></tr>' +
      '<tr><td><b>NCR / FSP License</b></td><td>' + [c.ncrNo, c.fspNo].filter(Boolean).join(' · ') || '—' + '</td></tr>' +
      '<tr><td><b>Registered Office / Business Address</b></td><td>' + esc(c.address || '—') + '</td></tr>' +
      '<tr><td><b>Telephone / Email</b></td><td>' + esc(c.phone || '—') + ' · ' + esc(c.email || '—') + '</td></tr>' +
      '<tr><td><b>Directors / Governing Body</b></td><td>' + esc(c.directors || '—') + '</td></tr>' +
      '<tr><td><b>Company Secretary</b></td><td>' + esc(c.accSecretary || '—') + '</td></tr>' +
      '<tr><td><b>Accountant / Auditor</b></td><td>' + esc(c.accName || '—') + (c.accFirm ? ' · ' + esc(c.accFirm) : '') + '</td></tr>' +
      '<tr><td><b>Bankers</b></td><td>' + esc(c.bankName || '—') + (c.bankBranchName ? ' · ' + esc(c.bankBranchName) : '') + '</td></tr>' +
      '<tr><td><b>Financial Year End</b></td><td>' + esc(c.finYearEnd || r.to) + '</td></tr>' +
      '<tr><td><b>Presentation Currency</b></td><td>South African Rand (' + esc(c.currency || 'R') + ')</td></tr>' +
    '</tbody></table>' +
    '<div class="afs-footer"><span>IFRS for SMEs</span><span>Page 3</span></div>' +
  '</div>';

  // Page 4: Directors' Responsibilities
  const respPage = '<div class="afs-page">' +
    '<div class="afs-header"><span>' + esc(c.name || 'Organisation') + '</span><span>Directors\' Responsibilities</span></div>' +
    '<h2>Directors\' / Governing Body Responsibilities and Approval</h2>' +
    '<p>The directors / governing body are responsible for the maintenance of adequate accounting records and the preparation and presentation of the financial statements in accordance with the International Financial Reporting Standard for Small and Medium-sized Entities (IFRS for SMEs).</p>' +
    '<p>They are also responsible for the safeguarding of the assets of the entity, for taking reasonable steps to prevent and detect fraud and other irregularities, and for maintaining an effective system of internal control.</p>' +
    '<p>The financial statements have been prepared on the going concern basis, based on the information currently available, and it is the directors\' belief that the entity will continue in operation for the foreseeable future.</p>' +
    '<p>The financial statements were approved by the board / governing body and are signed on its behalf by:</p>' +
    '<div class="sign-block"><div class="sign-line">Director / Chairperson</div><div class="sign-line">Date: ' + esc(todayISO()) + '</div></div>' +
    '<div class="afs-footer"><span>IFRS for SMEs</span><span>Page 4</span></div>' +
  '</div>';

  // Page 5: Accountant's Report
  const reportPage = '<div class="afs-page">' +
    '<div class="afs-header"><span>' + esc(c.name || 'Organisation') + '</span><span>Accountant\'s Report</span></div>' +
    '<h2>' + esc(c.accReportType || 'Compilation Report') + '</h2>' +
    '<p><b>To the Directors / Management of ' + esc(c.name || 'Organisation') + '</b></p>' +
    '<p>We have compiled the accompanying statement of financial position of ' + esc(c.name || 'Organisation') + ' as at ' + esc(fmtDate(r.to)) + ', and the accompanying statements of comprehensive income, changes in equity and cash flows for the period ended ' + esc(fmtDate(r.to)) + ', in accordance with the International Financial Reporting Standard for Small and Medium-sized Entities (IFRS for SMEs).</p>' +
    '<p>We performed this compilation engagement in accordance with International Standard on Related Services (ISRS) 4410 applicable to compilation engagements. We have applied our professional expertise to assist management in the preparation and presentation of the financial statements in accordance with the applicable financial reporting framework.</p>' +
    '<p>' + esc(c.accBasis || 'In common with similar organisations, it is not feasible to institute accounting controls over cash collections prior to initial entry of transactions in the accounting records. Accordingly, it was impractical for us to extend our examination beyond the receipts actually recorded.') + '</p>' +
    '<p>' + esc(c.accOpinion || 'The financial statements have been prepared in accordance with IFRS for SMEs and fairly present, in all material respects, the financial position, results of operations and cash flows of the entity.') + '</p>' +
    '<div class="sign-block"><div class="sign-line">' + esc(c.accName || 'Accountant / Auditor') + '<br>' + esc(c.accDesignation || '') + (c.accBody ? ' · ' + esc(c.accBody) : '') + (c.accNumber ? ' No. ' + esc(c.accNumber) : '') + (c.accFirm ? '<br>' + esc(c.accFirm) : '') + '</div><div class="sign-line">' + esc(c.accCity || '') + '<br>' + esc(c.accReportDate || todayISO()) + '</div></div>' +
    '<div class="afs-footer"><span>IFRS for SMEs</span><span>Page 5</span></div>' +
  '</div>';

  // Page 6: Statement of Comprehensive Income
  const incPage = '<div class="afs-page">' +
    '<div class="afs-header"><span>' + esc(c.name || 'Organisation') + '</span><span>Statement of Comprehensive Income</span></div>' +
    '<h2>Statement of Comprehensive Income</h2>' +
    '<p class="muted">For the period ' + esc(r.from) + ' to ' + esc(r.to) + ' (with comparative prior period figures)</p>' +
    renderIncomeStatementTable(is, priorIs) +
    '<div class="afs-footer"><span>IFRS for SMEs Section 5</span><span>Page 6</span></div>' +
  '</div>';

  // Page 7: Statement of Financial Position
  const bsPage = '<div class="afs-page">' +
    '<div class="afs-header"><span>' + esc(c.name || 'Organisation') + '</span><span>Statement of Financial Position</span></div>' +
    '<h2>Statement of Financial Position</h2>' +
    '<p class="muted">As at ' + esc(fmtDate(r.to)) + ' (with comparative prior period figures)</p>' +
    renderBalanceSheetTable(bs, priorBs) +
    '<div class="afs-footer"><span>IFRS for SMEs Section 4 & 6</span><span>Page 7</span></div>' +
  '</div>';

  // Page 8: Statement of Changes in Equity
  const eqPage = '<div class="afs-page">' +
    '<div class="afs-header"><span>' + esc(c.name || 'Organisation') + '</span><span>Statement of Changes in Equity</span></div>' +
    '<h2>Statement of Changes in Equity</h2>' +
    '<p class="muted">For the period ' + esc(r.from) + ' to ' + esc(r.to) + '</p>' +
    renderEquityChangesTable(is, bs) +
    '<div class="afs-footer"><span>IFRS for SMEs Section 6</span><span>Page 8</span></div>' +
  '</div>';

  // Page 9: Statement of Cash Flows
  const cfPage = '<div class="afs-page">' +
    '<div class="afs-header"><span>' + esc(c.name || 'Organisation') + '</span><span>Statement of Cash Flows</span></div>' +
    '<h2>Statement of Cash Flows</h2>' +
    '<p class="muted">For the period ' + esc(r.from) + ' to ' + esc(r.to) + '</p>' +
    renderCashFlowTable(cf, priorCf) +
    '<div class="afs-footer"><span>IFRS for SMEs Section 7</span><span>Page 9</span></div>' +
  '</div>';

  // Page 10: Bank Reconciliation
  const reconPage = '<div class="afs-page">' +
    '<div class="afs-header"><span>' + esc(c.name || 'Organisation') + '</span><span>Bank Reconciliation Statement</span></div>' +
    '<h2>Bank Reconciliation Statement</h2>' +
    '<p class="muted">As at ' + esc(fmtDate(r.to)) + '</p>' +
    renderBankReconciliationTable(bs) +
    '<div class="afs-footer"><span>Management Accounts Supporting Schedule</span><span>Page 10</span></div>' +
  '</div>';

  // Pages 11-16: Notes to Financial Statements
  const assetRowsHtml = assets.map(r2 =>
    '<tr><td>' + esc(r2.a.name || '') + '</td><td>' + esc(r2.a.category || '') + '</td><td>' + esc(r2.a.date || '') + '</td>' +
    '<td class="r">' + money(r2.a.cost) + '</td><td class="r">' + money(r2.d.accum) + '</td><td class="r"><b>' + money(r2.d.nbv) + '</b></td></tr>'
  ).join('');

  const partnersHtml = (state.partners || []).length
    ? '<table><thead><tr><th>Partner / Shareholder</th><th class="r">Share %</th><th class="r">Contribution</th><th>Agreement Reference</th></tr></thead><tbody>' +
      state.partners.map(p => '<tr><td>' + esc(p.name || '') + '</td><td class="r">' + num(p.share) + '%</td><td class="r">' + money(p.contribution) + '</td><td>' + esc(p.agreement || '—') + '</td></tr>').join('') +
      '</tbody></table>'
    : '<p class="muted">No related party disclosures recorded for the period.</p>';

  const empRowsHtml = (emp?.employees || []).length
    ? '<table><thead><tr><th>Employee</th><th>ID Number</th><th class="r">Gross</th><th class="r">PAYE</th><th class="r">UIF (1%)</th><th class="r">SDL</th><th class="r">Net</th></tr></thead><tbody>' +
      emp.employees.map(x => '<tr><td>' + esc(x.name) + '</td><td>' + esc(x.idNo || '—') + '</td><td class="r">' + money(x.gross) + '</td><td class="r">' + money(x.paye) + '</td><td class="r">' + money(x.uif) + '</td><td class="r">' + money(x.sdl) + '</td><td class="r">' + money(x.net) + '</td></tr>').join('') +
      '</tbody></table>'
    : '<p class="muted">No employees recorded during the period.</p>';

  const notesPage1 = '<div class="afs-page">' +
    '<div class="afs-header"><span>' + esc(c.name || 'Organisation') + '</span><span>Notes to the Financial Statements</span></div>' +
    '<h2>Notes to the Financial Statements</h2>' +
    '<h3>1. General Information & Basis of Preparation</h3>' +
    '<p>' + esc(c.name || 'The entity') + ' is incorporated in ' + esc(c.country || 'South Africa') + ' and operates in ' + esc(c.natureOfBusiness || 'general commerce and services') + '. The financial statements for the period ' + esc(r.from) + ' to ' + esc(r.to) + ' have been prepared in accordance with the International Financial Reporting Standard for Small and Medium-sized Entities (IFRS for SMEs).</p>' +
    '<p>The financial statements are prepared on the historical cost basis, except where otherwise stated, and in South African Rand (' + esc(c.currency || 'R') + '). The preparation of financial statements in conformity with IFRS for SMEs requires the use of estimates and assumptions that affect reported amounts.</p>' +
    '<h3>2. Significant Accounting Policies</h3>' +
    '<p><b>2.1 Revenue recognition:</b> Revenue is recognised when the significant risks and rewards of ownership have transferred to the buyer, or when services are rendered, measured at the fair value of consideration received or receivable net of VAT.</p>' +
    '<p><b>2.2 Property, plant and equipment:</b> Items of property, plant and equipment are measured at cost less accumulated depreciation and accumulated impairment losses. Depreciation is calculated on a straight-line basis over the estimated useful lives of the assets.</p>' +
    '<p><b>2.3 Inventories:</b> Inventories are measured at the lower of cost and estimated selling price less costs to complete and sell.</p>' +
    '<p><b>2.4 Trade receivables and payables:</b> Trade receivables and payables are recognised at transaction price and subsequently at amortised cost less impairment.</p>' +
    '<p><b>2.5 Employee benefits:</b> Short-term employee benefits, including salaries, PAYE, UIF and SDL obligations, are recognised as an expense as the related service is rendered.</p>' +
    '<p><b>2.6 Taxation:</b> Current tax is calculated in accordance with South African Income Tax legislation (including Small Business Corporation rules where applicable). Deferred tax is recognised for temporary differences between carrying amounts and tax bases.</p>' +
    '<h3>3. Revenue & Operating Expenses</h3>' +
    '<table><thead><tr><th>Category</th><th class="r">Current Period</th><th class="r">Prior Period</th></tr></thead><tbody>' +
    Object.keys(is?.revByCat || {}).sort().map(k => '<tr><td>Revenue — ' + esc(k) + '</td><td class="r">' + money(is.revByCat[k]) + '</td><td class="r">' + money(priorIs?.revByCat?.[k] || 0) + '</td></tr>').join('') +
    '<tr class="sub"><td>Total Revenue</td><td class="r">' + money(is?.revenue || 0) + '</td><td class="r">' + money(priorIs?.revenue || 0) + '</td></tr>' +
    '</tbody></table>' +
    '<div class="afs-footer"><span>Notes to the Financial Statements</span><span>Page 11</span></div>' +
  '</div>';

  const notesPage2 = '<div class="afs-page">' +
    '<div class="afs-header"><span>' + esc(c.name || 'Organisation') + '</span><span>Notes to the Financial Statements</span></div>' +
    '<h3>4. Property, Plant and Equipment</h3>' +
    '<table><thead><tr><th>Asset</th><th>Category</th><th>Acquired</th><th class="r">Cost</th><th class="r">Accum. Dep.</th><th class="r">NBV</th></tr></thead><tbody>' +
    (assetRowsHtml || '<tr><td colspan="6" class="empty">No property, plant and equipment recorded.</td></tr>') +
    '</tbody></table>' +
    '<h3>5. Inventories, Trade Receivables & Payables</h3>' +
    '<table><tbody>' +
      '<tr><td>Inventories on hand</td><td class="r">' + money(bs?.inventory || 0) + '</td></tr>' +
      '<tr><td>Trade and other receivables</td><td class="r">' + money(bs?.tradeReceivables || 0) + '</td></tr>' +
      '<tr><td>Trade and other payables</td><td class="r">' + money(bs?.tradePayables || 0) + '</td></tr>' +
    '</tbody></table>' +
    '<h3>6. Cash and Cash Equivalents / Bank Reconciliation</h3>' +
    renderBankReconciliationTable(bs) +
    '<h3>7. Capital, Retained Earnings & Partner Contributions</h3>' +
    partnersHtml +
    '<div class="afs-footer"><span>Notes to the Financial Statements</span><span>Page 12</span></div>' +
  '</div>';

  const notesPage3 = '<div class="afs-page">' +
    '<div class="afs-header"><span>' + esc(c.name || 'Organisation') + '</span><span>Notes to the Financial Statements</span></div>' +
    '<h3>8. Employee Benefits & Payroll Obligations</h3>' +
    empRowsHtml +
    '<h3>9. Taxation (VAT, Normal Tax & Provisional Tax)</h3>' +
    '<table><tbody>' +
      '<tr><td>VAT Output Tax</td><td class="r">' + money(vat?.outputTax || 0) + '</td></tr>' +
      '<tr><td>VAT Input Tax</td><td class="r">(' + money(vat?.inputTax || 0) + ')</td></tr>' +
      '<tr class="sub"><td>Net VAT Payable / (Refundable)</td><td class="r">' + money(vat?.vatPayable || 0) + '</td></tr>' +
      '<tr><td>Estimated Normal Tax (Annualised)</td><td class="r">' + money(irp?.annualTax || 0) + '</td></tr>' +
      '<tr><td>Deferred Tax Liability</td><td class="r">' + money(bs?.deferredTax || 0) + '</td></tr>' +
    '</tbody></table>' +
    '<h3>10. Going Concern & Subsequent Events</h3>' +
    '<p>The financial statements have been prepared on the going-concern basis. Management has assessed the entity\'s ability to continue as a going concern and has no reason to believe that the entity will not remain operational for the foreseeable future. No material events occurred after the reporting date requiring adjustment or disclosure.</p>' +
    '<h3>11. Approval of Financial Statements</h3>' +
    '<p>The annual financial statements were authorised for issue by the directors / governing body on ' + esc(fmtDate(c.accReportDate || todayISO())) + '.</p>' +
    '<div class="sign-block"><div class="sign-line">Director / Accounting Officer</div><div class="sign-line">' + esc(c.accName || 'Accountant / Auditor') + '</div></div>' +
    '<div class="afs-footer"><span>Notes to the Financial Statements</span><span>Page 13</span></div>' +
  '</div>';

  printHtml(coverPage + tocPage + corpPage + respPage + reportPage + incPage + bsPage + eqPage + cfPage + reconPage + notesPage1 + notesPage2 + notesPage3);
}

// ---------------------------------------------------------------------
// SARS / Labour Worksheets
// ---------------------------------------------------------------------
export function printVat201() {
  const r = getPeriodRange();
  const v = computeVat201(r.from, r.to), c = state.company || {};
  printHtml('<div class="print-doc">' + printCompanyBlock('VAT201 — VALUE-ADDED TAX RETURN WORKSHEET', r.from + ' to ' + r.to) +
    '<table><thead><tr><th>Field</th><th class="r">Amount (' + esc(c.currency || 'R') + ')</th></tr></thead><tbody>' +
    '<tr><td>1. Standard rate supplies (excl. VAT)</td><td class="r">' + money(v?.stdIn || 0) + '</td></tr>' +
    '<tr><td>2. Zero-rated supplies</td><td class="r">' + money(v?.zeroIn || 0) + '</td></tr>' +
    '<tr><td>3. Exempt supplies</td><td class="r">' + money(v?.exemptIn || 0) + '</td></tr>' +
    '<tr class="sub"><td>4. Total supplies</td><td class="r">' + money(v?.totalSupplies || 0) + '</td></tr>' +
    '<tr><td>5. Output VAT</td><td class="r">' + money(v?.outputTax || 0) + '</td></tr>' +
    '<tr><td>6. Standard rate supplies (expenses, excl. VAT)</td><td class="r">' + money(v?.stdInExp || 0) + '</td></tr>' +
    '<tr><td>7. Input VAT</td><td class="r">' + money(v?.inputTax || 0) + '</td></tr>' +
    '<tr class="tot"><td>VAT payable / (refundable)</td><td class="r">' + money(v?.vatPayable || 0) + '</td></tr>' +
    '</tbody></table>' +
    '<p style="font-size:11px">VAT registration number: <b>' + esc(c.vatNo || '—') + '</b>. Rate applied: ' + (v?.rate ?? 15) + '%.</p>' +
    '<div class="foot">Worksheet only — not a submission. Use the SARS eFiling portal to submit VAT201.</div></div>');
}

export function printEmp201() {
  const r = getPeriodRange();
  const e = computeEmp201(r.from, r.to);
  printHtml('<div class="print-doc">' + printCompanyBlock('EMP201 — PAYROLL RETURN WORKSHEET', r.from + ' to ' + r.to) +
    '<table><thead><tr><th>Employee</th><th>ID</th><th class="r">Gross</th><th class="r">PAYE</th><th class="r">UIF (emp)</th><th class="r">SDL</th><th class="r">Net</th></tr></thead><tbody>' +
    (e?.employees || []).map(x => '<tr><td>' + esc(x.name) + '</td><td>' + esc(x.idNo) + '</td><td class="r">' + money(x.gross) + '</td><td class="r">' + money(x.paye) + '</td><td class="r">' + money(x.uif) + '</td><td class="r">' + money(x.sdl) + '</td><td class="r">' + money(x.net) + '</td></tr>').join('') +
    '<tr class="tot"><td colspan="2">Total</td><td class="r">' + money(e?.totals?.gross || 0) + '</td><td class="r">' + money(e?.totals?.paye || 0) + '</td><td class="r">' + money(e?.totals?.uif || 0) + '</td><td class="r">' + money(e?.totals?.sdl || 0) + '</td><td class="r">' + money(e?.totals?.net || 0) + '</td></tr>' +
    '<tr class="sub"><td colspan="2">Total due to SARS (PAYE + UIF × 2 + SDL)</td><td colspan="5" class="r"><b>' + money(e?.total || 0) + '</b></td></tr>' +
    '</tbody></table>' +
    '<p style="font-size:11px">PAYE ref: <b>' + esc(e?.refs?.payeRef || '—') + '</b> · UIF ref: <b>' + esc(e?.refs?.uifRef || '—') + '</b> · SDL ref: <b>' + esc(e?.refs?.sdlRef || '—') + '</b></p>' +
    '<div class="foot">Worksheet only — not a submission.</div></div>');
}

export function printIrp6() {
  const r = getPeriodRange();
  const i = computeIrp6(r.from, r.to);
  printHtml('<div class="print-doc">' + printCompanyBlock('IRP6 — PROVISIONAL TAX WORKSHEET', r.from + ' to ' + r.to) +
    '<table><tbody>' +
    '<tr><td>Period</td><td class="r">' + esc(i?.from || r.from) + ' — ' + esc(i?.to || r.to) + ' (' + (i?.months || 12) + ' months)</td></tr>' +
    '<tr><td>Profit for period</td><td class="r">' + money(i?.profit || 0) + '</td></tr>' +
    '<tr><td>Annualised profit</td><td class="r">' + money(i?.annualised || 0) + '</td></tr>' +
    '<tr><td>Basis</td><td class="r">' + esc(i?.basis || '') + '</td></tr>' +
    '<tr><td>Estimated annual tax</td><td class="r">' + money(i?.annualTax || 0) + '</td></tr>' +
    '<tr class="tot"><td>First period (50%)</td><td class="r">' + money(i?.firstPeriod || 0) + '</td></tr>' +
    '<tr class="tot"><td>Second period (50%)</td><td class="r">' + money(i?.secondPeriod || 0) + '</td></tr>' +
    '</tbody></table>' +
    '<p style="font-size:11px">' + esc(i?.disclaimer || 'Estimate only. Confirm final figures with SARS or a registered tax practitioner.') + '</p>' +
    '<div class="foot">Worksheet only — not a submission.</div></div>');
}

export function printUifDeclaration() {
  const r = getPeriodRange(), u = computeUif(r.from, r.to);
  printHtml('<div class="print-doc">' + printCompanyBlock('UIF DECLARATION WORKSHEET', r.from + ' to ' + r.to) +
    '<table><thead><tr><th>Employee</th><th>ID</th><th class="r">Gross</th><th class="r">Employee 1%</th><th class="r">Employer 1%</th><th class="r">Total</th></tr></thead><tbody>' +
    (u?.employees || []).map(x => '<tr><td>' + esc(x.name) + '</td><td>' + esc(x.idNo) + '</td><td class="r">' + money(x.gross) + '</td><td class="r">' + money(x.employee) + '</td><td class="r">' + money(x.employer) + '</td><td class="r">' + money(x.total) + '</td></tr>').join('') +
    '<tr class="tot"><td colspan="2">Total</td><td class="r">' + money(u?.totals?.gross || 0) + '</td><td class="r">' + money(u?.totals?.employee || 0) + '</td><td class="r">' + money(u?.totals?.employer || 0) + '</td><td class="r">' + money(u?.totals?.total || 0) + '</td></tr>' +
    '</tbody></table><div class="foot">Worksheet only — submit via uFiling.</div></div>');
}

export function printRoe() {
  const roe = computeRoe();
  printHtml('<div class="print-doc">' + printCompanyBlock('COIDA — RETURN OF EARNINGS (W.As.8) WORKSHEET', roe?.from + ' — ' + roe?.to) +
    '<table><thead><tr><th>Employee</th><th>ID</th><th>Director?</th><th class="r">Annual earnings</th></tr></thead><tbody>' +
    (roe?.employees || []).map(x => '<tr><td>' + esc(x.name) + '</td><td>' + esc(x.idNo) + '</td><td>' + (x.isDirector ? 'Yes' : 'No') + '</td><td class="r">' + money(x.annual) + '</td></tr>').join('') +
    '<tr class="sub"><td colspan="3">Employee earnings</td><td class="r">' + money(roe?.employeeEarnings || 0) + '</td></tr>' +
    '<tr class="sub"><td colspan="3">Director earnings</td><td class="r">' + money(roe?.directorEarnings || 0) + '</td></tr>' +
    '<tr class="tot"><td colspan="3">Total earnings</td><td class="r">' + money(roe?.totalEarnings || 0) + '</td></tr>' +
    '</tbody></table>' +
    '<p style="font-size:11px">COIDA ref: <b>' + esc(roe?.refs?.coidaRef || '—') + '</b> · Industry code: <b>' + esc(roe?.refs?.industryCode || '—') + '</b></p>' +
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
