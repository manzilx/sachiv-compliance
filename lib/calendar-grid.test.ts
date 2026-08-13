import { describe, expect, it } from "vitest";

import { addDays } from "@/lib/companies-act/dates";
import {
  calendarTitle,
  monthCells,
  shiftAnchor,
  startOfMonth,
  startOfWeek,
  weekCells
} from "@/lib/calendar-grid";

describe("outlook calendar grid", () => {
  it("starts the week on Sunday", () => {
    expect(startOfWeek("2026-08-13")).toBe("2026-08-09");
    expect(startOfWeek("2026-08-09")).toBe("2026-08-09");
  });

  it("fills a six-week month grid from the Sunday before the 1st", () => {
    const cells = monthCells("2026-08-13");
    expect(cells).toHaveLength(42);
    expect(cells[0]).toBe("2026-07-26");
    expect(cells[6]).toBe("2026-08-01");
    expect(cells[41]).toBe("2026-09-05");
  });

  it("shifts month, week and day independently", () => {
    expect(shiftAnchor("2026-08-13", "month", 1)).toBe("2026-09-01");
    expect(shiftAnchor("2026-08-13", "week", -1)).toBe("2026-08-06");
    expect(shiftAnchor("2026-08-13", "day", 1)).toBe("2026-08-14");
  });

  it("keeps a week as seven consecutive days", () => {
    const week = weekCells("2026-08-13");
    expect(week).toEqual(["2026-08-09", "2026-08-10", "2026-08-11", "2026-08-12", "2026-08-13", "2026-08-14", "2026-08-15"]);
    expect(addDays(week[0], 6)).toBe(week[6]);
  });

  it("names the month in UTC so IST does not slip the label", () => {
    expect(startOfMonth("2026-08-13")).toBe("2026-08-01");
    expect(calendarTitle("2026-08-13", "month")).toMatch(/August 2026/);
  });
});
