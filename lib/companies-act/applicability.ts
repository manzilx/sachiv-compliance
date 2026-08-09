/**
 * Threshold-driven applicability tests — the questions a Company Secretary answers first
 * for any new client: does this company need a whole-time CS, a secretarial audit, CSR,
 * an audit committee, a woman director, internal audit, dematerialised securities?
 *
 * Each test returns the *reason* with the company's own figures substituted in, plus the
 * provision it comes from, so nothing is a black box. Thresholds live as named constants
 * at the top of each test — when MCA moves a threshold, there is exactly one line to edit.
 */

import { CRORE, cite, formatInr, assessSmallCompany } from "@/lib/companies-act/classification";
import type { ApplicabilityResult, Company } from "@/lib/types";

const DIRECTOR_RULES = "Companies (Appointment and Qualification of Directors) Rules, 2014";
const MEETINGS_RULES = "Companies (Meetings of Board and its Powers) Rules, 2014";
const MANAGERIAL_RULES = "Companies (Appointment and Remuneration of Managerial Personnel) Rules, 2014";
const ACCOUNTS_RULES = "Companies (Accounts) Rules, 2014";
const CSR_RULES = "Companies (Corporate Social Responsibility Policy) Rules, 2014";
const PAS_RULES = "Companies (Prospectus and Allotment of Securities) Rules, 2014";
const COST_RULES = "Companies (Cost Records and Audit) Rules, 2014";

const isPublic = (c: Company) => c.companyClass === "public";
const isListed = (c: Company) => c.listingStatus === "listed";

/**
 * s.149(1) second proviso with Rule 3: every listed company, and every other public company
 * with paid-up capital of ₹100 crore or more or turnover of ₹300 crore or more, must have
 * at least one woman director.
 */
export function assessWomanDirector(company: Company): ApplicabilityResult {
  const CAPITAL = 100 * CRORE;
  const TURNOVER = 300 * CRORE;
  const citations = [cite("s.149(1) second proviso"), cite("Rule 3", DIRECTOR_RULES)];

  if (isListed(company)) {
    return {
      key: "woman-director",
      label: "Woman director",
      applicable: true,
      reason: "The company is listed, so Rule 3(i) applies regardless of capital or turnover.",
      requirement: "Appoint at least one woman director; fill any intermediate vacancy within 3 months or the next board meeting, whichever is later.",
      citations
    };
  }
  if (!isPublic(company)) {
    return {
      key: "woman-director",
      label: "Woman director",
      applicable: false,
      reason: "Rule 3 reaches only listed companies and other public companies; this is not a public company.",
      requirement: "No statutory requirement.",
      citations
    };
  }

  const hitsCapital = company.paidUpCapitalInr >= CAPITAL;
  const hitsTurnover = company.turnoverInr >= TURNOVER;
  const applicable = hitsCapital || hitsTurnover;
  return {
    key: "woman-director",
    label: "Woman director",
    applicable,
    reason: applicable
      ? `Public company crossing Rule 3(ii): ${[
          hitsCapital ? `paid-up capital ${formatInr(company.paidUpCapitalInr)} ≥ ${formatInr(CAPITAL)}` : "",
          hitsTurnover ? `turnover ${formatInr(company.turnoverInr)} ≥ ${formatInr(TURNOVER)}` : ""
        ]
          .filter(Boolean)
          .join("; ")}.`
      : `Public company below both Rule 3(ii) limits — paid-up capital ${formatInr(company.paidUpCapitalInr)} < ${formatInr(CAPITAL)} and turnover ${formatInr(company.turnoverInr)} < ${formatInr(TURNOVER)}.`,
    requirement: applicable
      ? "Appoint at least one woman director and file DIR-12 within 30 days."
      : "No statutory requirement at current figures — re-test after each audited balance sheet.",
    citations
  };
}

