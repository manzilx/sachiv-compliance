/**
 * Row mapping and persistence. Everything the app reads goes through here so the snake_case
 * column names never leak past this file.
 */

import { randomUUID } from "node:crypto";

import { db, ensureDatabaseInitialized, logAudit } from "@/lib/db";
import { buildComplianceSnapshot, recentFinancialYearEnds, type ComplianceSnapshot } from "@/lib/compliance";
import { todayIso } from "@/lib/companies-act/dates";
import { nextAction } from "@/lib/guidance";
import type {
  FilingAgentJob,
  FilingAgentSettings,
  FilingDriver,
  JobLogEntry,
  JobStatus,
  JobStep
} from "@/lib/filing-agent/types";
import type {
  Company,
  Director,
  DocumentClassification,
  DocumentRecord,
  Filing,
  KeyManagerialPersonnel,
  Meeting,
  RegisterRecord,
  StatutoryEvent
} from "@/lib/types";

const bool = (v: unknown) => Number(v) === 1;
const num = (v: unknown) => (v == null ? 0 : Number(v));

/* ------------------------------ mappers ------------------------------ */

type Row = Record<string, unknown>;

function toCompany(r: Row): Company {
  return {
    id: String(r.id),
    cin: String(r.cin),
    name: String(r.name),
    companyClass: r.company_class as Company["companyClass"],
    category: r.category as Company["category"],
    listingStatus: r.listing_status as Company["listingStatus"],
    isSection8: bool(r.is_section8),
    isNidhi: bool(r.is_nidhi),
    isGovernmentCompany: bool(r.is_government_company),
    isHoldingCompany: bool(r.is_holding_company),
    isSubsidiaryCompany: bool(r.is_subsidiary_company),
    incorporationDate: String(r.incorporation_date),
    financialYearEnd: String(r.financial_year_end),
    registeredOfficeState: String(r.registered_office_state ?? ""),
    registeredOfficeCity: String(r.registered_office_city ?? ""),
    paidUpCapitalInr: num(r.paid_up_capital_inr),
    turnoverInr: num(r.turnover_inr),
    netWorthInr: num(r.net_worth_inr),
    netProfitInr: num(r.net_profit_inr),
    outstandingLoansDebenturesDepositsInr: num(r.outstanding_loans_debentures_deposits_inr),
    bankBorrowingsInr: num(r.bank_borrowings_inr),
    outstandingDepositsInr: num(r.outstanding_deposits_inr),
    numberOfMembers: num(r.number_of_members),
    acceptsPublicDeposits: bool(r.accepts_public_deposits),
    costRecordsSector: r.cost_records_sector as Company["costRecordsSector"],
    hasMsmeDuesBeyond45Days: bool(r.has_msme_dues_beyond_45_days),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  };
}

function toDirector(r: Row): Director {
  return {
    id: String(r.id),
    companyId: String(r.company_id),
    din: String(r.din),
    name: String(r.name),
    designation: r.designation as Director["designation"],
    appointmentDate: String(r.appointment_date),
    cessationDate: (r.cessation_date as string) ?? null,
    isWoman: bool(r.is_woman),
    isResidentInIndia: bool(r.is_resident_in_india),
    dscExpiryDate: (r.dsc_expiry_date as string) ?? null,
    lastKycFinancialYearEnd: (r.last_kyc_financial_year_end as string) ?? null
  };
}

function toKmp(r: Row): KeyManagerialPersonnel {
  return {
    id: String(r.id),
    companyId: String(r.company_id),
    name: String(r.name),
    role: r.role as KeyManagerialPersonnel["role"],
    appointmentDate: String(r.appointment_date),
    cessationDate: (r.cessation_date as string) ?? null,
    membershipNumber: (r.membership_number as string) ?? null
  };
}

function toMeeting(r: Row): Meeting {
  return {
    id: String(r.id),
    companyId: String(r.company_id),
    meetingType: r.meeting_type as Meeting["meetingType"],
    meetingDate: String(r.meeting_date),
    noticeDate: (r.notice_date as string) ?? null,
    attendeeCount: num(r.attendee_count),
    boardStrengthOnDate: r.board_strength_on_date == null ? null : Number(r.board_strength_on_date),
    independentDirectorsPresent: num(r.independent_directors_present),
    shorterNoticeConsentCount: r.shorter_notice_consent_count == null ? null : Number(r.shorter_notice_consent_count),
    isAdjourned: bool(r.is_adjourned),
    minutesEnteredDate: (r.minutes_entered_date as string) ?? null,
    agenda: String(r.agenda ?? ""),
    notes: String(r.notes ?? "")
  };
}

