"use client";

import { useEffect, useMemo, useState } from "react";

import { BoardPanel } from "@/components/board-panel";
import { CopilotProvider, useCopilot, type WorkspaceTab } from "@/components/copilot-provider";
import { CopilotRail } from "@/components/copilot-rail";
import { DocumentPanel } from "@/components/document-panel";
import { DraftingPanel } from "@/components/drafting-panel";
import { EventForm } from "@/components/event-form";
import { JourneyRail } from "@/components/journey-rail";
import { NextActionPanel } from "@/components/next-action";
import { ObligationCalendar } from "@/components/obligation-calendar";
import { findingSelection } from "@/lib/ai/copilot-types";
import { formatInr } from "@/lib/companies-act/classification";
import { buildJourney } from "@/lib/companies-act/journey";
import { REGISTER_CATALOGUE } from "@/lib/companies-act/registers";
import { nextAction } from "@/lib/guidance";
import type { CompanyContext } from "@/lib/repository";
import type { ObligationSeverity } from "@/lib/types";

type TabId = WorkspaceTab;

const severityClass: Record<ObligationSeverity, string> = {
  critical: "badge badge-critical",
  high: "badge badge-high",
  medium: "badge badge-medium",
  low: "badge badge-low"
};

/**
 * The e-forms each applicability test leads to, so its card can print the official form at
 * the position where the duty is explained. Tests whose output is a policy, register or
 * board action (woman director, vigil mechanism, …) have no e-form and no entry here.
 */
const APPLICABILITY_FORM_CODES: Record<string, string[]> = {
  csr: ["CSR-2"],
  "cost-audit": ["CRA-2", "CRA-4"],
  dematerialisation: ["PAS-6"],
  kmp: ["MR-1"]
};

const TAB_GROUPS: { label: string; tabs: { id: TabId; label: string }[] }[] = [
  {
    label: "Work",
    tabs: [
      { id: "journey", label: "Journey" },
      { id: "calendar", label: "Calendar" },
      { id: "findings", label: "Findings" },
      { id: "events", label: "Events" },
      { id: "documents", label: "Documents" },
      { id: "drafting", label: "Drafting" }
    ]
  },
  {
    label: "File",
    tabs: [
      { id: "applicability", label: "Applicability" },
      { id: "meetings", label: "Meetings" },
      { id: "board", label: "Board" },
      { id: "registers", label: "Registers" }
    ]
  }
];

export function CompanyWorkspace({ initialContext }: { initialContext: CompanyContext }) {
  const [context, setContext] = useState(initialContext);
  const [tab, setTab] = useState<TabId>("journey");

  return (
    <CopilotProvider companyId={initialContext.company.id} companyName={initialContext.company.name} setTab={setTab}>
      <CompanyWorkspaceInner context={context} setContext={setContext} tab={tab} setTab={setTab} />
    </CopilotProvider>
  );
}

