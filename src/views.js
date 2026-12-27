// =====================================================================
// views.js — Strictly mapped to index.html containers (zero overlap)
// =====================================================================
import {
  $, esc, fmtDate, iso, parseISO, todayISO, num, MONTHS, startOfWeek, isoWeekNum,
  getPeriodRange, syncPeriodInputs, showBanner, toast
} from './utils.js';
import { state } from './state.js';
import {
  money, money0, getTerm, totalsForRange, cashUpTo, computePenalty, filingStatus,
  penaltyExposure, FILING_TYPES, computeVat201, computeEmp201, computeIrp6, computeUif, computeRoe,
  computeIncomeStatement, computeBalanceSheet, computeCashFlow, calcPayroll, assetDepreciation
} from './domain.js';
import { renderBarChart, renderLineChart, renderDonutChart, renderDailyIncomeChart } from './charts.js';
import {
  renderIncomeStatementTable, renderBalanceSheetTable, renderCashFlowTable,
  renderEquityChangesTable, renderBankReconciliationTable
} from './print.js';
import { saveState, saveProfile, recordActivity } from './persistence.js';
import { rerender } from './runtime.js';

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

  if (failures.length) showBanner('Some sections failed to render: ' + failures.join(', ') + '.', 'warn');
  else { const b = document.getElementById('banner-container'); if (b) b.innerHTML = ''; }
}

// --- Dashboard ---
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

  if (typeof renderDailyIncomeChart === 'function') renderDailyIncomeChart(from, to);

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

// --- Tracking ---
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
  if ($('#assetTotal')) $('#assetTotal').textContent = '— NBV ' + money(totNbv);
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
  if ($('#regKpis')) {
    const shareTot = partners.reduce((s, p) => s + num(p.share), 0);
    const contribTot = partners.reduce((s, p) => s + num(p.contribution), 0);
    const drwTot = drawings.reduce((s, d) => s + num(d.amount), 0);
    $('#regKpis').innerHTML =
      '<div class="kpi"><div class="kpi-label">Partners</div><div class="kpi-value">' + partners.length + '</div><div class="kpi-sub">' + shareTot + '% allocated</div></div>' +
      '<div class="kpi"><div class="kpi-label">Contributions</div><div class="kpi-value">' + money0(contribTot) + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">Drawings (period)</div><div class="kpi-value neg">' + money0(drwTot) + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">Suppliers</div><div class="kpi-value">' + suppliers.length + '</div></div>';
  }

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
  if ($('#partnerNote')) $('#partnerNote').textContent = partners.length ? partners.length + ' partner(s) recorded.' : '';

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
  if ($('#supplierNote')) $('#supplierNote').textContent = suppliers.length ? suppliers.length + ' supplier(s) recorded.' : '';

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

  if ($('#snapshot')) {
    const is = computeIncomeStatement(from, to), bs = computeBalanceSheet(to);
    $('#snapshot').innerHTML = '<div class="sub-grid">' +
      '<div><span class="k">Revenue</span><span class="v">' + money(is?.revenue || 0) + '</span></div>' +
      '<div><span class="k">Expenses</span><span class="v">' + money(is?.expenses || 0) + '</span></div>' +
      '<div><span class="k">Profit</span><span class="v">' + money(is?.profit || 0) + '</span></div>' +
      '<div><span class="k">Total assets</span><span class="v">' + money(bs?.totalAssets || 0) + '</span></div>' +
      '<div><span class="k">Cash</span><span class="v">' + money(bs?.cash || 0) + '</span></div>' +
      '<div><span class="k">Net assets</span><span class="v">' + money((bs?.totalAssets || 0) - (bs?.totalLiabilities || 0)) + '</span></div></div>';
  }
}

