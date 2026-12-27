// =====================================================================
// persistence.js — Supabase client, save/load, activity log.
// Talks to runtime.js for re-render triggers (no cycle).
// =====================================================================

import { num, todayISO, toast } from './utils.js';
import {
  state,
  currentUser,
  emptyState,
  seedState,
  profileToCompany,
  companyToProfilePatch,
  cacheKey,
  resetState
} from './state.js';
import { SUPABASE_URL, SUPABASE_ANON_KEY, REMEMBER_KEY } from './config.js';
import { rerenderAudit } from './runtime.js';

let supabaseClient = null;
let saveTimer = null;
let profileSaveTimer = null;

const DATA_ARRAY_KEYS = [
  'incomes', 'expenses', 'assets', 'invoices', 'quotes', 'bills',
  'products', 'employees', 'partners', 'suppliers', 'drawings',
  'filings', 'audit'
];

/**
 * Reuse the exact same authenticated Supabase client that app.js uses
 * (window.__sb). Only create a new client if window.__sb is unavailable.
 */
export async function getSupabase() {
  if (window.__sb && window.__sb.auth && typeof window.__sb.from === 'function') {
    return window.__sb;
  }
  if (supabaseClient) return supabaseClient;
  if (!window.supabase || !window.supabase.createClient) return null;

  const dualStorage = {
    getItem(k) {
      try {
        return localStorage.getItem(k) || sessionStorage.getItem(k);
      } catch (e) {
        return null;
      }
    },
    setItem(k, v) {
      try {
        if (localStorage.getItem(REMEMBER_KEY) === 'false') {
          sessionStorage.setItem(k, v);
          localStorage.removeItem(k);
        } else {
          localStorage.setItem(k, v);
          sessionStorage.removeItem(k);
        }
      } catch (e) {}
    },
    removeItem(k) {
      try {
        localStorage.removeItem(k);
        sessionStorage.removeItem(k);
      } catch (e) {}
    }
  };

  supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      storage: dualStorage,
      storageKey: 'sbz-auth',
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: 'pkce'
    }
  });
  return supabaseClient;
}

function getActiveUserId() {
  if (state.ownerId && state.ownerId !== 'local') return state.ownerId;
  if (state.user && state.user.id && state.user.id !== 'local') return state.user.id;
  if (currentUser && currentUser.id && currentUser.id !== 'local') return currentUser.id;
  return null;
}

export function saveLocal() {
  try {
    const key = cacheKey(state.ownerId || getActiveUserId() || 'local');
    localStorage.setItem(key, JSON.stringify(state));
  } catch (e) {}
}

export function saveState(partial) {
  if (partial) Object.assign(state, partial);
  saveLocal();

  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const sb = await getSupabase();
    const uid = getActiveUserId();

    if (!sb || !uid) return;

    const snapshot = {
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
      audit: state.audit || []
    };

    // Full payload: supports BOTH app.js (`data` JSONB) and persistence.js (flat columns)
    const fullPayload = {
      user_id: uid,
      data: snapshot,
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
      audit: snapshot.audit,
      updated_at: new Date().toISOString()
    };

    // Minimal payload: only `data` JSONB column (app.js schema)
    const dataOnlyPayload = {
      user_id: uid,
      data: snapshot,
      updated_at: new Date().toISOString()
    };

    try {
      let { error } = await sb
        .from('financial_data')
        .upsert(fullPayload, { onConflict: 'user_id' });

      // If DB is missing some flat columns, fall back to JSONB-only upsert
      if (error && (error.code === 'PGRST204' || /column/i.test(error.message || ''))) {
        const retry = await sb
          .from('financial_data')
          .upsert(dataOnlyPayload, { onConflict: 'user_id' });
        error = retry.error;
      }

      if (error) throw error;
    } catch (e) {
      console.error('[saveState] failed', e);
      toast('Could not sync to server — data saved locally only.', 'warn');
    }
  }, 600);
}

