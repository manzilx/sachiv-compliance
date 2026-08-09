/**
 * Late-filing exposure: the s.403 additional fee plus the section-specific monetary
 * penalty that bites independently of the fee.
 *
 * Two separate things are computed and must not be conflated:
 *   1. ADDITIONAL FEE — payable to the Registrar with the belated form (s.403).
 *   2. PENALTY — imposed by the adjudicating officer under the operative section
 *      (s.92(5), s.137(3), s.117(2) …). Paying the additional fee does not extinguish it.
 */

import { CRORE, LAKH, cite } from "@/lib/companies-act/classification";
import { getForm, type FeeRegime } from "@/lib/companies-act/forms";
import { diffDays } from "@/lib/companies-act/dates";
import type { Citation, PenaltyExposure } from "@/lib/types";

const FEE_RULES = "Companies (Registration Offices and Fees) Rules, 2014";
const CHARGE_RULES = "Companies (Registration of Charges) Rules, 2014";

/** Flat per-day additional fee for the annual-filing family, in force since 1 July 2018. */
export const ANNUAL_FILING_PER_DAY_FEE = 100;

/**
 * The standard additional-fee slab table under s.403. Forms filed under s.139 (ADT-1) and
 * s.157 get an extra concessional first row of one times the normal fee up to 15 days.
 */
export function slabMultiple(daysLate: number, concessionalFirstSlab = false): { multiple: number; band: string } {
  if (daysLate <= 0) return { multiple: 0, band: "filed within time" };
  if (concessionalFirstSlab && daysLate <= 15) return { multiple: 1, band: "up to 15 days" };
  if (daysLate <= 30) return { multiple: 2, band: concessionalFirstSlab ? "more than 15 and up to 30 days" : "up to 30 days" };
  if (daysLate <= 60) return { multiple: 4, band: "more than 30 and up to 60 days" };
  if (daysLate <= 90) return { multiple: 6, band: "more than 60 and up to 90 days" };
  if (daysLate <= 180) return { multiple: 10, band: "more than 90 and up to 180 days" };
  return { multiple: 12, band: "beyond 180 days" };
}

export interface ChargeFeeResult {
  additionalFeeInr: number;
  adValoremFeeInr: number;
  totalInr: number;
  basis: string;
  /** Beyond the outer limit the Registrar cannot register at all — s.87 condonation needed. */
  requiresCondonation: boolean;
  citations: Citation[];
}

/**
 * Charge registration fees for a charge created on or after 2 November 2018.
 * The window is 30 days at normal fee, then a multiple, then a multiple plus an ad valorem
 * fee on the amount secured, and beyond 120 days the form is not registrable at all.
 */
export function chargeCreationFee(input: {
  normalFeeInr: number;
  daysFromCreation: number;
  amountSecuredInr: number;
  isSmallCompanyOrOpc: boolean;
}): ChargeFeeResult {
  const { normalFeeInr, daysFromCreation, amountSecuredInr, isSmallCompanyOrOpc } = input;
  const citations = [cite("s.77 and s.86"), cite("Rule 12 and the Annexure", CHARGE_RULES)];

  if (daysFromCreation <= 30) {
    return {
      additionalFeeInr: 0,
      adValoremFeeInr: 0,
      totalInr: normalFeeInr,
      basis: "Filed within the 30-day period in s.77(1) — normal fee only.",
      requiresCondonation: false,
      citations
    };
  }

  if (daysFromCreation <= 60) {
    const multiple = isSmallCompanyOrOpc ? 3 : 6;
    const additional = normalFeeInr * (multiple - 1);
    return {
      additionalFeeInr: additional,
      adValoremFeeInr: 0,
      totalInr: normalFeeInr * multiple,
      basis: `Filed on day ${daysFromCreation} — first proviso to s.77(1) allows registration within 60 days at ${multiple} times the normal fee${isSmallCompanyOrOpc ? " (small company / OPC rate)" : ""}.`,
      requiresCondonation: false,
      citations
    };
  }

  if (daysFromCreation <= 120) {
    const multiple = 6;
    const rate = isSmallCompanyOrOpc ? 0.00025 : 0.0005;
    const cap = isSmallCompanyOrOpc ? 1 * LAKH : 5 * LAKH;
    const adValorem = Math.min(Math.round(amountSecuredInr * rate), cap);
    const additional = normalFeeInr * (multiple - 1);
    return {
      additionalFeeInr: additional,
      adValoremFeeInr: adValorem,
      totalInr: normalFeeInr * multiple + adValorem,
      basis:
        `Filed on day ${daysFromCreation} — second proviso to s.77(1) allows registration within 120 days at ` +
        `${multiple} times the normal fee plus an ad valorem fee of ${(rate * 100).toFixed(3)}% of the ` +
        `amount secured, capped at ₹${(cap / LAKH).toFixed(0)} lakh${isSmallCompanyOrOpc ? " (small company / OPC rate)" : ""}.`,
      requiresCondonation: false,
      citations
    };
  }

  return {
    additionalFeeInr: 0,
    adValoremFeeInr: 0,
    totalInr: 0,
    basis:
      `Day ${daysFromCreation} is beyond the 120-day outer limit in the second proviso to s.77(1). ` +
      "The Registrar cannot register the charge; apply to the Central Government for condonation of delay under s.87 in Form CHG-8.",
    requiresCondonation: true,
    citations
  };
}