// --- Reports (Strictly inside #view-reports -> #stmtIncome, #stmtBalance, #stmtCash, #stmtReconciliation, #afsPack) ---
function renderReports(from, to) {
  const is = computeIncomeStatement(from, to);
  const bs = computeBalanceSheet(to);
  const cf = computeCashFlow(from, to);

  if ($('#stmtIncome')) $('#stmtIncome').innerHTML = renderIncomeStatementTable(is);
  if ($('#stmtBalance')) $('#stmtBalance').innerHTML = renderBalanceSheetTable(bs);
  if ($('#stmtCash')) $('#stmtCash').innerHTML = renderCashFlowTable(cf);
  if ($('#stmtReconciliation')) $('#stmtReconciliation').innerHTML = renderBankReconciliationTable(bs);

  if ($('#afsPack')) {
    $('#afsPack').innerHTML =
      '<div class="sub-grid">' +
        '<div><span class="k">Reporting framework</span><span class="v">IFRS for SMEs</span></div>' +
        '<div><span class="k">Period</span><span class="v">' + esc(from) + ' — ' + esc(to) + '</span></div>' +
        '<div><span class="k">Assurance level</span><span class="v">' + esc(state.company?.accReportType || 'Compilation Report') + '</span></div>' +
        '<div><span class="k">Prepared by</span><span class="v">' + esc(state.company?.accName || '—') + '</span></div>' +
        '<div><span class="k">Revenue</span><span class="v">' + money(is?.revenue || 0) + '</span></div>' +
        '<div><span class="k">Profit / (Loss)</span><span class="v">' + money(is?.profit || 0) + '</span></div>' +
        '<div><span class="k">Total Assets</span><span class="v">' + money(bs?.totalAssets || 0) + '</span></div>' +
        '<div><span class="k">Total Equity</span><span class="v">' + money(bs?.totalEquity || 0) + '</span></div>' +
      '</div>' +
      '<p class="muted" style="margin-top:10px">Click <b>Print full FS pack</b> above to generate the complete IFRS for SMEs Annual Financial Statements: Cover Page, Table of Contents, Corporate Information, Directors\' Responsibilities, Accountant\'s Report, Statement of Comprehensive Income (comparative), Statement of Financial Position (comparative), Statement of Changes in Equity, Statement of Cash Flows, Bank Reconciliation, and Notes 1–11.</p>';
  }
}

// --- Tax View (Strictly inside #view-tax -> #taxVat, #taxIncome) ---
function renderTaxView(from, to) {
  const c = state.company || {};
  const vat = computeVat201(from, to);
  const irp6 = computeIrp6(from, to);

  if ($('#taxVat')) {
    $('#taxVat').innerHTML =
      '<div class="kpis">' +
        '<div class="kpi"><div class="kpi-label">Output VAT</div><div class="kpi-value">' + money0(vat?.outputTax || 0) + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">Input VAT</div><div class="kpi-value">' + money0(vat?.inputTax || 0) + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">VAT Payable / (Refundable)</div><div class="kpi-value ' + ((vat?.vatPayable || 0) >= 0 ? 'pos' : 'neg') + '">' + money0(vat?.vatPayable || 0) + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">VAT Status</div><div class="kpi-value">' + (c.vatEnabled ? 'Registered (' + (c.vatNo || 'No. pending') + ')' : 'Not Registered') + '</div></div>' +
      '</div>' +
      '<div class="sub-grid">' +
        '<div><span class="k">Standard supplies</span><span class="v">' + money(vat?.stdIn || 0) + '</span></div>' +
        '<div><span class="k">Zero-rated supplies</span><span class="v">' + money(vat?.zeroIn || 0) + '</span></div>' +
        '<div><span class="k">Exempt supplies</span><span class="v">' + money(vat?.exemptIn || 0) + '</span></div>' +
        '<div><span class="k">VAT rate</span><span class="v">' + (vat?.rate ?? 15) + '%</span></div>' +
      '</div>';
  }

  if ($('#taxIncome')) {
    $('#taxIncome').innerHTML =
      '<div class="kpis">' +
        '<div class="kpi"><div class="kpi-label">Profit to date</div><div class="kpi-value">' + money0(irp6?.profit || 0) + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">Annualised profit</div><div class="kpi-value">' + money0(irp6?.annualised || 0) + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">Estimated annual tax</div><div class="kpi-value">' + money0(irp6?.annualTax || 0) + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">IRP6 per period (50%)</div><div class="kpi-value">' + money0(irp6?.firstPeriod || 0) + '</div></div>' +
      '</div>' +
      '<p class="muted">Basis: ' + esc(irp6?.basis || 'Statutory') + '. ' + esc(irp6?.disclaimer || 'Estimate only — consult a registered tax practitioner.') + '</p>';
  }
}