function toEvent(r: Row): StatutoryEvent {
  return {
    id: String(r.id),
    companyId: String(r.company_id),
    eventType: r.event_type as StatutoryEvent["eventType"],
    eventDate: String(r.event_date),
    description: String(r.description ?? ""),
    referenceId: (r.reference_id as string) ?? null,
    amountInr: r.amount_inr == null ? null : Number(r.amount_inr),
    createdAt: String(r.created_at)
  };
}

function toFiling(r: Row): Filing {
  return {
    id: String(r.id),
    companyId: String(r.company_id),
    obligationId: (r.obligation_id as string) ?? null,
    formCode: String(r.form_code ?? ""),
    financialYearEnd: (r.financial_year_end as string) ?? null,
    eventId: (r.event_id as string) ?? null,
    dueDate: String(r.due_date),
    filedDate: (r.filed_date as string) ?? null,
    srn: (r.srn as string) ?? null,
    status: r.status as Filing["status"],
    normalFeeInr: num(r.normal_fee_inr),
    notes: String(r.notes ?? "")
  };
}

function toRegister(r: Row): RegisterRecord {
  return {
    id: String(r.id),
    companyId: String(r.company_id),
    registerCode: String(r.register_code),
    isMaintained: bool(r.is_maintained),
    lastUpdatedDate: (r.last_updated_date as string) ?? null,
    keptAt: String(r.kept_at ?? ""),
    notes: String(r.notes ?? "")
  };
}

/* ------------------------------ companies ------------------------------ */

export function listCompanies(): Company[] {
  ensureDatabaseInitialized();
  return (db.prepare("SELECT * FROM companies ORDER BY name").all() as Row[]).map(toCompany);
}

export function getCompany(id: string): Company | null {
  ensureDatabaseInitialized();
  const row = db.prepare("SELECT * FROM companies WHERE id = ?").get(id) as Row | undefined;
  return row ? toCompany(row) : null;
}

export type CompanyInput = Omit<Company, "id" | "createdAt" | "updatedAt">;

export function createCompany(input: CompanyInput): Company {
  ensureDatabaseInitialized();
  const now = new Date().toISOString();
  const id = `co-${randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO companies (
      id, cin, name, company_class, category, listing_status, is_section8, is_nidhi,
      is_government_company, is_holding_company, is_subsidiary_company, incorporation_date,
      financial_year_end, registered_office_state, registered_office_city, paid_up_capital_inr,
      turnover_inr, net_worth_inr, net_profit_inr, outstanding_loans_debentures_deposits_inr,
      bank_borrowings_inr, outstanding_deposits_inr, number_of_members, accepts_public_deposits,
      cost_records_sector, has_msme_dues_beyond_45_days, created_at, updated_at
    ) VALUES (
      @id, @cin, @name, @companyClass, @category, @listingStatus, @isSection8, @isNidhi,
      @isGovernmentCompany, @isHoldingCompany, @isSubsidiaryCompany, @incorporationDate,
      @financialYearEnd, @registeredOfficeState, @registeredOfficeCity, @paidUpCapitalInr,
      @turnoverInr, @netWorthInr, @netProfitInr, @outstandingLoansDebenturesDepositsInr,
      @bankBorrowingsInr, @outstandingDepositsInr, @numberOfMembers, @acceptsPublicDeposits,
      @costRecordsSector, @hasMsmeDuesBeyond45Days, @createdAt, @updatedAt
    )`
  ).run({
    ...input,
    id,
    hasMsmeDuesBeyond45Days: input.hasMsmeDuesBeyond45Days ? 1 : 0,
    isSection8: input.isSection8 ? 1 : 0,
    isNidhi: input.isNidhi ? 1 : 0,
    isGovernmentCompany: input.isGovernmentCompany ? 1 : 0,
    isHoldingCompany: input.isHoldingCompany ? 1 : 0,
    isSubsidiaryCompany: input.isSubsidiaryCompany ? 1 : 0,
    acceptsPublicDeposits: input.acceptsPublicDeposits ? 1 : 0,
    createdAt: now,
    updatedAt: now
  });
  logAudit(id, "company.created", input.name);
  return getCompany(id)!;
}

