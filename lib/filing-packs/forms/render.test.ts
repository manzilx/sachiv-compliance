import { describe, expect, it } from "vitest";

import { formatInr } from "@/lib/companies-act/classification";
import {
  buildOfficialForm,
  officialFormToHtml,
  officialFormToMarkdown,
  renderWithTemplate
} from "@/lib/filing-packs/forms/render";
import type { FormTemplate } from "@/lib/filing-packs/forms/types";
import type { FilingPack, PackField } from "@/lib/filing-packs/types";

const defaultFields: PackField[] = [
  {
    key: "company.cin",
    label: "Corporate Identity Number (CIN)",
    value: "U74999MH2019PTC123456",
    source: "company.cin",
    required: true,
    missing: false
  },
  { key: "company.name", label: "Company name", value: "Test Private Limited", source: "company.name", required: true, missing: false },
  { key: "director.din", label: "DIN", value: "01234567", source: "event.referenceId", required: true, missing: false },
  {
    key: "director.appointmentDate",
    label: "Date of appointment",
    value: "2025-05-01",
    source: "event.eventDate",
    required: true,
    missing: false
  }
];

/**
 * The renderer is a pure function of a pack, so the packs here are hand-built in the
 * declarative style of build.test.ts rather than routed through the mappers.
 */
function makePack(partial: Partial<FilingPack> = {}): FilingPack {
  const fields = partial.fields ?? defaultFields;
  return {
    formCode: "DIR-12",
    obligationId: "ob-1",
    title: "File DIR-12 for the appointment of a director",
    status: fields.some((f) => f.missing) ? "needs-input" : "ready",
    asOf: "2025-06-01",
    company: { cin: "U74999MH2019PTC123456", name: "Test Private Limited", id: "co-1" },
    fields,
    missingFields: fields.filter((f) => f.missing).map((f) => f.label),
    fee: {
      normalFeeInr: 600,
      additionalFeeInr: 0,
      companyPenaltyInr: 0,
      officerPenaltyInr: 0,
      feeBasis: "Normal fee ₹600 (no late exposure computed)."
    },
    signatories: [{ role: "Director (additional director)", name: "Ms Asha", detail: "DIN 01234567" }],
    attachments: [
      { code: "dir-2", label: "Consent to act as director (DIR-2)", required: true, status: "missing", hint: "Upload under Documents" }
    ],
    citations: [
      { provision: "s.170(2)", instrument: "Companies Act, 2013" },
      { provision: "Rule 17", instrument: "Companies (Appointment and Qualification of Directors) Rules, 2014" }
    ],
    instructions: ["Log in to the MCA V3 portal."],
    dueDate: "2025-05-31",
    dueDateBasis: "Thirty days from the appointment",
    mapper: "dir-12",
    ...partial
  };
}

const templateParts = (doc: ReturnType<typeof buildOfficialForm>) =>
  doc.parts.filter((p) => !["A", "B", "C"].includes(p.number));

