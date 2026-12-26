// =====================================================================
// app.js — Boot sequence, auth, Supabase sync, routing & UI handlers
// =====================================================================
import {
  $, esc, fmtDate, iso, parseISO, todayISO, num, MONTHS, startOfWeek, isoWeekNum,
  getPeriodRange, syncPeriodInputs, showBanner, toast
} from './utils.js';
import { state } from './state.js';
import * as configMod from './config.js';
import * as persistenceMod from './persistence.js';
import * as runtimeMod from './runtime.js';
import {
  money, money0, getTerm, totalsForRange, cashUpTo, computePenalty, filingStatus,
  penaltyExposure, FILING_TYPES, computeVat201, computeEmp201, computeIrp6, computeUif, computeRoe,
  computeIncomeStatement, computeBalanceSheet, computeCashFlow, calcPayroll, assetDepreciation, vatSplit
} from './domain.js';
import {
  renderAll, setTrackGran, saveSettingsFromForm, saveProfileFromForm, renderAuditTableFromState
} from './views.js';
import {
  printHtml, printCompanyBlock, bankDetailsBlock, printInvoice, printQuote, printPayslips,
  renderIncomeStatementTable, renderBalanceSheetTable, renderCashFlowTable,
  printIncomeStatement, printBalanceSheet, printCashFlow, printAfsPack,
  printVat201, printEmp201, printIrp6, printUifDeclaration, printRoe, printFilingWorksheet
} from './print.js';

// ---------------------------------------------------------------------
// 1. Resolve initialized Supabase client from config.js (or fallback)
// ---------------------------------------------------------------------
function resolveSupabaseClient() {
  const candidates = [
    configMod.supabase,
    configMod.sb,
    configMod.db,
    configMod.client,
    configMod.default
  ];
  for (const c of candidates) {
    if (c && c.auth && typeof c.from === 'function') return c;
  }
  // Fallback: create from URL / KEY if exported or global
  const url = configMod.SUPABASE_URL || configMod.supabaseUrl || window.SUPABASE_URL;
  const key = configMod.SUPABASE_ANON_KEY || configMod.supabaseAnonKey || window.SUPABASE_ANON_KEY;
  if (url && key && window.supabase && typeof window.supabase.createClient === 'function') {
    return window.supabase.createClient(url, key);
  }
  return null;
}

const supabaseClient = resolveSupabaseClient();
window.__sb = supabaseClient; // expose for debugging

// ---------------------------------------------------------------------
// 2. Safe DOM screen switching helpers (no undefined functions)
// ---------------------------------------------------------------------
function hideBoot() {
  const boot = document.getElementById('boot');
  if (boot) boot.style.display = 'none';
}

function showAuthScreen(mode = 'login') {
  hideBoot();
  const site = document.getElementById('site');
  const landing = document.getElementById('landing');
  const auth = document.getElementById('auth');
  const app = document.getElementById('app');
  const payment = document.getElementById('payment-screen');

  if (payment) payment.style.display = 'none';
  if (app) app.style.display = 'none';
  if (site) site.style.display = 'block';
  if (landing) landing.style.display = 'none';
  if (auth) {
    auth.style.display = 'block';
    auth.classList.add('active');
  }
  switchAuthForm(mode);
}

function showLandingScreen() {
  hideBoot();
  const site = document.getElementById('site');
  const landing = document.getElementById('landing');
  const auth = document.getElementById('auth');
  const app = document.getElementById('app');
  const payment = document.getElementById('payment-screen');

  if (payment) payment.style.display = 'none';
  if (app) app.style.display = 'none';
  if (site) site.style.display = 'block';
  if (landing) landing.style.display = 'block';
  if (auth) auth.style.display = 'none';
}

function showAppScreen() {
  hideBoot();
  const site = document.getElementById('site');
  const app = document.getElementById('app');
  const payment = document.getElementById('payment-screen');
  const printRoot = document.getElementById('print-root');

  if (site) site.style.display = 'none';
  if (payment) payment.style.display = 'none';
  if (app) app.style.display = 'block';
  if (printRoot) printRoot.style.display = '';
}

function showPaymentScreen() {
  hideBoot();
  const payment = document.getElementById('payment-screen');
  const site = document.getElementById('site');
  const app = document.getElementById('app');

  if (site) site.style.display = 'none';
  if (app) app.style.display = 'none';
  if (payment) {
    payment.style.display = 'flex';
  }
}

// ---------------------------------------------------------------------
// 3. Toast / Banner / Activity helpers
// ---------------------------------------------------------------------
function notify(msg, type = 'ok') {
  try {
    if (typeof toast === 'function') toast(msg, type);
    else console.log('[notify]', msg);
  } catch (_) { /* ignore */ }
}

function logActivity(action, details) {
  try {
    if (typeof persistenceMod.recordActivity === 'function') {
      persistenceMod.recordActivity(action, details);
    }
  } catch (_) { /* ignore */ }
}

