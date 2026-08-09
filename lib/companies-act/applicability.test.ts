import { describe, expect, it } from "vitest";

import {
  assessBoardCommittees,
  assessCsr,
  assessInternalAudit,
  assessKeyManagerialPersonnel,
  assessSecretarialAudit,
  assessVigilMechanism,
  assessWomanDirector
} from "@/lib/companies-act/applicability";
import { CRORE } from "@/lib/companies-act/classification";
import { makeCompany } from "@/lib/companies-act/test-fixtures";

describe("Rule 3 — woman director", () => {
  it("applies to every listed company regardless of size", () => {
    const r = assessWomanDirector(makeCompany({ listingStatus: "listed", companyClass: "public", paidUpCapitalInr: 1 }));
    expect(r.applicable).toBe(true);
  });

  it("applies to an unlisted public company on the ₹300 crore turnover limb", () => {
    const r = assessWomanDirector(makeCompany({ companyClass: "public", turnoverInr: 300 * CRORE }));
    expect(r.applicable).toBe(true);
    expect(r.reason).toContain("turnover");
  });

  it("does not reach a private company at any size", () => {
    const r = assessWomanDirector(makeCompany({ paidUpCapitalInr: 500 * CRORE, turnoverInr: 900 * CRORE }));
    expect(r.applicable).toBe(false);
  });
});

describe("s.203 and Rule 8A — key managerial personnel", () => {
  it("requires the full KMP set for a public company at ₹10 crore paid-up capital", () => {
    const r = assessKeyManagerialPersonnel(makeCompany({ companyClass: "public", paidUpCapitalInr: 10 * CRORE }));
    expect(r.applicable).toBe(true);
    expect(r.requirement).toContain("Chief Financial Officer");
  });

  it("requires only a whole-time Company Secretary for a private company at ₹10 crore", () => {
    const r = assessKeyManagerialPersonnel(makeCompany({ paidUpCapitalInr: 10 * CRORE }));
    expect(r.applicable).toBe(true);
    expect(r.reason).toContain("Rule 8A");
    expect(r.requirement).toContain("whole-time Company Secretary");
  });

  it("does not apply to a private company below ₹10 crore", () => {
    expect(assessKeyManagerialPersonnel(makeCompany({ paidUpCapitalInr: 9 * CRORE })).applicable).toBe(false);
  });
});

describe("Rule 9 — secretarial audit", () => {
  it("catches a private company purely on ₹100 crore of bank borrowings", () => {
    const r = assessSecretarialAudit(makeCompany({ bankBorrowingsInr: 100 * CRORE }));
    expect(r.applicable).toBe(true);
    expect(r.reason).toContain("borrowings");
  });

  it("catches a public company on the ₹50 crore capital limb", () => {
    expect(assessSecretarialAudit(makeCompany({ companyClass: "public", paidUpCapitalInr: 50 * CRORE })).applicable).toBe(true);
  });

  it("leaves an ordinary private company out", () => {
    expect(assessSecretarialAudit(makeCompany()).applicable).toBe(false);
  });
});

describe("s.135 — CSR", () => {
  it("triggers on net profit of ₹5 crore alone", () => {
    const r = assessCsr(makeCompany({ netProfitInr: 5 * CRORE }));
    expect(r.applicable).toBe(true);
    expect(r.reason).toContain("net profit");
  });

  it("triggers on net worth of ₹500 crore", () => {
    expect(assessCsr(makeCompany({ netWorthInr: 500 * CRORE, netProfitInr: 0 })).applicable).toBe(true);
  });

  it("does not trigger just below every limb", () => {
    const r = assessCsr(
      makeCompany({ netWorthInr: 499 * CRORE, turnoverInr: 999 * CRORE, netProfitInr: 5 * CRORE - 1 })
    );
    expect(r.applicable).toBe(false);
  });
});

describe("Rule 6 — audit committee and NRC", () => {
  it("applies to a public company at ₹10 crore paid-up capital", () => {
    expect(assessBoardCommittees(makeCompany({ companyClass: "public", paidUpCapitalInr: 10 * CRORE })).applicable).toBe(true);
  });

  it("never applies to a private company", () => {
    expect(assessBoardCommittees(makeCompany({ paidUpCapitalInr: 900 * CRORE })).applicable).toBe(false);
  });
});

describe("Rule 13 — internal audit", () => {
  it("applies to a private company on ₹200 crore turnover", () => {
    expect(assessInternalAudit(makeCompany({ turnoverInr: 200 * CRORE })).applicable).toBe(true);
  });

  it("uses a strict greater-than test on the ₹100 crore borrowing limb", () => {
    expect(assessInternalAudit(makeCompany({ bankBorrowingsInr: 100 * CRORE })).applicable).toBe(false);
    expect(assessInternalAudit(makeCompany({ bankBorrowingsInr: 100 * CRORE + 1 })).applicable).toBe(true);
  });
});

describe("Rule 7 — vigil mechanism", () => {
  it("applies where the company accepts public deposits", () => {
    expect(assessVigilMechanism(makeCompany({ acceptsPublicDeposits: true })).applicable).toBe(true);
  });

  it("applies above ₹50 crore of bank borrowings", () => {
    expect(assessVigilMechanism(makeCompany({ bankBorrowingsInr: 51 * CRORE })).applicable).toBe(true);
  });
});