/** Partial update of the company master. Only the financial and status fields are editable. */
export function updateCompany(id: string, patch: Partial<CompanyInput>): Company | null {
  ensureDatabaseInitialized();
  const existing = getCompany(id);
  if (!existing) return null;

  const columns: Record<keyof CompanyInput, string> = {
    cin: "cin",
    name: "name",
    companyClass: "company_class",
    category: "category",
    listingStatus: "listing_status",
    isSection8: "is_section8",
    isNidhi: "is_nidhi",
    isGovernmentCompany: "is_government_company",
    isHoldingCompany: "is_holding_company",
    isSubsidiaryCompany: "is_subsidiary_company",
    incorporationDate: "incorporation_date",
    financialYearEnd: "financial_year_end",
    registeredOfficeState: "registered_office_state",
    registeredOfficeCity: "registered_office_city",
    paidUpCapitalInr: "paid_up_capital_inr",
    turnoverInr: "turnover_inr",
    netWorthInr: "net_worth_inr",
    netProfitInr: "net_profit_inr",
    outstandingLoansDebenturesDepositsInr: "outstanding_loans_debentures_deposits_inr",
    bankBorrowingsInr: "bank_borrowings_inr",
    outstandingDepositsInr: "outstanding_deposits_inr",
    numberOfMembers: "number_of_members",
    acceptsPublicDeposits: "accepts_public_deposits",
    costRecordsSector: "cost_records_sector",
    hasMsmeDuesBeyond45Days: "has_msme_dues_beyond_45_days"
  };

  const sets: string[] = [];
  const params: Record<string, unknown> = { id };
  for (const [key, column] of Object.entries(columns) as [keyof CompanyInput, string][]) {
    if (!(key in patch)) continue;
    const value = patch[key];
    sets.push(`${column} = @${key}`);
    params[key] = typeof value === "boolean" ? (value ? 1 : 0) : value;
  }
  if (!sets.length) return existing;

  sets.push("updated_at = @updatedAt");
  params.updatedAt = new Date().toISOString();
  db.prepare(`UPDATE companies SET ${sets.join(", ")} WHERE id = @id`).run(params);
  logAudit(id, "company.updated", Object.keys(patch).join(", "));
  return getCompany(id);
}

/* ------------------------------ child records ------------------------------ */

export function listDirectors(companyId: string): Director[] {
  ensureDatabaseInitialized();
  return (
    db.prepare("SELECT * FROM directors WHERE company_id = ? ORDER BY appointment_date").all(companyId) as Row[]
  ).map(toDirector);
}

export function createDirector(input: Omit<Director, "id">): Director {
  ensureDatabaseInitialized();
  const id = `dir-${randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO directors (id, company_id, din, name, designation, appointment_date, cessation_date, is_woman,
       is_resident_in_india, dsc_expiry_date, last_kyc_financial_year_end)
     VALUES (@id, @companyId, @din, @name, @designation, @appointmentDate, @cessationDate, @isWoman,
       @isResidentInIndia, @dscExpiryDate, @lastKycFinancialYearEnd)`
  ).run({
    ...input,
    id,
    isWoman: input.isWoman ? 1 : 0,
    isResidentInIndia: input.isResidentInIndia ? 1 : 0
  });
  return { ...input, id };
}

export function getDirector(id: string): Director | null {
  ensureDatabaseInitialized();
  const row = db.prepare("SELECT * FROM directors WHERE id = ?").get(id) as Row | undefined;
  return row ? toDirector(row) : null;
}

/**
 * Partial update of a director — the fields the Board tab edits: credentials (DSC expiry,
 * KYC year), designation, residency, and cessation. The identity fields stay put; a wrong
 * DIN is a delete-and-recreate, not an edit.
 */
export function updateDirector(
  id: string,
  patch: Partial<Pick<Director, "designation" | "cessationDate" | "isWoman" | "isResidentInIndia" | "dscExpiryDate" | "lastKycFinancialYearEnd">>
): Director | null {
  ensureDatabaseInitialized();
  const existing = getDirector(id);
  if (!existing) return null;

  const columns: Record<string, string> = {
    designation: "designation",
    cessationDate: "cessation_date",
    isWoman: "is_woman",
    isResidentInIndia: "is_resident_in_india",
    dscExpiryDate: "dsc_expiry_date",
    lastKycFinancialYearEnd: "last_kyc_financial_year_end"
  };
  const sets: string[] = [];
  const params: Record<string, unknown> = { id };
  for (const [key, column] of Object.entries(columns)) {
    if (!(key in patch)) continue;
    const value = patch[key as keyof typeof patch];
    sets.push(`${column} = @${key}`);
    params[key] = typeof value === "boolean" ? (value ? 1 : 0) : value;
  }
  if (!sets.length) return existing;

  db.prepare(`UPDATE directors SET ${sets.join(", ")} WHERE id = @id`).run(params);
  logAudit(existing.companyId, "director.updated", `${existing.name}: ${Object.keys(patch).join(", ")}`);
  return getDirector(id);
}