function persistState() {
  try {
    if (typeof persistenceMod.saveState === 'function') persistenceMod.saveState();
  } catch (e) { console.warn('[saveState]', e); }
}

function persistProfile() {
  try {
    if (typeof persistenceMod.saveProfile === 'function') persistenceMod.saveProfile();
  } catch (e) { console.warn('[saveProfile]', e); }
}

function refreshUI() {
  try {
    if (typeof runtimeMod.rerender === 'function') runtimeMod.rerender();
    else renderAll();
  } catch (e) {
    console.warn('[rerender]', e);
    try { renderAll(); } catch (_) {}
  }
}

// ---------------------------------------------------------------------
// 4. State defaults & storage key
// ---------------------------------------------------------------------
const BASE_STATE_KEY = 'viewport_state_v1';

function currentUserId() {
  return state.user?.id || state.authUser?.id || null;
}

function stateStorageKey() {
  const uid = currentUserId();
  return uid ? `${BASE_STATE_KEY}_${uid}` : `${BASE_STATE_KEY}_local`;
}

function ensureStateShape() {
  state.company = state.company || {};
  const defaults = {
    name: 'Your Organization',
    currency: 'R',
    orgType: 'company',
    vatRate: 15,
    incomeTaxRate: 27,
    vatEnabled: false,
    vatInclusive: false,
    sbcEnabled: false,
    openingCash: 0,
    openingRetainedEarnings: 0,
    inventory: 0,
    tradeReceivables: 0,
    tradePayables: 0,
    longTermLoans: 0,
    deferredTax: 0,
    otherNonCurrentAssets: 0
  };
  for (const [k, v] of Object.entries(defaults)) {
    if (state.company[k] === undefined) state.company[k] = v;
  }
  const arrays = ['incomes', 'expenses', 'invoices', 'quotes', 'bills', 'products', 'employees', 'assets', 'partners', 'suppliers', 'drawings', 'filings', 'audit', 'team'];
  for (const k of arrays) {
    if (!Array.isArray(state[k])) state[k] = [];
  }
}

function loadLocalState() {
  ensureStateShape();
  try {
    const keys = [stateStorageKey(), `${BASE_STATE_KEY}_local`, BASE_STATE_KEY];
    for (const k of keys) {
      const raw = localStorage.getItem(k);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          Object.assign(state, parsed);
          state.company = Object.assign({}, state.company, parsed.company || {});
          ensureStateShape();
          break;
        }
      }
    }
  } catch (e) {
    console.warn('[loadLocalState]', e);
  }
}

// ---------------------------------------------------------------------
// 5. Supabase data load / save
// ---------------------------------------------------------------------
async function loadRemoteData(userId) {
  if (!supabaseClient || !userId) return;

  try {
    // Profile
    const { data: profile } = await supabaseClient
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    if (profile) {
      state.profile = profile;
      if (profile.full_name) {
        state.user = Object.assign({}, state.user || {}, { name: profile.full_name, email: profile.email });
      }
    }

    // Subscription
    const { data: subs } = await supabaseClient
      .from('subscriptions')
      .select('*')
      .eq('user_id', userId);

    if (Array.isArray(subs) && subs.length) {
      state.subscription = subs[0];
      const st = (subs[0].status || '').toLowerCase();
      state.paymentStatus = (st === 'active' || st === 'paid' || st === 'trialing') ? 'paid' : 'pending';
    } else {
      // Default demo/local access if no subscription row yet
      state.subscription = state.subscription || { plan: 'annual', end: null };
    }

    // Financial data
    const { data: fin } = await supabaseClient
      .from('financial_data')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (fin) {
      if (fin.data && typeof fin.data === 'object') {
        Object.assign(state, fin.data);
        state.company = Object.assign({}, state.company, fin.data.company || {});
      } else if (fin.state && typeof fin.state === 'object') {
        Object.assign(state, fin.state);
      }
      ensureStateShape();
    }

    // Workspace members / team
    const { data: members } = await supabaseClient
      .from('workspace_members')
      .select('*')
      .limit(50);

    if (Array.isArray(members)) {
      state.team = members;
    }

    // Presence ping (non-blocking)
    supabaseClient.rpc?.('touch_invite_presence').catch?.(() => {});

  } catch (err) {
    console.warn('[loadRemoteData]', err);
  }
}

async function saveRemoteData() {
  if (!supabaseClient) return;
  const uid = currentUserId();
  if (!uid) return;

  try {
    await supabaseClient.from('financial_data').upsert({
      user_id: uid,
      data: {
        company: state.company,
        incomes: state.incomes,
        expenses: state.expenses,
        invoices: state.invoices,
        quotes: state.quotes,
        bills: state.bills,
        products: state.products,
        employees: state.employees,
        assets: state.assets,
        partners: state.partners,
        suppliers: state.suppliers,
        drawings: state.drawings,
        filings: state.filings
      },
      updated_at: new Date().toISOString()
    }, { onConflict: 'user_id' });
  } catch (err) {
    console.warn('[saveRemoteData]', err);
  }
}

