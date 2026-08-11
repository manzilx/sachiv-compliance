import { describe, expect, it } from "vitest";

import { buildEventObligations } from "@/lib/companies-act/event-obligations";
import { makeCompany, makeEvent, makeMeeting } from "@/lib/companies-act/test-fixtures";
import { buildFilingPack } from "@/lib/filing-packs/build";
import { packToMarkdown } from "@/lib/filing-packs/export";
import type { FilingPack } from "@/lib/filing-packs/types";
import { buildComplianceSnapshot } from "@/lib/compliance";
import type { CompanyContext } from "@/lib/repository";
import type { Director, ObligationStatus } from "@/lib/types";

function contextFrom(overrides: {
  company?: ReturnType<typeof makeCompany>;
  events?: ReturnType<typeof makeEvent>[];
  meetings?: ReturnType<typeof makeMeeting>[];
  directors?: Director[];
  obligation: ObligationStatus;
}): CompanyContext {
  const company = overrides.company ?? makeCompany();
  const events = overrides.events ?? [];
  const meetings = overrides.meetings ?? [];
  const directors = overrides.directors ?? [];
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

  // Ensure the obligation under test is present even if snapshot rebuild differs
  const statuses = snapshot.statuses.some((s) => s.id === overrides.obligation.id)
    ? snapshot.statuses
    : [...snapshot.statuses, overrides.obligation];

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
    snapshot: { ...snapshot, statuses }
  };
}

function asStatus(
  partial: Partial<ObligationStatus> & Pick<ObligationStatus, "id" | "formCode" | "title" | "dueDate">
): ObligationStatus {
  return {
    companyId: "co-1",
    source: "event",
    guidanceKey: partial.formCode ?? "x",
    description: partial.description ?? partial.title,
    citations: partial.citations ?? [{ provision: "s.170", instrument: "Companies Act, 2013" }],
    dueDateBasis: partial.dueDateBasis ?? "Thirty days from the event",
    severity: partial.severity ?? "high",
    financialYearEnd: null,
    eventId: partial.eventId ?? null,
    normalFeeInr: partial.normalFeeInr ?? 600,
    state: partial.state ?? "upcoming",
    daysRemaining: partial.daysRemaining ?? 20,
    filedDate: null,
    srn: null,
    exposure: partial.exposure ?? null,
    ...partial
  };
}

/** An annual-calendar obligation for FY 2024-25, which the annual mappers key off. */
function annualStatus(
  formCode: string,
  partial: Partial<ObligationStatus> & Pick<ObligationStatus, "id" | "dueDate">
): ObligationStatus {
  return asStatus({
    formCode,
    title: `File ${formCode}`,
    source: "annual",
    guidanceKey: formCode,
    financialYearEnd: "2025-03-31",
    dueDateBasis: "Annual calendar",
    eventId: null,
    ...partial
  });
}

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

function valueOf(pack: FilingPack, key: string): string | number | boolean | null {
  return pack.fields.find((f) => f.key === key)?.value ?? null;
}

/** Every value actually carried by the pack, for the no-invention checks. */
function packValues(pack: FilingPack): (string | number | boolean)[] {
  return pack.fields.map((f) => f.value).filter((v): v is string | number | boolean => v !== null);
}

