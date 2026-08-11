/**
 * End-to-end sweep over the official-form generation pipeline:
 *
 *   buildAnnualObligations / buildEventObligations (via buildComplianceSnapshot)
 *     → buildFilingPack → buildOfficialForm → officialFormToHtml
 *
 * Six company fixtures exercise the branches the engines and the mappers care about — an
 * OPC, a small company, a public company with subsidiaries (AOC-4 CFS) that also carries
 * every statutory event type, an MSME-flagged company, a CSR-applicable company and a
 * cost-audit-applicable company — each built once "populated" (directors, KMP, meetings,
 * events on file) and once "sparse" (company master only), exactly as build.test.ts,
 * annual.test.ts and event.test.ts construct their fixtures. Helpers are replicated rather
 * than imported, per the convention those files already set: no test imports another.
 *
 * Every obligation the engines actually emit across that matrix is pushed all the way
 * through to HTML and checked for the renderer's two hard invariants — it never throws, and
 * it never prints a value the pack did not supply — plus a drift catch: every template's
 * bound field key must resolve against a real pack the mapper produces, so a mapper renaming
 * a key silently turns a bound line into a portal blank.
 */

import { describe, expect, it } from "vitest";

import { CRORE, formatInr } from "@/lib/companies-act/classification";
import { makeCompany, makeEvent, makeMeeting } from "@/lib/companies-act/test-fixtures";
import { buildComplianceSnapshot } from "@/lib/compliance";
import { buildFilingPack } from "@/lib/filing-packs/build";
import { buildOfficialForm, officialFormToHtml } from "@/lib/filing-packs/forms/render";
import { ANNUAL_TEMPLATES } from "@/lib/filing-packs/forms/templates/annual";
import { EVENT_TEMPLATES } from "@/lib/filing-packs/forms/templates/event";
import type { OfficialFormDocument } from "@/lib/filing-packs/forms/types";
import type { FilingPack } from "@/lib/filing-packs/types";
import type { CompanyContext } from "@/lib/repository";
import type { Company, Director, KeyManagerialPersonnel, Meeting, ObligationStatus, StatutoryEvent } from "@/lib/types";

const FY_END = "2025-03-31";
const AS_OF = "2025-06-01";

/* ------------------------------ fixture helpers ------------------------------ */
/* Replicated in the declarative style of build.test.ts / annual.test.ts / event.test.ts. */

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

function makeKmp(companyId: string): KeyManagerialPersonnel {
  return {
    id: `kmp-${companyId}`,
    companyId,
    name: "Ms Priya CS",
    role: "company-secretary",
    appointmentDate: "2020-01-01",
    cessationDate: null,
    membershipNumber: "A12345"
  };
}

/** Two active directors (one appointed, one an eligible match for the resignation event) and one already ceased. */
function richDirectors(companyId: string): Director[] {
  return [
    makeDirector({
      id: `d1-${companyId}`,
      companyId,
      din: "01234567",
      name: "Ms Asha",
      designation: "additional-director",
      isWoman: true,
      dscExpiryDate: "2027-01-01",
      lastKycFinancialYearEnd: "2024-03-31"
    }),
    makeDirector({
      id: `d2-${companyId}`,
      companyId,
      din: "07654321",
      name: "Mr Bhat",
      designation: "managing-director",
      dscExpiryDate: "2026-06-01"
    }),
    makeDirector({ id: `d3-${companyId}`, companyId, din: "01112223", name: "Mr Ceased", cessationDate: "2025-01-31" })
  ];
}

function richKmp(companyId: string): KeyManagerialPersonnel[] {
  return [makeKmp(companyId)];
}

