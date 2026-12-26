// =====================================================================
// views.js — every render* function + saveSettings/Profile handlers.
// =====================================================================
import { renderIncomeStatementTable, renderBalanceSheetTable, renderCashFlowTable } from './print.js';
import {
  $, esc, fmtDate, iso, parseISO, todayISO, num, MONTHS, startOfWeek, isoWeekNum,
  getPeriodRange, syncPeriodInputs, showBanner, toast
} from './utils.js';
import { state } from './state.js';
import {
  money, money0, getTerm, totalsForRange, cashUpTo, computePenalty, filingStatus,
  penaltyExposure, FILING_TYPES, computeVat201, computeEmp201, computeIrp6,
  computeIncomeStatement, computeBalanceSheet, computeCashFlow, calcPayroll, assetDepreciation
} from './domain.js';
import { renderBarChart, renderLineChart, renderDonutChart, renderDailyIncomeChart } from './charts.js';
import { renderIncomeStatementTable, renderBalanceSheetTable, renderCashFlowTable } from './print-table-exports.js'; // see note below
import { saveState, saveProfile, recordActivity } from './persistence.js';
import { rerender } from './runtime.js';

// Note: the income/balance/cashflow table renderers live in a tiny module
// (`print-table-exports.js`) that re-exports them from print.js — but since
// print.js doesn't export those helpers currently, we add them below to
// print.js OR duplicate. Easiest: expose them from print.js — see file listing.
// FOR THIS FILE we assume they're exported from print.js as
// renderIncomeStatementTable / renderBalanceSheetTable / renderCashFlowTable.

// --- track granularity (module-local, setter exported) ---
let trackGran = 'daily';
export function setTrackGran(g) { trackGran = g; rerender(); }

export function renderAll() {
  if (!state) return;
  const { from, to } = getPeriodRange();
  if ($('#topCoName')) $('#topCoName').textContent = state.company.name || 'Your Organization';
  if ($('#topPeriod')) $('#topPeriod').textContent = from + ' → ' + to;

  const steps = [
    ['syncPeriod', () => syncPeriodInputs()],
    ['dashboard', () => renderDashboard(from, to)],
    ['tracking', () => renderTracking(from, to)],
    ['income', () => renderIncome()],
    ['expenses', () => renderExpenses()],
    ['invoicing', () => renderInvoicing()],
    ['products', () => renderProducts()],
    ['payroll', () => renderPayroll()],
    ['assets', () => renderAssets(from, to)],
    ['registers', () => renderRegisters(from, to)],
    ['reports', () => renderReports(from, to)],
    ['tax', () => renderTaxView(from, to)],
    ['efiling', () => renderEfiling(from, to)],
    ['labour', () => renderLabour(from, to)],
    ['settings', () => renderSettings()],
    ['profile', () => renderProfile()],
    ['planBadge', () => renderPlanBadge()],
    ['audit', () => renderAuditTableFromState()]
  ];

  const failures = [];
  steps.forEach(step => {
    try { step[1](); } catch (err) {
      failures.push(step[0]);
      console.error('[renderAll] ' + step[0] + ' failed:', err);
    }
  });

  if (failures.length) showBanner('Some sections failed to render: ' + failures.join(', ') + '. Other sections remain usable. Check the console for details.', 'warn');
  else { const b = document.getElementById('banner-container'); if (b) b.innerHTML = ''; }
}

function renderDashboard(from, to) {
  const t = totalsForRange(from, to), cash = cashUpTo(to);
  if ($('#kpis')) $('#kpis').innerHTML =
    '<div class="kpi"><div class="kpi-label">Revenue</div><div class="kpi-value">' + money0(t.revenue) + '</div><div class="kpi-sub">' + t.incomes.length + ' entries</div></div>' +
    '<div class="kpi"><div class="kpi-label">Expenses</div><div class="kpi-value neg">' + money0(t.spend) + '</div><div class="kpi-sub">' + t.expenses.length + ' entries</div></div>' +
    '<div class="kpi"><div class="kpi-label">' + getTerm('profit') + '</div><div class="kpi-value ' + (t.surplus >= 0 ? 'pos' : 'neg') + '">' + money0(t.surplus) + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">Cash on hand</div><div class="kpi-value">' + money0(cash) + '</div></div>';

  const byMonth = new Map();
  t.incomes.forEach(x => { const k = (x.date || '').slice(0, 7), o = byMonth.get(k) || { inc: 0, exp: 0 }; o.inc += num(x.amount); byMonth.set(k, o); });
  t.expenses.forEach(x => { const k = (x.date || '').slice(0, 7), o = byMonth.get(k) || { inc: 0, exp: 0 }; o.exp += num(x.amount); byMonth.set(k, o); });
  const cats = Array.from(byMonth.keys()).sort();
  renderBarChart($('#chartBars'), cats.map(k => MONTHS[num(k.slice(5, 7)) - 1] || k), [
    { name: 'Income', color: '#007a4d', values: cats.map(k => byMonth.get(k).inc) },
    { name: 'Expenses', color: '#ffb612', values: cats.map(k => byMonth.get(k).exp) }
  ]);

  const byCat = new Map();
  t.expenses.forEach(x => { const k = x.category || 'Other'; byCat.set(k, (byCat.get(k) || 0) + num(x.amount)); });
  renderDonutChart($('#chartDonut'), Array.from(byCat.entries()).sort((a, b) => b[1] - a[1]).map(e => ({ label: e[0], value: e[1] })));

  const days = [];
  for (let d = new Date(from); d <= new Date(to) && days.length < 180; d.setDate(d.getDate() + 1)) days.push(iso(new Date(d)));
  renderLineChart($('#chartLine'), days.map(d => d.slice(5)), days.map(d => cashUpTo(d)));

  renderDailyIncomeChart(from, to);

  const dailyMap = new Map();
  t.incomes.forEach(x => { if (x.date) dailyMap.set(x.date, (dailyMap.get(x.date) || 0) + num(x.amount)); });
  const dailyRows = Array.from(dailyMap.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  if ($('#tblDaily')) $('#tblDaily').innerHTML = dailyRows.length
    ? '<thead><tr><th>Date</th><th class="r">Income received</th></tr></thead><tbody>' + dailyRows.map(r => '<tr><td>' + fmtDate(r[0]) + '</td><td class="r">' + money(r[1]) + '</td></tr>').join('') + '<tr class="totrow"><td>Total</td><td class="r">' + money(t.incomes.reduce((a, x) => a + num(x.amount), 0)) + '</td></tr></tbody>'
    : '<tbody><tr><td class="empty">No income in this period.</td></tr></tbody>';
  if ($('#dailyNote')) $('#dailyNote').textContent = t.incomes.length + ' income entries across ' + dailyRows.length + ' day(s).';

  const tx = t.incomes.map(x => Object.assign({}, x, { kind: 'Income', sign: 1 }))
    .concat(t.expenses.map(x => Object.assign({}, x, { kind: 'Expense', sign: -1 })))
    .sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 12);
  if ($('#tblRecent')) $('#tblRecent').innerHTML = tx.length
    ? '<thead><tr><th>Date</th><th>Type</th><th>Description</th><th>Category</th><th class="r">Amount</th></tr></thead><tbody>' + tx.map(r =>
        '<tr><td>' + fmtDate(r.date) + '</td><td><span class="pill">' + r.kind + '</span></td><td>' + esc(r.desc) + '</td><td>' + esc(r.category || '') + '</td><td class="r" style="color:' + (r.sign > 0 ? '#047857' : '#b91c1c') + '">' + (r.sign > 0 ? '+' : '−') + money(Math.abs(num(r.amount))) + '</td></tr>'
      ).join('') + '</tbody>'
    : '<tbody><tr><td class="empty">No transactions yet.</td></tr></tbody>';
}

