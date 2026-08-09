import { getCompanyContext, upsertRegister } from "@/lib/repository";
import { registerInputSchema } from "@/lib/schemas";
import { notFound, ok, parseBody, serverError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = await parseBody(request, registerInputSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const { id } = await params;
    if (!getCompanyContext(id)) return notFound("No company with that id.");
    const register = upsertRegister({ companyId: id, ...parsed.data });
    return ok({ register, context: getCompanyContext(id) });
  } catch (error) {
    return serverError(error);
  }
}
