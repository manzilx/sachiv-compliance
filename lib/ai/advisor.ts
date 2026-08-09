/**
 * The Company Secretary advisor.
 *
 * With a DeepSeek key it runs a grounded chat completion over the company file. Without
 * one it answers from the rule engine directly, through a small intent router. The offline
 * path is not a stub — every number it quotes comes from the same engine the live path is
 * grounded in, so the product stays usable with no model at all.
 */

import { formatInr } from "@/lib/companies-act/classification";
import { nextBoardMeetingWindow } from "@/lib/companies-act/meetings";
import { AI_TIMEOUT_MS, CS_SYSTEM_PROMPT, aiConfig, getClient, isAiConfigured } from "@/lib/ai/client";
import { buildCompanyFile } from "@/lib/ai/context";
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

function offlineAnswer(context: CompanyContext, question: string): string {
  const { company, snapshot, meetings } = context;
  const intent = classify(question);
  const head = `## ${company.name}\n**As at ${snapshot.asOf}** · health **${snapshot.healthScore}/100** (grade ${snapshot.healthGrade})`;
  const footer = `\n\n*Offline mode — answered directly from the rule engine. Set \`DEEPSEEK_API_KEY\` in \`.env\` for ${aiConfig.displayName} narrative answers over the same facts.*`;

  switch (intent) {
    case "exposure": {
      const priced = snapshot.overdue.filter((o) => o.exposure);
      if (!priced.length) return `${head}\n\n## Exposure\nNothing is currently overdue, so no additional fee or penalty is running.${footer}`;
      return [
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
      ].join("\n") + footer;
    }

    case "agm": {
      const agmFindings = snapshot.findings.filter((f) => f.key.startsWith("agm"));
      const agmObligation = snapshot.statuses.find((o) => o.id.includes(":agm:"));
      return [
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
          : ["This is a **One Person Company**, which s.96(1) exempts from holding an AGM. Business is entered in the minutes book and signed by the sole member under s.122(3)."]),
        ...(agmFindings.length ? ["", "## Findings", ...agmFindings.map((f) => `- **${f.title}** — ${f.detail}`)] : [])
      ].join("\n") + footer;
    }

    case "board-meetings": {
      const lastBoard = meetings.filter((m) => m.meetingType === "board").map((m) => m.meetingDate).sort().pop() ?? null;
      const window = nextBoardMeetingWindow({ company, lastBoardMeetingDate: lastBoard, asOf: snapshot.asOf });
      const findings = snapshot.findings.filter((f) => f.key.includes("board-meeting"));
      return [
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
      ].join("\n") + footer;
    }

    case "registers": {
      const missing = context.registers.filter((r) => !r.isMaintained);
      return [
        head,
        "",
        "## Statutory registers",
        missing.length
          ? `**${missing.length}** register(s) are not maintained: ${missing.map((r) => `**${r.registerCode}**`).join(", ")}.`
          : "Every applicable register is recorded as maintained.",
        ...snapshot.findings
          .filter((f) => f.key.startsWith("register-"))
          .map((f) => `\n- **${f.title}** — ${f.detail}`)
      ].join("\n") + footer;
    }

    case "charges": {
      const chargeItems = snapshot.statuses.filter((o) => o.formCode?.startsWith("CHG"));
      const chargeFindings = snapshot.findings.filter((f) => f.key.startsWith("outer-limit-"));
      return [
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
        ...(chargeFindings.length ? ["", "## Findings", ...chargeFindings.map((f) => `- **${f.title}** — ${f.detail}`)] : [])
      ].join("\n") + footer;
    }

    case "applicability": {
      const applies = snapshot.profile.applicability.filter((a) => a.applicable);
      const doesNot = snapshot.profile.applicability.filter((a) => !a.applicable);
      return [
        head,
        "",
        "## What applies",
        applies.length
          ? applies.map((a) => `- **${a.label}** — ${a.reason}\n  - Requirement: ${a.requirement}\n  - [${a.citations.map((c) => c.provision).join(", ")}]`).join("\n")
          : "Nothing beyond the baseline obligations that apply to every company.",
        "",
        "## What does not",
        doesNot.map((a) => `- **${a.label}** — ${a.reason}`).join("\n")
      ].join("\n") + footer;
    }

    case "calendar": {
      return [
        head,
        "",
        "## Due within 30 days",
        snapshot.dueSoon.length ? snapshot.dueSoon.map(bullet).join("\n") : "Nothing falls due in the next 30 days.",
        "",
        "## Upcoming",
        snapshot.upcoming.slice(0, 10).map(bullet).join("\n") || "Nothing further in the calendar window."
      ].join("\n") + footer;
    }

    case "attention":
    case "brief":
    default: {
      const critical = snapshot.findings.filter((f) => f.severity === "critical");
      const high = snapshot.findings.filter((f) => f.severity === "high");
      return [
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
              ...[...critical, ...high].map((f) => `- **[${f.severity}] ${f.title}** — ${f.detail} [${f.citations.map((c) => c.provision).join(", ")}]`)
            ]
          : []),
        "",
        "## Exposure",
        snapshot.totalAdditionalFeeInr || snapshot.totalCompanyPenaltyInr
          ? `Additional fee **${formatInr(snapshot.totalAdditionalFeeInr)}**, company penalty **${formatInr(snapshot.totalCompanyPenaltyInr)}**, officer penalty **${formatInr(snapshot.totalOfficerPenaltyInr)}**.`
          : "No late-filing exposure is running."
      ].join("\n") + footer;
    }
  }
}

