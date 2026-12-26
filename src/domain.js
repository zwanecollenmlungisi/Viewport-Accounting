// =====================================================================
// domain.js — pure business logic + money formatters.
// Never touches the DOM. All state access is via the state singleton.
// =====================================================================

import { num, addMonths, parseISO, iso, todayISO, filterRange, sumAmt } from './utils.js';
import { state } from './state.js';
import { CATEGORY_RULES } from './config.js';

export function money(n) {
  n = num(n);
  const cur = (state && state.company && state.company.currency) || 'R';
  // use inline grp to avoid importing from utils would work but keep self-contained
  const s = Math.abs(n).toFixed(2);
  const parts = s.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
  const g = parts[1] ? parts[0] + ',' + parts[1] : parts[0];
  return (n < 0 ? '-' : '') + cur + '\u00A0' + g;
}

export function money0(n) {
  n = num(n);
  const cur = (state && state.company && state.company.currency) || 'R';
  const s = Math.abs(n).toFixed(0);
  const g = s.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
  return (n < 0 ? '-' : '') + cur + '\u00A0' + g;
}

// ---------- Tax & payroll ----------

export function saSbcTax(profit) {
  const p = Math.max(0, num(profit));
  if (p <= 95750) return 0;
  if (p <= 365000) return 0.07 * (p - 95750);
  if (p <= 550000) return 18847 + 0.21 * (p - 365000);
  return 57697 + 0.28 * (p - 550000);
}

export function calcAnnualPaye(ag) {
  let tax = 0;
  if (ag <= 237100) tax = ag * 0.18;
  else if (ag <= 370500) tax = 42678 + (ag - 237100) * 0.26;
  else if (ag <= 512800) tax = 77362 + (ag - 370500) * 0.31;
  else if (ag <= 673000) tax = 121475 + (ag - 512800) * 0.36;
  else if (ag <= 857900) tax = 179147 + (ag - 673000) * 0.39;
  else if (ag <= 1817000) tax = 251258 + (ag - 857900) * 0.41;
  else tax = 644489 + (ag - 1817000) * 0.45;
  return Math.max(0, tax - 17235);
}

export function calcPayroll(emp, employees) {
  const gross = num(emp.gross);
  const paye = calcAnnualPaye(gross * 12) / 12;
  const uifEmployee = Math.min(gross * 0.01, 177.12);
  const uifEmployer = uifEmployee;
  const totalAnnual = (employees || []).reduce((a, e) => a + num(e.gross) * 12, 0);
  const sdl = totalAnnual <= 500000 ? 0 : gross * 0.01;
  const net = gross - paye - uifEmployee;
  const ctc = gross + uifEmployer + sdl;
  return {
    gross, paye, uif: uifEmployee, uifEmployee, uifEmployer, sdl, net, ctc,
    annualGross: gross * 12, annualPaye: paye * 12, annualUif: uifEmployee * 12,
    annualSdl: sdl * 12, annualNet: net * 12, annualCtc: ctc * 12
  };
}

export function getTerm(key) {
  const type = state && state.company ? state.company.orgType : 'company';
  const np = ['npo', 'school', 'trust'].indexOf(type) >= 0;
  const map = {
    revenue: np ? 'Income' : 'Revenue',
    profit: np ? 'Surplus / (Deficit)' : 'Profit for the period',
    equity: np ? 'Fund Balance' : 'Equity',
    retained: np ? 'Accumulated Fund' : 'Retained Earnings'
  };
  return map[key] || key;
}

export function vatSplit(amount, code, ratePct, inclusive) {
  amount = num(amount); ratePct = num(ratePct) || 15;
  if (code !== 'std' || ratePct <= 0) return { net: amount, vat: 0, gross: amount };
  if (inclusive) { const net = amount / (1 + ratePct / 100); return { net, vat: amount - net, gross: amount }; }
  const vat = amount * ratePct / 100;
  return { net: amount, vat, gross: amount + vat };
}

