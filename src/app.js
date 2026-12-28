// =====================================================================
// app.js — Boot sequence, auth, Supabase sync, routing & ALL UI handlers
// =====================================================================
import {
  $, esc, fmtDate, iso, parseISO, todayISO, num, MONTHS, startOfWeek, isoWeekNum,
  getPeriodRange, syncPeriodInputs, showBanner, toast
} from './utils.js';
import { state } from './state.js';
import * as configMod from './config.js';
import * as persistenceMod from './persistence.js';
import * as runtimeMod from './runtime.js';
// Import the supabase client you already created
import { supabase } from './config.js';

async function createYocoCheckout() {
  const { data, error } = await supabase.functions.invoke('yoco-create-checkout', {
    body: { 
      // Add any data your function expects here
      // e.g., reference: 'your-reference-id', amount: 4850 
    }
  });

  if (error) {
    console.error('Error calling function:', error);
    return;
  }

  // Use the response data (which should contain the Yoco payment link)
  console.log(data);
}

createYocoCheckout();
import {
  money, money0, getTerm, totalsForRange, cashUpTo, computePenalty, filingStatus,
  penaltyExposure, FILING_TYPES, computeVat201, computeEmp201, computeIrp6, computeUif, computeRoe,
  computeIncomeStatement, computeBalanceSheet, computeCashFlow, calcPayroll, assetDepreciation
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

// 1. Resolve initialized Supabase client
function resolveSupabaseClient() {
  const candidates = [configMod.supabase, configMod.sb, configMod.db, configMod.client, configMod.default];
  for (const c of candidates) {
    if (c && c.auth && typeof c.from === 'function') return c;
  }
  const url = configMod.SUPABASE_URL || configMod.supabaseUrl || window.SUPABASE_URL;
  const key = configMod.SUPABASE_ANON_KEY || configMod.supabaseAnonKey || window.SUPABASE_ANON_KEY;
  if (url && key && window.supabase && typeof window.supabase.createClient === 'function') {
    return window.supabase.createClient(url, key);
  }
  return null;
}
const supabaseClient = resolveSupabaseClient();
window.__sb = supabaseClient;

// 2. Screen switching
let paymentWatchTimer = null;

function hideBoot() {
  const boot = document.getElementById('boot');
  if (boot) boot.style.display = 'none';
}

function stopPaymentWatcher() {
  if (paymentWatchTimer) {
    clearInterval(paymentWatchTimer);
    paymentWatchTimer = null;
  }
}

function showAuthScreen(mode = 'login') {
  hideBoot();
  stopPaymentWatcher();
  const site = document.getElementById('site'), landing = document.getElementById('landing');
  const auth = document.getElementById('auth'), app = document.getElementById('app'), payment = document.getElementById('payment-screen');
  if (payment) payment.style.display = 'none';
  if (app) app.style.display = 'none';
  if (site) site.style.display = 'block';
  if (landing) landing.style.display = 'none';
  if (auth) { auth.style.display = 'block'; auth.classList.add('active'); }
  switchAuthForm(mode);
}

function showLandingScreen() {
  hideBoot();
  stopPaymentWatcher();
  const site = document.getElementById('site'), landing = document.getElementById('landing');
  const auth = document.getElementById('auth'), app = document.getElementById('app'), payment = document.getElementById('payment-screen');
  if (payment) payment.style.display = 'none';
  if (app) app.style.display = 'none';
  if (site) site.style.display = 'block';
  if (landing) landing.style.display = 'block';
  if (auth) auth.style.display = 'none';
}

function showAppScreen() {
  hideBoot();
  stopPaymentWatcher();
  const site = document.getElementById('site'), app = document.getElementById('app'), payment = document.getElementById('payment-screen');
  if (site) site.style.display = 'none';
  if (payment) payment.style.display = 'none';
  if (app) app.style.display = 'block';
}

function showPaymentScreen() {
  hideBoot();
  const payment = document.getElementById('payment-screen'), site = document.getElementById('site'), app = document.getElementById('app');
  if (site) site.style.display = 'none';
  if (app) app.style.display = 'none';
  if (payment) payment.style.display = 'flex';
  updatePaymentUI(false, state.subscription);
  startPaymentWatcher(currentUserId());
}

// 3. Helpers
function notify(msg, type = 'ok') {
  try { if (typeof toast === 'function') toast(msg, type); else console.log('[notify]', msg); } catch (_) {}
}

function logActivity(action, details) {
  try {
    if (typeof persistenceMod.recordActivity === 'function') {
      persistenceMod.recordActivity(action, details);
    }
  } catch (e) {
    console.warn('[logActivity]', e);
  }
}

function persistState() {
  try { if (typeof persistenceMod.saveState === 'function') persistenceMod.saveState(); } catch (e) {}
}

function persistProfile() {
  try { if (typeof persistenceMod.saveProfile === 'function') persistenceMod.saveProfile(); } catch (e) {}
}

function refreshUI() {
  try {
    if (typeof runtimeMod.rerender === 'function') runtimeMod.rerender();
    else renderAll();
  } catch (e) { try { renderAll(); } catch (_) {} }
}

// 4. State
const BASE_STATE_KEY = 'viewport_state_v1';
function currentUserId() {
  return (state.ownerId && state.ownerId !== 'local' ? state.ownerId : null)
    || state.user?.id
    || state.authUser?.id
    || null;
}
function stateStorageKey() {
  const uid = currentUserId();
  return uid ? `${BASE_STATE_KEY}_${uid}` : `${BASE_STATE_KEY}_local`;
}

function ensureStateShape() {
  state.company = state.company || {};
  const defaults = {
    name: 'Your Organization', currency: 'R', orgType: 'company', vatRate: 15, incomeTaxRate: 27,
    vatEnabled: false, vatInclusive: false, sbcEnabled: false, openingCash: 0, openingRetainedEarnings: 0,
    inventory: 0, tradeReceivables: 0, tradePayables: 0, longTermLoans: 0, deferredTax: 0, otherNonCurrentAssets: 0
  };
  for (const [k, v] of Object.entries(defaults)) {
    if (state.company[k] === undefined) state.company[k] = v;
  }
  for (const k of [
    'incomes','expenses','invoices','quotes','bills','products','employees',
    'assets','partners','suppliers','drawings','filings','audit','team'
  ]) {
    if (!Array.isArray(state[k])) state[k] = [];
  }
}

function loadLocalState() {
  ensureStateShape();
  try {
    for (const k of [stateStorageKey(), `${BASE_STATE_KEY}_local`, BASE_STATE_KEY]) {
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
  } catch (e) {}
}

// 5. Payment & subscription helpers
function addMonthsToDate(dateInput, months) {
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return null;
  d.setMonth(d.getMonth() + months);
  return d;
}

function normalizeSubscription(sub) {
  if (!sub) return null;
  const start = sub.start_date || sub.start || null;
  const end = sub.end_date || sub.end || null;
  const status = String(sub.status || '').toLowerCase();
  return Object.assign({}, sub, {
    plan: sub.plan || 'annual',
    amount: Number(sub.amount ?? configMod.PLAN_PRICE ?? 4850),
    status,
    start,
    end,
    start_date: start,
    end_date: end,
    reference: sub.reference || ''
  });
}

function isSubscriptionActive(sub) {
  const s = normalizeSubscription(sub);
  if (!s) return false;
  const activeStatus = ['active', 'paid', 'trialing'].includes(s.status);
  if (!activeStatus) return false;
  if (s.end) {
    const endTime = new Date(s.end.length <= 10 ? s.end + 'T23:59:59' : s.end).getTime();
    if (!isNaN(endTime) && endTime < Date.now()) return false;
  }
  return true;
}

function computeDaysLeft(endDateStr) {
  if (!endDateStr) return null;
  const endTime = new Date(endDateStr.length <= 10 ? endDateStr + 'T23:59:59' : endDateStr).getTime();
  if (isNaN(endTime)) return null;
  return Math.max(0, Math.ceil((endTime - Date.now()) / 86400000));
}

function updatePaymentUI(active, sub) {
  const s = normalizeSubscription(sub);
  const daysLeft = s?.end ? computeDaysLeft(s.end) : null;
  const badge = document.getElementById('planBadge');
  if (badge) {
    if (active) badge.textContent = daysLeft != null ? `Active · ${daysLeft}d left` : 'Active';
    else if (s?.status === 'expired') badge.textContent = 'Expired';
    else badge.textContent = 'Pending';
  }

  const statusEl = document.getElementById('paymentStatusText');
  if (statusEl) {
    if (active) {
      statusEl.textContent = 'Payment confirmed — unlocking your workspace…';
    } else if (s?.status === 'expired') {
      statusEl.textContent = `Your 12-month access expired${s.end ? ' on ' + s.end : ''}. Please renew to continue.`;
    } else {
      statusEl.textContent = 'Complete your once-off payment of R 4 850 with Yoco. After paying, return here — we check automatically every 10 seconds, or click "Check payment status".';
    }
  }
}

async function refreshSubscriptionStatus(userId, opts = {}) {
  const { silent = false, createIfMissing = false } = opts;
  if (!supabaseClient || !userId) {
    return { active: false, subscription: state.subscription || null };
  }
  try {
    const { data: subs, error } = await supabaseClient
      .from('subscriptions')
      .select('*')
      .eq('user_id', userId)
      .limit(1);
    if (error) throw error;

    let sub = Array.isArray(subs) && subs.length ? subs[0] : null;

    if (!sub && createIfMissing) {
      const { data: inserted, error: insErr } = await supabaseClient
        .from('subscriptions')
        .insert({
          user_id: userId,
          plan: 'annual',
          amount: configMod.PLAN_PRICE || 4850,
          status: 'pending'
        })
        .select('*')
        .maybeSingle();
      if (insErr) {
        console.warn('[subscription insert]', insErr);
        if (!silent) notify('Could not initialise subscription: ' + insErr.message, 'warn');
      } else {
        sub = inserted;
      }
    }

    state.subscription = normalizeSubscription(sub);
    const active = isSubscriptionActive(sub);
    const rawStatus = String(sub?.status || '').toLowerCase();
    state.paymentStatus = active ? 'paid' : (rawStatus === 'expired' ? 'expired' : 'pending');
    updatePaymentUI(active, state.subscription);
    return { active, subscription: state.subscription, raw: sub };
  } catch (err) {
    console.error('[refreshSubscriptionStatus]', err);
    if (!silent) notify('Could not check payment status: ' + err.message, 'warn');
    return { active: false, subscription: state.subscription || null, error: err };
  }
}

function startPaymentWatcher(userId) {
  stopPaymentWatcher();
  if (!userId) return;

  const check = async () => {
    const payment = document.getElementById('payment-screen');
    if (!payment || payment.style.display === 'none' || payment.style.display === '') return;
    const { active } = await refreshSubscriptionStatus(userId, { silent: true });
    if (active) {
      stopPaymentWatcher();
      notify('Payment confirmed — welcome aboard!', 'ok');
      showAppScreen();
      renderAll();
    }
  };

  paymentWatchTimer = setInterval(check, 10000);
  setTimeout(check, 1200);
}

window.checkPaymentStatusNow = async function checkPaymentStatusNow() {
  const uid = currentUserId();
  if (!uid) return notify('Please log in again.', 'warn');
  notify('Checking payment status…', 'ok');
  const { active, error } = await refreshSubscriptionStatus(uid, { silent: false });
  if (active) {
    stopPaymentWatcher();
    notify('Payment confirmed — unlocking workspace.', 'ok');
    showAppScreen();
    renderAll();
  } else if (!error) {
    notify('Payment not confirmed yet. If you just paid, wait a moment and try again.', 'warn');
  }
};

window.verifyPaymentReference = async function verifyPaymentReference() {
  const uid = currentUserId();
  const refEl = document.getElementById('paymentReferenceInput');
  const reference = (refEl?.value || '').trim();
  if (!uid) return notify('Please log in again.', 'warn');
  if (!reference) return notify('Enter your Yoco payment reference or receipt number.', 'warn');

  const endpoint = configMod.PAYMENT_VERIFY_ENDPOINT;
  try {
    if (endpoint) {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          user_id: uid,
          email: state.user?.email || '',
          reference,
          orgName: state.company?.name || ''
        })
      });
      const text = await res.text();
      let data = {};
      try { data = JSON.parse(text); } catch (_) {}
      if (!res.ok || data.result === 'error') throw new Error(data.error || ('HTTP ' + res.status));
      notify('Reference submitted for verification.', 'ok');
    } else if (supabaseClient) {
      const { error } = await supabaseClient.rpc('verify_payment_reference', {
        p_user_id: uid,
        p_reference: reference
      });
      if (error) throw error;
      notify('Reference verified.', 'ok');
    }

    await refreshSubscriptionStatus(uid, { silent: false });
    if (state.paymentStatus === 'paid') {
      stopPaymentWatcher();
      showAppScreen();
      renderAll();
    } else {
      notify('Reference recorded, but payment is not active yet. Please wait for confirmation.', 'warn');
    }
  } catch (err) {
    console.error('[verifyPaymentReference]', err);
    notify('Verification failed: ' + err.message, 'warn');
  }
};

