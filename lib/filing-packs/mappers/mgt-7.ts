import { requiresAgm } from "@/lib/companies-act/classification";
import { addDays, addMonths, isAfter, isBefore } from "@/lib/companies-act/dates";
import { field, finalizeFields } from "@/lib/filing-packs/fields";
import {
  defaultSignatories,
  matchDocuments,
  mcaInstructions,
  packFee
} from "@/lib/filing-packs/common";
import { resolveAgmMeeting } from "@/lib/filing-packs/mappers/aoc-4";
import type { FilingPack } from "@/lib/filing-packs/types";
import type { CompanyContext } from "@/lib/repository";
import type { ObligationStatus } from "@/lib/types";

/**
 * MGT-7 / MGT-7A — annual return.
 *
 * Capital and turnover are the company-master figures, not balance-sheet extracts; the
 * labels say so, because the annual return is reconciled against the audited accounts.
 */
export function mapMgt7(context: CompanyContext, obligation: ObligationStatus): FilingPack {
  const { company, directors, meetings } = context;
  const formCode = obligation.formCode ?? "MGT-7";
  const fyEnd = obligation.financialYearEnd;
  const agm = resolveAgmMeeting(context, obligation);

  const abridged = formCode.toUpperCase() === "MGT-7A";
  // An OPC holds no AGM (s.96(1)), so the AGM particulars can never block its annual return.
  const agmApplies = requiresAgm(company);
  const activeDirectors = directors.filter((d) => !d.cessationDate);
  const fyStart = fyEnd ? addDays(addMonths(fyEnd, -12), 1) : null;
  const boardMeetings =
    fyEnd && fyStart
      ? meetings.filter(
          (m) => m.meetingType === "board" && !isBefore(m.meetingDate, fyStart) && !isAfter(m.meetingDate, fyEnd)
        )
      : [];

  const raw = [
    field("company.cin", "Corporate Identity Number (CIN)", company.cin, "company.cin"),
    field("company.name", "Company name", company.name, "company.name"),
    field(
      "company.registeredOffice",
      "Registered office",
      `${company.registeredOfficeCity}, ${company.registeredOfficeState}`,
      "company.registeredOffice*"
    ),
    field("mgt7.fyEnd", "Financial year end", fyEnd, "obligation.financialYearEnd"),
    field(
      "mgt7.abridged",
      "Abridged annual return (MGT-7A)",
      abridged ? "Yes" : "No",
      "obligation.formCode"
    ),
    field(
      "mgt7.agmDate",
      "Date of the annual general meeting",
      agm?.meetingDate ?? null,
      agm ? "meeting.meetingDate" : "meetings.agm",
      agmApplies
    ),
    field("mgt7.agmHeld", "AGM held", agm ? "Yes" : agmApplies ? null : "Not required (OPC, s.96(1))", "meetings.agm", agmApplies),
    field(
      "mgt7.paidUpCapitalInr",
      "Paid-up capital per the company master (INR)",
      company.paidUpCapitalInr,
      "company.paidUpCapitalInr"
    ),
    field(
      "mgt7.turnoverInr",
      "Turnover per the company master (INR)",
      company.turnoverInr,
      "company.turnoverInr"
    ),
    field(
      "mgt7.activeDirectorsCount",
      "Directors in office",
      activeDirectors.length || null,
      "directors (no cessation date)"
    ),
    field(
      "mgt7.boardMeetingsCount",
      "Board meetings held during the financial year",
      boardMeetings.length || null,
      "meetings.board"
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
        code: "mgt-8",
        label: "MGT-8 certification by a Company Secretary in practice",
        required: false,
        hint: "Required under Rule 11(2) only for a listed company, or paid-up capital of ₹10 crore or more, or turnover of ₹50 crore or more"
      }
    ]),
    citations: obligation.citations.map((c) => ({ provision: c.provision, instrument: c.instrument })),
    instructions: mcaInstructions(formCode),
    dueDate: obligation.dueDate,
    dueDateBasis: obligation.dueDateBasis,
    mapper: "mgt-7"
  };
}