export function assetDepreciation(a, asOf) {
  const cost = num(a.cost), life = Math.max(1, num(a.life) || 5), salvage = num(a.salvage);
  if (!a.date || !asOf || asOf < a.date) return { years: 0, annual: 0, accum: 0, nbv: cost };
  const years = Math.max(0, (parseISO(asOf) - parseISO(a.date)) / (365.25 * 864e5));
  const annual = (cost - salvage) / life;
  const accum = Math.min(cost - salvage, annual * Math.min(years, life));
  return { years, annual, accum, nbv: cost - accum };
}

export function classifyTransaction(desc, amount) {
  const d = String(desc || '');
  for (let i = 0; i < CATEGORY_RULES.length; i++) {
    if (CATEGORY_RULES[i].test.test(d)) return { type: CATEGORY_RULES[i].type, category: CATEGORY_RULES[i].category };
  }
  if (amount < 0) return { type: 'expense', category: 'Other Expenses' };
  return { type: 'income', category: 'Other Income' };
}

// ---------- Period helpers (state-aware) ----------

export function totalsForRange(from, to) {
  const inc = filterRange(state.incomes, from, to), exp = filterRange(state.expenses, from, to);
  const rev = sumAmt(inc), sp = sumAmt(exp);
  return { incomes: inc, expenses: exp, revenue: rev, spend: sp, surplus: rev - sp };
}

export function cashUpTo(toISO) {
  const inc = (state.incomes || []).filter(x => !x.date || x.date <= toISO).reduce((a, x) => a + num(x.amount), 0);
  const exp = (state.expenses || []).filter(x => !x.date || x.date <= toISO).reduce((a, x) => a + num(x.amount), 0);
  return num(state.company.openingCash) + inc - exp;
}

// ---------- Filings ----------

export function followingNth(periodTo, day) {
  const d = parseISO(periodTo);
  const n = new Date(d.getFullYear(), d.getMonth() + 1, day);
  if (n.getDay() === 6) n.setDate(n.getDate() + 2);
  else if (n.getDay() === 0) n.setDate(n.getDate() + 1);
  return iso(n);
}

export const FILING_TYPES = {
  VAT201: { label: 'VAT201', due: p => followingNth(p, 25) },
  EMP201: { label: 'EMP201', due: p => followingNth(p, 7) },
  'IRP6-1': { label: 'IRP6 (1st)', due: p => parseISO(p).getFullYear() + '-08-31' },
  'IRP6-2': { label: 'IRP6 (2nd)', due: p => (parseISO(p).getFullYear() + 1) + '-02-28' },
  ITR14: { label: 'ITR14', due: p => addMonths(p, 12) },
  UIF: { label: 'UIF', due: p => followingNth(p, 7) },
  'COIDA-ROE': { label: 'COIDA ROE', due: p => (parseISO(p).getFullYear() + 1) + '-04-30' }
};

export const FILING_AUTHORITY = { VAT201: 'sars', EMP201: 'sars', 'IRP6-1': 'sars', 'IRP6-2': 'sars', ITR14: 'sars', UIF: 'uif', 'COIDA-ROE': 'coida' };
export const AUTHORITY_LABEL = { sars: 'SARS', uif: 'UIF (DEL)', coida: 'COIDA (DEL)' };

export function authorityOf(type) { return FILING_AUTHORITY[type] || 'sars'; }

export function penaltyConfig(type) {
  const auth = authorityOf(type), c = state.company || {};
  if (auth === 'uif') return { authority: 'uif', latePaymentPenaltyPct: c.uifPenaltyPct != null ? c.uifPenaltyPct : 10, interestRatePct: c.uifInterestPct != null ? c.uifInterestPct : 11.75 };
  if (auth === 'coida') return { authority: 'coida', latePaymentPenaltyPct: c.coidaPenaltyPct != null ? c.coidaPenaltyPct : 0, interestRatePct: c.coidaInterestPct != null ? c.coidaInterestPct : 11.75 };
  return { authority: 'sars', latePaymentPenaltyPct: c.sarsPenaltyPct != null ? c.sarsPenaltyPct : 10, interestRatePct: c.sarsInterestPct != null ? c.sarsInterestPct : 11.75 };
}

