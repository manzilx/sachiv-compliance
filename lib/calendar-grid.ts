/**
 * Outlook-style calendar grid: Sunday-start weeks, month cells, day/week/month shifts.
 * Dates are ISO YYYY-MM-DD in UTC, same as the rest of the engine.
 */

import { addDays, addMonths, toUtc } from "@/lib/companies-act/dates";

export type CalendarMode = "day" | "week" | "month";

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** Business hours shown in day/week views. Filings themselves are all-day. */
export const DAY_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17] as const;

export function startOfMonth(iso: string): string {
  const d = toUtc(iso);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

/** Classic Outlook: week begins on Sunday. */
export function startOfWeek(iso: string): string {
  const d = toUtc(iso);
  return addDays(iso, -d.getUTCDay());
}

export function monthCells(anchor: string): string[] {
  const start = startOfWeek(startOfMonth(anchor));
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

export function weekCells(anchor: string): string[] {
  const start = startOfWeek(anchor);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function sameMonth(a: string, b: string): boolean {
  return a.slice(0, 7) === b.slice(0, 7);
}

export function shiftAnchor(anchor: string, mode: CalendarMode, direction: -1 | 1): string {
  if (mode === "month") return addMonths(startOfMonth(anchor), direction);
  if (mode === "week") return addDays(anchor, direction * 7);
  return addDays(anchor, direction);
}

export function calendarTitle(anchor: string, mode: CalendarMode): string {
  const d = toUtc(anchor);
  if (mode === "day") {
    return d.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  }
  if (mode === "week") {
    const start = toUtc(startOfWeek(anchor));
    const end = toUtc(addDays(startOfWeek(anchor), 6));
    const startLabel = start.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
    const endLabel = end.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
    return `${startLabel} – ${endLabel}`;
  }
  return d.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function hourLabel(hour: number): string {
  if (hour === 0) return "12 am";
  if (hour < 12) return `${hour} am`;
  if (hour === 12) return "12 pm";
  return `${hour - 12} pm`;
}