// ---------------------------------------------------------------------
// 6. Auth form helpers
// ---------------------------------------------------------------------
function switchAuthForm(mode) {
  const loginForm = document.getElementById('loginForm');
  const signupForm = document.getElementById('signupForm');
  const authTitle = document.getElementById('authTitle');
  const authSub = document.getElementById('authSub');

  if (mode === 'signup') {
    if (loginForm) loginForm.classList.add('hidden');
    if (signupForm) signupForm.classList.remove('hidden');
    if (authTitle) authTitle.textContent = 'Create your account';
    if (authSub) authSub.textContent = 'Get 12 months of full access.';
  } else {
    if (signupForm) signupForm.classList.add('hidden');
    if (loginForm) loginForm.classList.remove('hidden');
    if (authTitle) authTitle.textContent = 'Welcome back';
    if (authSub) authSub.textContent = 'Log in to your Accounting Tool workspace.';
  }
}

function showAuthAlert(message, icon = '⚠️') {
  const box = document.getElementById('authAlert');
  const ic = document.getElementById('authAlertIcon');
  const tx = document.getElementById('authAlertText');
  if (ic) ic.textContent = icon;
  if (tx) tx.textContent = message || '';
  if (box) box.style.display = message ? 'flex' : 'none';
}

function updateUserChip() {
  const name = state.user?.name || state.profile?.full_name || state.user?.email || 'User';
  const email = state.user?.email || '';
  const elName = document.getElementById('userName');
  const elAvatar = document.getElementById('userAvatar');
  if (elName) elName.textContent = name;
  if (elAvatar) {
    const initials = name.trim().split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase() || 'U';
    elAvatar.textContent = initials;
  }
}

// ---------------------------------------------------------------------
// 7. Main Auth State Handler (no deadlock)
// ---------------------------------------------------------------------
let authHandled = false;

async function handleAuthChange(event, session) {
  try {
    if (!session || !session.user) {
      state.user = null;
      authHandled = true;
      showLandingScreen();
      return;
    }

    const u = session.user;
    state.user = {
      id: u.id,
      email: u.email,
      name: u.user_metadata?.full_name || u.user_metadata?.name || u.email
    };

    loadLocalState();
    await loadRemoteData(u.id);
    updateUserChip();

    const st = (state.subscription?.status || '').toLowerCase();
    const isPaid = state.paymentStatus === 'paid' || st === 'active' || st === 'paid' || st === 'trialing';
    const isLocalDemo = localStorage.getItem('viewport_demo_mode') === '1';

    if (!isPaid && !isLocalDemo) {
      // Show payment screen, or allow demo
      showPaymentScreen();
    } else {
      showAppScreen();
      renderAll();
    }

    authHandled = true;
  } catch (err) {
    console.error('[auth] failed:', err);
    authHandled = true;
    // Fallback: still show landing or app so user isn't stuck on loader
    showLandingScreen();
  } finally {
    hideBoot();
  }
}

// ---------------------------------------------------------------------
// 8. Global actions exposed to inline HTML handlers
// ---------------------------------------------------------------------
window.logout = async function logout() {
  try {
    if (supabaseClient?.auth?.signOut) {
      await supabaseClient.auth.signOut();
    }
  } catch (e) { console.warn(e); }
  state.user = null;
  localStorage.removeItem('viewport_demo_mode');
  showLandingScreen();
};

window.enterDemoWorkspace = function enterDemoWorkspace() {
  localStorage.setItem('viewport_demo_mode', '1');
  showAppScreen();
  ensureStateShape();
  renderAll();
  notify('Demo workspace activated', 'ok');
};

window.redirectToYoco = function redirectToYoco(event) {
  if (event && event.preventDefault) event.preventDefault();
  // Replace this URL with your actual Yoco payment link
  const yocoUrl = 'https://pay.yoco.com/your-payment-link';
  window.open(yocoUrl, '_blank', 'noopener');
  notify('Opening Yoco checkout…', 'ok');
};

window.printPayslips = function printPayslips(empId) {
  printPayslips(empId);
};

window.printVat201 = function () { printVat201(); };
window.printIRP6 = function () { printIrp6(); };

window.updateProfile = async function updateProfile() {
  const name = document.getElementById('profName')?.value?.trim();
  const email = document.getElementById('profEmail')?.value?.trim();
  if (state.user) {
    state.user.name = name || state.user.name;
    state.user.email = email || state.user.email;
  }
  if (supabaseClient && state.user?.id) {
    try {
      await supabaseClient.from('profiles').upsert({
        id: state.user.id,
        full_name: name || state.user.name,
        email: state.user.email
      });
    } catch (e) { console.warn(e); }
  }
  updateUserChip();
  persistState();
  notify('Profile updated', 'ok');
};

window.sendPasswordReset = async function sendPasswordReset() {
  const email = state.user?.email || document.getElementById('profEmail')?.value;
  if (!email || !supabaseClient) return notify('No email available', 'warn');
  try {
    await supabaseClient.auth.resetPasswordForEmail(email);
    notify('Password reset email sent', 'ok');
  } catch (e) {
    notify('Could not send reset email', 'warn');
  }
};

