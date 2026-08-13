"use client";

import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import { AdvisorPanel } from "@/components/advisor-panel";
import { BoardPanel } from "@/components/board-panel";
import { DocumentPanel } from "@/components/document-panel";
import { DraftingPanel } from "@/components/drafting-panel";
import { EventForm } from "@/components/event-form";
import { NextActionPanel } from "@/components/next-action";
import { ObligationRow } from "@/components/obligation-row";
import { formatInr } from "@/lib/companies-act/classification";
import { buildJourney, phaseFor, type JourneyPhaseKey } from "@/lib/companies-act/journey";
import { REGISTER_CATALOGUE } from "@/lib/companies-act/registers";
import { nextAction } from "@/lib/guidance";
import type { NextAction } from "@/lib/guidance";
import { advisorQuestionForBeat, draftForBeat, isDraftable } from "@/lib/playbook-actions";
import type { DocumentType } from "@/lib/document-types";
import type { PlaybookStep } from "@/lib/companies-act/playbook";
import type { CompanyContext } from "@/lib/repository";
import type { ComplianceFinding, ObligationSeverity, ObligationStatus } from "@/lib/types";

type FileView = "calendar" | "findings" | "applicability" | "meetings" | "board" | "events" | "documents";
type DeskView = "advisor" | "drafting";
type ViewId = "today" | JourneyPhaseKey | FileView | DeskView;

const PHASES: JourneyPhaseKey[] = ["incorporation", "board", "annual", "periodic", "events", "registers"];

const FILE_NAV: { id: FileView; label: string }[] = [
  { id: "calendar", label: "Calendar" },
  { id: "findings", label: "Findings" },
  { id: "applicability", label: "Applicability" },
  { id: "meetings", label: "Meetings" },
  { id: "board", label: "Board & KMP" },
  { id: "events", label: "Events" },
  { id: "documents", label: "Documents" }
];

const DESK_NAV: { id: DeskView; label: string }[] = [
  { id: "advisor", label: "Advisor" },
  { id: "drafting", label: "Drafting" }
];

const severityClass: Record<ObligationSeverity, string> = {
  critical: "badge badge-critical",
  high: "badge badge-high",
  medium: "badge badge-medium",
  low: "badge badge-low"
};

function isPhase(view: ViewId): view is JourneyPhaseKey {
  return (PHASES as string[]).includes(view);
}