/** CHG-4 satisfaction: 30 days at normal fee, additional fee up to 300 days, then s.87. */
export function chargeSatisfactionFee(input: {
  normalFeeInr: number;
  daysFromSatisfaction: number;
  isSmallCompanyOrOpc: boolean;
}): ChargeFeeResult {
  const { normalFeeInr, daysFromSatisfaction, isSmallCompanyOrOpc } = input;
  const citations = [cite("s.82 and s.87"), cite("Rule 12 and the Annexure", CHARGE_RULES)];

  if (daysFromSatisfaction <= 30) {
    return {
      additionalFeeInr: 0,
      adValoremFeeInr: 0,
      totalInr: normalFeeInr,
      basis: "Filed within the 30-day period in s.82(1) — normal fee only.",
      requiresCondonation: false,
      citations
    };
  }
  if (daysFromSatisfaction <= 300) {
    const multiple = isSmallCompanyOrOpc ? 3 : 6;
    return {
      additionalFeeInr: normalFeeInr * (multiple - 1),
      adValoremFeeInr: 0,
      totalInr: normalFeeInr * multiple,
      basis: `Filed on day ${daysFromSatisfaction} — the proviso to s.82(1) permits filing within 300 days on payment of additional fee at ${multiple} times the normal fee.`,
      requiresCondonation: false,
      citations
    };
  }
  return {
    additionalFeeInr: 0,
    adValoremFeeInr: 0,
    totalInr: 0,
    basis: `Day ${daysFromSatisfaction} is beyond 300 days — apply for condonation of delay under s.87 in Form CHG-8.`,
    requiresCondonation: true,
    citations
  };
}

/**
 * Section-specific penalty rules. `base` is the one-time penalty, `perDay` the continuing
 * penalty for each day after the first, and `cap` the statutory maximum. A `cap` of null
 * means the section prescribes no ceiling.
 */
export interface PenaltyRule {
  key: string;
  label: string;
  citations: Citation[];
  companyBaseInr: number;
  companyPerDayInr: number;
  companyCapInr: number | null;
  officerBaseInr: number;
  officerPerDayInr: number;
  officerCapInr: number | null;
  note?: string;
}