/** An AGM actually held for FY 2024-25, plus four board meetings inside that financial year. */
function richMeetings(companyId: string): Meeting[] {
  return [
    makeMeeting({
      id: `mtg-agm-${companyId}`,
      companyId,
      meetingType: "agm",
      meetingDate: "2025-09-25",
      noticeDate: "2025-09-01",
      agenda: "Adoption of the financial statements for FY 2024-25"
    }),
    makeMeeting({ id: `mtg-b1-${companyId}`, companyId, meetingDate: "2024-05-10" }),
    makeMeeting({ id: `mtg-b2-${companyId}`, companyId, meetingDate: "2024-08-12" }),
    makeMeeting({ id: `mtg-b3-${companyId}`, companyId, meetingDate: "2024-11-11" }),
    makeMeeting({ id: `mtg-b4-${companyId}`, companyId, meetingDate: "2025-02-10" })
  ];
}

/** One event of every StatutoryEventType defined in event-obligations.ts, fully populated. */
function richEvents(companyId: string): { events: StatutoryEvent[]; byType: Record<string, StatutoryEvent> } {
  const events: StatutoryEvent[] = [
    makeEvent({
      id: `evt-inc-${companyId}`,
      companyId,
      eventType: "incorporation",
      eventDate: "2025-04-01",
      description: "Certificate of incorporation issued",
      referenceId: "CIN-ISSUED"
    }),
    makeEvent({
      id: `evt-dirapp-${companyId}`,
      companyId,
      eventType: "director-appointed",
      eventDate: "2025-05-01",
      description: "Ms Asha appointed as an additional director",
      referenceId: "01234567"
    }),
    makeEvent({
      id: `evt-dirres-${companyId}`,
      companyId,
      eventType: "director-resigned",
      eventDate: "2025-05-10",
      description: "Mr Bhat resigned as a director",
      referenceId: "07654321"
    }),
    makeEvent({
      id: `evt-kmpapp-${companyId}`,
      companyId,
      eventType: "kmp-appointed",
      eventDate: "2025-05-12",
      description: "Ms Priya CS appointed as Company Secretary",
      referenceId: "kmp-cs"
    }),
    makeEvent({
      id: `evt-kmpres-${companyId}`,
      companyId,
      eventType: "kmp-resigned",
      eventDate: "2025-05-14",
      description: "Mr Rao ceased as Chief Financial Officer",
      referenceId: "kmp-cfo"
    }),
    makeEvent({
      id: `evt-auditapp-${companyId}`,
      companyId,
      eventType: "auditor-appointed",
      eventDate: "2025-09-25",
      description: "M/s Rao & Associates appointed as statutory auditor for five years",
      referenceId: "FRN 001234S"
    }),
    makeEvent({
      id: `evt-auditcv-${companyId}`,
      companyId,
      eventType: "auditor-casual-vacancy",
      eventDate: "2025-06-05",
      description: "M/s Mehta & Co appointed to fill a casual vacancy",
      referenceId: "FRN 005678S"
    }),
    makeEvent({
      id: `evt-auditres-${companyId}`,
      companyId,
      eventType: "auditor-resigned",
      eventDate: "2025-06-10",
      description: "M/s Rao & Associates resigned as statutory auditor",
      referenceId: "FRN 001234S"
    }),
    makeEvent({
      id: `evt-allot-${companyId}`,
      companyId,
      eventType: "share-allotment",
      eventDate: "2025-05-20",
      description: "50,000 equity shares of ₹10 each allotted on a preferential basis",
      amountInr: 5_00_000
    }),
    makeEvent({
      id: `evt-capinc-${companyId}`,
      companyId,
      eventType: "authorised-capital-increase",
      eventDate: "2025-05-25",
      description: "Authorised share capital increased to ₹5 crore"
    }),
    makeEvent({
      id: `evt-chgc-${companyId}`,
      companyId,
      eventType: "charge-created",
      eventDate: "2025-05-02",
      description: "First charge on the plant and machinery at the Pune works",
      amountInr: 2_50_00_000,
      referenceId: "CHG-2025-01"
    }),
    makeEvent({
      id: `evt-chgm-${companyId}`,
      companyId,
      eventType: "charge-modified",
      eventDate: "2025-05-03",
      description: "Modification of the charge on the plant and machinery",
      amountInr: 3_00_00_000,
      referenceId: "CHG-2025-01"
    }),
    makeEvent({
      id: `evt-chgs-${companyId}`,
      companyId,
      eventType: "charge-satisfied",
      eventDate: "2025-05-15",
      description: "Term loan repaid in full and the charge satisfied",
      amountInr: 2_50_00_000,
      referenceId: "CHG-2025-01"
    }),
    makeEvent({
      id: `evt-sr-${companyId}`,
      companyId,
      eventType: "special-resolution-passed",
      eventDate: "2025-05-05",
      description: "Special resolution altering the articles of association",
      referenceId: "EGM-2025-01"
    }),
    makeEvent({
      id: `evt-s179-${companyId}`,
      companyId,
      eventType: "board-resolution-s179-passed",
      eventDate: "2025-05-06",
      description: "Board resolution to borrow beyond paid-up capital and free reserves",
      referenceId: "BM-2025-04"
    }),
    makeEvent({
      id: `evt-sbo-${companyId}`,
      companyId,
      eventType: "sbo-declaration-received",
      eventDate: "2025-05-07",
      description: "BEN-1 declaration received from Mr Significant Owner"
    }),
    makeEvent({
      id: `evt-ben-${companyId}`,
      companyId,
      eventType: "beneficial-interest-declared",
      eventDate: "2025-05-08",
      description: "MGT-4 declaration received from the registered owner"
    }),
    makeEvent({
      id: `evt-roc-${companyId}`,
      companyId,
      eventType: "registered-office-changed",
      eventDate: "2025-05-09",
      description: "Registered office shifted within the same city"
    }),
    makeEvent({
      id: `evt-agmheld-${companyId}`,
      companyId,
      eventType: "agm-held",
      eventDate: "2025-09-25",
      description: "AGM held and concluded"
    }),
    makeEvent({
      id: `evt-adopted-${companyId}`,
      companyId,
      eventType: "annual-accounts-adopted",
      eventDate: "2025-09-25",
      description: "Financial statements for FY 2024-25 adopted at the AGM"
    }),
    makeEvent({
      id: `evt-cra4-${companyId}`,
      companyId,
      eventType: "cost-audit-report-received",
      eventDate: "2025-06-15",
      description: "Cost audit report received from the cost auditor"
    }),
    makeEvent({
      id: `evt-shcap-${companyId}`,
      companyId,
      eventType: "share-capital-received",
      eventDate: "2025-04-20",
      description: "Subscription money received from all subscribers"
    })
  ];
  const byType: Record<string, StatutoryEvent> = {};
  for (const e of events) byType[e.eventType] = e;
  return { events, byType };
}

