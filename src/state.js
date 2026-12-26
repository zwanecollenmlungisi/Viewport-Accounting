// =====================================================================
// state.js — state singleton (mutable object, stable reference).
// Also holds currentUser (module-level, ES live binding).
// =====================================================================

import { uid, todayISO, addMonths, num } from './utils.js';
import { PLAN_PRICE } from './config.js';

export let currentUser = null;
export function setCurrentUser(u) { currentUser = u; }

export function emptyState() {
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

export function seedState() {
  const s = emptyState(), y = new Date().getFullYear(), m = String(new Date().getMonth() + 1).padStart(2, '0');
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

export function profileToCompany(p) {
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

export function companyToProfilePatch(c) {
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

export function cacheKey(ownerId) { return 'viewport_state_v1_' + (ownerId || 'local'); }

// The singleton. Identity never changes — use resetState() to replace contents.
export const state = emptyState();

export function resetState(fresh) {
  Object.keys(state).forEach(k => { delete state[k]; });
  Object.assign(state, fresh);
}
