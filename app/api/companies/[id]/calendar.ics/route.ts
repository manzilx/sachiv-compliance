import { todayIso } from "@/lib/companies-act/dates";
import { buildCalendarIcs } from "@/lib/ics";
import { notFound, serverError } from "@/lib/api-utils";
import { getCompanyContext } from "@/lib/repository";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const context = getCompanyContext(id);
    if (!context) return notFound("No company with that id.");

    const ics = buildCalendarIcs({ company: context.company, statuses: context.snapshot.statuses, asOf: todayIso() });
    const safeName = context.company.name.replace(/[^a-zA-Z0-9 _-]/g, "").replace(/\s+/g, "-").toLowerCase();
    return new Response(ics, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeName}-statutory-calendar.ics"`
      }
    });
  } catch (error) {
    return serverError(error);
  }
}
