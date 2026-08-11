/**
 * The Company Secretary advisor / copilot.
 *
 * With a DeepSeek key it runs a grounded chat completion over the company file. Without
 * one it answers from the rule engine directly, through a small intent router. The offline
 * path is not a stub — every number it quotes comes from the same engine the live path is
 * grounded in, so the product stays usable with no model at all.
 *
 * Modes: "ask" (Q&A, multi-turn) and "brief" (short morning brief). Optional selection
 * context and trailing ```sachiv-actions proposals (assist only — never writes the DB).
 */

import { formatInr } from "@/lib/companies-act/classification";
import { nextBoardMeetingWindow } from "@/lib/companies-act/meetings";
import {
  AI_TIMEOUT_MS,
  COPILOT_ACTIONS_PROMPT,
  CS_SYSTEM_PROMPT,
  aiConfig,
  getClient,
  isAiConfigured
} from "@/lib/ai/client";
import { buildCompanyFile } from "@/lib/ai/context";
import type { AdvisorMode, ChatMessage, CopilotContext } from "@/lib/ai/copilot-types";
import { nextAction } from "@/lib/guidance";
import type { CompanyContext } from "@/lib/repository";
import type { ObligationStatus } from "@/lib/types";

type Intent =
  | "attention"
  | "exposure"
  | "applicability"
  | "agm"
  | "board-meetings"
  | "registers"
  | "charges"
  | "calendar"
  | "brief";

const INTENT_PATTERNS: [Intent, RegExp][] = [
  ["exposure", /penalt|fine|exposure|additional fee|how much|cost of|late fee/i],
  ["agm", /\bagm\b|annual general meeting|general meeting|s\.?\s*96|extension/i],
  ["board-meetings", /board meeting|s\.?\s*173|quorum|120 day|next meeting/i],
  ["registers", /register|minute book|statutory book|mgt-1|mbp-4|ben-3/i],
  ["charges", /charge|chg-1|chg-4|mortgage|hypotheca|s\.?\s*77|condonation/i],
  ["applicability", /applicab|do we need|secretarial audit|csr|internal audit|woman director|independent director|company secretary|kmp|committee|demat/i],
  ["calendar", /calendar|due date|upcoming|when is|deadline|next filing/i],
  ["attention", /overdue|attention|urgent|priority|what should|what do i|risk/i]
];

function classify(question: string): Intent {
  for (const [intent, pattern] of INTENT_PATTERNS) {
    if (pattern.test(question)) return intent;
  }
  return "brief";
}

const bullet = (o: ObligationStatus) =>
  `- **${o.formCode ?? "No e-form"}** — ${o.title}. Due **${o.dueDate}**${
    o.state === "overdue" ? ` (**${Math.abs(o.daysRemaining)} days overdue**)` : ` (${o.daysRemaining} days)`
  }. ${o.dueDateBasis} [${o.citations.map((c) => c.provision).join(", ")}]`;

function actionsFence(actions: unknown[]): string {
  if (!actions.length) return "";
  return `\n\n\`\`\`sachiv-actions\n${JSON.stringify(actions, null, 2)}\n\`\`\``;
}

function offlineBrief(context: CompanyContext): string {
  const { company, snapshot } = context;
  const action = nextAction(snapshot);
  const worst = snapshot.overdue[0] ?? snapshot.dueSoon[0] ?? null;
  const lines = [
    `## ${company.name}`,
    `**As at ${snapshot.asOf}** · health **${snapshot.healthScore}/100** (grade ${snapshot.healthGrade})`,
    "",
    "### Brief",
    snapshot.overdue.length
      ? `- **${snapshot.overdue.length} overdue** — worst first: ${snapshot.overdue
          .slice(0, 2)
          .map((o) => `**${o.formCode ?? o.title}** (due ${o.dueDate})`)
          .join("; ")}.`
      : "- Nothing is overdue.",
    snapshot.dueSoon.length
      ? `- **${snapshot.dueSoon.length} due within 30 days** — next: **${snapshot.dueSoon[0].formCode ?? snapshot.dueSoon[0].title}** on **${snapshot.dueSoon[0].dueDate}**.`
      : "- Nothing falls due in the next 30 days.",
    snapshot.totalAdditionalFeeInr || snapshot.totalCompanyPenaltyInr
      ? `- Exposure running: additional fee **${formatInr(snapshot.totalAdditionalFeeInr)}**, company penalty **${formatInr(snapshot.totalCompanyPenaltyInr)}**.`
      : "- No late-filing exposure is running.",
    "",
    action
      ? `**Start here.** ${action.title} — ${action.why}`
      : "**Start here.** All clear in the window — record events as they happen."
  ];

  const actions: unknown[] = [];
  if (action?.obligationId) {
    actions.push({ type: "open-tab", tab: "calendar", obligationId: action.obligationId });
  } else if (worst) {
    actions.push({ type: "open-tab", tab: "calendar", obligationId: worst.id });
  }
  if (snapshot.overdue.length || snapshot.dueSoon.length) {
    actions.push({
      type: "open-draft",
      documentType: "compliance-status-letter",
      subject: "Compliance status for the Board",
      facts: `As at ${snapshot.asOf}: ${snapshot.overdue.length} overdue, ${snapshot.dueSoon.length} due within 30 days.`
    });
  }

  return (
    lines.join("\n") +
    actionsFence(actions) +
    `\n\n*Offline brief — from the rule engine. Set \`DEEPSEEK_API_KEY\` for ${aiConfig.displayName} narrative.*`
  );
}