// 6. Remote sync
const DATA_KEYS = [
  'incomes','expenses','assets','invoices','quotes','bills',
  'products','employees','partners','suppliers','drawings',
  'filings','audit','team'
];

function buildSnapshot() {
  return {
    company: state.company || {},
    incomes: state.incomes || [],
    expenses: state.expenses || [],
    assets: state.assets || [],
    invoices: state.invoices || [],
    quotes: state.quotes || [],
    bills: state.bills || [],
    products: state.products || [],
    employees: state.employees || [],
    partners: state.partners || [],
    suppliers: state.suppliers || [],
    drawings: state.drawings || [],
    filings: state.filings || [],
    audit: state.audit || [],
    team: state.team || []
  };
}

async function loadRemoteData(userId) {
  if (!supabaseClient || !userId) return;
  try {
    const { data: profile } = await supabaseClient.from('profiles').select('*').eq('id', userId).maybeSingle();
    if (profile) {
      state.profile = profile;
      if (profile.full_name) {
        state.user = Object.assign({}, state.user || {}, { name: profile.full_name, email: profile.email });
      }
    }

    const { data: fin } = await supabaseClient.from('financial_data').select('*').eq('user_id', userId).maybeSingle();
    if (fin) {
      const json = (fin.data && typeof fin.data === 'object') ? fin.data : {};
      if (json.company) {
        state.company = Object.assign({}, state.company, json.company);
      }
      for (const key of DATA_KEYS) {
        if (Array.isArray(json[key])) state[key] = json[key];
        else if (Array.isArray(fin[key])) state[key] = fin[key];
      }
      ensureStateShape();
    }

    const { data: members } = await supabaseClient.from('workspace_members').select('*').limit(50);
    if (Array.isArray(members) && members.length) {
      const merged = [...(state.team || [])];
      for (const m of members) {
        const exists = merged.some(x =>
          (x.id && m.id && x.id === m.id) ||
          (x.email && m.email && x.email.toLowerCase() === m.email.toLowerCase())
        );
        if (!exists) merged.push(m);
      }
      state.team = merged;
    }
  } catch (err) {
    console.warn('[loadRemoteData]', err);
  }
}

