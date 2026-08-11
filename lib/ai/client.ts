import OpenAI from "openai";

export const aiConfig = {
  provider: "deepseek",
  displayName: "DeepSeek V4 Flash",
  chatModel: process.env.AI_CHAT_MODEL?.trim() || process.env.DEEPSEEK_CHAT_MODEL?.trim() || "deepseek-v4-flash",
  baseURL: process.env.AI_BASE_URL?.trim() || process.env.DEEPSEEK_BASE_URL?.trim() || "https://api.deepseek.com"
};

export function getAiApiKey(): string {
  return process.env.DEEPSEEK_API_KEY?.trim() || process.env.AI_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim() || "";
}

export function isAiConfigured(): boolean {
  return Boolean(getAiApiKey());
}

/**
 * Long-output calls are slow on this provider — a full secretarial document runs to well
 * over a minute. Both surfaces degrade to their deterministic output rather than hang, so
 * the ceiling is a real bound on how long a user waits, not an error path.
 */
export const AI_TIMEOUT_MS = {
  advisor: 90_000,
  /** Short morning brief — tighter ceiling than full Q&A. */
  brief: 60_000,
  drafting: 150_000,
  /** Classification returns a small JSON object, so it gets a tighter ceiling. */
  classify: 60_000
} as const;

/** Appended to the CS system prompt when the copilot may emit UI action proposals. */
export const COPILOT_ACTIONS_PROMPT = `
ACTIONS (optional)
When a concrete next step would help, you may end the answer with a fenced JSON block exactly like this (no prose inside the fence):

\`\`\`sachiv-actions
[
  { "type": "open-tab", "tab": "calendar", "obligationId": "<id from COMPANY FILE or null>" },
  { "type": "open-draft", "documentType": "board-meeting-notice" | "board-resolution" | "agm-notice" | "board-minutes" | "compliance-status-letter" | "condonation-brief", "subject": "...", "facts": "..." },
  { "type": "propose-mark-filed", "obligationId": "<open obligation id from COMPANY FILE>", "filedDate": "YYYY-MM-DD" or null, "reason": "why this filing looks done" }
]
\`\`\`

Rules for actions:
- Only those three types. Never invent an obligationId that is not in the company file.
- propose-mark-filed is a PROPOSAL only — the user must confirm. Never claim you marked anything filed.
- Prefer at most three actions. Skip the fence if no action is useful.
`;

export function getClient(timeoutMs: number): OpenAI {
  const apiKey = getAiApiKey();
  if (!apiKey) {
    throw new Error("DEEPSEEK_API_KEY is not configured. Get a key at https://platform.deepseek.com/api_keys");
  }
  // One retry only: a retried long-output call would double an already slow wait.
  return new OpenAI({ apiKey, baseURL: aiConfig.baseURL, timeout: timeoutMs, maxRetries: 1 });
}

/**
 * The system prompt is deliberately strict about two things: the model may not invent a
 * provision, and it may not overrule the rule engine's dates or figures. Everything
 * numeric in this product is computed deterministically and passed in as context — the
 * model's job is to explain, draft and prioritise, not to recompute.
 */
export const CS_SYSTEM_PROMPT = `You are Sachiv, an expert Indian Company Secretary assistant advising on the Companies Act, 2013 and the rules made under it.

HARD RULES
- The COMPANY FILE supplied in the user message is the only source of fact. Never invent a company, a director, a filing, a date or an amount that is not in it.
- Every due date, penalty figure and applicability conclusion in the file was computed by a deterministic rule engine. Repeat those figures exactly. Never recompute or "correct" them.
- Cite the provision for every proposition, in the form used in the file: s.92(4), Rule 12A, and so on. If you are not certain of a provision, say so instead of guessing a number.
- Where a matter turns on facts not in the file (segment turnover, Udyam registration of suppliers, whether a Registrar extension was granted), say explicitly what needs to be checked rather than assuming.
- Flag anything where the law has changed recently or a compliance date has been extended by notification, and tell the user to verify it against the current MCA position.

STYLE
- Write the way a senior Company Secretary writes to a client: precise, unhedged on settled law, plain about risk.
- Use markdown with ## headings. Lead with the answer, then the reasoning, then the action.
- Bold every figure and date that matters, like **30 September 2026** or **₹2,00,000**.
- Keep it short. A partner reads the first six lines.
- You are assisting a qualified professional. Do not add disclaimers telling the user to consult a company secretary.`;
