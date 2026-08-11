import type { FormTemplate } from "@/lib/filing-packs/forms/types";

/**
 * Layouts for the event-driven e-forms (DIR-12, MGT-14, CHG-1, …).
 *
 * Each layout is anchored to the section and rule that mandate the filing, not to the
 * e-form's own internal numbering — hence `coarse: true` on every template, which prints
 * the caption saying so. A statutory particular the pack captured is bound by key; a
 * statutory particular the company file never holds (an auditor's PAN, a charge holder's
 * address) is a labelled blank carrying the rule it comes from, so the Company Secretary
 * knows what the portal will ask and where the answer comes from.
 *
 * Attachments, signatories and the fee close every replica from the pack itself, so no
 * template restates them.
 */

/* ── Auditors ─────────────────────────────────────────────────────────────────── */

/** ADT-1 — notice of appointment of auditor: s.139(1), Rule 4 Audit and Auditors Rules. */
const ADT_1: FormTemplate = {
  formCode: "ADT-1",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "Particulars of the auditor appointed",
      items: [
        { kind: "field", fieldKey: "adt1.auditorName" },
        {
          kind: "blank",
          label: "Whether the auditor is an individual or a firm",
          note: "s.139(1) — an individual or a firm may be appointed as auditor"
        },
        { kind: "field", fieldKey: "event.referenceId" },
        { kind: "blank", label: "Address of the auditor", note: "Rule 4(2) — particulars of the auditor appointed" },
        { kind: "blank", label: "Email of the auditor", note: "Rule 4(2)" },
        { kind: "blank", label: "Permanent Account Number of the auditor", note: "Rule 4(2)" }
      ]
    },
    {
      number: "2",
      title: "Nature of the appointment",
      items: [
        { kind: "field", fieldKey: "adt1.natureOfAppointment" },
        {
          kind: "blank",
          label: "Whether the appointment is of the first auditor",
          note: "s.139(6) — the first auditor is appointed by the Board within thirty days of registration"
        }
      ]
    },
    {
      number: "3",
      title: "Period of the appointment",
      items: [
        {
          kind: "blank",
          label: "Financial year from which the appointment takes effect",
          note: "s.139(1) — office is held from the conclusion of that meeting"
        },
        { kind: "blank", label: "Financial year up to which the appointment runs", note: "s.139(1)" },
        {
          kind: "blank",
          label: "Number of financial years covered by the appointment",
          note: "s.139(1) — up to five years; one year only where the vacancy is casual"
        }
      ]
    },
    {
      number: "4",
      title: "Date of the meeting at which the auditor was appointed",
      items: [{ kind: "field", fieldKey: "adt1.appointmentDate" }]
    }
  ]
};

/** ADT-3 — the resigning auditor's own filing: s.140(2), Rule 8 Audit and Auditors Rules. */
const ADT_3: FormTemplate = {
  formCode: "ADT-3",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "Particulars of the resigning auditor",
      items: [
        { kind: "blank", label: "Name of the auditor", note: "Rule 8 — notice of resignation by the auditor" },
        { kind: "blank", label: "Membership number / firm registration number", note: "Rule 8" },
        { kind: "blank", label: "Address of the auditor", note: "Rule 8" }
      ]
    },
    {
      number: "2",
      title: "Particulars of the resignation",
      items: [
        {
          kind: "blank",
          label: "Date of the resignation",
          note: "s.140(2) — the statement is filed within thirty days of the resignation"
        },
        { kind: "blank", label: "Date on which the resignation was received by the company", note: "s.140(2)" },
        {
          kind: "blank",
          label: "Reasons for the resignation and any other facts relevant to it",
          note: "s.140(2) — the statement indicates the reasons and the other facts"
        }
      ]
    },
    {
      number: "3",
      title: "Who files this form",
      items: [
        {
          kind: "blank",
          label: "Confirmation that the auditor has filed the statement with the Registrar",
          note: "s.140(2) — the duty is the auditor's own; the company's copy of this replica is informational"
        },
        {
          kind: "blank",
          label: "Date on which the statement was filed with the company",
          note: "s.140(2) — the same statement is filed with the company"
        }
      ]
    }
  ]
};

/* ── Directors and managerial personnel ───────────────────────────────────────── */

