import Link from "next/link";

import { HealthRing } from "@/components/health-ring";
import { describeCompanyClass, formatInr } from "@/lib/companies-act/classification";
import { todayIso } from "@/lib/companies-act/dates";
import { getPortfolio } from "@/lib/repository";

export const dynamic = "force-dynamic";

export default function PortfolioPage() {
  const asOf = todayIso();
  const portfolio = getPortfolio(asOf);

  const totals = portfolio.reduce(
    (acc, row) => ({
      overdue: acc.overdue + row.overdueCount,
      dueSoon: acc.dueSoon + row.dueSoonCount,
      fee: acc.fee + row.totalAdditionalFeeInr,
      penalty: acc.penalty + row.totalCompanyPenaltyInr
    }),
    { overdue: 0, dueSoon: 0, fee: 0, penalty: 0 }
  );

  const attention = [...portfolio].sort((a, b) => a.healthScore - b.healthScore);
  const exposure = totals.fee + totals.penalty;

  return (
    <>
      <div className="page-head">
        <div className="page-head-row">
          <div>
            <h1>Portfolio</h1>
            <p className="subtitle">
              Statutory position of every company as at <strong>{asOf}</strong>. Dates and figures are computed from the
              Companies Act, 2013 — open a company to see the provision behind each one.
            </p>
          </div>
          <div className="inline">
            <a
              className="button-link button-link-secondary"
              href="/api/calendar.ics"
              title="Every open due date across all companies, with 7-day reminders"
            >
              Export calendars
            </a>
            <Link href="/companies/new" className="button-link">
              + New company
            </Link>
          </div>
        </div>
      </div>

      {portfolio.length === 0 ? (
        <div className="card empty">
          <div className="empty-icon" aria-hidden>
            ◇
          </div>
          <strong>No companies yet</strong>
          <p style={{ margin: "0 0 12px" }}>
            Onboard a company to open the statutory calendar, health score, and always-on Sachiv guide.
          </p>
          <div className="inline" style={{ justifyContent: "center" }}>
            <Link href="/companies/new" className="button-link">
              + New company
            </Link>
          </div>
          <p className="faint" style={{ marginTop: 12, fontSize: 12 }}>
            Or run <code className="mono">npm run seed</code> for the demo portfolio.
          </p>
        </div>
      ) : (
        <>
          <div className="kpi-strip">
            <div className="stat" data-tone="accent">
              <div className="stat-label">Companies</div>
              <div className="stat-value">{portfolio.length}</div>
              <div className="stat-note">on the books</div>
            </div>
            <div className="stat" data-tone={totals.overdue ? "critical" : "good"}>
              <div className="stat-label">Overdue</div>
              <div className="stat-value" data-tone={totals.overdue ? "critical" : undefined}>
                {totals.overdue}
              </div>
              <div className="stat-note">across the portfolio</div>
            </div>
            <div className="stat" data-tone={totals.dueSoon ? "high" : undefined}>
              <div className="stat-label">Due in 30 days</div>
              <div className="stat-value" data-tone={totals.dueSoon ? "high" : undefined}>
                {totals.dueSoon}
              </div>
              <div className="stat-note">needs diary attention</div>
            </div>
            <div className="stat" data-tone={exposure ? "critical" : "good"}>
              <div className="stat-label">Exposure</div>
              <div className="stat-value" style={{ fontSize: exposure > 99_999 ? 18 : 24 }}>
                {formatInr(exposure)}
              </div>
              <div className="stat-note">
                fee {formatInr(totals.fee)} · penalty {formatInr(totals.penalty)}
              </div>
            </div>
          </div>

          <div className="section">
            <div className="section-head">
              <div>
                <div className="eyebrow" style={{ marginBottom: 4 }}>
                  Attention order
                </div>
                <h2 style={{ margin: 0 }}>Companies, worst first</h2>
              </div>
              <span className="faint" style={{ fontSize: 12 }}>
                {attention.filter((r) => r.overdueCount > 0).length} need immediate work
              </span>
            </div>

            <div className="co-grid">
              {attention.map((row) => {
                const totalExposure = row.totalAdditionalFeeInr + row.totalCompanyPenaltyInr;
                const severity =
                  row.overdueCount > 0 ? "critical" : row.dueSoonCount > 0 ? "high" : "ok";
                return (
                  <Link
                    key={row.company.id}
                    href={`/companies/${row.company.id}`}
                    className="co-card"
                    data-severity={severity}
                  >
                    <div className="co-card-top">
                      <div style={{ minWidth: 0 }}>
                        <div className="co-card-name">{row.company.name}</div>
                        <div className="co-card-meta">
                          <span className="mono">{row.company.cin}</span>
                          <span>{describeCompanyClass(row.company)}</span>
                        </div>
                      </div>
                      <HealthRing score={row.healthScore} grade={row.healthGrade} size="sm" />
                    </div>

                    <div className="co-card-stats">
                      <div className="co-card-stat">
                        <div className="co-card-stat-label">Overdue</div>
                        <div
                          className="co-card-stat-value"
                          style={{ color: row.overdueCount ? "var(--critical)" : undefined }}
                        >
                          {row.overdueCount || "—"}
                        </div>
                      </div>
                      <div className="co-card-stat">
                        <div className="co-card-stat-label">Due 30d</div>
                        <div
                          className="co-card-stat-value"
                          style={{ color: row.dueSoonCount ? "var(--high)" : undefined }}
                        >
                          {row.dueSoonCount || "—"}
                        </div>
                      </div>
                      <div className="co-card-stat">
                        <div className="co-card-stat-label">Exposure</div>
                        <div className="co-card-stat-value" style={{ fontSize: 13 }}>
                          {totalExposure > 0 ? formatInr(totalExposure) : "—"}
                        </div>
                      </div>
                    </div>

                    <div
                      className="co-card-action"
                      data-severity={row.nextAction ? row.nextAction.severity : "none"}
                    >
                      {row.nextAction ? row.nextAction.title : "All clear — nothing owed right now"}
                    </div>

                    <div className="co-card-footer">
                      <span>
                        {row.criticalFindings
                          ? `${row.criticalFindings} critical finding${row.criticalFindings === 1 ? "" : "s"}`
                          : "No critical findings"}
                      </span>
                      <span className="co-card-cta">Open →</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="section">
            <div className="eyebrow">Detail table</div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Company</th>
                    <th>Class</th>
                    <th className="right">Health</th>
                    <th className="right">Overdue</th>
                    <th className="right">Due 30d</th>
                    <th className="right">Findings</th>
                    <th className="right">Exposure</th>
                    <th>Start here</th>
                  </tr>
                </thead>
                <tbody>
                  {attention.map((row) => (
                    <tr key={row.company.id}>
                      <td>
                        <div className="stack">
                          <Link href={`/companies/${row.company.id}`} style={{ fontWeight: 600 }}>
                            {row.company.name}
                          </Link>
                          <span className="mono faint">{row.company.cin}</span>
                        </div>
                      </td>
                      <td className="muted">{describeCompanyClass(row.company)}</td>
                      <td className="right">
                        <div className="inline" style={{ justifyContent: "flex-end" }}>
                          <span className="num muted">{row.healthScore}</span>
                          <span className={`grade grade-${row.healthGrade}`}>{row.healthGrade}</span>
                        </div>
                      </td>
                      <td className="right num">
                        {row.overdueCount ? (
                          <span className="badge badge-critical">{row.overdueCount}</span>
                        ) : (
                          <span className="faint">—</span>
                        )}
                      </td>
                      <td className="right num">
                        {row.dueSoonCount ? (
                          <span className="badge badge-high">{row.dueSoonCount}</span>
                        ) : (
                          <span className="faint">—</span>
                        )}
                      </td>
                      <td className="right num">
                        {row.criticalFindings ? (
                          <span className="badge badge-critical">{row.criticalFindings} critical</span>
                        ) : (
                          <span className="faint">—</span>
                        )}
                      </td>
                      <td className="right num">
                        {row.totalAdditionalFeeInr + row.totalCompanyPenaltyInr > 0 ? (
                          <span className="stack">
                            <span>
                              {formatInr(row.totalAdditionalFeeInr + row.totalCompanyPenaltyInr)}
                            </span>
                            <span className="faint" style={{ fontSize: 11 }}>
                              fee {formatInr(row.totalAdditionalFeeInr)}
                            </span>
                          </span>
                        ) : (
                          <span className="faint">—</span>
                        )}
                      </td>
                      <td style={{ maxWidth: 260 }}>
                        {row.nextAction ? (
                          <span className="portfolio-action" data-severity={row.nextAction.severity}>
                            {row.nextAction.title}
                          </span>
                        ) : (
                          <span className="faint">all clear</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <div className="note">
        <strong>How to read the health score.</strong> It starts at 100 and deducts the weight of every overdue
        obligation and every adverse governance finding — critical 12, high 7, medium 3. Nothing is hidden in a model:
        the deductions are the items listed on each company&apos;s page, so the score can be reconstructed by hand.
      </div>
    </>
  );
}
