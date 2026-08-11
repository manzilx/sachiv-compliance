"use client";

/**
 * The readiness journey rail — six phases, each with an honest percentage (N/A items are
 * out of the denominator entirely) and the blockers standing in its way.
 */

import type { JourneyPhase } from "@/lib/companies-act/journey";

function phaseState(phase: JourneyPhase): "idle" | "blocked" | "complete" | "open" {
  if (phase.applicableCount === 0) return "idle";
  if (phase.blockers.length) return "blocked";
  if (phase.doneCount === phase.applicableCount) return "complete";
  return "open";
}

export function JourneyRail({ phases }: { phases: JourneyPhase[] }) {
  return (
    <>
      <div className="journey-overview" aria-label="Journey phase overview">
        {phases.map((phase) => {
          const state = phaseState(phase);
          return (
            <div key={phase.key} className="journey-chip" data-state={state}>
              <div className="journey-chip-pct">
                {state === "idle" ? "—" : state === "complete" ? "✓" : `${phase.pct}%`}
              </div>
              <div className="journey-chip-label">{phase.title}</div>
            </div>
          );
        })}
      </div>

      <div className="journey">
        {phases.map((phase, index) => {
          const state = phaseState(phase);
          const complete = state === "complete";
          const idle = state === "idle";
          return (
            <div key={phase.key} className="journey-phase" data-state={state}>
              <div className="journey-marker">
                <span className="journey-index" aria-hidden>
                  {complete ? "✓" : index + 1}
                </span>
                {index < phases.length - 1 ? <span className="journey-line" /> : null}
              </div>
              <div className="journey-body">
                <div className="journey-head">
                  <strong>{phase.title}</strong>
                  <span className="journey-count">
                    {idle
                      ? "nothing applicable in the window"
                      : `${phase.doneCount} of ${phase.applicableCount} done · ${phase.pct}%`}
                  </span>
                </div>
                <div className="journey-covers">{phase.covers}</div>
                <div className="journey-bar" role="progressbar" aria-valuenow={phase.pct} aria-valuemin={0} aria-valuemax={100}>
                  <div
                    className="journey-bar-fill"
                    style={{ width: `${phase.pct}%` }}
                    data-complete={phase.pct === 100}
                  />
                </div>
                {phase.blockers.length > 0 ? (
                  <ul className="journey-blockers">
                    {phase.blockers.map((blocker, i) => (
                      <li key={i}>{blocker}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
