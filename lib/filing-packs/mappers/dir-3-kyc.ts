import { isAfter } from "@/lib/companies-act/dates";
import { field, finalizeFields } from "@/lib/filing-packs/fields";
import { packFee } from "@/lib/filing-packs/common";
import type { FilingPack, PackSignatory } from "@/lib/filing-packs/types";
import type { CompanyContext } from "@/lib/repository";
import type { ObligationStatus } from "@/lib/types";

/**
 * DIR-3 KYC — annual KYC of every individual holding a DIN (Rule 12A).
 *
 * The duty sits on the director, not on the company: the real filing is one form per DIN,
 * so the signatories are the board roster rather than the company's authorised signatory,
 * and the personal particulars the form asks for (PAN, passport, mobile, email, address)
 * are the director's own and are not held in the company file.
 */
export function mapDir3Kyc(context: CompanyContext, obligation: ObligationStatus): FilingPack {
  const { company, directors } = context;
  const formCode = obligation.formCode ?? "DIR-3 KYC";

  // The roster is reckoned as at the 31 March cut-off (Rule 12A), so a director who held
  // a DIN on that date but ceased before the due date still owes the year's KYC.
  const fyEnd = obligation.financialYearEnd;
  const dinHolders = directors.filter(
    (d) => d.din && (!d.cessationDate || (fyEnd !== null && isAfter(d.cessationDate, fyEnd)))
  );
  const roster = dinHolders
    .map((d) => `${d.name} — ${d.din} — last KYC FY ${d.lastKycFinancialYearEnd ?? "never"}`)
    .join("; ");

  const raw = [
    field("company.cin", "Corporate Identity Number (CIN)", company.cin, "company.cin"),
    field("company.name", "Company name", company.name, "company.name"),
    field(
      "kyc.directorsRoster",
      "DIN holders to be KYC-verified",
      roster,
      "directors.din / directors.lastKycFinancialYearEnd"
    ),
    field("obligation.dueDate", `Due date for ${formCode}`, obligation.dueDate, "obligation.dueDate"),
    field("obligation.dueDateBasis", "Due date basis", obligation.dueDateBasis, "obligation.dueDateBasis", false)
  ];

  const { fields, missingFields, status } = finalizeFields(raw);

  const signatories: PackSignatory[] = dinHolders.map((d) => ({
    role: `Director (${d.designation.replace(/-/g, " ")}) — files his or her own KYC`,
    name: d.name,
    detail: `DIN ${d.din}${d.dscExpiryDate ? ` · DSC exp ${d.dscExpiryDate}` : " · DSC expiry not recorded"}`
  }));
  if (!signatories.length) {
    signatories.push({
      role: "DIN holder",
      name: "(not on file)",
      detail: "Add directors under Board before filing"
    });
  }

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
    signatories,
    // Nothing is attached from the company file — proof of identity and address is the
    // director's own and is uploaded on the portal by the director.
    attachments: [],
    citations: obligation.citations.map((c) => ({ provision: c.provision, instrument: c.instrument })),
    instructions: [
      "DIR-3 KYC is filed by the director, not by the company — one form per DIN, not one per company.",
      "Where no particular has changed since the last KYC, the director completes DIR-3 KYC-WEB by verifying the registered mobile and email by OTP; the full DIR-3 KYC eForm is needed only on a first KYC or where a particular has changed.",
      "Log in to the MCA V3 portal with the director's own credentials and open DIR-3 KYC / DIR-3 KYC-WEB.",
      "Check each DIN and name below against the portal, and take the personal particulars (PAN, passport, mobile, email, address) from the director — Sachiv does not hold them.",
      "Affix the director's own Class 3 DSC; the eForm route also needs certification by a practising professional.",
      "A DIN not KYC-verified by the due date is deactivated, which blocks every later e-filing by that director and costs ₹5,000 to reactivate.",
      "After each SRN is generated, return to Sachiv and Mark filed."
    ],
    dueDate: obligation.dueDate,
    dueDateBasis: obligation.dueDateBasis,
    mapper: "dir-3-kyc"
  };
}
