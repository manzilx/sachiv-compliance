import { runAdvisor } from "@/lib/ai/advisor";
import { getCompanyContext } from "@/lib/repository";
import { advisorSchema } from "@/lib/schemas";
import { notFound, ok, parseBody, serverError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const parsed = await parseBody(request, advisorSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const context = getCompanyContext(parsed.data.companyId);
    if (!context) return notFound("No company with that id.");
    return ok(await runAdvisor({ context, question: parsed.data.question }));
  } catch (error) {
    return serverError(error);
  }
}
