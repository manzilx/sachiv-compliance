"use client";

import { useEffect, useState } from "react";

import { formatInr } from "@/lib/companies-act/classification";
import { packToJson, packToMarkdown } from "@/lib/filing-packs/export";
import type { FilingPack } from "@/lib/filing-packs/types";

function download(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function FilingPackPanel({
  companyId,
  obligationId,
  onClose
}: {
  companyId: string;
  obligationId: string;
  onClose: () => void;
}) {
  const [pack, setPack] = useState<FilingPack | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    setError(null);
    void (async () => {
      try {
        const res = await fetch(`/api/companies/${companyId}/filing-packs/${encodeURIComponent(obligationId)}`);
        const payload = await res.json().catch(() => null);
        if (!res.ok) throw new Error(payload?.error ?? "Could not build the filing pack.");
        if (!cancelled) setPack(payload.pack as FilingPack);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not build the filing pack.");
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [companyId, obligationId]);

  async function copyFields() {
    if (!pack) return;
    const text = pack.fields
      .map((f) => `${f.label}: ${f.value === null || f.value === undefined ? "" : String(f.value)}`)
      .join("\n");
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const stem = pack ? `${pack.formCode ?? "pack"}-${pack.obligationId.slice(0, 10)}` : "pack";

  return (
    <div className="fpack" role="region" aria-label="Filing pack">
      <div className="fpack-head">
        <div>
          <div className="fpack-eyebrow">Filing pack · MCA prep only</div>
          <div className="fpack-title">
            {pack ? (
              <>
                {pack.formCode ? <span className="badge badge-accent mono">{pack.formCode}</span> : null} {pack.title}
              </>
            ) : (
              "Preparing pack…"
            )}
          </div>
          {pack ? (
            <div className="fpack-sub faint">
              Due {pack.dueDate} · {pack.mapper} mapper · does not submit to the Registrar
            </div>
          ) : null}
        </div>
        <div className="inline">
          {pack ? (
            <span className={pack.status === "ready" ? "badge badge-good" : "badge badge-high"}>
              {pack.status === "ready" ? "ready" : "needs input"}
            </span>
          ) : null}
          <button type="button" className="ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      {busy ? (
        <div className="fpack-loading">
          <span className="spinner" /> Building field map from the company file…
        </div>
      ) : null}
      {error ? <div className="err">{error}</div> : null}

      {pack ? (
        <>
          <div className="note" style={{ marginBottom: 12 }}>
            <strong>Human still signs.</strong> Copy these fields into MCA V3, affix Class 3 DSC, pay the fee, then mark
            filed here with the SRN. Sachiv never logs into MCA.
          </div>

          {pack.missingFields.length > 0 ? (
            <div className="note note-warn" style={{ marginBottom: 12 }}>
              <strong>Missing required inputs:</strong> {pack.missingFields.join("; ")}
            </div>
          ) : null}

          <div className="fpack-fee">
            <div className="stat" data-tone="accent">
              <div className="stat-label">Normal fee</div>
              <div className="stat-value" title={formatInr(pack.fee.normalFeeInr)}>
                {formatInr(pack.fee.normalFeeInr)}
              </div>
            </div>
            <div className="stat" data-tone={pack.fee.additionalFeeInr ? "high" : undefined}>
              <div className="stat-label">Additional fee</div>
              <div className="stat-value" title={formatInr(pack.fee.additionalFeeInr)}>
                {formatInr(pack.fee.additionalFeeInr)}
              </div>
            </div>
            <div className="stat" data-tone={pack.fee.companyPenaltyInr ? "critical" : undefined}>
              <div className="stat-label">Company penalty</div>
              <div className="stat-value" title={formatInr(pack.fee.companyPenaltyInr)}>
                {formatInr(pack.fee.companyPenaltyInr)}
              </div>
            </div>
            <div className="stat">
              <div className="stat-label">Officer penalty</div>
              <div className="stat-value" title={formatInr(pack.fee.officerPenaltyInr)}>
                {formatInr(pack.fee.officerPenaltyInr)}
              </div>
            </div>
          </div>
          <p className="faint" style={{ fontSize: 11.5, marginTop: -4, marginBottom: 14, wordBreak: "break-word" }}>
            {pack.fee.feeBasis}
          </p>

          <div className="table-wrap" style={{ marginBottom: 14 }}>
            <table className="fpack-table">
              <thead>
                <tr>
                  <th>Field</th>
                  <th>Value</th>
                  <th>Source</th>
                </tr>
              </thead>
              <tbody>
                {pack.fields.map((f) => (
                  <tr key={f.key} data-missing={f.missing}>
                    <td>
                      {f.label}
                      {f.required ? <span className="faint"> *</span> : null}
                    </td>
                    <td className={f.missing ? "err" : ""} style={{ marginTop: 0 }}>
                      {f.value === null || f.value === undefined ? (
                        <span className="badge badge-high">missing</span>
                      ) : (
                        String(f.value)
                      )}
                    </td>
                    <td className="mono faint">{f.source}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="fpack-cols">
            <div className="card" style={{ marginTop: 0 }}>
              <h3>Signatories</h3>
              <ul className="fpack-list">
                {pack.signatories.map((s, i) => (
                  <li key={i}>
                    <strong>{s.role}</strong>
                    <div>
                      {s.name}
                      {s.detail ? <span className="faint"> — {s.detail}</span> : null}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <div className="card" style={{ marginTop: 0 }}>
              <h3>Attachments</h3>
              <ul className="fpack-list">
                {pack.attachments.map((a) => (
                  <li key={a.code}>
                    <span
                      className={
                        a.status === "on-file"
                          ? "badge badge-good"
                          : a.status === "generate"
                            ? "badge badge-accent"
                            : "badge badge-high"
                      }
                    >
                      {a.status}
                    </span>{" "}
                    {a.label}
                    {a.required ? " *" : ""}
                    {a.hint ? <div className="faint" style={{ fontSize: 11.5 }}>{a.hint}</div> : null}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="card" style={{ marginTop: 0, marginBottom: 14 }}>
            <h3>MCA V3 steps</h3>
            <ol className="fpack-steps">
              {pack.instructions.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
            <div className="cites" style={{ marginTop: 8 }}>
              {pack.citations.map((c, i) => (
                <span key={i} className="cite" title={c.instrument}>
                  {c.provision}
                </span>
              ))}
            </div>
          </div>

          <div className="inline fpack-actions">
            <button
              type="button"
              className="primary"
              onClick={() => download(`${stem}.json`, packToJson(pack), "application/json")}
            >
              Download JSON
            </button>
            <button
              type="button"
              onClick={() => download(`${stem}.md`, packToMarkdown(pack), "text/markdown")}
            >
              Download summary
            </button>
            <button
              type="button"
              title="Printable replica pre-filled from the company file — not the MCA e-form"
              onClick={() =>
                window.open(
                  `/api/companies/${companyId}/filing-packs/${encodeURIComponent(obligationId)}?format=html`,
                  "_blank",
                  "noopener"
                )
              }
            >
              Print official form
            </button>
            <button type="button" onClick={() => void copyFields()}>
              {copied ? "Copied" : "Copy fields"}
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}
