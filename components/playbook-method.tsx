"use client";

/**
 * One beat at a time. The playbook is a coach, not a document: the current step is the
 * whole screen, context (why, if it slips, who signs) sits behind a tap, and the primary
 * verb is "I did this" — never "please read this list".
 */

import { useEffect, useMemo, useState } from "react";

import type { ObligationPlaybook } from "@/lib/companies-act/playbook";
import { playbookStepProgress } from "@/lib/companies-act/playbook";

export function PlaybookMethod({
  playbook,
  completedSteps,
  interactive,
  busyIndex,
  onToggle,
  onAllDone
}: {
  playbook: ObligationPlaybook;
  completedSteps: number[];
  interactive: boolean;
  busyIndex: number | null;
  onToggle?: (stepIndex: number, done: boolean) => void;
  /** Fired when the last open step is ticked, so the parent can offer "mark filed". */
  onAllDone?: () => void;
}) {
  const progress = playbookStepProgress(playbook, completedSteps);
  const firstOpen = useMemo(() => {
    const idx = playbook.steps.findIndex((_, i) => !progress.done.has(i));
    return idx === -1 ? playbook.steps.length : idx;
  }, [playbook.steps, progress.done]);

  const [cursor, setCursor] = useState(firstOpen);
  const [aside, setAside] = useState<"why" | "slips" | "file" | "signs" | "watch" | null>(null);

  useEffect(() => {
    setCursor((c) => (c < playbook.steps.length && completedSteps.includes(c) ? firstOpen : c));
  }, [completedSteps, firstOpen, playbook.steps.length]);

  const atEnd = cursor >= playbook.steps.length;
  const step = atEnd ? null : playbook.steps[cursor];
  const stepDone = step ? progress.done.has(cursor) : true;

  function go(delta: number) {
    setCursor((c) => Math.max(0, Math.min(playbook.steps.length, c + delta)));
  }

  async function completeCurrent() {
    if (!step || !interactive || !onToggle) return;
    if (!stepDone) onToggle(cursor, true);
    if (cursor === playbook.steps.length - 1) onAllDone?.();
    else go(1);
  }

  function reopenCurrent() {
    if (!step || !interactive || !onToggle) return;
    onToggle(cursor, false);
  }

  return (
    <div className="coach">
      <div className="coach-dots" aria-hidden="true">
        {playbook.steps.map((_, i) => (
          <button
            key={i}
            className="coach-dot"
            data-done={progress.done.has(i)}
            data-current={i === cursor}
            onClick={() => setCursor(i)}
            title={playbook.steps[i].title}
          />
        ))}
      </div>

      {step ? (
        <>
          <div className="coach-kicker">
            Beat {cursor + 1} of {playbook.steps.length}
            {stepDone ? " · done" : ""}
          </div>
          <h3 className="coach-title">{step.title}</h3>
          <p className="coach-detail">{step.detail}</p>
          <div className="coach-produces">
            <span className="guide-label">Leaves behind</span>
            <span>{step.produces}</span>
          </div>
          {interactive ? (
            <div className="coach-actions">
              <button className="primary" disabled={busyIndex !== null} onClick={() => void completeCurrent()}>
                {busyIndex === cursor ? <span className="spinner" /> : stepDone ? "Continue →" : "I did this"}
              </button>
              {stepDone ? (
                <button disabled={busyIndex !== null} onClick={reopenCurrent}>
                  Reopen this beat
                </button>
              ) : (
                <button disabled={cursor >= playbook.steps.length - 1} onClick={() => go(1)}>
                  Skip for now
                </button>
              )}
              <button disabled={cursor === 0} onClick={() => go(-1)}>
                ← Back
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <>
          <div className="coach-kicker">Method complete</div>
          <h3 className="coach-title">Every beat is ticked</h3>
          <p className="coach-detail">
            The work is done on the file. Record the filing so the calendar closes this obligation.
          </p>
          {playbook.attachments.length > 0 ? (
            <div className="coach-chips">
              {playbook.attachments.map((a) => (
                <span key={a} className="coach-chip">
                  {a}
                </span>
              ))}
            </div>
          ) : null}
          {interactive ? (
            <div className="coach-actions">
              <button disabled={cursor === 0} onClick={() => go(-1)}>
                ← Review a beat
              </button>
            </div>
          ) : null}
        </>
      )}

      <div className="coach-asides">
        <AsideButton active={aside === "why"} onClick={() => setAside(aside === "why" ? null : "why")}>
          Why this filing
        </AsideButton>
        <AsideButton active={aside === "slips"} onClick={() => setAside(aside === "slips" ? null : "slips")}>
          If it slips
        </AsideButton>
        <AsideButton active={aside === "file"} onClick={() => setAside(aside === "file" ? null : "file")}>
          Before you start
        </AsideButton>
        <AsideButton active={aside === "signs"} onClick={() => setAside(aside === "signs" ? null : "signs")}>
          Who signs
        </AsideButton>
        {playbook.commonMistakes.length > 0 ? (
          <AsideButton active={aside === "watch"} onClick={() => setAside(aside === "watch" ? null : "watch")}>
            Watch-outs
          </AsideButton>
        ) : null}
      </div>

      {aside === "why" ? <p className="coach-aside">{playbook.whyItMatters}</p> : null}
      {aside === "slips" ? <p className="coach-aside">{playbook.consequenceOfDefault}</p> : null}
      {aside === "file" ? (
        <div className="coach-aside">
          <PrereqGate items={playbook.prerequisites} />
        </div>
      ) : null}
      {aside === "signs" ? <p className="coach-aside">{playbook.whoSigns}</p> : null}
      {aside === "watch" ? (
        <div className="coach-aside">
          <Watchouts items={playbook.commonMistakes} />
        </div>
      ) : null}

      <div className="guide-refs">{playbook.references.join(" · ")}</div>
    </div>
  );
}

function AsideButton({
  active,
  onClick,
  children
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button className="coach-aside-btn" data-active={active} onClick={onClick}>
      {children}
    </button>
  );
}

/** Tappable confirmations — not a list to read. Each item is a chip you flip. */
function PrereqGate({ items }: { items: string[] }) {
  const [have, setHave] = useState<Set<number>>(new Set());
  if (items.length === 0) return <p>Nothing extra has to exist before this filing.</p>;
  return (
    <div className="coach-gate">
      <div className="guide-label">Tap what is already in hand</div>
      {items.map((item, i) => {
        const on = have.has(i);
        return (
          <button
            key={i}
            className="coach-gate-item"
            data-on={on}
            onClick={() =>
              setHave((prev) => {
                const next = new Set(prev);
                if (on) next.delete(i);
                else next.add(i);
                return next;
              })
            }
          >
            <span className="coach-gate-mark">{on ? "✓" : ""}</span>
            {item}
          </button>
        );
      })}
      <div className="faint" style={{ fontSize: 12, marginTop: 8 }}>
        {have.size} of {items.length} confirmed — this is a prompt, not a statutory record.
      </div>
    </div>
  );
}

function Watchouts({ items }: { items: string[] }) {
  const [i, setI] = useState(0);
  const item = items[i];
  return (
    <div>
      <div className="coach-kicker">
        Watch-out {i + 1} of {items.length}
      </div>
      <p style={{ margin: "6px 0 10px" }}>{item}</p>
      <div className="coach-actions">
        <button disabled={i === 0} onClick={() => setI((n) => n - 1)}>
          ←
        </button>
        <button disabled={i >= items.length - 1} onClick={() => setI((n) => n + 1)}>
          Next watch-out →
        </button>
      </div>
    </div>
  );
}
