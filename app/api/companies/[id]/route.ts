import { getCompanyContext, updateCompany } from "@/lib/repository";
import { companyPatchSchema } from "@/lib/schemas";
import { notFound, ok, parseBody, serverError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const context = getCompanyContext(id);
    if (!context) return notFound("No company with that id.");
    return ok(context);
  } catch (error) {
    return serverError(error);
  }
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = await parseBody(request, companyPatchSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const { id } = await params;
    const company = updateCompany(id, parsed.data);
    if (!company) return notFound("No company with that id.");
    // Return the recomputed context — a change in turnover can flip several applicability tests at once.
    return ok(getCompanyContext(id));
  } catch (error) {
    return serverError(error);
  }
}
