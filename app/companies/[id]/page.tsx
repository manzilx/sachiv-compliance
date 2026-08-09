import Link from "next/link";
import { notFound } from "next/navigation";

import { CompanyWorkspace } from "@/components/company-workspace";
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
      <div className="page-head">
        <div className="inline" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div className="inline" style={{ marginBottom: 2 }}>
              <Link href="/" className="faint" style={{ fontSize: 12 }}>
                ← Portfolio
              </Link>
            </div>
            <h1>{company.name}</h1>
            <p className="subtitle">
              <span className="mono">{company.cin}</span> · {describeCompanyClass(company)} · incorporated{" "}
              {company.incorporationDate} · {company.registeredOfficeCity}, {company.registeredOfficeState}
            </p>
          </div>
          <div className="inline">
            <div className="right">
              <div className="stat-label">Health</div>
              <div className="num" style={{ fontSize: 18, fontWeight: 700 }}>
                {snapshot.healthScore}/100
              </div>
            </div>
            <span className={`grade grade-${snapshot.healthGrade}`}>{snapshot.healthGrade}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-4 section">
        <div className="stat">
          <div className="stat-label">Overdue</div>
          <div className="stat-value" style={{ color: snapshot.overdue.length ? "var(--critical)" : undefined }}>
            {snapshot.overdue.length}
          </div>
        </div>
        <div className="stat">
          <div className="stat-label">Due in 30 days</div>
          <div className="stat-value" style={{ color: snapshot.dueSoon.length ? "var(--high)" : undefined }}>
            {snapshot.dueSoon.length}
          </div>
        </div>
        <div className="stat">
          <div className="stat-label">Additional fee (s.403)</div>
          <div className="stat-value">{formatInr(snapshot.totalAdditionalFeeInr)}</div>
        </div>
        <div className="stat">
          <div className="stat-label">Penalty exposure</div>
          <div className="stat-value">{formatInr(snapshot.totalCompanyPenaltyInr)}</div>
          <div className="stat-note">officer {formatInr(snapshot.totalOfficerPenaltyInr)}</div>
        </div>
      </div>

      <CompanyWorkspace initialContext={context} />
    </>
  );
}
