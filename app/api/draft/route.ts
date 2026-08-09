import { runDraft } from "@/lib/ai/drafting";
import { getCompanyContext } from "@/lib/repository";
import { draftSchema } from "@/lib/schemas";
import { notFound, ok, parseBody, serverError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";
// A full secretarial document is a long generation — measured at ~100s on DeepSeek.
// The AI layer bounds itself at 150s and falls back to the template, so this is the outer edge.
export const maxDuration = 180;

export async function POST(request: Request) {
  const parsed = await parseBody(request, draftSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const { companyId, ...rest } = parsed.data;
    const context = getCompanyContext(companyId);
    if (!context) return notFound("No company with that id.");
    return ok(await runDraft({ context, ...rest }));
  } catch (error) {
    return serverError(error);
  }
}
