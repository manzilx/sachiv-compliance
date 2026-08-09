import { ok, notFound, parseBody, serverError } from "@/lib/api-utils";
import { createKmp, getCompanyContext } from "@/lib/repository";
import { kmpInputSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = await parseBody(request, kmpInputSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const { id: companyId } = await params;
    if (!getCompanyContext(companyId)) return notFound("No company with that id.");
    const kmp = createKmp({ ...parsed.data, companyId, cessationDate: null });
    return ok({ kmp, context: getCompanyContext(companyId) });
  } catch (error) {
    return serverError(error);
  }
}