describe("buildFilingPack", () => {
  it("builds a DIR-12 pack from appointment event + director", () => {
    const company = makeCompany();
    const event = makeEvent({
      id: "evt-dir",
      eventType: "director-appointed",
      eventDate: "2025-05-01",
      description: "Ms Asha appointed as additional director",
      referenceId: "01234567"
    });
    const director: Director = {
      id: "d1",
      companyId: company.id,
      din: "01234567",
      name: "Ms Asha",
      designation: "additional-director",
      appointmentDate: "2025-05-01",
      cessationDate: null,
      isWoman: true,
      isResidentInIndia: true,
      dscExpiryDate: "2027-01-01",
      lastKycFinancialYearEnd: null
    };

    const raw = buildEventObligations(company, event).find((o) => o.formCode === "DIR-12");
    expect(raw).toBeTruthy();

    const obligation = asStatus({
      id: raw!.id,
      formCode: "DIR-12",
      title: raw!.title,
      dueDate: raw!.dueDate,
      dueDateBasis: raw!.dueDateBasis,
      eventId: event.id,
      citations: raw!.citations,
      guidanceKey: "DIR-12",
      description: raw!.description,
      severity: raw!.severity,
      normalFeeInr: raw!.normalFeeInr
    });

    const pack = buildFilingPack(
      contextFrom({ company, events: [event], directors: [director], obligation }),
      obligation
    );

    expect(pack.mapper).toBe("dir-12");
    expect(pack.formCode).toBe("DIR-12");
    const din = pack.fields.find((f) => f.key === "director.din");
    expect(din?.value).toBe("01234567");
    expect(din?.missing).toBe(false);
    expect(pack.company.cin).toBe(company.cin);
    expect(pack.instructions.length).toBeGreaterThan(3);
    expect(packToMarkdown(pack)).toContain("DIR-12");
  });

  it("marks CHG-1 needs-input when amount secured is missing", () => {
    const company = makeCompany();
    const event = makeEvent({
      id: "evt-chg",
      eventType: "charge-created",
      eventDate: "2025-05-01",
      description: "Term loan charge",
      amountInr: null,
      referenceId: null
    });
    const raw = buildEventObligations(company, event).find((o) => o.formCode === "CHG-1")!;
    const obligation = asStatus({
      id: raw.id,
      formCode: "CHG-1",
      title: raw.title,
      dueDate: raw.dueDate,
      dueDateBasis: raw.dueDateBasis,
      eventId: event.id,
      citations: raw.citations,
      guidanceKey: "CHG-1",
      description: raw.description,
      severity: raw.severity,
      normalFeeInr: raw.normalFeeInr
    });

    const pack = buildFilingPack(contextFrom({ company, events: [event], obligation }), obligation);
    expect(pack.mapper).toBe("chg-1");
    expect(pack.status).toBe("needs-input");
    expect(pack.missingFields.some((m) => /amount/i.test(m))).toBe(true);
  });

  it("uses generic mapper for a form with no specialised mapper", () => {
    const obligation = asStatus({
      id: "ob-pas6",
      formCode: "PAS-6",
      title: "File PAS-6 for the half year ended 2025-03-31",
      dueDate: "2025-05-30",
      financialYearEnd: "2025-03-31",
      eventId: null,
      source: "annual",
      guidanceKey: "PAS-6"
    });
    const pack = buildFilingPack(contextFrom({ obligation }), obligation);
    expect(pack.mapper).toBe("generic");
    expect(pack.fields.some((f) => f.key === "company.cin")).toBe(true);
  });

  it("carries late exposure into fee block without recomputing", () => {
    const obligation = asStatus({
      id: "ob-late",
      formCode: "DIR-12",
      title: "DIR-12 late",
      dueDate: "2025-04-01",
      state: "overdue",
      daysRemaining: -40,
      eventId: null,
      exposure: {
        daysLate: 40,
        additionalFeeInr: 3600,
        additionalFeeBasis: "slab test",
        companyPenaltyInr: 50_000,
        officerPenaltyInr: 50_000,
        penaltyBasis: "s.172",
        citations: []
      }
    });
    const pack = buildFilingPack(contextFrom({ obligation }), obligation);
    expect(pack.fee.additionalFeeInr).toBe(3600);
    expect(pack.fee.companyPenaltyInr).toBe(50_000);
    expect(pack.fee.feeBasis).toContain("slab test");
  });
});

/* The AGM actually held for FY 2024-25 — after the year end and inside fifteen months. */
const agmMeeting = makeMeeting({
  id: "mtg-agm",
  meetingType: "agm",
  meetingDate: "2025-09-25",
  noticeDate: "2025-09-01",
  agenda: "Adoption of the financial statements for FY 2024-25"
});

