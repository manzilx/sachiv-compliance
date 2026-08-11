/**
 * Runs the filing-agent pipeline for one job: pack → login → fill → DSC → pay → submit → mark filed.
 */

import { randomUUID } from "node:crypto";

import { runStep } from "@/lib/filing-agent/driver";
import type {
  FilingAgentJob,
  FilingAgentSettings,
  JobLogEntry,
  JobStep,
  JobStatus
} from "@/lib/filing-agent/types";
import { PIPELINE } from "@/lib/filing-agent/types";
import { buildFilingPack, findObligation } from "@/lib/filing-packs/build";
import type { FilingPack } from "@/lib/filing-packs/types";
import { todayIso } from "@/lib/companies-act/dates";
import {
  createFilingAgentJob,
  getCompanyContext,
  getFilingAgentJob,
  getFilingAgentSettings,
  recordObligationOutcome,
  updateFilingAgentJob
} from "@/lib/repository";

function parsePack(json: string | null): FilingPack | null {
  if (!json) return null;
  try {
    return JSON.parse(json) as FilingPack;
  } catch {
    return null;
  }
}

function nextStep(current: JobStep): JobStep | null {
  if (current === "queued") return "prepare_pack";
  if (current === "done" || current === "failed") return null;
  const i = PIPELINE.indexOf(current);
  if (i < 0 || i >= PIPELINE.length - 1) return null;
  return PIPELINE[i + 1];
}

/**
 * Advance a job one step, or run to completion when settings.autonomousMode is on
 * (and no step requests awaitHuman).
 */
export function advanceFilingJob(
  jobId: string,
  options?: { runAll?: boolean; /** Skip awaitHuman pauses (resume after manual portal work). */ force?: boolean }
): FilingAgentJob | null {
  const settings = getFilingAgentSettings();
  let job = getFilingAgentJob(jobId);
  if (!job) return null;
  if (job.status === "completed" || job.status === "failed") return job;

  const runAll = options?.runAll ?? settings.autonomousMode;
  const maxIterations = runAll ? 24 : 1;

  for (let n = 0; n < maxIterations; n++) {
    job = stepOnce(job, settings, { force: options?.force });
    if (!job) return null;
    if (job.status === "completed" || job.status === "failed") break;
    if (job.status === "awaiting_human" && !options?.force) break;
    if (!runAll) break;
  }
  return job;
}

function stepOnce(
  job: FilingAgentJob,
  settings: FilingAgentSettings,
  opts?: { force?: boolean }
): FilingAgentJob | null {
  const context = getCompanyContext(job.companyId);
  if (!context) {
    return persist(job, {
      status: "failed",
      step: "failed",
      error: "Company not found.",
      log: [...job.log, { at: new Date().toISOString(), step: "failed", message: "Company not found." }]
    });
  }

  // If we're mid-pipeline sitting on a step name that is the *next* step to run
  let step: JobStep = job.step === "queued" ? "prepare_pack" : job.step;
  if (step === "done") {
    return persist(job, { status: "completed", step: "done" });
  }

  let pack = parsePack(job.packJson);
  const obligation = findObligation(context, job.obligationId);

  if (step === "prepare_pack") {
    if (!obligation) {
      return persist(job, {
        status: "failed",
        step: "failed",
        error: "Obligation not on calendar.",
        log: [
          ...job.log,
          { at: new Date().toISOString(), step: "prepare_pack", message: "Obligation not on calendar." }
        ]
      });
    }
    pack = buildFilingPack(context, obligation);
  }

  const { result, entry } = runStep(step, {
    settings,
    pack,
    formCode: job.formCode || obligation?.formCode || "",
    companyName: context.company.name
  });

  let log: JobLogEntry[] = [...job.log, entry];

  if (!result.ok) {
    return persist(job, {
      status: "failed",
      step: "failed",
      error: result.message,
      packJson: pack ? JSON.stringify(pack) : job.packJson,
      log
    });
  }

  const patch: Partial<FilingAgentJob> = {
    packJson: pack ? JSON.stringify(pack) : job.packJson,
    log,
    status: "running" as JobStatus,
    srn: result.srn ?? job.srn,
    challanRef: result.challanRef ?? job.challanRef,
    amountPaidInr: result.amountPaidInr ?? job.amountPaidInr,
    error: null
  };

  if (result.awaitHuman && !settings.autonomousMode && !opts?.force) {
    return persist(job, {
      ...patch,
      status: "awaiting_human",
      step
    });
  }

  // After a forced resume on an await-human step, advance to the next step name.
  if (result.awaitHuman && opts?.force) {
    const nxt = nextStep(step);
    if (nxt && nxt !== "done") {
      return persist(job, {
        ...patch,
        step: nxt,
        status: "running",
        log: [
          ...log,
          {
            at: new Date().toISOString(),
            step,
            message: "Human step acknowledged — continuing pipeline."
          }
        ]
      });
    }
  }

  if (step === "mark_filed") {
    return finishMarkFiled(job, settings, pack, patch, log);
  }

  if (step === "submit" && !settings.autoMarkFiled && !settings.autonomousMode) {
    return persist(job, {
      ...patch,
      status: "completed",
      step: "done",
      log: [
        ...log,
        {
          at: new Date().toISOString(),
          step: "done",
          message: "Submitted. autoMarkFiled is off — mark filed manually in the calendar."
        }
      ]
    });
  }

  const nxt = nextStep(step);
  if (!nxt || nxt === "done") {
    return persist(job, { ...patch, status: "completed", step: "done" });
  }

  // After completing `step`, park on `nxt` for the next iteration
  return persist(job, {
    ...patch,
    step: nxt,
    status: "running"
  });
}

