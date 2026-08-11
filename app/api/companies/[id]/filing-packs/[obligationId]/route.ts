import { buildFilingPack, findObligation } from "@/lib/filing-packs/build";
import { packToMarkdown } from "@/lib/filing-packs/export";
import { buildOfficialForm, officialFormToHtml } from "@/lib/filing-packs/forms/render";
import { getCompanyContext } from "@/lib/repository";
import { notFound, serverError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

/** Deterministic filing pack for one obligation — prepare only, never submits to MCA. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string; obligationId: string }> }
) {
  try {
    const { id, obligationId } = await params;
    const context = getCompanyContext(id);
    if (!context) return notFound("No company with that id.");

    const obligation = findObligation(context, obligationId);
    if (!obligation) return notFound("No obligation with that id on this company.");

    const pack = buildFilingPack(context, obligation);
    const url = new URL(request.url);
    if (url.searchParams.get("format") === "markdown") {
      return new Response(packToMarkdown(pack), {
        headers: {
          "Content-Type": "text/markdown; charset=utf-8",
          "Cache-Control": "no-store",
          "Content-Disposition": `attachment; filename="${pack.formCode ?? "pack"}-${obligationId.slice(0, 12)}.md"`
        }
      });
    }
    if (url.searchParams.get("format") === "html") {
      const doc = buildOfficialForm(pack);
      return new Response(officialFormToHtml([doc], { title: `${pack.formCode ?? "Form"} — ${context.company.name}` }), {
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
      });
    }

    return Response.json({ pack });
  } catch (error) {
    return serverError(error);
  }
}