describe("AOC-4 filing pack", () => {
  const adoptionEvent = makeEvent({
    id: "evt-adopt",
    eventType: "annual-accounts-adopted",
    eventDate: "2025-09-25",
    description: "Financial statements for FY 2024-25 adopted at the AGM"
  });

  it("maps the year end, the AGM actually held and the nature of the financial statements", () => {
    const obligation = annualStatus("AOC-4", { id: "ob-aoc4", dueDate: "2025-10-25" });
    const pack = buildFilingPack(
      contextFrom({ obligation, meetings: [agmMeeting], events: [adoptionEvent] }),
      obligation
    );

    expect(pack.mapper).toBe("aoc-4");
    expect(pack.status).toBe("ready");
    expect(valueOf(pack, "aoc4.fyEnd")).toBe("2025-03-31");
    expect(valueOf(pack, "aoc4.agmDate")).toBe("2025-09-25");
    expect(valueOf(pack, "aoc4.natureOfFinancials")).toBe("Standalone");
    expect(valueOf(pack, "aoc4.adoptedAtAgm")).toBe("Yes");
    expect(pack.attachments.filter((a) => a.required).map((a) => a.code)).toEqual([
      "financial-statements",
      "boards-report",
      "auditors-report"
    ]);

    const cfs = annualStatus("AOC-4 CFS", { id: "ob-aoc4-cfs", dueDate: "2025-10-25" });
    const cfsPack = buildFilingPack(
      contextFrom({ obligation: cfs, meetings: [agmMeeting], events: [adoptionEvent] }),
      cfs
    );
    expect(cfsPack.mapper).toBe("aoc-4");
    expect(valueOf(cfsPack, "aoc4.natureOfFinancials")).toBe("Consolidated");
  });

  it("needs input where the year end, the AGM and the adoption are not on file", () => {
    const obligation = annualStatus("AOC-4", { id: "ob-aoc4-sparse", dueDate: "2025-10-25", financialYearEnd: null });
    const pack = buildFilingPack(contextFrom({ obligation }), obligation);

    expect(pack.status).toBe("needs-input");
    expect(pack.missingFields).toContain("Financial year end");
    expect(pack.missingFields).toContain("Date of the annual general meeting");
    expect(pack.missingFields).toContain("Financial statements adopted at the AGM");
  });

  it("never reports a meeting outside the attribution year, or the due date, as the AGM", () => {
    const priorYearAgm = makeMeeting({ id: "mtg-old", meetingType: "agm", meetingDate: "2025-03-15" });
    // The next AGM season (Apr–Jun of the following year) belongs to the NEXT financial
    // year — the engine's agmForYear attributes by year end to year end, and the pack must
    // agree, or the replica claims next year's timely AGM for this year's overdue filing.
    const nextSeasonAgm = makeMeeting({ id: "mtg-next", meetingType: "agm", meetingDate: "2026-05-20" });
    const beyondWindowAgm = makeMeeting({ id: "mtg-late", meetingType: "agm", meetingDate: "2026-08-01" });
    const obligation = annualStatus("AOC-4", { id: "ob-aoc4-window", dueDate: "2025-10-25" });
    const pack = buildFilingPack(
      contextFrom({ obligation, meetings: [priorYearAgm, nextSeasonAgm, beyondWindowAgm] }),
      obligation
    );

    expect(valueOf(pack, "aoc4.agmDate")).toBeNull();
    expect(valueOf(pack, "aoc4.adoptedAtAgm")).toBeNull();
    expect(pack.missingFields).toContain("Date of the annual general meeting");
    expect(packValues(pack)).not.toContain("2025-03-15");
    expect(packValues(pack)).not.toContain("2026-05-20");
    expect(packValues(pack)).not.toContain("2026-08-01");
  });

  it("does not demand an AGM from an OPC, which holds none under s.96(1)", () => {
    const obligation = annualStatus("AOC-4", { id: "ob-aoc4-opc", dueDate: "2025-09-27" });
    const opc = makeCompany({ companyClass: "opc" });
    const pack = buildFilingPack(contextFrom({ company: opc, obligation }), obligation);

    expect(pack.status).toBe("ready");
    expect(valueOf(pack, "aoc4.agmDate")).toBeNull();
    expect(pack.missingFields).not.toContain("Date of the annual general meeting");
    expect(pack.missingFields).not.toContain("Financial statements adopted at the AGM");
  });
});