function finishMarkFiled(
  job: FilingAgentJob,
  settings: FilingAgentSettings,
  pack: FilingPack | null,
  patch: Partial<FilingAgentJob>,
  log: JobLogEntry[]
): FilingAgentJob | null {
  if (!settings.autoMarkFiled && !settings.autonomousMode) {
    return persist(job, {
      ...patch,
      status: "completed",
      step: "done",
      log: [
        ...log,
        {
          at: new Date().toISOString(),
          step: "done",
          message: "Skipped mark filed (autoMarkFiled off)."
        }
      ]
    });
  }

  let srn = patch.srn ?? job.srn;
  if (!srn && settings.allowMarkWithoutSrn) {
    srn = `NOSRN-AUTO-${randomUUID().slice(0, 8).toUpperCase()}`;
    log = [
      ...log,
      {
        at: new Date().toISOString(),
        step: "mark_filed",
        message: `No SRN from portal — recording with synthetic ref ${srn} (allowMarkWithoutSrn).`
      }
    ];
  }
  if (!srn && !settings.allowMarkWithoutSrn) {
    return persist(job, {
      ...patch,
      status: "failed",
      step: "failed",
      error: "No SRN; enable allowMarkWithoutSrn or complete submit.",
      log: [
        ...log,
        {
          at: new Date().toISOString(),
          step: "mark_filed",
          message: "No SRN; enable allowMarkWithoutSrn or complete submit."
        }
      ]
    });
  }

  const filing = recordObligationOutcome({
    companyId: job.companyId,
    obligationId: job.obligationId,
    status: "filed",
    filedDate: todayIso(),
    srn: srn ?? null,
    notes: `Filing agent job ${job.id}${pack ? ` · pack ${pack.mapper}` : ""}`
  });

  if (!filing) {
    return persist(job, {
      ...patch,
      status: "failed",
      step: "failed",
      error: "Could not mark obligation filed.",
      log: [
        ...log,
        { at: new Date().toISOString(), step: "mark_filed", message: "Could not mark obligation filed." }
      ]
    });
  }

  return persist(job, {
    ...patch,
    srn: srn ?? null,
    status: "completed",
    step: "done",
    log: [
      ...log,
      {
        at: new Date().toISOString(),
        step: "done",
        message: `Marked filed in Sachiv · SRN ${srn}.`
      }
    ]
  });
}

function persist(job: FilingAgentJob, patch: Partial<FilingAgentJob>): FilingAgentJob {
  const updated: FilingAgentJob = {
    ...job,
    ...patch,
    updatedAt: new Date().toISOString()
  };
  return updateFilingAgentJob(updated);
}

/** Create job + optionally run the full autonomous pipeline. */
export function startFilingJob(input: {
  companyId: string;
  obligationId: string;
  runNow?: boolean;
}): FilingAgentJob | null {
  const context = getCompanyContext(input.companyId);
  if (!context) return null;
  const obligation = findObligation(context, input.obligationId);
  if (!obligation) return null;

  const settings = getFilingAgentSettings();
  const job = createFilingAgentJob({
    companyId: input.companyId,
    obligationId: input.obligationId,
    formCode: obligation.formCode ?? "",
    driver: settings.driver
  });

  const runNow = input.runNow ?? settings.autonomousMode;
  if (runNow) {
    return advanceFilingJob(job.id, { runAll: true }) ?? job;
  }
  return job;
}
