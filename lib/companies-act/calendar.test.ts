import { describe, expect, it } from "vitest";

import { CRORE } from "@/lib/companies-act/classification";
import { buildAnnualObligations } from "@/lib/companies-act/annual-calendar";
import { buildEventObligations, outerLimitForForm } from "@/lib/companies-act/event-obligations";
import { makeCompany, makeEvent } from "@/lib/companies-act/test-fixtures";

const FY = "2025-03-31";

function annual(company = makeCompany(), overrides: Partial<Parameters<typeof buildAnnualObligations>[0]> = {}) {
  return buildAnnualObligations({
    company,
    financialYearEnd: FY,
    agmDate: null,
    previousAgmDate: "2024-09-25",
    isFirstAgm: false,
    hasSubsidiaries: false,
    ...overrides
  });
}

const find = (list: ReturnType<typeof annual>, formCode: string) => list.find((o) => o.formCode === formCode);
const findKey = (list: ReturnType<typeof annual>, idFragment: string) => list.find((o) => o.id.includes(idFragment));

describe("annual calendar — a private company", () => {
  it("runs AOC-4 and MGT-7A from the actual AGM date when one is held", () => {
    const list = annual(makeCompany(), { agmDate: "2025-09-15" });
    expect(find(list, "AOC-4")?.dueDate).toBe("2025-10-15");
    expect(find(list, "MGT-7A")?.dueDate).toBe("2025-11-14");
  });

  it("falls back to the last permissible AGM date and says the date is a projection", () => {
    const list = annual();
    const aoc = find(list, "AOC-4")!;
    // Previous AGM 25 September 2024 → fifteen-month ceiling of 25 December 2025 is later than
    // the six-month date of 30 September 2025, so the six-month limb binds.
    expect(aoc.dueDate).toBe("2025-10-30");
    expect(aoc.dueDateBasis).toContain("has not yet been held");
  });

  it("gives a small company MGT-7A rather than MGT-7", () => {
    const list = annual();
    expect(find(list, "MGT-7A")).toBeTruthy();
    expect(find(list, "MGT-7")).toBeFalsy();
  });

  it("gives a company that has outgrown s.2(85) the full MGT-7", () => {
    const list = annual(makeCompany({ turnoverInr: 100 * CRORE }));
    expect(find(list, "MGT-7")).toBeTruthy();
    expect(find(list, "MGT-7A")).toBeFalsy();
  });

  it("pins DPT-3 to 30 June and DIR-3 KYC to 30 September", () => {
    const list = annual();
    expect(find(list, "DPT-3")?.dueDate).toBe("2025-06-30");
    expect(find(list, "DIR-3 KYC")?.dueDate).toBe("2025-09-30");
  });

  it("raises both MSME-1 half-yearly returns once MSME dues are recorded", () => {
    const msme = annual(makeCompany({ hasMsmeDuesBeyond45Days: true })).filter((o) => o.formCode === "MSME-1");
    expect(msme.map((o) => o.dueDate).sort()).toEqual(["2024-10-31", "2025-04-30"]);
  });

  it("raises a check-applicability duty instead of MSME-1 where no MSME dues are recorded", () => {
    const list = annual();
    expect(list.filter((o) => o.formCode === "MSME-1")).toHaveLength(0);
    const check = findKey(list, ":msme-applicability-check:");
    expect(check?.severity).toBe("low");
    expect(check?.description).toContain("trade payables ageing");
  });

  it("raises the recurring MBP-1 and DIR-8 governance duties", () => {
    const list = annual();
    expect(findKey(list, ":mbp-1:")).toBeTruthy();
    expect(findKey(list, ":dir-8:")).toBeTruthy();
  });

  it("raises the CFO signature duty only where a CFO is in office", () => {
    expect(findKey(annual(), ":cfo-sign-financials:")).toBeFalsy();
    const withCfo = annual(makeCompany(), { hasCfo: true });
    const duty = findKey(withCfo, ":cfo-sign-financials:");
    const report = findKey(withCfo, ":board-report:");
    expect(duty).toBeTruthy();
    expect(duty?.dueDate).toBe(report?.dueDate);
    expect(duty?.citations.some((c) => c.provision === "s.134(1)")).toBe(true);
    expect(duty?.description).toContain("s.137(3)");
  });

  it("does not raise MGT-8 certification below the Rule 11(2) thresholds", () => {
    expect(findKey(annual(), ":mgt-8:")).toBeFalsy();
    expect(findKey(annual(makeCompany({ paidUpCapitalInr: 10 * CRORE })), ":mgt-8:")).toBeTruthy();
  });

  it("adds AOC-4 CFS only where there are subsidiaries", () => {
    expect(find(annual(), "AOC-4 CFS")).toBeFalsy();
    expect(find(annual(makeCompany(), { hasSubsidiaries: true }), "AOC-4 CFS")).toBeTruthy();
  });
});

