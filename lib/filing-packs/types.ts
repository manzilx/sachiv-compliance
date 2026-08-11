/** Filing pack — pre-filled MCA field map for human filing. Never auto-submits. */

export type PackStatus = "ready" | "needs-input";

export interface PackField {
  key: string;
  label: string;
  value: string | number | boolean | null;
  source: string;
  required: boolean;
  missing: boolean;
}

export interface PackSignatory {
  role: string;
  name: string;
  detail?: string;
}

export interface PackAttachment {
  code: string;
  label: string;
  required: boolean;
  status: "on-file" | "generate" | "missing";
  documentId?: string;
  hint?: string;
}

export interface PackFee {
  normalFeeInr: number;
  additionalFeeInr: number;
  companyPenaltyInr: number;
  officerPenaltyInr: number;
  feeBasis: string;
}

export interface FilingPack {
  formCode: string | null;
  obligationId: string;
  title: string;
  status: PackStatus;
  asOf: string;
  company: { cin: string; name: string; id: string };
  fields: PackField[];
  missingFields: string[];
  fee: PackFee;
  signatories: PackSignatory[];
  attachments: PackAttachment[];
  citations: { provision: string; instrument: string }[];
  instructions: string[];
  dueDate: string;
  dueDateBasis: string;
  mapper: string;
}
