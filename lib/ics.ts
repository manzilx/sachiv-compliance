/**
 * RFC 5545 calendar export — the statutory calendar as an .ics file the CS can drop into
 * Outlook or Google Calendar, with a seven-day reminder on every due date.
 *
 * Pure and deterministic: the caller passes asOf, so a given snapshot always produces the
 * same bytes and the export can be tested byte-for-byte. Only open items are exported —
 * a filed obligation in a calendar is noise.
 */

import { addDays } from "@/lib/companies-act/dates";
import type { Company, ObligationStatus } from "@/lib/types";

/** Backslash first, then the structural characters; newlines become literal \n. */
function escapeIcsText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/**
 * RFC 5545 §3.1: lines longer than 75 octets SHOULD be folded — CRLF followed by a single
 * space. Folding at 74 characters keeps multi-byte text safely under the octet limit
 * without measuring bytes.
 */
function foldLine(line: string): string {
  if (line.length <= 74) return line;
  const parts: string[] = [];
  let rest = line;
  parts.push(rest.slice(0, 74));
  rest = rest.slice(74);
  while (rest.length > 0) {
    parts.push(" " + rest.slice(0, 73));
    rest = rest.slice(73);
  }
  return parts.join("\r\n");
}

const compactDate = (isoDate: string) => isoDate.replace(/-/g, "");

function eventLines(obligation: ObligationStatus, stamp: string, companyPrefix: string): string[] {
  const summary = `${companyPrefix}${obligation.formCode ? `[${obligation.formCode}] ` : ""}${obligation.title}`;
  const description = [
    obligation.description,
    `Basis: ${obligation.dueDateBasis}`,
    `Provisions: ${obligation.citations.map((c) => `${c.provision} (${c.instrument})`).join("; ")}`
  ].join("\n");

  return [
    "BEGIN:VEVENT",
    // The obligation id is already unique per company, form and year.
    `UID:${obligation.id.replace(/[^a-zA-Z0-9:_-]/g, "-")}@sachiv`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${compactDate(obligation.dueDate)}`,
    // All-day events end the following day, exclusive.
    `DTEND;VALUE=DATE:${compactDate(addDays(obligation.dueDate, 1))}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    `CATEGORIES:${escapeIcsText(obligation.severity.toUpperCase())}`,
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeIcsText(`Due in 7 days: ${summary}`)}`,
    "TRIGGER:-P7D",
    "END:VALARM",
    "END:VEVENT"
  ];
}

function calendar(name: string, body: string[]): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sachiv//Statutory Compliance//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(name)}`,
    ...body,
    "END:VCALENDAR"
  ];
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

const openOf = (statuses: ObligationStatus[]) =>
  statuses.filter((s) => s.state !== "completed" && s.state !== "not-applicable").sort((a, b) => a.dueDate.localeCompare(b.dueDate));

export function buildCalendarIcs(input: { company: Company; statuses: ObligationStatus[]; asOf: string }): string {
  const stamp = `${compactDate(input.asOf)}T000000Z`;
  return calendar(
    `Statutory calendar — ${input.company.name}`,
    openOf(input.statuses).flatMap((o) => eventLines(o, stamp, ""))
  );
}

/** One feed for the whole practice — every company's open due dates, summaries prefixed with the company name. */
export function buildPortfolioIcs(input: { entries: { company: Company; statuses: ObligationStatus[] }[]; asOf: string }): string {
  const stamp = `${compactDate(input.asOf)}T000000Z`;
  return calendar(
    "Statutory calendar — all companies",
    input.entries.flatMap((entry) => openOf(entry.statuses).flatMap((o) => eventLines(o, stamp, `${entry.company.name}: `)))
  );
}