/** DIR-12 — appointment, cessation or change in designation: s.152, s.168, s.170(2), Rules 17–18. */
const DIR_12: FormTemplate = {
  formCode: "DIR-12",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "Purpose of the filing",
      items: [
        { kind: "field", fieldKey: "dir12.purpose" },
        {
          kind: "blank",
          label: "Whether the filing records a change in designation",
          note: "s.170(2) read with Rule 18 — a change in designation is notified in the same return"
        }
      ]
    },
    {
      number: "2",
      title: "Particulars of the director or key managerial personnel",
      items: [
        { kind: "field", fieldKey: "director.din" },
        { kind: "field", fieldKey: "director.name" },
        { kind: "field", fieldKey: "director.designation" },
        { kind: "field", fieldKey: "director.appointmentDate" },
        { kind: "field", fieldKey: "director.cessationDate" }
      ]
    },
    {
      number: "3",
      title: "Declarations and intimations",
      items: [
        {
          kind: "blank",
          label: "Consent to act as a director in Form DIR-2",
          note: "s.152(5) read with Rule 8 — consent is obtained before the appointment"
        },
        {
          kind: "blank",
          label: "Intimation in Form DIR-8 that the director is not disqualified",
          note: "s.164(2) read with Rule 14(1) — taken before appointment or reappointment"
        }
      ]
    }
  ]
};

/** DIR-11 — the resigning director's own filing: s.168(1) proviso, Rule 16 Appointment Rules. */
const DIR_11: FormTemplate = {
  formCode: "DIR-11",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "Particulars of the resigning director",
      items: [
        { kind: "field", fieldKey: "director.din" },
        { kind: "field", fieldKey: "director.name" },
        { kind: "field", fieldKey: "director.designation" }
      ]
    },
    {
      number: "2",
      title: "Particulars of the resignation",
      items: [
        { kind: "field", fieldKey: "event.eventDate", label: "Date of the resignation" },
        { kind: "field", fieldKey: "director.cessationDate" },
        {
          kind: "blank",
          label: "Reasons for the resignation",
          note: "s.168(1) — the notice of resignation states the reasons"
        },
        {
          kind: "blank",
          label: "Copy of the resignation sent to the company, with the reasons",
          note: "Rule 16 — the copy with reasons is forwarded to the Registrar within thirty days"
        }
      ]
    },
    {
      number: "3",
      title: "Who files this form",
      items: [
        {
          kind: "blank",
          label: "Confirmation that the resigning director is filing this form",
          note: "s.168(1) proviso — the duty is the director's own; the company files DIR-12"
        }
      ]
    }
  ]
};

/** MR-1 — return of appointment of managerial personnel: s.196(4), Rule 3 Managerial Rules. */
const MR_1: FormTemplate = {
  formCode: "MR-1",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "Particulars of the appointee",
      items: [
        { kind: "blank", label: "Name of the appointee", note: "Rule 3 — return of appointment" },
        { kind: "blank", label: "Director Identification Number or income-tax PAN", note: "Rule 3" },
        { kind: "blank", label: "Address of the appointee", note: "Rule 3" },
        {
          kind: "blank",
          label: "Age of the appointee",
          note: "s.196(3)(a) — no person below twenty-one may be appointed; a person who has attained seventy may be appointed by special resolution"
        }
      ]
    },
    {
      number: "2",
      title: "Terms of the appointment",
      items: [
        {
          kind: "blank",
          label: "Designation — managing director, whole-time director or manager",
          note: "s.196(4) — the return covers each of the three offices"
        },
        { kind: "blank", label: "Date of the appointment", note: "s.196(4)" },
        {
          kind: "blank",
          label: "Period of the appointment",
          note: "s.196(2) — not exceeding five years at a time"
        },
        { kind: "blank", label: "Remuneration payable", note: "s.197 read with Schedule V" },
        {
          kind: "blank",
          label: "Date of the Board resolution and of the general meeting approving the appointment",
          note: "s.196(4) — approved by the Board and by the company in general meeting"
        }
      ]
    },
    {
      number: "3",
      title: "Compliance with Schedule V",
      items: [
        {
          kind: "blank",
          label: "Whether the appointment and the remuneration are in accordance with Schedule V",
          note: "s.196(4) read with Schedule V Parts I and II"
        },
        {
          kind: "blank",
          label: "Where not in accordance with Schedule V, the approval of the Central Government",
          note: "s.201 — application to the Central Government"
        }
      ]
    }
  ]
};

/* ── Resolutions, members and beneficial interest ─────────────────────────────── */

