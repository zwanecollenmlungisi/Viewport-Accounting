/* =====================================================================
   Viewport Accounting Tool — Complete Self-Contained Application
   Rewritten with full event binding, Yoco fix, and cloud upsert
   ===================================================================== */
(function () {
  'use strict';

  /* -------------------- CONFIG & CONSTANTS -------------------- */
  const SUPABASE_URL = 'https://maqcalckhcancgbwqzhh.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1hcWNhbGNraGNhbmNnYndxemhoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMxOTUzNzEsImV4cCI6MjEwODc3MTM3MX0.UhmmB3QOf4BS-SZ3hskA9cZtkkEQQsT7p9Kr1wowWAA';
  const PLAN_PRICE = 4850;
  const REMEMBER_KEY = 'sbz-remember';
  const NB = '\u00A0';
  const YOCO_CHECKOUT_ENDPOINT = `${SUPABASE_URL}/functions/v1/yoco-create-checkout`;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const uid = () => Math.random().toString(36).slice(2, 9);
  const num = v => { const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const parseISO = s => { const [y, m, d] = String(s || '').split('-').map(Number); return new Date(y || 1970, (m || 1) - 1, d || 1); };
  const todayISO = () => iso(new Date());
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const validEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim());
  const fmtDate = s => s ? parseISO(s).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
  const daysUntil = isoDate => Math.round((parseISO(isoDate) - parseISO(todayISO())) / 86400000);
  const addMonths = (isoStr, months) => {
    const d = parseISO(isoStr), t = new Date(d.getFullYear(), d.getMonth() + months, 1);
    const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
    t.setDate(Math.min(d.getDate(), last));
    return iso(t);
  };
  const initials = s => {
    const p = String(s || '').trim().split(/\s+/).filter(Boolean);
    if (!p.length) return 'U';
    if (p.length === 1) return p[0].slice(0, 2).toUpperCase();
    return (p[0][0] + p[p.length - 1][0]).toUpperCase();
  };

  function grp(n, dp = 2) {
    const s = Math.abs(num(n)).toFixed(dp);
    let [i, d] = s.split('.');
    i = i.replace(/\B(?=(\d{3})+(?!\d))/g, NB);
    return d ? `${i},${d}` : i;
  }
  function money(n) {
    n = num(n);
    const cur = (state && state.company && state.company.currency) || 'R';
    return (n < 0 ? '-' : '') + cur + NB + grp(n, 2);
  }
  function money0(n) {
    n = num(n);
    const cur = (state && state.company && state.company.currency) || 'R';
    return (n < 0 ? '-' : '') + cur + NB + grp(n, 0);
  }
  function shortNum(n) {
    const a = Math.abs(n), s = n < 0 ? '-' : '';
    if (a >= 1e6) return s + (a / 1e6).toFixed(1).replace('.', ',').replace(',0', '') + 'm';
    if (a >= 1e3) return s + Math.round(a / 1e3) + 'k';
    return s + Math.round(a);
  }
  function niceCeil(v) {
    if (v <= 0) return 1;
    const mag = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / mag;
    const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
    return step * mag;
  }
  function startOfWeek(d) { const day = (d.getDay() + 6) % 7; return new Date(d.getFullYear(), d.getMonth(), d.getDate() - day); }
  function isoWeekNum(d) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dn = (t.getUTCDay() + 6) % 7;
    t.setUTCDate(t.getUTCDate() - dn + 3);
    const ft = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
    const fn = (ft.getUTCDay() + 6) % 7;
    ft.setUTCDate(ft.getUTCDate() - fn + 3);
    return 1 + Math.round((t - ft) / (7 * 864e5));
  }

  /* -------------------- TAX FUNCTIONS -------------------- */
  function saSbcTax(profit) {
    const p = Math.max(0, num(profit));
    if (p <= 95750) return 0;
    if (p <= 365000) return 0.07 * (p - 95750);
    if (p <= 550000) return 18847 + 0.21 * (p - 365000);
    return 57697 + 0.28 * (p - 550000);
  }
  function saSbcBands(profit) {
    const p = Math.max(0, num(profit));
    const bands = [[0, 95750, 0], [95750, 365000, 0.07], [365000, 550000, 0.21], [550000, Infinity, 0.28]];
    const out = [];
    bands.forEach(([lo, hi, rate]) => {
      if (p > lo) {
        const base = Math.min(p, hi) - lo;
        out.push({ label: `${money0(lo)} – ${hi === Infinity ? 'above' : money0(hi)}`, rate: rate * 100, base, tax: base * rate });
      }
    });
    return out;
  }
  function calcAnnualPaye(annualGross) {
    let tax = 0;
    if (annualGross <= 237100) tax = annualGross * 0.18;
    else if (annualGross <= 370500) tax = 42678 + (annualGross - 237100) * 0.26;
    else if (annualGross <= 512800) tax = 77362 + (annualGross - 370500) * 0.31;
    else if (annualGross <= 673000) tax = 121475 + (annualGross - 512800) * 0.36;
    else if (annualGross <= 857900) tax = 179147 + (annualGross - 673000) * 0.39;
    else if (annualGross <= 1817000) tax = 251258 + (annualGross - 857900) * 0.41;
    else tax = 644489 + (annualGross - 1817000) * 0.45;
    return Math.max(0, tax - 17235);
  }
  function calcPayroll(emp, employees) {
    const gross = num(emp.gross);
    const monthlyPaye = calcAnnualPaye(gross * 12) / 12;
    const uif = Math.min(gross * 0.01, 177.12);
    const totalAnnual = (employees || []).reduce((a, e) => a + num(e.gross) * 12, 0);
    const sdl = totalAnnual <= 500000 ? 0 : gross * 0.01;
    return { gross, paye: monthlyPaye, uif, sdl, net: gross - monthlyPaye - uif };
  }
  function getTerm(key) {
    const type = state?.company?.orgType || 'company';
    const nonProfit = ['npo', 'school', 'trust'].includes(type);
    const t = {
      revenue: nonProfit ? 'Income' : 'Revenue',
      profit: nonProfit ? 'Surplus / (Deficit)' : 'Profit for the period',
      equity: nonProfit ? 'Fund Balance' : 'Equity',
      retained: nonProfit ? 'Accumulated Fund' : 'Retained Earnings'
    };
    return t[key] || key;
  }
  function vatSplit(amount, code, ratePct, inclusive) {
    amount = num(amount); ratePct = num(ratePct) || 15;
    if (code !== 'std' || ratePct <= 0) return { net: amount, vat: 0, gross: amount };
    if (inclusive) { const net = amount / (1 + ratePct / 100); return { net, vat: amount - net, gross: amount }; }
    const vat = amount * ratePct / 100;
    return { net: amount, vat, gross: amount + vat };
  }
  function assetDepreciation(a, asOf) {
    const cost = num(a.cost), life = Math.max(1, num(a.life) || 5), salvage = num(a.salvage);
    if (!a.date || !asOf || asOf < a.date) return { years: 0, annual: 0, accum: 0, nbv: cost };
    const years = Math.max(0, (parseISO(asOf) - parseISO(a.date)) / (365.25 * 864e5));
    const annual = (cost - salvage) / life;
    const accum = Math.min(cost - salvage, annual * Math.min(years, life));
    return { years, annual, accum, nbv: cost - accum };
  }

  /* -------------------- STATE -------------------- */
  let state = null;
  let currentUser = null;
  let saveTimer = null;
  let supabaseClient = null;

  function emptyState() {
    return {
      ownerId: null,
      incomes: [], expenses: [], assets: [], invoices: [], quotes: [], bills: [],
      products: [], employees: [], partners: [], suppliers: [], drawings: [],
      filings: [], audit: [],
      paymentStatus: 'pending',
      subscription: { plan: 'annual', amount: PLAN_PRICE, start: todayISO(), end: addMonths(todayISO(), 12), reference: '' },
      company: {
        name: '', regNo: '', address: '', taxId: '', vatNo: '', phone: '', email: '',
        currency: 'R', incomeTaxRate: 27, vatRate: 15, vatEnabled: false, vatInclusive: false,
        sbcEnabled: true, orgType: 'company', ncrNo: '', fspNo: '',
        accName: '', accFirm: '', accBody: 'SAIPA', accNumber: '', accReportType: 'Compilation Report', accOpinion: '', lockDate: '',
        openingCash: 0, bankBalance: 0, openingRetainedEarnings: 0, inventory: 0,
        tradeReceivables: 0, tradePayables: 0, longTermLoans: 0, otherNonCurrentAssets: 0, deferredTax: 0,
        sarsProfile: '', payeRef: '', uifRef: '', sdlRef: '',
        coidaRef: '', industryCode: '', lgsNumber: '', lgsExpiry: '', uifRegNo: '', paiaOfficer: '',
        sarsPenaltyPct: 10, sarsInterestPct: 11.75,
        uifPenaltyPct: 10, uifInterestPct: 11.75,
        coidaPenaltyPct: 0, coidaInterestPct: 11.75
      }
    };
  }

  function seedState() {
    const s = emptyState();
    const y = new Date().getFullYear();
    const m = String(new Date().getMonth() + 1).padStart(2, '0');
    s.company.name = 'Acme Studio (Pty) Ltd';
    s.company.regNo = '2019/123456/07';
    s.company.taxId = '9012/345678/9';
    s.company.vatNo = '4123456789';
    s.company.vatEnabled = true;
    s.company.openingCash = 25000;
    s.company.openingRetainedEarnings = 25000;
    s.incomes = [
      { id: uid(), date: `${y}-${m}-05`, desc: 'Monthly retainer — Client A', category: 'Consulting', amount: 45000, vatCode: 'std', method: 'EFT' },
      { id: uid(), date: `${y}-${m}-12`, desc: 'Website build', category: 'Design', amount: 28500, vatCode: 'std', method: 'EFT' },
      { id: uid(), date: `${y}-${m}-20`, desc: 'Cash sales', category: 'Sales', amount: 6420, vatCode: 'std', method: 'Card' }
    ];
    s.expenses = [
      { id: uid(), date: `${y}-${m}-03`, desc: 'Office rent', category: 'Rent', amount: 12000, vatCode: 'std', method: 'Debit order' },
      { id: uid(), date: `${y}-${m}-08`, desc: 'Cloud software', category: 'Software', amount: 1800, vatCode: 'std', method: 'Card' },
      { id: uid(), date: `${y}-${m}-15`, desc: 'Fuel & travel', category: 'Travel', amount: 3400, vatCode: 'std', method: 'Card' }
    ];
    s.employees = [
      { id: uid(), name: 'Thabo Mokoena', idNo: '9001015800081', role: 'Developer', gross: 28000, isDirector: false },
      { id: uid(), name: 'Lerato Ndlovu', idNo: '9205120084082', role: 'Designer', gross: 22000, isDirector: false }
    ];
    s.assets = [
      { id: uid(), name: 'MacBook Pro', category: 'Equipment', date: `${y}-01-15`, cost: 32000, life: 3, salvage: 2000 }
    ];
    s.invoices = [
      { id: uid(), invNo: 'INV-001', client: 'Client A', date: `${y}-${m}-05`, dueDate: `${y}-${m}-19`, amount: 45000, paid: true },
      { id: uid(), invNo: 'INV-002', client: 'Client B', date: `${y}-${m}-14`, dueDate: `${y}-${m}-28`, amount: 28500, paid: false }
    ];
    s.quotes = [
      { id: uid(), quoteNo: 'QT-001', client: 'Prospect Co', date: `${y}-${m}-10`, dueDate: `${y}-${m}-25`, amount: 15000, status: 'open' }
    ];
    s.bills = [
      { id: uid(), billNo: 'SUP-101', supplier: 'Landlord', category: 'Rent', date: `${y}-${m}-03`, dueDate: `${y}-${m}-07`, amount: 12000, paid: true }
    ];
    s.products = [
      { id: uid(), name: 'Starter Package', sku: 'PKG-01', qty: 10, cost: 500, price: 1500 }
    ];
    s.partners = [
      { id: uid(), name: 'Thabo Mokoena', share: 60, contribution: 50000, agreement: 'Founders Agreement' },
      { id: uid(), name: 'Lerato Ndlovu', share: 40, contribution: 30000, agreement: 'Founders Agreement' }
    ];
    s.suppliers = [
      { id: uid(), name: 'AWS Cloud', category: 'Hosting', contact: 'billing@aws.com', terms: '30 days' }
    ];
    s.filings = [
      { id: uid(), type: 'VAT201', period: `${y}-${m}-28`, dueDate: `${y}-${m}-25`, amount: 0, status: 'paid', submittedAt: `${y}-${m}-24`, submittedBy: 'Demo', paidAt: `${y}-${m}-24`, paymentRef: 'EF-12345' }
    ];
    return s;
  }

  function profileToCompany(p) {
    p = p || {};
    return {
      name: p.company_name || '', regNo: p.company_reg_no || '', address: p.company_address || '',
      taxId: p.tax_id || '', vatNo: p.vat_no || '', phone: p.phone || '', email: p.email || '',
      currency: p.currency || 'R', incomeTaxRate: num(p.income_tax_rate) || 27,
      vatRate: num(p.vat_rate) || 15, vatEnabled: !!p.vat_enabled,
      vatInclusive: !!p.vat_inclusive, sbcEnabled: p.sbc_enabled !== false,
      orgType: p.org_type || 'company', ncrNo: p.ncr_no || '', fspNo: p.fsp_no || '',
      accName: p.acc_name || '', accFirm: p.acc_firm || '', accBody: p.acc_body || 'SAIPA',
      accNumber: p.acc_number || '', accReportType: p.acc_report_type || 'Compilation Report',
      accOpinion: p.acc_opinion || '', lockDate: p.lock_date || '',
      openingCash: num(p.opening_cash), bankBalance: num(p.bank_balance),
      openingRetainedEarnings: num(p.opening_retained_earnings), inventory: num(p.inventory),
      tradeReceivables: num(p.trade_receivables), tradePayables: num(p.trade_payables),
      longTermLoans: num(p.long_term_loans), otherNonCurrentAssets: num(p.other_non_current_assets),
      deferredTax: num(p.deferred_tax),
      sarsProfile: p.sars_profile || '', payeRef: p.paye_ref || '', uifRef: p.uif_ref || '', sdlRef: p.sdl_ref || '',
      coidaRef: p.coida_ref || '', industryCode: p.industry_code || '', lgsNumber: p.lgs_number || '',
      lgsExpiry: p.lgs_expiry || '', uifRegNo: p.uif_reg_no || '', paiaOfficer: p.paia_officer || '',
      sarsPenaltyPct: p.sars_penalty_pct ?? 10, sarsInterestPct: p.sars_interest_pct ?? 11.75,
      uifPenaltyPct: p.uif_penalty_pct ?? 10, uifInterestPct: p.uif_interest_pct ?? 11.75,
      coidaPenaltyPct: p.coida_penalty_pct ?? 0, coidaInterestPct: p.coida_interest_pct ?? 11.75
    };
  }

  async function getSupabase() {
    if (supabaseClient) return supabaseClient;
    if (!window.supabase || !window.supabase.createClient) return null;
    const dualStorage = {
      getItem: k => { try { return localStorage.getItem(k) ?? sessionStorage.getItem(k); } catch { return null; } },
      setItem: (k, v) => {
        try {
          if (localStorage.getItem(REMEMBER_KEY) === 'false') { sessionStorage.setItem(k, v); localStorage.removeItem(k); }
          else { localStorage.setItem(k, v); sessionStorage.removeItem(k); }
        } catch {}
      },
      removeItem: k => { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch {} }
    };
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { storage: dualStorage, storageKey: 'sbz-auth', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' }
    });
    return supabaseClient;
  }

  /* -------------------- PERSISTENCE -------------------- */
  function saveLocal() {
    try { localStorage.setItem('viewport_state_v1', JSON.stringify(state)); } catch {}
  }

  function saveState(partial) {
    if (partial) Object.assign(state, partial);
    saveLocal();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      const sb = await getSupabase();
      if (!sb || !currentUser || !state.ownerId || state.ownerId === 'local') return;
      try {
        // Use upsert so new signups get a row inserted.
        await sb.from('financial_data').upsert({
          user_id: state.ownerId,
          incomes: state.incomes,
          expenses: state.expenses,
          assets: state.assets,
          invoices: state.invoices,
          quotes: state.quotes,
          bills: state.bills,
          products: state.products,
          employees: state.employees,
          partners: state.partners,
          suppliers: state.suppliers,
          drawings: state.drawings,
          filings: state.filings,
          audit: state.audit
        }, { onConflict: 'user_id' });
      } catch (e) { console.warn('Cloud save skipped:', e); }
    }, 600);
  }

  function logAudit(action, details = '') {
    if (!state) return;
    state.audit = state.audit || [];
    state.audit.unshift({ id: uid(), ts: Date.now(), user: currentUser?.name || currentUser?.email || 'User', action, details });
    if (state.audit.length > 300) state.audit.length = 300;
    saveState();
  }

  /* -------------------- PERIOD & FILTERS -------------------- */
  function getPeriodRange() {
    const preset = $('#periodPreset')?.value || 'month';
    const today = new Date(), y = today.getFullYear(), m = today.getMonth();
    let from = iso(new Date(y, m, 1)), to = iso(today);
    if (preset === 'quarter') from = iso(new Date(y, Math.floor(m / 3) * 3, 1));
    else if (preset === 'year') from = iso(new Date(y, 0, 1));
    else if (preset === 'taxyear') {
      const sy = m >= 2 ? y : y - 1;
      from = iso(new Date(sy, 2, 1)); to = iso(new Date(sy + 1, 2, 0));
    } else if (preset === 'all') { from = '1970-01-01'; to = '9999-12-31'; }
    else if (preset === 'custom') {
      from = $('#periodFrom')?.value || from;
      to = $('#periodTo')?.value || to;
    }
    return { from, to };
  }

  function syncPeriodInputs() {
    const preset = $('#periodPreset')?.value;
    if (preset !== 'custom') {
      const { from, to } = getPeriodRange();
      if ($('#periodFrom')) $('#periodFrom').value = from;
      if ($('#periodTo')) $('#periodTo').value = to;
    }
  }

  function filterRange(list, from, to) {
    return (list || []).filter(x => !x.date || (x.date >= from && x.date <= to));
  }
  function sumAmt(list) { return (list || []).reduce((a, x) => a + num(x.amount), 0); }
  function totalsForRange(from, to) {
    const inc = filterRange(state.incomes, from, to);
    const exp = filterRange(state.expenses, from, to);
    const rev = sumAmt(inc), sp = sumAmt(exp);
    return { incomes: inc, expenses: exp, revenue: rev, spend: sp, surplus: rev - sp };
  }
  function cashUpTo(toISO) {
    const inc = (state.incomes || []).filter(x => !x.date || x.date <= toISO).reduce((a, x) => a + num(x.amount), 0);
    const exp = (state.expenses || []).filter(x => !x.date || x.date <= toISO).reduce((a, x) => a + num(x.amount), 0);
    return num(state.company.openingCash) + inc - exp;
  }

  /* -------------------- CHARTS -------------------- */
  const PALETTE = ['#007a4d', '#ffb612', '#2563eb', '#dc2626', '#7c3aed', '#0891b2', '#ea580c', '#65a30d', '#db2777', '#475569'];
  function colorFor(i) { return PALETTE[i % PALETTE.length]; }

  function renderBarChart(el, categories, series) {
    if (!el) return;
    if (!categories.length) { el.innerHTML = '<p class="empty">No data in this period.</p>'; return; }
    const w = 640, h = 220, pad = { l: 46, r: 12, t: 14, b: 30 };
    const maxV = niceCeil(Math.max(1, ...series.flatMap(s => s.values.map(Math.abs))));
    const innerW = w - pad.l - pad.r, innerH = h - pad.t - pad.b, groupW = innerW / categories.length;
    const barW = Math.max(4, (groupW - 8) / series.length - 2);
    const y = v => pad.t + innerH - (Math.abs(v) / maxV) * innerH;
    let grid = '';
    for (let i = 0; i <= 4; i++) {
      const gv = (maxV / 4) * i, gy = y(gv);
      grid += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${gy}" y2="${gy}" stroke="#eef2f7"/>`;
      grid += `<text x="${pad.l - 6}" y="${gy + 4}" text-anchor="end" fill="#94a3b8" font-size="11">${shortNum(gv)}</text>`;
    }
    let bars = '';
    categories.forEach((cat, ci) => {
      const gx = pad.l + ci * groupW + 4;
      series.forEach((s, si) => {
        const v = s.values[ci] || 0, bh = (Math.abs(v) / maxV) * innerH;
        bars += `<rect x="${gx + si * (barW + 2)}" y="${pad.t + innerH - bh}" width="${barW}" height="${bh}" rx="3" fill="${s.color || colorFor(si)}"><title>${esc(cat)}: ${shortNum(v)}</title></rect>`;
      });
      bars += `<text x="${pad.l + ci * groupW + groupW / 2}" y="${h - 10}" text-anchor="middle" fill="#94a3b8" font-size="11">${esc(cat)}</text>`;
    });
    const legend = series.map((s, i) => `<span><i style="background:${s.color || colorFor(i)}"></i>${esc(s.name)}</span>`).join('');
    el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;display:block">${grid}${bars}</svg><div class="legend">${legend}</div>`;
  }

  function renderLineChart(el, labels, values, color = '#007a4d') {
    if (!el) return;
    if (!values.length) { el.innerHTML = '<p class="empty">No data in this period.</p>'; return; }
    const w = 640, h = 200, pad = { l: 46, r: 12, t: 14, b: 30 };
    const maxV = niceCeil(Math.max(1, ...values.map(Math.abs)));
    const minV = Math.min(0, ...values), range = maxV - minV || 1;
    const innerW = w - pad.l - pad.r, innerH = h - pad.t - pad.b;
    const x = i => pad.l + (values.length === 1 ? innerW / 2 : (i / (values.length - 1)) * innerW);
    const y = v => pad.t + innerH - ((v - minV) / range) * innerH;
    let grid = '';
    for (let i = 0; i <= 4; i++) {
      const gv = minV + (range / 4) * i, gy = y(gv);
      grid += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${gy}" y2="${gy}" stroke="#eef2f7"/>`;
      grid += `<text x="${pad.l - 6}" y="${gy + 4}" text-anchor="end" fill="#94a3b8" font-size="11">${shortNum(gv)}</text>`;
    }
    const pts = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
    const dots = values.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="3" fill="${color}"><title>${esc(labels[i])}: ${shortNum(v)}</title></circle>`).join('');
    const step = Math.max(1, Math.ceil(labels.length / 8));
    const xl = labels.map((l, i) => i % step === 0 ? `<text x="${x(i)}" y="${h - 10}" text-anchor="middle" fill="#94a3b8" font-size="11">${esc(l)}</text>` : '').join('');
    el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;display:block">${grid}<polyline fill="none" stroke="${color}" stroke-width="2.2" points="${pts}"/>${dots}${xl}</svg>`;
  }

  function renderDailyIncomeChart(from, to) {
    let el = document.getElementById('chartDailyIncome');
    if (!el) {
      const tbl = document.getElementById('tblDaily');
      const card = tbl?.closest('.card');
      if (!card) return;
      card.insertAdjacentHTML('afterbegin', '<div id="chartDailyIncome" style="margin-bottom:14px"></div><p class="muted" id="dailyChartNote" style="margin:0 0 12px"></p>');
      el = document.getElementById('chartDailyIncome');
    }
    const noteEl = document.getElementById('dailyChartNote');
    const incomes = (state.incomes || []).filter(x => x.date && x.date >= from && x.date <= to);
    const dailyMap = new Map();
    incomes.forEach(x => dailyMap.set(x.date, (dailyMap.get(x.date) || 0) + num(x.amount)));
    if (!incomes.length) {
      el.innerHTML = '<p class="empty">No income recorded in this period.</p>';
      if (noteEl) noteEl.textContent = '';
      return;
    }
    const start = parseISO(from), end = parseISO(to);
    const spanDays = Math.round((end - start) / 864e5) + 1;
    const useContinuous = spanDays > 0 && spanDays <= 62;
    let dates = [];
    if (useContinuous) {
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) dates.push(iso(new Date(d)));
    } else {
      dates = [...dailyMap.keys()].sort();
      if (dates.length > 90) dates = dates.slice(-90);
    }
    const values = dates.map(d => dailyMap.get(d) || 0);
    const maValues = dates.map(d => {
      const dObj = parseISO(d);
      let sum = 0;
      for (let i = 0; i < 7; i++) {
        const back = new Date(dObj); back.setDate(back.getDate() - i);
        const key = iso(back);
        if (key >= from && key <= to) sum += dailyMap.get(key) || 0;
      }
      const elapsed = Math.round((dObj - start) / 864e5) + 1;
      return sum / Math.max(1, Math.min(7, elapsed));
    });
    const maxV = niceCeil(Math.max(1, ...values, ...maValues));
    const peakVal = Math.max(...values);
    const peakDate = dates[values.indexOf(peakVal)];
    const latestMa = maValues[maValues.length - 1] || 0;
    const prevMa = maValues[Math.max(0, maValues.length - 8)] || 0;
    let trendWord = 'flat', trendIcon = '→';
    if (maValues.length > 1 && prevMa > 0) {
      const pct = ((latestMa - prevMa) / prevMa) * 100;
      if (pct > 5) { trendWord = 'up'; trendIcon = '▲'; }
      if (pct < -5) { trendWord = 'down'; trendIcon = '▼'; }
    } else if (latestMa > 0) { trendWord = 'up'; trendIcon = '▲'; }
    const total = values.reduce((a, b) => a + b, 0);
    const activeDays = values.filter(v => v > 0).length;
    const avgActive = activeDays ? total / activeDays : 0;
    if (noteEl) {
      noteEl.textContent = `${useContinuous ? `Daily income from ${fmtDate(from)} to ${fmtDate(to)}` : `Showing ${dates.length} active income day(s)`} · Total ${money(total)} · Avg/active day ${money(avgActive)} · Best ${fmtDate(peakDate)} (${money(peakVal)}) · 7-day avg ${money(latestMa)} (${trendIcon} ${trendWord})`;
    }
    const w = 640, h = 245, pad = { l: 48, r: 14, t: 16, b: 34 };
    const innerW = w - pad.l - pad.r, innerH = h - pad.t - pad.b;
    const step = innerW / Math.max(1, dates.length);
    const barW = Math.max(2, Math.min(28, step * 0.72));
    const y = v => pad.t + innerH - (v / maxV) * innerH;
    const cx = i => pad.l + i * step + step / 2;
    let grid = '';
    for (let i = 0; i <= 4; i++) {
      const gv = (maxV / 4) * i, gy = y(gv);
      grid += `<line x1="${pad.l}" x2="${w - pad.r}" y1="${gy}" y2="${gy}" stroke="#eef2f7"/>`;
      grid += `<text x="${pad.l - 7}" y="${gy + 4}" text-anchor="end" fill="#94a3b8" font-size="11">${shortNum(gv)}</text>`;
    }
    let bars = '';
    const labelEvery = Math.max(1, Math.ceil(dates.length / 8));
    dates.forEach((d, i) => {
      const v = values[i], bh = (v / maxV) * innerH, centerX = cx(i), bx = centerX - barW / 2, by = pad.t + innerH - bh;
      const fill = v > 0 && v === peakVal ? '#ffb612' : '#007a4d';
      if (v > 0) bars += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, bh).toFixed(1)}" rx="3" fill="${fill}"><title>${fmtDate(d)}: ${money(v)}</title></rect>`;
      else if (useContinuous && dates.length <= 35) bars += `<circle cx="${centerX.toFixed(1)}" cy="${(pad.t + innerH).toFixed(1)}" r="1.5" fill="#cbd5e1"><title>${fmtDate(d)}: ${money(0)}</title></circle>`;
      if (i % labelEvery === 0) {
        const label = dates.length <= 10 ? fmtDate(d).slice(0, 6) : d.slice(5);
        bars += `<text x="${centerX.toFixed(1)}" y="${h - 10}" text-anchor="middle" fill="#94a3b8" font-size="10.5">${esc(label)}</text>`;
      }
    });
    const maPoints = maValues.map((v, i) => `${cx(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const maLine = maValues.length > 1 ? `<polyline fill="none" stroke="#2563eb" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" points="${maPoints}" pointer-events="none"/>` : '';
    const lastIdx = maValues.length - 1;
    const lastDot = maValues.length ? `<circle cx="${cx(lastIdx).toFixed(1)}" cy="${y(maValues[lastIdx]).toFixed(1)}" r="3.2" fill="#2563eb" stroke="#fff" stroke-width="1.5" pointer-events="none"/>` : '';
    el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;display:block">${grid}<line x1="${pad.l}" x2="${w - pad.r}" y1="${pad.t + innerH}" y2="${pad.t + innerH}" stroke="#cbd5e1"/>${bars}${maLine}${lastDot}</svg><div class="legend" style="margin-top:6px"><span><i style="background:#007a4d"></i>Daily income</span><span><i style="background:#ffb612"></i>Peak day (${fmtDate(peakDate)})</span><span><i style="background:#2563eb"></i>7-day moving avg (${trendIcon} ${trendWord})</span></div>`;
  }

  function renderDonutChart(el, slices) {
    if (!el) return;
    slices = slices.filter(s => s.value > 0);
    if (!slices.length) { el.innerHTML = '<p class="empty">No expenses in this period.</p>'; return; }
    const total = slices.reduce((a, s) => a + s.value, 0);
    const size = 170, r = 68, cx = 85, cy = 85, C = 2 * Math.PI * r;
    let offset = 0, arcs = '';
    slices.forEach((s, i) => {
      const dash = (s.value / total) * C;
      arcs += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${colorFor(i)}" stroke-width="26" stroke-dasharray="${dash} ${C - dash}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})"><title>${esc(s.label)}: ${shortNum(s.value)}</title></circle>`;
      offset += dash;
    });
    const legend = slices.slice(0, 8).map((s, i) => `<span><i style="background:${colorFor(i)}"></i>${esc(s.label)} — ${shortNum(s.value)}</span>`).join('');
    el.innerHTML = `<div class="donut-row"><svg viewBox="0 0 170 170" style="width:170px;height:170px;flex:none">${arcs}</svg><div class="legend">${legend}</div></div>`;
  }

  /* -------------------- FILINGS & PENALTIES -------------------- */
  const FILING_TYPES = {
    VAT201: { label: 'VAT201', due: p => followingNth(p, 25) },
    EMP201: { label: 'EMP201', due: p => followingNth(p, 7) },
    'IRP6-1': { label: 'IRP6 (1st)', due: p => `${parseISO(p).getFullYear()}-08-31` },
    'IRP6-2': { label: 'IRP6 (2nd)', due: p => `${parseISO(p).getFullYear() + 1}-02-28` },
    ITR14: { label: 'ITR14', due: p => addMonths(p, 12) },
    UIF: { label: 'UIF', due: p => followingNth(p, 7) },
    'COIDA-ROE': { label: 'COIDA ROE', due: p => `${parseISO(p).getFullYear() + 1}-04-30` }
  };
  const FILING_AUTHORITY = { VAT201: 'sars', EMP201: 'sars', 'IRP6-1': 'sars', 'IRP6-2': 'sars', ITR14: 'sars', UIF: 'uif', 'COIDA-ROE': 'coida' };
  const AUTHORITY_LABEL = { sars: 'SARS', uif: 'UIF (DEL)', coida: 'COIDA (DEL)' };

  function followingNth(periodTo, day) {
    const d = parseISO(periodTo), n = new Date(d.getFullYear(), d.getMonth() + 1, day);
    if (n.getDay() === 6) n.setDate(n.getDate() + 2); else if (n.getDay() === 0) n.setDate(n.getDate() + 1);
    return iso(n);
  }
  function authorityOf(type) { return FILING_AUTHORITY[type] || 'sars'; }
  function penaltyConfig(type) {
    const auth = authorityOf(type), c = state.company || {};
    if (auth === 'uif') return { authority: 'uif', latePaymentPenaltyPct: c.uifPenaltyPct ?? 10, interestRatePct: c.uifInterestPct ?? 11.75 };
    if (auth === 'coida') return { authority: 'coida', latePaymentPenaltyPct: c.coidaPenaltyPct ?? 0, interestRatePct: c.coidaInterestPct ?? 11.75 };
    return { authority: 'sars', latePaymentPenaltyPct: c.sarsPenaltyPct ?? 10, interestRatePct: c.sarsInterestPct ?? 11.75 };
  }
  function filingStatus(f) {
    if (f.status === 'paid') return 'paid';
    const days = f.dueDate ? daysUntil(f.dueDate) : 999;
    if (days < 0) return 'overdue';
    if (days <= 7) return 'due-soon';
    return 'submitted';
  }
  function computePenalty(filing, asOfISO = null) {
    const cfg = penaltyConfig(filing?.type), authority = cfg.authority;
    const empty = { penalty: 0, penaltyGross: 0, penaltyWaived: 0, interest: 0, total: 0, daysLate: 0, monthsLate: 0, authority, exempt: false, paidLate: false, waiverNote: '', asOf: asOfISO || todayISO() };
    if (!filing || !filing.dueDate) return empty;
    const amount = num(filing.amount);
    if (amount <= 0) return empty;
    let endISO = asOfISO;
    if (filing.status === 'paid' && filing.paidAt) endISO = filing.paidAt;
    else if (!endISO) endISO = todayISO();
    const daysLate = Math.max(0, Math.floor((parseISO(endISO) - parseISO(filing.dueDate)) / 864e5));
    if (daysLate === 0) return { ...empty, asOf: endISO };
    const monthsLate = Math.ceil(daysLate / 30);
    const penaltyGross = amount * (cfg.latePaymentPenaltyPct / 100);
    const interestGross = amount * (Math.pow(1 + (cfg.interestRatePct / 100) / 12, monthsLate) - 1);
    let penalty = penaltyGross, interest = interestGross;
    if (filing.penaltyWaived === true) { penalty = 0; interest = 0; }
    else if (num(filing.penaltyWaivedAmount) > 0) { penalty = Math.max(0, penaltyGross - num(filing.penaltyWaivedAmount)); }
    const penaltyWaived = penaltyGross - penalty;
    return { penalty, penaltyGross, penaltyWaived, interest, total: penalty + interest, daysLate, monthsLate, authority, exempt: penalty === 0 && interest === 0, paidLate: filing.status === 'paid', waiverNote: filing.penaltyWaiverNote || '', asOf: endISO };
  }
  function penaltyExposure(filings) {
    const byAuthority = { sars: { penalty: 0, interest: 0, count: 0 }, uif: { penalty: 0, interest: 0, count: 0 }, coida: { penalty: 0, interest: 0, count: 0 } };
    let penalty = 0, interest = 0, count = 0;
    (filings || []).forEach(f => {
      if (f.status === 'paid' || filingStatus(f) !== 'overdue') return;
      const p = computePenalty(f);
      if (p.exempt) return;
      penalty += p.penalty; interest += p.interest; count++;
      if (byAuthority[p.authority]) { byAuthority[p.authority].penalty += p.penalty; byAuthority[p.authority].interest += p.interest; byAuthority[p.authority].count++; }
    });
    return { penalty, interest, total: penalty + interest, count, byAuthority };
  }
  function renderFilingLog(sel, opts = {}) {
    const el = $(sel); if (!el) return;
    const all = state.filings || [];
    const filtered = opts.filter ? all.filter(opts.filter) : all;
    const sorted = [...filtered].sort((a, b) => (b.dueDate || '').localeCompare(a.dueDate || ''));
    const list = opts.limit ? sorted.slice(0, opts.limit) : sorted;
    let html = '';
    if (opts.showKpis !== false) {
      const exp = penaltyExposure(filtered);
      const overdue = filtered.filter(f => filingStatus(f) === 'overdue').length;
      const unpaid = filtered.filter(f => f.status !== 'paid').reduce((a, f) => a + num(f.amount), 0);
      html += `<div class="kpis"><div class="kpi"><div class="kpi-label">Overdue</div><div class="kpi-value ${overdue ? 'neg' : ''}">${overdue}</div></div><div class="kpi"><div class="kpi-label">Outstanding</div><div class="kpi-value">${money0(unpaid)}</div></div><div class="kpi"><div class="kpi-label">Penalty exposure</div><div class="kpi-value ${exp.total > 0 ? 'neg' : ''}">${money0(exp.total)}</div></div></div>`;
    }
    if (!list.length) { el.innerHTML = html + '<p class="empty">No filings recorded yet.</p>'; return; }
    html += `<div class="table-wrap"><table><thead><tr><th>Type</th><th>Period</th><th>Due</th><th class="r">Amount</th><th class="r">Penalty</th><th>Status</th><th>Ref</th><th>Actions</th></tr></thead><tbody>`;
    list.forEach(f => {
      const s = filingStatus(f), pen = computePenalty(f);
      const pCell = pen.exempt ? '<span class="filing-status paid">waived</span>' : pen.total > 0 ? `<span style="color:#b91c1c">${money(pen.total)}</span>` : '—';
      html += `<tr><td><b>${esc(FILING_TYPES[f.type]?.label || f.type)}</b></td><td>${esc(f.period)}</td><td>${esc(f.dueDate || '—')}</td><td class="r">${money(f.amount)}</td><td class="r">${pCell}</td><td><span class="filing-status ${s}">${s.replace('-', ' ')}</span></td><td>${esc(f.paymentRef || f.reference || '—')}</td><td>${f.status !== 'paid' ? `<button class="btn sm primary" data-filing-pay="${f.id}">Mark paid</button>` : ''}<button class="btn sm" data-filing-print="${f.id}">🖨</button><button class="icon" data-filing-del="${f.id}">✕</button></td></tr>`;
    });
    html += `</tbody></table></div>`;
    el.innerHTML = html;
  }

  /* -------------------- COMPUTATIONS FOR RETURNS -------------------- */
  function computeVat201() {
    const { from, to } = getPeriodRange();
    const rate = num(state.company.vatRate) || 15, inc = !!state.company.vatInclusive;
    const incomes = filterRange(state.incomes, from, to), expenses = filterRange(state.expenses, from, to);
    let stdIn = 0, zeroIn = 0, exemptIn = 0, outputTax = 0, stdOut = 0, zeroOut = 0, exemptOut = 0, inputTax = 0;
    incomes.forEach(x => { const s = vatSplit(x.amount, x.vatCode, rate, inc); if (x.vatCode === 'std') { stdIn += s.net; outputTax += s.vat; } else if (x.vatCode === 'zero') zeroIn += s.gross; else exemptIn += s.gross; });
    expenses.forEach(x => { const s = vatSplit(x.amount, x.vatCode, rate, inc); if (x.vatCode === 'std') { stdOut += s.net; inputTax += s.vat; } else if (x.vatCode === 'zero') zeroOut += s.gross; else exemptOut += s.gross; });
    return { rate, from, to, stdIn, zeroIn, exemptIn, totalSupplies: stdIn + zeroIn + exemptIn, outputTax, stdInExp: stdOut, zeroInExp: zeroOut, exemptInExp: exemptOut, inputTax, vatPayable: outputTax - inputTax, refs: { vatNo: state.company.vatNo || '—', name: state.company.name || '—', regNo: state.company.regNo || '—' } };
  }
  function computeEmp201() {
    const { from, to } = getPeriodRange(), emps = state.employees || [];
    const rows = emps.map(e => { const c = calcPayroll(e, emps); return { name: e.name || '—', idNo: e.idNo || '—', ...c }; });
    const totals = rows.reduce((a, r) => ({ gross: a.gross + r.gross, paye: a.paye + r.paye, uif: a.uif + r.uif, sdl: a.sdl + r.sdl, net: a.net + r.net }), { gross: 0, paye: 0, uif: 0, sdl: 0, net: 0 });
    return { from, to, employees: rows, totals, paye: totals.paye, sdl: totals.sdl, uifEmployee: totals.uif, uifEmployer: totals.uif, total: totals.paye + totals.sdl + totals.uif * 2, employeeCount: rows.length, refs: { payeRef: state.company.payeRef || state.company.taxId || '—', sdlRef: state.company.sdlRef || '—', uifRef: state.company.uifRef || '—', name: state.company.name || '—' } };
  }
  function computeIrp6() {
    const { from, to } = getPeriodRange(), inc = filterRange(state.incomes, from, to), exp = filterRange(state.expenses, from, to);
    const profit = sumAmt(inc) - sumAmt(exp);
    const months = Math.max(1, (parseISO(to).getFullYear() - parseISO(from).getFullYear()) * 12 + (parseISO(to).getMonth() - parseISO(from).getMonth()) + 1);
    const annualised = profit * (12 / months);
    const annualTax = state.company.sbcEnabled ? saSbcTax(annualised) : Math.max(0, annualised) * (num(state.company.incomeTaxRate) || 27) / 100;
    return { from, to, months, profit, annualised, annualTax, firstPeriod: annualTax / 2, secondPeriod: annualTax / 2, basis: state.company.sbcEnabled ? 'SBC sliding scale' : `Flat ${state.company.incomeTaxRate || 27}%`, refs: { taxNo: state.company.taxId || '—', name: state.company.name || '—' } };
  }
  function computeUif() {
    const { from, to } = getPeriodRange(), emps = state.employees || [];
    const rows = emps.map(e => { const c = calcPayroll(e, emps); return { name: e.name || '—', idNo: e.idNo || '—', gross: c.gross, employee: c.uif, employer: c.uif, total: c.uif * 2 }; });
    const totals = rows.reduce((a, r) => ({ gross: a.gross + r.gross, employee: a.employee + r.employee, employer: a.employer + r.employer, total: a.total + r.total }), { gross: 0, employee: 0, employer: 0, total: 0 });
    return { from, to, employees: rows, totals, employeeCount: rows.length, refs: { uifRef: state.company.uifRef || state.company.uifRegNo || '—', name: state.company.name || '—' } };
  }
  function computeRoe() {
    const y = new Date().getFullYear(), sy = new Date().getMonth() >= 2 ? y - 1 : y - 2;
    const from = `${sy}-03-01`, to = `${sy + 1}-02-28`;
    const emps = state.employees || [];
    const rows = emps.map(e => { const c = calcPayroll(e, emps); return { name: e.name || '—', idNo: e.idNo || '—', annual: c.gross * 12, isDirector: !!e.isDirector }; });
    const totalEarnings = rows.reduce((a, r) => a + r.annual, 0);
    const directorEarnings = rows.filter(r => r.isDirector).reduce((a, r) => a + r.annual, 0);
    return { from, to, employees: rows, totalEarnings, directorEarnings, employeeEarnings: totalEarnings - directorEarnings, employeeCount: emps.length, refs: { coidaRef: state.company.coidaRef || '—', industryCode: state.company.industryCode || '—', name: state.company.name || '—', regNo: state.company.regNo || '—' } };
  }

  /* -------------------- RENDERERS -------------------- */
  let trackGran = 'daily';

  function renderAll() {
    if (!state) return;
    syncPeriodInputs();
    const { from, to } = getPeriodRange();
    if ($('#topCoName')) $('#topCoName').textContent = state.company.name || 'Your Organization';
    if ($('#topPeriod')) $('#topPeriod').textContent = `${from} → ${to}`;
    renderDashboard(from, to);
    renderTracking(from, to);
    renderIncome();
    renderExpenses();
    renderInvoicing();
    renderProducts();
    renderPayroll();
    renderAssets(from, to);
    renderRegisters(from, to);
    renderReports(from, to);
    renderTaxView(from, to);
    renderEfiling();
    renderLabour();
    renderSettings();
    renderProfile();
    renderPlanBadge();
  }

  function renderDashboard(from, to) {
    const { incomes, expenses, revenue, spend, surplus } = totalsForRange(from, to);
    const cash = cashUpTo(to);
    if ($('#kpis')) $('#kpis').innerHTML = `<div class="kpi"><div class="kpi-label">Revenue</div><div class="kpi-value">${money0(revenue)}</div><div class="kpi-sub">${incomes.length} entries</div></div><div class="kpi"><div class="kpi-label">Expenses</div><div class="kpi-value neg">${money0(spend)}</div><div class="kpi-sub">${expenses.length} entries</div></div><div class="kpi"><div class="kpi-label">${getTerm('profit')}</div><div class="kpi-value ${surplus >= 0 ? 'pos' : 'neg'}">${money0(surplus)}</div></div><div class="kpi"><div class="kpi-label">Cash on hand</div><div class="kpi-value">${money0(cash)}</div></div>`;
    const byMonth = new Map();
    incomes.forEach(x => { const k = (x.date || '').slice(0, 7); const o = byMonth.get(k) || { inc: 0, exp: 0 }; o.inc += num(x.amount); byMonth.set(k, o); });
    expenses.forEach(x => { const k = (x.date || '').slice(0, 7); const o = byMonth.get(k) || { inc: 0, exp: 0 }; o.exp += num(x.amount); byMonth.set(k, o); });
    const cats = [...byMonth.keys()].sort();
    renderBarChart($('#chartBars'), cats.map(k => MONTHS[num(k.slice(5, 7)) - 1] || k), [
      { name: 'Income', color: '#007a4d', values: cats.map(k => byMonth.get(k).inc) },
      { name: 'Expenses', color: '#ffb612', values: cats.map(k => byMonth.get(k).exp) }
    ]);
    const byCat = new Map();
    expenses.forEach(x => byCat.set(x.category || 'Other', (byCat.get(x.category || 'Other') || 0) + num(x.amount)));
    renderDonutChart($('#chartDonut'), [...byCat.entries()].sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value })));
    const days = [];
    for (let d = new Date(from); d <= new Date(to) && days.length < 180; d.setDate(d.getDate() + 1)) days.push(iso(new Date(d)));
    renderLineChart($('#chartLine'), days.map(d => d.slice(5)), days.map(d => cashUpTo(d)));
    const dailyMap = new Map();
    incomes.forEach(x => { if (x.date) dailyMap.set(x.date, (dailyMap.get(x.date) || 0) + num(x.amount)); });
    const dailyRows = [...dailyMap.entries()].sort((a, b) => b[0].localeCompare(a[0]));
    if ($('#tblDaily')) $('#tblDaily').innerHTML = dailyRows.length ? `<thead><tr><th>Date</th><th class="r">Income received</th></tr></thead><tbody>${dailyRows.map(([d, v]) => `<tr><td>${fmtDate(d)}</td><td class="r">${money(v)}</td></tr>`).join('')}<tr class="totrow"><td>Total</td><td class="r">${money(sumAmt(incomes))}</td></tr></tbody>` : '<tbody><tr><td class="empty">No income in this period.</td></tr></tbody>';
    if ($('#dailyNote')) $('#dailyNote').textContent = `${incomes.length} income entries across ${dailyRows.length} day(s).`;
    const tx = [...incomes.map(x => ({ ...x, kind: 'Income', sign: 1 })), ...expenses.map(x => ({ ...x, kind: 'Expense', sign: -1 }))].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 12);
    if ($('#tblRecent')) $('#tblRecent').innerHTML = tx.length ? `<thead><tr><th>Date</th><th>Type</th><th>Description</th><th>Category</th><th class="r">Amount</th></tr></thead><tbody>${tx.map(r => `<tr><td>${fmtDate(r.date)}</td><td><span class="pill">${r.kind}</span></td><td>${esc(r.desc)}</td><td>${esc(r.category || '')}</td><td class="r" style="color:${r.sign > 0 ? '#047857' : '#b91c1c'}">${r.sign > 0 ? '+' : '−'}${money(Math.abs(num(r.amount)))}</td></tr>`).join('')}</tbody>` : '<tbody><tr><td class="empty">No transactions yet.</td></tr></tbody>';
  }

  function bucketKey(dateISO, gran) {
    const d = parseISO(dateISO);
    if (gran === 'daily') return dateISO;
    if (gran === 'weekly') return iso(startOfWeek(d)) + ` (W${isoWeekNum(d)})`;
    if (gran === 'monthly') return dateISO.slice(0, 7);
    return dateISO.slice(0, 4);
  }
  function renderTracking(from, to) {
    const { incomes, expenses, revenue, spend, surplus } = totalsForRange(from, to);
    if ($('#trackUnit')) $('#trackUnit').textContent = trackGran;
    if ($('#trackKpis')) $('#trackKpis').innerHTML = `<div class="kpi"><div class="kpi-label">Income</div><div class="kpi-value">${money0(revenue)}</div></div><div class="kpi"><div class="kpi-label">Expenses</div><div class="kpi-value neg">${money0(spend)}</div></div><div class="kpi"><div class="kpi-label">Net</div><div class="kpi-value ${surplus >= 0 ? 'pos' : 'neg'}">${money0(surplus)}</div></div><div class="kpi"><div class="kpi-label">Entries</div><div class="kpi-value">${incomes.length + expenses.length}</div></div>`;
    const incMap = new Map(), expMap = new Map();
    incomes.forEach(x => { const k = bucketKey(x.date, trackGran); incMap.set(k, (incMap.get(k) || 0) + num(x.amount)); });
    expenses.forEach(x => { const k = bucketKey(x.date, trackGran); expMap.set(k, (expMap.get(k) || 0) + num(x.amount)); });
    const keys = [...new Set([...incMap.keys(), ...expMap.keys()])].sort();
    const incVals = keys.map(k => incMap.get(k) || 0), expVals = keys.map(k => expMap.get(k) || 0);
    renderBarChart($('#trackBars'), keys, [
      { name: 'Income', color: '#007a4d', values: incVals },
      { name: 'Expenses', color: '#ffb612', values: expVals }
    ]);
    let run = num(state.company.openingCash);
    const cumul = keys.map((k, i) => { run += incVals[i] - expVals[i]; return run; });
    renderLineChart($('#trackLine'), keys, cumul, '#2563eb');
    if ($('#tblTracking')) $('#tblTracking').innerHTML = keys.length ? `<thead><tr><th>Period</th><th class="r">Income</th><th class="r">Expenses</th><th class="r">Net</th><th class="r">Balance</th></tr></thead><tbody>${keys.map((k, i) => { const net = incVals[i] - expVals[i]; return `<tr><td>${esc(k)}</td><td class="r">${money(incVals[i])}</td><td class="r">${money(expVals[i])}</td><td class="r">${money(net)}</td><td class="r">${money(cumul[i])}</td></tr>`; }).join('')}<tr class="totrow"><td>Total</td><td class="r">${money(revenue)}</td><td class="r">${money(spend)}</td><td class="r">${money(surplus)}</td><td class="r">—</td></tr></tbody>` : '<tbody><tr><td class="empty">No data in this period.</td></tr></tbody>';
    if ($('#trackNote')) $('#trackNote').textContent = `${keys.length} ${trackGran} bucket(s).`;
  }

  function renderIncome() {
    const rows = [...(state.incomes || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    if ($('#incomeTotal')) $('#incomeTotal').textContent = `— ${money(sumAmt(rows))}`;
    if ($('#tblIncome')) $('#tblIncome').innerHTML = rows.length ? `<thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Method</th><th class="r">Amount</th><th></th></tr></thead><tbody>${rows.map(r => `<tr><td>${fmtDate(r.date)}</td><td>${esc(r.desc)}</td><td><span class="pill">${esc(r.category || '')}</span></td><td>${esc(r.method || '')}</td><td class="r">${money(r.amount)}</td><td><button class="icon" data-del-income="${r.id}">✕</button></td></tr>`).join('')}</tbody>` : '<tbody><tr><td class="empty">No income yet.</td></tr></tbody>';
  }
  function renderExpenses() {
    const rows = [...(state.expenses || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    if ($('#expenseTotal')) $('#expenseTotal').textContent = `— ${money(sumAmt(rows))}`;
    if ($('#tblExpenses')) $('#tblExpenses').innerHTML = rows.length ? `<thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Method</th><th class="r">Amount</th><th></th></tr></thead><tbody>${rows.map(r => `<tr><td>${fmtDate(r.date)}</td><td>${esc(r.desc)}</td><td><span class="pill">${esc(r.category || '')}</span></td><td>${esc(r.method || '')}</td><td class="r">${money(r.amount)}</td><td><button class="icon" data-del-expense="${r.id}">✕</button></td></tr>`).join('')}</tbody>` : '<tbody><tr><td class="empty">No expenses yet.</td></tr></tbody>';
  }

  function invStatus(inv) { if (inv.paid) return 'paid'; return parseISO(inv.dueDate) < parseISO(todayISO()) ? 'overdue' : 'unpaid'; }
  function renderInvoicing() {
    const inv = [...(state.invoices || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const qt = [...(state.quotes || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const bl = [...(state.bills || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const kpi = list => {
      const tot = sumAmt(list), paid = list.filter(x => x.paid).reduce((a, x) => a + num(x.amount), 0);
      return `<div class="kpi"><div class="kpi-label">Total</div><div class="kpi-value">${money0(tot)}</div></div><div class="kpi"><div class="kpi-label">Paid</div><div class="kpi-value pos">${money0(paid)}</div></div><div class="kpi"><div class="kpi-label">Outstanding</div><div class="kpi-value neg">${money0(tot - paid)}</div></div>`;
    };
    if ($('#invKpis')) $('#invKpis').innerHTML = kpi(inv);
    if ($('#quoteKpis')) $('#quoteKpis').innerHTML = kpi(qt);
    if ($('#billKpis')) $('#billKpis').innerHTML = kpi(bl);
    if ($('#tblInvoices')) $('#tblInvoices').innerHTML = inv.length ? `<thead><tr><th>Inv</th><th>Client</th><th>Due</th><th class="r">Amount</th><th>Status</th><th></th></tr></thead><tbody>${inv.map(x => `<tr><td><b>${esc(x.invNo)}</b></td><td>${esc(x.client)}</td><td>${fmtDate(x.dueDate)}</td><td class="r">${money(x.amount)}</td><td><span class="pill">${invStatus(x)}</span></td><td>${!x.paid ? `<button class="btn sm" data-paid-inv="${x.id}">Paid</button>` : ''} <button class="icon" data-del-inv="${x.id}">✕</button></td></tr>`).join('')}</tbody>` : '<tbody><tr><td class="empty">No invoices.</td></tr></tbody>';
    if ($('#tblQuotes')) $('#tblQuotes').innerHTML = qt.length ? `<thead><tr><th>Quote</th><th>Client</th><th>Valid</th><th class="r">Amount</th><th>Status</th><th></th></tr></thead><tbody>${qt.map(x => `<tr><td><b>${esc(x.quoteNo)}</b></td><td>${esc(x.client)}</td><td>${fmtDate(x.dueDate)}</td><td class="r">${money(x.amount)}</td><td><span class="pill">${esc(x.status || 'open')}</span></td><td><button class="icon" data-del-quote="${x.id}">✕</button></td></tr>`).join('')}</tbody>` : '<tbody><tr><td class="empty">No quotes.</td></tr></tbody>';
    if ($('#tblBills')) $('#tblBills').innerHTML = bl.length ? `<thead><tr><th>Bill</th><th>Supplier</th><th>Due</th><th class="r">Amount</th><th>Status</th><th></th></tr></thead><tbody>${bl.map(x => `<tr><td><b>${esc(x.billNo)}</b></td><td>${esc(x.supplier)}</td><td>${fmtDate(x.dueDate)}</td><td class="r">${money(x.amount)}</td><td><span class="pill">${x.paid ? 'paid' : 'unpaid'}</span></td><td>${!x.paid ? `<button class="btn sm" data-paid-bill="${x.id}">Paid</button>` : ''} <button class="icon" data-del-bill="${x.id}">✕</button></td></tr>`).join('')}</tbody>` : '<tbody><tr><td class="empty">No bills.</td></tr></tbody>';
  }

  function renderProducts() {
    const rows = state.products || [];
    if (!$('#tblProducts')) return;
    $('#tblProducts').innerHTML = `<thead><tr><th>Name</th><th>SKU</th><th class="num">Qty</th><th class="num">Cost</th><th class="num">Price</th><th class="num">Margin</th><th></th></tr></thead><tbody>${rows.length ? rows.map(p => {
      const m = num(p.price) > 0 ? (((num(p.price) - num(p.cost)) / num(p.price)) * 100).toFixed(1) + '%' : '—';
      return `<tr data-pid="${p.id}"><td><input data-pfield="name" value="${esc(p.name)}"></td><td><input data-pfield="sku" value="${esc(p.sku)}"></td><td class="num"><input data-pfield="qty" type="number" value="${num(p.qty)}"></td><td class="num"><input data-pfield="cost" type="number" step="0.01" value="${num(p.cost)}"></td><td class="num"><input data-pfield="price" type="number" step="0.01" value="${num(p.price)}"></td><td class="num">${m}</td><td><button class="del" data-del-product="${p.id}">✕</button></td></tr>`;
    }).join('') : '<tr><td colspan="7" class="empty">No products yet.</td></tr>'}</tbody>`;
  }

  function renderPayroll() {
    const emps = state.employees || [], res = emps.map(e => ({ emp: e, c: calcPayroll(e, emps) }));
    const tGross = res.reduce((a, r) => a + r.c.gross, 0), tPaye = res.reduce((a, r) => a + r.c.paye, 0), tUif = res.reduce((a, r) => a + r.c.uif, 0), tSdl = res.reduce((a, r) => a + r.c.sdl, 0), tNet = res.reduce((a, r) => a + r.c.net, 0);
    if ($('#payKpis')) $('#payKpis').innerHTML = `<div class="kpi"><div class="kpi-label">Employees</div><div class="kpi-value">${emps.length}</div></div><div class="kpi"><div class="kpi-label">Gross / month</div><div class="kpi-value">${money0(tGross)}</div></div><div class="kpi"><div class="kpi-label">PAYE / month</div><div class="kpi-value">${money0(tPaye)}</div></div><div class="kpi"><div class="kpi-label">Net pay / month</div><div class="kpi-value pos">${money0(tNet)}</div></div>`;
    if ($('#emp201Summary')) $('#emp201Summary').innerHTML = `<div class="sub-grid"><div><span class="k">Total gross</span><span class="v">${money(tGross)}</span></div><div><span class="k">PAYE</span><span class="v">${money(tPaye)}</span></div><div><span class="k">UIF (1% + 1%)</span><span class="v">${money(tUif * 2)}</span></div><div><span class="k">SDL</span><span class="v">${money(tSdl)}</span></div><div><span class="k">Total due SARS</span><span class="v"><b>${money(tPaye + tUif * 2 + tSdl)}</b></span></div></div>`;
    if ($('#tblEmployees')) $('#tblEmployees').innerHTML = `<thead><tr><th>Name</th><th>ID</th><th>Role</th><th class="num">Gross</th><th>Dir</th><th class="num">PAYE</th><th class="num">Net</th><th></th></tr></thead><tbody>${res.length ? res.map(({ emp, c }) => `<tr data-eid="${emp.id}"><td><input data-efield="name" value="${esc(emp.name)}"></td><td><input data-efield="idNo" value="${esc(emp.idNo || '')}"></td><td><input data-efield="role" value="${esc(emp.role || '')}"></td><td class="num"><input data-efield="gross" type="number" step="0.01" value="${num(emp.gross)}"></td><td><input data-efield="isDirector" type="checkbox" ${emp.isDirector ? 'checked' : ''}></td><td class="num">${money(c.paye)}</td><td class="num"><b>${money(c.net)}</b></td><td><button class="del" data-del-emp="${emp.id}">✕</button></td></tr>`).join('') : '<tr><td colspan="8" class="empty">No employees.</td></tr>'}</tbody>`;
    if ($('#payslipsContainer')) $('#payslipsContainer').innerHTML = res.map(({ emp, c }) => `<div class="card" style="margin:0"><h3>${esc(emp.name || 'Employee')}</h3><div class="sub-grid" style="margin:0"><div><span class="k">Gross</span><span class="v">${money(c.gross)}</span></div><div><span class="k">PAYE</span><span class="v">${money(c.paye)}</span></div><div><span class="k">UIF</span><span class="v">${money(c.uif)}</span></div><div><span class="k">Net</span><span class="v">${money(c.net)}</span></div></div></div>`).join('') || '<p class="empty">Add employees to generate payslips.</p>';
  }

  function renderAssets(from, to) {
    const rows = state.assets || [];
    let totCost = 0, totNbv = 0;
    if ($('#tblAssets')) $('#tblAssets').innerHTML = rows.length ? `<thead><tr><th>Asset</th><th>Category</th><th>Date</th><th class="r">Cost</th><th class="r">Life</th><th class="r">Annual</th><th class="r">Accum</th><th class="r">NBV</th><th></th></tr></thead><tbody>${rows.map(a => { const d = assetDepreciation(a, to); totCost += num(a.cost); totNbv += d.nbv; return `<tr><td>${esc(a.name)}</td><td><span class="pill">${esc(a.category || '')}</span></td><td>${fmtDate(a.date)}</td><td class="r">${money(a.cost)}</td><td class="r">${num(a.life)}y</td><td class="r">${money(d.annual)}</td><td class="r">${money(d.accum)}</td><td class="r"><b>${money(d.nbv)}</b></td><td><button class="icon" data-del-asset="${a.id}">✕</button></td></tr>`; }).join('')}<tr class="totrow"><td colspan="3">Total</td><td class="r">${money(totCost)}</td><td></td><td></td><td></td><td class="r">${money(totNbv)}</td><td></td></tr></tbody>` : '<tbody><tr><td class="empty">No assets.</td></tr></tbody>';
    if ($('#assetTotal')) $('#assetTotal').textContent = rows.length ? `— NBV ${money(totNbv)}` : '';
  }

  function renderRegisters(from, to) {
    const t = totalsForRange(from, to), cash = cashUpTo(to);
    if ($('#regKpis')) $('#regKpis').innerHTML = `<div class="kpi"><div class="kpi-label">Partners</div><div class="kpi-value">${(state.partners || []).length}</div></div><div class="kpi"><div class="kpi-label">Suppliers</div><div class="kpi-value">${(state.suppliers || []).length}</div></div><div class="kpi"><div class="kpi-label">Cash</div><div class="kpi-value">${money0(cash)}</div></div><div class="kpi"><div class="kpi-label">Net</div><div class="kpi-value ${t.surplus >= 0 ? 'pos' : 'neg'}">${money0(t.surplus)}</div></div>`;
    const p = state.partners || [];
    if ($('#tblPartners')) $('#tblPartners').innerHTML = `<thead><tr><th>Name</th><th class="num">Share %</th><th class="num">Contribution</th><th>Agreement</th><th></th></tr></thead><tbody>${p.length ? p.map(x => `<tr data-partner-id="${x.id}"><td><input data-partner-field="name" value="${esc(x.name)}"></td><td class="num"><input data-partner-field="share" type="number" value="${num(x.share)}"></td><td class="num"><input data-partner-field="contribution" type="number" value="${num(x.contribution)}"></td><td><input data-partner-field="agreement" value="${esc(x.agreement || '')}"></td><td><button class="del" data-del-partner="${x.id}">✕</button></td></tr>`).join('') : '<tr><td colspan="5" class="empty">No partners.</td></tr>'}</tbody>`;
    if ($('#partnerNote')) $('#partnerNote').textContent = p.length ? `Total shareholding: ${p.reduce((a, x) => a + num(x.share), 0)}%` : '';
    const sup = state.suppliers || [];
    if ($('#tblSuppliers')) $('#tblSuppliers').innerHTML = `<thead><tr><th>Name</th><th>Category</th><th>Contact</th><th>Terms</th><th></th></tr></thead><tbody>${sup.length ? sup.map(x => `<tr data-supplier-id="${x.id}"><td><input data-supplier-field="name" value="${esc(x.name)}"></td><td><input data-supplier-field="category" value="${esc(x.category || '')}"></td><td><input data-supplier-field="contact" value="${esc(x.contact || '')}"></td><td><input data-supplier-field="terms" value="${esc(x.terms || '')}"></td><td><button class="del" data-del-supplier="${x.id}">✕</button></td></tr>`).join('') : '<tr><td colspan="5" class="empty">No suppliers.</td></tr>'}</tbody>`;
    const dr = state.drawings || [];
    if ($('#tblDrawings')) $('#tblDrawings').innerHTML = dr.length ? `<thead><tr><th>Partner</th><th>Date</th><th>Type</th><th class="r">Amount</th><th></th></tr></thead><tbody>${dr.map(d => `<tr><td>${esc(d.partner)}</td><td>${fmtDate(d.date)}</td><td><span class="pill">${esc(d.type || 'Drawing')}</span></td><td class="r">${money(d.amount)}</td><td><button class="icon" data-del-drawing="${d.id}">✕</button></td></tr>`).join('')}</tbody>` : '<tbody><tr><td class="empty">No drawings.</td></tr></tbody>';
    const cells = [['Registered name', state.company.name || '—'], ['Org type', state.company.orgType], ['Reg no.', state.company.regNo || '—'], ['VAT no.', state.company.vatNo || '—'], ['Income tax ref.', state.company.taxId || '—'], ['Cash at end', money(cash)], ['Revenue', money(t.revenue)], ['Expenses', money(t.spend)], ['Profit', money(t.surplus)]];
    if ($('#snapshot')) $('#snapshot').innerHTML = `<div class="snapshot-grid">${cells.map(([k, v]) => `<div class="snapshot-cell"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div></div>`).join('')}</div>`;
  }

  function renderReports(from, to) {
    const { incomes, expenses, revenue, spend, surplus } = totalsForRange(from, to);
    const revCat = new Map(), expCat = new Map();
    incomes.forEach(x => revCat.set(x.category || 'Other', (revCat.get(x.category || 'Other') || 0) + num(x.amount)));
    expenses.forEach(x => expCat.set(x.category || 'Other', (expCat.get(x.category || 'Other') || 0) + num(x.amount)));
    let stmtInc = `<table class="stmt"><tr class="sec"><td colspan="2">${getTerm('revenue')}</td></tr>`;
    [...revCat.entries()].forEach(([k, v]) => { stmtInc += `<tr><td class="ind">${esc(k)}</td><td class="r">${money(v)}</td></tr>`; });
    stmtInc += `<tr class="tot rule"><td>Total ${getTerm('revenue').toLowerCase()}</td><td class="r">${money(revenue)}</td></tr><tr class="sec"><td colspan="2">Expenses</td></tr>`;
    [...expCat.entries()].forEach(([k, v]) => { stmtInc += `<tr><td class="ind">${esc(k)}</td><td class="r">${money(v)}</td></tr>`; });
    stmtInc += `<tr class="tot rule"><td>Total expenses</td><td class="r">${money(spend)}</td></tr><tr class="grand"><td>${getTerm('profit')}</td><td class="r">${money(surplus)}</td></tr></table>`;
    if ($('#stmtIncome')) $('#stmtIncome').innerHTML = stmtInc;
    const cash = cashUpTo(to), inv = num(state.company.inventory), tr = num(state.company.tradeReceivables), tp = num(state.company.tradePayables), ltl = num(state.company.longTermLoans), dt = num(state.company.deferredTax), onca = num(state.company.otherNonCurrentAssets);
    const totalNbv = (state.assets || []).reduce((a, x) => a + assetDepreciation(x, to).nbv, 0);
    const curA = cash + inv + tr, nonCurA = totalNbv + onca, totA = curA + nonCurA;
    const totL = tp + ltl + dt;
    const allInc = sumAmt(state.incomes), allExp = sumAmt(state.expenses), drawingsTotal = sumAmt(state.drawings);
    const equity = num(state.company.openingRetainedEarnings) + (allInc - allExp) - drawingsTotal;
    const liabEq = totL + equity, diff = totA - liabEq, ok = Math.abs(diff) < 0.01;
    if ($('#stmtBalance')) $('#stmtBalance').innerHTML = `<table class="stmt"><tr class="sec"><td colspan="2">Current assets</td></tr><tr><td class="ind">Cash at bank</td><td class="r">${money(cash)}</td></tr><tr><td class="ind">Inventory</td><td class="r">${money(inv)}</td></tr><tr><td class="ind">Trade receivables</td><td class="r">${money(tr)}</td></tr><tr class="tot rule"><td>Total current assets</td><td class="r">${money(curA)}</td></tr><tr class="sec"><td colspan="2">Non-current assets</td></tr><tr><td class="ind">PPE (NBV)</td><td class="r">${money(totalNbv)}</td></tr><tr><td class="ind">Other non-current</td><td class="r">${money(onca)}</td></tr><tr class="tot rule"><td>Total non-current assets</td><td class="r">${money(nonCurA)}</td></tr><tr class="grand"><td>TOTAL ASSETS</td><td class="r">${money(totA)}</td></tr><tr class="sec"><td colspan="2">Liabilities</td></tr><tr><td class="ind">Trade payables</td><td class="r">${money(tp)}</td></tr><tr><td class="ind">Long-term loans</td><td class="r">${money(ltl)}</td></tr><tr><td class="ind">Deferred tax</td><td class="r">${money(dt)}</td></tr><tr class="tot rule"><td>Total liabilities</td><td class="r">${money(totL)}</td></tr><tr class="sec"><td colspan="2">${getTerm('equity')}</td></tr><tr><td class="ind">Opening ${getTerm('retained').toLowerCase()}</td><td class="r">${money(state.company.openingRetainedEarnings)}</td></tr><tr><td class="ind">Profit / (loss)</td><td class="r">${money(allInc - allExp)}</td></tr><tr><td class="ind">Less drawings</td><td class="r">(${money(drawingsTotal)})</td></tr><tr class="tot rule"><td>Total ${getTerm('equity').toLowerCase()}</td><td class="r">${money(equity)}</td></tr><tr class="grand"><td>TOTAL LIABILITIES &amp; EQUITY</td><td class="r">${money(liabEq)}</td></tr></table><div class="bs-check ${ok ? 'ok' : 'warn'}"><div class="bs-check-row"><b>${ok ? '✓ Balance sheet balances' : '⚠ Difference: ' + money(diff)}</b><span>Assets ${money(totA)} vs L+E ${money(liabEq)}</span></div></div>`;
    const opCash = cashUpTo(from), clCash = cashUpTo(to);
    if ($('#stmtCash')) $('#stmtCash').innerHTML = `<table class="stmt"><tr class="sec"><td colspan="2">Operating</td></tr><tr><td class="ind">Cash received</td><td class="r">${money(revenue)}</td></tr><tr><td class="ind">Cash paid</td><td class="r">(${money(spend)})</td></tr><tr class="tot rule"><td>Net operating</td><td class="r">${money(surplus)}</td></tr><tr class="grand"><td>Net movement</td><td class="r">${money(clCash - opCash)}</td></tr><tr><td>Opening cash</td><td class="r">${money(opCash)}</td></tr><tr class="grand"><td>Closing cash</td><td class="r">${money(clCash)}</td></tr></table>`;
    if ($('#stmtReconciliation')) $('#stmtReconciliation').innerHTML = `<table class="stmt"><tr><td>Cash per books</td><td class="r">${money(clCash)}</td></tr><tr><td>Bank statement balance</td><td class="r">${money(state.company.bankBalance)}</td></tr><tr class="grand"><td>Difference</td><td class="r">${money(num(state.company.bankBalance) - clCash)}</td></tr></table>`;
  }

  function renderTaxView(from, to) {
    const v = computeVat201();
    const inc = filterRange(state.incomes, from, to), exp = filterRange(state.expenses, from, to);
    const profit = sumAmt(inc) - sumAmt(exp);
    const tax = state.company.sbcEnabled ? saSbcTax(profit) : Math.max(0, profit) * (num(state.company.incomeTaxRate) || 27) / 100;
    if ($('#taxVat')) $('#taxVat').innerHTML = `<div class="sub-grid"><div><span class="k">VAT Rate</span><span class="v">${v.rate}%</span></div><div><span class="k">Output tax</span><span class="v">${money(v.outputTax)}</span></div><div><span class="k">Input tax</span><span class="v">${money(v.inputTax)}</span></div><div><span class="k">Net VAT</span><span class="v"><b>${money(v.vatPayable)}</b></span></div></div>`;
    if ($('#taxIncome')) $('#taxIncome').innerHTML = `<div class="sub-grid"><div><span class="k">Profit</span><span class="v">${money(profit)}</span></div><div><span class="k">Basis</span><span class="v">${state.company.sbcEnabled ? 'SBC Scale' : 'Flat ' + (state.company.incomeTaxRate || 27) + '%'}</span></div><div><span class="k">Estimated tax</span><span class="v"><b>${money(tax)}</b></span></div></div>`;
  }

  function renderEfiling() {
    const v = computeVat201(), e = computeEmp201(), p = computeIrp6();
    const { from, to } = getPeriodRange();
    const profit = sumAmt(filterRange(state.incomes, from, to)) - sumAmt(filterRange(state.expenses, from, to));
    const itrTax = state.company.sbcEnabled ? saSbcTax(profit) : Math.max(0, profit) * (num(state.company.incomeTaxRate) || 27) / 100;
    if ($('#vat201Body')) $('#vat201Body').innerHTML = `<div class="sub-grid"><div><span class="k">Period</span><span class="v">${v.from} → ${v.to}</span></div><div><span class="k">VAT No</span><span class="v">${esc(v.refs.vatNo)}</span></div><div><span class="k">Output Tax</span><span class="v">${money(v.outputTax)}</span></div><div><span class="k">Input Tax</span><span class="v">${money(v.inputTax)}</span></div><div><span class="k">Net VAT Payable</span><span class="v"><b>${money(v.vatPayable)}</b></span></div></div>`;
    if ($('#emp201Body')) $('#emp201Body').innerHTML = `<div class="sub-grid"><div><span class="k">Period</span><span class="v">${e.from} → ${e.to}</span></div><div><span class="k">Employees</span><span class="v">${e.employeeCount}</span></div><div><span class="k">PAYE</span><span class="v">${money(e.paye)}</span></div><div><span class="k">UIF Total</span><span class="v">${money(e.uifEmployee + e.uifEmployer)}</span></div><div><span class="k">SDL</span><span class="v">${money(e.sdl)}</span></div><div><span class="k">Total Due</span><span class="v"><b>${money(e.total)}</b></span></div></div>`;
    if ($('#irp6Body')) $('#irp6Body').innerHTML = `<div class="sub-grid"><div><span class="k">Profit YTD</span><span class="v">${money(p.profit)}</span></div><div><span class="k">Annualised</span><span class="v">${money(p.annualised)}</span></div><div><span class="k">Est. Annual Tax</span><span class="v">${money(p.annualTax)}</span></div><div><span class="k">1st / 2nd Payment</span><span class="v">${money(p.firstPeriod)} / ${money(p.secondPeriod)}</span></div></div>`;
    if ($('#itr14Body')) $('#itr14Body').innerHTML = `<div class="sub-grid"><div><span class="k">Revenue</span><span class="v">${money(sumAmt(filterRange(state.incomes, from, to)))}</span></div><div><span class="k">Expenses</span><span class="v">${money(sumAmt(filterRange(state.expenses, from, to)))}</span></div><div><span class="k">Taxable Profit</span><span class="v">${money(profit)}</span></div><div><span class="k">Est. Tax</span><span class="v">${money(itrTax)}</span></div></div>`;
    renderFilingLog('#efilingFilings', {});
  }

  function renderLabour() {
    const u = computeUif(), r = computeRoe();
    if ($('#labourKpis')) $('#labourKpis').innerHTML = `<div class="kpi"><div class="kpi-label">Employees</div><div class="kpi-value">${u.employeeCount}</div></div><div class="kpi"><div class="kpi-label">UIF Total</div><div class="kpi-value">${money0(u.totals.total)}</div></div><div class="kpi"><div class="kpi-label">Annual Earnings (ROE)</div><div class="kpi-value">${money0(r.totalEarnings)}</div></div>`;
    if ($('#uifBody')) $('#uifBody').innerHTML = `<div class="sub-grid"><div><span class="k">Employee 1%</span><span class="v">${money(u.totals.employee)}</span></div><div><span class="k">Employer 1%</span><span class="v">${money(u.totals.employer)}</span></div><div><span class="k">Total UIF</span><span class="v"><b>${money(u.totals.total)}</b></span></div></div>`;
    if ($('#roeBody')) $('#roeBody').innerHTML = `<div class="sub-grid"><div><span class="k">Tax Year</span><span class="v">${r.from} → ${r.to}</span></div><div><span class="k">Employees</span><span class="v">${money(r.employeeEarnings)}</span></div><div><span class="k">Directors</span><span class="v">${money(r.directorEarnings)}</span></div><div><span class="k">Total Earnings</span><span class="v"><b>${money(r.totalEarnings)}</b></span></div></div>`;
    const lgsOk = !!state.company.lgsNumber && !!state.company.lgsExpiry && daysUntil(state.company.lgsExpiry) >= 0;
    if ($('#lgsStatus')) $('#lgsStatus').innerHTML = `<div class="bs-check ${lgsOk ? 'ok' : 'warn'}"><div class="bs-check-row"><b>${lgsOk ? '✓ Letter of Good Standing valid' : '⚠ Missing / expired LGS'}</b><span>${esc(state.company.lgsNumber || '—')} ${esc(state.company.lgsExpiry || '')}</span></div></div>`;
    renderFilingLog('#labourFilings', { filter: f => f.type === 'UIF' || f.type === 'COIDA-ROE', limit: 10, showKpis: false });
  }

  function renderSettings() {
    $$('[data-setting]').forEach(el => {
      const [root, key] = el.dataset.setting.split('.');
      const obj = state[root]; if (!obj) return;
      if (document.activeElement === el) return;
      if (el.type === 'checkbox') el.checked = !!obj[key];
      else el.value = obj[key] ?? '';
    });
    const audit = state.audit || [];
    const tb = $('#tblAuditLog tbody');
    if (tb) tb.innerHTML = audit.length ? audit.map(x => `<tr><td>${esc(new Date(x.ts).toLocaleString('en-GB'))}</td><td>${esc(x.user)}</td><td>${esc(x.action)}</td><td>${esc(x.details || '')}</td></tr>`).join('') : '<tr><td colspan="4" class="empty">No activity yet.</td></tr>';
    const sub = state.subscription;
    if ($('#subCard') && sub) {
      const days = daysUntil(sub.end);
      $('#subCard').innerHTML = `<h3>Subscription</h3><div class="sub-grid"><div><span class="k">Plan</span><span class="v">${esc(sub.plan || 'annual')}</span></div><div><span class="k">Ends</span><span class="v"><b>${esc(sub.end)}</b></span></div><div><span class="k">Days left</span><span class="v">${days >= 0 ? days + ' day(s)' : 'Expired'}</span></div><div><span class="k">Reference</span><span class="v">${esc(sub.reference || '—')}</span></div></div>`;
    }
  }

  function renderProfile() {
    if ($('#profEmail')) $('#profEmail').value = currentUser?.email || '';
    if ($('#profName')) $('#profName').value = currentUser?.name || '';
  }

  function renderPlanBadge() {
    const sub = state.subscription, badge = $('#planBadge'), banner = $('#planBanner');
    if (!badge) return;
    if (!sub || !sub.end) { badge.textContent = 'Local'; badge.className = 'plan-badge'; return; }
    const days = daysUntil(sub.end);
    if (days < 0) { badge.textContent = 'Expired'; badge.className = 'plan-badge expired'; }
    else if (days <= 30) { badge.textContent = days + 'd left'; badge.className = 'plan-badge warn'; }
    else { badge.textContent = 'Annual'; badge.className = 'plan-badge'; }
    if (banner) banner.className = 'plan-banner';
  }

  /* -------------------- CSV & PRINT HELPERS -------------------- */
  function csvEscape(v) { const s = String(v ?? ''); return /[,"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }
  function toCsv(headers, rows) { return [headers.join(','), ...rows.map(r => r.map(csvEscape).join(','))].join('\r\n'); }
  function downloadText(filename, text, mime = 'text/csv') {
    const blob = new Blob([text], { type: mime }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(a.href);
  }
  function downloadJson(filename, obj) { downloadText(filename, JSON.stringify(obj, null, 2), 'application/json'); }
  function printHtml(html) {
    const root = $('#print-root');
    if (!root) { const w = window.open('', '_blank'); if (w) { w.document.write(html); w.document.close(); w.print(); } return; }
    root.innerHTML = html;
    setTimeout(() => window.print(), 100);
  }

  function printReport() {
    const { from, to } = getPeriodRange(), t = totalsForRange(from, to), cash = cashUpTo(to);
    printHtml(`<div class="print-doc"><div class="ph"><div><div class="doc-title">Financial Report</div><h1>${esc(state.company.name || 'Organization')}</h1></div><div class="meta">Period: ${from} → ${to}<br>Generated: ${todayISO()}<br>Reg: ${esc(state.company.regNo || '—')}<br>VAT: ${esc(state.company.vatNo || '—')}</div></div><div class="summary"><div>Revenue<b>${money(t.revenue)}</b></div><div>Expenses<b>${money(t.spend)}</b></div><div>Profit<b>${money(t.surplus)}</b></div><div>Cash<b>${money(cash)}</b></div></div>${$('#stmtIncome')?.innerHTML || ''}<div class="foot">Generated by Viewport Accounting Tool</div></div>`);
  }
  function printPayslips() {
    const emps = state.employees || [];
    printHtml(`<div class="print-doc"><div class="ph"><div><div class="doc-title">Payslips</div><h1>${esc(state.company.name || '')}</h1></div><div class="meta">${todayISO()}</div></div><table><thead><tr><th>Employee</th><th class="r">Gross</th><th class="r">PAYE</th><th class="r">UIF</th><th class="r">Net</th></tr></thead><tbody>${emps.map(e => { const c = calcPayroll(e, emps); return `<tr><td>${esc(e.name)}</td><td class="r">${money(c.gross)}</td><td class="r">${money(c.paye)}</td><td class="r">${money(c.uif)}</td><td class="r">${money(c.net)}</td></tr>`; }).join('')}</tbody></table></div>`);
  }
  function printVat201() {
    const v = computeVat201();
    printHtml(`<div class="print-doc"><div class="ph"><div><div class="doc-title">VAT201 Return</div><h1>${esc(v.refs.name)}</h1></div><div class="meta">VAT: ${esc(v.refs.vatNo)}<br>${v.from} → ${v.to}</div></div><table><tbody><tr><td>1 Standard supplies</td><td class="r">${money(v.stdIn)}</td></tr><tr><td>2 Zero-rated</td><td class="r">${money(v.zeroIn)}</td></tr><tr><td>3 Exempt</td><td class="r">${money(v.exemptIn)}</td></tr><tr><td>5 Output tax</td><td class="r">${money(v.outputTax)}</td></tr><tr><td>9 Purchases</td><td class="r">${money(v.stdInExp)}</td></tr><tr><td>14 Input tax</td><td class="r">${money(v.inputTax)}</td></tr><tr class="tot"><td>15 VAT payable / (refundable)</td><td class="r">${money(v.vatPayable)}</td></tr></tbody></table></div>`);
  }
  function printIRP6() {
    const p = computeIrp6();
    printHtml(`<div class="print-doc"><div class="ph"><div><div class="doc-title">IRP6 Provisional Tax</div><h1>${esc(p.refs.name)}</h1></div><div class="meta">${p.from} → ${p.to}</div></div><table><tbody><tr><td>Profit YTD</td><td class="r">${money(p.profit)}</td></tr><tr><td>Annualised</td><td class="r">${money(p.annualised)}</td></tr><tr class="tot"><td>Estimated tax</td><td class="r">${money(p.annualTax)}</td></tr></tbody></table></div>`);
  }
  function printEmp201() {
    const e = computeEmp201();
    printHtml(`<div class="print-doc"><div class="ph"><div><div class="doc-title">EMP201 Return</div><h1>${esc(e.refs.name)}</h1></div><div class="meta">${e.from} → ${e.to}</div></div><table><tbody><tr><td>PAYE</td><td class="r">${money(e.paye)}</td></tr><tr><td>UIF</td><td class="r">${money(e.uifEmployee + e.uifEmployer)}</td></tr><tr><td>SDL</td><td class="r">${money(e.sdl)}</td></tr><tr class="tot"><td>Total due</td><td class="r">${money(e.total)}</td></tr></tbody></table></div>`);
  }
  function printUif() {
    const u = computeUif();
    printHtml(`<div class="print-doc"><div class="ph"><div><div class="doc-title">UIF Declaration</div><h1>${esc(u.refs.name)}</h1></div><div class="meta">${u.from} → ${u.to}</div></div><table><thead><tr><th>Employee</th><th class="r">Gross</th><th class="r">Employee 1%</th><th class="r">Employer 1%</th><th class="r">Total</th></tr></thead><tbody>${u.employees.map(x => `<tr><td>${esc(x.name)}</td><td class="r">${money(x.gross)}</td><td class="r">${money(x.employee)}</td><td class="r">${money(x.employer)}</td><td class="r">${money(x.total)}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td class="r">${money(u.totals.gross)}</td><td class="r">${money(u.totals.employee)}</td><td class="r">${money(u.totals.employer)}</td><td class="r">${money(u.totals.total)}</td></tr></tbody></table></div>`);
  }
  function printRoe() {
    const r = computeRoe();
    printHtml(`<div class="print-doc"><div class="ph"><div><div class="doc-title">COIDA Return of Earnings (ROE)</div><h1>${esc(r.refs.name)}</h1></div><div class="meta">${r.from} → ${r.to}</div></div><table><thead><tr><th>Employee</th><th>ID</th><th class="r">Annual Earnings</th></tr></thead><tbody>${r.employees.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.idNo)}</td><td class="r">${money(x.annual)}</td></tr>`).join('')}<tr class="tot"><td colspan="2">Total</td><td class="r">${money(r.totalEarnings)}</td></tr></tbody></table></div>`);
  }

  /* -------------------- UI NAVIGATION & AUTH -------------------- */
  function showLanding() {
    if ($('#boot')) $('#boot').style.display = 'none';
    if ($('#site')) $('#site').style.display = '';
    if ($('#app')) $('#app').style.display = 'none';
    if ($('#landing')) $('#landing').style.display = '';
    if ($('#auth')) $('#auth').style.display = 'none';
    if ($('#payment-screen')) $('#payment-screen').style.display = 'none';
  }
  function showAuth(mode) {
    if ($('#boot')) $('#boot').style.display = 'none';
    if ($('#site')) $('#site').style.display = '';
    if ($('#app')) $('#app').style.display = 'none';
    if ($('#landing')) $('#landing').style.display = 'none';
    if ($('#auth')) $('#auth').style.display = '';
    if ($('#payment-screen')) $('#payment-screen').style.display = 'none';
    const login = mode !== 'signup';
    $('#loginForm')?.classList.toggle('hidden', !login);
    $('#signupForm')?.classList.toggle('hidden', login);
    if ($('#authTitle')) $('#authTitle').textContent = login ? 'Welcome back' : 'Create your account';
    if ($('#authSub')) $('#authSub').textContent = login ? 'Log in to your Viewport Accounting Tool workspace.' : 'R 4 850 once-off — 12 months of full premium access.';
    clearAlert();
  }
  function clearAlert() { const a = $('#authAlert'); if (a) a.classList.remove('show', 'ok'); }
  function alertAuth(msg, ok) {
    const a = $('#authAlert'); if (!a) return;
    a.classList.add('show'); a.classList.toggle('ok', !!ok);
    if ($('#authAlertIcon')) $('#authAlertIcon').textContent = ok ? '✓' : '⚠️';
    if ($('#authAlertText')) $('#authAlertText').textContent = msg;
  }
  function markBad(id, bad) { const f = document.getElementById(id); if (f) f.classList.toggle('bad', !!bad); }
  function updateUserChip() {
    if (!currentUser) return;
    if ($('#userName')) $('#userName').textContent = currentUser.name || currentUser.email || 'User';
    if ($('#userAvatar')) $('#userAvatar').textContent = initials(currentUser.name || currentUser.email);
  }

  async function enterApp() {
    if ($('#boot')) $('#boot').style.display = 'none';
    if ($('#site')) $('#site').style.display = 'none';
    if ($('#payment-screen')) $('#payment-screen').style.display = 'none';
    if ($('#app')) $('#app').style.display = 'block';
    updateUserChip();
    if (!state) state = emptyState();
    renderAll();
  }

  function enterDemoWorkspace() {
    if (!currentUser) currentUser = { id: 'local', email: 'demo@viewport.local', name: 'Demo User' };
    state = seedState();
    state.ownerId = currentUser.id;
    saveLocal();
    enterApp();
  }

  async function handleAuthSubmit(signup, e) {
    e.preventDefault();
    clearAlert();
    const f = e.target;
    const email = f.email.value.trim().toLowerCase();
    const pw = f.password.value;
    if (!validEmail(email)) return alertAuth('Enter a valid email address.');
    if (!pw) return alertAuth('Enter your password.');
    const sb = await getSupabase();
    if (!sb) {
      currentUser = { id: 'local', email, name: email.split('@')[0] };
      state = seedState(); state.ownerId = 'local';
      enterApp(); return;
    }
    try {
      if (signup) {
        const name = f.name.value.trim(), biz = f.biz.value.trim(), orgType = f.orgType.value;
        if (pw !== f.password2.value) return alertAuth('Passwords do not match.');
        if (!f.terms.checked) return alertAuth('Please tick the terms checkbox.');
        const { data, error } = await sb.auth.signUp({ email, password: pw, options: { data: { full_name: name, company_name: biz, org_type: orgType } } });
        if (error) return alertAuth(error.message);
        currentUser = { id: data.user?.id || 'local', email, name };
        state = f.sample?.checked ? seedState() : emptyState();
        state.company.name = biz || state.company.name;
        state.company.orgType = orgType;
        state.ownerId = currentUser.id;
        // Ensure profile row exists (best-effort)
        try {
          await sb.from('profiles').upsert({
            id: currentUser.id,
            full_name: name,
            company_name: biz,
            org_type: orgType
          }, { onConflict: 'id' });
        } catch (profileErr) { console.warn('Profile upsert skipped:', profileErr); }
        enterApp();
      } else {
        const { data, error } = await sb.auth.signInWithPassword({ email, password: pw });
        if (error) return alertAuth(error.message);
        currentUser = { id: data.user.id, email: data.user.email, name: data.user.user_metadata?.full_name || email.split('@')[0] };
        await loadWorkspace(data.user.id);
        enterApp();
      }
    } catch (err) {
      alertAuth('Auth error: ' + err.message + ' — falling back to local workspace.');
      currentUser = { id: 'local', email, name: email.split('@')[0] };
      state = seedState(); state.ownerId = 'local';
      enterApp();
    }
  }

  async function loadWorkspace(userId) {
    try {
      const saved = localStorage.getItem('viewport_state_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.company) { state = parsed; state.ownerId = userId; }
      }
    } catch {}
    if (!state) state = emptyState();
    state.ownerId = userId;
    const sb = await getSupabase();
    if (!sb || userId === 'local') return;
    try {
      const { data: profile } = await sb.from('profiles').select('*').eq('id', userId).maybeSingle();
      if (profile) state.company = { ...state.company, ...profileToCompany(profile) };
      const { data: fin } = await sb.from('financial_data').select('*').eq('user_id', userId).maybeSingle();
      if (fin) {
        ['incomes', 'expenses', 'assets', 'invoices', 'quotes', 'bills', 'products', 'employees', 'partners', 'suppliers', 'drawings', 'filings', 'audit'].forEach(k => {
          if (Array.isArray(fin[k])) state[k] = fin[k];
        });
      }
      const { data: sub } = await sb.from('subscriptions').select('*').eq('user_id', userId).maybeSingle();
      if (sub) {
        const status = String(sub.status || '').toLowerCase();
        state.paymentStatus = ['active', 'paid', 'trialing'].includes(status) ? 'paid' : status || 'pending';
        state.subscription = {
          plan: sub.plan || 'annual',
          amount: num(sub.amount) || PLAN_PRICE,
          start: sub.created_at ? String(sub.created_at).slice(0, 10) : todayISO(),
          end: sub.current_period_end ? String(sub.current_period_end).slice(0, 10) : addMonths(todayISO(), 12),
          reference: sub.reference || ''
        };
      }
    } catch (e) { console.warn('DB load skipped:', e); }
  }

  async function doLogout() {
    try { const sb = await getSupabase(); if (sb) await sb.auth.signOut(); } catch {}
    currentUser = null; state = null;
    // Clear local cache so the next user does not see previous data
    try { localStorage.removeItem('viewport_state_v1'); } catch {}
    showLanding();
  }

  /* FIXED YOCO REDIRECT */
  window.redirectToYoco = async function redirectToYoco(event, btn) {
    event?.preventDefault?.();
    const button = btn || event?.currentTarget || event?.target;
    if (button && button.disabled) return;
    if (button) { button.disabled = true; button.dataset.originalText = button.textContent; button.textContent = 'Redirecting…'; }
    try {
      const sb = await getSupabase();
      if (!sb || !currentUser || currentUser.id === 'local') {
        alert('Please sign in with a cloud account before paying, or use the Demo workspace.');
        return;
      }
      const { data: { session } } = await sb.auth.getSession();
      if (!session?.access_token) {
        alert('Session expired. Please log in again.');
        return;
      }
      const res = await fetch(YOCO_CHECKOUT_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': SUPABASE_ANON_KEY,
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({ userId: currentUser.id })
      });
      const result = await res.json();
      if (!res.ok || !result.redirectUrl) {
        throw new Error(result.error || result.message || `Checkout failed (HTTP ${res.status})`);
      }
      window.location.href = result.redirectUrl;
    } catch (err) {
      console.error('[redirectToYoco]', err);
      alert('Could not start Yoco checkout: ' + err.message);
    } finally {
      if (button) { button.disabled = false; if (button.dataset.originalText) button.textContent = button.dataset.originalText; }
    }
  };

  /* -------------------- BANK CSV IMPORT -------------------- */
  let importRows = null, importHeaders = [];
  function handleCsvUpload(e) {
    const file = e.target.files?.[0]; if (!file) return;
    if (!window.Papa) { alert('PapaParse not loaded'); return; }
    window.Papa.parse(file, {
      header: true, skipEmptyLines: true,
      complete: res => {
        importHeaders = res.meta.fields || [];
        importRows = res.data || [];
        const opts = importHeaders.map(h => `<option value="${esc(h)}">${esc(h)}</option>`).join('');
        $('#mapDate').innerHTML = opts; $('#mapDesc').innerHTML = opts; $('#mapAmount').innerHTML = opts; $('#mapAmount2').innerHTML = '<option value="">-- None --</option>' + opts;
        const guess = pats => importHeaders.find(h => pats.some(p => h.toLowerCase().includes(p))) || importHeaders[0];
        $('#mapDate').value = guess(['date', 'datum']);
        $('#mapDesc').value = guess(['desc', 'narrat', 'ref']);
        $('#mapAmount').value = guess(['amount', 'value', 'debit']);
        $('#uploadStep').classList.add('hidden'); $('#mappingCard').classList.remove('hidden');
        $('#previewHead').innerHTML = `<tr>${importHeaders.map(h => `<th>${esc(h)}</th>`).join('')}</tr>`;
        $('#previewBody').innerHTML = importRows.slice(0, 20).map(r => `<tr>${importHeaders.map(h => `<td>${esc(r[h])}</td>`).join('')}</tr>`).join('');
      }
    });
  }
  function parseAmt(v) {
    if (v == null) return NaN;
    let s = String(v).replace(/\s|\u00A0/g, '').replace(/^[R$]/, '');
    if (/^\(.*\)$/.test(s)) s = '-' + s.slice(1, -1);
    const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
    if (lc > ld) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, '');
    return parseFloat(s);
  }
  function processImport() {
    if (!importRows) return;
    const cD = $('#mapDate').value, cDesc = $('#mapDesc').value, cA1 = $('#mapAmount').value, mode = $('#mapType').value;
    let incN = 0, expN = 0;
    importRows.forEach(r => {
      let d = String(r[cD] || '').trim();
      const m = d.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
      if (m) d = `${m[3].length === 2 ? '20' + m[3] : m[3]}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
      const amt = parseAmt(r[cA1]);
      if (!Number.isFinite(amt) || amt === 0) return;
      const isInc = mode === 'income' ? true : mode === 'expense' ? false : amt > 0;
      const row = { id: uid(), date: d || todayISO(), desc: String(r[cDesc] || 'Imported'), category: 'Imported', amount: Math.abs(amt), vatCode: 'std', method: 'Imported' };
      if (isInc) { state.incomes.push(row); incN++; } else { state.expenses.push(row); expN++; }
    });
    saveState();
    alert(`Imported ${incN} income and ${expN} expense rows.`);
    cancelImport();
    renderAll();
  }
  function cancelImport() {
    importRows = null; importHeaders = [];
    if ($('#csvFileInput')) $('#csvFileInput').value = '';
    $('#mappingCard').classList.add('hidden'); $('#uploadStep').classList.remove('hidden');
  }

  /* -------------------- PROFILE & AUDIT -------------------- */
  async function updateProfile() {
    const name = $('#profName').value.trim();
    if (currentUser) currentUser.name = name;
    const sb = await getSupabase();
    if (sb && currentUser?.id && currentUser.id !== 'local') {
      const { data: { user } } = await sb.auth.getUser();
      if (user) await sb.from('profiles').update({ full_name: name }).eq('id', user.id);
    }
    updateUserChip(); alert('Profile updated.');
  }
  async function sendPasswordReset() {
    const sb = await getSupabase();
    if (sb && currentUser?.email) {
      const { error } = await sb.auth.resetPasswordForEmail(currentUser.email, { redirectTo: window.location.origin });
      alert(error ? error.message : 'Password reset email sent.');
    } else alert('No cloud account connected.');
  }
  function clearAuditLog() { state.audit = []; saveState(); renderSettings(); }

  /* -------------------- EVENT BINDINGS (COMPLETE) -------------------- */
  function bindEvents() {
    $('#lBurger')?.addEventListener('click', () => $('#lMobile').classList.toggle('open'));
    $$('[data-auth]').forEach(b => b.addEventListener('click', () => showAuth(b.dataset.auth)));
    $$('[data-goto="landing"]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); showLanding(); }));
    $$('.pw-toggle').forEach(b => b.addEventListener('click', () => {
      const inp = document.getElementById(b.dataset.pw);
      if (inp) inp.type = inp.type === 'password' ? 'text' : 'password';
    }));
    $('#loginForm')?.addEventListener('submit', e => handleAuthSubmit(false, e));
    $('#signupForm')?.addEventListener('submit', e => handleAuthSubmit(true, e));
    $('#forgotLink')?.addEventListener('click', e => {
      e.preventDefault();
      const em = $('#lgEmail')?.value.trim();
      if (!validEmail(em)) return alertAuth('Enter your email above first, then click Forgot password.');
      getSupabase().then(sb => sb && sb.auth.resetPasswordForEmail(em, { redirectTo: window.location.origin }));
      alertAuth('Reset link sent if account exists.', true);
    });

    $$('#tabs button').forEach(b => b.addEventListener('click', () => {
      $$('#tabs button').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      $$('.view').forEach(v => v.classList.remove('active'));
      $('#view-' + b.dataset.view)?.classList.add('active');
    }));

    $('#periodPreset')?.addEventListener('change', () => { syncPeriodInputs(); renderAll(); });
    $('#periodFrom')?.addEventListener('change', () => renderAll());
    $('#periodTo')?.addEventListener('change', () => renderAll());

    $('#btnPrint')?.addEventListener('click', printReport);
    $('#btnLogout')?.addEventListener('click', doLogout);

    // ---- Yoco pay buttons (delegated) ----
    document.addEventListener('click', e => {
      const payBtn = e.target.closest('[data-pay], #btnPay, .btn-pay');
      if (payBtn) {
        e.preventDefault();
        window.redirectToYoco(e, payBtn);
      }
    });

    $$('#granSeg button').forEach(b => b.addEventListener('click', () => {
      $$('#granSeg button').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      trackGran = b.dataset.gran;
      renderAll();
    }));

    // ---- Form submissions ----
    $('#formIncome')?.addEventListener('submit', e => {
      e.preventDefault(); const fd = new FormData(e.target);
      state.incomes.push({ id: uid(), date: fd.get('date'), desc: fd.get('desc'), category: fd.get('category'), amount: num(fd.get('amount')), vatCode: fd.get('vatCode'), method: fd.get('method') });
      saveState(); e.target.reset(); if (e.target.date) e.target.date.value = todayISO(); renderAll();
    });
    $('#formExpense')?.addEventListener('submit', e => {
      e.preventDefault(); const fd = new FormData(e.target);
      state.expenses.push({ id: uid(), date: fd.get('date'), desc: fd.get('desc'), category: fd.get('category'), amount: num(fd.get('amount')), vatCode: fd.get('vatCode'), method: fd.get('method') });
      saveState(); e.target.reset(); if (e.target.date) e.target.date.value = todayISO(); renderAll();
    });
    $('#formInvoice')?.addEventListener('submit', e => {
      e.preventDefault(); const fd = new FormData(e.target);
      state.invoices.push({ id: uid(), invNo: fd.get('invNo'), client: fd.get('client'), date: fd.get('date'), dueDate: fd.get('dueDate'), amount: num(fd.get('amount')), paid: false });
      saveState(); e.target.reset(); renderAll();
    });
    $('#formQuote')?.addEventListener('submit', e => {
      e.preventDefault(); const fd = new FormData(e.target);
      state.quotes.push({ id: uid(), quoteNo: fd.get('quoteNo'), client: fd.get('client'), date: fd.get('date'), dueDate: fd.get('dueDate'), amount: num(fd.get('amount')), status: 'open' });
      saveState(); e.target.reset(); renderAll();
    });
    $('#formBill')?.addEventListener('submit', e => {
      e.preventDefault(); const fd = new FormData(e.target);
      state.bills.push({ id: uid(), billNo: fd.get('billNo'), supplier: fd.get('supplier'), category: fd.get('category'), date: fd.get('date'), dueDate: fd.get('dueDate'), amount: num(fd.get('amount')), paid: false });
      saveState(); e.target.reset(); renderAll();
    });
    $('#formProduct')?.addEventListener('submit', e => {
      e.preventDefault(); const fd = new FormData(e.target);
      state.products.push({ id: uid(), name: fd.get('name'), sku: fd.get('sku'), qty: num(fd.get('qty')), cost: num(fd.get('cost')), price: num(fd.get('price')) });
      saveState(); e.target.reset(); renderAll();
    });
    // ---- ADD EMPLOYEE (this was missing) ----
    $('#formEmployee')?.addEventListener('submit', e => {
      e.preventDefault(); const fd = new FormData(e.target);
      state.employees.push({
        id: uid(),
        name: fd.get('name'),
        idNo: fd.get('idNo'),
        role: fd.get('role'),
        gross: num(fd.get('gross')),
        isDirector: fd.get('isDirector') === 'on'
      });
      saveState(); e.target.reset(); renderAll();
    });
    $('#formPartner')?.addEventListener('submit', e => {
      e.preventDefault(); const fd = new FormData(e.target);
      state.partners.push({ id: uid(), name: fd.get('name'), share: num(fd.get('share')), contribution: num(fd.get('contribution')), agreement: fd.get('agreement') });
      saveState(); e.target.reset(); renderAll();
    });
    $('#formSupplier')?.addEventListener('submit', e => {
      e.preventDefault(); const fd = new FormData(e.target);
      state.suppliers.push({ id: uid(), name: fd.get('name'), category: fd.get('category'), contact: fd.get('contact'), terms: fd.get('terms') });
      saveState(); e.target.reset(); renderAll();
    });
    $('#formDrawing')?.addEventListener('submit', e => {
      e.preventDefault(); const fd = new FormData(e.target);
      state.drawings.push({ id: uid(), partner: fd.get('partner'), date: fd.get('date'), type: fd.get('type') || 'Drawing', amount: num(fd.get('amount')) });
      saveState(); e.target.reset(); renderAll();
    });
    $('#formAsset')?.addEventListener('submit', e => {
      e.preventDefault(); const fd = new FormData(e.target);
      state.assets.push({ id: uid(), name: fd.get('name'), category: fd.get('category'), date: fd.get('date'), cost: num(fd.get('cost')), life: num(fd.get('life')), salvage: num(fd.get('salvage')) });
      saveState(); e.target.reset(); renderAll();
    });
    $('#formFiling')?.addEventListener('submit', e => {
      e.preventDefault(); const fd = new FormData(e.target);
      const type = fd.get('type');
      const period = fd.get('period');
      const dueDate = FILING_TYPES[type]?.due ? FILING_TYPES[type].due(period) : fd.get('dueDate');
      state.filings.push({ id: uid(), type, period, dueDate, amount: num(fd.get('amount')), status: 'submitted', submittedAt: todayISO(), submittedBy: currentUser?.name || 'User' });
      saveState(); e.target.reset(); renderAll();
    });

    // ---- GLOBAL DELETE / MARK-PAID / INLINE EDIT / SETTINGS (delegated) ----
    document.addEventListener('click', e => {
      const delIncome = e.target.closest('[data-del-income]');
      if (delIncome) { state.incomes = state.incomes.filter(x => x.id !== delIncome.dataset.delIncome); saveState(); renderAll(); return; }
      const delExpense = e.target.closest('[data-del-expense]');
      if (delExpense) { state.expenses = state.expenses.filter(x => x.id !== delExpense.dataset.delExpense); saveState(); renderAll(); return; }
      const delInv = e.target.closest('[data-del-inv]');
      if (delInv) { state.invoices = state.invoices.filter(x => x.id !== delInv.dataset.delInv); saveState(); renderAll(); return; }
      const delQuote = e.target.closest('[data-del-quote]');
      if (delQuote) { state.quotes = state.quotes.filter(x => x.id !== delQuote.dataset.delQuote); saveState(); renderAll(); return; }
      const delBill = e.target.closest('[data-del-bill]');
      if (delBill) { state.bills = state.bills.filter(x => x.id !== delBill.dataset.delBill); saveState(); renderAll(); return; }
      const delProduct = e.target.closest('[data-del-product]');
      if (delProduct) { state.products = state.products.filter(x => x.id !== delProduct.dataset.delProduct); saveState(); renderAll(); return; }
      const delEmp = e.target.closest('[data-del-emp]');
      if (delEmp) { state.employees = state.employees.filter(x => x.id !== delEmp.dataset.delEmp); saveState(); renderAll(); return; }
      const delAsset = e.target.closest('[data-del-asset]');
      if (delAsset) { state.assets = state.assets.filter(x => x.id !== delAsset.dataset.delAsset); saveState(); renderAll(); return; }
      const delPartner = e.target.closest('[data-del-partner]');
      if (delPartner) { state.partners = state.partners.filter(x => x.id !== delPartner.dataset.delPartner); saveState(); renderAll(); return; }
      const delSupplier = e.target.closest('[data-del-supplier]');
      if (delSupplier) { state.suppliers = state.suppliers.filter(x => x.id !== delSupplier.dataset.delSupplier); saveState(); renderAll(); return; }
      const delDrawing = e.target.closest('[data-del-drawing]');
      if (delDrawing) { state.drawings = state.drawings.filter(x => x.id !== delDrawing.dataset.delDrawing); saveState(); renderAll(); return; }
      const delFiling = e.target.closest('[data-filing-del]');
      if (delFiling) { state.filings = state.filings.filter(x => x.id !== delFiling.dataset.filingDel); saveState(); renderAll(); return; }

      const paidInv = e.target.closest('[data-paid-inv]');
      if (paidInv) { const inv = state.invoices.find(x => x.id === paidInv.dataset.paidInv); if (inv) { inv.paid = true; saveState(); renderAll(); } return; }
      const paidBill = e.target.closest('[data-paid-bill]');
      if (paidBill) { const bill = state.bills.find(x => x.id === paidBill.dataset.paidBill); if (bill) { bill.paid = true; saveState(); renderAll(); } return; }
      const filingPay = e.target.closest('[data-filing-pay]');
      if (filingPay) { const f = state.filings.find(x => x.id === filingPay.dataset.filingPay); if (f) { f.status = 'paid'; f.paidAt = todayISO(); saveState(); renderAll(); } return; }
      const filingPrint = e.target.closest('[data-filing-print]');
      if (filingPrint) {
        const f = state.filings.find(x => x.id === filingPrint.dataset.filingPrint);
        if (f) {
          if (f.type === 'VAT201') printVat201();
          else if (f.type === 'EMP201') printEmp201();
          else if (f.type === 'IRP6-1' || f.type === 'IRP6-2') printIRP6();
          else if (f.type === 'UIF') printUif();
          else if (f.type === 'COIDA-ROE') printRoe();
        }
        return;
      }
    });

    // Inline edit (change) for products, employees, partners, suppliers
    document.addEventListener('change', e => {
      const pRow = e.target.closest('[data-pid]');
      if (pRow && e.target.dataset.pfield) {
        const p = state.products.find(x => x.id === pRow.dataset.pid);
        if (p) { const field = e.target.dataset.pfield; p[field] = field === 'name' || field === 'sku' ? e.target.value : num(e.target.value); saveState(); renderAll(); }
        return;
      }
      const eRow = e.target.closest('[data-eid]');
      if (eRow && e.target.dataset.efield) {
        const emp = state.employees.find(x => x.id === eRow.dataset.eid);
        if (emp) {
          const field = e.target.dataset.efield;
          if (field === 'isDirector') emp[field] = e.target.checked;
          else if (field === 'gross') emp[field] = num(e.target.value);
          else emp[field] = e.target.value;
          saveState(); renderAll();
        }
        return;
      }
      const partnerRow = e.target.closest('[data-partner-id]');
      if (partnerRow && e.target.dataset.partnerField) {
        const p = state.partners.find(x => x.id === partnerRow.dataset.partnerId);
        if (p) { const field = e.target.dataset.partnerField; p[field] = (field === 'share' || field === 'contribution') ? num(e.target.value) : e.target.value; saveState(); renderAll(); }
        return;
      }
      const supplierRow = e.target.closest('[data-supplier-id]');
      if (supplierRow && e.target.dataset.supplierField) {
        const s = state.suppliers.find(x => x.id === supplierRow.dataset.supplierId);
        if (s) { s[e.target.dataset.supplierField] = e.target.value; saveState(); renderAll(); }
        return;
      }
    });

    // Settings inputs (data-setting)
    document.addEventListener('change', e => {
      if (e.target.dataset.setting) {
        const [root, key] = e.target.dataset.setting.split('.');
        const obj = state[root];
        if (obj) {
          if (e.target.type === 'checkbox') obj[key] = e.target.checked;
          else obj[key] = e.target.value;
          saveState();
          // Re-render so currency / VAT changes propagate
          if (root === 'company') renderAll();
        }
      }
    });

    // CSV import
    $('#csvFileInput')?.addEventListener('change', handleCsvUpload);
    $('#btnProcessImport')?.addEventListener('click', processImport);
    $('#btnCancelImport')?.addEventListener('click', cancelImport);

    // Profile & audit
    $('#btnUpdateProfile')?.addEventListener('click', updateProfile);
    $('#btnResetPassword')?.addEventListener('click', sendPasswordReset);
    $('#btnClearAudit')?.addEventListener('click', clearAuditLog);

    // Print buttons for returns (if present in HTML)
    $('#btnPrintVat201')?.addEventListener('click', printVat201);
    $('#btnPrintEmp201')?.addEventListener('click', printEmp201);
    $('#btnPrintIrp6')?.addEventListener('click', printIRP6);
    $('#btnPrintUif')?.addEventListener('click', printUif);
    $('#btnPrintRoe')?.addEventListener('click', printRoe);
    $('#btnPrintPayslips')?.addEventListener('click', printPayslips);
  }

  /* -------------------- INITIALISATION -------------------- */
  function init() {
    bindEvents();
    // Boot: try to restore session
    (async () => {
      const sb = await getSupabase();
      if (!sb) return;
      const { data: { session } } = await sb.auth.getSession();
      if (session?.user) {
        currentUser = {
          id: session.user.id,
          email: session.user.email,
          name: session.user.user_metadata?.full_name || session.user.email?.split('@')[0]
        };
        await loadWorkspace(session.user.id);
        enterApp();
      }
    })();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
