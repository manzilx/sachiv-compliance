/**
 * Domain types for Sachiv — statutory compliance under the Companies Act, 2013.
 *
 * MONEY UNIT RULE: every monetary field is in whole INR (rupees), never lakhs or crores.
 * Fields carry an `Inr` suffix so a threshold comparison can never silently be off by 1e5/1e7.
 * Thresholds in the rule engine are written as `4_00_00_000` style literals for the same reason.
 */

export type CompanyClass = "private" | "public" | "opc";

/** Sub-category that changes which Chapter/threshold set applies. */
export type CompanyCategory =
  | "company-limited-by-shares"
  | "company-limited-by-guarantee"
  | "unlimited-company";

export type ListingStatus = "listed" | "unlisted";

export interface Company {
  id: string;
  /** 21-char Corporate Identity Number. */
  cin: string;
  name: string;
  companyClass: CompanyClass;
  category: CompanyCategory;
  listingStatus: ListingStatus;
  /** Section 8 (not-for-profit) licence holder. */
  isSection8: boolean;
  /** Nidhi / producer / govt company etc. get carve-outs; tracked for advisory flags. */
  isNidhi: boolean;
  isGovernmentCompany: boolean;
  /** Small-company status is DERIVED (see classification.ts) — these are the raw inputs. */
  isHoldingCompany: boolean;
  isSubsidiaryCompany: boolean;
  /** ISO date (YYYY-MM-DD). */
  incorporationDate: string;
  /** Financial year end as MM-DD. Almost always 03-31 under s.2(41). */
  financialYearEnd: string;
  registeredOfficeState: string;
  registeredOfficeCity: string;

  /** Latest audited figures — drive every applicability threshold. */
  paidUpCapitalInr: number;
  turnoverInr: number;
  netWorthInr: number;
  /** Net profit for the immediately preceding FY (s.135 CSR trigger). */
  netProfitInr: number;
  /** Aggregate outstanding loans/debentures/deposits (s.177/149 trigger). */
  outstandingLoansDebenturesDepositsInr: number;
  /** Outstanding borrowings from banks and public financial institutions (s.204/138 trigger). */
  bankBorrowingsInr: number;
  /** Outstanding public deposits (s.138 trigger). */
  outstandingDepositsInr: number;
  numberOfMembers: number;

  /** Whether the company accepts deposits from the public (s.177(9) vigil mechanism). */
  acceptsPublicDeposits: boolean;
  /** Company falls in a sector prescribed under Rule 3 of the Cost Records Rules. */
  costRecordsSector: "regulated" | "non-regulated" | "none";
  /**
   * Whether any amount is due to a micro or small enterprise supplier and outstanding
   * beyond forty-five days. MSME-1 is conditional on this, not on any size threshold, so
   * it cannot be derived — it has to be answered from the ageing of trade payables.
   */
  hasMsmeDuesBeyond45Days: boolean;

  createdAt: string;
  updatedAt: string;
}

export type DirectorDesignation =
  | "director"
  | "managing-director"
  | "whole-time-director"
  | "independent-director"
  | "nominee-director"
  | "additional-director"
  | "alternate-director";

export interface Director {
  id: string;
  companyId: string;
  /** 8-digit Director Identification Number. */
  din: string;
  name: string;
  designation: DirectorDesignation;
  /** ISO date of appointment (board or general meeting, as applicable). */
  appointmentDate: string;
  /** ISO date of cessation/resignation; null while in office. */
  cessationDate: string | null;
  isWoman: boolean;
  /** Resident in India for >= 182 days in the FY (s.149(3)). */
  isResidentInIndia: boolean;
  /** Digital Signature Certificate expiry — blocks e-filing when lapsed. */
  dscExpiryDate: string | null;
  /** DIR-3 KYC filed for the FY ending on this date. */
  lastKycFinancialYearEnd: string | null;
}

export type KmpRole = "managing-director" | "ceo" | "manager" | "company-secretary" | "cfo" | "whole-time-director";

export interface KeyManagerialPersonnel {
  id: string;
  companyId: string;
  name: string;
  role: KmpRole;
  appointmentDate: string;
  cessationDate: string | null;
  /** Membership number for a Company Secretary (ACS/FCS). */
  membershipNumber: string | null;
}

export type MeetingType = "board" | "agm" | "egm" | "audit-committee" | "nrc" | "csr-committee";