async function saveRemoteData() {
  if (!supabaseClient) {
    console.warn('[save] no supabase client');
    return;
  }
  const uid = currentUserId();
  if (!uid) {
    console.warn('[save] no authenticated user — skipping cloud save');
    return;
  }

  const snapshot = buildSnapshot();
  const flat = {
    incomes: snapshot.incomes,
    expenses: snapshot.expenses,
    assets: snapshot.assets,
    invoices: snapshot.invoices,
    quotes: snapshot.quotes,
    bills: snapshot.bills,
    products: snapshot.products,
    employees: snapshot.employees,
    partners: snapshot.partners,
    suppliers: snapshot.suppliers,
    drawings: snapshot.drawings,
    filings: snapshot.filings,
    audit: snapshot.audit
  };

  const fullPayload = Object.assign({
    user_id: uid,
    data: snapshot,
    updated_at: new Date().toISOString()
  }, flat);

  const dataOnlyPayload = {
    user_id: uid,
    data: snapshot,
    updated_at: new Date().toISOString()
  };

  try {
    let { error } = await supabaseClient
      .from('financial_data')
      .upsert(fullPayload, { onConflict: 'user_id' });

    if (error && (error.code === 'PGRST204' || /column/i.test(error.message || ''))) {
      const retry = await supabaseClient
        .from('financial_data')
        .upsert(dataOnlyPayload, { onConflict: 'user_id' });
      error = retry.error;
    }

    if (error) {
      console.error('[save] failed:', error);
      notify('Cloud save failed: ' + error.message, 'warn');
    } else {
      console.log('[save] successful');
    }
  } catch (err) {
    console.error('[save] failed:', err);
    notify('Cloud save failed: ' + err.message, 'warn');
  }
}

// 7. Auth
function switchAuthForm(mode) {
  const loginForm = document.getElementById('loginForm'), signupForm = document.getElementById('signupForm');
  const authTitle = document.getElementById('authTitle'), authSub = document.getElementById('authSub');
  if (mode === 'signup') {
    loginForm?.classList.add('hidden'); signupForm?.classList.remove('hidden');
    if (authTitle) authTitle.textContent = 'Create your account';
    if (authSub) authSub.textContent = 'Get 12 months of full access.';
  } else {
    signupForm?.classList.add('hidden'); loginForm?.classList.remove('hidden');
    if (authTitle) authTitle.textContent = 'Welcome back';
    if (authSub) authSub.textContent = 'Log in to your Accounting Tool workspace.';
  }
}

function showAuthAlert(message, icon = '⚠️') {
  const box = document.getElementById('authAlert'), ic = document.getElementById('authAlertIcon'), tx = document.getElementById('authAlertText');
  if (ic) ic.textContent = icon;
  if (tx) tx.textContent = message || '';
  if (box) box.style.display = message ? 'flex' : 'none';
}

function updateUserChip() {
  const name = state.user?.name || state.profile?.full_name || state.user?.email || 'User';
  const elName = document.getElementById('userName'), elAvatar = document.getElementById('userAvatar');
  if (elName) elName.textContent = name;
  if (elAvatar) elAvatar.textContent = name.trim().split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase() || 'U';

  const profName = document.getElementById('profName');
  const profEmail = document.getElementById('profEmail');
  if (profName) profName.value = state.user?.name || '';
  if (profEmail) profEmail.value = state.user?.email || '';
}

// 8. Auth change handler
async function handleAuthChange(event, session) {
  try {
    if (!session || !session.user) {
      state.user = null;
      showLandingScreen();
      return;
    }
    const u = session.user;
    state.user = {
      id: u.id,
      email: u.email,
      name: u.user_metadata?.full_name || u.user_metadata?.name || u.email
    };
    if (!state.ownerId || state.ownerId === 'local') {
      state.ownerId = u.id;
    }

    loadLocalState();
    await loadRemoteData(u.id);

    const subStatus = await refreshSubscriptionStatus(u.id, { createIfMissing: true });

    updateUserChip();

    const isPaid = subStatus.active;
    const isLocalDemo = localStorage.getItem('viewport_demo_mode') === '1';

    if (!isPaid && !isLocalDemo) {
      showPaymentScreen();
    } else {
      showAppScreen();
      renderAll();
    }
  } catch (err) {
    console.error('[auth] failed:', err);
    showLandingScreen();
  } finally {
    hideBoot();
  }
}

// 9. Globals
window.logout = async function logout() {
  stopPaymentWatcher();
  try { await supabaseClient?.auth?.signOut(); } catch (_) {}
  state.user = null;
  state.ownerId = null;
  localStorage.removeItem('viewport_demo_mode');
  localStorage.removeItem('viewport_payment_started_at');
  localStorage.removeItem('viewport_payment_user_id');
  showLandingScreen();
};

