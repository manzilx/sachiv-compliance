import { getPlaybook } from "@/lib/companies-act/playbook";
import { ok, badRequest, notFound, parseBody, serverError } from "@/lib/api-utils";
import { getCompanyContext, togglePlaybookStep } from "@/lib/repository";
import { playbookStepSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** Tick or untick one method step of an obligation's playbook. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = await parseBody(request, playbookStepSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const { id: companyId } = await params;
    const context = getCompanyContext(companyId);
    if (!context) return notFound("No company with that id.");

    const obligation = context.snapshot.statuses.find((s) => s.id === parsed.data.obligationId);
    if (!obligation) return badRequest("That obligation is not in this company's calendar.");
    const playbook = getPlaybook(obligation.guidanceKey);
    if (!playbook) return badRequest("That obligation has no playbook to track.");
    if (parsed.data.stepIndex >= playbook.steps.length) {
      return badRequest(`The ${playbook.key} playbook has ${playbook.steps.length} steps; step ${parsed.data.stepIndex + 1} does not exist.`);
    }

    togglePlaybookStep({ companyId, ...parsed.data });
    return ok({ context: getCompanyContext(companyId) });
  } catch (error) {
    return serverError(error);
  }
}
