/**
 * Board and general meeting compliance.
 *
 * Covers the tests a Company Secretary runs before signing the annual return: were four
 * board meetings held, did more than 120 days ever intervene, was the AGM held inside the
 * s.96 window, was the notice period clear, was the quorum present, were the minutes
 * entered in time.
 */

import {
  addDays,
  addMonths,
  clearDaysBetween,
  diffDays,
  financialYearLabel,
  isAfter,
  latestNoticeDate,
  maxIso,
  minIso
} from "@/lib/companies-act/dates";
import { cite, hasBoardMeetingRelaxation, requiresAgm } from "@/lib/companies-act/classification";
import type { Company, ComplianceFinding, Meeting } from "@/lib/types";

export const BOARD_NOTICE_CLEAR_DAYS = 7;
export const GENERAL_MEETING_NOTICE_CLEAR_DAYS = 21;
export const MINUTES_ENTRY_DAYS = 30;
export const MAX_GAP_BETWEEN_BOARD_MEETINGS_DAYS = 120;
export const MIN_GAP_RELAXED_BOARD_MEETINGS_DAYS = 90;

const ok = (key: string, title: string, detail: string, citations = [cite("s.173")]): ComplianceFinding => ({
  key,
  title,
  detail,
  severity: "low",
  citations
});

/**
 * s.174(1): quorum is one-third of total strength or two directors, whichever is higher,
 * with any fraction rounded off as one.
 */
export function boardQuorum(totalStrength: number): number {
  if (totalStrength <= 0) return 0;
  return Math.max(2, Math.ceil(totalStrength / 3));
}

/** s.103(1): quorum for a general meeting, which turns on class and member count. */
export function generalMeetingQuorum(company: Company, numberOfMembers: number): number {
  if (company.companyClass !== "public") return 2;
  if (numberOfMembers <= 1000) return 5;
  if (numberOfMembers <= 5000) return 15;
  return 30;
}

/**
 * s.173(1): first board meeting within thirty days of incorporation, then at least four
 * meetings each year with not more than 120 days between consecutive meetings.
 * s.173(5) relaxes this to one meeting in each half of a calendar year, at least 90 days
 * apart, for an OPC, a small company, a dormant company and a start-up private company.
 */