describe("buildOfficialForm", () => {
  it("falls back to the generic layout and renders every pack field exactly once", () => {
    // No template is registered for this code, so the pack's own fields carry the layout.
    const doc = buildOfficialForm(makePack({ formCode: "XYZ-99" }));
    const body = templateParts(doc);

    expect(body.map((p) => p.title)).toEqual(["Company particulars", "Particulars of the filing"]);
    expect(doc.coarse).toBe(true);

    const lines = body.flatMap((p) => p.lines);
    expect(lines).toHaveLength(defaultFields.length);
    for (const f of defaultFields) {
      expect(lines.filter((l) => l.label === f.label)).toHaveLength(1);
    }
    expect(body[0].lines.map((l) => l.number)).toEqual(["1.1", "1.2"]);
    expect(body[1].lines.map((l) => l.number)).toEqual(["2.1", "2.2"]);
  });

  it("renders a field key the pack never captured as a flagged blank, never a value", () => {
    const template: FormTemplate = {
      formCode: "DIR-12",
      coarse: false,
      parts: [
        {
          number: "I",
          title: "Particulars of the director",
          items: [
            { kind: "field", fieldKey: "director.din" },
            { kind: "field", fieldKey: "director.passportNumber", label: "Passport number (foreign national)" },
            { kind: "blank", label: "Place of signing", note: "keyed on the portal" }
          ]
        }
      ]
    };

    const doc = renderWithTemplate(makePack(), template);
    const [bound, uncaptured, blank] = doc.parts[0].lines;

    expect(bound).toMatchObject({ number: "I.1", label: "DIN", value: "01234567", flagged: false });
    expect(uncaptured).toMatchObject({
      number: "I.2",
      label: "Passport number (foreign national)",
      value: null,
      flagged: true,
      source: "not captured — enter on MCA portal"
    });
    expect(blank).toMatchObject({ number: "I.3", label: "Place of signing", value: null, flagged: true });
    expect(blank.source).toContain("portal");
    // By-design blanks are portal work, not data gaps — they must not pollute doc.missing.
    expect(doc.portalOnly).toContain("Passport number (foreign national)");
    expect(doc.portalOnly).toContain("Place of signing");
    expect(doc.missing).not.toContain("Passport number (foreign national)");
    expect(doc.missing).not.toContain("Place of signing");
    expect(doc.coarse).toBe(false);
  });

  it("flags a missing required pack field and lists it once in doc.missing", () => {
    const fields = defaultFields.map((f) =>
      f.key === "director.din" ? { ...f, value: null, missing: true } : f
    );
    const doc = buildOfficialForm(makePack({ formCode: "XYZ-99", fields }));
    const din = templateParts(doc)
      .flatMap((p) => p.lines)
      .find((l) => l.label === "DIN");

    expect(din).toMatchObject({ value: null, flagged: true, source: "event.referenceId" });
    expect(doc.status).toBe("needs-input");
    expect(doc.missing.filter((m) => m === "DIN")).toHaveLength(1);
  });

  it("never throws for a null or uncatalogued form code", () => {
    const noForm = buildOfficialForm(makePack({ formCode: null, title: "Board resolution — no e-form" }));
    expect(noForm.formCode).toBeNull();
    expect(noForm.formName).toBe("Board resolution — no e-form");

    const unknown = buildOfficialForm(makePack({ formCode: "ZZ-99" }));
    expect(unknown.formName).toBe("File DIR-12 for the appointment of a director");
    expect(officialFormToHtml([noForm], { title: "Pack" })).toContain("No e-form");
  });

  it("assembles pursuantTo from the pack citations only", () => {
    const doc = buildOfficialForm(makePack());
    expect(doc.pursuantTo).toBe(
      "Pursuant to s.170(2); Rule 17, Companies (Appointment and Qualification of Directors) Rules, 2014"
    );
    expect(buildOfficialForm(makePack({ citations: [] })).pursuantTo).toBe("");
  });

  it("appends attachments, signatories and fee from the pack after the template parts", () => {
    const doc = buildOfficialForm(makePack());
    const tail = doc.parts.slice(-3);
    expect(tail.map((p) => p.title)).toEqual(["Attachments", "Signatories / declaration", "Fee payable"]);
    expect(tail[1].lines[0]).toMatchObject({ label: "Director (additional director)", value: "Ms Asha" });
    expect(tail[2].lines.map((l) => l.value)).toContain("Normal fee ₹600 (no late exposure computed).");
  });

  it("never emits a value the pack did not supply", () => {
    const pack = makePack({ formCode: "XYZ-99" });
    const doc = buildOfficialForm(pack);
    // Every value a line may carry, enumerated from the pack: fields, plus the attachment,
    // signatory and fee blocks the renderer appends.
    const allowed = new Set<string>([
      ...pack.fields.filter((f) => f.value !== null).map((f) => String(f.value)),
      ...pack.attachments.map((a) => a.status),
      ...pack.signatories.map((s) => s.name),
      formatInr(pack.fee.normalFeeInr),
      formatInr(pack.fee.additionalFeeInr),
      formatInr(pack.fee.companyPenaltyInr),
      formatInr(pack.fee.officerPenaltyInr),
      pack.fee.feeBasis
    ]);

    for (const part of doc.parts) {
      for (const line of part.lines) {
        if (line.value === null) continue;
        expect(allowed.has(line.value), `${line.number} ${line.label} = ${line.value}`).toBe(true);
      }
    }
  });
});

describe("officialFormToHtml", () => {
  it("escapes markup in every interpolated value", () => {
    const pack = makePack({
      company: { cin: "U74999MH2019PTC123456", name: 'Smith & Sons <Holdings> Private "Ltd"', id: "co-1" }
    });
    const html = officialFormToHtml([buildOfficialForm(pack)], { title: "Forms & filings" });

    expect(html).toContain("Smith &amp; Sons &lt;Holdings&gt; Private &quot;Ltd&quot;");
    expect(html).not.toContain("Smith & Sons <Holdings>");
    expect(html).toContain("<title>Forms &amp; filings</title>");
  });

  it("breaks the page exactly once per additional document", () => {
    const one = buildOfficialForm(makePack());
    const two = buildOfficialForm(makePack({ formCode: "MGT-14", obligationId: "ob-2" }));

    expect(officialFormToHtml([one], { title: "One" }).match(/page-break-before/g)).toBeNull();
    expect(officialFormToHtml([one, two], { title: "Two" }).match(/page-break-before/g)).toHaveLength(1);
  });

  it("carries the print control, the coarse caption, the needs-input banner and the footer", () => {
    const fields = defaultFields.map((f) => (f.key === "director.din" ? { ...f, value: null, missing: true } : f));
    const doc = buildOfficialForm(makePack({ formCode: "XYZ-99", fields }));
    const html = officialFormToHtml([doc], { title: "One form" });

    expect(html).toContain('onclick="window.print()"');
    expect(html).toContain("@media print");
    expect(html).toContain("field numbering is indicative");
    expect(html).toContain("Needs input before filing");
    expect(html).toContain("⚠ not on record — enter on MCA portal");
    expect(html).toContain("This is NOT the MCA e-form");
    expect(html).toContain("As at 2025-06-01");
  });

  it("prints a cover index only when more than one form is exported", () => {
    const one = buildOfficialForm(makePack());
    const two = buildOfficialForm(makePack({ formCode: "MGT-14", obligationId: "ob-2" }));

    expect(officialFormToHtml([one], { title: "One" })).not.toContain('class="index"');
    expect(officialFormToHtml([one, two], { title: "Two" })).toContain('class="index"');
  });
});

describe("officialFormToMarkdown", () => {
  it("mirrors the document with the same disclaimer", () => {
    const md = officialFormToMarkdown(buildOfficialForm(makePack()));
    expect(md).toContain("# DIR-12 — Particulars of appointment or change of directors and KMP");
    expect(md).toContain("| No. | Particulars | Value | Source |");
    expect(md).toContain("This is NOT the MCA e-form");
  });
});
