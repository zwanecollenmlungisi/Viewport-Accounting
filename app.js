/* =====================================================================
   Viewport Accounting Tool — Complete Application Script (v5 Full)
   All features included · Zero external module splits · SA CoA · IFRS AFS
   v5 fixes:
     - CSV import calls renderAll() + robust num()/date parsing
     - Print CSS: @page, page-break-*, overflow:visible, table headers repeat
     - renderAll() try/catch wrapper with visible warning banner
     - Simple daily interest for penalties (SARS TAA §187(2) compliant)
     - saveState/saveProfile use upsert + surface errors
     - renderTracking opening balance = cash at day-before-from
     - renderInvoicing quote paid detection (status vs paid)
     - recordActivity wrapped + renderAuditTableFromState guard
     - printHtml waits for fonts + paint
   ===================================================================== */
(function () {
  'use strict';

  /* -------------------- 0. STYLE INJECTION (PRINT + TOAST) -------------------- */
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

  /* -------------------- 1. CONFIG & CONSTANTS -------------------- */
  const SUPABASE_URL = 'https://maqcalckhcancgbwqzhh.supabase.co';
  const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1hcWNhbGNraGNhbmNnYndxemhoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMxOTUzNzEsImV4cCI6MjEwODc3MTM3MX0.UhmmB3QOf4BS-SZ3hskA9cZtkkEQQsT7p9Kr1wowWAA';
  const PLAN_PRICE = 4850;
  const REMEMBER_KEY = 'sbz-remember';
  const NB = '\u00A0';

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

  /* -------------------- 2. UTILITIES -------------------- */
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const uid = () => Math.random().toString(36).slice(2, 9);

  // v5 FIX: robust number parser — handles 1,234.56 / 1 234,56 / R1 234,56 / (1 234,56)
  const num = v => {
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

  // v5 NEW: robust date normaliser (ISO, DD/MM/YYYY, DD-MM-YY, 15 Jan 2024)
  function normalizeDate(input) {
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

  // v5 NEW: toast + banner
  function toast(msg, kind) {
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
    setTimeout(function () { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(function () { el.remove(); }, 320); }, 4500);
  }
  function showBanner(msg, kind) {
    let cont = document.getElementById('banner-container');
    if (!cont) {
      cont = document.createElement('div');
      cont.id = 'banner-container';
      const main = document.querySelector('main') || document.body;
      main.insertBefore(cont, main.firstChild);
    }
    cont.innerHTML = '<div class="banner-warn">' + esc(msg) + '</div>';
  }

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
        accName: '', accDesignation: '', accFirm: '', accBody: 'SAIPA', accNumber: '', accReportType: 'Compilation Report', accOpinion: '', accBasis: '', accCity: '', accReportDate: '', accSecretary: '', lockDate: '',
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

  // v5 FIX: upsert + surface errors
  function saveState(partial) {
    if (partial) Object.assign(state, partial);
    saveLocal();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async function () {
      const sb = await getSupabase();
      if (!sb || !state.ownerId || state.ownerId === 'local') return;
      try {
        const { error } = await sb.from('financial_data').upsert({
          user_id: state.ownerId,
          incomes: state.incomes, expenses: state.expenses, assets: state.assets,
          invoices: state.invoices, quotes: state.quotes, bills: state.bills,
          products: state.products, employees: state.employees, partners: state.partners,
          suppliers: state.suppliers, drawings: state.drawings,
          filings: state.filings, audit: state.audit
        }, { onConflict: 'user_id' });
        if (error) throw error;
      } catch (e) {
        console.warn('[saveState] failed', e);
        toast('Could not sync to server — data saved locally only.', 'warn');
      }
    }, 600);
  }

  // v5 FIX: upsert + surface errors
  function saveProfile() {
    clearTimeout(profileSaveTimer);
    profileSaveTimer = setTimeout(async function () {
      const sb = await getSupabase();
      if (!sb || !state || !state.ownerId || state.ownerId === 'local') return;
      try {
        const { error } = await sb.from('profiles').upsert(
          Object.assign({ id: state.ownerId }, companyToProfilePatch(state.company)),
          { onConflict: 'id' }
        );
        if (error) throw error;
      } catch (e) {
        console.warn('[saveProfile] failed', e);
        toast('Could not save company profile to server.', 'warn');
      }
    }, 600);
  }

  // v5 FIX: wrapped + guard
  function recordActivity(action, details) {
    try {
      if (!state) return;
      details = details || '';
      const wsId = state.ownerId || (currentUser && currentUser.id);
      const actor = currentUser || { id: null, name: 'User', email: '' };
      const actorId = actor.id && actor.id !== 'local' ? actor.id : null;
      const actorRole = state.isWorkspaceMember ? (state.memberRole || 'member') : 'owner';
      state.audit = state.audit || [];
      state.audit.unshift({ id: uid(), ts: Date.now(), user: actor.name || actor.email || 'User', email: actor.email || '', role: actorRole, action: action, details: details });
      if (state.audit.length > 300) state.audit.length = 300;
      if (typeof renderAuditTableFromState === 'function') renderAuditTableFromState();
      getSupabase().then(async function (sb) {
        if (sb && wsId && wsId !== 'local' && actorId) {
          try {
            await sb.from('audit_logs').insert({
              workspace_id: wsId, actor_id: actorId, actor_name: actor.name || actor.email || 'User',
              actor_email: actor.email || '', actor_role: actorRole, action: action, details: details
            });
            if (state.isWorkspaceMember) await sb.rpc('touch_member_presence', { p_workspace_id: wsId });
          } catch (e) { console.warn('[audit insert]', e); }
        }
      });
    } catch (e) { console.warn('[recordActivity]', e); }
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
  // v5 FIX: wait for fonts + paint
  function printHtml(html) {
    const root = ensurePrintRoot();
    root.innerHTML = html;
    const go = function () { requestAnimationFrame(function () { setTimeout(function () { window.print(); }, 80); }); };
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(go).catch(go);
    } else {
      setTimeout(go, 180);
    }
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
  // v5 FIX: simple daily interest (SARS TAA §187(2)), waiver separates penalty from interest
  function computePenalty(filing, asOfISO) {
    const cfg = penaltyConfig(filing && filing.type), authority = cfg.authority;
    const empty = { penalty: 0, penaltyGross: 0, penaltyWaived: 0, interest: 0, total: 0, daysLate: 0, monthsLate: 0, authority: authority, exempt: false, paidLate: false, waiverNote: '', asOf: asOfISO || todayISO(), basis: 'Simple daily interest at ' + cfg.interestRatePct + '% p.a. per SARS TAA §187(2)' };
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
    return { penalty: penalty, penaltyGross: penaltyGross, penaltyWaived: penaltyGross - penalty, interest: interest, total: penalty + interest, daysLate: daysLate, monthsLate: monthsLate, authority: authority, exempt: penalty === 0 && interest === 0, paidLate: filing.status === 'paid', waiverNote: filing.penaltyWaiverNote || '', asOf: endISO, basis: 'Simple daily interest at ' + cfg.interestRatePct + '% p.a. per SARS TAA §187(2)' };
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
    incomes.forEach(function (x) {
      if (!['std', 'zero', 'exempt'].includes(x.vatCode)) console.warn('[vat201] unknown vatCode', x.vatCode, 'on', x.desc);
      const s = vatSplit(x.amount, x.vatCode, rate, inc);
      if (x.vatCode === 'std') { stdIn += s.net; outputTax += s.vat; } else if (x.vatCode === 'zero') zeroIn += s.gross; else exemptIn += s.gross;
    });
    expenses.forEach(function (x) {
      if (!['std', 'zero', 'exempt'].includes(x.vatCode)) console.warn('[vat201] unknown vatCode', x.vatCode, 'on', x.desc);
      const s = vatSplit(x.amount, x.vatCode, rate, inc);
      if (x.vatCode === 'std') { stdOut += s.net; inputTax += s.vat; } else if (x.vatCode === 'zero') zeroOut += s.gross; else exemptOut += s.gross;
    });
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
    return { from: from, to: to, months: months, profit: profit, annualised: annualised, annualTax: annualTax, firstPeriod: annualTax / 2, secondPeriod: annualTax / 2, basis: state.company.sbcEnabled ? 'SBC sliding scale' : 'Flat ' + (state.company.incomeTaxRate || 27) + '%', refs: { taxNo: state.company.taxId || '—', name: state.company.name || '—' }, disclaimer: 'Estimate only — taxable income must be computed after tax adjustments (non-deductible expenses, capital allowances, assessed losses).' };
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
  // v5 FIX: try/catch wrapper + visible banner
  function renderAll() {
    if (!state) return;
    const { from, to } = getPeriodRange();
    if ($('#topCoName')) $('#topCoName').textContent = state.company.name || 'Your Organization';
    if ($('#topPeriod')) $('#topPeriod').textContent = from + ' → ' + to;

    const steps = [
      ['syncPeriod',      function () { syncPeriodInputs(); }],
      ['dashboard',       function () { renderDashboard(from, to); }],
      ['tracking',        function () { renderTracking(from, to); }],
      ['income',          function () { renderIncome(); }],
      ['expenses',        function () { renderExpenses(); }],
      ['invoicing',       function () { renderInvoicing(); }],
      ['products',        function () { renderProducts(); }],
      ['payroll',         function () { renderPayroll(); }],
      ['assets',          function () { renderAssets(from, to); }],
      ['registers',       function () { renderRegisters(from, to); }],
      ['reports',         function () { renderReports(from, to); }],
      ['tax',             function () { renderTaxView(from, to); }],
      ['efiling',         function () { renderEfiling(from, to); }],
      ['labour',          function () { renderLabour(from, to); }],
      ['settings',        function () { renderSettings(); }],
      ['profile',         function () { renderProfile(); }],
      ['planBadge',       function () { renderPlanBadge(); }]
    ];

    const failures = [];
    steps.forEach(function (step) {
      try { step[1](); } catch (err) {
        failures.push(step[0]);
        console.error('[renderAll] ' + step[0] + ' failed:', err);
      }
    });

    if (failures.length) {
      showBanner('Some sections failed to render: ' + failures.join(', ') + '. Other sections remain usable. Check the console for details.', 'warn');
    } else {
      const b = document.getElementById('banner-container');
      if (b) b.innerHTML = '';
    }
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
    // v5 FIX: opening balance = cash at day BEFORE from, not raw openingCash
    const dayBefore = iso(new Date(parseISO(from).getTime() - 864e5));
    let run = cashUpTo(dayBefore);
    const openingForPeriod = run;
    const cumul = keys.map(function (k, i) { run += incVals[i] - expVals[i]; return run; });
    const finalBalance = cumul.length ? cumul[cumul.length - 1] : openingForPeriod;
    renderLineChart($('#trackLine'), keys, cumul, '#2563eb');

    if ($('#tblTracking')) $('#tblTracking').innerHTML = keys.length
      ? '<thead><tr><th>Period (' + esc(trackGran) + ')</th><th class="r">Income</th><th class="r">Expenses</th><th class="r">Net</th><th class="r">Balance</th></tr></thead><tbody>' +
        '<tr><td><b>Opening balance</b></td><td class="r">—</td><td class="r">—</td><td class="r">—</td><td class="r"><b>' + money(openingForPeriod) + '</b></td></tr>' +
        keys.map(function (k, i) {
          const net = incVals[i] - expVals[i];
          return '<tr><td>' + esc(k) + '</td><td class="r">' + money(incVals[i]) + '</td><td class="r">' + money(expVals[i]) + '</td><td class="r" style="color:' + (net >= 0 ? '#047857' : '#b91c1c') + '">' + money(net) + '</td><td class="r">' + money(cumul[i]) + '</td></tr>';
        }).join('') +
        '<tr class="totrow"><td>Total (' + keys.length + ' ' + esc(trackGran) + ' bucket' + (keys.length === 1 ? '' : 's') + ')</td><td class="r">' + money(t.revenue) + '</td><td class="r">' + money(t.spend) + '</td><td class="r">' + money(t.surplus) + '</td><td class="r"><b>' + money(finalBalance) + '</b></td></tr></tbody>'
      : '<tbody><tr><td class="empty">No data in this period.</td></tr></tbody>';
    if ($('#trackNote')) $('#trackNote').textContent = keys.length + ' ' + trackGran + ' bucket(s) · Opening ' + money(openingForPeriod) + ' · Closing ' + money(finalBalance);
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

  // v5 FIX: quote paid detection — accepts status field
  function invPaid(x) {
    return x.paid === true || (x.status && /accepted|won|closed|approved|paid/i.test(x.status));
  }

  function renderInvoicing() {
    const inv = (state.invoices || []).slice().sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); });
    const qt = (state.quotes || []).slice().sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); });
    const bl = (state.bills || []).slice().sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); });
    function kpi(list) {
      const tot = sumAmt(list), paid = list.filter(invPaid).reduce(function (a, x) { return a + num(x.amount); }, 0);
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
        '<div class="foot">Confidential payslip. Retain for 5 years. PAYE calculated on basic salary only using 2024/25 primary rebate (R17,235). Medical credits, retirement deductions and fringe benefits are not included.</div>' +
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

  // v5 helper: AFS row
  function afsRow(label, cur, prior, cls, indentPx) {
    return '<tr' + (cls ? ' class="' + cls + '"' : '') + '>' +
      '<td' + (indentPx ? ' style="padding-left:' + indentPx + 'px"' : '') + '>' + esc(label) + '</td>' +
      '<td class="r">' + money(cur) + '</td>' +
      '<td class="r">' + money(prior) + '</td>' +
    '</tr>';
  }

  // v5 COMPLETE: 8-page AFS
  function buildAfsHtml(from, to) {
    const c = state.company || {};
    const cur = totalsForRange(from, to), pr = priorRangeOf(from, to), prior = totalsForRange(pr.from, pr.to);
    const isNonProfit = ['npo', 'school', 'trust'].indexOf(c.orgType) >= 0, isSchool = c.orgType === 'school';
    const revLabel = isNonProfit ? (isSchool ? 'School fees, grants & other income' : 'Grants, donations & other income') : 'Revenue';
    const profitLabel = isNonProfit ? 'Surplus / (Deficit) for the year' : 'Profit for the year';
    const retainedLabel = isNonProfit ? 'Accumulated Fund' : 'Retained Earnings';

    const cashNow = cashUpTo(to), cashPrior = cashUpTo(pr.to);
    const assets = state.assets || [];
    const dep = assets.reduce(function (a, x) {
      const d = assetDepreciation(x, to);
      return { cost: a.cost + num(x.cost), accum: a.accum + d.accum, nbv: a.nbv + d.nbv, annual: a.annual + d.annual };
    }, { cost: 0, accum: 0, nbv: 0, annual: 0 });
    const ar = num(c.tradeReceivables), inv = num(c.inventory), otherNCA = num(c.otherNonCurrentAssets);
    const totalNCA = dep.nbv + otherNCA;
    const totalCA = cashNow + ar + inv;
    const totalAssets = totalNCA + totalCA;
    const ltl = num(c.longTermLoans), ap = num(c.tradePayables);
    const totalNCL = ltl, totalCL = ap, totalLiab = totalNCL + totalCL;
    const retained = num(c.openingRetainedEarnings) + num(cur.surplus);
    const retainedPrior = num(c.openingRetainedEarnings) + num(prior.surplus);
    const equity = retained;

    function catBreakdown(list) {
      const m = new Map();
      list.forEach(function (x) { const k = x.category || 'Other'; m.set(k, (m.get(k) || 0) + num(x.amount)); });
      return Array.from(m.entries()).sort(function (a, b) { return b[1] - a[1]; });
    }
    const revCats = catBreakdown(cur.incomes), expCats = catBreakdown(cur.expenses);
    const priorRevCats = catBreakdown(prior.incomes), priorExpCats = catBreakdown(prior.expenses);
    function catVal(cats, name) { const f = cats.find(function (x) { return x[0] === name; }); return f ? f[1] : 0; }

    const taxExpense = c.sbcEnabled ? saSbcTax(num(cur.surplus)) : Math.max(0, num(cur.surplus)) * (num(c.incomeTaxRate) || 27) / 100;
    const profitBeforeTax = num(cur.surplus);
    const profitAfterTax = profitBeforeTax - (isNonProfit ? 0 : taxExpense);

    const hdr = afsPageHeader(c);
    const priorLabel = 'Restated ' + pr.to.slice(0, 4);

    // ---------- PAGE 1: GENERAL INFORMATION ----------
    const page1 = '<section class="afs-page">' +
      hdr +
      '<h2>General Information</h2>' +
      '<table><tbody>' +
        '<tr><td style="width:35%"><b>Registered name</b></td><td>' + esc(c.name || '—') + '</td></tr>' +
        '<tr><td><b>Registration number</b></td><td>' + esc(c.regNo || '—') + '</td></tr>' +
        '<tr><td><b>Country of incorporation</b></td><td>' + esc(c.country || 'South Africa') + '</td></tr>' +
        '<tr><td><b>Nature of business</b></td><td>' + esc(c.natureOfBusiness || '—') + '</td></tr>' +
        '<tr><td><b>Registered address</b></td><td>' + esc(c.address || '—') + '</td></tr>' +
        '<tr><td><b>Directors / Trustees</b></td><td>' + esc(c.directors || '—') + '</td></tr>' +
        '<tr><td><b>Company secretary</b></td><td>' + esc(c.accSecretary || '—') + '</td></tr>' +
        '<tr><td><b>Income tax reference</b></td><td>' + esc(c.taxId || '—') + '</td></tr>' +
        '<tr><td><b>VAT registration number</b></td><td>' + esc(c.vatNo || '—') + '</td></tr>' +
        '<tr><td><b>PAYE reference</b></td><td>' + esc(c.payeRef || '—') + '</td></tr>' +
        '<tr><td><b>UIF reference</b></td><td>' + esc(c.uifRef || c.uifRegNo || '—') + '</td></tr>' +
        '<tr><td><b>SDL reference</b></td><td>' + esc(c.sdlRef || '—') + '</td></tr>' +
        '<tr><td><b>COIDA reference</b></td><td>' + esc(c.coidaRef || '—') + '</td></tr>' +
        (isSchool ? '<tr><td><b>EMIS number</b></td><td>' + esc(c.emisNo || '—') + '</td></tr>' : '') +
        (c.npoNo ? '<tr><td><b>NPO / PBO number</b></td><td>' + esc(c.npoNo) + '</td></tr>' : '') +
        (c.ncrNo ? '<tr><td><b>NCR number</b></td><td>' + esc(c.ncrNo) + '</td></tr>' : '') +
        (c.fspNo ? '<tr><td><b>FSP number</b></td><td>' + esc(c.fspNo) + '</td></tr>' : '') +
        '<tr><td><b>Financial year end</b></td><td>' + esc(c.finYearEnd || '28 February') + '</td></tr>' +
        '<tr><td><b>Basis of preparation</b></td><td>IFRS for SMEs</td></tr>' +
        '<tr><td><b>Assurance level</b></td><td>' + esc(c.assuranceLevel || '—') + '</td></tr>' +
        '<tr><td><b>Compiled by</b></td><td>' + esc(c.accName || '—') + (c.accDesignation ? ', ' + esc(c.accDesignation) : '') + (c.accFirm ? ' (' + esc(c.accFirm) + ')' : '') + (c.accNumber ? ' · No. ' + esc(c.accNumber) : '') + '</td></tr>' +
      '</tbody></table>' +
      bankDetailsBlock(c) +
      '<div class="foot">These financial statements have been prepared on the going concern basis in accordance with the IFRS for Small and Medium-sized Entities.</div>' +
    '</section>';

    // ---------- PAGE 2: STATEMENT OF FINANCIAL POSITION ----------
    const page2 = '<section class="afs-page">' +
      hdr +
      '<h2>Statement of Financial Position</h2>' +
      '<p style="font-size:11px;margin:0 0 8px">as at ' + esc(fmtDate(to)) + '</p>' +
      '<table><thead><tr><th style="width:55%"></th><th class="r">' + esc(to.slice(0, 4)) + '</th><th class="r">' + esc(pr.to.slice(0, 4)) + '</th></tr></thead><tbody>' +
        '<tr class="sub"><td colspan="3"><b>ASSETS</b></td></tr>' +
        '<tr class="sub"><td colspan="3" style="padding-left:8px"><b>Non-current assets</b></td></tr>' +
        afsRow('Property, plant and equipment', dep.nbv, dep.nbv, '', 16) +
        afsRow('Other non-current assets', otherNCA, otherNCA, '', 16) +
        afsRow('Total non-current assets', totalNCA, totalNCA, 'sub', 0) +
        '<tr class="sub"><td colspan="3" style="padding-left:8px"><b>Current assets</b></td></tr>' +
        afsRow('Cash and cash equivalents', cashNow, cashPrior, '', 16) +
        afsRow('Trade and other receivables', ar, ar, '', 16) +
        afsRow('Inventory', inv, inv, '', 16) +
        afsRow('Total current assets', totalCA, totalCA, 'sub', 0) +
        afsRow('TOTAL ASSETS', totalAssets, totalAssets, 'tot', 0) +
        '<tr class="sub"><td colspan="3"><b>EQUITY AND LIABILITIES</b></td></tr>' +
        '<tr class="sub"><td colspan="3" style="padding-left:8px"><b>' + esc(retainedLabel) + '</b></td></tr>' +
        afsRow('Opening balance', num(c.openingRetainedEarnings), num(c.openingRetainedEarnings), '', 16) +
        afsRow(profitLabel, num(cur.surplus), num(prior.surplus), '', 16) +
        afsRow('Total ' + retainedLabel.toLowerCase(), retained, retainedPrior, 'sub', 0) +
        '<tr class="sub"><td colspan="3" style="padding-left:8px"><b>Non-current liabilities</b></td></tr>' +
        afsRow('Long-term loans', ltl, ltl, '', 16) +
        afsRow('Total non-current liabilities', totalNCL, totalNCL, 'sub', 0) +
        '<tr class="sub"><td colspan="3" style="padding-left:8px"><b>Current liabilities</b></td></tr>' +
        afsRow('Trade and other payables', ap, ap, '', 16) +
        afsRow('Total current liabilities', totalCL, totalCL, 'sub', 0) +
        afsRow('TOTAL EQUITY AND LIABILITIES', retained + totalLiab, retainedPrior + totalLiab, 'tot', 0) +
      '</tbody></table>' +
      '<div class="foot">Comparative figures reflect the prior financial year. The financial statements have been prepared in accordance with the IFRS for SMEs.</div>' +
    '</section>';

    // ---------- PAGE 3: STATEMENT OF PROFIT OR LOSS ----------
    let p3Body = '';
    p3Body += afsRow(revLabel, num(cur.revenue), num(prior.revenue), 'sub', 0);
    revCats.forEach(function (r) {
      p3Body += afsRow(r[0], r[1], catVal(priorRevCats, r[0]), '', 16);
    });
    p3Body += '<tr class="sub"><td colspan="3"><b>Expenses</b></td></tr>';
    expCats.forEach(function (r) {
      p3Body += afsRow(r[0], r[1], catVal(priorExpCats, r[0]), '', 16);
    });
    p3Body += afsRow('Depreciation', dep.annual, dep.annual, '', 16);
    p3Body += afsRow('Total expenses', num(cur.spend) + dep.annual, num(prior.spend) + dep.annual, 'sub', 0);
    p3Body += afsRow(profitLabel + ' before tax', profitBeforeTax, num(prior.surplus), 'sub', 0);
    if (!isNonProfit) {
      p3Body += afsRow('Income tax expense', taxExpense, taxExpense, '', 16);
      p3Body += afsRow(profitLabel + ' after tax', profitAfterTax, num(prior.surplus) - taxExpense, 'tot', 0);
    } else {
      p3Body += afsRow(profitLabel, num(cur.surplus), num(prior.surplus), 'tot', 0);
    }
    const page3 = '<section class="afs-page">' +
      hdr +
      '<h2>Statement of Profit or Loss and Other Comprehensive Income</h2>' +
      '<p style="font-size:11px;margin:0 0 8px">for the year ended ' + esc(fmtDate(to)) + '</p>' +
      '<table><thead><tr><th style="width:55%"></th><th class="r">' + esc(to.slice(0, 4)) + '</th><th class="r">' + esc(pr.to.slice(0, 4)) + '</th></tr></thead><tbody>' + p3Body + '</tbody></table>' +
      '<div class="foot">Other comprehensive income: R nil. All items are recognised in profit or loss.</div>' +
    '</section>';

    // ---------- PAGE 4: STATEMENT OF CHANGES IN EQUITY ----------
    const page4 = '<section class="afs-page">' +
      hdr +
      '<h2>Statement of Changes in ' + esc(retainedLabel) + '</h2>' +
      '<p style="font-size:11px;margin:0 0 8px">for the year ended ' + esc(fmtDate(to)) + '</p>' +
      '<table><thead><tr><th></th><th class="r">' + esc(retainedLabel) + '</th></tr></thead><tbody>' +
        afsRow('Balance at beginning of period', num(c.openingRetainedEarnings), num(c.openingRetainedEarnings), '', 0) +
        afsRow(profitLabel, num(cur.surplus), num(prior.surplus), '', 16) +
        afsRow('Drawings / distributions', 0, 0, '', 16) +
        afsRow('Balance at end of period', retained, retainedPrior, 'tot', 0) +
      '</tbody></table>' +
      '<div class="foot">The ' + retainedLabel.toLowerCase() + ' represents accumulated ' + (isNonProfit ? 'funds' : 'earnings') + ' since inception, retained to support operations.</div>' +
    '</section>';

    // ---------- PAGE 5: STATEMENT OF CASH FLOWS ----------
    const page5 = '<section class="afs-page">' +
      hdr +
      '<h2>Statement of Cash Flows</h2>' +
      '<p style="font-size:11px;margin:0 0 8px">for the year ended ' + esc(fmtDate(to)) + ' (indirect method)</p>' +
      '<table><thead><tr><th style="width:55%"></th><th class="r">' + esc(to.slice(0, 4)) + '</th><th class="r">' + esc(pr.to.slice(0, 4)) + '</th></tr></thead><tbody>' +
        '<tr class="sub"><td colspan="3"><b>Cash flows from operating activities</b></td></tr>' +
        afsRow(profitLabel, num(cur.surplus), num(prior.surplus), '', 16) +
        afsRow('Adjustments for: Depreciation', dep.annual, dep.annual, '', 16) +
        afsRow('Movements in working capital', 0, 0, '', 16) +
        afsRow('Net cash from operating activities', num(cur.surplus) + dep.annual, num(prior.surplus) + dep.annual, 'sub', 0) +
        '<tr class="sub"><td colspan="3"><b>Cash flows from investing activities</b></td></tr>' +
        afsRow('Purchase of property, plant and equipment', -dep.cost, -dep.cost, '', 16) +
        afsRow('Net cash used in investing activities', -dep.cost, -dep.cost, 'sub', 0) +
        '<tr class="sub"><td colspan="3"><b>Cash flows from financing activities</b></td></tr>' +
        afsRow('Long-term loans', ltl, ltl, '', 16) +
        afsRow('Net cash from financing activities', ltl, ltl, 'sub', 0) +
        afsRow('Net movement in cash', (num(cur.surplus) + dep.annual) - dep.cost + ltl, num(prior.surplus), 'sub', 0) +
        afsRow('Cash at beginning of period', cashPrior, cashPrior, '', 16) +
        afsRow('Cash at end of period', cashNow, cashPrior, 'tot', 0) +
      '</tbody></table>' +
      '<div class="foot">Cash and cash equivalents comprise bank balances and cash on hand.</div>' +
    '</section>';

    // ---------- PAGE 6: NOTES - ACCOUNTING POLICIES ----------
    const page6 = '<section class="afs-page">' +
      hdr +
      '<h2>Notes to the Financial Statements</h2>' +
      '<h3>1. General information and basis of preparation</h3>' +
      '<p style="font-size:11px">The financial statements have been prepared on the historical cost basis, except for certain financial instruments measured at fair value, in accordance with the IFRS for Small and Medium-sized Entities (IFRS for SMEs). The presentation currency is ' + esc(c.currency || 'R') + '.</p>' +
      '<h3>2. Significant accounting policies</h3>' +
      '<p style="font-size:11px"><b>2.1 Revenue recognition</b> — Revenue comprises the fair value of consideration received or receivable for services rendered and goods supplied in the ordinary course of business. Revenue is recognised when the significant risks and rewards of ownership have passed to the buyer, the amount can be reliably measured, and it is probable that economic benefits will flow to the entity.</p>' +
      '<p style="font-size:11px"><b>2.2 Property, plant and equipment</b> — Items of property, plant and equipment are initially recognised at cost and subsequently measured at cost less accumulated depreciation and accumulated impairment losses. Depreciation is charged on a straight-line basis over the estimated useful lives of the assets, as set out in Note 3.</p>' +
      '<p style="font-size:11px"><b>2.3 Trade and other receivables</b> — Trade receivables are measured at initial invoice amount less any subsequent provision for doubtful debts. A provision is recognised when there is objective evidence that an amount is irrecoverable.</p>' +
      '<p style="font-size:11px"><b>2.4 Cash and cash equivalents</b> — Cash and cash equivalents comprise bank balances and cash on hand and are subject to an insignificant risk of changes in value.</p>' +
      '<p style="font-size:11px"><b>2.5 Taxation</b> — Income tax is recognised in profit or loss. Deferred tax is recognised on all temporary differences between the tax base of assets and liabilities and their carrying amounts.</p>' +
      '<p style="font-size:11px"><b>2.6 Employee benefits</b> — Short-term employee benefits are recognised in profit or loss when the service is rendered. Contributions to defined contribution retirement plans are expensed as incurred.</p>' +
      '<div class="foot">The accounting policies have been applied consistently throughout the year.</div>' +
    '</section>';

    // ---------- PAGE 7: NOTES - DETAILED ----------
    let p7Body = '';
    p7Body += '<h3>3. Property, plant and equipment</h3>' +
      '<table><thead><tr><th>Asset</th><th>Category</th><th class="r">Cost</th><th class="r">Accum. dep.</th><th class="r">NBV</th></tr></thead><tbody>' +
      assets.map(function (a) { const d = assetDepreciation(a, to); return '<tr><td>' + esc(a.name) + '</td><td>' + esc(a.category || '') + '</td><td class="r">' + money(a.cost) + '</td><td class="r">' + money(d.accum) + '</td><td class="r"><b>' + money(d.nbv) + '</b></td></tr>'; }).join('') +
      '<tr class="tot"><td colspan="2">Total</td><td class="r">' + money(dep.cost) + '</td><td class="r">' + money(dep.accum) + '</td><td class="r">' + money(dep.nbv) + '</td></tr>' +
      '</tbody></table>';
    p7Body += '<h3>4. Revenue and other income</h3>' +
      '<table><thead><tr><th>Category</th><th class="r">' + esc(to.slice(0, 4)) + '</th><th class="r">' + esc(pr.to.slice(0, 4)) + '</th></tr></thead><tbody>' +
      revCats.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td class="r">' + money(r[1]) + '</td><td class="r">' + money(catVal(priorRevCats, r[0])) + '</td></tr>'; }).join('') +
      '<tr class="tot"><td>Total</td><td class="r">' + money(num(cur.revenue)) + '</td><td class="r">' + money(num(prior.revenue)) + '</td></tr>' +
      '</tbody></table>';
    p7Body += '<h3>5. Expenses</h3>' +
      '<table><thead><tr><th>Category</th><th class="r">' + esc(to.slice(0, 4)) + '</th><th class="r">' + esc(pr.to.slice(0, 4)) + '</th></tr></thead><tbody>' +
      expCats.map(function (r) { return '<tr><td>' + esc(r[0]) + '</td><td class="r">' + money(r[1]) + '</td><td class="r">' + money(catVal(priorExpCats, r[0])) + '</td></tr>'; }).join('') +
      '<tr class="tot"><td>Total</td><td class="r">' + money(num(cur.spend)) + '</td><td class="r">' + money(num(prior.spend)) + '</td></tr>' +
      '</tbody></table>';
    p7Body += '<h3>6. Related party transactions</h3>' +
      '<p style="font-size:11px">' + (state.partners || []).length
        ? 'The entity has the following partners/directors: ' + state.partners.map(function (p) { return esc(p.name) + ' (' + num(p.share) + '%)'; }).join(', ') + '. No related-party transactions outside the ordinary course of business were identified during the period.'
        : 'No related-party transactions were identified during the period.'
      ) + '</p>';
    const page7 = '<section class="afs-page">' + hdr + '<h2>Notes to the Financial Statements (continued)</h2>' + p7Body + '</section>';

    // ---------- PAGE 8: COMPILATION REPORT ----------
    const reportDate = c.accReportDate || todayISO();
    const page8 = '<section class="afs-page">' +
      hdr +
      '<h2>' + esc(c.accReportType || 'Compilation Report') + '</h2>' +
      '<p style="font-size:11px">To the shareholders / members of ' + esc(c.name || 'the entity') + '</p>' +
      '<p style="font-size:11px;line-height:1.55">We have compiled the financial statements of ' + esc(c.name || 'the entity') + ' for the year ended ' + esc(fmtDate(to)) + ', which comprise the statement of financial position, the statement of profit or loss and other comprehensive income, the statement of changes in equity, the statement of cash flows, a summary of significant accounting policies and other explanatory notes.</p>' +
      '<p style="font-size:11px;line-height:1.55"><b>Management\u2019s responsibility</b><br>Management is responsible for the preparation and fair presentation of these financial statements in accordance with the IFRS for SMEs and for such internal control as management determines is necessary to enable the preparation of financial statements that are free from material misstatement, whether due to fraud or error.</p>' +
      '<p style="font-size:11px;line-height:1.55"><b>Our responsibility</b><br>Our responsibility is to express no assurance on these financial statements. We performed the compilation engagement in accordance with International Standard on Related Services 4410 (Revised), <i>Compilation Engagements</i>. We have compiled these financial statements from the information provided by management and from the accounting records maintained by the entity. We have not audited or reviewed the financial statements and accordingly do not express an audit opinion or a review conclusion on them.</p>' +
      (c.accBasis ? '<p style="font-size:11px;line-height:1.55"><b>Basis of preparation</b><br>' + esc(c.accBasis) + '</p>' : '') +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:20px">' +
        '<div style="border:1px solid #cbd5e1;padding:10px;border-radius:6px;font-size:11px"><div style="font-weight:800;margin-bottom:4px">Prepared by</div>' +
          '<div>Firm: <b>' + esc(c.accFirm || '—') + '</b></div>' +
          '<div>Prepared by: <b>' + esc(c.accName || '—') + '</b></div>' +
          '<div>Designation: <b>' + esc(c.accDesignation || '—') + '</b></div>' +
          '<div>Professional body: <b>' + esc(c.accBody || 'SAIPA') + '</b>' + (c.accNumber ? ' · No. ' + esc(c.accNumber) : '') + '</div>' +
          '<div>City: <b>' + esc(c.accCity || '—') + '</b></div>' +
          '<div>Date: <b>' + esc(fmtDate(reportDate)) + '</b></div>' +
          '<div style="margin-top:24px;border-bottom:1px solid #000;height:24px"></div><div style="font-size:10px;margin-top:2px">Signature &amp; Date</div>' +
        '</div>' +
        '<div style="border:1px solid #cbd5e1;padding:10px;border-radius:6px;font-size:11px"><div style="font-weight:800;margin-bottom:4px">Approved by management</div>' +
          '<div>Director / Member: <b>' + esc(c.directors || '—') + '</b></div>' +
          '<div>On behalf of: <b>' + esc(c.name || '—') + '</b></div>' +
          '<div style="margin-top:24px;border-bottom:1px solid #000;height:24px"></div><div style="font-size:10px;margin-top:2px">Signature &amp; Date</div>' +
        '</div>' +
      '</div>' +
      '<div class="foot">This ' + esc((c.accReportType || 'Compilation Report').toLowerCase()) + ' was issued in respect of the financial statements as a whole. It should be read together with the underlying accounting records and supporting documentation.</div>' +
    '</section>';

    return page1 + page2 + page3 + page4 + page5 + page6 + page7 + page8;
  }

  function printAfs(from, to) {
    if (!from || !to) { const r = getPeriodRange(); from = r.from; to = r.to; }
    printHtml('<div class="print-doc">' + buildAfsHtml(from, to) + '</div>');
  }

  /* -------------------- 13. REPORTS -------------------- */
  function renderReports(from, to) {
    const t = totalsForRange(from, to);

    // AFS preview
    if ($('#afsPreview')) {
      $('#afsPreview').innerHTML = '<div class="afs-preview">' + buildAfsHtml(from, to) + '</div>';
    }

    // Trial balance
    const tbMap = new Map();
    (t.incomes || []).forEach(function (x) {
      const k = 'Income: ' + (x.category || 'Other');
      tbMap.set(k, (tbMap.get(k) || 0) + num(x.amount));
    });
    (t.expenses || []).forEach(function (x) {
      const k = 'Expense: ' + (x.category || 'Other');
      tbMap.set(k, (tbMap.get(k) || 0) + num(x.amount));
    });
    const tbRows = Array.from(tbMap.entries()).sort();
    if ($('#tblTrialBalance')) {
      const totalDebit = tbRows.filter(function (r) { return /^Expense/.test(r[0]); }).reduce(function (a, r) { return a + r[1]; }, 0);
      const totalCredit = tbRows.filter(function (r) { return /^Income/.test(r[0]); }).reduce(function (a, r) { return a + r[1]; }, 0);
      $('#tblTrialBalance').innerHTML = tbRows.length
        ? '<thead><tr><th>Account</th><th class="r">Debit</th><th class="r">Credit</th></tr></thead><tbody>' +
          tbRows.map(function (r) {
            const isExp = /^Expense/.test(r[0]);
            return '<tr><td>' + esc(r[0]) + '</td><td class="r">' + (isExp ? money(r[1]) : '—') + '</td><td class="r">' + (!isExp ? money(r[1]) : '—') + '</td></tr>';
          }).join('') +
          '<tr class="totrow"><td>Total</td><td class="r">' + money(totalDebit) + '</td><td class="r">' + money(totalCredit) + '</td></tr>' +
          '</tbody>'
        : '<tbody><tr><td class="empty">No transactions in this period.</td></tr></tbody>';
    }

    // General ledger
    const gl = (t.incomes.map(function (x) { return Object.assign({}, x, { kind: 'Income' }); }))
      .concat(t.expenses.map(function (x) { return Object.assign({}, x, { kind: 'Expense' }); }))
      .sort(function (a, b) { return (a.date || '').localeCompare(b.date || ''); });
    if ($('#tblLedger')) {
      let running = num(state.company.openingCash);
      $('#tblLedger').innerHTML = gl.length
        ? '<thead><tr><th>Date</th><th>Description</th><th>Account</th><th class="r">Debit</th><th class="r">Credit</th><th class="r">Balance</th></tr></thead><tbody>' +
          gl.map(function (x) {
            const isInc = x.kind === 'Income';
            const amt = num(x.amount);
            running += isInc ? amt : -amt;
            return '<tr><td>' + fmtDate(x.date) + '</td><td>' + esc(x.desc) + '</td><td>' + esc(x.category || '') + '</td>' +
              '<td class="r">' + (!isInc ? money(amt) : '—') + '</td>' +
              '<td class="r">' + (isInc ? money(amt) : '—') + '</td>' +
              '<td class="r">' + money(running) + '</td></tr>';
          }).join('') + '</tbody>'
        : '<tbody><tr><td class="empty">No ledger entries in this period.</td></tr></tbody>';
    }

    // Export buttons ready
    if ($('#btnPrintAfs')) $('#btnPrintAfs').onclick = function () { printAfs(from, to); };
    if ($('#btnCsvIncomes')) $('#btnCsvIncomes').onclick = function () {
      const rows = (t.incomes || []).map(function (x) { return [x.date, x.desc, x.category, x.method, num(x.amount)]; });
      downloadText('incomes-' + from + '-to-' + to + '.csv', toCsv(['Date', 'Description', 'Category', 'Method', 'Amount'], rows));
    };
    if ($('#btnCsvExpenses')) $('#btnCsvExpenses').onclick = function () {
      const rows = (t.expenses || []).map(function (x) { return [x.date, x.desc, x.category, x.method, num(x.amount)]; });
      downloadText('expenses-' + from + '-to-' + to + '.csv', toCsv(['Date', 'Description', 'Category', 'Method', 'Amount'], rows));
    };
    if ($('#btnExportJson')) $('#btnExportJson').onclick = function () { downloadJson('viewport-state-' + todayISO() + '.json', state); };
  }

  /* -------------------- 14. TAX VIEW -------------------- */
  function renderTaxView(from, to) {
    const vat = computeVat201(from, to);
    const emp = computeEmp201(from, to);
    const irp = computeIrp6(from, to);

    if ($('#vat201Summary')) $('#vat201Summary').innerHTML = '<div class="sub-grid">' +
      '<div><span class="k">Standard-rated supplies (excl. VAT)</span><span class="v">' + money(vat.stdIn) + '</span></div>' +
      '<div><span class="k">Zero-rated supplies</span><span class="v">' + money(vat.zeroIn) + '</span></div>' +
      '<div><span class="k">Exempt supplies</span><span class="v">' + money(vat.exemptIn) + '</span></div>' +
      '<div><span class="k">Output VAT</span><span class="v">' + money(vat.outputTax) + '</span></div>' +
      '<div><span class="k">Input VAT</span><span class="v">' + money(vat.inputTax) + '</span></div>' +
      '<div><span class="k">VAT payable / (refundable)</span><span class="v"><b>' + money(vat.vatPayable) + '</b></span></div></div>';

    if ($('#emp201SummaryTax')) $('#emp201SummaryTax').innerHTML = '<div class="sub-grid">' +
      '<div><span class="k">PAYE</span><span class="v">' + money(emp.paye) + '</span></div>' +
      '<div><span class="k">UIF (employee + employer)</span><span class="v">' + money(emp.uifEmployee + emp.uifEmployer) + '</span></div>' +
      '<div><span class="k">SDL</span><span class="v">' + money(emp.sdl) + '</span></div>' +
      '<div><span class="k">Total due</span><span class="v"><b>' + money(emp.total) + '</b></span></div></div>';

    if ($('#irp6Summary')) $('#irp6Summary').innerHTML = '<div class="sub-grid">' +
      '<div><span class="k">Period profit</span><span class="v">' + money(irp.profit) + '</span></div>' +
      '<div><span class="k">Months in period</span><span class="v">' + irp.months + '</span></div>' +
      '<div><span class="k">Annualised profit</span><span class="v">' + money(irp.annualised) + '</span></div>' +
      '<div><span class="k">Basis</span><span class="v">' + esc(irp.basis) + '</span></div>' +
      '<div><span class="k">Estimated annual tax</span><span class="v"><b>' + money(irp.annualTax) + '</b></span></div>' +
      '<div><span class="k">1st provisional payment</span><span class="v">' + money(irp.firstPeriod) + '</span></div>' +
      '<div><span class="k">2nd provisional payment</span><span class="v">' + money(irp.secondPeriod) + '</span></div></div>' +
      '<p class="muted" style="margin-top:10px;font-size:12px">' + esc(irp.disclaimer) + '</p>';

    if ($('#btnPrintVat201')) $('#btnPrintVat201').onclick = function () { printVat201(from, to); };
    if ($('#btnPrintEmp201')) $('#btnPrintEmp201').onclick = function () { printEmp201(from, to); };
    if ($('#btnPrintIrp6')) $('#btnPrintIrp6').onclick = function () { printIrp6(from, to); };
    if ($('#btnOpenEfiling')) $('#btnOpenEfiling').onclick = function () { window.open(SARS_EFILING_URL, '_blank'); };
  }

  function printVat201(from, to) {
    const v = computeVat201(from, to);
    printHtml('<div class="print-doc">' +
      printCompanyBlock('VAT201 WORKSHEET', v.from + ' to ' + v.to) +
      '<table><tbody>' +
        '<tr><td>VAT Registration No</td><td class="r"><b>' + esc(v.refs.vatNo) + '</b></td></tr>' +
        '<tr><td>Registered Name</td><td class="r"><b>' + esc(v.refs.name) + '</b></td></tr>' +
        '<tr><td>Registration Number</td><td class="r"><b>' + esc(v.refs.regNo) + '</b></td></tr>' +
      '</tbody></table>' +
      '<h3 style="font-size:12px;font-weight:800;margin:14px 0 6px">Supplies</h3>' +
      '<table><thead><tr><th>Field</th><th class="r">Amount</th></tr></thead><tbody>' +
        '<tr><td>Standard-rated supplies (excl. VAT)</td><td class="r">' + money(v.stdIn) + '</td></tr>' +
        '<tr><td>Zero-rated supplies</td><td class="r">' + money(v.zeroIn) + '</td></tr>' +
        '<tr><td>Exempt supplies</td><td class="r">' + money(v.exemptIn) + '</td></tr>' +
        '<tr class="tot"><td>Total supplies</td><td class="r">' + money(v.totalSupplies) + '</td></tr>' +
      '</tbody></table>' +
      '<h3 style="font-size:12px;font-weight:800;margin:14px 0 6px">Tax Calculation</h3>' +
      '<table><thead><tr><th>Field</th><th class="r">Amount</th></tr></thead><tbody>' +
        '<tr><td>Output tax</td><td class="r">' + money(v.outputTax) + '</td></tr>' +
        '<tr><td>Less: Input tax</td><td class="r">(' + money(v.inputTax) + ')</td></tr>' +
        '<tr class="tot"><td>VAT payable / (refundable)</td><td class="r">' + money(v.vatPayable) + '</td></tr>' +
      '</tbody></table>' +
      '<div class="foot">Worksheet only. Final VAT201 must be filed on SARS eFiling at ' + SARS_EFILING_URL + '. Amount in words: ' + esc(numberToWords(Math.abs(v.vatPayable))) + '.</div>' +
    '</div>');
  }

  function printEmp201(from, to) {
    const e = computeEmp201(from, to);
    printHtml('<div class="print-doc">' +
      printCompanyBlock('EMP201 WORKSHEET', e.from + ' to ' + e.to) +
      '<table><tbody>' +
        '<tr><td>PAYE Ref</td><td class="r"><b>' + esc(e.refs.payeRef) + '</b></td></tr>' +
        '<tr><td>UIF Ref</td><td class="r"><b>' + esc(e.refs.uifRef) + '</b></td></tr>' +
        '<tr><td>SDL Ref</td><td class="r"><b>' + esc(e.refs.sdlRef) + '</b></td></tr>' +
      '</tbody></table>' +
      '<table><thead><tr><th>Employee</th><th>ID</th><th class="r">Gross</th><th class="r">PAYE</th><th class="r">UIF (emp)</th><th class="r">SDL</th><th class="r">Net</th></tr></thead><tbody>' +
      e.employees.map(function (r) {
        return '<tr><td>' + esc(r.name) + '</td><td>' + esc(r.idNo) + '</td><td class="r">' + money(r.gross) + '</td><td class="r">' + money(r.paye) + '</td><td class="r">' + money(r.uifEmployee) + '</td><td class="r">' + money(r.sdl) + '</td><td class="r">' + money(r.net) + '</td></tr>';
      }).join('') +
      '<tr class="tot"><td colspan="2">Totals</td><td class="r">' + money(e.totals.gross) + '</td><td class="r">' + money(e.totals.paye) + '</td><td class="r">' + money(e.totals.uif) + '</td><td class="r">' + money(e.totals.sdl) + '</td><td class="r">' + money(e.totals.net) + '</td></tr>' +
      '</tbody></table>' +
      '<h3 style="font-size:12px;font-weight:800;margin:14px 0 6px">Payment Summary</h3>' +
      '<table><tbody>' +
        '<tr><td>PAYE</td><td class="r">' + money(e.paye) + '</td></tr>' +
        '<tr><td>UIF — employee (1%)</td><td class="r">' + money(e.uifEmployee) + '</td></tr>' +
        '<tr><td>UIF — employer (1%)</td><td class="r">' + money(e.uifEmployer) + '</td></tr>' +
        '<tr><td>SDL</td><td class="r">' + money(e.sdl) + '</td></tr>' +
        '<tr class="tot"><td>Total payment due</td><td class="r">' + money(e.total) + '</td></tr>' +
      '</tbody></table>' +
      '<div class="foot">Due by the 7th of the following month. Penalty &amp; interest apply on late payment. File on SARS eFiling.</div>' +
    '</div>');
  }

  function printIrp6(from, to) {
    const i = computeIrp6(from, to);
    printHtml('<div class="print-doc">' +
      printCompanyBlock('IRP6 PROVISIONAL TAX WORKSHEET', i.from + ' to ' + i.to) +
      '<table><tbody>' +
        '<tr><td>Income Tax Ref</td><td class="r"><b>' + esc(i.refs.taxNo) + '</b></td></tr>' +
        '<tr><td>Registered Name</td><td class="r"><b>' + esc(i.refs.name) + '</b></td></tr>' +
      '</tbody></table>' +
      '<table><thead><tr><th>Description</th><th class="r">Amount</th></tr></thead><tbody>' +
        '<tr><td>Profit for the period</td><td class="r">' + money(i.profit) + '</td></tr>' +
        '<tr><td>Months in period</td><td class="r">' + i.months + '</td></tr>' +
        '<tr><td>Annualised profit</td><td class="r">' + money(i.annualised) + '</td></tr>' +
        '<tr><td>Basis of calculation</td><td class="r">' + esc(i.basis) + '</td></tr>' +
        '<tr><td>Estimated annual tax</td><td class="r">' + money(i.annualTax) + '</td></tr>' +
        '<tr class="sub"><td>First provisional payment</td><td class="r">' + money(i.firstPeriod) + '</td></tr>' +
        '<tr class="sub"><td>Second provisional payment</td><td class="r">' + money(i.secondPeriod) + '</td></tr>' +
      '</tbody></table>' +
      '<div class="foot"><b>Disclaimer:</b> ' + esc(i.disclaimer) + ' Submit final IRP6 on SARS eFiling.</div>' +
    '</div>');
  }

  /* -------------------- 15. EFILING -------------------- */
  function renderEfiling(from, to) {
    if ($('#efilingLog')) renderFilingLog('#efilingLog', {});
    const exp = penaltyExposure(state.filings || []);
    if ($('#efilingKpis')) $('#efilingKpis').innerHTML =
      '<div class="kpi"><div class="kpi-label">Total filings</div><div class="kpi-value">' + (state.filings || []).length + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">Overdue</div><div class="kpi-value neg">' + (state.filings || []).filter(function (f) { return filingStatus(f) === 'overdue'; }).length + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">SARS exposure</div><div class="kpi-value neg">' + money0(exp.byAuthority.sars.penalty + exp.byAuthority.sars.interest) + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">UIF exposure</div><div class="kpi-value neg">' + money0(exp.byAuthority.uif.penalty + exp.byAuthority.uif.interest) + '</div></div>' +
      '<div class="kpi"><div class="kpi-label">COIDA exposure</div><div class="kpi-value neg">' + money0(exp.byAuthority.coida.penalty + exp.byAuthority.coida.interest) + '</div></div>';

    // Wire up buttons
    if ($('#btnAddFiling')) $('#btnAddFiling').onclick = function () {
      const type = ($('#filingType') && $('#filingType').value) || 'VAT201';
      const period = ($('#filingPeriod') && $('#filingPeriod').value) || '';
      const amount = num(($('#filingAmount') && $('#filingAmount').value) || 0);
      const dueDate = ($('#filingDue') && $('#filingDue').value) || (FILING_TYPES[type] ? FILING_TYPES[type].due(period || todayISO()) : todayISO());
      if (!period) { toast('Enter a period.', 'warn'); return; }
      state.filings = state.filings || [];
      state.filings.push({ id: uid(), type: type, period: period, amount: amount, dueDate: dueDate, status: 'submitted' });
      saveState();
      recordActivity('filing_added', type + ' ' + period);
      renderAll();
      toast('Filing added.', 'ok');
    };
  }

  /* -------------------- 16. LABOUR -------------------- */
  function renderLabour(from, to) {
    const uif = computeUif(from, to);
    const roe = computeRoe();

    if ($('#uifSummary')) $('#uifSummary').innerHTML = '<div class="sub-grid">' +
      '<div><span class="k">Employees</span><span class="v">' + uif.employeeCount + '</span></div>' +
      '<div><span class="k">Total gross</span><span class="v">' + money(uif.totals.gross) + '</span></div>' +
      '<div><span class="k">Employee 1%</span><span class="v">' + money(uif.totals.employee) + '</span></div>' +
      '<div><span class="k">Employer 1%</span><span class="v">' + money(uif.totals.employer) + '</span></div>' +
      '<div><span class="k">Total UIF due</span><span class="v"><b>' + money(uif.totals.total) + '</b></span></div></div>';

    if ($('#roeSummary')) $('#roeSummary').innerHTML = '<div class="sub-grid">' +
      '<div><span class="k">Returning period</span><span class="v">' + esc(roe.from + ' to ' + roe.to) + '</span></div>' +
      '<div><span class="k">Employees</span><span class="v">' + roe.employeeCount + '</span></div>' +
      '<div><span class="k">Total earnings</span><span class="v">' + money(roe.totalEarnings) + '</span></div>' +
      '<div><span class="k">Directors</span><span class="v">' + money(roe.directorEarnings) + '</span></div>' +
      '<div><span class="k">Other employees</span><span class="v">' + money(roe.employeeEarnings) + '</span></div></div>';

    if ($('#btnPrintUif')) $('#btnPrintUif').onclick = function () { printUif(from, to); };
    if ($('#btnPrintRoe')) $('#btnPrintRoe').onclick = function () { printRoe(); };
    if ($('#btnOpenUfiling')) $('#btnOpenUfiling').onclick = function () { window.open(UFILING_URL, '_blank'); };
    if ($('#btnOpenCfonline')) $('#btnOpenCfonline').onclick = function () { window.open(CF_ONLINE_URL, '_blank'); };
  }

  function printUif(from, to) {
    const u = computeUif(from, to);
    printHtml('<div class="print-doc">' +
      printCompanyBlock('UIF DECLARATION WORKSHEET', u.from + ' to ' + u.to) +
      '<table><thead><tr><th>Employee</th><th>ID</th><th class="r">Gross</th><th class="r">Employee 1%</th><th class="r">Employer 1%</th><th class="r">Total</th></tr></thead><tbody>' +
      u.employees.map(function (r) {
        return '<tr><td>' + esc(r.name) + '</td><td>' + esc(r.idNo) + '</td><td class="r">' + money(r.gross) + '</td><td class="r">' + money(r.employee) + '</td><td class="r">' + money(r.employer) + '</td><td class="r">' + money(r.total) + '</td></tr>';
      }).join('') +
      '<tr class="tot"><td colspan="2">Totals</td><td class="r">' + money(u.totals.gross) + '</td><td class="r">' + money(u.totals.employee) + '</td><td class="r">' + money(u.totals.employer) + '</td><td class="r">' + money(u.totals.total) + '</td></tr>' +
      '</tbody></table>' +
      '<div class="foot">Submit on uFiling: ' + UFILING_URL + '. Due by the 7th of the following month.</div>' +
    '</div>');
  }

  function printRoe() {
    const r = computeRoe();
    printHtml('<div class="print-doc">' +
      printCompanyBlock('COIDA RETURN OF EARNINGS WORKSHEET', r.from + ' to ' + r.to) +
      '<table><tbody>' +
        '<tr><td>COIDA Ref</td><td class="r"><b>' + esc(r.refs.coidaRef) + '</b></td></tr>' +
        '<tr><td>Industry Code</td><td class="r"><b>' + esc(r.refs.industryCode) + '</b></td></tr>' +
      '</tbody></table>' +
      '<table><thead><tr><th>Employee</th><th>ID</th><th class="r">Annual earnings</th><th>Director</th></tr></thead><tbody>' +
      r.employees.map(function (x) {
        return '<tr><td>' + esc(x.name) + '</td><td>' + esc(x.idNo) + '</td><td class="r">' + money(x.annual) + '</td><td>' + (x.isDirector ? 'Yes' : 'No') + '</td></tr>';
      }).join('') +
      '<tr class="tot"><td colspan="2">Totals</td><td class="r">' + money(r.totalEarnings) + '</td><td></td></tr>' +
      '</tbody></table>' +
      '<div class="foot">Submit on COIDA eServices (cfonline.labour.gov.za). Due by 30 April each year.</div>' +
    '</div>');
  }

  /* -------------------- 17. SETTINGS -------------------- */
  function renderSettings() {
    const c = state.company || {};
    function field(label, key, type, attrs) {
      const val = c[key] != null ? c[key] : '';
      if (type === 'checkbox') {
        return '<label class="field"><span>' + esc(label) + '</span><input type="checkbox" data-settings-field="' + key + '" ' + (val ? 'checked' : '') + '></label>';
      }
      return '<label class="field"><span>' + esc(label) + '</span><input type="' + (type || 'text') + '" data-settings-field="' + key + '" value="' + esc(val) + '" ' + (attrs || '') + '></label>';
    }
    if ($('#settingsForm')) {
      $('#settingsForm').innerHTML =
        '<h3>Organisation</h3>' +
        '<div class="form-grid">' +
          field('Registered name', 'name') +
          field('Registration number', 'regNo') +
          field('Organisation type', 'orgType') +
          field('Country', 'country') +
          field('Nature of business', 'natureOfBusiness') +
          field('Directors / Trustees', 'directors') +
          field('Address', 'address') +
          field('Phone', 'phone') +
          field('Email', 'email') +
          field('Financial year end', 'finYearEnd') +
        '</div>' +
        '<h3>Tax &amp; VAT</h3>' +
        '<div class="form-grid">' +
          field('Income tax reference', 'taxId') +
          field('VAT number', 'vatNo') +
          field('VAT rate (%)', 'vatRate', 'number', 'step="0.01"') +
          field('Income tax rate (%)', 'incomeTaxRate', 'number', 'step="0.01"') +
          field('VAT registered', 'vatEnabled', 'checkbox') +
          field('VAT inclusive', 'vatInclusive', 'checkbox') +
          field('SBC enabled', 'sbcEnabled', 'checkbox') +
        '</div>' +
        '<h3>Statutory references</h3>' +
        '<div class="form-grid">' +
          field('PAYE reference', 'payeRef') +
          field('UIF reference', 'uifRef') +
          field('SDL reference', 'sdlRef') +
          field('COIDA reference', 'coidaRef') +
          field('Industry code', 'industryCode') +
          field('EMIS number', 'emisNo') +
          field('NPO / PBO number', 'npoNo') +
          field('NCR number', 'ncrNo') +
          field('FSP number', 'fspNo') +
          field('UIF reg. number', 'uifRegNo') +
          field('LGS number', 'lgsNumber') +
          field('PAIA officer', 'paiaOfficer') +
        '</div>' +
        '<h3>Accountant / Compiler</h3>' +
        '<div class="form-grid">' +
          field('Name', 'accName') +
          field('Designation', 'accDesignation') +
          field('Firm', 'accFirm') +
          field('Professional body', 'accBody') +
          field('Membership number', 'accNumber') +
          field('Report type', 'accReportType') +
          field('City', 'accCity') +
          field('Report date', 'accReportDate', 'date') +
          field('Secretary', 'accSecretary') +
          field('Assurance statement', 'assuranceLevel') +
        '</div>' +
        '<h3>Balance sheet opening balances</h3>' +
        '<div class="form-grid">' +
          field('Opening cash', 'openingCash', 'number', 'step="0.01"') +
          field('Opening retained earnings', 'openingRetainedEarnings', 'number', 'step="0.01"') +
          field('Inventory', 'inventory', 'number', 'step="0.01"') +
          field('Trade receivables', 'tradeReceivables', 'number', 'step="0.01"') +
          field('Trade payables', 'tradePayables', 'number', 'step="0.01"') +
          field('Long-term loans', 'longTermLoans', 'number', 'step="0.01"') +
          field('Other non-current assets', 'otherNonCurrentAssets', 'number', 'step="0.01"') +
          field('Deferred tax', 'deferredTax', 'number', 'step="0.01"') +
        '</div>' +
        '<h3>Banking</h3>' +
        '<div class="form-grid">' +
          field('Bank name', 'bankName') +
          field('Account name', 'bankAccountName') +
          field('Account number', 'bankAccountNo') +
          field('Branch code', 'bankBranchCode') +
          field('Branch name', 'bankBranchName') +
        '</div>' +
        '<h3>Penalty &amp; interest rates</h3>' +
        '<div class="form-grid">' +
          field('SARS late payment penalty %', 'sarsPenaltyPct', 'number', 'step="0.01"') +
          field('SARS interest % p.a.', 'sarsInterestPct', 'number', 'step="0.01"') +
          field('UIF late payment penalty %', 'uifPenaltyPct', 'number', 'step="0.01"') +
          field('UIF interest % p.a.', 'uifInterestPct', 'number', 'step="0.01"') +
          field('COIDA late payment penalty %', 'coidaPenaltyPct', 'number', 'step="0.01"') +
          field('COIDA interest % p.a.', 'coidaInterestPct', 'number', 'step="0.01"') +
        '</div>' +
        '<div style="margin-top:14px"><button class="btn primary" id="btnSaveSettings">Save settings</button></div>';

      const saveBtn = document.getElementById('btnSaveSettings');
      if (saveBtn) saveBtn.onclick = function () {
        $$('[data-settings-field]').forEach(function (input) {
          const key = input.getAttribute('data-settings-field');
          if (input.type === 'checkbox') state.company[key] = input.checked;
          else if (input.type === 'number') state.company[key] = num(input.value);
          else state.company[key] = input.value;
        });
        saveProfile();
        recordActivity('settings_saved', 'Company settings updated');
        renderAll();
        toast('Settings saved.', 'ok');
      };
    }
  }

  /* -------------------- 18. PROFILE + PLAN BADGE -------------------- */
  function renderProfile() {
    if ($('#profileBox')) {
      const u = currentUser || { name: 'Demo User', email: 'demo@viewport.local' };
      $('#profileBox').innerHTML =
        '<div class="profile-card">' +
          '<div class="avatar">' + initials(u.name || u.email) + '</div>' +
          '<div><div class="name">' + esc(u.name || 'User') + '</div>' +
          '<div class="email">' + esc(u.email || '—') + '</div>' +
          '<div class="pill">' + esc(ROLE_LABELS[state.memberRole] || 'Owner') + '</div></div>' +
        '</div>';
    }
    if ($('#auditLog')) renderAuditTableFromState();
  }

  function renderAuditTableFromState() {
    const el = $('#auditLog'); if (!el) return;
    const rows = (state.audit || []).slice(0, 100);
    if (!rows.length) { el.innerHTML = '<tr><td class="empty">No activity yet.</td></tr>'; return; }
    el.innerHTML = '<thead><tr><th>When</th><th>User</th><th>Role</th><th>Action</th><th>Details</th></tr></thead><tbody>' +
      rows.map(function (r) {
        const d = new Date(r.ts || Date.now());
        const when = d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
        return '<tr><td>' + esc(when) + '</td><td>' + esc(r.user || '') + '</td><td>' + esc(r.role || '') + '</td><td><span class="pill">' + esc(r.action || '') + '</span></td><td>' + esc(r.details || '') + '</td></tr>';
      }).join('') + '</tbody>';
  }

  function renderPlanBadge() {
    const el = $('#planBadge'); if (!el) return;
    const sub = state.subscription || {};
    const daysLeft = sub.end ? daysUntil(sub.end) : null;
    el.innerHTML = '<span class="pill ' + (daysLeft != null && daysLeft < 0 ? 'neg' : 'pos') + '">' +
      (sub.plan === 'annual' ? 'Annual' : 'Monthly') + ' · ' +
      (daysLeft != null ? (daysLeft >= 0 ? daysLeft + ' days left' : 'Expired ' + Math.abs(daysLeft) + ' days ago') : 'Active') +
      '</span>';
  }

  /* -------------------- 19. CSV IMPORT PIPELINE -------------------- */
  function parseCsv(text) {
    const rows = [];
    let row = [], field = '', inQuote = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuote) {
        if (ch === '"' && text[i + 1] === '"') { field += '"'; i++; }
        else if (ch === '"') inQuote = false;
        else field += ch;
      } else {
        if (ch === '"') inQuote = true;
        else if (ch === ',') { row.push(field); field = ''; }
        else if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
        else if (ch === '\r') { /* skip */ }
        else field += ch;
      }
    }
    if (field.length || row.length) { row.push(field); rows.push(row); }
    if (!rows.length) return { headers: [], rows: [] };
    const headers = rows[0].map(function (h) { return String(h || '').trim(); });
    const dataRows = rows.slice(1).filter(function (r) { return r.length && r.some(function (c) { return String(c).trim() !== ''; }); });
    return { headers: headers, rows: dataRows };
  }

  // v5 FIX: import calls renderAll() and reports outcome
  function handleCsvImport(csvText) {
    const parsed = parseCsv(csvText);
    const headers = parsed.headers.map(function (h) { return h.toLowerCase().trim(); });
    const iDate = headers.findIndex(function (h) { return /date|datum/.test(h); });
    const iDesc = headers.findIndex(function (h) { return /(desc|detail|narrat|memo|reference|particular)/.test(h); });
    const iAmt = headers.findIndex(function (h) { return /(amount|value|total|debit|credit)/.test(h); });
    if (iDate < 0 || iAmt < 0) {
      toast('CSV must contain Date and Amount columns. Found: ' + parsed.headers.join(', '), 'error');
      return;
    }

    const { from, to } = getPeriodRange();
    const seen = new Set();
    let added = 0, skipped = 0, outside = 0, dedup = 0;

    parsed.rows.forEach(function (row) {
      const date = normalizeDate(row[iDate]);
      const raw = num(row[iAmt]);
      if (!date || raw === 0) { skipped++; return; }
      const desc = String((iDesc >= 0 ? row[iDesc] : '') || row.join(' ')).trim();
      const key = date + '|' + desc + '|' + raw;
      if (seen.has(key)) { dedup++; return; }
      seen.add(key);
      const cls = classifyTransaction(desc, raw);
      const entry = {
        id: uid(), date: date, desc: desc,
        category: cls.category,
        amount: Math.abs(raw),
        vatCode: 'std', method: 'Import'
      };
      (cls.type === 'income' ? state.incomes : state.expenses).push(entry);
      if (date < from || date > to) outside++;
      added++;
    });

    saveState();
    recordActivity('csv_import', added + ' rows imported, ' + outside + ' outside period, ' + skipped + ' skipped, ' + dedup + ' duplicates');
    renderAll();
    toast('Imported ' + added + ' rows' + (outside ? ' (' + outside + ' outside current period)' : '') + (skipped ? ', ' + skipped + ' skipped' : '') + (dedup ? ', ' + dedup + ' duplicates' : ''), outside ? 'warn' : 'ok');
  }

  /* -------------------- 20. EVENT BINDINGS -------------------- */
  function bindEvents() {
    // Period preset
    const preset = $('#periodPreset');
    if (preset) preset.addEventListener('change', function () { syncPeriodInputs(); renderAll(); });
    ['#periodFrom', '#periodTo'].forEach(function (sel) {
      const el = $(sel);
      if (el) el.addEventListener('change', renderAll);
    });

    // Track granularity
    const tg = $('#trackGran');
    if (tg) tg.addEventListener('change', function () { trackGran = tg.value || 'daily'; renderAll(); });

    // CSV file input
    const csvInput = $('#csvFile');
    if (csvInput) csvInput.addEventListener('change', function (ev) {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () { handleCsvImport(String(reader.result || '')); ev.target.value = ''; };
      reader.readAsText(file);
    });

    // Delegated click handler for all data-* actions
    document.addEventListener('click', function (ev) {
      const t = ev.target.closest ? ev.target.closest('[data-del-income],[data-del-expense],[data-del-asset],[data-del-inv],[data-del-quote],[data-del-bill],[data-del-product],[data-del-emp],[data-del-partner],[data-del-supplier],[data-del-drawing],[data-paid-inv],[data-paid-bill],[data-print-inv],[data-print-quote],[data-print-payslip],[data-filing-pay],[data-filing-print],[data-filing-del]') : null;
      if (!t) return;

      // Delete income
      if (t.hasAttribute('data-del-income')) {
        const id = t.getAttribute('data-del-income');
        state.incomes = state.incomes.filter(function (x) { return x.id !== id; });
        saveState(); recordActivity('income_deleted', id); renderAll();
      }
      // Delete expense
      if (t.hasAttribute('data-del-expense')) {
        const id = t.getAttribute('data-del-expense');
        state.expenses = state.expenses.filter(function (x) { return x.id !== id; });
        saveState(); recordActivity('expense_deleted', id); renderAll();
      }
      // Delete asset
      if (t.hasAttribute('data-del-asset')) {
        const id = t.getAttribute('data-del-asset');
        state.assets = state.assets.filter(function (x) { return x.id !== id; });
        saveState(); recordActivity('asset_deleted', id); renderAll();
      }
      // Delete invoice
      if (t.hasAttribute('data-del-inv')) {
        const id = t.getAttribute('data-del-inv');
        state.invoices = state.invoices.filter(function (x) { return x.id !== id; });
        saveState(); recordActivity('invoice_deleted', id); renderAll();
      }
      // Delete quote
      if (t.hasAttribute('data-del-quote')) {
        const id = t.getAttribute('data-del-quote');
        state.quotes = state.quotes.filter(function (x) { return x.id !== id; });
        saveState(); recordActivity('quote_deleted', id); renderAll();
      }
      // Delete bill
      if (t.hasAttribute('data-del-bill')) {
        const id = t.getAttribute('data-del-bill');
        state.bills = state.bills.filter(function (x) { return x.id !== id; });
        saveState(); recordActivity('bill_deleted', id); renderAll();
      }
      // Delete product
      if (t.hasAttribute('data-del-product')) {
        const id = t.getAttribute('data-del-product');
        state.products = state.products.filter(function (x) { return x.id !== id; });
        saveState(); recordActivity('product_deleted', id); renderAll();
      }
      // Delete employee
      if (t.hasAttribute('data-del-emp')) {
        const id = t.getAttribute('data-del-emp');
        state.employees = state.employees.filter(function (x) { return x.id !== id; });
        saveState(); recordActivity('employee_deleted', id); renderAll();
      }
      // Delete partner
      if (t.hasAttribute('data-del-partner')) {
        const id = t.getAttribute('data-del-partner');
        state.partners = state.partners.filter(function (x) { return x.id !== id; });
        saveState(); recordActivity('partner_deleted', id); renderAll();
      }
      // Delete supplier
      if (t.hasAttribute('data-del-supplier')) {
        const id = t.getAttribute('data-del-supplier');
        state.suppliers = state.suppliers.filter(function (x) { return x.id !== id; });
        saveState(); recordActivity('supplier_deleted', id); renderAll();
      }
      // Delete drawing
      if (t.hasAttribute('data-del-drawing')) {
        const id = t.getAttribute('data-del-drawing');
        state.drawings = state.drawings.filter(function (x) { return x.id !== id; });
        saveState(); recordActivity('drawing_deleted', id); renderAll();
      }
      // Mark invoice paid
      if (t.hasAttribute('data-paid-inv')) {
        const id = t.getAttribute('data-paid-inv');
        const inv = (state.invoices || []).find(function (x) { return x.id === id; });
        if (inv) { inv.paid = true; saveState(); recordActivity('invoice_paid', inv.invNo); renderAll(); }
      }
      // Mark bill paid
      if (t.hasAttribute('data-paid-bill')) {
        const id = t.getAttribute('data-paid-bill');
        const b = (state.bills || []).find(function (x) { return x.id === id; });
        if (b) { b.paid = true; saveState(); recordActivity('bill_paid', b.billNo); renderAll(); }
      }
      // Print invoice
      if (t.hasAttribute('data-print-inv')) printInvoice(t.getAttribute('data-print-inv'));
      // Print quote
      if (t.hasAttribute('data-print-quote')) printQuote(t.getAttribute('data-print-quote'));
      // Print payslip
      if (t.hasAttribute('data-print-payslip')) printPayslips(t.getAttribute('data-print-payslip'));
      // Filing paid
      if (t.hasAttribute('data-filing-pay')) {
        const id = t.getAttribute('data-filing-pay');
        const f = (state.filings || []).find(function (x) { return x.id === id; });
        if (f) { f.status = 'paid'; f.paidAt = todayISO(); saveState(); recordActivity('filing_paid', f.type + ' ' + f.period); renderAll(); }
      }
      // Print filing
      if (t.hasAttribute('data-filing-print')) {
        const id = t.getAttribute('data-filing-print');
        const f = (state.filings || []).find(function (x) { return x.id === id; });
        if (f) {
          printHtml('<div class="print-doc">' +
            printCompanyBlock('FILING WORKSHEET', f.type + ' · ' + f.period) +
            '<table><tbody>' +
              '<tr><td>Type</td><td class="r"><b>' + esc(f.type) + '</b></td></tr>' +
              '<tr><td>Period</td><td class="r"><b>' + esc(f.period) + '</b></td></tr>' +
              '<tr><td>Due date</td><td class="r"><b>' + esc(f.dueDate || '—') + '</b></td></tr>' +
              '<tr><td>Amount</td><td class="r"><b>' + money(f.amount) + '</b></td></tr>' +
              '<tr><td>Status</td><td class="r"><b>' + esc(filingStatus(f)) + '</b></td></tr>' +
              '<tr><td>Penalty</td><td class="r">' + money(computePenalty(f).total) + '</td></tr>' +
            '</tbody></table>' +
            '<div class="foot">' + esc(computePenalty(f).basis) + '</div>' +
          '</div>');
        }
      }
      // Delete filing
      if (t.hasAttribute('data-filing-del')) {
        const id = t.getAttribute('data-filing-del');
        state.filings = state.filings.filter(function (x) { return x.id !== id; });
        saveState(); recordActivity('filing_deleted', id); renderAll();
      }
    });

    // Add income
    const btnAddInc = $('#btnAddIncome');
    if (btnAddInc) btnAddInc.addEventListener('click', function () {
      const date = ($('#incDate') && $('#incDate').value) || todayISO();
      const desc = ($('#incDesc') && $('#incDesc').value) || '';
      const category = ($('#incCat') && $('#incCat').value) || 'Other Income';
      const amount = num(($('#incAmt') && $('#incAmt').value) || 0);
      const vatCode = ($('#incVat') && $('#incVat').value) || 'std';
      const method = ($('#incMethod') && $('#incMethod').value) || 'EFT';
      if (!desc || !amount) { toast('Description and amount required.', 'warn'); return; }
      state.incomes.push({ id: uid(), date: date, desc: desc, category: category, amount: amount, vatCode: vatCode, method: method });
      saveState(); recordActivity('income_added', desc + ' ' + money(amount));
      ['#incDesc', '#incAmt'].forEach(function (s) { const e = $(s); if (e) e.value = ''; });
      renderAll();
      toast('Income added.', 'ok');
    });

    // Add expense
    const btnAddExp = $('#btnAddExpense');
    if (btnAddExp) btnAddExp.addEventListener('click', function () {
      const date = ($('#expDate') && $('#expDate').value) || todayISO();
      const desc = ($('#expDesc') && $('#expDesc').value) || '';
      const category = ($('#expCat') && $('#expCat').value) || 'Other Expenses';
      const amount = num(($('#expAmt') && $('#expAmt').value) || 0);
      const vatCode = ($('#expVat') && $('#expVat').value) || 'std';
      const method = ($('#expMethod') && $('#expMethod').value) || 'EFT';
      if (!desc || !amount) { toast('Description and amount required.', 'warn'); return; }
      state.expenses.push({ id: uid(), date: date, desc: desc, category: category, amount: amount, vatCode: vatCode, method: method });
      saveState(); recordActivity('expense_added', desc + ' ' + money(amount));
      ['#expDesc', '#expAmt'].forEach(function (s) { const e = $(s); if (e) e.value = ''; });
      renderAll();
      toast('Expense added.', 'ok');
    });

    // Add employee
    const btnAddEmp = $('#btnAddEmployee');
    if (btnAddEmp) btnAddEmp.addEventListener('click', function () {
      const name = ($('#empName') && $('#empName').value) || '';
      const idNo = ($('#empIdNo') && $('#empIdNo').value) || '';
      const role = ($('#empRole') && $('#empRole').value) || '';
      const gross = num(($('#empGross') && $('#empGross').value) || 0);
      if (!name || !gross) { toast('Name and gross salary required.', 'warn'); return; }
      state.employees.push({ id: uid(), name: name, idNo: idNo, role: role, gross: gross, isDirector: false });
      saveState(); recordActivity('employee_added', name);
      ['#empName', '#empIdNo', '#empRole', '#empGross'].forEach(function (s) { const e = $(s); if (e) e.value = ''; });
      renderAll();
      toast('Employee added.', 'ok');
    });

    // Add asset
    const btnAddAsset = $('#btnAddAsset');
    if (btnAddAsset) btnAddAsset.addEventListener('click', function () {
      const name = ($('#assetName') && $('#assetName').value) || '';
      const category = ($('#assetCat') && $('#assetCat').value) || 'Equipment';
      const date = ($('#assetDate') && $('#assetDate').value) || todayISO();
      const cost = num(($('#assetCost') && $('#assetCost').value) || 0);
      const life = num(($('#assetLife') && $('#assetLife').value) || 5);
      const salvage = num(($('#assetSalvage') && $('#assetSalvage').value) || 0);
      if (!name || !cost) { toast('Asset name and cost required.', 'warn'); return; }
      state.assets.push({ id: uid(), name: name, category: category, date: date, cost: cost, life: life, salvage: salvage });
      saveState(); recordActivity('asset_added', name);
      ['#assetName', '#assetCost'].forEach(function (s) { const e = $(s); if (e) e.value = ''; });
      renderAll();
      toast('Asset added.', 'ok');
    });

    // Add invoice
    const btnAddInv = $('#btnAddInvoice');
    if (btnAddInv) btnAddInv.addEventListener('click', function () {
      const invNo = ($('#invNo') && $('#invNo').value) || ('INV-' + String((state.invoices || []).length + 1).padStart(3, '0'));
      const client = ($('#invClient') && $('#invClient').value) || '';
      const date = ($('#invDate') && $('#invDate').value) || todayISO();
      const dueDate = ($('#invDue') && $('#invDue').value) || todayISO();
      const amount = num(($('#invAmt') && $('#invAmt').value) || 0);
      if (!client || !amount) { toast('Client and amount required.', 'warn'); return; }
      state.invoices.push({ id: uid(), invNo: invNo, client: client, date: date, dueDate: dueDate, amount: amount, paid: false });
      saveState(); recordActivity('invoice_added', invNo + ' for ' + client);
      ['#invNo', '#invClient', '#invAmt'].forEach(function (s) { const e = $(s); if (e) e.value = ''; });
      renderAll();
      toast('Invoice added.', 'ok');
    });

    // Add quote
    const btnAddQuote = $('#btnAddQuote');
    if (btnAddQuote) btnAddQuote.addEventListener('click', function () {
      const quoteNo = ($('#quoteNo') && $('#quoteNo').value) || ('QT-' + String((state.quotes || []).length + 1).padStart(3, '0'));
      const client = ($('#quoteClient') && $('#quoteClient').value) || '';
      const date = ($('#quoteDate') && $('#quoteDate').value) || todayISO();
      const dueDate = ($('#quoteDue') && $('#quoteDue').value) || todayISO();
      const amount = num(($('#quoteAmt') && $('#quoteAmt').value) || 0);
      if (!client || !amount) { toast('Client and amount required.', 'warn'); return; }
      state.quotes.push({ id: uid(), quoteNo: quoteNo, client: client, date: date, dueDate: dueDate, amount: amount, status: 'open' });
      saveState(); recordActivity('quote_added', quoteNo + ' for ' + client);
      ['#quoteNo', '#quoteClient', '#quoteAmt'].forEach(function (s) { const e = $(s); if (e) e.value = ''; });
      renderAll();
      toast('Quote added.', 'ok');
    });

    // Add bill
    const btnAddBill = $('#btnAddBill');
    if (btnAddBill) btnAddBill.addEventListener('click', function () {
      const billNo = ($('#billNo') && $('#billNo').value) || ('BILL-' + String((state.bills || []).length + 1).padStart(3, '0'));
      const supplier = ($('#billSupplier') && $('#billSupplier').value) || '';
      const category = ($('#billCat') && $('#billCat').value) || 'Other Expenses';
      const date = ($('#billDate') && $('#billDate').value) || todayISO();
      const dueDate = ($('#billDue') && $('#billDue').value) || todayISO();
      const amount = num(($('#billAmt') && $('#billAmt').value) || 0);
      if (!supplier || !amount) { toast('Supplier and amount required.', 'warn'); return; }
      state.bills.push({ id: uid(), billNo: billNo, supplier: supplier, category: category, date: date, dueDate: dueDate, amount: amount, paid: false });
      saveState(); recordActivity('bill_added', billNo + ' from ' + supplier);
      ['#billNo', '#billSupplier', '#billAmt'].forEach(function (s) { const e = $(s); if (e) e.value = ''; });
      renderAll();
      toast('Bill added.', 'ok');
    });

    // Add product
    const btnAddProd = $('#btnAddProduct');
    if (btnAddProd) btnAddProd.addEventListener('click', function () {
      const name = ($('#prodName') && $('#prodName').value) || '';
      const sku = ($('#prodSku') && $('#prodSku').value) || '';
      const qty = num(($('#prodQty') && $('#prodQty').value) || 0);
      const cost = num(($('#prodCost') && $('#prodCost').value) || 0);
      const price = num(($('#prodPrice') && $('#prodPrice').value) || 0);
      if (!name) { toast('Name required.', 'warn'); return; }
      state.products.push({ id: uid(), name: name, sku: sku, qty: qty, cost: cost, price: price });
      saveState(); recordActivity('product_added', name);
      ['#prodName', '#prodSku', '#prodQty', '#prodCost', '#prodPrice'].forEach(function (s) { const e = $(s); if (e) e.value = ''; });
      renderAll();
      toast('Product added.', 'ok');
    });

    // Add partner
    const btnAddPartner = $('#btnAddPartner');
    if (btnAddPartner) btnAddPartner.addEventListener('click', function () {
      const name = ($('#partnerName') && $('#partnerName').value) || '';
      const share = num(($('#partnerShare') && $('#partnerShare').value) || 0);
      const contribution = num(($('#partnerContrib') && $('#partnerContrib').value) || 0);
      const agreement = ($('#partnerAgreement') && $('#partnerAgreement').value) || '';
      if (!name) { toast('Name required.', 'warn'); return; }
      state.partners.push({ id: uid(), name: name, share: share, contribution: contribution, agreement: agreement });
      saveState(); recordActivity('partner_added', name);
      ['#partnerName', '#partnerShare', '#partnerContrib', '#partnerAgreement'].forEach(function (s) { const e = $(s); if (e) e.value = ''; });
      renderAll();
      toast('Partner added.', 'ok');
    });

    // Add supplier
    const btnAddSupplier = $('#btnAddSupplier');
    if (btnAddSupplier) btnAddSupplier.addEventListener('click', function () {
      const name = ($('#supplierName') && $('#supplierName').value) || '';
      const category = ($('#supplierCat') && $('#supplierCat').value) || '';
      const contact = ($('#supplierContact') && $('#supplierContact').value) || '';
      const terms = ($('#supplierTerms') && $('#supplierTerms').value) || '';
      if (!name) { toast('Name required.', 'warn'); return; }
      state.suppliers.push({ id: uid(), name: name, category: category, contact: contact, terms: terms });
      saveState(); recordActivity('supplier_added', name);
      ['#supplierName', '#supplierCat', '#supplierContact', '#supplierTerms'].forEach(function (s) { const e = $(s); if (e) e.value = ''; });
      renderAll();
      toast('Supplier added.', 'ok');
    });

    // Add drawing
    const btnAddDrawing = $('#btnAddDrawing');
    if (btnAddDrawing) btnAddDrawing.addEventListener('click', function () {
      const partner = ($('#drawingPartner') && $('#drawingPartner').value) || '';
      const date = ($('#drawingDate') && $('#drawingDate').value) || todayISO();
      const type = ($('#drawingType') && $('#drawingType').value) || 'Drawing';
      const amount = num(($('#drawingAmt') && $('#drawingAmt').value) || 0);
      if (!partner || !amount) { toast('Partner and amount required.', 'warn'); return; }
      state.drawings.push({ id: uid(), partner: partner, date: date, type: type, amount: amount });
      saveState(); recordActivity('drawing_added', partner + ' ' + money(amount));
      ['#drawingPartner', '#drawingAmt'].forEach(function (s) { const e = $(s); if (e) e.value = ''; });
      renderAll();
      toast('Drawing recorded.', 'ok');
    });

    // Inline edits: product, employee, partner, supplier
    document.addEventListener('change', function (ev) {
      const el = ev.target;
      if (el.hasAttribute && el.hasAttribute('data-pfield')) {
        const tr = el.closest('tr'); const pid = tr && tr.getAttribute('data-pid');
        const p = (state.products || []).find(function (x) { return x.id === pid; });
        if (p) {
          const key = el.getAttribute('data-pfield');
          p[key] = el.type === 'number' ? num(el.value) : el.value;
          saveState(); renderAll();
        }
      }
      if (el.hasAttribute && el.hasAttribute('data-efield')) {
        const tr = el.closest('tr'); const eid = tr && tr.getAttribute('data-eid');
        const e = (state.employees || []).find(function (x) { return x.id === eid; });
        if (e) {
          const key = el.getAttribute('data-efield');
          if (key === 'isDirector') e.isDirector = el.checked;
          else if (key === 'gross') e.gross = num(el.value);
          else e[key] = el.value;
          saveState(); renderAll();
        }
      }
      if (el.hasAttribute && el.hasAttribute('data-partner-field')) {
        const tr = el.closest('tr'); const pid = tr && tr.getAttribute('data-partner-id');
        const p = (state.partners || []).find(function (x) { return x.id === pid; });
        if (p) {
          const key = el.getAttribute('data-partner-field');
          p[key] = el.type === 'number' ? num(el.value) : el.value;
          saveState(); renderAll();
        }
      }
      if (el.hasAttribute && el.hasAttribute('data-supplier-field')) {
        const tr = el.closest('tr'); const sid = tr && tr.getAttribute('data-supplier-id');
        const s = (state.suppliers || []).find(function (x) { return x.id === sid; });
        if (s) {
          s[el.getAttribute('data-supplier-field')] = el.value;
          saveState(); renderAll();
        }
      }
    });
  }

  /* -------------------- 21. INIT -------------------- */
  function init() {
    window.addEventListener('error', function (e) { console.error('[app error]', e.error || e.message); });
    window.addEventListener('unhandledrejection', function (e) { console.error('[promise]', e.reason); });

    // Load state: try cache, else seed
    try {
      const cached = localStorage.getItem('viewport_state_v1_local');
      if (cached) state = JSON.parse(cached);
    } catch (e) {}
    if (!state) state = seedState();
    // Ensure arrays exist
    ['incomes', 'expenses', 'assets', 'invoices', 'quotes', 'bills', 'products', 'employees', 'partners', 'suppliers', 'drawings', 'filings', 'audit'].forEach(function (k) {
      if (!Array.isArray(state[k])) state[k] = [];
    });
    currentUser = { id: 'local', name: 'Demo User', email: 'demo@viewport.local' };

    bindEvents();
    renderAll();
    trackMemberPresence();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
