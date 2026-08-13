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
          <div>
            <div className="eyebrow">Practice briefing</div>
            <h1>Portfolio</h1>
          </div>
          <div className="inline">
            <a className="linklike" href="/api/calendar.ics" title="Every open due date across all companies, with 7-day reminders">
              Export all calendars (.ics)
            </a>
            <Link href="/companies/new" className="button-link">
              New company
            </Link>
          </div>
        </div>
        <p className="subtitle">
          Statutory position of every company on the books as at <strong>{asOf}</strong>. Start the worst file — one
          method, one beat — instead of reading the portfolio down.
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

          {attention[0] ? (
            <section className="session-hero">
              <div>
                <div className="eyebrow">Start now</div>
                <h2>{attention[0].company.name}</h2>
                <p>
                  {attention[0].nextAction
                    ? attention[0].nextAction.title
                    : "Nothing is owed on this file. Open it to record the next event."}
                </p>
              </div>
              <Link href={`/companies/${attention[0].company.id}`} className="button-link">
                Work this method
              </Link>
            </section>
          ) : null}

          <div className="section">
            <div className="eyebrow">Worst first</div>
            <div className="briefing-grid">
              {attention.map((row) => (
                <Link key={row.company.id} href={`/companies/${row.company.id}`} className="briefing-card">
                  <div className="briefing-top">
                    <div>
                      <div className="briefing-name">{row.company.name}</div>
                      <div className="mono faint" style={{ marginTop: 4 }}>
                        {row.company.cin}
                      </div>
                      <div className="faint" style={{ fontSize: 12.5, marginTop: 2 }}>
                        {describeCompanyClass(row.company)}
                      </div>
                    </div>
                    <div className="health-mark">
                      <span className="health-score">{row.healthScore}</span>
                      <span className={`grade grade-${row.healthGrade}`}>{row.healthGrade}</span>
                    </div>
                  </div>
                  <div className="briefing-metrics">
                    <div>
                      <div className="briefing-metric-label">Overdue</div>
                      <div className="num" style={{ color: row.overdueCount ? "var(--critical)" : undefined }}>
                        {row.overdueCount || "—"}
                      </div>
                    </div>
                    <div>
                      <div className="briefing-metric-label">Due 30d</div>
                      <div className="num" style={{ color: row.dueSoonCount ? "var(--high)" : undefined }}>
                        {row.dueSoonCount || "—"}
                      </div>
                    </div>
                    <div>
                      <div className="briefing-metric-label">Exposure</div>
                      <div className="num">
                        {row.totalAdditionalFeeInr + row.totalCompanyPenaltyInr > 0
                          ? formatInr(row.totalAdditionalFeeInr + row.totalCompanyPenaltyInr)
                          : "—"}
                      </div>
                    </div>
                  </div>
                  {row.nextAction ? (
                    <div className="briefing-next" data-severity={row.nextAction.severity}>
                      {row.nextAction.title}
                    </div>
                  ) : (
                    <div className="briefing-next" data-severity="none">
                      All clear
                    </div>
                  )}
                </Link>
              ))}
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
