"use client";

import { useEffect, useMemo, useState } from "react";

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
import type { CompanyContext } from "@/lib/repository";
import type { ObligationSeverity, ObligationStatus } from "@/lib/types";

type FileView = "calendar" | "findings" | "applicability" | "meetings" | "board" | "events" | "documents";
type DeskView = "advisor" | "drafting";
type ViewId = JourneyPhaseKey | FileView | DeskView;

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

function defaultChapter(statuses: ObligationStatus[], obligationId: string | null | undefined): JourneyPhaseKey {
  if (obligationId) {
    const match = statuses.find((s) => s.id === obligationId);
    if (match) return phaseFor(match);
  }
  return "annual";
}

export function CompanyWorkspace({ initialContext }: { initialContext: CompanyContext }) {
  const [context, setContext] = useState(initialContext);
  const { company, snapshot, meetings, events, registers, directors, kmp, documents } = context;

  const action = useMemo(() => nextAction(snapshot), [snapshot]);
  const journey = useMemo(() => buildJourney(snapshot), [snapshot]);
  const [view, setView] = useState<ViewId>(() => defaultChapter(snapshot.statuses, action?.obligationId));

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

  function renderObligation(o: ObligationStatus, variant: "playbook" | "compact") {
    return (
      <ObligationRow
        key={o.id}
        obligation={o}
        companyId={company.id}
        onUpdate={setContext}
        evidenceCount={evidenceCounts.get(o.id) ?? 0}
        completedSteps={context.playbookProgress[o.id] ?? []}
        variant={variant}
      />
    );
  }

  return (
    <div className="playbook-layout">
      <nav className="playbook-toc" aria-label="Playbook">
        <div className="toc-group">
          <div className="toc-label">The playbook</div>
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
                    <div className="queue" role="listbox" aria-label="Open methods in this chapter">
                      {chapterObligations.open.map((o) => (
                        <button
                          key={o.id}
                          className="queue-chip"
                          data-active={focusedOpen?.id === o.id}
                          data-state={o.state}
                          onClick={() => setFocusId(o.id)}
                        >
                          <span className="mono">{o.formCode ?? "duty"}</span>
                          <span className="queue-chip-due">
                            {o.state === "overdue" ? `${Math.abs(o.daysRemaining)}d late` : `${o.daysRemaining}d`}
                          </span>
                        </button>
                      ))}
                    </div>
                    {focusedOpen ? (
                      <div className="method-list">
                        {winningObligation?.id === focusedOpen.id ? (
                          <div className="na-eyebrow">Today&apos;s method</div>
                        ) : null}
                        {renderObligation(focusedOpen, "playbook")}
                      </div>
                    ) : null}
                  </>
                ) : (
                  <div className="empty">Nothing open in this chapter.</div>
                )}
                {chapterObligations.done.length > 0 ? (
                  <Section title="Closed in this chapter" eyebrow={`${chapterObligations.done.length} item(s)`}>
                    {chapterObligations.done.map((o) => renderObligation(o, "compact"))}
                  </Section>
                ) : null}
              </>
            )}
          </>
        ) : null}

        {view === "calendar" && (
          <>
            <div className="inline" style={{ justifyContent: "flex-end", marginBottom: 8 }}>
              <a className="linklike" href={`/api/companies/${company.id}/calendar.ics`} title="Every open due date as an all-day event with a 7-day reminder">
                Export to calendar (.ics)
              </a>
            </div>
            <Section title="Overdue" eyebrow={`${snapshot.overdue.length} item(s)`}>
              {snapshot.overdue.length ? snapshot.overdue.map((o) => renderObligation(o, "compact")) : <div className="empty">Nothing is overdue.</div>}
            </Section>
            <Section title="Due within 30 days" eyebrow={`${snapshot.dueSoon.length} item(s)`}>
              {snapshot.dueSoon.length ? snapshot.dueSoon.map((o) => renderObligation(o, "compact")) : <div className="empty">Nothing falls due in the next 30 days.</div>}
            </Section>
            <Section title="Upcoming" eyebrow={`${snapshot.upcoming.length} item(s)`}>
              {snapshot.upcoming.length ? snapshot.upcoming.map((o) => renderObligation(o, "compact")) : <div className="empty">Nothing further in the calendar window.</div>}
            </Section>
            <Section title="Completed" eyebrow={`${completed.length} item(s)`}>
              {completed.length ? (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Form</th>
                        <th>Obligation</th>
                        <th>Due</th>
                        <th>Filed</th>
                        <th>SRN</th>
                      </tr>
                    </thead>
                    <tbody>
                      {completed.map((o) => (
                        <tr key={o.id}>
                          <td className="mono">{o.formCode ?? "—"}</td>
                          <td>{o.title}</td>
                          <td className="num">{o.dueDate}</td>
                          <td className="num">
                            {o.filedDate}
                            {o.exposure ? <span className="badge badge-high" style={{ marginLeft: 6 }}>{o.exposure.daysLate}d late</span> : null}
                          </td>
                          <td className="mono faint">{o.srn ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty">Nothing recorded as completed yet.</div>
              )}
            </Section>
          </>
        )}

        {view === "findings" && (
          <>
            <Section title="Findings requiring action" eyebrow={`${adverseFindings.length} item(s)`}>
              {adverseFindings.length ? (
                <div className="card">
                  {adverseFindings.map((f) => (
                    <div key={f.key} className="finding">
                      <div className="finding-title">
                        <span className={severityClass[f.severity]}>{f.severity}</span>
                        {f.title}
                      </div>
                      <div className="finding-detail">{f.detail}</div>
                      <div className="cites">
                        {f.citations.map((c, i) => (
                          <span key={i} className="cite" title={c.instrument}>
                            {c.provision}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty">No adverse findings.</div>
              )}
            </Section>
            <Section title="Confirmed compliant" eyebrow={`${confirmations.length} check(s) passed`}>
              {confirmations.length ? (
                <div className="card">
                  {confirmations.map((f) => (
                    <div key={f.key} className="finding">
                      <div className="finding-title">
                        <span className="badge badge-good">ok</span>
                        {f.title}
                      </div>
                      <div className="finding-detail">{f.detail}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty">No confirmations recorded.</div>
              )}
            </Section>
          </>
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

        {view === "advisor" && <AdvisorPanel companyId={company.id} companyName={company.name} />}

        {view === "drafting" && <DraftingPanel companyId={company.id} />}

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
