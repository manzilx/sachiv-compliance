import { describe, expect, it } from "vitest";

import { buildCompanyProfile } from "@/lib/compliance";
import { buildJourney } from "@/lib/companies-act/journey";
import { registersFor } from "@/lib/companies-act/registers";
import { makeCompany } from "@/lib/companies-act/test-fixtures";
import type { ComplianceFinding, ObligationStatus } from "@/lib/types";

const profile = buildCompanyProfile(makeCompany());

function makeStatus(overrides: Partial<ObligationStatus>): ObligationStatus {
  return {
    id: "co-1:annual:aoc-4:2025-03-31",
    companyId: "co-1",
    source: "annual",
    formCode: "AOC-4",
    guidanceKey: "AOC-4",
    title: "File AOC-4",
    description: "",
    citations: [],
    dueDate: "2025-10-20",
    dueDateBasis: "",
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
  return { key: "quorum-mtg-1", title: "Quorum not met", detail: "", severity: "high", citations: [], ...overrides };
}

function phase(phases: ReturnType<typeof buildJourney>, key: string) {
  const found = phases.find((p) => p.key === key);
  if (!found) throw new Error(`no phase ${key}`);
  return found;
}

describe("readiness journey", () => {
  it("excludes not-applicable items from the denominator", () => {
    const phases = buildJourney({
      profile,
      statuses: [
        makeStatus({ id: "a", state: "completed", filedDate: "2025-07-01" }),
        makeStatus({ id: "b", guidanceKey: "MGT-7", formCode: "MGT-7", state: "not-applicable" })
      ],
      findings: []
    });
    const annual = phase(phases, "annual");
    expect(annual.applicableCount).toBe(1);
    expect(annual.doneCount).toBe(1);
    expect(annual.pct).toBe(100);
  });

  it("reports honest partial percentages", () => {
    const statuses = [
      makeStatus({ id: "a", state: "completed", filedDate: "2025-07-01" }),
      makeStatus({ id: "b", guidanceKey: "MGT-7", state: "upcoming" }),
      makeStatus({ id: "c", guidanceKey: "agm", state: "upcoming" }),
      makeStatus({ id: "d", guidanceKey: "board-report", state: "overdue", daysRemaining: -3, title: "Approve the Board's report" })
    ];
    const annual = phase(buildJourney({ profile, statuses, findings: [] }), "annual");
    expect(annual.applicableCount).toBe(4);
    expect(annual.doneCount).toBe(1);
    expect(annual.pct).toBe(25);
    expect(annual.blockers).toContain("Approve the Board's report");
  });

  it("routes event-driven work to the events phase, but keeps ADT-1 in the annual cycle", () => {
    const phases = buildJourney({
      profile,
      statuses: [
        makeStatus({ id: "chg", guidanceKey: "CHG-1", formCode: "CHG-1", source: "event", eventId: "evt-1", state: "upcoming" }),
        makeStatus({ id: "adt", guidanceKey: "ADT-1", formCode: "ADT-1", source: "event", eventId: "evt-2", state: "upcoming" }),
        makeStatus({ id: "kmp", guidanceKey: "kmp-vacancy", formCode: null, source: "governance", eventId: "evt-3", state: "upcoming" })
      ],
      findings: []
    });
    expect(phase(phases, "events").applicableCount).toBe(2); // CHG-1 + kmp-vacancy
    expect(phase(phases, "annual").applicableCount).toBe(1); // ADT-1 by key mapping
  });

  it("routes incorporation-phase keys by guidance key", () => {
    const phases = buildJourney({
      profile,
      statuses: [
        makeStatus({ id: "inc", guidanceKey: "INC-20A", formCode: "INC-20A", source: "event", eventId: "evt-1", state: "overdue", daysRemaining: -10, title: "File INC-20A" }),
        makeStatus({ id: "fbm", guidanceKey: "first-board-meeting", formCode: null, source: "governance", eventId: "evt-1", state: "completed", filedDate: "2025-05-01" })
      ],
      findings: []
    });
    const inc = phase(phases, "incorporation");
    expect(inc.applicableCount).toBe(2);
    expect(inc.doneCount).toBe(1);
    expect(inc.pct).toBe(50);
    expect(inc.blockers).toContain("File INC-20A");
  });

  it("counts registers from the catalogue and blocks on not-maintained findings", () => {
    const total = registersFor(profile.company).length;
    const phases = buildJourney({
      profile,
      statuses: [],
      findings: [makeFinding({ key: "register-MGT-1", title: "Register of members not maintained", severity: "critical" })]
    });
    const registers = phase(phases, "registers");
    expect(registers.applicableCount).toBe(total);
    expect(registers.doneCount).toBe(total - 1);
    expect(registers.blockers).toEqual(["Register of members not maintained"]);
  });

  it("adds adverse board findings as blockers but ignores low-severity confirmations", () => {
    const phases = buildJourney({
      profile,
      statuses: [makeStatus({ id: "m", guidanceKey: "mbp-1", formCode: null, source: "governance", state: "upcoming" })],
      findings: [
        makeFinding({ key: "board-meeting-count", title: "Only two board meetings held", severity: "high" }),
        makeFinding({ key: "board-meeting-halves", title: "Half-yearly pattern satisfied", severity: "low" })
      ]
    });
    const board = phase(phases, "board");
    expect(board.blockers).toEqual(["Only two board meetings held"]);
  });

  it("blocks the board phase on a missing CFO and routes the signature duty to the annual cycle", () => {
    const phases = buildJourney({
      profile,
      statuses: [
        makeStatus({
          id: "cfo-sign",
          guidanceKey: "cfo-sign-financials",
          formCode: null,
          source: "governance",
          state: "upcoming",
          title: "Obtain the CFO's signature on the financial statements"
        })
      ],
      findings: [
        makeFinding({ key: "cfo-missing", title: "Chief Financial Officer required but not in office", severity: "high" }),
        makeFinding({ key: "kmp-complete", title: "Whole-time key managerial personnel in office", severity: "low" })
      ]
    });
    expect(phase(phases, "board").blockers).toEqual(["Chief Financial Officer required but not in office"]);
    expect(phase(phases, "annual").applicableCount).toBe(1);
    expect(phase(phases, "annual").blockers).toEqual([]);
  });

  it("an empty phase reads 100% — nothing owed is fully done", () => {
    const phases = buildJourney({ profile, statuses: [], findings: [] });
    expect(phase(phases, "incorporation").pct).toBe(100);
    expect(phase(phases, "incorporation").applicableCount).toBe(0);
  });
});
