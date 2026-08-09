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

export function buildCalendarIcs(input: { company: Company; statuses: ObligationStatus[]; asOf: string }): string {
  const { company, statuses, asOf } = input;
  const open = statuses
    .filter((s) => s.state !== "completed" && s.state !== "not-applicable")
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const stamp = `${compactDate(asOf)}T000000Z`;

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sachiv//Statutory Compliance//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(`Statutory calendar — ${company.name}`)}`
  ];

  for (const obligation of open) {
    const summary = `${obligation.formCode ? `[${obligation.formCode}] ` : ""}${obligation.title}`;
    const description = [
      obligation.description,
      `Basis: ${obligation.dueDateBasis}`,
      `Provisions: ${obligation.citations.map((c) => `${c.provision} (${c.instrument})`).join("; ")}`
    ].join("\n");

    lines.push(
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
    );
  }

  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
