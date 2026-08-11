import { CompanyWizard } from "@/components/company-wizard";

export const dynamic = "force-dynamic";

export default function NewCompanyPage() {
  return (
    <>
      <div className="page-head">
        <div className="page-head-row">
          <div>
            <h1>Onboard a company</h1>
            <p className="subtitle">
              Six steps. Financials re-run the ten applicability tests live as you type — so you see which thresholds
              each figure flips — and Review shows the computed statutory calendar before anything is saved.
            </p>
          </div>
        </div>
      </div>
      <div className="card" style={{ padding: "20px 22px" }}>
        <CompanyWizard />
      </div>
    </>
  );
}
