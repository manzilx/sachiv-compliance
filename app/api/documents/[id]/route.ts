import { unlink } from "node:fs/promises";

import { z } from "zod";

import { ok, notFound, parseBody, serverError } from "@/lib/api-utils";
import { attachDocument, deleteDocument, getCompanyContext, getDocument } from "@/lib/repository";

export const dynamic = "force-dynamic";

const attachSchema = z.object({
  obligationId: z.string().nullable().optional(),
  eventId: z.string().nullable().optional()
});

/** Attach (or detach) a document to an obligation or event. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const parsed = await parseBody(request, attachSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const { id } = await params;
    const existing = getDocument(id);
    if (!existing) return notFound("No document with that id.");

    if (parsed.data.obligationId) {
      const context = getCompanyContext(existing.companyId);
      if (!context?.snapshot.statuses.some((s) => s.id === parsed.data.obligationId)) {
        return Response.json({ error: "That obligation is not in this company's calendar." }, { status: 422 });
      }
    }

    const document = attachDocument(id, parsed.data);
    return ok({ document, context: getCompanyContext(existing.companyId) });
  } catch (error) {
    return serverError(error);
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const existing = getDocument(id);
    if (!existing) return notFound("No document with that id.");

    const removed = deleteDocument(id);
    if (removed) {
      // The row is authoritative; a file already missing from disk is not an error.
      await unlink(removed.storagePath).catch(() => undefined);
    }
    return ok({ context: getCompanyContext(existing.companyId) });
  } catch (error) {
    return serverError(error);
  }
}