/**
 * s.149(4) with Rule 4: a listed public company needs at least one-third independent
 * directors. Unlisted public companies cross into two independent directors on paid-up
 * capital ≥ ₹10 crore, turnover ≥ ₹100 crore, or aggregate outstanding loans, debentures
 * and deposits exceeding ₹50 crore.
 */
export function assessIndependentDirectors(company: Company): ApplicabilityResult {
  const CAPITAL = 10 * CRORE;
  const TURNOVER = 100 * CRORE;
  const BORROWINGS = 50 * CRORE;
  const citations = [cite("s.149(4)"), cite("Rule 4", DIRECTOR_RULES)];

  if (isListed(company) && isPublic(company)) {
    return {
      key: "independent-directors",
      label: "Independent directors",
      applicable: true,
      reason: "Listed public company — s.149(4) requires at least one-third of the board to be independent.",
      requirement: "At least one-third of total directors must be independent (fractions rounded up), each with a s.149(6) declaration and Independent Directors' Databank registration.",
      citations
    };
  }
  if (!isPublic(company)) {
    return {
      key: "independent-directors",
      label: "Independent directors",
      applicable: false,
      reason: "Rule 4 applies to public companies only.",
      requirement: "No statutory requirement.",
      citations
    };
  }

  const hits = [
    company.paidUpCapitalInr >= CAPITAL
      ? `paid-up capital ${formatInr(company.paidUpCapitalInr)} ≥ ${formatInr(CAPITAL)}`
      : "",
    company.turnoverInr >= TURNOVER ? `turnover ${formatInr(company.turnoverInr)} ≥ ${formatInr(TURNOVER)}` : "",
    company.outstandingLoansDebenturesDepositsInr > BORROWINGS
      ? `aggregate outstanding loans, debentures and deposits ${formatInr(company.outstandingLoansDebenturesDepositsInr)} > ${formatInr(BORROWINGS)}`
      : ""
  ].filter(Boolean);

  return {
    key: "independent-directors",
    label: "Independent directors",
    applicable: hits.length > 0,
    reason: hits.length
      ? `Unlisted public company crossing Rule 4: ${hits.join("; ")}.`
      : "Unlisted public company below every Rule 4 limit.",
    requirement: hits.length
      ? "Appoint at least two independent directors, obtain s.149(7) declarations, and file DIR-12."
      : "No statutory requirement at current figures.",
    citations
  };
}

/**
 * s.203(1) with Rule 8: every listed company and every other public company with paid-up
 * capital ≥ ₹10 crore must have whole-time KMP. Rule 8A extends the whole-time Company
 * Secretary requirement to every other company with paid-up capital ≥ ₹10 crore.
 */
export function assessKeyManagerialPersonnel(company: Company): ApplicabilityResult {
  const RULE_8_CAPITAL = 10 * CRORE;
  const RULE_8A_CAPITAL = 10 * CRORE;
  const citations = [cite("s.203(1)"), cite("Rule 8 and Rule 8A", MANAGERIAL_RULES)];

  const rule8 = isListed(company) || (isPublic(company) && company.paidUpCapitalInr >= RULE_8_CAPITAL);
  if (rule8) {
    return {
      key: "kmp",
      label: "Whole-time key managerial personnel",
      applicable: true,
      reason: isListed(company)
        ? "Listed company — full KMP set required under s.203(1) read with Rule 8."
        : `Public company with paid-up capital ${formatInr(company.paidUpCapitalInr)} ≥ ${formatInr(RULE_8_CAPITAL)}.`,
      requirement:
        "Appoint a Managing Director / CEO / manager (or in their absence a whole-time director), a Company Secretary and a Chief Financial Officer, each by board resolution, and file MR-1 and DIR-12 / MGT-14 as applicable.",
      citations
    };
  }

  const rule8a = company.paidUpCapitalInr >= RULE_8A_CAPITAL;
  return {
    key: "kmp",
    label: "Whole-time key managerial personnel",
    applicable: rule8a,
    reason: rule8a
      ? `Rule 8A: paid-up capital ${formatInr(company.paidUpCapitalInr)} ≥ ${formatInr(RULE_8A_CAPITAL)}, so a whole-time Company Secretary is required even though Rule 8 does not apply.`
      : `Paid-up capital ${formatInr(company.paidUpCapitalInr)} is below the ${formatInr(RULE_8A_CAPITAL)} Rule 8A threshold and the company is not covered by Rule 8.`,
    requirement: rule8a
      ? "Appoint a whole-time Company Secretary (ACS/FCS in employment) by board resolution."
      : "No whole-time KMP mandated. A Company Secretary in practice can still certify MGT-7 where required.",
    citations
  };
}

