import { advanceFilingJob } from "@/lib/filing-agent/engine";
import { getCompanyContext, getFilingAgentJob, getFilingAgentSettings } from "@/lib/repository";
import { filingAgentAdvanceSchema } from "@/lib/schemas";
import { notFound, ok, parseBody, serverError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; jobId: string }> }
) {
  try {
    const { id, jobId } = await params;
    if (!getCompanyContext(id)) return notFound("No company with that id.");
    const job = getFilingAgentJob(jobId);
    if (!job || job.companyId !== id) return notFound("No job with that id.");
    return ok({ job, settings: getFilingAgentSettings() });
  } catch (error) {
    return serverError(error);
  }
}

/** Advance one step, resume after human pause, or runAll to drain the pipeline. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; jobId: string }> }
) {
  const parsed = await parseBody(request, filingAgentAdvanceSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const { id, jobId } = await params;
    if (!getCompanyContext(id)) return notFound("No company with that id.");
    const existing = getFilingAgentJob(jobId);
    if (!existing || existing.companyId !== id) return notFound("No job with that id.");

    const job = advanceFilingJob(jobId, {
      runAll: parsed.data.runAll,
      force: parsed.data.force
    });
    return ok({
      job,
      settings: getFilingAgentSettings(),
      context: getCompanyContext(id)
    });
  } catch (error) {
    return serverError(error);
  }
}