// --- eFiling View (Strictly inside #view-efiling) ---
function renderEfiling(from, to) {
  const all = state.filings || [];
  const exp = penaltyExposure(all);
  const vat = computeVat201(from, to);
  const emp = computeEmp201(from, to);
  const irp = computeIrp6(from, to);
  const c = state.company || {};

  // VAT201 body
  if ($('#vat201Body')) {
    $('#vat201Body').innerHTML =
      '<div class="kpis">' +
        '<div class="kpi"><div class="kpi-label">Output VAT</div><div class="kpi-value">' + money0(vat?.outputTax || 0) + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">Input VAT</div><div class="kpi-value">' + money0(vat?.inputTax || 0) + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">VAT payable / (refundable)</div><div class="kpi-value ' + ((vat?.vatPayable || 0) >= 0 ? 'pos' : 'neg') + '">' + money0(vat?.vatPayable || 0) + '</div></div>' +
      '</div>' +
      '<div class="sub-grid">' +
        '<div><span class="k">Standard supplies (excl. VAT)</span><span class="v">' + money(vat?.stdIn || 0) + '</span></div>' +
        '<div><span class="k">Zero-rated supplies</span><span class="v">' + money(vat?.zeroIn || 0) + '</span></div>' +
        '<div><span class="k">Exempt supplies</span><span class="v">' + money(vat?.exemptIn || 0) + '</span></div>' +
        '<div><span class="k">Total supplies</span><span class="v">' + money(vat?.totalSupplies || 0) + '</span></div>' +
        '<div><span class="k">Expenses (excl. VAT)</span><span class="v">' + money(vat?.stdInExp || 0) + '</span></div>' +
        '<div><span class="k">VAT No.</span><span class="v">' + esc(c.vatNo || '—') + '</span></div>' +
      '</div>';
  }

  // EMP201 body
  if ($('#emp201Body')) {
    $('#emp201Body').innerHTML =
      '<div class="kpis">' +
        '<div class="kpi"><div class="kpi-label">Employees</div><div class="kpi-value">' + (emp?.employeeCount || 0) + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">PAYE</div><div class="kpi-value">' + money0(emp?.totals?.paye || emp?.paye || 0) + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">UIF (1% + 1%)</div><div class="kpi-value">' + money0((emp?.totals?.uif || 0) * 2) + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">SDL</div><div class="kpi-value">' + money0(emp?.totals?.sdl || 0) + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">Total due SARS</div><div class="kpi-value">' + money0(emp?.total || 0) + '</div></div>' +
      '</div>' +
      '<p class="muted">PAYE ref: <b>' + esc(emp?.refs?.payeRef || c.payeRef || '—') + '</b> · UIF ref: <b>' + esc(emp?.refs?.uifRef || c.uifRef || '—') + '</b> · SDL ref: <b>' + esc(emp?.refs?.sdlRef || c.sdlRef || '—') + '</b></p>';
  }

  // IRP6 body
  if ($('#irp6Body')) {
    $('#irp6Body').innerHTML =
      '<div class="kpis">' +
        '<div class="kpi"><div class="kpi-label">Profit for period</div><div class="kpi-value">' + money0(irp?.profit || 0) + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">Annualised profit</div><div class="kpi-value">' + money0(irp?.annualised || 0) + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">Estimated annual tax</div><div class="kpi-value">' + money0(irp?.annualTax || 0) + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">First period (50%)</div><div class="kpi-value">' + money0(irp?.firstPeriod || 0) + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">Second period (50%)</div><div class="kpi-value">' + money0(irp?.secondPeriod || 0) + '</div></div>' +
      '</div>' +
      '<p class="muted">Basis: ' + esc(irp?.basis || '') + '. ' + esc(irp?.disclaimer || '') + '</p>';
  }

  // ITR14 body
  if ($('#itr14Body')) {
    $('#itr14Body').innerHTML =
      '<div class="sub-grid">' +
        '<div><span class="k">Company / Tax Ref</span><span class="v">' + esc(c.taxId || '—') + '</span></div>' +
        '<div><span class="k">eFiling Profile</span><span class="v">' + esc(c.sarsProfile || '—') + '</span></div>' +
        '<div><span class="k">Estimated Taxable Income</span><span class="v">' + money(irp?.annualised || 0) + '</span></div>' +
        '<div><span class="k">Estimated Normal Tax</span><span class="v"><b>' + money(irp?.annualTax || 0) + '</b></span></div>' +
      '</div>' +
      '<p class="muted">Populate ITR14 on SARS eFiling using the Statement of Comprehensive Income and Statement of Financial Position.</p>';
  }

  // SARS profile fields sync
  syncDataSettingInputs();

  // Filing log inside #efilingFilings
  const host = $('#efilingFilings');
  if (host) {
    const sorted = all.slice().sort((a, b) => (b.dueDate || '').localeCompare(a.dueDate || ''));
    host.innerHTML =
      '<div class="kpis" style="margin-bottom:12px">' +
        '<div class="kpi"><div class="kpi-label">Filings recorded</div><div class="kpi-value">' + all.length + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">Overdue</div><div class="kpi-value ' + (all.filter(f => filingStatus(f) === 'overdue').length ? 'neg' : '') + '">' + all.filter(f => filingStatus(f) === 'overdue').length + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">Penalty exposure</div><div class="kpi-value ' + (exp?.total ? 'neg' : '') + '">' + money0(exp?.total || 0) + '</div></div>' +
      '</div>' +
      '<div class="table-wrap"><table id="tblFilings"><thead><tr><th>Type</th><th>Period</th><th>Due</th><th class="r">Amount</th><th class="r">Penalty</th><th>Status</th><th>Ref</th><th></th></tr></thead><tbody>' +
      (sorted.length ? sorted.map(f => {
        const s = filingStatus(f), pen = computePenalty(f);
        const pCell = pen?.exempt ? '<span class="filing-status paid">waived</span>' : (pen?.total > 0 ? '<span style="color:#b91c1c">' + money(pen.total) + '</span>' : '—');
        return '<tr><td><b>' + esc(FILING_TYPES[f.type] ? FILING_TYPES[f.type].label : f.type) + '</b></td><td>' + esc(f.period || '') + '</td><td>' + esc(f.dueDate || '—') + '</td><td class="r">' + money(f.amount) + '</td><td class="r">' + pCell + '</td><td><span class="filing-status ' + s + '">' + s.replace('-', ' ') + '</span></td><td>' + esc(f.paymentRef || f.reference || '—') + '</td>' +
          '<td>' + (f.status !== 'paid' ? '<button class="btn sm primary" data-filing-pay="' + f.id + '">Mark paid</button> ' : '') +
          '<button class="btn sm" data-filing-print="' + f.id + '">🖨</button> <button class="icon" data-filing-del="' + f.id + '">✕</button></td></tr>';
      }).join('') : '<tr><td colspan="8" class="empty">No filings recorded yet.</td></tr>') +
      '</tbody></table></div>';
  }
}

