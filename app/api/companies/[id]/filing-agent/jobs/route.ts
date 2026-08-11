import { startFilingJob } from "@/lib/filing-agent/engine";
import { getCompanyContext, getFilingAgentSettings, listFilingAgentJobs } from "@/lib/repository";
import { filingAgentStartSchema } from "@/lib/schemas";
import { badRequest, notFound, ok, parseBody, serverError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    if (!getCompanyContext(id)) return notFound("No company with that id.");
    const url = new URL(request.url);
    const obligationId = url.searchParams.get("obligationId") ?? undefined;
    return ok({
      jobs: listFilingAgentJobs(id, obligationId),
      settings: getFilingAgentSettings()
    });
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = await parseBody(request, filingAgentStartSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const { id } = await params;
    if (!getCompanyContext(id)) return notFound("No company with that id.");

    const job = startFilingJob({
      companyId: id,
      obligationId: parsed.data.obligationId,
      runNow: parsed.data.runNow
    });
    if (!job) return badRequest("Could not start a filing job for that obligation.");

    return ok({
      job,
      settings: getFilingAgentSettings(),
      context: getCompanyContext(id)
    });
  } catch (error) {
    return serverError(error);
  }
}
