import { describe, expect, it } from "vitest";

import { buildAnnualObligations } from "@/lib/companies-act/annual-calendar";
import { buildEventObligations } from "@/lib/companies-act/event-obligations";
import { getPlaybook, nextOpenStepIndex, PLAYBOOK_KEYS, playbookStepProgress } from "@/lib/companies-act/playbook";
import { makeCompany, makeEvent } from "@/lib/companies-act/test-fixtures";

/** The recurring forms and duties the plan commits to covering. */
const COMMITTED_FORMS = ["AOC-4", "MGT-7", "MGT-7A", "DIR-12", "ADT-1", "CHG-1", "MGT-14", "PAS-3", "DPT-3", "DIR-3 KYC", "INC-20A"];
const COMMITTED_GOVERNANCE = ["agm", "mbp-1", "dir-8", "board-report", "cfo-sign-financials"];

describe("playbook coverage", () => {
  it("covers every committed form code and governance key", () => {
    for (const key of [...COMMITTED_FORMS, ...COMMITTED_GOVERNANCE]) {
      expect(getPlaybook(key), `playbook missing for ${key}`).not.toBeNull();
    }
  });

  it("resolves for the guidance keys the annual calendar actually emits", () => {
    const obligations = buildAnnualObligations({
      company: makeCompany(),
      financialYearEnd: "2025-03-31",
      agmDate: "2025-09-20",
      previousAgmDate: "2024-09-25",
      isFirstAgm: false,
      hasSubsidiaries: true,
      hasCfo: true
    });
    // Every committed key that the calendar emits must resolve through the emitted guidanceKey.
    const emitted = obligations.map((o) => o.guidanceKey);
    for (const key of emitted.filter((k) => [...COMMITTED_FORMS, ...COMMITTED_GOVERNANCE].includes(k))) {
      expect(getPlaybook(key), `emitted key ${key} has no playbook`).not.toBeNull();
    }
    // And the big four annual anchors must actually be among the emitted keys.
    for (const anchor of ["AOC-4", "DPT-3", "DIR-3 KYC", "agm"]) {
      expect(emitted, `annual calendar no longer emits ${anchor}`).toContain(anchor);
    }
  });

  it("resolves for the guidance keys event obligations emit", () => {
    const company = makeCompany();
    const cases = [
      { eventType: "incorporation", expects: "INC-20A" },
      { eventType: "director-appointed", expects: "DIR-12" },
      { eventType: "auditor-appointed", expects: "ADT-1" },
      { eventType: "charge-created", expects: "CHG-1" },
      { eventType: "charge-satisfied", expects: "CHG-4" },
      { eventType: "share-allotment", expects: "PAS-3" },
      { eventType: "special-resolution-passed", expects: "MGT-14" }
    ] as const;
    for (const { eventType, expects } of cases) {
      const keys = buildEventObligations(company, makeEvent({ eventType })).map((o) => o.guidanceKey);
      expect(keys, `${eventType} no longer emits ${expects}`).toContain(expects);
      expect(getPlaybook(expects), `${expects} has no playbook`).not.toBeNull();
    }
  });

  it("returns null for unknown keys and null input, so the UI can degrade", () => {
    expect(getPlaybook("NO-SUCH-FORM")).toBeNull();
    expect(getPlaybook(null)).toBeNull();
    expect(getPlaybook(undefined)).toBeNull();
  });

  it("step progress clamps stale indices from an edited playbook", () => {
    const playbook = getPlaybook("CHG-1")!;
    const total = playbook.steps.length;
    // Ticks recorded against a longer, older version of the method must not count.
    const progress = playbookStepProgress(playbook, [0, 1, total + 5, -1, 0.5 as unknown as number]);
    expect(progress.doneCount).toBe(2);
    expect(progress.totalSteps).toBe(total);
    expect(progress.done.has(total + 5)).toBe(false);
    expect(progress.pct).toBe(Math.round((2 / total) * 100));
  });

  it("full completion reads 100%", () => {
    const playbook = getPlaybook("ADT-1")!;
    const all = playbook.steps.map((_, i) => i);
    expect(playbookStepProgress(playbook, all).pct).toBe(100);
    expect(nextOpenStepIndex(playbook, all)).toBeNull();
  });

  it("next open step is the first unticked beat", () => {
    const playbook = getPlaybook("CHG-1")!;
    expect(nextOpenStepIndex(playbook, [])).toBe(0);
    expect(nextOpenStepIndex(playbook, [0])).toBe(1);
  });

  it("every playbook is structurally complete", () => {
    for (const key of PLAYBOOK_KEYS) {
      const pb = getPlaybook(key);
      expect(pb).not.toBeNull();
      if (!pb) continue;
      expect(pb.key).toBe(key);
      expect(pb.whyItMatters.length, `${key}: whyItMatters empty`).toBeGreaterThan(40);
      expect(pb.consequenceOfDefault.length, `${key}: consequenceOfDefault empty`).toBeGreaterThan(40);
      expect(pb.steps.length, `${key}: no steps`).toBeGreaterThan(0);
      for (const step of pb.steps) {
        expect(step.title.length, `${key}: step without title`).toBeGreaterThan(0);
        expect(step.detail.length, `${key}: step without detail`).toBeGreaterThan(0);
        expect(step.produces.length, `${key}: step without produces`).toBeGreaterThan(0);
      }
      expect(pb.references.length, `${key}: no references`).toBeGreaterThan(0);
      expect(pb.whoSigns.length, `${key}: whoSigns empty`).toBeGreaterThan(0);
    }
  });
});
