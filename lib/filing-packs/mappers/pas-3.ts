import { formatInr } from "@/lib/companies-act/classification";
import { field, finalizeFields } from "@/lib/filing-packs/fields";
import {
  defaultSignatories,
  matchDocuments,
  mcaInstructions,
  packFee,
  resolveEvent
} from "@/lib/filing-packs/common";
import type { FilingPack } from "@/lib/filing-packs/types";
import type { CompanyContext } from "@/lib/repository";
import type { ObligationStatus } from "@/lib/types";

/**
 * PAS-3 — return of allotment. The allottee particulars are not in the company file;
 * they come from the list of allottees attached under Rule 12 of the PAS Rules.
 */
export function mapPas3(context: CompanyContext, obligation: ObligationStatus): FilingPack {
  const { company } = context;
  const event = resolveEvent(context, obligation);

  const consideration = event?.amountInr ?? null;

  const raw = [
    field("company.cin", "Corporate Identity Number (CIN)", company.cin, "company.cin"),
    field("company.name", "Company name", company.name, "company.name"),
    field(
      "company.registeredOffice",
      "Registered office",
      `${company.registeredOfficeCity}, ${company.registeredOfficeState}`,
      "company.registeredOffice*"
    ),
    field("pas3.allotmentDate", "Date of allotment", event?.eventDate ?? null, "event.eventDate"),
    field(
      "pas3.securitiesDescription",
      "Securities allotted (as recorded on the event)",
      event?.description ?? null,
      "event.description"
    ),
    field("pas3.considerationInr", "Consideration received (INR)", consideration, "event.amountInr"),
    field(
      "pas3.considerationInrDisplay",
      "Consideration received (formatted)",
      consideration != null ? formatInr(consideration) : null,
      "event.amountInr",
      false
    ),
    field("event.referenceId", "Related reference (if any)", event?.referenceId ?? null, "event.referenceId", false),
    field("obligation.dueDate", "Due date for PAS-3", obligation.dueDate, "obligation.dueDate"),
    field("obligation.dueDateBasis", "Due date basis", obligation.dueDateBasis, "obligation.dueDateBasis", false)
  ];

  const { fields, missingFields, status } = finalizeFields(raw);

  return {
    formCode: obligation.formCode ?? "PAS-3",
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
        code: "allottee-list",
        label: "Complete list of allottees (Rule 12)",
        required: true,
        docTypes: ["register-extract"],
        hint: "Name, address, occupation, number of securities and consideration for every allottee"
      }
    ]),
    citations: obligation.citations.map((c) => ({ provision: c.provision, instrument: c.instrument })),
    instructions: mcaInstructions("PAS-3"),
    dueDate: obligation.dueDate,
    dueDateBasis: obligation.dueDateBasis,
    mapper: "pas-3"
  };
}
