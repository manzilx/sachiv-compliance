"use client";

/**
 * The "Start here" panel — renders the single action the cascade chose. Dumb on purpose:
 * all ranking lives in lib/guidance.ts, this only displays the winner.
 */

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
  if (!action) {
    return (
      <div className="na-panel" data-severity="none">
        <div className="na-eyebrow">Start here</div>
        <div className="na-title">Nothing owed right now</div>
        <div className="na-why">
          Every obligation in the window is completed or recorded as not applicable. Record events as they happen — an
          appointment, a charge, an allotment — and their filings will appear here.
        </div>
      </div>
    );
  }

  return (
    <div className="na-panel" data-severity={action.severity}>
      <div className="na-eyebrow">Start here</div>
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
      {action.obligationId ? (
        <button className="na-open" onClick={onOpenCalendar}>
          Open in the calendar →
        </button>
      ) : null}
    </div>
  );
}
