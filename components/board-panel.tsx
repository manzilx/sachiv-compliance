"use client";

/**
 * The Board tab — where the director-level findings get FIXED. A lapsed-DSC or missed-KYC
 * finding is useless if the record behind it cannot be edited; this panel closes that loop:
 * DSC expiry, per-director KYC, residency, designation and cessation are all editable, and
 * an appointment or cessation can raise its DIR-12 clock through the same event flow the
 * Events tab uses.
 */

import { useState } from "react";

import { financialYearEndOnOrBefore, todayIso } from "@/lib/companies-act/dates";
import type { CompanyContext } from "@/lib/repository";
import type { Director, DirectorDesignation, KeyManagerialPersonnel, KmpRole } from "@/lib/types";

const DESIGNATIONS: { value: DirectorDesignation; label: string }[] = [
  { value: "director", label: "Director" },
  { value: "managing-director", label: "Managing director" },
  { value: "whole-time-director", label: "Whole-time director" },
  { value: "independent-director", label: "Independent director" },
  { value: "nominee-director", label: "Nominee director" },
  { value: "additional-director", label: "Additional director" },
  { value: "alternate-director", label: "Alternate director" }
];

const KMP_ROLES: { value: KmpRole; label: string }[] = [
  { value: "company-secretary", label: "Company Secretary" },
  { value: "cfo", label: "CFO" },
  { value: "managing-director", label: "Managing director" },
  { value: "whole-time-director", label: "Whole-time director" },
  { value: "ceo", label: "CEO" },
  { value: "manager", label: "Manager" }
];

