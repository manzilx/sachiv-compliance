import { createMeeting, getCompanyContext } from "@/lib/repository";
import { meetingInputSchema } from "@/lib/schemas";
import { notFound, ok, parseBody, serverError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = await parseBody(request, meetingInputSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const { id } = await params;
    if (!getCompanyContext(id)) return notFound("No company with that id.");
    const meeting = createMeeting({ companyId: id, ...parsed.data });
    return ok({ meeting, context: getCompanyContext(id) });
  } catch (error) {
    return serverError(error);
  }
}