window.enterDemoWorkspace = function enterDemoWorkspace() {
  stopPaymentWatcher();
  localStorage.setItem('viewport_demo_mode', '1');
  state.ownerId = 'local';
  state.paymentStatus = 'paid';
  state.subscription = normalizeSubscription({
    plan: 'annual',
    amount: configMod.PLAN_PRICE || 4850,
    status: 'active',
    start_date: todayISO(),
    end_date: addMonthsToDate(new Date(), configMod.PLAN_MONTHS || 12)?.toISOString().slice(0, 10),
    reference: 'demo'
  });
  showAppScreen();
  ensureStateShape();
  renderAll();
  notify('Demo workspace activated', 'ok');
};

window.redirectToYoco = function redirectToYoco(event) {
  event?.preventDefault?.();
  const uid = currentUserId();
  const baseLink = configMod.YOCO_PAYMENT_LINK || 'https://pay.yoco.com/your-payment-link';
  const email = state.user?.email || '';

  try {
    localStorage.setItem('viewport_payment_started_at', new Date().toISOString());
    if (uid) localStorage.setItem('viewport_payment_user_id', uid);
  } catch (_) {}

  if (!baseLink || baseLink.includes('your-payment-link')) {
    notify('Yoco payment link is not configured in config.js (YOCO_PAYMENT_LINK).', 'warn');
  }

  let finalUrl = baseLink;
  try {
    const u = new URL(baseLink);
    if (uid) u.searchParams.set('reference', uid);
    if (email) u.searchParams.set('email', email);
    finalUrl = u.toString();
  } catch (_) {}

  window.open(finalUrl, '_blank', 'noopener');
  const statusEl = document.getElementById('paymentStatusText');
  if (statusEl) {
    statusEl.textContent = 'Checkout opened in a new tab. Complete your payment, then return here — access unlocks automatically within ~10 seconds (or click "Check payment status").';
  }
  notify('Opening Yoco checkout…', 'ok');
  startPaymentWatcher(uid);
};

window.printPayslips = (empId) => printPayslips(empId);
window.printVat201 = () => printVat201();
window.printIRP6 = () => printIrp6();

window.updateProfile = async function updateProfile() {
  const name = document.getElementById('profName')?.value?.trim();
  if (state.user) state.user.name = name || state.user.name;
  if (supabaseClient && state.user?.id) {
    try {
      await supabaseClient.from('profiles').upsert({
        id: state.user.id,
        full_name: state.user.name,
        email: state.user.email
      });
    } catch (_) {}
  }
  updateUserChip();
  persistState();
  logActivity('profile_update', 'Updated profile name to ' + (state.user?.name || ''));
  notify('Profile updated', 'ok');
};

window.sendPasswordReset = async function sendPasswordReset() {
  const email = state.user?.email || document.getElementById('profEmail')?.value;
  if (!email || !supabaseClient) return notify('No email available', 'warn');
  try {
    await supabaseClient.auth.resetPasswordForEmail(email);
    notify('Password reset email sent', 'ok');
  } catch (_) {
    notify('Could not send reset email', 'warn');
  }
};

window.clearAuditLog = function clearAuditLog() {
  state.audit = [];
  persistState();
  saveRemoteData();
  renderAuditTableFromState();
  notify('Audit log cleared', 'ok');
};

// 10. CSV Import
let parsedCsvRows = [], parsedCsvHeaders = [];
window.handleCsvUpload = function handleCsvUpload(event) {
  const file = event?.target?.files?.[0];
  if (!file || typeof Papa === 'undefined') return;
  Papa.parse(file, {
    header: false,
    skipEmptyLines: true,
    complete: (results) => {
      const rows = results.data || [];
      if (!rows.length) return notify('CSV empty', 'warn');
      parsedCsvHeaders = rows[0].map((h, i) => h || `Column ${i + 1}`);
      parsedCsvRows = rows.slice(1);
      document.getElementById('mappingCard')?.classList.remove('hidden');
      const selects = ['mapDate', 'mapDesc', 'mapAmount', 'mapAmount2'];
      selects.forEach(id => {
        const sel = document.getElementById(id);
        if (!sel) return;
        sel.innerHTML = (id === 'mapAmount2' ? '<option value="">-- None --</option>' : '')
          + parsedCsvHeaders.map((h, i) => `<option value="${i}">${esc(h)}</option>`).join('');
      });
      parsedCsvHeaders.forEach((h, i) => {
        const low = String(h).toLowerCase();
        if (/date/.test(low)) { const el = document.getElementById('mapDate'); if (el) el.value = i; }
        if (/(desc|detail|narr|ref|memo)/.test(low)) { const el = document.getElementById('mapDesc'); if (el) el.value = i; }
        if (/(amount|value|total)/.test(low)) { const el = document.getElementById('mapAmount'); if (el) el.value = i; }
      });
      const head = document.getElementById('previewHead'), body = document.getElementById('previewBody');
      if (head) head.innerHTML = '<tr>' + parsedCsvHeaders.map(h => `<th>${esc(h)}</th>`).join('') + '</tr>';
      if (body) body.innerHTML = parsedCsvRows.slice(0, 15).map(row =>
        '<tr>' + parsedCsvHeaders.map((_, i) => `<td>${esc(row[i] ?? '')}</td>`).join('') + '</tr>'
      ).join('');
    }
  });
};

window.cancelImport = () => {
  parsedCsvRows = [];
  parsedCsvHeaders = [];
  const i = document.getElementById('csvFileInput');
  if (i) i.value = '';
  document.getElementById('mappingCard')?.classList.add('hidden');
};

window.processImport = () => {
  if (!parsedCsvRows.length) return notify('No rows', 'warn');
  const dIdx = Number(document.getElementById('mapDate')?.value);
  const descIdx = Number(document.getElementById('mapDesc')?.value);
  const amtIdx = Number(document.getElementById('mapAmount')?.value);
  const mode = document.getElementById('mapType')?.value || 'auto';
  let imported = 0;

  parsedCsvRows.forEach(row => {
    const rawAmt = String(row[amtIdx] ?? '').replace(/[^0-9.-]/g, '');
    let amt = parseFloat(rawAmt);
    if (isNaN(amt)) return;

    const rawDate = String(row[dIdx] || '');
    const dateStr = rawDate.match(/^\d{4}-\d{2}-\d{2}/) ? rawDate.slice(0, 10) : todayISO();
    const isIncome = mode === 'income' || (mode === 'auto' && amt > 0);

    const rec = {
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
      date: dateStr,
      desc: row[descIdx] || 'Imported',
      category: isIncome ? 'Sales' : 'General',
      amount: Math.abs(amt),
      method: 'EFT'
    };
    if (isIncome) state.incomes.push(rec);
    else state.expenses.push(rec);
    imported++;
  });

  persistState();
  saveRemoteData();
  logActivity('csv_import', `Imported ${imported} transaction(s)`);
  window.cancelImport();
  refreshUI();
  notify(`Imported ${imported} transaction(s)`, 'ok');
};