export interface AdvisorStream {
  mode: "live" | "offline";
  model: string;
  provider: string;
  /** The answer text, in order. Offline mode yields once; live mode yields per token batch. */
  chunks: AsyncGenerator<string>;
}

function engineFallback(context: CompanyContext, question: string, reason: string): string {
  // Never leave the user with nothing: the rule engine can answer this question itself.
  return `${offlineAnswer(context, question)}\n\n> **Answered from the rule engine** because ${aiConfig.displayName} did not respond (${reason}). The figures above are the computed ones and are unaffected.`;
}

/**
 * Streaming advisor, mirroring the drafting pattern: the answer reaches the screen as the
 * model writes it, failure before the first token degrades to the rule-engine answer, and
 * a break mid-answer appends the rule-engine answer under a clearly marked note.
 */
export async function runAdvisorStream(input: { context: CompanyContext; question: string }): Promise<AdvisorStream> {
  const { context, question } = input;
  const meta = { model: aiConfig.chatModel, provider: aiConfig.displayName };

  if (!isAiConfigured()) {
    return {
      ...meta,
      mode: "offline",
      chunks: (async function* () {
        yield offlineAnswer(context, question);
      })()
    };
  }

  let stream: AsyncIterable<{ choices: { delta?: { content?: string | null } }[] }>;
  try {
    const client = getClient(AI_TIMEOUT_MS.advisor);
    stream = await client.chat.completions.create({
      model: aiConfig.chatModel,
      temperature: 0.2,
      stream: true,
      messages: [
        { role: "system", content: CS_SYSTEM_PROMPT },
        {
          role: "user",
          content: `COMPANY FILE\n${buildCompanyFile(context)}\n\nQUESTION\n${question}`
        }
      ]
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "the model call failed";
    return {
      ...meta,
      mode: "offline",
      chunks: (async function* () {
        yield engineFallback(context, question, reason);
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
        if (!emittedAnything) yield engineFallback(context, question, "the model returned an empty response");
      } catch (error) {
        const reason = error instanceof Error ? error.message : "the stream failed";
        if (emittedAnything) {
          yield `\n\n---\n\n> **The answer broke off here** (${reason}). The rule engine's own answer follows.\n\n${offlineAnswer(context, question)}`;
        } else {
          yield engineFallback(context, question, reason);
        }
      }
    })()
  };
}
