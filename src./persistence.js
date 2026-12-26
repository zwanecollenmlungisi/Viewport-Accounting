// =====================================================================
// persistence.js — Supabase client, save/load, activity log.
// Talks to runtime.js for re-render triggers (no cycle).
// =====================================================================

import { num, todayISO, toast } from './utils.js';
import { state, currentUser, emptyState, seedState, profileToCompany, companyToProfilePatch, cacheKey, resetState } from './state.js';
import { SUPABASE_URL, SUPABASE_ANON_KEY, REMEMBER_KEY } from './config.js';
import { rerenderAudit } from './runtime.js';

let supabaseClient = null;
let saveTimer = null;
let profileSaveTimer = null;

export async function getSupabase() {
  if (supabaseClient) return supabaseClient;
  if (!window.supabase || !window.supabase.createClient) return null;
  const dualStorage = {
    getItem(k) { try { return localStorage.getItem(k) || sessionStorage.getItem(k); } catch (e) { return null; } },
    setItem(k, v) {
      try {
        if (localStorage.getItem(REMEMBER_KEY) === 'false') { sessionStorage.setItem(k, v); localStorage.removeItem(k); }
        else { localStorage.setItem(k, v); sessionStorage.removeItem(k); }
      } catch (e) {}
    },
    removeItem(k) { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch (e) {} }
  };
  supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { storage: dualStorage, storageKey: 'sbz-auth', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' }
  });
  return supabaseClient;
}

export function saveLocal() {
  try { localStorage.setItem(cacheKey(state.ownerId), JSON.stringify(state)); } catch (e) {}
}

export function saveState(partial) {
  if (partial) Object.assign(state, partial);
  saveLocal();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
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

export function saveProfile() {
  clearTimeout(profileSaveTimer);
  profileSaveTimer = setTimeout(async () => {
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

export function recordActivity(action, details) {
  try {
    if (!state) return;
    details = details || '';
    const wsId = state.ownerId || (currentUser && currentUser.id);
    const actor = currentUser || { id: null, name: 'User', email: '' };
    const actorId = actor.id && actor.id !== 'local' ? actor.id : null;
    const actorRole = state.isWorkspaceMember ? (state.memberRole || 'member') : 'owner';
    state.audit = state.audit || [];
    state.audit.unshift({ id: Math.random().toString(36).slice(2, 9), ts: Date.now(), user: actor.name || actor.email || 'User', email: actor.email || '', role: actorRole, action, details });
    if (state.audit.length > 300) state.audit.length = 300;
    rerenderAudit();
    getSupabase().then(async sb => {
      if (sb && wsId && wsId !== 'local' && actorId) {
        try {
          await sb.from('audit_logs').insert({
            workspace_id: wsId, actor_id: actorId, actor_name: actor.name || actor.email || 'User',
            actor_email: actor.email || '', actor_role: actorRole, action, details
          });
          if (state.isWorkspaceMember) await sb.rpc('touch_member_presence', { p_workspace_id: wsId });
        } catch (e) { console.warn('[audit insert]', e); }
      }
    });
  } catch (e) { console.warn('[recordActivity]', e); }
}

export async function trackMemberPresence() {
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

export async function loadState(userId) {
  const cached = localStorage.getItem(cacheKey(userId));
  const next = cached ? JSON.parse(cached) : emptyState();
  next.ownerId = userId;
  resetState(next);

  if (userId === 'local') {
    if (!state.company.name) resetState(seedState());
    state.paymentStatus = 'paid';
    return;
  }

  const sb = await getSupabase();
  if (!sb) return;

  try {
    const { data: profile } = await sb.from('profiles').select('*').eq('id', userId).maybeSingle();
    if (profile) state.company = profileToCompany(profile);

    const { data: membership } = await sb.from('workspace_members').select('workspace_id, role').eq('user_id', userId).maybeSingle();
    if (membership) { state.ownerId = membership.workspace_id; state.isWorkspaceMember = true; state.memberRole = membership.role; }
    else { state.ownerId = userId; state.isWorkspaceMember = false; state.memberRole = null; }

    const { data: fin } = await sb.from('financial_data').select('*').eq('user_id', state.ownerId).maybeSingle();
    if (fin) {
      Object.assign(state, {
        incomes: fin.incomes || [], expenses: fin.expenses || [], assets: fin.assets || [],
        invoices: fin.invoices || [], quotes: fin.quotes || [], bills: fin.bills || [],
        products: fin.products || [], employees: fin.employees || [], partners: fin.partners || [],
        suppliers: fin.suppliers || [], drawings: fin.drawings || [], filings: fin.filings || [], audit: fin.audit || []
      });
    }

    const { data: sub } = await sb.from('subscriptions').select('*').eq('user_id', userId).maybeSingle();
    if (sub) {
      state.subscription = { plan: sub.plan, amount: sub.amount, start: sub.start_date, end: sub.end_date, reference: sub.reference };
      state.paymentStatus = sub.status === 'active' ? 'paid' : 'pending';
    }
    saveLocal();
  } catch (e) {
    console.warn('[loadState] failed, using cache', e);
    toast('Could not load data from server — showing cached data.', 'warn');
  }
}