export function filingStatus(f) {
  if (f.status === 'paid') return 'paid';
  const d = f.dueDate ? Math.round((parseISO(f.dueDate) - parseISO(todayISO())) / 864e5) : 999;
  if (d < 0) return 'overdue';
  if (d <= 7) return 'due-soon';
  return 'submitted';
}

export function computePenalty(filing, asOfISO) {
  const cfg = penaltyConfig(filing && filing.type), authority = cfg.authority;
  const empty = { penalty: 0, penaltyGross: 0, penaltyWaived: 0, interest: 0, total: 0, daysLate: 0, monthsLate: 0, authority, exempt: false, paidLate: false, waiverNote: '', asOf: asOfISO || todayISO(), basis: 'Simple daily interest at ' + cfg.interestRatePct + '% p.a. per SARS TAA §187(2)' };
  if (!filing || !filing.dueDate) return empty;
  const amount = num(filing.amount); if (amount <= 0) return empty;
  let endISO = (filing.status === 'paid' && filing.paidAt) ? filing.paidAt : (asOfISO || todayISO());
  const daysLate = Math.max(0, Math.floor((parseISO(endISO) - parseISO(filing.dueDate)) / 864e5));
  if (daysLate === 0) return Object.assign({}, empty, { asOf: endISO });
  const monthsLate = daysLate / 30.4375;
  const penaltyGross = amount * (cfg.latePaymentPenaltyPct / 100);
  const interestGross = amount * (cfg.interestRatePct / 100) * (daysLate / 365);
  let penalty = penaltyGross, interest = interestGross;
  if (filing.penaltyWaived === true) penalty = 0;
  else if (num(filing.penaltyWaivedAmount) > 0) penalty = Math.max(0, penaltyGross - num(filing.penaltyWaivedAmount));
  if (filing.interestWaived === true) interest = 0;
  return { penalty, penaltyGross, penaltyWaived: penaltyGross - penalty, interest, total: penalty + interest, daysLate, monthsLate, authority, exempt: penalty === 0 && interest === 0, paidLate: filing.status === 'paid', waiverNote: filing.penaltyWaiverNote || '', asOf: endISO, basis: 'Simple daily interest at ' + cfg.interestRatePct + '% p.a. per SARS TAA §187(2)' };
}

export function penaltyExposure(filings) {
  const byAuthority = { sars: { penalty: 0, interest: 0, count: 0 }, uif: { penalty: 0, interest: 0, count: 0 }, coida: { penalty: 0, interest: 0, count: 0 } };
  let penalty = 0, interest = 0, count = 0;
  (filings || []).forEach(f => {
    if (f.status === 'paid' || filingStatus(f) !== 'overdue') return;
    const p = computePenalty(f); if (p.exempt) return;
    penalty += p.penalty; interest += p.interest; count++;
    if (byAuthority[p.authority]) { byAuthority[p.authority].penalty += p.penalty; byAuthority[p.authority].interest += p.interest; byAuthority[p.authority].count++; }
  });
  return { penalty, interest, total: penalty + interest, count, byAuthority };
}

// ---------- Returns ----------

export function computeVat201(from, to) {
  const rate = num(state.company.vatRate) || 15, inc = !!state.company.vatInclusive;
  const incomes = filterRange(state.incomes, from, to), expenses = filterRange(state.expenses, from, to);
  let stdIn = 0, zeroIn = 0, exemptIn = 0, outputTax = 0, stdOut = 0, zeroOut = 0, exemptOut = 0, inputTax = 0;
  incomes.forEach(x => {
    const s = vatSplit(x.amount, x.vatCode, rate, inc);
    if (x.vatCode === 'std') { stdIn += s.net; outputTax += s.vat; }
    else if (x.vatCode === 'zero') zeroIn += s.gross;
    else exemptIn += s.gross;
  });
  expenses.forEach(x => {
    const s = vatSplit(x.amount, x.vatCode, rate, inc);
    if (x.vatCode === 'std') { stdOut += s.net; inputTax += s.vat; }
    else if (x.vatCode === 'zero') zeroOut += s.gross;
    else exemptOut += s.gross;
  });
  return { rate, from, to, stdIn, zeroIn, exemptIn, totalSupplies: stdIn + zeroIn + exemptIn, outputTax, stdInExp: stdOut, zeroInExp: zeroOut, exemptInExp: exemptOut, inputTax, vatPayable: outputTax - inputTax, refs: { vatNo: state.company.vatNo || '—', name: state.company.name || '—', regNo: state.company.regNo || '—' } };
}

