import { getFilingAgentSettings, updateFilingAgentSettings } from "@/lib/repository";
import { filingAgentSettingsSchema } from "@/lib/schemas";
import { ok, parseBody, serverError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return ok({ settings: getFilingAgentSettings() });
  } catch (error) {
    return serverError(error);
  }
}

export async function PATCH(request: Request) {
  const parsed = await parseBody(request, filingAgentSettingsSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const settings = updateFilingAgentSettings(parsed.data);
    return ok({ settings });
  } catch (error) {
    return serverError(error);
  }
}