export function saveProfile() {
  clearTimeout(profileSaveTimer);
  profileSaveTimer = setTimeout(async () => {
    const sb = await getSupabase();
    const uid = getActiveUserId();
    if (!sb || !uid) return;

    try {
      const { error } = await sb
        .from('profiles')
        .upsert(
          Object.assign({ id: uid }, companyToProfilePatch(state.company)),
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

    const wsId = getActiveUserId();
    const actor = state.user || currentUser || { id: null, name: 'User', email: '' };
    const actorId = actor.id && actor.id !== 'local' ? actor.id : null;
    const actorRole = state.isWorkspaceMember ? (state.memberRole || 'member') : 'owner';

    state.audit = state.audit || [];
    state.audit.unshift({
      id: Math.random().toString(36).slice(2, 9),
      ts: Date.now(),
      user: actor.name || actor.email || 'User',
      email: actor.email || '',
      role: actorRole,
      action,
      details
    });
    if (state.audit.length > 300) state.audit.length = 300;

    // Save audit trail locally and sync to financial_data
    saveLocal();
    saveState();

    if (typeof rerenderAudit === 'function') {
      try { rerenderAudit(); } catch (_) {}
    }

    // Optional separate audit_logs table insert (silently ignored if table/policy absent)
    getSupabase().then(async (sb) => {
      if (sb && wsId && actorId) {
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
        } catch (e) {
          console.warn('[audit insert]', e);
        }
      }
    });
  } catch (e) {
    console.warn('[recordActivity]', e);
  }
}

export async function trackMemberPresence() {
  const sb = await getSupabase();
  const uid = getActiveUserId();
  if (!sb || !uid) return;

  try {
    await sb.rpc('touch_invite_presence');
  } catch (e) {}

  if (state && state.isWorkspaceMember && state.ownerId) {
    try {
      await sb.rpc('touch_member_presence', { p_workspace_id: state.ownerId });
      recordActivity('member_login', (state.user?.name || state.user?.email || 'Member') + ' signed in');
    } catch (e) {}
  }
}

export async function loadState(userId) {
  const cached = localStorage.getItem(cacheKey(userId));
  let next = emptyState();
  if (cached) {
    try { next = JSON.parse(cached); } catch (e) {}
  }
  next.ownerId = userId;
  resetState(next);

  if (userId === 'local') {
    if (!state.company || !state.company.name) resetState(seedState());
    state.paymentStatus = 'paid';
    return;
  }

  const sb = await getSupabase();
  if (!sb) return;

  try {
    const { data: profile } = await sb
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();
    if (profile) state.company = profileToCompany(profile);

    const { data: membership } = await sb
      .from('workspace_members')
      .select('workspace_id, role')
      .eq('user_id', userId)
      .maybeSingle();

    if (membership) {
      state.ownerId = membership.workspace_id;
      state.isWorkspaceMember = true;
      state.memberRole = membership.role;
    } else {
      state.ownerId = userId;
      state.isWorkspaceMember = false;
      state.memberRole = null;
    }

    const { data: fin } = await sb
      .from('financial_data')
      .select('*')
      .eq('user_id', state.ownerId)
      .maybeSingle();

    if (fin) {
      const json = fin.data || {};
      if (json.company) {
        state.company = Object.assign({}, state.company || {}, json.company);
      }
      for (const key of DATA_ARRAY_KEYS) {
        if (Array.isArray(fin[key])) {
          state[key] = fin[key];
        } else if (Array.isArray(json[key])) {
          state[key] = json[key];
        } else if (!Array.isArray(state[key])) {
          state[key] = [];
        }
      }
    }

    const { data: sub } = await sb
      .from('subscriptions')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (sub) {
      state.subscription = {
        plan: sub.plan,
        amount: sub.amount,
        start: sub.start_date,
        end: sub.end_date,
        reference: sub.reference
      };
      state.paymentStatus = sub.status === 'active' ? 'paid' : 'pending';
    }

    saveLocal();
  } catch (e) {
    console.warn('[loadState] failed, using cache', e);
    toast('Could not load data from server — showing cached data.', 'warn');
  }
}