/**
 * s.204 with Rule 9: secretarial audit in Form MR-3 for every listed company, every public
 * company with paid-up capital ≥ ₹50 crore or turnover ≥ ₹250 crore, and every company
 * with outstanding loans or borrowings from banks or public financial institutions of
 * ₹100 crore or more.
 */
export function assessSecretarialAudit(company: Company): ApplicabilityResult {
  const CAPITAL = 50 * CRORE;
  const TURNOVER = 250 * CRORE;
  const BANK_BORROWINGS = 100 * CRORE;
  const citations = [cite("s.204(1)"), cite("Rule 9", MANAGERIAL_RULES)];

  const hits: string[] = [];
  if (isListed(company)) hits.push("the company is listed");
  if (isPublic(company) && company.paidUpCapitalInr >= CAPITAL) {
    hits.push(`public company paid-up capital ${formatInr(company.paidUpCapitalInr)} ≥ ${formatInr(CAPITAL)}`);
  }
  if (isPublic(company) && company.turnoverInr >= TURNOVER) {
    hits.push(`public company turnover ${formatInr(company.turnoverInr)} ≥ ${formatInr(TURNOVER)}`);
  }
  if (company.bankBorrowingsInr >= BANK_BORROWINGS) {
    hits.push(
      `outstanding borrowings from banks/PFIs ${formatInr(company.bankBorrowingsInr)} ≥ ${formatInr(BANK_BORROWINGS)}`
    );
  }

  return {
    key: "secretarial-audit",
    label: "Secretarial audit (MR-3)",
    applicable: hits.length > 0,
    reason: hits.length ? `Rule 9 triggered because ${hits.join("; ")}.` : "No Rule 9 limb is crossed.",
    requirement: hits.length
      ? "Appoint a Company Secretary in practice by board resolution, annex the MR-3 secretarial audit report to the Board's report, and explain every qualification in the Board's report under s.204(3)."
      : "No secretarial audit mandated.",
    citations
  };
}

/**
 * s.135(1) with Rule 3: CSR applies on net worth ≥ ₹500 crore, turnover ≥ ₹1,000 crore, or
 * net profit ≥ ₹5 crore in the immediately preceding financial year.
 */
export function assessCsr(company: Company): ApplicabilityResult {
  const NET_WORTH = 500 * CRORE;
  const TURNOVER = 1000 * CRORE;
  const NET_PROFIT = 5 * CRORE;
  const citations = [cite("s.135(1)"), cite("Rule 3", CSR_RULES)];

  const hits = [
    company.netWorthInr >= NET_WORTH ? `net worth ${formatInr(company.netWorthInr)} ≥ ${formatInr(NET_WORTH)}` : "",
    company.turnoverInr >= TURNOVER ? `turnover ${formatInr(company.turnoverInr)} ≥ ${formatInr(TURNOVER)}` : "",
    company.netProfitInr >= NET_PROFIT ? `net profit ${formatInr(company.netProfitInr)} ≥ ${formatInr(NET_PROFIT)}` : ""
  ].filter(Boolean);

  return {
    key: "csr",
    label: "Corporate social responsibility",
    applicable: hits.length > 0,
    reason: hits.length
      ? `s.135(1) triggered in the immediately preceding financial year: ${hits.join("; ")}.`
      : "None of the net worth, turnover or net profit limbs of s.135(1) is crossed.",
    requirement: hits.length
      ? "Spend at least 2% of the average net profits of the three immediately preceding financial years, adopt a CSR policy, report in the Board's report, and file CSR-2. A CSR Committee is required unless the amount to be spent does not exceed ₹50 lakh, in which case the Board discharges that function."
      : "No CSR obligation. Re-test after each audited financial statement — the trigger looks at the immediately preceding year.",
    citations
  };
}

