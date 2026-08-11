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
 * DIR-12 — appointment / cessation of director (and related KMP filings share event data).
 * Fields are drawn from company + linked event + director matched by DIN/referenceId/name.
 */
export function mapDir12(context: CompanyContext, obligation: ObligationStatus): FilingPack {
  const { company, directors } = context;
  const event = resolveEvent(context, obligation);

  const ref = event?.referenceId?.trim() || null;
  const director =
    directors.find((d) => ref && d.din === ref) ||
    directors.find((d) => ref && d.id === ref) ||
    (event
      ? directors.find(
          (d) =>
            d.appointmentDate === event.eventDate ||
            d.cessationDate === event.eventDate ||
            (event.description && d.name && event.description.toLowerCase().includes(d.name.toLowerCase()))
        )
      : undefined) ||
    null;

  const isCessation =
    event?.eventType === "director-resigned" ||
    event?.eventType === "kmp-resigned" ||
    Boolean(director?.cessationDate);

  const purpose = isCessation ? "Cessation / resignation" : "Appointment";

  const raw = [
    field("company.cin", "Corporate Identity Number (CIN)", company.cin, "company.cin"),
    field("company.name", "Company name", company.name, "company.name"),
    field(
      "company.registeredOffice",
      "Registered office",
      `${company.registeredOfficeCity}, ${company.registeredOfficeState}`,
      "company.registeredOffice*"
    ),
    field("dir12.purpose", "Purpose of filing", purpose, event ? "event.eventType" : "inferred"),
    field("director.din", "DIN", director?.din ?? ref, director ? "director.din" : "event.referenceId"),
    field("director.name", "Name of director", director?.name ?? null, director ? "director.name" : "—"),
    field(
      "director.designation",
      "Designation",
      director?.designation?.replace(/-/g, " ") ?? null,
      director ? "director.designation" : "—"
    ),
    field(
      "director.appointmentDate",
      "Date of appointment",
      isCessation ? null : director?.appointmentDate ?? event?.eventDate ?? null,
      director?.appointmentDate ? "director.appointmentDate" : "event.eventDate",
      !isCessation
    ),
    field(
      "director.cessationDate",
      "Date of cessation",
      isCessation ? director?.cessationDate ?? event?.eventDate ?? null : null,
      director?.cessationDate ? "director.cessationDate" : "event.eventDate",
      isCessation
    ),
    field("event.eventDate", "Event date (clock start)", event?.eventDate ?? null, "event.eventDate"),
    field("event.description", "Event description", event?.description ?? null, "event.description", false),
    field(
      "director.isWoman",
      "Woman director",
      director ? (director.isWoman ? "Yes" : "No") : null,
      "director.isWoman",
      false
    ),
    field(
      "director.resident",
      "Resident in India (s.149(3))",
      director ? (director.isResidentInIndia ? "Yes" : "No") : null,
      "director.isResidentInIndia",
      false
    ),
    field("obligation.dueDate", "Due date for DIR-12", obligation.dueDate, "obligation.dueDate"),
    field("obligation.dueDateBasis", "Due date basis", obligation.dueDateBasis, "obligation.dueDateBasis", false)
  ];

  const { fields, missingFields, status } = finalizeFields(raw);

  return {
    formCode: obligation.formCode ?? "DIR-12",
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
        code: "board-resolution",
        label: "Board resolution for appointment / noting resignation",
        required: true,
        docTypes: ["board-resolution", "minutes"],
        hint: "Draft under Drafting → Board resolution if not on file"
      },
      {
        code: "gen-dir8",
        label: "DIR-8 / consent (as applicable)",
        required: false,
        hint: "Obtain from the director; not generated in Sachiv"
      },
      {
        code: "gen-interest",
        label: "MBP-1 disclosure of interest (if appointment)",
        required: !isCessation,
        hint: "Required on appointment; mark N/A only if not applicable"
      }
    ]),
    citations: obligation.citations.map((c) => ({ provision: c.provision, instrument: c.instrument })),
    instructions: mcaInstructions("DIR-12"),
    dueDate: obligation.dueDate,
    dueDateBasis: obligation.dueDateBasis,
    mapper: "dir-12"
  };
}
