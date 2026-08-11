import { field, finalizeFields } from "@/lib/filing-packs/fields";
import {
  defaultSignatories,
  formPurpose,
  matchDocuments,
  mcaInstructions,
  packFee
} from "@/lib/filing-packs/common";
import type { FilingPack } from "@/lib/filing-packs/types";
import type { CompanyContext } from "@/lib/repository";
import type { ObligationStatus } from "@/lib/types";

/** Fallback pack for any form without a specialised mapper. */
export function mapGeneric(context: CompanyContext, obligation: ObligationStatus): FilingPack {
  const { company } = context;
  const purpose = formPurpose(obligation.formCode);

  const raw = [
    field("company.cin", "Corporate Identity Number (CIN)", company.cin, "company.cin"),
    field("company.name", "Company name", company.name, "company.name"),
    field("company.class", "Company class", company.companyClass, "company.companyClass"),
    field(
      "company.registeredOffice",
      "Registered office",
      `${company.registeredOfficeCity}, ${company.registeredOfficeState}`,
      "company.registeredOffice*"
    ),
    field("obligation.formCode", "e-Form", obligation.formCode, "obligation.formCode", Boolean(obligation.formCode)),
    field("obligation.title", "Obligation", obligation.title, "obligation.title"),
    field("obligation.dueDate", "Due date", obligation.dueDate, "obligation.dueDate"),
    field("obligation.dueDateBasis", "Due date basis", obligation.dueDateBasis, "obligation.dueDateBasis", false),
    field("obligation.financialYearEnd", "Financial year end", obligation.financialYearEnd, "obligation.financialYearEnd", false),
    field("form.purpose", "Form purpose (catalogue)", purpose, "forms.catalogue", false)
  ];

  const { fields, missingFields, status } = finalizeFields(raw);

  return {
    formCode: obligation.formCode,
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
        code: "supporting",
        label: "Supporting documents / evidence",
        required: false,
        hint: "Upload under Documents and link to this obligation"
      }
    ]),
    citations: obligation.citations.map((c) => ({ provision: c.provision, instrument: c.instrument })),
    instructions: mcaInstructions(obligation.formCode),
    dueDate: obligation.dueDate,
    dueDateBasis: obligation.dueDateBasis,
    mapper: "generic"
  };
}
