import { z } from "zod";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected an ISO date, YYYY-MM-DD");
const nonNegative = z.number().nonnegative();

export const companyInputSchema = z.object({
  cin: z.string().min(21).max(21, "A CIN is 21 characters"),
  name: z.string().min(2),
  companyClass: z.enum(["private", "public", "opc"]),
  category: z.enum(["company-limited-by-shares", "company-limited-by-guarantee", "unlimited-company"]),
  listingStatus: z.enum(["listed", "unlisted"]),
  isSection8: z.boolean(),
  isNidhi: z.boolean(),
  isGovernmentCompany: z.boolean(),
  isHoldingCompany: z.boolean(),
  isSubsidiaryCompany: z.boolean(),
  incorporationDate: isoDate,
  financialYearEnd: z.string().regex(/^\d{2}-\d{2}$/, "Expected MM-DD"),
  registeredOfficeState: z.string(),
  registeredOfficeCity: z.string(),
  paidUpCapitalInr: nonNegative,
  turnoverInr: nonNegative,
  netWorthInr: z.number(),
  netProfitInr: z.number(),
  outstandingLoansDebenturesDepositsInr: nonNegative,
  bankBorrowingsInr: nonNegative,
  outstandingDepositsInr: nonNegative,
  numberOfMembers: z.number().int().nonnegative(),
  acceptsPublicDeposits: z.boolean(),
  costRecordsSector: z.enum(["regulated", "non-regulated", "none"]),
  hasMsmeDuesBeyond45Days: z.boolean()
});

export const companyPatchSchema = companyInputSchema.partial();

export const eventInputSchema = z.object({
  eventType: z.enum([
    "incorporation",
    "director-appointed",
    "director-resigned",
    "kmp-appointed",
    "kmp-resigned",
    "auditor-appointed",
    "auditor-casual-vacancy",
    "auditor-resigned",
    "share-allotment",
    "authorised-capital-increase",
    "charge-created",
    "charge-modified",
    "charge-satisfied",
    "special-resolution-passed",
    "board-resolution-s179-passed",
    "sbo-declaration-received",
    "beneficial-interest-declared",
    "registered-office-changed",
    "agm-held",
    "annual-accounts-adopted",
    "cost-audit-report-received",
    "share-capital-received"
  ]),
  eventDate: isoDate,
  description: z.string().default(""),
  referenceId: z.string().nullable().default(null),
  /** Amount secured by a charge, or the consideration for an allotment, in whole rupees. */
  amountInr: z.number().nonnegative().nullable().default(null)
});

export const meetingInputSchema = z.object({
  meetingType: z.enum(["board", "agm", "egm", "audit-committee", "nrc", "csr-committee"]),
  meetingDate: isoDate,
  noticeDate: isoDate.nullable().default(null),
  attendeeCount: z.number().int().nonnegative().default(0),
  boardStrengthOnDate: z.number().int().positive().nullable().default(null),
  independentDirectorsPresent: z.number().int().nonnegative().default(0),
  shorterNoticeConsentCount: z.number().int().nonnegative().nullable().default(null),
  isAdjourned: z.boolean().default(false),
  minutesEnteredDate: isoDate.nullable().default(null),
  agenda: z.string().default(""),
  notes: z.string().default("")
});

export const obligationOutcomeSchema = z.object({
  obligationId: z.string().min(1),
  status: z.enum(["filed", "pending", "not-applicable"]),
  filedDate: isoDate.nullable().default(null),
  srn: z.string().nullable().default(null),
  notes: z.string().default("")
});

export const registerInputSchema = z.object({
  registerCode: z.string().min(1),
  isMaintained: z.boolean(),
  lastUpdatedDate: isoDate.nullable().default(null),
  keptAt: z.string().default("Registered office"),
  notes: z.string().default("")
});

export const advisorSchema = z.object({
  companyId: z.string().min(1),
  question: z.string().min(3, "Ask a question of at least a few words")
});

export const draftSchema = z.object({
  companyId: z.string().min(1),
  documentType: z.enum([
    "board-meeting-notice",
    "board-resolution",
    "agm-notice",
    "board-minutes",
    "compliance-status-letter",
    "condonation-brief"
  ]),
  subject: z.string().default(""),
  meetingDate: isoDate.optional(),
  facts: z.string().default("")
});