export const PENALTY_RULES: Record<string, PenaltyRule> = {
  "annual-return": {
    key: "annual-return",
    label: "Failure to file the annual return",
    citations: [cite("s.92(5)")],
    companyBaseInr: 10_000,
    companyPerDayInr: 100,
    companyCapInr: 2 * LAKH,
    officerBaseInr: 10_000,
    officerPerDayInr: 100,
    officerCapInr: 50_000
  },
  "financial-statements": {
    key: "financial-statements",
    label: "Failure to file the financial statements",
    citations: [cite("s.137(3)")],
    companyBaseInr: 10_000,
    companyPerDayInr: 100,
    companyCapInr: 2 * LAKH,
    officerBaseInr: 10_000,
    officerPerDayInr: 100,
    officerCapInr: 50_000,
    note: "The officer-side penalty falls on the managing director and the Chief Financial Officer, or in their absence on any director charged by the Board, and in the absence of all of them on every director."
  },
  resolutions: {
    key: "resolutions",
    label: "Failure to file a resolution or agreement",
    citations: [cite("s.117(2)")],
    companyBaseInr: 10_000,
    companyPerDayInr: 100,
    companyCapInr: 2 * LAKH,
    officerBaseInr: 10_000,
    officerPerDayInr: 100,
    officerCapInr: 50_000
  },
  "board-meetings": {
    key: "board-meetings",
    label: "Contravention of Chapter XII where no specific penalty is provided (board meetings, quorum)",
    citations: [cite("s.172")],
    companyBaseInr: 50_000,
    companyPerDayInr: 500,
    companyCapInr: 3 * LAKH,
    officerBaseInr: 50_000,
    officerPerDayInr: 500,
    officerCapInr: 1 * LAKH
  },
  agm: {
    key: "agm",
    label: "Failure to hold the annual general meeting",
    citations: [cite("s.99")],
    companyBaseInr: 1 * LAKH,
    companyPerDayInr: 5_000,
    companyCapInr: null,
    officerBaseInr: 1 * LAKH,
    officerPerDayInr: 5_000,
    officerCapInr: null,
    note: "s.99 prescribes a fine imposed by a court rather than an adjudicated penalty, and sets no ceiling. Treat the figure as an upper exposure, not an automatic liability."
  },
  "register-of-members": {
    key: "register-of-members",
    label: "Failure to maintain the register of members or debenture holders",
    citations: [cite("s.88(5)")],
    companyBaseInr: 3 * LAKH,
    companyPerDayInr: 0,
    companyCapInr: 3 * LAKH,
    officerBaseInr: 50_000,
    officerPerDayInr: 0,
    officerCapInr: 50_000
  },
  minutes: {
    key: "minutes",
    label: "Failure to keep minutes in accordance with s.118",
    citations: [cite("s.118(11)")],
    companyBaseInr: 25_000,
    companyPerDayInr: 0,
    companyCapInr: 25_000,
    officerBaseInr: 5_000,
    officerPerDayInr: 0,
    officerCapInr: 5_000
  },
  "registered-office": {
    key: "registered-office",
    label: "Default in complying with the registered office requirements",
    citations: [cite("s.12(8)")],
    companyBaseInr: 0,
    companyPerDayInr: 1_000,
    companyCapInr: 1 * LAKH,
    officerBaseInr: 0,
    officerPerDayInr: 1_000,
    officerCapInr: 1 * LAKH
  },
  "commencement-of-business": {
    key: "commencement-of-business",
    label: "Failure to file the declaration for commencement of business",
    citations: [cite("s.10A(2)")],
    companyBaseInr: 50_000,
    companyPerDayInr: 0,
    companyCapInr: 50_000,
    officerBaseInr: 0,
    officerPerDayInr: 1_000,
    officerCapInr: 1 * LAKH,
    note: "Where no declaration is filed within 180 days and the Registrar has reasonable cause to believe the company is not carrying on business, the name may be removed under s.248."
  },
  kmp: {
    key: "kmp",
    label: "Failure to appoint whole-time key managerial personnel",
    citations: [cite("s.203(5)")],
    companyBaseInr: 5 * LAKH,
    companyPerDayInr: 0,
    companyCapInr: 5 * LAKH,
    officerBaseInr: 50_000,
    officerPerDayInr: 1_000,
    officerCapInr: 5 * LAKH
  },
  "secretarial-audit": {
    key: "secretarial-audit",
    label: "Default in complying with the secretarial audit requirement",
    citations: [cite("s.204(4)")],
    companyBaseInr: 2 * LAKH,
    companyPerDayInr: 0,
    companyCapInr: 2 * LAKH,
    officerBaseInr: 2 * LAKH,
    officerPerDayInr: 0,
    officerCapInr: 2 * LAKH
  },
  "significant-beneficial-owners": {
    key: "significant-beneficial-owners",
    label: "Failure to file the return of significant beneficial owners",
    citations: [cite("s.90(11)")],
    companyBaseInr: 1 * LAKH,
    companyPerDayInr: 500,
    companyCapInr: 5 * LAKH,
    officerBaseInr: 25_000,
    officerPerDayInr: 200,
    officerCapInr: 1 * LAKH
  },
  "return-of-allotment": {
    key: "return-of-allotment",
    label: "Failure to file the return of allotment",
    citations: [cite("s.39(5)")],
    companyBaseInr: 0,
    companyPerDayInr: 1_000,
    companyCapInr: 1 * LAKH,
    officerBaseInr: 0,
    officerPerDayInr: 1_000,
    officerCapInr: 1 * LAKH
  },
  "alteration-of-capital": {
    key: "alteration-of-capital",
    label: "Failure to file notice of alteration of share capital",
    citations: [cite("s.64(2)")],
    companyBaseInr: 0,
    companyPerDayInr: 500,
    companyCapInr: 5 * LAKH,
    officerBaseInr: 0,
    officerPerDayInr: 500,
    officerCapInr: 1 * LAKH
  },
  charges: {
    key: "charges",
    label: "Contravention of the charge registration provisions",
    citations: [cite("s.86(1)")],
    companyBaseInr: 5 * LAKH,
    companyPerDayInr: 0,
    companyCapInr: 5 * LAKH,
    officerBaseInr: 50_000,
    officerPerDayInr: 0,
    officerCapInr: 50_000
  },
  general: {
    key: "general",
    label: "General penalty where no specific penalty is provided",
    citations: [cite("s.450")],
    companyBaseInr: 10_000,
    companyPerDayInr: 1_000,
    companyCapInr: 2 * LAKH,
    officerBaseInr: 10_000,
    officerPerDayInr: 1_000,
    officerCapInr: 50_000
  }
};