// --- Labour View (Strictly inside #view-labour) ---
function renderLabour(from, to) {
  const uif = computeUif(from, to), roe = computeRoe(), c = state.company || {};

  if ($('#labourKpis')) {
    $('#labourKpis').innerHTML =
      '<div class="kpi"><div class="kpi-label">Employees (UIF)</div><div class="kpi-value">' + (uif?.employeeCount || 0) + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">Total UIF (period)</div><div class="kpi-value">' + money0(uif?.totals?.total || 0) + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">ROE Annual Earnings</div><div class="kpi-value">' + money0(roe?.totalEarnings || 0) + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">COIDA Ref</div><div class="kpi-value" style="font-size:14px">' + esc(roe?.refs?.coidaRef || c.coidaRef || '—') + '</div></div>';
  }

  if ($('#uifBody')) {
    $('#uifBody').innerHTML =
      '<div class="table-wrap"><table><thead><tr><th>Employee</th><th>ID</th><th class="r">Gross</th><th class="r">Employee 1%</th><th class="r">Employer 1%</th><th class="r">Total</th></tr></thead><tbody>' +
      ((uif?.employees || []).length ? uif.employees.map(x => '<tr><td>' + esc(x.name) + '</td><td>' + esc(x.idNo) + '</td><td class="r">' + money(x.gross) + '</td><td class="r">' + money(x.employee) + '</td><td class="r">' + money(x.employer) + '</td><td class="r">' + money(x.total) + '</td></tr>').join('') : '<tr><td colspan="6" class="empty">No employees.</td></tr>') +
      '<tr class="totrow"><td colspan="2">Total</td><td class="r">' + money(uif?.totals?.gross || 0) + '</td><td class="r">' + money(uif?.totals?.employee || 0) + '</td><td class="r">' + money(uif?.totals?.employer || 0) + '</td><td class="r">' + money(uif?.totals?.total || 0) + '</td></tr>' +
      '</tbody></table></div>' +
      '<p class="muted">UIF Ref: <b>' + esc(uif?.refs?.uifRef || c.uifRef || c.uifRegNo || '—') + '</b> · Period: ' + esc(from) + ' to ' + esc(to) + '</p>';
  }

  if ($('#roeBody')) {
    $('#roeBody').innerHTML =
      '<div class="table-wrap"><table><thead><tr><th>Employee</th><th>ID</th><th>Director?</th><th class="r">Annual earnings</th></tr></thead><tbody>' +
      ((roe?.employees || []).length ? roe.employees.map(x => '<tr><td>' + esc(x.name) + '</td><td>' + esc(x.idNo) + '</td><td>' + (x.isDirector ? 'Yes' : 'No') + '</td><td class="r">' + money(x.annual) + '</td></tr>').join('') : '<tr><td colspan="4" class="empty">No employees.</td></tr>') +
      '<tr class="sub"><td colspan="3">Employee earnings</td><td class="r">' + money(roe?.employeeEarnings || 0) + '</td></tr>' +
      '<tr class="sub"><td colspan="3">Director earnings</td><td class="r">' + money(roe?.directorEarnings || 0) + '</td></tr>' +
      '<tr class="totrow"><td colspan="3">Total earnings</td><td class="r">' + money(roe?.totalEarnings || 0) + '</td></tr>' +
      '</tbody></table></div>';
  }

  // LGS status
  if ($('#lgsStatus')) {
    const expiry = c.lgsExpiry ? parseISO(c.lgsExpiry) : null;
    const valid = expiry && expiry >= new Date(todayISO());
    $('#lgsStatus').innerHTML = c.lgsNumber
      ? '<span class="filing-status ' + (valid ? 'paid' : 'overdue') + '">LGS ' + (valid ? 'Valid' : 'Expired / Attention') + '</span> ' + esc(c.lgsNumber) + (c.lgsExpiry ? ' · Expires ' + esc(c.lgsExpiry) : '')
      : '<span class="muted">No Letter of Good Standing recorded.</span>';
  }

  // Recent labour filings
  if ($('#labourFilings')) {
    const lab = (state.filings || []).filter(f => /uif|coida|roe/i.test(String(f.type || '')));
    $('#labourFilings').innerHTML = lab.length
      ? '<div class="table-wrap"><table><thead><tr><th>Type</th><th>Period</th><th>Due</th><th class="r">Amount</th><th>Status</th></tr></thead><tbody>' +
        lab.map(f => '<tr><td>' + esc(FILING_TYPES[f.type]?.label || f.type) + '</td><td>' + esc(f.period || '') + '</td><td>' + esc(f.dueDate || '—') + '</td><td class="r">' + money(f.amount) + '</td><td>' + esc(filingStatus(f)) + '</td></tr>').join('') +
        '</tbody></table></div>'
      : '<p class="muted">No UIF or COIDA filings recorded yet.</p>';
  }

  // W.As.8 auto-filled preview
  if ($('#roePreview')) {
    $('#roePreview').innerHTML =
      '<div style="display:flex;justify-content:space-between;border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:12px">' +
        '<div><b>' + esc(c.name || 'Organisation') + '</b><br>COIDA Ref: ' + esc(c.coidaRef || '—') + ' · Industry Code: ' + esc(c.industryCode || '—') + '</div>' +
        '<div style="text-align:right"><b>RETURN OF EARNINGS (W.As.8)</b><br>Period: ' + esc(roe?.from || '') + ' — ' + esc(roe?.to || '') + '</div>' +
      '</div>' +
      '<div class="sub-grid" style="margin-bottom:10px">' +
        '<div><span class="k">Employee Earnings</span><span class="v">' + money(roe?.employeeEarnings || 0) + '</span></div>' +
        '<div><span class="k">Director Earnings</span><span class="v">' + money(roe?.directorEarnings || 0) + '</span></div>' +
        '<div><span class="k">Total Annual Earnings</span><span class="v"><b>' + money(roe?.totalEarnings || 0) + '</b></span></div>' +
        '<div><span class="k">Total Employees</span><span class="v">' + (roe?.employeeCount || 0) + '</span></div>' +
      '</div>' +
      '<p class="muted" style="margin:0">Auto-generated from payroll register. Use the Print W.As.8 button above for the official A4 submission worksheet.</p>';
  }

  syncDataSettingInputs();
}