function offlineObligation(context: CompanyContext, obligationId: string, question: string): string | null {
  const o = context.snapshot.statuses.find((s) => s.id === obligationId);
  if (!o) return null;
  const head = `## ${o.formCode ?? "Obligation"}\n**${o.title}**`;
  const body = [
    head,
    "",
    `- Due **${o.dueDate}** (${o.state === "overdue" ? `${Math.abs(o.daysRemaining)} days overdue` : `${o.daysRemaining} days remaining`})`,
    `- Basis: ${o.dueDateBasis}`,
    `- ${o.description}`,
    o.exposure
      ? `- Exposure at ${o.exposure.daysLate} days late: additional fee **${formatInr(o.exposure.additionalFeeInr)}**, company penalty **${formatInr(o.exposure.companyPenaltyInr)}**, officer **${formatInr(o.exposure.officerPenaltyInr)}**. ${o.exposure.additionalFeeBasis}`
      : null,
    `- Provisions: ${o.citations.map((c) => c.provision).join(", ")}`,
    "",
    `Your question: ${question}`
  ]
    .filter(Boolean)
    .join("\n");

  const actions: unknown[] = [
    { type: "open-tab", tab: "calendar", obligationId: o.id }
  ];
  if (o.state === "overdue" || o.state === "due-soon" || o.state === "upcoming") {
    actions.push({
      type: "open-draft",
      documentType: o.formCode?.startsWith("CHG") ? "condonation-brief" : "compliance-status-letter",
      subject: o.title,
      facts: `${o.formCode ?? ""} due ${o.dueDate}. ${o.dueDateBasis}`
    });
  }
  return body + actionsFence(actions);
}

function offlineDay(context: CompanyContext, date: string, obligationIds: string[]): string {
  const items =
    obligationIds.length > 0
      ? context.snapshot.statuses.filter((s) => obligationIds.includes(s.id))
      : context.snapshot.statuses.filter((s) => s.dueDate === date && s.state !== "not-applicable");
  const open = items.filter((s) => s.state !== "completed");
  const lines = [
    `## Due on **${date}**`,
    open.length ? open.map(bullet).join("\n") : "Nothing open falls on this date.",
    "",
    open[0]
      ? `**Start here.** ${open[0].formCode ?? open[0].title} — ${open[0].state === "overdue" ? "already overdue." : `due in ${open[0].daysRemaining} days.`}`
      : "No open items on this day."
  ];
  const actions: unknown[] = open[0]
    ? [{ type: "open-tab", tab: "calendar", obligationId: open[0].id }]
    : [{ type: "open-tab", tab: "calendar" }];
  return lines.join("\n") + actionsFence(actions);
}

