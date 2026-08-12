import { CompanyWizard } from "@/components/company-wizard";

export const dynamic = "force-dynamic";

export default function NewCompanyPage() {
  return (
    <>
      <div className="page-head">
        <div className="eyebrow">Onboarding</div>
        <h1>Open a company file</h1>
        <p className="subtitle">
          Six steps. The financials step re-runs the ten applicability tests live as you type, so you can see which
          thresholds each figure flips — and the review step shows the computed statutory calendar before anything is
          saved.
        </p>
      </div>
      <CompanyWizard />
    </>
  );
}
