/**
 * Shared copilot types — safe for client and server. No AI SDK, no DB.
 * The model may propose these actions; the client navigates or asks the user to confirm.
 * Nothing here writes the database.
 */

import type { DocumentType } from "@/lib/document-types";

export type CopilotContext =
  | { kind: "company" }
  | {
      kind: "obligation";
      obligationId: string;
      title: string;
      formCode: string | null;
      dueDate: string;
      state: string;
    }
  | { kind: "day"; date: string; obligationIds: string[] }
  | { kind: "finding"; key: string; title: string }
  | {
      kind: "next-action";
      title: string;
      why: string;
      severity: string;
      obligationId: string | null;
    };

export type CopilotAction =
  | { type: "open-tab"; tab: string; obligationId?: string | null }
  | {
      type: "open-draft";
      documentType: DocumentType;
      subject?: string;
      facts?: string;
      meetingDate?: string;
    }
  | {
      type: "propose-mark-filed";
      obligationId: string;
      filedDate?: string | null;
      reason?: string;
    };

export type AdvisorMode = "ask" | "brief";

export type ChatMessage = { role: "user" | "assistant"; content: string };

const DRAFT_TYPES = new Set<string>([
  "board-meeting-notice",
  "board-resolution",
  "agm-notice",
  "board-minutes",
  "compliance-status-letter",
  "condonation-brief"
]);

const ACTION_FENCE = /```sachiv-actions\s*([\s\S]*?)```/i;

/** Split markdown answer from optional trailing actions fence. */
export function parseAdvisorResponse(text: string): { markdown: string; actions: CopilotAction[] } {
  const match = text.match(ACTION_FENCE);
  if (!match) return { markdown: text.trim(), actions: [] };

  const markdown = text.slice(0, match.index).trim();
  let raw: unknown;
  try {
    raw = JSON.parse(match[1].trim());
  } catch {
    return { markdown: text.trim(), actions: [] };
  }

  const list = Array.isArray(raw) ? raw : [];
  const actions: CopilotAction[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const type = row.type;
    if (type === "open-tab" && typeof row.tab === "string") {
      actions.push({
        type: "open-tab",
        tab: row.tab,
        obligationId: typeof row.obligationId === "string" ? row.obligationId : null
      });
    } else if (type === "open-draft" && typeof row.documentType === "string" && DRAFT_TYPES.has(row.documentType)) {
      actions.push({
        type: "open-draft",
        documentType: row.documentType as DocumentType,
        subject: typeof row.subject === "string" ? row.subject : undefined,
        facts: typeof row.facts === "string" ? row.facts : undefined,
        meetingDate: typeof row.meetingDate === "string" ? row.meetingDate : undefined
      });
    } else if (type === "propose-mark-filed" && typeof row.obligationId === "string") {
      actions.push({
        type: "propose-mark-filed",
        obligationId: row.obligationId,
        filedDate: typeof row.filedDate === "string" ? row.filedDate : null,
        reason: typeof row.reason === "string" ? row.reason : undefined
      });
    }
  }
  return { markdown, actions };
}

export function contextLabel(ctx: CopilotContext | null | undefined): string {
  if (!ctx || ctx.kind === "company") return "";
  if (ctx.kind === "obligation") {
    const form = ctx.formCode ? `${ctx.formCode} · ` : "";
    return `${form}${ctx.title} · due ${ctx.dueDate}`;
  }
  if (ctx.kind === "day") return `Due on ${ctx.date}`;
  if (ctx.kind === "next-action") return `Start here · ${ctx.title}`;
  return `Finding · ${ctx.title}`;
}

export function defaultPromptForContext(ctx: CopilotContext | null | undefined): string {
  if (!ctx || ctx.kind === "company") return "What needs attention right now, in priority order?";
  if (ctx.kind === "obligation") {
    return `Explain this filing for this company: what to file, the due-date basis, late-filing exposure if any, and the method in order. Focus on ${ctx.formCode ?? ctx.title} (id ${ctx.obligationId}), due ${ctx.dueDate}, currently ${ctx.state}.`;
  }
  if (ctx.kind === "day") {
    return `What is due on ${ctx.date} for this company, and what should I do first?`;
  }
  if (ctx.kind === "next-action") {
    return `Guide me on the priority action "${ctx.title}" (${ctx.severity}). Why it ranks first: ${ctx.why}. Give the ordered method, what to prepare, and what to file or fix next. Use only figures from the company file.`;
  }
  return `Explain this governance finding and exactly what to do next: ${ctx.title}${
    "key" in ctx ? ` (key ${ctx.key})` : ""
  }. Cite the provisions from the company file and list concrete remedial steps.`;
}

/** Context-aware starter chips for the copilot empty state. */
export function suggestionChipsForContext(ctx: CopilotContext | null | undefined): string[] {
  if (!ctx || ctx.kind === "company") {
    return [
      "What needs attention right now?",
      "What is the late-filing exposure?",
      "When is the AGM and notice due?",
      "Board meeting compliance this year?"
    ];
  }
  if (ctx.kind === "obligation") {
    return [
      defaultPromptForContext(ctx),
      `What is the late-filing exposure on ${ctx.formCode ?? ctx.title}?`,
      "What documents should I attach as evidence?"
    ];
  }
  if (ctx.kind === "day") {
    return [
      defaultPromptForContext(ctx),
      "Which of today's items is highest risk?",
      "Draft a short status note for the Board on this day."
    ];
  }
  if (ctx.kind === "next-action") {
    return [
      defaultPromptForContext(ctx),
      "What happens if we delay this another week?",
      "What should I prepare before I start?"
    ];
  }
  return [
    defaultPromptForContext(ctx),
    "How urgent is this versus the calendar?",
    "What is the cleanest fix path?"
  ];
}

export function obligationSelection(o: {
  id: string;
  title: string;
  formCode: string | null;
  dueDate: string;
  state: string;
}): CopilotContext {
  return {
    kind: "obligation",
    obligationId: o.id,
    title: o.title,
    formCode: o.formCode,
    dueDate: o.dueDate,
    state: o.state
  };
}

export function findingSelection(f: { key: string; title: string }): CopilotContext {
  return { kind: "finding", key: f.key, title: f.title };
}

export function nextActionSelection(a: {
  title: string;
  why: string;
  severity: string;
  obligationId: string | null;
}): CopilotContext {
  return {
    kind: "next-action",
    title: a.title,
    why: a.why,
    severity: a.severity,
    obligationId: a.obligationId
  };
}

/**
 * Resolve one-click Guide/Ask payload.
 * When autoSend is true, ALWAYS prefer the pending guided prompt over whatever
 * is currently in the composer (stale drafts must not win the race).
 */
export function resolveGuidedSend(args: {
  pendingPrompt: string | null | undefined;
  autoSend: boolean;
  composerDraft: string;
}): { sendText: string | null; composerText: string } {
  const pending = (args.pendingPrompt ?? "").trim();
  if (args.autoSend) {
    if (pending.length >= 3) {
      return { sendText: pending, composerText: pending };
    }
    // No pending prompt — do not fall back to a stale composer draft on autoSend.
    return { sendText: null, composerText: args.composerDraft };
  }
  if (pending.length > 0) {
    return { sendText: null, composerText: pending };
  }
  return { sendText: null, composerText: args.composerDraft };
}

/** Display-only ellipsis for suggestion chips; the full string is still sent. */
export function truncateChipLabel(label: string, max = 56): string {
  if (label.length <= max) return label;
  if (max <= 1) return "…";
  return `${label.slice(0, max - 1)}…`;
}
