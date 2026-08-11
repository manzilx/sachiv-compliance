import { buildFilingPack } from "@/lib/filing-packs/build";
import { buildOfficialForm, officialFormToHtml } from "@/lib/filing-packs/forms/render";
import { getCompanyContext } from "@/lib/repository";
import { notFound, serverError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

/** Deterministic filing packs for every open e-form on a company's calendar — prepare only, never submits to MCA. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const context = getCompanyContext(id);
    if (!context) return notFound("No company with that id.");

    const open = context.snapshot.statuses
      .filter((s) => s.state !== "completed" && s.state !== "not-applicable" && s.formCode !== null)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.id.localeCompare(b.id));

    const docs = open.map((obligation) => buildOfficialForm(buildFilingPack(context, obligation)));

    const url = new URL(request.url);
    if (url.searchParams.get("format") === "html") {
      const html = docs.length
        ? officialFormToHtml(docs, { title: `Official forms — ${context.company.name}` })
        : emptyStateHtml(context.company.name);
      return new Response(html, {
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
      });
    }

    return Response.json({ documents: docs });
  } catch (error) {
    return serverError(error);
  }
}

/** The renderer needs at least one form; an empty calendar gets a plain page instead. */
function emptyStateHtml(companyName: string): string {
  const escaped = companyName.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return [
    "<!DOCTYPE html>",
    '<html lang="en"><head><meta charset="utf-8" /><title>Official forms</title></head>',
    '<body style="font-family: Georgia, serif; margin: 3rem auto; max-width: 40rem;">',
    `<h1>No open filings</h1>`,
    `<p>${escaped} has no pending e-form obligations on its calendar — every filing is either completed or not applicable.</p>`,
    "</body></html>"
  ].join("\n");
}