// --- Settings & Profile ---
function syncDataSettingInputs() {
  document.querySelectorAll('[data-setting]').forEach(el => {
    const path = el.dataset.setting.split('.');
    if (path.length !== 2) return;
    const val = state[path[0]]?.[path[1]];
    if (val === undefined || val === null) return;
    if (el.type === 'checkbox') el.checked = !!val;
    else el.value = val;
  });
}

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
  syncDataSettingInputs();
  setField(['setCompanyName', 'inputOrgName', 'companyName', 'coName'], c.name);
  setField(['setRegNo', 'inputOrgReg', 'companyRegNo', 'coRegNo'], c.regNo);
  setField(['setOrgType', 'inputOrgType', 'orgType'], c.orgType || 'company');
}

function renderProfile() {
  const c = state.company || {};
  setField(['profName'], state.user?.name || state.profile?.full_name || '');
  setField(['profEmail'], state.user?.email || state.profile?.email || '');
}

export function saveSettingsFromForm() {
  const c = state.company;
  document.querySelectorAll('[data-setting]').forEach(el => {
    const path = el.dataset.setting.split('.');
    if (path.length !== 2) return;
    c[path[1]] = el.type === 'checkbox' ? el.checked : (el.type === 'number' ? num(el.value) : el.value);
  });
  saveProfile(); saveState();
  toast('Settings saved', 'ok');
  recordActivity('settings_save', 'Company settings updated');
  rerender();
}