/* ------------------------------ company fixtures ------------------------------ */

const opcCompany = makeCompany({ id: "co-opc", cin: "U74999MH2019OPC000001", companyClass: "opc" });
const smallCompany = makeCompany({ id: "co-small", cin: "U74999MH2019PTC000002" });
const publicCompany = makeCompany({
  id: "co-public",
  cin: "U74999MH2019PLC000003",
  companyClass: "public",
  listingStatus: "unlisted",
  isHoldingCompany: true,
  paidUpCapitalInr: 15 * CRORE,
  turnoverInr: 60 * CRORE,
  netWorthInr: 40 * CRORE
});
const msmeCompany = makeCompany({ id: "co-msme", cin: "U74999MH2019PTC000004", hasMsmeDuesBeyond45Days: true });
const csrCompany = makeCompany({
  id: "co-csr",
  cin: "U74999MH2019PTC000005",
  netProfitInr: 6 * CRORE,
  netWorthInr: 30 * CRORE,
  turnoverInr: 20 * CRORE
});
const costAuditCompany = makeCompany({
  id: "co-cost",
  cin: "U74999MH2019PTC000006",
  costRecordsSector: "regulated",
  turnoverInr: 40 * CRORE
});

const publicEventFixtures = richEvents(publicCompany.id);

