import type { FormItem, FormTemplate } from "@/lib/filing-packs/forms/types";
import type { FilingPack, PackField } from "@/lib/filing-packs/types";

const bind = (f: PackField): FormItem => ({ kind: "field", fieldKey: f.key });

/**
 * Fallback layout for a form with no replica template: the pack's own fields, split into
 * the company block every e-form opens with and the particulars of the filing itself.
 *
 * Every pack field appears exactly once and nothing is added — the layout is coarse
 * because it follows the pack, not the e-form's own numbering.
 */
export function genericTemplateFor(pack: FilingPack): FormTemplate {
  return {
    formCode: pack.formCode ?? "",
    parts: [
      {
        number: "1",
        title: "Company particulars",
        items: pack.fields.filter((f) => f.key.startsWith("company.")).map(bind)
      },
      {
        number: "2",
        title: "Particulars of the filing",
        items: pack.fields.filter((f) => !f.key.startsWith("company.")).map(bind)
      }
    ],
    coarse: true
  };
}
