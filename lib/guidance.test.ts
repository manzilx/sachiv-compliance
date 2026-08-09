import { describe, expect, it } from "vitest";

import { nextAction } from "@/lib/guidance";
import type { ComplianceFinding, ObligationStatus } from "@/lib/types";

function makeStatus(overrides: Partial<ObligationStatus>): ObligationStatus {
  return {
    id: "co-1:annual:aoc-4:2025-03-31",
    companyId: "co-1",
    source: "annual",
    formCode: "AOC-4",
    guidanceKey: "AOC-4",
    title: "File AOC-4",
    description: "Files the audited financial statements.",
    citations: [{ provision: "s.137(1)", instrument: "Companies Act, 2013" }],
    dueDate: "2025-10-20",
    dueDateBasis: "30 days from the AGM.",
    severity: "critical",
    financialYearEnd: "2025-03-31",
    eventId: null,
    normalFeeInr: 600,
    state: "upcoming",
    daysRemaining: 60,
    filedDate: null,
    srn: null,
    exposure: null,
    ...overrides
  };
}

function makeFinding(overrides: Partial<ComplianceFinding>): ComplianceFinding {
  return {
    key: "agm-missed",
    title: "AGM not held in time",
    detail: "The s.96 window closed with no AGM on record.",
    severity: "critical",
    citations: [{ provision: "s.96", instrument: "Companies Act, 2013" }],
    ...overrides
  };
}

describe("next-action cascade", () => {
  it("tier 1: an outer limit beats everything, including a worse-exposure overdue critical", () => {
    const chg1 = makeStatus({
      id: "co-1:event:evt-1:chg-1",
      formCode: "CHG-1",
      guidanceKey: "CHG-1",
      title: "File CHG-1 — registration of charge",
      source: "event",
      eventId: "evt-1",
      state: "overdue",
      daysRemaining: -80,
      dueDate: "2025-05-31",
      exposure: { daysLate: 80, additionalFeeInr: 3600, additionalFeeBasis: "", companyPenaltyInr: 0, officerPenaltyInr: 0, penaltyBasis: "", citations: [] }
    });
    const worseOverdue = makeStatus({
      id: "co-1:annual:aoc-4:2025-03-31",
      state: "overdue",
      daysRemaining: -200,
      exposure: { daysLate: 200, additionalFeeInr: 20000, additionalFeeBasis: "", companyPenaltyInr: 210000, officerPenaltyInr: 50000, penaltyBasis: "", citations: [] }
    });
    const action = nextAction({
      statuses: [worseOverdue, chg1],
      findings: [
        makeFinding({
          key: `outer-limit-${chg1.id}`,
          title: "CHG-1: only 10 days until the outer limit on 2025-08-29",
          detail: "Beyond 120 days the Registrar cannot register the charge.",
          severity: "critical"
        })
      ]
    });
    expect(action?.obligationId).toBe(chg1.id);
    expect(action?.why).toContain("outer limit");
    expect(action?.severity).toBe("critical");
    expect(action?.steps.length).toBeGreaterThan(0); // CHG-1 has a playbook
  });

  it("tier 2: overdue critical beats overdue high, and worst exposure wins among criticals", () => {
    const smallExposure = makeStatus({
      id: "a",
      state: "overdue",
      daysRemaining: -10,
      dueDate: "2025-08-10",
      exposure: { daysLate: 10, additionalFeeInr: 1000, additionalFeeBasis: "", companyPenaltyInr: 0, officerPenaltyInr: 0, penaltyBasis: "", citations: [] }
    });
    const bigExposure = makeStatus({
      id: "b",
      state: "overdue",
      daysRemaining: -5,
      dueDate: "2025-08-15",
      exposure: { daysLate: 5, additionalFeeInr: 90000, additionalFeeBasis: "", companyPenaltyInr: 10000, officerPenaltyInr: 0, penaltyBasis: "", citations: [] }
    });
    const overdueHigh = makeStatus({ id: "c", severity: "high", state: "overdue", daysRemaining: -300, dueDate: "2024-10-01" });
    const action = nextAction({ statuses: [smallExposure, overdueHigh, bigExposure], findings: [] });
    expect(action?.obligationId).toBe("b");
  });

  it("tier 3: with no critical overdue, the worst remaining overdue wins by severity", () => {
    const overdueMedium = makeStatus({ id: "m", severity: "medium", state: "overdue", daysRemaining: -50, dueDate: "2025-06-20" });
    const overdueHigh = makeStatus({ id: "h", severity: "high", state: "overdue", daysRemaining: -10, dueDate: "2025-07-30" });
    const action = nextAction({ statuses: [overdueMedium, overdueHigh], findings: [] });
    expect(action?.obligationId).toBe("h");
  });

  it("tier 4: with nothing overdue, a critical governance finding beats due-soon items", () => {
    const dueSoon = makeStatus({ id: "d", state: "due-soon", daysRemaining: 10 });
    const action = nextAction({ statuses: [dueSoon], findings: [makeFinding({})] });
    expect(action?.obligationId).toBeNull();
    expect(action?.title).toBe("AGM not held in time");
    expect(action?.severity).toBe("critical");
  });

  it("tier 5: due-soon wins over upcoming, critical first then soonest", () => {
    const upcoming = makeStatus({ id: "u", state: "upcoming", daysRemaining: 90, dueDate: "2025-12-01" });
    const soonHigh = makeStatus({ id: "sh", severity: "high", state: "due-soon", daysRemaining: 5, dueDate: "2025-08-14" });
    const soonCritical = makeStatus({ id: "sc", severity: "critical", state: "due-soon", daysRemaining: 20, dueDate: "2025-08-29" });
    const action = nextAction({ statuses: [upcoming, soonHigh, soonCritical], findings: [] });
    expect(action?.obligationId).toBe("sc");
  });

  it("tier 6: all quiet — surfaces the next upcoming item", () => {
    const later = makeStatus({ id: "later", state: "upcoming", daysRemaining: 120, dueDate: "2026-01-10" });
    const sooner = makeStatus({ id: "sooner", state: "upcoming", daysRemaining: 45, dueDate: "2025-09-23" });
    const action = nextAction({ statuses: [later, sooner], findings: [] });
    expect(action?.obligationId).toBe("sooner");
    expect(action?.why).toContain("Nothing is overdue");
  });

  it("completed and not-applicable items never win, and an empty calendar returns null", () => {
    const done = makeStatus({ id: "done", state: "completed", filedDate: "2025-07-01" });
    const na = makeStatus({ id: "na", state: "not-applicable" });
    expect(nextAction({ statuses: [done, na], findings: [] })).toBeNull();
  });

  it("an outer-limit finding whose obligation was completed is skipped, not crashed on", () => {
    const done = makeStatus({ id: "done-chg", state: "completed", filedDate: "2025-07-01" });
    const upcoming = makeStatus({ id: "up", state: "upcoming", daysRemaining: 40, dueDate: "2025-09-18" });
    const action = nextAction({
      statuses: [done, upcoming],
      findings: [makeFinding({ key: "outer-limit-done-chg", severity: "critical" })]
    });
    expect(action?.obligationId).toBe("up");
  });
});
