/** Filing agent — automated prep → (simulated) MCA portal → mark filed. */

export type FilingDriver = "simulation" | "manual";

export type JobStep =
  | "queued"
  | "prepare_pack"
  | "mca_login"
  | "portal_fill"
  | "dsc_sign"
  | "pay_fees"
  | "submit"
  | "mark_filed"
  | "done"
  | "failed";

export type JobStatus = "queued" | "running" | "awaiting_human" | "completed" | "failed";

export interface FilingAgentSettings {
  autonomousMode: boolean;
  driver: FilingDriver;
  /** When true, mark obligation filed after SRN (or without SRN if allowMarkWithoutSrn). */
  autoMarkFiled: boolean;
  allowMarkWithoutSrn: boolean;
  autoPay: boolean;
  autoDsc: boolean;
  /** MCA Business User id for the driver (simulation accepts any non-empty when autonomous). */
  mcaLoginId: string;
  /** Opaque session material for drivers — not a DSC private key. */
  mcaSessionToken: string;
  updatedAt: string;
}

export interface JobLogEntry {
  at: string;
  step: JobStep;
  message: string;
  detail?: string;
}

export interface FilingAgentJob {
  id: string;
  companyId: string;
  obligationId: string;
  formCode: string;
  status: JobStatus;
  step: JobStep;
  driver: FilingDriver;
  packJson: string | null;
  srn: string | null;
  challanRef: string | null;
  amountPaidInr: number | null;
  error: string | null;
  log: JobLogEntry[];
  createdAt: string;
  updatedAt: string;
}

/** Ordered pipeline (after queued). */
export const PIPELINE: JobStep[] = [
  "prepare_pack",
  "mca_login",
  "portal_fill",
  "dsc_sign",
  "pay_fees",
  "submit",
  "mark_filed",
  "done"
];
