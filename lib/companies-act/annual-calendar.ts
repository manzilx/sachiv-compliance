/**
 * The annual statutory calendar for one company and one financial year.
 *
 * Two kinds of item are produced:
 *   - FILINGS (`source: "annual"`) — an e-form with a due date and a fee exposure.
 *   - GOVERNANCE DUTIES (`source: "governance"`) — things that must happen but are not
 *     filed, such as the MBP-1 disclosure at the first board meeting of the year.
 *
 * Dates that the statute pins to a calendar day (30 June for DPT-3, 30 September for
 * DIR-3 KYC) are emitted as calendar dates. Dates the statute measures from an event —
 * the AGM, the close of the financial year — are computed from that event.
 */

import { addDays, addMonths, financialYearLabel } from "@/lib/companies-act/dates";
import { assessSmallCompany, cite, requiresAgm } from "@/lib/companies-act/classification";
import {
  assessCsr,
  assessCostAudit,
  assessDematerialisation,
  assessSecretarialAudit
} from "@/lib/companies-act/applicability";
import { normalFilingFeeInr } from "@/lib/companies-act/forms";
import { agmWindow } from "@/lib/companies-act/meetings";
import { CRORE } from "@/lib/companies-act/classification";
import type { Company, Obligation, ObligationSeverity } from "@/lib/types";

const MGT_RULES = "Companies (Management and Administration) Rules, 2014";
const ACCOUNTS_RULES = "Companies (Accounts) Rules, 2014";
const DEPOSIT_RULES = "Companies (Acceptance of Deposits) Rules, 2014";
const DIRECTOR_RULES = "Companies (Appointment and Qualification of Directors) Rules, 2014";
const PAS_RULES = "Companies (Prospectus and Allotment of Securities) Rules, 2014";
const COST_RULES = "Companies (Cost Records and Audit) Rules, 2014";

export interface AnnualCalendarInput {
  company: Company;
  /** ISO date of the financial year end the calendar is being built for. */
  financialYearEnd: string;
  /** Actual AGM date where held; otherwise the engine uses the s.96 due date. */
  agmDate: string | null;
  /** Previous AGM date, for the fifteen-month ceiling. */
  previousAgmDate: string | null;
  /** True for the company's very first AGM. */
  isFirstAgm: boolean;
  /** True where the company has a subsidiary, associate or joint venture. */
  hasSubsidiaries: boolean;
  /**
   * True where a Chief Financial Officer is in office. s.134(1) makes the CFO a
   * mandatory signatory on the financial statements wherever one is appointed — including
   * a voluntary appointment below the s.203 threshold.
   */
  hasCfo?: boolean;
}

function obligationId(companyId: string, key: string, fyEnd: string): string {
  return `${companyId}:annual:${key}:${fyEnd}`;
}

/**
 * The date the annual filing clocks run from. Where the AGM has been held, the statute
 * measures from the actual date. Where it has not, the due date is the best available
 * projection and the basis text says so, so nobody mistakes a projection for a fact.
 */
function agmAnchor(input: AnnualCalendarInput): { date: string; projected: boolean; basis: string } {
  const { company, financialYearEnd, agmDate, previousAgmDate, isFirstAgm } = input;
  if (agmDate) {
    return { date: agmDate, projected: false, basis: `the AGM actually held on ${agmDate}` };
  }
  const window = agmWindow({ company, financialYearEnd, isFirstAgm, previousAgmDate });
  return {
    date: window.dueDate,
    projected: true,
    basis: `the last permissible AGM date of ${window.dueDate} (the AGM has not yet been held — ${window.basis.toLowerCase()})`
  };
}