export function CompanyWorkspace({ initialContext }: { initialContext: CompanyContext }) {
  const [context, setContext] = useState(initialContext);
  const { company, snapshot, meetings, events, registers, directors, kmp, documents } = context;

  const action = useMemo(() => nextAction(snapshot), [snapshot]);
  const journey = useMemo(() => buildJourney(snapshot), [snapshot]);
  const [view, setView] = useState<ViewId>("today");
  const [advisorSeed, setAdvisorSeed] = useState<string | null>(null);
  const [draftSeed, setDraftSeed] = useState<{ type: DocumentType; subject: string; facts?: string } | null>(null);
  const [calIndex, setCalIndex] = useState(0);
  const [findingIndex, setFindingIndex] = useState(0);

  const adverseFindings = useMemo(() => snapshot.findings.filter((f) => f.severity !== "low"), [snapshot.findings]);
  const confirmations = useMemo(() => snapshot.findings.filter((f) => f.severity === "low"), [snapshot.findings]);
  const completed = snapshot.statuses.filter((s) => s.state === "completed");

  const openObligations = useMemo(
    () => snapshot.statuses.filter((s) => s.state !== "completed" && s.state !== "not-applicable"),
    [snapshot.statuses]
  );
  const evidenceCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const document of documents) {
      if (document.obligationId) counts.set(document.obligationId, (counts.get(document.obligationId) ?? 0) + 1);
    }
    return counts;
  }, [documents]);

  const chapter = isPhase(view) ? journey.find((p) => p.key === view) : undefined;
  const chapterObligations = useMemo(() => {
    const open: ObligationStatus[] = [];
    const done: ObligationStatus[] = [];
    if (!isPhase(view) || view === "registers") return { open, done };
    for (const status of snapshot.statuses) {
      if (phaseFor(status) !== view) continue;
      if (status.state === "completed" || status.state === "not-applicable") done.push(status);
      else open.push(status);
    }
    return { open, done };
  }, [view, snapshot.statuses]);

  const winningObligation = action?.obligationId
    ? snapshot.statuses.find((s) => s.id === action.obligationId)
    : undefined;

  const [focusId, setFocusId] = useState<string | null>(action?.obligationId ?? null);
  const focusedOpen = chapterObligations.open.find((o) => o.id === focusId) ?? chapterObligations.open[0];

  useEffect(() => {
    if (!isPhase(view) || view === "registers") return;
    if (winningObligation && phaseFor(winningObligation) === view) {
      setFocusId(winningObligation.id);
      return;
    }
    if (chapterObligations.open[0]) setFocusId(chapterObligations.open[0].id);
  }, [view]);

  function askAbout(obligation: ObligationStatus, step: PlaybookStep) {
    setAdvisorSeed(advisorQuestionForBeat(obligation.title, step));
    setView("advisor");
  }

  function draftBeat(obligation: ObligationStatus, step: PlaybookStep) {
    const hint = draftForBeat(obligation.guidanceKey, step, obligation.title);
    if (!hint) return;
    setDraftSeed({ type: hint.type, subject: hint.subject, facts: step.detail });
    setView("drafting");
  }

  function renderObligation(o: ObligationStatus, variant: "playbook" | "compact", hotkeys = false) {
    const draftable = isDraftable(o.guidanceKey);
    return (
      <ObligationRow
        key={o.id}
        obligation={o}
        companyId={company.id}
        onUpdate={setContext}
        evidenceCount={evidenceCounts.get(o.id) ?? 0}
        completedSteps={context.playbookProgress[o.id] ?? []}
        variant={variant}
        hotkeys={hotkeys}
        onAsk={(step) => askAbout(o, step)}
        onDraft={draftable ? (step) => draftBeat(o, step) : undefined}
      />
    );
  }

  return (
    <div className="playbook-layout">
      <nav className="playbook-toc" aria-label="Playbook">
        <div className="toc-group">
          <div className="toc-label">The playbook</div>
          <button className="toc-item" data-active={view === "today"} onClick={() => setView("today")}>
            <span className="toc-index">●</span>
            <span className="toc-copy">
              <span className="toc-title">Today</span>
              <span className="toc-meta">{action ? "one method, one beat" : "all clear"}</span>
            </span>
          </button>
          {journey.map((phase, index) => (
            <button
              key={phase.key}
              className="toc-item"
              data-active={view === phase.key}
              data-state={phase.applicableCount === 0 ? "idle" : phase.blockers.length ? "blocked" : phase.pct === 100 ? "complete" : "open"}
              onClick={() => setView(phase.key)}
            >
              <span className="toc-index">{String(index + 1).padStart(2, "0")}</span>
              <span className="toc-copy">
                <span className="toc-title">{phase.title}</span>
                <span className="toc-meta">
                  {phase.applicableCount === 0 ? "nothing applicable" : `${phase.doneCount}/${phase.applicableCount}`}
                </span>
              </span>
              <span className="toc-pct">{phase.pct}%</span>
            </button>
          ))}
        </div>

        <div className="toc-group">
          <div className="toc-label">The file</div>
          {FILE_NAV.map((item) => (
            <button key={item.id} className="toc-item toc-item-plain" data-active={view === item.id} onClick={() => setView(item.id)}>
              <span className="toc-title">{item.label}</span>
              {item.id === "calendar" && snapshot.overdue.length + snapshot.dueSoon.length > 0 ? (
                <span className="tab-count">{snapshot.overdue.length + snapshot.dueSoon.length}</span>
              ) : null}
              {item.id === "findings" && adverseFindings.length > 0 ? <span className="tab-count">{adverseFindings.length}</span> : null}
              {item.id === "documents" && documents.length > 0 ? <span className="tab-count">{documents.length}</span> : null}
            </button>
          ))}
        </div>

        <div className="toc-group">
          <div className="toc-label">The desk</div>
          {DESK_NAV.map((item) => (
            <button key={item.id} className="toc-item toc-item-plain" data-active={view === item.id} onClick={() => setView(item.id)}>
              <span className="toc-title">{item.label}</span>
            </button>
          ))}
        </div>
      </nav>

      <div className="playbook-stage">
        {view === "today" ? (
          <TodaySession
            action={action}
            obligation={winningObligation}
            render={() =>
              winningObligation ? renderObligation(winningObligation, "playbook", true) : <NextActionPanel action={null} />
            }
            onJumpChapter={winningObligation ? () => setView(phaseFor(winningObligation)) : undefined}
          />
        ) : null}

        {isPhase(view) ? (
          <>
            {action && winningObligation && phaseFor(winningObligation) !== view ? (
              <button className="na-jump" onClick={() => setView(phaseFor(winningObligation))}>
                <span className="na-eyebrow">Today&apos;s method is in another chapter</span>
                <span className="na-title">{action.title}</span>
              </button>
            ) : !action ? (
              <NextActionPanel action={null} />
            ) : null}

            {chapter ? (
              <div className="chapter-head">
                <div>
                  <div className="eyebrow">Chapter</div>
                  <h2 className="chapter-title">{chapter.title}</h2>
                  <p className="chapter-covers">{chapter.covers}</p>
                </div>
                <div className="chapter-progress">
                  <div className="journey-bar">
                    <div className="journey-bar-fill" style={{ width: `${chapter.pct}%` }} data-complete={chapter.pct === 100} />
                  </div>
                  <span className="faint">
                    {chapter.applicableCount === 0
                      ? "Nothing applicable in the window"
                      : `${chapter.doneCount} of ${chapter.applicableCount} done · ${chapter.pct}%`}
                  </span>
                </div>
              </div>
            ) : null}

            {view === "registers" ? (
              <RegistersTable registers={registers} />
            ) : (
              <>
                {chapterObligations.open.length ? (
                  <>
                    <MethodPager
                      index={Math.max(0, chapterObligations.open.findIndex((o) => o.id === focusedOpen?.id))}
                      total={chapterObligations.open.length}
                      onPrev={() => {
                        const i = chapterObligations.open.findIndex((o) => o.id === focusedOpen?.id);
                        if (i > 0) setFocusId(chapterObligations.open[i - 1].id);
                      }}
                      onNext={() => {
                        const i = chapterObligations.open.findIndex((o) => o.id === focusedOpen?.id);
                        if (i >= 0 && i < chapterObligations.open.length - 1) setFocusId(chapterObligations.open[i + 1].id);
                      }}
                    />
                    {focusedOpen ? <div className="method-list">{renderObligation(focusedOpen, "playbook", true)}</div> : null}
                  </>
                ) : (
                  <div className="empty">Nothing open in this chapter.</div>
                )}
                {chapterObligations.done.length > 0 ? (
                  <details className="closed-pack">
                    <summary>
                      Closed in this chapter · {chapterObligations.done.length}
                    </summary>
                    {chapterObligations.done.map((o) => renderObligation(o, "compact"))}
                  </details>
                ) : null}
              </>
            )}
          </>
        ) : null}

        {view === "calendar" && (
          <CalendarDeck
            overdue={snapshot.overdue}
            dueSoon={snapshot.dueSoon}
            upcoming={snapshot.upcoming}
            completedCount={completed.length}
            index={calIndex}
            onIndex={setCalIndex}
            companyId={company.id}
            render={(o) => renderObligation(o, "playbook", true)}
          />
        )}

        {view === "findings" && (
          <FindingsDeck
            adverse={adverseFindings}
            confirmations={confirmations}
            index={findingIndex}
            onIndex={setFindingIndex}
            severityClass={severityClass}
          />
        )}

        {view === "applicability" && (
          <>
            <div className="note section">
              <strong>{snapshot.profile.isSmallCompany ? "Small company under s.2(85)." : "Not a small company."}</strong>{" "}
              {snapshot.profile.smallCompanyReason} Board meetings:{" "}
              {snapshot.profile.hasBoardMeetingRelaxation
                ? "the s.173(5) relaxation applies — one meeting in each half of the calendar year, at least 90 days apart."
                : "the standard s.173(1) regime applies — four meetings a year, maximum 120-day gap."}
            </div>
            <div className="grid grid-2">
              {snapshot.profile.applicability.map((a) => (
                <div key={a.key} className="card">
                  <div className="finding-title" style={{ marginBottom: 5 }}>
                    <span className={a.applicable ? "badge badge-accent" : "badge badge-neutral"}>
                      {a.applicable ? "applies" : "does not apply"}
                    </span>
                    {a.label}
                  </div>
                  <div className="finding-detail">{a.reason}</div>
                  {a.applicable ? (
                    <div className="finding-detail" style={{ marginTop: 6 }}>
                      <strong>Requirement.</strong> {a.requirement}
                    </div>
                  ) : null}
                  <div className="cites">
                    {a.citations.map((c, i) => (
                      <span key={i} className="cite" title={c.instrument}>
                        {c.provision}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        {view === "meetings" && (
          <Section title="Meetings on file" eyebrow={`${meetings.length} recorded`}>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Held</th>
                    <th>Notice</th>
                    <th className="right">Present</th>
                    <th className="right">Board strength</th>
                    <th>Minutes entered</th>
                    <th>Agenda</th>
                  </tr>
                </thead>
                <tbody>
                  {meetings.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <span className="badge badge-neutral">{m.meetingType}</span>
                      </td>
                      <td className="num">{m.meetingDate}</td>
                      <td className="num faint">{m.noticeDate ?? "—"}</td>
                      <td className="right num">{m.attendeeCount}</td>
                      <td className="right num faint">{m.boardStrengthOnDate ?? "—"}</td>
                      <td className="num">
                        {m.minutesEnteredDate ?? <span className="badge badge-high">not entered</span>}
                      </td>
                      <td className="muted">{m.agenda}</td>
                    </tr>
                  ))}
                  {meetings.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="empty">
                        No meetings recorded.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
            <div className="note" style={{ marginTop: 12 }}>
              Directors on file: {directors.filter((d) => !d.cessationDate).length} in office. Quorum for a board meeting
              is one-third of the total strength or two directors, whichever is higher (s.174(1)); for a general meeting it
              is {company.companyClass === "private" ? "two members" : "5, 15 or 30 members depending on the member count"}{" "}
              (s.103(1)).
            </div>
          </Section>
        )}

        {view === "board" && (
          <Section title="Board & key managerial personnel" eyebrow={`${directors.filter((d) => !d.cessationDate).length} in office`}>
            <BoardPanel companyId={company.id} directors={directors} kmp={kmp} onUpdate={setContext} />
          </Section>
        )}

        {view === "events" && (
          <>
            <Section title="Record a statutory event" eyebrow="raises its filings immediately">
              <EventForm companyId={company.id} onUpdate={setContext} />
            </Section>
            <Section title="Events on file" eyebrow={`${events.length} recorded`}>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Event</th>
                      <th>Description</th>
                      <th>Reference</th>
                    </tr>
                  </thead>
                  <tbody>
                    {events.map((e) => (
                      <tr key={e.id}>
                        <td className="num">{e.eventDate}</td>
                        <td>
                          <span className="badge badge-neutral">{e.eventType.replace(/-/g, " ")}</span>
                        </td>
                        <td className="muted">{e.description}</td>
                        <td className="mono faint">{e.referenceId ?? "—"}</td>
                      </tr>
                    ))}
                    {events.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="empty">
                          No events recorded.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </Section>
          </>
        )}

        {view === "documents" && (
          <Section title="Documents" eyebrow={`${documents.length} on file`}>
            <DocumentPanel companyId={company.id} documents={documents} openObligations={openObligations} onUpdate={setContext} />
          </Section>
        )}

        {view === "advisor" && <AdvisorPanel companyId={company.id} companyName={company.name} seedQuestion={advisorSeed} />}

        {view === "drafting" && <DraftingPanel companyId={company.id} seed={draftSeed} />}

        {(view === "calendar" || view === "findings") && (snapshot.totalAdditionalFeeInr > 0 || snapshot.totalCompanyPenaltyInr > 0) ? (
          <div className="note note-warn">
            <strong>Exposure is two separate amounts.</strong> The additional fee of{" "}
            {formatInr(snapshot.totalAdditionalFeeInr)} is payable to the Registrar with the belated form under s.403. The
            penalty of {formatInr(snapshot.totalCompanyPenaltyInr)} on the company and{" "}
            {formatInr(snapshot.totalOfficerPenaltyInr)} on each officer in default is adjudicated separately under the
            operative section — paying the fee does not extinguish it.
          </div>
        ) : null}
      </div>
    </div>
  );
}

function TodaySession({
  action,
  obligation,
  render,
  onJumpChapter
}: {
  action: NextAction | null;
  obligation?: ObligationStatus;
  render: () => ReactNode;
  onJumpChapter?: () => void;
}) {
  return (
    <div className="session">
      <div className="chapter-head">
        <div>
          <div className="eyebrow">Today</div>
          <h2 className="chapter-title">{action ? action.title : "Nothing owed"}</h2>
          <p className="chapter-covers">
            {obligation
              ? "One method. One beat. Confirm it, skip it, draft it, or ask — then the next one takes its place."
              : "Record an event as it happens and its method will open here."}
          </p>
        </div>
      </div>
      {render()}
      {onJumpChapter ? (
        <button className="na-open" onClick={onJumpChapter}>
          See it in its chapter →
        </button>
      ) : null}
    </div>
  );
}

function MethodPager({
  index,
  total,
  onPrev,
  onNext
}: {
  index: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
}) {
  return (
    <div className="method-pager">
      <button disabled={index <= 0} onClick={onPrev}>
        ← Previous method
      </button>
      <span className="method-pager-count">
        Method {Math.min(index + 1, total)} of {total}
      </span>
      <button disabled={index >= total - 1} onClick={onNext}>
        Next method →
      </button>
    </div>
  );
}

function CalendarDeck({
  overdue,
  dueSoon,
  upcoming,
  completedCount,
  index,
  onIndex,
  companyId,
  render
}: {
  overdue: ObligationStatus[];
  dueSoon: ObligationStatus[];
  upcoming: ObligationStatus[];
  completedCount: number;
  index: number;
  onIndex: (n: number) => void;
  companyId: string;
  render: (o: ObligationStatus) => ReactNode;
}) {
  const items = [...overdue, ...dueSoon, ...upcoming];
  const current = items[Math.min(index, Math.max(0, items.length - 1))];
  return (
    <>
      <div className="inline" style={{ justifyContent: "space-between", marginBottom: 8 }}>
        <MethodPager
          index={items.length ? Math.min(index, items.length - 1) : 0}
          total={items.length}
          onPrev={() => onIndex(Math.max(0, index - 1))}
          onNext={() => onIndex(Math.min(items.length - 1, index + 1))}
        />
        <a className="linklike" href={`/api/companies/${companyId}/calendar.ics`}>
          Export (.ics)
        </a>
      </div>
      {current ? render(current) : <div className="empty">Nothing open on the calendar.</div>}
      <p className="faint" style={{ marginTop: 12, fontSize: 12.5 }}>
        {overdue.length} overdue · {dueSoon.length} due in 30 days · {upcoming.length} upcoming · {completedCount} filed
      </p>
    </>
  );
}

function FindingsDeck({
  adverse,
  confirmations,
  index,
  onIndex,
  severityClass
}: {
  adverse: ComplianceFinding[];
  confirmations: ComplianceFinding[];
  index: number;
  onIndex: (n: number) => void;
  severityClass: Record<ObligationSeverity, string>;
}) {
  const current = adverse[Math.min(index, Math.max(0, adverse.length - 1))];
  return (
    <>
      {adverse.length ? (
        <>
          <MethodPager
            index={Math.min(index, adverse.length - 1)}
            total={adverse.length}
            onPrev={() => onIndex(Math.max(0, index - 1))}
            onNext={() => onIndex(Math.min(adverse.length - 1, index + 1))}
          />
          <div className="card">
            <div className="finding">
              <div className="finding-title">
                <span className={severityClass[current.severity]}>{current.severity}</span>
                {current.title}
              </div>
              <div className="finding-detail">{current.detail}</div>
              <div className="cites">
                {current.citations.map((c, i) => (
                  <span key={i} className="cite" title={c.instrument}>
                    {c.provision}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="empty">No adverse findings.</div>
      )}
      {confirmations.length > 0 ? (
        <details className="closed-pack">
          <summary>Confirmed compliant · {confirmations.length}</summary>
          {confirmations.map((f) => (
            <div key={f.key} className="finding">
              <div className="finding-title">
                <span className="badge badge-good">ok</span>
                {f.title}
              </div>
              <div className="finding-detail">{f.detail}</div>
            </div>
          ))}
        </details>
      ) : null}
    </>
  );
}

function RegistersTable({ registers }: { registers: CompanyContext["registers"] }) {
  return (
    <Section title="Statutory registers" eyebrow={`${registers.filter((r) => r.isMaintained).length} of ${registers.length} maintained`}>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Register</th>
              <th>Status</th>
              <th>Last written up</th>
              <th>Kept at</th>
              <th>Provision</th>
            </tr>
          </thead>
          <tbody>
            {registers.map((r) => {
              const definition = REGISTER_CATALOGUE.find((d) => d.code === r.registerCode);
              return (
                <tr key={r.id}>
                  <td>
                    <div className="stack">
                      <strong>{r.registerCode}</strong>
                      <span className="faint" style={{ fontSize: 11.5 }}>
                        {definition?.name}
                      </span>
                    </div>
                  </td>
                  <td>
                    {r.isMaintained ? (
                      <span className="badge badge-good">maintained</span>
                    ) : (
                      <span className="badge badge-critical">not maintained</span>
                    )}
                  </td>
                  <td className="num faint">{r.lastUpdatedDate ?? "—"}</td>
                  <td className="muted">{r.keptAt}</td>
                  <td>
                    <div className="cites">
                      {definition?.citations.map((c, i) => (
                        <span key={i} className="cite" title={c.instrument}>
                          {c.provision}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

function Section({ title, eyebrow, children }: { title: string; eyebrow?: string; children: React.ReactNode }) {
  return (
    <div className="section">
      <div className="inline" style={{ justifyContent: "space-between", marginBottom: 9 }}>
        <h2 style={{ margin: 0 }}>{title}</h2>
        {eyebrow ? <span className="faint" style={{ fontSize: 12 }}>{eyebrow}</span> : null}
      </div>
      <div className="card">{children}</div>
    </div>
  );
}