export function getKmp(id: string): KeyManagerialPersonnel | null {
  ensureDatabaseInitialized();
  const row = db.prepare("SELECT * FROM kmp WHERE id = ?").get(id) as Row | undefined;
  return row ? toKmp(row) : null;
}

export function updateKmp(
  id: string,
  patch: Partial<Pick<KeyManagerialPersonnel, "role" | "cessationDate" | "membershipNumber">>
): KeyManagerialPersonnel | null {
  ensureDatabaseInitialized();
  const existing = getKmp(id);
  if (!existing) return null;

  const columns: Record<string, string> = { role: "role", cessationDate: "cessation_date", membershipNumber: "membership_number" };
  const sets: string[] = [];
  const params: Record<string, unknown> = { id };
  for (const [key, column] of Object.entries(columns)) {
    if (!(key in patch)) continue;
    sets.push(`${column} = @${key}`);
    params[key] = patch[key as keyof typeof patch];
  }
  if (!sets.length) return existing;

  db.prepare(`UPDATE kmp SET ${sets.join(", ")} WHERE id = @id`).run(params);
  logAudit(existing.companyId, "kmp.updated", `${existing.name}: ${Object.keys(patch).join(", ")}`);
  return getKmp(id);
}

export function createKmp(input: Omit<KeyManagerialPersonnel, "id">): KeyManagerialPersonnel {
  ensureDatabaseInitialized();
  const id = `kmp-${randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO kmp (id, company_id, name, role, appointment_date, cessation_date, membership_number)
     VALUES (@id, @companyId, @name, @role, @appointmentDate, @cessationDate, @membershipNumber)`
  ).run({ ...input, id });
  return { ...input, id };
}

export function listKmp(companyId: string): KeyManagerialPersonnel[] {
  ensureDatabaseInitialized();
  return (db.prepare("SELECT * FROM kmp WHERE company_id = ? ORDER BY appointment_date").all(companyId) as Row[]).map(
    toKmp
  );
}

export function listMeetings(companyId: string): Meeting[] {
  ensureDatabaseInitialized();
  return (
    db.prepare("SELECT * FROM meetings WHERE company_id = ? ORDER BY meeting_date DESC").all(companyId) as Row[]
  ).map(toMeeting);
}

export function createMeeting(input: Omit<Meeting, "id">): Meeting {
  ensureDatabaseInitialized();
  const id = `mtg-${randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO meetings (
      id, company_id, meeting_type, meeting_date, notice_date, attendee_count, board_strength_on_date,
      independent_directors_present, shorter_notice_consent_count, is_adjourned, minutes_entered_date, agenda, notes
    ) VALUES (
      @id, @companyId, @meetingType, @meetingDate, @noticeDate, @attendeeCount, @boardStrengthOnDate,
      @independentDirectorsPresent, @shorterNoticeConsentCount, @isAdjourned, @minutesEnteredDate, @agenda, @notes
    )`
  ).run({ ...input, id, isAdjourned: input.isAdjourned ? 1 : 0 });
  logAudit(input.companyId, "meeting.created", `${input.meetingType} on ${input.meetingDate}`);
  return { ...input, id };
}

export function listEvents(companyId: string): StatutoryEvent[] {
  ensureDatabaseInitialized();
  return (
    db.prepare("SELECT * FROM statutory_events WHERE company_id = ? ORDER BY event_date DESC").all(companyId) as Row[]
  ).map(toEvent);
}

export function createEvent(input: Omit<StatutoryEvent, "id" | "createdAt">): StatutoryEvent {
  ensureDatabaseInitialized();
  const id = `evt-${randomUUID().slice(0, 8)}`;
  const createdAt = new Date().toISOString();
  db.prepare(
    `INSERT INTO statutory_events (id, company_id, event_type, event_date, description, reference_id, amount_inr, created_at)
     VALUES (@id, @companyId, @eventType, @eventDate, @description, @referenceId, @amountInr, @createdAt)`
  ).run({ ...input, id, createdAt });
  logAudit(input.companyId, "event.created", `${input.eventType} on ${input.eventDate}`);
  return { ...input, id, createdAt };
}

export function listFilings(companyId: string): Filing[] {
  ensureDatabaseInitialized();
  return (db.prepare("SELECT * FROM filings WHERE company_id = ? ORDER BY due_date DESC").all(companyId) as Row[]).map(
    toFiling
  );
}

