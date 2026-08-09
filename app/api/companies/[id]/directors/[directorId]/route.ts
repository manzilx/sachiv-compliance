import { ok, notFound, parseBody, serverError } from "@/lib/api-utils";
import { getCompanyContext, getDirector, updateDirector } from "@/lib/repository";
import { directorPatchSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string; directorId: string }> }) {
  const parsed = await parseBody(request, directorPatchSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const { id: companyId, directorId } = await params;
    const existing = getDirector(directorId);
    if (!existing || existing.companyId !== companyId) return notFound("No such director on this company.");
    const director = updateDirector(directorId, parsed.data);
    return ok({ director, context: getCompanyContext(companyId) });
  } catch (error) {
    return serverError(error);
  }
}
