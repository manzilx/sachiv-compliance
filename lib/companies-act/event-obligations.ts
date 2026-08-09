/**
 * Event-driven filings — the other half of the calendar.
 *
 * A statutory event starts a clock. A director is appointed and DIR-12 falls due in thirty
 * days; a charge is created and CHG-1 falls due in thirty days with an outer limit of one
 * hundred and twenty; a special resolution is passed and MGT-14 falls due in thirty days.
 * This module is the single mapping from event to obligation.
 */

import { addDays } from "@/lib/companies-act/dates";
import { assessSmallCompany, cite } from "@/lib/companies-act/classification";
import { normalFilingFeeInr } from "@/lib/companies-act/forms";
import type { Citation, Company, Obligation, ObligationSeverity, StatutoryEvent, StatutoryEventType } from "@/lib/types";

const DIRECTOR_RULES = "Companies (Appointment and Qualification of Directors) Rules, 2014";
const MGT_RULES = "Companies (Management and Administration) Rules, 2014";
const PAS_RULES = "Companies (Prospectus and Allotment of Securities) Rules, 2014";
const AUDIT_RULES = "Companies (Audit and Auditors) Rules, 2014";
const CHARGE_RULES = "Companies (Registration of Charges) Rules, 2014";
const SBO_RULES = "Companies (Significant Beneficial Owners) Rules, 2018";
const COST_RULES = "Companies (Cost Records and Audit) Rules, 2014";
const MANAGERIAL_RULES = "Companies (Appointment and Remuneration of Managerial Personnel) Rules, 2014";
const INCORPORATION_RULES = "Companies (Incorporation) Rules, 2014";

interface EventObligationSpec {
  key: string;
  formCode: string | null;
  /** Days from the event date. */
  days: number;
  title: string;
  description: string;
  citations: Citation[];
  severity: ObligationSeverity;
  source?: Obligation["source"];
  /** Skip this spec for companies where it does not apply. */
  appliesTo?: (company: Company) => boolean;
}

const isNotPrivate = (c: Company) => c.companyClass !== "private";

/**
 * The mapping. Every entry states the period in days exactly as the provision does, so a
 * reader can check it against the bare Act without reading any surrounding code.
 */