export function upsertFiling(input: Omit<Filing, "id"> & { id?: string }): Filing {
  ensureDatabaseInitialized();
  // An obligation already actioned once keeps its row, so re-recording it updates rather
  // than trips the unique index on obligation_id.
  const existing = input.obligationId
    ? (db.prepare("SELECT id FROM filings WHERE obligation_id = ?").get(input.obligationId) as Row | undefined)
    : undefined;
  const id = input.id ?? (existing ? String(existing.id) : `fil-${randomUUID().slice(0, 8)}`);

  db.prepare(
    `INSERT INTO filings (id, company_id, obligation_id, form_code, financial_year_end, event_id, due_date, filed_date, srn, status, normal_fee_inr, notes)
     VALUES (@id, @companyId, @obligationId, @formCode, @financialYearEnd, @eventId, @dueDate, @filedDate, @srn, @status, @normalFeeInr, @notes)
     ON CONFLICT(id) DO UPDATE SET
       filed_date = excluded.filed_date,
       srn = excluded.srn,
       status = excluded.status,
       due_date = excluded.due_date,
       notes = excluded.notes`
  ).run({ ...input, id });
  logAudit(input.companyId, "filing.recorded", `${input.formCode || input.obligationId} ${input.status}`);
  return { ...input, id };
}

/**
 * Record an obligation as discharged (or as not applicable) straight from the calendar.
 * Works for an e-form and for a governance duty alike, because the record is keyed on the
 * obligation id rather than on a form code.
 */
export function recordObligationOutcome(input: {
  companyId: string;
  obligationId: string;
  status: Filing["status"];
  filedDate: string | null;
  srn: string | null;
  notes?: string;
}): Filing | null {
  const context = getCompanyContext(input.companyId);
  if (!context) return null;
  const obligation = context.snapshot.statuses.find((o) => o.id === input.obligationId);
  if (!obligation) return null;

  return upsertFiling({
    companyId: input.companyId,
    obligationId: obligation.id,
    formCode: obligation.formCode ?? "",
    financialYearEnd: obligation.financialYearEnd,
    eventId: obligation.eventId,
    dueDate: obligation.dueDate,
    filedDate: input.status === "filed" ? (input.filedDate ?? todayIso()) : null,
    srn: input.srn,
    status: input.status,
    normalFeeInr: obligation.normalFeeInr,
    notes: input.notes ?? ""
  });
}

export function listRegisters(companyId: string): RegisterRecord[] {
  ensureDatabaseInitialized();
  return (db.prepare("SELECT * FROM registers WHERE company_id = ?").all(companyId) as Row[]).map(toRegister);
}

export function upsertRegister(input: Omit<RegisterRecord, "id"> & { id?: string }): RegisterRecord {
  ensureDatabaseInitialized();
  const id = input.id ?? `reg-${randomUUID().slice(0, 8)}`;
  db.prepare(
    `INSERT INTO registers (id, company_id, register_code, is_maintained, last_updated_date, kept_at, notes)
     VALUES (@id, @companyId, @registerCode, @isMaintained, @lastUpdatedDate, @keptAt, @notes)
     ON CONFLICT(company_id, register_code) DO UPDATE SET
       is_maintained = excluded.is_maintained,
       last_updated_date = excluded.last_updated_date,
       kept_at = excluded.kept_at,
       notes = excluded.notes`
  ).run({ ...input, id, isMaintained: input.isMaintained ? 1 : 0 });
  return { ...input, id };
}

/* ------------------------------ playbook progress ------------------------------ */

/** Completed method-step indices per obligation, for the whole company in one read. */
export function listPlaybookProgress(companyId: string): Record<string, number[]> {
  ensureDatabaseInitialized();
  const rows = db
    .prepare("SELECT obligation_id, step_index FROM playbook_progress WHERE company_id = ? ORDER BY step_index")
    .all(companyId) as Row[];
  const map: Record<string, number[]> = {};
  for (const row of rows) {
    const key = String(row.obligation_id);
    (map[key] ??= []).push(Number(row.step_index));
  }
  return map;
}

