/**
 * Catalogue of MCA e-forms a Company Secretary actually files, with the provision that
 * mandates each one and the additional-fee regime that applies when it is filed late.
 *
 * The catalogue is data, not logic. The annual and event engines look forms up here so
 * that a change in a form's name, section or fee regime lands in exactly one place.
 */

import { CRORE, LAKH, cite } from "@/lib/companies-act/classification";
import type { Citation } from "@/lib/types";

/**
 * Two distinct late-filing regimes exist under s.403:
 *  - `flat-per-day`  — AOC-4, AOC-4 CFS/XBRL, MGT-7 and MGT-7A carry ₹100 per day with no cap.
 *  - `slab-multiple` — every other form carries a multiple of the normal fee on a delay slab.
 *  - `higher-slab`   — charge forms and a few others attract the higher additional fee table.
 */
export type FeeRegime = "flat-per-day" | "slab-multiple" | "higher-slab";

export type FormCadence = "annual" | "half-yearly" | "event" | "one-time";

export interface FormDefinition {
  code: string;
  name: string;
  /** What the filing actually achieves, in a sentence a client can read. */
  purpose: string;
  citations: Citation[];
  cadence: FormCadence;
  feeRegime: FeeRegime;
  /** Filed by the company unless the duty sits on someone else (a director, the auditor). */
  filedBy: "company" | "director" | "auditor";
}

const DEPOSIT_RULES = "Companies (Acceptance of Deposits) Rules, 2014";
const DIRECTOR_RULES = "Companies (Appointment and Qualification of Directors) Rules, 2014";
const MGT_RULES = "Companies (Management and Administration) Rules, 2014";
const ACCOUNTS_RULES = "Companies (Accounts) Rules, 2014";
const PAS_RULES = "Companies (Prospectus and Allotment of Securities) Rules, 2014";
const AUDIT_RULES = "Companies (Audit and Auditors) Rules, 2014";
const CHARGE_RULES = "Companies (Registration of Charges) Rules, 2014";
const SBO_RULES = "Companies (Significant Beneficial Owners) Rules, 2018";
const COST_RULES = "Companies (Cost Records and Audit) Rules, 2014";
const MANAGERIAL_RULES = "Companies (Appointment and Remuneration of Managerial Personnel) Rules, 2014";
const INCORPORATION_RULES = "Companies (Incorporation) Rules, 2014";

