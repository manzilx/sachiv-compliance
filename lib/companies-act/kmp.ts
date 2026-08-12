/**
 * KMP-level compliance — the checks that need the recorded key-managerial-personnel list,
 * not just the company's figures. The applicability engine says whether s.203 APPLIES;
 * this module checks whether the offices as actually filled SATISFY it.
 *
 * A missing CFO on a Rule 8 company is the same class of failure as a missing woman
 * director: the duty is known, the person is not, and every filing that names the CFO
 * as an officer in default (AOC-4 under s.137(3), books under s.128(6)) is already
 * exposed.
 */

import { assessKeyManagerialPersonnel } from "@/lib/companies-act/applicability";
import { cite } from "@/lib/companies-act/classification";
import { isAfter } from "@/lib/companies-act/dates";
import type { Company, ComplianceFinding, KeyManagerialPersonnel } from "@/lib/types";

const MD_CEO_ROLES = new Set(["managing-director", "ceo", "manager", "whole-time-director"]);

const ok = (key: string, title: string, detail: string, citations: ComplianceFinding["citations"]): ComplianceFinding => ({
  key,
  title,
  detail,
  severity: "low",
  citations
});

export interface KmpAssessmentInput {
  company: Company;
  kmp: KeyManagerialPersonnel[];
  asOf: string;
}

export function activeKmp(kmp: KeyManagerialPersonnel[], asOf: string): KeyManagerialPersonnel[] {
  return kmp.filter((k) => !k.cessationDate || isAfter(k.cessationDate, asOf));
}

export function hasActiveCfo(kmp: KeyManagerialPersonnel[], asOf: string): boolean {
  return activeKmp(kmp, asOf).some((k) => k.role === "cfo");
}

export function assessKmp(input: KmpAssessmentInput): ComplianceFinding[] {
  const { company, kmp, asOf } = input;
  const duty = assessKeyManagerialPersonnel(company);
  const active = activeKmp(kmp, asOf);

  /* Nothing mandated and nobody recorded — silence, matching the empty-board rule. */
  if (!duty.applicable && active.length === 0) return [];
  if (!duty.applicable) return [];

  const fullSet = duty.requirement.includes("Chief Financial Officer");
  const citations = [...duty.citations, cite("s.203(5)")];
  const findings: ComplianceFinding[] = [];

  const hasCfo = active.some((k) => k.role === "cfo");
  const hasCs = active.some((k) => k.role === "company-secretary");
  const hasMdCeo = active.some((k) => MD_CEO_ROLES.has(k.role));

  if (fullSet && !hasCfo) {
    findings.push({
      key: "cfo-missing",
      title: "Chief Financial Officer required but not in office",
      detail:
        `${duty.reason} No CFO is on the KMP list as recorded. Appoint one by board resolution and file DIR-12 within 30 days. Until then the company has no named finance officer for s.134(1) (signature on the financial statements) or s.137(3) (officer in default on a missed AOC-4). s.203(5) fixes a penalty of ₹5,00,000 on the company and ₹50,000 plus ₹1,000 a day on every director and key managerial personnel in default, capped at ₹5,00,000.`,
      severity: "high",
      citations
    });
  }

  if (!hasCs) {
    findings.push({
      key: "cs-missing",
      title: "Whole-time Company Secretary required but not in office",
      detail:
        `${duty.reason} No Company Secretary is on the KMP list as recorded. Appoint a whole-time CS (ACS/FCS in employment) by board resolution and file DIR-12 within 30 days. s.203(5) fixes a penalty of ₹5,00,000 on the company and ₹50,000 plus ₹1,000 a day on every director and key managerial personnel in default, capped at ₹5,00,000.`,
      severity: "high",
      citations
    });
  }

  if (fullSet && !hasMdCeo) {
    findings.push({
      key: "md-ceo-missing",
      title: "Managing director, CEO, manager or whole-time director required but not in office",
      detail:
        `${duty.reason} None of a managing director, CEO, manager or whole-time director is on the KMP list as recorded. Appoint one by board resolution and file MR-1 and DIR-12 / MGT-14 as applicable. s.203(5) fixes a penalty of ₹5,00,000 on the company and ₹50,000 plus ₹1,000 a day on every director and key managerial personnel in default, capped at ₹5,00,000.`,
      severity: "high",
      citations
    });
  }

  if (findings.length === 0) {
    findings.push(
      ok(
        "kmp-complete",
        fullSet ? "Whole-time key managerial personnel in office" : "Whole-time Company Secretary in office",
        fullSet
          ? "A managing director / CEO / manager or whole-time director, a Company Secretary and a Chief Financial Officer are each recorded as in office."
          : "A whole-time Company Secretary is recorded as in office, which is what Rule 8A requires at these figures.",
        citations
      )
    );
  }

  return findings;
}
