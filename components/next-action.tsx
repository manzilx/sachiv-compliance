"use client";

/**
 * The "Start here" panel — renders the single action the cascade chose. Dumb on purpose:
 * all ranking lives in lib/guidance.ts, this only displays the winner.
 */

import { useCopilotOptional } from "@/components/copilot-provider";
import { nextActionSelection } from "@/lib/ai/copilot-types";
import type { NextAction } from "@/lib/guidance";

export function NextActionPanel({
  action,
  completedSteps = [],
  onOpenCalendar
}: {
  action: NextAction | null;
  /** Ticked step indices from the winning obligation's playbook checklist. */
  completedSteps?: number[];
  onOpenCalendar: () => void;
}) {
  const copilot = useCopilotOptional();

  if (!action) {
    return (
      <div className="na-panel" data-severity="none">
        <div className="na-panel-rail" aria-hidden />
        <div className="na-panel-body">
          <div className="na-eyebrow">
            <span className="na-eyebrow-dot" aria-hidden />
            Start here
          </div>
          <div className="na-title">Nothing owed right now</div>
          <div className="na-why">
            Every obligation in the window is completed or recorded as not applicable. Record events as they happen — an
            appointment, a charge, an allotment — and their filings will appear here.
          </div>
          {copilot ? (
            <div className="na-footer">
              <button
                type="button"
                className="ask-sachiv"
                onClick={() =>
                  copilot.askAbout(
                    { kind: "company" },
                    { prompt: "Give me a short compliance health check for this company.", autoSend: true }
                  )
                }
              >
                Guide me · health check
              </button>
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="na-panel" data-severity={action.severity}>
      <div className="na-panel-rail" aria-hidden />
      <div className="na-panel-body">
        <div className="na-eyebrow">
          <span className="na-eyebrow-dot" aria-hidden />
          Start here
          {action.severity !== "low" ? (
            <span className={`badge badge-${action.severity === "medium" ? "medium" : action.severity}`}>
              {action.severity}
            </span>
          ) : null}
        </div>
        <div className="na-title">{action.title}</div>
        <div className="na-why">{action.why}</div>
        {action.steps.length > 0 ? (
          <ol className="na-steps">
            {action.steps.map((step, i) => (
              <li key={i} data-done={completedSteps.includes(i)}>
                {step}
              </li>
            ))}
          </ol>
        ) : null}
        <div className="na-footer">
          {action.obligationId ? (
            <button type="button" className="primary na-open" onClick={onOpenCalendar}>
              Open in the calendar →
            </button>
          ) : null}
          {copilot ? (
            <button
              type="button"
              className="ask-sachiv"
              onClick={() =>
                copilot.askAbout(
                  nextActionSelection({
                    title: action.title,
                    why: action.why,
                    severity: action.severity,
                    obligationId: action.obligationId
                  }),
                  { autoSend: true }
                )
              }
            >
              Guide me on this
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