export function assessBoardMeetings(input: {
  company: Company;
  meetings: Meeting[];
  /** Calendar year to test, e.g. 2025. s.173 counts by calendar year, not financial year. */
  calendarYear: number;
  /** Only meetings up to this date are expected to have happened. */
  asOf: string;
}): ComplianceFinding[] {
  const { company, meetings, calendarYear, asOf } = input;
  const findings: ComplianceFinding[] = [];
  const s173 = [cite("s.173(1)")];

  const boardMeetings = meetings
    .filter((m) => m.meetingType === "board" && m.meetingDate.startsWith(String(calendarYear)))
    .sort((a, b) => a.meetingDate.localeCompare(b.meetingDate));

  // First board meeting after incorporation — only meaningful in the year of incorporation.
  if (company.incorporationDate.startsWith(String(calendarYear))) {
    const deadline = addDays(company.incorporationDate, 30);
    const first = boardMeetings[0];
    if (!first) {
      findings.push({
        key: "first-board-meeting",
        title: "First board meeting not recorded",
        detail: `The company was incorporated on ${company.incorporationDate}; the first board meeting was due by ${deadline}.`,
        severity: isAfter(asOf, deadline) ? "critical" : "medium",
        citations: s173
      });
    } else if (isAfter(first.meetingDate, deadline)) {
      findings.push({
        key: "first-board-meeting",
        title: "First board meeting held late",
        detail: `Due by ${deadline} (30 days from incorporation on ${company.incorporationDate}) but held on ${first.meetingDate} — ${diffDays(deadline, first.meetingDate)} days late.`,
        severity: "high",
        citations: s173
      });
    } else {
      findings.push(
        ok("first-board-meeting", "First board meeting held in time", `Held on ${first.meetingDate}, within 30 days of incorporation.`, s173)
      );
    }
  }

  const relaxed = hasBoardMeetingRelaxation(company);

  if (relaxed) {
    const firstHalf = boardMeetings.filter((m) => Number(m.meetingDate.slice(5, 7)) <= 6);
    const secondHalf = boardMeetings.filter((m) => Number(m.meetingDate.slice(5, 7)) >= 7);
    const citations = [cite("s.173(5)")];

    // A half that has not finished yet cannot be in default — only report a half that has closed.
    const firstHalfClosed = isAfter(asOf, `${calendarYear}-06-30`);
    const secondHalfClosed = isAfter(asOf, `${calendarYear}-12-31`);

    const missing: string[] = [];
    if (!firstHalf.length && firstHalfClosed) missing.push("first half (January–June)");
    if (!secondHalf.length && secondHalfClosed) missing.push("second half (July–December)");

    if (missing.length) {
      findings.push({
        key: "board-meeting-halves",
        title: "Half-yearly board meeting missing",
        detail: `${company.companyClass === "opc" ? "An OPC" : "A small company"} must hold one board meeting in each half of the calendar year. No meeting recorded in the ${missing.join(" and ")} of ${calendarYear}.`,
        severity: "high",
        citations
      });
    } else if (firstHalf.length && secondHalf.length) {
      const gap = diffDays(firstHalf[firstHalf.length - 1].meetingDate, secondHalf[0].meetingDate);
      if (gap < MIN_GAP_RELAXED_BOARD_MEETINGS_DAYS) {
        findings.push({
          key: "board-meeting-gap-min",
          title: "Gap between half-yearly board meetings too short",
          detail: `The gap between the two meetings must be at least ${MIN_GAP_RELAXED_BOARD_MEETINGS_DAYS} days; the recorded gap is ${gap} days.`,
          severity: "medium",
          citations
        });
      } else {
        findings.push(
          ok(
            "board-meeting-halves",
            "Half-yearly board meeting requirement met",
            `One meeting in each half of ${calendarYear}, ${gap} days apart.`,
            citations
          )
        );
      }
    } else {
      // A half is still open. Say what is still owed rather than reporting a default.
      const open = !secondHalfClosed && !secondHalf.length ? "second half (July–December)" : "first half (January–June)";
      const lastHeld = [...firstHalf, ...secondHalf].pop();
      findings.push({
        key: "board-meeting-halves-pending",
        title: `Board meeting for the ${open} of ${calendarYear} still to be held`,
        detail: `One meeting is required in each half of the calendar year, at least ${MIN_GAP_RELAXED_BOARD_MEETINGS_DAYS} days apart.${
          lastHeld
            ? ` The last recorded meeting was on ${lastHeld.meetingDate}, so the next may be held on or after ${addDays(lastHeld.meetingDate, MIN_GAP_RELAXED_BOARD_MEETINGS_DAYS)}.`
            : ""
        }`,
        severity: "medium",
        citations
      });
    }

    if (company.companyClass === "opc") {
      findings.push({
        key: "opc-single-director",
        title: "One Person Company — check the single-director exemption",
        detail:
          "Where an OPC has only one director, s.173 does not apply at all; the resolution is simply entered in the minutes book and signed under s.122(4). Confirm the number of directors before treating a missed meeting as a default.",
        severity: "low",
        citations: [cite("s.173(5) proviso"), cite("s.122(4)")]
      });
    }

    return findings;
  }

  // Standard regime — four meetings, maximum 120-day gap.
  const yearIsComplete = !asOf.startsWith(String(calendarYear));
  if (boardMeetings.length < 4) {
    findings.push({
      key: "board-meeting-count",
      title: `Only ${boardMeetings.length} board meeting${boardMeetings.length === 1 ? "" : "s"} recorded in ${calendarYear}`,
      detail: `s.173(1) requires a minimum of four board meetings every year. ${
        yearIsComplete
          ? `The calendar year is closed, so this is a completed default carrying a penalty under s.172.`
          : `${4 - boardMeetings.length} more meeting${4 - boardMeetings.length === 1 ? "" : "s"} must be held before 31 December ${calendarYear}.`
      }`,
      severity: yearIsComplete ? "critical" : "high",
      citations: yearIsComplete ? [...s173, cite("s.172")] : s173
    });
  } else {
    findings.push(
      ok("board-meeting-count", `Four board meetings held in ${calendarYear}`, `${boardMeetings.length} meetings recorded.`, s173)
    );
  }

  for (let i = 1; i < boardMeetings.length; i += 1) {
    const gap = diffDays(boardMeetings[i - 1].meetingDate, boardMeetings[i].meetingDate);
    if (gap > MAX_GAP_BETWEEN_BOARD_MEETINGS_DAYS) {
      findings.push({
        key: `board-meeting-gap-${boardMeetings[i].id}`,
        title: "More than 120 days between consecutive board meetings",
        detail: `${gap} days elapsed between the meetings on ${boardMeetings[i - 1].meetingDate} and ${boardMeetings[i].meetingDate}, against the 120-day ceiling in s.173(1).`,
        severity: "high",
        citations: s173
      });
    }
  }

  return findings;
}

