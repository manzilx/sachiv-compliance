/**
 * Registry of official-form replica templates.
 *
 * Data, not logic — like FORM_CATALOGUE, and fail-fast in the same way: two templates
 * claiming one form code is a programming error, so it throws at module load rather than
 * letting one silently shadow the other.
 */

import { ANNUAL_TEMPLATES } from "@/lib/filing-packs/forms/templates/annual";
import { EVENT_TEMPLATES } from "@/lib/filing-packs/forms/templates/event";
import type { FormTemplate } from "@/lib/filing-packs/forms/types";

function buildRegistry(templates: FormTemplate[]): Record<string, FormTemplate> {
  const registry: Record<string, FormTemplate> = {};
  for (const template of templates) {
    const code = template.formCode.toUpperCase();
    if (registry[code]) {
      throw new Error(`Duplicate form template "${template.formCode}". One template per e-form.`);
    }
    registry[code] = template;
  }
  return registry;
}

const TEMPLATE_REGISTRY = buildRegistry([...ANNUAL_TEMPLATES, ...EVENT_TEMPLATES]);

/** Form codes reach here already uppercased by the pack builder; normalise anyway. */
export function getFormTemplate(code: string | null): FormTemplate | null {
  if (!code) return null;
  return TEMPLATE_REGISTRY[code.toUpperCase()] ?? null;
}