/** Which penalty rule attaches to each e-form. Anything unmapped falls back to s.450. */
const FORM_PENALTY_KEY: Record<string, string> = {
  "AOC-4": "financial-statements",
  "AOC-4 CFS": "financial-statements",
  "MGT-7": "annual-return",
  "MGT-7A": "annual-return",
  "MGT-14": "resolutions",
  "BEN-2": "significant-beneficial-owners",
  "PAS-3": "return-of-allotment",
  "SH-7": "alteration-of-capital",
  "CHG-1": "charges",
  "CHG-4": "charges",
  "CHG-9": "charges",
  "INC-20A": "commencement-of-business",
  "INC-22": "registered-office"
};

export function penaltyRuleForForm(formCode: string): PenaltyRule {
  return PENALTY_RULES[FORM_PENALTY_KEY[formCode] ?? "general"];
}

function applyRule(base: number, perDay: number, cap: number | null, daysLate: number): number {
  if (daysLate <= 0) return 0;
  // "A further penalty for each day after the first during which the default continues."
  const continuingDays = Math.max(0, daysLate - 1);
  const raw = base + perDay * continuingDays;
  return cap == null ? raw : Math.min(raw, cap);
}

export function computePenalty(rule: PenaltyRule, daysLate: number): { companyInr: number; officerInr: number } {
  return {
    companyInr: applyRule(rule.companyBaseInr, rule.companyPerDayInr, rule.companyCapInr, daysLate),
    officerInr: applyRule(rule.officerBaseInr, rule.officerPerDayInr, rule.officerCapInr, daysLate)
  };
}

/** Additional fee under s.403 for a non-charge form. */
export function additionalFeeInr(
  feeRegime: FeeRegime,
  normalFeeInr: number,
  daysLate: number,
  concessionalFirstSlab = false
): { amountInr: number; basis: string } {
  if (daysLate <= 0) return { amountInr: 0, basis: "Filed within time — no additional fee." };

  if (feeRegime === "flat-per-day") {
    return {
      amountInr: ANNUAL_FILING_PER_DAY_FEE * daysLate,
      basis: `₹${ANNUAL_FILING_PER_DAY_FEE} per day for ${daysLate} day${daysLate === 1 ? "" : "s"} of delay, with no ceiling, under the second proviso to s.403(1).`
    };
  }

  const { multiple, band } = slabMultiple(daysLate, concessionalFirstSlab);
  const total = normalFeeInr * multiple;
  const doubled = feeRegime === "higher-slab";
  return {
    amountInr: doubled ? total * 2 : total,
    basis:
      `${daysLate} day${daysLate === 1 ? "" : "s"} late (${band}) — ${multiple} times the normal fee of ₹${normalFeeInr.toLocaleString("en-IN")}` +
      (doubled
        ? ", doubled because this form attracts the higher additional fee. Confirm the applicable table before payment."
        : ".")
  };
}