export function togglePlaybookStep(input: {
  companyId: string;
  obligationId: string;
  stepIndex: number;
  done: boolean;
}): void {
  ensureDatabaseInitialized();
  if (input.done) {
    db.prepare(
      `INSERT INTO playbook_progress (id, company_id, obligation_id, step_index, completed_at)
       VALUES (@id, @companyId, @obligationId, @stepIndex, @completedAt)
       ON CONFLICT(obligation_id, step_index) DO NOTHING`
    ).run({
      id: `pbp-${randomUUID().slice(0, 8)}`,
      companyId: input.companyId,
      obligationId: input.obligationId,
      stepIndex: input.stepIndex,
      completedAt: new Date().toISOString()
    });
  } else {
    db.prepare("DELETE FROM playbook_progress WHERE obligation_id = ? AND step_index = ?").run(
      input.obligationId,
      input.stepIndex
    );
  }
  logAudit(input.companyId, "playbook.step", `${input.obligationId} step ${input.stepIndex + 1} ${input.done ? "done" : "reopened"}`);
}

/* ------------------------------ documents ------------------------------ */

/**
 * The storage path deliberately stays out of the client-facing record — downloads go
 * through their own route, so the filesystem layout never reaches the browser.
 */
function toDocument(r: Row): DocumentRecord {
  let classification: DocumentClassification | null = null;
  if (r.classification_json) {
    try {
      classification = JSON.parse(String(r.classification_json)) as DocumentClassification;
    } catch {
      classification = null;
    }
  }
  return {
    id: String(r.id),
    companyId: String(r.company_id),
    obligationId: (r.obligation_id as string) ?? null,
    eventId: (r.event_id as string) ?? null,
    originalName: String(r.original_name),
    mimeType: String(r.mime_type ?? ""),
    sizeBytes: num(r.size_bytes),
    documentType: r.document_type as DocumentRecord["documentType"],
    status: r.status as DocumentRecord["status"],
    extractionWarning: (r.extraction_warning as string) ?? null,
    classification,
    uploadedAt: String(r.uploaded_at),
    notes: String(r.notes ?? "")
  };
}

/** Minted BEFORE the file is written, so the row and the path can never disagree. */
export function newDocumentId(): string {
  return `doc-${randomUUID().slice(0, 8)}`;
}

export function insertDocument(input: {
  id: string;
  companyId: string;
  obligationId: string | null;
  eventId: string | null;
  originalName: string;
  mimeType: string;
  storagePath: string;
  sizeBytes: number;
  documentType: DocumentRecord["documentType"];
  status: DocumentRecord["status"];
  extractedText: string;
  extractionWarning: string | null;
  classification: DocumentClassification | null;
  notes?: string;
}): DocumentRecord {
  ensureDatabaseInitialized();
  db.prepare(
    `INSERT INTO documents (id, company_id, obligation_id, event_id, original_name, mime_type, storage_path,
       size_bytes, document_type, status, extracted_text, extraction_warning, classification_json, uploaded_at, notes)
     VALUES (@id, @companyId, @obligationId, @eventId, @originalName, @mimeType, @storagePath,
       @sizeBytes, @documentType, @status, @extractedText, @extractionWarning, @classificationJson, @uploadedAt, @notes)`
  ).run({
    ...input,
    classificationJson: input.classification ? JSON.stringify(input.classification) : null,
    uploadedAt: new Date().toISOString(),
    notes: input.notes ?? ""
  });
  logAudit(input.companyId, "document.uploaded", `${input.originalName} (${input.documentType})`);
  return getDocument(input.id)!;
}

export function listDocuments(companyId: string): DocumentRecord[] {
  ensureDatabaseInitialized();
  return (
    db.prepare("SELECT * FROM documents WHERE company_id = ? ORDER BY uploaded_at DESC").all(companyId) as Row[]
  ).map(toDocument);
}

export function getDocument(id: string): DocumentRecord | null {
  ensureDatabaseInitialized();
  const row = db.prepare("SELECT * FROM documents WHERE id = ?").get(id) as Row | undefined;
  return row ? toDocument(row) : null;
}

/** Server-side only — the one reader of storage_path, for the download route. */
export function getDocumentStoragePath(id: string): { storagePath: string; originalName: string; mimeType: string } | null {
  ensureDatabaseInitialized();
  const row = db.prepare("SELECT storage_path, original_name, mime_type FROM documents WHERE id = ?").get(id) as
    | Row
    | undefined;
  return row
    ? { storagePath: String(row.storage_path), originalName: String(row.original_name), mimeType: String(row.mime_type ?? "") }
    : null;
}

export function attachDocument(id: string, target: { obligationId?: string | null; eventId?: string | null }): DocumentRecord | null {
  ensureDatabaseInitialized();
  const existing = getDocument(id);
  if (!existing) return null;
  db.prepare("UPDATE documents SET obligation_id = @obligationId, event_id = @eventId WHERE id = @id").run({
    id,
    obligationId: target.obligationId !== undefined ? target.obligationId : existing.obligationId,
    eventId: target.eventId !== undefined ? target.eventId : existing.eventId
  });
  return getDocument(id);
}

