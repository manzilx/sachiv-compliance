import { agmForYear } from "@/lib/compliance";
import { requiresAgm } from "@/lib/companies-act/classification";
import { isAfter } from "@/lib/companies-act/dates";
import { field, finalizeFields } from "@/lib/filing-packs/fields";
import {
  defaultSignatories,
  matchDocuments,
  mcaInstructions,
  packFee
} from "@/lib/filing-packs/common";
import type { FilingPack } from "@/lib/filing-packs/types";
import type { CompanyContext } from "@/lib/repository";
import type { Meeting, ObligationStatus } from "@/lib/types";

/**
 * Mirrors agmForYear's attribution window — after this year end, on or before the next.
 * A meeting 12–15 months out is the next year's AGM season and must not be claimed here.
 */
function withinAgmYear(financialYearEnd: string, iso: string): boolean {
  const nextFyEnd = `${Number(financialYearEnd.slice(0, 4)) + 1}-${financialYearEnd.slice(5)}`;
  return isAfter(iso, financialYearEnd) && !isAfter(iso, nextFyEnd);
}

/**
 * The AGM the annual filings actually run from — attributed by the same rule the
 * compliance engine uses (agmForYear), so the replica and the due-date engine can never
 * disagree about which meeting belongs to which year.
 *
 * Where the year end is unknown or no such meeting is on record the answer is null. The
 * last permissible AGM date is a projection used to compute a due date; it is never the
 * date on which the meeting was held, so it must not be reported to the Registrar as one.
 */
export function resolveAgmMeeting(context: CompanyContext, obligation: ObligationStatus): Meeting | null {
  const fyEnd = obligation.financialYearEnd;
  if (!fyEnd) return null;
  return agmForYear(context.meetings, fyEnd);
}

/**
 * AOC-4 / AOC-4 CFS — filing of the financial statements adopted at the AGM.
 *
 * The balance-sheet and profit-and-loss figures are not in the company file, so they are
 * not pack fields: they are transcribed from the audited financial statements at filing.
 */
export function mapAoc4(context: CompanyContext, obligation: ObligationStatus): FilingPack {
  const { company } = context;
  const formCode = obligation.formCode ?? "AOC-4";
  const fyEnd = obligation.financialYearEnd;
  const agm = resolveAgmMeeting(context, obligation);

  const consolidated = formCode.toUpperCase() === "AOC-4 CFS";
  // An OPC holds no AGM (s.96(1)); its AOC-4 runs 180 days from the year end, so the
  // AGM-linked particulars are informational there, never a gap that blocks the pack.
  const agmApplies = requiresAgm(company);
  const adoption = fyEnd
    ? context.events.find((e) => e.eventType === "annual-accounts-adopted" && withinAgmYear(fyEnd, e.eventDate)) ??
      null
    : null;

  const raw = [
    field("company.cin", "Corporate Identity Number (CIN)", company.cin, "company.cin"),
    field("company.name", "Company name", company.name, "company.name"),
    field(
      "company.registeredOffice",
      "Registered office",
      `${company.registeredOfficeCity}, ${company.registeredOfficeState}`,
      "company.registeredOffice*"
    ),
    field("aoc4.fyEnd", "Financial year end", fyEnd, "obligation.financialYearEnd"),
    field(
      "aoc4.natureOfFinancials",
      "Nature of the financial statements",
      consolidated ? "Consolidated" : "Standalone",
      "obligation.formCode"
    ),
    field(
      "aoc4.agmDate",
      "Date of the annual general meeting",
      agm?.meetingDate ?? null,
      agm ? "meeting.meetingDate" : "meetings.agm",
      agmApplies
    ),
    field(
      "aoc4.adoptedAtAgm",
      "Financial statements adopted at the AGM",
      adoption ? "Yes" : null,
      "event.annual-accounts-adopted",
      agmApplies
    ),
    field("obligation.dueDate", `Due date for ${formCode}`, obligation.dueDate, "obligation.dueDate"),
    field("obligation.dueDateBasis", "Due date basis", obligation.dueDateBasis, "obligation.dueDateBasis", false)
  ];

  const { fields, missingFields, status } = finalizeFields(raw);

  return {
    formCode,
    obligationId: obligation.id,
    title: obligation.title,
    status,
    asOf: context.snapshot.asOf,
    company: { cin: company.cin, name: company.name, id: company.id },
    fields,
    missingFields,
    fee: packFee(obligation),
    signatories: defaultSignatories(context),
    attachments: matchDocuments(context, obligation.id, [
      {
        code: "financial-statements",
        label: consolidated
          ? "Consolidated financial statements (with AOC-1)"
          : "Audited financial statements (balance sheet, profit and loss, cash flow, notes)",
        required: true,
        docTypes: ["financial-statements"],
        hint: "Upload under Documents"
      },
      {
        code: "boards-report",
        label: "Board's report with its annexures (s.134(3))",
        required: true,
        docTypes: ["boards-report"]
      },
      {
        code: "auditors-report",
        label: "Auditor's report (s.143)",
        required: true,
        docTypes: ["auditors-report"]
      }
    ]),
    citations: obligation.citations.map((c) => ({ provision: c.provision, instrument: c.instrument })),
    instructions: mcaInstructions(formCode),
    dueDate: obligation.dueDate,
    dueDateBasis: obligation.dueDateBasis,
    mapper: "aoc-4"
  };
}
