"use client";

/**
 * Today's method — one obligation, coached one beat at a time. The ranking engine still
 * picks the winner; this panel no longer dumps the method as a list to read.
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
  onOpenChapter,
  onMarkFiled
}: {
  action: NextAction | null;
  obligation?: ObligationStatus;
  companyId?: string;
  completedSteps?: number[];
  onUpdate?: (context: CompanyContext) => void;
  onOpenChapter?: () => void;
  onMarkFiled?: () => void;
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
        <p className="na-why">
          Record an event as it happens — an appointment, a charge, an allotment — and its method will open here.
        </p>
      </div>
    );
  }

  const dueChip = obligation
    ? obligation.state === "overdue"
      ? `${Math.abs(obligation.daysRemaining)} days overdue`
      : `due ${obligation.dueDate} · ${obligation.daysRemaining}d`
    : null;

  return (
    <div className="na-panel" data-severity={action.severity}>
      <div className="na-eyebrow">Today&apos;s method</div>
      <div className="inline" style={{ gap: 10, marginBottom: 4 }}>
        {obligation?.formCode ? <span className="badge badge-accent mono">{obligation.formCode}</span> : null}
        {dueChip ? <span className={`badge ${action.severity === "critical" ? "badge-critical" : action.severity === "high" ? "badge-high" : "badge-neutral"}`}>{dueChip}</span> : null}
      </div>
      <div className="na-title">{action.title}</div>
      {playbook ? (
        <PlaybookMethod
          playbook={playbook}
          completedSteps={completedSteps}
          interactive={Boolean(companyId && onUpdate && obligation && obligation.state !== "completed")}
          busyIndex={stepBusy}
          onToggle={(i, done) => void toggleStep(i, done)}
          onAllDone={onMarkFiled}
        />
      ) : (
        <StepCoachFallback steps={action.steps} completedSteps={completedSteps} />
      )}
      {error ? <div className="err">{error}</div> : null}
      {action.obligationId && onOpenChapter ? (
        <button className="na-open" onClick={onOpenChapter}>
          Open this chapter →
        </button>
      ) : null}
    </div>
  );
}

function StepCoachFallback({ steps, completedSteps }: { steps: string[]; completedSteps: number[] }) {
  const firstOpen = steps.findIndex((_, i) => !completedSteps.includes(i));
  const [cursor, setCursor] = useState(firstOpen === -1 ? 0 : firstOpen);
  if (steps.length === 0) return null;
  const step = steps[Math.min(cursor, steps.length - 1)];
  return (
    <div className="coach">
      <div className="coach-kicker">
        Beat {Math.min(cursor, steps.length - 1) + 1} of {steps.length}
      </div>
      <h3 className="coach-title">{step}</h3>
      <div className="coach-actions">
        <button className="primary" disabled={cursor >= steps.length - 1} onClick={() => setCursor((c) => c + 1)}>
          Next beat →
        </button>
        <button disabled={cursor === 0} onClick={() => setCursor((c) => c - 1)}>
          ← Back
        </button>
      </div>
    </div>
  );
}