function bucketKey(dateISO, gran) {
  const d = parseISO(dateISO);
  if (gran === 'daily') return dateISO;
  if (gran === 'weekly') return iso(startOfWeek(d)) + ' (W' + isoWeekNum(d) + ')';
  if (gran === 'monthly') return dateISO.slice(0, 7);
  return dateISO.slice(0, 4);
}

function renderTracking(from, to) {
  const t = totalsForRange(from, to);
  if ($('#trackUnit')) $('#trackUnit').textContent = trackGran;
  if ($('#trackKpis')) $('#trackKpis').innerHTML =
    '<div class="kpi"><div class="kpi-label">Income</div><div class="kpi-value">' + money0(t.revenue) + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">Expenses</div><div class="kpi-value neg">' + money0(t.spend) + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">Net</div><div class="kpi-value ' + (t.surplus >= 0 ? 'pos' : 'neg') + '">' + money0(t.surplus) + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">Entries</div><div class="kpi-value">' + (t.incomes.length + t.expenses.length) + '</div></div>';

  const incMap = new Map(), expMap = new Map();
  t.incomes.forEach(x => { const k = bucketKey(x.date, trackGran); incMap.set(k, (incMap.get(k) || 0) + num(x.amount)); });
  t.expenses.forEach(x => { const k = bucketKey(x.date, trackGran); expMap.set(k, (expMap.get(k) || 0) + num(x.amount)); });
  const keys = Array.from(new Set([...incMap.keys(), ...expMap.keys()])).sort();
  const incVals = keys.map(k => incMap.get(k) || 0), expVals = keys.map(k => expMap.get(k) || 0);
  renderBarChart($('#trackBars'), keys, [
    { name: 'Income', color: '#007a4d', values: incVals },
    { name: 'Expenses', color: '#ffb612', values: expVals }
  ]);
  const dayBefore = iso(new Date(parseISO(from).getTime() - 864e5));
  let run = cashUpTo(dayBefore);
  const openingForPeriod = run;
  const cumul = keys.map((k, i) => { run += incVals[i] - expVals[i]; return run; });
  const finalBalance = cumul.length ? cumul[cumul.length - 1] : openingForPeriod;
  renderLineChart($('#trackLine'), keys, cumul, '#2563eb');

  if ($('#tblTracking')) $('#tblTracking').innerHTML = keys.length
    ? '<thead><tr><th>Period (' + esc(trackGran) + ')</th><th class="r">Income</th><th class="r">Expenses</th><th class="r">Net</th><th class="r">Balance</th></tr></thead><tbody>' +
      '<tr><td><b>Opening balance</b></td><td class="r">—</td><td class="r">—</td><td class="r">—</td><td class="r"><b>' + money(openingForPeriod) + '</b></td></tr>' +
      keys.map((k, i) => {
        const net = incVals[i] - expVals[i];
        return '<tr><td>' + esc(k) + '</td><td class="r">' + money(incVals[i]) + '</td><td class="r">' + money(expVals[i]) + '</td><td class="r" style="color:' + (net >= 0 ? '#047857' : '#b91c1c') + '">' + money(net) + '</td><td class="r">' + money(cumul[i]) + '</td></tr>';
      }).join('') +
      '<tr class="totrow"><td>Total (' + keys.length + ' ' + esc(trackGran) + ' bucket' + (keys.length === 1 ? '' : 's') + ')</td><td class="r">' + money(t.revenue) + '</td><td class="r">' + money(t.spend) + '</td><td class="r">' + money(t.surplus) + '</td><td class="r"><b>' + money(finalBalance) + '</b></td></tr></tbody>'
    : '<tbody><tr><td class="empty">No data in this period.</td></tr></tbody>';
  if ($('#trackNote')) $('#trackNote').textContent = keys.length + ' ' + trackGran + ' bucket(s) · Opening ' + money(openingForPeriod) + ' · Closing ' + money(finalBalance);
}