export interface Meeting {
  id: string;
  companyId: string;
  meetingType: MeetingType;
  /** ISO date the meeting was (or is to be) held. */
  meetingDate: string;
  /** ISO date the notice was issued — drives the clear-days test. */
  noticeDate: string | null;
  /** Directors/members present. */
  attendeeCount: number;
  /** Total strength of the board on the meeting date (for s.174 quorum). */
  boardStrengthOnDate: number | null;
  /** Independent directors present — relevant to shorter-notice board meetings, s.173(3). */
  independentDirectorsPresent: number;
  /** Members who consented to shorter notice, for s.101(1) proviso. */
  shorterNoticeConsentCount: number | null;
  isAdjourned: boolean;
  /** ISO date the signed minutes were entered in the minutes book (s.118 — 30 days). */
  minutesEnteredDate: string | null;
  agenda: string;
  notes: string;
}

/**
 * A statutory event that triggers one or more filings. This is the heart of the
 * event-driven side of the calendar — see event-obligations.ts.
 */
export type StatutoryEventType =
  | "incorporation"
  | "director-appointed"
  | "director-resigned"
  | "kmp-appointed"
  | "kmp-resigned"
  | "auditor-appointed"
  | "auditor-casual-vacancy"
  | "auditor-resigned"
  | "share-allotment"
  | "authorised-capital-increase"
  | "charge-created"
  | "charge-modified"
  | "charge-satisfied"
  | "special-resolution-passed"
  | "board-resolution-s179-passed"
  | "sbo-declaration-received"
  | "beneficial-interest-declared"
  | "registered-office-changed"
  | "agm-held"
  | "annual-accounts-adopted"
  | "cost-audit-report-received"
  | "share-capital-received";

export interface StatutoryEvent {
  id: string;
  companyId: string;
  eventType: StatutoryEventType;
  /** ISO date the event occurred — the clock for the derived due date. */
  eventDate: string;
  description: string;
  /** Free-form linkage, e.g. DIN, charge id, SRN of a related filing. */
  referenceId: string | null;
  /**
   * Amount in INR where the event has one — the sum secured by a charge, the consideration
   * for an allotment. The charge fee ladder needs this: the ad valorem component beyond
   * sixty days is a percentage of the amount secured.
   */
  amountInr: number | null;
  createdAt: string;
}

export type FilingStatus = "pending" | "filed" | "overdue" | "not-applicable";

export interface Filing {
  id: string;
  companyId: string;
  /**
   * The obligation this record discharges. Set for anything actioned from the calendar,
   * including a governance duty that has no e-form. Where it is null the record is matched
   * back to an obligation on form code plus financial year or event.
   */
  obligationId: string | null;
  /** e-Form code, e.g. "AOC-4", "MGT-7", "DIR-12". Empty for a non-filing duty. */
  formCode: string;
  /** Financial year the filing relates to, as the FY end ISO date (e.g. 2025-03-31). */
  financialYearEnd: string | null;
  /** Event that triggered this filing, when event-driven. */
  eventId: string | null;
  dueDate: string;
  filedDate: string | null;
  /** MCA Service Request Number, once filed. */
  srn: string | null;
  status: FilingStatus;
  /** Normal (non-late) MCA filing fee in INR — the base for s.403 additional fee. */
  normalFeeInr: number;
  notes: string;
}

/* ------------------------------------------------------------------ */
/* Documents — evidence behind the filings.                            */
/* ------------------------------------------------------------------ */

/** The CS document taxonomy the classifier maps into. */
export type DocumentType =
  | "board-resolution"
  | "minutes"
  | "meeting-notice"
  | "mca-challan"
  | "eform-acknowledgement"
  | "financial-statements"
  | "auditors-report"
  | "secretarial-audit-report"
  | "boards-report"
  | "share-certificate"
  | "charge-document"
  | "register-extract"
  | "director-declaration"
  | "certificate-of-incorporation"
  | "other";

export type DocumentStatus = "stored" | "classified" | "applied";

/**
 * One action the classifier may PROPOSE from a document. Nothing is ever applied
 * automatically — the proposal renders with the exact fields it would write and the user
 * clicks Apply. A guessed SRN in the register is worse than no proposal, so every field
 * the model was not certain of is null.
 */
export type DocumentProposal =
  | {
      kind: "mark-filing-filed";
      /** The open obligation the acknowledgement matches, from THIS company's calendar. */
      obligationId: string;
      filedDate: string | null;
      srn: string | null;
      reason: string;
    }
  | {
      kind: "record-event";
      eventType: StatutoryEventType;
      eventDate: string | null;
      description: string;
      amountInr: number | null;
      reason: string;
    }
  | {
      kind: "record-meeting";
      meetingType: "board" | "agm" | "egm";
      meetingDate: string | null;
      attendeeCount: number | null;
      reason: string;
    }
  | { kind: "none"; reason: string };