// 11. File download & CSV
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

// 12. Period & theme
function bindPeriodControls() {
  const preset = document.getElementById('periodPreset');
  preset?.addEventListener('change', () => {
    state.periodPreset = preset.value;
    syncPeriodInputs();
    refreshUI();
  });
  ['periodFrom', 'periodTo'].forEach(id => {
    document.getElementById(id)?.addEventListener('change', () => {
      if (preset) preset.value = 'custom';
      refreshUI();
    });
  });
  document.getElementById('granSeg')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-gran]');
    if (!btn) return;
    document.querySelectorAll('#granSeg button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    setTrackGran(btn.dataset.gran);
  });
}

function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === 'dark') root.setAttribute('data-theme', 'dark');
  else if (theme === 'light') root.setAttribute('data-theme', 'light');
  else root.setAttribute('data-theme', window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  localStorage.setItem('viewport_theme', theme);
}

function bindThemeControls() {
  applyTheme(localStorage.getItem('viewport_theme') || 'system');
  document.getElementById('themeToggle')?.addEventListener('click', () => {
    const cur = localStorage.getItem('viewport_theme') || 'system';
    applyTheme(cur === 'light' ? 'dark' : cur === 'dark' ? 'system' : 'light');
  });
  document.getElementById('themeSeg')?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-theme-set]');
    if (btn) applyTheme(btn.dataset.themeSet);
  });
}

// 13. Auth controls
function bindAuthControls() {
  document.querySelectorAll('[data-auth]').forEach(btn =>
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      showAuthScreen(btn.getAttribute('data-auth') === 'signup' ? 'signup' : 'login');
    })
  );
  document.querySelectorAll('[data-goto="landing"]').forEach(el =>
    el.addEventListener('click', (e) => { e.preventDefault(); showLandingScreen(); })
  );
  document.querySelectorAll('.pw-toggle').forEach(btn =>
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.pw);
      if (input) input.type = input.type === 'password' ? 'text' : 'password';
    })
  );

  const burger = document.getElementById('lBurger'), mobile = document.getElementById('lMobile');
  burger?.addEventListener('click', () => mobile?.classList.toggle('open'));

  document.getElementById('forgotLink')?.addEventListener('click', async (e) => {
    e.preventDefault();
    const email = document.getElementById('lgEmail')?.value?.trim();
    if (!email) return showAuthAlert('Enter your email first.');
    if (!supabaseClient) return showAuthAlert('Supabase not configured.');
    try {
      await supabaseClient.auth.resetPasswordForEmail(email);
      showAuthAlert('Password reset email sent.', '✅');
    } catch (err) {
      showAuthAlert(err.message);
    }
  });

  document.getElementById('loginForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    showAuthAlert('');
    const email = document.getElementById('lgEmail')?.value?.trim();
    const pw = document.getElementById('lgPw')?.value;
    if (!email || !pw) return showAuthAlert('Enter email and password.');
    if (!supabaseClient) return showAuthAlert('Supabase not configured.');
    try {
      const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password: pw });
      if (error) return showAuthAlert(error.message);
      await handleAuthChange('SIGNED_IN', data.session);
    } catch (err) {
      showAuthAlert(err.message);
    }
  });

  document.getElementById('signupForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    showAuthAlert('');
    const name = document.getElementById('suName')?.value?.trim();
    const biz = document.getElementById('suBiz')?.value?.trim();
    const orgType = document.getElementById('suOrgType')?.value || 'company';
    const email = document.getElementById('suEmail')?.value?.trim();
    const pw = document.getElementById('suPw')?.value;
    const pw2 = document.getElementById('suPw2')?.value;
    const terms = e.target.querySelector('input[name="terms"]')?.checked;

    if (!name || !biz || !email || !pw) return showAuthAlert('Complete all required fields.');
    if (pw.length < 8) return showAuthAlert('Password must be 8+ characters.');
    if (pw !== pw2) return showAuthAlert('Passwords do not match.');
    if (!terms) return showAuthAlert('Please tick the terms checkbox.');
    if (!supabaseClient) return showAuthAlert('Supabase not configured.');

    try {
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password: pw,
        options: { data: { full_name: name, org_name: biz, org_type: orgType } }
      });
      if (error) return showAuthAlert(error.message);
      state.company.name = biz;
      state.company.orgType = orgType;
      persistState();
      if (data.session) await handleAuthChange('SIGNED_IN', data.session);
      else {
        showAuthAlert('Account created. Check your email to confirm, then log in.', '✅');
        switchAuthForm('login');
      }
    } catch (err) {
      showAuthAlert(err.message);
    }
  });
}

