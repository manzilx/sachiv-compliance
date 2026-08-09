/**
 * Director-level compliance — the checks that need the board list, not just the company's
 * figures. The applicability engine says whether a duty APPLIES; this module checks whether
 * the board as actually constituted SATISFIES it, and whether each director's own
 * credentials (DSC, DIR-3 KYC) are in a state that lets the company file at all.
 *
 * A lapsed DSC deserves its place here: it breaks nothing on paper, but every e-form that
 * director signs fails until renewed — a compliance calendar that cannot be executed is
 * exactly the failure mode this product exists to prevent.
 */

import { assessIndependentDirectors, assessWomanDirector } from "@/lib/companies-act/applicability";
import { cite } from "@/lib/companies-act/classification";
import { diffDays, financialYearEndOnOrBefore, isAfter } from "@/lib/companies-act/dates";
import type { Company, ComplianceFinding, Director } from "@/lib/types";

const DIRECTOR_RULES = "Companies (Appointment and Qualification of Directors) Rules, 2014";
const FEES_RULES = "Companies (Registration Offices and Fees) Rules, 2014";

/** Warn this many days before a DSC lapses — renewal involves a certifying authority, not a click. */
const DSC_WARNING_DAYS = 45;

const ok = (key: string, title: string, detail: string, citations: ComplianceFinding["citations"]): ComplianceFinding => ({
  key,
  title,
  detail,
  severity: "low",
  citations
});

export interface DirectorAssessmentInput {
  company: Company;
  directors: Director[];
  asOf: string;
}

export function assessDirectors(input: DirectorAssessmentInput): ComplianceFinding[] {
  const { company, directors, asOf } = input;
  const active = directors.filter((d) => !d.cessationDate || isAfter(d.cessationDate, asOf));
  if (active.length === 0) return []; // nothing recorded yet — silence beats noise about an empty board

  const findings: ComplianceFinding[] = [];

  /* ---------------- DSC validity — Rule 8, e-forms are authenticated by DSC ---------------- */
  const dscCitations = [cite("Rule 8", FEES_RULES)];
  const lapsed = active.filter((d) => d.dscExpiryDate && isAfter(asOf, d.dscExpiryDate));
  const expiring = active.filter(
    (d) => d.dscExpiryDate && !isAfter(asOf, d.dscExpiryDate) && diffDays(asOf, d.dscExpiryDate) <= DSC_WARNING_DAYS
  );
  for (const director of lapsed) {
    findings.push({
      key: `dsc-lapsed-${director.id}`,
      title: `${director.name}'s digital signature certificate lapsed on ${director.dscExpiryDate}`,
      detail:
        "Every e-form is authenticated by the signatory's DSC, so nothing this director signs can be filed until the certificate is renewed with a certifying authority and re-registered on MCA. Route urgent filings through another authorised signatory in the meantime.",
      severity: "high",
      citations: dscCitations
    });
  }
  for (const director of expiring) {
    findings.push({
      key: `dsc-expiring-${director.id}`,
      title: `${director.name}'s digital signature certificate expires on ${director.dscExpiryDate}`,
      detail: `${diffDays(asOf, director.dscExpiryDate!)} days remain. Renew before expiry — a lapsed DSC blocks every e-filing that director signs.`,
      severity: "medium",
      citations: dscCitations
    });
  }
  if (lapsed.length === 0 && expiring.length === 0 && active.some((d) => d.dscExpiryDate)) {
    findings.push(
      ok(
        "dsc-current",
        "Digital signature certificates current",
        `No recorded DSC lapses or falls due within ${DSC_WARNING_DAYS} days.`,
        dscCitations
      )
    );
  }

  /* ---------------- DIR-3 KYC per director — Rule 12A ----------------
   * Every DIN held as at 31 March must complete KYC by the following 30 September.
   * The annual calendar raises the company-wide duty ahead of the deadline; the
   * per-director finding fires only once 30 September has PASSED with KYC still not on
   * record, because from that day the DIN stands deactivated. Appointment date is used as
   * the proxy for when the DIN was held.
   */
  const kycCitations = [cite("Rule 12A", DIRECTOR_RULES)];
  const kycFyEnd = financialYearEndOnOrBefore(asOf, "03-31");
  const kycDeadline = `${kycFyEnd.slice(0, 4)}-09-30`;
  if (isAfter(asOf, kycDeadline)) {
    const holders = active.filter((d) => !isAfter(d.appointmentDate, kycFyEnd));
    const defaulters = holders.filter((d) => !d.lastKycFinancialYearEnd || d.lastKycFinancialYearEnd < kycFyEnd);
    for (const director of defaulters) {
      findings.push({
        key: `kyc-overdue-${director.id}`,
        title: `${director.name} (DIN ${director.din}) has not completed DIR-3 KYC for the year ended ${kycFyEnd}`,
        detail:
          "The 30 September deadline has passed, so the DIN stands deactivated: every e-filing this director signs will fail until KYC is completed with the ₹5,000 reactivation fee.",
        severity: "high",
        citations: kycCitations
      });
    }
    if (defaulters.length === 0 && holders.length > 0) {
      findings.push(
        ok(
          "kyc-current",
          "DIR-3 KYC current for every director",
          `All ${holders.length} DIN holder(s) as at ${kycFyEnd} completed KYC by ${kycDeadline}.`,
          kycCitations
        )
      );
    }
  }

  /* ---------------- Resident director — s.149(3) ---------------- */
  const residentCitations = [cite("s.149(3)")];
  if (!active.some((d) => d.isResidentInIndia)) {
    findings.push({
      key: "resident-director-missing",
      title: "No director resident in India",
      detail:
        "s.149(3) requires at least one director who has stayed in India for 182 days or more during the financial year. The board as recorded has none — appoint or re-designate one, or correct the residency records if they are stale.",
      severity: "critical",
      citations: residentCitations
    });
  } else {
    findings.push(
      ok(
        "resident-director-ok",
        "Resident director requirement met",
        "At least one director on the board is recorded as resident in India (s.149(3)).",
        residentCitations
      )
    );
  }

  /* ---------------- Board composition vs the applicability duties ----------------
   * The applicability engine decides whether the duty applies from the company's own
   * figures; here the actual board is held up against it.
   */
  const woman = assessWomanDirector(company);
  if (woman.applicable && !active.some((d) => d.isWoman)) {
    findings.push({
      key: "woman-director-missing",
      title: "Woman director required but not on the board",
      detail: `${woman.reason} No woman director is on the board as recorded. Any intermediate vacancy must be filled within three months or the next board meeting, whichever is later.`,
      severity: "high",
      citations: woman.citations
    });
  }

  const independents = assessIndependentDirectors(company);
  if (independents.applicable) {
    const have = active.filter((d) => d.designation === "independent-director").length;
    // Listed: one-third of the board, fractions rounded up. Unlisted public over Rule 4: two.
    const required =
      company.listingStatus === "listed" && company.companyClass === "public" ? Math.ceil(active.length / 3) : 2;
    if (have < required) {
      findings.push({
        key: "independent-directors-short",
        title: `Independent directors short: ${have} of ${required} required`,
        detail: `${independents.reason} The board of ${active.length} as recorded has ${have} independent director(s) against a requirement of ${required}. A vacancy must be filled within three months or the next board meeting, whichever is later.`,
        severity: "high",
        citations: independents.citations
      });
    }
  }

  return findings;
}
