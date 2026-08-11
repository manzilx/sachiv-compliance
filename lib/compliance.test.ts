import { describe, expect, it } from "vitest";
import { statusFor } from "@/lib/compliance";
import type { Filing, Obligation } from "@/lib/types";

function obligation(overrides: Partial<Obligation>): Obligation {
  return {
    id: "co-1:annual:msme-1-h1:2026-03-31",
    companyId: "co-1",
    source: "annual",
    formCode: "MSME-1",
    guidanceKey: "MSME-1",
    title: "File MSME-1",
    description: "",
    citations: [],
    dueDate: "2025-10-31",
    dueDateBasis: "",
    severity: "medium",
    financialYearEnd: "2026-03-31",
    eventId: null,
    normalFeeInr: 500,
    ...overrides
  };
}

function filing(overrides: Partial<Filing>): Filing {
  return {
    id: "fil-1",
    companyId: "co-1",
    obligationId: null,
    formCode: "MSME-1",
    financialYearEnd: "2026-03-31",
    eventId: null,
    dueDate: "2025-10-31",
    filedDate: "2025-10-31",
    srn: "SRN1",
    status: "filed",
    normalFeeInr: 500,
    notes: "",
    ...overrides
  };
}

describe("statusFor / matchFiling", () => {
  it("does not let one MSME-1 half's filing satisfy the other half", () => {
    const h1 = obligation({ id: "co-1:annual:msme-1-h1:2026-03-31", dueDate: "2025-10-31" });
    const h2 = obligation({ id: "co-1:annual:msme-1-h2:2026-03-31", dueDate: "2026-04-30" });
    // Only H1 was ever filed, and its filing row carries no obligationId (mirrors how the
    // pre-onboarding closer and the generic "mark filed" path record it).
    const filings = [filing({ id: "fil-h1", dueDate: "2025-10-31", filedDate: "2025-10-31" })];

    const h1Status = statusFor(h1, filings, "2026-08-11");
    const h2Status = statusFor(h2, filings, "2026-08-11");

    expect(h1Status.state).toBe("completed");
    expect(h2Status.state).toBe("overdue");
    expect(h2Status.filedDate).toBeNull();
  });

  it("still matches a filing to its obligation by form code and financial year when only one exists", () => {
    const aoc4 = obligation({
      id: "co-1:annual:aoc-4:2026-03-31",
      formCode: "AOC-4",
      dueDate: "2026-10-26",
      financialYearEnd: "2026-03-31"
    });
    const filings = [
      filing({ id: "fil-aoc4", formCode: "AOC-4", dueDate: "2026-10-26", financialYearEnd: "2026-03-31", filedDate: "2026-10-20" })
    ];

    const status = statusFor(aoc4, filings, "2026-11-01");

    expect(status.state).toBe("completed");
    expect(status.filedDate).toBe("2026-10-20");
  });

  it("matches by obligationId directly regardless of form code or due date", () => {
    const ob = obligation({ id: "co-1:event:dir-12:evt-9", dueDate: "2026-06-01" });
    const filings = [filing({ id: "fil-x", obligationId: ob.id, dueDate: "2026-06-05", filedDate: "2026-06-05" })];

    const status = statusFor(ob, filings, "2026-08-11");

    expect(status.state).toBe("completed");
    expect(status.filedDate).toBe("2026-06-05");
  });
});
