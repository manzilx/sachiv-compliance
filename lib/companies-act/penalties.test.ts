import { describe, expect, it } from "vitest";

import { LAKH } from "@/lib/companies-act/classification";
import {
  PENALTY_RULES,
  additionalFeeInr,
  chargeCreationFee,
  chargeSatisfactionFee,
  computeExposure,
  computePenalty,
  penaltyRuleForForm,
  slabMultiple
} from "@/lib/companies-act/penalties";

describe("s.403 additional fee slabs", () => {
  it("walks the standard multiples", () => {
    expect(slabMultiple(1).multiple).toBe(2);
    expect(slabMultiple(30).multiple).toBe(2);
    expect(slabMultiple(31).multiple).toBe(4);
    expect(slabMultiple(60).multiple).toBe(4);
    expect(slabMultiple(61).multiple).toBe(6);
    expect(slabMultiple(90).multiple).toBe(6);
    expect(slabMultiple(91).multiple).toBe(10);
    expect(slabMultiple(180).multiple).toBe(10);
    expect(slabMultiple(181).multiple).toBe(12);
  });

  it("charges nothing when the form is filed within time", () => {
    expect(slabMultiple(0).multiple).toBe(0);
    expect(additionalFeeInr("slab-multiple", 600, 0).amountInr).toBe(0);
  });

  it("gives ADT-1 the concessional first slab of one times up to fifteen days", () => {
    expect(slabMultiple(15, true).multiple).toBe(1);
    expect(slabMultiple(16, true).multiple).toBe(2);
  });

  it("prices the annual filings at a flat ₹100 per day with no cap", () => {
    expect(additionalFeeInr("flat-per-day", 600, 45).amountInr).toBe(4_500);
    expect(additionalFeeInr("flat-per-day", 600, 400).amountInr).toBe(40_000);
  });

  it("doubles the slab for forms on the higher additional fee table", () => {
    expect(additionalFeeInr("slab-multiple", 600, 45).amountInr).toBe(2_400);
    expect(additionalFeeInr("higher-slab", 600, 45).amountInr).toBe(4_800);
  });
});

describe("charge registration fees under s.77", () => {
  const base = { normalFeeInr: 600, amountSecuredInr: 10_00_00_000, isSmallCompanyOrOpc: false };

  it("charges only the normal fee inside thirty days", () => {
    const r = chargeCreationFee({ ...base, daysFromCreation: 30 });
    expect(r.totalInr).toBe(600);
    expect(r.additionalFeeInr).toBe(0);
  });

  it("charges six times the normal fee between thirty-one and sixty days", () => {
    const r = chargeCreationFee({ ...base, daysFromCreation: 45 });
    expect(r.totalInr).toBe(3_600);
  });

  it("gives a small company or OPC the three-times rate in the same band", () => {
    const r = chargeCreationFee({ ...base, daysFromCreation: 45, isSmallCompanyOrOpc: true });
    expect(r.totalInr).toBe(1_800);
  });

  it("adds an ad valorem fee between sixty-one and one hundred and twenty days", () => {
    const r = chargeCreationFee({ ...base, daysFromCreation: 90 });
    // 0.05% of ₹10 crore = ₹50,000, plus 6 × ₹600.
    expect(r.adValoremFeeInr).toBe(50_000);
    expect(r.totalInr).toBe(53_600);
  });

  it("caps the ad valorem fee at ₹5 lakh for an ordinary company", () => {
    const r = chargeCreationFee({ ...base, daysFromCreation: 90, amountSecuredInr: 5000_00_00_000 });
    expect(r.adValoremFeeInr).toBe(5 * LAKH);
  });

  it("caps it at ₹1 lakh for a small company or OPC", () => {
    const r = chargeCreationFee({
      ...base,
      daysFromCreation: 90,
      amountSecuredInr: 5000_00_00_000,
      isSmallCompanyOrOpc: true
    });
    expect(r.adValoremFeeInr).toBe(1 * LAKH);
  });

  it("refuses registration beyond one hundred and twenty days and points to s.87", () => {
    const r = chargeCreationFee({ ...base, daysFromCreation: 121 });
    expect(r.requiresCondonation).toBe(true);
    expect(r.basis).toContain("s.87");
  });

  it("allows satisfaction up to three hundred days but not beyond", () => {
    expect(chargeSatisfactionFee({ normalFeeInr: 600, daysFromSatisfaction: 299, isSmallCompanyOrOpc: false }).requiresCondonation).toBe(false);
    expect(chargeSatisfactionFee({ normalFeeInr: 600, daysFromSatisfaction: 301, isSmallCompanyOrOpc: false }).requiresCondonation).toBe(true);
  });
});