/** MGT-14 — filing of resolutions and agreements: s.117(1), Rule 24 MGT Rules. */
const MGT_14: FormTemplate = {
  formCode: "MGT-14",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "Particulars of the resolution",
      items: [
        { kind: "field", fieldKey: "event.eventDate" },
        { kind: "field", fieldKey: "mgt14.resolutionKind" },
        { kind: "field", fieldKey: "event.description" }
      ]
    },
    {
      number: "2",
      title: "Certification of the resolution",
      items: [
        {
          kind: "blank",
          label: "Whether the copy of the resolution filed is certified as a true copy",
          note: "s.117(1) — a copy certified as required is filed within thirty days"
        },
        {
          kind: "blank",
          label: "Whether an explanatory statement was annexed to the notice of the meeting",
          note: "s.102 — statement of material facts for special business"
        }
      ]
    }
  ]
};

/** MGT-6 — return of declaration of beneficial interest: s.89(6), Rule 9 MGT Rules. */
const MGT_6: FormTemplate = {
  formCode: "MGT-6",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "Declaration received",
      items: [
        {
          kind: "blank",
          label: "Date of receipt of the declaration in Form MGT-4 from the registered owner",
          note: "s.89(1) read with Rule 9(1) — declaration within thirty days"
        },
        {
          kind: "blank",
          label: "Date of receipt of the declaration in Form MGT-5 from the beneficial owner",
          note: "s.89(2) read with Rule 9(2)"
        },
        {
          kind: "blank",
          label: "Date of the change in beneficial interest, where the declaration reports a change",
          note: "s.89(3) — declaration within thirty days of the change"
        }
      ]
    },
    {
      number: "2",
      title: "Particulars of the registered holder",
      items: [
        { kind: "blank", label: "Name of the registered holder", note: "s.89(6) read with Rule 9(3)" },
        { kind: "blank", label: "Folio number and number of shares held", note: "Rule 9(3)" }
      ]
    },
    {
      number: "3",
      title: "Particulars of the beneficial holder",
      items: [
        { kind: "blank", label: "Name and address of the beneficial holder", note: "s.89(6) read with Rule 9(3)" },
        {
          kind: "blank",
          label: "Nature of the interest held and the date on which it was acquired",
          note: "s.89(2) — the beneficial interest and the date of acquisition"
        }
      ]
    }
  ]
};

/** BEN-2 — return of significant beneficial owners: s.90(4), Rule 4 SBO Rules, 2018. */
const BEN_2: FormTemplate = {
  formCode: "BEN-2",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "Declaration received",
      items: [
        {
          kind: "blank",
          label: "Date of receipt of the declaration in Form BEN-1",
          note: "s.90(1) read with Rule 3 — declaration by the significant beneficial owner"
        },
        {
          kind: "blank",
          label: "Date on which the individual became a significant beneficial owner",
          note: "s.90(4) read with Rule 4 — the return is filed within thirty days of receipt"
        },
        {
          kind: "blank",
          label: "Whether the return reports a change in significant beneficial ownership",
          note: "Rule 3(2) — a change is declared within thirty days"
        }
      ]
    },
    {
      number: "2",
      title: "Particulars of the significant beneficial owner",
      items: [
        { kind: "blank", label: "Name, date of birth and nationality", note: "Rule 4 read with Form BEN-2" },
        { kind: "blank", label: "Address and email", note: "Rule 4" },
        { kind: "blank", label: "Permanent Account Number or passport number", note: "Rule 4" }
      ]
    },
    {
      number: "3",
      title: "Nature of the significant beneficial interest",
      items: [
        {
          kind: "blank",
          label: "Percentage of shares held indirectly, together with any direct holding",
          note: "Rule 2(1)(h) — not less than ten per cent"
        },
        { kind: "blank", label: "Percentage of voting rights held", note: "Rule 2(1)(h)" },
        {
          kind: "blank",
          label: "Right to receive or participate in the distributable dividend",
          note: "Rule 2(1)(h) — not less than ten per cent of the distributable dividend"
        },
        {
          kind: "blank",
          label: "Right to exercise significant influence or control",
          note: "s.90(1) — significant influence or control otherwise than through a direct holding"
        }
      ]
    },
    {
      number: "4",
      title: "Member through whom the interest is held",
      items: [
        {
          kind: "blank",
          label: "Name and CIN / LLPIN of the member of the company",
          note: "Rule 4 — the return identifies the member through whom the interest is held"
        }
      ]
    }
  ]
};

