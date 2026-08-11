import { listForms } from "@/lib/companies-act/forms";
import { REGISTER_CATALOGUE } from "@/lib/companies-act/registers";
import { PENALTY_RULES } from "@/lib/companies-act/penalties";
import { formatInr } from "@/lib/companies-act/classification";

export const dynamic = "force-static";

const FEE_REGIME_LABEL: Record<string, string> = {
  "flat-per-day": "₹100 per day, no cap",
  "slab-multiple": "slab multiple of the normal fee",
  "higher-slab": "higher additional fee table"
};

export default function ReferencePage() {
  const forms = listForms();

  return (
    <>
      <div className="page-head">
        <div className="page-head-row">
          <div>
            <h1>Reference</h1>
            <p className="subtitle">
              The e-forms, registers and penalty provisions the engine works from. Every rule in this application
              resolves to one of these entries, and every entry names the provision it comes from.
            </p>
          </div>
        </div>
      </div>

      <div className="section">
        <div className="eyebrow">MCA e-forms · {forms.length} in the catalogue</div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Form</th>
                <th>Purpose</th>
                <th>Provision</th>
                <th>Cadence</th>
                <th>Filed by</th>
                <th>Late-fee regime</th>
              </tr>
            </thead>
            <tbody>
              {forms.map((f) => (
                <tr key={f.code}>
                  <td>
                    <div className="stack">
                      <strong className="mono">{f.code}</strong>
                      <span className="faint" style={{ fontSize: 11.5 }}>
                        {f.name}
                      </span>
                    </div>
                  </td>
                  <td className="muted">{f.purpose}</td>
                  <td>
                    <div className="cites">
                      {f.citations.map((c, i) => (
                        <span key={i} className="cite" title={c.instrument}>
                          {c.provision}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td>
                    <span className="badge badge-neutral">{f.cadence}</span>
                  </td>
                  <td className="muted nowrap">{f.filedBy}</td>
                  <td className="muted">{FEE_REGIME_LABEL[f.feeRegime]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="section">
        <div className="eyebrow">Statutory registers · {REGISTER_CATALOGUE.length} in the catalogue</div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Register</th>
                <th>Purpose</th>
                <th>When it applies</th>
                <th>Provision</th>
              </tr>
            </thead>
            <tbody>
              {REGISTER_CATALOGUE.map((r) => (
                <tr key={r.code}>
                  <td>
                    <div className="stack">
                      <strong className="mono">{r.code}</strong>
                      <span className="faint" style={{ fontSize: 11.5 }}>
                        {r.name}
                      </span>
                    </div>
                  </td>
                  <td className="muted">{r.purpose}</td>
                  <td className="muted">
                    {r.condition}
                    {r.penaltyNote ? <div style={{ marginTop: 4, color: "var(--critical)" }}>{r.penaltyNote}</div> : null}
                  </td>
                  <td>
                    <div className="cites">
                      {r.citations.map((c, i) => (
                        <span key={i} className="cite" title={c.instrument}>
                          {c.provision}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="section">
        <div className="eyebrow">Penalty provisions</div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Default</th>
                <th>Provision</th>
                <th className="right">Company</th>
                <th className="right">Officer in default</th>
              </tr>
            </thead>
            <tbody>
              {Object.values(PENALTY_RULES).map((rule) => (
                <tr key={rule.key}>
                  <td>
                    <div className="stack">
                      <strong>{rule.label}</strong>
                      {rule.note ? (
                        <span className="faint" style={{ fontSize: 11.5 }}>
                          {rule.note}
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td>
                    <div className="cites">
                      {rule.citations.map((c, i) => (
                        <span key={i} className="cite" title={c.instrument}>
                          {c.provision}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="right num muted">
                    {describe(rule.companyBaseInr, rule.companyPerDayInr, rule.companyCapInr)}
                  </td>
                  <td className="right num muted">
                    {describe(rule.officerBaseInr, rule.officerPerDayInr, rule.officerCapInr)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="section">
        <div className="eyebrow">Additional fee under s.403</div>
        <div className="card">
          <p className="muted" style={{ marginTop: 0 }}>
            <strong>AOC-4, AOC-4 CFS, MGT-7 and MGT-7A</strong> carry a flat <strong>₹100 per day</strong> of delay with
            no ceiling. Every other form carries a multiple of the normal filing fee on a delay slab:
          </p>
          <table>
            <thead>
              <tr>
                <th>Delay</th>
                <th className="right">Multiple of the normal fee</th>
              </tr>
            </thead>
            <tbody>
              {[
                ["Up to 15 days (forms under s.139 and s.157 only)", "1×"],
                ["Up to 30 days", "2×"],
                ["More than 30 and up to 60 days", "4×"],
                ["More than 60 and up to 90 days", "6×"],
                ["More than 90 and up to 180 days", "10×"],
                ["Beyond 180 days", "12×"]
              ].map(([band, multiple]) => (
                <tr key={band}>
                  <td>{band}</td>
                  <td className="right num">
                    <strong>{multiple}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="note" style={{ marginTop: 12 }}>
            <strong>Charges are different.</strong> A charge created on or after 2 November 2018 may be registered within
            30 days at normal fee, within 60 days at 6× (3× for a small company or OPC), and within 120 days at 6× plus
            an ad valorem fee of 0.05% of the amount secured capped at ₹5 lakh (0.025% capped at ₹1 lakh for a small
            company or OPC). Beyond 120 days the Registrar cannot register it at all — condonation under s.87 in Form
            CHG-8 is the only route.
          </div>
        </div>
      </div>

      <div className="note note-warn">
        <strong>Verify before you rely.</strong> Thresholds, fee tables and compliance dates move by notification. This
        catalogue states the position the engine encodes and names the provision for each rule so it can be checked
        against the current MCA position. Where a date has been extended more than once — Rule 9B dematerialisation is
        the live example — the engine deliberately does not hard-code it.
      </div>
    </>
  );
}

function describe(base: number, perDay: number, cap: number | null): string {
  const parts: string[] = [];
  if (base) parts.push(formatInr(base));
  if (perDay) parts.push(`+ ${formatInr(perDay)}/day`);
  if (cap != null && perDay) parts.push(`max ${formatInr(cap)}`);
  if (cap == null && perDay) parts.push("no ceiling");
  return parts.join(" ") || "—";
}
