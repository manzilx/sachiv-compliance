import { describe, expect, it } from "vitest";

import { isTestSeedCompanyName } from "@/lib/repository";

describe("isTestSeedCompanyName", () => {
  it("matches wizard junk, not the official demo companies", () => {
    expect(isTestSeedCompanyName("Test Private Limited")).toBe(true);
    expect(isTestSeedCompanyName("Test Pvt. Ltd.")).toBe(true);
    expect(isTestSeedCompanyName("Test Pvt Ltd")).toBe(true);
    expect(isTestSeedCompanyName("Meridian Infratech Private Limited")).toBe(false);
    expect(isTestSeedCompanyName("Sundara Chemicals Limited")).toBe(false);
    expect(isTestSeedCompanyName("Hello World Technologies Private Limited")).toBe(false);
  });
});