export function saveProfileFromForm() {
  if (state.user) {
    state.user.name = getField(['profName'], state.user.name);
    state.user.email = getField(['profEmail'], state.user.email);
  }
  saveProfile(); saveState();
  toast('Profile saved', 'ok');
  recordActivity('profile_save', 'User profile updated');
  rerender();
}

function renderPlanBadge() {
  const el = $('#planBadge');
  if (!el) return;
  const sub = state.subscription;
  if (!sub) { el.textContent = 'Annual'; el.className = 'pill ok'; return; }
  const daysLeft = sub.end ? Math.round((parseISO(sub.end) - parseISO(todayISO())) / 864e5) : 365;
  const active = state.paymentStatus === 'paid' || localStorage.getItem('viewport_demo_mode') === '1';
  el.className = 'pill ' + (active ? 'ok' : 'warn');
  el.textContent = (active ? 'Active' : 'Pending') + (sub.end ? ' · ' + Math.max(0, daysLeft) + 'd left' : '');
}

export function renderAuditTableFromState() {
  const el = $('#tblAuditLog') || $('#tblAudit');
  if (!el) return;
  const list = (state.audit || []).slice(0, 100);
  const tbody = el.querySelector('tbody') || el;
  const html = list.length
    ? list.map(a => {
        const d = new Date(a.ts || Date.now());
        return '<tr><td>' + d.toLocaleString('en-GB') + '</td><td>' + esc(a.user || '') + '</td><td><span class="pill">' + esc(a.action || '') + '</span></td><td>' + esc(a.details || '') + '</td></tr>';
      }).join('')
    : '<tr><td colspan="4" class="empty">No activity yet.</td></tr>';
  if (el.id === 'tblAuditLog') {
    if (!el.querySelector('tbody')) el.innerHTML = '<tbody>' + html + '</tbody>';
    else el.querySelector('tbody').innerHTML = html;
  } else {
    el.innerHTML = '<thead><tr><th>When</th><th>User</th><th>Role</th><th>Action</th><th>Details</th></tr></thead><tbody>' + html + '</tbody>';
  }
}