export function markDocumentApplied(id: string): DocumentRecord | null {
  ensureDatabaseInitialized();
  const existing = getDocument(id);
  if (!existing) return null;
  db.prepare("UPDATE documents SET status = 'applied' WHERE id = ?").run(id);
  logAudit(existing.companyId, "document.applied", `${existing.originalName}: ${existing.classification?.proposal.kind ?? "?"}`);
  return getDocument(id);
}

/** Removes the row and returns the storage path so the route can unlink the file. */
export function deleteDocument(id: string): { storagePath: string } | null {
  ensureDatabaseInitialized();
  const row = db.prepare("SELECT company_id, original_name, storage_path FROM documents WHERE id = ?").get(id) as
    | Row
    | undefined;
  if (!row) return null;
  db.prepare("DELETE FROM documents WHERE id = ?").run(id);
  logAudit(String(row.company_id), "document.deleted", String(row.original_name));
  return { storagePath: String(row.storage_path) };
}

/* ------------------------------ composite reads ------------------------------ */

export interface CompanyContext {
  company: Company;
  directors: Director[];
  kmp: KeyManagerialPersonnel[];
  meetings: Meeting[];
  events: StatutoryEvent[];
  filings: Filing[];
  registers: RegisterRecord[];
  documents: DocumentRecord[];
  /** Completed playbook-step indices per obligation id. */
  playbookProgress: Record<string, number[]>;
  snapshot: ComplianceSnapshot;
}

/** Everything the UI and the AI layer need for one company, in a single read. */
export function getCompanyContext(companyId: string, asOf = todayIso()): CompanyContext | null {
  const company = getCompany(companyId);
  if (!company) return null;

  const meetings = listMeetings(companyId);
  const events = listEvents(companyId);
  const filings = listFilings(companyId);
  const registers = listRegisters(companyId);
  const directors = listDirectors(companyId);

  const snapshot = buildComplianceSnapshot({
    company,
    events,
    meetings,
    filings,
    registers,
    directors,
    financialYearEnds: recentFinancialYearEnds(company, asOf),
    asOf
  });

  return {
    company,
    directors,
    kmp: listKmp(companyId),
    meetings,
    events,
    filings,
    registers,
    documents: listDocuments(companyId),
    playbookProgress: listPlaybookProgress(companyId),
    snapshot
  };
}

/** Portfolio roll-up for the dashboard. */
export function getPortfolio(asOf = todayIso()) {
  const companies = listCompanies();
  return companies.map((company) => {
    const context = getCompanyContext(company.id, asOf)!;
    const action = nextAction(context.snapshot);
    return {
      company,
      healthScore: context.snapshot.healthScore,
      healthGrade: context.snapshot.healthGrade,
      overdueCount: context.snapshot.overdue.length,
      dueSoonCount: context.snapshot.dueSoon.length,
      criticalFindings: context.snapshot.findings.filter((f) => f.severity === "critical").length,
      totalAdditionalFeeInr: context.snapshot.totalAdditionalFeeInr,
      totalCompanyPenaltyInr: context.snapshot.totalCompanyPenaltyInr,
      /** The one thing to do for this company today — same cascade as the company page. */
      nextAction: action ? { title: action.title, severity: action.severity } : null
    };
  });
}

/* ------------------------------ filing agent ------------------------------ */

function toSettings(r: Row): FilingAgentSettings {
  return {
    autonomousMode: bool(r.autonomous_mode),
    driver: (String(r.driver) as FilingDriver) || "simulation",
    autoMarkFiled: bool(r.auto_mark_filed),
    allowMarkWithoutSrn: bool(r.allow_mark_without_srn),
    autoPay: bool(r.auto_pay),
    autoDsc: bool(r.auto_dsc),
    mcaLoginId: String(r.mca_login_id ?? ""),
    mcaSessionToken: String(r.mca_session_token ?? ""),
    updatedAt: String(r.updated_at)
  };
}

function toJob(r: Row): FilingAgentJob {
  let log: JobLogEntry[] = [];
  try {
    log = JSON.parse(String(r.log_json || "[]")) as JobLogEntry[];
  } catch {
    log = [];
  }
  return {
    id: String(r.id),
    companyId: String(r.company_id),
    obligationId: String(r.obligation_id),
    formCode: String(r.form_code ?? ""),
    status: String(r.status) as JobStatus,
    step: String(r.step) as JobStep,
    driver: String(r.driver) as FilingDriver,
    packJson: r.pack_json == null ? null : String(r.pack_json),
    srn: r.srn == null ? null : String(r.srn),
    challanRef: r.challan_ref == null ? null : String(r.challan_ref),
    amountPaidInr: r.amount_paid_inr == null ? null : num(r.amount_paid_inr),
    error: r.error == null ? null : String(r.error),
    log,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at)
  };
}

