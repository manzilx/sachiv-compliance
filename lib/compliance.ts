/**
 * Aggregation layer: turns the statutory engines plus the company's own records into the
 * one thing a Company Secretary actually wants — a ranked list of what is overdue, what is
 * due next, what it will cost if it slips, and a defensible health score.
 */

import { diffDays, financialYearEndOnOrBefore, isAfter, todayIso } from "@/lib/companies-act/dates";
import { assessSmallCompany, hasBoardMeetingRelaxation, requiresAgm } from "@/lib/companies-act/classification";
import { assessAllApplicability } from "@/lib/companies-act/applicability";
import { buildAnnualObligations } from "@/lib/companies-act/annual-calendar";
import { assessDirectors } from "@/lib/companies-act/directors";
import { buildAllEventObligations, outerLimitForForm } from "@/lib/companies-act/event-obligations";
import { agmWindow, assessAgm, assessBoardMeetings } from "@/lib/companies-act/meetings";
import { computeExposure } from "@/lib/companies-act/penalties";
import { registersFor } from "@/lib/companies-act/registers";
import type {
  Company,
  CompanyProfile,
  ComplianceFinding,
  Director,
  Filing,
  Meeting,
  Obligation,
  ObligationSeverity,
  ObligationStatus,
  RegisterRecord,
  StatutoryEvent
} from "@/lib/types";

/** An obligation inside this window is flagged as needing attention now. */
export const DUE_SOON_DAYS = 30;

export function buildCompanyProfile(company: Company): CompanyProfile {
  const small = assessSmallCompany(company);
  return {
    company,
    isSmallCompany: small.isSmallCompany,
    smallCompanyReason: small.reason,
    hasBoardMeetingRelaxation: hasBoardMeetingRelaxation(company),
    requiresAgm: requiresAgm(company),
    applicability: assessAllApplicability(company)
  };
}

export interface ComplianceInput {
  company: Company;
  events: StatutoryEvent[];
  meetings: Meeting[];
  filings: Filing[];
  registers: RegisterRecord[];
  /** The board list, for the director-level checks; optional so calendar-only callers stay simple. */
  directors?: Director[];
  /** Financial year ends to build the annual calendar for, newest last. */
  financialYearEnds: string[];
  asOf?: string;
}

/** Find the AGM held for a financial year, if any. Exported so the filing-pack mappers attribute the same meeting. */
export function agmForYear(meetings: Meeting[], financialYearEnd: string): Meeting | null {
  // The AGM for a year ending 31 March 2025 is the one held after that date and before the next year end.
  const windowStart = financialYearEnd;
  const windowEnd = `${Number(financialYearEnd.slice(0, 4)) + 1}-${financialYearEnd.slice(5)}`;
  const candidates = meetings
    .filter((m) => m.meetingType === "agm" && isAfter(m.meetingDate, windowStart) && !isAfter(m.meetingDate, windowEnd))
    .sort((a, b) => a.meetingDate.localeCompare(b.meetingDate));
  return candidates[0] ?? null;
}

