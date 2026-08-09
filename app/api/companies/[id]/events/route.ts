import { createEvent, getCompanyContext } from "@/lib/repository";
import { eventInputSchema } from "@/lib/schemas";
import { notFound, ok, parseBody, serverError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

/**
 * Recording an event immediately raises its filings — the response carries the recomputed
 * context so the UI can show the new due dates without a second round trip.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = await parseBody(request, eventInputSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const { id } = await params;
    if (!getCompanyContext(id)) return notFound("No company with that id.");
    const event = createEvent({ companyId: id, ...parsed.data });
    return ok({ event, context: getCompanyContext(id) });
  } catch (error) {
    return serverError(error);
  }
}