export function BoardPanel({
  companyId,
  directors,
  kmp,
  onUpdate
}: {
  companyId: string;
  directors: Director[];
  kmp: KeyManagerialPersonnel[];
  onUpdate: (context: CompanyContext) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState<"director" | "kmp" | null>(null);

  const currentKycFyEnd = financialYearEndOnOrBefore(todayIso(), "03-31");

  async function call(path: string, init: RequestInit): Promise<CompanyContext | null> {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(path, { headers: { "Content-Type": "application/json" }, ...init });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "That did not work.");
      onUpdate(payload.context);
      return payload.context as CompanyContext;
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not work.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  const patchDirector = (id: string, patch: Record<string, unknown>) =>
    call(`/api/companies/${companyId}/directors/${id}`, { method: "PATCH", body: JSON.stringify(patch) });

  return (
    <div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Director</th>
              <th>Designation</th>
              <th>Appointed</th>
              <th>DSC expiry</th>
              <th>KYC (FY end)</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {directors.map((d) => {
              const active = !d.cessationDate;
              const dscLapsed = active && d.dscExpiryDate && d.dscExpiryDate < todayIso();
              const kycCurrent = d.lastKycFinancialYearEnd === currentKycFyEnd;
              return (
                <DirectorRow
                  key={d.id}
                  director={d}
                  open={editing === d.id}
                  busy={busy}
                  flags={{ active, dscLapsed: Boolean(dscLapsed), kycCurrent }}
                  currentKycFyEnd={currentKycFyEnd}
                  onToggle={() => setEditing(editing === d.id ? null : d.id)}
                  onPatch={(patch) => void patchDirector(d.id, patch)}
                />
              );
            })}
            {directors.length === 0 ? (
              <tr>
                <td colSpan={7} className="empty">No directors recorded.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="inline" style={{ marginTop: 10 }}>
        <button onClick={() => setAdding(adding === "director" ? null : "director")}>+ Add director</button>
        <button onClick={() => setAdding(adding === "kmp" ? null : "kmp")}>+ Add KMP</button>
      </div>

      {adding === "director" ? (
        <AddDirectorForm
          busy={busy}
          onSubmit={async (draft, recordEvent) => {
            const context = await call(`/api/companies/${companyId}/directors`, { method: "POST", body: JSON.stringify(draft) });
            if (context && recordEvent) {
              await call(`/api/companies/${companyId}/events`, {
                method: "POST",
                body: JSON.stringify({
                  eventType: "director-appointed",
                  eventDate: draft.appointmentDate,
                  description: `${draft.name} appointed as ${draft.designation.replace(/-/g, " ")}`,
                  referenceId: draft.din,
                  amountInr: null
                })
              });
            }
            setAdding(null);
          }}
        />
      ) : null}

      {adding === "kmp" ? (
        <AddKmpForm
          busy={busy}
          onSubmit={async (draft) => {
            await call(`/api/companies/${companyId}/kmp`, { method: "POST", body: JSON.stringify(draft) });
            setAdding(null);
          }}
        />
      ) : null}

      <div className="eyebrow" style={{ margin: "18px 0 6px" }}>Key managerial personnel</div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
              <th>Appointed</th>
              <th>Membership</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {kmp.map((k) => (
              <tr key={k.id}>
                <td>{k.name}</td>
                <td className="muted">{KMP_ROLES.find((r) => r.value === k.role)?.label ?? k.role}</td>
                <td className="num">{k.appointmentDate}</td>
                <td className="mono faint">{k.membershipNumber ?? "—"}</td>
                <td>
                  {k.cessationDate ? (
                    <span className="badge badge-neutral">ceased {k.cessationDate}</span>
                  ) : (
                    <span className="badge badge-good">in office</span>
                  )}
                </td>
                <td className="right">
                  {!k.cessationDate ? (
                    <button
                      disabled={busy}
                      onClick={() => {
                        const date = window.prompt("Cessation date (YYYY-MM-DD):", todayIso());
                        if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
                          void call(`/api/companies/${companyId}/kmp/${k.id}`, {
                            method: "PATCH",
                            body: JSON.stringify({ cessationDate: date })
                          });
                        }
                      }}
                    >
                      Record cessation
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
            {kmp.length === 0 ? (
              <tr>
                <td colSpan={6} className="empty">No KMP recorded.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {error ? <div className="err">{error}</div> : null}

      <div className="note" style={{ marginTop: 12 }}>
        A cessation recorded here updates the register only. File <strong>DIR-12 within 30 days</strong> of the change —
        record the appointment or resignation as an <strong>event</strong> (tick the box on the add form, or use the
        Events tab) so the filing clock is raised in the calendar.
      </div>
    </div>
  );
}

function DirectorRow({
  director,
  open,
  busy,
  flags,
  currentKycFyEnd,
  onToggle,
  onPatch
}: {
  director: Director;
  open: boolean;
  busy: boolean;
  flags: { active: boolean; dscLapsed: boolean; kycCurrent: boolean };
  currentKycFyEnd: string;
  onToggle: () => void;
  onPatch: (patch: Record<string, unknown>) => void;
}) {
  const [dscDate, setDscDate] = useState(director.dscExpiryDate ?? "");
  const [cessation, setCessation] = useState("");

  return (
    <>
      <tr>
        <td>
          <div className="stack">
            <strong>{director.name}</strong>
            <span className="mono faint" style={{ fontSize: 11 }}>DIN {director.din}</span>
          </div>
        </td>
        <td className="muted">{DESIGNATIONS.find((x) => x.value === director.designation)?.label ?? director.designation}</td>
        <td className="num">{director.appointmentDate}</td>
        <td className="num">
          {director.dscExpiryDate ?? <span className="faint">—</span>}
          {flags.dscLapsed ? <span className="badge badge-critical" style={{ marginLeft: 6 }}>lapsed</span> : null}
        </td>
        <td className="num">
          {director.lastKycFinancialYearEnd ?? <span className="faint">—</span>}
          {flags.active && flags.kycCurrent ? <span className="badge badge-good" style={{ marginLeft: 6 }}>current</span> : null}
        </td>
        <td>
          {flags.active ? (
            <span className="badge badge-good">in office{director.isResidentInIndia ? "" : " · non-resident"}</span>
          ) : (
            <span className="badge badge-neutral">ceased {director.cessationDate}</span>
          )}
        </td>
        <td className="right">
          <button disabled={busy} onClick={onToggle}>{open ? "Close" : "Edit"}</button>
        </td>
      </tr>
      {open ? (
        <tr>
          <td colSpan={7}>
            <div className="row" style={{ alignItems: "flex-end", padding: "6px 0" }}>
              <div>
                <label>Designation</label>
                <select
                  value={director.designation}
                  disabled={busy}
                  onChange={(e) => onPatch({ designation: e.target.value })}
                >
                  {DESIGNATIONS.map((x) => (
                    <option key={x.value} value={x.value}>{x.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label>DSC expiry</label>
                <input type="date" value={dscDate} onChange={(e) => setDscDate(e.target.value)} />
              </div>
              <button disabled={busy || !dscDate} onClick={() => onPatch({ dscExpiryDate: dscDate })}>
                Save DSC
              </button>
              <button
                disabled={busy || flags.kycCurrent}
                title={`Record DIR-3 KYC as completed for the year ended ${currentKycFyEnd}`}
                onClick={() => onPatch({ lastKycFinancialYearEnd: currentKycFyEnd })}
              >
                KYC done for {currentKycFyEnd}
              </button>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <input
                  type="checkbox"
                  checked={director.isResidentInIndia}
                  disabled={busy}
                  onChange={(e) => onPatch({ isResidentInIndia: e.target.checked })}
                />
                Resident in India
              </label>
              {flags.active ? (
                <>
                  <div>
                    <label>Cessation date</label>
                    <input type="date" value={cessation} onChange={(e) => setCessation(e.target.value)} />
                  </div>
                  <button disabled={busy || !cessation} onClick={() => onPatch({ cessationDate: cessation })}>
                    Record cessation
                  </button>
                </>
              ) : (
                <button disabled={busy} onClick={() => onPatch({ cessationDate: null })}>
                  Reinstate
                </button>
              )}
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
}

function AddDirectorForm({
  busy,
  onSubmit
}: {
  busy: boolean;
  onSubmit: (
    draft: { din: string; name: string; designation: DirectorDesignation; appointmentDate: string; isWoman: boolean; isResidentInIndia: boolean; dscExpiryDate: null; lastKycFinancialYearEnd: null },
    recordEvent: boolean
  ) => void;
}) {
  const [din, setDin] = useState("");
  const [name, setName] = useState("");
  const [designation, setDesignation] = useState<DirectorDesignation>("additional-director");
  const [appointmentDate, setAppointmentDate] = useState(todayIso());
  const [isWoman, setIsWoman] = useState(false);
  const [isResidentInIndia, setIsResidentInIndia] = useState(true);
  const [recordEvent, setRecordEvent] = useState(true);

  return (
    <div className="row" style={{ alignItems: "flex-end", marginTop: 10, paddingTop: 10, borderTop: "1px dashed var(--border)" }}>
      <div>
        <label>DIN</label>
        <input className="mono" maxLength={8} value={din} onChange={(e) => setDin(e.target.value.replace(/\D/g, ""))} placeholder="10203040" />
      </div>
      <div style={{ flex: 2 }}>
        <label>Name</label>
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label>Designation</label>
        <select value={designation} onChange={(e) => setDesignation(e.target.value as DirectorDesignation)}>
          {DESIGNATIONS.map((x) => (
            <option key={x.value} value={x.value}>{x.label}</option>
          ))}
        </select>
      </div>
      <div>
        <label>Appointed</label>
        <input type="date" value={appointmentDate} onChange={(e) => setAppointmentDate(e.target.value)} />
      </div>
      <label style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
        <input type="checkbox" checked={isWoman} onChange={(e) => setIsWoman(e.target.checked)} /> Woman
      </label>
      <label style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
        <input type="checkbox" checked={isResidentInIndia} onChange={(e) => setIsResidentInIndia(e.target.checked)} /> Resident
      </label>
      <label style={{ display: "inline-flex", alignItems: "center", gap: 6 }} title="Raises the DIR-12 filing clock in the calendar">
        <input type="checkbox" checked={recordEvent} onChange={(e) => setRecordEvent(e.target.checked)} /> Record DIR-12 event
      </label>
      <button
        className="primary"
        disabled={busy || !/^\d{8}$/.test(din) || name.trim().length < 2}
        onClick={() =>
          onSubmit({ din, name, designation, appointmentDate, isWoman, isResidentInIndia, dscExpiryDate: null, lastKycFinancialYearEnd: null }, recordEvent)
        }
      >
        Add
      </button>
    </div>
  );
}

function AddKmpForm({
  busy,
  onSubmit
}: {
  busy: boolean;
  onSubmit: (draft: { name: string; role: KmpRole; appointmentDate: string; membershipNumber: string | null }) => void;
}) {
  const [name, setName] = useState("");
  const [role, setRole] = useState<KmpRole>("company-secretary");
  const [appointmentDate, setAppointmentDate] = useState(todayIso());
  const [membershipNumber, setMembershipNumber] = useState("");

  return (
    <div className="row" style={{ alignItems: "flex-end", marginTop: 10, paddingTop: 10, borderTop: "1px dashed var(--border)" }}>
      <div style={{ flex: 2 }}>
        <label>Name</label>
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label>Role</label>
        <select value={role} onChange={(e) => setRole(e.target.value as KmpRole)}>
          {KMP_ROLES.map((x) => (
            <option key={x.value} value={x.value}>{x.label}</option>
          ))}
        </select>
      </div>
      <div>
        <label>Appointed</label>
        <input type="date" value={appointmentDate} onChange={(e) => setAppointmentDate(e.target.value)} />
      </div>
      <div>
        <label>Membership no.</label>
        <input value={membershipNumber} onChange={(e) => setMembershipNumber(e.target.value)} placeholder="ACS 28914" />
      </div>
      <button
        className="primary"
        disabled={busy || name.trim().length < 2}
        onClick={() => onSubmit({ name, role, appointmentDate, membershipNumber: membershipNumber || null })}
      >
        Add
      </button>
    </div>
  );
}
