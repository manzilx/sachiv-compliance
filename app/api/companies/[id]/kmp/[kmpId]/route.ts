import { ok, notFound, parseBody, serverError } from "@/lib/api-utils";
import { getCompanyContext, getKmp, updateKmp } from "@/lib/repository";
import { kmpPatchSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string; kmpId: string }> }) {
  const parsed = await parseBody(request, kmpPatchSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const { id: companyId, kmpId } = await params;
    const existing = getKmp(kmpId);
    if (!existing || existing.companyId !== companyId) return notFound("No such KMP on this company.");
    const kmp = updateKmp(kmpId, parsed.data);
    return ok({ kmp, context: getCompanyContext(companyId) });
  } catch (error) {
    return serverError(error);
  }
}