export interface AgmWindow {
  /** Financial year the AGM relates to, as the FY end ISO date. */
  financialYearEnd: string;
  label: string;
  isFirstAgm: boolean;
  /** Last date the AGM may be held, before any Registrar extension. */
  dueDate: string;
  /** The basis on which dueDate was derived, in plain English. */
  basis: string;
  /** Latest date the notice may go out for a meeting held on dueDate. */
  latestNoticeDate: string;
  /** Registrar extension of up to three months is available except for a first AGM. */
  extensionAvailable: boolean;
}

/**
 * s.96(1): the first AGM within nine months of the close of the first financial year, and
 * every later AGM within six months of the close of the financial year, with not more than
 * fifteen months between one AGM and the next.
 */
export function agmWindow(input: {
  company: Company;
  financialYearEnd: string;
  isFirstAgm: boolean;
  /** Date of the previous AGM, where one has been held — drives the 15-month ceiling. */
  previousAgmDate: string | null;
}): AgmWindow {
  const { company, financialYearEnd, isFirstAgm, previousAgmDate } = input;
  const label = financialYearLabel(financialYearEnd);

  if (isFirstAgm) {
    const due = addMonths(financialYearEnd, 9);
    return {
      financialYearEnd,
      label,
      isFirstAgm: true,
      dueDate: due,
      basis: `First AGM — nine months from the close of the first financial year on ${financialYearEnd}. The Registrar cannot extend a first AGM.`,
      latestNoticeDate: latestNoticeDate(due, GENERAL_MEETING_NOTICE_CLEAR_DAYS),
      extensionAvailable: false
    };
  }

  const sixMonthDate = addMonths(financialYearEnd, 6);
  if (!previousAgmDate) {
    return {
      financialYearEnd,
      label,
      isFirstAgm: false,
      dueDate: sixMonthDate,
      basis: `Six months from the close of the financial year on ${financialYearEnd}. No previous AGM date on record, so the fifteen-month ceiling could not be applied — capture it to tighten this date.`,
      latestNoticeDate: latestNoticeDate(sixMonthDate, GENERAL_MEETING_NOTICE_CLEAR_DAYS),
      extensionAvailable: true
    };
  }

  const fifteenMonthDate = addMonths(previousAgmDate, 15);
  const due = minIso(sixMonthDate, fifteenMonthDate);
  const binding =
    due === fifteenMonthDate && fifteenMonthDate !== sixMonthDate
      ? `the fifteen-month ceiling running from the previous AGM on ${previousAgmDate}`
      : `six months from the close of the financial year on ${financialYearEnd}`;

  return {
    financialYearEnd,
    label,
    isFirstAgm: false,
    dueDate: due,
    basis: `Earlier of six months from ${financialYearEnd} (${sixMonthDate}) and fifteen months from the previous AGM on ${previousAgmDate} (${fifteenMonthDate}) — binding limb is ${binding}.`,
    latestNoticeDate: latestNoticeDate(due, GENERAL_MEETING_NOTICE_CLEAR_DAYS),
    extensionAvailable: true
  };
}

