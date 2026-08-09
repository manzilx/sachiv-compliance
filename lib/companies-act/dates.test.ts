import { describe, expect, it } from "vitest";

import {
  addDays,
  addMonths,
  clearDaysBetween,
  diffDays,
  earliestMeetingDate,
  financialYearEndOnOrAfter,
  financialYearEndOnOrBefore,
  financialYearLabel,
  firstFinancialYearEnd,
  latestNoticeDate
} from "@/lib/companies-act/dates";

describe("addMonths — statutory periods expressed in months", () => {
  it("reads six months from 31 March as 30 September, not 1 October", () => {
    expect(addMonths("2025-03-31", 6)).toBe("2025-09-30");
  });

  it("reads nine months from 31 March as 31 December for a first AGM", () => {
    expect(addMonths("2025-03-31", 9)).toBe("2025-12-31");
  });

  it("clamps to the last day of a shorter target month", () => {
    expect(addMonths("2025-01-31", 1)).toBe("2025-02-28");
    expect(addMonths("2024-01-31", 1)).toBe("2024-02-29");
  });

  it("carries the fifteen-month AGM ceiling across a year boundary", () => {
    expect(addMonths("2024-09-28", 15)).toBe("2025-12-28");
  });
});

describe("addDays and diffDays", () => {
  it("computes the thirty-day DIR-12 window", () => {
    expect(addDays("2025-05-01", 30)).toBe("2025-05-31");
  });

  it("crosses a leap day correctly", () => {
    expect(addDays("2024-02-28", 2)).toBe("2024-03-01");
  });

  it("returns a negative difference when the second date is earlier", () => {
    expect(diffDays("2025-10-30", "2025-10-01")).toBe(-29);
  });
});

describe("clear days under s.101 and s.173(3)", () => {
  it("excludes both the day of notice and the day of the meeting", () => {
    // Notice on 1 April for a meeting on 23 April gives exactly 21 clear days.
    expect(clearDaysBetween("2025-04-01", "2025-04-23")).toBe(21);
  });

  it("derives the earliest valid meeting date from a notice date", () => {
    expect(earliestMeetingDate("2025-04-01", 21)).toBe("2025-04-23");
  });

  it("derives the latest notice date from a meeting date", () => {
    expect(latestNoticeDate("2025-09-30", 21)).toBe("2025-09-08");
    expect(clearDaysBetween("2025-09-08", "2025-09-30")).toBe(21);
  });

  it("adds the deemed postal service allowance when notice goes by post", () => {
    expect(earliestMeetingDate("2025-04-01", 21, 2)).toBe("2025-04-25");
  });
});

describe("financial year helpers", () => {
  it("finds the year end on or after a date", () => {
    expect(financialYearEndOnOrAfter("2025-06-01", "03-31")).toBe("2026-03-31");
    expect(financialYearEndOnOrAfter("2025-03-31", "03-31")).toBe("2025-03-31");
  });

  it("finds the year end on or before a date", () => {
    expect(financialYearEndOnOrBefore("2025-06-01", "03-31")).toBe("2025-03-31");
    expect(financialYearEndOnOrBefore("2025-03-31", "03-31")).toBe("2025-03-31");
  });

  it("extends a first financial year for a company incorporated after 1 January", () => {
    // Incorporated 10 February 2025 — the proviso to s.2(41) allows the first FY to run to 31 March 2026.
    expect(firstFinancialYearEnd("2025-02-10", "03-31")).toBe("2026-03-31");
  });

  it("keeps the natural year end where the first year is long enough", () => {
    expect(firstFinancialYearEnd("2024-06-20", "03-31")).toBe("2025-03-31");
  });

  it("labels a 31 March year end the way a CS writes it", () => {
    expect(financialYearLabel("2025-03-31")).toBe("FY 2024-25");
    expect(financialYearLabel("2026-03-31")).toBe("FY 2025-26");
  });
});
