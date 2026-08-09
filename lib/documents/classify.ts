/**
 * Document classification and the ONE proposed action.
 *
 * Trust rules, inherited from the AI layer:
 *  - The model is grounded in the computed company file plus the document text. It matches
 *    against THIS company's open obligations — it cannot invent one, because a proposal
 *    naming an obligation id not in the open list is degraded to "none" here.
 *  - Never guess: the prompt instructs null for any date, SRN or amount not stated in the
 *    document, and an SRN that does not literally appear in the extracted text is nulled.
 *  - Every enum passes through a matcher; an invented string never reaches the database.
 *  - Nothing is applied automatically. The output is a PROPOSAL the user can decline.
 *  - No key, or a bad response → null; the caller stores the document as "other".
 */

import { AI_TIMEOUT_MS, CS_SYSTEM_PROMPT, getClient, isAiConfigured, aiConfig } from "@/lib/ai/client";
import { buildCompanyFile } from "@/lib/ai/context";
import { parseJsonObject } from "@/lib/ai-json";
import type { CompanyContext } from "@/lib/repository";
import type { DocumentClassification, DocumentProposal, DocumentType, StatutoryEventType } from "@/lib/types";

const DOCUMENT_TYPES: DocumentType[] = [
  "board-resolution",
  "minutes",
  "meeting-notice",
  "mca-challan",
  "eform-acknowledgement",
  "financial-statements",
  "auditors-report",
  "secretarial-audit-report",
  "boards-report",
  "share-certificate",
  "charge-document",
  "register-extract",
  "director-declaration",
  "certificate-of-incorporation",
  "other"
];

const EVENT_TYPES: StatutoryEventType[] = [
  "incorporation", "director-appointed", "director-resigned", "kmp-appointed", "kmp-resigned",
  "auditor-appointed", "auditor-casual-vacancy", "auditor-resigned", "share-allotment",
  "authorised-capital-increase", "charge-created", "charge-modified", "charge-satisfied",
  "special-resolution-passed", "board-resolution-s179-passed", "sbo-declaration-received",
  "beneficial-interest-declared", "registered-office-changed", "agm-held", "annual-accounts-adopted",
  "cost-audit-report-received", "share-capital-received"
];

/** Coerce a model-returned string onto a known enum; null rather than an invented value. */
function coerce<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  if (typeof value !== "string") return null;
  const folded = value.trim().toLowerCase().replace(/[\s_]+/g, "-");
  return allowed.find((a) => a.toLowerCase() === folded) ?? null;
}

const isoDate = (value: unknown): string | null =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;

const cleanAmount = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.round(value) : null;

interface RawResponse {
  documentType?: unknown;
  confidence?: unknown;
  summary?: unknown;
  proposal?: {
    kind?: unknown;
    obligationId?: unknown;
    filedDate?: unknown;
    srn?: unknown;
    eventType?: unknown;
    eventDate?: unknown;
    description?: unknown;
    amountInr?: unknown;
    meetingType?: unknown;
    meetingDate?: unknown;
    attendeeCount?: unknown;
    reason?: unknown;
  };
}

function buildPrompt(context: CompanyContext, originalName: string, extractedText: string): string {
  const openObligations = context.snapshot.statuses
    .filter((s) => s.state !== "completed" && s.state !== "not-applicable")
    .map((s) => `- id: ${s.id} | ${s.formCode ?? "no e-form"} | ${s.title} | due ${s.dueDate}`)
    .join("\n");

  return [
    "Classify the uploaded document below and propose AT MOST one action, as strict JSON.",
    "",
    "RESPONSE SHAPE (JSON only, no prose):",
    `{
  "documentType": one of ${DOCUMENT_TYPES.join(" | ")},
  "confidence": 0 to 1,
  "summary": "one or two sentences on what the document is",
  "proposal": one of
    { "kind": "mark-filing-filed", "obligationId": "<id from OPEN OBLIGATIONS below>", "filedDate": "YYYY-MM-DD" or null, "srn": "<SRN exactly as printed in the document>" or null, "reason": "..." }
    { "kind": "record-event", "eventType": one of ${EVENT_TYPES.join(" | ")}, "eventDate": "YYYY-MM-DD" or null, "description": "...", "amountInr": whole rupees or null, "reason": "..." }
    { "kind": "record-meeting", "meetingType": "board" | "agm" | "egm", "meetingDate": "YYYY-MM-DD" or null, "attendeeCount": number or null, "reason": "..." }
    { "kind": "none", "reason": "..." }
}`,
    "",
    "HARD RULES FOR THE PROPOSAL",
    "- NEVER guess a date, SRN or amount. If it is not stated in the document, emit null. A guessed SRN written into a statutory register is worse than no proposal.",
    "- mark-filing-filed only when the document is an MCA challan or e-form acknowledgement AND it clearly matches one of the OPEN OBLIGATIONS listed — use that obligation's id verbatim.",
    "- record-event only for a document evidencing a statutory event (a board resolution appointing a director, a sanction letter creating a charge).",
    "- record-meeting only for signed minutes or a notice evidencing a meeting actually held.",
    "- When in doubt: kind \"none\" with the reason.",
    "",
    "COMPANY FILE (computed by the rule engine — the only source of company fact):",
    buildCompanyFile(context),
    "",
    "OPEN OBLIGATIONS (the only valid targets for mark-filing-filed):",
    openObligations || "- none",
    "",
    `UPLOADED DOCUMENT — "${originalName}":`,
    "-----",
    extractedText || "(no text could be extracted)",
    "-----"
  ].join("\n");
}

