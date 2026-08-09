/**
 * The statutory registers a company must keep, and where each one comes from.
 *
 * These are the books an inspector, a due-diligence team or a secretarial auditor asks for
 * first. Each entry carries the form in which it is kept, the provision, and whether it is
 * mandatory for every company or only on a condition.
 */

import { cite } from "@/lib/companies-act/classification";
import type { Citation, Company } from "@/lib/types";

const MGT_RULES = "Companies (Management and Administration) Rules, 2014";
const SCD_RULES = "Companies (Share Capital and Debentures) Rules, 2014";
const CHARGE_RULES = "Companies (Registration of Charges) Rules, 2014";
const MEETINGS_RULES = "Companies (Meetings of Board and its Powers) Rules, 2014";
const DIRECTOR_RULES = "Companies (Appointment and Qualification of Directors) Rules, 2014";
const SBO_RULES = "Companies (Significant Beneficial Owners) Rules, 2018";
const DEPOSIT_RULES = "Companies (Acceptance of Deposits) Rules, 2014";

export interface RegisterDefinition {
  code: string;
  name: string;
  purpose: string;
  citations: Citation[];
  /** Whether every company keeps it, or only on a condition. */
  applies: (company: Company) => boolean;
  /** Why it does or does not apply, for the UI. */
  condition: string;
  /** Registers whose absence carries a specific heavy penalty rather than the s.450 default. */
  penaltyNote?: string;
}

const always = () => true;

