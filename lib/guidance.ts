/**
 * The next-action engine — "if I could do only one thing today, what should it be?"
 *
 * One pure function over the computed snapshot. No new statutory logic lives here: it
 * RANKS what the engines already computed, it never computes a date or a rupee. The
 * cascade is strict single-winner — the first tier with a candidate decides, so the
 * answer is always defensible from the lists already on screen:
 *
 *   1. An outer limit approaching or passed — the filing is becoming IMPOSSIBLE, not
 *      merely expensive (CHG-1 at 120 days, CHG-4 at 300, INC-20A at 180).
 *   2. Overdue critical obligations, worst exposure first.
 *   3. Overdue anything else.
 *   4. Critical governance findings — no quorum, AGM missed, register not maintained.
 *   5. Due within the next 30 days, critical first.
 *   6. Otherwise: the next upcoming item, so the panel always teaches something.
 */

import { getPlaybook } from "@/lib/companies-act/playbook";
import type { ComplianceFinding, ObligationSeverity, ObligationStatus } from "@/lib/types";

export interface NextAction {
  title: string;
  /** Why THIS item outranks everything else, in plain prose. */
  why: string;
  /** Ordered method, pulled from the playbook where one exists. */
  steps: string[];
  /** Null when the action arises from a finding rather than a calendar item. */
  obligationId: string | null;
  severity: ObligationSeverity;
}

/** The snapshot fields the cascade actually reads — a full ComplianceSnapshot satisfies this. */
export interface NextActionInput {
  statuses: ObligationStatus[];
  findings: ComplianceFinding[];
}

const OUTER_LIMIT_PREFIX = "outer-limit-";

const SEVERITY_RANK: Record<ObligationSeverity, number> = { critical: 0, high: 1, medium: 2, low: 3 };

/** Ranking key only — the two figures are never DISPLAYED as one sum. */
function exposureRank(status: ObligationStatus): number {
  const e = status.exposure;
  if (!e) return 0;
  return e.additionalFeeInr + e.companyPenaltyInr + e.officerPenaltyInr;
}

function stepsFor(status: ObligationStatus): string[] {
  return getPlaybook(status.guidanceKey)?.steps.map((s) => s.title) ?? [];
}

function overdueWhy(status: ObligationStatus): string {
  const days = Math.abs(status.daysRemaining);
  const base = `${days} day${days === 1 ? "" : "s"} overdue (due ${status.dueDate}).`;
  const playbook = getPlaybook(status.guidanceKey);
  return playbook ? `${base} ${playbook.consequenceOfDefault}` : `${base} ${status.description}`;
}

export function nextAction(input: NextActionInput): NextAction | null {
  const open = input.statuses.filter((s) => s.state !== "completed" && s.state !== "not-applicable");
  const byId = new Map(open.map((s) => [s.id, s]));

  /* Tier 1 — outer limits. The findings engine already decided which obligations have one
     approaching or passed; the finding key carries the obligation id. */
  const outerLimits = input.findings
    .filter((f) => f.key.startsWith(OUTER_LIMIT_PREFIX))
    .map((f) => ({ finding: f, status: byId.get(f.key.slice(OUTER_LIMIT_PREFIX.length)) }))
    .filter((x): x is { finding: ComplianceFinding; status: ObligationStatus } => Boolean(x.status))
    .sort((a, b) => a.status.dueDate.localeCompare(b.status.dueDate));
  if (outerLimits.length > 0) {
    const { finding, status } = outerLimits[0];
    return {
      title: status.title,
      why: `${finding.title}. ${finding.detail}`,
      steps: stepsFor(status),
      obligationId: status.id,
      severity: "critical"
    };
  }

  /* Tier 2 — overdue critical, worst exposure first. */
  const overdueCritical = open
    .filter((s) => s.state === "overdue" && s.severity === "critical")
    .sort((a, b) => exposureRank(b) - exposureRank(a) || a.dueDate.localeCompare(b.dueDate));
  if (overdueCritical.length > 0) {
    const status = overdueCritical[0];
    return { title: status.title, why: overdueWhy(status), steps: stepsFor(status), obligationId: status.id, severity: status.severity };
  }

  /* Tier 3 — overdue anything else, worst exposure first. */
  const overdueRest = open
    .filter((s) => s.state === "overdue")
    .sort(
      (a, b) =>
        SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
        exposureRank(b) - exposureRank(a) ||
        a.dueDate.localeCompare(b.dueDate)
    );
  if (overdueRest.length > 0) {
    const status = overdueRest[0];
    return { title: status.title, why: overdueWhy(status), steps: stepsFor(status), obligationId: status.id, severity: status.severity };
  }

  /* Tier 4 — critical governance findings (outer-limit findings were consumed by tier 1). */
  const criticalFindings = input.findings.filter((f) => f.severity === "critical" && !f.key.startsWith(OUTER_LIMIT_PREFIX));
  if (criticalFindings.length > 0) {
    const finding = criticalFindings[0];
    return {
      title: finding.title,
      why: finding.detail,
      steps: [],
      obligationId: null,
      severity: "critical"
    };
  }

  /* Tier 5 — due inside the 30-day window, critical first, then soonest. */
  const dueSoon = open
    .filter((s) => s.state === "due-soon")
    .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || a.dueDate.localeCompare(b.dueDate));
  if (dueSoon.length > 0) {
    const status = dueSoon[0];
    const playbook = getPlaybook(status.guidanceKey);
    return {
      title: status.title,
      why: `Due ${status.dueDate} — ${status.daysRemaining} day${status.daysRemaining === 1 ? "" : "s"} left. ${
        playbook ? playbook.whyItMatters : status.description
      }`,
      steps: stepsFor(status),
      obligationId: status.id,
      severity: status.severity
    };
  }

  /* Tier 6 — nothing urgent: surface the next upcoming item so the panel still teaches. */
  const upcoming = open.filter((s) => s.state === "upcoming").sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  if (upcoming.length > 0) {
    const status = upcoming[0];
    const playbook = getPlaybook(status.guidanceKey);
    return {
      title: status.title,
      why: `Nothing is overdue. Next on the calendar: due ${status.dueDate}, in ${status.daysRemaining} days. ${
        playbook ? playbook.whyItMatters : status.description
      }`,
      steps: stepsFor(status),
      obligationId: status.id,
      severity: status.severity
    };
  }

  return null;
}
