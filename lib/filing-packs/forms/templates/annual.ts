/**
 * Layouts for the annual e-forms — the financial statements, the annual return, the
 * directors' KYC, the deposits return and the periodic returns that ride with them.
 *
 * Data, not logic, like FORM_CATALOGUE. Every layout here follows the section or the rule
 * the form is made under, never the e-form's own segment numbering, which is why each
 * template is coarse: the caption the renderer prints says the numbering is indicative.
 *
 * A part binds a pack field by key where a mapper actually captured it, and declares a
 * labelled blank — carrying the provision that asks for it — where the particular lives in
 * the audited accounts, in a statutory register or in the director's own hands. Nothing is
 * defaulted. Attachments, signatories and the fee are appended by the renderer from the
 * pack, so no template restates them.
 */

import type { FormItem, FormTemplate } from "@/lib/filing-packs/forms/types";

const bind = (fieldKey: string): FormItem => ({ kind: "field", fieldKey });
const blank = (label: string, note: string): FormItem => ({ kind: "blank", label, note });

/** Every e-form opens with the company block. DIR-3 KYC's pack carries no registered office. */
const COMPANY_BLOCK: FormItem[] = [bind("company.cin"), bind("company.name"), bind("company.registeredOffice")];

const CSR_RULES = "Companies (Corporate Social Responsibility Policy) Rules, 2014";
const DEPOSIT_RULES = "Companies (Acceptance of Deposits) Rules, 2014";
const MGT_RULES = "Companies (Management and Administration) Rules, 2014";
const PAS_RULES = "Companies (Prospectus and Allotment of Securities) Rules, 2014";

/** The balance-sheet and profit-and-loss figures are transcribed at filing, never mapped. */
const FROM_ACCOUNTS = "s.129(1); from the audited financial statements";
const FROM_ACCOUNTS_16 = "Rule 16; from the audited accounts";
const NOT_A_DEPOSIT = "Rule 2(1)(c); from the audited accounts";
const PER_DIRECTOR = "per director, on the portal; one DIR-3 KYC per DIN";
const MSME_SUPPLIER = "s.405; Specified Companies Order, 2019 — from the trade payables ageing";

/** The reporting disclosures AOC-4 carries for both the standalone and the consolidated filing. */
const REPORTING_DISCLOSURES: FormItem[] = [
  blank(
    "Corporate social responsibility — the amount required to be spent and the amount spent",
    "s.135 read with Rule 12(1B) of the Companies (Accounts) Rules, 2014"
  ),
  blank(
    "Contracts or arrangements with related parties",
    "s.188 read with s.134(3)(h); particulars in AOC-2"
  )
];

/** The auditor's report block, which the e-form asks for on the report actually received. */
function auditorReport(subject: string): FormItem[] {
  return [
    blank(
      `Whether the auditor's report on the ${subject} contains a qualification, reservation or adverse remark`,
      "s.143(3); from the auditor's report"
    ),
    blank("Particulars of each qualification, reservation or adverse remark", "s.143(3)"),
    blank("The Board's explanation or comment on each qualification", "s.134(3)(f)"),
    blank("Whether the auditor has reported a fraud", "s.143(12)")
  ];
}

const AOC_4: FormTemplate = {
  formCode: "AOC-4",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "General information and the financial year",
      items: [
        ...COMPANY_BLOCK,
        bind("aoc4.fyEnd"),
        bind("aoc4.natureOfFinancials"),
        bind("aoc4.agmDate"),
        bind("aoc4.adoptedAtAgm")
      ]
    },
    {
      number: "2",
      title: "Balance sheet particulars",
      items: [
        blank("Share capital, reserves and surplus", FROM_ACCOUNTS),
        blank("Non-current and current liabilities", FROM_ACCOUNTS),
        blank("Non-current and current assets", FROM_ACCOUNTS),
        blank("Total of the balance sheet as at the financial year end", FROM_ACCOUNTS)
      ]
    },
    {
      number: "3",
      title: "Statement of profit and loss particulars",
      items: [
        blank("Revenue from operations and other income", FROM_ACCOUNTS),
        blank("Total expenses", FROM_ACCOUNTS),
        blank("Profit or loss before tax and after tax", FROM_ACCOUNTS),
        blank("Earnings per share", FROM_ACCOUNTS)
      ]
    },
    { number: "4", title: "Reporting disclosures", items: REPORTING_DISCLOSURES },
    { number: "5", title: "Auditor's report", items: auditorReport("financial statements") }
  ]
};