export const REGISTER_CATALOGUE: RegisterDefinition[] = [
  {
    code: "MGT-1",
    name: "Register of members",
    purpose:
      "The primary record of every member, their holding, the date of becoming and ceasing to be a member, and any declaration of beneficial interest.",
    citations: [cite("s.88(1)(a)"), cite("Rule 3", MGT_RULES)],
    applies: always,
    condition: "Every company having share capital.",
    penaltyNote:
      "s.88(5) attaches a penalty of ₹3,00,000 on the company and ₹50,000 on every officer in default — one of the heaviest register penalties in the Act."
  },
  {
    code: "MGT-2",
    name: "Register of debenture holders and other security holders",
    purpose: "Records holders of debentures and of any other securities the company has issued.",
    citations: [cite("s.88(1)(b) and s.88(1)(c)"), cite("Rule 4", MGT_RULES)],
    applies: (c) => c.outstandingLoansDebenturesDepositsInr > 0,
    condition: "Only where the company has issued debentures or other securities.",
    penaltyNote: "s.88(5) — ₹3,00,000 on the company and ₹50,000 on every officer in default."
  },
  {
    code: "MGT-3",
    name: "Foreign register of members and debenture holders",
    purpose: "A branch register kept outside India where the company has members or holders resident abroad.",
    citations: [cite("s.88(4)"), cite("Rule 7", MGT_RULES)],
    applies: () => false,
    condition: "Only where the company keeps a foreign register — file MGT-3 within thirty days of opening it."
  },
  {
    code: "DIR-Register",
    name: "Register of directors and key managerial personnel and their securities",
    purpose:
      "Particulars of every director and KMP, including DIN, and the securities each holds in the company, its holding, subsidiary and associate companies.",
    citations: [cite("s.170(1)"), cite("Rule 17", DIRECTOR_RULES)],
    applies: always,
    condition: "Every company, kept at the registered office and open to inspection at the AGM."
  },
  {
    code: "CHG-7",
    name: "Register of charges",
    purpose: "Every charge created on the company's property, with particulars of the charge holder and the amount secured.",
    citations: [cite("s.85(1)"), cite("Rule 10", CHARGE_RULES)],
    applies: always,
    condition: "Every company; kept permanently, with the instruments of charge kept for eight years from satisfaction."
  },
  {
    code: "MBP-2",
    name: "Register of loans, guarantees, securities and acquisitions",
    purpose: "Loans made, guarantees given and securities provided by the company, and investments in securities of any other body corporate.",
    citations: [cite("s.186(9)"), cite("Rule 12", MEETINGS_RULES)],
    applies: always,
    condition: "Every company that makes a loan, gives a guarantee or acquires securities."
  },
  {
    code: "MBP-3",
    name: "Register of investments not held in the company's own name",
    purpose: "Investments the company holds through a nominee rather than in its own name.",
    citations: [cite("s.187(3)"), cite("Rule 14", MEETINGS_RULES)],
    applies: () => false,
    condition: "Only where investments are not held in the company's own name."
  },
  {
    code: "MBP-4",
    name: "Register of contracts with related parties and contracts in which directors are interested",
    purpose:
      "Every contract or arrangement in which a director is interested, and every related party transaction under s.188, along with the MBP-1 disclosures received.",
    citations: [cite("s.189(1)"), cite("Rule 16", MEETINGS_RULES)],
    applies: always,
    condition: "Every company; placed before the next board meeting and signed by every director present."
  },
  {
    code: "SH-2",
    name: "Register of renewed and duplicate share certificates",
    purpose: "Certificates issued in renewal or in place of certificates reported lost or destroyed.",
    citations: [cite("Rule 6(3)(a)", SCD_RULES)],
    applies: always,
    condition: "Every company having share capital."
  },
  {
    code: "SH-3",
    name: "Register of sweat equity shares",
    purpose: "Sweat equity shares issued under s.54.",
    citations: [cite("Rule 8(14)", SCD_RULES)],
    applies: () => false,
    condition: "Only where sweat equity shares have been issued."
  },
  {
    code: "SH-6",
    name: "Register of employee stock options",
    purpose: "Options granted under an employee stock option scheme.",
    citations: [cite("Rule 12(10)", SCD_RULES)],
    applies: () => false,
    condition: "Only where an ESOP scheme is in force."
  },
  {
    code: "SH-10",
    name: "Register of shares bought back",
    purpose: "Shares or other securities bought back under s.68.",
    citations: [cite("s.68(9)"), cite("Rule 17(12)", SCD_RULES)],
    applies: () => false,
    condition: "Only where the company has bought back its own securities."
  },
  {
    code: "BEN-3",
    name: "Register of significant beneficial owners",
    purpose: "Significant beneficial owners declared in BEN-1, open to inspection by any member.",
    citations: [cite("s.90(2)"), cite("Rule 5", SBO_RULES)],
    applies: always,
    condition: "Every company must keep the register, even if it currently has no declared significant beneficial owner."
  },
  {
    code: "DPT-Register",
    name: "Register of deposits",
    purpose: "Particulars of every depositor, the amount, the rate of interest and the date of maturity.",
    citations: [cite("Rule 14", DEPOSIT_RULES)],
    applies: (c) => c.acceptsPublicDeposits || c.outstandingDepositsInr > 0,
    condition: "Only where the company accepts deposits. Kept for eight years from the financial year of the latest entry."
  },
  {
    code: "MINUTES",
    name: "Minutes books",
    purpose:
      "Separate minutes books for general meetings, board meetings, each committee, and resolutions passed by postal ballot or circulation.",
    citations: [cite("s.118(1) and s.118(10)")],
    applies: always,
    condition: "Every company; minutes entered and signed within thirty days of the meeting.",
    penaltyNote: "s.118(11) — ₹25,000 on the company and ₹5,000 on every officer in default."
  },
  {
    code: "BOOKS",
    name: "Books of account and other relevant books and papers",
    purpose:
      "Books of account on the accrual basis and double entry, kept at the registered office and preserved for at least eight financial years.",
    citations: [cite("s.128(1) and s.128(5)")],
    applies: always,
    condition: "Every company. Where kept anywhere other than the registered office, file AOC-5 within seven days of the board resolution.",
    penaltyNote: "s.128(6) — ₹50,000 on the managing director, whole-time director in charge of finance, CFO or other person charged by the Board."
  }
];

export function registersFor(company: Company): RegisterDefinition[] {
  return REGISTER_CATALOGUE.filter((r) => r.applies(company));
}

export function getRegister(code: string): RegisterDefinition | undefined {
  return REGISTER_CATALOGUE.find((r) => r.code === code);
}
