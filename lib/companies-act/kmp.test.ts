import { describe, expect, it } from "vitest";

import { CRORE } from "@/lib/companies-act/classification";
import { assessKmp } from "@/lib/companies-act/kmp";
import { makeCompany } from "@/lib/companies-act/test-fixtures";
import type { KeyManagerialPersonnel, KmpRole } from "@/lib/types";

function makeKmp(overrides: Partial<KeyManagerialPersonnel> = {}): KeyManagerialPersonnel {
  return {
    id: "kmp-1",
    companyId: "co-1",
    name: "Test Officer",
    role: "cfo",
    appointmentDate: "2020-02-17",
    cessationDate: null,
    membershipNumber: null,
    ...overrides
  };
}

const asOf = "2026-08-09";
const rule8Company = makeCompany({ companyClass: "public", paidUpCapitalInr: 10 * CRORE });
const rule8aCompany = makeCompany({ paidUpCapitalInr: 10 * CRORE });
const belowThreshold = makeCompany();

const fullSet: KeyManagerialPersonnel[] = [
  makeKmp({ id: "kmp-md", name: "Anand", role: "managing-director" }),
  makeKmp({ id: "kmp-cs", name: "Nikhil", role: "company-secretary", membershipNumber: "ACS 28914" }),
  makeKmp({ id: "kmp-cfo", name: "Shalini", role: "cfo" })
];

describe("s.203 composition — Rule 8 full set", () => {
  it("flags a missing CFO on a public company at ₹10 crore", () => {
    const findings = assessKmp({
      company: rule8Company,
      kmp: fullSet.filter((k) => k.role !== "cfo"),
      asOf
    });
    const missing = findings.find((f) => f.key === "cfo-missing");
    expect(missing?.severity).toBe("high");
    expect(missing?.detail).toContain("s.203(5)");
    expect(missing?.detail).toContain("₹5,00,000");
    expect(findings.some((f) => f.key === "kmp-complete")).toBe(false);
  });

  it("flags a missing Company Secretary and a missing MD/CEO on the same company", () => {
    const findings = assessKmp({ company: rule8Company, kmp: [makeKmp({ role: "cfo" })], asOf });
    expect(findings.find((f) => f.key === "cs-missing")?.severity).toBe("high");
    expect(findings.find((f) => f.key === "md-ceo-missing")?.severity).toBe("high");
    expect(findings.some((f) => f.key === "cfo-missing")).toBe(false);
  });

  it("treats a ceased CFO as missing", () => {
    const findings = assessKmp({
      company: rule8Company,
      kmp: fullSet.map((k) => (k.role === "cfo" ? { ...k, cessationDate: "2026-01-01" } : k)),
      asOf
    });
    expect(findings.find((f) => f.key === "cfo-missing")?.severity).toBe("high");
  });

  it("accepts a whole-time director in place of a managing director", () => {
    const kmp: KeyManagerialPersonnel[] = [
      makeKmp({ id: "kmp-wtd", role: "whole-time-director" as KmpRole }),
      makeKmp({ id: "kmp-cs", role: "company-secretary" }),
      makeKmp({ id: "kmp-cfo", role: "cfo" })
    ];
    const findings = assessKmp({ company: rule8Company, kmp, asOf });
    expect(findings.find((f) => f.key === "kmp-complete")?.severity).toBe("low");
    expect(findings.some((f) => f.key === "md-ceo-missing")).toBe(false);
  });

  it("confirms when the full set is in office", () => {
    const findings = assessKmp({ company: rule8Company, kmp: fullSet, asOf });
    expect(findings).toHaveLength(1);
    expect(findings[0].key).toBe("kmp-complete");
    expect(findings[0].severity).toBe("low");
    expect(findings[0].title).toContain("key managerial personnel");
  });
});

describe("s.203 composition — Rule 8A CS only", () => {
  it("does not require a CFO of a private company at ₹10 crore", () => {
    const findings = assessKmp({
      company: rule8aCompany,
      kmp: [makeKmp({ role: "company-secretary" })],
      asOf
    });
    expect(findings.some((f) => f.key === "cfo-missing")).toBe(false);
    expect(findings.some((f) => f.key === "md-ceo-missing")).toBe(false);
    expect(findings.find((f) => f.key === "kmp-complete")?.severity).toBe("low");
  });

  it("flags a missing Company Secretary under Rule 8A", () => {
    const findings = assessKmp({ company: rule8aCompany, kmp: [makeKmp({ role: "cfo" })], asOf });
    expect(findings.find((f) => f.key === "cs-missing")?.severity).toBe("high");
    expect(findings.some((f) => f.key === "cfo-missing")).toBe(false);
  });
});

describe("s.203 composition — below threshold", () => {
  it("emits nothing when the KMP list is empty and s.203 does not apply", () => {
    expect(assessKmp({ company: belowThreshold, kmp: [], asOf })).toEqual([]);
  });

  it("emits nothing for a voluntary CFO below the threshold — composition is not the question", () => {
    expect(assessKmp({ company: belowThreshold, kmp: [makeKmp()], asOf })).toEqual([]);
  });
});