/** OPC, small company, public+subsidiaries+every event, MSME-flagged, CSR-applicable, cost-audit-applicable. */
const FIXTURES: { label: string; company: Company; events: StatutoryEvent[] }[] = [
  { label: "One Person Company", company: opcCompany, events: [] },
  { label: "small private company", company: smallCompany, events: [] },
  {
    label: "public company with subsidiaries and every statutory event",
    company: publicCompany,
    events: publicEventFixtures.events
  },
  { label: "MSME-flagged company", company: msmeCompany, events: [] },
  { label: "CSR-applicable company", company: csrCompany, events: [] },
  { label: "cost-audit-applicable company", company: costAuditCompany, events: [] }
];

/* ------------------------------ context builders ------------------------------ */

function populatedContext(company: Company, events: StatutoryEvent[]): CompanyContext {
  const meetings = company.companyClass === "opc" ? [] : richMeetings(company.id);
  const directors = richDirectors(company.id);
  const kmp = richKmp(company.id);
  const snapshot = buildComplianceSnapshot({
    company,
    events,
    meetings,
    filings: [],
    registers: [],
    directors,
    financialYearEnds: [FY_END],
    asOf: AS_OF
  });
  return {
    company,
    directors,
    kmp,
    meetings,
    events,
    filings: [],
    registers: [],
    documents: [],
    playbookProgress: {},
    snapshot
  };
}

/** Company master only — no directors, no meetings, no events on file. */
function sparseContext(company: Company): CompanyContext {
  const snapshot = buildComplianceSnapshot({
    company,
    events: [],
    meetings: [],
    filings: [],
    registers: [],
    directors: [],
    financialYearEnds: [FY_END],
    asOf: AS_OF
  });
  return {
    company,
    directors: [],
    kmp: [],
    meetings: [],
    events: [],
    filings: [],
    registers: [],
    documents: [],
    playbookProgress: {},
    snapshot
  };
}

const populated = FIXTURES.map((f) => ({ label: f.label, context: populatedContext(f.company, f.events) }));
const sparse = FIXTURES.map((f) => ({ label: f.label, context: sparseContext(f.company) }));

/* ------------------------------ shared assertions ------------------------------ */

/**
 * The renderer's hard rule: every non-null line value must be traceable to the pack — a
 * field value, an attachment status, a signatory name, or a formatted fee figure. Mirrors
 * the "never emits a value the pack did not supply" check in render.test.ts.
 */
function assertNoInvention(pack: FilingPack, doc: OfficialFormDocument): void {
  const allowed = new Set<string>([
    ...pack.fields.filter((f) => f.value !== null).map((f) => String(f.value)),
    ...pack.attachments.map((a) => a.status),
    ...pack.signatories.map((s) => s.name),
    formatInr(pack.fee.normalFeeInr),
    formatInr(pack.fee.additionalFeeInr),
    formatInr(pack.fee.companyPenaltyInr),
    formatInr(pack.fee.officerPenaltyInr),
    pack.fee.feeBasis
  ]);

  for (const part of doc.parts) {
    for (const line of part.lines) {
      if (line.value === null) continue;
      expect(
        allowed.has(line.value),
        `${pack.formCode} — ${part.title} ${line.number} ${line.label} = "${line.value}"`
      ).toBe(true);
    }
  }
}

/* ------------------------------ 1, 2, 4: the full sweep ------------------------------ */

for (const { label, context } of populated) {
  describe(`official-form pipeline — ${label} (populated)`, () => {
    const statuses = context.snapshot.statuses.filter((s) => s.formCode);

    it("produces at least one filing obligation with an e-form", () => {
      expect(statuses.length).toBeGreaterThan(0);
    });

    for (const status of statuses) {
      it(`${status.formCode} (${status.id}) resolves a template, renders and invents nothing`, () => {
        const pack = buildFilingPack(context, status);
        const doc = buildOfficialForm(pack);
        expect(doc.formCode).toBe(pack.formCode);
        expect(doc.parts.length).toBeGreaterThan(0);
        assertNoInvention(pack, doc);
      });
    }

    it("renders one HTML export carrying the disclaimer, with N-1 page breaks for N documents", () => {
      const docs = statuses.map((s) => buildOfficialForm(buildFilingPack(context, s)));
      const html = officialFormToHtml(docs, { title: `${label} — filing pack` });
      expect(html).toContain("NOT the MCA e-form");
      const breaks = html.match(/page-break-before/g);
      expect(breaks ? breaks.length : 0).toBe(docs.length - 1);
    });
  });
}

