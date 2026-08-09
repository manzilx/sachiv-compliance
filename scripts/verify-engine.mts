/**
 * End-to-end smoke test of the rule engine against the seeded database.
 * Prints, for each company, what a Company Secretary would open the file to see.
 *
 *   npx tsx scripts/verify-engine.mts [YYYY-MM-DD]
 */

import { formatInr } from "@/lib/companies-act/classification";
import { todayIso } from "@/lib/companies-act/dates";
import { getCompanyContext, listCompanies } from "@/lib/repository";

const asOf = process.argv[2] ?? todayIso();
console.log(`As at ${asOf}\n${"=".repeat(78)}`);

for (const company of listCompanies()) {
  const ctx = getCompanyContext(company.id, asOf)!;
  const s = ctx.snapshot;

  console.log(`\n${company.name}  [${company.cin}]`);
  console.log(`  Class          : ${company.companyClass}${s.profile.isSmallCompany ? " (small company)" : ""}, ${company.listingStatus}`);
  console.log(`  Health         : ${s.healthScore}/100  grade ${s.healthGrade}`);
  console.log(`  Obligations    : ${s.overdue.length} overdue · ${s.dueSoon.length} due within 30 days · ${s.upcoming.length} upcoming`);
  console.log(
    `  Exposure       : additional fee ${formatInr(s.totalAdditionalFeeInr)} · company penalty ${formatInr(s.totalCompanyPenaltyInr)} · officer penalty ${formatInr(s.totalOfficerPenaltyInr)}`
  );

  const applicable = s.profile.applicability.filter((a) => a.applicable);
  console.log(`  Applicable     : ${applicable.map((a) => a.label).join(", ") || "none beyond the baseline"}`);

  if (s.overdue.length) {
    console.log("  OVERDUE:");
    for (const o of s.overdue.slice(0, 6)) {
      console.log(`    · ${o.formCode ?? "—"}  ${o.title}`);
      console.log(`        due ${o.dueDate} (${Math.abs(o.daysRemaining)} days ago) — ${o.dueDateBasis}`);
      if (o.exposure) {
        console.log(
          `        exposure: fee ${formatInr(o.exposure.additionalFeeInr)}, company ${formatInr(o.exposure.companyPenaltyInr)}, officer ${formatInr(o.exposure.officerPenaltyInr)}`
        );
      }
    }
  }

  if (s.dueSoon.length) {
    console.log("  DUE WITHIN 30 DAYS:");
    for (const o of s.dueSoon.slice(0, 5)) {
      console.log(`    · ${o.formCode ?? "—"}  ${o.title} — due ${o.dueDate} (${o.daysRemaining} days)`);
    }
  }

  const adverse = s.findings.filter((f) => f.severity === "critical" || f.severity === "high");
  if (adverse.length) {
    console.log("  FINDINGS:");
    for (const f of adverse.slice(0, 6)) {
      console.log(`    · [${f.severity}] ${f.title}`);
      console.log(`        ${f.detail.slice(0, 150)}${f.detail.length > 150 ? "…" : ""}`);
    }
  }
}

console.log(`\n${"=".repeat(78)}`);
