"use client";

import Link from "next/link";

import { getPlaybook } from "@/lib/companies-act/playbook";
import { listForms } from "@/lib/companies-act/forms";
import { DOCUMENT_TYPES, type DocumentType } from "@/lib/document-types";
import type { ObligationStatus } from "@/lib/types";

export function FormsCatalogue({
  statuses,
  onDraft
}: {
  statuses: ObligationStatus[];
  onDraft: (type: DocumentType, subject: string) => void;
}) {
  const catalogue = listForms();
  const byCode = new Map(catalogue.map((f) => [f.code, f]));
  const onThisFile = uniqueForms(statuses)
    .map((row) => {
      const def = byCode.get(row.formCode);
      const playbook = getPlaybook(row.guidanceKey);
      return { ...row, def, attachments: playbook?.attachments ?? [] };
    })
    .filter((row) => row.def);

  return (
    <>
      <div className="chapter-head">
        <div>
          <div className="eyebrow">Specimens</div>
          <h2 className="chapter-title">Forms</h2>
          <p className="chapter-covers">
            Sample secretarial documents you can draft from this file, then the MCA e-forms this company actually files
            and what goes with them.
          </p>
        </div>
        <Link href="/reference" className="linklike">
          Full catalogue
        </Link>
      </div>

      <div className="section">
        <div className="eyebrow">Sample secretarial forms · {DOCUMENT_TYPES.length}</div>
        <div className="grid grid-2">
          {DOCUMENT_TYPES.map((d) => (
            <div key={d.value} className="card">
              <div className="finding-title" style={{ marginBottom: 6 }}>
                {d.label}
              </div>
              <p className="muted" style={{ margin: "0 0 12px", fontSize: 13 }}>
                {d.hint}
              </p>
              <button className="primary" onClick={() => onDraft(d.value, d.label)}>
                Draft this
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="section">
        <div className="eyebrow">MCA e-forms on this file · {onThisFile.length}</div>
        {onThisFile.length === 0 ? (
          <div className="card empty">No e-forms on the current calendar.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Form</th>
                  <th>Purpose</th>
                  <th>Goes with the form</th>
                  <th>On the diary</th>
                </tr>
              </thead>
              <tbody>
                {onThisFile.map((row) => (
                  <tr key={row.formCode}>
                    <td>
                      <div className="stack">
                        <strong className="mono">{row.def!.code}</strong>
                        <span className="faint" style={{ fontSize: 11.5 }}>
                          {row.def!.name}
                        </span>
                      </div>
                    </td>
                    <td className="muted">{row.def!.purpose}</td>
                    <td>
                      {row.attachments.length ? (
                        <ul className="form-pack">
                          {row.attachments.map((a) => (
                            <li key={a}>{a}</li>
                          ))}
                        </ul>
                      ) : (
                        <span className="faint">Nothing extra attached</span>
                      )}
                    </td>
                    <td className="nowrap muted">{row.openCount} open</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

function uniqueForms(statuses: ObligationStatus[]) {
  const rows = new Map<string, { formCode: string; guidanceKey: string; openCount: number }>();
  for (const status of statuses) {
    if (!status.formCode) continue;
    const open = status.state !== "completed" && status.state !== "not-applicable";
    const existing = rows.get(status.formCode);
    if (!existing) {
      rows.set(status.formCode, {
        formCode: status.formCode,
        guidanceKey: status.guidanceKey,
        openCount: open ? 1 : 0
      });
    } else if (open) {
      existing.openCount += 1;
    }
  }
  return [...rows.values()].sort((a, b) => a.formCode.localeCompare(b.formCode));
}
