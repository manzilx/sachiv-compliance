/**
 * Official-form replica — renders a filing pack as the form a Company Secretary reads,
 * prints and signs off before keying the filing into MCA V3.
 *
 * Pure string builders, like the pack export and the .ics writer: the same pack always
 * produces the same document and the same bytes.
 *
 * The replica has exactly one data source — the pack. A template binds a pack field by key
 * or declares a labelled blank; where the pack holds nothing, the line prints as a blank
 * marked for the portal. No value is ever defaulted, substituted or invented.
 */

import { formatInr } from "@/lib/companies-act/classification";
import { getForm } from "@/lib/companies-act/forms";
import { genericTemplateFor } from "@/lib/filing-packs/forms/templates/generic";
import { getFormTemplate } from "@/lib/filing-packs/forms/templates";
import type {
  FormPart,
  FormTemplate,
  OfficialFormDocument,
  OfficialFormLine
} from "@/lib/filing-packs/forms/types";
import type { FilingPack } from "@/lib/filing-packs/types";

const NOT_CAPTURED = "not captured — enter on MCA portal";
const BLANK_WARNING = "⚠ not on record — enter on MCA portal";
const COARSE_CAPTION =
  "Layout follows the statutory structure; field numbering is indicative, not the e-form's internal numbering";
const DISCLAIMER =
  "Prepared by Sachiv — preparation replica only. This is NOT the MCA e-form and is not filed with the Registrar. File on MCA V3 with Class 3 DSC.";

/** Escapes the four characters that can break out of HTML text or an attribute value. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** A section reads without its instrument; a rule does not. Assembled only from the pack. */
function pursuantTo(pack: FilingPack): string {
  const parts = pack.citations.map((c) =>
    c.instrument === "Companies Act, 2013" ? c.provision : `${c.provision}, ${c.instrument}`
  );
  return parts.length ? `Pursuant to ${parts.join("; ")}` : "";
}

/** getForm throws on a code outside the catalogue; the replica must render regardless. */
function formName(pack: FilingPack): string {
  if (!pack.formCode) return pack.title;
  try {
    return getForm(pack.formCode).name;
  } catch {
    return pack.title;
  }
}

function renderPart(
  pack: FilingPack,
  part: FormPart,
  missing: string[],
  portalOnly: string[]
): { number: string; title: string; lines: OfficialFormLine[] } {
  const lines = part.items.map((item, index): OfficialFormLine => {
    const number = `${part.number}.${index + 1}`;

    if (item.kind === "blank") {
      portalOnly.push(item.label);
      return {
        number,
        label: item.label,
        value: null,
        flagged: true,
        source: item.note ? `portal — ${item.note}` : "portal"
      };
    }

    const packField = pack.fields.find((f) => f.key === item.fieldKey);
    if (!packField) {
      // The template asks for something this mapper never captured. A blank, never a default.
      const label = item.label ?? item.fieldKey;
      portalOnly.push(label);
      return { number, label, value: null, flagged: true, source: NOT_CAPTURED };
    }
    const label = item.label ?? packField.label;
    if (packField.value === null) {
      // A required field with no value is a gap Sachiv can close; an optional one is not.
      (packField.missing ? missing : portalOnly).push(label);
    }
    return {
      number,
      label,
      value: packField.value === null ? null : String(packField.value),
      flagged: packField.value === null ? true : packField.missing,
      source: packField.source
    };
  });

  return { number: part.number, title: part.title, lines };
}

/**
 * Attachments, signatories and fee close every replica, built straight from the pack, so
 * no template ever restates them. Lettered so the numbering cannot collide with a
 * template's own parts.
 */
