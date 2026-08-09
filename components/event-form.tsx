"use client";

import { useState } from "react";

import { todayIso } from "@/lib/companies-act/dates";
import type { CompanyContext } from "@/lib/repository";
import type { StatutoryEventType } from "@/lib/types";

/** The events a Company Secretary records most often, in the order they come up. */
const EVENT_OPTIONS: { value: StatutoryEventType; label: string; raises: string }[] = [
  { value: "director-appointed", label: "Director appointed", raises: "DIR-12 in 30 days" },
  { value: "director-resigned", label: "Director resigned", raises: "DIR-12 and DIR-11 in 30 days" },
  { value: "kmp-appointed", label: "KMP appointed", raises: "DIR-12 in 30 days, MR-1 in 60" },
  { value: "kmp-resigned", label: "KMP resigned", raises: "DIR-12 in 30 days; vacancy filled in 6 months" },
  { value: "auditor-appointed", label: "Auditor appointed", raises: "ADT-1 in 15 days" },
  { value: "auditor-casual-vacancy", label: "Auditor appointed in a casual vacancy", raises: "ADT-1 in 15 days" },
  { value: "auditor-resigned", label: "Auditor resigned", raises: "ADT-3 in 30 days, by the auditor" },
  { value: "share-allotment", label: "Shares allotted", raises: "PAS-3 in 30 days; certificates in 2 months" },
  { value: "authorised-capital-increase", label: "Authorised capital increased", raises: "SH-7 and MGT-14 in 30 days" },
  { value: "charge-created", label: "Charge created", raises: "CHG-1 in 30 days, outer limit 120" },
  { value: "charge-modified", label: "Charge modified", raises: "CHG-1 in 30 days" },
  { value: "charge-satisfied", label: "Charge satisfied", raises: "CHG-4 in 30 days, outer limit 300" },
  { value: "special-resolution-passed", label: "Special resolution passed", raises: "MGT-14 in 30 days" },
  { value: "board-resolution-s179-passed", label: "Board resolution under s.179(3)", raises: "MGT-14 in 30 days (not private companies)" },
  { value: "sbo-declaration-received", label: "BEN-1 declaration received", raises: "BEN-2 in 30 days" },
  { value: "beneficial-interest-declared", label: "Beneficial interest declared", raises: "MGT-6 in 30 days" },
  { value: "registered-office-changed", label: "Registered office changed", raises: "INC-22 in 30 days" },
  { value: "cost-audit-report-received", label: "Cost audit report received", raises: "CRA-4 in 30 days" },
  { value: "incorporation", label: "Incorporation", raises: "INC-20A in 180 days, INC-22 and first board meeting in 30" },
  { value: "agm-held", label: "AGM held", raises: "minutes in 30 days; annual filings run from this date" }
];

export function EventForm({ companyId, onUpdate }: { companyId: string; onUpdate: (context: CompanyContext) => void }) {
  const [eventType, setEventType] = useState<StatutoryEventType>("director-appointed");
  const [eventDate, setEventDate] = useState(todayIso());
  const [description, setDescription] = useState("");
  const [referenceId, setReferenceId] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const selected = EVENT_OPTIONS.find((o) => o.value === eventType);
  const needsAmount = eventType === "charge-created" || eventType === "charge-modified";

  async function submit() {
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      const response = await fetch(`/api/companies/${companyId}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventType,
          eventDate,
          description,
          referenceId: referenceId || null,
          amountInr: amount ? Number(amount) : null
        })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Could not record the event.");
      onUpdate(payload.context);
      setSaved(`Recorded. ${selected?.raises ? `Raised: ${selected.raises}.` : ""} Open the Calendar tab to see the new due dates.`);
      setDescription("");
      setReferenceId("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not record the event.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="row">
        <div style={{ flex: 2 }}>
          <label htmlFor="event-type">Event</label>
          <select id="event-type" value={eventType} onChange={(e) => setEventType(e.target.value as StatutoryEventType)}>
            {EVENT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="event-date">Date of the event</label>
          <input id="event-date" type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
        </div>
        <div>
          <label htmlFor="event-ref">Reference (DIN, charge id)</label>
          <input id="event-ref" value={referenceId} onChange={(e) => setReferenceId(e.target.value)} placeholder="optional" />
        </div>
      </div>

      <div className="row">
        <div style={{ flex: 3 }}>
          <label htmlFor="event-desc">Description</label>
          <input
            id="event-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="e.g. Ms A appointed as an additional director under s.161(1)"
          />
        </div>
        <div>
          <label htmlFor="event-amount">Amount secured (₹)</label>
          <input
            id="event-amount"
            type="number"
            min={0}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder={needsAmount ? "required to price a late CHG-1" : "optional"}
          />
        </div>
      </div>
      {needsAmount && !amount ? (
        <div className="note note-warn" style={{ marginBottom: 12 }}>
          Enter the amount secured. Beyond sixty days a charge filing attracts an <strong>ad valorem fee</strong> of a
          percentage of that amount, so the exposure cannot be priced without it.
        </div>
      ) : null}

      <div className="inline">
        <button className="primary" onClick={submit} disabled={busy}>
          {busy ? <span className="spinner" /> : "Record event"}
        </button>
        {selected ? <span className="faint" style={{ fontSize: 12 }}>Raises: {selected.raises}</span> : null}
      </div>

      {saved ? <div className="note" style={{ marginTop: 10 }}>{saved}</div> : null}
      {error ? <div className="err">{error}</div> : null}
    </>
  );
}