export function computeEmp201(from, to) {
  const emps = state.employees || [];
  const rows = emps.map(e => Object.assign({ name: e.name || '—', idNo: e.idNo || '—' }, calcPayroll(e, emps)));
  const totals = rows.reduce((a, r) => ({ gross: a.gross + r.gross, paye: a.paye + r.paye, uif: a.uif + r.uif, sdl: a.sdl + r.sdl, net: a.net + r.net, ctc: a.ctc + r.ctc }), { gross: 0, paye: 0, uif: 0, sdl: 0, net: 0, ctc: 0 });
  return { from, to, employees: rows, totals, paye: totals.paye, sdl: totals.sdl, uifEmployee: totals.uif, uifEmployer: totals.uif, total: totals.paye + totals.sdl + totals.uif * 2, employeeCount: rows.length, refs: { payeRef: state.company.payeRef || state.company.taxId || '—', sdlRef: state.company.sdlRef || '—', uifRef: state.company.uifRef || '—', name: state.company.name || '—' } };
}

export function computeIrp6(from, to) {
  const inc = filterRange(state.incomes, from, to), exp = filterRange(state.expenses, from, to);
  const profit = sumAmt(inc) - sumAmt(exp);
  const months = Math.max(1, (parseISO(to).getFullYear() - parseISO(from).getFullYear()) * 12 + (parseISO(to).getMonth() - parseISO(from).getMonth()) + 1);
  const annualised = profit * (12 / months);
  const annualTax = state.company.sbcEnabled ? saSbcTax(annualised) : Math.max(0, annualised) * (num(state.company.incomeTaxRate) || 27) / 100;
  return { from, to, months, profit, annualised, annualTax, firstPeriod: annualTax / 2, secondPeriod: annualTax / 2, basis: state.company.sbcEnabled ? 'SBC sliding scale' : 'Flat ' + (state.company.incomeTaxRate || 27) + '%', refs: { taxNo: state.company.taxId || '—', name: state.company.name || '—' }, disclaimer: 'Estimate only — taxable income must be computed after tax adjustments (non-deductible expenses, capital allowances, assessed losses).' };
}

export function computeUif(from, to) {
  const emps = state.employees || [];
  const rows = emps.map(e => { const c = calcPayroll(e, emps); return { name: e.name || '—', idNo: e.idNo || '—', gross: c.gross, employee: c.uifEmployee, employer: c.uifEmployer, total: c.uifEmployee + c.uifEmployer }; });
  const totals = rows.reduce((a, r) => ({ gross: a.gross + r.gross, employee: a.employee + r.employee, employer: a.employer + r.employer, total: a.total + r.total }), { gross: 0, employee: 0, employer: 0, total: 0 });
  return { from, to, employees: rows, totals, employeeCount: rows.length, refs: { uifRef: state.company.uifRef || state.company.uifRegNo || '—', name: state.company.name || '—' } };
}