/**
 * s.138 with Rule 13: internal audit for every listed company; unlisted public companies on
 * paid-up ≥ ₹50 crore, turnover ≥ ₹200 crore, bank/PFI borrowings > ₹100 crore or deposits
 * ≥ ₹25 crore; private companies on turnover ≥ ₹200 crore or bank/PFI borrowings > ₹100 crore.
 */
export function assessInternalAudit(company: Company): ApplicabilityResult {
  const PUBLIC_CAPITAL = 50 * CRORE;
  const PUBLIC_TURNOVER = 200 * CRORE;
  const BORROWINGS = 100 * CRORE;
  const DEPOSITS = 25 * CRORE;
  const PRIVATE_TURNOVER = 200 * CRORE;
  const citations = [cite("s.138"), cite("Rule 13", ACCOUNTS_RULES)];

  const hits: string[] = [];
  if (isListed(company)) hits.push("the company is listed");
  if (isPublic(company) && !isListed(company)) {
    if (company.paidUpCapitalInr >= PUBLIC_CAPITAL) {
      hits.push(`paid-up capital ${formatInr(company.paidUpCapitalInr)} ≥ ${formatInr(PUBLIC_CAPITAL)}`);
    }
    if (company.turnoverInr >= PUBLIC_TURNOVER) {
      hits.push(`turnover ${formatInr(company.turnoverInr)} ≥ ${formatInr(PUBLIC_TURNOVER)}`);
    }
    if (company.bankBorrowingsInr > BORROWINGS) {
      hits.push(`bank/PFI borrowings ${formatInr(company.bankBorrowingsInr)} > ${formatInr(BORROWINGS)}`);
    }
    if (company.outstandingDepositsInr >= DEPOSITS) {
      hits.push(`outstanding deposits ${formatInr(company.outstandingDepositsInr)} ≥ ${formatInr(DEPOSITS)}`);
    }
  }
  if (!isPublic(company)) {
    if (company.turnoverInr >= PRIVATE_TURNOVER) {
      hits.push(`private company turnover ${formatInr(company.turnoverInr)} ≥ ${formatInr(PRIVATE_TURNOVER)}`);
    }
    if (company.bankBorrowingsInr > BORROWINGS) {
      hits.push(`private company bank/PFI borrowings ${formatInr(company.bankBorrowingsInr)} > ${formatInr(BORROWINGS)}`);
    }
  }

  return {
    key: "internal-audit",
    label: "Internal audit",
    applicable: hits.length > 0,
    reason: hits.length ? `Rule 13 triggered because ${hits.join("; ")}.` : "No Rule 13 limb is crossed.",
    requirement: hits.length
      ? "Appoint an internal auditor (chartered accountant, cost accountant or such other professional as the Board decides) by board resolution and file MGT-14 where applicable."
      : "No internal audit mandated.",
    citations
  };
}

/**
 * s.177(1) and s.178(1) with Rule 6: audit committee and nomination & remuneration
 * committee for every listed public company and for public companies on paid-up ≥ ₹10
 * crore, turnover ≥ ₹100 crore, or aggregate outstanding loans, debentures and deposits
 * exceeding ₹50 crore.
 */
