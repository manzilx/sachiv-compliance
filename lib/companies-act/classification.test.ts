import { describe, expect, it } from "vitest";

import { CRORE, assessSmallCompany, hasBoardMeetingRelaxation, requiresAgm } from "@/lib/companies-act/classification";
import { makeCompany } from "@/lib/companies-act/test-fixtures";

describe("s.2(85) small company", () => {
  it("treats a private company inside both ceilings as small", () => {
    const result = assessSmallCompany(makeCompany({ paidUpCapitalInr: 3 * CRORE, turnoverInr: 30 * CRORE }));
    expect(result.isSmallCompany).toBe(true);
  });

  it("sits exactly on the ceilings and is still small", () => {
    const result = assessSmallCompany(makeCompany({ paidUpCapitalInr: 4 * CRORE, turnoverInr: 40 * CRORE }));
    expect(result.isSmallCompany).toBe(true);
  });

  it("fails on paid-up capital just above the ceiling", () => {
    const result = assessSmallCompany(makeCompany({ paidUpCapitalInr: 4 * CRORE + 1, turnoverInr: 10 * CRORE }));
    expect(result.isSmallCompany).toBe(false);
    expect(result.reason).toContain("paid-up capital");
  });

  it("fails on turnover just above the ceiling", () => {
    const result = assessSmallCompany(makeCompany({ turnoverInr: 40 * CRORE + 1 }));
    expect(result.isSmallCompany).toBe(false);
    expect(result.reason).toContain("turnover");
  });

  it("excludes a public company however small its numbers", () => {
    const result = assessSmallCompany(
      makeCompany({ companyClass: "public", paidUpCapitalInr: 1_00_000, turnoverInr: 0 })
    );
    expect(result.isSmallCompany).toBe(false);
    expect(result.reason).toContain("public company");
  });

  it("excludes a holding company, a subsidiary and a s.8 company", () => {
    expect(assessSmallCompany(makeCompany({ isHoldingCompany: true })).isSmallCompany).toBe(false);
    expect(assessSmallCompany(makeCompany({ isSubsidiaryCompany: true })).isSmallCompany).toBe(false);
    expect(assessSmallCompany(makeCompany({ isSection8: true })).isSmallCompany).toBe(false);
  });
});

describe("s.173(5) board meeting relaxation and s.96 AGM", () => {
  it("gives the relaxation to an OPC and to a small company", () => {
    expect(hasBoardMeetingRelaxation(makeCompany({ companyClass: "opc" }))).toBe(true);
    expect(hasBoardMeetingRelaxation(makeCompany({ paidUpCapitalInr: 1 * CRORE, turnoverInr: 5 * CRORE }))).toBe(true);
  });

  it("denies the relaxation to a company that has outgrown s.2(85)", () => {
    expect(hasBoardMeetingRelaxation(makeCompany({ turnoverInr: 100 * CRORE }))).toBe(false);
  });

  it("exempts only an OPC from holding an AGM", () => {
    expect(requiresAgm(makeCompany({ companyClass: "opc" }))).toBe(false);
    expect(requiresAgm(makeCompany({ companyClass: "private" }))).toBe(true);
    expect(requiresAgm(makeCompany({ companyClass: "public" }))).toBe(true);
  });
});