/* ── Capital ──────────────────────────────────────────────────────────────────── */

/** PAS-3 — return of allotment: s.39(4) and s.42(8), Rule 12 PAS Rules. */
const PAS_3: FormTemplate = {
  formCode: "PAS-3",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "Particulars of the allotment",
      items: [
        { kind: "field", fieldKey: "pas3.allotmentDate" },
        { kind: "field", fieldKey: "pas3.securitiesDescription" },
        { kind: "blank", label: "Number of securities allotted", note: "Rule 12 — the return states the securities allotted" },
        { kind: "blank", label: "Nominal amount per security", note: "s.39(4) read with Rule 12" },
        { kind: "blank", label: "Premium per security, where issued at a premium", note: "Rule 12" },
        {
          kind: "blank",
          label: "Whether the allotment is on a private placement basis",
          note: "s.42(8) — the return on a private placement is filed within fifteen days of the allotment"
        }
      ]
    },
    {
      number: "2",
      title: "Consideration",
      items: [
        { kind: "field", fieldKey: "pas3.considerationInr" },
        {
          kind: "blank",
          label: "Whether the consideration is cash or other than cash",
          note: "Rule 12 — where the consideration is other than cash, the contract or the valuation report is filed"
        }
      ]
    },
    {
      number: "3",
      title: "Capital after the allotment",
      items: [
        { kind: "blank", label: "Authorised share capital after the allotment", note: "Rule 12" },
        {
          kind: "blank",
          label: "Issued, subscribed and paid-up capital after the allotment",
          note: "Rule 12 — the capital structure as it stands after the allotment"
        }
      ]
    },
    {
      number: "4",
      title: "List of allottees",
      items: [
        {
          kind: "blank",
          label: "Complete list of allottees — name, address, occupation, securities allotted and consideration",
          note: "Rule 12, PAS Rules — the complete list of allottees is the attachment to this return"
        }
      ]
    }
  ]
};

/** SH-7 — notice of alteration of share capital: s.64(1). */
const SH_7: FormTemplate = {
  formCode: "SH-7",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "Nature of the alteration",
      items: [
        {
          kind: "blank",
          label: "Type of alteration — increase, consolidation, sub-division, conversion or cancellation",
          note: "s.61(1) read with s.64(1)"
        },
        {
          kind: "blank",
          label: "Date of the resolution or of the order authorising the alteration",
          note: "s.64(1) — notice within thirty days of the alteration"
        },
        {
          kind: "blank",
          label: "Whether the alteration follows an order of the Central Government or the Tribunal",
          note: "s.64(1)(b) and s.64(1)(c)"
        }
      ]
    },
    {
      number: "2",
      title: "Authorised share capital",
      items: [
        { kind: "blank", label: "Authorised share capital before the alteration", note: "s.64(1)" },
        { kind: "blank", label: "Authorised share capital after the alteration", note: "s.64(1)" },
        {
          kind: "blank",
          label: "Break-up by class of shares after the alteration",
          note: "s.64(1) — the altered capital as it stands in the memorandum"
        }
      ]
    }
  ]
};

/* ── Charges ──────────────────────────────────────────────────────────────────── */

/** CHG-1 — creation or modification of charge: s.77 and s.79, Rule 3 Charge Rules. */
const CHG_1: FormTemplate = {
  formCode: "CHG-1",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "Particulars of the charge holder",
      items: [
        {
          kind: "blank",
          label: "Name of the charge holder",
          note: "Rule 3(1) — the particulars are signed by the company and by the charge holder"
        },
        { kind: "blank", label: "Address of the charge holder", note: "Rule 3(1)" },
        {
          kind: "blank",
          label: "Whether the charge holder is a bank, a financial institution or another person",
          note: "Rule 3(1)"
        }
      ]
    },
    {
      number: "2",
      title: "Particulars of the charge",
      items: [
        { kind: "field", fieldKey: "chg.kind" },
        { kind: "field", fieldKey: "event.eventDate" },
        { kind: "field", fieldKey: "event.amountInr" },
        { kind: "field", fieldKey: "event.description" },
        { kind: "field", fieldKey: "event.referenceId" },
        {
          kind: "blank",
          label: "Whether the charge is fixed, floating or both",
          note: "Rule 3 — the nature of the charge created or modified"
        },
        { kind: "blank", label: "Rate of interest and terms of repayment", note: "Rule 3" }
      ]
    },
    {
      number: "3",
      title: "Time limit for registration",
      items: [
        {
          kind: "blank",
          label: "Whether this form is filed within thirty days of the creation or modification",
          note: "s.77(1) — the Registrar may allow a further period on additional and ad valorem fees"
        },
        { kind: "field", fieldKey: "chg.outerLimitNote" }
      ]
    }
  ]
};

