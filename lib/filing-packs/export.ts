import { formatInr } from "@/lib/companies-act/classification";
import type { FilingPack } from "@/lib/filing-packs/types";

export function packToJson(pack: FilingPack): string {
  return JSON.stringify(pack, null, 2);
}

export function packToMarkdown(pack: FilingPack): string {
  const lines: string[] = [
    `# Filing pack — ${pack.formCode ?? "No e-form"}`,
    "",
    `**${pack.company.name}** · CIN \`${pack.company.cin}\``,
    `Obligation: ${pack.title}`,
    `Due **${pack.dueDate}** — ${pack.dueDateBasis}`,
    `Status: **${pack.status}** · Mapper: ${pack.mapper} · As at ${pack.asOf}`,
    "",
    "## Fee",
    `- Normal fee: **${formatInr(pack.fee.normalFeeInr)}**`,
    `- Additional fee (s.403): **${formatInr(pack.fee.additionalFeeInr)}**`,
    `- Company penalty (if running): **${formatInr(pack.fee.companyPenaltyInr)}**`,
    `- Officer penalty (if running): **${formatInr(pack.fee.officerPenaltyInr)}**`,
    `- ${pack.fee.feeBasis}`,
    ""
  ];

  if (pack.missingFields.length) {
    lines.push("## Missing required inputs", ...pack.missingFields.map((m) => `- ${m}`), "");
  }

  lines.push("## Fields");
  lines.push("| Field | Value | Source |");
  lines.push("|---|---|---|");
  for (const f of pack.fields) {
    const val = f.value === null || f.value === undefined ? "—" : String(f.value);
    const flag = f.missing ? " ⚠️" : "";
    lines.push(`| ${f.label}${flag} | ${val.replace(/\|/g, "\\|")} | \`${f.source}\` |`);
  }

  lines.push("", "## Signatories");
  for (const s of pack.signatories) {
    lines.push(`- **${s.role}**: ${s.name}${s.detail ? ` — ${s.detail}` : ""}`);
  }

  lines.push("", "## Attachments");
  for (const a of pack.attachments) {
    lines.push(`- [${a.status}] **${a.label}**${a.required ? " (required)" : ""}${a.hint ? ` — ${a.hint}` : ""}`);
  }

  lines.push("", "## Provisions");
  lines.push(pack.citations.map((c) => c.provision).join(" · ") || "—");

  lines.push("", "## How to file on MCA V3");
  for (const step of pack.instructions) {
    lines.push(`${pack.instructions.indexOf(step) + 1}. ${step}`);
  }

  lines.push(
    "",
    "---",
    "*Prepared by Sachiv. This pack does not submit to the Registrar. Affix Class 3 DSC and pay on the MCA portal.*"
  );

  return lines.join("\n");
}
