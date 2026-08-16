import { mkdirSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";

import Database from "better-sqlite3";

import { dataDir } from "@/lib/storage-paths";

const configured = process.env.SACHIV_DB_PATH?.trim() || join(dataDir, "sachiv.sqlite");
export const dbPath = isAbsolute(configured) ? configured : join(process.cwd(), configured);

mkdirSync(dirname(dbPath), { recursive: true });

export const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
// Next.js build-time page-data collection opens several worker processes against this
// same fresh file concurrently; without a timeout a competing writer gets SQLITE_BUSY
// immediately instead of waiting the moment it takes the other transaction to finish.
db.pragma("busy_timeout = 5000");

let initialized = false;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS companies (
  id TEXT PRIMARY KEY,
  cin TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  company_class TEXT NOT NULL,
  category TEXT NOT NULL,
  listing_status TEXT NOT NULL,
  is_section8 INTEGER NOT NULL DEFAULT 0,
  is_nidhi INTEGER NOT NULL DEFAULT 0,
  is_government_company INTEGER NOT NULL DEFAULT 0,
  is_holding_company INTEGER NOT NULL DEFAULT 0,
  is_subsidiary_company INTEGER NOT NULL DEFAULT 0,
  incorporation_date TEXT NOT NULL,
  financial_year_end TEXT NOT NULL DEFAULT '03-31',
  registered_office_state TEXT NOT NULL DEFAULT '',
  registered_office_city TEXT NOT NULL DEFAULT '',
  paid_up_capital_inr REAL NOT NULL DEFAULT 0,
  turnover_inr REAL NOT NULL DEFAULT 0,
  net_worth_inr REAL NOT NULL DEFAULT 0,
  net_profit_inr REAL NOT NULL DEFAULT 0,
  outstanding_loans_debentures_deposits_inr REAL NOT NULL DEFAULT 0,
  bank_borrowings_inr REAL NOT NULL DEFAULT 0,
  outstanding_deposits_inr REAL NOT NULL DEFAULT 0,
  number_of_members INTEGER NOT NULL DEFAULT 2,
  accepts_public_deposits INTEGER NOT NULL DEFAULT 0,
  cost_records_sector TEXT NOT NULL DEFAULT 'none',
  has_msme_dues_beyond_45_days INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS directors (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  din TEXT NOT NULL,
  name TEXT NOT NULL,
  designation TEXT NOT NULL,
  appointment_date TEXT NOT NULL,
  cessation_date TEXT,
  is_woman INTEGER NOT NULL DEFAULT 0,
  is_resident_in_india INTEGER NOT NULL DEFAULT 1,
  dsc_expiry_date TEXT,
  last_kyc_financial_year_end TEXT
);
CREATE INDEX IF NOT EXISTS idx_directors_company ON directors(company_id);

CREATE TABLE IF NOT EXISTS kmp (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  appointment_date TEXT NOT NULL,
  cessation_date TEXT,
  membership_number TEXT
);
CREATE INDEX IF NOT EXISTS idx_kmp_company ON kmp(company_id);

CREATE TABLE IF NOT EXISTS meetings (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  meeting_type TEXT NOT NULL,
  meeting_date TEXT NOT NULL,
  notice_date TEXT,
  attendee_count INTEGER NOT NULL DEFAULT 0,
  board_strength_on_date INTEGER,
  independent_directors_present INTEGER NOT NULL DEFAULT 0,
  shorter_notice_consent_count INTEGER,
  is_adjourned INTEGER NOT NULL DEFAULT 0,
  minutes_entered_date TEXT,
  agenda TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_meetings_company ON meetings(company_id, meeting_date);

CREATE TABLE IF NOT EXISTS statutory_events (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  event_date TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  reference_id TEXT,
  amount_inr REAL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_company ON statutory_events(company_id, event_date);

CREATE TABLE IF NOT EXISTS filings (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  obligation_id TEXT,
  form_code TEXT NOT NULL DEFAULT '',
  financial_year_end TEXT,
  event_id TEXT REFERENCES statutory_events(id) ON DELETE SET NULL,
  due_date TEXT NOT NULL,
  filed_date TEXT,
  srn TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  normal_fee_inr REAL NOT NULL DEFAULT 600,
  notes TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_filings_company ON filings(company_id, form_code);
CREATE UNIQUE INDEX IF NOT EXISTS idx_filings_obligation ON filings(obligation_id) WHERE obligation_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS registers (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  register_code TEXT NOT NULL,
  is_maintained INTEGER NOT NULL DEFAULT 0,
  last_updated_date TEXT,
  kept_at TEXT NOT NULL DEFAULT 'Registered office',
  notes TEXT NOT NULL DEFAULT '',
  UNIQUE (company_id, register_code)
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  company_id TEXT,
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS playbook_progress (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  obligation_id TEXT NOT NULL,
  step_index INTEGER NOT NULL,
  completed_at TEXT NOT NULL,
  UNIQUE (obligation_id, step_index)
);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  obligation_id TEXT,
  event_id TEXT REFERENCES statutory_events(id) ON DELETE SET NULL,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT '',
  storage_path TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  document_type TEXT NOT NULL DEFAULT 'other',
  status TEXT NOT NULL DEFAULT 'stored',
  extracted_text TEXT NOT NULL DEFAULT '',
  extraction_warning TEXT,
  classification_json TEXT,
  uploaded_at TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_documents_company ON documents(company_id, uploaded_at);
CREATE INDEX IF NOT EXISTS idx_documents_obligation ON documents(obligation_id) WHERE obligation_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS filing_agent_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  autonomous_mode INTEGER NOT NULL DEFAULT 0,
  driver TEXT NOT NULL DEFAULT 'simulation',
  auto_mark_filed INTEGER NOT NULL DEFAULT 1,
  allow_mark_without_srn INTEGER NOT NULL DEFAULT 1,
  auto_pay INTEGER NOT NULL DEFAULT 1,
  auto_dsc INTEGER NOT NULL DEFAULT 1,
  mca_login_id TEXT NOT NULL DEFAULT '',
  /** Opaque session token for drivers — never a DSC private key. */
  mca_session_token TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS filing_agent_jobs (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  obligation_id TEXT NOT NULL,
  form_code TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'queued',
  step TEXT NOT NULL DEFAULT 'queued',
  driver TEXT NOT NULL DEFAULT 'simulation',
  pack_json TEXT,
  srn TEXT,
  challan_ref TEXT,
  amount_paid_inr REAL,
  error TEXT,
  log_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_filing_jobs_company ON filing_agent_jobs(company_id, created_at);
CREATE INDEX IF NOT EXISTS idx_filing_jobs_obligation ON filing_agent_jobs(obligation_id);
`;

export function ensureDatabaseInitialized() {
  if (initialized) return db;
  db.exec(SCHEMA);
  // Singleton settings row
  const row = db.prepare("SELECT id FROM filing_agent_settings WHERE id = 1").get();
  if (!row) {
    db.prepare(
      `INSERT INTO filing_agent_settings (id, autonomous_mode, driver, auto_mark_filed, allow_mark_without_srn, auto_pay, auto_dsc, mca_login_id, mca_session_token, updated_at)
       VALUES (1, 0, 'simulation', 1, 1, 1, 1, '', '', ?)`
    ).run(new Date().toISOString());
  }
  initialized = true;
  return db;
}

export function logAudit(companyId: string | null, action: string, detail = "") {
  ensureDatabaseInitialized();
  db.prepare("INSERT INTO audit_log (company_id, action, detail, created_at) VALUES (?, ?, ?, ?)").run(
    companyId,
    action,
    detail,
    new Date().toISOString()
  );
}