function offlineAnswer(context: CompanyContext, question: string, selection?: CopilotContext): string {
  if (selection?.kind === "obligation") {
    const hit = offlineObligation(context, selection.obligationId, question);
    if (hit) {
      return (
        hit +
        `\n\n*Offline mode — from the rule engine. Set \`DEEPSEEK_API_KEY\` for ${aiConfig.displayName} narrative.*`
      );
    }
  }
  if (selection?.kind === "day") {
    return (
      offlineDay(context, selection.date, selection.obligationIds) +
      `\n\n*Offline mode — from the rule engine. Set \`DEEPSEEK_API_KEY\` for ${aiConfig.displayName} narrative.*`
    );
  }
  if (selection?.kind === "next-action") {
    const action = nextAction(context.snapshot);
    const head = `## Start here\n**${selection.title}** (${selection.severity})`;
    const body = [
      head,
      "",
      selection.why,
      action?.steps?.length
        ? ["", "### Method", ...action.steps.map((s, i) => `${i + 1}. ${s}`)].join("\n")
        : "",
      selection.obligationId
        ? `\nOpen the calendar on obligation \`${selection.obligationId}\` to mark progress or file.`
        : "",
      "",
      `Your question: ${question}`
    ]
      .filter(Boolean)
      .join("\n");
    const actions = selection.obligationId
      ? [{ type: "open-tab", tab: "calendar", obligationId: selection.obligationId }]
      : [{ type: "open-tab", tab: "findings" }];
    return (
      body +
      actionsFence(actions) +
      `\n\n*Offline mode — from the rule engine. Set \`DEEPSEEK_API_KEY\` for ${aiConfig.displayName} narrative.*`
    );
  }
  if (selection?.kind === "finding") {
    const finding = context.snapshot.findings.find((f) => f.key === selection.key);
    const body = [
      `## Finding · ${selection.title}`,
      finding ? finding.detail : "See the Findings tab for the full detail.",
      finding?.citations?.length
        ? `Provisions: ${finding.citations.map((c) => c.provision).join(", ")}`
        : "",
      "",
      `Your question: ${question}`
    ]
      .filter(Boolean)
      .join("\n");
    return (
      body +
      actionsFence([{ type: "open-tab", tab: "findings" }]) +
      `\n\n*Offline mode — from the rule engine. Set \`DEEPSEEK_API_KEY\` for ${aiConfig.displayName} narrative.*`
    );
  }

  const { company, snapshot, meetings } = context;
  const intent = classify(question);
  const head = `## ${company.name}\n**As at ${snapshot.asOf}** · health **${snapshot.healthScore}/100** (grade ${snapshot.healthGrade})`;
  const footer = `\n\n*Offline mode — answered directly from the rule engine. Set \`DEEPSEEK_API_KEY\` in \`.env\` for ${aiConfig.displayName} narrative answers over the same facts.*`;
  const action = nextAction(snapshot);
  const attentionActions = action?.obligationId
    ? actionsFence([{ type: "open-tab", tab: "calendar", obligationId: action.obligationId }])
    : "";

  switch (intent) {
    case "exposure": {
      const priced = snapshot.overdue.filter((o) => o.exposure);
      if (!priced.length) return `${head}\n\n## Exposure\nNothing is currently overdue, so no additional fee or penalty is running.${footer}`;
      return (
        [
          head,
          "",
          "## Late-filing exposure",
          `Aggregate: additional fee **${formatInr(snapshot.totalAdditionalFeeInr)}**, company penalty **${formatInr(snapshot.totalCompanyPenaltyInr)}**, officer penalty **${formatInr(snapshot.totalOfficerPenaltyInr)}**.`,
          "",
          "## By item",
          ...priced.map(
            (o) =>
              `- **${o.formCode}** (${o.exposure!.daysLate} days late): additional fee **${formatInr(o.exposure!.additionalFeeInr)}** — ${o.exposure!.additionalFeeBasis} Penalty: company **${formatInr(o.exposure!.companyPenaltyInr)}**, each officer in default **${formatInr(o.exposure!.officerPenaltyInr)}**. ${o.exposure!.penaltyBasis}`
          ),
          "",
          "## Note",
          "The additional fee is payable to the Registrar with the belated form under s.403. The penalty is separate and is imposed by the adjudicating officer under the operative section — paying the fee does not extinguish it."
        ].join("\n") +
        attentionActions +
        footer
      );
    }

    case "agm": {
      const agmFindings = snapshot.findings.filter((f) => f.key.startsWith("agm"));
      const agmObligation = snapshot.statuses.find((o) => o.id.includes(":agm:"));
      return (
        [
          head,
          "",
          "## Annual general meeting",
          ...(snapshot.profile.requiresAgm
            ? [
                agmObligation
                  ? `Due **${agmObligation.dueDate}**. ${agmObligation.dueDateBasis}`
                  : "No AGM obligation is currently open in the calendar window.",
                "",
                "Notice must give **21 clear days**, excluding both the day of despatch and the day of the meeting (s.101(1)). Shorter notice needs the consent of not less than **95%** of the members entitled to vote.",
                `Quorum: **${company.companyClass === "private" ? 2 : company.numberOfMembers <= 1000 ? 5 : company.numberOfMembers <= 5000 ? 15 : 30} members personally present** (s.103(1)).`
              ]
            : [
                "This is a **One Person Company**, which s.96(1) exempts from holding an AGM. Business is entered in the minutes book and signed by the sole member under s.122(3)."
              ]),
          ...(agmFindings.length ? ["", "## Findings", ...agmFindings.map((f) => `- **${f.title}** — ${f.detail}`)] : [])
        ].join("\n") +
        actionsFence(
          agmObligation
            ? [
                { type: "open-tab", tab: "calendar", obligationId: agmObligation.id },
                {
                  type: "open-draft",
                  documentType: "agm-notice",
                  subject: "Annual general meeting",
                  facts: `AGM due ${agmObligation.dueDate}. ${agmObligation.dueDateBasis}`
                }
              ]
            : []
        ) +
        footer
      );
    }

    case "board-meetings": {
      const lastBoard =
        meetings
          .filter((m) => m.meetingType === "board")
          .map((m) => m.meetingDate)
          .sort()
          .pop() ?? null;
      const window = nextBoardMeetingWindow({ company, lastBoardMeetingDate: lastBoard, asOf: snapshot.asOf });
      const findings = snapshot.findings.filter((f) => f.key.includes("board-meeting"));
      return (
        [
          head,
          "",
          "## Board meetings",
          snapshot.profile.hasBoardMeetingRelaxation
            ? "The **s.173(5) relaxation** applies: one meeting in each half of the calendar year, at least **90 days** apart."
            : "The standard s.173(1) regime applies: at least **four meetings** a calendar year, with not more than **120 days** between consecutive meetings.",
          "",
          `Last recorded meeting: **${lastBoard ?? "none"}**.`,
          `Next meeting must be held by **${window.latestDate}**, with notice issued by **${window.latestNoticeDate}** to give the 7 days required by s.173(3).`,
          `Basis: ${window.basis}`,
          ...(findings.length ? ["", "## Findings", ...findings.map((f) => `- **${f.title}** — ${f.detail}`)] : [])
        ].join("\n") +
        actionsFence([
          {
            type: "open-draft",
            documentType: "board-meeting-notice",
            subject: "Ordinary board business",
            meetingDate: window.latestDate
          }
        ]) +
        footer
      );
    }

    case "registers": {
      const missing = context.registers.filter((r) => !r.isMaintained);
      return (
        [
          head,
          "",
          "## Statutory registers",
          missing.length
            ? `**${missing.length}** register(s) are not maintained: ${missing.map((r) => `**${r.registerCode}**`).join(", ")}.`
            : "Every applicable register is recorded as maintained.",
          ...snapshot.findings.filter((f) => f.key.startsWith("register-")).map((f) => `\n- **${f.title}** — ${f.detail}`)
        ].join("\n") +
        actionsFence([{ type: "open-tab", tab: "registers" }]) +
        footer
      );
    }

    case "charges": {
      const chargeItems = snapshot.statuses.filter((o) => o.formCode?.startsWith("CHG"));
      const chargeFindings = snapshot.findings.filter((f) => f.key.startsWith("outer-limit-"));
      return (
        [
          head,
          "",
          "## Charges",
          chargeItems.length ? chargeItems.map(bullet).join("\n") : "No charge filings are open.",
          "",
          "## The windows that matter",
          "- **30 days** from creation at normal fee (s.77(1)).",
          "- **60 days** on additional fee — 6 times the normal fee, 3 times for a small company or OPC.",
          "- **120 days** on additional fee plus an ad valorem fee of 0.05% of the amount secured, capped at ₹5 lakh (0.025% capped at ₹1 lakh for a small company or OPC).",
          "- **Beyond 120 days the Registrar cannot register it at all** — condonation under s.87 in Form CHG-8 is the only route, and until registration the charge is void against the liquidator and other creditors under s.77(3).",
          ...(chargeFindings.length
            ? ["", "## Findings", ...chargeFindings.map((f) => `- **${f.title}** — ${f.detail}`)]
            : [])
        ].join("\n") +
        actionsFence(
          chargeItems[0]
            ? [
                { type: "open-tab", tab: "calendar", obligationId: chargeItems[0].id },
                {
                  type: "open-draft",
                  documentType: "condonation-brief",
                  subject: chargeItems[0].title,
                  facts: chargeItems[0].dueDateBasis
                }
              ]
            : []
        ) +
        footer
      );
    }

    case "applicability": {
      const applies = snapshot.profile.applicability.filter((a) => a.applicable);
      const doesNot = snapshot.profile.applicability.filter((a) => !a.applicable);
      return (
        [
          head,
          "",
          "## What applies",
          applies.length
            ? applies
                .map(
                  (a) =>
                    `- **${a.label}** — ${a.reason}\n  - Requirement: ${a.requirement}\n  - [${a.citations.map((c) => c.provision).join(", ")}]`
                )
                .join("\n")
            : "Nothing beyond the baseline obligations that apply to every company.",
          "",
          "## What does not",
          doesNot.map((a) => `- **${a.label}** — ${a.reason}`).join("\n")
        ].join("\n") +
        actionsFence([{ type: "open-tab", tab: "applicability" }]) +
        footer
      );
    }

    case "calendar": {
      return (
        [
          head,
          "",
          "## Due within 30 days",
          snapshot.dueSoon.length ? snapshot.dueSoon.map(bullet).join("\n") : "Nothing falls due in the next 30 days.",
          "",
          "## Upcoming",
          snapshot.upcoming.slice(0, 10).map(bullet).join("\n") || "Nothing further in the calendar window."
        ].join("\n") +
        attentionActions +
        footer
      );
    }

    case "attention":
    case "brief":
    default: {
      const critical = snapshot.findings.filter((f) => f.severity === "critical");
      const high = snapshot.findings.filter((f) => f.severity === "high");
      return (
        [
          head,
          "",
          "## What needs attention now",
          snapshot.overdue.length ? snapshot.overdue.map(bullet).join("\n") : "Nothing is overdue.",
          "",
          "## Due within 30 days",
          snapshot.dueSoon.length ? snapshot.dueSoon.map(bullet).join("\n") : "Nothing falls due in the next 30 days.",
          ...(critical.length || high.length
            ? [
                "",
                "## Governance findings",
                ...[...critical, ...high].map(
                  (f) =>
                    `- **[${f.severity}] ${f.title}** — ${f.detail} [${f.citations.map((c) => c.provision).join(", ")}]`
                )
              ]
            : []),
          "",
          "## Exposure",
          snapshot.totalAdditionalFeeInr || snapshot.totalCompanyPenaltyInr
            ? `Additional fee **${formatInr(snapshot.totalAdditionalFeeInr)}**, company penalty **${formatInr(snapshot.totalCompanyPenaltyInr)}**, officer penalty **${formatInr(snapshot.totalOfficerPenaltyInr)}**.`
            : "No late-filing exposure is running.",
          action ? `\n**Start here.** ${action.title} — ${action.why}` : ""
        ].join("\n") +
        attentionActions +
        footer
      );
    }
  }
}

