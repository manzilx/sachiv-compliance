"use client";

/**
 * One beat at a time. The playbook is a coach, not a document: the current step is the
 * whole screen, context sits behind a tap, and the primary verb is "I did this".
 */

import { useEffect, useState } from "react";

import type { ObligationPlaybook, PlaybookStep } from "@/lib/companies-act/playbook";
import { nextOpenStepIndex, playbookStepProgress } from "@/lib/companies-act/playbook";

export function PlaybookMethod({
  playbook,
  completedSteps,
  interactive,
  busyIndex,
  onToggle,
  onAllDone,
  onAsk,
  onDraft,
  draftLabel,
  hotkeys = false
}: {
  playbook: ObligationPlaybook;
  completedSteps: number[];
  interactive: boolean;
  busyIndex: number | null;
  onToggle?: (stepIndex: number, done: boolean) => void;
  onAllDone?: () => void;
  onAsk?: (step: PlaybookStep) => void;
  onDraft?: (step: PlaybookStep) => void;
  draftLabel?: string;
  hotkeys?: boolean;
}) {
  const progress = playbookStepProgress(playbook, completedSteps);
  const firstOpen = nextOpenStepIndex(playbook, completedSteps) ?? playbook.steps.length;

  const [cursor, setCursor] = useState(firstOpen);
  const [aside, setAside] = useState<"why" | "slips" | "file" | "pack" | "signs" | "watch" | null>(null);

  useEffect(() => {
    setCursor((c) => (c < playbook.steps.length && completedSteps.includes(c) ? firstOpen : c));
  }, [completedSteps, firstOpen, playbook.steps.length]);

  const atEnd = cursor >= playbook.steps.length;
  const step = atEnd ? null : playbook.steps[cursor];
  const stepDone = step ? progress.done.has(cursor) : true;

  function go(delta: number) {
    setCursor((c) => Math.max(0, Math.min(playbook.steps.length, c + delta)));
  }

  function completeCurrent() {
    if (!step || !interactive || !onToggle) return;
    if (!stepDone) onToggle(cursor, true);
    if (cursor === playbook.steps.length - 1) onAllDone?.();
    else go(1);
  }

  function reopenCurrent() {
    if (!step || !interactive || !onToggle) return;
    onToggle(cursor, false);
  }

  useEffect(() => {
    if (!hotkeys || !interactive) return;
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) {
        return;
      }
      if (e.key === "Enter" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        completeCurrent();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        go(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        go(-1);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hotkeys, interactive, cursor, stepDone, busyIndex]);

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
              <button className="primary" disabled={busyIndex !== null} onClick={() => completeCurrent()}>
                {busyIndex === cursor ? <span className="spinner" /> : stepDone ? "Continue →" : "I did this"}
              </button>
              {onDraft ? (
                <button onClick={() => onDraft(step)}>{draftLabel ?? "Draft this"}</button>
              ) : null}
              {onAsk ? (
                <button onClick={() => onAsk(step)}>Ask about this beat</button>
              ) : null}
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
          {hotkeys ? <div className="coach-keys">Enter confirms · ← → moves</div> : null}
        </>
      ) : (
        <>
          <div className="coach-kicker">Ready to file</div>
          <h3 className="coach-title">Every beat is ticked</h3>
          <p className="coach-detail">Record the filing so the calendar closes this obligation.</p>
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
        {playbook.attachments.length > 0 ? (
          <AsideButton active={aside === "pack"} onClick={() => setAside(aside === "pack" ? null : "pack")}>
            Goes with the form
          </AsideButton>
        ) : null}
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
      {aside === "pack" ? (
        <div className="coach-aside">
          <div className="guide-label">Goes with the form</div>
          <ul className="form-pack">
            {playbook.attachments.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {aside === "signs" ? <p className="coach-aside">{playbook.whoSigns}</p> : null}
      {aside === "watch" ? (
        <div className="coach-aside">
          <Watchouts items={playbook.commonMistakes} />
        </div>
      ) : null}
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
