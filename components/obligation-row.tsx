"use client";

import { useState } from "react";

import { useCopilotOptional } from "@/components/copilot-provider";
import { FilingAgentPanel } from "@/components/filing-agent-panel";
import { FilingPackPanel } from "@/components/filing-pack-panel";
import { obligationSelection } from "@/lib/ai/copilot-types";
import { formatInr } from "@/lib/companies-act/classification";
import { todayIso } from "@/lib/companies-act/dates";
import { getPlaybook, playbookStepProgress } from "@/lib/companies-act/playbook";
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
  completedSteps = []
}: {
  obligation: ObligationStatus;
  companyId: string;
  onUpdate: (context: CompanyContext) => void;
  /** Documents attached to this obligation — shown so evidence gaps are visible at a glance. */
  evidenceCount?: number;
  /** Ticked method-step indices from the playbook checklist. */
  completedSteps?: number[];
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filedDate, setFiledDate] = useState(todayIso());
  const [srn, setSrn] = useState("");
  const [open, setOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [packOpen, setPackOpen] = useState(false);
  const [agentOpen, setAgentOpen] = useState(false);
  const [stepBusy, setStepBusy] = useState<number | null>(null);

  const copilot = useCopilotOptional();
  const playbook = getPlaybook(obligation.guidanceKey);
  const progress = playbook ? playbookStepProgress(playbook, completedSteps) : null;
  const open_ = obligation.state !== "completed" && obligation.state !== "not-applicable";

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
    <div className="ob">
      <div className="ob-rail" data-state={obligation.state} />
      <div className="ob-main">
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
          </div>

          <div className="ob-meta">
            Due <strong>{obligation.dueDate}</strong> · {obligation.description}
          </div>
          <div className="ob-basis">{obligation.dueDateBasis}</div>

          {obligation.exposure ? (
            <div className="ob-exposure">
              <strong>Exposure at {obligation.exposure.daysLate} days late.</strong> Additional fee{" "}
              <strong>{formatInr(obligation.exposure.additionalFeeInr)}</strong> —{" "}
              {obligation.exposure.additionalFeeBasis} Penalty on the company{" "}
              <strong>{formatInr(obligation.exposure.companyPenaltyInr)}</strong> and on each officer in default{" "}
              <strong>{formatInr(obligation.exposure.officerPenaltyInr)}</strong>. {obligation.exposure.penaltyBasis}
            </div>
          ) : null}

          <div className="cites">
            {obligation.citations.map((c, i) => (
              <span key={i} className="cite" title={c.instrument}>
                {c.provision}
              </span>
            ))}
            {playbook ? (
              <button type="button" className="guide-toggle" onClick={() => setGuideOpen(!guideOpen)}>
                {guideOpen ? "Hide the method" : "Why & how"}
                {progress && progress.doneCount > 0 ? (
                  <span className="guide-progress" data-complete={progress.doneCount === progress.totalSteps}>
                    {progress.doneCount}/{progress.totalSteps}
                  </span>
                ) : null}
              </button>
            ) : null}
          </div>

          {guideOpen && playbook ? (
            <div className="guide">
              <div className="guide-block">
                <div className="guide-label">Why it matters</div>
                <p>{playbook.whyItMatters}</p>
              </div>
              <div className="guide-block">
                <div className="guide-label">If it slips</div>
                <p>{playbook.consequenceOfDefault}</p>
              </div>
              {playbook.prerequisites.length > 0 ? (
                <div className="guide-block">
                  <div className="guide-label">Before anything can be filed</div>
                  <ul>
                    {playbook.prerequisites.map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="guide-block">
                <div className="guide-label">
                  The method{progress ? ` — ${progress.doneCount} of ${progress.totalSteps} done` : ""}
                </div>
                <ol className="guide-steps">
                  {playbook.steps.map((step, i) => {
                    const done = progress?.done.has(i) ?? false;
                    return (
                      <li key={i} data-done={done}>
                        {open_ ? (
                          <input
                            type="checkbox"
                            className="guide-step-tick"
                            checked={done}
                            disabled={stepBusy !== null}
                            onChange={(e) => void toggleStep(i, e.target.checked)}
                            title={done ? "Reopen this step" : "Mark this step done"}
                          />
                        ) : null}
                        <strong>{step.title}.</strong> {step.detail}{" "}
                        <span className="guide-produces">→ {step.produces}</span>
                        {stepBusy === i ? <span className="spinner" style={{ marginLeft: 6 }} /> : null}
                      </li>
                    );
                  })}
                </ol>
              </div>
              {playbook.attachments.length > 0 ? (
                <div className="guide-block">
                  <div className="guide-label">Goes with the form</div>
                  <ul>
                    {playbook.attachments.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="guide-block">
                <div className="guide-label">Who signs</div>
                <p>{playbook.whoSigns}</p>
              </div>
              {playbook.commonMistakes.length > 0 ? (
                <div className="guide-block">
                  <div className="guide-label">Common mistakes</div>
                  <ul>
                    {playbook.commonMistakes.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              <div className="guide-refs">{playbook.references.join(" · ")}</div>
            </div>
          ) : null}

          {open ? (
            <div className="row" style={{ marginTop: 12 }}>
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
              <button type="button" className="primary" disabled={busy} onClick={() => record("filed")}>
                {busy ? <span className="spinner" /> : "Save"}
              </button>
              <button type="button" disabled={busy} onClick={() => setOpen(false)}>
                Cancel
              </button>
            </div>
          ) : null}

          {error ? <div className="err">{error}</div> : null}
        </div>

        {!open ? (
          <div className="ob-actions">
            {obligation.formCode ? (
              <>
                <button
                  type="button"
                  className="ask-sachiv"
                  title="Pre-fill fields for MCA V3"
                  onClick={() => {
                    setPackOpen((v) => !v);
                    setAgentOpen(false);
                  }}
                >
                  {packOpen ? "Hide pack" : "Filing pack"}
                </button>
                <button
                  type="button"
                  className="ask-sachiv"
                  title="Auto-login, portal bot, DSC, pay, mark filed (simulation)"
                  onClick={() => {
                    setAgentOpen((v) => !v);
                    setPackOpen(false);
                  }}
                >
                  {agentOpen ? "Hide agent" : "Auto-file"}
                </button>
              </>
            ) : null}
            {copilot ? (
              <button
                type="button"
                className="ask-sachiv"
                title="Ask Sachiv about this filing"
                onClick={() =>
                  copilot.askAbout(
                    obligationSelection({
                      id: obligation.id,
                      title: obligation.title,
                      formCode: obligation.formCode,
                      dueDate: obligation.dueDate,
                      state: obligation.state
                    }),
                    { autoSend: true }
                  )
                }
              >
                Ask Sachiv
              </button>
            ) : null}
            {obligation.state === "completed" || obligation.state === "not-applicable" ? (
              <button type="button" disabled={busy} onClick={() => record("pending")}>
                Reopen
              </button>
            ) : (
              <>
                <button type="button" className="primary" disabled={busy} onClick={() => setOpen(true)}>
                  Mark filed
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => record("not-applicable")}
                  title="Record that this does not apply"
                >
                  N/A
                </button>
              </>
            )}
          </div>
        ) : null}
      </div>

      {packOpen ? (
        <div className="fpack-wrap">
          <FilingPackPanel
            companyId={companyId}
            obligationId={obligation.id}
            onClose={() => setPackOpen(false)}
          />
        </div>
      ) : null}

      {agentOpen ? (
        <div className="fpack-wrap">
          <FilingAgentPanel
            companyId={companyId}
            obligationId={obligation.id}
            formCode={obligation.formCode}
            onUpdate={onUpdate}
            onClose={() => setAgentOpen(false)}
          />
        </div>
      ) : null}
    </div>
  );
}
