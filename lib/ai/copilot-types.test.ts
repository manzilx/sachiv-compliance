import { describe, expect, it } from "vitest";

import {
  contextLabel,
  defaultPromptForContext,
  findingSelection,
  nextActionSelection,
  obligationSelection,
  parseAdvisorResponse,
  resolveGuidedSend,
  suggestionChipsForContext,
  truncateChipLabel
} from "@/lib/ai/copilot-types";

describe("parseAdvisorResponse", () => {
  it("returns markdown only when no fence", () => {
    const { markdown, actions } = parseAdvisorResponse("## Hello\n\nWorld");
    expect(markdown).toContain("Hello");
    expect(actions).toEqual([]);
  });

  it("parses valid sachiv-actions fence", () => {
    const text = [
      "Do this next.",
      "",
      "```sachiv-actions",
      JSON.stringify([
        { type: "open-tab", tab: "calendar", obligationId: "ob-1" },
        {
          type: "open-draft",
          documentType: "board-meeting-notice",
          subject: "Appoint director"
        },
        { type: "propose-mark-filed", obligationId: "ob-1", filedDate: null, reason: "SRN seen" }
      ]),
      "```"
    ].join("\n");
    const { markdown, actions } = parseAdvisorResponse(text);
    expect(markdown).toBe("Do this next.");
    expect(actions).toHaveLength(3);
    expect(actions[0]).toEqual({ type: "open-tab", tab: "calendar", obligationId: "ob-1" });
    expect(actions[1].type).toBe("open-draft");
    expect(actions[2].type).toBe("propose-mark-filed");
  });

  it("drops invented document types and unknown action types", () => {
    const text = `x\n\`\`\`sachiv-actions\n${JSON.stringify([
      { type: "open-draft", documentType: "made-up" },
      { type: "delete-company" },
      { type: "open-tab", tab: "findings" }
    ])}\n\`\`\``;
    const { actions } = parseAdvisorResponse(text);
    expect(actions).toEqual([{ type: "open-tab", tab: "findings", obligationId: null }]);
  });

  it("tolerates broken JSON fence by keeping full text", () => {
    const text = "Answer\n```sachiv-actions\n{not json}\n```";
    const { markdown, actions } = parseAdvisorResponse(text);
    expect(actions).toEqual([]);
    expect(markdown).toContain("Answer");
  });
});

describe("context helpers", () => {
  it("labels obligation context", () => {
    expect(
      contextLabel({
        kind: "obligation",
        obligationId: "1",
        title: "File AOC-4",
        formCode: "AOC-4",
        dueDate: "2026-09-30",
        state: "overdue"
      })
    ).toContain("AOC-4");
  });

  it("builds day prompt", () => {
    expect(defaultPromptForContext({ kind: "day", date: "2026-09-30", obligationIds: [] })).toContain(
      "2026-09-30"
    );
  });

  it("builds next-action and finding prompts from shipped helpers", () => {
    const na = nextActionSelection({
      title: "File DIR-12",
      why: "30 days overdue",
      severity: "critical",
      obligationId: "ob-dir"
    });
    expect(na.kind).toBe("next-action");
    expect(contextLabel(na)).toContain("Start here");
    expect(defaultPromptForContext(na)).toContain("File DIR-12");
    expect(defaultPromptForContext(na)).toContain("30 days overdue");

    const finding = findingSelection({ key: "board-gap", title: "Board meeting gap" });
    expect(finding.kind).toBe("finding");
    expect(defaultPromptForContext(finding)).toContain("Board meeting gap");
    expect(defaultPromptForContext(finding)).toContain("board-gap");
  });

  it("returns context-aware suggestion chips", () => {
    const companyChips = suggestionChipsForContext({ kind: "company" });
    expect(companyChips.length).toBeGreaterThanOrEqual(3);
    expect(companyChips[0].toLowerCase()).toMatch(/attention|exposure|agm|board/);

    const dayChips = suggestionChipsForContext({ kind: "day", date: "2026-09-30", obligationIds: ["a"] });
    expect(dayChips.some((c) => c.includes("2026-09-30"))).toBe(true);

    const ob = obligationSelection({
      id: "x",
      title: "File AOC-4",
      formCode: "AOC-4",
      dueDate: "2026-10-30",
      state: "due-soon"
    });
    const obChips = suggestionChipsForContext(ob);
    expect(obChips.some((c) => /AOC-4|exposure|evidence/i.test(c))).toBe(true);
  });

  it("resolveGuidedSend prefers pending prompt over stale composer draft on autoSend", () => {
    const guided = defaultPromptForContext(
      obligationSelection({
        id: "ob-1",
        title: "File DIR-12",
        formCode: "DIR-12",
        dueDate: "2026-05-31",
        state: "overdue"
      })
    );
    const resolved = resolveGuidedSend({
      pendingPrompt: guided,
      autoSend: true,
      composerDraft: "old half-typed question about something else"
    });
    expect(resolved.sendText).toBe(guided);
    expect(resolved.sendText).not.toContain("old half-typed");
    expect(resolved.composerText).toBe(guided);
  });

  it("resolveGuidedSend does not auto-send a stale draft when pending is empty", () => {
    const resolved = resolveGuidedSend({
      pendingPrompt: null,
      autoSend: true,
      composerDraft: "stale draft that must not fire"
    });
    expect(resolved.sendText).toBeNull();
    expect(resolved.composerText).toBe("stale draft that must not fire");
  });

  it("resolveGuidedSend seeds composer without sending when autoSend is false", () => {
    const resolved = resolveGuidedSend({
      pendingPrompt: "Explain the board meeting gap.",
      autoSend: false,
      composerDraft: "ignored when pending set"
    });
    expect(resolved.sendText).toBeNull();
    expect(resolved.composerText).toBe("Explain the board meeting gap.");
  });

  it("truncateChipLabel ellipsizes for display only and preserves full chip content for ask()", () => {
    const long = suggestionChipsForContext(
      nextActionSelection({
        title: "File CHG-1 for the term loan",
        why: "Outer limit approaching",
        severity: "critical",
        obligationId: "ob-chg"
      })
    )[0];
    expect(long.length).toBeGreaterThan(56);
    const label = truncateChipLabel(long, 56);
    expect(label.endsWith("…")).toBe(true);
    expect(label.length).toBeLessThanOrEqual(56);
    // The full string is what onClick must send — truncate is display-only.
    expect(long.startsWith(label.slice(0, 20))).toBe(true);
    expect(long).not.toBe(label);
  });
});