describe("MGT-7 filing pack", () => {
  const directors = [
    makeDirector({ id: "d1", din: "01234567", name: "Ms Asha" }),
    makeDirector({ id: "d2", din: "07654321", name: "Mr Bhat" }),
    makeDirector({ id: "d3", din: "01112223", name: "Mr Ceased", cessationDate: "2025-01-31" })
  ];
  const boardMeetings = [
    makeMeeting({ id: "b1", meetingDate: "2024-05-10" }),
    makeMeeting({ id: "b2", meetingDate: "2024-08-12" }),
    makeMeeting({ id: "b3", meetingDate: "2024-11-11" }),
    makeMeeting({ id: "b4", meetingDate: "2025-02-10" })
  ];

  it("maps the AGM, the company-master figures and the counts drawn from the board", () => {
    const company = makeCompany();
    const obligation = annualStatus("MGT-7", { id: "ob-mgt7", dueDate: "2025-11-24" });
    const pack = buildFilingPack(
      contextFrom({ company, obligation, directors, meetings: [agmMeeting, ...boardMeetings] }),
      obligation
    );

    expect(pack.mapper).toBe("mgt-7");
    expect(pack.status).toBe("ready");
    expect(valueOf(pack, "mgt7.fyEnd")).toBe("2025-03-31");
    expect(valueOf(pack, "mgt7.agmDate")).toBe("2025-09-25");
    expect(valueOf(pack, "mgt7.agmHeld")).toBe("Yes");
    expect(valueOf(pack, "mgt7.paidUpCapitalInr")).toBe(company.paidUpCapitalInr);
    expect(valueOf(pack, "mgt7.turnoverInr")).toBe(company.turnoverInr);
    expect(valueOf(pack, "mgt7.activeDirectorsCount")).toBe(2);
    expect(valueOf(pack, "mgt7.boardMeetingsCount")).toBe(4);
    expect(valueOf(pack, "mgt7.abridged")).toBe("No");
    expect(pack.attachments.find((a) => a.code === "mgt-8")?.required).toBe(false);
    expect(pack.attachments.find((a) => a.code === "mgt-8")?.hint).toContain("Rule 11(2)");

    const abridged = annualStatus("MGT-7A", { id: "ob-mgt7a", dueDate: "2025-11-24" });
    const abridgedPack = buildFilingPack(
      contextFrom({ company, obligation: abridged, directors, meetings: [agmMeeting, ...boardMeetings] }),
      abridged
    );
    expect(abridgedPack.mapper).toBe("mgt-7");
    expect(valueOf(abridgedPack, "mgt7.abridged")).toBe("Yes");
  });

  it("needs input where no AGM, board or board meetings are on file", () => {
    const obligation = annualStatus("MGT-7", { id: "ob-mgt7-sparse", dueDate: "2025-11-24", financialYearEnd: null });
    const pack = buildFilingPack(contextFrom({ obligation }), obligation);

    expect(pack.status).toBe("needs-input");
    expect(pack.missingFields).toContain("Financial year end");
    expect(pack.missingFields).toContain("Date of the annual general meeting");
    expect(pack.missingFields).toContain("AGM held");
    expect(pack.missingFields).toContain("Directors in office");
    expect(pack.missingFields).toContain("Board meetings held during the financial year");
  });

  it("does not demand an AGM from an OPC's annual return (s.96(1))", () => {
    const abridged = annualStatus("MGT-7A", { id: "ob-mgt7a-opc", dueDate: "2025-11-29" });
    const opc = makeCompany({ companyClass: "opc" });
    const pack = buildFilingPack(
      contextFrom({ company: opc, obligation: abridged, directors, meetings: boardMeetings }),
      abridged
    );

    expect(pack.status).toBe("ready");
    expect(valueOf(pack, "mgt7.agmHeld")).toBe("Not required (OPC, s.96(1))");
    expect(valueOf(pack, "mgt7.agmDate")).toBeNull();
    expect(pack.missingFields).not.toContain("Date of the annual general meeting");
    expect(pack.missingFields).not.toContain("AGM held");
  });

  it("counts only board meetings held within the financial year", () => {
    const obligation = annualStatus("MGT-7", { id: "ob-mgt7-count", dueDate: "2025-11-24" });
    const pack = buildFilingPack(
      contextFrom({
        obligation,
        directors,
        meetings: [
          agmMeeting,
          makeMeeting({ id: "b-prior", meetingDate: "2024-03-20" }),
          makeMeeting({ id: "b-in", meetingDate: "2024-07-01" }),
          makeMeeting({ id: "b-after", meetingDate: "2025-06-15" }),
          makeMeeting({ id: "b-egm", meetingType: "egm", meetingDate: "2024-09-09" })
        ]
      }),
      obligation
    );

    expect(valueOf(pack, "mgt7.boardMeetingsCount")).toBe(1);
    expect(valueOf(pack, "mgt7.activeDirectorsCount")).toBe(2);
  });
});

