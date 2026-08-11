/**
 * Types for the official-form replica — the paper-style rendering of a filing pack that a
 * Company Secretary reads (and prints) before keying the filing into MCA V3.
 *
 * The repo's hard rule lives in `FormItem`: a template may bind a pack field by key, or
 * declare a labelled blank, and nothing else. There is deliberately no value-bearing
 * variant, so a template cannot inject a date, DIN or amount the pack never supplied. A
 * labelled blank is compliant; a defaulted value is not.
 */

import type { PackAttachment, PackFee, PackSignatory } from "@/lib/filing-packs/types";

export interface FormTemplate {
  formCode: string;
  parts: FormPart[];
  /** True where the layout follows the statutory structure rather than the e-form's own numbering. */
  coarse: boolean;
}

export interface FormPart {
  number: string;
  title: string;
  items: FormItem[];
}

export type FormItem =
  | { kind: "field"; fieldKey: string; label?: string }
  | { kind: "blank"; label: string; note?: string };

export interface OfficialFormLine {
  number: string;
  label: string;
  value: string | null;
  flagged: boolean;
  source: string;
}

export interface OfficialFormDocument {
  formCode: string | null;
  formName: string | null;
  pursuantTo: string;
  company: { cin: string; name: string; id: string };
  status: "ready" | "needs-input";
  dueDate: string;
  dueDateBasis: string;
  parts: { number: string; title: string; lines: OfficialFormLine[] }[];
  /** Gaps Sachiv should hold but doesn't — actionable inside the app before filing. */
  missing: string[];
  /** Particulars completed only on the MCA portal or from source documents — blanks by design, never a data gap. */
  portalOnly: string[];
  fee: PackFee;
  signatories: PackSignatory[];
  attachments: PackAttachment[];
  coarse: boolean;
  asOf: string;
}