describe("annual calendar — a One Person Company", () => {
  const opc = makeCompany({ companyClass: "opc", numberOfMembers: 1 });

  it("files AOC-4 within 180 days of the year end because there is no AGM", () => {
    const list = annual(opc);
    const aoc = find(list, "AOC-4")!;
    expect(aoc.dueDate).toBe("2025-09-27");
    expect(aoc.citations[0].provision).toContain("fourth proviso");
  });

  it("reckons MGT-7A from the notional AGM date six months after the year end", () => {
    expect(find(annual(opc), "MGT-7A")?.dueDate).toBe("2025-11-29");
  });

  it("raises no AGM obligation at all", () => {
    expect(findKey(annual(opc), ":agm:")).toBeFalsy();
    expect(findKey(annual(opc), ":opc-financials:")).toBeTruthy();
  });

  it("pins the CFO signature duty to five months from year end, with the Board's report", () => {
    const list = annual(opc, { hasCfo: true });
    expect(findKey(list, ":cfo-sign-financials:")?.dueDate).toBe(findKey(list, ":board-report:")?.dueDate);
    expect(findKey(list, ":cfo-sign-financials:")?.dueDate).toBe("2025-08-31");
  });
});

describe("annual calendar — larger companies", () => {
  it("adds CSR-2 and the unspent-transfer duty once s.135 bites", () => {
    const list = annual(makeCompany({ netProfitInr: 6 * CRORE }));
    expect(find(list, "CSR-2")).toBeTruthy();
    expect(findKey(list, ":csr-unspent-transfer:")).toBeTruthy();
  });

  it("adds the MR-3 secretarial audit duty once Rule 9 bites", () => {
    expect(findKey(annual(makeCompany({ bankBorrowingsInr: 100 * CRORE })), ":mr-3:")).toBeTruthy();
  });

  it("adds both PAS-6 halves for an unlisted public company", () => {
    const pub = makeCompany({ companyClass: "public" });
    const pas6 = annual(pub).filter((o) => o.formCode === "PAS-6");
    expect(pas6).toHaveLength(2);
    expect(pas6.map((o) => o.dueDate).sort()).toEqual(["2024-11-29", "2025-05-30"]);
  });
});

describe("event-driven obligations", () => {
  const company = makeCompany();

  it("gives a director appointment thirty days for DIR-12", () => {
    const list = buildEventObligations(company, makeEvent({ eventDate: "2025-05-01" }));
    expect(list.find((o) => o.formCode === "DIR-12")?.dueDate).toBe("2025-05-31");
  });

  it("gives a resignation both DIR-12 for the company and DIR-11 for the director", () => {
    const list = buildEventObligations(company, makeEvent({ eventType: "director-resigned", eventDate: "2025-05-01" }));
    expect(list.map((o) => o.formCode).sort()).toEqual(["DIR-11", "DIR-12"]);
  });

  it("gives an auditor appointment fifteen days for ADT-1", () => {
    const list = buildEventObligations(company, makeEvent({ eventType: "auditor-appointed", eventDate: "2025-09-30" }));
    expect(list.find((o) => o.formCode === "ADT-1")?.dueDate).toBe("2025-10-15");
  });

  it("gives a charge thirty days for CHG-1 and a 120-day outer limit", () => {
    const list = buildEventObligations(company, makeEvent({ eventType: "charge-created", eventDate: "2025-05-01" }));
    expect(list.find((o) => o.formCode === "CHG-1")?.dueDate).toBe("2025-05-31");
    const limit = outerLimitForForm("CHG-1", "2025-05-01", company)!;
    expect(limit.date).toBe("2025-08-29");
    expect(limit.consequence).toContain("s.87");
  });

  it("gives a satisfaction of charge a 300-day outer limit", () => {
    expect(outerLimitForForm("CHG-4", "2025-05-01", company)!.date).toBe("2026-02-25");
  });

  it("exempts a private company from filing MGT-14 for a s.179(3) board resolution", () => {
    const event = makeEvent({ eventType: "board-resolution-s179-passed", eventDate: "2025-05-01" });
    expect(buildEventObligations(company, event)).toHaveLength(0);
    const publicCo = makeCompany({ companyClass: "public" });
    expect(buildEventObligations(publicCo, event).find((o) => o.formCode === "MGT-14")).toBeTruthy();
  });

  it("still requires MGT-14 from a private company for a special resolution", () => {
    const event = makeEvent({ eventType: "special-resolution-passed", eventDate: "2025-05-01" });
    expect(buildEventObligations(company, event).find((o) => o.formCode === "MGT-14")?.dueDate).toBe("2025-05-31");
  });

  it("raises INC-20A with a 180-day clock on incorporation", () => {
    const list = buildEventObligations(company, makeEvent({ eventType: "incorporation", eventDate: "2025-01-10" }));
    expect(list.find((o) => o.formCode === "INC-20A")?.dueDate).toBe("2025-07-09");
    expect(list.find((o) => o.id.includes("first-board-meeting"))?.dueDate).toBe("2025-02-09");
  });
});
