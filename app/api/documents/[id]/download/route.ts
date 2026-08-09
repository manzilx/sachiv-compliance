import { readFile } from "node:fs/promises";

import { notFound, serverError } from "@/lib/api-utils";
import { getDocumentStoragePath } from "@/lib/repository";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const stored = getDocumentStoragePath(id);
    if (!stored) return notFound("No document with that id.");

    const bytes = await readFile(stored.storagePath).catch(() => null);
    if (!bytes) return notFound("The stored file is missing from disk.");

    // Header-injection guard: CR, LF and quotes must never reach the filename.
    const safeName = stored.originalName.replace(/[\r\n"]/g, "_");
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": stored.mimeType || "application/octet-stream",
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "Content-Length": String(bytes.length)
      }
    });
  } catch (error) {
    return serverError(error);
  }
}
