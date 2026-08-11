"use client";

import { useCallback, useEffect, useState } from "react";

import type { FilingAgentJob, FilingAgentSettings } from "@/lib/filing-agent/types";
import type { CompanyContext } from "@/lib/repository";

export function FilingAgentPanel({
  companyId,
  obligationId,
  formCode,
  onUpdate,
  onClose
}: {
  companyId: string;
  obligationId: string;
  formCode: string | null;
  onUpdate: (context: CompanyContext) => void;
  onClose: () => void;
}) {
  const [settings, setSettings] = useState<FilingAgentSettings | null>(null);
  const [jobs, setJobs] = useState<FilingAgentJob[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const refresh = useCallback(async () => {
    const res = await fetch(
      `/api/companies/${companyId}/filing-agent/jobs?obligationId=${encodeURIComponent(obligationId)}`
    );
    const payload = await res.json();
    if (!res.ok) throw new Error(payload.error ?? "Could not load jobs.");
    setJobs(payload.jobs);
    setSettings(payload.settings);
  }, [companyId, obligationId]);

  useEffect(() => {
    void refresh().catch((e) => setError(e instanceof Error ? e.message : "Load failed"));
  }, [refresh]);

  async function saveSettings(patch: Partial<FilingAgentSettings>) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/filing-agent/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch)
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error ?? "Could not save settings.");
      setSettings(payload.settings);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save settings.");
    } finally {
      setBusy(false);
    }
  }

  async function startAutonomous() {
    setBusy(true);
    setError(null);
    try {
      // Ensure autonomous + simulation for one-click bake
      await fetch("/api/filing-agent/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          autonomousMode: true,
          driver: "simulation",
          autoMarkFiled: true,
          allowMarkWithoutSrn: true,
          autoPay: true,
          autoDsc: true,
          mcaLoginId: settings?.mcaLoginId || "sim-cs@sachiv.local"
        })
      });

      const res = await fetch(`/api/companies/${companyId}/filing-agent/jobs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ obligationId, runNow: true })
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error ?? "Job failed to start.");
      setJobs((prev) => [payload.job, ...prev.filter((j) => j.id !== payload.job.id)]);
      setSettings(payload.settings);
      if (payload.context) onUpdate(payload.context);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Job failed.");
    } finally {
      setBusy(false);
    }
  }

  async function resume(jobId: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/companies/${companyId}/filing-agent/jobs/${jobId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runAll: true, force: true })
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error ?? "Could not resume.");
      setJobs((prev) => prev.map((j) => (j.id === jobId ? payload.job : j)));
      if (payload.context) onUpdate(payload.context);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not resume.");
    } finally {
      setBusy(false);
    }
  }

  const latest = jobs[0];

  return (
    <div className="fagent" role="region" aria-label="Filing agent">
      <div className="fagent-head">
        <div>
          <div className="fpack-eyebrow">Filing agent · auto MCA path</div>
          <div className="fpack-title">
            {formCode ? <span className="badge badge-accent mono">{formCode}</span> : null}
            Portal bot pipeline
          </div>
          <div className="faint" style={{ fontSize: 12, marginTop: 4 }}>
            Simulation driver: auto-login → fill → DSC → pay → submit → mark filed. No real MCA credentials are sent to
            the government from this build.
          </div>
        </div>
        <button type="button" className="ghost" onClick={onClose}>
          Close
        </button>
      </div>

      <div className="note note-warn" style={{ marginBottom: 12 }}>
        <strong>Autonomous mode.</strong> This will mark the obligation filed when the simulated portal returns an SRN
        (or a synthetic ref if allow-without-SRN is on). Use only in demo / sandbox. Real ROC filing still needs a live
        MCA driver + Class 3 DSC under your firm&apos;s control.
      </div>

      <div className="inline" style={{ marginBottom: 12, gap: 8 }}>
        <button type="button" className="primary" disabled={busy} onClick={() => void startAutonomous()}>
          {busy ? <span className="spinner" /> : "Run autonomous filing"}
        </button>
        <button type="button" disabled={busy} onClick={() => setSettingsOpen((v) => !v)}>
          {settingsOpen ? "Hide settings" : "Agent settings"}
        </button>
        {settings?.autonomousMode ? <span className="badge badge-critical">autonomous ON</span> : null}
        {settings ? (
          <span className="badge badge-neutral">{settings.driver}</span>
        ) : null}
      </div>

      {settingsOpen && settings ? (
        <div className="card fagent-settings" style={{ marginBottom: 12 }}>
          <label className="fagent-toggle">
            <input
              type="checkbox"
              checked={settings.autonomousMode}
              disabled={busy}
              onChange={(e) => void saveSettings({ autonomousMode: e.target.checked })}
            />
            Autonomous mode (no human pauses)
          </label>
          <label className="fagent-toggle">
            <input
              type="checkbox"
              checked={settings.autoMarkFiled}
              disabled={busy}
              onChange={(e) => void saveSettings({ autoMarkFiled: e.target.checked })}
            />
            Auto mark filed (skip calendar confirm)
          </label>
          <label className="fagent-toggle">
            <input
              type="checkbox"
              checked={settings.allowMarkWithoutSrn}
              disabled={busy}
              onChange={(e) => void saveSettings({ allowMarkWithoutSrn: e.target.checked })}
            />
            Allow mark filed without real SRN
          </label>
          <label className="fagent-toggle">
            <input
              type="checkbox"
              checked={settings.autoDsc}
              disabled={busy}
              onChange={(e) => void saveSettings({ autoDsc: e.target.checked })}
            />
            Auto DSC (simulated seal)
          </label>
          <label className="fagent-toggle">
            <input
              type="checkbox"
              checked={settings.autoPay}
              disabled={busy}
              onChange={(e) => void saveSettings({ autoPay: e.target.checked })}
            />
            Auto pay fees (simulated challan)
          </label>
          <div className="field" style={{ marginTop: 10, marginBottom: 0 }}>
            <label htmlFor="mca-login">MCA login id (simulation)</label>
            <input
              id="mca-login"
              value={settings.mcaLoginId}
              disabled={busy}
              onChange={(e) => setSettings({ ...settings, mcaLoginId: e.target.value })}
              onBlur={() => void saveSettings({ mcaLoginId: settings.mcaLoginId })}
              placeholder="cs@firm.local"
            />
          </div>
          <div className="row" style={{ marginTop: 10 }}>
            <div>
              <label htmlFor="driver">Driver</label>
              <select
                id="driver"
                value={settings.driver}
                disabled={busy}
                onChange={(e) =>
                  void saveSettings({ driver: e.target.value as FilingAgentSettings["driver"] })
                }
              >
                <option value="simulation">simulation (full bot)</option>
                <option value="manual">manual (pause for portal)</option>
              </select>
            </div>
          </div>
        </div>
      ) : null}

      {error ? <div className="err">{error}</div> : null}

      {latest ? (
        <div className="fagent-job" data-status={latest.status}>
          <div className="inline" style={{ justifyContent: "space-between", marginBottom: 8 }}>
            <strong className="mono" style={{ fontSize: 12 }}>
              {latest.id}
            </strong>
            <span
              className={
                latest.status === "completed"
                  ? "badge badge-good"
                  : latest.status === "failed"
                    ? "badge badge-critical"
                    : latest.status === "awaiting_human"
                      ? "badge badge-high"
                      : "badge badge-accent"
              }
            >
              {latest.status} · {latest.step}
            </span>
          </div>
          {latest.srn ? (
            <div className="fagent-srn">
              SRN <strong className="mono">{latest.srn}</strong>
              {latest.challanRef ? (
                <span className="faint"> · challan {latest.challanRef}</span>
              ) : null}
            </div>
          ) : null}
          {latest.error ? <div className="err">{latest.error}</div> : null}
          <ol className="fagent-log">
            {latest.log.map((e, i) => (
              <li key={i}>
                <span className="mono faint">{e.step}</span> {e.message}
                {e.detail ? <span className="faint"> — {e.detail}</span> : null}
              </li>
            ))}
          </ol>
          {latest.status === "awaiting_human" ? (
            <button type="button" className="primary" disabled={busy} onClick={() => void resume(latest.id)}>
              Resume after portal / DSC / pay
            </button>
          ) : null}
          {latest.status === "running" || latest.status === "queued" ? (
            <button type="button" disabled={busy} onClick={() => void resume(latest.id)}>
              Advance / run all
            </button>
          ) : null}
        </div>
      ) : (
        <div className="empty" style={{ padding: 16 }}>
          <strong>No agent jobs yet</strong>
          Run autonomous filing to execute the full chain for this obligation.
        </div>
      )}

      {jobs.length > 1 ? (
        <div className="faint" style={{ marginTop: 10, fontSize: 11.5 }}>
          {jobs.length} jobs on this obligation (latest shown).
        </div>
      ) : null}
    </div>
  );
}