/** Test an AGM that has been held (or missed) against its s.96 window. */
export function assessAgm(input: {
  company: Company;
  window: AgmWindow;
  agm: Meeting | null;
  asOf: string;
}): ComplianceFinding[] {
  const { company, window: agmWindowValue, agm, asOf } = input;
  const findings: ComplianceFinding[] = [];

  if (!requiresAgm(company)) {
    return [
      {
        key: "agm-not-required",
        title: "No AGM required",
        detail:
          "s.96(1) exempts a One Person Company from holding an annual general meeting. Business that would otherwise be transacted at a general meeting is entered in the minutes book and signed by the sole member under s.122(3).",
        severity: "low",
        citations: [cite("s.96(1)"), cite("s.122(3)")]
      }
    ];
  }

  if (!agm) {
    const overdue = isAfter(asOf, agmWindowValue.dueDate);
    findings.push({
      key: "agm-not-held",
      title: overdue ? `AGM for ${agmWindowValue.label} not held` : `AGM for ${agmWindowValue.label} pending`,
      detail: overdue
        ? `The AGM was due by ${agmWindowValue.dueDate} and is ${diffDays(agmWindowValue.dueDate, asOf)} days overdue. ${agmWindowValue.basis}${
            agmWindowValue.extensionAvailable
              ? " An application to the Registrar for extension under the third proviso to s.96(1) must be made BEFORE the due date — it cannot cure a lapsed window."
              : ""
          }`
        : `Due by ${agmWindowValue.dueDate}. ${agmWindowValue.basis} Notice must issue by ${agmWindowValue.latestNoticeDate} to give 21 clear days.`,
      severity: overdue ? "critical" : "medium",
      citations: [cite("s.96(1)"), ...(overdue ? [cite("s.99")] : [])]
    });
    return findings;
  }

  if (isAfter(agm.meetingDate, agmWindowValue.dueDate)) {
    findings.push({
      key: "agm-late",
      title: `AGM for ${agmWindowValue.label} held after the due date`,
      detail: `Held on ${agm.meetingDate} against a due date of ${agmWindowValue.dueDate} — ${diffDays(agmWindowValue.dueDate, agm.meetingDate)} days late. ${agmWindowValue.basis} If the Registrar granted an extension, record the approval; otherwise this is a s.99 default.`,
      severity: "critical",
      citations: [cite("s.96(1)"), cite("s.99")]
    });
  } else {
    findings.push({
      key: "agm-held",
      title: `AGM for ${agmWindowValue.label} held in time`,
      detail: `Held on ${agm.meetingDate}, within the due date of ${agmWindowValue.dueDate}.`,
      severity: "low",
      citations: [cite("s.96(1)")]
    });
  }

  findings.push(...assessMeetingNotice(company, agm));
  findings.push(...assessQuorum(company, agm));
  findings.push(...assessMinutes(agm, asOf));

  return findings;
}

/**
 * s.101(1) for general meetings (21 clear days) and s.173(3) for board meetings (7 days).
 * Shorter notice is possible in both cases but only on the statutory consent conditions.
 */
