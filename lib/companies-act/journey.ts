/**
 * The readiness journey — the company's compliance life as a six-phase ladder.
 *
 * Folded entirely from the computed snapshot: no new statutory logic, no new dates. Each
 * phase reports how much of it is done, how much applies at all, and what is blocking it.
 *
 * The honesty rule (borrowed from claim-lifecycle-progress in the claims app): an item
 * recorded NOT APPLICABLE leaves the denominator entirely. A company with no CSR duty is
 * not "80% compliant because CSR is missing" — the percentage only measures what the law
 * actually asks of THIS company.
 */

import { registersFor } from "@/lib/companies-act/registers";
import type { CompanyProfile, ComplianceFinding, ObligationStatus } from "@/lib/types";

export type JourneyPhaseKey = "incorporation" | "board" | "annual" | "periodic" | "events" | "registers";

export interface JourneyPhase {
  key: JourneyPhaseKey;
  title: string;
  /** What the phase covers, for the rail's subtitle. */
  covers: string;
  doneCount: number;
  /** Denominator — items that actually apply. N/A items are excluded. */
  applicableCount: number;
  /** 0–100. A phase with nothing applicable reads 100 — nothing owed is fully done. */
  pct: number;
  /** What stands in the way: overdue items and adverse findings, worst first. */
  blockers: string[];
}

export interface JourneyInput {
  profile: CompanyProfile;
  statuses: ObligationStatus[];
  findings: ComplianceFinding[];
}

/** Explicit phase per guidance key; the key wins over the source fallback. */
const PHASE_BY_KEY: Record<string, JourneyPhaseKey> = {
  "INC-20A": "incorporation",
  "INC-22": "incorporation",
  "first-board-meeting": "incorporation",
  "first-auditor": "incorporation",
  "share-certificates": "incorporation",

  "mbp-1": "board",
  "dir-8": "board",
  "cfo-sign-financials": "annual",

  agm: "annual",
  "opc-financials": "annual",
  "board-report": "annual",
  "AOC-4": "annual",
  "AOC-4 CFS": "annual",
  "MGT-7": "annual",
  "MGT-7A": "annual",
  "mgt-8": "annual",
  "ADT-1": "annual",
  "mr-3": "annual",
  "CSR-2": "annual",
  "csr-unspent-transfer": "annual",
  "accounts-adopted": "annual",
  "agm-minutes": "annual",

  "DPT-3": "periodic",
  "DIR-3 KYC": "periodic",
  "MSME-1": "periodic",
  "msme-applicability-check": "periodic",
  "PAS-6": "periodic",
  "CRA-2": "periodic"
};

/** Map one obligation onto its playbook chapter. Exported so the workspace can group methods. */
export function phaseFor(status: ObligationStatus): JourneyPhaseKey {
  const mapped = PHASE_BY_KEY[status.guidanceKey];
  if (mapped) return mapped;
  // Event-triggered work not claimed above — DIR-12, CHG-1, MGT-14, kmp-vacancy and the
  // rest — belongs to event compliance, including its governance duties.
  if (status.eventId !== null) return "events";
  return "annual";
}

/** Finding-key prefixes per phase. Positive confirmations are emitted at low severity and are not blockers. */
const BOARD_FINDING_PREFIXES = [
  "board-meeting",
  "notice-",
  "quorum-",
  "opc-single-director",
  "dsc-",
  "kyc-",
  "resident-director",
  "woman-director",
  "independent-directors",
  "cfo-",
  "cs-missing",
  "md-ceo-missing",
  "kmp-"
];
const ANNUAL_FINDING_PREFIXES = ["agm-"];
const REGISTER_FINDING_PREFIX = "register-";
const MINUTES_FINDING_PREFIX = "minutes-";

const SEVERITY_RANK = { critical: 0, high: 1, medium: 2, low: 3 } as const;

function isAdverse(finding: ComplianceFinding): boolean {
  return finding.severity !== "low";
}

function adverseMatching(findings: ComplianceFinding[], prefixes: string[]): ComplianceFinding[] {
  return findings
    .filter(isAdverse)
    .filter((f) => prefixes.some((p) => f.key.startsWith(p)))
    .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
}

export function buildJourney(input: JourneyInput): JourneyPhase[] {
  const { profile, statuses, findings } = input;

  const byPhase = new Map<JourneyPhaseKey, ObligationStatus[]>();
  for (const status of statuses) {
    const phase = phaseFor(status);
    byPhase.set(phase, [...(byPhase.get(phase) ?? []), status]);
  }

  function fold(
    key: JourneyPhaseKey,
    title: string,
    covers: string,
    extraBlockers: ComplianceFinding[] = []
  ): JourneyPhase {
    const items = byPhase.get(key) ?? [];
    const applicable = items.filter((s) => s.state !== "not-applicable");
    const done = applicable.filter((s) => s.state === "completed");
    const overdue = applicable
      .filter((s) => s.state === "overdue")
      .sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || a.dueDate.localeCompare(b.dueDate));

    const blockers = [...overdue.map((s) => s.title), ...extraBlockers.map((f) => f.title)];
    const applicableCount = applicable.length;
    return {
      key,
      title,
      covers,
      doneCount: done.length,
      applicableCount,
      pct: applicableCount === 0 ? 100 : Math.round((done.length / applicableCount) * 100),
      blockers
    };
  }

  /* Registers are counted from the catalogue, not from obligations: every register the
     company must keep is the denominator, and each not-maintained finding blocks one. */
  const registerDefinitions = registersFor(profile.company);
  const registerBlockers = adverseMatching(findings, [REGISTER_FINDING_PREFIX, MINUTES_FINDING_PREFIX]);
  const notMaintainedCount = registerBlockers.filter((f) => f.key.startsWith(REGISTER_FINDING_PREFIX)).length;
  const registersPhase: JourneyPhase = {
    key: "registers",
    title: "Registers & records",
    covers: "Statutory registers, minutes books and books of account",
    doneCount: Math.max(0, registerDefinitions.length - notMaintainedCount),
    applicableCount: registerDefinitions.length,
    pct:
      registerDefinitions.length === 0
        ? 100
        : Math.round(((registerDefinitions.length - notMaintainedCount) / registerDefinitions.length) * 100),
    blockers: registerBlockers.map((f) => f.title)
  };

  return [
    fold("incorporation", "Incorporation & setup", "INC-20A, registered office, first board meeting, first auditor, share certificates"),
    fold("board", "Board governance", "Meetings, gaps, MBP-1 and DIR-8 disclosures", adverseMatching(findings, BOARD_FINDING_PREFIXES)),
    fold("annual", "Annual cycle", "Board's report, AGM, AOC-4, annual return, auditor", adverseMatching(findings, ANNUAL_FINDING_PREFIXES)),
    fold("periodic", "Periodic returns", "DPT-3, DIR-3 KYC, MSME-1, PAS-6, cost records"),
    fold("events", "Event compliance", "Filings triggered by appointments, charges, allotments and resolutions"),
    registersPhase
  ];
}
