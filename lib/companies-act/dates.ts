/**
 * Date arithmetic for statutory periods.
 *
 * Everything is an ISO `YYYY-MM-DD` string and every computation runs in UTC, so a
 * machine in IST and a CI box in UTC produce the same due date. Never construct a
 * `Date` from a local-time string here.
 */

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export function assertIso(iso: string): string {
  if (!ISO_RE.test(iso)) throw new Error(`Expected an ISO YYYY-MM-DD date, received "${iso}"`);
  return iso;
}

export function toUtc(iso: string): Date {
  assertIso(iso);
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function toIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  const d = toUtc(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return toIso(d);
}

/**
 * Calendar-month addition with end-of-month clamping, which is how statutory periods
 * expressed in months are read: six months from 31 March is 30 September, not 1 October.
 */
export function addMonths(iso: string, months: number): string {
  const d = toUtc(iso);
  const targetMonth = d.getUTCMonth() + months;
  const dayOfMonth = d.getUTCDate();
  const anchor = new Date(Date.UTC(d.getUTCFullYear(), targetMonth, 1));
  const lastDayOfTarget = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() + 1, 0)).getUTCDate();
  anchor.setUTCDate(Math.min(dayOfMonth, lastDayOfTarget));
  return toIso(anchor);
}

/** Whole days from `from` to `to`. Negative when `to` precedes `from`. */
export function diffDays(from: string, to: string): number {
  return Math.round((toUtc(to).getTime() - toUtc(from).getTime()) / 86_400_000);
}

export function isBefore(a: string, b: string): boolean {
  return toUtc(a).getTime() < toUtc(b).getTime();
}

export function isAfter(a: string, b: string): boolean {
  return toUtc(a).getTime() > toUtc(b).getTime();
}

export function minIso(a: string, b: string): string {
  return isBefore(a, b) ? a : b;
}

export function maxIso(a: string, b: string): string {
  return isAfter(a, b) ? a : b;
}

/**
 * "Clear days" excludes both the day the notice is served and the day of the meeting
 * (s.101(1) read with the Explanation to Rule 18, and Secretarial Standard SS-2).
 * A notice served on 1 April for a meeting on 23 April gives 21 clear days.
 */
export function clearDaysBetween(noticeDate: string, meetingDate: string): number {
  return diffDays(noticeDate, meetingDate) - 1;
}

/**
 * Earliest date a meeting may be held for a given notice date and clear-day requirement.
 * `postalServiceDays` adds the deemed-service allowance (48 hours / 2 days) where the
 * notice goes by post rather than electronically.
 */
export function earliestMeetingDate(noticeDate: string, clearDays: number, postalServiceDays = 0): string {
  return addDays(noticeDate, clearDays + 1 + postalServiceDays);
}

/** Latest date a notice may be issued so that a meeting on `meetingDate` is validly convened. */
export function latestNoticeDate(meetingDate: string, clearDays: number, postalServiceDays = 0): string {
  return addDays(meetingDate, -(clearDays + 1 + postalServiceDays));
}

/**
 * The financial year end on or after `iso`, given an `MM-DD` year end (s.2(41) —
 * 31 March unless the Tribunal has allowed otherwise).
 */
export function financialYearEndOnOrAfter(iso: string, financialYearEnd: string): string {
  assertIso(iso);
  const [mm, dd] = financialYearEnd.split("-").map(Number);
  const d = toUtc(iso);
  const candidate = new Date(Date.UTC(d.getUTCFullYear(), mm - 1, dd));
  if (candidate.getTime() >= d.getTime()) return toIso(candidate);
  return toIso(new Date(Date.UTC(d.getUTCFullYear() + 1, mm - 1, dd)));
}

/** The financial year end immediately before or equal to `iso`. */
export function financialYearEndOnOrBefore(iso: string, financialYearEnd: string): string {
  const onOrAfter = financialYearEndOnOrAfter(iso, financialYearEnd);
  if (onOrAfter === iso) return iso;
  const [mm, dd] = financialYearEnd.split("-").map(Number);
  const d = toUtc(onOrAfter);
  return toIso(new Date(Date.UTC(d.getUTCFullYear() - 1, mm - 1, dd)));
}

/**
 * First financial year end after incorporation. Under the proviso to s.2(41), a company
 * incorporated on or after 1 January may extend its first financial year to the 31 March
 * of the *following* year, giving a period of up to fifteen months.
 */
export function firstFinancialYearEnd(incorporationDate: string, financialYearEnd: string): string {
  const naturalEnd = financialYearEndOnOrAfter(incorporationDate, financialYearEnd);
  const monthsInFirstYear = diffDays(incorporationDate, naturalEnd) / 30.44;
  if (monthsInFirstYear >= 3) return naturalEnd;
  // Incorporated on/after 1 January — roll to the next 31 March (up to 15 months).
  const [mm, dd] = financialYearEnd.split("-").map(Number);
  const d = toUtc(naturalEnd);
  return toIso(new Date(Date.UTC(d.getUTCFullYear() + 1, mm - 1, dd)));
}

/** Label a financial year the way a CS writes it: "FY 2024-25". */
export function financialYearLabel(financialYearEndIso: string): string {
  const d = toUtc(financialYearEndIso);
  const endYear = d.getUTCFullYear();
  // A 31 March year end closes the FY that began in the previous calendar year.
  const startYear = d.getUTCMonth() + 1 <= 3 ? endYear - 1 : endYear;
  return `FY ${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`;
}

/** Today, in UTC, as an ISO date. Injected everywhere so tests stay deterministic. */
export function todayIso(): string {
  return toIso(new Date());
}