function tailParts(pack: FilingPack): { number: string; title: string; lines: OfficialFormLine[] }[] {
  const attachments = pack.attachments.map((a, i): OfficialFormLine => ({
    number: `A.${i + 1}`,
    label: `${a.label}${a.required ? " (required)" : ""}`,
    value: a.status,
    flagged: a.required && a.status !== "on-file",
    source: a.documentId ? `document ${a.documentId}` : a.hint ?? "documents"
  }));

  const signatories = pack.signatories.map((s, i): OfficialFormLine => ({
    number: `B.${i + 1}`,
    label: s.role,
    value: s.name,
    flagged: false,
    source: s.detail ?? "board records"
  }));

  const fee: OfficialFormLine[] = [
    { number: "C.1", label: "Normal fee", value: formatInr(pack.fee.normalFeeInr), flagged: false, source: "obligation.fee" },
    {
      number: "C.2",
      label: "Additional fee (s.403)",
      value: formatInr(pack.fee.additionalFeeInr),
      flagged: false,
      source: "obligation.fee"
    },
    {
      number: "C.3",
      label: "Company penalty (if the default runs)",
      value: formatInr(pack.fee.companyPenaltyInr),
      flagged: false,
      source: "obligation.fee"
    },
    {
      number: "C.4",
      label: "Officer penalty (if the default runs)",
      value: formatInr(pack.fee.officerPenaltyInr),
      flagged: false,
      source: "obligation.fee"
    },
    { number: "C.5", label: "Basis", value: pack.fee.feeBasis, flagged: false, source: "obligation.fee" }
  ];

  return [
    { number: "A", title: "Attachments", lines: attachments },
    { number: "B", title: "Signatories / declaration", lines: signatories },
    { number: "C", title: "Fee payable", lines: fee }
  ];
}

/** Render against a caller-supplied template. buildOfficialForm is the usual entry point. */
export function renderWithTemplate(pack: FilingPack, template: FormTemplate): OfficialFormDocument {
  const missing: string[] = [];
  const portalOnly: string[] = [];
  const tail = tailParts(pack);
  const parts = [...template.parts.map((p) => renderPart(pack, p, missing, portalOnly)), ...tail];
  // A required attachment not yet on file is actionable inside Sachiv, like a missing field.
  const missingAttachments = tail
    .filter((p) => p.number === "A")
    .flatMap((p) => p.lines.filter((l) => l.flagged).map((l) => l.label));

  return {
    formCode: pack.formCode,
    formName: formName(pack),
    pursuantTo: pursuantTo(pack),
    company: pack.company,
    status: pack.status,
    dueDate: pack.dueDate,
    dueDateBasis: pack.dueDateBasis,
    parts,
    missing: Array.from(new Set([...pack.missingFields, ...missing, ...missingAttachments])),
    portalOnly: Array.from(new Set(portalOnly)),
    fee: pack.fee,
    signatories: pack.signatories,
    attachments: pack.attachments,
    coarse: template.coarse,
    asOf: pack.asOf
  };
}

export function buildOfficialForm(pack: FilingPack): OfficialFormDocument {
  return renderWithTemplate(pack, getFormTemplate(pack.formCode) ?? genericTemplateFor(pack));
}

