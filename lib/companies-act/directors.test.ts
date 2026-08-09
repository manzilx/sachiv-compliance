import { describe, expect, it } from "vitest";

import { assessDirectors } from "@/lib/companies-act/directors";
import { CRORE } from "@/lib/companies-act/classification";
import { makeCompany } from "@/lib/companies-act/test-fixtures";
import type { Director } from "@/lib/types";

function makeDirector(overrides: Partial<Director> = {}): Director {
  return {
    id: "dir-1",
    companyId: "co-1",
    din: "07412233",
    name: "Test Director",
    designation: "director",
    appointmentDate: "2019-04-15",
    cessationDate: null,
    isWoman: false,
    isResidentInIndia: true,
    dscExpiryDate: "2027-01-31",
    lastKycFinancialYearEnd: "2026-03-31",
    ...overrides
  };
}

const company = makeCompany();

describe("DSC validity", () => {
  it("flags a lapsed DSC at high severity", () => {
    const findings = assessDirectors({
      company,
      directors: [makeDirector({ dscExpiryDate: "2026-07-01" })],
      asOf: "2026-08-09"
    });
    const lapsed = findings.find((f) => f.key === "dsc-lapsed-dir-1");
    expect(lapsed?.severity).toBe("high");
    expect(lapsed?.detail).toContain("can be filed until the certificate is renewed");
  });

  it("warns inside the 45-day window and confirms when clear", () => {
    const expiring = assessDirectors({
      company,
      directors: [makeDirector({ dscExpiryDate: "2026-09-01" })],
      asOf: "2026-08-09"
    });
    expect(expiring.find((f) => f.key === "dsc-expiring-dir-1")?.severity).toBe("medium");

    const clear = assessDirectors({ company, directors: [makeDirector()], asOf: "2026-08-09" });
    expect(clear.find((f) => f.key === "dsc-current")?.severity).toBe("low");
    expect(clear.some((f) => f.key.startsWith("dsc-lapsed") || f.key.startsWith("dsc-expiring"))).toBe(false);
  });

  it("a ceased director's lapsed DSC is not flagged", () => {
    const findings = assessDirectors({
      company,
      directors: [makeDirector({ dscExpiryDate: "2025-01-01", cessationDate: "2025-06-30" })],
      asOf: "2026-08-09"
    });
    expect(findings.some((f) => f.key.startsWith("dsc-lapsed"))).toBe(false);
  });
});

describe("DIR-3 KYC per director", () => {
  it("stays quiet before 30 September — the calendar owns the reminder", () => {
    const findings = assessDirectors({
      company,
      directors: [makeDirector({ lastKycFinancialYearEnd: "2025-03-31" })],
      asOf: "2026-08-09" // deadline 2026-09-30 not yet passed
    });
    expect(findings.some((f) => f.key.startsWith("kyc-overdue"))).toBe(false);
  });

  it("fires per director once the deadline passes with KYC missing, and names the DIN", () => {
    const findings = assessDirectors({
      company,
      directors: [
        makeDirector({ id: "dir-1", lastKycFinancialYearEnd: "2025-03-31" }),
        makeDirector({ id: "dir-2", din: "08123344", lastKycFinancialYearEnd: "2026-03-31" })
      ],
      asOf: "2026-10-15"
    });
    const overdue = findings.filter((f) => f.key.startsWith("kyc-overdue"));
    expect(overdue).toHaveLength(1);
    expect(overdue[0].key).toBe("kyc-overdue-dir-1");
    expect(overdue[0].title).toContain("07412233");
    expect(overdue[0].detail).toContain("₹5,000");
  });

  it("skips a director who did not hold the DIN as at 31 March", () => {
    const findings = assessDirectors({
      company,
      directors: [makeDirector({ appointmentDate: "2026-06-01", lastKycFinancialYearEnd: null })],
      asOf: "2026-10-15"
    });
    expect(findings.some((f) => f.key.startsWith("kyc-overdue"))).toBe(false);
  });

  it("confirms when every holder is current", () => {
    const findings = assessDirectors({
      company,
      directors: [makeDirector({ lastKycFinancialYearEnd: "2026-03-31" })],
      asOf: "2026-10-15"
    });
    expect(findings.find((f) => f.key === "kyc-current")?.severity).toBe("low");
  });
});

describe("resident director — s.149(3)", () => {
  it("critical when no active director is resident", () => {
    const findings = assessDirectors({
      company,
      directors: [
        makeDirector({ isResidentInIndia: false }),
        makeDirector({ id: "dir-2", isResidentInIndia: true, cessationDate: "2025-01-01" })
      ],
      asOf: "2026-08-09"
    });
    expect(findings.find((f) => f.key === "resident-director-missing")?.severity).toBe("critical");
  });

  it("confirms at low severity when satisfied", () => {
    const findings = assessDirectors({ company, directors: [makeDirector()], asOf: "2026-08-09" });
    expect(findings.find((f) => f.key === "resident-director-ok")?.severity).toBe("low");
  });
});

describe("board composition", () => {
  const listedCompany = makeCompany({ companyClass: "public", listingStatus: "listed", paidUpCapitalInr: 20 * CRORE });

  it("flags a missing woman director only where the duty applies", () => {
    const applies = assessDirectors({ company: listedCompany, directors: [makeDirector()], asOf: "2026-08-09" });
    expect(applies.find((f) => f.key === "woman-director-missing")?.severity).toBe("high");

    const satisfied = assessDirectors({
      company: listedCompany,
      directors: [makeDirector({ isWoman: true })],
      asOf: "2026-08-09"
    });
    expect(satisfied.some((f) => f.key === "woman-director-missing")).toBe(false);

    const notApplicable = assessDirectors({ company, directors: [makeDirector()], asOf: "2026-08-09" });
    expect(notApplicable.some((f) => f.key === "woman-director-missing")).toBe(false);
  });

  it("computes the listed one-third requirement with rounding up", () => {
    // Board of 7 on a listed company → ceil(7/3) = 3 independents required.
    const board = Array.from({ length: 7 }, (_, i) =>
      makeDirector({ id: `dir-${i}`, designation: i < 2 ? "independent-director" : "director" })
    );
    const findings = assessDirectors({ company: listedCompany, directors: board, asOf: "2026-08-09" });
    const short = findings.find((f) => f.key === "independent-directors-short");
    expect(short?.title).toContain("2 of 3");
  });

  it("requires two for an unlisted public company over the Rule 4 limits, and passes when met", () => {
    const unlistedPublic = makeCompany({ companyClass: "public", paidUpCapitalInr: 62 * CRORE });
    const board = [
      makeDirector({ id: "a", designation: "independent-director" }),
      makeDirector({ id: "b", designation: "independent-director" }),
      makeDirector({ id: "c" })
    ];
    const findings = assessDirectors({ company: unlistedPublic, directors: board, asOf: "2026-08-09" });
    expect(findings.some((f) => f.key === "independent-directors-short")).toBe(false);
  });
});

describe("empty board", () => {
  it("emits nothing rather than noise about an unrecorded board", () => {
    expect(assessDirectors({ company, directors: [], asOf: "2026-08-09" })).toEqual([]);
  });
});