// 14. App controls + ALL Print/Export/Record buttons
function bindAppControls() {
  const tabs = document.getElementById('tabs');
  tabs?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-view]');
    if (!btn) return;
    tabs.querySelectorAll('button').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById('view-' + btn.dataset.view)?.classList.add('active');
  });

  document.getElementById('btnLogout')?.addEventListener('click', () => window.logout());
  document.getElementById('btnPrint')?.addEventListener('click', () => printAfsPack());

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-print]');
    if (!btn) return;
    const map = {
      'income-statement': printIncomeStatement,
      'balance-sheet': printBalanceSheet,
      'cash-flow': printCashFlow,
      'afs': printAfsPack,
      'vat201': printVat201,
      'emp201': printEmp201,
      'irp6': printIrp6,
      'uif': printUifDeclaration,
      'roe': printRoe
    };
    map[btn.dataset.print]?.();
  });

  document.getElementById('btnPrintAfs')?.addEventListener('click', () => printAfsPack());
  document.getElementById('btnVatPrint')?.addEventListener('click', () => printVat201());
  document.getElementById('btnEmpPrint')?.addEventListener('click', () => printEmp201());
  document.getElementById('btnIrpPrint')?.addEventListener('click', () => printIrp6());
  document.getElementById('btnUifPrint')?.addEventListener('click', () => printUifDeclaration());
  document.getElementById('btnRoePrint')?.addEventListener('click', () => printRoe());
  document.getElementById('btnPrintRoe')?.addEventListener('click', () => printRoe());

  document.getElementById('btnVatCsv')?.addEventListener('click', () => {
    const r = getPeriodRange(), v = computeVat201(r.from, r.to);
    downloadFile('vat201.csv', toCsv([
      ['Field', 'Amount'],
      ['1. Standard supplies', v?.stdIn || 0],
      ['2. Zero-rated', v?.zeroIn || 0],
      ['3. Exempt', v?.exemptIn || 0],
      ['4. Total supplies', v?.totalSupplies || 0],
      ['5. Output VAT', v?.outputTax || 0],
      ['6. Standard supplies exp', v?.stdInExp || 0],
      ['7. Input VAT', v?.inputTax || 0],
      ['8. VAT Payable/(Refundable)', v?.vatPayable || 0]
    ]), 'text/csv');
  });

  document.getElementById('btnEmpCsv')?.addEventListener('click', () => {
    const r = getPeriodRange(), e = computeEmp201(r.from, r.to);
    const rows = [
      ['Employee', 'ID', 'Gross', 'PAYE', 'UIF', 'SDL', 'Net'],
      ...(e?.employees || []).map(x => [x.name, x.idNo, x.gross, x.paye, x.uif, x.sdl, x.net]),
      ['Total', '', e?.totals?.gross || 0, e?.totals?.paye || 0, e?.totals?.uif || 0, e?.totals?.sdl || 0, e?.totals?.net || 0]
    ];
    downloadFile('emp201.csv', toCsv(rows), 'text/csv');
  });

  document.getElementById('btnUifCsv')?.addEventListener('click', () => {
    const r = getPeriodRange(), u = computeUif(r.from, r.to);
    const rows = [
      ['Employee', 'ID', 'Gross', 'Employee 1%', 'Employer 1%', 'Total'],
      ...(u?.employees || []).map(x => [x.name, x.idNo, x.gross, x.employee, x.employer, x.total]),
      ['Total', '', u?.totals?.gross || 0, u?.totals?.employee || 0, u?.totals?.employer || 0, u?.totals?.total || 0]
    ];
    downloadFile('uif_declaration.csv', toCsv(rows), 'text/csv');
  });

  document.getElementById('btnExportFilings')?.addEventListener('click', () => {
    const rows = [
      ['Type', 'Period', 'Due Date', 'Amount', 'Status', 'Payment Ref'],
      ...(state.filings || []).map(f => [
        FILING_TYPES[f.type]?.label || f.type,
        f.period, f.dueDate, f.amount, filingStatus(f), f.paymentRef || ''
      ])
    ];
    downloadFile('filing_register.csv', toCsv(rows), 'text/csv');
  });

  document.getElementById('btnPrintFilings')?.addEventListener('click', () => {
    const list = state.filings || [];
    const html = '<div class="print-doc">' + printCompanyBlock('FILING REGISTER & PENALTY EXPOSURE', todayISO()) +
      '<table><thead><tr><th>Type</th><th>Period</th><th>Due Date</th><th class="r">Amount</th><th>Status</th><th>Payment Ref</th></tr></thead><tbody>' +
      (list.length
        ? list.map(f => '<tr><td>' + esc(FILING_TYPES[f.type]?.label || f.type) + '</td><td>' + esc(f.period || '') + '</td><td>' + esc(f.dueDate || '') + '</td><td class="r">' + money(f.amount) + '</td><td>' + esc(filingStatus(f)) + '</td><td>' + esc(f.paymentRef || '—') + '</td></tr>').join('')
        : '<tr><td colspan="6">No filings.</td></tr>') +
      '</tbody></table></div>';
    printHtml(html);
  });

  document.getElementById('btnExportEfiling')?.addEventListener('click', () => {
    const r = getPeriodRange();
    downloadFile('efiling_package.json', JSON.stringify({
      period: r,
      vat: computeVat201(r.from, r.to),
      emp: computeEmp201(r.from, r.to),
      irp6: computeIrp6(r.from, r.to),
      filings: state.filings
    }, null, 2), 'application/json');
  });

  document.getElementById('btnExportLabour')?.addEventListener('click', () => {
    const r = getPeriodRange();
    downloadFile('labour_package.json', JSON.stringify({
      period: r,
      uif: computeUif(r.from, r.to),
      roe: computeRoe()
    }, null, 2), 'application/json');
  });

  document.getElementById('btnExportPartners')?.addEventListener('click', () => {
    const rows = [
      ['Name', 'Share %', 'Contribution', 'Agreement'],
      ...(state.partners || []).map(p => [p.name, p.share, p.contribution, p.agreement])
    ];
    downloadFile('partners.csv', toCsv(rows), 'text/csv');
  });

  document.getElementById('btnExportSuppliers')?.addEventListener('click', () => {
    const rows = [
      ['Name', 'Category', 'Contact', 'Terms'],
      ...(state.suppliers || []).map(s => [s.name, s.category, s.contact, s.terms])
    ];
    downloadFile('suppliers.csv', toCsv(rows), 'text/csv');
  });

  document.getElementById('btnExportAll')?.addEventListener('click', () => {
    downloadFile('viewport_workbook.json', JSON.stringify(state, null, 2), 'application/json');
  });

  const addFilingFromComputation = (type, period, amount) => {
    state.filings = state.filings || [];
    state.filings.push({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      type, period, dueDate: todayISO(), amount: amount || 0, status: 'submitted'
    });
    persistState();
    saveRemoteData();
    logActivity('filing_recorded', `${type} filing recorded for ${period} (${money(amount || 0)})`);
    refreshUI();
    notify(type + ' filing recorded', 'ok');
  };

  document.getElementById('btnVatRecord')?.addEventListener('click', () => {
    const r = getPeriodRange(), v = computeVat201(r.from, r.to);
    addFilingFromComputation('VAT201', r.from + ' to ' + r.to, v?.vatPayable || 0);
  });
  document.getElementById('btnEmpRecord')?.addEventListener('click', () => {
    const r = getPeriodRange(), e = computeEmp201(r.from, r.to);
    addFilingFromComputation('EMP201', r.from.slice(0, 7), e?.total || 0);
  });
  document.getElementById('btnIrpRecord')?.addEventListener('click', () => {
    const r = getPeriodRange(), i = computeIrp6(r.from, r.to);
    addFilingFromComputation('IRP6', r.from + ' to ' + r.to, i?.firstPeriod || 0);
  });
  document.getElementById('btnUifRecord')?.addEventListener('click', () => {
    const r = getPeriodRange(), u = computeUif(r.from, r.to);
    addFilingFromComputation('UIF', r.from.slice(0, 7), u?.totals?.total || 0);
  });
  document.getElementById('btnRoeRecord')?.addEventListener('click', () => {
    const roe = computeRoe();
    addFilingFromComputation('COIDA_ROE', roe?.from + ' to ' + roe?.to, roe?.totalEarnings || 0);
  });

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

  document.addEventListener('click', (e) => {
    const del = e.target.closest('[data-del-income],[data-del-expense],[data-del-inv],[data-del-quote],[data-del-bill],[data-del-product],[data-del-emp],[data-del-asset],[data-del-partner],[data-del-supplier],[data-del-drawing],[data-filing-del]');
    if (!del) return;
    const d = del.dataset;
    let desc = '';
    if (d.delIncome) { state.incomes = state.incomes.filter(x => x.id !== d.delIncome); desc = 'income'; }
    else if (d.delExpense) { state.expenses = state.expenses.filter(x => x.id !== d.delExpense); desc = 'expense'; }
    else if (d.delInv) { state.invoices = state.invoices.filter(x => x.id !== d.delInv); desc = 'invoice'; }
    else if (d.delQuote) { state.quotes = state.quotes.filter(x => x.id !== d.delQuote); desc = 'quote'; }
    else if (d.delBill) { state.bills = state.bills.filter(x => x.id !== d.delBill); desc = 'bill'; }
    else if (d.delProduct) { state.products = state.products.filter(x => x.id !== d.delProduct); desc = 'product'; }
    else if (d.delEmp) { state.employees = state.employees.filter(x => x.id !== d.delEmp); desc = 'employee'; }
    else if (d.delAsset) { state.assets = state.assets.filter(x => x.id !== d.delAsset); desc = 'asset'; }
    else if (d.delPartner) { state.partners = state.partners.filter(x => x.id !== d.delPartner); desc = 'partner'; }
    else if (d.delSupplier) { state.suppliers = state.suppliers.filter(x => x.id !== d.delSupplier); desc = 'supplier'; }
    else if (d.delDrawing) { state.drawings = state.drawings.filter(x => x.id !== d.delDrawing); desc = 'drawing'; }
    else if (d.filingDel) { state.filings = state.filings.filter(x => x.id !== d.filingDel); desc = 'filing'; }

    persistState();
    saveRemoteData();
    logActivity('delete_' + desc, `Deleted ${desc} entry`);
    refreshUI();
  });

  document.addEventListener('click', (e) => {
    const paid = e.target.closest('[data-paid-inv],[data-paid-bill],[data-filing-pay]');
    if (!paid) return;
    if (paid.dataset.paidInv) {
      const x = state.invoices.find(i => i.id === paid.dataset.paidInv);
      if (x) { x.paid = true; logActivity('invoice_paid', `Invoice ${x.invNo || ''} marked paid`); }
    } else if (paid.dataset.paidBill) {
      const x = state.bills.find(i => i.id === paid.dataset.paidBill);
      if (x) { x.paid = true; logActivity('bill_paid', `Bill ${x.billNo || ''} marked paid`); }
    } else if (paid.dataset.filingPay) {
      const x = state.filings.find(i => i.id === paid.dataset.filingPay);
      if (x) { x.status = 'paid'; x.paid = true; logActivity('filing_paid', `${x.type || 'Filing'} marked paid`); }
    }
    persistState();
    saveRemoteData();
    refreshUI();
  });

  const bindForm = (id, handler, activityAction) => {
    const form = document.getElementById(id);
    if (!form) return;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      handler(fd);
      persistState();
      saveRemoteData();
      if (activityAction) logActivity(activityAction, `Added entry via ${id}`);
      refreshUI();
      notify('Saved', 'ok');
      form.reset();
    });
  };

  bindForm('formIncome', fd => state.incomes.push({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    date: fd.get('date') || todayISO(),
    desc: fd.get('desc') || '',
    category: fd.get('category') || 'Sales',
    amount: num(fd.get('amount')),
    vatCode: fd.get('vatCode') || 'std',
    method: fd.get('method') || 'EFT'
  }), 'add_income');

  bindForm('formExpense', fd => state.expenses.push({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    date: fd.get('date') || todayISO(),
    desc: fd.get('desc') || '',
    category: fd.get('category') || 'General',
    amount: num(fd.get('amount')),
    vatCode: fd.get('vatCode') || 'std',
    method: fd.get('method') || 'EFT'
  }), 'add_expense');

  bindForm('formInvoice', fd => state.invoices.push({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    invNo: fd.get('invNo') || 'INV-001',
    client: fd.get('client') || '',
    date: fd.get('date') || todayISO(),
    dueDate: fd.get('dueDate') || todayISO(),
    amount: num(fd.get('amount')),
    paid: false
  }), 'add_invoice');

  bindForm('formQuote', fd => state.quotes.push({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    quoteNo: fd.get('quoteNo') || 'QT-001',
    client: fd.get('client') || '',
    date: fd.get('date') || todayISO(),
    dueDate: fd.get('dueDate') || todayISO(),
    amount: num(fd.get('amount')),
    status: 'open'
  }), 'add_quote');

  bindForm('formBill', fd => state.bills.push({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    billNo: fd.get('billNo') || 'BILL-001',
    supplier: fd.get('supplier') || '',
    category: fd.get('category') || 'General',
    date: fd.get('date') || todayISO(),
    dueDate: fd.get('dueDate') || todayISO(),
    amount: num(fd.get('amount')),
    paid: false
  }), 'add_bill');

  bindForm('formAsset', fd => state.assets.push({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    name: fd.get('name') || 'Asset',
    category: fd.get('category') || 'Equipment',
    date: fd.get('date') || todayISO(),
    cost: num(fd.get('cost')),
    life: num(fd.get('life')) || 5,
    salvage: num(fd.get('salvage')) || 0
  }), 'add_asset');

  // Team Invitation form — saves invite AND sends complete email via Google Apps Script
  const inviteForm = document.getElementById('formInvite');
  inviteForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(inviteForm);
    const email = String(fd.get('email') || '').trim();
    const role = fd.get('role') || 'editor';
    const note = String(fd.get('note') || '').trim();

    if (!email) return notify('Please enter an email address', 'warn');

    const invite = {
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      email,
      role,
      status: 'invited',
      note,
      invitedAt: todayISO()
    };

    state.team = state.team || [];
    state.team.push(invite);

    persistState();
    saveRemoteData();

    const roleLabel = (configMod.ROLE_LABELS && configMod.ROLE_LABELS[role]) || role;
    const orgName = state.company?.name || 'Viewport Accounting Tool';
    const inviterName = state.user?.name || state.user?.email || 'Team Admin';
    const inviteUrl = configMod.APP_URL || window.location.href;

    logActivity('invite_sent', `Invitation sent to ${email} (${roleLabel})`);

    refreshUI();
    inviteForm.reset();

    const subject = `Invitation to join ${orgName}`;
    const body =
      `Hello,\n\n` +
      `${inviterName} has invited you to join ${orgName} as ${roleLabel}.\n\n` +
      (note ? `Personal note:\n${note}\n\n` : '') +
      (inviteUrl ? `Open workspace: ${inviteUrl}\n\n` : '') +
      `If you were not expecting this invitation, you can ignore this email.`;

    const htmlBody =
      `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:20px;color:#0f172a;">` +
        `<h2 style="color:#0f172a;margin-top:0;">You have been invited to ${orgName}</h2>` +
        `<p><strong>${inviterName}</strong> has invited you as <strong>${roleLabel}</strong>.</p>` +
        (note ? `<p style="background:#f8fafc;border-left:4px solid #16a34a;padding:12px;margin:16px 0;">${note}</p>` : '') +
        (inviteUrl ? `<p><a href="${inviteUrl}" style="display:inline-block;background:#16a34a;color:#ffffff;padding:10px 18px;text-decoration:none;border-radius:6px;">Open Workspace</a></p>` : '') +
        `<p style="color:#64748b;font-size:12px;margin-top:24px;">If you were not expecting this invitation, you can safely ignore this email.</p>` +
      `</div>`;

    try {
      const payload = {
        action: 'invite',
        to: email,
        email: email,
        recipient: email,
        subject: subject,
        body: body,
        text: body,
        htmlBody: htmlBody,
        html: htmlBody,
        role: role,
        roleLabel: roleLabel,
        note: note,
        inviterName: inviterName,
        inviter: inviterName,
        orgName: orgName,
        companyName: orgName,
        inviteUrl: inviteUrl,
        appUrl: inviteUrl
      };

      const endpoint = configMod.INVITE_MAIL_ENDPOINT;
      if (!endpoint) throw new Error('INVITE_MAIL_ENDPOINT is not configured in config.js');

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });

      const text = await res.text();
      let data = null;
      try { data = JSON.parse(text); } catch (_) {}

      if (!res.ok || (data && data.result === 'error')) {
        throw new Error((data && data.error) || ('HTTP ' + res.status));
      }

      notify('Invitation email sent to ' + email, 'ok');
    } catch (err) {
      console.error('[invite email] failed:', err);
      notify('Invite saved, but email failed: ' + err.message, 'warn');
    }
  });

  document.getElementById('btnAddProduct')?.addEventListener('click', () => {
    state.products.push({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), name: 'New Product', sku: '', qty: 0, cost: 0, price: 0 });
    persistState(); saveRemoteData(); refreshUI();
  });
  document.getElementById('btnAddEmp')?.addEventListener('click', () => {
    state.employees.push({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), name: 'New Employee', idNo: '', role: '', gross: 0, isDirector: false });
    persistState(); saveRemoteData(); refreshUI();
  });
  document.getElementById('btnAddPartner')?.addEventListener('click', () => {
    state.partners.push({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), name: 'New Partner', share: 0, contribution: 0, agreement: '' });
    persistState(); saveRemoteData(); refreshUI();
  });
  document.getElementById('btnAddDrawing')?.addEventListener('click', () => {
    state.drawings.push({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), date: todayISO(), partner: '', desc: '', amount: 0 });
    persistState(); saveRemoteData(); refreshUI();
  });
  document.getElementById('btnAddSupplier')?.addEventListener('click', () => {
    state.suppliers.push({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), name: 'New Supplier', category: '', contact: '', terms: '' });
    persistState(); saveRemoteData(); refreshUI();
  });
  document.getElementById('btnAddFiling')?.addEventListener('click', () => {
    state.filings = state.filings || [];
    state.filings.push({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), type: 'VAT201', period: '', dueDate: todayISO(), amount: 0, status: 'due' });
    persistState(); saveRemoteData(); refreshUI();
  });

  document.addEventListener('change', (e) => {
    const el = e.target, tr = el.closest?.('tr');
    if (!tr || !el.dataset) return;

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

    persistState();
    saveRemoteData();
    refreshUI();
  });

  document.addEventListener('change', (e) => {
    const el = e.target;
    if (!el.dataset?.setting) return;
    const path = el.dataset.setting.split('.');
    if (path.length !== 2) return;

    state[path[0]] = state[path[0]] || {};
    state[path[0]][path[1]] = el.type === 'checkbox'
      ? el.checked
      : (el.type === 'number' ? num(el.value) : el.value);

    persistState();
    saveRemoteData();
    persistProfile();
    logActivity('setting_change', `${el.dataset.setting} updated`);
    refreshUI();
  });

  document.getElementById('btnClear')?.addEventListener('click', () => {
    if (!confirm('Clear all local data? This cannot be undone.')) return;
    localStorage.removeItem(stateStorageKey());
    localStorage.removeItem(`${BASE_STATE_KEY}_local`);
    location.reload();
  });

  document.getElementById('btnDemo')?.addEventListener('click', () => window.enterDemoWorkspace());
}

