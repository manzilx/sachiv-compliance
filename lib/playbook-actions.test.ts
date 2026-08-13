import { describe, expect, it } from "vitest";

import { getPlaybook } from "@/lib/companies-act/playbook";
import { advisorQuestionForBeat, draftForBeat, isDraftable, samplesForObligation } from "@/lib/playbook-actions";

describe("playbook action verbs", () => {
  it("offers an AGM notice for the AGM method", () => {
    const playbook = getPlaybook("agm")!;
    const hint = draftForBeat("agm", playbook.steps[1], "Hold the AGM");
    expect(hint).toEqual({ type: "agm-notice", subject: "Hold the AGM" });
  });

  it("offers minutes vs notice on the first board meeting", () => {
    const playbook = getPlaybook("first-board-meeting")!;
    const convene = draftForBeat("first-board-meeting", playbook.steps[0], "Hold the first board meeting");
    expect(convene?.type).toBe("board-meeting-notice");
    const minutes = playbook.steps.find((s) => /minute/i.test(s.title));
    expect(minutes).toBeTruthy();
    expect(draftForBeat("first-board-meeting", minutes!, "Hold the first board meeting")?.type).toBe("board-minutes");
  });

  it("does not invent a draft for a filing with no secretarial document", () => {
    const playbook = getPlaybook("DPT-3")!;
    expect(isDraftable("DPT-3")).toBe(false);
    expect(draftForBeat("DPT-3", playbook.steps[0], "File DPT-3")).toBeNull();
  });

  it("asks about the current beat, not the whole method", () => {
    const playbook = getPlaybook("CHG-1")!;
    const q = advisorQuestionForBeat("Register the charge", playbook.steps[0]);
    expect(q).toContain("Register the charge");
    expect(q).toContain(playbook.steps[0].title);
    expect(q).not.toContain(playbook.steps[1].title);
  });

  it("places AGM specimens on the AGM obligation, not a forms page", () => {
    const samples = samplesForObligation("agm", "Hold the AGM", "upcoming");
    expect(samples.map((s) => s.type)).toEqual(["agm-notice", "board-minutes"]);
  });

  it("adds a compliance letter when the filing is overdue", () => {
    const samples = samplesForObligation("AOC-4", "File AOC-4", "overdue");
    expect(samples.map((s) => s.type)).toContain("compliance-status-letter");
    expect(samples.map((s) => s.type)).toContain("board-resolution");
  });
});
