"use client";

import { useEffect, useState } from "react";

import type { DraftPrefill } from "@/components/copilot-provider";
import { Markdown } from "@/components/markdown";
import { DOCUMENT_TYPES, type DocumentType } from "@/lib/document-types";

export function DraftingPanel({
  companyId,
  prefill
}: {
  companyId: string;
  prefill?: DraftPrefill | null;
}) {
  const [documentType, setDocumentType] = useState<DocumentType>("board-meeting-notice");
  const [subject, setSubject] = useState("");
  const [meetingDate, setMeetingDate] = useState("");
  const [facts, setFacts] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ text: string; mode: string; provider: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  // Prefill from copilot proposal (document type / subject / facts).
  useEffect(() => {
    if (!prefill) return;
    if (prefill.documentType) setDocumentType(prefill.documentType);
    if (prefill.subject != null) setSubject(prefill.subject);
    if (prefill.facts != null) setFacts(prefill.facts);
    if (prefill.meetingDate != null) setMeetingDate(prefill.meetingDate);
  }, [prefill?.nonce]);

  // A full document takes upwards of a minute to generate. Show the clock rather than a
  // bare spinner, so a long wait reads as progress instead of a hang.
  useEffect(() => {
    if (!busy) return;
    setElapsed(0);
    const timer = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [busy]);

  const selected = DOCUMENT_TYPES.find((d) => d.value === documentType);

  async function generate() {
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      const response = await fetch("/api/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          documentType,
          subject,
          facts,
          ...(meetingDate ? { meetingDate } : {})
        })
      });
      if (!response.ok) {
        // Pre-stream failures are ordinary JSON.
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error ?? "Could not produce the draft.");
      }

      const mode = response.headers.get("X-Draft-Mode") ?? "offline";
      const provider = response.headers.get("X-Draft-Provider") ?? "";
      setDraft({ text: "", mode, provider });

      // The document streams in as the model writes it.
      const reader = response.body?.getReader();
      if (!reader) throw new Error("The browser could not read the response stream.");
      const decoder = new TextDecoder();
      let text = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
        setDraft({ text, mode, provider });
      }
      text = (text + decoder.decode()).trim();
      if (!text) throw new Error("The draft came back empty.");
      setDraft({ text, mode, provider });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not produce the draft.");
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    if (!draft) return;
    await navigator.clipboard.writeText(draft.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <>
      <div className="card section">
        <h2>Secretarial drafting</h2>
        <p className="subtitle" style={{ marginBottom: 12 }}>
          Each document is built from a deterministic template carrying the correct statutory citations, notice periods
          and quorum for this company. With a model configured, the drafting language is completed over the same facts —
          dates and figures are never changed.
        </p>

        <div className="row">
          <div style={{ flex: 2 }}>
            <label htmlFor="doc-type">Document</label>
            <select id="doc-type" value={documentType} onChange={(e) => setDocumentType(e.target.value as DocumentType)}>
              {DOCUMENT_TYPES.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="doc-date">Meeting date (optional)</label>
            <input id="doc-date" type="date" value={meetingDate} onChange={(e) => setMeetingDate(e.target.value)} />
          </div>
        </div>

        <div className="field">
          <label htmlFor="doc-subject">Subject or business</label>
          <input
            id="doc-subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="e.g. To approve the appointment of Mr X as an additional director under s.161(1)"
          />
        </div>

        <div className="field">
          <label htmlFor="doc-facts">Additional facts (optional)</label>
          <textarea
            id="doc-facts"
            value={facts}
            onChange={(e) => setFacts(e.target.value)}
            placeholder="Anything the drafter should work in — the lender's name, the amount secured, why the delay arose."
          />
        </div>

        <div className="inline">
          <button className="primary" onClick={generate} disabled={busy}>
            {busy ? <span className="spinner" /> : "Draft"}
          </button>
          {busy ? (
            <span className="faint" style={{ fontSize: 12 }}>
              Drafting… {elapsed}s. The document streams in below as it is written. If the model does not respond you
              still get the complete template.
            </span>
          ) : selected ? (
            <span className="faint" style={{ fontSize: 12 }}>
              {selected.hint}
            </span>
          ) : null}
        </div>

        {error ? <div className="err">{error}</div> : null}
      </div>

      {draft ? (
        <div className="card section">
          <div className="inline" style={{ justifyContent: "space-between", marginBottom: 10 }}>
            <strong style={{ fontSize: 13.5 }}>{selected?.label}</strong>
            <div className="inline">
              <span className={draft.mode === "live" ? "badge badge-accent" : "badge badge-neutral"}>
                {draft.mode === "live" ? draft.provider : "template"}
              </span>
              <button onClick={copy}>{copied ? "Copied" : "Copy"}</button>
            </div>
          </div>
          <Markdown text={draft.text} />
        </div>
      ) : null}
    </>
  );
}