describe("DIR-3 KYC filing pack", () => {
  const directors = [
    makeDirector({ id: "d1", din: "01234567", name: "Ms Asha", lastKycFinancialYearEnd: "2024-03-31" }),
    makeDirector({ id: "d2", din: "07654321", name: "Mr Bhat" })
  ];

  it("rosters every DIN holder and puts the filing on the directors, not the company", () => {
    const obligation = annualStatus("DIR-3 KYC", { id: "ob-kyc", dueDate: "2025-09-30" });
    const pack = buildFilingPack(contextFrom({ obligation, directors }), obligation);

    expect(pack.mapper).toBe("dir-3-kyc");
    expect(pack.status).toBe("ready");
    expect(valueOf(pack, "kyc.directorsRoster")).toBe(
      "Ms Asha — 01234567 — last KYC FY 2024-03-31; Mr Bhat — 07654321 — last KYC FY never"
    );
    expect(pack.signatories.map((s) => s.name)).toEqual(["Ms Asha", "Mr Bhat"]);
    expect(pack.signatories.every((s) => /files his or her own KYC/.test(s.role))).toBe(true);
    expect(pack.instructions.some((i) => /KYC-WEB/.test(i))).toBe(true);
    expect(pack.instructions.some((i) => /one form per DIN, not one per company/.test(i))).toBe(true);
  });

  it("needs input where no director is on file", () => {
    const obligation = annualStatus("DIR-3 KYC", { id: "ob-kyc-sparse", dueDate: "2025-09-30" });
    const pack = buildFilingPack(contextFrom({ obligation }), obligation);

    expect(pack.status).toBe("needs-input");
    expect(pack.missingFields).toContain("DIN holders to be KYC-verified");
    expect(pack.signatories[0].name).toBe("(not on file)");
  });

  it("reckons the roster as at the 31 March cut-off, not as of today", () => {
    const obligation = annualStatus("DIR-3 KYC", { id: "ob-kyc-ceased", dueDate: "2025-09-30" });
    const pack = buildFilingPack(
      contextFrom({
        obligation,
        directors: [
          ...directors,
          // Ceased before the FY 2024-25 cut-off — off this year's roster.
          makeDirector({ id: "d3", din: "01112223", name: "Mr Ceased", cessationDate: "2025-01-31" }),
          // Held a DIN on 31 March 2025, ceased before the due date — still owes the year's KYC.
          makeDirector({ id: "d4", din: "09998887", name: "Ms Later", cessationDate: "2025-05-10" })
        ]
      }),
      obligation
    );

    const roster = String(valueOf(pack, "kyc.directorsRoster"));
    expect(roster).not.toContain("Mr Ceased");
    expect(roster).not.toContain("01112223");
    expect(roster).toContain("Mr Bhat — 07654321 — last KYC FY never");
    expect(roster).toContain("Ms Later — 09998887");
    expect(pack.signatories.map((s) => s.name)).toContain("Ms Later");
  });
});