const STYLE = `
  @page { size: A4; margin: 18mm 16mm; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: #f2f1ed;
    color: #16150f;
    font-family: "Times New Roman", Times, Georgia, serif;
    font-size: 11pt;
    line-height: 1.45;
  }
  .sheet {
    background: #fff;
    border: 1px solid #c9c6bb;
    margin: 12mm auto;
    max-width: 190mm;
    padding: 14mm 12mm;
  }
  .badge {
    border: 1.5px solid #16150f;
    display: inline-block;
    font-family: Georgia, serif;
    font-size: 12pt;
    letter-spacing: 0.08em;
    padding: 2mm 4mm;
    text-transform: uppercase;
  }
  h1 { font-size: 15pt; margin: 4mm 0 1mm; }
  h2 { border-bottom: 1px solid #16150f; font-size: 11.5pt; margin: 7mm 0 2mm; padding-bottom: 1mm; text-transform: uppercase; }
  .pursuant { font-style: italic; margin: 0 0 3mm; }
  .ident { border: 1px solid #16150f; margin: 3mm 0; width: 100%; border-collapse: collapse; }
  .ident th, .ident td { border: 1px solid #16150f; padding: 2mm 3mm; text-align: left; vertical-align: top; }
  .ident th { font-weight: normal; text-transform: uppercase; font-size: 9pt; width: 32%; }
  .due { margin: 0 0 3mm; }
  .index { border-collapse: collapse; margin: 4mm 0; width: 100%; }
  .index th, .index td { border: 1px solid #16150f; padding: 2mm 3mm; text-align: left; }
  .index th { font-size: 9pt; font-weight: normal; text-transform: uppercase; }
  .banner { border: 1px solid #8a2b16; color: #8a2b16; margin: 3mm 0; padding: 3mm; }
  .banner ul { margin: 2mm 0 0; padding-left: 5mm; }
  .caption { color: #57544a; font-size: 9pt; font-style: italic; margin: 0 0 3mm; }
  table.part { border-collapse: collapse; width: 100%; break-inside: avoid; }
  table.part td { border-bottom: 1px dotted #b9b5a8; padding: 1.8mm 2mm; vertical-align: top; }
  td.no { color: #57544a; white-space: nowrap; width: 12mm; }
  td.label { width: 42%; }
  td.src { color: #57544a; font-family: ui-monospace, "Courier New", monospace; font-size: 8pt; width: 26%; }
  .blank { border-bottom: 1px solid #16150f; display: inline-block; min-width: 45mm; }
  .warn { color: #8a2b16; font-size: 9pt; }
  .val { font-weight: bold; }
  .foot { border-top: 1px solid #16150f; color: #57544a; font-size: 8.5pt; margin-top: 8mm; padding-top: 2mm; }
  .print-btn {
    background: #16150f; border: 0; color: #fff; cursor: pointer; font-family: inherit;
    font-size: 10pt; margin: 6mm auto 0; display: block; padding: 2mm 6mm;
  }
  @media print {
    body { background: #fff; }
    .sheet { border: 0; margin: 0; max-width: none; padding: 0; }
    .print-btn { display: none; }
  }
`;

function lineHtml(line: OfficialFormLine): string {
  const value =
    line.value === null
      ? `<span class="blank"></span> <span class="warn">${BLANK_WARNING}</span>`
      : `<span class="val${line.flagged ? " warn" : ""}">${escapeHtml(line.value)}</span>${line.flagged ? ' <span class="warn">⚠</span>' : ""}`;
  return [
    "<tr>",
    `<td class="no">${escapeHtml(line.number)}</td>`,
    `<td class="label">${escapeHtml(line.label)}</td>`,
    `<td>${value}</td>`,
    `<td class="src">${escapeHtml(line.source)}</td>`,
    "</tr>"
  ].join("");
}

function documentHtml(doc: OfficialFormDocument, first: boolean): string {
  const banner =
    doc.status === "needs-input" && doc.missing.length
      ? [
          '<div class="banner"><strong>Needs input before filing</strong>',
          "<ul>",
          ...doc.missing.map((m) => `<li>${escapeHtml(m)}</li>`),
          "</ul></div>"
        ].join("")
      : "";
  const portalNote = doc.portalOnly.length
    ? `<p class="caption">${doc.portalOnly.length} further particular${doc.portalOnly.length === 1 ? "" : "s"} on this form ${doc.portalOnly.length === 1 ? "is" : "are"} completed on the MCA portal or from source documents — they render as blanks here and are not data gaps.</p>`
    : "";

  const parts = doc.parts
    .map((part) =>
      [
        `<h2>${escapeHtml(part.number)}. ${escapeHtml(part.title)}</h2>`,
        '<table class="part">',
        ...part.lines.map(lineHtml),
        "</table>"
      ].join("")
    )
    .join("");

  return [
    // Every form after the first starts a fresh sheet of paper.
    `<section class="sheet"${first ? "" : ' style="page-break-before: always"'}>`,
    `<div class="badge">${escapeHtml(doc.formCode ?? "No e-form")}</div>`,
    `<h1>${escapeHtml(doc.formName ?? "")}</h1>`,
    doc.pursuantTo ? `<p class="pursuant">${escapeHtml(doc.pursuantTo)}</p>` : "",
    '<table class="ident">',
    `<tr><th>Name of the company</th><td>${escapeHtml(doc.company.name)}</td></tr>`,
    `<tr><th>Corporate Identity Number</th><td>${escapeHtml(doc.company.cin)}</td></tr>`,
    "</table>",
    `<p class="due">Due ${escapeHtml(doc.dueDate)} — ${escapeHtml(doc.dueDateBasis)}</p>`,
    banner,
    portalNote,
    doc.coarse ? `<p class="caption">${escapeHtml(COARSE_CAPTION)}</p>` : "",
    parts,
    `<p class="foot">${escapeHtml(DISCLAIMER)} As at ${escapeHtml(doc.asOf)}.</p>`,
    "</section>"
  ].join("");
}