export function assessMeetingNotice(company: Company, meeting: Meeting): ComplianceFinding[] {
  const isGeneral = meeting.meetingType === "agm" || meeting.meetingType === "egm";
  const required = isGeneral ? GENERAL_MEETING_NOTICE_CLEAR_DAYS : BOARD_NOTICE_CLEAR_DAYS;
  const citations = isGeneral ? [cite("s.101(1)")] : [cite("s.173(3)")];

  if (!meeting.noticeDate) {
    return [
      {
        key: `notice-missing-${meeting.id}`,
        title: "Notice date not recorded",
        detail: `The meeting on ${meeting.meetingDate} has no notice date on file, so the ${required} clear-day test cannot be run. Capture the notice date from the dispatch record.`,
        severity: "medium",
        citations
      }
    ];
  }

  const actual = clearDaysBetween(meeting.noticeDate, meeting.meetingDate);
  if (actual >= required) {
    return [
      {
        key: `notice-${meeting.id}`,
        title: "Notice period satisfied",
        detail: `Notice dated ${meeting.noticeDate} for a meeting on ${meeting.meetingDate} gives ${actual} clear days against the ${required} required.`,
        severity: "low",
        citations
      }
    ];
  }

  if (isGeneral) {
    const consentThreshold = meeting.meetingType === "agm" ? 95 : 95;
    const consented = meeting.shorterNoticeConsentCount;
    const satisfied = consented != null && company.numberOfMembers > 0
      ? (consented / company.numberOfMembers) * 100 >= consentThreshold
      : false;
    return [
      {
        key: `notice-short-${meeting.id}`,
        title: satisfied ? "Shorter notice validly given" : "Shorter notice — consent not evidenced",
        detail: satisfied
          ? `Only ${actual} clear days were given, but ${consented} of ${company.numberOfMembers} members (${(((consented as number) / company.numberOfMembers) * 100).toFixed(1)}%) consented, meeting the 95% threshold in the proviso to s.101(1). Keep the written consents on file.`
          : `Only ${actual} clear days were given against the ${required} required. Shorter notice is valid only with the consent of not less than 95% of the members entitled to vote${consented != null ? `; ${consented} of ${company.numberOfMembers} consents are recorded` : "; no consents are recorded"}.`,
        severity: satisfied ? "low" : "critical",
        citations: [cite("s.101(1) proviso")]
      }
    ];
  }

  const idPresent = meeting.independentDirectorsPresent > 0;
  return [
    {
      key: `notice-short-${meeting.id}`,
      title: idPresent ? "Shorter board notice — independent director present" : "Shorter board notice — ratification required",
      detail: idPresent
        ? `Only ${actual} clear days were given, which the proviso to s.173(3) permits for urgent business where at least one independent director is present. ${meeting.independentDirectorsPresent} independent director(s) attended. Record the urgency in the minutes.`
        : `Only ${actual} clear days were given against the ${required} required, and no independent director was present. Under the proviso to s.173(3) the decisions taken must be circulated to all directors and become final only on ratification by at least one independent director.`,
      severity: idPresent ? "low" : "high",
      citations: [cite("s.173(3) proviso")]
    }
  ];
}

/** s.174 for board meetings, s.103 for general meetings. */
export function assessQuorum(company: Company, meeting: Meeting): ComplianceFinding[] {
  const isGeneral = meeting.meetingType === "agm" || meeting.meetingType === "egm";

  if (isGeneral) {
    const required = generalMeetingQuorum(company, company.numberOfMembers);
    const met = meeting.attendeeCount >= required;
    return [
      {
        key: `quorum-${meeting.id}`,
        title: met ? "General meeting quorum present" : "General meeting quorum NOT present",
        detail: met
          ? `${meeting.attendeeCount} members present against the ${required} required for a ${company.companyClass} company with ${company.numberOfMembers} members.`
          : `Only ${meeting.attendeeCount} members present against the ${required} required by s.103(1). If quorum was not present within half an hour the meeting stands adjourned under s.103(2), and any business transacted is void.`,
        severity: met ? "low" : "critical",
        citations: [cite("s.103")]
      }
    ];
  }

  if (meeting.boardStrengthOnDate == null) {
    return [
      {
        key: `quorum-${meeting.id}`,
        title: "Board strength not recorded",
        detail: `The board strength on ${meeting.meetingDate} is not on file, so the s.174 quorum test cannot be run.`,
        severity: "medium",
        citations: [cite("s.174(1)")]
      }
    ];
  }

  const required = boardQuorum(meeting.boardStrengthOnDate);
  const met = meeting.attendeeCount >= required;
  return [
    {
      key: `quorum-${meeting.id}`,
      title: met ? "Board quorum present" : "Board quorum NOT present",
      detail: met
        ? `${meeting.attendeeCount} directors present against the ${required} required (one-third of a board of ${meeting.boardStrengthOnDate}, or two, whichever is higher).`
        : `Only ${meeting.attendeeCount} directors present against the ${required} required by s.174(1) for a board of ${meeting.boardStrengthOnDate}. The meeting was not validly constituted and its resolutions are open to challenge.`,
      severity: met ? "low" : "critical",
      citations: [cite("s.174(1)")]
    }
  ];
}