export function buildAnnualObligations(input: AnnualCalendarInput): Obligation[] {
  const { company, financialYearEnd, hasSubsidiaries, hasCfo } = input;
  const fyLabel = financialYearLabel(financialYearEnd);
  const fyEndYear = Number(financialYearEnd.slice(0, 4));
  const small = assessSmallCompany(company).isSmallCompany;
  const isOpc = company.companyClass === "opc";
  const normalFee = normalFilingFeeInr(company.paidUpCapitalInr);
  const anchor = agmAnchor(input);
  const out: Obligation[] = [];

  const push = (o: {
    key: string;
    formCode: string | null;
    title: string;
    description: string;
    citations: Obligation["citations"];
    dueDate: string;
    dueDateBasis: string;
    severity: ObligationSeverity;
    source?: Obligation["source"];
    normalFeeInr?: number;
  }) => {
    out.push({
      id: obligationId(company.id, o.key, financialYearEnd),
      companyId: company.id,
      source: o.source ?? "annual",
      formCode: o.formCode,
      guidanceKey: o.formCode ?? o.key,
      title: o.title,
      description: o.description,
      citations: o.citations,
      dueDate: o.dueDate,
      dueDateBasis: o.dueDateBasis,
      severity: o.severity,
      financialYearEnd,
      eventId: null,
      normalFeeInr: o.normalFeeInr ?? normalFee
    });
  };

  /* ---------------- The AGM itself ---------------- */
  if (requiresAgm(company)) {
    const window = agmWindow({
      company,
      financialYearEnd,
      isFirstAgm: input.isFirstAgm,
      previousAgmDate: input.previousAgmDate
    });
    push({
      key: "agm",
      formCode: null,
      source: "governance",
      title: `Hold the annual general meeting for ${fyLabel}`,
      description: `Lay the audited financial statements, Board's report and auditor's report before the members. Issue notice giving 21 clear days by ${window.latestNoticeDate}, and circulate the financial statements to every member at least 21 days before the meeting under s.136.`,
      citations: [cite("s.96(1)"), cite("s.129(2)"), cite("s.136(1)")],
      dueDate: window.dueDate,
      dueDateBasis: window.basis,
      severity: "critical"
    });
  } else {
    push({
      key: "opc-financials",
      formCode: null,
      source: "governance",
      title: `Adopt the financial statements for ${fyLabel} (One Person Company)`,
      description:
        "An OPC holds no AGM. The financial statements are signed by one director and the resolution of the sole member is entered in the minutes book and signed under s.122(3).",
      citations: [cite("s.96(1)"), cite("s.122(3)"), cite("s.134(1)")],
      dueDate: addMonths(financialYearEnd, 6),
      dueDateBasis: `Six months from the close of the financial year on ${financialYearEnd}, aligning with the s.137(1) filing window.`,
      severity: "high"
    });
  }

  /* ---------------- AOC-4 ---------------- */
  if (isOpc) {
    push({
      key: "aoc-4",
      formCode: "AOC-4",
      title: `File AOC-4 — financial statements for ${fyLabel}`,
      description:
        "A One Person Company files its financial statements within 180 days of the close of the financial year, because it holds no AGM from which the ordinary 30-day period could run.",
      citations: [cite("s.137(1) fourth proviso"), cite("Rule 12", ACCOUNTS_RULES)],
      dueDate: addDays(financialYearEnd, 180),
      dueDateBasis: `180 days from the close of the financial year on ${financialYearEnd}.`,
      severity: "critical"
    });
  } else {
    push({
      key: "aoc-4",
      formCode: "AOC-4",
      title: `File AOC-4 — financial statements for ${fyLabel}`,
      description:
        "Files the audited financial statements together with the Board's report, the auditor's report and every annexure adopted at the AGM.",
      citations: [cite("s.137(1)"), cite("Rule 12", ACCOUNTS_RULES)],
      dueDate: addDays(anchor.date, 30),
      dueDateBasis: `30 days from ${anchor.basis}.`,
      severity: "critical"
    });

    if (hasSubsidiaries) {
      push({
        key: "aoc-4-cfs",
        formCode: "AOC-4 CFS",
        title: `File AOC-4 CFS — consolidated financial statements for ${fyLabel}`,
        description:
          "Required because the company has a subsidiary, associate or joint venture and must prepare consolidated financial statements under s.129(3). Form AOC-1 containing the salient features of each such entity is annexed.",
        citations: [cite("s.129(3) and s.137(1)"), cite("Rule 12", ACCOUNTS_RULES)],
        dueDate: addDays(anchor.date, 30),
        dueDateBasis: `30 days from ${anchor.basis}.`,
        severity: "high"
      });
    }
  }

  /* ---------------- Annual return ---------------- */
  const abridged = isOpc || small;
  if (isOpc) {
    // No AGM, so the rule runs from the notional date six months after the year end.
    const notionalAgm = addMonths(financialYearEnd, 6);
    push({
      key: "mgt-7a",
      formCode: "MGT-7A",
      title: `File MGT-7A — abridged annual return for ${fyLabel}`,
      description:
        "A One Person Company files the abridged annual return. With no AGM, the 60-day period is reckoned from the date on which the AGM would have been due.",
      citations: [cite("s.92(4)"), cite("Rule 11(1)", MGT_RULES)],
      dueDate: addDays(notionalAgm, 60),
      dueDateBasis: `60 days from ${notionalAgm}, being six months after the close of the financial year on ${financialYearEnd}.`,
      severity: "critical"
    });
  } else {
    push({
      key: abridged ? "mgt-7a" : "mgt-7",
      formCode: abridged ? "MGT-7A" : "MGT-7",
      title: `File ${abridged ? "MGT-7A — abridged annual return" : "MGT-7 — annual return"} for ${fyLabel}`,
      description: abridged
        ? "A small company files the abridged annual return in MGT-7A."
        : "Files the annual return covering members, debenture holders, directors, capital structure, indebtedness, meetings, remuneration and penalties.",
      citations: [cite("s.92(4)"), cite(abridged ? "Rule 11(1)" : "Rule 11", MGT_RULES)],
      dueDate: addDays(anchor.date, 60),
      dueDateBasis: `60 days from ${anchor.basis}.`,
      severity: "critical"
    });
  }

  /* MGT-8 certification by a Company Secretary in practice — Rule 11(2). */
  const MGT8_CAPITAL = 10 * CRORE;
  const MGT8_TURNOVER = 50 * CRORE;
  if (company.paidUpCapitalInr >= MGT8_CAPITAL || company.turnoverInr >= MGT8_TURNOVER || company.listingStatus === "listed") {
    push({
      key: "mgt-8",
      formCode: null,
      source: "governance",
      title: `Obtain MGT-8 certification of the annual return for ${fyLabel}`,
      description:
        "The annual return of a listed company, or of a company with paid-up capital of ₹10 crore or more or turnover of ₹50 crore or more, must be certified by a Company Secretary in practice in Form MGT-8 and annexed to MGT-7.",
      citations: [cite("s.92(2)"), cite("Rule 11(2)", MGT_RULES)],
      dueDate: addDays(anchor.date, 60),
      dueDateBasis: `Annexed to the annual return, so it must be in hand by the MGT-7 due date, 60 days from ${anchor.basis}.`,
      severity: "high"
    });
  }

  /* ---------------- DPT-3 ---------------- */
  if (!company.isGovernmentCompany) {
    push({
      key: "dpt-3",
      formCode: "DPT-3",
      title: `File DPT-3 — return of deposits and exempted deposits as at ${financialYearEnd}`,
      description:
        "Every company other than a government company files DPT-3, including where it holds only exempted receipts such as loans from directors, inter-corporate borrowings or share application money. A nil-deposit company still files, reporting the particulars of money received that is not a deposit.",
      citations: [cite("Rule 16", DEPOSIT_RULES)],
      dueDate: `${fyEndYear}-06-30`,
      dueDateBasis: `Rule 16 fixes 30 June of every year for the position as at 31 March.`,
      severity: "high"
    });
  }

  /* ----------------------------- MSME-1 -----------------------------
   * MSME-1 turns on a fact, not a size threshold: whether anything is owed to a micro or
   * small enterprise supplier beyond forty-five days. Where the company has answered yes,
   * both half-yearly returns are raised as filings. Where it has not, raising them anyway
   * would fill the calendar with items that may not apply, so a single low-severity duty
   * to check the payables ageing is raised instead.
   */
  const msmeCitations = [cite("s.405"), cite("MCA Order dated 22 January 2019", "Specified Companies Order, 2019")];
  if (company.hasMsmeDuesBeyond45Days) {
    push({
      key: "msme-1-h1",
      formCode: "MSME-1",
      title: `File MSME-1 for the half year April–September ${fyEndYear - 1}`,
      description:
        "Reports the amount and the reasons for any payment due to a micro or small enterprise supplier that remains outstanding for more than forty-five days.",
      citations: msmeCitations,
      dueDate: `${fyEndYear - 1}-10-31`,
      dueDateBasis: "31 October for the half year ended 30 September.",
      severity: "medium"
    });
    push({
      key: "msme-1-h2",
      formCode: "MSME-1",
      title: `File MSME-1 for the half year October ${fyEndYear - 1} – March ${fyEndYear}`,
      description: "Second-half return of outstanding dues to micro and small enterprises beyond forty-five days.",
      citations: msmeCitations,
      dueDate: `${fyEndYear}-04-30`,
      dueDateBasis: "30 April for the half year ended 31 March.",
      severity: "medium"
    });
  } else {
    push({
      key: "msme-applicability-check",
      formCode: null,
      source: "governance",
      title: `Confirm MSME-1 applicability for ${fyLabel}`,
      description:
        "MSME-1 is not raised for this company because it is not recorded as having dues to micro or small enterprise suppliers outstanding beyond forty-five days. Verify that against the trade payables ageing and the Udyam registration status of suppliers, and set the flag on the company master if it is wrong — the returns are then due on 31 October and 30 April.",
      citations: msmeCitations,
      dueDate: `${fyEndYear}-04-30`,
      dueDateBasis: "Aligned with the second-half MSME-1 due date of 30 April.",
      severity: "low"
    });
  }

  /* ---------------- DIR-3 KYC ---------------- */
  push({
    key: "dir-3-kyc",
    formCode: "DIR-3 KYC",
    title: `Complete DIR-3 KYC for every director for the year ended ${financialYearEnd}`,
    description:
      "Every individual holding a DIN as at 31 March must complete KYC by 30 September. Failure deactivates the DIN, which blocks every subsequent e-filing by that director and costs ₹5,000 to reactivate. Use DIR-3 KYC-WEB where no particulars have changed.",
    citations: [cite("Rule 12A", DIRECTOR_RULES)],
    dueDate: `${fyEndYear}-09-30`,
    dueDateBasis: "30 September following the 31 March on which DIN holding is tested.",
    severity: "high"
  });

  /* ---------------- PAS-6, both halves ---------------- */
  if (assessDematerialisation(company).applicable && company.companyClass === "public") {
    push({
      key: "pas-6-h1",
      formCode: "PAS-6",
      title: `File PAS-6 for the half year ended 30 September ${fyEndYear - 1}`,
      description:
        "Half-yearly reconciliation of share capital audit report, certified by a Company Secretary in practice or a chartered accountant, reconciling issued capital against dematerialised and physical holdings.",
      citations: [cite("Rule 9A(8)", PAS_RULES)],
      dueDate: addDays(`${fyEndYear - 1}-09-30`, 60),
      dueDateBasis: `60 days from the end of the half year on ${fyEndYear - 1}-09-30.`,
      severity: "medium"
    });
    push({
      key: "pas-6-h2",
      formCode: "PAS-6",
      title: `File PAS-6 for the half year ended ${financialYearEnd}`,
      description: "Second-half reconciliation of share capital audit report.",
      citations: [cite("Rule 9A(8)", PAS_RULES)],
      dueDate: addDays(financialYearEnd, 60),
      dueDateBasis: `60 days from the end of the half year on ${financialYearEnd}.`,
      severity: "medium"
    });
  }

  /* ---------------- Cost audit ---------------- */
  const cost = assessCostAudit(company);
  if (cost.applicable) {
    const fyStart = addDays(addMonths(financialYearEnd, -12), 1);
    push({
      key: "cra-2",
      formCode: "CRA-2",
      title: `File CRA-2 — intimation of cost auditor for ${fyLabel}`,
      description:
        "Appoint the cost auditor by board resolution within 180 days of the start of the financial year and intimate the Registrar in CRA-2.",
      citations: [cite("s.148(3)"), cite("Rule 6", COST_RULES)],
      dueDate: addDays(fyStart, 180),
      dueDateBasis: `180 days from the start of the financial year on ${fyStart}.`,
      severity: "medium"
    });
  }

  /* ---------------- CSR ---------------- */
  const csr = assessCsr(company);
  if (csr.applicable) {
    push({
      key: "csr-2",
      formCode: "CSR-2",
      title: `File CSR-2 — report on CSR for ${fyLabel}`,
      description:
        "Reports CSR spend, shortfall and any unspent amount. Filed as an addendum to AOC-4. Any unspent amount relating to an ongoing project must be transferred to a separate Unspent CSR Account within 30 days of the year end, and any other unspent amount to a Schedule VII fund within six months of the year end.",
      citations: [cite("s.135(5) and s.135(6)"), cite("Rule 12(1B)", ACCOUNTS_RULES)],
      dueDate: isOpc ? addDays(financialYearEnd, 180) : addDays(anchor.date, 30),
      dueDateBasis: `Filed with AOC-4 — ${isOpc ? `180 days from ${financialYearEnd}` : `30 days from ${anchor.basis}`}.`,
      severity: "high"
    });
    push({
      key: "csr-unspent-transfer",
      formCode: null,
      source: "governance",
      title: `Transfer any unspent CSR amount for ${fyLabel}`,
      description:
        "Unspent amounts relating to an ongoing project go to a separate Unspent CSR Account within 30 days of the year end. Any other unspent amount goes to a fund specified in Schedule VII within six months of the year end.",
      citations: [cite("s.135(5) proviso and s.135(6)")],
      dueDate: addDays(financialYearEnd, 30),
      dueDateBasis: `30 days from the close of the financial year on ${financialYearEnd} for ongoing-project amounts.`,
      severity: "high"
    });
  }

  /* ---------------- Secretarial audit ---------------- */
  if (assessSecretarialAudit(company).applicable) {
    push({
      key: "mr-3",
      formCode: null,
      source: "governance",
      title: `Obtain the MR-3 secretarial audit report for ${fyLabel}`,
      description:
        "Appoint a Company Secretary in practice by board resolution, obtain the MR-3 report, annex it to the Board's report, and explain every qualification or adverse remark in the Board's report under s.204(3).",
      citations: [cite("s.204(1) and s.204(3)")],
      dueDate: isOpc ? addDays(financialYearEnd, 150) : addDays(anchor.date, -30),
      dueDateBasis: `Must be in hand before the Board's report is approved, so it is set 30 days ahead of ${anchor.basis}.`,
      severity: "high"
    });
  }

  /* ---------------- Recurring governance duties ---------------- */
  const fyStart = addDays(addMonths(financialYearEnd, -12), 1);
  push({
    key: "mbp-1",
    formCode: null,
    source: "governance",
    title: `Obtain MBP-1 disclosures of interest from every director for ${fyLabel}`,
    description:
      "Every director discloses his concern or interest in any company, body corporate, firm or other association of individuals in Form MBP-1 at the first board meeting of the financial year, and again whenever there is a change. The disclosures are entered in the register of contracts in MBP-4.",
    citations: [cite("s.184(1)"), cite("Rule 9", "Companies (Meetings of Board and its Powers) Rules, 2014")],
    dueDate: addDays(fyStart, 90),
    dueDateBasis: `At the first board meeting of the financial year beginning ${fyStart} — set at 90 days as a practical latest date.`,
    severity: "medium"
  });
  push({
    key: "dir-8",
    formCode: null,
    source: "governance",
    title: `Obtain DIR-8 non-disqualification declarations for ${fyLabel}`,
    description:
      "Every director gives a declaration in Form DIR-8 that he is not disqualified from being appointed as a director under s.164, at the first board meeting of the financial year.",
    citations: [cite("s.164(2)"), cite("Rule 14", DIRECTOR_RULES)],
    dueDate: addDays(fyStart, 90),
    dueDateBasis: `At the first board meeting of the financial year beginning ${fyStart}.`,
    severity: "medium"
  });
  push({
    key: "board-report",
    formCode: null,
    source: "governance",
    title: `Approve the Board's report for ${fyLabel}`,
    description:
      "The Board's report must contain everything s.134(3) requires, including the extract or web link of the annual return, the number of board meetings, the directors' responsibility statement, particulars of loans and investments under s.186, related party contracts in AOC-2, and the s.134(3)(m) energy, technology and foreign exchange particulars. It is signed by the chairperson if authorised, failing which by at least two directors, one of whom must be the managing director.",
    citations: [cite("s.134(1) and s.134(3)")],
    dueDate: requiresAgm(company) ? addDays(anchor.date, -21) : addMonths(financialYearEnd, 5),
    dueDateBasis: requiresAgm(company)
      ? `At least 21 days before ${anchor.basis}, so it can be circulated with the financial statements under s.136.`
      : `Five months from the close of the financial year on ${financialYearEnd}.`,
    severity: "high"
  });

  /* s.134(1) — the CFO signs wherever appointed, not only where s.203 mandated the office. */
  if (hasCfo) {
    push({
      key: "cfo-sign-financials",
      formCode: null,
      source: "governance",
      title: `Obtain the CFO's signature on the financial statements for ${fyLabel}`,
      description:
        "s.134(1) requires the financial statements, including the consolidated statements where they are prepared, to be signed by the Chief Financial Officer in addition to the directors, wherever a CFO is appointed. Until that signature exists AOC-4 cannot honestly go in. s.137(3) names the CFO as the officer in default on a missed filing — ₹10,000 plus ₹100 a day, capped at ₹50,000.",
      citations: [cite("s.134(1)"), cite("s.137(3)")],
      dueDate: requiresAgm(company) ? addDays(anchor.date, -21) : addMonths(financialYearEnd, 5),
      dueDateBasis: requiresAgm(company)
        ? `With the Board's report, at least 21 days before ${anchor.basis}, so the signed statements can be circulated under s.136.`
        : `With the Board's report, five months from the close of the financial year on ${financialYearEnd}.`,
      severity: "high"
    });
  }

  return out.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title));
}