function formatSelection(selection?: CopilotContext): string {
  if (!selection || selection.kind === "company") return "";
  if (selection.kind === "obligation") {
    return [
      "## SELECTION (user is looking at this obligation)",
      `id: ${selection.obligationId}`,
      `form: ${selection.formCode ?? "none"}`,
      `title: ${selection.title}`,
      `due: ${selection.dueDate}`,
      `state: ${selection.state}`,
      "Answer with this item in focus. Use only figures from the company file."
    ].join("\n");
  }
  if (selection.kind === "day") {
    return [
      "## SELECTION (user is looking at this calendar day)",
      `date: ${selection.date}`,
      `obligation ids: ${selection.obligationIds.join(", ") || "(none listed)"}`,
      "Explain what falls on this day and what to do first."
    ].join("\n");
  }
  if (selection.kind === "next-action") {
    return [
      "## SELECTION (priority Start-here action)",
      `title: ${selection.title}`,
      `severity: ${selection.severity}`,
      `why: ${selection.why}`,
      `obligationId: ${selection.obligationId ?? "none"}`,
      "Guide the CS through this action first. Use only company-file figures."
    ].join("\n");
  }
  return [
    "## SELECTION (user is looking at this finding)",
    `key: ${selection.key}`,
    `title: ${selection.title}`
  ].join("\n");
}

