import { describe, expect, it } from "vitest";

import { buildCalendarIcs, buildPortfolioIcs } from "@/lib/ics";
import { makeCompany } from "@/lib/companies-act/test-fixtures";
import type { ObligationStatus } from "@/lib/types";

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
    dueDate: "2026-10-20",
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

const company = makeCompany();

describe("buildCalendarIcs", () => {
  it("emits an all-day event with an exclusive end date and a 7-day alarm", () => {
    const ics = buildCalendarIcs({ company, statuses: [makeStatus({})], asOf: "2026-08-09" });
    expect(ics).toContain("DTSTART;VALUE=DATE:20261020");
    expect(ics).toContain("DTEND;VALUE=DATE:20261021");
    expect(ics).toContain("TRIGGER:-P7D");
    expect(ics).toContain("SUMMARY:[AOC-4] File AOC-4");
    expect(ics).toContain("UID:co-1:annual:aoc-4:2025-03-31@sachiv");
    expect(ics).toContain("DTSTAMP:20260809T000000Z");
  });

  it("skips completed and not-applicable items", () => {
    const ics = buildCalendarIcs({
      company,
      statuses: [
        makeStatus({ id: "done", state: "completed", filedDate: "2026-07-01" }),
        makeStatus({ id: "na", state: "not-applicable" }),
        makeStatus({ id: "open" })
      ],
      asOf: "2026-08-09"
    });
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics).toContain("UID:open@sachiv");
  });

  it("escapes structural characters and newlines", () => {
    const ics = buildCalendarIcs({
      company,
      statuses: [makeStatus({ title: "File; carefully, or\nelse" })],
      asOf: "2026-08-09"
    });
    expect(ics).toContain("File\\; carefully\\, or\\nelse");
  });

  it("folds long lines under 75 characters with space continuations", () => {
    const ics = buildCalendarIcs({
      company,
      statuses: [makeStatus({ description: "x".repeat(400) })],
      asOf: "2026-08-09"
    });
    for (const line of ics.split("\r\n")) {
      expect(line.length, line.slice(0, 40)).toBeLessThanOrEqual(74);
    }
    expect(ics).toContain("\r\n xxxx"); // a folded continuation exists
  });

  it("the portfolio feed prefixes summaries with the company name and merges all entries", () => {
    const other = makeCompany({ id: "co-2", name: "Other Widgets Limited", cin: "U11111MH2020PLC000001" });
    const ics = buildPortfolioIcs({
      entries: [
        { company, statuses: [makeStatus({ id: "a" })] },
        { company: other, statuses: [makeStatus({ id: "b", companyId: "co-2", title: "File MGT-7" })] }
      ],
      asOf: "2026-08-09"
    });
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    // Folding may split the line, so compare on the unfolded text.
    const unfolded = ics.replace(/\r\n /g, "");
    expect(unfolded).toContain("SUMMARY:Fixture Co Private Limited: [AOC-4] File AOC-4");
    expect(unfolded).toContain("SUMMARY:Other Widgets Limited: [AOC-4] File MGT-7");
  });

  it("is deterministic for a fixed asOf", () => {
    const a = buildCalendarIcs({ company, statuses: [makeStatus({})], asOf: "2026-08-09" });
    const b = buildCalendarIcs({ company, statuses: [makeStatus({})], asOf: "2026-08-09" });
    expect(a).toBe(b);
  });
});