const EVENT_SPECS: Record<StatutoryEventType, EventObligationSpec[]> = {
  incorporation: [
    {
      key: "inc-20a",
      formCode: "INC-20A",
      days: 180,
      title: "File INC-20A — declaration for commencement of business",
      description:
        "A company with share capital cannot commence business or exercise borrowing powers until a director files this declaration confirming that every subscriber has paid the value of the shares agreed to be taken. Failure exposes the company to a ₹50,000 penalty, each officer to ₹1,000 per day, and the name to removal under s.248.",
      citations: [cite("s.10A"), cite("Rule 23A", INCORPORATION_RULES)],
      severity: "critical"
    },
    {
      key: "inc-22",
      formCode: "INC-22",
      days: 30,
      title: "File INC-22 — verification of the registered office",
      description:
        "Required within thirty days of incorporation where the registered office address was not furnished in the SPICe+ incorporation application.",
      citations: [cite("s.12(2)"), cite("Rule 25", INCORPORATION_RULES)],
      severity: "high"
    },
    {
      key: "first-board-meeting",
      formCode: null,
      days: 30,
      source: "governance",
      title: "Hold the first meeting of the Board",
      description:
        "The first board meeting must be held within thirty days of incorporation. Typical agenda: note the certificate of incorporation and MOA/AOA, appoint the first auditor under s.139(6), authorise opening the bank account, take note of subscribers' shares and issue certificates, and adopt the registered office.",
      citations: [cite("s.173(1)")],
      severity: "critical"
    },
    {
      key: "first-auditor",
      formCode: null,
      days: 30,
      source: "governance",
      title: "Appoint the first auditor",
      description:
        "The Board appoints the first auditor within thirty days of registration. If the Board fails, the members appoint within ninety days at an extraordinary general meeting. The first auditor holds office until the conclusion of the first AGM. ADT-1 is not mandatory for a first auditor appointed by the Board, but filing it is the safer practice.",
      citations: [cite("s.139(6)")],
      severity: "critical"
    },
    {
      key: "share-certificates",
      formCode: null,
      days: 60,
      source: "governance",
      title: "Issue share certificates to the subscribers",
      description:
        "Share certificates must be delivered within two months of incorporation in the case of subscribers to the memorandum. Pay stamp duty at the applicable State rate.",
      citations: [cite("s.56(4)(a)")],
      severity: "high"
    }
  ],

  "director-appointed": [
    {
      key: "dir-12",
      formCode: "DIR-12",
      days: 30,
      title: "File DIR-12 — appointment of director",
      description:
        "Files the particulars of the appointment together with the consent in DIR-2, the DIR-8 non-disqualification declaration and the board or general meeting resolution.",
      citations: [cite("s.152(5) and s.170(2)"), cite("Rule 17 and Rule 18", DIRECTOR_RULES)],
      severity: "high"
    }
  ],

  "director-resigned": [
    {
      key: "dir-12",
      formCode: "DIR-12",
      days: 30,
      title: "File DIR-12 — cessation of director",
      description:
        "The company files the cessation within thirty days of receiving the notice of resignation. The resignation takes effect from the date the notice is received or any later date stated in it, independently of this filing.",
      citations: [cite("s.168(1)"), cite("Rule 15", DIRECTOR_RULES)],
      severity: "high"
    },
    {
      key: "dir-11",
      formCode: "DIR-11",
      days: 30,
      title: "File DIR-11 — the director's own notice of resignation",
      description:
        "The resigning director may file DIR-11 with a copy of the resignation letter and the reasons. It is the director's protection where the company does not file DIR-12, and the duty sits on the director, not the company.",
      citations: [cite("s.168(1) proviso"), cite("Rule 16", DIRECTOR_RULES)],
      severity: "medium"
    }
  ],

  "kmp-appointed": [
    {
      key: "dir-12",
      formCode: "DIR-12",
      days: 30,
      title: "File DIR-12 — appointment of key managerial personnel",
      description: "Records the appointment of a Company Secretary, Chief Financial Officer, managing director or manager.",
      citations: [cite("s.203(2) and s.170(2)"), cite("Rule 18", DIRECTOR_RULES)],
      severity: "high"
    },
    {
      key: "mr-1",
      formCode: "MR-1",
      days: 60,
      title: "File MR-1 — return of appointment of managerial personnel",
      description:
        "Required for the appointment of a managing director, whole-time director or manager. Not required for a Company Secretary or Chief Financial Officer.",
      citations: [cite("s.196(4)"), cite("Rule 3", MANAGERIAL_RULES)],
      severity: "medium"
    },
    {
      key: "mgt-14-kmp",
      formCode: "MGT-14",
      days: 30,
      title: "File MGT-14 — board resolution appointing key managerial personnel",
      description:
        "s.179(3)(c) read with Rule 8 makes the appointment of key managerial personnel a board-resolution matter that a non-private company must file.",
      citations: [cite("s.117(1) and s.179(3)"), cite("Rule 8", "Companies (Meetings of Board and its Powers) Rules, 2014")],
      severity: "medium",
      appliesTo: isNotPrivate
    }
  ],

  "kmp-resigned": [
    {
      key: "dir-12",
      formCode: "DIR-12",
      days: 30,
      title: "File DIR-12 — cessation of key managerial personnel",
      description:
        "Records the cessation. Where the vacancy is in a whole-time KMP office, the Board must fill it within six months under s.203(4).",
      citations: [cite("s.170(2) and s.203(4)"), cite("Rule 18", DIRECTOR_RULES)],
      severity: "high"
    },
    {
      key: "kmp-vacancy",
      formCode: null,
      days: 180,
      source: "governance",
      title: "Fill the vacancy in the office of key managerial personnel",
      description: "A vacancy in the office of a whole-time KMP must be filled by the Board within six months of the vacancy arising.",
      citations: [cite("s.203(4)")],
      severity: "high"
    }
  ],

  "auditor-appointed": [
    {
      key: "adt-1",
      formCode: "ADT-1",
      days: 15,
      title: "File ADT-1 — notice of appointment of auditor",
      description:
        "Filed within fifteen days of the meeting at which the auditor was appointed. An auditor appointed at an AGM holds office until the conclusion of the sixth AGM, subject to ratification requirements having been omitted by the 2017 amendment.",
      citations: [cite("s.139(1)"), cite("Rule 4(2)", AUDIT_RULES)],
      severity: "high"
    }
  ],

  "auditor-casual-vacancy": [
    {
      key: "adt-1",
      formCode: "ADT-1",
      days: 15,
      title: "File ADT-1 — auditor appointed in a casual vacancy",
      description:
        "The Board fills a casual vacancy within thirty days. Where the vacancy arose from the auditor's resignation, the appointment must also be approved by the members at a general meeting convened within three months of the Board's recommendation.",
      citations: [cite("s.139(8)"), cite("Rule 4(2)", AUDIT_RULES)],
      severity: "high"
    },
    {
      key: "casual-vacancy-member-approval",
      formCode: null,
      days: 90,
      source: "governance",
      title: "Obtain members' approval for the casual-vacancy appointment",
      description:
        "Where the casual vacancy arose from a resignation, the members must approve the Board's appointment at a general meeting held within three months of the Board's recommendation.",
      citations: [cite("s.139(8)(i) proviso")],
      severity: "high"
    }
  ],

  "auditor-resigned": [
    {
      key: "adt-3",
      formCode: "ADT-3",
      days: 30,
      title: "File ADT-3 — auditor's notice of resignation",
      description:
        "The resigning auditor files ADT-3 with the Registrar within thirty days, stating the reasons and other facts relevant to the resignation. The duty and the penalty under s.140(3) sit on the auditor, not the company.",
      citations: [cite("s.140(2)"), cite("Rule 8", AUDIT_RULES)],
      severity: "medium"
    }
  ],

  "share-allotment": [
    {
      key: "pas-3",
      formCode: "PAS-3",
      days: 30,
      title: "File PAS-3 — return of allotment",
      description:
        "Files the complete list of allottees with their particulars and the consideration received. Share certificates must separately be delivered within two months of allotment under s.56(4)(b).",
      citations: [cite("s.39(4)"), cite("Rule 12", PAS_RULES)],
      severity: "high"
    },
    {
      key: "share-certificates",
      formCode: null,
      days: 60,
      source: "governance",
      title: "Issue share certificates to the allottees",
      description: "Certificates must be delivered within two months of the date of allotment, with stamp duty paid at the State rate.",
      citations: [cite("s.56(4)(b)")],
      severity: "medium"
    }
  ],

  "authorised-capital-increase": [
    {
      key: "sh-7",
      formCode: "SH-7",
      days: 30,
      title: "File SH-7 — notice of increase in authorised share capital",
      description:
        "Files the alteration of the capital clause of the memorandum, with the ordinary resolution and the altered memorandum. Stamp duty and the differential MCA fee on the increased capital are paid with this form.",
      citations: [cite("s.64(1)")],
      severity: "high"
    },
    {
      key: "mgt-14-capital",
      formCode: "MGT-14",
      days: 30,
      title: "File MGT-14 — resolution altering the capital clause",
      description:
        "Where the alteration required a special resolution, or where the articles were altered alongside, MGT-14 is filed within thirty days of passing.",
      citations: [cite("s.117(1) and s.117(3)(a)")],
      severity: "medium"
    }
  ],

  "charge-created": [
    {
      key: "chg-1",
      formCode: "CHG-1",
      days: 30,
      title: "File CHG-1 — registration of charge",
      description:
        "Thirty days at normal fee. Registration is still possible up to sixty days on additional fee, and up to one hundred and twenty days on additional fee plus an ad valorem fee. Beyond one hundred and twenty days the Registrar cannot register the charge at all and condonation must be sought from the Central Government under s.87 in Form CHG-8. An unregistered charge is void against the liquidator and other creditors under s.77(3).",
      citations: [cite("s.77(1)"), cite("Rule 3", CHARGE_RULES)],
      severity: "critical"
    }
  ],

  "charge-modified": [
    {
      key: "chg-1",
      formCode: "CHG-1",
      days: 30,
      title: "File CHG-1 — modification of charge",
      description: "A modification of a registered charge follows the same thirty-day period and the same outer limits as a creation.",
      citations: [cite("s.79"), cite("Rule 3", CHARGE_RULES)],
      severity: "critical"
    }
  ],

  "charge-satisfied": [
    {
      key: "chg-4",
      formCode: "CHG-4",
      days: 30,
      title: "File CHG-4 — satisfaction of charge",
      description:
        "Thirty days from payment or satisfaction in full, extendable to three hundred days on additional fee. Beyond that, condonation under s.87 is required. Leaving a satisfied charge on the register is a standard due-diligence finding.",
      citations: [cite("s.82(1)"), cite("Rule 8", CHARGE_RULES)],
      severity: "high"
    }
  ],

  "special-resolution-passed": [
    {
      key: "mgt-14",
      formCode: "MGT-14",
      days: 30,
      title: "File MGT-14 — special resolution",
      description:
        "Every special resolution is filed within thirty days of being passed, with the explanatory statement under s.102 and the altered document where the resolution alters the memorandum or articles.",
      citations: [cite("s.117(1) and s.117(3)(a)"), cite("Rule 24", MGT_RULES)],
      severity: "high"
    }
  ],

  "board-resolution-s179-passed": [
    {
      key: "mgt-14",
      formCode: "MGT-14",
      days: 30,
      title: "File MGT-14 — board resolution under s.179(3)",
      description:
        "Board resolutions on the matters listed in s.179(3) and Rule 8 are filed within thirty days. A private company is exempt from filing these by the notification dated 5 June 2015, so this obligation is raised only for a public company or an OPC.",
      citations: [cite("s.117(1) and s.179(3)"), cite("Notification dated 5 June 2015 (exemption for private companies)", "Ministry of Corporate Affairs")],
      severity: "medium",
      appliesTo: isNotPrivate
    }
  ],

  "sbo-declaration-received": [
    {
      key: "ben-2",
      formCode: "BEN-2",
      days: 30,
      title: "File BEN-2 — return of significant beneficial owners",
      description:
        "Filed within thirty days of receiving a BEN-1 declaration from a significant beneficial owner. The particulars must also be entered in the BEN-3 register of significant beneficial owners.",
      citations: [cite("s.90(4)"), cite("Rule 4", SBO_RULES)],
      severity: "high"
    }
  ],

  "beneficial-interest-declared": [
    {
      key: "mgt-6",
      formCode: "MGT-6",
      days: 30,
      title: "File MGT-6 — declaration of beneficial interest in shares",
      description:
        "Filed within thirty days of receiving a declaration in MGT-4 from the registered owner or MGT-5 from the beneficial owner. The register of members must note the declaration.",
      citations: [cite("s.89(6)"), cite("Rule 9", MGT_RULES)],
      severity: "medium"
    }
  ],

  "registered-office-changed": [
    {
      key: "inc-22",
      formCode: "INC-22",
      days: 30,
      title: "File INC-22 — change of registered office",
      description:
        "Filed within thirty days of the change. A shift outside the local limits needs a special resolution; a shift from the jurisdiction of one Registrar to another within the same State needs Regional Director approval in INC-23; a shift to another State needs an alteration of the memorandum and Regional Director approval.",
      citations: [cite("s.12(4)"), cite("Rule 27", INCORPORATION_RULES)],
      severity: "high"
    }
  ],

  "agm-held": [
    {
      key: "agm-minutes",
      formCode: null,
      days: 30,
      source: "governance",
      title: "Enter and sign the minutes of the annual general meeting",
      description:
        "Minutes of every general meeting must be prepared, signed and entered in the minutes book within thirty days of the conclusion of the meeting. The annual filings themselves are raised by the annual calendar, which now runs from this actual AGM date.",
      citations: [cite("s.118(1)")],
      severity: "medium"
    }
  ],

  "annual-accounts-adopted": [
    {
      key: "accounts-adopted",
      formCode: null,
      days: 30,
      source: "governance",
      title: "File the adopted accounts",
      description:
        "Where financial statements are adopted at an adjourned AGM, AOC-4 runs from the date of the adjourned meeting. Where they are not adopted at all, unadopted statements are filed provisionally within thirty days and the adopted set filed again within thirty days of the adjourned meeting.",
      citations: [cite("s.137(1) first and second provisos")],
      severity: "high"
    }
  ],

  "cost-audit-report-received": [
    {
      key: "cra-4",
      formCode: "CRA-4",
      days: 30,
      title: "File CRA-4 — cost audit report",
      description:
        "Filed within thirty days of receiving the cost audit report from the cost auditor, together with the company's full information and explanation on every reservation or qualification in it.",
      citations: [cite("s.148(6)"), cite("Rule 6(6)", COST_RULES)],
      severity: "medium"
    }
  ],

  "share-capital-received": [
    {
      key: "inc-20a",
      formCode: "INC-20A",
      days: 180,
      title: "File INC-20A — declaration for commencement of business",
      description: "Filed once every subscriber has paid the value of the shares agreed to be taken, and within 180 days of incorporation.",
      citations: [cite("s.10A")],
      severity: "critical"
    }
  ]
};