/** The charge forms are priced off their own ladder, not the s.403 slab table. */
const CHARGE_CREATION_FORMS = new Set(["CHG-1", "CHG-9"]);

/**
 * Full exposure for a late (or not-yet-filed) form: additional fee plus statutory penalty.
 *
 * Charge forms take a different route. Their fee runs from the DATE THE CHARGE WAS CREATED
 * or satisfied, not from the due date, and beyond sixty days it picks up an ad valorem
 * component on the amount secured. Passing `charge` switches to that ladder; without it a
 * charge form would be mispriced on the generic table.
 */
export function computeExposure(input: {
  formCode: string;
  dueDate: string;
  asOf: string;
  normalFeeInr: number;
  charge?: {
    /** Date the charge was created, modified or satisfied. */
    eventDate: string;
    amountSecuredInr: number;
    isSmallCompanyOrOpc: boolean;
  };
}): PenaltyExposure | null {
  const daysLate = diffDays(input.dueDate, input.asOf);
  if (daysLate <= 0) return null;

  const rule = penaltyRuleForForm(input.formCode);
  const penalty = computePenalty(rule, daysLate);
  const penaltyBasis = `${rule.label} — ${rule.citations.map((c) => c.provision).join(", ")}.${rule.note ? ` ${rule.note}` : ""}`;

  if (input.charge && (CHARGE_CREATION_FORMS.has(input.formCode) || input.formCode === "CHG-4")) {
    const daysFromEvent = diffDays(input.charge.eventDate, input.asOf);
    const result = CHARGE_CREATION_FORMS.has(input.formCode)
      ? chargeCreationFee({
          normalFeeInr: input.normalFeeInr,
          daysFromCreation: daysFromEvent,
          amountSecuredInr: input.charge.amountSecuredInr,
          isSmallCompanyOrOpc: input.charge.isSmallCompanyOrOpc
        })
      : chargeSatisfactionFee({
          normalFeeInr: input.normalFeeInr,
          daysFromSatisfaction: daysFromEvent,
          isSmallCompanyOrOpc: input.charge.isSmallCompanyOrOpc
        });

    // Past the outer limit there is no fee to quote, because the form cannot be filed at all.
    return {
      daysLate,
      additionalFeeInr: result.requiresCondonation ? 0 : result.additionalFeeInr + result.adValoremFeeInr,
      additionalFeeBasis: result.requiresCondonation
        ? result.basis
        : `${result.basis} Total payable with the form, including the normal fee of ₹${input.normalFeeInr.toLocaleString("en-IN")}: ₹${result.totalInr.toLocaleString("en-IN")}.`,
      companyPenaltyInr: penalty.companyInr,
      officerPenaltyInr: penalty.officerInr,
      penaltyBasis,
      citations: [...result.citations, ...rule.citations]
    };
  }

  const form = getForm(input.formCode);
  const concessional = input.formCode === "ADT-1";
  const fee = additionalFeeInr(form.feeRegime, input.normalFeeInr, daysLate, concessional);

  return {
    daysLate,
    additionalFeeInr: fee.amountInr,
    additionalFeeBasis: fee.basis,
    companyPenaltyInr: penalty.companyInr,
    officerPenaltyInr: penalty.officerInr,
    penaltyBasis,
    citations: [...fee_citations(), ...rule.citations]
  };
}

function fee_citations(): Citation[] {
  return [cite("s.403"), cite("Rule 12 and the Annexure", FEE_RULES)];
}

/** Formatting helper shared by the UI and the AI grounding blocks. */
export function formatExposure(exposure: PenaltyExposure): string {
  const total = exposure.additionalFeeInr + exposure.companyPenaltyInr;
  const totalLabel =
    total >= CRORE ? `₹${(total / CRORE).toFixed(2)} crore` : `₹${total.toLocaleString("en-IN")}`;
  return (
    `${exposure.daysLate} days late · additional fee ₹${exposure.additionalFeeInr.toLocaleString("en-IN")} · ` +
    `company penalty ₹${exposure.companyPenaltyInr.toLocaleString("en-IN")} · ` +
    `officer penalty ₹${exposure.officerPenaltyInr.toLocaleString("en-IN")} · combined ${totalLabel}`
  );
}