window.clearAuditLog = function clearAuditLog() {
  state.audit = [];
  persistState();
  renderAuditTableFromState();
  notify('Audit log cleared', 'ok');
};

// ---------------------------------------------------------------------
// 9. Bank CSV Import handlers
// ---------------------------------------------------------------------
let parsedCsvRows = [];
let parsedCsvHeaders = [];

window.handleCsvUpload = function handleCsvUpload(event) {
  const file = event?.target?.files?.[0];
  if (!file) return;
  if (typeof Papa === 'undefined') return notify('CSV parser not loaded', 'warn');

  Papa.parse(file, {
    header: false,
    skipEmptyLines: true,
    complete: (results) => {
      const rows = results.data || [];
      if (!rows.length) return notify('CSV file is empty', 'warn');
      parsedCsvHeaders = rows[0].map((h, i) => h || `Column ${i + 1}`);
      parsedCsvRows = rows.slice(1);

      const mapCard = document.getElementById('mappingCard');
      if (mapCard) mapCard.classList.remove('hidden');

      populateImportSelects();
      renderCsvPreview();
    },
    error: (err) => {
      console.error(err);
      notify('Failed to parse CSV', 'warn');
    }
  });
};

function populateImportSelects() {
  const selects = ['mapDate', 'mapDesc', 'mapAmount', 'mapAmount2'];
  selects.forEach(id => {
    const sel = document.getElementById(id);
    if (!sel) return;
    const keepFirst = id === 'mapAmount2' ? '<option value="">-- None --</option>' : '';
    sel.innerHTML = keepFirst + parsedCsvHeaders.map((h, i) => `<option value="${i}">${esc(h)}</option>`).join('');
  });
  // Smart defaults
  parsedCsvHeaders.forEach((h, i) => {
    const low = String(h).toLowerCase();
    if (/date/.test(low) && document.getElementById('mapDate')) document.getElementById('mapDate').value = i;
    if (/(desc|detail|narr|ref|memo)/.test(low) && document.getElementById('mapDesc')) document.getElementById('mapDesc').value = i;
    if (/(amount|value|total)/.test(low) && document.getElementById('mapAmount')) document.getElementById('mapAmount').value = i;
  });
}

function renderCsvPreview() {
  const head = document.getElementById('previewHead');
  const body = document.getElementById('previewBody');
  if (!head || !body) return;

  head.innerHTML = '<tr>' + parsedCsvHeaders.map(h => `<th>${esc(h)}</th>`).join('') + '</tr>';
  body.innerHTML = parsedCsvRows.slice(0, 15).map(row =>
    '<tr>' + parsedCsvHeaders.map((_, i) => `<td>${esc(row[i] ?? '')}</td>`).join('') + '</tr>'
  ).join('');
}

window.cancelImport = function cancelImport() {
  parsedCsvRows = [];
  parsedCsvHeaders = [];
  const input = document.getElementById('csvFileInput');
  if (input) input.value = '';
  document.getElementById('mappingCard')?.classList.add('hidden');
};

window.processImport = function processImport() {
  if (!parsedCsvRows.length) return notify('No rows to import', 'warn');
  const dIdx = Number(document.getElementById('mapDate')?.value);
  const descIdx = Number(document.getElementById('mapDesc')?.value);
  const amtIdx = Number(document.getElementById('mapAmount')?.value);
  const amt2Idx = document.getElementById('mapAmount2')?.value;
  const mode = document.getElementById('mapType')?.value || 'auto';

  let imported = 0;
  parsedCsvRows.forEach(row => {
    const rawDate = row[dIdx];
    const desc = row[descIdx] || 'Imported transaction';
    let amt = parseFloat(String(row[amtIdx] ?? '').replace(/[^0-9.-]/g, ''));
    if (isNaN(amt)) return;
    if (amt2Idx !== '' && amt === 0) {
      amt = parseFloat(String(row[Number(amt2Idx)] ?? '').replace(/[^0-9.-]/g, '')) || 0;
    }

    const dateStr = normalizeDate(rawDate);
    const isIncome = mode === 'income' || (mode === 'auto' && amt > 0);
    const amount = Math.abs(amt);

    if (isIncome) {
      state.incomes.push({
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
        date: dateStr,
        desc,
        category: 'Sales',
        amount,
        method: 'EFT'
      });
    } else {
      state.expenses.push({
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
        date: dateStr,
        desc,
        category: 'General',
        amount,
        method: 'EFT'
      });
    }
    imported++;
  });

  persistState();
  saveRemoteData();
  cancelImport();
  refreshUI();
  notify(`Imported ${imported} transaction(s)`, 'ok');
};

function normalizeDate(val) {
  if (!val) return todayISO();
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  if (!isNaN(d.getTime())) return iso(d);
  return todayISO();
}

