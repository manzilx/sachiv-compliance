/**
 * Portal drivers.
 *
 * `simulation` — full auto-login → fill → DSC → pay → SRN without touching MCA.
 * `manual` — pauses for human unless autonomousMode forces simulated completion.
 *
 * No DSC private keys are stored or used. Real MCA browser automation is not shipped;
 * plug a custom driver later behind the same interface.
 */

import type { FilingAgentSettings, JobLogEntry, JobStep } from "@/lib/filing-agent/types";
import type { FilingPack } from "@/lib/filing-packs/types";

export interface StepResult {
  ok: boolean;
  message: string;
  detail?: string;
  srn?: string;
  challanRef?: string;
  amountPaidInr?: number;
  /** When true, job should wait for human action before continuing. */
  awaitHuman?: boolean;
}

function now() {
  return new Date().toISOString();
}

function log(step: JobStep, message: string, detail?: string): JobLogEntry {
  return { at: now(), step, message, detail };
}

export function runStep(
  step: JobStep,
  input: {
    settings: FilingAgentSettings;
    pack: FilingPack | null;
    formCode: string;
    companyName: string;
  }
): { result: StepResult; entry: JobLogEntry } {
  const { settings, pack, formCode, companyName } = input;
  const sim = settings.driver === "simulation" || settings.autonomousMode;

  switch (step) {
    case "prepare_pack": {
      if (!pack) {
        const result = { ok: false, message: "No filing pack available." };
        return { result, entry: log(step, result.message) };
      }
      const result: StepResult = {
        ok: true,
        message: `Pack ready (${pack.mapper}) — ${pack.fields.length} fields, status ${pack.status}.`
      };
      return { result, entry: log(step, result.message) };
    }

    case "mca_login": {
      if (!sim) {
        const result: StepResult = {
          ok: true,
          awaitHuman: true,
          message: "Manual driver: log in to MCA V3, then resume the job."
        };
        return { result, entry: log(step, result.message) };
      }
      const login = settings.mcaLoginId.trim() || "sim-user@sachiv.local";
      const token = settings.mcaSessionToken.trim() || `sim-session-${Date.now().toString(36)}`;
      const result: StepResult = {
        ok: true,
        message: `MCA session established (simulation) as ${login}.`,
        detail: `session=${token.slice(0, 24)}…`
      };
      return { result, entry: log(step, result.message, result.detail) };
    }

    case "portal_fill": {
      if (!sim) {
        const result: StepResult = {
          ok: true,
          awaitHuman: true,
          message: "Manual driver: paste pack fields into the MCA form, then resume."
        };
        return { result, entry: log(step, result.message) };
      }
      const filled = pack?.fields.filter((f) => !f.missing).length ?? 0;
      const missing = pack?.missingFields.length ?? 0;
      const result: StepResult = {
        ok: true,
        message: `Portal bot filled ${filled} fields on ${formCode || "form"} for ${companyName} (simulation).`,
        detail: missing ? `${missing} missing fields left blank` : "all required pack fields present"
      };
      return { result, entry: log(step, result.message, result.detail) };
    }

    case "dsc_sign": {
      if (!settings.autoDsc && !settings.autonomousMode) {
        const result: StepResult = {
          ok: true,
          awaitHuman: true,
          message: "Awaiting Class 3 DSC on the MCA portal. Resume after signing."
        };
        return { result, entry: log(step, result.message) };
      }
      if (!sim && !settings.autoDsc) {
        const result: StepResult = {
          ok: true,
          awaitHuman: true,
          message: "Manual DSC required."
        };
        return { result, entry: log(step, result.message) };
      }
      const signer = pack?.signatories[0]?.name ?? "authorised signatory";
      const result: StepResult = {
        ok: true,
        message: `DSC applied (simulation) for ${signer}. No private key stored in Sachiv.`
      };
      return { result, entry: log(step, result.message) };
    }

    case "pay_fees": {
      if (!settings.autoPay && !settings.autonomousMode) {
        const result: StepResult = {
          ok: true,
          awaitHuman: true,
          message: "Awaiting fee payment on MCA. Resume after challan."
        };
        return { result, entry: log(step, result.message) };
      }
      const amount =
        (pack?.fee.normalFeeInr ?? 0) + (pack?.fee.additionalFeeInr ?? 0);
      const challan = `CHL-SIM-${Date.now().toString(36).toUpperCase()}`;
      const result: StepResult = {
        ok: true,
        message: `Fees paid (simulation): ₹${amount}.`,
        challanRef: challan,
        amountPaidInr: amount,
        detail: `challan ${challan}`
      };
      return { result, entry: log(step, result.message, result.detail) };
    }

    case "submit": {
      if (!sim) {
        const result: StepResult = {
          ok: true,
          awaitHuman: true,
          message: "Manual submit on MCA, then resume with SRN or enable simulation."
        };
        return { result, entry: log(step, result.message) };
      }
      const srn = `SRN-SIM${Date.now().toString(36).toUpperCase().slice(-9)}`;
      const result: StepResult = {
        ok: true,
        message: `Form submitted to Registrar (simulation).`,
        srn,
        detail: `SRN ${srn}`
      };
      return { result, entry: log(step, result.message, result.detail) };
    }

    case "mark_filed": {
      const result: StepResult = {
        ok: true,
        message: settings.autoMarkFiled
          ? "Will mark obligation filed in Sachiv."
          : "autoMarkFiled is off — skip or mark manually."
      };
      return { result, entry: log(step, result.message) };
    }

    default: {
      const result = { ok: true, message: `Step ${step}` };
      return { result, entry: log(step, result.message) };
    }
  }
}