/** Exported for tests — the trust rules live here and deserve direct coverage. */
export function coerceProposal(raw: RawResponse["proposal"], context: CompanyContext, extractedText: string): DocumentProposal {
  const reason = typeof raw?.reason === "string" ? raw.reason : "";
  const kind = coerce(raw?.kind, ["mark-filing-filed", "record-event", "record-meeting", "none"] as const);

  if (kind === "mark-filing-filed") {
    const openIds = new Set(
      context.snapshot.statuses.filter((s) => s.state !== "completed" && s.state !== "not-applicable").map((s) => s.id)
    );
    const obligationId = typeof raw?.obligationId === "string" ? raw.obligationId : "";
    if (!openIds.has(obligationId)) {
      return { kind: "none", reason: "The model proposed marking a filing that is not among this company's open obligations." };
    }
    // Grounding check: an SRN must appear verbatim in the document text.
    const srnRaw = typeof raw?.srn === "string" ? raw.srn.trim() : null;
    const srn = srnRaw && extractedText.includes(srnRaw) ? srnRaw : null;
    return { kind, obligationId, filedDate: isoDate(raw?.filedDate), srn, reason };
  }

  if (kind === "record-event") {
    const eventType = coerce(raw?.eventType, EVENT_TYPES);
    if (!eventType) return { kind: "none", reason: "The model proposed an event type that does not exist." };
    return {
      kind,
      eventType,
      eventDate: isoDate(raw?.eventDate),
      description: typeof raw?.description === "string" ? raw.description : "",
      amountInr: cleanAmount(raw?.amountInr),
      reason
    };
  }

  if (kind === "record-meeting") {
    const meetingType = coerce(raw?.meetingType, ["board", "agm", "egm"] as const);
    if (!meetingType) return { kind: "none", reason: "The model proposed a meeting type that does not exist." };
    const attendeeCount =
      typeof raw?.attendeeCount === "number" && Number.isFinite(raw.attendeeCount) && raw.attendeeCount >= 0
        ? Math.round(raw.attendeeCount)
        : null;
    return { kind, meetingType, meetingDate: isoDate(raw?.meetingDate), attendeeCount, reason };
  }

  return { kind: "none", reason: reason || "No action identified." };
}

export async function classifyDocument(
  context: CompanyContext,
  document: { originalName: string; extractedText: string }
): Promise<DocumentClassification | null> {
  if (!isAiConfigured()) return null;
  if (!document.extractedText.trim()) return null;

  try {
    const client = getClient(AI_TIMEOUT_MS.classify);
    const completion = await client.chat.completions.create({
      model: aiConfig.chatModel,
      messages: [
        { role: "system", content: CS_SYSTEM_PROMPT },
        { role: "user", content: buildPrompt(context, document.originalName, document.extractedText) }
      ],
      temperature: 0
    });

    const raw = parseJsonObject<RawResponse>(completion.choices[0]?.message?.content ?? "");
    if (!raw) return null;

    const documentType = coerce(raw.documentType, DOCUMENT_TYPES) ?? "other";
    const confidence =
      typeof raw.confidence === "number" && Number.isFinite(raw.confidence)
        ? Math.max(0, Math.min(1, raw.confidence))
        : 0;

    return {
      documentType,
      confidence,
      summary: typeof raw.summary === "string" ? raw.summary : "",
      proposal: coerceProposal(raw.proposal, context, document.extractedText)
    };
  } catch {
    // Classification is best-effort; the document is already stored either way.
    return null;
  }
}