export function buildObligations(input: ComplianceInput): Obligation[] {
  const { company, events, meetings, financialYearEnds } = input;
  const sortedYears = [...financialYearEnds].sort();

  const annual = sortedYears.flatMap((fyEnd, index) => {
    const agm = agmForYear(meetings, fyEnd);
    const previousFyEnd = sortedYears[index - 1] ?? null;
    const previousAgm = previousFyEnd ? agmForYear(meetings, previousFyEnd) : null;
    const anyEarlierAgm = meetings.some((m) => m.meetingType === "agm" && !isAfter(m.meetingDate, fyEnd));

    return buildAnnualObligations({
      company,
      financialYearEnd: fyEnd,
      agmDate: agm?.meetingDate ?? null,
      previousAgmDate: previousAgm?.meetingDate ?? null,
      isFirstAgm: !anyEarlierAgm && !previousAgm,
      hasSubsidiaries: company.isHoldingCompany
    });
  });

  return [...annual, ...buildAllEventObligations(company, events)].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

/**
 * Match an obligation to the filing that discharges it.
 *
 * An explicit `obligationId` always wins — that is how a governance duty with no e-form
 * (obtain MBP-1, approve the Board's report) gets ticked off at all. Older records that
 * predate the link fall back to matching on form code plus financial year or event.
 */
function matchFiling(obligation: Obligation, filings: Filing[]): Filing | null {
  const linked = filings.find((f) => f.obligationId === obligation.id);
  if (linked) return linked;
  if (!obligation.formCode) return null;
  // formCode + financialYearEnd is normally a unique key for a company's obligations, but
  // MSME-1 raises two obligations a year (the April–September and October–March halves)
  // that share both — the due date is the only thing that tells them apart, so it must be
  // part of the fallback match or filing one half silently marks the other filed too.
  return (
    filings.find(
      (f) =>
        f.formCode === obligation.formCode &&
        f.dueDate === obligation.dueDate &&
        (obligation.eventId ? f.eventId === obligation.eventId : f.financialYearEnd === obligation.financialYearEnd)
    ) ?? null
  );
}

/**
 * A charge form is priced off the date the charge was created or satisfied, and beyond
 * sixty days on the amount it secures. Pull both from the triggering event so the fee
 * ladder in penalties.ts can be used instead of the generic slab table.
 */
function chargeContextFor(
  obligation: Obligation,
  options: { company: Company; events: StatutoryEvent[] } | undefined
): Parameters<typeof computeExposure>[0]["charge"] {
  if (!options || !obligation.eventId) return undefined;
  if (!obligation.formCode?.startsWith("CHG")) return undefined;
  const event = options.events.find((e) => e.id === obligation.eventId);
  if (!event) return undefined;
  return {
    eventDate: event.eventDate,
    amountSecuredInr: event.amountInr ?? 0,
    isSmallCompanyOrOpc:
      options.company.companyClass === "opc" || assessSmallCompany(options.company).isSmallCompany
  };
}

export function statusFor(
  obligation: Obligation,
  filings: Filing[],
  asOf: string,
  options?: { company: Company; events: StatutoryEvent[] }
): ObligationStatus {
  const filing = matchFiling(obligation, filings);
  const daysRemaining = diffDays(asOf, obligation.dueDate);
  const charge = chargeContextFor(obligation, options);

  if (filing?.status === "not-applicable") {
    return { ...obligation, state: "not-applicable", daysRemaining, filedDate: null, srn: null, exposure: null };
  }

  if (filing?.filedDate) {
    const lateExposure = isAfter(filing.filedDate, obligation.dueDate) && obligation.formCode
      ? computeExposure({
          formCode: obligation.formCode,
          dueDate: obligation.dueDate,
          asOf: filing.filedDate,
          normalFeeInr: obligation.normalFeeInr,
          charge
        })
      : null;
    return {
      ...obligation,
      state: "completed",
      daysRemaining,
      filedDate: filing.filedDate,
      srn: filing.srn,
      exposure: lateExposure
    };
  }

  const overdue = daysRemaining < 0;
  const exposure =
    overdue && obligation.formCode
      ? computeExposure({
          formCode: obligation.formCode,
          dueDate: obligation.dueDate,
          asOf,
          normalFeeInr: obligation.normalFeeInr,
          charge
        })
      : null;

  return {
    ...obligation,
    state: overdue ? "overdue" : daysRemaining <= DUE_SOON_DAYS ? "due-soon" : "upcoming",
    daysRemaining,
    filedDate: null,
    srn: null,
    exposure
  };
}

export interface ComplianceSnapshot {
  profile: CompanyProfile;
  asOf: string;
  statuses: ObligationStatus[];
  overdue: ObligationStatus[];
  dueSoon: ObligationStatus[];
  upcoming: ObligationStatus[];
  findings: ComplianceFinding[];
  /** Total exposure across every overdue item. */
  totalAdditionalFeeInr: number;
  totalCompanyPenaltyInr: number;
  totalOfficerPenaltyInr: number;
  healthScore: number;
  healthGrade: "A" | "B" | "C" | "D" | "E";
}

const SEVERITY_WEIGHT: Record<ObligationSeverity, number> = {
  critical: 12,
  high: 7,
  medium: 3,
  low: 1
};

export function buildComplianceSnapshot(input: ComplianceInput): ComplianceSnapshot {
  const asOf = input.asOf ?? todayIso();
  const { company, meetings, filings, registers } = input;

  const profile = buildCompanyProfile(company);
  const obligations = buildObligations({ ...input, asOf });
  const statuses = obligations.map((o) => statusFor(o, filings, asOf, { company, events: input.events }));

  const overdue = statuses.filter((s) => s.state === "overdue");
  const dueSoon = statuses.filter((s) => s.state === "due-soon");
  const upcoming = statuses.filter((s) => s.state === "upcoming");

  const findings: ComplianceFinding[] = [];

  /* Board meeting compliance for the current and previous calendar year. */
  const currentYear = Number(asOf.slice(0, 4));
  for (const year of [currentYear - 1, currentYear]) {
    if (Number(company.incorporationDate.slice(0, 4)) > year) continue;
    findings.push(...assessBoardMeetings({ company, meetings, calendarYear: year, asOf }));
  }

  /* AGM compliance for the most recently closed financial year. */
  const latestFyEnd = [...input.financialYearEnds].sort().pop();
  if (latestFyEnd && requiresAgm(company)) {
    const agm = agmForYear(meetings, latestFyEnd);
    const priorFyEnd = financialYearEndOnOrBefore(latestFyEnd, company.financialYearEnd) === latestFyEnd
      ? `${Number(latestFyEnd.slice(0, 4)) - 1}-${latestFyEnd.slice(5)}`
      : null;
    const previousAgm = priorFyEnd ? agmForYear(meetings, priorFyEnd) : null;
    const window = agmWindow({
      company,
      financialYearEnd: latestFyEnd,
      isFirstAgm: !previousAgm && !meetings.some((m) => m.meetingType === "agm"),
      previousAgmDate: previousAgm?.meetingDate ?? null
    });
    findings.push(...assessAgm({ company, window, agm, asOf }));
  }

  /* Director-level checks — DSC validity, per-director KYC, residency, board composition. */
  findings.push(...assessDirectors({ company, directors: input.directors ?? [], asOf }));

  /* Statutory registers. */
  for (const definition of registersFor(company)) {
    const record = registers.find((r) => r.registerCode === definition.code);
    if (!record || !record.isMaintained) {
      findings.push({
        key: `register-${definition.code}`,
        title: `${definition.name} not maintained`,
        detail: `${definition.purpose} ${definition.condition}${definition.penaltyNote ? ` ${definition.penaltyNote}` : ""}`,
        severity: definition.penaltyNote ? "critical" : "high",
        citations: definition.citations
      });
    }
  }

  /* Outer limits — filings that will become impossible, not merely expensive. */
  for (const status of [...overdue, ...dueSoon]) {
    if (!status.formCode || !status.eventId) continue;
    const event = input.events.find((e) => e.id === status.eventId);
    if (!event) continue;
    const limit = outerLimitForForm(status.formCode, event.eventDate, company);
    if (!limit) continue;
    const daysToLimit = diffDays(asOf, limit.date);
    findings.push({
      key: `outer-limit-${status.id}`,
      title:
        daysToLimit < 0
          ? `${status.formCode}: outer limit passed on ${limit.date}`
          : `${status.formCode}: only ${daysToLimit} days until the outer limit on ${limit.date}`,
      detail: limit.consequence,
      severity: daysToLimit < 0 ? "critical" : daysToLimit <= 30 ? "critical" : "high",
      citations: status.citations
    });
  }

  const totalAdditionalFeeInr = overdue.reduce((sum, s) => sum + (s.exposure?.additionalFeeInr ?? 0), 0);
  const totalCompanyPenaltyInr = overdue.reduce((sum, s) => sum + (s.exposure?.companyPenaltyInr ?? 0), 0);
  const totalOfficerPenaltyInr = overdue.reduce((sum, s) => sum + (s.exposure?.officerPenaltyInr ?? 0), 0);

  const { score, grade } = healthScore({ statuses, findings });

  return {
    profile,
    asOf,
    statuses,
    overdue,
    dueSoon,
    upcoming,
    findings: findings.sort((a, b) => SEVERITY_WEIGHT[b.severity] - SEVERITY_WEIGHT[a.severity]),
    totalAdditionalFeeInr,
    totalCompanyPenaltyInr,
    totalOfficerPenaltyInr,
    healthScore: score,
    healthGrade: grade
  };
}

/**
 * A transparent score: start at 100, deduct the severity weight of every overdue
 * obligation and every adverse finding, and floor at zero. Deliberately simple — a CS
 * should be able to reconstruct it by hand from the lists on screen.
 */
export function healthScore(input: {
  statuses: ObligationStatus[];
  findings: ComplianceFinding[];
}): { score: number; grade: ComplianceSnapshot["healthGrade"] } {
  let score = 100;

  for (const status of input.statuses) {
    if (status.state === "overdue") score -= SEVERITY_WEIGHT[status.severity];
    else if (status.state === "due-soon" && status.severity === "critical") score -= 2;
  }

  // Only adverse findings deduct; the engines also emit positive confirmations at low severity.
  for (const finding of input.findings) {
    if (finding.severity === "critical") score -= 8;
    else if (finding.severity === "high") score -= 4;
    else if (finding.severity === "medium") score -= 1;
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const grade = score >= 90 ? "A" : score >= 75 ? "B" : score >= 60 ? "C" : score >= 40 ? "D" : "E";
  return { score, grade };
}

/**
 * The financial years worth building a calendar for. Two by default — the year in progress
 * and the one before it, which is the window a Company Secretary actually works in. Going
 * further back just fills the calendar with history that was closed on onboarding.
 */
export function recentFinancialYearEnds(company: Company, asOf: string, count = 2): string[] {
  const years: string[] = [];
  let cursor = financialYearEndOnOrBefore(asOf, company.financialYearEnd);
  for (let i = 0; i < count; i += 1) {
    if (isAfter(company.incorporationDate, cursor)) break;
    years.unshift(cursor);
    cursor = `${Number(cursor.slice(0, 4)) - 1}-${cursor.slice(5)}`;
  }
  return years;
}
