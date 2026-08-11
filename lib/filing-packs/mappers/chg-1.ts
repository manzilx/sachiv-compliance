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

/** CHG-1 — creation / modification of charge. */
export function mapChg1(context: CompanyContext, obligation: ObligationStatus): FilingPack {
  const { company } = context;
  const event = resolveEvent(context, obligation);

  const kind =
    event?.eventType === "charge-modified"
      ? "Modification of charge"
      : event?.eventType === "charge-satisfied"
        ? "Satisfaction (use CHG-4 if applicable)"
        : "Creation of charge";

  const amount = event?.amountInr ?? null;

  const raw = [
    field("company.cin", "Corporate Identity Number (CIN)", company.cin, "company.cin"),
    field("company.name", "Company name", company.name, "company.name"),
    field(
      "company.registeredOffice",
      "Registered office",
      `${company.registeredOfficeCity}, ${company.registeredOfficeState}`,
      "company.registeredOffice*"
    ),
    field("chg.kind", "Nature of filing", kind, event ? "event.eventType" : "—"),
    field("event.eventDate", "Date of creation / modification", event?.eventDate ?? null, "event.eventDate"),
    field(
      "event.amountInr",
      "Amount secured (INR)",
      amount,
      "event.amountInr"
    ),
    field(
      "event.amountInrDisplay",
      "Amount secured (formatted)",
      amount != null ? formatInr(amount) : null,
      "event.amountInr",
      false
    ),
    field("event.description", "Particulars of the charge / instrument", event?.description ?? null, "event.description"),
    field("event.referenceId", "Charge ID / instrument reference", event?.referenceId ?? null, "event.referenceId", false),
    field("obligation.dueDate", "Due date for CHG-1", obligation.dueDate, "obligation.dueDate"),
    field("obligation.dueDateBasis", "Due date basis", obligation.dueDateBasis, "obligation.dueDateBasis", false),
    field(
      "chg.outerLimitNote",
      "Outer limit note",
      "Registration beyond 120 days from creation is not available at the Registrar; condonation under s.87 may be required.",
      "engine.note",
      false
    )
  ];

  const { fields, missingFields, status } = finalizeFields(raw);

  return {
    formCode: obligation.formCode ?? "CHG-1",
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
        code: "instrument",
        label: "Instrument creating / modifying the charge",
        required: true,
        docTypes: ["charge-document"],
        hint: "Upload under Documents"
      },
      {
        code: "board-resolution",
        label: "Board resolution authorising the charge",
        required: true,
        docTypes: ["board-resolution", "minutes"]
      }
    ]),
    citations: obligation.citations.map((c) => ({ provision: c.provision, instrument: c.instrument })),
    instructions: mcaInstructions("CHG-1"),
    dueDate: obligation.dueDate,
    dueDateBasis: obligation.dueDateBasis,
    mapper: "chg-1"
  };
}