/* ------------------------------ 3: sparse-context needs-input ------------------------------ */

for (const { label, context } of sparse) {
  describe(`official-form pipeline — ${label} (sparse)`, () => {
    const statuses = context.snapshot.statuses.filter((s) => s.formCode);

    it("produces at least one needs-input document, every flagged line traced to the pack", () => {
      expect(statuses.length).toBeGreaterThan(0);
      const docs = statuses.map((s) => ({ pack: buildFilingPack(context, s), doc: buildOfficialForm(buildFilingPack(context, s)) }));
      const needsInput = docs.filter((d) => d.doc.status === "needs-input");
      expect(needsInput.length, `no needs-input document for ${label} with an empty company file`).toBeGreaterThan(0);

      for (const { pack, doc } of docs) {
        const flaggedCount = doc.parts.flatMap((p) => p.lines).filter((l) => l.flagged).length;
        if (doc.status === "needs-input") {
          expect(flaggedCount, `${pack.formCode}`).toBeGreaterThan(0);
        }
        assertNoInvention(pack, doc);
      }
    });

    it("renders one HTML export carrying the disclaimer, with N-1 page breaks for N documents", () => {
      const docs = statuses.map((s) => buildOfficialForm(buildFilingPack(context, s)));
      const html = officialFormToHtml(docs, { title: `${label} — filing pack (sparse)` });
      expect(html).toContain("NOT the MCA e-form");
      const breaks = html.match(/page-break-before/g);
      expect(breaks ? breaks.length : 0).toBe(docs.length - 1);
    });
  });
}

/* ------------------------------ 6: coverage completeness ------------------------------ */

const REQUIRED_FORM_CODES = [
  "AOC-4",
  "AOC-4 CFS",
  "MGT-7",
  "MGT-7A",
  "DIR-3 KYC",
  "DPT-3",
  "MSME-1",
  "ADT-1",
  "DIR-12",
  "MGT-14",
  "CHG-1",
  "CHG-4",
  "PAS-3"
];

describe("coverage completeness", () => {
  it("emits every form code the sweep must never silently drop", () => {
    const emitted = new Set<string>();
    for (const { context } of [...populated, ...sparse]) {
      for (const s of context.snapshot.statuses) {
        if (s.formCode) emitted.add(s.formCode);
      }
    }
    for (const code of REQUIRED_FORM_CODES) {
      expect(emitted.has(code), `${code} missing from the fixture matrix`).toBe(true);
    }
  });
});

/* ------------------------------ 5: drift catch ------------------------------ */
/*
 * One fully-populated context (the public company, carrying every event type) builds a
 * representative pack for every template's own form code — regardless of whether this
 * particular company would ever trigger that filing itself — exactly as annual.test.ts and
 * event.test.ts do for their narrower MAPPED_FORMS lists. Every bound field key must resolve
 * against that pack's own fields, whether the routing in build.ts picks a specialised mapper
 * or falls back to the generic one.
 */

const driftContext = populatedContext(publicCompany, publicEventFixtures.events);

function annualStatus(formCode: string, dueDate: string): ObligationStatus {
  return {
    id: `ob-drift-${formCode}`,
    companyId: publicCompany.id,
    source: "annual",
    formCode,
    guidanceKey: formCode,
    title: `File ${formCode}`,
    description: `File ${formCode}`,
    citations: [{ provision: "s.92", instrument: "Companies Act, 2013" }],
    dueDate,
    dueDateBasis: "Annual calendar",
    severity: "high",
    financialYearEnd: FY_END,
    eventId: null,
    normalFeeInr: 600,
    state: "upcoming",
    daysRemaining: 20,
    filedDate: null,
    srn: null,
    exposure: null
  };
}