const AOC_4_CFS: FormTemplate = {
  formCode: "AOC-4 CFS",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "General information and the financial year",
      items: [
        ...COMPANY_BLOCK,
        bind("aoc4.fyEnd"),
        bind("aoc4.natureOfFinancials"),
        bind("aoc4.agmDate"),
        bind("aoc4.adoptedAtAgm")
      ]
    },
    {
      number: "2",
      title: "Consolidated balance sheet particulars",
      items: [
        blank("Share capital, reserves and surplus", FROM_ACCOUNTS),
        blank("Non-current and current liabilities", FROM_ACCOUNTS),
        blank("Non-current and current assets", FROM_ACCOUNTS),
        blank("Total of the consolidated balance sheet as at the financial year end", FROM_ACCOUNTS)
      ]
    },
    {
      number: "3",
      title: "Consolidated statement of profit and loss particulars",
      items: [
        blank("Revenue from operations and other income", FROM_ACCOUNTS),
        blank("Total expenses", FROM_ACCOUNTS),
        blank("Profit or loss before tax and after tax", FROM_ACCOUNTS),
        blank("Earnings per share", FROM_ACCOUNTS)
      ]
    },
    {
      number: "4",
      title: "Subsidiaries, associate companies and joint ventures",
      items: [
        blank(
          "Statement of the salient features of the financial statements of each subsidiary, associate company and joint venture (AOC-1)",
          "s.129(3) proviso read with Rule 5 of the Companies (Accounts) Rules, 2014"
        ),
        blank("Each entity consolidated — name, CIN and the proportion of ownership held", "s.129(3)")
      ]
    },
    { number: "5", title: "Reporting disclosures", items: REPORTING_DISCLOSURES },
    {
      number: "6",
      title: "Auditor's report on the consolidated financial statements",
      items: auditorReport("consolidated financial statements")
    }
  ]
};

/** MGT-7 mirrors the clauses of s.92(1); each part is one of them. */
const MGT_7: FormTemplate = {
  formCode: "MGT-7",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "Registration, registered office and principal business activities (s.92(1)(a))",
      items: [
        ...COMPANY_BLOCK,
        bind("mgt7.fyEnd"),
        blank(
          "Principal business activities — NIC code, description and the percentage of total turnover",
          "s.92(1)(a); from the company's own records"
        )
      ]
    },
    {
      number: "2",
      title: "Holding, subsidiary and associate companies (s.92(1)(a))",
      items: [
        blank(
          "Each holding, subsidiary, associate company and joint venture — name and CIN",
          "s.92(1)(a); from the register of investments"
        ),
        blank(
          "Relationship and the percentage of shares held in each",
          "s.92(1)(a) read with s.2(46), s.2(87) and s.2(6)"
        )
      ]
    },
    {
      number: "3",
      title: "Shares, debentures and other securities, and the shareholding pattern (s.92(1)(b))",
      items: [
        bind("mgt7.paidUpCapitalInr"),
        bind("mgt7.turnoverInr"),
        blank(
          "Authorised, issued, subscribed and paid-up share capital at the close of the year, class-wise",
          "s.92(1)(b); from the register of members and the audited accounts"
        ),
        blank("Debentures and other securities outstanding at the close of the year", "s.92(1)(b)"),
        blank(
          "Shareholding pattern of the promoters and of the public, with the changes during the year",
          "s.92(1)(b)"
        ),
        blank("Net worth of the company", `Rule 11, ${MGT_RULES}; from the audited accounts`)
      ]
    },
    {
      number: "4",
      title: "Indebtedness",
      items: [
        blank(
          "Indebtedness at the close of the financial year — secured and unsecured borrowings and deposits",
          "Rule 11; s.92(1)(c) was omitted by the Companies (Amendment) Act, 2017, but the return still reports indebtedness"
        )
      ]
    },
    {
      number: "5",
      title: "Members and debenture-holders, with the changes since the close of the previous financial year (s.92(1)(d))",
      items: [
        blank(
          "Number of members at the beginning and at the close of the year, with the changes",
          "s.92(1)(d); from the register of members (s.88)"
        ),
        blank(
          "Number of debenture-holders at the beginning and at the close of the year, with the changes",
          "s.92(1)(d); from the register of debenture-holders (s.88)"
        )
      ]
    },
    {
      number: "6",
      title: "Promoters, directors and key managerial personnel, with the changes during the year (s.92(1)(e))",
      items: [
        bind("mgt7.activeDirectorsCount"),
        blank("Each promoter — name, PAN and shareholding, with the changes during the year", "s.92(1)(e)"),
        blank(
          "Each director and key managerial person — name, DIN or PAN, designation and the date of appointment or cessation",
          "s.92(1)(e); reconcile with the DIR-12 filed during the year"
        )
      ]
    },
    {
      number: "7",
      title: "Meetings of the members, of the Board and of its committees (s.92(1)(f))",
      items: [
        bind("mgt7.agmHeld"),
        bind("mgt7.agmDate"),
        bind("mgt7.boardMeetingsCount"),
        blank(
          "Each general meeting held during the year — date, members entitled to attend and the number who attended",
          "s.92(1)(f)"
        ),
        blank("Each Board meeting held during the year — date and the attendance of each director", "s.92(1)(f)"),
        blank("Each committee meeting — the composition of the committee, dates and attendance", "s.92(1)(f)")
      ]
    },
    {
      number: "8",
      title: "Remuneration of the directors and of the key managerial personnel (s.92(1)(g))",
      items: [
        blank(
          "Remuneration of each managing director, whole-time director and manager",
          "s.92(1)(g) read with s.197"
        ),
        blank(
          "Sitting fees, commission and other remuneration paid to each other director",
          "s.92(1)(g) read with s.197(5)"
        ),
        blank("Remuneration of the company secretary and of the chief financial officer", "s.92(1)(g)")
      ]
    },
    {
      number: "9",
      title: "Penalties, punishments and compounding of offences (s.92(1)(h))",
      items: [
        blank(
          "Penalty or punishment imposed on the company, its directors or its officers — authority, provision and particulars",
          "s.92(1)(h)"
        ),
        blank("Offences compounded during the year, with the compounding amount", "s.92(1)(h) read with s.441"),
        blank("Appeals filed against any penalty or punishment", "s.92(1)(h)")
      ]
    },
    {
      number: "10",
      title: "Certification of compliances and other prescribed disclosures (s.92(1)(i))",
      items: [
        blank(
          "Whether the company has complied with the provisions of the Act during the year, with particulars of any non-compliance",
          "s.92(1)(i)"
        ),
        blank("Other disclosures prescribed under Rule 11", `Rule 11, ${MGT_RULES}`)
      ]
    }
  ]
};