/** CHG-9 — charge in respect of debentures: s.71(3), s.77 and s.79, Rule 3 Charge Rules. */
const CHG_9: FormTemplate = {
  formCode: "CHG-9",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "Particulars of the debenture trustee or charge holder",
      items: [
        {
          kind: "blank",
          label: "Name of the debenture trustee or charge holder",
          note: "Rule 3(1) — the particulars are signed by the company and by the charge holder"
        },
        { kind: "blank", label: "Address of the debenture trustee or charge holder", note: "Rule 3(1)" },
        {
          kind: "blank",
          label: "Date of appointment of the debenture trustee",
          note: "s.71(5) — a debenture trustee is appointed before the issue is offered as prescribed"
        }
      ]
    },
    {
      number: "2",
      title: "Particulars of the charge",
      items: [
        { kind: "field", fieldKey: "chg.kind" },
        { kind: "field", fieldKey: "event.eventDate" },
        { kind: "field", fieldKey: "event.amountInr" },
        { kind: "field", fieldKey: "event.description" },
        { kind: "field", fieldKey: "event.referenceId" },
        {
          kind: "blank",
          label: "Particulars of the debenture series — number, nominal value and total amount",
          note: "s.71(3) read with Rule 3 — the charge is created to secure the debentures"
        },
        { kind: "blank", label: "Date of the debenture trust deed", note: "s.71(5)" }
      ]
    },
    {
      number: "3",
      title: "Time limit for registration",
      items: [
        {
          kind: "blank",
          label: "Whether this form is filed within thirty days of the creation or modification",
          note: "s.77(1) — the Registrar may allow a further period on additional and ad valorem fees"
        },
        { kind: "field", fieldKey: "chg.outerLimitNote" }
      ]
    }
  ]
};

/** CHG-4 — satisfaction of charge: s.82, Rule 8 Charge Rules. */
const CHG_4: FormTemplate = {
  formCode: "CHG-4",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "Particulars of the charge satisfied",
      items: [
        { kind: "field", fieldKey: "event.referenceId", label: "Charge identification number" },
        { kind: "field", fieldKey: "event.eventDate", label: "Date of payment or satisfaction in full" },
        { kind: "field", fieldKey: "event.amountInr" },
        { kind: "field", fieldKey: "event.description" }
      ]
    },
    {
      number: "2",
      title: "Satisfaction and the charge holder",
      items: [
        {
          kind: "blank",
          label: "Whether the charge has been satisfied in full",
          note: "s.82(1) — intimation is of payment or satisfaction in full"
        },
        { kind: "blank", label: "Name and address of the charge holder", note: "Rule 8" },
        {
          kind: "blank",
          label: "Letter of the charge holder stating no objection to the satisfaction",
          note: "Rule 8 — required where the intimation is not signed by the charge holder"
        }
      ]
    },
    {
      number: "3",
      title: "Time limit for intimation",
      items: [
        {
          kind: "blank",
          label: "Whether the intimation is filed within thirty days of the satisfaction",
          note: "s.82(1) — the Registrar may on an application allow the intimation within three hundred days on additional fees"
        }
      ]
    }
  ]
};

/* ── Incorporation and the registered office ──────────────────────────────────── */

/** INC-20A — declaration for commencement of business: s.10A, Rule 23A Incorporation Rules. */
const INC_20A: FormTemplate = {
  formCode: "INC-20A",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "Declaration of receipt of the subscription money",
      items: [
        {
          kind: "blank",
          label: "Date on which every subscriber to the memorandum paid the value of the shares agreed to be taken",
          note: "s.10A(1)(a) — declaration filed within one hundred and eighty days of incorporation"
        },
        { kind: "blank", label: "Total amount of subscription money received", note: "s.10A(1)(a)" },
        {
          kind: "blank",
          label: "Name and DIN of the director making the declaration",
          note: "s.10A(1)(a) — the declaration is made by a director"
        },
        {
          kind: "blank",
          label: "Verification by a company secretary, chartered accountant or cost accountant in practice",
          note: "Rule 23A — the declaration is verified by a professional in practice"
        }
      ]
    },
    {
      number: "2",
      title: "Proof of payment and of the registered office",
      items: [
        {
          kind: "blank",
          label: "Bank account into which the subscription money was received",
          note: "Rule 23A — proof of payment of the value of the shares is attached"
        },
        { kind: "blank", label: "Reference to the bank statement filed as proof", note: "Rule 23A" },
        {
          kind: "blank",
          label: "Whether the verification of the registered office has been filed",
          note: "s.10A(1)(b) — the company has filed the verification under s.12(2)"
        }
      ]
    }
  ]
};

