import { describe, expect, it } from "vitest";

import { companyIdFromPath, parseView, playbookHref } from "@/components/playbook-nav";

describe("playbook navigation", () => {
  it("keeps the playbook on a company file, not onboarding", () => {
    expect(companyIdFromPath("/companies/co-e104ad66")).toBe("co-e104ad66");
    expect(companyIdFromPath("/companies/new")).toBeNull();
    expect(companyIdFromPath("/reference")).toBeNull();
    expect(companyIdFromPath("/")).toBeNull();
  });

  it("opens Today without a query string and other surfaces with view=", () => {
    expect(playbookHref("co-1")).toBe("/companies/co-1");
    expect(playbookHref("co-1", "today")).toBe("/companies/co-1");
    expect(playbookHref("co-1", "calendar")).toBe("/companies/co-1?view=calendar");
    expect(playbookHref("co-1", "forms")).toBe("/companies/co-1?view=forms");
    expect(playbookHref("co-1", "advisor")).toBe("/companies/co-1?view=advisor");
  });

  it("ignores unknown view query values", () => {
    expect(parseView(null)).toBe("today");
    expect(parseView("calendar")).toBe("calendar");
    expect(parseView("forms")).toBe("forms");
    expect(parseView("method")).toBe("today");
  });
});