/** The index a CS needs when a whole batch of forms prints as one document. */
function coverHtml(docs: OfficialFormDocument[], title: string): string {
  return [
    '<section class="sheet" style="page-break-after: always">',
    `<h1>${escapeHtml(title)}</h1>`,
    '<table class="index">',
    "<tr><th>Form</th><th>Filing</th><th>Due</th><th>Status</th></tr>",
    ...docs.map((d) =>
      [
        "<tr>",
        `<td>${escapeHtml(d.formCode ?? "No e-form")}</td>`,
        `<td>${escapeHtml(d.formName ?? "")}</td>`,
        `<td>${escapeHtml(d.dueDate)}</td>`,
        `<td>${escapeHtml(d.status)}</td>`,
        "</tr>"
      ].join("")
    ),
    "</table>",
    `<p class="foot">${escapeHtml(DISCLAIMER)}</p>`,
    "</section>"
  ].join("");
}

/** One self-contained page — no external assets, so it prints identically anywhere. */
export function officialFormToHtml(docs: OfficialFormDocument[], opts: { title: string }): string {
  return [
    "<!DOCTYPE html>",
    '<html lang="en"><head>',
    '<meta charset="utf-8" />',
    `<title>${escapeHtml(opts.title)}</title>`,
    `<style>${STYLE}</style>`,
    "</head><body>",
    '<button class="print-btn" type="button" onclick="window.print()">Print / Save as PDF</button>',
    docs.length > 1 ? coverHtml(docs, opts.title) : "",
    ...docs.map((doc, i) => documentHtml(doc, i === 0)),
    "</body></html>"
  ].join("\n");
}

export function officialFormToMarkdown(doc: OfficialFormDocument): string {
  const lines: string[] = [
    `# ${doc.formCode ?? "No e-form"} — ${doc.formName ?? ""}`,
    ""
  ];

  if (doc.pursuantTo) lines.push(`*${doc.pursuantTo}*`, "");

  lines.push(
    `**${doc.company.name}** · CIN \`${doc.company.cin}\``,
    `Due **${doc.dueDate}** — ${doc.dueDateBasis}`,
    `Status: **${doc.status}** · As at ${doc.asOf}`,
    ""
  );

  if (doc.coarse) lines.push(`> ${COARSE_CAPTION}`, "");

  if (doc.status === "needs-input" && doc.missing.length) {
    lines.push("## Needs input before filing", ...doc.missing.map((m) => `- ${m}`), "");
  }

  if (doc.portalOnly.length) {
    lines.push(
      `> ${doc.portalOnly.length} further particular${doc.portalOnly.length === 1 ? " is" : "s are"} completed on the MCA portal or from source documents — blanks here, not data gaps.`,
      ""
    );
  }

  for (const part of doc.parts) {
    lines.push(`## ${part.number}. ${part.title}`);
    lines.push("| No. | Particulars | Value | Source |");
    lines.push("|---|---|---|---|");
    for (const line of part.lines) {
      const val = line.value === null ? "________ (not on record)" : line.value.replace(/\|/g, "\\|");
      const flag = line.flagged ? " ⚠️" : "";
      lines.push(`| ${line.number} | ${line.label}${flag} | ${val} | \`${line.source}\` |`);
    }
    lines.push("");
  }

  lines.push("---", `*${DISCLAIMER} As at ${doc.asOf}.*`);

  return lines.join("\n");
}
