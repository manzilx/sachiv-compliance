import { field, finalizeFields } from "@/lib/filing-packs/fields";
import {
  defaultSignatories,
  mcaInstructions,
  packFee
} from "@/lib/filing-packs/common";
import type { FilingPack } from "@/lib/filing-packs/types";
import type { CompanyContext } from "@/lib/repository";
import type { ObligationStatus } from "@/lib/types";

/**
 * MSME-1 — half-yearly return of dues outstanding to micro and small enterprise suppliers.
 *
 * The half year is read off the due date the calendar emitted: 31 October closes the April
 * to September half, 30 April the October to March half. The supplier-level particulars the
 * Specified Companies Order, 2019 asks for — supplier name, amount due, the date from which
 * it has been due and the reasons for the delay — are in the trade payables ageing, not in
 * the company file, so they are keyed in on the portal rather than mapped here.
 */
export function mapMsme1(context: CompanyContext, obligation: ObligationStatus): FilingPack {
  const { company } = context;

  const dueMonth = Number(obligation.dueDate.slice(5, 7));
  const halfYearPeriod =
    dueMonth === 10 ? "1 April – 30 September" : dueMonth === 4 ? "1 October – 31 March" : null;

  const raw = [
    field("company.cin", "Corporate Identity Number (CIN)", company.cin, "company.cin"),
    field("company.name", "Company name", company.name, "company.name"),
    field(
      "company.registeredOffice",
      "Registered office",
      `${company.registeredOfficeCity}, ${company.registeredOfficeState}`,
      "company.registeredOffice*"
    ),
    field("msme1.halfYearPeriod", "Half year covered by the return", halfYearPeriod, "obligation.dueDate"),
    field("obligation.dueDate", "Due date for MSME-1", obligation.dueDate, "obligation.dueDate"),
    field("obligation.dueDateBasis", "Due date basis", obligation.dueDateBasis, "obligation.dueDateBasis", false)
  ];

  const { fields, missingFields, status } = finalizeFields(raw);

  return {
    formCode: obligation.formCode ?? "MSME-1",
    obligationId: obligation.id,
    title: obligation.title,
    status,
    asOf: context.snapshot.asOf,
    company: { cin: company.cin, name: company.name, id: company.id },
    fields,
    missingFields,
    fee: packFee(obligation),
    signatories: defaultSignatories(context),
    // No attachment is taken on the portal — the supplier particulars are keyed into the form.
    attachments: [],
    citations: obligation.citations.map((c) => ({ provision: c.provision, instrument: c.instrument })),
    instructions: mcaInstructions("MSME-1"),
    dueDate: obligation.dueDate,
    dueDateBasis: obligation.dueDateBasis,
    mapper: "msme-1"
  };
}