/** s.118(1): minutes prepared, signed and entered in the minutes book within thirty days. */
export function assessMinutes(meeting: Meeting, asOf: string): ComplianceFinding[] {
  const deadline = addDays(meeting.meetingDate, MINUTES_ENTRY_DAYS);
  const citations = [cite("s.118(1)"), cite("Secretarial Standard SS-1 / SS-2", "s.118(10)")];

  if (!meeting.minutesEnteredDate) {
    const overdue = isAfter(asOf, deadline);
    return [
      {
        key: `minutes-${meeting.id}`,
        title: overdue ? "Minutes not entered within thirty days" : "Minutes entry pending",
        detail: overdue
          ? `Minutes for the meeting on ${meeting.meetingDate} were due to be entered and signed by ${deadline} and are ${diffDays(deadline, asOf)} days overdue. s.118(11) attaches a penalty of ₹25,000 on the company and ₹5,000 on each defaulting officer.`
          : `Minutes for the meeting on ${meeting.meetingDate} must be entered and signed by ${deadline}.`,
        severity: overdue ? "high" : "low",
        citations
      }
    ];
  }

  const late = isAfter(meeting.minutesEnteredDate, deadline);
  return [
    {
      key: `minutes-${meeting.id}`,
      title: late ? "Minutes entered late" : "Minutes entered in time",
      detail: late
        ? `Entered on ${meeting.minutesEnteredDate}, ${diffDays(deadline, meeting.minutesEnteredDate)} days after the ${deadline} deadline.`
        : `Entered on ${meeting.minutesEnteredDate}, within thirty days of the meeting.`,
      severity: late ? "medium" : "low",
      citations
    }
  ];
}

/**
 * Plan the next board meeting so the 120-day gap is never breached: the last permissible
 * date, and the last date the notice can issue for it.
 */
export function nextBoardMeetingWindow(input: {
  company: Company;
  lastBoardMeetingDate: string | null;
  asOf: string;
}): { latestDate: string; latestNoticeDate: string; basis: string } {
  const { company, lastBoardMeetingDate, asOf } = input;
  const relaxed = hasBoardMeetingRelaxation(company);

  if (!lastBoardMeetingDate) {
    const latest = addDays(company.incorporationDate, 30);
    return {
      latestDate: latest,
      latestNoticeDate: latestNoticeDate(latest, BOARD_NOTICE_CLEAR_DAYS),
      basis: `No board meeting on record. The first meeting was due within 30 days of incorporation on ${company.incorporationDate}.`
    };
  }

  if (relaxed) {
    const year = Number(asOf.slice(0, 4));
    const lastWasFirstHalf = Number(lastBoardMeetingDate.slice(5, 7)) <= 6;
    const latest = lastWasFirstHalf ? `${year}-12-31` : `${year + 1}-06-30`;
    const earliest = addDays(lastBoardMeetingDate, MIN_GAP_RELAXED_BOARD_MEETINGS_DAYS);
    return {
      latestDate: latest,
      latestNoticeDate: latestNoticeDate(latest, BOARD_NOTICE_CLEAR_DAYS),
      basis: `s.173(5) relaxation applies: one meeting in each half of the calendar year, at least 90 days apart. The next meeting must fall on or after ${earliest} and on or before ${latest}.`
    };
  }

  const latest = addDays(lastBoardMeetingDate, MAX_GAP_BETWEEN_BOARD_MEETINGS_DAYS);
  return {
    latestDate: latest,
    latestNoticeDate: latestNoticeDate(latest, BOARD_NOTICE_CLEAR_DAYS),
    basis: `The last board meeting was on ${lastBoardMeetingDate}. s.173(1) allows a maximum gap of ${MAX_GAP_BETWEEN_BOARD_MEETINGS_DAYS} days, so the next meeting must be held by ${maxIso(latest, asOf) === latest ? latest : latest}.`
  };
}
