import Link from "next/link";
import { redirect } from "next/navigation";

import { getPortfolio } from "@/lib/repository";

export const dynamic = "force-dynamic";

export default function PortfolioPage() {
  const portfolio = getPortfolio();
  if (portfolio.length === 0) {
    return (
      <>
        <div className="page-head">
          <div className="eyebrow">The playbook</div>
          <h1>No company on the books</h1>
          <p className="subtitle">Onboard a company and Today will open on its next filing.</p>
        </div>
        <div className="card empty">
          <Link href="/companies/new">Open a company file</Link>, or run <code className="mono">npm run seed</code> for
          the demo portfolio.
        </div>
      </>
    );
  }
  const lead = [...portfolio].sort((a, b) => a.healthScore - b.healthScore)[0];
  redirect(`/companies/${lead.company.id}`);
}
