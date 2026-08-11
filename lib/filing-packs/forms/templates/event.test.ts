import { describe, expect, it } from "vitest";

import { FORM_CATALOGUE } from "@/lib/companies-act/forms";
import { makeCompany, makeEvent } from "@/lib/companies-act/test-fixtures";
import { buildComplianceSnapshot } from "@/lib/compliance";
import { buildFilingPack } from "@/lib/filing-packs/build";
import { EVENT_TEMPLATES } from "@/lib/filing-packs/forms/templates/event";
import type { FormTemplate } from "@/lib/filing-packs/forms/types";
import type { FilingPack } from "@/lib/filing-packs/types";
import type { CompanyContext } from "@/lib/repository";
import type { Director, ObligationStatus, StatutoryEvent } from "@/lib/types";

const company = makeCompany();

/** The director the DIR-12 / DIR-11 mapper matches on, by DIN carried as the reference. */
function makeDirector(partial: Partial<Director> = {}): Director {
  return {
    id: "d1",
    companyId: company.id,
    din: "01234567",
    name: "Ms Asha",
    designation: "director",
    appointmentDate: "2025-05-01",
    cessationDate: null,
    isWoman: true,
    isResidentInIndia: true,
    dscExpiryDate: null,
    lastKycFinancialYearEnd: null,
    ...partial
  };
}

/** The obligation the pack is built for, with the event that triggered it linked. */
function eventStatus(formCode: string, event: StatutoryEvent): ObligationStatus {
  return {
    id: `ob-${formCode.toLowerCase()}`,
    companyId: company.id,
    source: "event",
    formCode,
    guidanceKey: formCode,
    title: `File ${formCode}`,
    description: `File ${formCode} for the event on ${event.eventDate}`,
    citations: [{ provision: "s.403", instrument: "Companies Act, 2013" }],
    dueDate: "2025-05-31",
    dueDateBasis: "Thirty days from the event",
    severity: "high",
    financialYearEnd: null,
    eventId: event.id,
    normalFeeInr: 600,
    state: "upcoming",
    daysRemaining: 20,
    filedDate: null,
    srn: null,
    exposure: null
  };
}

function contextFrom(event: StatutoryEvent, obligation: ObligationStatus, directors: Director[]): CompanyContext {
  const snapshot = buildComplianceSnapshot({
    company,
    events: [event],
    meetings: [],
    filings: [],
    registers: [],
    directors,
    financialYearEnds: ["2025-03-31"],
    asOf: "2025-06-01"
  });

  return {
    company,
    directors,
    kmp: [],
    meetings: [],
    events: [event],
    filings: [],
    registers: [],
    documents: [],
    playbookProgress: {},
    snapshot: { ...snapshot, statuses: [...snapshot.statuses, obligation] }
  };
}

function packFor(formCode: string, event: StatutoryEvent, directors: Director[] = []): FilingPack {
  const obligation = eventStatus(formCode, event);
  return buildFilingPack(contextFrom(event, obligation, directors), obligation);
}

function templateFor(formCode: string): FormTemplate {
  const template = EVENT_TEMPLATES.find((t) => t.formCode === formCode);
  if (!template) throw new Error(`No event template for ${formCode}`);
  return template;
}

function boundKeys(template: FormTemplate): string[] {
  return template.parts.flatMap((p) => p.items.filter((i) => i.kind === "field").map((i) => i.fieldKey));
}

/** One representative event per form that has a specialised mapper. */
const MAPPED_FORMS: { formCode: string; event: StatutoryEvent; directors?: Director[] }[] = [
  {
    formCode: "ADT-1",
    event: makeEvent({
      id: "evt-adt1",
      eventType: "auditor-appointed",
      eventDate: "2025-09-25",
      description: "M/s Rao & Associates appointed as statutory auditor",
      referenceId: "FRN 001234S"
    })
  },
  {
    formCode: "DIR-12",
    event: makeEvent({
      id: "evt-dir12",
      eventType: "director-appointed",
      eventDate: "2025-05-01",
      description: "Ms Asha appointed as an additional director",
      referenceId: "01234567"
    }),
    directors: [makeDirector()]
  },
  {
    formCode: "DIR-11",
    event: makeEvent({
      id: "evt-dir11",
      eventType: "director-resigned",
      eventDate: "2025-05-10",
      description: "Ms Asha resigned as a director",
      referenceId: "01234567"
    }),
    directors: [makeDirector({ cessationDate: "2025-05-10" })]
  },
  {
    formCode: "MGT-14",
    event: makeEvent({
      id: "evt-mgt14",
      eventType: "special-resolution-passed",
      eventDate: "2025-05-05",
      description: "Special resolution altering the articles of association",
      referenceId: "EGM-2025-01"
    })
  },
  {
    formCode: "PAS-3",
    event: makeEvent({
      id: "evt-pas3",
      eventType: "share-allotment",
      eventDate: "2025-05-20",
      description: "50,000 equity shares of ₹10 each allotted on a preferential basis",
      amountInr: 5_00_000
    })
  },
  {
    formCode: "CHG-1",
    event: makeEvent({
      id: "evt-chg1",
      eventType: "charge-created",
      eventDate: "2025-05-02",
      description: "First charge on the plant and machinery at the Pune works",
      amountInr: 2_50_00_000,
      referenceId: "CHG-2025-01"
    })
  },
  {
    formCode: "CHG-9",
    event: makeEvent({
      id: "evt-chg9",
      eventType: "charge-created",
      eventDate: "2025-05-02",
      description: "Charge securing 1,000 non-convertible debentures of ₹1,00,000 each",
      amountInr: 10_00_00_000,
      referenceId: "CHG-2025-02"
    })
  },
  {
    formCode: "CHG-4",
    event: makeEvent({
      id: "evt-chg4",
      eventType: "charge-satisfied",
      eventDate: "2025-05-15",
      description: "Term loan repaid in full and the charge satisfied",
      amountInr: 2_50_00_000,
      referenceId: "CHG-2025-01"
    })
  }
];

describe("EVENT_TEMPLATES", () => {
  it("names only e-forms that exist in the catalogue", () => {
    for (const template of EVENT_TEMPLATES) {
      expect(FORM_CATALOGUE[template.formCode], template.formCode).toBeTruthy();
    }
  });

  it("claims each form code exactly once", () => {
    const codes = EVENT_TEMPLATES.map((t) => t.formCode);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("follows the statutory structure rather than the e-form's own numbering", () => {
    for (const template of EVENT_TEMPLATES) {
      expect(template.coarse, template.formCode).toBe(true);
      expect(template.parts.map((p) => p.number)).toEqual(template.parts.map((_, i) => String(i + 1)));
    }
  });

  /* Key drift: a mapper renaming a field would otherwise turn a bound line into a blank. */
  it.each(MAPPED_FORMS)("binds only field keys the $formCode pack carries", ({ formCode, event, directors }) => {
    const pack = packFor(formCode, event, directors);
    const packKeys = pack.fields.map((f) => f.key);

    for (const key of boundKeys(templateFor(formCode))) {
      expect(packKeys, `${formCode} → ${key}`).toContain(key);
    }
  });

  it("surfaces the 120-day outer limit on the CHG-1 replica", () => {
    expect(boundKeys(templateFor("CHG-1"))).toContain("chg.outerLimitNote");
  });
});
