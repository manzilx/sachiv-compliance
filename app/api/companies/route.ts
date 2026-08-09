import { createCompany, getPortfolio } from "@/lib/repository";
import { companyInputSchema } from "@/lib/schemas";
import { ok, parseBody, serverError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return ok({ companies: getPortfolio() });
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(request: Request) {
  const parsed = await parseBody(request, companyInputSchema);
  if ("response" in parsed) return parsed.response;
  try {
    return ok({ company: createCompany(parsed.data) });
  } catch (error) {
    return serverError(error);
  }
}
