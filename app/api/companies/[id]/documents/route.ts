import { writeFile } from "node:fs/promises";

import { ok, notFound, serverError } from "@/lib/api-utils";
import { rejectFile } from "@/lib/documents/accepted-files";
import { classifyDocument } from "@/lib/documents/classify";
import { extractText } from "@/lib/documents/extract-text";
import { getCompanyContext, insertDocument, listDocuments, newDocumentId } from "@/lib/repository";
import { documentStoragePath } from "@/lib/storage-paths";

export const dynamic = "force-dynamic";

/** Content problems are the uploader's to fix, so they are 422, never 500. */
const unprocessable = (error: string) => Response.json({ error }, { status: 422 });

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    if (!getCompanyContext(id)) return notFound("No company with that id.");
    return ok({ documents: listDocuments(id) });
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id: companyId } = await params;
    const context = getCompanyContext(companyId);
    if (!context) return notFound("No company with that id.");

    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) return unprocessable("Send multipart form data with a 'file' field.");

    /* Validate BEFORE writing a single byte — a rejected file leaves nothing behind. */
    const rejection = rejectFile(file.name, file.size);
    if (rejection) return unprocessable(rejection);

    const obligationId = String(form?.get("obligationId") ?? "") || null;
    if (obligationId && !context.snapshot.statuses.some((s) => s.id === obligationId)) {
      return unprocessable("The obligation to attach to is not in this company's calendar.");
    }
    const eventId = String(form?.get("eventId") ?? "") || null;
    if (eventId && !context.events.some((e) => e.id === eventId)) {
      return unprocessable("The event to attach to is not on this company's file.");
    }

    /* Row id minted before the write, so the path and the row always agree. */
    const documentId = newDocumentId();
    const storagePath = documentStoragePath(documentId, file.name);
    await writeFile(storagePath, Buffer.from(await file.arrayBuffer()));

    /* Extraction failure is a warning on a stored document, not a failed upload. */
    let extractedText = "";
    let extractionWarning: string | null = null;
    try {
      const extraction = await extractText(storagePath, file.name);
      extractedText = extraction.text;
      extractionWarning = extraction.lowTextWarning ?? null;
    } catch (error) {
      extractionWarning = `The file is stored, but its text could not be read: ${
        error instanceof Error ? error.message : "unknown extraction error"
      }`;
    }

    /* Best-effort classification — no key or a bad response stores the document as "other". */
    const classification = await classifyDocument(context, { originalName: file.name, extractedText });

    const document = insertDocument({
      id: documentId,
      companyId,
      obligationId,
      eventId,
      originalName: file.name,
      mimeType: file.type,
      storagePath,
      sizeBytes: file.size,
      documentType: classification?.documentType ?? "other",
      status: classification ? "classified" : "stored",
      extractedText,
      extractionWarning,
      classification
    });

    return ok({ document, context: getCompanyContext(companyId) });
  } catch (error) {
    return serverError(error);
  }
}
