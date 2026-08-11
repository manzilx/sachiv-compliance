import type { PackField } from "@/lib/filing-packs/types";

export function field(
  key: string,
  label: string,
  value: string | number | boolean | null | undefined,
  source: string,
  required = true
): PackField {
  const v = value === undefined ? null : value;
  const empty =
    v === null || v === "" || (typeof v === "string" && v.trim() === "");
  return {
    key,
    label,
    value: empty ? null : v,
    source,
    required,
    missing: required && empty
  };
}

export function finalizeFields(fields: PackField[]): {
  fields: PackField[];
  missingFields: string[];
  status: "ready" | "needs-input";
} {
  const missingFields = fields.filter((f) => f.missing).map((f) => f.label);
  return {
    fields,
    missingFields,
    status: missingFields.length ? "needs-input" : "ready"
  };
}