// ---------------------------------------------------------------------
// 10. Export helpers (CSV / JSON)
// ---------------------------------------------------------------------
function downloadFile(filename, content, mime = 'text/plain') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function toCsv(rows) {
  return rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
}

// ---------------------------------------------------------------------
// 11. Period & Tracking controls
// ---------------------------------------------------------------------
function bindPeriodControls() {
  const preset = document.getElementById('periodPreset');
  const fromEl = document.getElementById('periodFrom');
  const toEl = document.getElementById('periodTo');

  if (preset) {
    preset.addEventListener('change', () => {
      const val = preset.value;
      if (val === 'custom') return;
      state.periodPreset = val;
      syncPeriodInputs();
      refreshUI();
    });
  }

  [fromEl, toEl].forEach(el => {
    if (el) {
      el.addEventListener('change', () => {
        if (preset) preset.value = 'custom';
        refreshUI();
      });
    }
  });

  const granSeg = document.getElementById('granSeg');
  if (granSeg) {
    granSeg.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-gran]');
      if (!btn) return;
      granSeg.querySelectorAll('button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      setTrackGran(btn.dataset.gran);
    });
  }
}

// ---------------------------------------------------------------------
// 12. Theme controls
// ---------------------------------------------------------------------
function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === 'dark') root.setAttribute('data-theme', 'dark');
  else if (theme === 'light') root.setAttribute('data-theme', 'light');
  else {
    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    root.setAttribute('data-theme', prefersDark ? 'dark' : 'light');
  }
  localStorage.setItem('viewport_theme', theme);
}

function bindThemeControls() {
  const saved = localStorage.getItem('viewport_theme') || 'system';
  applyTheme(saved);

  const toggle = document.getElementById('themeToggle');
  if (toggle) {
    toggle.addEventListener('click', () => {
      const cur = localStorage.getItem('viewport_theme') || 'system';
      const next = cur === 'light' ? 'dark' : cur === 'dark' ? 'system' : 'light';
      applyTheme(next);
    });
  }

  const seg = document.getElementById('themeSeg');
  if (seg) {
    seg.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-theme-set]');
      if (!btn) return;
      applyTheme(btn.dataset.themeSet);
    });
  }
}

// ---------------------------------------------------------------------
// 13. Auth & Landing event bindings
// ---------------------------------------------------------------------
function bindAuthControls() {
  document.querySelectorAll('[data-auth]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const mode = btn.getAttribute('data-auth');
      showAuthScreen(mode === 'signup' ? 'signup' : 'login');
    });
  });

  document.querySelectorAll('[data-goto="landing"]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      showLandingScreen();
    });
  });

  document.querySelectorAll('.pw-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-pw');
      const input = document.getElementById(id);
      if (!input) return;
      input.type = input.type === 'password' ? 'text' : 'password';
    });
  });

  // Mobile burger
  const burger = document.getElementById('lBurger');
  const mobile = document.getElementById('lMobile');
  if (burger && mobile) {
    burger.addEventListener('click', () => mobile.classList.toggle('open'));
  }

  // Forgot password
  const forgot = document.getElementById('forgotLink');
  if (forgot) {
    forgot.addEventListener('click', async (e) => {
      e.preventDefault();
      const email = document.getElementById('lgEmail')?.value?.trim();
      if (!email) return showAuthAlert('Enter your email address first.');
      if (!supabaseClient) return showAuthAlert('Supabase not configured.');
      try {
        await supabaseClient.auth.resetPasswordForEmail(email);
        showAuthAlert('Password reset email sent.', '✅');
      } catch (err) {
        showAuthAlert(err.message || 'Could not send reset email.');
      }
    });
  }

  // Login form
  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      showAuthAlert('');
      const email = document.getElementById('lgEmail')?.value?.trim();
      const pw = document.getElementById('lgPw')?.value;
      if (!email || !pw) return showAuthAlert('Please enter email and password.');
      if (!supabaseClient) return showAuthAlert('Supabase client is not configured.');

      try {
        const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password: pw });
        if (error) return showAuthAlert(error.message);
        await handleAuthChange('SIGNED_IN', data.session);
      } catch (err) {
        showAuthAlert(err.message || 'Login failed.');
      }
    });
  }

  // Signup form
  const signupForm = document.getElementById('signupForm');
  if (signupForm) {
    signupForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      showAuthAlert('');
      const name = document.getElementById('suName')?.value?.trim();
      const biz = document.getElementById('suBiz')?.value?.trim();
      const orgType = document.getElementById('suOrgType')?.value || 'company';
      const email = document.getElementById('suEmail')?.value?.trim();
      const pw = document.getElementById('suPw')?.value;
      const pw2 = document.getElementById('suPw2')?.value;
      const terms = signupForm.querySelector('input[name="terms"]')?.checked;

      if (!name || !biz || !email || !pw) return showAuthAlert('Please complete all required fields.');
      if (pw.length < 8) return showAuthAlert('Password must be at least 8 characters.');
      if (pw !== pw2) return showAuthAlert('Passwords do not match.');
      if (!terms) {
        const err = document.getElementById('suTermsErr');
        if (err) err.style.display = 'block';
        return;
      }
      if (!supabaseClient) return showAuthAlert('Supabase client is not configured.');

      try {
        const { data, error } = await supabaseClient.auth.signUp({
          email,
          password: pw,
          options: { data: { full_name: name, org_name: biz, org_type: orgType } }
        });
        if (error) return showAuthAlert(error.message);

        // Initialize company state
        state.company.name = biz;
        state.company.orgType = orgType;
        persistState();

        if (data.session) {
          await handleAuthChange('SIGNED_IN', data.session);
        } else {
          showAuthAlert('Account created. Check your email to confirm, then log in.', '✅');
          switchAuthForm('login');
        }
      } catch (err) {
        showAuthAlert(err.message || 'Signup failed.');
      }
    });
  }
}

