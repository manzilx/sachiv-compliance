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

/** MGT-14 — filing of resolutions (special / s.179 board). */
export function mapMgt14(context: CompanyContext, obligation: ObligationStatus): FilingPack {
  const { company } = context;
  const event = resolveEvent(context, obligation);

  const resolutionKind =
    event?.eventType === "board-resolution-s179-passed"
      ? "Board resolution under s.179"
      : event?.eventType === "special-resolution-passed"
        ? "Special resolution"
        : "Resolution (type not recorded)";

  const raw = [
    field("company.cin", "Corporate Identity Number (CIN)", company.cin, "company.cin"),
    field("company.name", "Company name", company.name, "company.name"),
    field(
      "company.registeredOffice",
      "Registered office",
      `${company.registeredOfficeCity}, ${company.registeredOfficeState}`,
      "company.registeredOffice*"
    ),
    field("mgt14.resolutionKind", "Nature of resolution", resolutionKind, event ? "event.eventType" : "—"),
    field("event.eventDate", "Date of resolution / meeting", event?.eventDate ?? null, "event.eventDate"),
    field("event.description", "Particulars of the resolution", event?.description ?? null, "event.description"),
    field("event.referenceId", "Related reference (if any)", event?.referenceId ?? null, "event.referenceId", false),
    field("obligation.dueDate", "Due date for MGT-14", obligation.dueDate, "obligation.dueDate"),
    field("obligation.dueDateBasis", "Due date basis", obligation.dueDateBasis, "obligation.dueDateBasis", false)
  ];

  const { fields, missingFields, status } = finalizeFields(raw);

  return {
    formCode: obligation.formCode ?? "MGT-14",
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
        code: "resolution",
        label: "Certified true copy of the resolution",
        required: true,
        docTypes: ["board-resolution", "minutes"],
        hint: "Draft under Drafting if not uploaded"
      },
      {
        code: "explanatory",
        label: "Explanatory statement (where required)",
        required: false,
        hint: "Special business under s.102"
      }
    ]),
    citations: obligation.citations.map((c) => ({ provision: c.provision, instrument: c.instrument })),
    instructions: mcaInstructions("MGT-14"),
    dueDate: obligation.dueDate,
    dueDateBasis: obligation.dueDateBasis,
    mapper: "mgt-14"
  };
}
