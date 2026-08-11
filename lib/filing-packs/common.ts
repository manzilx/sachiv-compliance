import { getForm } from "@/lib/companies-act/forms";
import type { PackAttachment, PackFee, PackSignatory } from "@/lib/filing-packs/types";
import type { CompanyContext } from "@/lib/repository";
import type { ObligationStatus, StatutoryEvent } from "@/lib/types";

export function companyHeaderFields(context: CompanyContext) {
  const { company } = context;
  return { company };
}

export function resolveEvent(context: CompanyContext, obligation: ObligationStatus): StatutoryEvent | null {
  if (!obligation.eventId) return null;
  return context.events.find((e) => e.id === obligation.eventId) ?? null;
}

export function packFee(obligation: ObligationStatus): PackFee {
  const exp = obligation.exposure;
  return {
    normalFeeInr: obligation.normalFeeInr,
    additionalFeeInr: exp?.additionalFeeInr ?? 0,
    companyPenaltyInr: exp?.companyPenaltyInr ?? 0,
    officerPenaltyInr: exp?.officerPenaltyInr ?? 0,
    feeBasis: exp
      ? `${exp.additionalFeeBasis} ${exp.penaltyBasis}`.trim()
      : obligation.normalFeeInr
        ? `Normal fee ₹${obligation.normalFeeInr} (no late exposure computed).`
        : "No fee recorded on this obligation."
  };
}

export function defaultSignatories(context: CompanyContext): PackSignatory[] {
  const cs = context.kmp.find((k) => !k.cessationDate && k.role === "company-secretary");
  const directors = context.directors.filter((d) => !d.cessationDate);
  const list: PackSignatory[] = [];
  if (cs) {
    list.push({
      role: "Company Secretary (authorised signatory)",
      name: cs.name,
      detail: cs.membershipNumber ? `Membership ${cs.membershipNumber}` : "Membership number not on file"
    });
  }
  for (const d of directors.slice(0, 2)) {
    list.push({
      role: `Director (${d.designation.replace(/-/g, " ")})`,
      name: d.name,
      detail: `DIN ${d.din}${d.dscExpiryDate ? ` · DSC exp ${d.dscExpiryDate}` : " · DSC expiry not recorded"}`
    });
  }
  if (!list.length) {
    list.push({
      role: "Authorised signatory",
      name: "(not on file)",
      detail: "Add directors or CS under Board before filing"
    });
  }
  return list;
}

export function matchDocuments(
  context: CompanyContext,
  obligationId: string,
  wanted: { code: string; label: string; required: boolean; docTypes?: string[]; hint?: string }[]
): PackAttachment[] {
  return wanted.map((w) => {
    const hit = context.documents.find(
      (d) =>
        d.obligationId === obligationId ||
        (w.docTypes?.includes(d.documentType) ?? false)
    );
    if (hit) {
      return {
        code: w.code,
        label: w.label,
        required: w.required,
        status: "on-file" as const,
        documentId: hit.id,
        hint: w.hint
      };
    }
    return {
      code: w.code,
      label: w.label,
      required: w.required,
      status: w.code.startsWith("gen-") ? ("generate" as const) : ("missing" as const),
      hint: w.hint
    };
  });
}

export function mcaInstructions(formCode: string | null): string[] {
  const code = formCode ?? "the form";
  return [
    "Log in to the MCA V3 portal as the company or professional Business User.",
    `Open Company e-Filing and select ${code}.`,
    "Enter the CIN — master data will pre-populate; reconcile against this pack and resolve mismatches before continue.",
    "Copy each field below into the web form. Do not invent values that this pack marks missing.",
    "Upload attachments listed as required.",
    "Affix Class 3 DSC of the authorised signatory (associated on MCA).",
    "Pay the normal fee and any additional fee shown; keep the challan.",
    "After SRN is generated, return to Sachiv and Mark filed with the SRN."
  ];
}

export function formPurpose(formCode: string | null): string | null {
  if (!formCode) return null;
  try {
    return getForm(formCode)?.purpose ?? null;
  } catch {
    return null;
  }
}
