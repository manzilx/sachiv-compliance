/**
 * Derived company classification under the Companies Act, 2013.
 *
 * Everything here is computed from the company master — never stored — so a change in
 * paid-up capital or turnover immediately re-classifies the company and re-prices its
 * obligations. Callers should treat these flags as the single source of truth.
 */

import type { Citation, Company } from "@/lib/types";

/** Readability helpers so a threshold literal can be eyeballed against the bare Act. */
export const LAKH = 1_00_000;
export const CRORE = 1_00_00_000;

export function formatInr(amount: number): string {
  if (amount >= CRORE) {
    const cr = amount / CRORE;
    return `₹${Number.isInteger(cr) ? cr : cr.toFixed(2)} crore`;
  }
  if (amount >= LAKH) {
    const lakh = amount / LAKH;
    return `₹${Number.isInteger(lakh) ? lakh : lakh.toFixed(2)} lakh`;
  }
  return `₹${amount.toLocaleString("en-IN")}`;
}

export const ACT: Citation["instrument"] = "Companies Act, 2013";

export function cite(provision: string, instrument: string = ACT): Citation {
  return { provision, instrument };
}

/** s.2(85) thresholds as substituted w.e.f. 15 September 2022. */
export const SMALL_COMPANY_PAID_UP_CEILING = 4 * CRORE;
export const SMALL_COMPANY_TURNOVER_CEILING = 40 * CRORE;

export interface SmallCompanyResult {
  isSmallCompany: boolean;
  reason: string;
  citations: Citation[];
}

/**
 * s.2(85): a small company is a company, other than a public company, whose paid-up share
 * capital does not exceed ₹4 crore and whose turnover as per the last profit and loss
 * account does not exceed ₹40 crore. A holding company, a subsidiary, a s.8 company and a
 * company governed by any special Act can never be small, however small its numbers.
 */
export function assessSmallCompany(company: Company): SmallCompanyResult {
  const citations = [
    cite("s.2(85)"),
    cite("Rule 2(1)(t)", "Companies (Specification of Definitions Details) Rules, 2014")
  ];

  if (company.companyClass === "public") {
    return { isSmallCompany: false, reason: "A public company is excluded from s.2(85) outright.", citations };
  }
  if (company.isSection8) {
    return { isSmallCompany: false, reason: "A company licensed under s.8 is excluded from s.2(85).", citations };
  }
  if (company.isHoldingCompany) {
    return { isSmallCompany: false, reason: "A holding company is excluded from s.2(85).", citations };
  }
  if (company.isSubsidiaryCompany) {
    return { isSmallCompany: false, reason: "A subsidiary company is excluded from s.2(85).", citations };
  }
  if (company.isNidhi) {
    return {
      isSmallCompany: false,
      reason: "A Nidhi is governed by s.406 and the Nidhi Rules, and is outside s.2(85).",
      citations
    };
  }

  const capitalOk = company.paidUpCapitalInr <= SMALL_COMPANY_PAID_UP_CEILING;
  const turnoverOk = company.turnoverInr <= SMALL_COMPANY_TURNOVER_CEILING;

  if (capitalOk && turnoverOk) {
    return {
      isSmallCompany: true,
      reason:
        `Paid-up capital ${formatInr(company.paidUpCapitalInr)} is within the ` +
        `${formatInr(SMALL_COMPANY_PAID_UP_CEILING)} ceiling and turnover ${formatInr(company.turnoverInr)} ` +
        `is within the ${formatInr(SMALL_COMPANY_TURNOVER_CEILING)} ceiling.`,
      citations
    };
  }

  const breaches: string[] = [];
  if (!capitalOk) {
    breaches.push(
      `paid-up capital ${formatInr(company.paidUpCapitalInr)} exceeds ${formatInr(SMALL_COMPANY_PAID_UP_CEILING)}`
    );
  }
  if (!turnoverOk) {
    breaches.push(`turnover ${formatInr(company.turnoverInr)} exceeds ${formatInr(SMALL_COMPANY_TURNOVER_CEILING)}`);
  }
  return { isSmallCompany: false, reason: `Not a small company: ${breaches.join(" and ")}.`, citations };
}

/**
 * s.173(5): an OPC, small company, dormant company or a private company that is a start-up
 * need hold only one board meeting in each half of a calendar year, with a gap of not less
 * than ninety days between the two.
 */
export function hasBoardMeetingRelaxation(company: Company): boolean {
  if (company.companyClass === "opc") return true;
  return assessSmallCompany(company).isSmallCompany;
}

/** s.96(1): every company other than a One Person Company shall hold an annual general meeting. */
export function requiresAgm(company: Company): boolean {
  return company.companyClass !== "opc";
}

/** Convenience label for the UI and for AI grounding blocks. */
export function describeCompanyClass(company: Company): string {
  const small = assessSmallCompany(company).isSmallCompany ? "small " : "";
  const listed = company.listingStatus === "listed" ? "listed " : "";
  switch (company.companyClass) {
    case "opc":
      return "One Person Company";
    case "public":
      return `${listed}public company`;
    case "private":
    default:
      return `${small}${listed}private company`.trim();
  }
}
