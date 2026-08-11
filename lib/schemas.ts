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

export const directorInputSchema = z.object({
  din: z.string().regex(/^\d{8}$/, "A DIN is 8 digits"),
  name: z.string().min(2),
  designation: z.enum([
    "director",
    "managing-director",
    "whole-time-director",
    "independent-director",
    "nominee-director",
    "additional-director",
    "alternate-director"
  ]),
  appointmentDate: isoDate,
  isWoman: z.boolean().default(false),
  isResidentInIndia: z.boolean().default(true),
  dscExpiryDate: isoDate.nullable().default(null),
  lastKycFinancialYearEnd: isoDate.nullable().default(null)
});

export const directorPatchSchema = z
  .object({
    designation: z.enum([
      "director",
      "managing-director",
      "whole-time-director",
      "independent-director",
      "nominee-director",
      "additional-director",
      "alternate-director"
    ]),
    cessationDate: isoDate.nullable(),
    isWoman: z.boolean(),
    isResidentInIndia: z.boolean(),
    dscExpiryDate: isoDate.nullable(),
    lastKycFinancialYearEnd: isoDate.nullable()
  })
  .partial();

export const kmpPatchSchema = z
  .object({
    role: z.enum(["managing-director", "ceo", "manager", "company-secretary", "cfo", "whole-time-director"]),
    cessationDate: isoDate.nullable(),
    membershipNumber: z.string().nullable()
  })
  .partial();

export const kmpInputSchema = z.object({
  name: z.string().min(2),
  role: z.enum(["managing-director", "ceo", "manager", "company-secretary", "cfo", "whole-time-director"]),
  appointmentDate: isoDate,
  membershipNumber: z.string().nullable().default(null)
});

/**
 * One payload for the whole onboarding wizard. The cutoff date closes every obligation
 * due before it — the mechanism proven in scripts/seed.mts: a real engagement starts on
 * a date, and history before it belongs to the predecessor's file.
 */
export const onboardInputSchema = z.object({
  company: companyInputSchema,
  directors: z.array(directorInputSchema).default([]),
  kmp: z.array(kmpInputSchema).default([]),
  /** The most recent AGM actually held, where one has been. */
  lastAgmDate: isoDate.nullable().default(null),
  /** Recent board meetings, newest or oldest first — order does not matter. */
  boardMeetingDates: z.array(isoDate).default([]),
  registers: z.array(z.object({ registerCode: z.string().min(1), isMaintained: z.boolean() })).default([]),
  /** Obligations due before this date are closed as handled by the predecessor. */
  onboardedOn: isoDate
});

export const playbookStepSchema = z.object({
  obligationId: z.string().min(1),
  /** Zero-based index into the playbook's steps. */
  stepIndex: z.number().int().nonnegative(),
  done: z.boolean()
});

const copilotContextSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("company") }),
  z.object({
    kind: z.literal("obligation"),
    obligationId: z.string().min(1),
    title: z.string(),
    formCode: z.string().nullable(),
    dueDate: z.string(),
    state: z.string()
  }),
  z.object({
    kind: z.literal("day"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    obligationIds: z.array(z.string())
  }),
  z.object({
    kind: z.literal("finding"),
    key: z.string(),
    title: z.string()
  }),
  z.object({
    kind: z.literal("next-action"),
    title: z.string(),
    why: z.string(),
    severity: z.string(),
    obligationId: z.string().nullable()
  })
]);

export const advisorSchema = z
  .object({
    companyId: z.string().min(1),
    /** Required for mode "ask"; ignored for "brief". */
    question: z.string().optional(),
    mode: z.enum(["ask", "brief"]).default("ask"),
    /** Prior turns (oldest first). Capped server-side. */
    messages: z
      .array(
        z.object({
          role: z.enum(["user", "assistant"]),
          content: z.string().min(1)
        })
      )
      .max(12)
      .optional(),
    context: copilotContextSchema.optional()
  })
  .superRefine((val, ctx) => {
    if (val.mode === "ask" && (!val.question || val.question.trim().length < 3)) {
      ctx.addIssue({
        code: "custom",
        path: ["question"],
        message: "Ask a question of at least a few words"
      });
    }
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

export const filingAgentSettingsSchema = z.object({
  autonomousMode: z.boolean().optional(),
  driver: z.enum(["simulation", "manual"]).optional(),
  autoMarkFiled: z.boolean().optional(),
  allowMarkWithoutSrn: z.boolean().optional(),
  autoPay: z.boolean().optional(),
  autoDsc: z.boolean().optional(),
  mcaLoginId: z.string().optional(),
  mcaSessionToken: z.string().optional()
});

export const filingAgentStartSchema = z.object({
  obligationId: z.string().min(1),
  /** Run the full pipeline immediately (defaults to settings.autonomousMode). */
  runNow: z.boolean().optional()
});

export const filingAgentAdvanceSchema = z.object({
  runAll: z.boolean().optional(),
  force: z.boolean().optional()
});
