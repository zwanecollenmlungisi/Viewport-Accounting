// =====================================================================
// config.js — constants only. No imports.
// =====================================================================

export const SUPABASE_URL = 'https://maqcalckhcancgbwqzhh.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1hcWNhbGNraGNhbmNnYndxemhoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMxOTUzNzEsImV4cCI6MjEwODc3MTM3MX0.UhmmB3QOf4BS-SZ3hskA9cZtkkEQQsT7p9Kr1wowWAA';

export const PLAN_PRICE = 4850;
export const PLAN_MONTHS = 12;
export const REMEMBER_KEY = 'sbz-remember';
export const NB = '\u00A0';

let _supabaseClient = null;
if (typeof window !== 'undefined' && window.supabase && typeof window.supabase.createClient === 'function') {
  _supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}
export const supabase = _supabaseClient;

// Yoco Checkout is created securely via Supabase Edge Function (recommended)
export const YOCO_CHECKOUT_ENDPOINT = `${SUPABASE_URL}/functions/v1/yoco-create-checkout`;

// Only used if you explicitly want a static Yoco Payment Page instead of Checkout API
export const YOCO_PAYMENT_LINK = '';

export const PAYMENT_VERIFY_ENDPOINT = 'https://maqcalckhcancgbwqzhh.supabase.co/functions/v1/yoco-create-checkout';

export const INVITE_MAIL_ENDPOINT = 'https://script.google.com/macros/s/AKfycbwMtKCdlYLyQWoZ416BYoc6eVRxCLSqFtMLcxEvyimDbPxoFMGAUsKiVmmzYFyMDOfndw/exec';
export const APP_URL = window.location.origin + window.location.pathname.replace(/[^/]*$/, '');

export const SARS_EFILING_URL = 'https://efiling.sars.gov.za/LogonForm.aspx';
export const CF_ONLINE_URL = 'https://cfonline.labour.gov.za';
export const UFILING_URL = 'https://ufiling.labour.gov.za/uif/';

export const INCOME_CATS = ['Sales', 'Consulting', 'Design', 'School Fees', 'Donations & Grants', 'Investment Income', 'Rent Received', 'Other Income'];
export const EXPENSE_CATS = ['Rent', 'Utilities', 'Telephone & Internet', 'Software', 'Salaries & Wages', 'Bank Charges', 'Taxes & Statutory', 'Fuel & Travel', 'Travel', 'Supplies & Materials', 'Marketing', 'Insurance', 'Professional Fees', 'Repairs & Maintenance', 'Finance Costs', 'Depreciation', 'Other Expenses'];

export const CATEGORY_RULES = [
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

export const ROLE_LABELS = {
  accountant: 'Accountant / Tax Practitioner',
  bookkeeper: 'Bookkeeper',
  partner: 'Partner / Director',
  editor: 'Team Member',
  viewer: 'Viewer (read-only)'
};

export const ROLE_CAPABILITIES = {
  accountant: ['Full access to transactions, payroll, asset register and IFRS for SMEs statements', 'Prepare VAT201, EMP201, IRP6 and ITR14 return worksheets', 'Manage filing ledger, payment reconciliation and penalty exposure', 'Export data to CSV and print A4 packs'],
  bookkeeper: ['Capture income/expenses and import bank statements', 'Manage invoices, quotes, bills and suppliers', 'Run payroll and generate EMP201 / UIF declarations'],
  partner: ['Review dashboard, tracking and financial statements', 'Approve invoices, bills and drawings', 'Monitor cash, tax exposure and filing status'],
  editor: ['Add and edit transactions, invoices and register entries', 'View all reports and dashboards'],
  viewer: ['Read-only access to dashboards, statements and reports']
};