function CompanyWorkspaceInner({
  context,
  setContext,
  tab,
  setTab
}: {
  context: CompanyContext;
  setContext: (c: CompanyContext) => void;
  tab: TabId;
  setTab: (t: TabId) => void;
}) {
  const copilot = useCopilot();
  const { company, snapshot, meetings, events, registers, directors, kmp, documents } = context;

  const adverseFindings = useMemo(() => snapshot.findings.filter((f) => f.severity !== "low"), [snapshot.findings]);
  const confirmations = useMemo(() => snapshot.findings.filter((f) => f.severity === "low"), [snapshot.findings]);
  const applicable = snapshot.profile.applicability.filter((a) => a.applicable);

  const action = useMemo(() => nextAction(snapshot), [snapshot]);
  const journey = useMemo(() => buildJourney(snapshot), [snapshot]);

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

  const counts: Partial<Record<TabId, number>> = {
    calendar: snapshot.overdue.length + snapshot.dueSoon.length,
    findings: adverseFindings.length,
    applicability: applicable.length,
    meetings: meetings.length,
    board: directors.filter((d) => !d.cessationDate).length,
    registers: registers.filter((r) => !r.isMaintained).length,
    events: events.length,
    documents: documents.length
  };

  const alertTabs = new Set<TabId>();
  if (snapshot.overdue.length) alertTabs.add("calendar");
  if (adverseFindings.some((f) => f.severity === "critical")) alertTabs.add("findings");
  if (registers.some((r) => !r.isMaintained)) alertTabs.add("registers");

  // When copilot focuses an obligation (new id), open calendar once
  useEffect(() => {
    if (copilot.focusObligationId) setTab("calendar");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to focus id changes
  }, [copilot.focusObligationId]);

  return (
    <div className="company-layout" data-copilot-open={copilot.open}>
      <div className="company-main">
        <NextActionPanel
          action={action}
          completedSteps={action?.obligationId ? context.playbookProgress[action.obligationId] ?? [] : []}
          onOpenCalendar={() => {
            setTab("calendar");
            if (action?.obligationId) copilot.setFocusObligationId(action.obligationId);
          }}
        />

        <nav className="workspace-nav" aria-label="Company workspace">
          <div className="tab-groups">
            {TAB_GROUPS.map((group) => (
              <div key={group.label} className="tab-group">
                <span className="tab-group-label">{group.label}</span>
                <div className="tab-group-tabs" role="tablist" aria-label={group.label}>
                  {group.tabs.map((t) => {
                    const count = counts[t.id];
                    return (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        className="tab"
                        data-active={tab === t.id}
                        aria-selected={tab === t.id}
                        onClick={() => setTab(t.id)}
                      >
                        {t.label}
                        {count != null && count > 0 ? (
                          <span className="tab-count" data-alert={alertTabs.has(t.id)}>
                            {count}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </nav>

      {tab === "journey" && (
        <Section title="Readiness journey" eyebrow="not-applicable items are excluded from every percentage">
          <JourneyRail phases={journey} />
        </Section>
      )}

      {tab === "calendar" && (
        <div className="section">
          <div className="inline" style={{ justifyContent: "flex-end", marginBottom: 8 }}>
            <button
              type="button"
              title="Printable replicas of every open e-form, pre-filled from the company file"
              onClick={() =>
                window.open(`/api/companies/${company.id}/filing-packs?format=html`, "_blank", "noopener")
              }
            >
              Print official forms — all open
            </button>
          </div>
          <ObligationCalendar
            companyId={company.id}
            statuses={snapshot.statuses}
            onUpdate={setContext}
            evidenceCounts={evidenceCounts}
            playbookProgress={context.playbookProgress}
            focusObligationId={copilot.focusObligationId}
            onFocusConsumed={() => copilot.setFocusObligationId(null)}
          />
        </div>
      )}

      {tab === "findings" && (
        <>
          <Section title="Findings requiring action" eyebrow={`${adverseFindings.length} item(s)`}>
            {adverseFindings.length ? (
              adverseFindings.map((f) => (
                <div key={f.key} className="finding">
                  <div className="finding-title">
                    <span className={severityClass[f.severity]}>{f.severity}</span>
                    {f.title}
                    <button
                      type="button"
                      className="ask-sachiv"
                      onClick={() =>
                        copilot.askAbout(findingSelection({ key: f.key, title: f.title }), { autoSend: true })
                      }
                    >
                      Guide me
                    </button>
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
              ))
            ) : (
              <Empty title="No adverse findings" body="Governance and threshold checks are clear." />
            )}
          </Section>

          <Section title="Confirmed compliant" eyebrow={`${confirmations.length} check(s) passed`}>
            {confirmations.length ? (
              confirmations.map((f) => (
                <div key={f.key} className="finding">
                  <div className="finding-title">
                    <span className="badge badge-good">ok</span>
                    {f.title}
                  </div>
                  <div className="finding-detail">{f.detail}</div>
                </div>
              ))
            ) : (
              <Empty title="No confirmations recorded" body="Passed checks will appear here." />
            )}
          </Section>
        </>
      )}

      {tab === "applicability" && (
        <>
          <div className="note section">
            <strong>{snapshot.profile.isSmallCompany ? "Small company under s.2(85)." : "Not a small company."}</strong>{" "}
            {snapshot.profile.smallCompanyReason} Board meetings:{" "}
            {snapshot.profile.hasBoardMeetingRelaxation
              ? "the s.173(5) relaxation applies — one meeting in each half of the calendar year, at least 90 days apart."
              : "the standard s.173(1) regime applies — four meetings a year, maximum 120-day gap."}
          </div>

          <div className="grid grid-2">
            {snapshot.profile.applicability.map((a) => {
              const formCodes = APPLICABILITY_FORM_CODES[a.key] ?? [];
              const openForms = a.applicable
                ? openObligations
                    .filter((o) => o.formCode !== null && formCodes.includes(o.formCode))
                    .sort((x, y) => x.dueDate.localeCompare(y.dueDate))
                : [];
              return (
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
                  {openForms.length ? (
                    <div className="inline" style={{ marginTop: 8, flexWrap: "wrap", gap: 6 }}>
                      {openForms.map((o) => (
                        <button
                          key={o.id}
                          type="button"
                          title={`Printable ${o.formCode} replica pre-filled from the company file — not the MCA e-form`}
                          onClick={() =>
                            window.open(
                              `/api/companies/${company.id}/filing-packs/${encodeURIComponent(o.id)}?format=html`,
                              "_blank",
                              "noopener"
                            )
                          }
                        >
                          🖨 {o.formCode} — due {o.dueDate}
                        </button>
                      ))}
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
              );
            })}
          </div>
        </>
      )}

      {tab === "meetings" && (
        <Section title="Meetings on file" eyebrow={`${meetings.length} recorded`}>
          <div className="table-wrap" style={{ border: "none", boxShadow: "none", borderRadius: 0 }}>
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
                    <td colSpan={7}>
                      <Empty title="No meetings recorded" body="Board and general meetings will list here." />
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

      {tab === "board" && (
        <Section
          title="Board & key managerial personnel"
          eyebrow={`${directors.filter((d) => !d.cessationDate).length} in office`}
        >
          <BoardPanel companyId={company.id} directors={directors} kmp={kmp} onUpdate={setContext} />
        </Section>
      )}

      {tab === "registers" && (
        <Section
          title="Statutory registers"
          eyebrow={`${registers.filter((r) => r.isMaintained).length} of ${registers.length} maintained`}
        >
          <div className="table-wrap" style={{ border: "none", boxShadow: "none", borderRadius: 0 }}>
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
      )}

      {tab === "events" && (
        <>
          <Section title="Record a statutory event" eyebrow="raises its filings immediately">
            <EventForm companyId={company.id} onUpdate={setContext} />
          </Section>

          <Section title="Events on file" eyebrow={`${events.length} recorded`}>
            <div className="table-wrap" style={{ border: "none", boxShadow: "none", borderRadius: 0 }}>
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
                      <td colSpan={4}>
                        <Empty title="No events recorded" body="Appointments, charges and allotments start their clocks here." />
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </Section>
        </>
      )}

      {tab === "documents" && (
        <Section title="Documents" eyebrow={`${documents.length} on file`}>
          <DocumentPanel
            companyId={company.id}
            documents={documents}
            openObligations={openObligations}
            onUpdate={setContext}
          />
        </Section>
      )}

      {tab === "drafting" && (
        <DraftingPanel companyId={company.id} prefill={copilot.draftPrefill} />
      )}

      {(tab === "calendar" || tab === "findings") &&
      (snapshot.totalAdditionalFeeInr > 0 || snapshot.totalCompanyPenaltyInr > 0) ? (
        <div className="note note-warn">
          <strong>Exposure is two separate amounts.</strong> The additional fee of{" "}
          {formatInr(snapshot.totalAdditionalFeeInr)} is payable to the Registrar with the belated form under s.403. The
          penalty of {formatInr(snapshot.totalCompanyPenaltyInr)} on the company and{" "}
          {formatInr(snapshot.totalOfficerPenaltyInr)} on each officer in default is adjudicated separately under the
          operative section — paying the fee does not extinguish it.
        </div>
      ) : null}
      </div>

      <CopilotRail statuses={snapshot.statuses} asOf={snapshot.asOf} onUpdate={setContext} />
    </div>
  );
}

function Section({
  title,
  eyebrow,
  children,
  tone
}: {
  title: string;
  eyebrow?: string;
  children: React.ReactNode;
  tone?: "critical" | "high";
}) {
  return (
    <div className="section">
      <div className="section-head">
        <h2>
          {title}
          {tone === "critical" ? (
            <span className="badge badge-critical" style={{ marginLeft: 8, verticalAlign: "middle" }}>
              action
            </span>
          ) : null}
          {tone === "high" ? (
            <span className="badge badge-high" style={{ marginLeft: 8, verticalAlign: "middle" }}>
              soon
            </span>
          ) : null}
        </h2>
        {eyebrow ? (
          <span className="faint" style={{ fontSize: 12 }}>
            {eyebrow}
          </span>
        ) : null}
      </div>
      <div className="card">{children}</div>
    </div>
  );
}

function Empty({ title, body }: { title: string; body: string }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {body}
    </div>
  );
}
