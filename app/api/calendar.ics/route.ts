import { todayIso } from "@/lib/companies-act/dates";
import { buildPortfolioIcs } from "@/lib/ics";
import { serverError } from "@/lib/api-utils";
import { getCompanyContext, listCompanies } from "@/lib/repository";

export const dynamic = "force-dynamic";

/** The whole practice as one calendar feed. */
export async function GET() {
  try {
    const asOf = todayIso();
    const entries = listCompanies().map((company) => ({
      company,
      statuses: getCompanyContext(company.id, asOf)!.snapshot.statuses
    }));
    return new Response(buildPortfolioIcs({ entries, asOf }), {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="sachiv-statutory-calendar.ics"`
      }
    });
  } catch (error) {
    return serverError(error);
  }
}