describe("section-specific penalties", () => {
  it("applies the continuing penalty only from the day after the first", () => {
    const rule = PENALTY_RULES["annual-return"];
    expect(computePenalty(rule, 1).companyInr).toBe(10_000);
    expect(computePenalty(rule, 11).companyInr).toBe(10_000 + 100 * 10);
  });

  it("caps the company at ₹2 lakh and the officer at ₹50,000 under s.92(5)", () => {
    const rule = PENALTY_RULES["annual-return"];
    const result = computePenalty(rule, 5_000);
    expect(result.companyInr).toBe(2 * LAKH);
    expect(result.officerInr).toBe(50_000);
  });

  it("returns nothing when the filing is on time", () => {
    expect(computePenalty(PENALTY_RULES["annual-return"], 0).companyInr).toBe(0);
  });

  it("maps each form to the right operative section", () => {
    expect(penaltyRuleForForm("MGT-7").citations[0].provision).toBe("s.92(5)");
    expect(penaltyRuleForForm("AOC-4").citations[0].provision).toBe("s.137(3)");
    expect(penaltyRuleForForm("MGT-14").citations[0].provision).toBe("s.117(2)");
    // Anything unmapped falls back to the s.450 general penalty.
    expect(penaltyRuleForForm("DPT-3").citations[0].provision).toBe("s.450");
  });
});

describe("computeExposure", () => {
  it("returns null for a filing made within time", () => {
    expect(
      computeExposure({ formCode: "AOC-4", dueDate: "2025-10-30", asOf: "2025-10-01", normalFeeInr: 600 })
    ).toBeNull();
  });

  it("prices a late CHG-1 off the charge ladder, not the generic slab table", () => {
    // Charge created 20 May, due 19 June, priced as at 9 August: 51 days late but 81 days
    // from creation, so the 61–120 day band applies — 6× the normal fee plus 0.05% of the
    // ₹8 crore secured. The generic table would have said 4× doubled, which is wrong.
    const e = computeExposure({
      formCode: "CHG-1",
      dueDate: "2026-06-19",
      asOf: "2026-08-09",
      normalFeeInr: 600,
      charge: { eventDate: "2026-05-20", amountSecuredInr: 8_00_00_000, isSmallCompanyOrOpc: false }
    })!;
    expect(e.daysLate).toBe(51);
    // 5 × 600 additional + 40,000 ad valorem.
    expect(e.additionalFeeInr).toBe(3_000 + 40_000);
    expect(e.additionalFeeBasis).toContain("ad valorem");
    expect(e.companyPenaltyInr).toBe(5_00_000);
  });

  it("quotes no fee once a charge is past the 120-day outer limit", () => {
    const e = computeExposure({
      formCode: "CHG-1",
      dueDate: "2026-06-19",
      asOf: "2026-10-01",
      normalFeeInr: 600,
      charge: { eventDate: "2026-05-20", amountSecuredInr: 8_00_00_000, isSmallCompanyOrOpc: false }
    })!;
    expect(e.additionalFeeInr).toBe(0);
    expect(e.additionalFeeBasis).toContain("s.87");
  });

  it("prices a 60-day late AOC-4 at ₹6,000 of additional fee plus the s.137(3) penalty", () => {
    const e = computeExposure({ formCode: "AOC-4", dueDate: "2025-10-30", asOf: "2025-12-29", normalFeeInr: 600 })!;
    expect(e.daysLate).toBe(60);
    expect(e.additionalFeeInr).toBe(6_000);
    expect(e.companyPenaltyInr).toBe(10_000 + 100 * 59);
    expect(e.officerPenaltyInr).toBe(10_000 + 100 * 59);
    expect(e.penaltyBasis).toContain("s.137(3)");
  });
});
