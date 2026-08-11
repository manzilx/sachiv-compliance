import { field, finalizeFields } from "@/lib/filing-packs/fields";
import {
  defaultSignatories,
  matchDocuments,
  mcaInstructions,
  packFee
} from "@/lib/filing-packs/common";
import type { FilingPack } from "@/lib/filing-packs/types";
import type { CompanyContext } from "@/lib/repository";
import type { ObligationStatus } from "@/lib/types";

/**
 * DPT-3 — return of deposits and of money received that is not a deposit.
 *
 * Rule 16 fixes the position as at 31 March, so the cut-off is the financial year end of
 * the obligation and never a date the user picks. The deposit figures themselves are not
 * in the company file and are transcribed from the audited accounts at filing.
 */
export function mapDpt3(context: CompanyContext, obligation: ObligationStatus): FilingPack {
  const { company } = context;

  const raw = [
    field("company.cin", "Corporate Identity Number (CIN)", company.cin, "company.cin"),
    field("company.name", "Company name", company.name, "company.name"),
    field(
      "company.registeredOffice",
      "Registered office",
      `${company.registeredOfficeCity}, ${company.registeredOfficeState}`,
      "company.registeredOffice*"
    ),
    field(
      "dpt3.cutoffDate",
      "Position as at (cut-off date)",
      obligation.financialYearEnd,
      "obligation.financialYearEnd"
    ),
    field(
      "dpt3.paidUpCapitalInr",
      "Paid-up capital per the company master (INR)",
      company.paidUpCapitalInr,
      "company.paidUpCapitalInr"
    ),
    field("obligation.dueDate", "Due date for DPT-3", obligation.dueDate, "obligation.dueDate"),
    field("obligation.dueDateBasis", "Due date basis", obligation.dueDateBasis, "obligation.dueDateBasis", false)
  ];

  const { fields, missingFields, status } = finalizeFields(raw);

  return {
    formCode: obligation.formCode ?? "DPT-3",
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
        code: "auditor-certificate",
        label: "Auditor's certificate",
        required: false,
        hint: "Required when reporting deposits; not needed for a return of exempted receipts only"
      }
    ]),
    citations: obligation.citations.map((c) => ({ provision: c.provision, instrument: c.instrument })),
    instructions: mcaInstructions("DPT-3"),
    dueDate: obligation.dueDate,
    dueDateBasis: obligation.dueDateBasis,
    mapper: "dpt-3"
  };
}