function buildLiveMessages(input: {
  context: CompanyContext;
  mode: AdvisorMode;
  question?: string;
  messages?: ChatMessage[];
  selection?: CopilotContext;
}): { role: "system" | "user" | "assistant"; content: string }[] {
  const file = buildCompanyFile(input.context);
  const selection = formatSelection(input.selection);
  const system = CS_SYSTEM_PROMPT + "\n" + COPILOT_ACTIONS_PROMPT;

  if (input.mode === "brief") {
    const action = nextAction(input.context.snapshot);
    return [
      { role: "system", content: system },
      {
        role: "user",
        content: [
          "COMPANY FILE",
          file,
          "",
          selection,
          "",
          "TASK: Write a morning brief for the Company Secretary. At most 120 words.",
          "Three short bullets: (1) worst risk right now, (2) next filing or meeting that matters, (3) one exposure or governance note if any.",
          "End with one line: **Start here.** … matching the engine priority when possible.",
          action ? `Engine next-action title (repeat if still correct): ${action.title}` : "Engine next-action: nothing urgent.",
          "Bold every date and rupee figure. No preamble."
        ]
          .filter(Boolean)
          .join("\n")
      }
    ];
  }

  const history = (input.messages ?? []).slice(-6);
  const messages: { role: "system" | "user" | "assistant"; content: string }[] = [
    { role: "system", content: system },
    {
      role: "user",
      content: [
        "COMPANY FILE (authoritative — every date and figure below is computed; never recompute)",
        file,
        selection ? `\n${selection}` : ""
      ]
        .filter(Boolean)
        .join("\n")
    }
  ];

  for (const m of history) {
    messages.push({ role: m.role, content: m.content });
  }
  messages.push({ role: "user", content: `QUESTION\n${input.question!.trim()}` });
  return messages;
}