function renderIncome() {
  const rows = (state.incomes || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  if ($('#incomeTotal')) $('#incomeTotal').textContent = '— ' + money(rows.reduce((a, x) => a + num(x.amount), 0));
  if ($('#tblIncome')) $('#tblIncome').innerHTML = rows.length
    ? '<thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Method</th><th class="r">Amount</th><th></th></tr></thead><tbody>' +
      rows.map(r => '<tr><td>' + fmtDate(r.date) + '</td><td>' + esc(r.desc) + '</td><td><span class="pill">' + esc(r.category || '') + '</span></td><td>' + esc(r.method || '') + '</td><td class="r">' + money(r.amount) + '</td><td><button class="icon" data-del-income="' + r.id + '">✕</button></td></tr>').join('') + '</tbody>'
    : '<tbody><tr><td class="empty">No income yet.</td></tr></tbody>';
}

function renderExpenses() {
  const rows = (state.expenses || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  if ($('#expenseTotal')) $('#expenseTotal').textContent = '— ' + money(rows.reduce((a, x) => a + num(x.amount), 0));
  if ($('#tblExpenses')) $('#tblExpenses').innerHTML = rows.length
    ? '<thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Method</th><th class="r">Amount</th><th></th></tr></thead><tbody>' +
      rows.map(r => '<tr><td>' + fmtDate(r.date) + '</td><td>' + esc(r.desc) + '</td><td><span class="pill">' + esc(r.category || '') + '</span></td><td>' + esc(r.method || '') + '</td><td class="r">' + money(r.amount) + '</td><td><button class="icon" data-del-expense="' + r.id + '">✕</button></td></tr>').join('') + '</tbody>'
    : '<tbody><tr><td class="empty">No expenses yet.</td></tr></tbody>';
}

function invStatus(inv) { if (inv.paid) return 'paid'; return parseISO(inv.dueDate) < parseISO(todayISO()) ? 'overdue' : 'unpaid'; }
function invPaid(x) { return x.paid === true || (x.status && /accepted|won|closed|approved|paid/i.test(x.status)); }

function renderInvoicing() {
  const inv = (state.invoices || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const qt = (state.quotes || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const bl = (state.bills || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const kpi = list => {
    const tot = list.reduce((a, x) => a + num(x.amount), 0), paid = list.filter(invPaid).reduce((a, x) => a + num(x.amount), 0);
    return '<div class="kpi"><div class="kpi-label">Total</div><div class="kpi-value">' + money0(tot) + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">Paid</div><div class="kpi-value pos">' + money0(paid) + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">Outstanding</div><div class="kpi-value neg">' + money0(tot - paid) + '</div></div>';
  };
  if ($('#invKpis')) $('#invKpis').innerHTML = kpi(inv);
  if ($('#quoteKpis')) $('#quoteKpis').innerHTML = kpi(qt);
  if ($('#billKpis')) $('#billKpis').innerHTML = kpi(bl);

  if ($('#tblInvoices')) $('#tblInvoices').innerHTML = inv.length
    ? '<thead><tr><th>Inv</th><th>Client</th><th>Date</th><th>Due</th><th class="r">Amount</th><th>Status</th><th>Actions</th></tr></thead><tbody>' +
      inv.map(x =>
        '<tr><td><b>' + esc(x.invNo) + '</b></td><td>' + esc(x.client) + '</td><td>' + fmtDate(x.date) + '</td><td>' + fmtDate(x.dueDate) + '</td><td class="r">' + money(x.amount) + '</td><td><span class="pill">' + invStatus(x) + '</span></td>' +
        '<td>' + (!x.paid ? '<button class="btn sm" data-paid-inv="' + x.id + '">Paid</button> ' : '') +
        '<button class="btn sm" data-print-inv="' + x.id + '" title="Print Invoice">🖨</button> <button class="icon" data-del-inv="' + x.id + '">✕</button></td></tr>'
      ).join('') + '</tbody>'
    : '<tbody><tr><td class="empty">No invoices.</td></tr></tbody>';

  if ($('#tblQuotes')) $('#tblQuotes').innerHTML = qt.length
    ? '<thead><tr><th>Quote</th><th>Client</th><th>Date</th><th>Valid</th><th class="r">Amount</th><th>Status</th><th>Actions</th></tr></thead><tbody>' +
      qt.map(x =>
        '<tr><td><b>' + esc(x.quoteNo) + '</b></td><td>' + esc(x.client) + '</td><td>' + fmtDate(x.date) + '</td><td>' + fmtDate(x.dueDate) + '</td><td class="r">' + money(x.amount) + '</td><td><span class="pill">' + esc(x.status || 'open') + '</span></td>' +
        '<td><button class="btn sm" data-print-quote="' + x.id + '" title="Print Quote">🖨</button> <button class="icon" data-del-quote="' + x.id + '">✕</button></td></tr>'
      ).join('') + '</tbody>'
    : '<tbody><tr><td class="empty">No quotes.</td></tr></tbody>';

  if ($('#tblBills')) $('#tblBills').innerHTML = bl.length
    ? '<thead><tr><th>Bill</th><th>Supplier</th><th>Due</th><th class="r">Amount</th><th>Status</th><th></th></tr></thead><tbody>' +
      bl.map(x =>
        '<tr><td><b>' + esc(x.billNo) + '</b></td><td>' + esc(x.supplier) + '</td><td>' + fmtDate(x.dueDate) + '</td><td class="r">' + money(x.amount) + '</td><td><span class="pill">' + (x.paid ? 'paid' : 'unpaid') + '</span></td>' +
        '<td>' + (!x.paid ? '<button class="btn sm" data-paid-bill="' + x.id + '">Paid</button> ' : '') + '<button class="icon" data-del-bill="' + x.id + '">✕</button></td></tr>'
      ).join('') + '</tbody>'
    : '<tbody><tr><td class="empty">No bills.</td></tr></tbody>';
}

function renderProducts() {
  const rows = state.products || [];
  if ($('#tblProducts')) $('#tblProducts').innerHTML = '<thead><tr><th>Name</th><th>SKU</th><th class="num">Qty</th><th class="num">Cost</th><th class="num">Price</th><th class="num">Margin</th><th></th></tr></thead><tbody>' +
    (rows.length ? rows.map(p => {
      const m = num(p.price) > 0 ? (((num(p.price) - num(p.cost)) / num(p.price)) * 100).toFixed(1) + '%' : '—';
      return '<tr data-pid="' + p.id + '"><td><input data-pfield="name" value="' + esc(p.name) + '"></td><td><input data-pfield="sku" value="' + esc(p.sku) + '"></td><td class="num"><input data-pfield="qty" type="number" value="' + num(p.qty) + '"></td><td class="num"><input data-pfield="cost" type="number" step="0.01" value="' + num(p.cost) + '"></td><td class="num"><input data-pfield="price" type="number" step="0.01" value="' + num(p.price) + '"></td><td class="num">' + m + '</td><td><button class="del" data-del-product="' + p.id + '">✕</button></td></tr>';
    }).join('') : '<tr><td colspan="7" class="empty">No products yet.</td></tr>') + '</tbody>';
}

function renderPayroll() {
  const emps = state.employees || [], res = emps.map(e => ({ emp: e, c: calcPayroll(e, emps) }));
  const tGross = res.reduce((a, r) => a + r.c.gross, 0);
  const tPaye = res.reduce((a, r) => a + r.c.paye, 0);
  const tUif = res.reduce((a, r) => a + r.c.uif, 0);
  const tSdl = res.reduce((a, r) => a + r.c.sdl, 0);
  const tNet = res.reduce((a, r) => a + r.c.net, 0);
  const tCtc = res.reduce((a, r) => a + r.c.ctc, 0);

  if ($('#payKpis')) $('#payKpis').innerHTML =
    '<div class="kpi"><div class="kpi-label">Employees</div><div class="kpi-value">' + emps.length + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">Gross / month</div><div class="kpi-value">' + money0(tGross) + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">PAYE / month</div><div class="kpi-value">' + money0(tPaye) + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">Net pay / month</div><div class="kpi-value pos">' + money0(tNet) + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">Cost to Company</div><div class="kpi-value">' + money0(tCtc) + '</div></div>';

  if ($('#emp201Summary')) $('#emp201Summary').innerHTML = '<div class="sub-grid">' +
    '<div><span class="k">Total gross</span><span class="v">' + money(tGross) + '</span></div>' +
    '<div><span class="k">PAYE</span><span class="v">' + money(tPaye) + '</span></div>' +
    '<div><span class="k">UIF (1% + 1%)</span><span class="v">' + money(tUif * 2) + '</span></div>' +
    '<div><span class="k">SDL</span><span class="v">' + money(tSdl) + '</span></div>' +
    '<div><span class="k">Total CTC / month</span><span class="v">' + money(tCtc) + '</span></div>' +
    '<div><span class="k">Total due SARS</span><span class="v"><b>' + money(tPaye + tUif * 2 + tSdl) + '</b></span></div></div>';

  if ($('#tblEmployees')) $('#tblEmployees').innerHTML = '<thead><tr><th>Name</th><th>ID</th><th>Role</th><th class="num">Gross</th><th>Dir</th><th class="num">PAYE</th><th class="num">Net</th><th></th></tr></thead><tbody>' +
    (res.length ? res.map(r => {
      const emp = r.emp, c = r.c;
      return '<tr data-eid="' + emp.id + '"><td><input data-efield="name" value="' + esc(emp.name) + '"></td><td><input data-efield="idNo" value="' + esc(emp.idNo || '') + '"></td><td><input data-efield="role" value="' + esc(emp.role || '') + '"></td><td class="num"><input data-efield="gross" type="number" step="0.01" value="' + num(emp.gross) + '"></td><td><input data-efield="isDirector" type="checkbox" ' + (emp.isDirector ? 'checked' : '') + '></td><td class="num">' + money(c.paye) + '</td><td class="num"><b>' + money(c.net) + '</b></td><td><button class="del" data-del-emp="' + emp.id + '">✕</button></td></tr>';
    }).join('') : '<tr><td colspan="8" class="empty">No employees.</td></tr>') + '</tbody>';

  if ($('#payslipsContainer')) $('#payslipsContainer').innerHTML = res.length
    ? res.map(r => {
        const emp = r.emp, c = r.c;
        return '<div class="card" style="margin:0"><div class="card-head" style="margin-bottom:8px"><h3>' + esc(emp.name || 'Employee') + '</h3><button class="btn sm primary" data-print-payslip="' + emp.id + '">🖨 Print Payslip</button></div>' +
          '<div class="sub-grid" style="margin:0">' +
          '<div><span class="k">Gross</span><span class="v">' + money(c.gross) + '</span></div>' +
          '<div><span class="k">PAYE</span><span class="v">' + money(c.paye) + '</span></div>' +
          '<div><span class="k">UIF (emp)</span><span class="v">' + money(c.uifEmployee) + '</span></div>' +
          '<div><span class="k">Net Pay</span><span class="v"><b>' + money(c.net) + '</b></span></div>' +
          '<div><span class="k">Employer UIF + SDL</span><span class="v">' + money(c.uifEmployer + c.sdl) + '</span></div>' +
          '<div><span class="k">Cost to Company</span><span class="v"><b>' + money(c.ctc) + '</b></span></div></div></div>';
      }).join('')
    : '<p class="empty">Add employees to generate payslips.</p>';
}

function renderAssets(from, to) {
  const asOf = to || todayISO();
  const list = state.assets || [];
  const rows = list.map(a => ({ a, d: assetDepreciation(a, asOf) }));
  const totCost = rows.reduce((s, r) => s + num(r.a.cost), 0);
  const totAccum = rows.reduce((s, r) => s + r.d.accum, 0);
  const totNbv = totCost - totAccum;
  const totAnnual = rows.reduce((s, r) => s + r.d.annual, 0);
  if ($('#assetKpis')) $('#assetKpis').innerHTML =
    '<div class="kpi"><div class="kpi-label">Assets</div><div class="kpi-value">' + list.length + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">Cost</div><div class="kpi-value">' + money0(totCost) + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">Accum. dep.</div><div class="kpi-value neg">' + money0(totAccum) + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">NBV</div><div class="kpi-value">' + money0(totNbv) + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">Annual dep.</div><div class="kpi-value">' + money0(totAnnual) + '</div></div>';
  if ($('#tblAssets')) $('#tblAssets').innerHTML =
    '<thead><tr><th>Name</th><th>Category</th><th>Acquired</th><th class="r">Cost</th><th class="r">Life</th><th class="r">Salvage</th><th class="r">Annual</th><th class="r">Accum.</th><th class="r">NBV</th><th></th></tr></thead><tbody>' +
    (rows.length ? rows.map(r => {
      const a = r.a, d = r.d;
      return '<tr data-asid="' + a.id + '">' +
        '<td><input data-asfield="name" value="' + esc(a.name) + '"></td>' +
        '<td><input data-asfield="category" value="' + esc(a.category || '') + '"></td>' +
        '<td><input data-asfield="date" type="date" value="' + esc(a.date || '') + '"></td>' +
        '<td class="r"><input data-asfield="cost" type="number" step="0.01" value="' + num(a.cost) + '"></td>' +
        '<td class="r"><input data-asfield="life" type="number" min="1" step="0.5" value="' + num(a.life || 5) + '"></td>' +
        '<td class="r"><input data-asfield="salvage" type="number" step="0.01" value="' + num(a.salvage) + '"></td>' +
        '<td class="r">' + money(d.annual) + '</td>' +
        '<td class="r">' + money(d.accum) + '</td>' +
        '<td class="r"><b>' + money(d.nbv) + '</b></td>' +
        '<td><button class="del" data-del-asset="' + a.id + '">✕</button></td></tr>';
    }).join('') : '<tr><td colspan="10" class="empty">No assets yet.</td></tr>') + '</tbody>';
}

function renderRegisters(from, to) {
  const partners = state.partners || [], suppliers = state.suppliers || [];
  const drawings = (state.drawings || []).filter(d => !d.date || (d.date >= from && d.date <= to));
  if ($('#tblPartners')) $('#tblPartners').innerHTML =
    '<thead><tr><th>Partner</th><th class="r">Share %</th><th class="r">Contribution</th><th>Agreement</th><th></th></tr></thead><tbody>' +
    (partners.length ? partners.map(p =>
      '<tr data-ptid="' + p.id + '">' +
      '<td><input data-ptfield="name" value="' + esc(p.name) + '"></td>' +
      '<td class="r"><input data-ptfield="share" type="number" step="0.1" value="' + num(p.share) + '"></td>' +
      '<td class="r"><input data-ptfield="contribution" type="number" step="0.01" value="' + num(p.contribution) + '"></td>' +
      '<td><input data-ptfield="agreement" value="' + esc(p.agreement || '') + '"></td>' +
      '<td><button class="del" data-del-partner="' + p.id + '">✕</button></td></tr>'
    ).join('') : '<tr><td colspan="5" class="empty">No partners yet.</td></tr>') + '</tbody>';

  if ($('#tblSuppliers')) $('#tblSuppliers').innerHTML =
    '<thead><tr><th>Supplier</th><th>Category</th><th>Contact</th><th>Terms</th><th></th></tr></thead><tbody>' +
    (suppliers.length ? suppliers.map(s =>
      '<tr data-spid="' + s.id + '">' +
      '<td><input data-spfield="name" value="' + esc(s.name) + '"></td>' +
      '<td><input data-spfield="category" value="' + esc(s.category || '') + '"></td>' +
      '<td><input data-spfield="contact" value="' + esc(s.contact || '') + '"></td>' +
      '<td><input data-spfield="terms" value="' + esc(s.terms || '') + '"></td>' +
      '<td><button class="del" data-del-supplier="' + s.id + '">✕</button></td></tr>'
    ).join('') : '<tr><td colspan="5" class="empty">No suppliers yet.</td></tr>') + '</tbody>';

  const dTotal = drawings.reduce((s, d) => s + num(d.amount), 0);
  if ($('#drawingTotal')) $('#drawingTotal').textContent = '— ' + money(dTotal);
  if ($('#tblDrawings')) $('#tblDrawings').innerHTML =
    '<thead><tr><th>Date</th><th>Partner</th><th>Description</th><th class="r">Amount</th><th></th></tr></thead><tbody>' +
    (drawings.length ? drawings.slice().sort((a, b) => (b.date || '').localeCompare(a.date || '')).map(d =>
      '<tr data-drwid="' + d.id + '">' +
      '<td><input data-drwfield="date" type="date" value="' + esc(d.date || '') + '"></td>' +
      '<td><input data-drwfield="partner" value="' + esc(d.partner || '') + '"></td>' +
      '<td><input data-drwfield="desc" value="' + esc(d.desc || '') + '"></td>' +
      '<td class="r"><input data-drwfield="amount" type="number" step="0.01" value="' + num(d.amount) + '"></td>' +
      '<td><button class="del" data-del-drawing="' + d.id + '">✕</button></td></tr>'
    ).join('') : '<tr><td colspan="5" class="empty">No drawings in this period.</td></tr>') + '</tbody>';
}

function renderReports(from, to) {
  let container = $('#reportContent');
  if (!container) {
    const host = $('#reportArea') || $('#reportsArea') || $('#reports') || $('main');
    if (!host) return;
    container = document.createElement('div');
    container.id = 'reportContent';
    host.appendChild(container);
  }
  const is = computeIncomeStatement(from, to);
  const bs = computeBalanceSheet(to);
  const cf = computeCashFlow(from, to);
  container.innerHTML =
    '<div class="card"><div class="card-head" style="display:flex;justify-content:space-between;align-items:center"><h3>Statement of Comprehensive Income</h3><button class="btn sm primary" data-print="income-statement">🖨 Print</button></div>' + renderIncomeStatementTable(is) + '</div>' +
    '<div class="card"><div class="card-head" style="display:flex;justify-content:space-between;align-items:center"><h3>Statement of Financial Position</h3><button class="btn sm primary" data-print="balance-sheet">🖨 Print</button></div>' + renderBalanceSheetTable(bs) + '</div>' +
    '<div class="card"><div class="card-head" style="display:flex;justify-content:space-between;align-items:center"><h3>Statement of Cash Flows</h3><button class="btn sm primary" data-print="cash-flow">🖨 Print</button></div>' + renderCashFlowTable(cf) + '</div>' +
    '<div class="card"><div class="card-head" style="display:flex;justify-content:space-between;align-items:center"><h3>Annual Financial Statements</h3><button class="btn sm primary" data-print="afs">🖨 Print AFS pack</button></div>' +
    '<p class="muted">' + esc(state.company.assuranceLevel || 'IFRS for SMEs') + '. The pack includes the cover page, accountant\'s report, statement of comprehensive income, statement of financial position, statement of cash flows, and notes.</p></div>';
}

function renderTaxView(from, to) {
  let container = $('#taxContent');
  if (!container) {
    const host = $('#taxArea') || $('#tax') || $('main');
    if (!host) return;
    container = document.createElement('div');
    container.id = 'taxContent';
    host.appendChild(container);
  }
  const c = state.company || {};
  const vat = computeVat201(from, to);
  const emp = computeEmp201(from, to);
  const irp6 = computeIrp6(from, to);
  let html = '';
  if (c.vatEnabled) {
    html += '<div class="card"><div class="card-head" style="display:flex;justify-content:space-between;align-items:center"><h3>VAT201 — ' + esc(from) + ' to ' + esc(to) + '</h3><button class="btn sm primary" data-print="vat201">🖨 Print VAT201</button></div>' +
      '<div class="kpis"><div class="kpi"><div class="kpi-label">Output VAT</div><div class="kpi-value">' + money0(vat.outputTax) + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">Input VAT</div><div class="kpi-value">' + money0(vat.inputTax) + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">VAT payable</div><div class="kpi-value ' + (vat.vatPayable >= 0 ? 'pos' : 'neg') + '">' + money0(vat.vatPayable) + '</div></div></div>' +
      '<div class="sub-grid"><div><span class="k">Standard supplies</span><span class="v">' + money(vat.stdIn) + '</span></div>' +
      '<div><span class="k">Zero-rated supplies</span><span class="v">' + money(vat.zeroIn) + '</span></div>' +
      '<div><span class="k">Exempt supplies</span><span class="v">' + money(vat.exemptIn) + '</span></div>' +
      '<div><span class="k">VAT No.</span><span class="v">' + esc(c.vatNo || '—') + '</span></div></div></div>';
  }
  if ((state.employees || []).length) {
    html += '<div class="card"><div class="card-head" style="display:flex;justify-content:space-between;align-items:center"><h3>EMP201 — payroll</h3><button class="btn sm primary" data-print="emp201">🖨 Print EMP201</button></div>' +
      '<div class="kpis"><div class="kpi"><div class="kpi-label">Employees</div><div class="kpi-value">' + emp.employeeCount + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">PAYE</div><div class="kpi-value">' + money0(emp.paye) + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">UIF (1% + 1%)</div><div class="kpi-value">' + money0(emp.uifEmployee * 2) + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">SDL</div><div class="kpi-value">' + money0(emp.sdl) + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">Total due</div><div class="kpi-value">' + money0(emp.total) + '</div></div></div>' +
      '<p class="muted">PAYE ref: <b>' + esc(emp.refs.payeRef) + '</b> · UIF ref: <b>' + esc(emp.refs.uifRef) + '</b> · SDL ref: <b>' + esc(emp.refs.sdlRef) + '</b></p></div>';
  }
  html += '<div class="card"><div class="card-head" style="display:flex;justify-content:space-between;align-items:center"><h3>IRP6 — provisional tax</h3><button class="btn sm primary" data-print="irp6">🖨 Print IRP6 worksheet</button></div>' +
    '<div class="kpis"><div class="kpi"><div class="kpi-label">Profit to date</div><div class="kpi-value">' + money0(irp6.profit) + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">Annualised</div><div class="kpi-value">' + money0(irp6.annualised) + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">Estimated tax</div><div class="kpi-value">' + money0(irp6.annualTax) + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">Per period</div><div class="kpi-value">' + money0(irp6.firstPeriod) + '</div></div></div>' +
    '<p class="muted">Basis: ' + esc(irp6.basis) + '. ' + esc(irp6.disclaimer) + '</p></div>';
  html += '<div class="card"><div class="card-head"><h3>ITR14 — annual income tax</h3></div>' +
    '<p class="muted">The ITR14 return is due 12 months after the financial year end. Estimated tax for the period: <b>' + money(irp6.annualTax) + '</b>. Use the AFS pack figures to populate the return.</p>' +
    '<p><a href="https://efiling.sars.gov.za/LogonForm.aspx" target="_blank" rel="noopener" class="btn sm">Open SARS eFiling →</a></p></div>';
  container.innerHTML = html || '<p class="empty">No tax computations available.</p>';
}

function renderEfiling(from, to) {
  const all = state.filings || [];
  const exp = penaltyExposure(all);
  if ($('#efilingKpis')) $('#efilingKpis').innerHTML =
    '<div class="kpi"><div class="kpi-label">Filings recorded</div><div class="kpi-value">' + all.length + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">Overdue</div><div class="kpi-value ' + (all.filter(f => filingStatus(f) === 'overdue').length ? 'neg' : '') + '">' + all.filter(f => filingStatus(f) === 'overdue').length + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">Penalty exposure</div><div class="kpi-value ' + (exp.total ? 'neg' : '') + '">' + money0(exp.total) + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">SARS</div><div class="kpi-value">' + money0(exp.byAuthority.sars.penalty + exp.byAuthority.sars.interest) + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">UIF</div><div class="kpi-value">' + money0(exp.byAuthority.uif.penalty + exp.byAuthority.uif.interest) + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">COIDA</div><div class="kpi-value">' + money0(exp.byAuthority.coida.penalty + exp.byAuthority.coida.interest) + '</div></div>';
  const tbl = $('#tblFilings') || $('#efilingLog');
  if (tbl) {
    const sorted = all.slice().sort((a, b) => (b.dueDate || '').localeCompare(a.dueDate || ''));
    tbl.innerHTML = '<thead><tr><th>Type</th><th>Period</th><th>Due</th><th class="r">Amount</th><th class="r">Penalty</th><th>Status</th><th>Ref</th><th></th></tr></thead><tbody>' +
      (sorted.length ? sorted.map(f => {
        const s = filingStatus(f), pen = computePenalty(f);
        const pCell = pen.exempt ? '<span class="filing-status paid">waived</span>' : pen.total > 0 ? '<span style="color:#b91c1c">' + money(pen.total) + '</span>' : '—';
        return '<tr><td><b>' + esc(FILING_TYPES[f.type] ? FILING_TYPES[f.type].label : f.type) + '</b></td><td>' + esc(f.period || '') + '</td><td>' + esc(f.dueDate || '—') + '</td><td class="r">' + money(f.amount) + '</td><td class="r">' + pCell + '</td><td><span class="filing-status ' + s + '">' + s.replace('-', ' ') + '</span></td><td>' + esc(f.paymentRef || f.reference || '—') + '</td>' +
          '<td>' + (f.status !== 'paid' ? '<button class="btn sm primary" data-filing-pay="' + f.id + '">Mark paid</button> ' : '') +
          '<button class="btn sm" data-filing-print="' + f.id + '">🖨</button> <button class="icon" data-filing-del="' + f.id + '">✕</button></td></tr>';
      }).join('') : '<tr><td colspan="8" class="empty">No filings recorded yet.</td></tr>') + '</tbody>';
  }
  if ($('#efilingLinks')) $('#efilingLinks').innerHTML =
    '<a class="btn sm" href="https://efiling.sars.gov.za/LogonForm.aspx" target="_blank" rel="noopener">SARS eFiling →</a> ' +
    '<a class="btn sm" href="https://ufiling.labour.gov.za/uif/" target="_blank" rel="noopener">UIF uFiling →</a> ' +
    '<a class="btn sm" href="https://cfonline.labour.gov.za" target="_blank" rel="noopener">COIDA CF Online →</a>';
}

function renderLabour(from, to) {
  let container = $('#labourContent');
  if (!container) {
    const host = $('#labourArea') || $('#labour') || $('main');
    if (!host) return;
    container = document.createElement('div');
    container.id = 'labourContent';
    host.appendChild(container);
  }
  const uif = computeUif(from, to), roe = computeRoe(), c = state.company || {};
  container.innerHTML =
    '<div class="card"><div class="card-head" style="display:flex;justify-content:space-between;align-items:center"><h3>UIF Declaration</h3><button class="btn sm primary" data-print="uif">🖨 Print UIF declaration</button></div>' +
    '<div class="kpis"><div class="kpi"><div class="kpi-label">Employees</div><div class="kpi-value">' + uif.employeeCount + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">Employee UIF (1%)</div><div class="kpi-value">' + money0(uif.totals.employee) + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">Employer UIF (1%)</div><div class="kpi-value">' + money0(uif.totals.employer) + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">Total UIF</div><div class="kpi-value">' + money0(uif.totals.total) + '</div></div></div>' +
    '<p class="muted">UIF ref: <b>' + esc(uif.refs.uifRef) + '</b> · Declaration period: ' + esc(from) + ' — ' + esc(to) + '</p></div>' +
    '<div class="card"><div class="card-head" style="display:flex;justify-content:space-between;align-items:center"><h3>COIDA — Return of Earnings</h3><button class="btn sm primary" data-print="roe">🖨 Print ROE worksheet</button></div>' +
    '<div class="kpis"><div class="kpi"><div class="kpi-label">Employees</div><div class="kpi-value">' + roe.employeeCount + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">Employee earnings</div><div class="kpi-value">' + money0(roe.employeeEarnings) + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">Director earnings</div><div class="kpi-value">' + money0(roe.directorEarnings) + '</div></div>' +
    '<div class="kpi"><div class="kpi-label">Total</div><div class="kpi-value">' + money0(roe.totalEarnings) + '</div></div></div>' +
    '<p class="muted">COIDA ref: <b>' + esc(roe.refs.coidaRef) + '</b> · Industry code: <b>' + esc(roe.refs.industryCode) + '</b> · ROE year: ' + esc(roe.from) + ' — ' + esc(roe.to) + '</p></div>';
}

// ---- Settings / Profile helpers ----

function setField(ids, val) {
  const list = Array.isArray(ids) ? ids : [ids];
  for (let i = 0; i < list.length; i++) {
    const el = $('#' + list[i]);
    if (el) {
      if (el.type === 'checkbox') el.checked = !!val;
      else el.value = val == null ? '' : val;
      return true;
    }
  }
  return false;
}

function getField(ids, fallback) {
  const list = Array.isArray(ids) ? ids : [ids];
  for (let i = 0; i < list.length; i++) {
    const el = $('#' + list[i]);
    if (el) {
      if (el.type === 'checkbox') return el.checked;
      if (el.type === 'number') return num(el.value);
      return el.value;
    }
  }
  return fallback;
}

function renderSettings() {
  const c = state.company || {};
  setField(['setCompanyName', 'companyName', 'coName'], c.name);
  setField(['setRegNo', 'companyRegNo', 'coRegNo'], c.regNo);
  setField(['setAddress', 'companyAddress'], c.address);
  setField(['setTaxId', 'companyTaxId', 'taxId'], c.taxId);
  setField(['setVatNo', 'companyVatNo', 'vatNo'], c.vatNo);
  setField(['setPhone', 'companyPhone'], c.phone);
  setField(['setEmail', 'companyEmail'], c.email);
  setField(['setOrgType', 'orgType'], c.orgType || 'company');
  setField(['setCurrency', 'currency'], c.currency || 'R');
  setField(['setIncomeTaxRate', 'incomeTaxRate'], c.incomeTaxRate);
  setField(['setVatRate', 'vatRate'], c.vatRate);
  setField(['setVatEnabled', 'vatEnabled'], c.vatEnabled);
  setField(['setVatInclusive', 'vatInclusive'], c.vatInclusive);
  setField(['setSbcEnabled', 'sbcEnabled'], c.sbcEnabled);
  setField(['setFinYearEnd', 'finYearEnd'], c.finYearEnd);
  setField(['setOpeningCash', 'openingCash'], c.openingCash);
  setField(['setOpeningRetainedEarnings', 'openingRetainedEarnings'], c.openingRetainedEarnings);
  setField(['setInventory', 'inventory'], c.inventory);
  setField(['setTradeReceivables', 'tradeReceivables'], c.tradeReceivables);
  setField(['setTradePayables', 'tradePayables'], c.tradePayables);
  setField(['setLongTermLoans', 'longTermLoans'], c.longTermLoans);
  setField(['setOtherNonCurrentAssets', 'otherNonCurrentAssets'], c.otherNonCurrentAssets);
  setField(['setDeferredTax', 'deferredTax'], c.deferredTax);
  setField(['setSarsPenaltyPct', 'sarsPenaltyPct'], c.sarsPenaltyPct);
  setField(['setSarsInterestPct', 'sarsInterestPct'], c.sarsInterestPct);
  setField(['setUifPenaltyPct', 'uifPenaltyPct'], c.uifPenaltyPct);
  setField(['setUifInterestPct', 'uifInterestPct'], c.uifInterestPct);
  setField(['setCoindaPenaltyPct', 'coidaPenaltyPct'], c.coidaPenaltyPct);
  setField(['setCoindaInterestPct', 'coidaInterestPct'], c.coidaInterestPct);
  setField(['setBankName', 'bankName'], c.bankName);
  setField(['setBankAccountName', 'bankAccountName'], c.bankAccountName);
  setField(['setBankAccountNo', 'bankAccountNo'], c.bankAccountNo);
  setField(['setBankBranchCode', 'bankBranchCode'], c.bankBranchCode);
  setField(['setBankBranchName', 'bankBranchName'], c.bankBranchName);
  setField(['setPayeRef', 'payeRef'], c.payeRef);
  setField(['setUifRef', 'uifRef'], c.uifRef);
  setField(['setSdlRef', 'sdlRef'], c.sdlRef);
  setField(['setCoindaRef', 'coidaRef'], c.coidaRef);
  setField(['setIndustryCode', 'industryCode'], c.industryCode);
  setField(['setEmisNo', 'emisNo'], c.emisNo);
  setField(['setNpoNo', 'npoNo'], c.npoNo);
  setField(['setNatureOfBusiness', 'natureOfBusiness'], c.natureOfBusiness);
  setField(['setDirectors', 'directors'], c.directors);
  setField(['setSarsProfile', 'sarsProfile'], c.sarsProfile);
}

export function saveSettingsFromForm() {
  const c = state.company;
  c.name = getField(['setCompanyName', 'companyName', 'coName'], c.name);
  c.regNo = getField(['setRegNo', 'companyRegNo', 'coRegNo'], c.regNo);
  c.address = getField(['setAddress', 'companyAddress'], c.address);
  c.taxId = getField(['setTaxId', 'companyTaxId', 'taxId'], c.taxId);
  c.vatNo = getField(['setVatNo', 'companyVatNo', 'vatNo'], c.vatNo);
  c.phone = getField(['setPhone', 'companyPhone'], c.phone);
  c.email = getField(['setEmail', 'companyEmail'], c.email);
  c.orgType = getField(['setOrgType', 'orgType'], c.orgType || 'company');
  c.currency = getField(['setCurrency', 'currency'], c.currency || 'R');
  c.incomeTaxRate = num(getField(['setIncomeTaxRate', 'incomeTaxRate'], c.incomeTaxRate));
  c.vatRate = num(getField(['setVatRate', 'vatRate'], c.vatRate));
  c.vatEnabled = !!getField(['setVatEnabled', 'vatEnabled'], c.vatEnabled);
  c.vatInclusive = !!getField(['setVatInclusive', 'vatInclusive'], c.vatInclusive);
  c.sbcEnabled = !!getField(['setSbcEnabled', 'sbcEnabled'], c.sbcEnabled);
  c.finYearEnd = getField(['setFinYearEnd', 'finYearEnd'], c.finYearEnd);
  c.openingCash = num(getField(['setOpeningCash', 'openingCash'], c.openingCash));
  c.openingRetainedEarnings = num(getField(['setOpeningRetainedEarnings', 'openingRetainedEarnings'], c.openingRetainedEarnings));
  c.inventory = num(getField(['setInventory', 'inventory'], c.inventory));
  c.tradeReceivables = num(getField(['setTradeReceivables', 'tradeReceivables'], c.tradeReceivables));
  c.tradePayables = num(getField(['setTradePayables', 'tradePayables'], c.tradePayables));
  c.longTermLoans = num(getField(['setLongTermLoans', 'longTermLoans'], c.longTermLoans));
  c.otherNonCurrentAssets = num(getField(['setOtherNonCurrentAssets', 'otherNonCurrentAssets'], c.otherNonCurrentAssets));
  c.deferredTax = num(getField(['setDeferredTax', 'deferredTax'], c.deferredTax));
  c.sarsPenaltyPct = num(getField(['setSarsPenaltyPct', 'sarsPenaltyPct'], c.sarsPenaltyPct));
  c.sarsInterestPct = num(getField(['setSarsInterestPct', 'sarsInterestPct'], c.sarsInterestPct));
  c.uifPenaltyPct = num(getField(['setUifPenaltyPct', 'uifPenaltyPct'], c.uifPenaltyPct));
  c.uifInterestPct = num(getField(['setUifInterestPct', 'uifInterestPct'], c.uifInterestPct));
  c.coidaPenaltyPct = num(getField(['setCoindaPenaltyPct', 'coidaPenaltyPct'], c.coidaPenaltyPct));
  c.coidaInterestPct = num(getField(['setCoindaInterestPct', 'coidaInterestPct'], c.coidaInterestPct));
  c.bankName = getField(['setBankName', 'bankName'], c.bankName);
  c.bankAccountName = getField(['setBankAccountName', 'bankAccountName'], c.bankAccountName);
  c.bankAccountNo = getField(['setBankAccountNo', 'bankAccountNo'], c.bankAccountNo);
  c.bankBranchCode = getField(['setBankBranchCode', 'bankBranchCode'], c.bankBranchCode);
  c.bankBranchName = getField(['setBankBranchName', 'bankBranchName'], c.bankBranchName);
  c.payeRef = getField(['setPayeRef', 'payeRef'], c.payeRef);
  c.uifRef = getField(['setUifRef', 'uifRef'], c.uifRef);
  c.sdlRef = getField(['setSdlRef', 'sdlRef'], c.sdlRef);
  c.coidaRef = getField(['setCoindaRef', 'coidaRef'], c.coidaRef);
  c.industryCode = getField(['setIndustryCode', 'industryCode'], c.industryCode);
  c.emisNo = getField(['setEmisNo', 'emisNo'], c.emisNo);
  c.npoNo = getField(['setNpoNo', 'npoNo'], c.npoNo);
  c.natureOfBusiness = getField(['setNatureOfBusiness', 'natureOfBusiness'], c.natureOfBusiness);
  c.directors = getField(['setDirectors', 'directors'], c.directors);
  c.sarsProfile = getField(['setSarsProfile', 'sarsProfile'], c.sarsProfile);
  saveProfile(); saveState();
  toast('Settings saved', 'ok');
  recordActivity('settings_save', 'Company settings updated');
  rerender();
}

function renderProfile() {
  const c = state.company || {};
  setField(['setAccName', 'accName'], c.accName);
  setField(['setAccDesignation', 'accDesignation'], c.accDesignation);
  setField(['setAccFirm', 'accFirm'], c.accFirm);
  setField(['setAccBody', 'accBody'], c.accBody);
  setField(['setAccNumber', 'accNumber'], c.accNumber);
  setField(['setAccReportType', 'accReportType'], c.accReportType);
  setField(['setAccOpinion', 'accOpinion'], c.accOpinion);
  setField(['setAccBasis', 'accBasis'], c.accBasis);
  setField(['setAccCity', 'accCity'], c.accCity);
  setField(['setAccReportDate', 'accReportDate'], c.accReportDate);
  setField(['setAccSecretary', 'accSecretary'], c.accSecretary);
  setField(['setLockDate', 'lockDate'], c.lockDate);
}

export function saveProfileFromForm() {
  const c = state.company;
  c.accName = getField(['setAccName', 'accName'], c.accName);
  c.accDesignation = getField(['setAccDesignation', 'accDesignation'], c.accDesignation);
  c.accFirm = getField(['setAccFirm', 'accFirm'], c.accFirm);
  c.accBody = getField(['setAccBody', 'accBody'], c.accBody);
  c.accNumber = getField(['setAccNumber', 'accNumber'], c.accNumber);
  c.accReportType = getField(['setAccReportType', 'accReportType'], c.accReportType);
  c.accOpinion = getField(['setAccOpinion', 'accOpinion'], c.accOpinion);
  c.accBasis = getField(['setAccBasis', 'accBasis'], c.accBasis);
  c.accCity = getField(['setAccCity', 'accCity'], c.accCity);
  c.accReportDate = getField(['setAccReportDate', 'accReportDate'], c.accReportDate);
  c.accSecretary = getField(['setAccSecretary', 'accSecretary'], c.accSecretary);
  c.lockDate = getField(['setLockDate', 'lockDate'], c.lockDate);
  saveProfile(); saveState();
  toast('Profile saved', 'ok');
  recordActivity('profile_save', 'Accountant profile updated');
  rerender();
}

function renderPlanBadge() {
  const el = $('#planBadge');
  if (!el) return;
  const sub = state.subscription;
  if (!sub) { el.textContent = 'No plan'; el.className = 'pill'; return; }
  const daysLeft = sub.end ? Math.round((parseISO(sub.end) - parseISO(todayISO())) / 864e5) : 0;
  const active = state.paymentStatus === 'paid' && daysLeft >= 0;
  el.className = 'pill ' + (active ? 'ok' : 'warn');
  el.textContent = (active ? 'Active' : 'Pending') + (sub.end ? ' · ' + Math.max(0, daysLeft) + 'd left' : '');
}

export function renderAuditTableFromState() {
  const el = $('#tblAudit');
  if (!el) return;
  const list = (state.audit || []).slice(0, 100);
  el.innerHTML = '<thead><tr><th>When</th><th>User</th><th>Role</th><th>Action</th><th>Details</th></tr></thead><tbody>' +
    (list.length ? list.map(a => {
      const d = new Date(a.ts || Date.now());
      return '<tr><td>' + d.toLocaleString('en-GB') + '</td><td>' + esc(a.user || '') + '</td><td>' + esc(a.role || '') + '</td><td><span class="pill">' + esc(a.action || '') + '</span></td><td>' + esc(a.details || '') + '</td></tr>';
    }).join('') : '<tr><td colspan="5" class="empty">No activity yet.</td></tr>') + '</tbody>';
}
