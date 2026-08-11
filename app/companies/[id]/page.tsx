import Link from "next/link";
import { notFound } from "next/navigation";

import { CompanyWorkspace } from "@/components/company-workspace";
import { HealthRing } from "@/components/health-ring";
import { describeCompanyClass, formatInr } from "@/lib/companies-act/classification";
import { todayIso } from "@/lib/companies-act/dates";
import { getCompanyContext } from "@/lib/repository";

export const dynamic = "force-dynamic";

export default async function CompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const context = getCompanyContext(id, todayIso());
  if (!context) notFound();

  const { company, snapshot } = context;

  return (
    <>
      <div className="company-hero">
        <div className="company-hero-main">
          <Link href="/" className="back-link">
            ← Portfolio
          </Link>
          <h1>{company.name}</h1>
          <div className="company-hero-sub">
            <span className="mono">{company.cin}</span>
            <span className="dot" aria-hidden>
              ·
            </span>
            <span>{describeCompanyClass(company)}</span>
            <span className="dot" aria-hidden>
              ·
            </span>
            <span>incorporated {company.incorporationDate}</span>
            <span className="dot" aria-hidden>
              ·
            </span>
            <span>
              {company.registeredOfficeCity}, {company.registeredOfficeState}
            </span>
          </div>
        </div>
        <div className="company-hero-health">
          <HealthRing score={snapshot.healthScore} grade={snapshot.healthGrade} size="lg" showLabel />
        </div>
      </div>

      <div className="kpi-strip section">
        <div className="stat" data-tone={snapshot.overdue.length ? "critical" : "good"}>
          <div className="stat-label">Overdue</div>
          <div className="stat-value" data-tone={snapshot.overdue.length ? "critical" : undefined}>
            {snapshot.overdue.length}
          </div>
        </div>
        <div className="stat" data-tone={snapshot.dueSoon.length ? "high" : undefined}>
          <div className="stat-label">Due in 30 days</div>
          <div className="stat-value" data-tone={snapshot.dueSoon.length ? "high" : undefined}>
            {snapshot.dueSoon.length}
          </div>
        </div>
        <div className="stat" data-tone={snapshot.totalAdditionalFeeInr ? "high" : undefined}>
          <div className="stat-label">Additional fee (s.403)</div>
          <div className="stat-value" style={{ fontSize: 18 }}>
            {formatInr(snapshot.totalAdditionalFeeInr)}
          </div>
        </div>
        <div className="stat" data-tone={snapshot.totalCompanyPenaltyInr ? "critical" : undefined}>
          <div className="stat-label">Penalty exposure</div>
          <div className="stat-value" style={{ fontSize: 18 }}>
            {formatInr(snapshot.totalCompanyPenaltyInr)}
          </div>
          <div className="stat-note">officer {formatInr(snapshot.totalOfficerPenaltyInr)}</div>
        </div>
      </div>

      <CompanyWorkspace initialContext={context} />
    </>
  );
}