export function getFilingAgentSettings(): FilingAgentSettings {
  ensureDatabaseInitialized();
  const r = db.prepare("SELECT * FROM filing_agent_settings WHERE id = 1").get() as Row | undefined;
  if (!r) {
    const updatedAt = new Date().toISOString();
    db.prepare(
      `INSERT INTO filing_agent_settings (id, autonomous_mode, driver, auto_mark_filed, allow_mark_without_srn, auto_pay, auto_dsc, mca_login_id, mca_session_token, updated_at)
       VALUES (1, 0, 'simulation', 1, 1, 1, 1, '', '', ?)`
    ).run(updatedAt);
    return getFilingAgentSettings();
  }
  return toSettings(r);
}

export function updateFilingAgentSettings(
  patch: Partial<Omit<FilingAgentSettings, "updatedAt">>
): FilingAgentSettings {
  ensureDatabaseInitialized();
  const cur = getFilingAgentSettings();
  const next: FilingAgentSettings = {
    ...cur,
    ...patch,
    updatedAt: new Date().toISOString()
  };
  db.prepare(
    `UPDATE filing_agent_settings SET
      autonomous_mode = ?, driver = ?, auto_mark_filed = ?, allow_mark_without_srn = ?,
      auto_pay = ?, auto_dsc = ?, mca_login_id = ?, mca_session_token = ?, updated_at = ?
     WHERE id = 1`
  ).run(
    next.autonomousMode ? 1 : 0,
    next.driver,
    next.autoMarkFiled ? 1 : 0,
    next.allowMarkWithoutSrn ? 1 : 0,
    next.autoPay ? 1 : 0,
    next.autoDsc ? 1 : 0,
    next.mcaLoginId,
    next.mcaSessionToken,
    next.updatedAt
  );
  logAudit(null, "filing_agent.settings", `autonomous=${next.autonomousMode} driver=${next.driver}`);
  return next;
}

export function createFilingAgentJob(input: {
  companyId: string;
  obligationId: string;
  formCode: string;
  driver: FilingDriver;
}): FilingAgentJob {
  ensureDatabaseInitialized();
  const id = `job-${randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO filing_agent_jobs
      (id, company_id, obligation_id, form_code, status, step, driver, pack_json, srn, challan_ref, amount_paid_inr, error, log_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'queued', 'queued', ?, NULL, NULL, NULL, NULL, NULL, '[]', ?, ?)`
  ).run(id, input.companyId, input.obligationId, input.formCode, input.driver, now, now);
  logAudit(input.companyId, "filing_agent.job_created", `${input.formCode} ${input.obligationId}`);
  return getFilingAgentJob(id)!;
}

export function getFilingAgentJob(id: string): FilingAgentJob | null {
  ensureDatabaseInitialized();
  const r = db.prepare("SELECT * FROM filing_agent_jobs WHERE id = ?").get(id) as Row | undefined;
  return r ? toJob(r) : null;
}

export function listFilingAgentJobs(companyId: string, obligationId?: string): FilingAgentJob[] {
  ensureDatabaseInitialized();
  if (obligationId) {
    return (
      db
        .prepare(
          "SELECT * FROM filing_agent_jobs WHERE company_id = ? AND obligation_id = ? ORDER BY created_at DESC LIMIT 20"
        )
        .all(companyId, obligationId) as Row[]
    ).map(toJob);
  }
  return (
    db
      .prepare("SELECT * FROM filing_agent_jobs WHERE company_id = ? ORDER BY created_at DESC LIMIT 50")
      .all(companyId) as Row[]
  ).map(toJob);
}

export function updateFilingAgentJob(job: FilingAgentJob): FilingAgentJob {
  ensureDatabaseInitialized();
  db.prepare(
    `UPDATE filing_agent_jobs SET
      status = ?, step = ?, driver = ?, pack_json = ?, srn = ?, challan_ref = ?,
      amount_paid_inr = ?, error = ?, log_json = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    job.status,
    job.step,
    job.driver,
    job.packJson,
    job.srn,
    job.challanRef,
    job.amountPaidInr,
    job.error,
    JSON.stringify(job.log),
    job.updatedAt,
    job.id
  );
  return getFilingAgentJob(job.id)!;
}
