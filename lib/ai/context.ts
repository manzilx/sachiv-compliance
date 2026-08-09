/**
 * Builds the "company file" that every AI call is grounded in.
 *
 * This is the whole trust model of the AI layer: the rule engine computes the facts, this
 * module serialises them, and the model is told it may not compute anything itself. If a
 * figure is not in here, the model has no business stating it.
 */

import { describeCompanyClass, formatInr } from "@/lib/companies-act/classification";
import { financialYearLabel } from "@/lib/companies-act/dates";
import type { CompanyContext } from "@/lib/repository";
import type { ObligationStatus } from "@/lib/types";

function line(obligation: ObligationStatus): string {
  const parts = [
    obligation.formCode ? `[${obligation.formCode}]` : "[no e-form]",
    obligation.title,
    `due ${obligation.dueDate}`,
    obligation.state === "overdue"
      ? `OVERDUE by ${Math.abs(obligation.daysRemaining)} days`
      : obligation.state === "completed"
        ? `filed ${obligation.filedDate}${obligation.srn ? ` (SRN ${obligation.srn})` : ""}`
        : `${obligation.daysRemaining} days remaining`,
    obligation.citations.map((c) => c.provision).join(", ")
  ];
  if (obligation.exposure) {
    parts.push(
      `exposure: additional fee ${formatInr(obligation.exposure.additionalFeeInr)}, company penalty ${formatInr(obligation.exposure.companyPenaltyInr)}, officer penalty ${formatInr(obligation.exposure.officerPenaltyInr)}`
    );
  }
  return `- ${parts.join(" | ")}`;
}

export function buildCompanyFile(context: CompanyContext): string {
  const { company, snapshot, directors, kmp, meetings, events, registers } = context;
  const activeDirectors = directors.filter((d) => !d.cessationDate);
  const activeKmp = kmp.filter((k) => !k.cessationDate);

  const sections: string[] = [];

  sections.push(
    [
      "## COMPANY",
      `Name: ${company.name}`,
      `CIN: ${company.cin}`,
      `Class: ${describeCompanyClass(company)} (${company.listingStatus})`,
      `Small company under s.2(85): ${snapshot.profile.isSmallCompany ? "YES" : "NO"} — ${snapshot.profile.smallCompanyReason}`,
      `Incorporated: ${company.incorporationDate}`,
      `Financial year end: ${company.financialYearEnd}`,
      `Registered office: ${company.registeredOfficeCity}, ${company.registeredOfficeState}`,
      `Paid-up capital: ${formatInr(company.paidUpCapitalInr)}`,
      `Turnover: ${formatInr(company.turnoverInr)}`,
      `Net worth: ${formatInr(company.netWorthInr)}`,
      `Net profit (preceding FY): ${formatInr(company.netProfitInr)}`,
      `Bank / PFI borrowings: ${formatInr(company.bankBorrowingsInr)}`,
      `Aggregate loans, debentures and deposits: ${formatInr(company.outstandingLoansDebenturesDepositsInr)}`,
      `Members: ${company.numberOfMembers}`,
      `AGM required: ${snapshot.profile.requiresAgm ? "YES" : "NO (One Person Company, s.96(1))"}`,
      `s.173(5) board meeting relaxation: ${snapshot.profile.hasBoardMeetingRelaxation ? "YES — one meeting per half year, 90 days apart" : "NO — four meetings a year, maximum 120-day gap"}`,
      `MSME dues outstanding beyond 45 days: ${company.hasMsmeDuesBeyond45Days ? "YES" : "NOT RECORDED"}`
    ].join("\n")
  );

  sections.push(
    [
      "## COMPLIANCE POSITION AS AT " + snapshot.asOf,
      `Health score: ${snapshot.healthScore}/100 (grade ${snapshot.healthGrade})`,
      `Overdue: ${snapshot.overdue.length} | Due within 30 days: ${snapshot.dueSoon.length} | Upcoming: ${snapshot.upcoming.length}`,
      `Aggregate late-filing exposure: additional fee ${formatInr(snapshot.totalAdditionalFeeInr)}, company penalty ${formatInr(snapshot.totalCompanyPenaltyInr)}, officer penalty ${formatInr(snapshot.totalOfficerPenaltyInr)}`
    ].join("\n")
  );

  if (snapshot.overdue.length) {
    sections.push(["## OVERDUE OBLIGATIONS", ...snapshot.overdue.map(line)].join("\n"));
  }
  if (snapshot.dueSoon.length) {
    sections.push(["## DUE WITHIN 30 DAYS", ...snapshot.dueSoon.map(line)].join("\n"));
  }
  if (snapshot.upcoming.length) {
    sections.push(["## UPCOMING", ...snapshot.upcoming.slice(0, 12).map(line)].join("\n"));
  }

  const adverse = snapshot.findings.filter((f) => f.severity !== "low");
  if (adverse.length) {
    sections.push(
      [
        "## GOVERNANCE FINDINGS",
        ...adverse.map((f) => `- [${f.severity}] ${f.title}: ${f.detail} (${f.citations.map((c) => c.provision).join(", ")})`)
      ].join("\n")
    );
  }

  sections.push(
    [
      "## APPLICABILITY",
      ...snapshot.profile.applicability.map(
        (a) =>
          `- ${a.label}: ${a.applicable ? "APPLIES" : "does not apply"} — ${a.reason} [${a.citations.map((c) => c.provision).join(", ")}]${a.applicable ? ` Requirement: ${a.requirement}` : ""}`
      )
    ].join("\n")
  );

  sections.push(
    [
      "## BOARD AND KMP",
      ...activeDirectors.map(
        (d) =>
          `- Director: ${d.name}, DIN ${d.din}, ${d.designation}, appointed ${d.appointmentDate}${d.isWoman ? ", woman director" : ""}${d.dscExpiryDate ? `, DSC expires ${d.dscExpiryDate}` : ""}`
      ),
      ...activeKmp.map((k) => `- KMP: ${k.name}, ${k.role}${k.membershipNumber ? `, membership ${k.membershipNumber}` : ""}, appointed ${k.appointmentDate}`),
      activeDirectors.length === 0 && activeKmp.length === 0 ? "- No directors or KMP on file." : ""
    ]
      .filter(Boolean)
      .join("\n")
  );

  const recentMeetings = meetings.slice(0, 8);
  if (recentMeetings.length) {
    sections.push(
      [
        "## RECENT MEETINGS",
        ...recentMeetings.map(
          (m) =>
            `- ${m.meetingType.toUpperCase()} on ${m.meetingDate}, notice ${m.noticeDate ?? "not recorded"}, ${m.attendeeCount} present${m.boardStrengthOnDate ? ` of a board of ${m.boardStrengthOnDate}` : ""}, minutes ${m.minutesEnteredDate ?? "NOT ENTERED"}`
        )
      ].join("\n")
    );
  }

  const recentEvents = events.slice(0, 8);
  if (recentEvents.length) {
    sections.push(
      ["## RECENT STATUTORY EVENTS", ...recentEvents.map((e) => `- ${e.eventDate} ${e.eventType}: ${e.description}`)].join("\n")
    );
  }

  const missing = registers.filter((r) => !r.isMaintained);
  if (missing.length) {
    sections.push(["## REGISTERS NOT MAINTAINED", ...missing.map((r) => `- ${r.registerCode}`)].join("\n"));
  }

  const closedYear = snapshot.statuses.find((s) => s.financialYearEnd)?.financialYearEnd;
  if (closedYear) sections.push(`## FINANCIAL YEAR IN VIEW\n${financialYearLabel(closedYear)} and later.`);

  return sections.join("\n\n");
}