// 15. Payment return listeners (focus / visibility)
function bindPaymentReturnListeners() {
  const checkIfOnPaymentScreen = async () => {
    const ps = document.getElementById('payment-screen');
    if (!ps || ps.style.display !== 'flex') return;
    const uid = currentUserId();
    if (!uid) return;
    const { active } = await refreshSubscriptionStatus(uid, { silent: true });
    if (active) {
      stopPaymentWatcher();
      notify('Payment confirmed — welcome aboard!', 'ok');
      showAppScreen();
      renderAll();
    }
  };

  window.addEventListener('focus', () => { checkIfOnPaymentScreen(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkIfOnPaymentScreen();
  });
}

// 16. Clock & year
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

// 17. Init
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
    bindPaymentReturnListeners();

    if (!supabaseClient || !supabaseClient.auth) {
      console.warn('[init] Supabase client missing — local mode.');
      showLandingScreen();
      return;
    }

    supabaseClient.auth.onAuthStateChange((event, session) => {
      setTimeout(() => { handleAuthChange(event, session); }, 0);
    });

    const sessionResult = await Promise.race([
      supabaseClient.auth.getSession().then(r => r).catch(e => ({ error: e })),
      new Promise(res => setTimeout(() => res({ timeout: true }), 3500))
    ]);

    if (sessionResult?.data?.session) {
      await handleAuthChange('INITIAL_SESSION', sessionResult.data.session);
    } else if (localStorage.getItem('viewport_demo_mode') === '1') {
      state.ownerId = 'local';
      state.paymentStatus = 'paid';
      showAppScreen();
      renderAll();
    } else {
      showLandingScreen();
    }
  } catch (err) {
    console.error('[init] failed:', err);
    showLandingScreen();
  } finally {
    hideBoot();
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