// ---------------------------------------------------------------------
// 14. App navigation, forms, inline editing, deletes
// ---------------------------------------------------------------------
function bindAppControls() {
  // Tabs
  const tabs = document.getElementById('tabs');
  if (tabs) {
    tabs.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-view]');
      if (!btn) return;
      const view = btn.dataset.view;
      tabs.querySelectorAll('button').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
      const target = document.getElementById('view-' + view);
      if (target) target.classList.add('active');
    });
  }

  // Logout button
  document.getElementById('btnLogout')?.addEventListener('click', () => window.logout());

  // Print report button
  document.getElementById('btnPrint')?.addEventListener('click', () => {
    try { printAfsPack(); } catch (e) { window.print(); }
  });

  // Global data-print buttons
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-print]');
    if (!btn) return;
    const what = btn.dataset.print;
    if (what === 'income-statement') printIncomeStatement();
    else if (what === 'balance-sheet') printBalanceSheet();
    else if (what === 'cash-flow') printCashFlow();
    else if (what === 'afs') printAfsPack();
    else if (what === 'vat201') printVat201();
    else if (what === 'emp201') printEmp201();
    else if (what === 'irp6') printIrp6();
    else if (what === 'uif') printUifDeclaration();
    else if (what === 'roe') printRoe();
  });

  // Invoice / Quote print buttons
  document.addEventListener('click', (e) => {
    const invBtn = e.target.closest('[data-print-inv]');
    if (invBtn) return printInvoice(invBtn.dataset.printInv);
    const qtBtn = e.target.closest('[data-print-quote]');
    if (qtBtn) return printQuote(qtBtn.dataset.printQuote);
    const payBtn = e.target.closest('[data-print-payslip]');
    if (payBtn) return printPayslips(payBtn.dataset.printPayslip);
    const fileBtn = e.target.closest('[data-filing-print]');
    if (fileBtn) {
      const f = (state.filings || []).find(x => x.id === fileBtn.dataset.filingPrint);
      if (f) printFilingWorksheet(f);
    }
  });

  // Delete buttons
  document.addEventListener('click', (e) => {
    const del = e.target.closest('[data-del-income],[data-del-expense],[data-del-inv],[data-del-quote],[data-del-bill],[data-del-product],[data-del-emp],[data-del-asset],[data-del-partner],[data-del-supplier],[data-del-drawing],[data-filing-del]');
    if (!del) return;
    const d = del.dataset;
    if (d.delIncome) state.incomes = state.incomes.filter(x => x.id !== d.delIncome);
    else if (d.delExpense) state.expenses = state.expenses.filter(x => x.id !== d.delExpense);
    else if (d.delInv) state.invoices = state.invoices.filter(x => x.id !== d.delInv);
    else if (d.delQuote) state.quotes = state.quotes.filter(x => x.id !== d.delQuote);
    else if (d.delBill) state.bills = state.bills.filter(x => x.id !== d.delBill);
    else if (d.delProduct) state.products = state.products.filter(x => x.id !== d.delProduct);
    else if (d.delEmp) state.employees = state.employees.filter(x => x.id !== d.delEmp);
    else if (d.delAsset) state.assets = state.assets.filter(x => x.id !== d.delAsset);
    else if (d.delPartner) state.partners = state.partners.filter(x => x.id !== d.delPartner);
    else if (d.delSupplier) state.suppliers = state.suppliers.filter(x => x.id !== d.delSupplier);
    else if (d.delDrawing) state.drawings = state.drawings.filter(x => x.id !== d.delDrawing);
    else if (d.filingDel) state.filings = state.filings.filter(x => x.id !== d.filingDel);
    persistState(); saveRemoteData(); refreshUI();
  });

  // Mark paid buttons
  document.addEventListener('click', (e) => {
    const paid = e.target.closest('[data-paid-inv],[data-paid-bill],[data-filing-pay]');
    if (!paid) return;
    if (paid.dataset.paidInv) {
      const x = state.invoices.find(i => i.id === paid.dataset.paidInv);
      if (x) x.paid = true;
    } else if (paid.dataset.paidBill) {
      const x = state.bills.find(i => i.id === paid.dataset.paidBill);
      if (x) x.paid = true;
    } else if (paid.dataset.filingPay) {
      const x = state.filings.find(i => i.id === paid.dataset.filingPay);
      if (x) { x.status = 'paid'; x.paid = true; }
    }
    persistState(); saveRemoteData(); refreshUI();
  });

  // Generic form submit handlers
  bindForm('formIncome', (fd) => {
    state.incomes.push({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      date: fd.get('date') || todayISO(),
      desc: fd.get('desc') || '',
      category: fd.get('category') || 'Sales',
      amount: num(fd.get('amount')),
      vatCode: fd.get('vatCode') || 'std',
      method: fd.get('method') || 'EFT'
    });
  });

  bindForm('formExpense', (fd) => {
    state.expenses.push({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      date: fd.get('date') || todayISO(),
      desc: fd.get('desc') || '',
      category: fd.get('category') || 'General',
      amount: num(fd.get('amount')),
      vatCode: fd.get('vatCode') || 'std',
      method: fd.get('method') || 'EFT'
    });
  });

  bindForm('formInvoice', (fd) => {
    state.invoices.push({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      invNo: fd.get('invNo') || 'INV-001',
      client: fd.get('client') || '',
      date: fd.get('date') || todayISO(),
      dueDate: fd.get('dueDate') || todayISO(),
      amount: num(fd.get('amount')),
      paid: false
    });
  });

  bindForm('formQuote', (fd) => {
    state.quotes.push({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      quoteNo: fd.get('quoteNo') || 'QT-001',
      client: fd.get('client') || '',
      date: fd.get('date') || todayISO(),
      dueDate: fd.get('dueDate') || todayISO(),
      amount: num(fd.get('amount')),
      status: 'open'
    });
  });

  bindForm('formBill', (fd) => {
    state.bills.push({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      billNo: fd.get('billNo') || 'BILL-001',
      supplier: fd.get('supplier') || '',
      category: fd.get('category') || 'General',
      date: fd.get('date') || todayISO(),
      dueDate: fd.get('dueDate') || todayISO(),
      amount: num(fd.get('amount')),
      paid: false
    });
  });

  bindForm('formAsset', (fd) => {
    state.assets.push({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      name: fd.get('name') || 'Asset',
      category: fd.get('category') || 'Equipment',
      date: fd.get('date') || todayISO(),
      cost: num(fd.get('cost')),
      life: num(fd.get('life')) || 5,
      salvage: num(fd.get('salvage')) || 0
    });
  });

  bindForm('formInvite', (fd) => {
    const email = fd.get('email');
    const role = fd.get('role') || 'editor';
    const note = fd.get('note') || '';
    if (!email) return;
    state.team = state.team || [];
    state.team.push({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      email,
      role,
      status: 'invited',
      note,
      invitedAt: todayISO()
    });
  });

  // Add buttons for sheets
  document.getElementById('btnAddProduct')?.addEventListener('click', () => {
    state.products.push({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      name: 'New Product', sku: '', qty: 0, cost: 0, price: 0
    });
    persistState(); refreshUI();
  });

  document.getElementById('btnAddEmp')?.addEventListener('click', () => {
    state.employees.push({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      name: 'New Employee', idNo: '', role: '', gross: 0, isDirector: false
    });
    persistState(); refreshUI();
  });

  document.getElementById('btnAddPartner')?.addEventListener('click', () => {
    state.partners.push({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      name: 'New Partner', share: 0, contribution: 0, agreement: ''
    });
    persistState(); refreshUI();
  });

  document.getElementById('btnAddDrawing')?.addEventListener('click', () => {
    state.drawings.push({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      date: todayISO(), partner: '', desc: '', amount: 0
    });
    persistState(); refreshUI();
  });

  document.getElementById('btnAddSupplier')?.addEventListener('click', () => {
    state.suppliers.push({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      name: 'New Supplier', category: '', contact: '', terms: ''
    });
    persistState(); refreshUI();
  });

  document.getElementById('btnAddFiling')?.addEventListener('click', () => {
    state.filings = state.filings || [];
    state.filings.push({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      type: 'VAT201', period: '', dueDate: todayISO(), amount: 0, status: 'due'
    });
    persistState(); refreshUI();
  });

  // AFS print button
  document.getElementById('btnPrintAfs')?.addEventListener('click', () => printAfsPack());

  // Export buttons
  document.getElementById('btnExportPartners')?.addEventListener('click', () => {
    const rows = [['Name', 'Share %', 'Contribution', 'Agreement'], ...(state.partners || []).map(p => [p.name, p.share, p.contribution, p.agreement])];
    downloadFile('partners.csv', toCsv(rows), 'text/csv');
  });
  document.getElementById('btnExportSuppliers')?.addEventListener('click', () => {
    const rows = [['Name', 'Category', 'Contact', 'Terms'], ...(state.suppliers || []).map(s => [s.name, s.category, s.contact, s.terms])];
    downloadFile('suppliers.csv', toCsv(rows), 'text/csv');
  });
  document.getElementById('btnExportAll')?.addEventListener('click', () => {
    downloadFile('viewport_workbook.json', JSON.stringify(state, null, 2), 'application/json');
  });

  // Inline editable inputs delegation
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (!el.dataset) return;
    const tr = el.closest('tr');
    if (!tr) return;

    if (el.dataset.pfield) {
      const p = state.products.find(x => x.id === tr.dataset.pid);
      if (p) p[el.dataset.pfield] = el.type === 'number' ? num(el.value) : el.value;
    } else if (el.dataset.efield) {
      const emp = state.employees.find(x => x.id === tr.dataset.eid);
      if (emp) emp[el.dataset.efield] = el.type === 'checkbox' ? el.checked : (el.type === 'number' ? num(el.value) : el.value);
    } else if (el.dataset.asfield) {
      const a = state.assets.find(x => x.id === tr.dataset.asid);
      if (a) a[el.dataset.asfield] = el.type === 'number' ? num(el.value) : el.value;
    } else if (el.dataset.ptfield) {
      const p = state.partners.find(x => x.id === tr.dataset.ptid);
      if (p) p[el.dataset.ptfield] = el.type === 'number' ? num(el.value) : el.value;
    } else if (el.dataset.spfield) {
      const s = state.suppliers.find(x => x.id === tr.dataset.spid);
      if (s) s[el.dataset.spfield] = el.value;
    } else if (el.dataset.drwfield) {
      const d = state.drawings.find(x => x.id === tr.dataset.drwid);
      if (d) d[el.dataset.drwfield] = el.type === 'number' ? num(el.value) : el.value;
    } else {
      return;
    }
    persistState(); saveRemoteData(); refreshUI();
  });

  // Settings data-setting inputs
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (!el.dataset || !el.dataset.setting) return;
    const path = el.dataset.setting.split('.');
    if (path.length === 2) {
      state[path[0]] = state[path[0]] || {};
      if (el.type === 'checkbox') state[path[0]][path[1]] = el.checked;
      else if (el.type === 'number') state[path[0]][path[1]] = num(el.value);
      else state[path[0]][path[1]] = el.value;
      persistState(); saveRemoteData(); refreshUI();
    }
  });

  // Clear / demo buttons
  document.getElementById('btnClear')?.addEventListener('click', () => {
    if (!confirm('Clear all local data? This cannot be undone.')) return;
    localStorage.removeItem(stateStorageKey());
    localStorage.removeItem(`${BASE_STATE_KEY}_local`);
    location.reload();
  });

  document.getElementById('btnDemo')?.addEventListener('click', () => {
    enterDemoWorkspace();
  });
}