/** MGT-7A carries the same clauses of s.92(1), collapsed for an OPC and a small company. */
const MGT_7A: FormTemplate = {
  formCode: "MGT-7A",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "Registration, registered office and principal business activities (s.92(1)(a))",
      items: [
        ...COMPANY_BLOCK,
        bind("mgt7.fyEnd"),
        bind("mgt7.abridged"),
        blank(
          "Whether the company is a One Person Company or a small company",
          `s.92(1) proviso read with Rule 11(1), ${MGT_RULES}`
        ),
        blank(
          "Principal business activities — NIC code, description and the percentage of total turnover",
          "s.92(1)(a); from the company's own records"
        )
      ]
    },
    {
      number: "2",
      title: "Shares, debentures and other securities, the shareholding pattern and indebtedness (s.92(1)(b))",
      items: [
        bind("mgt7.paidUpCapitalInr"),
        bind("mgt7.turnoverInr"),
        blank(
          "Authorised, issued, subscribed and paid-up share capital at the close of the year",
          "s.92(1)(b); from the register of members and the audited accounts"
        ),
        blank("Shareholding pattern, with the changes during the year", "s.92(1)(b)"),
        blank("Indebtedness at the close of the financial year", `Rule 11(1), ${MGT_RULES}`)
      ]
    },
    {
      number: "3",
      title: "Members, promoters, directors and key managerial personnel, with the changes (s.92(1)(d) and (e))",
      items: [
        bind("mgt7.activeDirectorsCount"),
        blank(
          "Number of members at the beginning and at the close of the year, with the changes",
          "s.92(1)(d); from the register of members (s.88)"
        ),
        blank(
          "Each promoter, director and key managerial person — name, DIN or PAN and the date of appointment or cessation",
          "s.92(1)(e); reconcile with the DIR-12 filed during the year"
        )
      ]
    },
    {
      number: "4",
      title:
        "Meetings of the members and of the Board, and remuneration of the directors and key managerial personnel (s.92(1)(f) and (g))",
      items: [
        bind("mgt7.agmHeld"),
        bind("mgt7.agmDate"),
        bind("mgt7.boardMeetingsCount"),
        blank("Each meeting held during the year — date and attendance", "s.92(1)(f)"),
        blank(
          "Remuneration of the directors and of the key managerial personnel",
          "s.92(1)(g) read with s.197"
        )
      ]
    },
    {
      number: "5",
      title: "Penalties, compounding and certification of compliances (s.92(1)(h) and (i))",
      items: [
        blank(
          "Penalty or punishment imposed on the company, its directors or its officers, and any offence compounded",
          "s.92(1)(h) read with s.441"
        ),
        blank(
          "Whether the company has complied with the provisions of the Act during the year, with particulars of any non-compliance",
          "s.92(1)(i)"
        )
      ]
    }
  ]
};