describe("ADT-1 filing pack", () => {
  const event = makeEvent({
    id: "evt-adt",
    eventType: "auditor-appointed",
    eventDate: "2025-09-25",
    description: "M/s Rao & Associates appointed as statutory auditor for five years",
    referenceId: "FRN 001234S"
  });

  it("maps the auditor, the appointment date and the nature of the appointment from the event", () => {
    const company = makeCompany();
    const raw = buildEventObligations(company, event).find((o) => o.formCode === "ADT-1")!;
    const obligation = asStatus({
      id: raw.id,
      formCode: "ADT-1",
      title: raw.title,
      dueDate: raw.dueDate,
      dueDateBasis: raw.dueDateBasis,
      eventId: event.id,
      citations: raw.citations,
      guidanceKey: "ADT-1",
      description: raw.description,
      severity: raw.severity,
      normalFeeInr: raw.normalFeeInr
    });

    const pack = buildFilingPack(contextFrom({ company, events: [event], obligation }), obligation);

    expect(pack.mapper).toBe("adt-1");
    expect(pack.status).toBe("ready");
    expect(valueOf(pack, "adt1.auditorName")).toBe(event.description);
    expect(valueOf(pack, "adt1.appointmentDate")).toBe("2025-09-25");
    expect(valueOf(pack, "adt1.natureOfAppointment")).toBe("Appointment at a general meeting (s.139(1))");
    expect(pack.attachments.filter((a) => a.required).map((a) => a.code)).toEqual([
      "auditor-consent",
      "auditor-eligibility",
      "appointment-resolution"
    ]);
  });

  it("needs input where the appointment event is not on file", () => {
    const obligation = asStatus({
      id: "ob-adt1-sparse",
      formCode: "ADT-1",
      title: "File ADT-1",
      dueDate: "2025-10-10",
      eventId: null
    });
    const pack = buildFilingPack(contextFrom({ obligation }), obligation);

    expect(pack.status).toBe("needs-input");
    expect(pack.missingFields).toContain("Auditor appointed (as recorded on the event)");
    expect(pack.missingFields).toContain("Date of appointment");
    expect(pack.missingFields).toContain("Nature of the appointment");
  });

  it("does not borrow another event or the due date when the linked event is missing", () => {
    const unrelated = makeEvent({
      id: "evt-other",
      eventType: "director-appointed",
      eventDate: "2025-04-04",
      description: "Mr Bhat appointed as director"
    });
    const obligation = asStatus({
      id: "ob-adt1-dangling",
      formCode: "ADT-1",
      title: "File ADT-1",
      dueDate: "2025-10-10",
      eventId: "evt-not-on-file"
    });
    const pack = buildFilingPack(contextFrom({ events: [unrelated], obligation }), obligation);

    expect(pack.fields.filter((f) => f.key.startsWith("adt1.")).every((f) => f.value === null)).toBe(true);
    expect(packValues(pack)).not.toContain("2025-04-04");
    expect(packValues(pack)).not.toContain(unrelated.description);
  });
});

describe("PAS-3 filing pack", () => {
  const event = makeEvent({
    id: "evt-pas",
    eventType: "share-allotment",
    eventDate: "2025-05-20",
    description: "50,000 equity shares of ₹10 each allotted on a preferential basis",
    amountInr: 5_00_000
  });

  function allotmentObligation(company: ReturnType<typeof makeCompany>, eventId: string | null) {
    const raw = buildEventObligations(company, event).find((o) => o.formCode === "PAS-3")!;
    return asStatus({
      id: raw.id,
      formCode: "PAS-3",
      title: raw.title,
      dueDate: raw.dueDate,
      dueDateBasis: raw.dueDateBasis,
      eventId,
      citations: raw.citations,
      guidanceKey: "PAS-3",
      description: raw.description,
      severity: raw.severity,
      normalFeeInr: raw.normalFeeInr
    });
  }

  it("maps the allotment date, the securities and the consideration from the event", () => {
    const company = makeCompany();
    const obligation = allotmentObligation(company, event.id);
    const pack = buildFilingPack(contextFrom({ company, events: [event], obligation }), obligation);

    expect(pack.mapper).toBe("pas-3");
    expect(pack.status).toBe("ready");
    expect(valueOf(pack, "pas3.allotmentDate")).toBe("2025-05-20");
    expect(valueOf(pack, "pas3.securitiesDescription")).toBe(event.description);
    expect(valueOf(pack, "pas3.considerationInr")).toBe(5_00_000);
    expect(pack.attachments.find((a) => a.code === "allottee-list")?.required).toBe(true);
    expect(pack.attachments.find((a) => a.code === "allottee-list")?.label).toContain("Rule 12");
  });

  it("needs input where the consideration is not recorded on the allotment", () => {
    const company = makeCompany();
    const bare = makeEvent({
      id: "evt-pas-bare",
      eventType: "share-allotment",
      eventDate: "2025-05-20",
      description: "Allotment of equity shares",
      amountInr: null
    });
    const raw = buildEventObligations(company, bare).find((o) => o.formCode === "PAS-3")!;
    const obligation = asStatus({
      id: raw.id,
      formCode: "PAS-3",
      title: raw.title,
      dueDate: raw.dueDate,
      dueDateBasis: raw.dueDateBasis,
      eventId: bare.id,
      citations: raw.citations,
      guidanceKey: "PAS-3"
    });
    const pack = buildFilingPack(contextFrom({ company, events: [bare], obligation }), obligation);

    expect(pack.status).toBe("needs-input");
    expect(pack.missingFields.some((m) => /consideration/i.test(m))).toBe(true);
  });

  it("does not substitute company figures for an allotment that is not linked", () => {
    const company = makeCompany();
    const obligation = allotmentObligation(company, null);
    const pack = buildFilingPack(contextFrom({ company, events: [event], obligation }), obligation);

    expect(pack.fields.filter((f) => f.key.startsWith("pas3.")).every((f) => f.value === null)).toBe(true);
    expect(packValues(pack)).not.toContain(company.paidUpCapitalInr);
    expect(packValues(pack)).not.toContain("2025-05-20");
  });
});

