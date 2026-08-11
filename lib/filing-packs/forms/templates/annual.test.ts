import { describe, expect, it } from "vitest";

import { buildComplianceSnapshot } from "@/lib/compliance";
import { getForm } from "@/lib/companies-act/forms";
import { makeCompany, makeEvent, makeMeeting } from "@/lib/companies-act/test-fixtures";
import { buildFilingPack } from "@/lib/filing-packs/build";
import { ANNUAL_TEMPLATES } from "@/lib/filing-packs/forms/templates/annual";
import type { FilingPack } from "@/lib/filing-packs/types";
import type { CompanyContext } from "@/lib/repository";
import type { Director, ObligationStatus } from "@/lib/types";

/* Fixtures in the declarative style of build.test.ts, replicated so no test imports another. */

function makeDirector(partial: Partial<Director> & Pick<Director, "id" | "din" | "name">): Director {
  return {
    companyId: "co-1",
    designation: "director",
    appointmentDate: "2020-04-01",
    cessationDate: null,
    isWoman: false,
    isResidentInIndia: true,
    dscExpiryDate: null,
    lastKycFinancialYearEnd: null,
    ...partial
  };
}

/** A board, an AGM held for FY 2024-25 and the adoption of the accounts at it. */
const directors = [
  makeDirector({ id: "d1", din: "01234567", name: "Ms Asha", lastKycFinancialYearEnd: "2024-03-31" }),
  makeDirector({ id: "d2", din: "07654321", name: "Mr Bhat" })
];
const meetings = [
  makeMeeting({ id: "mtg-agm", meetingType: "agm", meetingDate: "2025-09-25", noticeDate: "2025-09-01" }),
  makeMeeting({ id: "b1", meetingDate: "2024-05-10" }),
  makeMeeting({ id: "b2", meetingDate: "2024-08-12" }),
  makeMeeting({ id: "b3", meetingDate: "2024-11-11" }),
  makeMeeting({ id: "b4", meetingDate: "2025-02-10" })
];
const events = [
  makeEvent({
    id: "evt-adopt",
    eventType: "annual-accounts-adopted",
    eventDate: "2025-09-25",
    description: "Financial statements for FY 2024-25 adopted at the AGM"
  })
];

function contextFrom(obligation: ObligationStatus): CompanyContext {
  const company = makeCompany();
  const snapshot = buildComplianceSnapshot({
    company,
    events,
    meetings,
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
    meetings,
    events,
    filings: [],
    registers: [],
    documents: [],
    playbookProgress: {},
    snapshot: { ...snapshot, statuses: [...snapshot.statuses, obligation] }
  };
}

function annualStatus(formCode: string, dueDate: string): ObligationStatus {
  return {
    id: `ob-${formCode}`,
    companyId: "co-1",
    formCode,
    title: `File ${formCode}`,
    description: `File ${formCode}`,
    source: "annual",
    guidanceKey: formCode,
    citations: [{ provision: "s.92", instrument: "Companies Act, 2013" }],
    dueDate,
    dueDateBasis: "Annual calendar",
    severity: "high",
    financialYearEnd: "2025-03-31",
    eventId: null,
    normalFeeInr: 600,
    state: "upcoming",
    daysRemaining: 20,
    filedDate: null,
    srn: null,
    exposure: null
  };
}

/** Every form with a specialised mapper, and a due date the annual calendar would emit. */
const MAPPED_FORMS: [string, string][] = [
  ["AOC-4", "2025-10-25"],
  ["AOC-4 CFS", "2025-10-25"],
  ["MGT-7", "2025-11-24"],
  ["MGT-7A", "2025-11-24"],
  ["DIR-3 KYC", "2025-09-30"],
  ["DPT-3", "2025-06-30"],
  ["MSME-1", "2025-04-30"]
];

function representativePack(formCode: string, dueDate: string): FilingPack {
  const obligation = annualStatus(formCode, dueDate);
  return buildFilingPack(contextFrom(obligation), obligation);
}

function boundKeys(formCode: string): string[] {
  const template = ANNUAL_TEMPLATES.find((t) => t.formCode === formCode);
  expect(template, `no template for ${formCode}`).toBeTruthy();
  return template!.parts
    .flatMap((p) => p.items)
    .flatMap((item) => (item.kind === "field" ? [item.fieldKey] : []));
}

describe("ANNUAL_TEMPLATES", () => {
  it("names only e-forms that are in the catalogue, spelled exactly as the catalogue spells them", () => {
    for (const template of ANNUAL_TEMPLATES) {
      expect(getForm(template.formCode).code).toBe(template.formCode);
    }
  });

  it("claims each form code once", () => {
    const codes = ANNUAL_TEMPLATES.map((t) => t.formCode);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("binds no field key its mapper does not produce", () => {
    for (const [formCode, dueDate] of MAPPED_FORMS) {
      const keys = new Set(representativePack(formCode, dueDate).fields.map((f) => f.key));
      const bound = boundKeys(formCode);

      expect(bound.length, `${formCode} binds nothing`).toBeGreaterThan(0);
      for (const key of bound) {
        expect(keys.has(key), `${formCode} binds ${key}, which the pack does not carry`).toBe(true);
      }
    }
  });

  it("follows the statutory structure rather than the e-form's own numbering", () => {
    for (const template of ANNUAL_TEMPLATES) {
      expect(template.coarse, template.formCode).toBe(true);
    }
  });
});
