import { getCompanyContext, recordObligationOutcome } from "@/lib/repository";
import { obligationOutcomeSchema } from "@/lib/schemas";
import { badRequest, notFound, ok, parseBody, serverError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

/** Mark an obligation filed, back to pending, or not applicable. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = await parseBody(request, obligationOutcomeSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const { id } = await params;
    if (!getCompanyContext(id)) return notFound("No company with that id.");

    const filing = recordObligationOutcome({ companyId: id, ...parsed.data });
    if (!filing) return badRequest("That obligation is not in the company's current calendar.");

    return ok({ filing, context: getCompanyContext(id) });
  } catch (error) {
    return serverError(error);
  }
}