/**
 * DIR-3 KYC is the director's own filing. The roster below is the company's list of DIN
 * holders; the form itself is completed once per DIN, on the portal, by the director.
 */
const DIR_3_KYC: FormTemplate = {
  formCode: "DIR-3 KYC",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "Directors holding a Director Identification Number as at 31 March",
      items: [bind("company.cin"), bind("company.name"), bind("kyc.directorsRoster")]
    },
    {
      number: "2",
      title: "KYC particulars of each director — one DIR-3 KYC per DIN, filed by the director",
      items: [
        blank("Name of the director", PER_DIRECTOR),
        blank("Father's name", PER_DIRECTOR),
        blank("Nationality", PER_DIRECTOR),
        blank("Date of birth", PER_DIRECTOR),
        blank("Permanent Account Number (PAN)", PER_DIRECTOR),
        blank("Passport number, where held", PER_DIRECTOR),
        blank("Permanent residential address", PER_DIRECTOR),
        blank("Present residential address", PER_DIRECTOR),
        blank("Personal mobile number, verified by OTP on the portal", PER_DIRECTOR),
        blank("Personal email address, verified by OTP on the portal", PER_DIRECTOR)
      ]
    }
  ]
};

const DPT_3: FormTemplate = {
  formCode: "DPT-3",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "General information and the purpose of the return",
      items: [
        ...COMPANY_BLOCK,
        blank(
          "Purpose of the return — return of deposits, particulars of transactions not considered deposits, or both",
          "Rule 16; a company holding no deposits still files the return for its exempted receipts"
        )
      ]
    },
    {
      number: "2",
      title: `Position as at 31 March (Rule 16, ${DEPOSIT_RULES})`,
      items: [bind("dpt3.cutoffDate"), bind("dpt3.paidUpCapitalInr")]
    },
    {
      number: "3",
      title: "Particulars of deposits",
      items: [
        blank("Deposits outstanding at the beginning of the year", FROM_ACCOUNTS_16),
        blank("Deposits accepted or renewed during the year", FROM_ACCOUNTS_16),
        blank("Deposits repaid during the year", FROM_ACCOUNTS_16),
        blank("Deposits outstanding as at the cut-off date", FROM_ACCOUNTS_16)
      ]
    },
    {
      number: "4",
      title: `Receipts not considered deposits under Rule 2(1)(c), ${DEPOSIT_RULES}`,
      items: [
        blank(
          "Amounts received from the Central Government, a State Government or a body guaranteed by them",
          NOT_A_DEPOSIT
        ),
        blank("Loans or facilities from a banking company or a public financial institution", NOT_A_DEPOSIT),
        blank("Amounts received from another company", NOT_A_DEPOSIT),
        blank("Share application money pending allotment", NOT_A_DEPOSIT),
        blank(
          "Amounts received from a director, or from a relative of a director of a private company, with the prescribed declaration",
          NOT_A_DEPOSIT
        ),
        blank("Amounts received against the issue of secured or compulsorily convertible debentures", NOT_A_DEPOSIT),
        blank("Advances received for the supply of goods or the rendering of services", NOT_A_DEPOSIT),
        blank("Any other receipt excluded by Rule 2(1)(c), category-wise", NOT_A_DEPOSIT)
      ]
    }
  ]
};

const MSME_1: FormTemplate = {
  formCode: "MSME-1",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "General information and the reporting period",
      items: [...COMPANY_BLOCK, bind("msme1.halfYearPeriod")]
    },
    {
      number: "2",
      title: "Particulars of each micro or small enterprise supplier whose dues are outstanding beyond forty-five days",
      items: [
        blank("Name of the supplier", MSME_SUPPLIER),
        blank("Amount due to the supplier", MSME_SUPPLIER),
        blank("Date from which the amount has been due", MSME_SUPPLIER),
        blank("Reasons for the delay in payment", MSME_SUPPLIER)
      ]
    }
  ]
};