export function assessBoardCommittees(company: Company): ApplicabilityResult {
  const CAPITAL = 10 * CRORE;
  const TURNOVER = 100 * CRORE;
  const BORROWINGS = 50 * CRORE;
  const citations = [cite("s.177(1) and s.178(1)"), cite("Rule 6", MEETINGS_RULES)];

  if (!isPublic(company)) {
    return {
      key: "board-committees",
      label: "Audit committee and NRC",
      applicable: false,
      reason: "Rule 6 reaches listed public companies and other public companies only.",
      requirement: "No statutory committee requirement.",
      citations
    };
  }

  const hits: string[] = [];
  if (isListed(company)) hits.push("the company is a listed public company");
  if (company.paidUpCapitalInr >= CAPITAL) {
    hits.push(`paid-up capital ${formatInr(company.paidUpCapitalInr)} ≥ ${formatInr(CAPITAL)}`);
  }
  if (company.turnoverInr >= TURNOVER) hits.push(`turnover ${formatInr(company.turnoverInr)} ≥ ${formatInr(TURNOVER)}`);
  if (company.outstandingLoansDebenturesDepositsInr > BORROWINGS) {
    hits.push(
      `aggregate outstanding loans, debentures and deposits ${formatInr(company.outstandingLoansDebenturesDepositsInr)} > ${formatInr(BORROWINGS)}`
    );
  }

  return {
    key: "board-committees",
    label: "Audit committee and NRC",
    applicable: hits.length > 0,
    reason: hits.length ? `Rule 6 triggered because ${hits.join("; ")}.` : "No Rule 6 limb is crossed.",
    requirement: hits.length
      ? "Constitute an Audit Committee of at least three directors with a majority of independent directors, and a Nomination and Remuneration Committee of at least three non-executive directors with at least half independent. File MGT-14 for the constituting resolutions."
      : "No statutory committee requirement at current figures.",
    citations
  };
}

/**
 * s.177(9) with Rule 7: vigil mechanism for every listed company, every company that
 * accepts deposits from the public, and every company that has borrowed from banks and
 * public financial institutions in excess of ₹50 crore.
 */
export function assessVigilMechanism(company: Company): ApplicabilityResult {
  const BORROWINGS = 50 * CRORE;
  const citations = [cite("s.177(9)"), cite("Rule 7", MEETINGS_RULES)];

  const hits: string[] = [];
  if (isListed(company)) hits.push("the company is listed");
  if (company.acceptsPublicDeposits) hits.push("the company accepts deposits from the public");
  if (company.bankBorrowingsInr > BORROWINGS) {
    hits.push(`borrowings from banks/PFIs ${formatInr(company.bankBorrowingsInr)} > ${formatInr(BORROWINGS)}`);
  }

  return {
    key: "vigil-mechanism",
    label: "Vigil mechanism / whistleblower policy",
    applicable: hits.length > 0,
    reason: hits.length ? `Rule 7 triggered because ${hits.join("; ")}.` : "No Rule 7 limb is crossed.",
    requirement: hits.length
      ? "Establish a vigil mechanism for directors and employees, provide direct access to the Audit Committee chairperson in appropriate cases, and disclose it on the website and in the Board's report."
      : "No vigil mechanism mandated.",
    citations
  };
}

/**
 * s.148 with the Cost Records and Audit Rules. The overall-turnover limbs are automated;
 * the per-product / per-service limb needs segment figures the company master does not
 * hold, so it is surfaced as an explicit manual check rather than silently assumed.
 */