export interface AdvisorStream {
  mode: "live" | "offline";
  model: string;
  provider: string;
  /** The answer text, in order. Offline mode yields once; live mode yields per token batch. */
  chunks: AsyncGenerator<string>;
}

export interface AdvisorInput {
  context: CompanyContext;
  mode?: AdvisorMode;
  question?: string;
  messages?: ChatMessage[];
  selection?: CopilotContext;
}

function engineFallback(context: CompanyContext, question: string, reason: string, selection?: CopilotContext): string {
  return `${offlineAnswer(context, question, selection)}\n\n> **Answered from the rule engine** because ${aiConfig.displayName} did not respond (${reason}). The figures above are the computed ones and are unaffected.`;
}

/**
 * Streaming advisor: brief or ask, multi-turn, optional selection context.
 * Failure before the first token degrades to the rule-engine answer.
 */
export async function runAdvisorStream(input: AdvisorInput): Promise<AdvisorStream> {
  const mode: AdvisorMode = input.mode ?? "ask";
  const question = input.question?.trim() || "What needs attention right now?";
  const meta = { model: aiConfig.chatModel, provider: aiConfig.displayName };

  if (!isAiConfigured()) {
    return {
      ...meta,
      mode: "offline",
      chunks: (async function* () {
        yield mode === "brief" ? offlineBrief(input.context) : offlineAnswer(input.context, question, input.selection);
      })()
    };
  }

  const timeout = mode === "brief" ? AI_TIMEOUT_MS.brief : AI_TIMEOUT_MS.advisor;
  let stream: AsyncIterable<{ choices: { delta?: { content?: string | null } }[] }>;
  try {
    const client = getClient(timeout);
    stream = await client.chat.completions.create({
      model: aiConfig.chatModel,
      temperature: mode === "brief" ? 0.15 : 0.2,
      stream: true,
      messages: buildLiveMessages({
        context: input.context,
        mode,
        question,
        messages: input.messages,
        selection: input.selection
      })
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "the model call failed";
    return {
      ...meta,
      mode: "offline",
      chunks: (async function* () {
        yield mode === "brief"
          ? `${offlineBrief(input.context)}\n\n> **Brief from the rule engine** (${reason}).`
          : engineFallback(input.context, question, reason, input.selection);
      })()
    };
  }

  return {
    ...meta,
    mode: "live",
    chunks: (async function* () {
      let emittedAnything = false;
      try {
        for await (const part of stream) {
          const delta = part.choices[0]?.delta?.content;
          if (delta) {
            emittedAnything = true;
            yield delta;
          }
        }
        if (!emittedAnything) {
          yield mode === "brief"
            ? offlineBrief(input.context)
            : engineFallback(input.context, question, "the model returned an empty response", input.selection);
        }
      } catch (error) {
        const reason = error instanceof Error ? error.message : "the stream failed";
        if (emittedAnything) {
          yield `\n\n---\n\n> **The answer broke off here** (${reason}). The rule engine's own answer follows.\n\n${
            mode === "brief" ? offlineBrief(input.context) : offlineAnswer(input.context, question, input.selection)
          }`;
        } else {
          yield mode === "brief"
            ? offlineBrief(input.context)
            : engineFallback(input.context, question, reason, input.selection);
        }
      }
    })()
  };
}
