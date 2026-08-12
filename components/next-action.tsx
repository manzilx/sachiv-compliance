"use client";

/**
 * The "Start here" opener — the single method the cascade chose, rendered as a playbook card.
 */

import { useState } from "react";

import { PlaybookMethod } from "@/components/playbook-method";
import { getPlaybook } from "@/lib/companies-act/playbook";
import type { NextAction } from "@/lib/guidance";
import type { CompanyContext } from "@/lib/repository";
import type { ObligationStatus } from "@/lib/types";

export function NextActionPanel({
  action,
  obligation,
  companyId,
  completedSteps = [],
  onUpdate,
  onOpenChapter
}: {
  action: NextAction | null;
  obligation?: ObligationStatus;
  companyId?: string;
  /** Ticked step indices from the winning obligation's playbook checklist. */
  completedSteps?: number[];
  onUpdate?: (context: CompanyContext) => void;
  onOpenChapter?: () => void;
}) {
  const [stepBusy, setStepBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const playbook = obligation ? getPlaybook(obligation.guidanceKey) : null;

  async function toggleStep(stepIndex: number, done: boolean) {
    if (!companyId || !obligation || !onUpdate) return;
    setStepBusy(stepIndex);
    setError(null);
    try {
      const response = await fetch(`/api/companies/${companyId}/playbook-progress`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ obligationId: obligation.id, stepIndex, done })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Could not record that.");
      onUpdate(payload.context);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not record that.");
    } finally {
      setStepBusy(null);
    }
  }

  if (!action) {
    return (
      <div className="na-panel" data-severity="none">
        <div className="na-eyebrow">Today&apos;s method</div>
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
      <div className="na-eyebrow">Today&apos;s method</div>
      <div className="na-title">{action.title}</div>
      <div className="na-why">{action.why}</div>
      {playbook ? (
        <PlaybookMethod
          playbook={playbook}
          completedSteps={completedSteps}
          interactive={Boolean(companyId && onUpdate && obligation && obligation.state !== "completed")}
          busyIndex={stepBusy}
          onToggle={(i, done) => void toggleStep(i, done)}
        />
      ) : action.steps.length > 0 ? (
        <ol className="na-steps">
          {action.steps.map((step, i) => (
            <li key={i} data-done={completedSteps.includes(i)}>
              {step}
            </li>
          ))}
        </ol>
      ) : null}
      {error ? <div className="err">{error}</div> : null}
      {action.obligationId && onOpenChapter ? (
        <button className="na-open" onClick={onOpenChapter}>
          Open this chapter →
        </button>
      ) : null}
    </div>
  );
}
