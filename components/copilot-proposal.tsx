"use client";

import { useState } from "react";

import { useCopilot, type WorkspaceTab } from "@/components/copilot-provider";
import type { CopilotAction } from "@/lib/ai/copilot-types";
import { todayIso } from "@/lib/companies-act/dates";
import type { DocumentType } from "@/lib/document-types";
import type { CompanyContext } from "@/lib/repository";
import type { ObligationStatus } from "@/lib/types";

const TAB_OK = new Set<string>([
  "journey",
  "calendar",
  "findings",
  "applicability",
  "meetings",
  "board",
  "registers",
  "events",
  "documents",
  "drafting"
]);

export function CopilotProposals({
  actions,
  statuses,
  onUpdate
}: {
  actions: CopilotAction[];
  statuses: ObligationStatus[];
  onUpdate?: (context: CompanyContext) => void;
}) {
  const copilot = useCopilot();
  const openIds = new Set(
    statuses.filter((s) => s.state !== "completed" && s.state !== "not-applicable").map((s) => s.id)
  );

  if (!actions.length) return null;

  return (
    <div className="copilot-proposals">
      <div className="copilot-proposals-label">Suggested next steps</div>
      {actions.map((action, i) => (
        <ProposalCard
          key={i}
          action={action}
          openIds={openIds}
          statuses={statuses}
          companyId={copilot.companyId}
          onUpdate={onUpdate}
          onOpenTab={(tab, obligationId) => {
            if (TAB_OK.has(tab)) copilot.setTab(tab as WorkspaceTab);
            if (obligationId) copilot.setFocusObligationId(obligationId);
          }}
          onOpenDraft={(prefill) => copilot.openDraft(prefill)}
        />
      ))}
    </div>
  );
}

function ProposalCard({
  action,
  openIds,
  statuses,
  companyId,
  onUpdate,
  onOpenTab,
  onOpenDraft
}: {
  action: CopilotAction;
  openIds: Set<string>;
  statuses: ObligationStatus[];
  companyId: string;
  onUpdate?: (context: CompanyContext) => void;
  onOpenTab: (tab: string, obligationId?: string | null) => void;
  onOpenDraft: (prefill: {
    documentType?: DocumentType;
    subject?: string;
    facts?: string;
    meetingDate?: string;
  }) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (action.type === "open-tab") {
    return (
      <div className="copilot-proposal">
        <div className="copilot-proposal-body">
          <strong>Open {action.tab}</strong>
          {action.obligationId ? <span className="faint"> · focus filing</span> : null}
        </div>
        <button type="button" className="primary" onClick={() => onOpenTab(action.tab, action.obligationId)}>
          Go →
        </button>
      </div>
    );
  }

  if (action.type === "open-draft") {
    return (
      <div className="copilot-proposal">
        <div className="copilot-proposal-body">
          <strong>Draft document</strong>
          <span className="faint"> · {action.documentType.replace(/-/g, " ")}</span>
          {action.subject ? <div className="copilot-proposal-reason">{action.subject}</div> : null}
        </div>
        <button
          type="button"
          className="primary"
          onClick={() =>
            onOpenDraft({
              documentType: action.documentType,
              subject: action.subject,
              facts: action.facts,
              meetingDate: action.meetingDate
            })
          }
        >
          Open drafting →
        </button>
      </div>
    );
  }

  const obligation = statuses.find((s) => s.id === action.obligationId);
  if (!openIds.has(action.obligationId) || !obligation) {
    return (
      <div className="copilot-proposal" data-invalid="true">
        <div className="copilot-proposal-body">
          <strong>Mark filed (ignored)</strong>
          <div className="copilot-proposal-reason faint">
            Proposal named an obligation that is not open — not offered.
          </div>
        </div>
      </div>
    );
  }

  async function apply() {
    if (!onUpdate || action.type !== "propose-mark-filed") return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/companies/${companyId}/obligations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          obligationId: action.obligationId,
          status: "filed",
          filedDate: action.filedDate || todayIso(),
          srn: null,
          notes: action.reason ?? ""
        })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Could not mark filed.");
      onUpdate(payload.context);
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not mark filed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="copilot-proposal" data-kind="mark-filed">
      <div className="copilot-proposal-body">
        <strong>Propose: mark filed</strong>
        <div className="copilot-proposal-reason">
          {obligation.formCode ? <span className="mono">{obligation.formCode} </span> : null}
          {obligation.title}
        </div>
        {action.reason ? (
          <div className="faint" style={{ fontSize: 11.5, marginTop: 4 }}>
            {action.reason}
          </div>
        ) : null}
        {error ? <div className="err">{error}</div> : null}
        {done ? (
          <div className="faint" style={{ color: "var(--good)" }}>
            Recorded as filed.
          </div>
        ) : null}
      </div>
      {!done ? (
        <button type="button" className="primary" disabled={busy || !onUpdate} onClick={() => void apply()}>
          {busy ? <span className="spinner" /> : "Confirm"}
        </button>
      ) : null}
    </div>
  );
}
