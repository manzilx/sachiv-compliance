"use client";

import { useState } from "react";

import { PlaybookMethod } from "@/components/playbook-method";
import { formatInr } from "@/lib/companies-act/classification";
import { todayIso } from "@/lib/companies-act/dates";
import { getPlaybook, playbookStepProgress } from "@/lib/companies-act/playbook";
import type { PlaybookStep } from "@/lib/companies-act/playbook";
import { documentLabel } from "@/lib/document-types";
import { samplesForObligation, type DraftHint } from "@/lib/playbook-actions";
import type { CompanyContext } from "@/lib/repository";
import type { ObligationStatus } from "@/lib/types";

const stateBadge: Record<string, string> = {
  overdue: "badge badge-critical",
  "due-soon": "badge badge-high",
  upcoming: "badge badge-neutral",
  completed: "badge badge-good",
  "not-applicable": "badge badge-neutral"
};

export function ObligationRow({
  obligation,
  companyId,
  onUpdate,
  evidenceCount = 0,
  completedSteps = [],
  variant = "compact",
  hotkeys = false,
  onAsk,
  onDraft,
  onDraftSample
}: {
  obligation: ObligationStatus;
  companyId: string;
  onUpdate: (context: CompanyContext) => void;
  /** Documents attached to this obligation — shown so evidence gaps are visible at a glance. */
  evidenceCount?: number;
  /** Ticked method-step indices from the playbook checklist. */
  completedSteps?: number[];
  /** Playbook variant keeps the method open; compact hides it behind a toggle. */
  variant?: "playbook" | "compact";
  hotkeys?: boolean;
  onAsk?: (step: PlaybookStep) => void;
  onDraft?: (step: PlaybookStep) => void;
  onDraftSample?: (hint: DraftHint) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filedDate, setFiledDate] = useState(todayIso());
  const [srn, setSrn] = useState("");
  const [open, setOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(variant === "playbook");
  const [stepBusy, setStepBusy] = useState<number | null>(null);

  const playbook = getPlaybook(obligation.guidanceKey);
  const progress = playbook ? playbookStepProgress(playbook, completedSteps) : null;
  const open_ = obligation.state !== "completed" && obligation.state !== "not-applicable";
  const methodOpen = variant === "playbook" ? Boolean(playbook) : guideOpen && Boolean(playbook);

  async function toggleStep(stepIndex: number, done: boolean) {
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

  async function record(status: "filed" | "not-applicable" | "pending") {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/companies/${companyId}/obligations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          obligationId: obligation.id,
          status,
          filedDate: status === "filed" ? filedDate : null,
          srn: status === "filed" && srn ? srn : null,
          notes: ""
        })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Could not record that.");
      onUpdate(payload.context);
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not record that.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ob" data-variant={variant} data-state={obligation.state}>
      <div className="ob-rail" data-state={obligation.state} />
      <div className="ob-body">
        <div className="ob-title">
          {obligation.formCode ? <span className="badge badge-accent mono">{obligation.formCode}</span> : null}
          {obligation.title}
          <span className={stateBadge[obligation.state]}>
            {obligation.state === "overdue"
              ? `${Math.abs(obligation.daysRemaining)} days overdue`
              : obligation.state === "completed"
                ? "filed"
                : `${obligation.daysRemaining} days`}
          </span>
          {evidenceCount > 0 ? (
            <span className="badge badge-neutral" title="Documents attached as evidence">
              {evidenceCount} doc{evidenceCount === 1 ? "" : "s"}
            </span>
          ) : null}
          {progress && progress.totalSteps > 0 ? (
            <span className="guide-progress" data-complete={progress.doneCount === progress.totalSteps}>
              {progress.doneCount}/{progress.totalSteps}
            </span>
          ) : null}
        </div>

        {variant === "compact" ? (
          <>
            <div className="ob-meta">
              Due <strong>{obligation.dueDate}</strong> · {obligation.description}
            </div>
            <div className="ob-basis">{obligation.dueDateBasis}</div>
          </>
        ) : null}

        {obligation.exposure ? (
          <div className="ob-exposure">
            <strong>Exposure at {obligation.exposure.daysLate} days late.</strong> Additional fee{" "}
            <strong>{formatInr(obligation.exposure.additionalFeeInr)}</strong> — {obligation.exposure.additionalFeeBasis}{" "}
            Penalty on the company <strong>{formatInr(obligation.exposure.companyPenaltyInr)}</strong> and on each
            officer in default <strong>{formatInr(obligation.exposure.officerPenaltyInr)}</strong>.{" "}
            {obligation.exposure.penaltyBasis}
          </div>
        ) : null}

        <div className="cites">
          {obligation.citations.map((c, i) => (
            <span key={i} className="cite" title={c.instrument}>
              {c.provision}
            </span>
          ))}
          {playbook && variant === "compact" ? (
            <button className="guide-toggle" onClick={() => setGuideOpen(!guideOpen)}>
              {guideOpen ? "Hide the coach" : "Work this filing"}
              {progress && progress.doneCount > 0 ? (
                <span className="guide-progress" data-complete={progress.doneCount === progress.totalSteps}>
                  {progress.doneCount}/{progress.totalSteps}
                </span>
              ) : null}
            </button>
          ) : null}
        </div>

        <ObligationForms obligation={obligation} onDraftSample={onDraftSample} />

        {methodOpen && playbook ? (
          <PlaybookMethod
            playbook={playbook}
            completedSteps={completedSteps}
            interactive={open_}
            busyIndex={stepBusy}
            onToggle={(i, done) => void toggleStep(i, done)}
            onAllDone={() => setOpen(true)}
            onAsk={onAsk}
            onDraft={onDraft}
            hotkeys={hotkeys}
          />
        ) : null}

        {open ? (
          <div className="row" style={{ marginTop: 10 }}>
            <div>
              <label htmlFor={`filed-${obligation.id}`}>Filed on</label>
              <input
                id={`filed-${obligation.id}`}
                type="date"
                value={filedDate}
                onChange={(e) => setFiledDate(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor={`srn-${obligation.id}`}>SRN (optional)</label>
              <input
                id={`srn-${obligation.id}`}
                value={srn}
                onChange={(e) => setSrn(e.target.value)}
                placeholder="AA1234567"
              />
            </div>
            <button className="primary" disabled={busy} onClick={() => record("filed")}>
              {busy ? <span className="spinner" /> : "Save"}
            </button>
            <button disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </button>
          </div>
        ) : null}

        {error ? <div className="err">{error}</div> : null}
      </div>

      {!open ? (
        <div className="ob-actions">
          {obligation.state === "completed" || obligation.state === "not-applicable" ? (
            <button disabled={busy} onClick={() => record("pending")}>
              Reopen
            </button>
          ) : (
            <>
              <button className="primary" disabled={busy} onClick={() => setOpen(true)}>
                Mark filed
              </button>
              <button disabled={busy} onClick={() => record("not-applicable")} title="Record that this does not apply">
                N/A
              </button>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

function ObligationForms({
  obligation,
  onDraftSample
}: {
  obligation: ObligationStatus;
  onDraftSample?: (hint: DraftHint) => void;
}) {
  const playbook = getPlaybook(obligation.guidanceKey);
  const samples = samplesForObligation(obligation.guidanceKey, obligation.title, obligation.state);
  if ((!playbook || playbook.attachments.length === 0) && samples.length === 0) return null;
  return (
    <div className="ob-forms">
      {playbook && playbook.attachments.length > 0 ? (
        <>
          <div className="guide-label">Goes with {obligation.formCode ?? "this filing"}</div>
          <ul className="form-pack">
            {playbook.attachments.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </>
      ) : null}
      {samples.length && onDraftSample ? (
        <div className="ob-form-drafts">
          {samples.map((hint) => (
            <button key={hint.type} onClick={() => onDraftSample(hint)}>
              Draft {documentLabel(hint.type)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