/** INC-22 — situation or change of registered office: s.12(2) and s.12(4), Rules 25 and 27. */
const INC_22: FormTemplate = {
  formCode: "INC-22",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "Situation of the registered office",
      items: [
        {
          kind: "field",
          fieldKey: "company.registeredOffice",
          label: "Registered office recorded in the company master (city and State)"
        },
        {
          kind: "blank",
          label: "Full address of the registered office notified by this form",
          note: "s.12(2) — verification within thirty days of incorporation; s.12(4) — notice within thirty days of a change"
        },
        {
          kind: "blank",
          label: "Date from which the registered office is situated at that address",
          note: "s.12(4)"
        },
        {
          kind: "blank",
          label: "Whether the change is within the same city, within the same Registrar's jurisdiction or outside it",
          note: "Rule 27 — notice of the change in the situation of the registered office"
        }
      ]
    },
    {
      number: "2",
      title: "Proof of the address",
      items: [
        {
          kind: "blank",
          label: "Registered document of the title, or the lease or rent agreement with the receipts",
          note: "Rule 25(1) — proof of the address of the registered office"
        },
        {
          kind: "blank",
          label: "Utility bill for the address, not older than two months",
          note: "Rule 25(1)"
        },
        {
          kind: "blank",
          label: "Authorisation of the owner to use the premises as the registered office",
          note: "Rule 25(1) — proof that the company is permitted to use the address"
        }
      ]
    },
    {
      number: "3",
      title: "Authority for the change",
      items: [
        {
          kind: "blank",
          label: "Date of the Board or special resolution approving the change",
          note: "s.12(5) — a change outside the local limits requires a special resolution"
        },
        {
          kind: "blank",
          label: "Confirmation of the Regional Director, where required",
          note: "s.12(5) — required for a shift from the jurisdiction of one Registrar to another within a State"
        }
      ]
    }
  ]
};

/* ── Cost audit ───────────────────────────────────────────────────────────────── */

/** CRA-4 — filing of the cost audit report: s.148(6), Rule 6(6) Cost Records and Audit Rules. */
const CRA_4: FormTemplate = {
  formCode: "CRA-4",
  coarse: true,
  parts: [
    {
      number: "1",
      title: "Financial year and cost auditor",
      items: [
        {
          kind: "field",
          fieldKey: "obligation.financialYearEnd",
          label: "Financial year to which the cost audit report relates"
        },
        {
          kind: "blank",
          label: "Name and membership number of the cost auditor",
          note: "s.148(3) read with Rule 6 — the cost auditor appointed and intimated in CRA-2"
        },
        { kind: "blank", label: "Firm registration number of the cost auditor", note: "Rule 6" }
      ]
    },
    {
      number: "2",
      title: "Cost audit report",
      items: [
        {
          kind: "blank",
          label: "Date on which the cost audit report was received from the cost auditor",
          note: "s.148(6) read with Rule 6(6) — filed within thirty days of receipt"
        },
        {
          kind: "blank",
          label: "Date of the cost audit report",
          note: "Rule 6(5) — the report is submitted within one hundred and eighty days of the close of the financial year"
        },
        {
          kind: "blank",
          label: "Cost audit report in XBRL, using the Costing Taxonomy",
          note: "Rule 6(6) — the report is filed in XBRL format"
        },
        {
          kind: "blank",
          label: "Explanations of the Board on every reservation or qualification in the report",
          note: "s.148(6) — full information and explanation on every reservation or qualification"
        }
      ]
    }
  ]
};

export const EVENT_TEMPLATES: FormTemplate[] = [
  ADT_1,
  ADT_3,
  DIR_12,
  DIR_11,
  MR_1,
  MGT_14,
  MGT_6,
  BEN_2,
  PAS_3,
  SH_7,
  CHG_1,
  CHG_9,
  CHG_4,
  INC_20A,
  INC_22,
  CRA_4
];
