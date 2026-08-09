"use client";

/**
 * The Documents tab. Picker, drag-drop and paste all converge on ONE handleFile so the
 * three entry points cannot drift. Client-side validation mirrors the server's allow-list
 * exactly (same module), so rejections are instant. No progress bar — fetch cannot report
 * upload progress, an accepted limitation.
 */

import { useRef, useState } from "react";

import { ACCEPT_ATTRIBUTE, rejectFile } from "@/lib/documents/accepted-files";
import type { CompanyContext } from "@/lib/repository";
import type { DocumentRecord, ObligationStatus } from "@/lib/types";

const TYPE_LABELS: Record<DocumentRecord["documentType"], string> = {
  "board-resolution": "Board resolution",
  minutes: "Minutes",
  "meeting-notice": "Meeting notice",
  "mca-challan": "MCA challan",
  "eform-acknowledgement": "e-Form acknowledgement",
  "financial-statements": "Financial statements",
  "auditors-report": "Auditor's report",
  "secretarial-audit-report": "Secretarial audit (MR-3)",
  "boards-report": "Board's report",
  "share-certificate": "Share certificate",
  "charge-document": "Charge document",
  "register-extract": "Register extract",
  "director-declaration": "Director declaration",
  "certificate-of-incorporation": "Certificate of incorporation",
  other: "Unclassified"
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DocumentPanel({
  companyId,
  documents,
  openObligations,
  onUpdate
}: {
  companyId: string;
  documents: DocumentRecord[];
  openObligations: ObligationStatus[];
  onUpdate: (context: CompanyContext) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File) {
    const rejection = rejectFile(file.name, file.size);
    if (rejection) {
      setError(rejection);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch(`/api/companies/${companyId}/documents`, { method: "POST", body });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Upload failed.");
      onUpdate(payload.context);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  async function call(path: string, init: RequestInit) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(path, init);
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "That did not work.");
      onUpdate(payload.context);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not work.");
    } finally {
      setBusy(false);
    }
  }

  function describeProposal(document: DocumentRecord): { headline: string; fields: [string, string][] } | null {
    const proposal = document.classification?.proposal;
    if (!proposal || proposal.kind === "none") return null;
    if (proposal.kind === "mark-filing-filed") {
      const target = openObligations.find((o) => o.id === proposal.obligationId);
      return {
        headline: `Mark filed: ${target ? target.title : proposal.obligationId}`,
        fields: [
          ["Filed date", proposal.filedDate ?? "not stated in the document — will record today's date"],
          ["SRN", proposal.srn ?? "not stated in the document"]
        ]
      };
    }
    if (proposal.kind === "record-event") {
      return {
        headline: `Record event: ${proposal.eventType.replace(/-/g, " ")}`,
        fields: [
          ["Date", proposal.eventDate ?? "NOT STATED — cannot be applied without it"],
          ["Description", proposal.description || "—"],
          ["Amount", proposal.amountInr != null ? `₹${proposal.amountInr.toLocaleString("en-IN")}` : "—"]
        ]
      };
    }
    return {
      headline: `Record ${proposal.meetingType.toUpperCase()} meeting`,
      fields: [
        ["Date", proposal.meetingDate ?? "NOT STATED — cannot be applied without it"],
        ["Present", proposal.attendeeCount != null ? String(proposal.attendeeCount) : "—"]
      ]
    };
  }

  return (
    <div>
      <div
        className="dropzone"
        data-over={dragOver}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file) void handleFile(file);
        }}
        onPaste={(e) => {
          const file = e.clipboardData.files?.[0];
          if (file) void handleFile(file);
        }}
        tabIndex={0}
      >
        <strong>Drop a document here</strong>, paste it, or{" "}
        <button className="linklike" disabled={busy} onClick={() => inputRef.current?.click()}>
          choose a file
        </button>
        <div className="wizard-hint" style={{ marginTop: 4 }}>
          PDF, DOCX, XLSX, CSV or TXT up to 15 MB. A challan or acknowledgement is read and matched against the open
          calendar; nothing is recorded without your say-so.
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT_ATTRIBUTE}
          style={{ display: "none" }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleFile(file);
            // Re-selecting the same file must re-fire the change event.
            e.target.value = "";
          }}
        />
        {busy ? <div style={{ marginTop: 8 }}><span className="spinner" /> working…</div> : null}
      </div>

      {error ? <div className="err">{error}</div> : null}

      {documents.length === 0 ? (
        <div className="empty" style={{ marginTop: 14 }}>No documents on file yet.</div>
      ) : (
        <div style={{ marginTop: 14 }}>
          {documents.map((document) => {
            const proposal = describeProposal(document);
            const applied = document.status === "applied";
            return (
              <div key={document.id} className="doc">
                <div className="doc-head">
                  <a href={`/api/documents/${document.id}/download`}>{document.originalName}</a>
                  <span className="badge badge-neutral">{TYPE_LABELS[document.documentType]}</span>
                  {applied ? <span className="badge badge-good">applied</span> : null}
                  <span className="faint" style={{ fontSize: 11.5 }}>
                    {formatBytes(document.sizeBytes)} · {document.uploadedAt.slice(0, 10)}
                  </span>
                  <span style={{ flex: 1 }} />
                  <select
                    value={document.obligationId ?? ""}
                    disabled={busy}
                    onChange={(e) =>
                      void call(`/api/documents/${document.id}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ obligationId: e.target.value || null })
                      })
                    }
                    title="Attach as evidence to a calendar item"
                  >
                    <option value="">not attached</option>
                    {openObligations.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.formCode ? `${o.formCode} — ` : ""}{o.title.slice(0, 70)}
                      </option>
                    ))}
                    {document.obligationId && !openObligations.some((o) => o.id === document.obligationId) ? (
                      <option value={document.obligationId}>attached (item no longer open)</option>
                    ) : null}
                  </select>
                  <button
                    disabled={busy}
                    title="Delete the document and its file"
                    onClick={() => {
                      if (window.confirm(`Delete ${document.originalName}? The stored file is removed as well.`)) {
                        void call(`/api/documents/${document.id}`, { method: "DELETE" });
                      }
                    }}
                  >
                    ✕
                  </button>
                </div>

                {document.extractionWarning ? <div className="doc-warning">{document.extractionWarning}</div> : null}

                {document.classification?.summary ? (
                  <div className="doc-summary">
                    {document.classification.summary}
                    <span className="faint"> · confidence {(document.classification.confidence * 100).toFixed(0)}%</span>
                  </div>
                ) : null}

                {proposal && !applied && !dismissed.has(document.id) ? (
                  <div className="doc-proposal">
                    <div className="doc-proposal-head">
                      <strong>Proposed: {proposal.headline}</strong>
                    </div>
                    <table className="doc-proposal-fields">
                      <tbody>
                        {proposal.fields.map(([label, value]) => (
                          <tr key={label}>
                            <td className="faint">{label}</td>
                            <td>{value}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {document.classification?.proposal.kind !== "none" ? (
                      <div className="doc-proposal-reason faint">{document.classification?.proposal.reason}</div>
                    ) : null}
                    <div className="inline" style={{ marginTop: 8 }}>
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() => void call(`/api/documents/${document.id}/apply`, { method: "POST" })}
                      >
                        Apply
                      </button>
                      <button
                        disabled={busy}
                        onClick={() => setDismissed(new Set([...dismissed, document.id]))}
                        title="Dismiss the proposal — nothing is recorded"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