/** Obligations arising from a single event. */
export function buildEventObligations(company: Company, event: StatutoryEvent): Obligation[] {
  const specs = EVENT_SPECS[event.eventType] ?? [];
  const normalFee = normalFilingFeeInr(company.paidUpCapitalInr);

  return specs
    .filter((spec) => !spec.appliesTo || spec.appliesTo(company))
    .map((spec) => ({
      id: `${company.id}:event:${event.id}:${spec.key}`,
      companyId: company.id,
      source: spec.source ?? "event",
      formCode: spec.formCode,
      guidanceKey: spec.formCode ?? spec.key,
      title: spec.title,
      description: `${spec.description}${event.description ? ` Event on file: ${event.description}` : ""}`,
      citations: spec.citations,
      dueDate: addDays(event.eventDate, spec.days),
      dueDateBasis: `${spec.days} days from the ${humaniseEvent(event.eventType)} on ${event.eventDate}.`,
      severity: spec.severity,
      financialYearEnd: null,
      eventId: event.id,
      normalFeeInr: normalFee
    }));
}

export function buildAllEventObligations(company: Company, events: StatutoryEvent[]): Obligation[] {
  return events
    .filter((e) => e.companyId === company.id)
    .flatMap((e) => buildEventObligations(company, e))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export function humaniseEvent(eventType: StatutoryEventType): string {
  return eventType.replace(/-/g, " ");
}

/**
 * The outer limit beyond which a filing can no longer be made at all and only Central
 * Government condonation will do. Returned separately from the due date because missing
 * an outer limit is a categorically worse problem than paying an additional fee.
 */
export function outerLimitForForm(formCode: string, eventDate: string, company: Company): { date: string; consequence: string } | null {
  const small = assessSmallCompany(company).isSmallCompany || company.companyClass === "opc";
  switch (formCode) {
    case "CHG-1":
    case "CHG-9":
      return {
        date: addDays(eventDate, 120),
        consequence: `Beyond 120 days the Registrar cannot register the charge. Apply for condonation of delay under s.87 in Form CHG-8. Until registered, the charge is void against the liquidator and any other creditor under s.77(3).${small ? " Small company and OPC rates apply to the additional fee." : ""}`
      };
    case "CHG-4":
      return {
        date: addDays(eventDate, 300),
        consequence: "Beyond 300 days the satisfaction cannot be recorded without condonation of delay under s.87 in Form CHG-8."
      };
    case "INC-20A":
      return {
        date: addDays(eventDate, 180),
        consequence:
          "The company cannot commence business or exercise borrowing powers until this is filed, and the Registrar may initiate removal of the name under s.248(1)(d)."
      };
    default:
      return null;
  }
}