export function computeRoe() {
  const y = new Date().getFullYear(), sy = new Date().getMonth() >= 2 ? y - 1 : y - 2;
  const from = sy + '-03-01', to = (sy + 1) + '-02-28';
  const emps = state.employees || [];
  const rows = emps.map(e => { const c = calcPayroll(e, emps); return { name: e.name || '—', idNo: e.idNo || '—', annual: c.gross * 12, isDirector: !!e.isDirector }; });
  const totalEarnings = rows.reduce((a, r) => a + r.annual, 0);
  const directorEarnings = rows.filter(r => r.isDirector).reduce((a, r) => a + r.annual, 0);
  return { from, to, employees: rows, totalEarnings, directorEarnings, employeeEarnings: totalEarnings - directorEarnings, employeeCount: emps.length, refs: { coidaRef: state.company.coidaRef || '—', industryCode: state.company.industryCode || '—', name: state.company.name || '—', regNo: state.company.regNo || '—' } };
}

// ---------- Financial statements ----------

export function computeIncomeStatement(from, to) {
  const t = totalsForRange(from, to);
  const revByCat = {}, expByCat = {};
  t.incomes.forEach(x => { const k = x.category || 'Other Income'; revByCat[k] = (revByCat[k] || 0) + num(x.amount); });
  t.expenses.forEach(x => { const k = x.category || 'Other Expenses'; expByCat[k] = (expByCat[k] || 0) + num(x.amount); });
  return { from, to, revenue: t.revenue, expenses: t.spend, profit: t.surplus, revByCat, expByCat, incomeCount: t.incomes.length, expenseCount: t.expenses.length };
}

export function computeBalanceSheet(asOf) {
  const assets = state.assets || [];
  const assetRows = assets.map(a => ({ a, d: assetDepreciation(a, asOf) }));
  const ppeNbv = assetRows.reduce((s, r) => s + r.d.nbv, 0);
  const otherNca = num(state.company.otherNonCurrentAssets);
  const totalNonCurrentAssets = ppeNbv + otherNca;
  const inventory = num(state.company.inventory);
  const tradeReceivables = num(state.company.tradeReceivables);
  const cash = cashUpTo(asOf);
  const totalCurrentAssets = inventory + tradeReceivables + cash;
  const totalAssets = totalNonCurrentAssets + totalCurrentAssets;
  const tradePayables = num(state.company.tradePayables);
  const deferredTax = num(state.company.deferredTax);
  const longTermLoans = num(state.company.longTermLoans);
  const totalCurrentLiabilities = tradePayables;
  const totalNonCurrentLiabilities = longTermLoans + deferredTax;
  const totalLiabilities = totalCurrentLiabilities + totalNonCurrentLiabilities;
  const openingRE = num(state.company.openingRetainedEarnings);
  const profitToDate = (state.incomes || []).filter(x => !x.date || x.date <= asOf).reduce((s, x) => s + num(x.amount), 0) -
    (state.expenses || []).filter(x => !x.date || x.date <= asOf).reduce((s, x) => s + num(x.amount), 0);
  const drawings = (state.drawings || []).filter(d => !d.date || d.date <= asOf).reduce((s, d) => s + num(d.amount), 0);
  const retainedEarnings = openingRE + profitToDate - drawings;
  const totalEquity = retainedEarnings;
  const balanceCheck = totalAssets - (totalEquity + totalLiabilities);
  return { asOf, ppeNbv, otherNca, totalNonCurrentAssets, inventory, tradeReceivables, cash, totalCurrentAssets, totalAssets, tradePayables, deferredTax, longTermLoans, totalCurrentLiabilities, totalNonCurrentLiabilities, totalLiabilities, openingRE, profitToDate, drawings, retainedEarnings, totalEquity, balanceCheck, assetRows };
}

export function computeCashFlow(from, to) {
  const inc = filterRange(state.incomes, from, to).reduce((s, x) => s + num(x.amount), 0);
  const exp = filterRange(state.expenses, from, to).reduce((s, x) => s + num(x.amount), 0);
  const profit = inc - exp;
  const dep = (state.assets || []).map(a => assetDepreciation(a, to).annual || 0).reduce((s, v) => s + v, 0);
  const openingCash = cashUpTo(iso(new Date(parseISO(from).getTime() - 864e5)));
  const closingCash = cashUpTo(to);
  return { from, to, profit, dep, openingCash, closingCash, netChange: closingCash - openingCash, inc, exp };
}