describe("DPT-3 filing pack", () => {
  it("fixes the cut-off at the financial year end and labels the capital as a master figure", () => {
    const company = makeCompany();
    const obligation = annualStatus("DPT-3", { id: "ob-dpt3", dueDate: "2025-06-30" });
    const pack = buildFilingPack(contextFrom({ company, obligation }), obligation);

    expect(pack.mapper).toBe("dpt-3");
    expect(pack.status).toBe("ready");
    expect(valueOf(pack, "dpt3.cutoffDate")).toBe("2025-03-31");
    expect(valueOf(pack, "dpt3.paidUpCapitalInr")).toBe(company.paidUpCapitalInr);
    expect(pack.fields.find((f) => f.key === "dpt3.paidUpCapitalInr")?.label).toContain("company master");
    expect(pack.attachments.find((a) => a.code === "auditor-certificate")?.required).toBe(false);
    expect(pack.attachments.find((a) => a.code === "auditor-certificate")?.hint).toContain(
      "Required when reporting deposits"
    );
  });

  it("needs input where the financial year end is not on the obligation", () => {
    const obligation = annualStatus("DPT-3", { id: "ob-dpt3-sparse", dueDate: "2025-06-30", financialYearEnd: null });
    const pack = buildFilingPack(contextFrom({ obligation }), obligation);

    expect(pack.status).toBe("needs-input");
    expect(pack.missingFields).toContain("Position as at (cut-off date)");
  });

  it("does not fall back to the 30 June due date as the cut-off, and raises no deposit figures", () => {
    const obligation = annualStatus("DPT-3", { id: "ob-dpt3-cutoff", dueDate: "2025-06-30", financialYearEnd: null });
    const pack = buildFilingPack(contextFrom({ obligation }), obligation);

    expect(valueOf(pack, "dpt3.cutoffDate")).toBeNull();
    expect(pack.fields.some((f) => /deposit/i.test(f.label))).toBe(false);
  });
});

describe("MSME-1 filing pack", () => {
  const company = makeCompany({ hasMsmeDuesBeyond45Days: true });

  it("reads the half year off the due date the calendar emitted", () => {
    const first = annualStatus("MSME-1", { id: "ob-msme-h1", dueDate: "2024-10-31", financialYearEnd: null });
    const firstPack = buildFilingPack(contextFrom({ company, obligation: first }), first);
    expect(firstPack.mapper).toBe("msme-1");
    expect(firstPack.status).toBe("ready");
    expect(valueOf(firstPack, "msme1.halfYearPeriod")).toBe("1 April – 30 September");

    const second = annualStatus("MSME-1", { id: "ob-msme-h2", dueDate: "2025-04-30", financialYearEnd: null });
    const secondPack = buildFilingPack(contextFrom({ company, obligation: second }), second);
    expect(valueOf(secondPack, "msme1.halfYearPeriod")).toBe("1 October – 31 March");
    expect(secondPack.status).toBe("ready");
  });

  it("needs input where the due date is not one of the two half-yearly dates", () => {
    const obligation = annualStatus("MSME-1", { id: "ob-msme-odd", dueDate: "2025-06-30", financialYearEnd: null });
    const pack = buildFilingPack(contextFrom({ company, obligation }), obligation);

    expect(pack.status).toBe("needs-input");
    expect(pack.missingFields).toContain("Half year covered by the return");
  });

  it("raises no supplier-level fields, which are not in the company file", () => {
    const obligation = annualStatus("MSME-1", { id: "ob-msme-suppliers", dueDate: "2025-04-30", financialYearEnd: null });
    const pack = buildFilingPack(contextFrom({ company, obligation }), obligation);

    expect(pack.fields.some((f) => /supplier|amount due|reason/i.test(f.label))).toBe(false);
    expect(pack.fields.some((f) => /supplier/i.test(f.key))).toBe(false);
  });
});