export interface DocumentClassification {
  documentType: DocumentType;
  /** 0–1, the model's own stated confidence — display only, never a gate. */
  confidence: number;
  summary: string;
  proposal: DocumentProposal;
}

/**
 * Client-facing document record. The storage path is deliberately NOT here — downloads go
 * through a dedicated route, so the filesystem layout never reaches the browser.
 */
export interface DocumentRecord {
  id: string;
  companyId: string;
  /** Obligation this document evidences, where attached. */
  obligationId: string | null;
  eventId: string | null;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  documentType: DocumentType;
  status: DocumentStatus;
  /** Present when extraction had a problem worth telling the user about. */
  extractionWarning: string | null;
  classification: DocumentClassification | null;
  uploadedAt: string;
  notes: string;
}

/** Statutory registers under s.85/88/170/186/187/189 and the SH/BEN rules. */
export interface RegisterRecord {
  id: string;
  companyId: string;
  /** Register code from the registers.ts catalogue, e.g. "MGT-1", "CHG-7", "MBP-4". */
  registerCode: string;
  isMaintained: boolean;
  /** ISO date the register was last written up. */
  lastUpdatedDate: string | null;
  /** Where it is kept — registered office unless a s.94 special resolution says otherwise. */
  keptAt: string;
  notes: string;
}

/* ------------------------------------------------------------------ */
/* Engine outputs — derived, never persisted as source of truth.       */
/* ------------------------------------------------------------------ */

/** Every rule result carries its own citation so the CS can verify it against the bare Act. */
export interface Citation {
  /** e.g. "s.92(4)" or "Rule 12A". */
  provision: string;
  /** e.g. "Companies Act, 2013" or "Companies (Appointment and Qualification of Directors) Rules, 2014". */
  instrument: string;
}

export type ObligationSource = "annual" | "event" | "meeting" | "governance";

export type ObligationSeverity = "critical" | "high" | "medium" | "low";

export interface Obligation {
  /** Deterministic id so regenerating the calendar does not duplicate rows. */
  id: string;
  companyId: string;
  source: ObligationSource;
  /** e-Form code where the obligation is a filing; null for non-filing duties. */
  formCode: string | null;
  /**
   * Stable key for looking up the practitioner playbook — the form code for a filing,
   * the governance key ("agm", "mbp-1") for a duty. Separate from `id`, which is composite
   * and carries the company and financial year.
   */
  guidanceKey: string;
  title: string;
  description: string;
  citations: Citation[];
  dueDate: string;
  /** Plain-English explanation of how dueDate was computed. */
  dueDateBasis: string;
  severity: ObligationSeverity;
  financialYearEnd: string | null;
  eventId: string | null;
  /** Normal MCA fee used to price the s.403 additional fee. */
  normalFeeInr: number;
}

export type ObligationState = "upcoming" | "due-soon" | "overdue" | "completed" | "not-applicable";

export interface ObligationStatus extends Obligation {
  state: ObligationState;
  /** Negative when overdue. */
  daysRemaining: number;
  filedDate: string | null;
  srn: string | null;
  /** Late-filing exposure, computed only when overdue or filed late. */
  exposure: PenaltyExposure | null;
}

export interface PenaltyExposure {
  daysLate: number;
  /** s.403 additional fee (multiple of normal fee, or flat per-day for AOC-4/MGT-7). */
  additionalFeeInr: number;
  additionalFeeBasis: string;
  /** Section-specific monetary penalty on the company. */
  companyPenaltyInr: number;
  /** Section-specific monetary penalty on each officer in default. */
  officerPenaltyInr: number;
  penaltyBasis: string;
  citations: Citation[];
}

/** Result of a single applicability test (CSR, secretarial audit, woman director, …). */
export interface ApplicabilityResult {
  key: string;
  label: string;
  applicable: boolean;
  /** Why the test passed or failed, with the actual figures substituted in. */
  reason: string;
  citations: Citation[];
  /** What the company must actually do when applicable. */
  requirement: string;
}

export interface ComplianceFinding {
  key: string;
  title: string;
  detail: string;
  severity: ObligationSeverity;
  citations: Citation[];
}

export interface CompanyProfile {
  company: Company;
  /** Derived classification flags — small company, board-meeting relaxation, etc. */
  isSmallCompany: boolean;
  smallCompanyReason: string;
  /** OPC and small companies get the s.173(5) two-meetings-a-year relaxation. */
  hasBoardMeetingRelaxation: boolean;
  requiresAgm: boolean;
  applicability: ApplicabilityResult[];
}
