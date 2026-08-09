import { ok, notFound, parseBody, serverError } from "@/lib/api-utils";
import { createDirector, getCompanyContext } from "@/lib/repository";
import { directorInputSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = await parseBody(request, directorInputSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const { id: companyId } = await params;
    if (!getCompanyContext(companyId)) return notFound("No company with that id.");
    const director = createDirector({ ...parsed.data, companyId, cessationDate: null });
    // The recomputed context — a new director can move the s.149(3) and composition findings.
    return ok({ director, context: getCompanyContext(companyId) });
  } catch (error) {
    return serverError(error);
  }
}