export const FORM_CATALOGUE: Record<string, FormDefinition> = {
  "AOC-4": {
    code: "AOC-4",
    name: "Filing of financial statements",
    purpose: "Files the audited financial statements, Board's report and auditor's report adopted at the AGM.",
    citations: [cite("s.137(1)"), cite("Rule 12", ACCOUNTS_RULES)],
    cadence: "annual",
    feeRegime: "flat-per-day",
    filedBy: "company"
  },
  "AOC-4 CFS": {
    code: "AOC-4 CFS",
    name: "Filing of consolidated financial statements",
    purpose: "Files the consolidated financial statements where the company has a subsidiary, associate or joint venture.",
    citations: [cite("s.129(3) and s.137(1)"), cite("Rule 12", ACCOUNTS_RULES)],
    cadence: "annual",
    feeRegime: "flat-per-day",
    filedBy: "company"
  },
  "MGT-7": {
    code: "MGT-7",
    name: "Annual return",
    purpose: "Files the annual return covering members, directors, capital, indebtedness and compliance certifications.",
    citations: [cite("s.92(4)"), cite("Rule 11", MGT_RULES)],
    cadence: "annual",
    feeRegime: "flat-per-day",
    filedBy: "company"
  },
  "MGT-7A": {
    code: "MGT-7A",
    name: "Abridged annual return",
    purpose: "Abridged annual return for a One Person Company and a small company.",
    citations: [cite("s.92(1) proviso"), cite("Rule 11(1)", MGT_RULES)],
    cadence: "annual",
    feeRegime: "flat-per-day",
    filedBy: "company"
  },
  "ADT-1": {
    code: "ADT-1",
    name: "Notice of appointment of auditor",
    purpose: "Intimates the Registrar of the auditor appointed, including on a casual vacancy.",
    citations: [cite("s.139(1)"), cite("Rule 4(2)", AUDIT_RULES)],
    cadence: "event",
    feeRegime: "slab-multiple",
    filedBy: "company"
  },
  "ADT-3": {
    code: "ADT-3",
    name: "Notice of resignation by auditor",
    purpose: "The resigning auditor's own filing recording the resignation and its reasons.",
    citations: [cite("s.140(2)"), cite("Rule 8", AUDIT_RULES)],
    cadence: "event",
    feeRegime: "slab-multiple",
    filedBy: "auditor"
  },
  "DPT-3": {
    code: "DPT-3",
    name: "Return of deposits and exempted deposits",
    purpose: "Annual return of deposits and of money received that is not treated as a deposit, as at 31 March.",
    citations: [cite("Rule 16", DEPOSIT_RULES)],
    cadence: "annual",
    feeRegime: "slab-multiple",
    filedBy: "company"
  },
  "MSME-1": {
    code: "MSME-1",
    name: "Half-yearly return of outstanding dues to MSMEs",
    purpose: "Reports amounts due to micro and small enterprise suppliers outstanding beyond forty-five days.",
    citations: [cite("s.405"), cite("MCA Order dated 22 January 2019", "Specified Companies (Furnishing of Information about Payment to Micro and Small Enterprise Suppliers) Order, 2019")],
    cadence: "half-yearly",
    feeRegime: "slab-multiple",
    filedBy: "company"
  },
  "DIR-3 KYC": {
    code: "DIR-3 KYC",
    name: "KYC of directors",
    purpose: "Annual KYC of every individual holding a DIN as at 31 March. A lapse deactivates the DIN.",
    citations: [cite("Rule 12A", DIRECTOR_RULES)],
    cadence: "annual",
    feeRegime: "slab-multiple",
    filedBy: "director"
  },
  "PAS-6": {
    code: "PAS-6",
    name: "Reconciliation of share capital audit report",
    purpose: "Half-yearly reconciliation of issued capital against dematerialised and physical holdings.",
    citations: [cite("Rule 9A(8)", PAS_RULES)],
    cadence: "half-yearly",
    feeRegime: "slab-multiple",
    filedBy: "company"
  },
  "CRA-2": {
    code: "CRA-2",
    name: "Intimation of appointment of cost auditor",
    purpose: "Intimates the cost auditor appointed for the financial year.",
    citations: [cite("s.148(3)"), cite("Rule 6", COST_RULES)],
    cadence: "annual",
    feeRegime: "slab-multiple",
    filedBy: "company"
  },
  "CRA-4": {
    code: "CRA-4",
    name: "Filing of cost audit report",
    purpose: "Files the cost audit report received from the cost auditor.",
    citations: [cite("s.148(6)"), cite("Rule 6(6)", COST_RULES)],
    cadence: "event",
    feeRegime: "slab-multiple",
    filedBy: "company"
  },
  "CSR-2": {
    code: "CSR-2",
    name: "Report on corporate social responsibility",
    purpose: "Reports CSR spend and unspent amounts; filed as an addendum to AOC-4.",
    citations: [cite("Rule 12(1B)", ACCOUNTS_RULES)],
    cadence: "annual",
    feeRegime: "slab-multiple",
    filedBy: "company"
  },
  "INC-20A": {
    code: "INC-20A",
    name: "Declaration for commencement of business",
    purpose: "Declares that every subscriber has paid the value of shares agreed to be taken. Without it the company cannot commence business or exercise borrowing powers.",
    citations: [cite("s.10A"), cite("Rule 23A", INCORPORATION_RULES)],
    cadence: "one-time",
    feeRegime: "slab-multiple",
    filedBy: "company"
  },
  "INC-22": {
    code: "INC-22",
    name: "Notice of situation or change of registered office",
    purpose: "Notifies the Registrar of the registered office address or a change in it.",
    citations: [cite("s.12(2) and s.12(4)"), cite("Rule 25 and Rule 27", INCORPORATION_RULES)],
    cadence: "event",
    feeRegime: "slab-multiple",
    filedBy: "company"
  },
  "DIR-12": {
    code: "DIR-12",
    name: "Particulars of appointment or change of directors and KMP",
    purpose: "Records an appointment, cessation or change in designation of a director or key managerial personnel.",
    citations: [cite("s.152, s.168 and s.170(2)"), cite("Rule 17 and Rule 18", DIRECTOR_RULES)],
    cadence: "event",
    feeRegime: "slab-multiple",
    filedBy: "company"
  },
  "DIR-11": {
    code: "DIR-11",
    name: "Notice of resignation by a director",
    purpose: "The resigning director's own filing, protecting them where the company fails to file DIR-12.",
    citations: [cite("s.168(1) proviso"), cite("Rule 16", DIRECTOR_RULES)],
    cadence: "event",
    feeRegime: "slab-multiple",
    filedBy: "director"
  },
  "MGT-14": {
    code: "MGT-14",
    name: "Filing of resolutions and agreements",
    purpose: "Files special resolutions, and the board resolutions listed in s.179(3) where the company is not a private company.",
    citations: [cite("s.117(1)"), cite("Rule 24", MGT_RULES)],
    cadence: "event",
    feeRegime: "slab-multiple",
    filedBy: "company"
  },
  "MGT-6": {
    code: "MGT-6",
    name: "Return of declaration of beneficial interest in shares",
    purpose: "Reports a declaration of beneficial interest received in MGT-4 or MGT-5.",
    citations: [cite("s.89(6)"), cite("Rule 9", MGT_RULES)],
    cadence: "event",
    feeRegime: "slab-multiple",
    filedBy: "company"
  },
  "BEN-2": {
    code: "BEN-2",
    name: "Return of significant beneficial owners",
    purpose: "Reports a BEN-1 declaration of significant beneficial ownership received from a member.",
    citations: [cite("s.90(4)"), cite("Rule 4", SBO_RULES)],
    cadence: "event",
    feeRegime: "slab-multiple",
    filedBy: "company"
  },
  "PAS-3": {
    code: "PAS-3",
    name: "Return of allotment",
    purpose: "Reports an allotment of securities with the complete list of allottees.",
    citations: [cite("s.39(4)"), cite("Rule 12", PAS_RULES)],
    cadence: "event",
    feeRegime: "higher-slab",
    filedBy: "company"
  },
  "SH-7": {
    code: "SH-7",
    name: "Notice of alteration of share capital",
    purpose: "Reports an increase in authorised share capital or other alteration of capital.",
    citations: [cite("s.64(1)"), cite("Rule 15", "Companies (Share Capital and Debentures) Rules, 2014")],
    cadence: "event",
    feeRegime: "slab-multiple",
    filedBy: "company"
  },
  "CHG-1": {
    code: "CHG-1",
    name: "Creation or modification of charge",
    purpose: "Registers a charge, other than a debenture charge, created or modified on the company's property.",
    citations: [cite("s.77 and s.79"), cite("Rule 3", CHARGE_RULES)],
    cadence: "event",
    feeRegime: "higher-slab",
    filedBy: "company"
  },
  "CHG-4": {
    code: "CHG-4",
    name: "Satisfaction of charge",
    purpose: "Records payment or satisfaction in full of a registered charge.",
    citations: [cite("s.82"), cite("Rule 8", CHARGE_RULES)],
    cadence: "event",
    feeRegime: "higher-slab",
    filedBy: "company"
  },
  "CHG-9": {
    code: "CHG-9",
    name: "Creation or modification of charge for debentures",
    purpose: "Registers a charge created or modified in respect of debentures.",
    citations: [cite("s.71(3), s.77 and s.79"), cite("Rule 3", CHARGE_RULES)],
    cadence: "event",
    feeRegime: "higher-slab",
    filedBy: "company"
  },
  "MR-1": {
    code: "MR-1",
    name: "Return of appointment of managerial personnel",
    purpose: "Reports the appointment of a managing director, whole-time director or manager.",
    citations: [cite("s.196(4)"), cite("Rule 3", MANAGERIAL_RULES)],
    cadence: "event",
    feeRegime: "slab-multiple",
    filedBy: "company"
  }
};

export function getForm(code: string): FormDefinition {
  const form = FORM_CATALOGUE[code];
  if (!form) throw new Error(`Unknown e-form "${code}". Add it to FORM_CATALOGUE first.`);
  return form;
}

export function listForms(): FormDefinition[] {
  return Object.values(FORM_CATALOGUE);
}

/**
 * Normal filing fee for a company having a share capital, from the fee table in the
 * Companies (Registration Offices and Fees) Rules, 2014.
 *
 * The table is keyed on NOMINAL (authorised) share capital. The company master carries
 * paid-up capital, so callers passing paid-up capital get a lower-bound estimate — the
 * fee is a base for the s.403 additional fee, not a payable amount, and the UI says so.
 */
export function normalFilingFeeInr(nominalShareCapitalInr: number, hasShareCapital = true): number {
  if (!hasShareCapital) return 200;
  if (nominalShareCapitalInr < 1 * LAKH) return 200;
  if (nominalShareCapitalInr < 5 * LAKH) return 300;
  if (nominalShareCapitalInr < 25 * LAKH) return 400;
  if (nominalShareCapitalInr < 1 * CRORE) return 500;
  return 600;
}
