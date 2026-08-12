"use client";

/**
 * The method itself — why, if it slips, prerequisites, ticked steps, attachments, who signs.
 * Shared by the chapter cards and the "start here" opener so the playbook never has two voices.
 */

import type { ObligationPlaybook } from "@/lib/companies-act/playbook";
import { playbookStepProgress } from "@/lib/companies-act/playbook";

export function PlaybookMethod({
  playbook,
  completedSteps,
  interactive,
  busyIndex,
  onToggle
}: {
  playbook: ObligationPlaybook;
  completedSteps: number[];
  interactive: boolean;
  busyIndex: number | null;
  onToggle?: (stepIndex: number, done: boolean) => void;
}) {
  const progress = playbookStepProgress(playbook, completedSteps);

  return (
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
          The method — {progress.doneCount} of {progress.totalSteps} done
        </div>
        <ol className="guide-steps">
          {playbook.steps.map((step, i) => {
            const done = progress.done.has(i);
            return (
              <li key={i} data-done={done}>
                {interactive ? (
                  <input
                    type="checkbox"
                    className="guide-step-tick"
                    checked={done}
                    disabled={busyIndex !== null}
                    onChange={(e) => onToggle?.(i, e.target.checked)}
                    title={done ? "Reopen this step" : "Mark this step done"}
                  />
                ) : null}
                <strong>{step.title}.</strong> {step.detail}{" "}
                <span className="guide-produces">→ {step.produces}</span>
                {busyIndex === i ? <span className="spinner" style={{ marginLeft: 6 }} /> : null}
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
  );
}
