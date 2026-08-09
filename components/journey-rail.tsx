"use client";

/**
 * The readiness journey rail — six phases, each with an honest percentage (N/A items are
 * out of the denominator entirely) and the blockers standing in its way.
 */

import type { JourneyPhase } from "@/lib/companies-act/journey";

export function JourneyRail({ phases }: { phases: JourneyPhase[] }) {
  return (
    <div className="journey">
      {phases.map((phase, index) => {
        const complete = phase.applicableCount > 0 && phase.doneCount === phase.applicableCount;
        const idle = phase.applicableCount === 0;
        return (
          <div key={phase.key} className="journey-phase" data-state={idle ? "idle" : phase.blockers.length ? "blocked" : complete ? "complete" : "open"}>
            <div className="journey-marker">
              <span className="journey-index">{index + 1}</span>
              {index < phases.length - 1 ? <span className="journey-line" /> : null}
            </div>
            <div className="journey-body">
              <div className="journey-head">
                <strong>{phase.title}</strong>
                <span className="journey-count">
                  {idle ? "nothing applicable in the window" : `${phase.doneCount} of ${phase.applicableCount} done · ${phase.pct}%`}
                </span>
              </div>
              <div className="journey-covers">{phase.covers}</div>
              <div className="journey-bar">
                <div className="journey-bar-fill" style={{ width: `${phase.pct}%` }} data-complete={phase.pct === 100} />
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
  );
}
