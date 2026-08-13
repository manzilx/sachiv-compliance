/**
 * Verbs for the current playbook beat — which secretarial document to draft, and
 * what to ask the advisor — so the coach can offer an action instead of a reading list.
 */

import type { DocumentType } from "@/lib/document-types";
import type { PlaybookStep } from "@/lib/companies-act/playbook";

export interface DraftHint {
  type: DocumentType;
  subject: string;
}

const DRAFTABLE = new Set([
  "agm",
  "first-board-meeting",
  "board-report",
  "mbp-1",
  "dir-8",
  "MGT-14",
  "CHG-1",
  "CHG-4"
]);

export function isDraftable(guidanceKey: string): boolean {
  return DRAFTABLE.has(guidanceKey);
}

export function draftForBeat(
  guidanceKey: string,
  step: PlaybookStep,
  obligationTitle: string
): DraftHint | null {
  if (!isDraftable(guidanceKey)) return null;
  const title = step.title.toLowerCase();
  if (guidanceKey === "agm") {
    return { type: "agm-notice", subject: obligationTitle };
  }
  if (guidanceKey === "first-board-meeting") {
    if (title.includes("minute")) return { type: "board-minutes", subject: obligationTitle };
    return { type: "board-meeting-notice", subject: obligationTitle };
  }
  if (guidanceKey === "board-report" || guidanceKey === "mbp-1" || guidanceKey === "dir-8" || guidanceKey === "MGT-14") {
    return { type: "board-resolution", subject: `${step.title} — ${obligationTitle}` };
  }
  if (guidanceKey === "CHG-1" || guidanceKey === "CHG-4") {
    if (title.includes("condon") || title.includes("beyond")) {
      return { type: "condonation-brief", subject: obligationTitle };
    }
    return { type: "board-resolution", subject: obligationTitle };
  }
  return null;
}

export function advisorQuestionForBeat(obligationTitle: string, step: PlaybookStep): string {
  return `Working "${obligationTitle}". Current beat: ${step.title}. ${step.detail} What do I do right now, and what must be in hand?`;
}