function bindForm(id, handler) {
  const form = document.getElementById(id);
  if (!form) return;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    handler(fd);
    persistState();
    saveRemoteData();
    refreshUI();
    notify('Saved', 'ok');
    form.reset();
  });
}

// ---------------------------------------------------------------------
// 15. Live clock & footer
// ---------------------------------------------------------------------
function startClock() {
  const el = document.getElementById('liveClock');
  if (!el) return;
  const tick = () => {
    const now = new Date();
    el.innerHTML = `<span>${now.toLocaleTimeString('en-GB')}</span><span>${now.toLocaleDateString('en-GB')}</span>`;
  };
  tick();
  setInterval(tick, 1000);
}

function setFootYear() {
  const y = document.getElementById('footYear');
  if (y) y.textContent = String(new Date().getFullYear());
}

// ---------------------------------------------------------------------
// 16. Main Init
// ---------------------------------------------------------------------
async function init() {
  try {
    ensureStateShape();
    loadLocalState();
    startClock();
    setFootYear();
    bindPeriodControls();
    bindThemeControls();
    bindAuthControls();
    bindAppControls();

    if (!supabaseClient || !supabaseClient.auth) {
      console.warn('[init] Supabase client missing — running in local mode.');
      showLandingScreen();
      return;
    }

    // Register auth listener synchronously, defer async work (prevents v2 lock deadlock)
    supabaseClient.auth.onAuthStateChange((event, session) => {
      setTimeout(() => {
        handleAuthChange(event, session);
      }, 0);
    });

    // Race getSession with a timeout so boot can never hang forever
    const sessionResult = await Promise.race([
      supabaseClient.auth.getSession().then(r => r).catch(e => ({ error: e })),
      new Promise(res => setTimeout(() => res({ timeout: true }), 3500))
    ]);

    if (sessionResult && sessionResult.data && sessionResult.data.session) {
      await handleAuthChange('INITIAL_SESSION', sessionResult.data.session);
    } else {
      // Check local demo mode or landing
      const isLocalDemo = localStorage.getItem('viewport_demo_mode') === '1';
      if (isLocalDemo) {
        showAppScreen();
        renderAll();
      } else {
        showLandingScreen();
      }
    }
  } catch (err) {
    console.error('[init] failed:', err);
    showLandingScreen();
  } finally {
    hideBoot();
  }
}

// Run on DOM ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
