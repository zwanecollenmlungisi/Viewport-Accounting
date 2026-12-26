/* =====================================================================
   Viewport Accounting Tool — Complete Application Script (v4 Full)
   All features included · Zero external module splits · SA CoA · IFRS AFS
   ===================================================================== */
(function () {
  'use strict';

  /* -------------------- 1. CONFIG & CONSTANTS -------------------- */
  const SUPABASE_URL = 'https://maqcalckhcancgbwqzhh.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1hcWNhbGNraGNhbmNnYndxemhoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMxOTUzNzEsImV4cCI6MjEwODc3MTM3MX0.UhmmB3QOf4BS-SZ3hskA9cZtkkEQQsT7p9Kr1wowWAA';
  const PLAN_PRICE = 4850;
  const REMEMBER_KEY = 'sbz-remember';
  const NB = '\u00A0';

  // Replace with your deployed Google Apps Script Web App URL
  const INVITE_MAIL_ENDPOINT = 'https://script.google.com/macros/s/AKfycbwMtKCdlYLyQWoZ416BYoc6eVRxCLSqFtMLcxEvyimDbPxoFMGAUsKiVmmzYFyMDOfndw/exec';
  const APP_URL = window.location.origin + window.location.pathname.replace(/[^/]*$/, '');

  const SARS_EFILING_URL = 'https://efiling.sars.gov.za/LogonForm.aspx';
  const CF_ONLINE_URL = 'https://cfonline.labour.gov.za';
  const UFILING_URL = 'https://ufiling.labour.gov.za/uif/';

  const INCOME_CATS = ['Sales', 'Consulting', 'Design', 'School Fees', 'Donations & Grants', 'Investment Income', 'Rent Received', 'Other Income'];
  const EXPENSE_CATS = ['Rent', 'Utilities', 'Telephone & Internet', 'Software', 'Salaries & Wages', 'Bank Charges', 'Taxes & Statutory', 'Fuel & Travel', 'Travel', 'Supplies & Materials', 'Marketing', 'Insurance', 'Professional Fees', 'Repairs & Maintenance', 'Finance Costs', 'Depreciation', 'Other Expenses'];

  const CATEGORY_RULES = [
    { test: /(bank\s*(charge|fee)|service\s*fee|monthly\s*fee|card\s*fee|admin\s*fee|deposit\s*fee|immediate\s*payment\s*fee|cash\s*deposit\s*fee|maintenance\s*fee|overdraft\s*fee)/i, type: 'expense', category: 'Bank Charges' },
    { test: /(eskom|city\s*power|electricity|water|rates|municipal|prepaid\s*electric|load\s*shedding|joburg\s*water|sanicor)/i, type: 'expense', category: 'Utilities' },
    { test: /(telkom|vodacom|mtn|cell\s*c|rain|fibre|internet|airtime|data\s*bundle|vumatel|openserve|afrihost|webafrica)/i, type: 'expense', category: 'Telephone & Internet' },
    { test: /(sars|paye|uif|sdl|vat\s*payment|provisional\s*tax|company\s*tax|efiling)/i, type: 'expense', category: 'Taxes & Statutory' },
    { test: /(salary|salaries|wages|payroll|bonus|commission\s*paid)/i, type: 'expense', category: 'Salaries & Wages' },
    { test: /(engen|shell|sasol|total|bp|fuel|petrol|diesel|garage|caltex|astron)/i, type: 'expense', category: 'Fuel & Travel' },
    { test: /(uber|bolt|taxify|flight|airline|airways|hotel|accommodation|parking|e-toll|etoll|rental\s*car|gautrain)/i, type: 'expense', category: 'Travel' },
    { test: /(rent|lease|landlord|property|office\s*rent)/i, type: 'expense', category: 'Rent' },
    { test: /(takealot|makro|game|builders\s*warehouse|hardware|stationery|supplies|consumables|pna|incredible\s*connection|waltons)/i, type: 'expense', category: 'Supplies & Materials' },
    { test: /(advert|google\s*ads|facebook|meta|marketing|promotion|social\s*media|instagram|tiktok|canva)/i, type: 'expense', category: 'Marketing' },
    { test: /(insurance|assurance|santam|outsurance|old\s*mutual|hollard|miway|discovery\s*insure)/i, type: 'expense', category: 'Insurance' },
    { test: /(accountant|audit|bookkeep|saipa|saica|consulting\s*fee|legal\s*fee|attorney|cipc)/i, type: 'expense', category: 'Professional Fees' },
    { test: /(repair|maintenance|service\s*of|fix|plumber|electrician|handyman)/i, type: 'expense', category: 'Repairs & Maintenance' },
    { test: /(interest\s*paid|finance\s*cost|loan\s*repayment|instalment|wesbank|mfc)/i, type: 'expense', category: 'Finance Costs' },
    { test: /(aws|microsoft|google\s*workspace|zoom|slack|adobe|software|subscription|saas|xero|sage|pastel|openai)/i, type: 'expense', category: 'Software' },
    { test: /(school\s*fees|tuition|learner|parent\s*payment|fees\s*received|aftercare)/i, type: 'income', category: 'School Fees' },
    { test: /(donation|grant|funding|sponsor|subsidy|s18a|npo|lottery|department\s*of\s*education)/i, type: 'income', category: 'Donations & Grants' },
    { test: /(interest\s*received|investment\s*income|dividend|unit\s*trust|fixed\s*deposit)/i, type: 'income', category: 'Investment Income' },
    { test: /(rent\s*received|rental\s*income|tenant)/i, type: 'income', category: 'Rent Received' },
    { test: /(client|invoice|customer|sales|consulting|retainer|fee\s*received|payment\s*received|deposit\s*from\s*customer|pos\s*deposit|card\s*settlement|yoco|snapscan|payfast)/i, type: 'income', category: 'Sales' }
  ];

  function classifyTransaction(desc, amount) {
    const d = String(desc || '');
    for (let i = 0; i < CATEGORY_RULES.length; i++) {
      if (CATEGORY_RULES[i].test.test(d)) return { type: CATEGORY_RULES[i].type, category: CATEGORY_RULES[i].category };
    }
    if (amount < 0) return { type: 'expense', category: 'Other Expenses' };
    return { type: 'income', category: 'Other Income' };
  }

  const ROLE_LABELS = {
    accountant: 'Accountant / Tax Practitioner',
    bookkeeper: 'Bookkeeper',
    partner: 'Partner / Director',
    editor: 'Team Member',
    viewer: 'Viewer (read-only)'
  };

  const ROLE_CAPABILITIES = {
    accountant: ['Full access to transactions, payroll, asset register and IFRS for SMEs statements', 'Prepare VAT201, EMP201, IRP6 and ITR14 return worksheets', 'Manage filing ledger, payment reconciliation and penalty exposure', 'Export data to CSV and print A4 packs'],
    bookkeeper: ['Capture income/expenses and import bank statements', 'Manage invoices, quotes, bills and suppliers', 'Run payroll and generate EMP201 / UIF declarations'],
    partner: ['Review dashboard, tracking and financial statements', 'Approve invoices, bills and drawings', 'Monitor cash, tax exposure and filing status'],
    editor: ['Add and edit transactions, invoices and register entries', 'View all reports and dashboards'],
    viewer: ['Read-only access to dashboards, statements and reports']
  };
/* -------------------- 0. THEME SWITCHER -------------------- */
(function () {
  const THEME_KEY = 'viewport-theme';
  const root = document.documentElement;

  const ICONS = { light: '☀', dark: '☾', system: '◐' };
  const ORDER = ['system', 'light', 'dark'];   // click cycle

  function read() {
    try { return localStorage.getItem(THEME_KEY) || 'system'; }
    catch (e) { return 'system'; }
  }

  function apply(pref) {
    if (pref === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', pref);

    const btn = document.getElementById('themeToggle');
    if (btn) {
      btn.textContent = ICONS[pref] || '◐';
      btn.title = 'Theme: ' + pref + ' — click to change';
      btn.setAttribute('aria-label', 'Switch theme (currently ' + pref + ')');
    }
  }

  function save(pref) {
    try { localStorage.setItem(THEME_KEY, pref); } catch (e) {}
  }

  let current = read();
  apply(current);

  // Wire the button once the DOM is ready (top bar may not exist yet)
  document.addEventListener('DOMContentLoaded', function () {
    const btn = document.getElementById('themeToggle');
    apply(current);
    if (!btn) return;
    btn.addEventListener('click', function () {
      current = ORDER[(ORDER.indexOf(current) + 1) % ORDER.length];
      apply(current);
      save(current);
    });
  });

  // React to OS preference changes while in "system" mode
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  if (mq.addEventListener) {
    mq.addEventListener('change', function () {
      if (current === 'system') apply('system');
    });
  } else if (mq.addListener) {            // Safari < 14 fallback
    mq.addListener(function () {
      if (current === 'system') apply('system');
    });
  }
})();
  /* -------------------- 2. UTILITIES -------------------- */
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const uid = () => Math.random().toString(36).slice(2, 9);
  const num = v => { const n = typeof v === 'number' ? v : parseFloat(String(v || '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const parseISO = s => { const p = String(s || '').split('-').map(Number); return new Date(p[0] || 1970, (p[1] || 1) - 1, p[2] || 1); };
  const todayISO = () => iso(new Date());
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const validEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim());
  const fmtDate = s => s ? parseISO(s).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';
  const daysUntil = isoDate => Math.round((parseISO(isoDate) - parseISO(todayISO())) / 86400000);
  const addMonths = (isoStr, months) => { const d = parseISO(isoStr), t = new Date(d.getFullYear(), d.getMonth() + months, 1), last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate(); t.setDate(Math.min(d.getDate(), last)); return iso(t); };
  const initials = s => { const p = String(s || '').trim().split(/\s+/).filter(Boolean); if (!p.length) return 'U'; if (p.length === 1) return p[0].slice(0, 2).toUpperCase(); return (p[0][0] + p[p.length - 1][0]).toUpperCase(); };

  function grp(n, dp) {
    if (dp === undefined) dp = 2;
    const s = Math.abs(num(n)).toFixed(dp);
    const parts = s.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, NB);
    return parts[1] ? parts[0] + ',' + parts[1] : parts[0];
  }
  function money(n) { n = num(n); const cur = (state && state.company && state.company.currency) || 'R'; return (n < 0 ? '-' : '') + cur + NB + grp(n, 2); }
  function money0(n) { n = num(n); const cur = (state && state.company && state.company.currency) || 'R'; return (n < 0 ? '-' : '') + cur + NB + grp(n, 0); }
  function shortNum(n) { const a = Math.abs(n), s = n < 0 ? '-' : ''; if (a >= 1e6) return s + (a / 1e6).toFixed(1).replace('.', ',').replace(',0', '') + 'm'; if (a >= 1e3) return s + Math.round(a / 1e3) + 'k'; return s + Math.round(a); }
  function niceCeil(v) { if (v <= 0) return 1; const mag = Math.pow(10, Math.floor(Math.log10(v))), n = v / mag; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag; }
  function startOfWeek(d) { const day = (d.getDay() + 6) % 7; return new Date(d.getFullYear(), d.getMonth(), d.getDate() - day); }
  function isoWeekNum(d) { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), dn = (t.getUTCDay() + 6) % 7; t.setUTCDate(t.getUTCDate() - dn + 3); const ft = new Date(Date.UTC(t.getUTCFullYear(), 0, 4)), fn = (ft.getUTCDay() + 6) % 7; ft.setUTCDate(ft.getUTCDate() - fn + 3); return 1 + Math.round((t - ft) / (7 * 864e5)); }

  /* -------------------- 3. TAX & PAYROLL -------------------- */
  function saSbcTax(profit) {
    const p = Math.max(0, num(profit));
    if (p <= 95750) return 0;
    if (p <= 365000) return 0.07 * (p - 95750);
    if (p <= 550000) return 18847 + 0.21 * (p - 365000);
    return 57697 + 0.28 * (p - 550000);
  }
  function calcAnnualPaye(ag) {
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
  function calcPayroll(emp, employees) {
    const gross = num(emp.gross);
    const paye = calcAnnualPaye(gross * 12) / 12;
    const uifEmployee = Math.min(gross * 0.01, 177.12);
    const uifEmployer = uifEmployee;
    const totalAnnual = (employees || []).reduce((a, e) => a + num(e.gross) * 12, 0);
    const sdl = totalAnnual <= 500000 ? 0 : gross * 0.01;
    const net = gross - paye - uifEmployee;
    const ctc = gross + uifEmployer + sdl;
    return {
      gross: gross, paye: paye, uif: uifEmployee, uifEmployee: uifEmployee, uifEmployer: uifEmployer, sdl: sdl, net: net, ctc: ctc,
      annualGross: gross * 12, annualPaye: paye * 12, annualUif: uifEmployee * 12, annualSdl: sdl * 12, annualNet: net * 12, annualCtc: ctc * 12
    };
  }
  function getTerm(key) {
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
  function vatSplit(amount, code, ratePct, inclusive) {
    amount = num(amount); ratePct = num(ratePct) || 15;
    if (code !== 'std' || ratePct <= 0) return { net: amount, vat: 0, gross: amount };
    if (inclusive) { const net = amount / (1 + ratePct / 100); return { net: net, vat: amount - net, gross: amount }; }
    const vat = amount * ratePct / 100;
    return { net: amount, vat: vat, gross: amount + vat };
  }
  function assetDepreciation(a, asOf) {
    const cost = num(a.cost), life = Math.max(1, num(a.life) || 5), salvage = num(a.salvage);
    if (!a.date || !asOf || asOf < a.date) return { years: 0, annual: 0, accum: 0, nbv: cost };
    const years = Math.max(0, (parseISO(asOf) - parseISO(a.date)) / (365.25 * 864e5));
    const annual = (cost - salvage) / life;
    const accum = Math.min(cost - salvage, annual * Math.min(years, life));
    return { years: years, annual: annual, accum: accum, nbv: cost - accum };
  }

  /* -------------------- 4. STATE -------------------- */
  let state = null;
  let currentUser = null;
  let saveTimer = null;
  let profileSaveTimer = null;
  let supabaseClient = null;
  let realtimeChannel = null;
  let trackGran = 'daily';
  let importRows = [];
  let importHeaders = [];

  function emptyState() {
    return {
      ownerId: null, currentUserId: null, isWorkspaceMember: false, memberRole: null, paymentStatus: 'pending', subscription: null,
      incomes: [], expenses: [], assets: [], invoices: [], quotes: [], bills: [],
      products: [], employees: [], partners: [], suppliers: [], drawings: [],
      filings: [], audit: [],
      company: {
        name: '', regNo: '', address: '', taxId: '', vatNo: '', phone: '', email: '',
        currency: 'R', incomeTaxRate: 27, vatRate: 15, vatEnabled: false, vatInclusive: false, sbcEnabled: true,
        orgType: 'company', ncrNo: '', fspNo: '',
        accName: '', accDesignation: '', accFirm: '', accBody: 'SAIPA', accNumber: '',
        accReportType: 'Compilation Report', accOpinion: '', accBasis: '', accCity: '', accReportDate: '', accSecretary: '', lockDate: '',
        openingCash: 0, bankBalance: 0, openingRetainedEarnings: 0, inventory: 0,
        tradeReceivables: 0, tradePayables: 0, longTermLoans: 0, otherNonCurrentAssets: 0, deferredTax: 0,
        sarsProfile: '', payeRef: '', uifRef: '', sdlRef: '', coidaRef: '', industryCode: '',
        lgsNumber: '', lgsExpiry: '', uifRegNo: '', paiaOfficer: '',
        emisNo: '', npoNo: '', natureOfBusiness: '', directors: '',
        country: 'South Africa',
        assuranceLevel: 'These financial statements have been independently compiled in accordance with IFRS for SMEs.',
        finYearEnd: '28 February',
        sarsPenaltyPct: 10, sarsInterestPct: 11.75,
        uifPenaltyPct: 10, uifInterestPct: 11.75,
        coidaPenaltyPct: 0, coidaInterestPct: 11.75,
        bankName: '', bankAccountName: '', bankAccountNo: '', bankBranchCode: '', bankBranchName: ''
      }
    };
  }

  function seedState() {
    const s = emptyState(), y = new Date().getFullYear(), m = String(new Date().getMonth() + 1).padStart(2, '0');
    s.ownerId = 'local'; s.paymentStatus = 'paid';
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
    s.company.bankName = 'FNB';
    s.company.bankAccountName = 'Acme Studio (Pty) Ltd';
    s.company.bankAccountNo = '62800123456';
    s.company.bankBranchCode = '250655';
    s.company.bankBranchName = 'Sandton';
    s.incomes = [
      { id: uid(), date: y + '-' + m + '-05', desc: 'Monthly retainer — Client A', category: 'Consulting', amount: 45000, vatCode: 'std', method: 'EFT' },
      { id: uid(), date: y + '-' + m + '-12', desc: 'Website build', category: 'Design', amount: 28500, vatCode: 'std', method: 'EFT' }
    ];
    s.expenses = [
      { id: uid(), date: y + '-' + m + '-03', desc: 'Office rent', category: 'Rent', amount: 12000, vatCode: 'std', method: 'Debit order' },
      { id: uid(), date: y + '-' + m + '-08', desc: 'Bank service fee', category: 'Bank Charges', amount: 250, vatCode: 'exempt', method: 'Debit order' }
    ];
    s.employees = [
      { id: uid(), name: 'Thabo Mokoena', idNo: '9001015800081', role: 'Developer', gross: 28000, isDirector: false },
      { id: uid(), name: 'Lerato Ndlovu', idNo: '9205120084082', role: 'Designer', gross: 22000, isDirector: false }
    ];
    s.assets = [{ id: uid(), name: 'MacBook Pro', category: 'Equipment', date: y + '-01-15', cost: 32000, life: 3, salvage: 2000 }];
    s.invoices = [
      { id: uid(), invNo: 'INV-001', client: 'Client A', date: y + '-' + m + '-05', dueDate: y + '-' + m + '-19', amount: 45000, paid: true },
      { id: uid(), invNo: 'INV-002', client: 'Client B', date: y + '-' + m + '-14', dueDate: y + '-' + m + '-28', amount: 28500, paid: false }
    ];
    s.quotes = [{ id: uid(), quoteNo: 'QT-001', client: 'Prospect Co', date: y + '-' + m + '-10', dueDate: y + '-' + m + '-25', amount: 15000, status: 'open' }];
    s.bills = [{ id: uid(), billNo: 'SUP-101', supplier: 'Landlord', category: 'Rent', date: y + '-' + m + '-03', dueDate: y + '-' + m + '-07', amount: 12000, paid: true }];
    s.products = [{ id: uid(), name: 'Starter Package', sku: 'PKG-01', qty: 10, cost: 500, price: 1500 }];
    s.partners = [{ id: uid(), name: 'Thabo Mokoena', share: 60, contribution: 50000, agreement: 'Founders Agreement' }];
    s.suppliers = [{ id: uid(), name: 'AWS Cloud', category: 'Hosting', contact: 'billing@aws.com', terms: '30 days' }];
    return s;
  }

  function profileToCompany(p) {
    p = p || {};
    return {
      name: p.company_name || '', regNo: p.company_reg_no || '', address: p.company_address || '',
      taxId: p.tax_id || '', vatNo: p.vat_no || '', phone: p.phone || '', email: p.email || '',
      currency: p.currency || 'R', incomeTaxRate: num(p.income_tax_rate) || 27, vatRate: num(p.vat_rate) || 15,
      vatEnabled: !!p.vat_enabled, vatInclusive: !!p.vat_inclusive, sbcEnabled: p.sbc_enabled !== false,
      orgType: p.org_type || 'company', ncrNo: p.ncr_no || '', fspNo: p.fsp_no || '',
      accName: p.acc_name || '', accDesignation: p.acc_designation || '', accFirm: p.acc_firm || '',
      accBody: p.acc_body || 'SAIPA', accNumber: p.acc_number || '', accReportType: p.acc_report_type || 'Compilation Report',
      accOpinion: p.acc_opinion || '', accBasis: p.acc_basis || '', accCity: p.acc_city || '',
      accReportDate: p.acc_report_date || '', accSecretary: p.acc_secretary || '', lockDate: p.lock_date || '',
      openingCash: num(p.opening_cash), bankBalance: num(p.bank_balance), openingRetainedEarnings: num(p.opening_retained_earnings),
      inventory: num(p.inventory), tradeReceivables: num(p.trade_receivables), tradePayables: num(p.trade_payables),
      longTermLoans: num(p.long_term_loans), otherNonCurrentAssets: num(p.other_non_current_assets), deferredTax: num(p.deferred_tax),
      sarsProfile: p.sars_profile || '', payeRef: p.paye_ref || '', uifRef: p.uif_ref || '', sdlRef: p.sdl_ref || '',
      coidaRef: p.coida_ref || '', industryCode: p.industry_code || '', lgsNumber: p.lgs_number || '',
      lgsExpiry: p.lgs_expiry || '', uifRegNo: p.uif_reg_no || '', paiaOfficer: p.paia_officer || '',
      emisNo: p.emis_no || '', npoNo: p.npo_no || '', natureOfBusiness: p.nature_of_business || '', directors: p.directors || '',
      country: p.country || 'South Africa',
      assuranceLevel: p.assurance_level || 'These financial statements have been independently compiled in accordance with IFRS for SMEs.',
      finYearEnd: p.fin_year_end || '28 February',
      sarsPenaltyPct: p.sars_penalty_pct != null ? p.sars_penalty_pct : 10,
      sarsInterestPct: p.sars_interest_pct != null ? p.sars_interest_pct : 11.75,
      uifPenaltyPct: p.uif_penalty_pct != null ? p.uif_penalty_pct : 10,
      uifInterestPct: p.uif_interest_pct != null ? p.uif_interest_pct : 11.75,
      coidaPenaltyPct: p.coida_penalty_pct != null ? p.coida_penalty_pct : 0,
      coidaInterestPct: p.coida_interest_pct != null ? p.coida_interest_pct : 11.75,
      bankName: p.bank_name || '', bankAccountName: p.bank_account_name || '',
      bankAccountNo: p.bank_account_no || '', bankBranchCode: p.bank_branch_code || '', bankBranchName: p.bank_branch_name || ''
    };
  }

  function companyToProfilePatch(c) {
    return {
      company_name: c.name, company_reg_no: c.regNo, company_address: c.address,
      tax_id: c.taxId, vat_no: c.vatNo, phone: c.phone, email: c.email, currency: c.currency,
      income_tax_rate: c.incomeTaxRate, vat_rate: c.vatRate, vat_enabled: c.vatEnabled,
      vat_inclusive: c.vatInclusive, sbc_enabled: c.sbcEnabled, org_type: c.orgType,
      ncr_no: c.ncrNo, fsp_no: c.fspNo, acc_name: c.accName, acc_designation: c.accDesignation,
      acc_firm: c.accFirm, acc_body: c.accBody, acc_number: c.accNumber,
      acc_report_type: c.accReportType, acc_opinion: c.accOpinion, acc_basis: c.accBasis,
      acc_city: c.accCity, acc_report_date: c.accReportDate || null, acc_secretary: c.accSecretary,
      lock_date: c.lockDate || null, opening_cash: c.openingCash, bank_balance: c.bankBalance,
      opening_retained_earnings: c.openingRetainedEarnings, inventory: c.inventory,
      trade_receivables: c.tradeReceivables, trade_payables: c.tradePayables,
      long_term_loans: c.longTermLoans, other_non_current_assets: c.otherNonCurrentAssets,
      deferred_tax: c.deferredTax, sars_profile: c.sarsProfile, paye_ref: c.payeRef,
      uif_ref: c.uifRef, sdl_ref: c.sdlRef, coida_ref: c.coidaRef, industry_code: c.industryCode,
      lgs_number: c.lgsNumber, lgs_expiry: c.lgsExpiry || null, uif_reg_no: c.uifRegNo,
      paia_officer: c.paiaOfficer, emis_no: c.emisNo || null, npo_no: c.npoNo || null,
      nature_of_business: c.natureOfBusiness || null, directors: c.directors || null,
      country: c.country || 'South Africa', assurance_level: c.assuranceLevel || null,
      fin_year_end: c.finYearEnd || '28 February', sars_penalty_pct: c.sarsPenaltyPct,
      sars_interest_pct: c.sarsInterestPct, uif_penalty_pct: c.uifPenaltyPct,
      uif_interest_pct: c.uifInterestPct, coida_penalty_pct: c.coidaPenaltyPct,
      coida_interest_pct: c.coidaInterestPct, bank_name: c.bankName || null,
      bank_account_name: c.bankAccountName || null, bank_account_no: c.bankAccountNo || null,
      bank_branch_code: c.bankBranchCode || null, bank_branch_name: c.bankBranchName || null
    };
  }

  /* -------------------- 5. SUPABASE & PERSISTENCE -------------------- */
  async function getSupabase() {
    if (supabaseClient) return supabaseClient;
    if (!window.supabase || !window.supabase.createClient) return null;
    const dualStorage = {
      getItem: function (k) { try { return localStorage.getItem(k) || sessionStorage.getItem(k); } catch (e) { return null; } },
      setItem: function (k, v) {
        try {
          if (localStorage.getItem(REMEMBER_KEY) === 'false') { sessionStorage.setItem(k, v); localStorage.removeItem(k); }
          else { localStorage.setItem(k, v); sessionStorage.removeItem(k); }
        } catch (e) {}
      },
      removeItem: function (k) { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch (e) {} }
    };
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { storage: dualStorage, storageKey: 'sbz-auth', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' }
    });
    return supabaseClient;
  }

  function cacheKey(ownerId) { return 'viewport_state_v1_' + (ownerId || 'local'); }
  function saveLocal() { try { localStorage.setItem(cacheKey(state.ownerId), JSON.stringify(state)); } catch (e) {} }

  function saveState(partial) {
    if (partial) Object.assign(state, partial);
    saveLocal();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async function () {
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
      } catch (e) {}
    }, 600);
  }

  function saveProfile() {
    clearTimeout(profileSaveTimer);
    profileSaveTimer = setTimeout(async function () {
      const sb = await getSupabase();
      if (!sb || !state || !state.ownerId || state.ownerId === 'local') return;
      try { await sb.from('profiles').update(companyToProfilePatch(state.company)).eq('id', state.ownerId); } catch (e) {}
    }, 600);
  }

  function recordActivity(action, details) {
    if (!state) return;
    details = details || '';
    const wsId = state.ownerId || (currentUser && currentUser.id);
    const actor = currentUser || { id: null, name: 'User', email: '' };
    const actorId = actor.id && actor.id !== 'local' ? actor.id : null;
    const actorRole = state.isWorkspaceMember ? (state.memberRole || 'member') : 'owner';
    state.audit = state.audit || [];
    state.audit.unshift({ id: uid(), ts: Date.now(), user: actor.name || actor.email || 'User', email: actor.email || '', role: actorRole, action: action, details: details });
    if (state.audit.length > 300) state.audit.length = 300;
    renderAuditTableFromState();
    getSupabase().then(async function (sb) {
      if (sb && wsId && wsId !== 'local' && actorId) {
        try {
          await sb.from('audit_logs').insert({
            workspace_id: wsId, actor_id: actorId, actor_name: actor.name || actor.email || 'User',
            actor_email: actor.email || '', actor_role: actorRole, action: action, details: details
          });
          if (state.isWorkspaceMember) await sb.rpc('touch_member_presence', { p_workspace_id: wsId });
        } catch (e) {}
      }
    });
  }

  async function trackMemberPresence() {
    const sb = await getSupabase();
    if (!sb || !currentUser || !currentUser.id || currentUser.id === 'local') return;
    try { await sb.rpc('touch_invite_presence'); } catch (e) {}
    if (state && state.isWorkspaceMember && state.ownerId) {
      try {
        await sb.rpc('touch_member_presence', { p_workspace_id: state.ownerId });
        recordActivity('member_login', (currentUser.name || currentUser.email) + ' signed in');
      } catch (e) {}
    }
  }

  /* -------------------- 6. PERIOD & FILTERS -------------------- */
  function getPeriodRange() {
    const preset = ($('#periodPreset') && $('#periodPreset').value) || 'month';
    const today = new Date(), y = today.getFullYear(), m = today.getMonth();
    let from = iso(new Date(y, m, 1)), to = iso(today);
    if (preset === 'quarter') from = iso(new Date(y, Math.floor(m / 3) * 3, 1));
    else if (preset === 'year') from = iso(new Date(y, 0, 1));
    else if (preset === 'taxyear') { const sy = m >= 2 ? y : y - 1; from = iso(new Date(sy, 2, 1)); to = iso(new Date(sy + 1, 2, 0)); }
    else if (preset === 'all') { from = '1970-01-01'; to = '9999-12-31'; }
    else if (preset === 'custom') { from = ($('#periodFrom') && $('#periodFrom').value) || from; to = ($('#periodTo') && $('#periodTo').value) || to; }
    return { from: from, to: to };
  }
  function syncPeriodInputs() {
    const preset = $('#periodPreset') && $('#periodPreset').value;
    if (preset !== 'custom') {
      const r = getPeriodRange();
      if ($('#periodFrom')) $('#periodFrom').value = r.from;
      if ($('#periodTo')) $('#periodTo').value = r.to;
    }
  }
  function filterRange(list, from, to) { return (list || []).filter(function (x) { return !x.date || (x.date >= from && x.date <= to); }); }
  function sumAmt(list) { return (list || []).reduce(function (a, x) { return a + num(x.amount); }, 0); }
  function totalsForRange(from, to) {
    const inc = filterRange(state.incomes, from, to), exp = filterRange(state.expenses, from, to);
    const rev = sumAmt(inc), sp = sumAmt(exp);
    return { incomes: inc, expenses: exp, revenue: rev, spend: sp, surplus: rev - sp };
  }
  function cashUpTo(toISO) {
    const inc = (state.incomes || []).filter(function (x) { return !x.date || x.date <= toISO; }).reduce(function (a, x) { return a + num(x.amount); }, 0);
    const exp = (state.expenses || []).filter(function (x) { return !x.date || x.date <= toISO; }).reduce(function (a, x) { return a + num(x.amount); }, 0);
    return num(state.company.openingCash) + inc - exp;
  }
  function priorRangeOf(from, to) {
    const f = parseISO(from), t = parseISO(to);
    return { from: iso(new Date(f.getFullYear() - 1, f.getMonth(), f.getDate())), to: iso(new Date(t.getFullYear() - 1, t.getMonth(), t.getDate())) };
  }

  /* -------------------- 7. PRINT HEADER & HELPERS -------------------- */
  function ensurePrintRoot() {
    let root = document.getElementById('print-root');
    if (!root) { root = document.createElement('div'); root.id = 'print-root'; document.body.appendChild(root); }
    return root;
  }
  function printHtml(html) {
    const root = ensurePrintRoot();
    root.innerHTML = html;
    setTimeout(function () { window.print(); }, 100);
  }
  function csvEscape(v) { const s = String(v == null ? '' : v); return /[,"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
  function toCsv(headers, rows) { return [headers.join(',')].concat(rows.map(function (r) { return r.map(csvEscape).join(','); })).join('\r\n'); }
  function downloadText(filename, text, mime) {
    const blob = new Blob([text], { type: mime || 'text/csv' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(a.href);
  }
  function downloadJson(filename, obj) { downloadText(filename, JSON.stringify(obj, null, 2), 'application/json'); }

  function printCompanyBlock(docTitle, docRef) {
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

  function bankDetailsBlock(c) {
    if (!c.bankName && !c.bankAccountNo && !c.bankAccountName) return '';
    return '<div style="border:1px solid #cbd5e1;padding:10px;border-radius:6px;font-size:11px">' +
      '<div style="font-weight:800;margin-bottom:4px">Banking Details</div>' +
      '<div>Bank: <b>' + esc(c.bankName || '—') + '</b></div>' +
      '<div>Account Name: <b>' + esc(c.bankAccountName || c.name || '—') + '</b></div>' +
      '<div>Account No: <b>' + esc(c.bankAccountNo || '—') + '</b></div>' +
      '<div>Branch Code: <b>' + esc(c.bankBranchCode || '—') + '</b>' + (c.bankBranchName ? ' · ' + esc(c.bankBranchName) : '') + '</div>' +
      '</div>';
  }

  /* -------------------- 8. CHARTS -------------------- */
  const PALETTE = ['#007a4d', '#ffb612', '#2563eb', '#dc2626', '#7c3aed', '#0891b2', '#ea580c', '#65a30d', '#db2777', '#475569'];
  function colorFor(i) { return PALETTE[i % PALETTE.length]; }

  function renderBarChart(el, categories, series) {
    if (!el) return;
    if (!categories.length) { el.innerHTML = '<p class="empty">No data in this period.</p>'; return; }
    const w = 640, h = 220, pad = { l: 46, r: 12, t: 14, b: 30 };
    const allVals = [];
    series.forEach(function (s) { s.values.forEach(function (v) { allVals.push(Math.abs(v)); }); });
    const maxV = niceCeil(Math.max(1, Math.max.apply(null, allVals)));
    const innerW = w - pad.l - pad.r, innerH = h - pad.t - pad.b, groupW = innerW / categories.length;
    const barW = Math.max(4, (groupW - 8) / series.length - 2);
    const y = function (v) { return pad.t + innerH - (Math.abs(v) / maxV) * innerH; };
    let grid = '';
    for (let i = 0; i <= 4; i++) {
      const gv = (maxV / 4) * i, gy = y(gv);
      grid += '<line x1="' + pad.l + '" x2="' + (w - pad.r) + '" y1="' + gy + '" y2="' + gy + '" stroke="#eef2f7"/>';
      grid += '<text x="' + (pad.l - 6) + '" y="' + (gy + 4) + '" text-anchor="end" fill="#94a3b8" font-size="11">' + shortNum(gv) + '</text>';
    }
    let bars = '';
    categories.forEach(function (cat, ci) {
      const gx = pad.l + ci * groupW + 4;
      series.forEach(function (s, si) {
        const v = s.values[ci] || 0, bh = (Math.abs(v) / maxV) * innerH;
        bars += '<rect x="' + (gx + si * (barW + 2)) + '" y="' + (pad.t + innerH - bh) + '" width="' + barW + '" height="' + bh + '" rx="3" fill="' + (s.color || colorFor(si)) + '"><title>' + esc(cat) + ': ' + shortNum(v) + '</title></rect>';
      });
      bars += '<text x="' + (pad.l + ci * groupW + groupW / 2) + '" y="' + (h - 10) + '" text-anchor="middle" fill="#94a3b8" font-size="11">' + esc(cat) + '</text>';
    });
    let legend = '';
    series.forEach(function (s, i) { legend += '<span><i style="background:' + (s.color || colorFor(i)) + '"></i>' + esc(s.name) + '</span>'; });
    el.innerHTML = '<svg viewBox="0 0 ' + w + ' ' + h + '" style="width:100%;height:auto;display:block">' + grid + bars + '</svg><div class="legend">' + legend + '</div>';
  }

  function renderLineChart(el, labels, values, color) {
    if (!el) return;
    color = color || '#007a4d';
    if (!values.length) { el.innerHTML = '<p class="empty">No data in this period.</p>'; return; }
    const w = 640, h = 200, pad = { l: 46, r: 12, t: 14, b: 30 };
    const maxV = niceCeil(Math.max(1, Math.max.apply(null, values.map(Math.abs))));
    const minV = Math.min(0, Math.min.apply(null, values)), range = maxV - minV || 1;
    const innerW = w - pad.l - pad.r, innerH = h - pad.t - pad.b;
    const x = function (i) { return pad.l + (values.length === 1 ? innerW / 2 : (i / (values.length - 1)) * innerW); };
    const y = function (v) { return pad.t + innerH - ((v - minV) / range) * innerH; };
    let grid = '';
    for (let i = 0; i <= 4; i++) {
      const gv = minV + (range / 4) * i, gy = y(gv);
      grid += '<line x1="' + pad.l + '" x2="' + (w - pad.r) + '" y1="' + gy + '" y2="' + gy + '" stroke="#eef2f7"/>';
      grid += '<text x="' + (pad.l - 6) + '" y="' + (gy + 4) + '" text-anchor="end" fill="#94a3b8" font-size="11">' + shortNum(gv) + '</text>';
    }
    const pts = values.map(function (v, i) { return x(i) + ',' + y(v); }).join(' ');
    let dots = '';
    values.forEach(function (v, i) { dots += '<circle cx="' + x(i) + '" cy="' + y(v) + '" r="3" fill="' + color + '"><title>' + esc(labels[i]) + ': ' + shortNum(v) + '</title></circle>'; });
    const step = Math.max(1, Math.ceil(labels.length / 8));
    let xl = '';
    labels.forEach(function (l, i) { if (i % step === 0) xl += '<text x="' + x(i) + '" y="' + (h - 10) + '" text-anchor="middle" fill="#94a3b8" font-size="11">' + esc(l) + '</text>'; });
    el.innerHTML = '<svg viewBox="0 0 ' + w + ' ' + h + '" style="width:100%;height:auto;display:block">' + grid + '<polyline fill="none" stroke="' + color + '" stroke-width="2.2" points="' + pts + '"/>' + dots + xl + '</svg>';
  }

  function renderDonutChart(el, slices) {
    if (!el) return;
    slices = slices.filter(function (s) { return s.value > 0; });
    if (!slices.length) { el.innerHTML = '<p class="empty">No expenses in this period.</p>'; return; }
    const total = slices.reduce(function (a, s) { return a + s.value; }, 0), size = 170, r = 68, cx = 85, cy = 85, C = 2 * Math.PI * r;
    let offset = 0, arcs = '';
    slices.forEach(function (s, i) {
      const dash = (s.value / total) * C;
      arcs += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + colorFor(i) + '" stroke-width="26" stroke-dasharray="' + dash + ' ' + (C - dash) + '" stroke-dashoffset="' + (-offset) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')"><title>' + esc(s.label) + ': ' + shortNum(s.value) + '</title></circle>';
      offset += dash;
    });
    let legend = '';
    slices.slice(0, 8).forEach(function (s, i) { legend += '<span><i style="background:' + colorFor(i) + '"></i>' + esc(s.label) + ' — ' + shortNum(s.value) + '</span>'; });
    el.innerHTML = '<div class="donut-row"><svg viewBox="0 0 170 170" style="width:170px;height:170px;flex:none">' + arcs + '</svg><div class="legend">' + legend + '</div></div>';
  }

  function renderDailyIncomeChart(from, to) {
    let el = document.getElementById('chartDailyIncome');
    if (!el) {
      const tbl = document.getElementById('tblDaily'), card = tbl && tbl.closest('.card');
      if (!card) return;
      card.insertAdjacentHTML('afterbegin', '<div id="chartDailyIncome" style="margin-bottom:14px"></div><p class="muted" id="dailyChartNote" style="margin:0 0 12px"></p>');
      el = document.getElementById('chartDailyIncome');
    }
    const noteEl = document.getElementById('dailyChartNote');
    const incomes = (state.incomes || []).filter(function (x) { return x.date && x.date >= from && x.date <= to; });
    const dailyMap = new Map();
    incomes.forEach(function (x) { dailyMap.set(x.date, (dailyMap.get(x.date) || 0) + num(x.amount)); });
    if (!incomes.length) { el.innerHTML = '<p class="empty">No income recorded in this period.</p>'; if (noteEl) noteEl.textContent = ''; return; }
    const start = parseISO(from), end = parseISO(to), spanDays = Math.round((end - start) / 864e5) + 1, useContinuous = spanDays > 0 && spanDays <= 62;
    let dates = [];
    if (useContinuous) { for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) dates.push(iso(new Date(d))); }
    else { dates = Array.from(dailyMap.keys()).sort(); if (dates.length > 90) dates = dates.slice(-90); }
    const values = dates.map(function (d) { return dailyMap.get(d) || 0; });
    const maValues = dates.map(function (d) {
      const dObj = parseISO(d); let sum = 0;
      for (let i = 0; i < 7; i++) {
        const back = new Date(dObj); back.setDate(back.getDate() - i);
        const key = iso(back); if (key >= from && key <= to) sum += dailyMap.get(key) || 0;
      }
      const elapsed = Math.round((dObj - start) / 864e5) + 1;
      return sum / Math.max(1, Math.min(7, elapsed));
    });
    const maxV = niceCeil(Math.max(1, Math.max.apply(null, values.concat(maValues))));
    const peakVal = Math.max.apply(null, values), peakDate = dates[values.indexOf(peakVal)];
    const latestMa = maValues[maValues.length - 1] || 0, prevMa = maValues[Math.max(0, maValues.length - 8)] || 0;
    let trendWord = 'flat', trendIcon = '→';
    if (maValues.length > 1 && prevMa > 0) {
      const pct = ((latestMa - prevMa) / prevMa) * 100;
      if (pct > 5) { trendWord = 'up'; trendIcon = '▲'; }
      if (pct < -5) { trendWord = 'down'; trendIcon = '▼'; }
    } else if (latestMa > 0) { trendWord = 'up'; trendIcon = '▲'; }
    const total = values.reduce(function (a, b) { return a + b; }, 0), activeDays = values.filter(function (v) { return v > 0; }).length, avgActive = activeDays ? total / activeDays : 0;
    if (noteEl) noteEl.textContent = 'Total ' + money(total) + ' · Avg/active day ' + money(avgActive) + ' · Best ' + fmtDate(peakDate) + ' (' + money(peakVal) + ') · 7-day avg ' + money(latestMa) + ' (' + trendIcon + ' ' + trendWord + ')';
    const w = 640, h = 245, pad = { l: 48, r: 14, t: 16, b: 34 };
    const innerW = w - pad.l - pad.r, innerH = h - pad.t - pad.b, step = innerW / Math.max(1, dates.length), barW = Math.max(2, Math.min(28, step * 0.72));
    const y = function (v) { return pad.t + innerH - (v / maxV) * innerH; }, cx = function (i) { return pad.l + i * step + step / 2; };
    let grid = '';
    for (let i = 0; i <= 4; i++) {
      const gv = (maxV / 4) * i, gy = y(gv);
      grid += '<line x1="' + pad.l + '" x2="' + (w - pad.r) + '" y1="' + gy + '" y2="' + gy + '" stroke="#eef2f7"/>';
      grid += '<text x="' + (pad.l - 7) + '" y="' + (gy + 4) + '" text-anchor="end" fill="#94a3b8" font-size="11">' + shortNum(gv) + '</text>';
    }
    let bars = '';
    const labelEvery = Math.max(1, Math.ceil(dates.length / 8));
    dates.forEach(function (d, i) {
      const v = values[i], bh = (v / maxV) * innerH, centerX = cx(i), bx = centerX - barW / 2, by = pad.t + innerH - bh, isPeak = v > 0 && v === peakVal;
      if (v > 0) bars += '<rect x="' + bx.toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(2, bh).toFixed(1) + '" rx="3" fill="' + (isPeak ? '#ffb612' : '#007a4d') + '"><title>' + fmtDate(d) + ': ' + money(v) + '</title></rect>';
      if (i % labelEvery === 0) bars += '<text x="' + centerX.toFixed(1) + '" y="' + (h - 10) + '" text-anchor="middle" fill="#94a3b8" font-size="10.5">' + esc(dates.length <= 10 ? fmtDate(d).slice(0, 6) : d.slice(5)) + '</text>';
    });
    const maPoints = maValues.map(function (v, i) { return cx(i).toFixed(1) + ',' + y(v).toFixed(1); }).join(' ');
    const maLine = maValues.length > 1 ? '<polyline fill="none" stroke="#2563eb" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" points="' + maPoints + '" pointer-events="none"/>' : '';
    const lastDot = maValues.length ? '<circle cx="' + cx(maValues.length - 1).toFixed(1) + '" cy="' + y(maValues[maValues.length - 1]).toFixed(1) + '" r="3.2" fill="#2563eb" stroke="#fff" stroke-width="1.5" pointer-events="none"/>' : '';
    el.innerHTML = '<svg viewBox="0 0 ' + w + ' ' + h + '" style="width:100%;height:auto;display:block">' + grid + '<line x1="' + pad.l + '" x2="' + (w - pad.r) + '" y1="' + (pad.t + innerH) + '" y2="' + (pad.t + innerH) + '" stroke="#cbd5e1"/>' + bars + maLine + lastDot + '</svg>' +
      '<div class="legend" style="margin-top:6px"><span><i style="background:#007a4d"></i>Daily income</span><span><i style="background:#ffb612"></i>Peak day (' + fmtDate(peakDate) + ')</span><span><i style="background:#2563eb"></i>7-day moving avg (' + trendIcon + ' ' + trendWord + ')</span></div>';
  }

  /* -------------------- 9. FILINGS & PENALTIES -------------------- */
  const FILING_TYPES = {
    VAT201: { label: 'VAT201', due: function (p) { return followingNth(p, 25); } },
    EMP201: { label: 'EMP201', due: function (p) { return followingNth(p, 7); } },
    'IRP6-1': { label: 'IRP6 (1st)', due: function (p) { return parseISO(p).getFullYear() + '-08-31'; } },
    'IRP6-2': { label: 'IRP6 (2nd)', due: function (p) { return (parseISO(p).getFullYear() + 1) + '-02-28'; } },
    ITR14: { label: 'ITR14', due: function (p) { return addMonths(p, 12); } },
    UIF: { label: 'UIF', due: function (p) { return followingNth(p, 7); } },
    'COIDA-ROE': { label: 'COIDA ROE', due: function (p) { return (parseISO(p).getFullYear() + 1) + '-04-30'; } }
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
    if (auth === 'uif') return { authority: 'uif', latePaymentPenaltyPct: c.uifPenaltyPct != null ? c.uifPenaltyPct : 10, interestRatePct: c.uifInterestPct != null ? c.uifInterestPct : 11.75 };
    if (auth === 'coida') return { authority: 'coida', latePaymentPenaltyPct: c.coidaPenaltyPct != null ? c.coidaPenaltyPct : 0, interestRatePct: c.coidaInterestPct != null ? c.coidaInterestPct : 11.75 };
    return { authority: 'sars', latePaymentPenaltyPct: c.sarsPenaltyPct != null ? c.sarsPenaltyPct : 10, interestRatePct: c.sarsInterestPct != null ? c.sarsInterestPct : 11.75 };
  }
  function filingStatus(f) {
    if (f.status === 'paid') return 'paid';
    const days = f.dueDate ? daysUntil(f.dueDate) : 999;
    if (days < 0) return 'overdue';
    if (days <= 7) return 'due-soon';
    return 'submitted';
  }
  function computePenalty(filing, asOfISO) {
    const cfg = penaltyConfig(filing && filing.type), authority = cfg.authority;
    const empty = { penalty: 0, penaltyGross: 0, penaltyWaived: 0, interest: 0, total: 0, daysLate: 0, monthsLate: 0, authority: authority, exempt: false, paidLate: false, waiverNote: '', asOf: asOfISO || todayISO() };
    if (!filing || !filing.dueDate) return empty;
    const amount = num(filing.amount); if (amount <= 0) return empty;
    let endISO = (filing.status === 'paid' && filing.paidAt) ? filing.paidAt : (asOfISO || todayISO());
    const daysLate = Math.max(0, Math.floor((parseISO(endISO) - parseISO(filing.dueDate)) / 864e5));
    if (daysLate === 0) return Object.assign({}, empty, { asOf: endISO });
    const monthsLate = Math.ceil(daysLate / 30);
    const penaltyGross = amount * (cfg.latePaymentPenaltyPct / 100);
    const interestGross = amount * (Math.pow(1 + (cfg.interestRatePct / 100) / 12, monthsLate) - 1);
    let penalty = penaltyGross, interest = interestGross;
    if (filing.penaltyWaived === true) { penalty = 0; interest = 0; }
    else if (num(filing.penaltyWaivedAmount) > 0) penalty = Math.max(0, penaltyGross - num(filing.penaltyWaivedAmount));
    return { penalty: penalty, penaltyGross: penaltyGross, penaltyWaived: penaltyGross - penalty, interest: interest, total: penalty + interest, daysLate: daysLate, monthsLate: monthsLate, authority: authority, exempt: penalty === 0 && interest === 0, paidLate: filing.status === 'paid', waiverNote: filing.penaltyWaiverNote || '', asOf: endISO };
  }
  function penaltyExposure(filings) {
    const byAuthority = { sars: { penalty: 0, interest: 0, count: 0 }, uif: { penalty: 0, interest: 0, count: 0 }, coida: { penalty: 0, interest: 0, count: 0 } };
    let penalty = 0, interest = 0, count = 0;
    (filings || []).forEach(function (f) {
      if (f.status === 'paid' || filingStatus(f) !== 'overdue') return;
      const p = computePenalty(f); if (p.exempt) return;
      penalty += p.penalty; interest += p.interest; count++;
      if (byAuthority[p.authority]) { byAuthority[p.authority].penalty += p.penalty; byAuthority[p.authority].interest += p.interest; byAuthority[p.authority].count++; }
    });
    return { penalty: penalty, interest: interest, total: penalty + interest, count: count, byAuthority: byAuthority };
  }
  function renderFilingLog(sel, opts) {
    opts = opts || {};
    const el = $(sel); if (!el) return;
    const all = state.filings || [], filtered = opts.filter ? all.filter(opts.filter) : all;
    const sorted = filtered.slice().sort(function (a, b) { return (b.dueDate || '').localeCompare(a.dueDate || ''); });
    const list = opts.limit ? sorted.slice(0, opts.limit) : sorted;
    let html = '';
    if (opts.showKpis !== false) {
      const exp = penaltyExposure(filtered), overdue = filtered.filter(function (f) { return filingStatus(f) === 'overdue'; }).length;
      const unpaid = filtered.filter(function (f) { return f.status !== 'paid'; }).reduce(function (a, f) { return a + num(f.amount); }, 0);
      html += '<div class="kpis"><div class="kpi"><div class="kpi-label">Overdue</div><div class="kpi-value ' + (overdue ? 'neg' : '') + '">' + overdue + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">Outstanding</div><div class="kpi-value">' + money0(unpaid) + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">Penalty exposure</div><div class="kpi-value ' + (exp.total > 0 ? 'neg' : '') + '">' + money0(exp.total) + '</div></div></div>';
    }
    if (!list.length) { el.innerHTML = html + '<p class="empty">No filings recorded yet.</p>'; return; }
    html += '<div class="table-wrap"><table><thead><tr><th>Type</th><th>Period</th><th>Due</th><th class="r">Amount</th><th class="r">Penalty</th><th>Status</th><th>Ref</th><th>Actions</th></tr></thead><tbody>';
    list.forEach(function (f) {
      const s = filingStatus(f), pen = computePenalty(f);
      const pCell = pen.exempt ? '<span class="filing-status paid">waived</span>' : pen.total > 0 ? '<span style="color:#b91c1c">' + money(pen.total) + '</span>' : '—';
      html += '<tr><td><b>' + esc(FILING_TYPES[f.type] ? FILING_TYPES[f.type].label : f.type) + '</b></td><td>' + esc(f.period) + '</td><td>' + esc(f.dueDate || '—') + '</td><td class="r">' + money(f.amount) + '</td><td class="r">' + pCell + '</td><td><span class="filing-status ' + s + '">' + s.replace('-', ' ') + '</span></td><td>' + esc(f.paymentRef || f.reference || '—') + '</td>' +
        '<td>' + (f.status !== 'paid' ? '<button class="btn sm primary" data-filing-pay="' + f.id + '">Mark paid</button> ' : '') +
        '<button class="btn sm" data-filing-print="' + f.id + '">🖨</button> <button class="icon" data-filing-del="' + f.id + '">✕</button></td></tr>';
    });
    el.innerHTML = html + '</tbody></table></div>';
  }

  /* -------------------- 10. RETURN COMPUTATIONS -------------------- */
  function computeVat201(from, to) {
    if (!from || !to) { const r = getPeriodRange(); from = r.from; to = r.to; }
    const rate = num(state.company.vatRate) || 15, inc = !!state.company.vatInclusive;
    const incomes = filterRange(state.incomes, from, to), expenses = filterRange(state.expenses, from, to);
    let stdIn = 0, zeroIn = 0, exemptIn = 0, outputTax = 0, stdOut = 0, zeroOut = 0, exemptOut = 0, inputTax = 0;
    incomes.forEach(function (x) { const s = vatSplit(x.amount, x.vatCode, rate, inc); if (x.vatCode === 'std') { stdIn += s.net; outputTax += s.vat; } else if (x.vatCode === 'zero') zeroIn += s.gross; else exemptIn += s.gross; });
    expenses.forEach(function (x) { const s = vatSplit(x.amount, x.vatCode, rate, inc); if (x.vatCode === 'std') { stdOut += s.net; inputTax += s.vat; } else if (x.vatCode === 'zero') zeroOut += s.gross; else exemptOut += s.gross; });
    return { rate: rate, from: from, to: to, stdIn: stdIn, zeroIn: zeroIn, exemptIn: exemptIn, totalSupplies: stdIn + zeroIn + exemptIn, outputTax: outputTax, stdInExp: stdOut, zeroInExp: zeroOut, exemptInExp: exemptOut, inputTax: inputTax, vatPayable: outputTax - inputTax, refs: { vatNo: state.company.vatNo || '—', name: state.company.name || '—', regNo: state.company.regNo || '—' } };
  }
  function computeEmp201(from, to) {
    if (!from || !to) { const r = getPeriodRange(); from = r.from; to = r.to; }
    const emps = state.employees || [];
    const rows = emps.map(function (e) { const c = calcPayroll(e, emps); return Object.assign({ name: e.name || '—', idNo: e.idNo || '—' }, c); });
    const totals = rows.reduce(function (a, r) { return { gross: a.gross + r.gross, paye: a.paye + r.paye, uif: a.uif + r.uif, sdl: a.sdl + r.sdl, net: a.net + r.net, ctc: a.ctc + r.ctc }; }, { gross: 0, paye: 0, uif: 0, sdl: 0, net: 0, ctc: 0 });
    return { from: from, to: to, employees: rows, totals: totals, paye: totals.paye, sdl: totals.sdl, uifEmployee: totals.uif, uifEmployer: totals.uif, total: totals.paye + totals.sdl + totals.uif * 2, employeeCount: rows.length, refs: { payeRef: state.company.payeRef || state.company.taxId || '—', sdlRef: state.company.sdlRef || '—', uifRef: state.company.uifRef || '—', name: state.company.name || '—' } };
  }
  function computeIrp6(from, to) {
    if (!from || !to) { const r = getPeriodRange(); from = r.from; to = r.to; }
    const inc = filterRange(state.incomes, from, to), exp = filterRange(state.expenses, from, to);
    const profit = sumAmt(inc) - sumAmt(exp);
    const months = Math.max(1, (parseISO(to).getFullYear() - parseISO(from).getFullYear()) * 12 + (parseISO(to).getMonth() - parseISO(from).getMonth()) + 1);
    const annualised = profit * (12 / months);
    const annualTax = state.company.sbcEnabled ? saSbcTax(annualised) : Math.max(0, annualised) * (num(state.company.incomeTaxRate) || 27) / 100;
    return { from: from, to: to, months: months, profit: profit, annualised: annualised, annualTax: annualTax, firstPeriod: annualTax / 2, secondPeriod: annualTax / 2, basis: state.company.sbcEnabled ? 'SBC sliding scale' : 'Flat ' + (state.company.incomeTaxRate || 27) + '%', refs: { taxNo: state.company.taxId || '—', name: state.company.name || '—' } };
  }
  function computeUif(from, to) {
    if (!from || !to) { const r = getPeriodRange(); from = r.from; to = r.to; }
    const emps = state.employees || [];
    const rows = emps.map(function (e) { const c = calcPayroll(e, emps); return { name: e.name || '—', idNo: e.idNo || '—', gross: c.gross, employee: c.uifEmployee, employer: c.uifEmployer, total: c.uifEmployee + c.uifEmployer }; });
    const totals = rows.reduce(function (a, r) { return { gross: a.gross + r.gross, employee: a.employee + r.employee, employer: a.employer + r.employer, total: a.total + r.total }; }, { gross: 0, employee: 0, employer: 0, total: 0 });
    return { from: from, to: to, employees: rows, totals: totals, employeeCount: rows.length, refs: { uifRef: state.company.uifRef || state.company.uifRegNo || '—', name: state.company.name || '—' } };
  }
  function computeRoe() {
    const y = new Date().getFullYear(), sy = new Date().getMonth() >= 2 ? y - 1 : y - 2;
    const from = sy + '-03-01', to = (sy + 1) + '-02-28';
    const emps = state.employees || [];
    const rows = emps.map(function (e) { const c = calcPayroll(e, emps); return { name: e.name || '—', idNo: e.idNo || '—', annual: c.gross * 12, isDirector: !!e.isDirector }; });
    const totalEarnings = rows.reduce(function (a, r) { return a + r.annual; }, 0);
    const directorEarnings = rows.filter(function (r) { return r.isDirector; }).reduce(function (a, r) { return a + r.annual; }, 0);
    return { from: from, to: to, employees: rows, totalEarnings: totalEarnings, directorEarnings: directorEarnings, employeeEarnings: totalEarnings - directorEarnings, employeeCount: emps.length, refs: { coidaRef: state.company.coidaRef || '—', industryCode: state.company.industryCode || '—', name: state.company.name || '—', regNo: state.company.regNo || '—' } };
  }
  function numberToWords(numValue) {
    const n = Math.round(numValue); if (n === 0) return 'Zero Rand';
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

  /* -------------------- 11. MAIN RENDERERS -------------------- */
  function renderAll() {
    if (!state) return;
    syncPeriodInputs();
    const { from, to } = getPeriodRange();
    if ($('#topCoName')) $('#topCoName').textContent = state.company.name || 'Your Organization';
    if ($('#topPeriod')) $('#topPeriod').textContent = from + ' → ' + to;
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
    const t = totalsForRange(from, to), cash = cashUpTo(to);
    if ($('#kpis')) $('#kpis').innerHTML =
      '<div class="kpi"><div class="kpi-label">Revenue</div><div class="kpi-value">' + money0(t.revenue) + '</div><div class="kpi-sub">' + t.incomes.length + ' entries</div></div>' +
      '<div class="kpi"><div class="kpi-label">Expenses</div><div class="kpi-value neg">' + money0(t.spend) + '</div><div class="kpi-sub">' + t.expenses.length + ' entries</div></div>' +
      '<div class="kpi"><div class="kpi-label">' + getTerm('profit') + '</div><div class="kpi-value ' + (t.surplus >= 0 ? 'pos' : 'neg') + '">' + money0(t.surplus) + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">Cash on hand</div><div class="kpi-value">' + money0(cash) + '</div></div>';

    const byMonth = new Map();
    t.incomes.forEach(function (x) { const k = (x.date || '').slice(0, 7), o = byMonth.get(k) || { inc: 0, exp: 0 }; o.inc += num(x.amount); byMonth.set(k, o); });
    t.expenses.forEach(function (x) { const k = (x.date || '').slice(0, 7), o = byMonth.get(k) || { inc: 0, exp: 0 }; o.exp += num(x.amount); byMonth.set(k, o); });
    const cats = Array.from(byMonth.keys()).sort();
    renderBarChart($('#chartBars'), cats.map(function (k) { return MONTHS[num(k.slice(5, 7)) - 1] || k; }), [
      { name: 'Income', color: '#007a4d', values: cats.map(function (k) { return byMonth.get(k).inc; }) },
      { name: 'Expenses', color: '#ffb612', values: cats.map(function (k) { return byMonth.get(k).exp; }) }
    ]);

    const byCat = new Map();
    t.expenses.forEach(function (x) { const k = x.category || 'Other'; byCat.set(k, (byCat.get(k) || 0) + num(x.amount)); });
    renderDonutChart($('#chartDonut'), Array.from(byCat.entries()).sort(function (a, b) { return b[1] - a[1]; }).map(function (e) { return { label: e[0], value: e[1] }; }));

    const days = [];
    for (let d = new Date(from); d <= new Date(to) && days.length < 180; d.setDate(d.getDate() + 1)) days.push(iso(new Date(d)));
    renderLineChart($('#chartLine'), days.map(function (d) { return d.slice(5); }), days.map(function (d) { return cashUpTo(d); }));

    renderDailyIncomeChart(from, to);

    const dailyMap = new Map();
    t.incomes.forEach(function (x) { if (x.date) dailyMap.set(x.date, (dailyMap.get(x.date) || 0) + num(x.amount)); });
    const dailyRows = Array.from(dailyMap.entries()).sort(function (a, b) { return b[0].localeCompare(a[0]); });
    if ($('#tblDaily')) $('#tblDaily').innerHTML = dailyRows.length
      ? '<thead><tr><th>Date</th><th class="r">Income received</th></tr></thead><tbody>' + dailyRows.map(function (r) { return '<tr><td>' + fmtDate(r[0]) + '</td><td class="r">' + money(r[1]) + '</td></tr>'; }).join('') + '<tr class="totrow"><td>Total</td><td class="r">' + money(sumAmt(t.incomes)) + '</td></tr></tbody>'
      : '<tbody><tr><td class="empty">No income in this period.</td></tr></tbody>';
    if ($('#dailyNote')) $('#dailyNote').textContent = t.incomes.length + ' income entries across ' + dailyRows.length + ' day(s).';

    const tx = t.incomes.map(function (x) { return Object.assign({}, x, { kind: 'Income', sign: 1 }); })
      .concat(t.expenses.map(function (x) { return Object.assign({}, x, { kind: 'Expense', sign: -1 }); }))
      .sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); }).slice(0, 12);
    if ($('#tblRecent')) $('#tblRecent').innerHTML = tx.length
      ? '<thead><tr><th>Date</th><th>Type</th><th>Description</th><th>Category</th><th class="r">Amount</th></tr></thead><tbody>' + tx.map(function (r) {
          return '<tr><td>' + fmtDate(r.date) + '</td><td><span class="pill">' + r.kind + '</span></td><td>' + esc(r.desc) + '</td><td>' + esc(r.category || '') + '</td><td class="r" style="color:' + (r.sign > 0 ? '#047857' : '#b91c1c') + '">' + (r.sign > 0 ? '+' : '−') + money(Math.abs(num(r.amount))) + '</td></tr>';
        }).join('') + '</tbody>'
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
    t.incomes.forEach(function (x) { const k = bucketKey(x.date, trackGran); incMap.set(k, (incMap.get(k) || 0) + num(x.amount)); });
    t.expenses.forEach(function (x) { const k = bucketKey(x.date, trackGran); expMap.set(k, (expMap.get(k) || 0) + num(x.amount)); });
    const keys = Array.from(new Set(Array.from(incMap.keys()).concat(Array.from(expMap.keys())))).sort();
    const incVals = keys.map(function (k) { return incMap.get(k) || 0; }), expVals = keys.map(function (k) { return expMap.get(k) || 0; });
    renderBarChart($('#trackBars'), keys, [
      { name: 'Income', color: '#007a4d', values: incVals },
      { name: 'Expenses', color: '#ffb612', values: expVals }
    ]);
    let run = num(state.company.openingCash);
    const cumul = keys.map(function (k, i) { run += incVals[i] - expVals[i]; return run; });
    const finalBalance = cumul.length ? cumul[cumul.length - 1] : num(state.company.openingCash);
    renderLineChart($('#trackLine'), keys, cumul, '#2563eb');

    if ($('#tblTracking')) $('#tblTracking').innerHTML = keys.length
      ? '<thead><tr><th>Period (' + esc(trackGran) + ')</th><th class="r">Income</th><th class="r">Expenses</th><th class="r">Net</th><th class="r">Balance</th></tr></thead><tbody>' +
        keys.map(function (k, i) {
          const net = incVals[i] - expVals[i];
          return '<tr><td>' + esc(k) + '</td><td class="r">' + money(incVals[i]) + '</td><td class="r">' + money(expVals[i]) + '</td><td class="r" style="color:' + (net >= 0 ? '#047857' : '#b91c1c') + '">' + money(net) + '</td><td class="r">' + money(cumul[i]) + '</td></tr>';
        }).join('') +
        '<tr class="totrow"><td>Total (' + keys.length + ' ' + esc(trackGran) + ' bucket' + (keys.length === 1 ? '' : 's') + ')</td><td class="r">' + money(t.revenue) + '</td><td class="r">' + money(t.spend) + '</td><td class="r">' + money(t.surplus) + '</td><td class="r"><b>' + money(finalBalance) + '</b></td></tr></tbody>'
      : '<tbody><tr><td class="empty">No data in this period.</td></tr></tbody>';
    if ($('#trackNote')) $('#trackNote').textContent = keys.length + ' ' + trackGran + ' bucket(s) · Closing balance: ' + money(finalBalance);
  }

  function renderIncome() {
    const rows = (state.incomes || []).slice().sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); });
    if ($('#incomeTotal')) $('#incomeTotal').textContent = '— ' + money(sumAmt(rows));
    if ($('#tblIncome')) $('#tblIncome').innerHTML = rows.length
      ? '<thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Method</th><th class="r">Amount</th><th></th></tr></thead><tbody>' +
        rows.map(function (r) { return '<tr><td>' + fmtDate(r.date) + '</td><td>' + esc(r.desc) + '</td><td><span class="pill">' + esc(r.category || '') + '</span></td><td>' + esc(r.method || '') + '</td><td class="r">' + money(r.amount) + '</td><td><button class="icon" data-del-income="' + r.id + '">✕</button></td></tr>'; }).join('') + '</tbody>'
      : '<tbody><tr><td class="empty">No income yet.</td></tr></tbody>';
  }

  function renderExpenses() {
    const rows = (state.expenses || []).slice().sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); });
    if ($('#expenseTotal')) $('#expenseTotal').textContent = '— ' + money(sumAmt(rows));
    if ($('#tblExpenses')) $('#tblExpenses').innerHTML = rows.length
      ? '<thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Method</th><th class="r">Amount</th><th></th></tr></thead><tbody>' +
        rows.map(function (r) { return '<tr><td>' + fmtDate(r.date) + '</td><td>' + esc(r.desc) + '</td><td><span class="pill">' + esc(r.category || '') + '</span></td><td>' + esc(r.method || '') + '</td><td class="r">' + money(r.amount) + '</td><td><button class="icon" data-del-expense="' + r.id + '">✕</button></td></tr>'; }).join('') + '</tbody>'
      : '<tbody><tr><td class="empty">No expenses yet.</td></tr></tbody>';
  }

  function invStatus(inv) { if (inv.paid) return 'paid'; return parseISO(inv.dueDate) < parseISO(todayISO()) ? 'overdue' : 'unpaid'; }

  function renderInvoicing() {
    const inv = (state.invoices || []).slice().sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); });
    const qt = (state.quotes || []).slice().sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); });
    const bl = (state.bills || []).slice().sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); });
    function kpi(list) {
      const tot = sumAmt(list), paid = list.filter(function (x) { return x.paid; }).reduce(function (a, x) { return a + num(x.amount); }, 0);
      return '<div class="kpi"><div class="kpi-label">Total</div><div class="kpi-value">' + money0(tot) + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">Paid</div><div class="kpi-value pos">' + money0(paid) + '</div></div>' +
        '<div class="kpi"><div class="kpi-label">Outstanding</div><div class="kpi-value neg">' + money0(tot - paid) + '</div></div>';
    }
    if ($('#invKpis')) $('#invKpis').innerHTML = kpi(inv);
    if ($('#quoteKpis')) $('#quoteKpis').innerHTML = kpi(qt);
    if ($('#billKpis')) $('#billKpis').innerHTML = kpi(bl);

    if ($('#tblInvoices')) $('#tblInvoices').innerHTML = inv.length
      ? '<thead><tr><th>Inv</th><th>Client</th><th>Date</th><th>Due</th><th class="r">Amount</th><th>Status</th><th>Actions</th></tr></thead><tbody>' +
        inv.map(function (x) {
          return '<tr><td><b>' + esc(x.invNo) + '</b></td><td>' + esc(x.client) + '</td><td>' + fmtDate(x.date) + '</td><td>' + fmtDate(x.dueDate) + '</td><td class="r">' + money(x.amount) + '</td><td><span class="pill">' + invStatus(x) + '</span></td>' +
            '<td>' + (!x.paid ? '<button class="btn sm" data-paid-inv="' + x.id + '">Paid</button> ' : '') +
            '<button class="btn sm" data-print-inv="' + x.id + '" title="Print Invoice">🖨</button> <button class="icon" data-del-inv="' + x.id + '">✕</button></td></tr>';
        }).join('') + '</tbody>'
      : '<tbody><tr><td class="empty">No invoices.</td></tr></tbody>';

    if ($('#tblQuotes')) $('#tblQuotes').innerHTML = qt.length
      ? '<thead><tr><th>Quote</th><th>Client</th><th>Date</th><th>Valid</th><th class="r">Amount</th><th>Status</th><th>Actions</th></tr></thead><tbody>' +
        qt.map(function (x) {
          return '<tr><td><b>' + esc(x.quoteNo) + '</b></td><td>' + esc(x.client) + '</td><td>' + fmtDate(x.date) + '</td><td>' + fmtDate(x.dueDate) + '</td><td class="r">' + money(x.amount) + '</td><td><span class="pill">' + esc(x.status || 'open') + '</span></td>' +
            '<td><button class="btn sm" data-print-quote="' + x.id + '" title="Print Quote">🖨</button> <button class="icon" data-del-quote="' + x.id + '">✕</button></td></tr>';
        }).join('') + '</tbody>'
      : '<tbody><tr><td class="empty">No quotes.</td></tr></tbody>';

    if ($('#tblBills')) $('#tblBills').innerHTML = bl.length
      ? '<thead><tr><th>Bill</th><th>Supplier</th><th>Due</th><th class="r">Amount</th><th>Status</th><th></th></tr></thead><tbody>' +
        bl.map(function (x) {
          return '<tr><td><b>' + esc(x.billNo) + '</b></td><td>' + esc(x.supplier) + '</td><td>' + fmtDate(x.dueDate) + '</td><td class="r">' + money(x.amount) + '</td><td><span class="pill">' + (x.paid ? 'paid' : 'unpaid') + '</span></td>' +
            '<td>' + (!x.paid ? '<button class="btn sm" data-paid-bill="' + x.id + '">Paid</button> ' : '') + '<button class="icon" data-del-bill="' + x.id + '">✕</button></td></tr>';
        }).join('') + '</tbody>'
      : '<tbody><tr><td class="empty">No bills.</td></tr></tbody>';
  }

  function printInvoice(id) {
    const inv = (state.invoices || []).find(function (x) { return x.id === id; }); if (!inv) return;
    const c = state.company || {}, rate = num(c.vatRate) || 15;
    const split = c.vatEnabled ? vatSplit(inv.amount, 'std', rate, !!c.vatInclusive) : { net: num(inv.amount), vat: 0, gross: num(inv.amount) };
    printHtml('<div class="print-doc">' +
      printCompanyBlock('TAX INVOICE', inv.invNo) +
      '<div style="display:flex;justify-content:space-between;gap:20px;margin-bottom:14px;flex-wrap:wrap">' +
        '<div style="font-size:11.5px"><div style="font-weight:800;text-transform:uppercase;font-size:10.5px;color:#475569">Bill To</div><div style="font-size:14px;font-weight:700;margin-top:2px">' + esc(inv.client) + '</div></div>' +
        '<div style="font-size:11px;text-align:right;line-height:1.6"><div>Invoice No: <b>' + esc(inv.invNo) + '</b></div><div>Invoice Date: <b>' + esc(fmtDate(inv.date)) + '</b></div><div>Due Date: <b>' + esc(fmtDate(inv.dueDate)) + '</b></div><div>Status: <b style="text-transform:uppercase">' + esc(invStatus(inv)) + '</b></div></div>' +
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

  function printQuote(id) {
    const q = (state.quotes || []).find(function (x) { return x.id === id; }); if (!q) return;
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

  function renderProducts() {
    const rows = state.products || [];
    if ($('#tblProducts')) $('#tblProducts').innerHTML = '<thead><tr><th>Name</th><th>SKU</th><th class="num">Qty</th><th class="num">Cost</th><th class="num">Price</th><th class="num">Margin</th><th></th></tr></thead><tbody>' +
      (rows.length ? rows.map(function (p) {
        const m = num(p.price) > 0 ? (((num(p.price) - num(p.cost)) / num(p.price)) * 100).toFixed(1) + '%' : '—';
        return '<tr data-pid="' + p.id + '"><td><input data-pfield="name" value="' + esc(p.name) + '"></td><td><input data-pfield="sku" value="' + esc(p.sku) + '"></td><td class="num"><input data-pfield="qty" type="number" value="' + num(p.qty) + '"></td><td class="num"><input data-pfield="cost" type="number" step="0.01" value="' + num(p.cost) + '"></td><td class="num"><input data-pfield="price" type="number" step="0.01" value="' + num(p.price) + '"></td><td class="num">' + m + '</td><td><button class="del" data-del-product="' + p.id + '">✕</button></td></tr>';
      }).join('') : '<tr><td colspan="7" class="empty">No products yet.</td></tr>') + '</tbody>';
  }

  function renderPayroll() {
    const emps = state.employees || [], res = emps.map(function (e) { return { emp: e, c: calcPayroll(e, emps) }; });
    const tGross = res.reduce(function (a, r) { return a + r.c.gross; }, 0);
    const tPaye = res.reduce(function (a, r) { return a + r.c.paye; }, 0);
    const tUif = res.reduce(function (a, r) { return a + r.c.uif; }, 0);
    const tSdl = res.reduce(function (a, r) { return a + r.c.sdl; }, 0);
    const tNet = res.reduce(function (a, r) { return a + r.c.net; }, 0);
    const tCtc = res.reduce(function (a, r) { return a + r.c.ctc; }, 0);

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
      (res.length ? res.map(function (r) {
        const emp = r.emp, c = r.c;
        return '<tr data-eid="' + emp.id + '"><td><input data-efield="name" value="' + esc(emp.name) + '"></td><td><input data-efield="idNo" value="' + esc(emp.idNo || '') + '"></td><td><input data-efield="role" value="' + esc(emp.role || '') + '"></td><td class="num"><input data-efield="gross" type="number" step="0.01" value="' + num(emp.gross) + '"></td><td><input data-efield="isDirector" type="checkbox" ' + (emp.isDirector ? 'checked' : '') + '></td><td class="num">' + money(c.paye) + '</td><td class="num"><b>' + money(c.net) + '</b></td><td><button class="del" data-del-emp="' + emp.id + '">✕</button></td></tr>';
      }).join('') : '<tr><td colspan="8" class="empty">No employees.</td></tr>') + '</tbody>';

    if ($('#payslipsContainer')) $('#payslipsContainer').innerHTML = res.length
      ? res.map(function (r) {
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

  function printPayslips(empId) {
    const emps = state.employees || [], list = empId ? emps.filter(function (e) { return e.id === empId; }) : emps;
    if (!list.length) return alert('No employee selected.');
    const pages = list.map(function (emp) {
      const c = calcPayroll(emp, emps);
      return '<div style="page-break-after:always;break-after:page;padding-bottom:16px">' +
        printCompanyBlock('EMPLOYEE PAYSLIP', (emp.name || '') + ' · ' + todayISO()) +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px;font-size:11.5px;border:1px solid #cbd5e1;padding:10px;border-radius:6px">' +
          '<div><div style="font-weight:800;font-size:10.5px;text-transform:uppercase;color:#475569;margin-bottom:4px">Employee Details</div><div>Name: <b>' + esc(emp.name || '—') + '</b></div><div>ID / Emp No: <b>' + esc(emp.idNo || '—') + '</b></div><div>Role: <b>' + esc(emp.role || '—') + '</b></div><div>Type: <b>' + (emp.isDirector ? 'Director / Member' : 'Employee') + '</b></div></div>' +
          '<div><div style="font-weight:800;font-size:10.5px;text-transform:uppercase;color:#475569;margin-bottom:4px">Pay Period</div><div>Period: <b>' + esc(fmtDate(getPeriodRange().from)) + ' – ' + esc(fmtDate(getPeriodRange().to)) + '</b></div><div>Payment Date: <b>' + todayISO() + '</b></div><div>Currency: <b>ZAR (R)</b></div></div>' +
        '</div>' +
        '<table><thead><tr><th>Monthly Earnings &amp; Deductions</th><th class="r">Amount</th></tr></thead><tbody>' +
          '<tr><td>Basic / Gross Salary</td><td class="r">' + money(c.gross) + '</td></tr>' +
          '<tr><td>Less: PAYE</td><td class="r">(' + money(c.paye) + ')</td></tr>' +
          '<tr><td>Less: UIF (Employee 1%)</td><td class="r">(' + money(c.uifEmployee) + ')</td></tr>' +
          '<tr class="tot"><td>NET PAY</td><td class="r">' + money(c.net) + '</td></tr>' +
        '</tbody></table>' +
        '<table style="margin-top:12px"><thead><tr><th>Cost to Company &amp; Contributions</th><th class="r">Monthly</th><th class="r">Annual (×12)</th></tr></thead><tbody>' +
          '<tr><td>Gross Salary</td><td class="r">' + money(c.gross) + '</td><td class="r">' + money(c.annualGross) + '</td></tr>' +
          '<tr><td>Employer UIF (1%)</td><td class="r">' + money(c.uifEmployer) + '</td><td class="r">' + money(c.annualUif) + '</td></tr>' +
          '<tr><td>SDL (1%)</td><td class="r">' + money(c.sdl) + '</td><td class="r">' + money(c.annualSdl) + '</td></tr>' +
          '<tr class="tot"><td>TOTAL COST TO COMPANY</td><td class="r">' + money(c.ctc) + '</td><td class="r">' + money(c.annualCtc) + '</td></tr>' +
        '</tbody></table>' +
        '<div style="margin-top:14px;border:1px solid #cbd5e1;padding:10px;border-radius:6px;font-size:11px;display:grid;grid-template-columns:1fr 1fr;gap:12px">' +
          '<div><div style="font-weight:800;margin-bottom:4px">Annual Summary</div><div>Annual Gross: <b>' + money(c.annualGross) + '</b></div><div>Annual PAYE: <b>' + money(c.annualPaye) + '</b></div><div>Annual Net: <b>' + money(c.annualNet) + '</b></div><div>Annual CTC: <b>' + money(c.annualCtc) + '</b></div></div>' +
          '<div><div style="font-weight:800;margin-bottom:4px">Authorisation</div><div>Prepared by: ' + esc(state.company.accName || '—') + '</div><div>Designation: ' + esc(state.company.accDesignation || state.company.accBody || '—') + '</div><div style="margin-top:22px;border-bottom:1px solid #000;height:20px"></div><div style="font-size:10px;margin-top:2px">Authorised Signature &amp; Date</div></div>' +
        '</div>' +
        '<div class="foot">Confidential payslip. Retain for 5 years.</div>' +
      '</div>';
    }).join('');
    printHtml('<div class="print-doc">' + pages + '</div>');
  }

  function renderAssets(from, to) {
    const rows = state.assets || []; let totCost = 0, totNbv = 0;
    if ($('#tblAssets')) $('#tblAssets').innerHTML = rows.length
      ? '<thead><tr><th>Asset</th><th>Category</th><th>Date</th><th class="r">Cost</th><th class="r">Life</th><th class="r">Annual</th><th class="r">Accum</th><th class="r">NBV</th><th></th></tr></thead><tbody>' +
        rows.map(function (a) {
          const d = assetDepreciation(a, to); totCost += num(a.cost); totNbv += d.nbv;
          return '<tr><td>' + esc(a.name) + '</td><td><span class="pill">' + esc(a.category || '') + '</span></td><td>' + fmtDate(a.date) + '</td><td class="r">' + money(a.cost) + '</td><td class="r">' + num(a.life) + 'y</td><td class="r">' + money(d.annual) + '</td><td class="r">' + money(d.accum) + '</td><td class="r"><b>' + money(d.nbv) + '</b></td><td><button class="icon" data-del-asset="' + a.id + '">✕</button></td></tr>';
        }).join('') +
        '<tr class="totrow"><td colspan="3">Total</td><td class="r">' + money(totCost) + '</td><td></td><td></td><td></td><td class="r">' + money(totNbv) + '</td><td></td></tr></tbody>'
      : '<tbody><tr><td class="empty">No assets.</td></tr></tbody>';
    if ($('#assetTotal')) $('#assetTotal').textContent = rows.length ? '— NBV ' + money(totNbv) : '';
  }

  function renderRegisters(from, to) {
    const t = totalsForRange(from, to), cash = cashUpTo(to);
    if ($('#regKpis')) $('#regKpis').innerHTML =
      '<div class="kpi"><div class="kpi-label">Partners</div><div class="kpi-value">' + (state.partners || []).length + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">Suppliers</div><div class="kpi-value">' + (state.suppliers || []).length + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">Cash</div><div class="kpi-value">' + money0(cash) + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">Net</div><div class="kpi-value ' + (t.surplus >= 0 ? 'pos' : 'neg') + '">' + money0(t.surplus) + '</div></div>';
    const p = state.partners || [];
    if ($('#tblPartners')) $('#tblPartners').innerHTML = '<thead><tr><th>Name</th><th class="num">Share %</th><th class="num">Contribution</th><th>Agreement</th><th></th></tr></thead><tbody>' +
      (p.length ? p.map(function (x) {
        return '<tr data-partner-id="' + x.id + '"><td><input data-partner-field="name" value="' + esc(x.name) + '"></td><td class="num"><input data-partner-field="share" type="number" value="' + num(x.share) + '"></td><td class="num"><input data-partner-field="contribution" type="number" value="' + num(x.contribution) + '"></td><td><input data-partner-field="agreement" value="' + esc(x.agreement || '') + '"></td><td><button class="del" data-del-partner="' + x.id + '">✕</button></td></tr>';
      }).join('') : '<tr><td colspan="5" class="empty">No partners.</td></tr>') + '</tbody>';
    if ($('#partnerNote')) $('#partnerNote').textContent = p.length ? 'Total shareholding: ' + p.reduce(function (a, x) { return a + num(x.share); }, 0) + '%' : '';
    const sup = state.suppliers || [];
    if ($('#tblSuppliers')) $('#tblSuppliers').innerHTML = '<thead><tr><th>Name</th><th>Category</th><th>Contact</th><th>Terms</th><th></th></tr></thead><tbody>' +
      (sup.length ? sup.map(function (x) {
        return '<tr data-supplier-id="' + x.id + '"><td><input data-supplier-field="name" value="' + esc(x.name) + '"></td><td><input data-supplier-field="category" value="' + esc(x.category || '') + '"></td><td><input data-supplier-field="contact" value="' + esc(x.contact || '') + '"></td><td><input data-supplier-field="terms" value="' + esc(x.terms || '') + '"></td><td><button class="del" data-del-supplier="' + x.id + '">✕</button></td></tr>';
      }).join('') : '<tr><td colspan="5" class="empty">No suppliers.</td></tr>') + '</tbody>';
    const dr = state.drawings || [];
    if ($('#tblDrawings')) $('#tblDrawings').innerHTML = dr.length
      ? '<thead><tr><th>Partner</th><th>Date</th><th>Type</th><th class="r">Amount</th><th></th></tr></thead><tbody>' +
        dr.map(function (d) { return '<tr><td>' + esc(d.partner) + '</td><td>' + fmtDate(d.date) + '</td><td><span class="pill">' + esc(d.type || 'Drawing') + '</span></td><td class="r">' + money(d.amount) + '</td><td><button class="icon" data-del-drawing="' + d.id + '">✕</button></td></tr>'; }).join('') + '</tbody>'
      : '<tbody><tr><td class="empty">No drawings.</td></tr></tbody>';
    const cells = [
      ['Registered name', state.company.name || '—'], ['Org type', state.company.orgType], ['Reg no.', state.company.regNo || '—'],
      ['EMIS no.', state.company.emisNo || '—'], ['NPO / PBO no.', state.company.npoNo || '—'], ['VAT no.', state.company.vatNo || '—'],
      ['Income tax ref.', state.company.taxId || '—'], ['Cash at end', money(cash)], ['Revenue', money(t.revenue)],
      ['Expenses', money(t.spend)], ['Profit', money(t.surplus)]
    ];
    if ($('#snapshot')) $('#snapshot').innerHTML = '<div class="snapshot-grid">' + cells.map(function (c) { return '<div class="snapshot-cell"><div class="k">' + esc(c[0]) + '</div><div class="v">' + esc(c[1]) + '</div></div>'; }).join('') + '</div>';
  }

  /* -------------------- 12. IFRS FOR SMEs AFS (FULL 8 PAGES) -------------------- */
  function afsPageHeader(c) {
    const regLine = c.regNo ? '(Registration number: ' + esc(c.regNo) + ')' : '';
    const isSchool = c.orgType === 'school';
    return '<div class="afs-hdr" style="border-bottom:2px solid #0f172a;padding-bottom:8px;margin-bottom:12px">' +
      '<div style="font-size:15px;font-weight:800">' + esc(c.name || 'Organization Name') + '</div>' +
      (regLine ? '<div style="font-size:11.5px">' + regLine + '</div>' : '') +
      (isSchool && c.emisNo ? '<div style="font-size:11.5px">EMIS Number: ' + esc(c.emisNo) + '</div>' : '') +
      '<div style="font-size:11.5px">Financial Statements for the year ended ' + esc(c.finYearEnd || fmtDate(getPeriodRange().to)) + '</div>' +
    '</div>';
  }

  function buildAfsHtml(from, to) {
    const c = state.company || {};
    const cur = totalsForRange(from, to), pr = priorRangeOf(from, to), prior = totalsForRange(pr.from, pr.to);
    const isNonProfit = ['npo', 'school', 'trust'].indexOf(c.orgType) >= 0, isSchool = c.orgType === 'school';
    const revLabel = isNonProfit ? (isSchool ? 'School fees, grants & other income' : 'Revenue / Donations & grants') : 'Revenue';

    const assets = state.assets || [];
    const ppeNbvCur = assets.reduce(function (a, x) { return a + assetDepreciation(x, to).nbv; }, 0);
    const ppeCostCur = assets.reduce(function (a, x) { return a + num(x.cost); }, 0);
    const ppeAccumCur = ppeCostCur - ppeNbvCur;
    const ppeNbvPrior = assets.reduce(function (a, x) { return a + assetDepreciation(x, pr.to).nbv; }, 0);

    const cashCur = cashUpTo(to), cashPrior = cashUpTo(pr.to);
    const otherNCACur = num(c.otherNonCurrentAssets), tradeRecCur = num(c.tradeReceivables), invCur = num(c.inventory);
    const tradePayCur = num(c.tradePayables), loansCur = num(c.longTermLoans), defTaxCur = num(c.deferredTax);

    const totalNonCurAssetsCur = ppeNbvCur + otherNCACur;
    const totalCurAssetsCur = tradeRecCur + invCur + Math.max(0, cashCur);
    const bankOverdraftCur = cashCur < 0 ? Math.abs(cashCur) : 0;
    const totalAssetsCur = totalNonCurAssetsCur + totalCurAssetsCur;
    const totalLiabilitiesCur = tradePayCur + loansCur + defTaxCur + bankOverdraftCur;

    const drawingsCur = (state.drawings || []).filter(function (d) { return d.date >= from && d.date <= to; }).reduce(function (a, d) { return a + num(d.amount); }, 0);
    const drawingsPrior = (state.drawings || []).filter(function (d) { return d.date >= pr.from && d.date <= pr.to; }).reduce(function (a, d) { return a + num(d.amount); }, 0);
    const priorProfit = prior.surplus;
    let openingCurrentYear = num(c.openingRetainedEarnings) || num(c.openingCash);
    const openingPriorStart = openingCurrentYear - priorProfit + drawingsPrior;
    let closingEquityCur = openingCurrentYear + cur.surplus - drawingsCur;

    const totalEquityAndLiabCur = closingEquityCur + totalLiabilitiesCur;
    if (Math.abs(totalAssetsCur - totalEquityAndLiabCur) > 0.01) {
      closingEquityCur = totalAssetsCur - totalLiabilitiesCur;
    }
    const closingPriorYearEquity = openingCurrentYear;

    const revCat = new Map(); cur.incomes.forEach(function (x) { const k = x.category || 'General income'; revCat.set(k, (revCat.get(k) || 0) + num(x.amount)); });
    const expCat = new Map(); cur.expenses.forEach(function (x) { const k = x.category || 'General expenses'; expCat.set(k, (expCat.get(k) || 0) + num(x.amount)); });
    const revCatPrior = new Map(); prior.incomes.forEach(function (x) { const k = x.category || 'General income'; revCatPrior.set(k, (revCatPrior.get(k) || 0) + num(x.amount)); });
    const expCatPrior = new Map(); prior.expenses.forEach(function (x) { const k = x.category || 'General expenses'; expCatPrior.set(k, (expCatPrior.get(k) || 0) + num(x.amount)); });

    let revRows = '', detailedRevHtml = '';
    revCat.forEach(function (v, k) {
      revRows += '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">' + esc(k) + '</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">' + money(v) + '</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">' + money(revCatPrior.get(k) || 0) + '</td></tr>';
      detailedRevHtml += '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">' + esc(k) + '</td><td style="text-align:right">' + money(v) + '</td></tr>';
    });
    if (!detailedRevHtml) detailedRevHtml = '<tr><td colspan="2" style="color:#64748b">No income recorded</td></tr>';

    let expRows = '', detailedExpHtml = '';
    expCat.forEach(function (v, k) {
      expRows += '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">' + esc(k) + '</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">' + money(v) + '</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">' + money(expCatPrior.get(k) || 0) + '</td></tr>';
      detailedExpHtml += '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">' + esc(k) + '</td><td style="text-align:right">' + money(v) + '</td></tr>';
    });
    if (!detailedExpHtml) detailedExpHtml = '<tr><td colspan="2" style="color:#64748b">No expenses recorded</td></tr>';

    let ppeRows = '';
    assets.forEach(function (a) {
      const dep = assetDepreciation(a, to);
      ppeRows += '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">' + esc(a.name) + '</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">' + money(a.cost) + '</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">(' + money(dep.accum) + ')</td><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0;text-align:right">' + money(dep.nbv) + '</td></tr>';
    });
    if (!ppeRows) ppeRows = '<tr><td colspan="4" style="padding:6px;text-align:center;color:#64748b">No assets registered</td></tr>';

    const assetPurchases = assets.filter(function (a) { return a.date >= from && a.date <= to; }).reduce(function (a, x) { return a + num(x.cost); }, 0);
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
      ['Financial Year End', c.finYearEnd || fmtDate(to)],
      ['Level of Assurance', c.assuranceLevel || 'Compilation Report'],
      ['Prepared By (Accountant)', (c.accName || '—') + (c.accDesignation ? ' · ' + c.accDesignation : (c.accBody ? ' (' + c.accBody + ')' : ''))],
      ['Firm / Practice', (c.accFirm || '—') + (c.accNumber ? ' · No. ' + c.accNumber : '')]
    ];
    let clientRowsHtml = '';
    clientInfoRows.forEach(function (row) {
      clientRowsHtml += '<tr><td style="padding:5px 8px;border:1px solid #cbd5e1;width:38%;font-weight:600;background:#fafcfb">' + esc(row[0]) + '</td><td style="padding:5px 8px;border:1px solid #cbd5e1">' + esc(row[1]) + '</td></tr>';
    });

    const yrCur = parseISO(to).getFullYear(), yrPrior = parseISO(pr.to).getFullYear(), yrStart = parseISO(from).getFullYear();

    return '<div class="afs-doc">' +
      /* PAGE 1: CLIENT INFORMATION / COVER */
      '<div class="afs-page afs-cover-page" style="page-break-after:always;break-after:page;background:#fff;color:#000;padding:10px 0;font-size:12px">' +
        '<div style="border-bottom:3px solid #0f172a;padding-bottom:14px;margin-bottom:18px">' +
          '<div style="font-size:11px;text-transform:uppercase;letter-spacing:.12em;color:#475569;font-weight:700">Annual Financial Statements</div>' +
          '<h1 style="font-size:22px;font-weight:800;margin:4px 0;text-transform:uppercase">' + esc(c.name || 'Organization Name') + '</h1>' +
          (c.regNo ? '<div style="font-size:12.5px;font-weight:600">(Registration number ' + esc(c.regNo) + ')</div>' : '') +
          (isSchool && c.emisNo ? '<div style="font-size:12.5px;font-weight:700;color:#00663f">EMIS Number: ' + esc(c.emisNo) + '</div>' : '') +
          '<div style="font-size:13px;margin-top:6px">Financial Statements for the year ended <b>' + esc(c.finYearEnd || fmtDate(to)) + '</b></div>' +
        '</div>' +
        '<div style="font-size:12px;font-weight:800;background:#f1f5f9;padding:6px 10px;border:1px solid #cbd5e1;margin-bottom:8px">CLIENT &amp; GENERAL INFORMATION</div>' +
        '<table style="width:100%;border-collapse:collapse;font-size:12px"><tbody>' + clientRowsHtml + '</tbody></table>' +
        '<div style="margin-top:18px;padding:12px 14px;border:1px solid #cbd5e1;border-radius:6px;font-size:11.5px;line-height:1.55">' +
          '<b>Preparation &amp; Assurance Statement:</b><br>Prepared by <b>' + esc(c.accName || '—') + '</b>' + (c.accDesignation ? ', ' + esc(c.accDesignation) : '') +
          (c.accFirm ? '<br>Firm: ' + esc(c.accFirm) : '') + (c.accNumber ? '<br>Practice No.: ' + esc(c.accNumber) : '') +
          '<br>' + esc(c.assuranceLevel || 'IFRS for SMEs') +
          '<div style="margin-top:8px"><b>Signed at:</b> ' + esc(c.accCity || '—') + ' · <b>Date:</b> ' + esc(c.accReportDate || todayISO()) + (c.accSecretary ? ' · <b>Secretary:</b> ' + esc(c.accSecretary) : '') + '</div>' +
        '</div>' +
      '</div>' +

      /* PAGE 2: STATEMENT OF FINANCIAL POSITION */
      '<div class="afs-page afs-break" style="page-break-before:always;break-before:page;background:#fff;color:#000;padding:10px 0;font-size:12px">' +
        afsPageHeader(c) +
        '<div style="font-size:12.5px;font-weight:700;margin:8px 0 6px">Statement of Financial Position as at ' + esc(fmtDate(to)) + '</div>' +
        '<table class="afs-table" style="width:100%;border-collapse:collapse;font-size:11.5px">' +
          '<thead><tr><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:left">Figures in Rand</th><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:center;width:50px">Notes</th><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:right;width:110px">' + yrCur + '</th><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:right;width:110px">' + yrPrior + '</th></tr></thead>' +
          '<tbody>' +
            '<tr><td colspan="4" style="padding-top:8px;font-weight:700">ASSETS — Non-Current Assets</td></tr>' +
            '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Property, plant and equipment</td><td style="text-align:center">2</td><td style="text-align:right">' + money(ppeNbvCur) + '</td><td style="text-align:right">' + money(ppeNbvPrior) + '</td></tr>' +
            '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Other non-current financial assets</td><td></td><td style="text-align:right">' + money(otherNCACur) + '</td><td style="text-align:right">' + money(otherNCACur) + '</td></tr>' +
            '<tr style="font-weight:600"><td colspan="2" style="border-top:1px solid #94a3b8">Total Non-Current Assets</td><td style="text-align:right;border-top:1px solid #94a3b8">' + money(totalNonCurAssetsCur) + '</td><td style="text-align:right;border-top:1px solid #94a3b8">' + money(ppeNbvPrior + otherNCACur) + '</td></tr>' +
            '<tr><td colspan="4" style="padding-top:8px;font-weight:700">Current Assets</td></tr>' +
            '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Trade and other receivables</td><td style="text-align:center">3</td><td style="text-align:right">' + money(tradeRecCur) + '</td><td style="text-align:right">' + money(tradeRecCur) + '</td></tr>' +
            '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Inventory</td><td></td><td style="text-align:right">' + money(invCur) + '</td><td style="text-align:right">' + money(invCur) + '</td></tr>' +
            '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Cash and cash equivalents</td><td style="text-align:center">4</td><td style="text-align:right">' + money(Math.max(0, cashCur)) + '</td><td style="text-align:right">' + money(Math.max(0, cashPrior)) + '</td></tr>' +
            '<tr style="font-weight:800"><td colspan="2" style="border-top:1.5px solid #000;border-bottom:1.5px solid #000">TOTAL ASSETS</td><td style="text-align:right;border-top:1.5px solid #000;border-bottom:1.5px solid #000">' + money(totalAssetsCur) + '</td><td style="text-align:right;border-top:1.5px solid #000;border-bottom:1.5px solid #000">' + money(ppeNbvPrior + otherNCACur + tradeRecCur + invCur + Math.max(0, cashPrior)) + '</td></tr>' +
            '<tr><td colspan="4" style="padding-top:8px;font-weight:700">EQUITY AND LIABILITIES</td></tr>' +
            '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">' + getTerm('retained') + ' (' + getTerm('equity') + ')</td><td></td><td style="text-align:right">' + money(closingEquityCur) + '</td><td style="text-align:right">' + money(closingPriorYearEquity) + '</td></tr>' +
            '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Long-term loans</td><td style="text-align:center">5</td><td style="text-align:right">' + money(loansCur) + '</td><td style="text-align:right">' + money(loansCur) + '</td></tr>' +
            '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Deferred tax liability</td><td></td><td style="text-align:right">' + money(defTaxCur) + '</td><td style="text-align:right">' + money(defTaxCur) + '</td></tr>' +
            '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Trade and other payables</td><td style="text-align:center">6</td><td style="text-align:right">' + money(tradePayCur) + '</td><td style="text-align:right">' + money(tradePayCur) + '</td></tr>' +
            '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Bank overdraft</td><td style="text-align:center">4</td><td style="text-align:right">' + (bankOverdraftCur ? money(bankOverdraftCur) : '-') + '</td><td style="text-align:right">' + (cashPrior < 0 ? money(Math.abs(cashPrior)) : '-') + '</td></tr>' +
            '<tr style="font-weight:800"><td colspan="2" style="border-top:1.5px solid #000;border-bottom:1.5px solid #000">TOTAL EQUITY AND LIABILITIES</td><td style="text-align:right;border-top:1.5px solid #000;border-bottom:1.5px solid #000">' + money(totalEquityAndLiabCur) + '</td><td style="text-align:right;border-top:1.5px solid #000;border-bottom:1.5px solid #000">' + money(closingPriorYearEquity + tradePayCur + loansCur + defTaxCur) + '</td></tr>' +
          '</tbody>' +
        '</table>' +
      '</div>' +

      /* PAGE 3: STATEMENT OF COMPREHENSIVE INCOME */
      '<div class="afs-page afs-break" style="page-break-before:always;break-before:page;background:#fff;color:#000;padding:10px 0;font-size:12px">' +
        afsPageHeader(c) +
        '<div style="font-size:12.5px;font-weight:700;margin:8px 0 6px">Statement of Comprehensive Income</div>' +
        '<table class="afs-table" style="width:100%;border-collapse:collapse;font-size:11.5px">' +
          '<thead><tr><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:left">Figures in Rand</th><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:center;width:50px">Notes</th><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:right;width:110px">' + yrCur + '</th><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:right;width:110px">' + yrPrior + '</th></tr></thead>' +
          '<tbody>' +
            '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">' + esc(revLabel) + '</td><td style="text-align:center">7</td><td style="text-align:right">' + money(cur.revenue) + '</td><td style="text-align:right">' + money(prior.revenue) + '</td></tr>' +
            '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Operating expenses</td><td style="text-align:center">8</td><td style="text-align:right">(' + money(cur.spend) + ')</td><td style="text-align:right">(' + money(prior.spend) + ')</td></tr>' +
            '<tr style="font-weight:800"><td style="border-top:1.5px solid #000;border-bottom:1.5px solid #000">' + (isNonProfit ? 'Surplus / (Deficit) for the year' : 'Profit / (Loss) for the year') + '</td><td style="border-top:1.5px solid #000;border-bottom:1.5px solid #000"></td><td style="text-align:right;border-top:1.5px solid #000;border-bottom:1.5px solid #000">' + money(cur.surplus) + '</td><td style="text-align:right;border-top:1.5px solid #000;border-bottom:1.5px solid #000">' + money(prior.surplus) + '</td></tr>' +
            '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Other comprehensive income</td><td></td><td style="text-align:right">-</td><td style="text-align:right">-</td></tr>' +
            '<tr style="font-weight:800"><td style="border-top:1.5px solid #000;border-bottom:1.5px solid #000">Total comprehensive ' + (cur.surplus >= 0 ? 'income' : 'loss') + ' for the year</td><td style="border-top:1.5px solid #000;border-bottom:1.5px solid #000"></td><td style="text-align:right;border-top:1.5px solid #000;border-bottom:1.5px solid #000">' + money(cur.surplus) + '</td><td style="text-align:right;border-top:1.5px solid #000;border-bottom:1.5px solid #000">' + money(prior.surplus) + '</td></tr>' +
          '</tbody>' +
        '</table>' +
      '</div>' +

      /* PAGE 4: STATEMENT OF CHANGES IN EQUITY */
      '<div class="afs-page afs-break" style="page-break-before:always;break-before:page;background:#fff;color:#000;padding:10px 0;font-size:12px">' +
        afsPageHeader(c) +
        '<div style="font-size:12.5px;font-weight:700;margin:8px 0 6px">Statement of Changes in Equity</div>' +
        '<table class="afs-table" style="width:100%;border-collapse:collapse;font-size:11.5px">' +
          '<thead><tr><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:left">Figures in Rand</th><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:right;width:150px">' + getTerm('retained') + '</th><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:right;width:150px">Total ' + getTerm('equity').toLowerCase() + '</th></tr></thead>' +
          '<tbody>' +
            '<tr style="font-weight:600"><td style="padding:4px 6px;border-top:1px solid #94a3b8">Balance at 01 March ' + (parseISO(pr.from).getFullYear() - 1) + '</td><td style="text-align:right;border-top:1px solid #94a3b8">' + money(openingPriorStart) + '</td><td style="text-align:right;border-top:1px solid #94a3b8">' + money(openingPriorStart) + '</td></tr>' +
            '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">' + (isNonProfit ? 'Surplus / (Deficit)' : 'Profit / (Loss)') + ' for the year</td><td style="text-align:right">' + money(prior.surplus) + '</td><td style="text-align:right">' + money(prior.surplus) + '</td></tr>' +
            '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Other comprehensive income</td><td style="text-align:right">-</td><td style="text-align:right">-</td></tr>' +
            '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Drawings / distributions</td><td style="text-align:right">(' + money(drawingsPrior) + ')</td><td style="text-align:right">(' + money(drawingsPrior) + ')</td></tr>' +
            '<tr style="font-weight:800"><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000">Balance at 01 March ' + yrStart + '</td><td style="text-align:right;border-top:1.5px solid #000;border-bottom:1.5px solid #000">' + money(openingCurrentYear) + '</td><td style="text-align:right;border-top:1.5px solid #000;border-bottom:1.5px solid #000">' + money(openingCurrentYear) + '</td></tr>' +
            '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">' + (isNonProfit ? 'Surplus / (Deficit)' : 'Profit / (Loss)') + ' for the year</td><td style="text-align:right">' + money(cur.surplus) + '</td><td style="text-align:right">' + money(cur.surplus) + '</td></tr>' +
            '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Other comprehensive income</td><td style="text-align:right">-</td><td style="text-align:right">-</td></tr>' +
            '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Drawings / distributions</td><td style="text-align:right">(' + money(drawingsCur) + ')</td><td style="text-align:right">(' + money(drawingsCur) + ')</td></tr>' +
            '<tr style="font-weight:800"><td style="padding:5px 6px;border-top:1.5px solid #000;border-bottom:1.5px solid #000">Balance at ' + esc(fmtDate(to)) + '</td><td style="text-align:right;border-top:1.5px solid #000;border-bottom:1.5px solid #000">' + money(closingEquityCur) + '</td><td style="text-align:right;border-top:1.5px solid #000;border-bottom:1.5px solid #000">' + money(closingEquityCur) + '</td></tr>' +
          '</tbody>' +
        '</table>' +
      '</div>' +

      /* PAGE 5: STATEMENT OF CASH FLOWS */
      '<div class="afs-page afs-break" style="page-break-before:always;break-before:page;background:#fff;color:#000;padding:10px 0;font-size:12px">' +
        afsPageHeader(c) +
        '<div style="font-size:12.5px;font-weight:700;margin:8px 0 6px">Statement of Cash Flows</div>' +
        '<table class="afs-table" style="width:100%;border-collapse:collapse;font-size:11.5px">' +
          '<thead><tr><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:left">Figures in Rand</th><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:center;width:50px">Notes</th><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:right;width:110px">' + yrCur + '</th><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:right;width:110px">' + yrPrior + '</th></tr></thead>' +
          '<tbody>' +
            '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Cash generated from operations</td><td></td><td style="text-align:right">' + money(cur.surplus) + '</td><td style="text-align:right">' + money(prior.surplus) + '</td></tr>' +
            '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Purchase of property, plant and equipment</td><td style="text-align:center">2</td><td style="text-align:right">(' + money(assetPurchases) + ')</td><td style="text-align:right">-</td></tr>' +
            '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Drawings / financing movements</td><td></td><td style="text-align:right">(' + money(drawingsCur) + ')</td><td style="text-align:right">(' + money(drawingsPrior) + ')</td></tr>' +
            '<tr style="font-weight:800"><td style="border-top:1.5px solid #000;border-bottom:1.5px solid #000">Total cash movement for the year</td><td style="border-top:1.5px solid #000;border-bottom:1.5px solid #000"></td><td style="text-align:right;border-top:1.5px solid #000;border-bottom:1.5px solid #000">' + money(netCashMovement) + '</td><td style="text-align:right;border-top:1.5px solid #000;border-bottom:1.5px solid #000">' + money(prior.surplus) + '</td></tr>' +
            '<tr><td style="padding:4px 6px;border-bottom:1px solid #e2e8f0">Cash at beginning of year</td><td></td><td style="text-align:right">' + money(cashPrior) + '</td><td style="text-align:right">' + money(cashPrior - prior.surplus) + '</td></tr>' +
            '<tr style="font-weight:800"><td style="border-top:1.5px solid #000;border-bottom:1.5px solid #000">Total cash at end of year</td><td style="text-align:center;border-top:1.5px solid #000;border-bottom:1.5px solid #000">4</td><td style="text-align:right;border-top:1.5px solid #000;border-bottom:1.5px solid #000">' + money(cashCur) + '</td><td style="text-align:right;border-top:1.5px solid #000;border-bottom:1.5px solid #000">' + money(cashPrior) + '</td></tr>' +
          '</tbody>' +
        '</table>' +
      '</div>' +

      /* PAGE 6: ACCOUNTING POLICIES */
      '<div class="afs-page afs-break" style="page-break-before:always;break-before:page;background:#fff;color:#000;padding:10px 0;font-size:12px">' +
        afsPageHeader(c) +
        '<div style="font-size:12.5px;font-weight:700;margin:8px 0 6px">Accounting Policies</div>' +
        '<div style="font-size:11.5px;line-height:1.6">' +
          '<h4 style="margin:8px 0 4px">1. Basis of preparation</h4>' +
          '<p>The financial statements have been prepared on a going concern basis in accordance with the International Financial Reporting Standard for Small and Medium-sized Entities (IFRS for SMEs). They are presented in South African Rands on the historical cost basis.</p>' +
          '<h4 style="margin:8px 0 4px">1.1 Property, plant and equipment</h4>' +
          '<p>Stated at cost less accumulated depreciation and impairment losses. Depreciation is provided on the straight-line basis over the estimated useful lives of the assets.</p>' +
          '<h4 style="margin:8px 0 4px">1.2 Financial instruments</h4>' +
          '<p>Trade receivables, trade payables, loans and cash balances are measured at amortised cost using the effective interest method where applicable.</p>' +
          '<h4 style="margin:8px 0 4px">1.3 Tax</h4>' +
          '<p>' + (isSchool ? 'The school is exempt from income tax in terms of section 10(1)(qA) of the Income Tax Act.' : isNonProfit ? 'The entity is approved as a Public Benefit Organisation under section 30 of the Income Tax Act; receipts and accruals are exempt under section 10(1)(nC).' : 'Current tax is provided on taxable income at the prevailing statutory rate.') + '</p>' +
          '<h4 style="margin:8px 0 4px">1.4 Revenue / Income recognition</h4>' +
          '<p>Revenue is recognised when significant risks and rewards of ownership transfer or services are rendered and the amount can be measured reliably.</p>' +
        '</div>' +
      '</div>' +

      /* PAGE 7: NOTES */
      '<div class="afs-page afs-break" style="page-break-before:always;break-before:page;background:#fff;color:#000;padding:10px 0;font-size:12px">' +
        afsPageHeader(c) +
        '<div style="font-size:12.5px;font-weight:700;margin:8px 0 6px">Notes to the Financial Statements</div>' +
        '<h4 style="margin:8px 0 4px">2. Property, plant and equipment</h4>' +
        '<table class="afs-table" style="width:100%;border-collapse:collapse;font-size:11px">' +
          '<thead><tr><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:left">Asset</th><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:right">Cost</th><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:right">Accumulated depreciation</th><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:right">Carrying value (NBV)</th></tr></thead>' +
          '<tbody>' + ppeRows + '<tr style="font-weight:600"><td style="border-top:1px solid #94a3b8">Total</td><td style="text-align:right;border-top:1px solid #94a3b8">' + money(ppeCostCur) + '</td><td style="text-align:right;border-top:1px solid #94a3b8">(' + money(ppeAccumCur) + ')</td><td style="text-align:right;border-top:1px solid #94a3b8">' + money(ppeNbvCur) + '</td></tr></tbody>' +
        '</table>' +
        '<h4 style="margin:12px 0 4px">3. Trade and other receivables</h4><p style="font-size:11.5px">Trade receivables: <b>' + money(tradeRecCur) + '</b></p>' +
        '<h4 style="margin:12px 0 4px">4. Cash and cash equivalents</h4><p style="font-size:11.5px">Cash and cash equivalents at period end: <b>' + money(cashCur) + '</b></p>' +
        '<h4 style="margin:12px 0 4px">5. Non-current liabilities</h4><p style="font-size:11.5px">Long-term loans: <b>' + money(loansCur) + '</b> · Deferred tax: <b>' + money(defTaxCur) + '</b></p>' +
        '<h4 style="margin:12px 0 4px">6. Trade and other payables</h4><p style="font-size:11.5px">Trade payables: <b>' + money(tradePayCur) + '</b></p>' +
        '<h4 style="margin:12px 0 4px">7. ' + esc(revLabel) + '</h4>' +
        '<table class="afs-table" style="width:100%;border-collapse:collapse;font-size:11px">' +
          '<thead><tr><th style="border-bottom:1.5px solid #000;padding:3px 6px;text-align:left">Category</th><th style="border-bottom:1.5px solid #000;padding:3px 6px;text-align:right">' + yrCur + '</th><th style="border-bottom:1.5px solid #000;padding:3px 6px;text-align:right">' + yrPrior + '</th></tr></thead>' +
          '<tbody>' + (revRows || '<tr><td colspan="3" style="color:#64748b">None recorded</td></tr>') + '<tr style="font-weight:600"><td style="border-top:1px solid #94a3b8">Total</td><td style="text-align:right;border-top:1px solid #94a3b8">' + money(cur.revenue) + '</td><td style="text-align:right;border-top:1px solid #94a3b8">' + money(prior.revenue) + '</td></tr></tbody>' +
        '</table>' +
        '<h4 style="margin:12px 0 4px">8. Operating expenses</h4>' +
        '<table class="afs-table" style="width:100%;border-collapse:collapse;font-size:11px">' +
          '<thead><tr><th style="border-bottom:1.5px solid #000;padding:3px 6px;text-align:left">Category</th><th style="border-bottom:1.5px solid #000;padding:3px 6px;text-align:right">' + yrCur + '</th><th style="border-bottom:1.5px solid #000;padding:3px 6px;text-align:right">' + yrPrior + '</th></tr></thead>' +
          '<tbody>' + (expRows || '<tr><td colspan="3" style="color:#64748b">None recorded</td></tr>') + '<tr style="font-weight:600"><td style="border-top:1px solid #94a3b8">Total operating expenses</td><td style="text-align:right;border-top:1px solid #94a3b8">' + money(cur.spend) + '</td><td style="text-align:right;border-top:1px solid #94a3b8">' + money(prior.spend) + '</td></tr></tbody>' +
        '</table>' +
      '</div>' +

      /* PAGE 8: DETAILED INCOME STATEMENT */
      '<div class="afs-page afs-break" style="page-break-before:always;break-before:page;background:#fff;color:#000;padding:10px 0;font-size:12px">' +
        afsPageHeader(c) +
        '<div style="font-size:12.5px;font-weight:700;margin:8px 0 6px">Detailed Income Statement (Supplementary — Unaudited)</div>' +
        '<table class="afs-table" style="width:100%;border-collapse:collapse;font-size:11.5px">' +
          '<thead><tr><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:left">Figures in Rand</th><th style="border-bottom:1.5px solid #000;padding:4px 6px;text-align:right;width:130px">' + yrCur + '</th></tr></thead>' +
          '<tbody>' +
            '<tr><td colspan="2" style="padding-top:8px;font-weight:700">INCOME</td></tr>' + detailedRevHtml +
            '<tr style="font-weight:600"><td style="border-top:1px solid #94a3b8">Total Income</td><td style="text-align:right;border-top:1px solid #94a3b8">' + money(cur.revenue) + '</td></tr>' +
            '<tr><td colspan="2" style="padding-top:10px;font-weight:700">EXPENDITURE</td></tr>' + detailedExpHtml +
            '<tr style="font-weight:600"><td style="border-top:1px solid #94a3b8">Total Expenditure</td><td style="text-align:right;border-top:1px solid #94a3b8">' + money(cur.spend) + '</td></tr>' +
            '<tr style="font-weight:800"><td style="border-top:1.5px solid #000;border-bottom:1.5px solid #000">NET ' + (cur.surplus >= 0 ? 'SURPLUS' : 'DEFICIT') + ' FOR THE PERIOD</td><td style="text-align:right;border-top:1.5px solid #000;border-bottom:1.5px solid #000">' + money(cur.surplus) + '</td></tr>' +
          '</tbody>' +
        '</table>' +
      '</div>' +
    '</div>';
  }

  function renderReports(from, to) {
    if (!from || !to) { const r = getPeriodRange(); from = r.from; to = r.to; }
    const pack = document.getElementById('afsPack');
    if (pack) pack.innerHTML = buildAfsHtml(from, to);
    const clCash = cashUpTo(to), bankBal = num(state.company.bankBalance), recEl = document.getElementById('stmtReconciliation');
    if (recEl) {
      recEl.innerHTML = '<table class="stmt"><tr><td>Cash per books (computed)</td><td class="r">' + money(clCash) + '</td></tr><tr><td>Closing bank statement balance</td><td class="r">' + money(bankBal) + '</td></tr><tr class="grand"><td>Difference</td><td class="r">' + money(bankBal - clCash) + '</td></tr></table>';
    }
  }

  function renderTaxView(from, to) {
    const v = computeVat201(from, to), inc = filterRange(state.incomes, from, to), exp = filterRange(state.expenses, from, to);
    const profit = sumAmt(inc) - sumAmt(exp);
    const tax = state.company.sbcEnabled ? saSbcTax(profit) : Math.max(0, profit) * (num(state.company.incomeTaxRate) || 27) / 100;
    if ($('#taxVat')) $('#taxVat').innerHTML = '<div class="sub-grid"><div><span class="k">VAT Rate</span><span class="v">' + v.rate + '%</span></div><div><span class="k">Output tax</span><span class="v">' + money(v.outputTax) + '</span></div><div><span class="k">Input tax</span><span class="v">' + money(v.inputTax) + '</span></div><div><span class="k">Net VAT</span><span class="v"><b>' + money(v.vatPayable) + '</b></span></div></div><p class="small">Submit on SARS eFiling: <a href="' + SARS_EFILING_URL + '" target="_blank" rel="noopener">' + SARS_EFILING_URL + '</a></p>';
    if ($('#taxIncome')) $('#taxIncome').innerHTML = '<div class="sub-grid"><div><span class="k">Profit</span><span class="v">' + money(profit) + '</span></div><div><span class="k">Basis</span><span class="v">' + (state.company.sbcEnabled ? 'SBC Scale' : 'Flat ' + (state.company.incomeTaxRate || 27) + '%') + '</span></div><div><span class="k">Estimated tax</span><span class="v"><b>' + money(tax) + '</b></span></div></div>';
  }

  function renderEfiling(from, to) {
    const v = computeVat201(from, to), e = computeEmp201(from, to), p = computeIrp6(from, to);
    if (!from || !to) { const r = getPeriodRange(); from = r.from; to = r.to; }
    const profit = sumAmt(filterRange(state.incomes, from, to)) - sumAmt(filterRange(state.expenses, from, to));
    const itrTax = state.company.sbcEnabled ? saSbcTax(profit) : Math.max(0, profit) * (num(state.company.incomeTaxRate) || 27) / 100;
    if ($('#vat201Body')) $('#vat201Body').innerHTML = '<div class="sub-grid"><div><span class="k">Period</span><span class="v">' + v.from + ' → ' + v.to + '</span></div><div><span class="k">VAT No</span><span class="v">' + esc(v.refs.vatNo) + '</span></div><div><span class="k">Output Tax</span><span class="v">' + money(v.outputTax) + '</span></div><div><span class="k">Input Tax</span><span class="v">' + money(v.inputTax) + '</span></div><div><span class="k">Net VAT Payable</span><span class="v"><b>' + money(v.vatPayable) + '</b></span></div></div><p class="small"><a href="' + SARS_EFILING_URL + '" target="_blank" rel="noopener">🔗 Submit VAT201 on SARS eFiling →</a></p>';
    if ($('#emp201Body')) $('#emp201Body').innerHTML = '<div class="sub-grid"><div><span class="k">Period</span><span class="v">' + e.from + ' → ' + e.to + '</span></div><div><span class="k">Employees</span><span class="v">' + e.employeeCount + '</span></div><div><span class="k">PAYE</span><span class="v">' + money(e.paye) + '</span></div><div><span class="k">UIF Total</span><span class="v">' + money(e.uifEmployee + e.uifEmployer) + '</span></div><div><span class="k">SDL</span><span class="v">' + money(e.sdl) + '</span></div><div><span class="k">Total Due</span><span class="v"><b>' + money(e.total) + '</b></span></div></div><p class="small"><a href="' + SARS_EFILING_URL + '" target="_blank" rel="noopener">🔗 Submit EMP201 on SARS eFiling →</a></p>';
    if ($('#irp6Body')) $('#irp6Body').innerHTML = '<div class="sub-grid"><div><span class="k">Profit YTD</span><span class="v">' + money(p.profit) + '</span></div><div><span class="k">Annualised</span><span class="v">' + money(p.annualised) + '</span></div><div><span class="k">Est. Annual Tax</span><span class="v">' + money(p.annualTax) + '</span></div><div><span class="k">1st / 2nd Payment</span><span class="v">' + money(p.firstPeriod) + ' / ' + money(p.secondPeriod) + '</span></div></div><p class="small"><a href="' + SARS_EFILING_URL + '" target="_blank" rel="noopener">🔗 Submit IRP6 on SARS eFiling →</a></p>';
    if ($('#itr14Body')) $('#itr14Body').innerHTML = '<div class="sub-grid"><div><span class="k">Revenue</span><span class="v">' + money(sumAmt(filterRange(state.incomes, from, to))) + '</span></div><div><span class="k">Expenses</span><span class="v">' + money(sumAmt(filterRange(state.expenses, from, to))) + '</span></div><div><span class="k">Taxable Profit</span><span class="v">' + money(profit) + '</span></div><div><span class="k">Est. Tax</span><span class="v">' + money(itrTax) + '</span></div></div><p class="small"><a href="' + SARS_EFILING_URL + '" target="_blank" rel="noopener">🔗 Submit ITR14 on SARS eFiling →</a></p>';
    renderFilingLog('#efilingFilings', {});
  }

  /* -------------------- 13. LABOUR & COIDA W.As.8 -------------------- */
  function renderLabour(from, to) {
    if (!from || !to) { const r = getPeriodRange(); from = r.from; to = r.to; }
    const u = computeUif(from, to), r = computeRoe();
    if ($('#labourKpis')) $('#labourKpis').innerHTML =
      '<div class="kpi"><div class="kpi-label">Employees</div><div class="kpi-value">' + u.employeeCount + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">UIF Total</div><div class="kpi-value">' + money0(u.totals.total) + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">Annual Earnings (ROE)</div><div class="kpi-value">' + money0(r.totalEarnings) + '</div></div>';
    if ($('#uifBody')) $('#uifBody').innerHTML = '<div class="sub-grid"><div><span class="k">Employee 1%</span><span class="v">' + money(u.totals.employee) + '</span></div><div><span class="k">Employer 1%</span><span class="v">' + money(u.totals.employer) + '</span></div><div><span class="k">Total UIF</span><span class="v"><b>' + money(u.totals.total) + '</b></span></div></div><p class="small"><a href="' + UFILING_URL + '" target="_blank" rel="noopener">🔗 Declare on uFiling →</a></p>';
    if ($('#roeBody')) $('#roeBody').innerHTML = '<div class="sub-grid"><div><span class="k">Tax Year</span><span class="v">' + r.from + ' → ' + r.to + '</span></div><div><span class="k">Employees</span><span class="v">' + money(r.employeeEarnings) + '</span></div><div><span class="k">Directors</span><span class="v">' + money(r.directorEarnings) + '</span></div><div><span class="k">Total Earnings</span><span class="v"><b>' + money(r.totalEarnings) + '</b></span></div></div><p class="small"><a href="' + CF_ONLINE_URL + '" target="_blank" rel="noopener">🔗 Submit ROE on CF Online →</a></p>';

    const hasLgsNo = !!state.company.lgsNumber, hasLgsDate = !!state.company.lgsExpiry;
    const lgsDays = hasLgsDate ? daysUntil(state.company.lgsExpiry) : null;
    let lgsOk = false, lgsTitle = '⚠ Missing Letter of Good Standing', lgsDetail = 'Enter your LGS number and expiry date above.';
    if (hasLgsNo && hasLgsDate) {
      if (lgsDays < 0) { lgsTitle = '⚠ Letter of Good Standing expired'; lgsDetail = state.company.lgsNumber + ' — expired ' + state.company.lgsExpiry; }
      else if (lgsDays <= 30) { lgsOk = true; lgsTitle = '⚠ LGS expires in ' + lgsDays + ' day(s)'; lgsDetail = state.company.lgsNumber + ' — expires ' + state.company.lgsExpiry; }
      else { lgsOk = true; lgsTitle = '✓ Letter of Good Standing valid'; lgsDetail = state.company.lgsNumber + ' — expires ' + state.company.lgsExpiry + ' (' + lgsDays + ' days left)'; }
    }
    if ($('#lgsStatus')) $('#lgsStatus').innerHTML = '<div class="bs-check ' + (lgsOk && lgsDays > 30 ? 'ok' : 'warn') + '"><div class="bs-check-row"><b>' + esc(lgsTitle) + '</b><span>' + esc(lgsDetail) + '</span></div></div>';
    renderFilingLog('#labourFilings', { filter: function (f) { return f.type === 'UIF' || f.type === 'COIDA-ROE'; }, limit: 10, showKpis: false });
    renderRoePreview();
  }

  function buildRoeHtml() {
    const c = (state && state.company) || {};
    const coidaRef = c.coidaRef || '—', lgsNo = c.lgsNumber || '—', industry = c.industryCode || '—';
    const now = new Date(), year = now.getMonth() >= 2 ? now.getFullYear() : now.getFullYear() - 1;
    const assessmentYear = year + '/' + (year + 1), startDate = '01 March ' + year, endDate = '28 February ' + (year + 1);
    const emps = (state && state.employees) || [];
    const employees = emps.filter(function (e) { return !e.isDirector; }), directors = emps.filter(function (e) { return e.isDirector; });
    const CAP = 668000;
    let totalEmpEarnings = 0, totalDirEarnings = 0;
    employees.forEach(function (e) { totalEmpEarnings += Math.min(num(e.gross) * 12, CAP); });
    directors.forEach(function (e) { totalDirEarnings += Math.min(num(e.gross) * 12, CAP); });
    const empMonthly = totalEmpEarnings / 12, dirMonthly = totalDirEarnings / 12, grandTotal = totalEmpEarnings + totalDirEarnings;
    const months = ['Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb'];
    let monthlyRows = '';
    months.forEach(function (m) {
      monthlyRows += '<tr><td style="padding:3px 4px;border:1px solid #94a3b8">' + m + '</td><td style="padding:3px 4px;border:1px solid #94a3b8;text-align:right">' + employees.length + '</td><td style="padding:3px 4px;border:1px solid #94a3b8;text-align:right">' + money(empMonthly) + '</td><td style="padding:3px 4px;border:1px solid #94a3b8;text-align:right">' + directors.length + '</td><td style="padding:3px 4px;border:1px solid #94a3b8;text-align:right">' + money(dirMonthly) + '</td></tr>';
    });

    return '<div class="roe-responsive" style="font-family:Arial,Helvetica,sans-serif;color:#000;background:#fff;padding:8px;font-size:10.5px;line-height:1.35;max-width:100%;overflow-x:auto;">' +
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;border-bottom:2px solid #000;padding-bottom:8px;margin-bottom:10px;">' +
        '<div style="min-width:200px;flex:1"><div style="font-size:14px;font-weight:800;">DEPARTMENT OF EMPLOYMENT AND LABOUR</div><div style="font-size:11px;font-weight:700;">REPUBLIC OF SOUTH AFRICA</div><div style="margin-top:4px;font-weight:700;">COIDA, 1993 (Act 130 of 1993) Section 82(1)</div></div>' +
        '<div style="text-align:right;min-width:170px"><div style="font-size:15px;font-weight:800;">RETURN OF EARNINGS</div><div style="font-size:12px;font-weight:700;">W.As. 8</div><div style="margin-top:3px;">Period: <b>' + startDate + ' – ' + endDate + '</b></div><div>Date: <b>' + todayISO() + '</b></div></div>' +
      '</div>' +
      '<div style="overflow-x:auto;margin-bottom:10px"><table style="width:100%;border-collapse:collapse;font-size:10.5px;min-width:480px"><tbody>' +
        '<tr><td style="padding:3px 5px;border:1px solid #94a3b8;font-weight:700">Reference / CA No</td><td style="padding:3px 5px;border:1px solid #94a3b8">' + esc(coidaRef) + '</td><td style="padding:3px 5px;border:1px solid #94a3b8;font-weight:700">Industry Code</td><td style="padding:3px 5px;border:1px solid #94a3b8">' + esc(industry) + '</td></tr>' +
        '<tr><td style="padding:3px 5px;border:1px solid #94a3b8;font-weight:700">LGS No</td><td style="padding:3px 5px;border:1px solid #94a3b8">' + esc(lgsNo) + '</td><td style="padding:3px 5px;border:1px solid #94a3b8;font-weight:700">LGS Expiry</td><td style="padding:3px 5px;border:1px solid #94a3b8">' + esc(c.lgsExpiry || '—') + '</td></tr>' +
      '</tbody></table></div>' +
      '<div style="font-weight:800;background:#e2e8f0;padding:4px 6px;border:1px solid #94a3b8;margin-bottom:6px;">PART 1: EMPLOYER PARTICULARS</div>' +
      '<div style="overflow-x:auto;margin-bottom:10px"><table style="width:100%;border-collapse:collapse;font-size:10.5px;min-width:480px"><tbody>' +
        '<tr><td style="padding:3px 5px;border:1px solid #94a3b8;width:38%;font-weight:700">1.1 Co/CC Registration name</td><td style="padding:3px 5px;border:1px solid #94a3b8">' + esc(c.name || '—') + '</td></tr>' +
        '<tr><td style="padding:3px 5px;border:1px solid #94a3b8;font-weight:700">1.3 Co/CC number</td><td style="padding:3px 5px;border:1px solid #94a3b8">' + esc(c.regNo || '—') + '</td></tr>' +
        '<tr><td style="padding:3px 5px;border:1px solid #94a3b8;font-weight:700">1.5 UIF no.</td><td style="padding:3px 5px;border:1px solid #94a3b8">' + esc(c.uifRegNo || c.uifRef || '—') + '</td></tr>' +
        '<tr><td style="padding:3px 5px;border:1px solid #94a3b8;font-weight:700">1.6/1.7 Address</td><td style="padding:3px 5px;border:1px solid #94a3b8">' + esc(c.address || '—') + '</td></tr>' +
        '<tr><td style="padding:3px 5px;border:1px solid #94a3b8;font-weight:700">1.8 Telephone</td><td style="padding:3px 5px;border:1px solid #94a3b8">' + esc(c.phone || '—') + '</td></tr>' +
        '<tr><td style="padding:3px 5px;border:1px solid #94a3b8;font-weight:700">1.11 Email</td><td style="padding:3px 5px;border:1px solid #94a3b8">' + esc(c.email || '—') + '</td></tr>' +
        '<tr><td style="padding:3px 5px;border:1px solid #94a3b8;font-weight:700">1.12 Particulars</td><td style="padding:3px 5px;border:1px solid #94a3b8">' + esc(c.natureOfBusiness || c.industryCode || 'Business operations') + '</td></tr>' +
        '<tr><td style="padding:3px 5px;border:1px solid #94a3b8;font-weight:700">1.13 Status</td><td style="padding:3px 5px;border:1px solid #94a3b8">Ongoing</td></tr>' +
      '</tbody></table></div>' +
      '<div style="font-weight:800;background:#e2e8f0;padding:4px 6px;border:1px solid #94a3b8;margin-bottom:6px;">PART 2: DECLARATION OF EARNINGS (' + assessmentYear + ')</div>' +
      '<p style="margin:0 0 6px;font-size:10px">Maximum earnings per employee/director: <b>' + money(CAP) + '</b> p.a.</p>' +
      '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:10px;min-width:500px">' +
        '<thead><tr style="background:#f1f5f9"><th style="padding:4px;border:1px solid #94a3b8;text-align:left">Month</th><th style="padding:4px;border:1px solid #94a3b8">Emp Count</th><th style="padding:4px;border:1px solid #94a3b8">Emp Earnings</th><th style="padding:4px;border:1px solid #94a3b8">Dir Count</th><th style="padding:4px;border:1px solid #94a3b8">Dir Earnings</th></tr></thead>' +
        '<tbody>' + monthlyRows + '<tr style="font-weight:800;background:#f8fafc"><td style="padding:4px;border:1px solid #94a3b8">Total</td><td style="padding:4px;border:1px solid #94a3b8;text-align:right">—</td><td style="padding:4px;border:1px solid #94a3b8;text-align:right">' + money(totalEmpEarnings) + '</td><td style="padding:4px;border:1px solid #94a3b8;text-align:right">—</td><td style="padding:4px;border:1px solid #94a3b8;text-align:right">' + money(totalDirEarnings) + '</td></tr></tbody>' +
      '</table></div>' +
      '<table style="width:100%;border-collapse:collapse;font-size:10.5px;margin-top:8px"><tbody>' +
        '<tr><td style="padding:5px;border:1px solid #94a3b8;width:45%;font-weight:700">Grand Total of Earnings</td><td style="padding:5px;border:1px solid #94a3b8;font-size:13px;font-weight:800">' + money(grandTotal) + '</td></tr>' +
        '<tr><td style="padding:5px;border:1px solid #94a3b8;font-weight:700">State in words</td><td style="padding:5px;border:1px solid #94a3b8">' + esc(numberToWords(grandTotal)) + '</td></tr>' +
      '</tbody></table>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-top:10px;font-size:10.5px">' +
        '<div style="border:1px solid #94a3b8;padding:8px"><div style="font-weight:800;margin-bottom:4px">Declaration by Employer</div><div>Name: ' + esc(c.accName || c.name || '—') + '</div><div>Designation: Director / Owner</div><div>Date: ' + todayISO() + ' · Tel: ' + esc(c.phone || '—') + '</div></div>' +
        '<div style="border:1px solid #94a3b8;padding:8px"><div style="font-weight:800;margin-bottom:4px">Agent / Payroll Admin</div><div>Name: ' + esc(c.accName || '—') + ' · Firm: ' + esc(c.accFirm || '—') + '</div><div>Qualification: ' + esc(c.accDesignation || c.accBody || '—') + '</div><div>Date: ' + todayISO() + '</div></div>' +
      '</div>' +
      '<div style="margin-top:8px;font-size:9px;color:#475569;border-top:1px solid #94a3b8;padding-top:5px">Submit online: <a href="' + CF_ONLINE_URL + '" target="_blank" rel="noopener">' + CF_ONLINE_URL + '</a> · UIF: <a href="' + UFILING_URL + '" target="_blank" rel="noopener">' + UFILING_URL + '</a></div>' +
    '</div>';
  }

  function renderRoePreview() { const el = document.getElementById('roePreview'); if (el && state) el.innerHTML = buildRoeHtml(); }
  function printRoeDoc() { printHtml('<div class="print-doc">' + buildRoeHtml() + '</div>'); }

  /* -------------------- 14. SETTINGS, TEAM, AUDIT -------------------- */
  function renderSettings() {
    $$('[data-setting]').forEach(function (el) {
      const parts = el.dataset.setting.split('.'), obj = state[parts[0]], key = parts[1];
      if (!obj) return;
      if (document.activeElement === el) return;
      if (el.type === 'checkbox') el.checked = !!obj[key];
      else el.value = obj[key] != null ? obj[key] : '';
    });
    loadAuditLogs();
    renderTeamTable();
    const sub = state.subscription;
    if ($('#subCard')) {
      if (sub) {
        const days = daysUntil(sub.end);
        $('#subCard').innerHTML = '<h3>Subscription</h3><div class="sub-grid"><div><span class="k">Plan</span><span class="v">' + esc(sub.plan || 'annual') + '</span></div><div><span class="k">Ends</span><span class="v"><b>' + esc(sub.end) + '</b></span></div><div><span class="k">Days left</span><span class="v">' + (days >= 0 ? days + ' day(s)' : 'Expired') + '</span></div><div><span class="k">Reference</span><span class="v">' + esc(sub.reference || '—') + '</span></div></div>';
      } else {
        $('#subCard').innerHTML = '<h3>Subscription</h3><p class="muted">Local demo / member workspace.</p>';
      }
    }
  }

  function renderAuditTableFromState() {
    const tb = document.querySelector('#tblAuditLog tbody'); if (!tb) return;
    const log = state && state.audit ? state.audit : [];
    tb.innerHTML = log.length
      ? log.map(function (x) {
          return '<tr><td>' + esc(new Date(x.ts).toLocaleString('en-GB')) + '</td><td><b>' + esc(x.user || '—') + '</b>' + (x.email ? '<div class="small">' + esc(x.email) + '</div>' : '') + (x.role ? '<div class="small">' + esc(x.role) + '</div>' : '') + '</td><td>' + esc(x.action) + '</td><td>' + esc(x.details || '') + '</td></tr>';
        }).join('')
      : '<tr><td colspan="4" class="empty">No activity yet.</td></tr>';
  }

  async function loadAuditLogs() {
    const sb = await getSupabase(), wsId = state && state.ownerId;
    if (sb && wsId && wsId !== 'local') {
      try {
        const res = await sb.from('audit_logs').select('*').eq('workspace_id', wsId).order('created_at', { ascending: false }).limit(200);
        if (!res.error && Array.isArray(res.data)) {
          state.audit = res.data.map(function (r) { return { id: r.id, ts: new Date(r.created_at).getTime(), user: r.actor_name || r.actor_email || 'User', email: r.actor_email || '', role: r.actor_role || '', action: r.action, details: r.details || '' }; });
          renderAuditTableFromState();
          return;
        }
      } catch (e) {}
    }
    renderAuditTableFromState();
  }

  async function renderTeamTable() {
    const tbody = document.querySelector('#tblTeam tbody'); if (!tbody) return;
    const sb = await getSupabase();
    if (!sb) { tbody.innerHTML = '<tr><td colspan="6" class="empty">Supabase not connected.</td></tr>'; return; }
    const userRes = await sb.auth.getUser(), user = userRes.data && userRes.data.user;
    if (!user) { tbody.innerHTML = '<tr><td colspan="6" class="empty">Log in with Supabase to manage team.</td></tr>'; return; }
    const memRes = await sb.from('workspace_members').select('*').eq('owner_id', user.id).order('created_at', { ascending: false });
    if (memRes.error) { tbody.innerHTML = '<tr><td colspan="6" class="empty">Could not load team: ' + esc(memRes.error.message) + '</td></tr>'; return; }
    const logsRes = await sb.from('audit_logs').select('actor_id, actor_email, action').eq('workspace_id', user.id);
    const counts = new Map();
    (logsRes.data || []).forEach(function (l) {
      if (l.action === 'member_login' || l.action === 'member_accepted') return;
      const key = String(l.actor_id || l.actor_email || '').toLowerCase();
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    });
    const members = memRes.data || [];
    tbody.innerHTML = members.length
      ? members.map(function (m) {
          const isOnline = m.last_active_at && (Date.now() - new Date(m.last_active_at).getTime()) < 5 * 60 * 1000;
          const statusLabel = m.status === 'active' ? (isOnline ? 'active · online' : 'active') : m.status;
          const loginText = m.last_login_at ? fmtDate(m.last_login_at.slice(0, 10)) + ' ' + new Date(m.last_login_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : 'Never';
          const contribCount = counts.get(String(m.member_id || m.member_email || '').toLowerCase()) || 0;
          return '<tr><td>' + esc(m.member_email) + '</td><td><span class="pill">' + esc(statusLabel) + '</span></td><td>' + esc(ROLE_LABELS[m.role] || m.role || 'Team Member') + '</td><td>' + esc(loginText) + '</td><td>' + contribCount + ' action(s)</td><td><button class="icon" data-member-del="' + m.id + '">✕</button></td></tr>';
        }).join('')
      : '<tr><td colspan="6" class="empty">No invitations yet.</td></tr>';
  }

  function renderProfile() {
    if ($('#profEmail')) $('#profEmail').value = currentUser ? (currentUser.email || '') : '';
    if ($('#profName')) $('#profName').value = currentUser ? (currentUser.name || '') : '';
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

  /* -------------------- 15. INVITES & WORKSPACE -------------------- */
  function buildInviteEmail(d) {
    const eInviter = esc(d.inviterName), eInviterEmail = esc(d.inviterEmail), eCompany = esc(d.companyName), eRole = esc(d.roleLabel), eInvited = esc(d.invitedEmail);
    const bullets = d.capabilities.map(function (c) { return '<li>' + esc(c) + '</li>'; }).join('');
    const note = d.personalNote ? '<div style="background:#fafcfb;border-left:3px solid #007a4d;padding:12px 16px;margin:20px 0;font-style:italic;color:#334155;font-size:13.5px">&ldquo;' + esc(d.personalNote) + '&rdquo;<div style="font-style:normal;font-size:12px;color:#94a3b8;margin-top:6px">— ' + eInviter + '</div></div>' : '';
    return '<div style="font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,sans-serif;background:#f1f5f9;padding:32px 16px;color:#0f172a"><div style="max-width:560px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden"><div style="background:linear-gradient(135deg,#007a4d,#00663f);padding:24px 28px;color:#fff"><div style="font-size:22px;line-height:1;margin-bottom:10px">🦓</div><div style="font-size:11px;letter-spacing:.14em;text-transform:uppercase;font-weight:700;opacity:.85">Viewport Accounting Tool</div><div style="font-size:20px;font-weight:700;margin-top:6px">You\'ve been invited to collaborate</div></div><div style="padding:28px;line-height:1.6;font-size:14.5px;color:#334155"><p><strong>' + eInviter + '</strong> (<a href="mailto:' + eInviterEmail + '">' + eInviterEmail + '</a>) invited you to <strong>' + eCompany + '</strong> as <strong>' + eRole + '</strong>.</p><div style="text-align:center;margin:22px 0"><a href="' + APP_URL + '" style="display:inline-block;background:#007a4d;color:#fff;padding:14px 28px;border-radius:11px;text-decoration:none;font-weight:700">Open Viewport Accounting →</a></div><div style="background:#f0fdf6;border:1px solid #bbf7d0;border-radius:10px;padding:14px 16px"><b>How to accept</b><ol style="padding-left:18px;font-size:13.5px"><li>Open app link above.</li><li>Sign in with Google using <strong>' + eInvited + '</strong>.</li><li>Click Accept in the banner.</li></ol></div><ul style="padding-left:20px;font-size:13.5px;line-height:1.7">' + bullets + '</ul>' + note + '</div></div></div>';
  }

  async function handleInviteSubmit(e) {
    e.preventDefault();
    const form = e.target, fd = new FormData(form);
    const email = (fd.get('email') || '').trim().toLowerCase(), role = fd.get('role') || 'editor', personalNote = (fd.get('note') || '').trim();
    if (!validEmail(email)) return alert('Enter a valid email address.');
    const sb = await getSupabase(); if (!sb) return alert('Supabase is not connected.');
    const userRes = await sb.auth.getUser(), user = userRes.data && userRes.data.user;
    if (!user) return alert('Log in to invite.');
    if (email === (user.email || '').toLowerCase()) return alert('You cannot invite yourself.');
    const res = await sb.from('workspace_members').insert({ owner_id: user.id, member_email: email, status: 'pending', role: role });
    if (res.error) return alert(res.error.code === '23505' ? 'That email has already been invited.' : 'Invite failed: ' + res.error.message);
    if (!INVITE_MAIL_ENDPOINT || INVITE_MAIL_ENDPOINT.indexOf('PASTE_YOUR') >= 0) { form.reset(); await renderTeamTable(); return alert('Invite saved for ' + email + ', but email is not configured yet.'); }
    const inviterName = (currentUser && currentUser.name) || user.email || 'Someone', inviterEmail = user.email || '', companyName = (state && state.company && state.company.name) || 'the workspace';
    const roleLabel = ROLE_LABELS[role] || role, capabilities = ROLE_CAPABILITIES[role] || ROLE_CAPABILITIES.editor;
    const html = buildInviteEmail({ inviterName: inviterName, inviterEmail: inviterEmail, companyName: companyName, roleLabel: roleLabel, capabilities: capabilities, invitedEmail: email, personalNote: personalNote });
    try { await fetch(INVITE_MAIL_ENDPOINT, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ email: email, subject: inviterName + ' invited you to ' + companyName, html: html, text: 'Open ' + APP_URL, fromName: inviterName + ' via Viewport', replyTo: inviterEmail }) }); } catch (err) {}
    form.reset(); await renderTeamTable();
    alert('Invitation sent to ' + email + '.');
  }

  async function handleMemberDelete(memberId) { if (!confirm('Remove this member?')) return; const sb = await getSupabase(); if (!sb) return; await sb.from('workspace_members').delete().eq('id', memberId); await renderTeamTable(); }

  async function handleInviteAccept(inviteId, ownerId) {
    const sb = await getSupabase(); if (!sb) return;
    const userRes = await sb.auth.getUser(), user = userRes.data && userRes.data.user; if (!user) return;
    const nowIso = new Date().toISOString();
    const res = await sb.from('workspace_members').update({ status: 'active', member_id: user.id, accepted_at: nowIso, last_login_at: nowIso, last_active_at: nowIso }).eq('id', inviteId);
    if (res.error) return alert('Could not accept invite: ' + res.error.message);
    await loadWorkspace(user.id, ownerId); await enterApp();
    recordActivity('member_accepted', (currentUser ? currentUser.name || currentUser.email : user.email) + ' accepted the invitation');
    recordActivity('member_login', (currentUser ? currentUser.name || currentUser.email : user.email) + ' signed in');
  }

  async function handleInviteDecline(inviteId) { const sb = await getSupabase(); if (!sb) return; await sb.from('workspace_members').update({ status: 'declined' }).eq('id', inviteId); await renderInviteBanner(); }

  async function renderInviteBanner() {
    let banner = document.getElementById('inviteBanner');
    if (!banner) { const anchor = document.getElementById('planBanner'); if (!anchor) return; anchor.insertAdjacentHTML('afterend', '<div id="inviteBanner" class="plan-banner"></div>'); banner = document.getElementById('inviteBanner'); }
    banner.className = 'plan-banner'; banner.innerHTML = '';
    const sb = await getSupabase(); if (!sb) return;
    const userRes = await sb.auth.getUser(), user = userRes.data && userRes.data.user; if (!user || !user.email) return;
    const invRes = await sb.from('workspace_members').select('id, owner_id, role').eq('status', 'pending').ilike('member_email', user.email);
    const invites = invRes.data || [];
    if (!invites.length) {
      if (state && state.isWorkspaceMember) {
        banner.className = 'plan-banner warn show';
        banner.innerHTML = '<div class="grow"><b>You\'re collaborating in ' + esc(state.company.name || 'another workspace') + '.</b></div><button class="btn sm" id="btnSwitchOwn">Switch to my workspace</button>';
        const btn = document.getElementById('btnSwitchOwn'); if (btn) btn.addEventListener('click', switchToOwnWorkspace);
      }
      return;
    }
    const ownerIds = Array.from(new Set(invites.map(function (i) { return i.owner_id; })));
    const profRes = await sb.from('profiles').select('id, company_name, full_name').in('id', ownerIds);
    const names = new Map((profRes.data || []).map(function (p) { return [p.id, p.company_name || p.full_name || 'a workspace']; }));
    banner.className = 'plan-banner warn show';
    banner.innerHTML = invites.map(function (inv) {
      return '<div class="grow"><b>' + esc(names.get(inv.owner_id) || 'A user') + '</b> invited you as <b>' + esc(ROLE_LABELS[inv.role] || inv.role || 'Team Member') + '</b>.</div><button class="btn sm primary" data-invite-accept="' + inv.id + '" data-owner="' + inv.owner_id + '">Accept</button><button class="btn sm" data-invite-decline="' + inv.id + '">Decline</button>';
    }).join('<hr style="width:100%;border:none;border-top:1px solid #fde68a;margin:6px 0">');
  }

  async function switchToOwnWorkspace() { if (!currentUser) return; await loadWorkspace(currentUser.id, currentUser.id); await enterApp(); }

  async function getActiveMembership(userId) {
    const sb = await getSupabase(); if (!sb || !userId || userId === 'local') return null;
    const res = await sb.from('workspace_members').select('owner_id, role').eq('member_id', userId).eq('status', 'active').maybeSingle();
    return (res.data && res.data.owner_id !== userId) ? res.data : null;
  }

  async function loadWorkspace(authUserId, ownerId) {
    let targetOwnerId = ownerId, membershipRole = null;
    if (!targetOwnerId) { const membership = await getActiveMembership(authUserId); targetOwnerId = membership ? membership.owner_id : authUserId; membershipRole = membership ? membership.role : null; }
    const isMember = targetOwnerId !== authUserId;
    try {
      const saved = localStorage.getItem(cacheKey(targetOwnerId));
      if (saved) { const parsed = JSON.parse(saved); if (parsed && parsed.company) { state = parsed; state.ownerId = targetOwnerId; state.currentUserId = authUserId; state.isWorkspaceMember = isMember; state.memberRole = membershipRole; initRealtime(targetOwnerId); return; } }
    } catch (e) {}
    const sb = await getSupabase(); let profile = null, fin = null;
    if (sb && targetOwnerId !== 'local') {
      try {
        const r1 = await sb.from('profiles').select('*').eq('id', targetOwnerId).maybeSingle();
        profile = r1.data;
        const r2 = await sb.from('financial_data').select('*').eq('user_id', targetOwnerId).maybeSingle();
        fin = r2.data;
      } catch (e) {}
    }
    state = emptyState(); state.ownerId = targetOwnerId; state.currentUserId = authUserId; state.isWorkspaceMember = isMember; state.memberRole = membershipRole;
    if (profile) {
      state.company = Object.assign({}, state.company, profileToCompany(profile));
      if (profile.subscription_end) state.subscription = { plan: 'annual', amount: profile.subscription_amount || PLAN_PRICE, start: profile.subscription_start, end: profile.subscription_end, reference: profile.subscription_reference || '—' };
      state.paymentStatus = profile.payment_status || 'pending';
    }
    if (fin) ['incomes', 'expenses', 'assets', 'invoices', 'quotes', 'bills', 'products', 'employees', 'partners', 'suppliers', 'drawings', 'filings', 'audit'].forEach(function (k) { if (Array.isArray(fin[k])) state[k] = fin[k]; });
    else if (!profile && !isMember) { state = seedState(); state.ownerId = targetOwnerId; state.currentUserId = authUserId; state.isWorkspaceMember = false; }
    saveLocal(); initRealtime(targetOwnerId);
  }

  function initRealtime(workspaceId) {
    if (realtimeChannel) { try { realtimeChannel.unsubscribe(); } catch (e) {} realtimeChannel = null; }
    if (!workspaceId || workspaceId === 'local') return;
    getSupabase().then(function (sb) {
      if (!sb) return;
      try {
        realtimeChannel = sb.channel('ws-sync-' + workspaceId)
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'financial_data', filter: 'user_id=eq.' + workspaceId }, function (payload) {
            if (!payload.new) return;
            const n = payload.new;
            ['incomes', 'expenses', 'assets', 'invoices', 'quotes', 'bills', 'products', 'employees', 'partners', 'suppliers', 'drawings', 'filings', 'audit'].forEach(function (k) { if (Array.isArray(n[k])) state[k] = n[k]; });
            renderAll();
          })
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'audit_logs', filter: 'workspace_id=eq.' + workspaceId }, function (payload) {
            const r = payload.new; if (!r) return;
            state.audit = state.audit || [];
            if (!state.audit.some(function (x) { return x.id === r.id; })) {
              state.audit.unshift({ id: r.id, ts: new Date(r.created_at).getTime(), user: r.actor_name || r.actor_email || 'User', email: r.actor_email || '', role: r.actor_role || '', action: r.action, details: r.details || '' });
              renderAuditTableFromState(); renderTeamTable();
            }
          })
          .on('postgres_changes', { event: '*', schema: 'public', table: 'workspace_members', filter: 'owner_id=eq.' + workspaceId }, function () { renderTeamTable(); })
          .subscribe();
      } catch (e) {}
    });
  }

  /* -------------------- 16. RETURN PRINT FUNCTIONS -------------------- */
  function printReport() {
    const r = getPeriodRange();
    const pack = document.getElementById('afsPack');
    printHtml(pack && pack.innerHTML ? pack.innerHTML : buildAfsHtml(r.from, r.to));
  }
  function printVat201() {
    const v = computeVat201();
    printHtml('<div class="print-doc">' + printCompanyBlock('VAT201 Return', v.from + ' → ' + v.to) + '<table><tbody><tr><td>1 Standard supplies</td><td class="r">' + money(v.stdIn) + '</td></tr><tr><td>2 Zero-rated</td><td class="r">' + money(v.zeroIn) + '</td></tr><tr><td>3 Exempt</td><td class="r">' + money(v.exemptIn) + '</td></tr><tr><td>5 Output tax</td><td class="r">' + money(v.outputTax) + '</td></tr><tr><td>9 Purchases</td><td class="r">' + money(v.stdInExp) + '</td></tr><tr><td>14 Input tax</td><td class="r">' + money(v.inputTax) + '</td></tr><tr class="tot"><td>15 VAT payable / (refundable)</td><td class="r">' + money(v.vatPayable) + '</td></tr></tbody></table><div class="foot">Submit on SARS eFiling: ' + SARS_EFILING_URL + '</div></div>');
  }
  function printEmp201() {
    const e = computeEmp201();
    printHtml('<div class="print-doc">' + printCompanyBlock('EMP201 — Employer Declaration', e.from + ' → ' + e.to) + '<table><thead><tr><th>Employee</th><th class="r">Gross</th><th class="r">PAYE</th><th class="r">UIF</th><th class="r">SDL</th><th class="r">Net</th></tr></thead><tbody>' + e.employees.map(function (r) { return '<tr><td>' + esc(r.name) + '</td><td class="r">' + money(r.gross) + '</td><td class="r">' + money(r.paye) + '</td><td class="r">' + money(r.uif) + '</td><td class="r">' + money(r.sdl) + '</td><td class="r">' + money(r.net) + '</td></tr>'; }).join('') + '<tr class="tot"><td colspan="2">Total</td><td class="r">' + money(e.paye) + '</td><td class="r">' + money(e.uifEmployee) + '</td><td class="r">' + money(e.sdl) + '</td><td class="r">' + money(e.totals.net) + '</td></tr></tbody></table><div class="foot">Submit on SARS eFiling: ' + SARS_EFILING_URL + '</div></div>');
  }
  function printIRP6() {
    const p = computeIrp6();
    printHtml('<div class="print-doc">' + printCompanyBlock('IRP6 — Provisional Tax', p.from + ' → ' + p.to) + '<table><tbody><tr><td>Profit YTD</td><td class="r">' + money(p.profit) + '</td></tr><tr><td>Annualised profit</td><td class="r">' + money(p.annualised) + '</td></tr><tr class="tot"><td>Estimated annual tax</td><td class="r">' + money(p.annualTax) + '</td></tr><tr><td>1st payment (Aug)</td><td class="r">' + money(p.firstPeriod) + '</td></tr><tr><td>2nd payment (Feb)</td><td class="r">' + money(p.secondPeriod) + '</td></tr></tbody></table><div class="foot">Submit on SARS eFiling: ' + SARS_EFILING_URL + '</div></div>');
  }
  function printUifDeclaration() {
    const u = computeUif();
    printHtml('<div class="print-doc">' + printCompanyBlock('UIF Monthly Declaration', u.from + ' → ' + u.to) + '<table><thead><tr><th>Employee</th><th class="r">Gross</th><th class="r">Employee 1%</th><th class="r">Employer 1%</th><th class="r">Total</th></tr></thead><tbody>' + u.employees.map(function (r) { return '<tr><td>' + esc(r.name) + '</td><td class="r">' + money(r.gross) + '</td><td class="r">' + money(r.employee) + '</td><td class="r">' + money(r.employer) + '</td><td class="r">' + money(r.total) + '</td></tr>'; }).join('') + '<tr class="tot"><td>Totals</td><td class="r">' + money(u.totals.gross) + '</td><td class="r">' + money(u.totals.employee) + '</td><td class="r">' + money(u.totals.employer) + '</td><td class="r">' + money(u.totals.total) + '</td></tr></tbody></table><div class="foot">Declare on uFiling: ' + UFILING_URL + '</div></div>');
  }
  function printFilingSummary() {
    const all = (state.filings || []).slice().sort(function (a, b) { return (b.period || '').localeCompare(a.period || ''); });
    printHtml('<div class="print-doc">' + printCompanyBlock('Filing Register', 'Total filings: ' + all.length) + '<table><thead><tr><th>Type</th><th>Period</th><th>Due</th><th class="r">Amount</th><th>Status</th></tr></thead><tbody>' + all.map(function (f) { return '<tr><td>' + esc(f.type) + '</td><td>' + esc(f.period) + '</td><td>' + esc(f.dueDate) + '</td><td class="r">' + money(f.amount) + '</td><td>' + filingStatus(f) + '</td></tr>'; }).join('') + '</tbody></table><div class="foot">SARS eFiling: ' + SARS_EFILING_URL + ' · Dept Labour: ' + CF_ONLINE_URL + '</div></div>');
  }

  /* -------------------- 17. BANK CSV IMPORT (AUTO-CATEGORISED + EDITABLE PREVIEW) -------------------- */
  function handleCsvUpload(e) {
    const file = e.target.files && e.target.files[0]; if (!file) return;
    if (!window.Papa) { alert('PapaParse not loaded'); return; }
    window.Papa.parse(file, {
      header: true, skipEmptyLines: true,
      complete: function (res) {
        importHeaders = res.meta.fields || [];
        importRows = res.data || [];
        const opts = importHeaders.map(function (h) { return '<option value="' + esc(h) + '">' + esc(h) + '</option>'; }).join('');
        if ($('#mapDate')) $('#mapDate').innerHTML = opts;
        if ($('#mapDesc')) $('#mapDesc').innerHTML = opts;
        if ($('#mapAmount')) $('#mapAmount').innerHTML = opts;
        if ($('#mapAmount2')) $('#mapAmount2').innerHTML = '<option value="">-- None --</option>' + opts;
        const guess = function (pats) { return importHeaders.find(function (h) { return pats.some(function (p) { return h.toLowerCase().indexOf(p) >= 0; }); }) || importHeaders[0]; };
        if ($('#mapDate')) $('#mapDate').value = guess(['date', 'datum']);
        if ($('#mapDesc')) $('#mapDesc').value = guess(['desc', 'narrat', 'ref', 'details']);
        if ($('#mapAmount')) $('#mapAmount').value = guess(['amount', 'value', 'debit']);
        if ($('#uploadStep')) $('#uploadStep').classList.add('hidden');
        if ($('#mappingCard')) $('#mappingCard').classList.remove('hidden');
        renderImportPreview();
      }
    });
  }

  function renderImportPreview() {
    if (!importRows || !importRows.length) return;
    const cD = ($('#mapDate') && $('#mapDate').value) || importHeaders[0];
    const cDesc = ($('#mapDesc') && $('#mapDesc').value) || importHeaders[1] || importHeaders[0];
    const cA1 = ($('#mapAmount') && $('#mapAmount').value) || importHeaders[2] || importHeaders[0];
    if ($('#previewHead')) $('#previewHead').innerHTML = '<tr><th>Include</th><th>Date</th><th>Description</th><th class="r">Amount</th><th>Type</th><th>Category</th></tr>';
    let body = '';
    importRows.slice(0, 50).forEach(function (r, i) {
      const amt = parseAmt(r[cA1]);
      if (!Number.isFinite(amt) || amt === 0) return;
      const desc = String(r[cDesc] || '');
      const auto = classifyTransaction(desc, amt);
      const typeOpts = '<option value="income"' + (auto.type === 'income' ? ' selected' : '') + '>Income</option>' +
        '<option value="expense"' + (auto.type === 'expense' && auto.category !== 'Bank Charges' ? ' selected' : '') + '>Expense</option>' +
        '<option value="bank_charge"' + (auto.category === 'Bank Charges' ? ' selected' : '') + '>Bank Charge</option>';
      const cats = auto.type === 'income' ? INCOME_CATS : EXPENSE_CATS;
      const catOpts = cats.map(function (c) { return '<option value="' + esc(c) + '"' + (c === auto.category ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('');
      body += '<tr data-imp-row="' + i + '"><td><input type="checkbox" data-imp-inc checked></td><td>' + esc(r[cD] || '') + '</td><td>' + esc(desc) + '</td><td class="r">' + money(Math.abs(amt)) + '</td><td><select data-imp-type>' + typeOpts + '</select></td><td><select data-imp-cat>' + catOpts + '</select></td></tr>';
    });
    if ($('#previewBody')) $('#previewBody').innerHTML = body;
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
    if (!importRows || !importRows.length) return;
    const cD = $('#mapDate').value, cDesc = $('#mapDesc').value, cA1 = $('#mapAmount').value, mode = $('#mapType').value;
    const previewRows = $$('#previewBody tr');
    let incN = 0, expN = 0, bankChargesN = 0, incTotal = 0, expTotal = 0, bankChargesTotal = 0;

    importRows.forEach(function (r, idx) {
      let d = String(r[cD] || '').trim();
      const m = d.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
      if (m) d = (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + String(m[2]).padStart(2, '0') + '-' + String(m[1]).padStart(2, '0');
      const rawAmt = parseAmt(r[cA1]);
      if (!Number.isFinite(rawAmt) || rawAmt === 0) return;
      const desc = String(r[cDesc] || 'Imported transaction').trim();
      const auto = classifyTransaction(desc, rawAmt);
      const tr = previewRows.find(function (row) { return row.dataset.impRow === String(idx); });
      const include = tr ? (tr.querySelector('[data-imp-inc]') ? tr.querySelector('[data-imp-inc]').checked : true) : true;
      if (!include) return;
      const userType = tr && tr.querySelector('[data-imp-type]') ? tr.querySelector('[data-imp-type]').value : '';
      const userCat = tr && tr.querySelector('[data-imp-cat]') ? tr.querySelector('[data-imp-cat]').value : '';
      let finalType = auto.type;
      if (mode === 'income') finalType = 'income';
      else if (mode === 'expense') finalType = 'expense';
      else if (userType) finalType = userType;
      const finalCat = userCat || (finalType === auto.type ? auto.category : (finalType === 'income' ? 'Sales' : 'Other Expenses'));
      const absAmt = Math.abs(rawAmt);
      const rowObj = { id: uid(), date: d || todayISO(), desc: desc, category: finalCat, amount: absAmt, vatCode: 'std', method: 'Bank CSV', bankType: finalType };

      if (finalType === 'bank_charge' || finalCat === 'Bank Charges') {
        rowObj.category = 'Bank Charges'; state.expenses.push(rowObj); expN++; bankChargesN++; expTotal += absAmt; bankChargesTotal += absAmt;
      } else if (finalType === 'income') {
        state.incomes.push(rowObj); incN++; incTotal += absAmt;
      } else {
        state.expenses.push(rowObj); expN++; expTotal += absAmt;
      }
    });

    saveState();
    alert('Bank CSV Import Complete:\n• Income: ' + incN + ' rows — ' + money(incTotal) + '\n• Expenses: ' + expN + ' rows — ' + money(expTotal) + '\n   (Bank Charges: ' + bankChargesN + ' rows — ' + money(bankChargesTotal) + ')\n\nAll categories distributed to Dashboard, Charts, VAT201, Tax & AFS.');
    cancelImport();
    renderAll();
  }

  function cancelImport() {
    importRows = []; importHeaders = [];
    if ($('#csvFileInput')) $('#csvFileInput').value = '';
    if ($('#mappingCard')) $('#mappingCard').classList.add('hidden');
    if ($('#uploadStep')) $('#uploadStep').classList.remove('hidden');
  }

  /* -------------------- 18. PROFILE, AUDIT & AUTH -------------------- */
  async function updateProfile() {
    const name = $('#profName').value.trim();
    if (currentUser) currentUser.name = name;
    const sb = await getSupabase();
    if (sb && currentUser && currentUser.id && currentUser.id !== 'local') {
      const uRes = await sb.auth.getUser();
      if (uRes.data && uRes.data.user) await sb.from('profiles').update({ full_name: name }).eq('id', uRes.data.user.id);
    }
    updateUserChip(); alert('Profile updated.');
  }
  async function sendPasswordReset() {
    const sb = await getSupabase();
    if (sb && currentUser && currentUser.email) { const res = await sb.auth.resetPasswordForEmail(currentUser.email, { redirectTo: APP_URL }); alert(res.error ? res.error.message : 'Password reset email sent.'); }
    else alert('No cloud account connected.');
  }
  async function clearAuditLog() {
    if (!confirm('Clear the audit log?')) return;
    state.audit = [];
    const sb = await getSupabase();
    if (sb && state && state.ownerId && state.ownerId !== 'local') await sb.from('audit_logs').delete().eq('workspace_id', state.ownerId);
    renderAuditTableFromState();
  }

  function isSubscriptionActive() {
    if (!state) return false;
    if (state.ownerId === 'local' || state.isWorkspaceMember) return true;
    if (state.paymentStatus === 'paid' && state.subscription && state.subscription.end) return parseISO(state.subscription.end) >= parseISO(todayISO());
    return false;
  }
  async function refreshSubscriptionStatus() {
    const sb = await getSupabase(); if (!sb || !currentUser || !currentUser.id || currentUser.id === 'local') return;
    const ownerId = (state && state.ownerId && state.ownerId !== 'local') ? state.ownerId : currentUser.id;
    try {
      const res = await sb.from('profiles').select('payment_status, subscription_start, subscription_end, subscription_amount, subscription_reference').eq('id', ownerId).maybeSingle();
      const data = res.data; if (!data) return;
      state.paymentStatus = data.payment_status || 'pending';
      if (data.subscription_end) state.subscription = { plan: 'annual', amount: data.subscription_amount || PLAN_PRICE, start: data.subscription_start, end: data.subscription_end, reference: data.subscription_reference || '—' };
    } catch (e) {}
  }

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
    if ($('#loginForm')) $('#loginForm').classList.toggle('hidden', !login);
    if ($('#signupForm')) $('#signupForm').classList.toggle('hidden', login);
    if ($('#authTitle')) $('#authTitle').textContent = login ? 'Welcome back' : 'Create your account';
    if ($('#authSub')) $('#authSub').textContent = login ? 'Log in to your workspace.' : 'R 4 850 once-off — 12 months full access.';
    clearAlert();
  }
  function clearAlert() { const a = $('#authAlert'); if (a) a.classList.remove('show', 'ok'); }
  function alertAuth(msg, ok) {
    const a = $('#authAlert'); if (!a) return;
    a.classList.add('show'); a.classList.toggle('ok', !!ok);
    if ($('#authAlertIcon')) $('#authAlertIcon').textContent = ok ? '✓' : '⚠️';
    if ($('#authAlertText')) $('#authAlertText').textContent = msg;
  }
  function updateUserChip() {
    if (!currentUser) return;
    if ($('#userName')) $('#userName').textContent = currentUser.name || currentUser.email || 'User';
    if ($('#userAvatar')) $('#userAvatar').textContent = initials(currentUser.name || currentUser.email);
  }

  async function enterApp() {
    if ($('#boot')) $('#boot').style.display = 'none';
    if ($('#site')) $('#site').style.display = 'none';
    if ($('#app')) $('#app').style.display = 'none';
    if ($('#payment-screen')) $('#payment-screen').style.display = 'none';
    await refreshSubscriptionStatus();
    updateUserChip();
    if (!isSubscriptionActive()) { if ($('#payment-screen')) $('#payment-screen').style.display = 'flex'; return; }
    if ($('#app')) $('#app').style.display = 'block';
    if (!state) state = emptyState();
    renderAll();
    await trackMemberPresence();
  }
  function enterDemoWorkspace() {
    if (!currentUser) currentUser = { id: 'local', email: 'demo@viewport.local', name: 'Demo User' };
    state = seedState(); state.ownerId = 'local'; state.currentUserId = currentUser.id;
    saveLocal(); enterApp();
  }

  async function ensureProfileAndData(user) {
    const sb = await getSupabase(); if (!sb || !user) return;
    const meta = user.user_metadata || {};
    try {
      const pRes = await sb.from('profiles').select('id').eq('id', user.id).maybeSingle();
      if (!pRes.data) await sb.from('profiles').upsert({ id: user.id, full_name: meta.full_name || meta.name || (user.email || '').split('@')[0], company_name: meta.company_name || 'My Organization', org_type: meta.org_type || 'company', payment_status: 'pending' });
      const fRes = await sb.from('financial_data').select('user_id').eq('user_id', user.id).maybeSingle();
      if (!fRes.data) await sb.from('financial_data').insert({ user_id: user.id, incomes: [], expenses: [], assets: [], invoices: [], quotes: [], bills: [], products: [], employees: [], partners: [], suppliers: [], drawings: [], filings: [], audit: [] });
    } catch (e) {}
  }

  async function onSignedIn(user) {
    await ensureProfileAndData(user);
    currentUser = { id: user.id, email: user.email, name: (user.user_metadata && (user.user_metadata.full_name || user.user_metadata.name)) || (user.email || '').split('@')[0] };
    const membership = await getActiveMembership(user.id);
    const ownerId = membership ? membership.owner_id : user.id;
    await loadWorkspace(user.id, ownerId);
    await enterApp();
    renderInviteBanner();
  }

  async function handleAuthSubmit(signup, e) {
    e.preventDefault(); clearAlert();
    const f = e.target, email = f.email.value.trim().toLowerCase(), pw = f.password.value;
    if (!validEmail(email)) return alertAuth('Enter a valid email address.');
    if (!pw) return alertAuth('Enter your password.');
    const sb = await getSupabase();
    if (!sb) { currentUser = { id: 'local', email: email, name: email.split('@')[0] }; state = seedState(); state.ownerId = 'local'; enterApp(); return; }
    try {
      if (signup) {
        const name = f.name.value.trim(), biz = f.biz.value.trim(), orgType = f.orgType.value;
        if (pw !== f.password2.value) return alertAuth('Passwords do not match.');
        if (!f.terms.checked) return alertAuth('Please tick the terms checkbox.');
        const res = await sb.auth.signUp({ email: email, password: pw, options: { data: { full_name: name, company_name: biz, org_type: orgType }, emailRedirectTo: APP_URL } });
        if (res.error) return alertAuth(res.error.message);
        if (res.data.user) {
          await ensureProfileAndData(res.data.user);
          await onSignedIn(res.data.user);
          if (biz) { state.company.name = biz; state.company.orgType = orgType; saveProfile(); }
          if (f.sample.checked) {
            const seed = seedState();
            Object.assign(state, { incomes: seed.incomes, expenses: seed.expenses, assets: seed.assets, invoices: seed.invoices, quotes: seed.quotes, bills: seed.bills, products: seed.products, employees: seed.employees, partners: seed.partners, suppliers: seed.suppliers, drawings: seed.drawings, company: Object.assign({}, state.company, seed.company) });
            saveState(); renderAll();
          }
        } else alertAuth('Check your email to confirm, then log in.', true);
      } else {
        const res = await sb.auth.signInWithPassword({ email: email, password: pw });
        if (res.error) return alertAuth(res.error.message);
        await onSignedIn(res.data.user);
      }
    } catch (err) { alertAuth('Auth error: ' + err.message); }
  }

  async function signInWithGoogle() {
    const sb = await getSupabase(); if (!sb) return alert('Supabase not connected.');
    const res = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: APP_URL, queryParams: { prompt: 'select_account' } } });
    if (res.error) alert('Google sign-in failed: ' + res.error.message);
  }
  async function doLogout() { try { const sb = await getSupabase(); if (sb) await sb.auth.signOut(); } catch (e) {} currentUser = null; state = null; showLanding(); }

  async function redirectToYoco(event) {
    const btn = event && event.target, orig = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Connecting to Yoco…'; }
    try {
      const sb = await getSupabase(); if (!sb) throw new Error('Supabase is not connected.');
      const sRes = await sb.auth.getSession(), session = sRes.data && sRes.data.session;
      if (!session || !session.access_token) throw new Error('Please log in first.');
      if (currentUser && currentUser.id === 'local') throw new Error('Sign in with a real account to pay.');
      const res = await fetch('https://maqcalckhcancgbwqzhh.supabase.co/functions/v1/yoco-create-checkout', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + session.access_token, 'apikey': SUPABASE_ANON_KEY }, body: JSON.stringify({ plan: 'annual' }) });
      const out = await res.json();
      if (!res.ok || !out.redirectUrl) throw new Error(out.error || 'Could not start checkout.');
      window.location.href = out.redirectUrl;
    } catch (err) { alert('Could not start payment: ' + (err.message || err)); if (btn) { btn.disabled = false; btn.textContent = orig; } }
  }

  /* -------------------- 19. EVENTS -------------------- */
  function bindEvents() {
    if ($('#lBurger')) $('#lBurger').addEventListener('click', function () { $('#lMobile').classList.toggle('open'); });
    $$('[data-auth]').forEach(function (b) { b.addEventListener('click', function () { showAuth(b.dataset.auth); }); });
    $$('[data-goto="landing"]').forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); showLanding(); }); });
    $$('.pw-toggle').forEach(function (b) {
      b.addEventListener('click', function () {
        const inp = document.getElementById(b.dataset.pw);
        if (inp) inp.type = inp.type === 'password' ? 'text' : 'password';
      });
    });
    if ($('#loginForm')) $('#loginForm').addEventListener('submit', function (e) { handleAuthSubmit(false, e); });
    if ($('#signupForm')) $('#signupForm').addEventListener('submit', function (e) { handleAuthSubmit(true, e); });
    if ($('#btnGoogleLogin')) $('#btnGoogleLogin').addEventListener('click', signInWithGoogle);
    if ($('#btnGoogleSignup')) $('#btnGoogleSignup').addEventListener('click', signInWithGoogle);
    if ($('#forgotLink')) $('#forgotLink').addEventListener('click', function (e) {
      e.preventDefault();
      const em = $('#lgEmail') && $('#lgEmail').value.trim();
      if (!validEmail(em)) return alertAuth('Enter your email first.');
      getSupabase().then(function (sb) { if (sb) sb.auth.resetPasswordForEmail(em, { redirectTo: APP_URL }); });
      alertAuth('Reset link sent if account exists.', true);
    });

    $$('#tabs button').forEach(function (b) {
      b.addEventListener('click', function () {
        $$('#tabs button').forEach(function (x) { x.classList.remove('active'); }); b.classList.add('active');
        $$('.view').forEach(function (v) { v.classList.remove('active'); });
        const view = $('#view-' + b.dataset.view); if (view) view.classList.add('active');
        if (b.dataset.view === 'settings') { loadAuditLogs(); renderTeamTable(); }
        if (b.dataset.view === 'labour') renderRoePreview();
      });
    });

    if ($('#periodPreset')) $('#periodPreset').addEventListener('change', function () { syncPeriodInputs(); renderAll(); });
    if ($('#periodFrom')) $('#periodFrom').addEventListener('change', function () { renderAll(); });
    if ($('#periodTo')) $('#periodTo').addEventListener('change', function () { renderAll(); });
    if ($('#btnPrint')) $('#btnPrint').addEventListener('click', printReport);
    if ($('#btnPrintAfs')) $('#btnPrintAfs').addEventListener('click', printReport);
    if ($('#btnLogout')) $('#btnLogout').addEventListener('click', doLogout);

    $$('#granSeg button').forEach(function (b) {
      b.addEventListener('click', function () {
        $$('#granSeg button').forEach(function (x) { x.classList.remove('active'); }); b.classList.add('active');
        trackGran = b.dataset.gran; renderAll();
      });
    });

    if ($('#formIncome')) $('#formIncome').addEventListener('submit', function (e) {
      e.preventDefault(); const fd = new FormData(e.target), desc = fd.get('desc'), amt = num(fd.get('amount'));
      state.incomes.push({ id: uid(), date: fd.get('date'), desc: desc, category: fd.get('category'), amount: amt, vatCode: fd.get('vatCode'), method: fd.get('method') });
      recordActivity('add_income', desc + ' — ' + money(amt)); saveState(); e.target.reset(); e.target.date.value = todayISO(); renderAll();
    });
    if ($('#formExpense')) $('#formExpense').addEventListener('submit', function (e) {
      e.preventDefault(); const fd = new FormData(e.target), desc = fd.get('desc'), amt = num(fd.get('amount'));
      state.expenses.push({ id: uid(), date: fd.get('date'), desc: desc, category: fd.get('category'), amount: amt, vatCode: fd.get('vatCode'), method: fd.get('method') });
      recordActivity('add_expense', desc + ' — ' + money(amt)); saveState(); e.target.reset(); e.target.date.value = todayISO(); renderAll();
    });
    if ($('#formInvoice')) $('#formInvoice').addEventListener('submit', function (e) {
      e.preventDefault(); const fd = new FormData(e.target), invNo = fd.get('invNo'), client = fd.get('client'), amt = num(fd.get('amount'));
      state.invoices.push({ id: uid(), invNo: invNo, client: client, date: fd.get('date'), dueDate: fd.get('dueDate'), amount: amt, paid: false });
      recordActivity('add_invoice', invNo + ' — ' + client); saveState(); e.target.reset(); renderAll();
    });
    if ($('#formQuote')) $('#formQuote').addEventListener('submit', function (e) {
      e.preventDefault(); const fd = new FormData(e.target), quoteNo = fd.get('quoteNo'), client = fd.get('client'), amt = num(fd.get('amount'));
      state.quotes.push({ id: uid(), quoteNo: quoteNo, client: client, date: fd.get('date'), dueDate: fd.get('dueDate'), amount: amt, status: 'open' });
      recordActivity('add_quote', quoteNo + ' — ' + client); saveState(); e.target.reset(); renderAll();
    });
    if ($('#formBill')) $('#formBill').addEventListener('submit', function (e) {
      e.preventDefault(); const fd = new FormData(e.target), billNo = fd.get('billNo'), supplier = fd.get('supplier'), amt = num(fd.get('amount'));
      state.bills.push({ id: uid(), billNo: billNo, supplier: supplier, category: fd.get('category'), date: fd.get('date'), dueDate: fd.get('dueDate'), amount: amt, paid: false });
      recordActivity('add_bill', billNo + ' — ' + supplier); saveState(); e.target.reset(); renderAll();
    });
    if ($('#formAsset')) $('#formAsset').addEventListener('submit', function (e) {
      e.preventDefault(); const fd = new FormData(e.target), name = fd.get('name'), cost = num(fd.get('cost'));
      state.assets.push({ id: uid(), name: name, category: fd.get('category'), date: fd.get('date'), cost: cost, life: num(fd.get('life')) || 5, salvage: num(fd.get('salvage')) });
      recordActivity('add_asset', name + ' — ' + money(cost)); saveState(); e.target.reset(); e.target.date.value = todayISO(); renderAll();
    });

    if ($('#btnAddProduct')) $('#btnAddProduct').addEventListener('click', function () { state.products.push({ id: uid(), name: '', sku: '', qty: 0, cost: 0, price: 0 }); saveState(); renderAll(); });
    if ($('#btnAddEmp')) $('#btnAddEmp').addEventListener('click', function () { state.employees.push({ id: uid(), name: '', idNo: '', role: '', gross: 0, isDirector: false }); saveState(); renderAll(); });
    if ($('#btnAddPartner')) $('#btnAddPartner').addEventListener('click', function () { state.partners.push({ id: uid(), name: '', share: 0, contribution: 0, agreement: '' }); saveState(); renderAll(); });
    if ($('#btnAddSupplier')) $('#btnAddSupplier').addEventListener('click', function () { state.suppliers.push({ id: uid(), name: '', category: '', contact: '', terms: '' }); saveState(); renderAll(); });
    if ($('#btnAddDrawing')) $('#btnAddDrawing').addEventListener('click', function () { state.drawings.push({ id: uid(), partner: '', date: todayISO(), amount: 0, type: 'Drawing' }); saveState(); renderAll(); });

    $$('[data-setting]').forEach(function (el) {
      const handler = function () {
        const parts = el.dataset.setting.split('.'), root = parts[0], key = parts[1];
        state[root][key] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? num(el.value) : el.value;
        saveProfile(); saveState();
        if (root === 'company' && ['lgsNumber', 'lgsExpiry', 'coidaRef', 'industryCode', 'uifRegNo', 'paiaOfficer'].indexOf(key) >= 0) renderLabour();
      };
      el.addEventListener('input', handler); el.addEventListener('change', handler);
    });

    if ($('#btnClear')) $('#btnClear').addEventListener('click', function () { if (!confirm('Clear all transactions?')) return; state = emptyState(); state.ownerId = 'local'; saveState(); renderAll(); });
    if ($('#btnDemo')) $('#btnDemo').addEventListener('click', function () { state = seedState(); saveState(); renderAll(); });
    if ($('#formInvite')) $('#formInvite').addEventListener('submit', handleInviteSubmit);
    if ($('#mapDate')) $('#mapDate').addEventListener('change', renderImportPreview);
    if ($('#mapDesc')) $('#mapDesc').addEventListener('change', renderImportPreview);
    if ($('#mapAmount')) $('#mapAmount').addEventListener('change', renderImportPreview);

    // Print W.As.8 & all buttons
    if ($('#btnRoePrint')) $('#btnRoePrint').addEventListener('click', printRoeDoc);
    if ($('#btnPrintRoe')) $('#btnPrintRoe').addEventListener('click', printRoeDoc);

    document.addEventListener('click', function (e) {
      const memberDel = e.target.closest('[data-member-del]'); if (memberDel) { handleMemberDelete(memberDel.dataset.memberDel); return; }
      const invAcc = e.target.closest('[data-invite-accept]'); if (invAcc) { handleInviteAccept(invAcc.dataset.inviteAccept, invAcc.dataset.owner); return; }
      const invDec = e.target.closest('[data-invite-decline]'); if (invDec) { handleInviteDecline(invDec.dataset.inviteDecline); return; }
      const printInv = e.target.closest('[data-print-inv]'); if (printInv) { printInvoice(printInv.dataset.printInv); return; }
      const printQt = e.target.closest('[data-print-quote]'); if (printQt) { printQuote(printQt.dataset.printQuote); return; }
      const printPs = e.target.closest('[data-print-payslip]'); if (printPs) { printPayslips(printPs.dataset.printPayslip); return; }

      const t = e.target.closest('[data-del-income],[data-del-expense],[data-del-inv],[data-paid-inv],[data-del-quote],[data-del-bill],[data-paid-bill],[data-del-asset],[data-del-product],[data-del-emp],[data-del-partner],[data-del-supplier],[data-del-drawing],[data-filing-pay],[data-filing-del],[data-filing-print]');
      if (!t) return; const d = t.dataset;
      if (d.delIncome) { state.incomes = state.incomes.filter(function (x) { return x.id !== d.delIncome; }); saveState(); renderAll(); }
      if (d.delExpense) { state.expenses = state.expenses.filter(function (x) { return x.id !== d.delExpense; }); saveState(); renderAll(); }
      if (d.delInv) { state.invoices = state.invoices.filter(function (x) { return x.id !== d.delInv; }); saveState(); renderAll(); }
      if (d.paidInv) { const x = state.invoices.find(function (x) { return x.id === d.paidInv; }); if (x) { x.paid = true; saveState(); renderAll(); } }
      if (d.delQuote) { state.quotes = state.quotes.filter(function (x) { return x.id !== d.delQuote; }); saveState(); renderAll(); }
      if (d.delBill) { state.bills = state.bills.filter(function (x) { return x.id !== d.delBill; }); saveState(); renderAll(); }
      if (d.paidBill) { const x = state.bills.find(function (x) { return x.id === d.paidBill; }); if (x) { x.paid = true; saveState(); renderAll(); } }
      if (d.delAsset) { state.assets = state.assets.filter(function (x) { return x.id !== d.delAsset; }); saveState(); renderAll(); }
      if (d.delProduct) { state.products = state.products.filter(function (x) { return x.id !== d.delProduct; }); saveState(); renderAll(); }
      if (d.delEmp) { state.employees = state.employees.filter(function (x) { return x.id !== d.delEmp; }); saveState(); renderAll(); }
      if (d.delPartner) { state.partners = state.partners.filter(function (x) { return x.id !== d.delPartner; }); saveState(); renderAll(); }
      if (d.delSupplier) { state.suppliers = state.suppliers.filter(function (x) { return x.id !== d.delSupplier; }); saveState(); renderAll(); }
      if (d.delDrawing) { state.drawings = state.drawings.filter(function (x) { return x.id !== d.delDrawing; }); saveState(); renderAll(); }
      if (d.filingPay) {
        const f = state.filings.find(function (x) { return x.id === d.filingPay; });
        if (f) { f.status = 'paid'; f.paidAt = todayISO(); f.paymentRef = prompt('Payment reference:', 'EF-' + uid()) || 'PAID'; saveState(); renderAll(); }
      }
      if (d.filingDel) { state.filings = state.filings.filter(function (x) { return x.id !== d.filingDel; }); saveState(); renderAll(); }
      if (d.filingPrint) {
        const f = state.filings.find(function (x) { return x.id === d.filingPrint; });
        if (f) printHtml('<div class="print-doc">' + printCompanyBlock('Filing Receipt', (FILING_TYPES[f.type] ? FILING_TYPES[f.type].label : f.type) + ' · ' + f.period) + '<table><tbody><tr><td>Amount</td><td class="r">' + money(f.amount) + '</td></tr><tr><td>Due Date</td><td class="r">' + esc(f.dueDate) + '</td></tr><tr><td>Status</td><td class="r">' + filingStatus(f) + '</td></tr><tr><td>Reference</td><td class="r">' + esc(f.paymentRef || f.reference || '—') + '</td></tr></tbody></table><div class="foot">SARS eFiling: ' + SARS_EFILING_URL + '</div></div>');
      }
    });

    document.addEventListener('input', function (e) {
      const el = e.target;
      if (el.dataset.pfield) { const row = el.closest('[data-pid]'), p = state.products.find(function (x) { return x.id === row.dataset.pid; }); if (p) { p[el.dataset.pfield] = el.type === 'number' ? num(el.value) : el.value; saveState(); } }
      if (el.dataset.efield) { const row = el.closest('[data-eid]'), emp = state.employees.find(function (x) { return x.id === row.dataset.eid; }); if (emp) { emp[el.dataset.efield] = el.type === 'checkbox' ? el.checked : el.type === 'number' ? num(el.value) : el.value; saveState(); } }
      if (el.dataset.partnerField) { const row = el.closest('[data-partner-id]'), p = state.partners.find(function (x) { return x.id === row.dataset.partnerId; }); if (p) { p[el.dataset.partnerField] = el.type === 'number' ? num(el.value) : el.value; saveState(); } }
      if (el.dataset.supplierField) { const row = el.closest('[data-supplier-id]'), s = state.suppliers.find(function (x) { return x.id === row.dataset.supplierId; }); if (s) { s[el.dataset.supplierField] = el.value; saveState(); } }
    });

    if ($('#btnVatCsv')) $('#btnVatCsv').addEventListener('click', function () { const v = computeVat201(); downloadText('vat201.csv', toCsv(['Field', 'Amount'], [['Output Tax', v.outputTax.toFixed(2)], ['Input Tax', v.inputTax.toFixed(2)], ['Payable', v.vatPayable.toFixed(2)]])); });
    if ($('#btnVatPrint')) $('#btnVatPrint').addEventListener('click', printVat201);
    if ($('#btnVatRecord')) $('#btnVatRecord').addEventListener('click', function () { const v = computeVat201(); state.filings.push({ id: uid(), type: 'VAT201', period: v.to, dueDate: FILING_TYPES.VAT201.due(v.to), amount: v.vatPayable, status: 'submitted', submittedAt: todayISO(), submittedBy: (currentUser && currentUser.name) || 'User' }); saveState(); renderAll(); });
    if ($('#btnEmpCsv')) $('#btnEmpCsv').addEventListener('click', function () { const e = computeEmp201(); downloadText('emp201.csv', toCsv(['Employee', 'PAYE', 'UIF', 'SDL', 'Net'], e.employees.map(function (r) { return [r.name, r.paye.toFixed(2), r.uif.toFixed(2), r.sdl.toFixed(2), r.net.toFixed(2)]; }))); });
    if ($('#btnEmpPrint')) $('#btnEmpPrint').addEventListener('click', printEmp201);
    if ($('#btnEmpRecord')) $('#btnEmpRecord').addEventListener('click', function () { const e = computeEmp201(); state.filings.push({ id: uid(), type: 'EMP201', period: e.to, dueDate: FILING_TYPES.EMP201.due(e.to), amount: e.total, status: 'submitted', submittedAt: todayISO(), submittedBy: (currentUser && currentUser.name) || 'User' }); saveState(); renderAll(); });
    if ($('#btnIrpPrint')) $('#btnIrpPrint').addEventListener('click', printIRP6);
    if ($('#btnIrpRecord')) $('#btnIrpRecord').addEventListener('click', function () { const p = computeIrp6(); state.filings.push({ id: uid(), type: 'IRP6-1', period: p.to, dueDate: FILING_TYPES['IRP6-1'].due(p.to), amount: p.firstPeriod, status: 'submitted', submittedAt: todayISO(), submittedBy: (currentUser && currentUser.name) || 'User' }); saveState(); renderAll(); });
    if ($('#btnExportEfiling')) $('#btnExportEfiling').addEventListener('click', function () { downloadJson('efiling.json', { vat201: computeVat201(), emp201: computeEmp201(), irp6: computeIrp6() }); });
    if ($('#btnAddFiling')) $('#btnAddFiling').addEventListener('click', function () { state.filings.push({ id: uid(), type: 'VAT201', period: todayISO(), dueDate: FILING_TYPES.VAT201.due(todayISO()), amount: 0, status: 'submitted', submittedAt: todayISO(), submittedBy: (currentUser && currentUser.name) || 'User' }); saveState(); renderAll(); });
    if ($('#btnExportFilings')) $('#btnExportFilings').addEventListener('click', function () { downloadText('filings.csv', toCsv(['Type', 'Period', 'Due', 'Amount', 'Status'], (state.filings || []).map(function (f) { return [f.type, f.period, f.dueDate, f.amount, filingStatus(f)]; }))); });
    if ($('#btnPrintFilings')) $('#btnPrintFilings').addEventListener('click', printFilingSummary);

    if ($('#btnUifCsv')) $('#btnUifCsv').addEventListener('click', function () { const u = computeUif(); downloadText('uif.csv', toCsv(['Employee', 'Gross', 'Employee 1%', 'Employer 1%', 'Total'], u.employees.map(function (r) { return [r.name, r.gross.toFixed(2), r.employee.toFixed(2), r.employer.toFixed(2), r.total.toFixed(2)]; }))); });
    if ($('#btnUifPrint')) $('#btnUifPrint').addEventListener('click', printUifDeclaration);
    if ($('#btnUifRecord')) $('#btnUifRecord').addEventListener('click', function () { const u = computeUif(); state.filings.push({ id: uid(), type: 'UIF', period: u.to, dueDate: FILING_TYPES.UIF.due(u.to), amount: u.totals.total, status: 'submitted', submittedAt: todayISO(), submittedBy: (currentUser && currentUser.name) || 'User' }); saveState(); renderAll(); });
    if ($('#btnRoeRecord')) $('#btnRoeRecord').addEventListener('click', function () { const r = computeRoe(); state.filings.push({ id: uid(), type: 'COIDA-ROE', period: r.to, dueDate: FILING_TYPES['COIDA-ROE'].due(r.to), amount: r.totalEarnings, status: 'submitted', submittedAt: todayISO(), submittedBy: (currentUser && currentUser.name) || 'User' }); saveState(); renderAll(); });
    if ($('#btnExportLabour')) $('#btnExportLabour').addEventListener('click', function () { downloadJson('labour.json', { uif: computeUif(), roe: computeRoe() }); });

    if ($('#btnExportPartners')) $('#btnExportPartners').addEventListener('click', function () { downloadText('partners.csv', toCsv(['Name', 'Share %', 'Contribution', 'Agreement'], (state.partners || []).map(function (p) { return [p.name, p.share, p.contribution, p.agreement]; }))); });
    if ($('#btnExportSuppliers')) $('#btnExportSuppliers').addEventListener('click', function () { downloadText('suppliers.csv', toCsv(['Name', 'Category', 'Contact', 'Terms'], (state.suppliers || []).map(function (s) { return [s.name, s.category, s.contact, s.terms]; }))); });
    if ($('#btnExportAll')) $('#btnExportAll').addEventListener('click', function () { downloadJson('viewport-workbook.json', state); });

    function tickClock() {
      const el = $('#liveClock'); if (!el) return;
      const now = new Date();
      el.innerHTML = '<span>' + now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + '</span><span style="color:#007a4d">' + now.toLocaleTimeString('en-GB') + '</span>';
    }
    tickClock(); setInterval(tickClock, 1000);

    const today = todayISO();
    ['#formIncome', '#formExpense', '#formInvoice', '#formAsset'].forEach(function (sel) { const f = $(sel); if (f && f.date) f.date.value = today; });
    const cats = ['Sales', 'Consulting', 'Design', 'School Fees', 'Donations & Grants', 'Rent', 'Utilities', 'Telephone & Internet', 'Software', 'Salaries & Wages', 'Bank Charges', 'Taxes & Statutory', 'Fuel & Travel', 'Travel', 'Supplies & Materials', 'Marketing', 'Insurance', 'Professional Fees', 'Repairs & Maintenance', 'Finance Costs', 'Other Expenses', 'Other Income'];
    ['#incomeCats', '#expenseCats', '#billCats', '#assetCats'].forEach(function (sel) {
      const s = $(sel); if (s && !s.options.length) s.innerHTML = cats.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join('');
    });
    if ($('#footYear')) $('#footYear').textContent = new Date().getFullYear();
  }

  /* -------------------- 20. GLOBAL EXPOSES & INIT -------------------- */
  window.redirectToYoco = redirectToYoco;
  window.enterDemoWorkspace = enterDemoWorkspace;
  window.logout = doLogout;
  window.printPayslips = printPayslips;
  window.printVat201 = printVat201;
  window.printIRP6 = printIRP6;
  window.printEmp201 = printEmp201;
  window.printRoeDoc = printRoeDoc;
  window.printWAs8 = printRoeDoc;
  window.handleCsvUpload = handleCsvUpload;
  window.processImport = processImport;
  window.cancelImport = cancelImport;
  window.clearAuditLog = clearAuditLog;
  window.updateProfile = updateProfile;
  window.sendPasswordReset = sendPasswordReset;

  function init() {
    ensurePrintRoot();
    bindEvents();
    syncPeriodInputs();
    showLanding();
    setTimeout(async function () {
      const sb = await getSupabase(); if (!sb) return;
      try {
        const sRes = await sb.auth.getSession(), session = sRes.data && sRes.data.session;
        if (session && session.user) await onSignedIn(session.user);
      } catch (e) {}
      sb.auth.onAuthStateChange(async function (event, session) {
        if ((event === 'INITIAL_SESSION' || event === 'SIGNED_IN') && session && session.user && !state) await onSignedIn(session.user);
        if (event === 'SIGNED_OUT') showLanding();
      });
      const params = new URLSearchParams(location.search), payResult = params.get('payment');
      if (payResult) {
        const pollFor = payResult === 'success' ? 20 : 0;
        for (let i = 0; i < pollFor; i++) { await refreshSubscriptionStatus(); if (state && state.paymentStatus === 'paid') break; await new Promise(function (r) { setTimeout(r, 3000); }); }
        if (payResult === 'success' && (!state || state.paymentStatus !== 'paid')) alert('Payment received — activating your account.');
        if (payResult === 'cancelled') alert('Payment cancelled.');
        if (payResult === 'failed') alert('Payment failed.');
        history.replaceState({}, '', location.pathname);
      }
    }, 100);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

   document.addEventListener('DOMContentLoaded', function () {
  const group = document.getElementById('themeToggle');
  if (!group) return;
  function sync() {
    group.querySelectorAll('[data-theme-set]').forEach(function (b) {
      b.classList.toggle('active', b.dataset.themeSet === current);
    });
  }
  sync();
  group.addEventListener('click', function (e) {
    const b = e.target.closest('[data-theme-set]');
    if (!b) return;
    current = b.dataset.themeSet;
    apply(current);
    save(current);
    sync();
  });
});
})();
