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

/** ADT-1 — notice to the Registrar of the auditor appointed, including on a casual vacancy. */
export function mapAdt1(context: CompanyContext, obligation: ObligationStatus): FilingPack {
  const { company } = context;
  const event = resolveEvent(context, obligation);

  const natureOfAppointment =
    event?.eventType === "auditor-appointed"
      ? "Appointment at a general meeting (s.139(1))"
      : event?.eventType === "auditor-casual-vacancy"
        ? "Appointment in a casual vacancy (s.139(8))"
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
    field("adt1.auditorName", "Auditor appointed (as recorded on the event)", event?.description ?? null, "event.description"),
    field("adt1.appointmentDate", "Date of appointment", event?.eventDate ?? null, "event.eventDate"),
    field("adt1.natureOfAppointment", "Nature of the appointment", natureOfAppointment, "event.eventType"),
    field("event.referenceId", "Firm registration number / reference (if recorded)", event?.referenceId ?? null, "event.referenceId", false),
    field("obligation.dueDate", "Due date for ADT-1", obligation.dueDate, "obligation.dueDate"),
    field("obligation.dueDateBasis", "Due date basis", obligation.dueDateBasis, "obligation.dueDateBasis", false)
  ];

  const { fields, missingFields, status } = finalizeFields(raw);

  return {
    formCode: obligation.formCode ?? "ADT-1",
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
        code: "auditor-consent",
        label: "Written consent of the auditor",
        required: true,
        hint: "Obtain from the auditor; not generated in Sachiv"
      },
      {
        code: "auditor-eligibility",
        label: "Certificate of eligibility under s.139 read with Rule 4",
        required: true,
        hint: "Confirms the appointment is within the limits of s.141"
      },
      {
        code: "appointment-resolution",
        label: "Copy of the resolution appointing the auditor",
        required: true,
        docTypes: ["board-resolution", "minutes"],
        hint: "Draft under Drafting if not uploaded"
      }
    ]),
    citations: obligation.citations.map((c) => ({ provision: c.provision, instrument: c.instrument })),
    instructions: mcaInstructions("ADT-1"),
    dueDate: obligation.dueDate,
    dueDateBasis: obligation.dueDateBasis,
    mapper: "adt-1"
  };
}