export function assessCostAudit(company: Company): ApplicabilityResult {
  const RECORDS_TURNOVER = 35 * CRORE;
  const REGULATED_TURNOVER = 50 * CRORE;
  const NON_REGULATED_TURNOVER = 100 * CRORE;
  const citations = [cite("s.148"), cite("Rules 3, 4 and 5", COST_RULES)];

  if (company.costRecordsSector === "none") {
    return {
      key: "cost-audit",
      label: "Cost records and cost audit",
      applicable: false,
      reason: "The company is not in a Table A (regulated) or Table B (non-regulated) sector under Rule 3.",
      requirement: "No cost records or cost audit requirement.",
      citations
    };
  }

  const sectorLabel = company.costRecordsSector === "regulated" ? "regulated (Table A)" : "non-regulated (Table B)";
  const recordsRequired = company.turnoverInr >= RECORDS_TURNOVER;
  const auditTurnover = company.costRecordsSector === "regulated" ? REGULATED_TURNOVER : NON_REGULATED_TURNOVER;
  const productThreshold = company.costRecordsSector === "regulated" ? 25 * CRORE : 35 * CRORE;
  const auditOverallMet = company.turnoverInr >= auditTurnover;

  return {
    key: "cost-audit",
    label: "Cost records and cost audit",
    applicable: recordsRequired,
    reason: recordsRequired
      ? `${sectorLabel} sector with overall turnover ${formatInr(company.turnoverInr)} ≥ ${formatInr(RECORDS_TURNOVER)}, so cost records under Rule 3 must be maintained.` +
        (auditOverallMet
          ? ` Overall turnover also meets the ${formatInr(auditTurnover)} cost-audit limb — confirm the per-product/service turnover of ${formatInr(productThreshold)} before concluding on cost audit.`
          : ` Overall turnover is below the ${formatInr(auditTurnover)} cost-audit limb.`)
      : `${sectorLabel} sector but overall turnover ${formatInr(company.turnoverInr)} is below the ${formatInr(RECORDS_TURNOVER)} Rule 3 limit.`,
    requirement: recordsRequired
      ? "Maintain cost records in CRA-1 form. Where cost audit also applies, appoint a cost auditor within 180 days of the start of the financial year, file CRA-2, and file the cost audit report in CRA-4 within 30 days of receiving it. MANUAL CHECK REQUIRED: the individual product/service turnover limb cannot be tested from company-level figures."
      : "No cost records requirement at current turnover.",
    citations
  };
}

/**
 * Rule 9A and Rule 9B of the PAS Rules — compulsory dematerialisation. Rule 9B (private
 * companies other than small companies) has had its compliance date moved by MCA more than
 * once, so the deadline is deliberately NOT hard-coded: the requirement is flagged and the
 * date is left for the CS to confirm against the current notification.
 */
export function assessDematerialisation(company: Company): ApplicabilityResult {
  const citations = [cite("Rule 9A and Rule 9B", PAS_RULES)];
  const small = assessSmallCompany(company).isSmallCompany;

  if (isPublic(company) && !isListed(company)) {
    return {
      key: "dematerialisation",
      label: "Dematerialisation of securities",
      applicable: true,
      reason: "Rule 9A applies to every unlisted public company.",
      requirement:
        "Issue securities only in dematerialised form, facilitate dematerialisation of all existing holdings, obtain ISIN, and file the half-yearly PAS-6 reconciliation of share capital audit report within 60 days of the end of each half year.",
      citations
    };
  }

  if (company.companyClass === "private" && !small && !company.isSection8) {
    return {
      key: "dematerialisation",
      label: "Dematerialisation of securities",
      applicable: true,
      reason: "Rule 9B applies to a private company that is not a small company as at the relevant year end.",
      requirement:
        "Dematerialise the entire holding of securities and obtain ISIN. CONFIRM THE DUE DATE against the current MCA notification — the Rule 9B compliance date has been extended more than once and is intentionally not hard-coded here.",
      citations
    };
  }

  return {
    key: "dematerialisation",
    label: "Dematerialisation of securities",
    applicable: false,
    reason: small
      ? "A small private company is outside Rule 9B."
      : "Neither Rule 9A nor Rule 9B reaches this class of company.",
    requirement: "No compulsory dematerialisation. Note that a listed company is already fully dematerialised.",
    citations
  };
}

/** Run every applicability test in a stable order. */
export function assessAllApplicability(company: Company): ApplicabilityResult[] {
  return [
    assessKeyManagerialPersonnel(company),
    assessSecretarialAudit(company),
    assessCsr(company),
    assessBoardCommittees(company),
    assessIndependentDirectors(company),
    assessWomanDirector(company),
    assessInternalAudit(company),
    assessVigilMechanism(company),
    assessCostAudit(company),
    assessDematerialisation(company)
  ];
}
