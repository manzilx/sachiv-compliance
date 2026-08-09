import Link from "next/link";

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

  return (
    <>
      <div className="page-head">
        <div className="inline" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
          <h1>Portfolio</h1>
          <div className="inline">
            <a className="linklike" href="/api/calendar.ics" title="Every open due date across all companies, with 7-day reminders">
              Export all calendars (.ics)
            </a>
            <Link href="/companies/new" className="button-link">
              + New company
            </Link>
          </div>
        </div>
        <p className="subtitle">
          Statutory position of every company on the books as at <strong>{asOf}</strong>. Every date and figure below is
          computed from the Companies Act, 2013 and the rules made under it — open a company to see the provision behind
          each one.
        </p>
      </div>

      {portfolio.length === 0 ? (
        <div className="card empty">
          No companies yet. <Link href="/companies/new">Onboard one in the wizard</Link>, run{" "}
          <code className="mono">npm run seed</code> to load the demo portfolio, or POST to{" "}
          <code className="mono">/api/companies</code>.
        </div>
      ) : (
        <>
          <div className="grid grid-4 section">
            <div className="stat">
              <div className="stat-label">Companies</div>
              <div className="stat-value">{portfolio.length}</div>
            </div>
            <div className="stat">
              <div className="stat-label">Overdue</div>
              <div className="stat-value" style={{ color: totals.overdue ? "var(--critical)" : undefined }}>
                {totals.overdue}
              </div>
              <div className="stat-note">across the portfolio</div>
            </div>
            <div className="stat">
              <div className="stat-label">Due in 30 days</div>
              <div className="stat-value" style={{ color: totals.dueSoon ? "var(--high)" : undefined }}>
                {totals.dueSoon}
              </div>
            </div>
            <div className="stat">
              <div className="stat-label">Exposure</div>
              <div className="stat-value">{formatInr(totals.fee + totals.penalty)}</div>
              <div className="stat-note">
                fee {formatInr(totals.fee)} · penalty {formatInr(totals.penalty)}
              </div>
            </div>
          </div>

          <div className="section">
            <div className="eyebrow">Companies, worst first</div>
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
                        {row.overdueCount ? <span className="badge badge-critical">{row.overdueCount}</span> : <span className="faint">—</span>}
                      </td>
                      <td className="right num">
                        {row.dueSoonCount ? <span className="badge badge-high">{row.dueSoonCount}</span> : <span className="faint">—</span>}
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
                            <span>{formatInr(row.totalAdditionalFeeInr + row.totalCompanyPenaltyInr)}</span>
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
