/* =====================================================================
   Viewport Accounting Tool — Complete Self-Contained Application
   Copy this entire file into js/app.js
   ===================================================================== */
(function () {
  'use strict';

  /* -------------------- CONFIG & CONSTANTS -------------------- */
  const SUPABASE_URL = 'https://maqcalckhcancgbwqzhh.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1hcWNhbGNraGNhbmNnYndxemhoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMxOTUzNzEsImV4cCI6MjEwODc3MTM3MX0.UhmmB3QOf4BS-SZ3hskA9cZtkkEQQsT7p9Kr1wowWAA';
  const PLAN_PRICE = 4850;
  const REMEMBER_KEY = 'sbz-remember';
  const NB = '\u00A0';

  // Google Apps Script Web App URL (Deploy -> Manage deployments -> copy /exec URL)
  const INVITE_MAIL_ENDPOINT = 'https://script.google.com/macros/s/AKfycbwMtKCdlYLyQWoZ416BYoc6eVRxCLSqFtMLcxEvyimDbPxoFMGAUsKiVmmzYFyMDOfndw/exec';
  const APP_URL = window.location.origin + window.location.pathname.replace(/[^/]*$/, '');

  const ROLE_LABELS = {
    accountant: 'Accountant / Tax Practitioner',
    bookkeeper: 'Bookkeeper',
    partner: 'Partner / Director',
    editor: 'Team Member',
    viewer: 'Viewer (read-only)'
  };

  const ROLE_CAPABILITIES = {
    accountant: [
      'Full access to transactions, payroll, asset register and IFRS for SMEs statements',
      'Prepare VAT201, EMP201, IRP6 and ITR14 return worksheets',
      'Manage the filing ledger, payment reconciliation and penalty exposure',
      'Export data to CSV and print A4 submission-ready packs'
    ],
    bookkeeper: [
      'Capture income and expenses and import bank statements',
      'Manage invoices, quotes, bills and supplier records',
      'Run payroll and generate EMP201 / UIF declarations',
      'Prepare periodic reports for review by the accountant'
    ],
    partner: [
      'Review the live dashboard, tracking and full financial statements',
      'Approve invoices, bills and partner drawings',
      'Monitor cash position, tax exposure and filing status'
    ],
    editor: [
      'Add and edit transactions, invoices and register entries',
      'View all reports and dashboards'
    ],
    viewer: [
      'Read-only access to dashboards, statements and reports',
      'Export data to CSV or print A4 report packs'
    ]
  };

  /* -------------------- UTILS -------------------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const uid = () => Math.random().toString(36).slice(2, 9);
  const num = v => {
    const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/\s/g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
  };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const parseISO = s => {
    const [y, m, d] = String(s || '').split('-').map(Number);
    return new Date(y || 1970, (m || 1) - 1, d || 1);
  };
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
  function startOfWeek(d) {
    const day = (d.getDay() + 6) % 7;
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() - day);
  }
  function isoWeekNum(d) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dn = (t.getUTCDay() + 6) % 7;
    t.setUTCDate(t.getUTCDate() - dn + 3);
    const ft = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
    const fn = (ft.getUTCDay() + 6) % 7;
    ft.setUTCDate(ft.getUTCDate() - fn + 3);
    return 1 + Math.round((t - ft) / (7 * 864e5));
  }

  /* -------------------- TAX & CALC FUNCTIONS -------------------- */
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
    const sole = type === 'sole_prop';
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
  let profileSaveTimer = null;
  let supabaseClient = null;
  let realtimeChannel = null;
  let activeWorkspace = null;
  let trackGran = 'daily';

  function emptyState() {
    return {
      ownerId: null,
      currentUserId: null,
      isWorkspaceMember: false,
      memberRole: null,
      paymentStatus: 'pending',
      subscription: null,
      incomes: [], expenses: [], assets: [], invoices: [], quotes: [], bills: [],
      products: [], employees: [], partners: [], suppliers: [], drawings: [],
      filings: [], audit: [],
      company: {
        name: '', regNo: '', address: '', taxId: '', vatNo: '', phone: '', email: '',
        currency: 'R', incomeTaxRate: 27, vatRate: 15, vatEnabled: false, vatInclusive: false,
        sbcEnabled: true, orgType: 'company', ncrNo: '', fspNo: '',
        accName: '', accDesignation: '', accFirm: '', accBody: 'SAIPA', accNumber: '',
        accReportType: 'Compilation Report', accOpinion: '', accBasis: '', accCity: '',
        accReportDate: '', accSecretary: '', lockDate: '',
        openingCash: 0, bankBalance: 0, openingRetainedEarnings: 0, inventory: 0,
        tradeReceivables: 0, tradePayables: 0, longTermLoans: 0, otherNonCurrentAssets: 0, deferredTax: 0,
        sarsProfile: '', payeRef: '', uifRef: '', sdlRef: '',
        coidaRef: '', industryCode: '', lgsNumber: '', lgsExpiry: '', uifRegNo: '', paiaOfficer: '',
        emisNo: '', npoNo: '', natureOfBusiness: '', directors: '',
        country: 'South Africa',
        assuranceLevel: 'These financial statements have been independently compiled in accordance with IFRS for SMEs.',
        finYearEnd: '28 February',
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
    s.ownerId = 'local';
    s.paymentStatus = 'paid';
    s.subscription = { plan: 'annual', amount: PLAN_PRICE, start: todayISO(), end: addMonths(todayISO(), 12), reference: 'DEMO' };
    s.company.name = 'Acme Studio (Pty) Ltd';
    s.company.regNo = '2019/123456/07';
    s.company.taxId = '9012/345678/9';
    s.company.vatNo = '4123456789';
    s.company.vatEnabled = true;
    s.company.openingCash = 25000;
    s.company.openingRetainedEarnings = 25000;
    s.company.address = 'Sandton, Johannesburg';
    s.company.phone = '+27 11 000 0000';
    s.company.email = 'hello@acme.co.za';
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
      accName: p.acc_name || '', accDesignation: p.acc_designation || '',
      accFirm: p.acc_firm || '', accBody: p.acc_body || 'SAIPA',
      accNumber: p.acc_number || '', accReportType: p.acc_report_type || 'Compilation Report',
      accOpinion: p.acc_opinion || '', accBasis: p.acc_basis || '',
      accCity: p.acc_city || '', accReportDate: p.acc_report_date || '',
      accSecretary: p.acc_secretary || '', lockDate: p.lock_date || '',
      openingCash: num(p.opening_cash), bankBalance: num(p.bank_balance),
      openingRetainedEarnings: num(p.opening_retained_earnings), inventory: num(p.inventory),
      tradeReceivables: num(p.trade_receivables), tradePayables: num(p.trade_payables),
      longTermLoans: num(p.long_term_loans), otherNonCurrentAssets: num(p.other_non_current_assets),
      deferredTax: num(p.deferred_tax),
      sarsProfile: p.sars_profile || '', payeRef: p.paye_ref || '', uifRef: p.uif_ref || '', sdlRef: p.sdl_ref || '',
      coidaRef: p.coida_ref || '', industryCode: p.industry_code || '', lgsNumber: p.lgs_number || '',
      lgsExpiry: p.lgs_expiry || '', uifRegNo: p.uif_reg_no || '', paiaOfficer: p.paia_officer || '',
      emisNo: p.emis_no || '', npoNo: p.npo_no || '',
      natureOfBusiness: p.nature_of_business || '', directors: p.directors || '',
      country: p.country || 'South Africa',
      assuranceLevel: p.assurance_level || 'These financial statements have been independently compiled in accordance with IFRS for SMEs.',
      finYearEnd: p.fin_year_end || '28 February',
      sarsPenaltyPct: p.sars_penalty_pct ?? 10, sarsInterestPct: p.sars_interest_pct ?? 11.75,
      uifPenaltyPct: p.uif_penalty_pct ?? 10, uifInterestPct: p.uif_interest_pct ?? 11.75,
      coidaPenaltyPct: p.coida_penalty_pct ?? 0, coidaInterestPct: p.coida_interest_pct ?? 11.75
    };
  }

  function companyToProfilePatch(c) {
    return {
      company_name: c.name, company_reg_no: c.regNo, company_address: c.address,
      tax_id: c.taxId, vat_no: c.vatNo, phone: c.phone, email: c.email,
      currency: c.currency, income_tax_rate: c.incomeTaxRate, vat_rate: c.vatRate,
      vat_enabled: c.vatEnabled, vat_inclusive: c.vatInclusive, sbc_enabled: c.sbcEnabled,
      org_type: c.orgType, ncr_no: c.ncrNo, fsp_no: c.fspNo,
      acc_name: c.accName, acc_designation: c.accDesignation, acc_firm: c.accFirm,
      acc_body: c.accBody, acc_number: c.accNumber, acc_report_type: c.accReportType,
      acc_opinion: c.accOpinion, acc_basis: c.accBasis, acc_city: c.accCity,
      acc_report_date: c.accReportDate || null, acc_secretary: c.accSecretary,
      lock_date: c.lockDate || null,
      opening_cash: c.openingCash, bank_balance: c.bankBalance,
      opening_retained_earnings: c.openingRetainedEarnings, inventory: c.inventory,
      trade_receivables: c.tradeReceivables, trade_payables: c.tradePayables,
      long_term_loans: c.longTermLoans, other_non_current_assets: c.otherNonCurrentAssets,
      deferred_tax: c.deferredTax,
      sars_profile: c.sarsProfile, paye_ref: c.payeRef, uif_ref: c.uifRef, sdl_ref: c.sdlRef,
      coida_ref: c.coidaRef, industry_code: c.industryCode, lgs_number: c.lgsNumber,
      lgs_expiry: c.lgsExpiry || null, uif_reg_no: c.uifRegNo, paia_officer: c.paiaOfficer,
      emis_no: c.emisNo || null, npo_no: c.npoNo || null,
      nature_of_business: c.natureOfBusiness || null, directors: c.directors || null,
      country: c.country || 'South Africa', assurance_level: c.assuranceLevel || null,
      fin_year_end: c.finYearEnd || '28 February',
      sars_penalty_pct: c.sarsPenaltyPct, sars_interest_pct: c.sarsInterestPct,
      uif_penalty_pct: c.uifPenaltyPct, uif_interest_pct: c.uifInterestPct,
      coida_penalty_pct: c.coidaPenaltyPct, coida_interest_pct: c.coidaInterestPct
    };
  }

  /* -------------------- PERSISTENCE -------------------- */
  function cacheKey(ownerId) { return 'viewport_state_v1_' + (ownerId || 'local'); }

  function saveLocal() {
    try { localStorage.setItem(cacheKey(state.ownerId), JSON.stringify(state)); } catch {}
  }

  function saveState(partial) {
    if (partial) Object.assign(state, partial);
    saveLocal();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      const sb = await getSupabase();
      if (!sb || !state.ownerId || state.ownerId === 'local') return;
      try {
        await sb.from('financial_data').update({
          incomes: state.incomes, expenses: state.expenses, assets: state.assets,
          invoices: state.invoices, quotes: state.quotes, bills: state.bills,
          products: state.products, employees: state.employees, partners: state.partners,
          suppliers: state.suppliers, drawings: state.drawings,
          filings: state.filings, audit: state.audit
        }).eq('user_id', state.ownerId);
      } catch (e) { console.warn('Cloud save skipped:', e); }
    }, 600);
  }

  function saveProfile() {
    clearTimeout(profileSaveTimer);
    profileSaveTimer = setTimeout(async () => {
      const sb = await getSupabase();
      if (!sb || !state || !state.ownerId || state.ownerId === 'local') return;
      try {
        await sb.from('profiles').update(companyToProfilePatch(state.company)).eq('id', state.ownerId);
      } catch (e) { console.warn('Profile save skipped:', e); }
    }, 600);
  }

  function logAudit(action, details = '') {
    recordActivity(action, details);
  }

  async function recordActivity(action, details = '') {
    if (!state) return;
    const wsId = state.ownerId || currentUser?.id;
    const actor = currentUser || { id: null, name: 'User', email: '' };
    const actorId = actor.id && actor.id !== 'local' ? actor.id : null;
    const actorRole = state.isWorkspaceMember ? (state.memberRole || 'member') : 'owner';

    state.audit = state.audit || [];
    state.audit.unshift({
      id: uid(),
      ts: Date.now(),
      user: actor.name || actor.email || 'User',
      email: actor.email || '',
      role: actorRole,
      action,
      details
    });
    if (state.audit.length > 300) state.audit.length = 300;
    renderAuditTableFromState();

    const sb = await getSupabase();
    if (sb && wsId && wsId !== 'local' && actorId) {
      try {
        await sb.from('audit_logs').insert({
          workspace_id: wsId,
          actor_id: actorId,
          actor_name: actor.name || actor.email || 'User',
          actor_email: actor.email || '',
          actor_role: actorRole,
          action,
          details
        });
        if (state.isWorkspaceMember) {
          await sb.rpc('touch_member_presence', { p_workspace_id: wsId });
        }
      } catch (e) { console.warn('audit_logs insert failed:', e); }
    }
  }

  async function trackMemberPresence() {
    const sb = await getSupabase();
    if (!sb || !currentUser?.id || currentUser.id === 'local') return;
    try { await sb.rpc('touch_invite_presence'); } catch {}
    if (state?.isWorkspaceMember && state.ownerId) {
      try {
        await sb.rpc('touch_member_presence', { p_workspace_id: state.ownerId });
        await recordActivity('member_login', `${currentUser.name || currentUser.email} signed in`);
      } catch {}
    }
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
  function priorRangeOf(from, to) {
    const f = parseISO(from), t = parseISO(to);
    const pf = new Date(f.getFullYear() - 1, f.getMonth(), f.getDate());
    const pt = new Date(t.getFullYear() - 1, t.getMonth(), t.getDate());
    return { from: iso(pf), to: iso(pt) };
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

  function renderDailyIncomeChart(from, to) {
    let el = document.getElementById('chartDailyIncome');
    if (!el) {
      const tbl = document.getElementById('tblDaily');
      const card = tbl?.closest('.card');
      if (!card) return;
      card.insertAdjacentHTML(
        'afterbegin',
        '<div id="chartDailyIncome" style="margin-bottom:14px"></div><p class="muted" id="dailyChartNote" style="margin:0 0 12px"></p>'
      );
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

    // 7-day trailing moving average
    const maValues = dates.map(d => {
      const dObj = parseISO(d);
      let sum = 0;
      for (let i = 0; i < 7; i++) {
        const back = new Date(dObj);
        back.setDate(back.getDate() - i);
        const key = iso(back);
        if (key >= from && key <= to) sum += dailyMap.get(key) || 0;
      }
      const elapsed = Math.round((dObj - start) / 864e5) + 1;
      const divisor = Math.max(1, Math.min(7, elapsed));
      return sum / divisor;
    });

    const maxV = niceCeil(Math.max(1, ...values, ...maValues));
    const peakVal = Math.max(...values);
    const peakDate = dates[values.indexOf(peakVal)];

    const latestMa = maValues[maValues.length - 1] || 0;
    const prevMaIdx = Math.max(0, maValues.length - 8);
    const prevMa = maValues[prevMaIdx] || 0;
    let trendWord = 'flat', trendIcon = '→';
    if (maValues.length > 1 && prevMa > 0) {
      const pct = ((latestMa - prevMa) / prevMa) * 100;
      if (pct > 5) { trendWord = 'up'; trendIcon = '▲'; }
      if (pct < -5) { trendWord = 'down'; trendIcon = '▼'; }
    } else if (latestMa > 0) {
      trendWord = 'up'; trendIcon = '▲';
    }

    const total = values.reduce((a, b) => a + b, 0);
    const activeDays = values.filter(v => v > 0).length;
    const avgActive = activeDays ? total / activeDays : 0;

    if (noteEl) {
      const scope = useContinuous
        ? `Daily income from ${fmtDate(from)} to ${fmtDate(to)}`
        : `Showing ${dates.length} active income day(s) in this period`;
      noteEl.textContent = `${scope} · Total ${money(total)} · Avg/active day ${money(avgActive)} · Best ${fmtDate(peakDate)} (${money(peakVal)}) · 7-day avg ${money(latestMa)} (${trendIcon} ${trendWord})`;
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
      const v = values[i], bh = (v / maxV) * innerH, centerX = cx(i);
      const bx = centerX - barW / 2, by = pad.t + innerH - bh;
      const isPeak = v > 0 && v === peakVal;
      if (v > 0) {
        bars += `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${Math.max(2, bh).toFixed(1)}" rx="3" fill="${isPeak ? '#ffb612' : '#007a4d'}"><title>${fmtDate(d)}: ${money(v)}</title></rect>`;
      } else if (useContinuous && dates.length <= 35) {
        bars += `<circle cx="${centerX.toFixed(1)}" cy="${(pad.t + innerH).toFixed(1)}" r="1.5" fill="#cbd5e1"><title>${fmtDate(d)}: ${money(0)}</title></circle>`;
      }
      if (i % labelEvery === 0) {
        const label = dates.length <= 10 ? fmtDate(d).slice(0, 6) : d.slice(5);
        bars += `<text x="${centerX.toFixed(1)}" y="${h - 10}" text-anchor="middle" fill="#94a3b8" font-size="10.5">${esc(label)}</text>`;
      }
    });

    const maPoints = maValues.map((v, i) => `${cx(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    const maLine = maValues.length > 1
      ? `<polyline fill="none" stroke="#2563eb" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" points="${maPoints}" pointer-events="none"/>`
      : '';

    const lastIdx = maValues.length - 1;
    const lastDot = maValues.length
      ? `<circle cx="${cx(lastIdx).toFixed(1)}" cy="${y(maValues[lastIdx]).toFixed(1)}" r="3.2" fill="#2563eb" stroke="#fff" stroke-width="1.5" pointer-events="none"/>`
      : '';

    el.innerHTML = `
      <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:auto;display:block">
        ${grid}
        <line x1="${pad.l}" x2="${w - pad.r}" y1="${pad.t + innerH}" y2="${pad.t + innerH}" stroke="#cbd5e1"/>
        ${bars}${maLine}${lastDot}
      </svg>
      <div class="legend" style="margin-top:6px">
        <span><i style="background:#007a4d"></i>Daily income</span>
        <span><i style="background:#ffb612"></i>Peak day (${fmtDate(peakDate)})</span>
        <span><i style="background:#2563eb"></i>7-day moving avg (${trendIcon} ${trendWord})</span>
      </div>`;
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
      html += `<div class="kpis">
        <div class="kpi"><div class="kpi-label">Overdue</div><div class="kpi-value ${overdue ? 'neg' : ''}">${overdue}</div></div>
        <div class="kpi"><div class="kpi-label">Outstanding</div><div class="kpi-value">${money0(unpaid)}</div></div>
        <div class="kpi"><div class="kpi-label">Penalty exposure</div><div class="kpi-value ${exp.total > 0 ? 'neg' : ''}">${money0(exp.total)}</div></div>
      </div>`;
    }
    if (!list.length) { el.innerHTML = html + '<p class="empty">No filings recorded yet.</p>'; return; }
    html += `<div class="table-wrap"><table><thead><tr><th>Type</th><th>Period</th><th>Due</th><th class="r">Amount</th><th class="r">Penalty</th><th>Status</th><th>Ref</th><th>Actions</th></tr></thead><tbody>`;
    list.forEach(f => {
      const s = filingStatus(f), pen = computePenalty(f);
      const pCell = pen.exempt ? '<span class="filing-status paid">waived</span>' : pen.total > 0 ? `<span style="color:#b91c1c">${money(pen.total)}</span>` : '—';
      html += `<tr>
        <td><b>${esc(FILING_TYPES[f.type]?.label || f.type)}</b></td>
        <td>${esc(f.period)}</td><td>${esc(f.dueDate || '—')}</td>
        <td class="r">${money(f.amount)}</td><td class="r">${pCell}</td>
        <td><span class="filing-status ${s}">${s.replace('-', ' ')}</span></td>
        <td>${esc(f.paymentRef || f.reference || '—')}</td>
        <td>
          ${f.status !== 'paid' ? `<button class="btn sm primary" data-filing-pay="${f.id}">Mark paid</button>` : ''}
          <button class="btn sm" data-filing-print="${f.id}">🖨</button>
          <button class="icon" data-filing-del="${f.id}">✕</button>
        </td></tr>`;
    });
    html += `</tbody></table></div>`;
    el.innerHTML = html;
  }

  /* -------------------- COMPUTATIONS FOR RETURNS -------------------- */
  function computeVat201(from, to) {
    if (!from || !to) { const r = getPeriodRange(); from = r.from; to = r.to; }
    const rate = num(state.company.vatRate) || 15, inc = !!state.company.vatInclusive;
    const incomes = filterRange(state.incomes, from, to), expenses = filterRange(state.expenses, from, to);
    let stdIn = 0, zeroIn = 0, exemptIn = 0, outputTax = 0, stdOut = 0, zeroOut = 0, exemptOut = 0, inputTax = 0;
    incomes.forEach(x => { const s = vatSplit(x.amount, x.vatCode, rate, inc); if (x.vatCode === 'std') { stdIn += s.net; outputTax += s.vat; } else if (x.vatCode === 'zero') zeroIn += s.gross; else exemptIn += s.gross; });
    expenses.forEach(x => { const s = vatSplit(x.amount, x.vatCode, rate, inc); if (x.vatCode === 'std') { stdOut += s.net; inputTax += s.vat; } else if (x.vatCode === 'zero') zeroOut += s.gross; else exemptOut += s.gross; });
    return { rate, from, to, stdIn, zeroIn, exemptIn, totalSupplies: stdIn + zeroIn + exemptIn, outputTax, stdInExp: stdOut, zeroInExp: zeroOut, exemptInExp: exemptOut, inputTax, vatPayable: outputTax - inputTax, refs: { vatNo: state.company.vatNo || '—', name: state.company.name || '—', regNo: state.company.regNo || '—' } };
  }
  function computeEmp201(from, to) {
    if (!from || !to) { const r = getPeriodRange(); from = r.from; to = r.to; }
    const emps = state.employees || [];
    const rows = emps.map(e => { const c = calcPayroll(e, emps); return { name: e.name || '—', idNo: e.idNo || '—', ...c }; });
    const totals = rows.reduce((a, r) => ({ gross: a.gross + r.gross, paye: a.paye + r.paye, uif: a.uif + r.uif, sdl: a.sdl + r.sdl, net: a.net + r.net }), { gross: 0, paye: 0, uif: 0, sdl: 0, net: 0 });
    return { from, to, employees: rows, totals, paye: totals.paye, sdl: totals.sdl, uifEmployee: totals.uif, uifEmployer: totals.uif, total: totals.paye + totals.sdl + totals.uif * 2, employeeCount: rows.length, refs: { payeRef: state.company.payeRef || state.company.taxId || '—', sdlRef: state.company.sdlRef || '—', uifRef: state.company.uifRef || '—', name: state.company.name || '—' } };
  }
  function computeIrp6(from, to) {
    if (!from || !to) { const r = getPeriodRange(); from = r.from; to = r.to; }
    const inc = filterRange(state.incomes, from, to), exp = filterRange(state.expenses, from, to);
    const profit = sumAmt(inc) - sumAmt(exp);
    const months = Math.max(1, (parseISO(to).getFullYear() - parseISO(from).getFullYear()) * 12 + (parseISO(to).getMonth() - parseISO(from).getMonth()) + 1);
    const annualised = profit * (12 / months);
    const annualTax = state.company.sbcEnabled ? saSbcTax(annualised) : Math.max(0, annualised) * (num(state.company.incomeTaxRate) || 27) / 100;
    return { from, to, months, profit, annualised, annualTax, firstPeriod: annualTax / 2, secondPeriod: annualTax / 2, basis: state.company.sbcEnabled ? 'SBC sliding scale' : `Flat ${state.company.incomeTaxRate || 27}%`, refs: { taxNo: state.company.taxId || '—', name: state.company.name || '—' } };
  }
  function computeUif(from, to) {
    if (!from || !to) { const r = getPeriodRange(); from = r.from; to = r.to; }
    const emps = state.employees || [];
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
  function renderAll() {
    if (!state) return;
    syncPeriodInputs();
    const { from, to } = getPeriodRange();
    $('#topCoName').textContent = state.company.name || 'Your Organization';
    $('#topPeriod').textContent = `${from} → ${to}`;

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
    renderEfiling(from, to);
    renderLabour(from, to);
    renderSettings();
    renderProfile();
    renderPlanBadge();
  }

  function renderDashboard(from, to) {
    const { incomes, expenses, revenue, spend, surplus } = totalsForRange(from, to);
    const cash = cashUpTo(to);
    $('#kpis').innerHTML = `
      <div class="kpi"><div class="kpi-label">Revenue</div><div class="kpi-value">${money0(revenue)}</div><div class="kpi-sub">${incomes.length} entries</div></div>
      <div class="kpi"><div class="kpi-label">Expenses</div><div class="kpi-value neg">${money0(spend)}</div><div class="kpi-sub">${expenses.length} entries</div></div>
      <div class="kpi"><div class="kpi-label">${getTerm('profit')}</div><div class="kpi-value ${surplus >= 0 ? 'pos' : 'neg'}">${money0(surplus)}</div></div>
      <div class="kpi"><div class="kpi-label">Cash on hand</div><div class="kpi-value">${money0(cash)}</div></div>`;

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

    renderDailyIncomeChart(from, to);

    const dailyMap = new Map();
    incomes.forEach(x => { if (x.date) dailyMap.set(x.date, (dailyMap.get(x.date) || 0) + num(x.amount)); });
    const dailyRows = [...dailyMap.entries()].sort((a, b) => b[0].localeCompare(a[0]));
    $('#tblDaily').innerHTML = dailyRows.length
      ? `<thead><tr><th>Date</th><th class="r">Income received</th></tr></thead><tbody>${dailyRows.map(([d, v]) => `<tr><td>${fmtDate(d)}</td><td class="r">${money(v)}</td></tr>`).join('')}<tr class="totrow"><td>Total</td><td class="r">${money(sumAmt(incomes))}</td></tr></tbody>`
      : '<tbody><tr><td class="empty">No income in this period.</td></tr></tbody>';
    $('#dailyNote').textContent = `${incomes.length} income entries across ${dailyRows.length} day(s).`;

    const tx = [...incomes.map(x => ({ ...x, kind: 'Income', sign: 1 })), ...expenses.map(x => ({ ...x, kind: 'Expense', sign: -1 }))].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 12);
    $('#tblRecent').innerHTML = tx.length
      ? `<thead><tr><th>Date</th><th>Type</th><th>Description</th><th>Category</th><th class="r">Amount</th></tr></thead><tbody>${tx.map(r => `<tr><td>${fmtDate(r.date)}</td><td><span class="pill">${r.kind}</span></td><td>${esc(r.desc)}</td><td>${esc(r.category || '')}</td><td class="r" style="color:${r.sign > 0 ? '#047857' : '#b91c1c'}">${r.sign > 0 ? '+' : '−'}${money(Math.abs(num(r.amount)))}</td></tr>`).join('')}</tbody>`
      : '<tbody><tr><td class="empty">No transactions yet.</td></tr></tbody>';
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
    $('#trackUnit').textContent = trackGran;
    $('#trackKpis').innerHTML = `
      <div class="kpi"><div class="kpi-label">Income</div><div class="kpi-value">${money0(revenue)}</div></div>
      <div class="kpi"><div class="kpi-label">Expenses</div><div class="kpi-value neg">${money0(spend)}</div></div>
      <div class="kpi"><div class="kpi-label">Net</div><div class="kpi-value ${surplus >= 0 ? 'pos' : 'neg'}">${money0(surplus)}</div></div>
      <div class="kpi"><div class="kpi-label">Entries</div><div class="kpi-value">${incomes.length + expenses.length}</div></div>`;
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
    $('#tblTracking').innerHTML = keys.length
      ? `<thead><tr><th>Period</th><th class="r">Income</th><th class="r">Expenses</th><th class="r">Net</th><th class="r">Balance</th></tr></thead><tbody>${keys.map((k, i) => {
          const net = incVals[i] - expVals[i];
          return `<tr><td>${esc(k)}</td><td class="r">${money(incVals[i])}</td><td class="r">${money(expVals[i])}</td><td class="r">${money(net)}</td><td class="r">${money(cumul[i])}</td></tr>`;
        }).join('')}<tr class="totrow"><td>Total</td><td class="r">${money(revenue)}</td><td class="r">${money(spend)}</td><td class="r">${money(surplus)}</td><td class="r">—</td></tr></tbody>`
      : '<tbody><tr><td class="empty">No data in this period.</td></tr></tbody>';
    $('#trackNote').textContent = `${keys.length} ${trackGran} bucket(s).`;
  }

  function renderIncome() {
    const rows = [...(state.incomes || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    $('#incomeTotal').textContent = `— ${money(sumAmt(rows))}`;
    $('#tblIncome').innerHTML = rows.length
      ? `<thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Method</th><th class="r">Amount</th><th></th></tr></thead><tbody>${rows.map(r => `<tr><td>${fmtDate(r.date)}</td><td>${esc(r.desc)}</td><td><span class="pill">${esc(r.category || '')}</span></td><td>${esc(r.method || '')}</td><td class="r">${money(r.amount)}</td><td><button class="icon" data-del-income="${r.id}">✕</button></td></tr>`).join('')}</tbody>`
      : '<tbody><tr><td class="empty">No income yet.</td></tr></tbody>';
  }

  function renderExpenses() {
    const rows = [...(state.expenses || [])].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    $('#expenseTotal').textContent = `— ${money(sumAmt(rows))}`;
    $('#tblExpenses').innerHTML = rows.length
      ? `<thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Method</th><th class="r">Amount</th><th></th></tr></thead><tbody>${rows.map(r => `<tr><td>${fmtDate(r.date)}</td><td>${esc(r.desc)}</td><td><span class="pill">${esc(r.category || '')}</span></td><td>${esc(r.method || '')}</td><td class="r">${money(r.amount)}</td><td><button class="icon" data-del-expense="${r.id}">✕</button></td></tr>`).join('')}</tbody>`
      : '<tbody><tr><td class="empty">No expenses yet.</td></tr></tbody>';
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
    $('#tblProducts').innerHTML = `<thead><tr><th>Name</th><th>SKU</th><th class="num">Qty</th><th class="num">Cost</th><th class="num">Price</th><th class="num">Margin</th><th></th></tr></thead><tbody>${rows.length ? rows.map(p => {
      const m = num(p.price) > 0 ? (((num(p.price) - num(p.cost)) / num(p.price)) * 100).toFixed(1) + '%' : '—';
      return `<tr data-pid="${p.id}"><td><input data-pfield="name" value="${esc(p.name)}"></td><td><input data-pfield="sku" value="${esc(p.sku)}"></td><td class="num"><input data-pfield="qty" type="number" value="${num(p.qty)}"></td><td class="num"><input data-pfield="cost" type="number" step="0.01" value="${num(p.cost)}"></td><td class="num"><input data-pfield="price" type="number" step="0.01" value="${num(p.price)}"></td><td class="num">${m}</td><td><button class="del" data-del-product="${p.id}">✕</button></td></tr>`;
    }).join('') : '<tr><td colspan="7" class="empty">No products yet.</td></tr>'}</tbody>`;
  }

  function renderPayroll() {
    const emps = state.employees || [], res = emps.map(e => ({ emp: e, c: calcPayroll(e, emps) }));
    const tGross = res.reduce((a, r) => a + r.c.gross, 0), tPaye = res.reduce((a, r) => a + r.c.paye, 0), tUif = res.reduce((a, r) => a + r.c.uif, 0), tSdl = res.reduce((a, r) => a + r.c.sdl, 0), tNet = res.reduce((a, r) => a + r.c.net, 0);
    $('#payKpis').innerHTML = `<div class="kpi"><div class="kpi-label">Employees</div><div class="kpi-value">${emps.length}</div></div><div class="kpi"><div class="kpi-label">Gross / month</div><div class="kpi-value">${money0(tGross)}</div></div><div class="kpi"><div class="kpi-label">PAYE / month</div><div class="kpi-value">${money0(tPaye)}</div></div><div class="kpi"><div class="kpi-label">Net pay / month</div><div class="kpi-value pos">${money0(tNet)}</div></div>`;
    $('#emp201Summary').innerHTML = `<div class="sub-grid"><div><span class="k">Total gross</span><span class="v">${money(tGross)}</span></div><div><span class="k">PAYE</span><span class="v">${money(tPaye)}</span></div><div><span class="k">UIF (1% + 1%)</span><span class="v">${money(tUif * 2)}</span></div><div><span class="k">SDL</span><span class="v">${money(tSdl)}</span></div><div><span class="k">Total due SARS</span><span class="v"><b>${money(tPaye + tUif * 2 + tSdl)}</b></span></div></div>`;
    $('#tblEmployees').innerHTML = `<thead><tr><th>Name</th><th>ID</th><th>Role</th><th class="num">Gross</th><th>Dir</th><th class="num">PAYE</th><th class="num">Net</th><th></th></tr></thead><tbody>${res.length ? res.map(({ emp, c }) => `<tr data-eid="${emp.id}"><td><input data-efield="name" value="${esc(emp.name)}"></td><td><input data-efield="idNo" value="${esc(emp.idNo || '')}"></td><td><input data-efield="role" value="${esc(emp.role || '')}"></td><td class="num"><input data-efield="gross" type="number" step="0.01" value="${num(emp.gross)}"></td><td><input data-efield="isDirector" type="checkbox" ${emp.isDirector ? 'checked' : ''}></td><td class="num">${money(c.paye)}</td><td class="num"><b>${money(c.net)}</b></td><td><button class="del" data-del-emp="${emp.id}">✕</button></td></tr>`).join('') : '<tr><td colspan="8" class="empty">No employees.</td></tr>'}</tbody>`;
    $('#payslipsContainer').innerHTML = res.map(({ emp, c }) => `<div class="card" style="margin:0"><h3>${esc(emp.name || 'Employee')}</h3><div class="sub-grid" style="margin:0"><div><span class="k">Gross</span><span class="v">${money(c.gross)}</span></div><div><span class="k">PAYE</span><span class="v">${money(c.paye)}</span></div><div><span class="k">UIF</span><span class="v">${money(c.uif)}</span></div><div><span class="k">Net</span><span class="v">${money(c.net)}</span></div></div></div>`).join('') || '<p class="empty">Add employees to generate payslips.</p>';
  }

  function renderAssets(from, to) {
    const rows = state.assets || [];
    let totCost = 0, totNbv = 0;
    $('#tblAssets').innerHTML = rows.length
      ? `<thead><tr><th>Asset</th><th>Category</th><th>Date</th><th class="r">Cost</th><th class="r">Life</th><th class="r">Annual</th><th class="r">Accum</th><th class="r">NBV</th><th></th></tr></thead><tbody>${rows.map(a => {
          const d = assetDepreciation(a, to); totCost += num(a.cost); totNbv += d.nbv;
          return `<tr><td>${esc(a.name)}</td><td><span class="pill">${esc(a.category || '')}</span></td><td>${fmtDate(a.date)}</td><td class="r">${money(a.cost)}</td><td class="r">${num(a.life)}y</td><td class="r">${money(d.annual)}</td><td class="r">${money(d.accum)}</td><td class="r"><b>${money(d.nbv)}</b></td><td><button class="icon" data-del-asset="${a.id}">✕</button></td></tr>`;
        }).join('')}<tr class="totrow"><td colspan="3">Total</td><td class="r">${money(totCost)}</td><td></td><td></td><td></td><td class="r">${money(totNbv)}</td><td></td></tr></tbody>`
      : '<tbody><tr><td class="empty">No assets.</td></tr></tbody>';
    $('#assetTotal').textContent = rows.length ? `— NBV ${money(totNbv)}` : '';
  }

  function renderRegisters(from, to) {
    const t = totalsForRange(from, to), cash = cashUpTo(to);
    $('#regKpis').innerHTML = `<div class="kpi"><div class="kpi-label">Partners</div><div class="kpi-value">${(state.partners || []).length}</div></div><div class="kpi"><div class="kpi-label">Suppliers</div><div class="kpi-value">${(state.suppliers || []).length}</div></div><div class="kpi"><div class="kpi-label">Cash</div><div class="kpi-value">${money0(cash)}</div></div><div class="kpi"><div class="kpi-label">Net</div><div class="kpi-value ${t.surplus >= 0 ? 'pos' : 'neg'}">${money0(t.surplus)}</div></div>`;
    const p = state.partners || [];
    $('#tblPartners').innerHTML = `<thead><tr><th>Name</th><th class="num">Share %</th><th class="num">Contribution</th><th>Agreement</th><th></th></tr></thead><tbody>${p.length ? p.map(x => `<tr data-partner-id="${x.id}"><td><input data-partner-field="name" value="${esc(x.name)}"></td><td class="num"><input data-partner-field="share" type="number" value="${num(x.share)}"></td><td class="num"><input data-partner-field="contribution" type="number" value="${num(x.contribution)}"></td><td><input data-partner-field="agreement" value="${esc(x.agreement || '')}"></td><td><button class="del" data-del-partner="${x.id}">✕</button></td></tr>`).join('') : '<tr><td colspan="5" class="empty">No partners.</td></tr>'}</tbody>`;
    $('#partnerNote').textContent = p.length ? `Total shareholding: ${p.reduce((a, x) => a + num(x.share), 0)}%` : '';
    const sup = state.suppliers || [];
    $('#tblSuppliers').innerHTML = `<thead><tr><th>Name</th><th>Category</th><th>Contact</th><th>Terms</th><th></th></tr></thead><tbody>${sup.length ? sup.map(x => `<tr data-supplier-id="${x.id}"><td><input data-supplier-field="name" value="${esc(x.name)}"></td><td><input data-supplier-field="category" value="${esc(x.category || '')}"></td><td><input data-supplier-field="contact" value="${esc(x.contact || '')}"></td><td><input data-supplier-field="terms" value="${esc(x.terms || '')}"></td><td><button class="del" data-del-supplier="${x.id}">✕</button></td></tr>`).join('') : '<tr><td colspan="5" class="empty">No suppliers.</td></tr>'}</tbody>`;
    const dr = state.drawings || [];
    $('#tblDrawings').innerHTML = dr.length ? `<thead><tr><th>Partner</th><th>Date</th><th>Type</th><th class="r">Amount</th><th></th></tr></thead><tbody>${dr.map(d => `<tr><td>${esc(d.partner)}</td><td>${fmtDate(d.date)}</td><td><span class="pill">${esc(d.type || 'Drawing')}</span></td><td class="r">${money(d.amount)}</td><td><button class="icon" data-del-drawing="${d.id}">✕</button></td></tr>`).join('')}</tbody>` : '<tbody><tr><td class="empty">No drawings.</td></tr></tbody>';
    const cells = [['Registered name', state.company.name || '—'], ['Org type', state.company.orgType], ['Reg no.', state.company.regNo || '—'], ['EMIS no.', state.company.emisNo || '—'], ['NPO / PBO no.', state.company.npoNo || '—'], ['VAT no.', state.company.vatNo || '—'], ['Income tax ref.', state.company.taxId || '—'], ['Cash at end', money(cash)], ['Revenue', money(t.revenue)], ['Expenses', money(t.spend)], ['Profit', money(t.surplus)]];
    $('#snapshot').innerHTML = `<div class="snapshot-grid">${cells.map(([k, v]) => `<div class="snapshot-cell"><div class="k">${esc(k)}</div><div class="v">${esc(v)}</div></div>`).join('')}</div>`;
  }

  /* -------------------- AFS (IFRS for SMEs) -------------------- */
  function afsPageHeader(c, title) {
    const regLine = c.regNo ? `(Registration number: ${esc(c.regNo)})` : '';
    return `<div class="afs-hdr" style="border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:12px">
      <div style="font-size:15px;font-weight:800">${esc(c.name || 'Organization Name')}</div>
      ${regLine ? `<div style="font-size:11.5px">${regLine}</div>` : ''}
      <div style="font-size:11.5px">Financial Statements for the year ended ${esc(c.finYearEnd || fmtDate(getPeriodRange().to))}</div>
    </div>`;
  }

  function buildAfsHtml(from, to) {
    const c = state.company || {};
    const cur = totalsForRange(from, to);
    const pr = priorRangeOf(from, to);
    const prior = totalsForRange(pr.from, pr.to);

    const isNonProfit = ['npo', 'school', 'trust'].includes(c.orgType);
    const isSchool = c.orgType === 'school';
    const revLabel = isNonProfit
      ? (isSchool ? 'School fees, grants & other income' : 'Revenue / Donations & grants')
      : 'Revenue';

    const assets = state.assets || [];
    const ppeNbvCur = assets.reduce((a, x) => a + assetDepreciation(x, to).nbv, 0);
    const ppeCostCur = assets.reduce((a, x) => a + num(x.cost), 0);
    const ppeAccumCur = ppeCostCur - ppeNbvCur;
    const ppeNbvPrior = assets.reduce((a, x) => a + assetDepreciation(x, pr.to).nbv, 0);

    const cashCur = cashUpTo(to);
    const cashPrior = cashUpTo(pr.to);

    const otherNCACur = num(c.otherNonCurrentAssets);
    const tradeRecCur = num(c.tradeReceivables);
    const invCur = num(c.inventory);
    const tradePayCur = num(c.tradePayables);
    const loansCur = num(c.longTermLoans);
    const defTaxCur = num(c.deferredTax);

    const totalNonCurAssetsCur = ppeNbvCur + otherNCACur;
    const totalCurAssetsCur = tradeRecCur + invCur + Math.max(0, cashCur);
    const bankOverdraftCur = cashCur < 0 ? Math.abs(cashCur) : 0;
    const totalAssetsCur = totalNonCurAssetsCur + totalCurAssetsCur;
    const totalLiabilitiesCur = tradePayCur + loansCur + defTaxCur + bankOverdraftCur;

    const drawingsCur = (state.drawings || [])
      .filter(d => d.date >= from && d.date <= to)
      .reduce((a, d) => a + num(d.amount), 0);

    const priorProfit = prior.surplus;
    let openingCurrentYear = num(c.openingRetainedEarnings);
    if (openingCurrentYear === 0 && num(c.openingCash) !== 0) openingCurrentYear = num(c.openingCash);
    let closingEquityCur = openingCurrentYear + cur.surplus - drawingsCur;
    const totalEquityAndLiabCur = closingEquityCur + totalLiabilitiesCur;
    if (Math.abs(totalAssetsCur - totalEquityAndLiabCur) > 0.01) {
      closingEquityCur = totalAssetsCur - totalLiabilitiesCur;
    }
    const openingPriorStart = openingCurrentYear - priorProfit;

    const revCat = new Map();
    cur.incomes.forEach(x => revCat.set(x.category || 'General income', (revCat.get(x.category || 'General income') || 0) + num(x.amount)));
    const expCat = new Map();
    cur.expenses.forEach(x => expCat.set(x.category || 'General expenses', (expCat.get(x.category || 'General expenses') || 0) + num(x.amount)));

    const revRows = [...revCat.entries()].map(([k, v]) => `
      <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">${esc(k)}</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(v)}</td></tr>`).join('');

    const expRows = [...expCat.entries()].map(([k, v]) => `
      <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">${esc(k)}</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(v)}</td></tr>`).join('');

    const ppeRows = assets.map(a => {
      const dep = assetDepreciation(a, to);
      return `<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">${esc(a.name)}</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(a.cost)}</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">(${money(dep.accum)})</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(dep.nbv)}</td></tr>`;
    }).join('') || '<tr><td colspan="4" style="padding:6px;text-align:center;color:#64748b">No assets registered</td></tr>';

    const assetPurchases = assets.filter(a => a.date >= from && a.date <= to).reduce((a, x) => a + num(x.cost), 0);
    const netCashMovement = cashCur - cashPrior;

    const clientInfoRows = [
      ['Client / Entity Name', c.name || '—'],
      ['Registration Number', c.regNo || '—'],
      ...(isSchool ? [['EMIS Number', c.emisNo || '—']] : []),
      ...(c.npoNo ? [['NPO / PBO Number', c.npoNo]] : []),
      ['Country of Incorporation', c.country || 'South Africa'],
      ['Nature of Business / Activities', c.natureOfBusiness || (isSchool ? 'Provision of basic education' : isNonProfit ? 'Non-profit activities' : 'Business operations')],
      ['Directors / Governing Body', c.directors || '—'],
      ['Business Address', c.address || '—'],
      ['Telephone', c.phone || '—'],
      ['Email Address', c.email || '—'],
      ['Income Tax Reference No.', c.taxId || '—'],
      ['VAT Registration No.', c.vatNo || '—'],
      ...(c.ncrNo ? [['NCR Registration No.', c.ncrNo]] : []),
      ...(c.fspNo ? [['FSP License No.', c.fspNo]] : []),
      ['Financial Year End', c.finYearEnd || fmtDate(to)],
      ['Level of Assurance', c.assuranceLevel || 'Compilation Report'],
      ['Prepared By (Accountant)', `${c.accName || '—'} ${c.accDesignation ? '· ' + c.accDesignation : (c.accBody ? '(' + c.accBody + ')' : '')}`],
      ['Firm / Practice', `${c.accFirm || '—'} ${c.accNumber ? '· No. ' + c.accNumber : ''}`]
    ];

    return `
    <div class="afs-doc">

      <!-- PAGE 1: CLIENT INFORMATION / COVER PAGE -->
      <div class="afs-page afs-cover-page" style="page-break-after:always;break-after:page;background:#fff;color:#000;font-family:system-ui,'Segoe UI',Arial,sans-serif;font-size:12px;line-height:1.5;padding:10px 0">
        <div style="border-bottom:3px solid #0f172a;padding-bottom:14px;margin-bottom:18px">
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:.12em;color:#475569;font-weight:700">Annual Financial Statements</div>
          <h1 style="font-size:22px;font-weight:800;margin:4px 0;text-transform:uppercase">${esc(c.name || 'Organization Name')}</h1>
          ${c.regNo ? `<div style="font-size:12.5px;font-weight:600">(Registration number ${esc(c.regNo)})</div>` : ''}
          ${isSchool && c.emisNo ? `<div style="font-size:12.5px;font-weight:700;color:#00663f;margin-top:2px">EMIS Number: ${esc(c.emisNo)}</div>` : ''}
          <div style="font-size:13px;margin-top:6px">Financial Statements for the year ended <b>${esc(c.finYearEnd || fmtDate(to))}</b></div>
        </div>

        <div style="font-size:12px;font-weight:800;background:#f1f5f9;padding:6px 10px;border:1px solid #cbd5e1;margin-bottom:8px">CLIENT &amp; GENERAL INFORMATION</div>

        <table style="width:100%;border-collapse:collapse;font-size:12px">
          <tbody>
            ${clientInfoRows.map(([k, v]) => `
              <tr>
                <td style="padding:5px 8px;border:1px solid #cbd5e1;width:38%;font-weight:600;background:#fafcfb">${esc(k)}</td>
                <td style="padding:5px 8px;border:1px solid #cbd5e1">${esc(v)}</td>
              </tr>`).join('')}
          </tbody>
        </table>

        <div style="margin-top:18px;padding:12px 14px;border:1px solid #cbd5e1;border-radius:6px;font-size:11.5px;line-height:1.55">
          <b>Preparation &amp; Assurance Statement:</b><br>
          These financial statements were prepared by <b>${esc(c.accName || '—')}</b>
          ${c.accDesignation ? ', ' + esc(c.accDesignation) : (c.accBody ? ' (' + esc(c.accBody) + ')' : '')}
          ${c.accFirm ? '<br>Firm: ' + esc(c.accFirm) : ''}
          ${c.accNumber ? '<br>Practice / Membership No.: ' + esc(c.accNumber) : ''}
          ${c.accBasis ? '<br>Basis / Note: ' + esc(c.accBasis) : ''}
          <br>${esc(c.assuranceLevel || 'These financial statements have been prepared in accordance with IFRS for SMEs.')}
          <div style="margin-top:8px">
            <b>Signed at:</b> ${esc(c.accCity || '—')} &nbsp;·&nbsp;
            <b>Date:</b> ${esc(c.accReportDate || todayISO())}
            ${c.accSecretary ? ' &nbsp;·&nbsp; <b>Secretary:</b> ' + esc(c.accSecretary) : ''}
          </div>
        </div>
      </div>

      <!-- PAGE 2: STATEMENT OF FINANCIAL POSITION -->
      <div class="afs-page afs-break" style="page-break-before:always;break-before:page;background:#fff;color:#000;font-family:system-ui,'Segoe UI',Arial,sans-serif;font-size:12px;line-height:1.5;padding:10px 0">
        ${afsPageHeader(c, 'Statement of Financial Position')}
        <div style="font-size:12.5px;font-weight:700;margin:8px 0 6px">Statement of Financial Position as at ${esc(fmtDate(to))}</div>
        <table class="afs-table" style="width:100%;border-collapse:collapse;font-size:12px">
          <thead>
            <tr><th style="border-bottom:1.5px solid #000;padding:5px 6px;text-align:left;font-size:11px;text-transform:uppercase">Figures in Rand</th><th style="border-bottom:1.5px solid #000;padding:5px 6px;text-align:center;width:60px">Notes</th><th style="border-bottom:1.5px solid #000;padding:5px 6px;text-align:right;width:130px">${parseISO(to).getFullYear()}</th><th style="border-bottom:1.5px solid #000;padding:5px 6px;text-align:right;width:130px">${parseISO(pr.to).getFullYear()}</th></tr>
          </thead>
          <tbody>
            <tr><td colspan="4" style="padding-top:10px;font-weight:700">ASSETS</td></tr>
            <tr><td colspan="4" style="padding-top:6px;font-weight:700">Non-Current Assets</td></tr>
            <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Property, plant and equipment</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:center">2</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(ppeNbvCur)}</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(ppeNbvPrior)}</td></tr>
            <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Other non-current financial assets</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0"></td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(otherNCACur)}</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(otherNCACur)}</td></tr>
            <tr style="font-weight:600"><td style="padding:4px 6px;border-top:1px solid #94a3b8"></td><td style="padding:4px 6px;border-top:1px solid #94a3b8"></td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">${money(totalNonCurAssetsCur)}</td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">${money(ppeNbvPrior + otherNCACur)}</td></tr>

            <tr><td colspan="4" style="padding-top:10px;font-weight:700">Current Assets</td></tr>
            <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Trade and other receivables</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:center">3</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(tradeRecCur)}</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(tradeRecCur)}</td></tr>
            <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Inventory</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0"></td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(invCur)}</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(invCur)}</td></tr>
            <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Cash and cash equivalents</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:center">4</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(Math.max(0, cashCur))}</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(Math.max(0, cashPrior))}</td></tr>
            <tr style="font-weight:600"><td style="padding:4px 6px;border-top:1px solid #94a3b8"></td><td style="padding:4px 6px;border-top:1px solid #94a3b8"></td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">${money(totalCurAssetsCur)}</td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">${money(tradeRecCur + invCur + Math.max(0, cashPrior))}</td></tr>

            <tr style="font-weight:800"><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000">TOTAL ASSETS</td><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000"></td><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000;text-align:right">${money(totalAssetsCur)}</td><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000;text-align:right">${money(ppeNbvPrior + otherNCACur + tradeRecCur + invCur + Math.max(0, cashPrior))}</td></tr>

            <tr><td colspan="4" style="padding-top:10px;font-weight:700">EQUITY AND LIABILITIES</td></tr>
            <tr><td colspan="4" style="padding-top:6px;font-weight:700">${getTerm('equity')}</td></tr>
            <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">${getTerm('retained')}</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0"></td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(closingEquityCur)}</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(openingCurrentYear)}</td></tr>

            <tr><td colspan="4" style="padding-top:10px;font-weight:700">Liabilities</td></tr>
            <tr><td colspan="4" style="padding-top:6px;font-weight:700">Non-Current Liabilities</td></tr>
            <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Long-term loans</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:center">5</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(loansCur)}</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(loansCur)}</td></tr>
            <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Deferred tax liability</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0"></td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(defTaxCur)}</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(defTaxCur)}</td></tr>

            <tr><td colspan="4" style="padding-top:10px;font-weight:700">Current Liabilities</td></tr>
            <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Trade and other payables</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:center">6</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(tradePayCur)}</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(tradePayCur)}</td></tr>
            <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Bank overdraft</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:center">4</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${bankOverdraftCur ? money(bankOverdraftCur) : '-'}</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${cashPrior < 0 ? money(Math.abs(cashPrior)) : '-'}</td></tr>
            <tr style="font-weight:600"><td style="padding:4px 6px;border-top:1px solid #94a3b8"></td><td style="padding:4px 6px;border-top:1px solid #94a3b8"></td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">${money(tradePayCur + bankOverdraftCur)}</td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">${money(tradePayCur)}</td></tr>
            <tr style="font-weight:800"><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000">TOTAL EQUITY AND LIABILITIES</td><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000"></td><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000;text-align:right">${money(totalEquityAndLiabCur)}</td><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000;text-align:right">${money(openingCurrentYear + tradePayCur + loansCur + defTaxCur)}</td></tr>
          </tbody>
        </table>
      </div>

      <!-- PAGE 3: STATEMENT OF COMPREHENSIVE INCOME -->
      <div class="afs-page afs-break" style="page-break-before:always;break-before:page;background:#fff;color:#000;font-family:system-ui,'Segoe UI',Arial,sans-serif;font-size:12px;line-height:1.5;padding:10px 0">
        ${afsPageHeader(c, 'Statement of Comprehensive Income')}
        <table class="afs-table" style="width:100%;border-collapse:collapse;font-size:12px">
          <thead>
            <tr><th style="border-bottom:1.5px solid #000;padding:5px 6px;text-align:left;font-size:11px;text-transform:uppercase">Figures in Rand</th><th style="border-bottom:1.5px solid #000;padding:5px 6px;text-align:center;width:60px">Notes</th><th style="border-bottom:1.5px solid #000;padding:5px 6px;text-align:right;width:130px">${parseISO(to).getFullYear()}</th><th style="border-bottom:1.5px solid #000;padding:5px 6px;text-align:right;width:130px">${parseISO(pr.to).getFullYear()}</th></tr>
          </thead>
          <tbody>
            <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">${esc(revLabel)}</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:center">7</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(cur.revenue)}</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(prior.revenue)}</td></tr>
            <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Operating expenses</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:center">8</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">(${money(cur.spend)})</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">(${money(prior.spend)})</td></tr>
            <tr style="font-weight:600"><td style="padding:4px 6px;border-top:1px solid #94a3b8">Operating ${cur.surplus >= 0 ? 'surplus' : '(deficit)'}</td><td style="padding:4px 6px;border-top:1px solid #94a3b8"></td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">${money(cur.surplus)}</td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">${money(prior.surplus)}</td></tr>
            <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Investment revenue</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:center">9</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">-</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">-</td></tr>
            <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Finance costs</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0"></td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">-</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">-</td></tr>
            <tr style="font-weight:800"><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000">${isNonProfit ? 'Surplus / (Deficit) for the year' : 'Profit / (Loss) for the year'}</td><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000"></td><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000;text-align:right">${money(cur.surplus)}</td><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000;text-align:right">${money(prior.surplus)}</td></tr>
            <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Other comprehensive income</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0"></td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">-</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">-</td></tr>
            <tr style="font-weight:800"><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000">Total comprehensive ${cur.surplus >= 0 ? 'income' : 'loss'} for the year</td><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000"></td><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000;text-align:right">${money(cur.surplus)}</td><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000;text-align:right">${money(prior.surplus)}</td></tr>
          </tbody>
        </table>
      </div>

      <!-- PAGE 4: STATEMENT OF CHANGES IN EQUITY -->
      <div class="afs-page afs-break" style="page-break-before:always;break-before:page;background:#fff;color:#000;font-family:system-ui,'Segoe UI',Arial,sans-serif;font-size:12px;line-height:1.5;padding:10px 0">
        ${afsPageHeader(c, 'Statement of Changes in Equity')}
        <table class="afs-table" style="width:100%;border-collapse:collapse;font-size:12px">
          <thead>
            <tr><th style="border-bottom:1.5px solid #000;padding:5px 6px;text-align:left;font-size:11px;text-transform:uppercase">Figures in Rand</th><th style="border-bottom:1.5px solid #000;padding:5px 6px;text-align:right;width:150px">${getTerm('retained')}</th><th style="border-bottom:1.5px solid #000;padding:5px 6px;text-align:right;width:150px">Total ${getTerm('equity').toLowerCase()}</th></tr>
          </thead>
          <tbody>
            <tr style="font-weight:600"><td style="padding:4px 6px;border-top:1px solid #94a3b8">Balance at 01 July ${parseISO(pr.from).getFullYear() - 1}</td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">${money(openingPriorStart)}</td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">${money(openingPriorStart)}</td></tr>
            <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">${isNonProfit ? 'Surplus / (Deficit)' : 'Profit / (Loss)'} for the year</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(prior.surplus)}</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(prior.surplus)}</td></tr>
            <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Other comprehensive income</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">-</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">-</td></tr>
            <tr style="font-weight:600"><td style="padding:4px 6px;border-top:1px solid #94a3b8">Total comprehensive ${prior.surplus >= 0 ? 'income' : 'loss'} for the year</td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">${money(prior.surplus)}</td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">${money(prior.surplus)}</td></tr>
            <tr style="font-weight:800"><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000">Balance at 01 July ${parseISO(from).getFullYear()}</td><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000;text-align:right">${money(openingCurrentYear)}</td><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000;text-align:right">${money(openingCurrentYear)}</td></tr>
            <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">${isNonProfit ? 'Surplus / (Deficit)' : 'Profit / (Loss)'} for the year</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(cur.surplus)}</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(cur.surplus)}</td></tr>
            <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Other comprehensive income</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">-</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">-</td></tr>
            <tr style="font-weight:600"><td style="padding:4px 6px;border-top:1px solid #94a3b8">Total comprehensive ${cur.surplus >= 0 ? 'income' : 'loss'} for the year</td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">${money(cur.surplus)}</td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">${money(cur.surplus)}</td></tr>
            <tr style="font-weight:800"><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000">Balance at ${esc(fmtDate(to))}</td><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000;text-align:right">${money(closingEquityCur)}</td><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000;text-align:right">${money(closingEquityCur)}</td></tr>
          </tbody>
        </table>
      </div>

      <!-- PAGE 5: STATEMENT OF CASH FLOWS -->
      <div class="afs-page afs-break" style="page-break-before:always;break-before:page;background:#fff;color:#000;font-family:system-ui,'Segoe UI',Arial,sans-serif;font-size:12px;line-height:1.5;padding:10px 0">
        ${afsPageHeader(c, 'Statement of Cash Flows')}
        <table class="afs-table" style="width:100%;border-collapse:collapse;font-size:12px">
          <thead>
            <tr><th style="border-bottom:1.5px solid #000;padding:5px 6px;text-align:left;font-size:11px;text-transform:uppercase">Figures in Rand</th><th style="border-bottom:1.5px solid #000;padding:5px 6px;text-align:center;width:60px">Notes</th><th style="border-bottom:1.5px solid #000;padding:5px 6px;text-align:right;width:130px">${parseISO(to).getFullYear()}</th><th style="border-bottom:1.5px solid #000;padding:5px 6px;text-align:right;width:130px">${parseISO(pr.to).getFullYear()}</th></tr>
          </thead>
          <tbody>
            <tr><td colspan="4" style="padding-top:10px;font-weight:700">Cash flows from operating activities</td></tr>
            <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Cash generated from / (used in) operations</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0"></td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(cur.surplus)}</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(prior.surplus)}</td></tr>
            <tr style="font-weight:600"><td style="padding:4px 6px;border-top:1px solid #94a3b8">Net cash from operating activities</td><td style="padding:4px 6px;border-top:1px solid #94a3b8"></td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">${money(cur.surplus)}</td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">${money(prior.surplus)}</td></tr>
            <tr><td colspan="4" style="padding-top:10px;font-weight:700">Cash flows from investing activities</td></tr>
            <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Purchase of property, plant and equipment</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:center">2</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">(${money(assetPurchases)})</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">-</td></tr>
            <tr style="font-weight:600"><td style="padding:4px 6px;border-top:1px solid #94a3b8">Net cash from investing activities</td><td style="padding:4px 6px;border-top:1px solid #94a3b8"></td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">(${money(assetPurchases)})</td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">-</td></tr>
            <tr><td colspan="4" style="padding-top:10px;font-weight:700">Cash flows from financing activities</td></tr>
            <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Drawings / financing movements</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0"></td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">(${money(drawingsCur)})</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">-</td></tr>
            <tr style="font-weight:800"><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000">Total cash movement for the year</td><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000"></td><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000;text-align:right">${money(netCashMovement)}</td><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000;text-align:right">${money(prior.surplus)}</td></tr>
            <tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Cash at the beginning of the year</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0"></td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(cashPrior)}</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">${money(cashPrior - prior.surplus)}</td></tr>
            <tr style="font-weight:800"><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000">Total cash at end of the year</td><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000;text-align:center">4</td><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000;text-align:right">${money(cashCur)}</td><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000;text-align:right">${money(cashPrior)}</td></tr>
          </tbody>
        </table>
      </div>

      <!-- PAGE 6: ACCOUNTING POLICIES & NOTES -->
      <div class="afs-page afs-break" style="page-break-before:always;break-before:page;background:#fff;color:#000;font-family:system-ui,'Segoe UI',Arial,sans-serif;font-size:12px;line-height:1.5;padding:10px 0">
        ${afsPageHeader(c, 'Accounting Policies & Notes to the Financial Statements')}
        <div style="font-size:11.5px;line-height:1.6;margin-top:10px">
          <h4 style="margin:8px 0 4px">1. Basis of preparation</h4>
          <p>The financial statements have been prepared on a going concern basis in accordance with the International Financial Reporting Standard for Small and Medium-sized Entities (IFRS for SMEs). They are presented in South African Rands on the historical cost basis.</p>

          <h4 style="margin:8px 0 4px">1.1 Property, plant and equipment</h4>
          <p>Stated at cost less accumulated depreciation and impairment losses. Depreciation is provided on the straight-line basis over the estimated useful lives of the assets.</p>

          <h4 style="margin:8px 0 4px">1.2 Tax</h4>
          <p>${isSchool ? 'The school is exempt from income tax in terms of section 10(1)(qA) of the Income Tax Act.' : isNonProfit ? 'The entity is approved as a Public Benefit Organisation under section 30 of the Income Tax Act; receipts and accruals are exempt under section 10(1)(nC).' : 'Current tax is provided on taxable income at the prevailing statutory rate.'}</p>

          <h4 style="margin:10px 0 4px">2. Property, plant and equipment</h4>
          <table class="afs-table" style="width:100%;border-collapse:collapse;font-size:11px">
            <thead>
              <tr><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:left">Asset</th><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:right">Cost</th><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:right">Accumulated depreciation</th><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:right">Carrying value (NBV)</th></tr>
            </thead>
            <tbody>
              ${ppeRows}
              <tr style="font-weight:600"><td style="padding:4px 6px;border-top:1px solid #94a3b8">Total</td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">${money(ppeCostCur)}</td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">(${money(ppeAccumCur)})</td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">${money(ppeNbvCur)}</td></tr>
            </tbody>
          </table>

          <h4 style="margin:10px 0 4px">7. ${esc(revLabel)}</h4>
          <table class="afs-table" style="width:100%;border-collapse:collapse;font-size:11px">
            <tbody>
              ${revRows || '<tr><td style="padding:4px;color:#64748b">None recorded</td></tr>'}
              <tr style="font-weight:600"><td style="padding:4px 6px;border-top:1px solid #94a3b8">Total</td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">${money(cur.revenue)}</td></tr>
            </tbody>
          </table>

          <h4 style="margin:10px 0 4px">8. Operating expenses</h4>
          <table class="afs-table" style="width:100%;border-collapse:collapse;font-size:11px">
            <tbody>
              ${expRows || '<tr><td style="padding:4px;color:#64748b">None recorded</td></tr>'}
              <tr style="font-weight:600"><td style="padding:4px 6px;border-top:1px solid #94a3b8">Total operating expenses</td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">${money(cur.spend)}</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- PAGE 7: DETAILED INCOME STATEMENT -->
      <div class="afs-page afs-break" style="page-break-before:always;break-before:page;background:#fff;color:#000;font-family:system-ui,'Segoe UI',Arial,sans-serif;font-size:12px;line-height:1.5;padding:10px 0">
        ${afsPageHeader(c, 'Detailed Income Statement (Supplementary)')}
        <table class="afs-table" style="width:100%;border-collapse:collapse;font-size:11.5px;margin-top:10px">
          <thead>
            <tr><th style="border-bottom:1.5px solid #000;padding:5px 6px;text-align:left">Figures in Rand</th><th style="border-bottom:1.5px solid #000;padding:5px 6px;text-align:right;width:150px">${parseISO(to).getFullYear()}</th></tr>
          </thead>
          <tbody>
            <tr><td colspan="2" style="padding-top:10px;font-weight:700">INCOME</td></tr>
            ${revRows || '<tr><td colspan="2" style="color:#64748b">No income recorded</td></tr>'}
            <tr style="font-weight:600"><td style="padding:4px 6px;border-top:1px solid #94a3b8">Total Income</td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">${money(cur.revenue)}</td></tr>

            <tr><td colspan="2" style="padding-top:10px;font-weight:700">EXPENDITURE</td></tr>
            ${expRows || '<tr><td colspan="2" style="color:#64748b">No expenses recorded</td></tr>'}
            <tr style="font-weight:600"><td style="padding:4px 6px;border-top:1px solid #94a3b8">Total Expenditure</td><td style="padding:4px 6px;border-top:1px solid #94a3b8;text-align:right">${money(cur.spend)}</td></tr>

            <tr style="font-weight:800"><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000">NET ${cur.surplus >= 0 ? 'SURPLUS' : 'DEFICIT'} FOR THE PERIOD</td><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000;text-align:right">${money(cur.surplus)}</td></tr>
          </tbody>
        </table>
      </div>

    </div>`;
  }

  function renderReports(from, to) {
    if (!from || !to) {
      const r = getPeriodRange();
      from = r.from;
      to = r.to;
    }

    const pack = document.getElementById('afsPack');
    if (pack) pack.innerHTML = buildAfsHtml(from, to);

    const clCash = cashUpTo(to);
    const bankBal = num(state.company.bankBalance);
    const recEl = document.getElementById('stmtReconciliation');
    if (recEl) {
      recEl.innerHTML = `<table class="stmt">
        <tr><td>Cash per books (computed)</td><td class="r">${money(clCash)}</td></tr>
        <tr><td>Closing bank statement balance</td><td class="r">${money(bankBal)}</td></tr>
        <tr class="grand"><td>Difference (reconciling item)</td><td class="r">${money(bankBal - clCash)}</td></tr>
      </table>`;
    }
  }

  function renderTaxView(from, to) {
    const v = computeVat201(from, to);
    const inc = filterRange(state.incomes, from, to), exp = filterRange(state.expenses, from, to);
    const profit = sumAmt(inc) - sumAmt(exp);
    const tax = state.company.sbcEnabled ? saSbcTax(profit) : Math.max(0, profit) * (num(state.company.incomeTaxRate) || 27) / 100;
    if ($('#taxVat')) $('#taxVat').innerHTML = `<div class="sub-grid"><div><span class="k">VAT Rate</span><span class="v">${v.rate}%</span></div><div><span class="k">Output tax</span><span class="v">${money(v.outputTax)}</span></div><div><span class="k">Input tax</span><span class="v">${money(v.inputTax)}</span></div><div><span class="k">Net VAT</span><span class="v"><b>${money(v.vatPayable)}</b></span></div></div>`;
    if ($('#taxIncome')) $('#taxIncome').innerHTML = `<div class="sub-grid"><div><span class="k">Profit</span><span class="v">${money(profit)}</span></div><div><span class="k">Basis</span><span class="v">${state.company.sbcEnabled ? 'SBC Scale' : 'Flat ' + (state.company.incomeTaxRate || 27) + '%'}</span></div><div><span class="k">Estimated tax</span><span class="v"><b>${money(tax)}</b></span></div></div>`;
  }

  function renderEfiling(from, to) {
    const v = computeVat201(from, to), e = computeEmp201(from, to), p = computeIrp6(from, to);
    if (!from || !to) { const r = getPeriodRange(); from = r.from; to = r.to; }
    const profit = sumAmt(filterRange(state.incomes, from, to)) - sumAmt(filterRange(state.expenses, from, to));
    const itrTax = state.company.sbcEnabled ? saSbcTax(profit) : Math.max(0, profit) * (num(state.company.incomeTaxRate) || 27) / 100;

    if ($('#vat201Body')) $('#vat201Body').innerHTML = `<div class="sub-grid"><div><span class="k">Period</span><span class="v">${v.from} → ${v.to}</span></div><div><span class="k">VAT No</span><span class="v">${esc(v.refs.vatNo)}</span></div><div><span class="k">Output Tax</span><span class="v">${money(v.outputTax)}</span></div><div><span class="k">Input Tax</span><span class="v">${money(v.inputTax)}</span></div><div><span class="k">Net VAT Payable</span><span class="v"><b>${money(v.vatPayable)}</b></span></div></div>`;
    if ($('#emp201Body')) $('#emp201Body').innerHTML = `<div class="sub-grid"><div><span class="k">Period</span><span class="v">${e.from} → ${e.to}</span></div><div><span class="k">Employees</span><span class="v">${e.employeeCount}</span></div><div><span class="k">PAYE</span><span class="v">${money(e.paye)}</span></div><div><span class="k">UIF Total</span><span class="v">${money(e.uifEmployee + e.uifEmployer)}</span></div><div><span class="k">SDL</span><span class="v">${money(e.sdl)}</span></div><div><span class="k">Total Due</span><span class="v"><b>${money(e.total)}</b></span></div></div>`;
    if ($('#irp6Body')) $('#irp6Body').innerHTML = `<div class="sub-grid"><div><span class="k">Profit YTD</span><span class="v">${money(p.profit)}</span></div><div><span class="k">Annualised</span><span class="v">${money(p.annualised)}</span></div><div><span class="k">Est. Annual Tax</span><span class="v">${money(p.annualTax)}</span></div><div><span class="k">1st / 2nd Payment</span><span class="v">${money(p.firstPeriod)} / ${money(p.secondPeriod)}</span></div></div>`;
    if ($('#itr14Body')) $('#itr14Body').innerHTML = `<div class="sub-grid"><div><span class="k">Revenue</span><span class="v">${money(sumAmt(filterRange(state.incomes, from, to)))}</span></div><div><span class="k">Expenses</span><span class="v">${money(sumAmt(filterRange(state.expenses, from, to)))}</span></div><div><span class="k">Taxable Profit</span><span class="v">${money(profit)}</span></div><div><span class="k">Est. Tax</span><span class="v">${money(itrTax)}</span></div></div>`;
    renderFilingLog('#efilingFilings', {});
  }

  function renderLabour(from, to) {
    if (!from || !to) { const r = getPeriodRange(); from = r.from; to = r.to; }
    const u = computeUif(from, to), r = computeRoe();
    if ($('#labourKpis')) $('#labourKpis').innerHTML = `<div class="kpi"><div class="kpi-label">Employees</div><div class="kpi-value">${u.employeeCount}</div></div><div class="kpi"><div class="kpi-label">UIF Total</div><div class="kpi-value">${money0(u.totals.total)}</div></div><div class="kpi"><div class="kpi-label">Annual Earnings (ROE)</div><div class="kpi-value">${money0(r.totalEarnings)}</div></div>`;
    if ($('#uifBody')) $('#uifBody').innerHTML = `<div class="sub-grid"><div><span class="k">Employee 1%</span><span class="v">${money(u.totals.employee)}</span></div><div><span class="k">Employer 1%</span><span class="v">${money(u.totals.employer)}</span></div><div><span class="k">Total UIF</span><span class="v"><b>${money(u.totals.total)}</b></span></div></div>`;
    if ($('#roeBody')) $('#roeBody').innerHTML = `<div class="sub-grid"><div><span class="k">Tax Year</span><span class="v">${r.from} → ${r.to}</span></div><div><span class="k">Employees</span><span class="v">${money(r.employeeEarnings)}</span></div><div><span class="k">Directors</span><span class="v">${money(r.directorEarnings)}</span></div><div><span class="k">Total Earnings</span><span class="v"><b>${money(r.totalEarnings)}</b></span></div></div>`;

    const hasLgsNo = !!state.company.lgsNumber;
    const hasLgsDate = !!state.company.lgsExpiry;
    const lgsDays = hasLgsDate ? daysUntil(state.company.lgsExpiry) : null;
    let lgsOk = false;
    let lgsTitle = '⚠ Missing Letter of Good Standing';
    let lgsDetail = 'Enter your LGS number and expiry date above.';
    if (hasLgsNo && hasLgsDate) {
      if (lgsDays < 0) {
        lgsTitle = '⚠ Letter of Good Standing expired';
        lgsDetail = `${state.company.lgsNumber} — expired ${state.company.lgsExpiry}`;
      } else if (lgsDays <= 30) {
        lgsOk = true;
        lgsTitle = `⚠ LGS expires in ${lgsDays} day(s)`;
        lgsDetail = `${state.company.lgsNumber} — expires ${state.company.lgsExpiry}`;
      } else {
        lgsOk = true;
        lgsTitle = '✓ Letter of Good Standing valid';
        lgsDetail = `${state.company.lgsNumber} — expires ${state.company.lgsExpiry} (${lgsDays} days left)`;
      }
    } else if (hasLgsNo) {
      lgsTitle = '⚠ LGS expiry date missing';
      lgsDetail = `LGS ${state.company.lgsNumber} — add expiry date above.`;
    } else if (hasLgsDate) {
      lgsTitle = '⚠ LGS number missing';
      lgsDetail = `Expiry ${state.company.lgsExpiry} — add LGS number above.`;
    }
    if ($('#lgsStatus')) {
      $('#lgsStatus').innerHTML = `<div class="bs-check ${lgsOk && lgsDays > 30 ? 'ok' : 'warn'}"><div class="bs-check-row"><b>${esc(lgsTitle)}</b><span>${esc(lgsDetail)}</span></div></div>`;
    }
    renderFilingLog('#labourFilings', { filter: f => f.type === 'UIF' || f.type === 'COIDA-ROE', limit: 10, showKpis: false });
    renderRoePreview();
  }

  /* -------------------- COIDA W.As.8 -------------------- */
  function numberToWords(numValue) {
    const n = Math.round(numValue);
    if (n === 0) return 'Zero Rand';
    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
    const scales = ['', 'Thousand', 'Million', 'Billion'];
    let words = '';
    let i = 0;
    while (n > 0) {
      let chunk = n % 1000;
      if (chunk) {
        let chunkWords = '';
        if (chunk >= 100) { chunkWords += ones[Math.floor(chunk / 100)] + ' Hundred '; chunk %= 100; }
        if (chunk >= 20) { chunkWords += tens[Math.floor(chunk / 10)] + ' '; chunk %= 10; }
        if (chunk > 0) { chunkWords += ones[chunk] + ' '; }
        words = chunkWords + scales[i] + ' ' + words;
      }
      n = Math.floor(n / 1000);
      i++;
    }
    return words.trim() + ' Rand Only';
  }

  function buildRoeHtml() {
    const c = (state && state.company) || {};
    const coidaRef = c.coidaRef || '—';
    const lgsNo = c.lgsNumber || '—';
    const industry = c.industryCode || '—';

    const now = new Date();
    const year = now.getMonth() >= 2 ? now.getFullYear() : now.getFullYear() - 1;
    const assessmentYear = `${year}/${year + 1}`;
    const startDate = `01 March ${year}`;
    const endDate = `28 February ${year + 1}`;

    const emps = (state && state.employees) || [];
    const employees = emps.filter(e => !e.isDirector);
    const directors = emps.filter(e => e.isDirector);

    const CAP = 668000;
    let totalEmpEarnings = 0;
    let totalDirEarnings = 0;

    employees.forEach(e => { totalEmpEarnings += Math.min(num(e.gross) * 12, CAP); });
    directors.forEach(e => { totalDirEarnings += Math.min(num(e.gross) * 12, CAP); });

    const empMonthly = totalEmpEarnings / 12;
    const dirMonthly = totalDirEarnings / 12;
    const grandTotal = totalEmpEarnings + totalDirEarnings;
    const months = ['Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb'];

    const monthlyRows = months.map(m => `
      <tr>
        <td style="padding:4px 6px;border:1px solid #94a3b8;">${m}</td>
        <td style="padding:4px 6px;border:1px solid #94a3b8;text-align:right;">${employees.length}</td>
        <td style="padding:4px 6px;border:1px solid #94a3b8;text-align:right;">${money(empMonthly)}</td>
        <td style="padding:4px 6px;border:1px solid #94a3b8;text-align:right;">${directors.length}</td>
        <td style="padding:4px 6px;border:1px solid #94a3b8;text-align:right;">${money(dirMonthly)}</td>
      </tr>`).join('');

    return `
      <div style="font-family:Arial,Helvetica,sans-serif;color:#000;background:#fff;padding:10px;font-size:11px;line-height:1.4;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #000;padding-bottom:8px;margin-bottom:10px;">
          <div>
            <div style="font-size:15px;font-weight:800;">DEPARTMENT OF EMPLOYMENT AND LABOUR</div>
            <div style="font-size:12px;font-weight:700;">REPUBLIC OF SOUTH AFRICA</div>
            <div style="margin-top:6px;font-weight:700;">COIDA, 1993 (Act 130 of 1993) Section 82(1)</div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:16px;font-weight:800;">RETURN OF EARNINGS</div>
            <div style="font-size:13px;font-weight:700;">W.As. 8</div>
            <div style="margin-top:4px;">Assessment Period: <b>${startDate} – ${endDate}</b></div>
            <div>Date of Issue: <b>${todayISO()}</b></div>
          </div>
        </div>

        <table style="width:100%;border-collapse:collapse;margin-bottom:12px;font-size:11px;">
          <tbody>
            <tr>
              <td style="padding:4px 6px;border:1px solid #94a3b8;"><b>Reference / CA Number</b></td>
              <td style="padding:4px 6px;border:1px solid #94a3b8;">${esc(coidaRef)}</td>
              <td style="padding:4px 6px;border:1px solid #94a3b8;"><b>Industry Code</b></td>
              <td style="padding:4px 6px;border:1px solid #94a3b8;">${esc(industry)}</td>
            </tr>
            <tr>
              <td style="padding:4px 6px;border:1px solid #94a3b8;"><b>Letter of Good Standing</b></td>
              <td style="padding:4px 6px;border:1px solid #94a3b8;">${esc(lgsNo)}</td>
              <td style="padding:4px 6px;border:1px solid #94a3b8;"><b>LGS Expiry</b></td>
              <td style="padding:4px 6px;border:1px solid #94a3b8;">${esc(c.lgsExpiry || '—')}</td>
            </tr>
          </tbody>
        </table>

        <div style="font-weight:800;background:#e2e8f0;padding:5px 8px;border:1px solid #94a3b8;margin-bottom:6px;">PART 1: EMPLOYER PARTICULARS</div>
        <table style="width:100%;border-collapse:collapse;margin-bottom:12px;font-size:11px;">
          <tbody>
            <tr><td style="padding:4px 6px;border:1px solid #94a3b8;width:35%;"><b>1.1 Co/CC Registration name</b></td><td style="padding:4px 6px;border:1px solid #94a3b8;">${esc(c.name || '—')}</td></tr>
            <tr><td style="padding:4px 6px;border:1px solid #94a3b8;"><b>1.3 Co or CC number</b></td><td style="padding:4px 6px;border:1px solid #94a3b8;">${esc(c.regNo || '—')}</td></tr>
            <tr><td style="padding:4px 6px;border:1px solid #94a3b8;"><b>1.5 Unemployment Insurance no.</b></td><td style="padding:4px 6px;border:1px solid #94a3b8;">${esc(c.uifRegNo || c.uifRef || '—')}</td></tr>
            <tr><td style="padding:4px 6px;border:1px solid #94a3b8;"><b>1.6 / 1.7 Postal / Physical address</b></td><td style="padding:4px 6px;border:1px solid #94a3b8;">${esc(c.address || '—')}</td></tr>
            <tr><td style="padding:4px 6px;border:1px solid #94a3b8;"><b>1.8 Telephone number</b></td><td style="padding:4px 6px;border:1px solid #94a3b8;">${esc(c.phone || '—')}</td></tr>
            <tr><td style="padding:4px 6px;border:1px solid #94a3b8;"><b>1.11 E-Mail address</b></td><td style="padding:4px 6px;border:1px solid #94a3b8;">${esc(c.email || '—')}</td></tr>
            <tr><td style="padding:4px 6px;border:1px solid #94a3b8;"><b>1.12 Particulars of operation</b></td><td style="padding:4px 6px;border:1px solid #94a3b8;">${esc(c.industryCode || 'Business operations')}</td></tr>
            <tr><td style="padding:4px 6px;border:1px solid #94a3b8;"><b>1.13 Status of business</b></td><td style="padding:4px 6px;border:1px solid #94a3b8;">Ongoing</td></tr>
          </tbody>
        </table>

        <div style="font-weight:800;background:#e2e8f0;padding:5px 8px;border:1px solid #94a3b8;margin-bottom:6px;">PART 2: DECLARATION OF EARNINGS (${assessmentYear})</div>
        <p style="margin:0 0 6px;font-size:10.5px;">Maximum earnings per employee/director: <b>${money(CAP)}</b> per annum.</p>

        <table style="width:100%;border-collapse:collapse;font-size:11px;margin-bottom:10px;">
          <thead>
            <tr style="background:#f1f5f9;">
              <th style="padding:5px 6px;border:1px solid #94a3b8;text-align:left;">Month</th>
              <th style="padding:5px 6px;border:1px solid #94a3b8;">Employees (Count)</th>
              <th style="padding:5px 6px;border:1px solid #94a3b8;">Employees Earnings</th>
              <th style="padding:5px 6px;border:1px solid #94a3b8;">Directors (Count)</th>
              <th style="padding:5px 6px;border:1px solid #94a3b8;">Directors Earnings</th>
            </tr>
          </thead>
          <tbody>
            ${monthlyRows}
            <tr style="font-weight:800;background:#f8fafc;">
              <td style="padding:4px 6px;border:1px solid #94a3b8;">Total</td>
              <td style="padding:4px 6px;border:1px solid #94a3b8;text-align:right;">—</td>
              <td style="padding:4px 6px;border:1px solid #94a3b8;text-align:right;">${money(totalEmpEarnings)}</td>
              <td style="padding:4px 6px;border:1px solid #94a3b8;text-align:right;">—</td>
              <td style="padding:4px 6px;border:1px solid #94a3b8;text-align:right;">${money(totalDirEarnings)}</td>
            </tr>
          </tbody>
        </table>

        <table style="width:100%;border-collapse:collapse;font-size:11px;margin-bottom:10px;">
          <tbody>
            <tr>
              <td style="padding:6px;border:1px solid #94a3b8;width:45%;"><b>Grand Total of Earnings</b></td>
              <td style="padding:6px;border:1px solid #94a3b8;font-size:14px;font-weight:800;">${money(grandTotal)}</td>
            </tr>
            <tr>
              <td style="padding:6px;border:1px solid #94a3b8;"><b>State in words</b></td>
              <td style="padding:6px;border:1px solid #94a3b8;">${esc(numberToWords(grandTotal))}</td>
            </tr>
          </tbody>
        </table>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:10px;font-size:11px;">
          <div style="border:1px solid #94a3b8;padding:8px;">
            <div style="font-weight:800;margin-bottom:6px;">Declaration by Employer</div>
            <div>Name: ${esc(c.accName || c.name || '—')}</div>
            <div>Designation: Director / Owner</div>
            <div>Date: ${todayISO()}</div>
            <div>Telephone: ${esc(c.phone || '—')}</div>
            <div>Email: ${esc(c.email || '—')}</div>
          </div>
          <div style="border:1px solid #94a3b8;padding:8px;">
            <div style="font-weight:800;margin-bottom:6px;">Declaration by Agent / Payroll Administrator</div>
            <div>Name: ${esc(c.accName || '—')}</div>
            <div>Firm: ${esc(c.accFirm || '—')}</div>
            <div>Designation: ${esc(c.accDesignation || c.accBody || '—')} / ${esc(c.accNumber || '—')}</div>
            <div>Date: ${todayISO()}</div>
          </div>
        </div>

        <div style="margin-top:10px;font-size:9.5px;color:#475569;border-top:1px solid #94a3b8;padding-top:6px;">
          Submit online at <b>https://cfonline.labour.gov.za</b> or <b>www.labour.gov.za</b>.
        </div>
      </div>
    `;
  }

  function renderRoePreview() {
    const el = document.getElementById('roePreview');
    if (!el || !state) return;
    el.innerHTML = buildRoeHtml();
  }

  function printRoeDoc() {
    const html = buildRoeHtml();
    printHtml(`<div class="print-doc">${html}</div>`);
  }

  /* -------------------- SETTINGS, TEAM, AUDIT -------------------- */
  function renderSettings() {
    $$('[data-setting]').forEach(el => {
      const [root, key] = el.dataset.setting.split('.');
      const obj = state[root];
      if (!obj) return;
      if (document.activeElement === el) return;
      if (el.type === 'checkbox') el.checked = !!obj[key];
      else el.value = obj[key] ?? '';
    });

    loadAuditLogs();
    renderTeamTable();

    const sub = state.subscription;
    if ($('#subCard')) {
      if (sub) {
        const days = daysUntil(sub.end);
        $('#subCard').innerHTML = `<h3>Subscription</h3><div class="sub-grid">
          <div><span class="k">Plan</span><span class="v">${esc(sub.plan || 'annual')}</span></div>
          <div><span class="k">Ends</span><span class="v"><b>${esc(sub.end)}</b></span></div>
          <div><span class="k">Days left</span><span class="v">${days >= 0 ? days + ' day(s)' : 'Expired'}</span></div>
          <div><span class="k">Reference</span><span class="v">${esc(sub.reference || '—')}</span></div>
        </div>`;
      } else {
        $('#subCard').innerHTML = '<h3>Subscription</h3><p class="muted">Local demo / member workspace.</p>';
      }
    }
  }

  function renderAuditTableFromState() {
    const tb = document.querySelector('#tblAuditLog tbody');
    if (!tb) return;
    const log = state?.audit || [];
    tb.innerHTML = log.length
      ? log.map(x => `<tr>
          <td>${esc(new Date(x.ts).toLocaleString('en-GB'))}</td>
          <td><b>${esc(x.user || '—')}</b>${x.email ? `<div class="small">${esc(x.email)}</div>` : ''}${x.role ? `<div class="small">${esc(x.role)}</div>` : ''}</td>
          <td>${esc(x.action)}</td>
          <td>${esc(x.details || '')}</td>
        </tr>`).join('')
      : '<tr><td colspan="4" class="empty">No activity yet.</td></tr>';
  }

  async function loadAuditLogs() {
    const sb = await getSupabase();
    const wsId = state?.ownerId;
    if (sb && wsId && wsId !== 'local') {
      try {
        const { data, error } = await sb.from('audit_logs')
          .select('*')
          .eq('workspace_id', wsId)
          .order('created_at', { ascending: false })
          .limit(200);
        if (!error && Array.isArray(data)) {
          state.audit = data.map(r => ({
            id: r.id,
            ts: new Date(r.created_at).getTime(),
            user: r.actor_name || r.actor_email || 'User',
            email: r.actor_email || '',
            role: r.actor_role || '',
            action: r.action,
            details: r.details || ''
          }));
          renderAuditTableFromState();
          return;
        }
      } catch (e) { console.warn('audit load:', e); }
    }
    renderAuditTableFromState();
  }

  async function renderTeamTable() {
    const tbody = document.querySelector('#tblTeam tbody');
    if (!tbody) return;
    const sb = await getSupabase();
    if (!sb) { tbody.innerHTML = '<tr><td colspan="6" class="empty">Supabase not connected.</td></tr>'; return; }

    const { data: { user } } = await sb.auth.getUser();
    if (!user) { tbody.innerHTML = '<tr><td colspan="6" class="empty">Log in with Supabase to manage team.</td></tr>'; return; }

    const { data: members, error } = await sb.from('workspace_members')
      .select('*')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      tbody.innerHTML = `<tr><td colspan="6" class="empty">Could not load team: ${esc(error.message)}</td></tr>`;
      return;
    }

    const { data: logs } = await sb.from('audit_logs')
      .select('actor_id, actor_email, action')
      .eq('workspace_id', user.id);

    const counts = new Map();
    (logs || []).forEach(l => {
      if (l.action === 'member_login' || l.action === 'member_accepted') return;
      const key = (l.actor_id || l.actor_email || '').toLowerCase();
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    });

    tbody.innerHTML = (members || []).length
      ? members.map(m => {
          const isOnline = m.last_active_at && (Date.now() - new Date(m.last_active_at).getTime()) < 5 * 60 * 1000;
          const statusLabel = m.status === 'active' ? (isOnline ? 'active · online' : 'active') : m.status;
          const loginText = m.last_login_at
            ? fmtDate(m.last_login_at.slice(0, 10)) + ' ' + new Date(m.last_login_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
            : 'Never';
          const contribCount = counts.get((m.member_id || m.member_email || '').toLowerCase()) || 0;
          return `<tr>
            <td>${esc(m.member_email)}</td>
            <td><span class="pill">${esc(statusLabel)}</span></td>
            <td>${esc(ROLE_LABELS[m.role] || m.role || 'Team Member')}</td>
            <td>${esc(loginText)}</td>
            <td>${contribCount} action(s)</td>
            <td><button class="icon" data-member-del="${m.id}">✕</button></td>
          </tr>`;
        }).join('')
      : '<tr><td colspan="6" class="empty">No invitations yet.</td></tr>';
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

  /* -------------------- TEAM & INVITE FLOW -------------------- */
  function buildInviteEmail({ inviterName, inviterEmail, companyName, roleLabel, capabilities, invitedEmail, personalNote }) {
    const eInviter = esc(inviterName);
    const eInviterEmail = esc(inviterEmail);
    const eCompany = esc(companyName);
    const eRole = esc(roleLabel);
    const eInvited = esc(invitedEmail);
    const bullets = capabilities.map(c => `<li>${esc(c)}</li>`).join('');
    const note = personalNote
      ? `<div style="background:#fafcfb;border-left:3px solid #007a4d;padding:12px 16px;margin:20px 0;font-style:italic;color:#334155;font-size:13.5px">
           &ldquo;${esc(personalNote)}&rdquo;
           <div style="font-style:normal;font-size:12px;color:#94a3b8;margin-top:6px">— ${eInviter}</div>
         </div>`
      : '';

    return `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f1f5f9;padding:32px 16px;color:#0f172a">
      <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px -8px rgba(15,23,42,.15)">
        <div style="background:linear-gradient(135deg,#007a4d,#00663f);padding:24px 28px;color:#fff">
          <div style="font-size:22px;line-height:1;margin-bottom:10px">🦓</div>
          <div style="font-size:11px;letter-spacing:.14em;text-transform:uppercase;font-weight:700;opacity:.85">Viewport Accounting Tool</div>
          <div style="font-size:20px;font-weight:700;letter-spacing:-.02em;margin-top:6px">You've been invited to collaborate</div>
        </div>
        <div style="padding:28px;line-height:1.6;font-size:14.5px;color:#334155">
          <p style="margin:0 0 18px">
            <strong>${eInviter}</strong>
            (<a href="mailto:${eInviterEmail}" style="color:#007a4d;text-decoration:none">${eInviterEmail}</a>)
            has invited you to join the accounting workspace for
            <strong>${eCompany}</strong> as <strong>${eRole}</strong>.
          </p>

          <div style="text-align:center;margin:26px 0">
            <a href="${APP_URL}" style="display:inline-block;background:#007a4d;color:#fff;padding:14px 28px;border-radius:11px;text-decoration:none;font-weight:700;font-size:15px;box-shadow:0 6px 14px -6px rgba(0,122,77,.6)">
              Open Viewport Accounting →
            </a>
          </div>

          <div style="background:#f0fdf6;border:1px solid #bbf7d0;border-radius:10px;padding:14px 16px;margin:20px 0">
            <div style="font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;font-weight:700;color:#065f46;margin-bottom:6px">How to accept</div>
            <ol style="margin:0;padding-left:18px;font-size:13.5px;color:#065f46;line-height:1.7">
              <li>Click the button above to open the app.</li>
              <li>Sign in with <strong>Google using ${eInvited}</strong> — the invite is tied to that email.</li>
              <li>The invitation appears at the top of the workspace — click <strong>Accept</strong>.</li>
            </ol>
          </div>

          <p style="margin:0 0 10px;font-weight:600;color:#0f172a;font-size:13.5px">As ${eRole}, you'll have access to:</p>
          <ul style="margin:0 0 20px;padding-left:20px;font-size:13.5px;line-height:1.7;color:#475569">${bullets}</ul>

          ${note}

          <p style="margin:0 0 8px;font-size:13px;color:#64748b">Invited email: <strong style="color:#0f172a">${eInvited}</strong></p>
          <p style="margin:0;font-size:12.5px;color:#94a3b8;line-height:1.6">
            🔒 Secured by Supabase Auth — only the Google account matching
            <strong>${eInvited}</strong> can accept. All activity is recorded in the workspace audit trail.
          </p>
        </div>
        <div style="padding:16px 28px 22px;border-top:1px solid #eef2f7;font-size:12px;color:#94a3b8;line-height:1.6">
          This invitation remains active until accepted or revoked by the workspace owner.
          If you weren't expecting this email, you can safely ignore it.
        </div>
      </div>
    </div>`;
  }

  async function handleInviteSubmit(e) {
    e.preventDefault();
    const form = e.target;
    const fd = new FormData(form);
    const email = (fd.get('email') || '').trim().toLowerCase();
    const role = fd.get('role') || 'editor';
    const personalNote = (fd.get('note') || '').trim();

    if (!validEmail(email)) return alert('Enter a valid email address.');

    const sb = await getSupabase();
    if (!sb) return alert('Supabase is not connected.');

    const { data: { user } } = await sb.auth.getUser();
    if (!user) return alert('Log in with a Supabase account to invite.');

    if (email === (user.email || '').toLowerCase()) return alert('You cannot invite yourself.');

    const { error } = await sb.from('workspace_members').insert({
      owner_id: user.id,
      member_email: email,
      status: 'pending',
      role
    });
    if (error) {
      if (error.code === '23505') return alert('That email has already been invited.');
      return alert('Invite failed: ' + error.message);
    }

    if (!INVITE_MAIL_ENDPOINT || INVITE_MAIL_ENDPOINT.includes('PASTE_YOUR')) {
      console.warn('INVITE_MAIL_ENDPOINT is not configured');
      form.reset();
      await renderTeamTable();
      return alert(`Invite saved for ${email}, but email is not configured yet. Add your Google Apps Script URL at the top of js/app.js.`);
    }

    const inviterName = currentUser?.name || user.email || 'Someone';
    const inviterEmail = user.email || '';
    const companyName = state?.company?.name || 'the workspace';
    const roleLabel = ROLE_LABELS[role] || role;
    const capabilities = ROLE_CAPABILITIES[role] || ROLE_CAPABILITIES.editor;

    const html = buildInviteEmail({
      inviterName, inviterEmail, companyName, roleLabel,
      capabilities, invitedEmail: email, personalNote
    });
    const text = `${inviterName} (${inviterEmail}) invited you to collaborate on ${companyName} as ${roleLabel}. Open ${APP_URL} and sign in with Google as ${email} to accept.`;

    try {
      await fetch(INVITE_MAIL_ENDPOINT, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({
          email,
          subject: `${inviterName} invited you to ${companyName} — Viewport Accounting`,
          html, text,
          fromName: `${inviterName} via Viewport Accounting`,
          replyTo: inviterEmail
        })
      });
    } catch (err) {
      console.warn('Email send failed:', err);
    }

    form.reset();
    await renderTeamTable();
    alert(`Invitation sent to ${email}.\nThey can accept by signing in with Google as ${email} and clicking Accept in the banner.`);
  }

  async function handleMemberDelete(memberId) {
    if (!confirm('Remove this member / cancel invite?')) return;
    const sb = await getSupabase();
    if (!sb) return;
    await sb.from('workspace_members').delete().eq('id', memberId);
    await renderTeamTable();
  }

  async function handleInviteAccept(inviteId, ownerId) {
    const sb = await getSupabase();
    if (!sb) return;
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return;

    const nowIso = new Date().toISOString();
    const { error } = await sb.from('workspace_members')
      .update({
        status: 'active',
        member_id: user.id,
        accepted_at: nowIso,
        last_login_at: nowIso,
        last_active_at: nowIso
      })
      .eq('id', inviteId);

    if (error) { alert('Could not accept invite: ' + error.message); return; }

    alert('Invite accepted. Loading the shared workspace…');
    await loadWorkspace(user.id, ownerId);
    await enterApp();
    await recordActivity('member_accepted', `${currentUser?.name || user.email} accepted the invitation`);
    await recordActivity('member_login', `${currentUser?.name || user.email} signed in`);
    await renderTeamTable();
  }

  async function handleInviteDecline(inviteId) {
    const sb = await getSupabase();
    if (!sb) return;
    await sb.from('workspace_members')
      .update({ status: 'declined' })
      .eq('id', inviteId);
    await renderInviteBanner();
  }

  async function renderInviteBanner() {
    let banner = document.getElementById('inviteBanner');
    if (!banner) {
      const anchor = document.getElementById('planBanner');
      if (!anchor) return;
      anchor.insertAdjacentHTML('afterend', '<div id="inviteBanner" class="plan-banner"></div>');
      banner = document.getElementById('inviteBanner');
    }
    banner.className = 'plan-banner';
    banner.innerHTML = '';

    const sb = await getSupabase();
    if (!sb) return;
    const { data: { user } } = await sb.auth.getUser();
    if (!user?.email) return;

    const { data: invites } = await sb.from('workspace_members')
      .select('id, owner_id, role')
      .eq('status', 'pending')
      .ilike('member_email', user.email);

    if (!invites || !invites.length) {
      if (state?.isWorkspaceMember) {
        banner.className = 'plan-banner warn show';
        banner.innerHTML = `<div class="grow"><b>You're collaborating in ${esc(state.company.name || 'another workspace')}.</b> Edits here save to the workspace owner's books.</div>
          <button class="btn sm" id="btnSwitchOwn">Switch to my workspace</button>`;
        document.getElementById('btnSwitchOwn')?.addEventListener('click', switchToOwnWorkspace);
      }
      return;
    }

    const ownerIds = [...new Set(invites.map(i => i.owner_id))];
    const { data: profiles } = await sb.from('profiles')
      .select('id, company_name, full_name')
      .in('id', ownerIds);
    const names = new Map((profiles || []).map(p => [p.id, p.company_name || p.full_name || 'a workspace']));

    banner.className = 'plan-banner warn show';
    banner.innerHTML = invites.map(inv => `
      <div class="grow">
        <b>${esc(names.get(inv.owner_id) || 'A user')}</b> invited you to collaborate as <b>${esc(ROLE_LABELS[inv.role] || inv.role || 'Team Member')}</b>.
      </div>
      <button class="btn sm primary" data-invite-accept="${inv.id}" data-owner="${inv.owner_id}">Accept</button>
      <button class="btn sm" data-invite-decline="${inv.id}">Decline</button>
    `).join('<hr style="width:100%;border:none;border-top:1px solid #fde68a;margin:6px 0">');
  }

  async function switchToOwnWorkspace() {
    if (!currentUser) return;
    await loadWorkspace(currentUser.id, currentUser.id);
    await enterApp();
  }

  /* -------------------- WORKSPACE & REALTIME -------------------- */
  async function getActiveMembership(userId) {
    const sb = await getSupabase();
    if (!sb || !userId || userId === 'local') return null;
    const { data } = await sb.from('workspace_members')
      .select('owner_id, role')
      .eq('member_id', userId)
      .eq('status', 'active')
      .maybeSingle();
    return (data && data.owner_id !== userId) ? data : null;
  }

  async function loadWorkspace(authUserId, ownerId = null) {
    let targetOwnerId = ownerId;
    let membershipRole = null;
    if (!targetOwnerId) {
      const membership = await getActiveMembership(authUserId);
      targetOwnerId = membership ? membership.owner_id : authUserId;
      membershipRole = membership?.role || null;
    }
    const isMember = targetOwnerId !== authUserId;

    try {
      const saved = localStorage.getItem(cacheKey(targetOwnerId));
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.company) {
          state = parsed;
          state.ownerId = targetOwnerId;
          state.currentUserId = authUserId;
          state.isWorkspaceMember = isMember;
          state.memberRole = membershipRole;
          initRealtime(targetOwnerId);
          return;
        }
      }
    } catch {}

    const sb = await getSupabase();
    let profile = null, fin = null;
    if (sb && targetOwnerId !== 'local') {
      try {
        const r1 = await sb.from('profiles').select('*').eq('id', targetOwnerId).maybeSingle();
        profile = r1.data;
        const r2 = await sb.from('financial_data').select('*').eq('user_id', targetOwnerId).maybeSingle();
        fin = r2.data;
      } catch (e) { console.warn('DB load skipped:', e); }
    }

    state = emptyState();
    state.ownerId = targetOwnerId;
    state.currentUserId = authUserId;
    state.isWorkspaceMember = isMember;
    state.memberRole = membershipRole;

    if (profile) {
      state.company = { ...state.company, ...profileToCompany(profile) };
      if (profile.subscription_end) {
        state.subscription = {
          plan: 'annual',
          amount: profile.subscription_amount || PLAN_PRICE,
          start: profile.subscription_start,
          end: profile.subscription_end,
          reference: profile.subscription_reference || '—'
        };
      }
      state.paymentStatus = profile.payment_status || 'pending';
    }
    if (fin) {
      ['incomes', 'expenses', 'assets', 'invoices', 'quotes', 'bills', 'products',
       'employees', 'partners', 'suppliers', 'drawings', 'filings', 'audit']
        .forEach(k => { if (Array.isArray(fin[k])) state[k] = fin[k]; });
    } else if (!profile && !isMember) {
      state = seedState();
      state.ownerId = targetOwnerId;
      state.currentUserId = authUserId;
      state.isWorkspaceMember = false;
    }

    saveLocal();
    initRealtime(targetOwnerId);
  }

  function initRealtime(workspaceId) {
    if (realtimeChannel) { try { realtimeChannel.unsubscribe(); } catch {} realtimeChannel = null; }
    if (!workspaceId || workspaceId === 'local') return;
    getSupabase().then(sb => {
      if (!sb) return;
      try {
        realtimeChannel = sb.channel('ws-sync-' + workspaceId)
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'financial_data', filter: `user_id=eq.${workspaceId}` }, payload => {
            if (!payload.new) return;
            const n = payload.new;
            ['incomes', 'expenses', 'assets', 'invoices', 'quotes', 'bills', 'products',
             'employees', 'partners', 'suppliers', 'drawings', 'filings', 'audit']
              .forEach(k => { if (Array.isArray(n[k])) state[k] = n[k]; });
            renderAll();
          })
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'audit_logs', filter: `workspace_id=eq.${workspaceId}` }, payload => {
            const r = payload.new;
            if (!r) return;
            state.audit = state.audit || [];
            if (!state.audit.some(x => x.id === r.id)) {
              state.audit.unshift({
                id: r.id,
                ts: new Date(r.created_at).getTime(),
                user: r.actor_name || r.actor_email || 'User',
                email: r.actor_email || '',
                role: r.actor_role || '',
                action: r.action,
                details: r.details || ''
              });
              renderAuditTableFromState();
              renderTeamTable();
            }
          })
          .on('postgres_changes', { event: '*', schema: 'public', table: 'workspace_members', filter: `owner_id=eq.${workspaceId}` }, () => {
            renderTeamTable();
          })
          .subscribe();
      } catch (e) { console.warn('realtime:', e); }
    });
  }

  /* -------------------- PRINT & EXPORT HELPERS -------------------- */
  function csvEscape(v) { const s = String(v ?? ''); return /[,"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }
  function toCsv(headers, rows) { return [headers.join(','), ...rows.map(r => r.map(csvEscape).join(','))].join('\r\n'); }
  function downloadText(filename, text, mime = 'text/csv') {
    const blob = new Blob([text], { type: mime }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(a.href);
  }
  function downloadJson(filename, obj) { downloadText(filename, JSON.stringify(obj, null, 2), 'application/json'); }

  function printHtml(html) {
    const root = $('#print-root');
    if (!root) return;
    root.innerHTML = html;
    setTimeout(() => window.print(), 100);
  }

  function printReport() {
    const { from, to } = getPeriodRange();
    const html = (document.getElementById('afsPack')?.innerHTML || buildAfsHtml(from, to));
    printHtml(`<div class="print-doc">${html}</div>`);
  }

  function printPayslips() {
    const emps = state.employees || [];
    printHtml(`<div class="print-doc"><div class="ph"><div><div class="doc-title">Payslips</div><h1>${esc(state.company.name || '')}</h1></div><div class="meta">${todayISO()}</div></div><table><thead><tr><th>Employee</th><th class="r">Gross</th><th class="r">PAYE</th><th class="r">UIF</th><th class="r">Net</th></tr></thead><tbody>${emps.map(e => { const c = calcPayroll(e, emps); return `<tr><td>${esc(e.name)}</td><td class="r">${money(c.gross)}</td><td class="r">${money(c.paye)}</td><td class="r">${money(c.uif)}</td><td class="r">${money(c.net)}</td></tr>`; }).join('')}</tbody></table></div>`);
  }

  function printVat201() {
    const v = computeVat201();
    printHtml(`<div class="print-doc"><div class="ph"><div><div class="doc-title">VAT201 Return</div><h1>${esc(v.refs.name)}</h1></div><div class="meta">VAT: ${esc(v.refs.vatNo)}<br>${v.from} → ${v.to}</div></div><table><tbody><tr><td>1 Standard supplies</td><td class="r">${money(v.stdIn)}</td></tr><tr><td>2 Zero-rated</td><td class="r">${money(v.zeroIn)}</td></tr><tr><td>3 Exempt</td><td class="r">${money(v.exemptIn)}</td></tr><tr><td>5 Output tax</td><td class="r">${money(v.outputTax)}</td></tr><tr><td>9 Purchases</td><td class="r">${money(v.stdInExp)}</td></tr><tr><td>14 Input tax</td><td class="r">${money(v.inputTax)}</td></tr><tr class="tot"><td>15 VAT payable / (refundable)</td><td class="r">${money(v.vatPayable)}</td></tr></tbody></table></div>`);
  }

  function printEmp201() {
    const e = computeEmp201();
    printHtml(`<div class="print-doc"><div class="ph"><div><div class="doc-title">EMP201</div><h1>${esc(e.refs.name)}</h1></div><div class="meta">${e.from} → ${e.to}</div></div><table><tbody><tr><td>PAYE</td><td class="r">${money(e.paye)}</td></tr><tr><td>UIF</td><td class="r">${money(e.uifEmployee + e.uifEmployer)}</td></tr><tr><td>SDL</td><td class="r">${money(e.sdl)}</td></tr><tr class="tot"><td>Total</td><td class="r">${money(e.total)}</td></tr></tbody></table></div>`);
  }

  function printIRP6() {
    const p = computeIrp6();
    printHtml(`<div class="print-doc"><div class="ph"><div><div class="doc-title">IRP6 Provisional Tax</div><h1>${esc(p.refs.name)}</h1></div><div class="meta">${p.from} → ${p.to}</div></div><table><tbody><tr><td>Profit YTD</td><td class="r">${money(p.profit)}</td></tr><tr><td>Annualised</td><td class="r">${money(p.annualised)}</td></tr><tr class="tot"><td>Estimated tax</td><td class="r">${money(p.annualTax)}</td></tr></tbody></table></div>`);
  }

  function printUifDeclaration() {
    const u = computeUif();
    printHtml(`<div class="print-doc"><div class="ph"><div><div class="doc-title">UIF Declaration</div><h1>${esc(u.refs.name)}</h1></div><div class="meta">${u.from} → ${u.to}</div></div><table><tbody><tr><td>Employee 1%</td><td class="r">${money(u.totals.employee)}</td></tr><tr><td>Employer 1%</td><td class="r">${money(u.totals.employer)}</td></tr><tr class="tot"><td>Total</td><td class="r">${money(u.totals.total)}</td></tr></tbody></table></div>`);
  }

  function printFilingSummary() {
    const all = [...(state.filings || [])].sort((a, b) => (b.period || '').localeCompare(a.period || ''));
    printHtml(`<div class="print-doc"><div class="ph"><div><div class="doc-title">Filing Register</div><h1>${esc(state.company.name || '')}</h1></div><div class="meta">${todayISO()}</div></div><table><thead><tr><th>Type</th><th>Period</th><th>Due</th><th class="r">Amount</th><th>Status</th></tr></thead><tbody>${all.map(f => `<tr><td>${esc(f.type)}</td><td>${esc(f.period)}</td><td>${esc(f.dueDate)}</td><td class="r">${money(f.amount)}</td><td>${filingStatus(f)}</td></tr>`).join('')}</tbody></table></div>`);
  }

  /* -------------------- BANK IMPORT -------------------- */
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
    if ($('#mappingCard')) $('#mappingCard').classList.add('hidden');
    if ($('#uploadStep')) $('#uploadStep').classList.remove('hidden');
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
      const { error } = await sb.auth.resetPasswordForEmail(currentUser.email, { redirectTo: APP_URL });
      alert(error ? error.message : 'Password reset email sent.');
    } else alert('No cloud account connected.');
  }

  async function clearAuditLog() {
    if (!confirm('Clear the audit log?')) return;
    state.audit = [];
    const sb = await getSupabase();
    if (sb && state?.ownerId && state.ownerId !== 'local') {
      await sb.from('audit_logs').delete().eq('workspace_id', state.ownerId);
    }
    renderAuditTableFromState();
  }

  /* -------------------- AUTH & PAYWALL -------------------- */
  function isSubscriptionActive() {
    if (!state) return false;
    if (state.ownerId === 'local' || state.isWorkspaceMember) return true;
    if (state.paymentStatus === 'paid' && state.subscription?.end) {
      return parseISO(state.subscription.end) >= parseISO(todayISO());
    }
    return false;
  }

  async function refreshSubscriptionStatus() {
    const sb = await getSupabase();
    if (!sb || !currentUser?.id || currentUser.id === 'local') return;
    const ownerId = state?.ownerId && state.ownerId !== 'local' ? state.ownerId : currentUser.id;
    try {
      const { data } = await sb.from('profiles')
        .select('payment_status, subscription_start, subscription_end, subscription_amount, subscription_reference')
        .eq('id', ownerId)
        .maybeSingle();
      if (!data) return;
      state.paymentStatus = data.payment_status || 'pending';
      if (data.subscription_end) {
        state.subscription = {
          plan: 'annual',
          amount: data.subscription_amount || PLAN_PRICE,
          start: data.subscription_start,
          end: data.subscription_end,
          reference: data.subscription_reference || '—'
        };
      }
    } catch (e) { console.warn('refreshSubscriptionStatus:', e); }
  }

  function showLanding() {
    $('#boot').style.display = 'none';
    $('#site').style.display = '';
    $('#app').style.display = 'none';
    $('#landing').style.display = '';
    $('#auth').style.display = 'none';
    $('#payment-screen').style.display = 'none';
  }

  function showAuth(mode) {
    $('#boot').style.display = 'none';
    $('#site').style.display = '';
    $('#app').style.display = 'none';
    $('#landing').style.display = 'none';
    $('#auth').style.display = '';
    $('#payment-screen').style.display = 'none';
    const login = mode !== 'signup';
    $('#loginForm').classList.toggle('hidden', !login);
    $('#signupForm').classList.toggle('hidden', login);
    $('#authTitle').textContent = login ? 'Welcome back' : 'Create your account';
    $('#authSub').textContent = login ? 'Log in to your Viewport Accounting Tool workspace.' : 'R 4 850 once-off — 12 months of full premium access.';
    clearAlert();
  }

  function clearAlert() { const a = $('#authAlert'); if (a) a.classList.remove('show', 'ok'); }
  function alertAuth(msg, ok) {
    const a = $('#authAlert'); if (!a) return;
    a.classList.add('show'); a.classList.toggle('ok', !!ok);
    $('#authAlertIcon').textContent = ok ? '✓' : '⚠️';
    $('#authAlertText').textContent = msg;
  }
  function markBad(id, bad) { const f = document.getElementById(id); if (f) f.classList.toggle('bad', !!bad); }
  function updateUserChip() {
    if (!currentUser) return;
    if ($('#userName')) $('#userName').textContent = currentUser.name || currentUser.email || 'User';
    if ($('#userAvatar')) $('#userAvatar').textContent = initials(currentUser.name || currentUser.email);
  }

  async function enterApp() {
    $('#boot').style.display = 'none';
    $('#site').style.display = 'none';
    $('#app').style.display = 'none';
    $('#payment-screen').style.display = 'none';

    await refreshSubscriptionStatus();
    updateUserChip();

    if (!isSubscriptionActive()) {
      $('#payment-screen').style.display = 'flex';
      return;
    }

    $('#app').style.display = 'block';
    if (!state) state = emptyState();
    renderAll();
    await trackMemberPresence();
  }

  function enterDemoWorkspace() {
    if (!currentUser) currentUser = { id: 'local', email: 'demo@viewport.local', name: 'Demo User' };
    state = seedState();
    state.ownerId = 'local';
    state.currentUserId = currentUser.id;
    saveLocal();
    enterApp();
  }

  async function ensureProfileAndData(user) {
    const sb = await getSupabase();
    if (!sb || !user) return;
    const meta = user.user_metadata || {};
    try {
      const { data: prof } = await sb.from('profiles').select('id').eq('id', user.id).maybeSingle();
      if (!prof) {
        await sb.from('profiles').upsert({
          id: user.id,
          full_name: meta.full_name || meta.name || (user.email || '').split('@')[0],
          company_name: meta.company_name || 'My Organization',
          org_type: meta.org_type || 'company',
          payment_status: 'pending'
        });
      }
      const { data: fd } = await sb.from('financial_data').select('user_id').eq('user_id', user.id).maybeSingle();
      if (!fd) {
        await sb.from('financial_data').insert({
          user_id: user.id,
          incomes: [], expenses: [], assets: [], invoices: [], quotes: [], bills: [],
          products: [], employees: [], partners: [], suppliers: [], drawings: [],
          filings: [], audit: []
        });
      }
    } catch (e) { console.warn('ensureProfileAndData:', e); }
  }

  async function onSignedIn(user) {
    await ensureProfileAndData(user);
    currentUser = {
      id: user.id,
      email: user.email,
      name: user.user_metadata?.full_name || user.user_metadata?.name || (user.email || '').split('@')[0]
    };
    const membership = await getActiveMembership(user.id);
    const ownerId = membership ? membership.owner_id : user.id;
    await loadWorkspace(user.id, ownerId);
    await enterApp();
    renderInviteBanner();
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
      state = seedState(); state.ownerId = 'local'; state.currentUserId = 'local';
      enterApp(); return;
    }

    try {
      if (signup) {
        const name = f.name.value.trim(), biz = f.biz.value.trim(), orgType = f.orgType.value;
        if (pw !== f.password2.value) return alertAuth('Passwords do not match.');
        if (!f.terms.checked) return alertAuth('Please tick the terms checkbox.');
        const { data, error } = await sb.auth.signUp({
          email, password: pw,
          options: { data: { full_name: name, company_name: biz, org_type: orgType }, emailRedirectTo: APP_URL }
        });
        if (error) return alertAuth(error.message);
        if (data.user) {
          await ensureProfileAndData(data.user);
          await onSignedIn(data.user);
          if (biz) { state.company.name = biz; state.company.orgType = orgType; saveProfile(); }
          if (f.sample.checked) {
            const seed = seedState();
            Object.assign(state, {
              incomes: seed.incomes, expenses: seed.expenses, assets: seed.assets,
              invoices: seed.invoices, quotes: seed.quotes, bills: seed.bills,
              products: seed.products, employees: seed.employees, partners: seed.partners,
              suppliers: seed.suppliers, drawings: seed.drawings
            });
            saveState();
            renderAll();
          }
        } else {
          alertAuth('Check your email to confirm your account, then log in.', true);
        }
      } else {
        const { data, error } = await sb.auth.signInWithPassword({ email, password: pw });
        if (error) return alertAuth(error.message);
        await onSignedIn(data.user);
      }
    } catch (err) {
      console.error(err);
      alertAuth('Auth error: ' + err.message);
    }
  }

  async function signInWithGoogle() {
    const sb = await getSupabase();
    if (!sb) return alert('Supabase not connected.');
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: APP_URL, queryParams: { prompt: 'select_account' } }
    });
    if (error) alert('Google sign-in failed: ' + error.message);
  }

  async function doLogout() {
    try { const sb = await getSupabase(); if (sb) await sb.auth.signOut(); } catch {}
    currentUser = null; state = null;
    showLanding();
  }

  async function redirectToYoco(event) {
    const btn = event?.target;
    const orig = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Connecting to Yoco…'; }
    try {
      const sb = await getSupabase();
      if (!sb) throw new Error('Supabase is not connected.');
      const { data: { session } } = await sb.auth.getSession();
      if (!session?.access_token) throw new Error('Please log in first.');
      if (currentUser?.id === 'local') throw new Error('Sign in with a real account to pay.');
      const res = await fetch('https://maqcalckhcancgbwqzhh.supabase.co/functions/v1/yoco-create-checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
          'apikey': SUPABASE_ANON_KEY
        },
        body: JSON.stringify({ plan: 'annual' })
      });
      const out = await res.json();
      if (!res.ok || !out.redirectUrl) throw new Error(out.error || 'Could not start checkout.');
      window.location.href = out.redirectUrl;
    } catch (err) {
      console.error('Payment start failed:', err);
      alert('Could not start payment: ' + (err.message || err));
      if (btn) { btn.disabled = false; btn.textContent = orig; }
    }
  }

  /* -------------------- EVENTS & INIT -------------------- */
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
    $('#btnGoogleLogin')?.addEventListener('click', signInWithGoogle);
    $('#btnGoogleSignup')?.addEventListener('click', signInWithGoogle);
    $('#forgotLink')?.addEventListener('click', e => {
      e.preventDefault();
      const em = $('#lgEmail')?.value.trim();
      if (!validEmail(em)) return alertAuth('Enter your email above first.');
      getSupabase().then(sb => sb && sb.auth.resetPasswordForEmail(em, { redirectTo: APP_URL }));
      alertAuth('Reset link sent if account exists.', true);
    });

    $$('#tabs button').forEach(b => b.addEventListener('click', () => {
      $$('#tabs button').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      $$('.view').forEach(v => v.classList.remove('active'));
      $('#view-' + b.dataset.view)?.classList.add('active');
      if (b.dataset.view === 'settings') { loadAuditLogs(); renderTeamTable(); }
      if (b.dataset.view === 'labour') { renderRoePreview(); }
    }));

    $('#periodPreset')?.addEventListener('change', () => { syncPeriodInputs(); renderAll(); });
    $('#periodFrom')?.addEventListener('change', () => renderAll());
    $('#periodTo')?.addEventListener('change', () => renderAll());

    $('#btnPrint')?.addEventListener('click', printReport);
    $('#btnPrintAfs')?.addEventListener('click', printReport);
    $('#btnLogout')?.addEventListener('click', doLogout);

    $$('#granSeg button').forEach(b => b.addEventListener('click', () => {
      $$('#granSeg button').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      trackGran = b.dataset.gran;
      renderAll();
    }));

    $('#formIncome')?.addEventListener('submit', e => {
      e.preventDefault(); const fd = new FormData(e.target);
      const desc = fd.get('desc'), amt = num(fd.get('amount'));
      state.incomes.push({ id: uid(), date: fd.get('date'), desc, category: fd.get('category'), amount: amt, vatCode: fd.get('vatCode'), method: fd.get('method') });
      recordActivity('add_income', `${desc} — ${money(amt)}`);
      saveState(); e.target.reset(); e.target.date.value = todayISO(); renderAll();
    });

    $('#formExpense')?.addEventListener('submit', e => {
      e.preventDefault(); const fd = new FormData(e.target);
      const desc = fd.get('desc'), amt = num(fd.get('amount'));
      state.expenses.push({ id: uid(), date: fd.get('date'), desc, category: fd.get('category'), amount: amt, vatCode: fd.get('vatCode'), method: fd.get('method') });
      recordActivity('add_expense', `${desc} — ${money(amt)}`);
      saveState(); e.target.reset(); e.target.date.value = todayISO(); renderAll();
    });

    $('#formInvoice')?.addEventListener('submit', e => {
      e.preventDefault(); const fd = new FormData(e.target);
      const invNo = fd.get('invNo'), client = fd.get('client'), amt = num(fd.get('amount'));
      state.invoices.push({ id: uid(), invNo, client, date: fd.get('date'), dueDate: fd.get('dueDate'), amount: amt, paid: false });
      recordActivity('add_invoice', `${invNo} — ${client} — ${money(amt)}`);
      saveState(); e.target.reset(); renderAll();
    });

    $('#formQuote')?.addEventListener('submit', e => {
      e.preventDefault(); const fd = new FormData(e.target);
      const quoteNo = fd.get('quoteNo'), client = fd.get('client'), amt = num(fd.get('amount'));
      state.quotes.push({ id: uid(), quoteNo, client, date: fd.get('date'), dueDate: fd.get('dueDate'), amount: amt, status: 'open' });
      recordActivity('add_quote', `${quoteNo} — ${client} — ${money(amt)}`);
      saveState(); e.target.reset(); renderAll();
    });

    $('#formBill')?.addEventListener('submit', e => {
      e.preventDefault(); const fd = new FormData(e.target);
      const billNo = fd.get('billNo'), supplier = fd.get('supplier'), amt = num(fd.get('amount'));
      state.bills.push({ id: uid(), billNo, supplier, category: fd.get('category'), date: fd.get('date'), dueDate: fd.get('dueDate'), amount: amt, paid: false });
      recordActivity('add_bill', `${billNo} — ${supplier} — ${money(amt)}`);
      saveState(); e.target.reset(); renderAll();
    });

    $('#formAsset')?.addEventListener('submit', e => {
      e.preventDefault(); const fd = new FormData(e.target);
      const name = fd.get('name'), cost = num(fd.get('cost'));
      state.assets.push({ id: uid(), name, category: fd.get('category'), date: fd.get('date'), cost, life: num(fd.get('life')) || 5, salvage: num(fd.get('salvage')) });
      recordActivity('add_asset', `${name} — ${money(cost)}`);
      saveState(); e.target.reset(); e.target.date.value = todayISO(); renderAll();
    });

    $('#btnAddProduct')?.addEventListener('click', () => { state.products.push({ id: uid(), name: '', sku: '', qty: 0, cost: 0, price: 0 }); saveState(); renderAll(); });
    $('#btnAddEmp')?.addEventListener('click', () => { state.employees.push({ id: uid(), name: '', idNo: '', role: '', gross: 0, isDirector: false }); saveState(); renderAll(); });
    $('#btnAddPartner')?.addEventListener('click', () => { state.partners.push({ id: uid(), name: '', share: 0, contribution: 0, agreement: '' }); saveState(); renderAll(); });
    $('#btnAddSupplier')?.addEventListener('click', () => { state.suppliers.push({ id: uid(), name: '', category: '', contact: '', terms: '' }); saveState(); renderAll(); });
    $('#btnAddDrawing')?.addEventListener('click', () => { state.drawings.push({ id: uid(), partner: '', date: todayISO(), amount: 0, type: 'Drawing' }); saveState(); renderAll(); });

    $$('[data-setting]').forEach(el => {
      const handler = () => {
        const [root, key] = el.dataset.setting.split('.');
        state[root][key] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? num(el.value) : el.value;
        if (typeof saveProfile === 'function') saveProfile();
        saveState();
        if (root === 'company' && ['lgsNumber', 'lgsExpiry', 'coidaRef', 'industryCode', 'uifRegNo', 'paiaOfficer'].includes(key)) {
          renderLabour();
        }
      };
      el.addEventListener('input', handler);
      el.addEventListener('change', handler);
    });

    $('#btnClear')?.addEventListener('click', () => { if (!confirm('Clear all transactions?')) return; state = emptyState(); state.ownerId = 'local'; saveState(); renderAll(); });
    $('#btnDemo')?.addEventListener('click', () => { state = seedState(); saveState(); renderAll(); });

    $('#formInvite')?.addEventListener('submit', handleInviteSubmit);

    document.addEventListener('click', e => {
      const memberDel = e.target.closest('[data-member-del]');
      if (memberDel) { handleMemberDelete(memberDel.dataset.memberDel); return; }

      const invAcc = e.target.closest('[data-invite-accept]');
      if (invAcc) { handleInviteAccept(invAcc.dataset.inviteAccept, invAcc.dataset.owner); return; }

      const invDec = e.target.closest('[data-invite-decline]');
      if (invDec) { handleInviteDecline(invDec.dataset.inviteDecline); return; }

      const t = e.target.closest('[data-del-income],[data-del-expense],[data-del-inv],[data-paid-inv],[data-del-quote],[data-del-bill],[data-paid-bill],[data-del-asset],[data-del-product],[data-del-emp],[data-del-partner],[data-del-supplier],[data-del-drawing],[data-filing-pay],[data-filing-del],[data-filing-print]');
      if (!t) return;
      const d = t.dataset;
      if (d.delIncome) { state.incomes = state.incomes.filter(x => x.id !== d.delIncome); recordActivity('delete_income', `id ${d.delIncome}`); saveState(); renderAll(); }
      if (d.delExpense) { state.expenses = state.expenses.filter(x => x.id !== d.delExpense); recordActivity('delete_expense', `id ${d.delExpense}`); saveState(); renderAll(); }
      if (d.delInv) { state.invoices = state.invoices.filter(x => x.id !== d.delInv); recordActivity('delete_invoice', `id ${d.delInv}`); saveState(); renderAll(); }
      if (d.paidInv) { const x = state.invoices.find(x => x.id === d.paidInv); if (x) { x.paid = true; recordActivity('mark_invoice_paid', `${x.invNo} — ${money(x.amount)}`); saveState(); renderAll(); } }
      if (d.delQuote) { state.quotes = state.quotes.filter(x => x.id !== d.delQuote); recordActivity('delete_quote', `id ${d.delQuote}`); saveState(); renderAll(); }
      if (d.delBill) { state.bills = state.bills.filter(x => x.id !== d.delBill); recordActivity('delete_bill', `id ${d.delBill}`); saveState(); renderAll(); }
      if (d.paidBill) { const x = state.bills.find(x => x.id === d.paidBill); if (x) { x.paid = true; recordActivity('mark_bill_paid', `${x.billNo} — ${money(x.amount)}`); saveState(); renderAll(); } }
      if (d.delAsset) { state.assets = state.assets.filter(x => x.id !== d.delAsset); recordActivity('delete_asset', `id ${d.delAsset}`); saveState(); renderAll(); }
      if (d.delProduct) { state.products = state.products.filter(x => x.id !== d.delProduct); recordActivity('delete_product', `id ${d.delProduct}`); saveState(); renderAll(); }
      if (d.delEmp) { state.employees = state.employees.filter(x => x.id !== d.delEmp); recordActivity('delete_employee', `id ${d.delEmp}`); saveState(); renderAll(); }
      if (d.delPartner) { state.partners = state.partners.filter(x => x.id !== d.delPartner); recordActivity('delete_partner', `id ${d.delPartner}`); saveState(); renderAll(); }
      if (d.delSupplier) { state.suppliers = state.suppliers.filter(x => x.id !== d.delSupplier); recordActivity('delete_supplier', `id ${d.delSupplier}`); saveState(); renderAll(); }
      if (d.delDrawing) { state.drawings = state.drawings.filter(x => x.id !== d.delDrawing); recordActivity('delete_drawing', `id ${d.delDrawing}`); saveState(); renderAll(); }
      if (d.filingPay) {
        const f = state.filings.find(x => x.id === d.filingPay);
        if (f) { f.status = 'paid'; f.paidAt = todayISO(); f.paymentRef = prompt('Payment reference:', 'EF-' + uid()) || 'PAID'; saveState(); renderAll(); }
      }
      if (d.filingDel) { state.filings = state.filings.filter(x => x.id !== d.filingDel); saveState(); renderAll(); }
      if (d.filingPrint) {
        const f = state.filings.find(x => x.id === d.filingPrint);
        if (f) printHtml(`<div class="print-doc"><div class="ph"><div><div class="doc-title">Filing Receipt</div><h1>${esc(FILING_TYPES[f.type]?.label || f.type)}</h1></div><div class="meta">Period: ${esc(f.period)}<br>Due: ${esc(f.dueDate)}<br>Status: ${filingStatus(f)}</div></div><table><tbody><tr><td>Amount</td><td class="r">${money(f.amount)}</td></tr><tr><td>Reference</td><td class="r">${esc(f.paymentRef || f.reference || '—')}</td></tr></tbody></table></div>`);
      }
    });

    document.addEventListener('input', e => {
      const el = e.target;
      if (el.dataset.pfield) {
        const row = el.closest('[data-pid]'), p = state.products.find(x => x.id === row.dataset.pid);
        if (p) { p[el.dataset.pfield] = el.type === 'number' ? num(el.value) : el.value; recordActivity('edit_product', `${p.name || p.id} · ${el.dataset.pfield}`); saveState(); }
      }
      if (el.dataset.efield) {
        const row = el.closest('[data-eid]'), emp = state.employees.find(x => x.id === row.dataset.eid);
        if (emp) { emp[el.dataset.efield] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? num(el.value) : el.value; recordActivity('edit_employee', `${emp.name || emp.id} · ${el.dataset.efield}`); saveState(); }
      }
      if (el.dataset.partnerField) {
        const row = el.closest('[data-partner-id]'), p = state.partners.find(x => x.id === row.dataset.partnerId);
        if (p) { p[el.dataset.partnerField] = el.type === 'number' ? num(el.value) : el.value; saveState(); }
      }
      if (el.dataset.supplierField) {
        const row = el.closest('[data-supplier-id]'), s = state.suppliers.find(x => x.id === row.dataset.supplierId);
        if (s) { s[el.dataset.supplierField] = el.value; saveState(); }
      }
    });

    $('#btnVatCsv')?.addEventListener('click', () => { const v = computeVat201(); downloadText('vat201.csv', toCsv(['Field', 'Amount'], [['Output Tax', v.outputTax.toFixed(2)], ['Input Tax', v.inputTax.toFixed(2)], ['Payable', v.vatPayable.toFixed(2)]])); });
    $('#btnVatPrint')?.addEventListener('click', printVat201);
    $('#btnVatRecord')?.addEventListener('click', () => { const v = computeVat201(); state.filings.push({ id: uid(), type: 'VAT201', period: v.to, dueDate: FILING_TYPES.VAT201.due(v.to), amount: v.vatPayable, status: 'submitted', submittedAt: todayISO(), submittedBy: currentUser?.name || 'User' }); saveState(); renderAll(); });
    $('#btnEmpCsv')?.addEventListener('click', () => { const e = computeEmp201(); downloadText('emp201.csv', toCsv(['Employee', 'PAYE', 'UIF', 'SDL', 'Net'], e.employees.map(r => [r.name, r.paye.toFixed(2), r.uif.toFixed(2), r.sdl.toFixed(2), r.net.toFixed(2)]))); });
    $('#btnEmpPrint')?.addEventListener('click', printEmp201);
    $('#btnEmpRecord')?.addEventListener('click', () => { const e = computeEmp201(); state.filings.push({ id: uid(), type: 'EMP201', period: e.to, dueDate: FILING_TYPES.EMP201.due(e.to), amount: e.total, status: 'submitted', submittedAt: todayISO(), submittedBy: currentUser?.name || 'User' }); saveState(); renderAll(); });
    $('#btnIrpPrint')?.addEventListener('click', printIRP6);
    $('#btnIrpRecord')?.addEventListener('click', () => { const p = computeIrp6(); state.filings.push({ id: uid(), type: 'IRP6-1', period: p.to, dueDate: FILING_TYPES['IRP6-1'].due(p.to), amount: p.firstPeriod, status: 'submitted', submittedAt: todayISO(), submittedBy: currentUser?.name || 'User' }); saveState(); renderAll(); });
    $('#btnExportEfiling')?.addEventListener('click', () => downloadJson('efiling.json', { vat201: computeVat201(), emp201: computeEmp201(), irp6: computeIrp6() }));
    $('#btnAddFiling')?.addEventListener('click', () => { state.filings.push({ id: uid(), type: 'VAT201', period: todayISO(), dueDate: FILING_TYPES.VAT201.due(todayISO()), amount: 0, status: 'submitted', submittedAt: todayISO(), submittedBy: currentUser?.name || 'User' }); saveState(); renderAll(); });
    $('#btnExportFilings')?.addEventListener('click', () => downloadText('filings.csv', toCsv(['Type', 'Period', 'Due', 'Amount', 'Status'], (state.filings || []).map(f => [f.type, f.period, f.dueDate, f.amount, filingStatus(f)]))));
    $('#btnPrintFilings')?.addEventListener('click', printFilingSummary);

    $('#btnUifCsv')?.addEventListener('click', () => { const u = computeUif(); downloadText('uif.csv', toCsv(['Employee', 'Gross', 'Employee 1%', 'Employer 1%', 'Total'], u.employees.map(r => [r.name, r.gross.toFixed(2), r.employee.toFixed(2), r.employer.toFixed(2), r.total.toFixed(2)]))); });
    $('#btnUifPrint')?.addEventListener('click', printUifDeclaration);
    $('#btnUifRecord')?.addEventListener('click', () => { const u = computeUif(); state.filings.push({ id: uid(), type: 'UIF', period: u.to, dueDate: FILING_TYPES.UIF.due(u.to), amount: u.totals.total, status: 'submitted', submittedAt: todayISO(), submittedBy: currentUser?.name || 'User' }); saveState(); renderAll(); });
    $('#btnRoePrint')?.addEventListener('click', printRoeDoc);
    $('#btnPrintRoe')?.addEventListener('click', printRoeDoc);
    $('#btnRoeRecord')?.addEventListener('click', () => { const r = computeRoe(); state.filings.push({ id: uid(), type: 'COIDA-ROE', period: r.to, dueDate: FILING_TYPES['COIDA-ROE'].due(r.to), amount: r.totalEarnings, status: 'submitted', submittedAt: todayISO(), submittedBy: currentUser?.name || 'User' }); saveState(); renderAll(); });
    $('#btnExportLabour')?.addEventListener('click', () => downloadJson('labour.json', { uif: computeUif(), roe: computeRoe() }));

    $('#btnExportPartners')?.addEventListener('click', () => downloadText('partners.csv', toCsv(['Name', 'Share %', 'Contribution', 'Agreement'], (state.partners || []).map(p => [p.name, p.share, p.contribution, p.agreement]))));
    $('#btnExportSuppliers')?.addEventListener('click', () => downloadText('suppliers.csv', toCsv(['Name', 'Category', 'Contact', 'Terms'], (state.suppliers || []).map(s => [s.name, s.category, s.contact, s.terms]))));
    $('#btnExportAll')?.addEventListener('click', () => downloadJson('viewport-workbook.json', state));

    function tickClock() {
      const el = $('#liveClock'); if (!el) return;
      const now = new Date();
      el.innerHTML = `<span>${now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</span><span style="color:#007a4d">${now.toLocaleTimeString('en-GB')}</span>`;
    }
    tickClock(); setInterval(tickClock, 1000);

    const today = todayISO();
    ['#formIncome', '#formExpense', '#formInvoice', '#formAsset'].forEach(sel => { const f = $(sel); if (f && f.date) f.date.value = today; });
    const cats = ['Sales', 'Consulting', 'Design', 'Rent', 'Software', 'Travel', 'Utilities', 'Salaries', 'Marketing', 'Other'];
    ['#incomeCats', '#expenseCats', '#billCats', '#assetCats'].forEach(sel => {
      const s = $(sel); if (s && !s.options.length) s.innerHTML = cats.map(c => `<option value="${c}">${c}</option>`).join('');
    });
    if ($('#footYear')) $('#footYear').textContent = new Date().getFullYear();
  }

  /* -------------------- GLOBAL EXPOSES -------------------- */
  window.redirectToYoco = redirectToYoco;
  window.enterDemoWorkspace = enterDemoWorkspace;
  window.logout = doLogout;
  window.printPayslips = printPayslips;
  window.printVat201 = printVat201;
  window.printIRP6 = printIRP6;
  window.printEmp201 = printEmp201;
  window.printRoeDoc = printRoeDoc;
  window.handleCsvUpload = handleCsvUpload;
  window.processImport = processImport;
  window.cancelImport = cancelImport;
  window.clearAuditLog = clearAuditLog;
  window.updateProfile = updateProfile;
  window.sendPasswordReset = sendPasswordReset;

  /* -------------------- INIT -------------------- */
  function init() {
    bindEvents();
    syncPeriodInputs();
    showLanding();

    setTimeout(async () => {
      const sb = await getSupabase();
      if (!sb) return;

      try {
        const { data: { session } } = await sb.auth.getSession();
        if (session?.user) {
          await onSignedIn(session.user);
        }
      } catch (e) { console.warn('session restore:', e); }

      sb.auth.onAuthStateChange(async (event, session) => {
        if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN') {
          if (session?.user && !state) {
            await onSignedIn(session.user);
          }
        }
        if (event === 'SIGNED_OUT') showLanding();
      });

      const params = new URLSearchParams(location.search);
      const payResult = params.get('payment');
      if (payResult) {
        const pollFor = payResult === 'success' ? 20 : 0;
        for (let i = 0; i < pollFor; i++) {
          await refreshSubscriptionStatus();
          if (state?.paymentStatus === 'paid') break;
          await new Promise(r => setTimeout(r, 3000));
        }
        if (payResult === 'success' && state?.paymentStatus !== 'paid') {
          alert("Payment received — activating your account. Refresh in a moment if it doesn't unlock.");
        }
        if (payResult === 'cancelled') alert('Payment cancelled. You can try again from the paywall.');
        if (payResult === 'failed') alert('Payment failed. Please try a different card or contact support.');
        history.replaceState({}, '', location.pathname);
      }
    }, 100);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