function eventStatus(formCode: string, eventId: string): ObligationStatus {
  return {
    id: `ob-drift-${formCode.toLowerCase().replace(/\s+/g, "-")}`,
    companyId: publicCompany.id,
    source: "event",
    formCode,
    guidanceKey: formCode,
    title: `File ${formCode}`,
    description: `File ${formCode}`,
    citations: [{ provision: "s.403", instrument: "Companies Act, 2013" }],
    dueDate: "2025-06-15",
    dueDateBasis: "Thirty days from the event",
    severity: "high",
    financialYearEnd: null,
    eventId,
    normalFeeInr: 600,
    state: "upcoming",
    daysRemaining: 20,
    filedDate: null,
    srn: null,
    exposure: null
  };
}

/** A due date the annual calendar would plausibly emit, for each annual-template form code. */
const ANNUAL_DUE_DATES: Record<string, string> = {
  "AOC-4": "2025-10-25",
  "AOC-4 CFS": "2025-10-25",
  "MGT-7": "2025-11-24",
  "MGT-7A": "2025-11-24",
  "DIR-3 KYC": "2025-09-30",
  "DPT-3": "2025-06-30",
  "MSME-1": "2025-04-30",
  "PAS-6": "2025-05-30",
  "CRA-2": "2025-09-27",
  "CSR-2": "2025-10-25"
};

/** The representative event each event-template form code is tied to. */
const EVENT_IDS: Record<string, string> = {
  "ADT-1": publicEventFixtures.byType["auditor-appointed"].id,
  "ADT-3": publicEventFixtures.byType["auditor-resigned"].id,
  "DIR-12": publicEventFixtures.byType["director-appointed"].id,
  "DIR-11": publicEventFixtures.byType["director-resigned"].id,
  "MR-1": publicEventFixtures.byType["kmp-appointed"].id,
  "MGT-14": publicEventFixtures.byType["special-resolution-passed"].id,
  "MGT-6": publicEventFixtures.byType["beneficial-interest-declared"].id,
  "BEN-2": publicEventFixtures.byType["sbo-declaration-received"].id,
  "PAS-3": publicEventFixtures.byType["share-allotment"].id,
  "SH-7": publicEventFixtures.byType["authorised-capital-increase"].id,
  "CHG-1": publicEventFixtures.byType["charge-created"].id,
  // No engine ever emits CHG-9 (only charge-created/charge-modified produce CHG-1), but the
  // template exists and build.ts routes it to the same mapper as CHG-1 — a synthetic
  // obligation is the only way to exercise it.
  "CHG-9": publicEventFixtures.byType["charge-created"].id,
  "CHG-4": publicEventFixtures.byType["charge-satisfied"].id,
  "INC-20A": publicEventFixtures.byType["incorporation"].id,
  "INC-22": publicEventFixtures.byType["registered-office-changed"].id,
  "CRA-4": publicEventFixtures.byType["cost-audit-report-received"].id
};

function boundKeys(template: (typeof ANNUAL_TEMPLATES)[number]): string[] {
  return template.parts.flatMap((p) => p.items.filter((i) => i.kind === "field").map((i) => i.fieldKey));
}

describe("drift catch — every template field key binds to a real pack field", () => {
  it.each(ANNUAL_TEMPLATES)("$formCode", (template) => {
    const dueDate = ANNUAL_DUE_DATES[template.formCode];
    expect(dueDate, `no representative due date fixture for ${template.formCode}`).toBeTruthy();

    const pack = buildFilingPack(driftContext, annualStatus(template.formCode, dueDate));
    const packKeys = new Set(pack.fields.map((f) => f.key));
    for (const key of boundKeys(template)) {
      expect(packKeys.has(key), `${template.formCode} → ${key}`).toBe(true);
    }
  });

  it.each(EVENT_TEMPLATES)("$formCode", (template) => {
    const eventId = EVENT_IDS[template.formCode];
    expect(eventId, `no representative event fixture for ${template.formCode}`).toBeTruthy();

    const pack = buildFilingPack(driftContext, eventStatus(template.formCode, eventId));
    const packKeys = new Set(pack.fields.map((f) => f.key));
    for (const key of boundKeys(template)) {
      expect(packKeys.has(key), `${template.formCode} → ${key}`).toBe(true);
    }
  });
});