const PAS_6: FormTemplate = {
  formCode: "PAS-6",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "General information, the half year and the ISIN",
      items: [
        ...COMPANY_BLOCK,
        blank("Half year covered by this report", `Rule 9A(8), ${PAS_RULES}`),
        blank("ISIN of each class of securities", "Rule 9A(8); from the depository")
      ]
    },
    {
      number: "2",
      title: "Reconciliation of the issued capital",
      items: [
        blank("Issued capital at the close of the half year", "Rule 9A(8); from the register of members"),
        blank("Capital held in dematerialised form with NSDL", "Rule 9A(8); from the depository"),
        blank("Capital held in dematerialised form with CDSL", "Rule 9A(8); from the depository"),
        blank("Capital held in physical form", "Rule 9A(8); from the register of members"),
        blank(
          "Total of the dematerialised and physical holdings, reconciled with the issued capital",
          "Rule 9A(8)"
        ),
        blank(
          "Changes during the half year — allotment, transfer, buy-back, dematerialisation and rematerialisation, with dates",
          "Rule 9A(8)"
        )
      ]
    },
    {
      number: "3",
      title: "Certification",
      items: [
        blank("Reasons for any difference observed on the reconciliation", "Rule 9A(8)"),
        blank(
          "Name, membership number and certificate of practice number of the Company Secretary in practice or Chartered Accountant in practice certifying this report",
          `Rule 9A(8), ${PAS_RULES}`
        )
      ]
    }
  ]
};

const CRA_2: FormTemplate = {
  formCode: "CRA-2",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "General information and the financial year",
      items: [
        ...COMPANY_BLOCK,
        blank(
          "Financial year for which the cost auditor is appointed",
          "s.148(3) read with Rule 6 of the Companies (Cost Records and Audit) Rules, 2014"
        )
      ]
    },
    {
      number: "2",
      title: "Particulars of the cost auditor appointed",
      items: [
        blank("Name of the cost accountant or of the cost audit firm", "s.148(3)"),
        blank(
          "Membership number, or the firm registration number allotted by the Institute of Cost Accountants of India",
          "s.148(3)"
        ),
        blank("Address, email address and Permanent Account Number of the cost auditor", "Rule 6")
      ]
    },
    {
      number: "3",
      title: "Appointment by the Board and the cost records covered",
      items: [
        blank("Date of the Board resolution appointing the cost auditor", "s.148(3) read with Rule 6(2)"),
        blank(
          "Products or services, and the corresponding CETA headings, covered by the cost audit",
          "Rule 3 read with Rule 6 of the Companies (Cost Records and Audit) Rules, 2014"
        )
      ]
    }
  ]
};

const CSR_2: FormTemplate = {
  formCode: "CSR-2",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "General information and the financial year",
      items: [
        ...COMPANY_BLOCK,
        blank(
          "Financial year to which this report relates",
          "Rule 12(1B) of the Companies (Accounts) Rules, 2014; CSR-2 is filed as an addendum to AOC-4"
        )
      ]
    },
    {
      number: "2",
      title: "Computation of the CSR obligation (s.135)",
      items: [
        blank(
          "Net profit computed under s.198 for each of the three immediately preceding financial years",
          "s.135(5) read with s.198"
        ),
        blank("Average net profit of those three financial years", "s.135(5)"),
        blank("Two per cent of the average net profit — the amount required to be spent", "s.135(5)"),
        blank(
          "Excess amount available for set-off from the preceding financial years",
          `Rule 7(3), ${CSR_RULES}`
        )
      ]
    },
    {
      number: "3",
      title: "CSR amount spent during the financial year",
      items: [
        blank("Amount spent on CSR projects during the financial year", "s.135(5)"),
        blank(
          "Amount spent on administrative overheads, not exceeding five per cent of the total CSR expenditure",
          `Rule 7(1), ${CSR_RULES}`
        ),
        blank(
          "Particulars of each project — whether an ongoing project, the Schedule VII entry and the implementing agency",
          `s.135(4); Rule 4, ${CSR_RULES}`
        )
      ]
    },
    {
      number: "4",
      title: "Unspent amount and its transfer",
      items: [
        blank(
          "Unspent amount relating to an ongoing project, transferred to the Unspent Corporate Social Responsibility Account within thirty days of the end of the financial year",
          "s.135(6)"
        ),
        blank(
          "Unspent amount not relating to an ongoing project, transferred to a Fund specified in Schedule VII within six months of the end of the financial year",
          "s.135(5) second proviso"
        ),
        blank(
          "Amount remaining unspent, with the reasons specified by the Board in its report",
          "s.135(5) proviso read with s.134(3)(o)"
        )
      ]
    }
  ]
};

/** Layouts for the annual e-forms (AOC-4, MGT-7, …). */
export const ANNUAL_TEMPLATES: FormTemplate[] = [
  AOC_4,
  AOC_4_CFS,
  MGT_7,
  MGT_7A,
  DIR_3_KYC,
  DPT_3,
  MSME_1,
  PAS_6,
  CRA_2,
  CSR_2
];
