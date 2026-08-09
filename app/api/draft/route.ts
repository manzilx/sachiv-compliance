import { runDraftStream } from "@/lib/ai/drafting";
import { getCompanyContext } from "@/lib/repository";
import { draftSchema } from "@/lib/schemas";
import { notFound, parseBody, serverError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";
// A full secretarial document is a long generation — measured at ~100s on DeepSeek.
// The AI layer bounds itself at 150s and falls back to the template, so this is the outer edge.
export const maxDuration = 180;

/**
 * Streams the document as plain text chunks; the mode and provider ride in headers so the
 * client can label the output before the first token arrives. Errors before the stream
 * starts are ordinary JSON so the client's error path stays unchanged.
 */
export async function POST(request: Request) {
  const parsed = await parseBody(request, draftSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const { companyId, ...rest } = parsed.data;
    const context = getCompanyContext(companyId);
    if (!context) return notFound("No company with that id.");

    const draft = await runDraftStream({ context, ...rest });
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          // Flush the headers immediately: the model spends its first stretch reasoning
          // before any document token arrives, and without a first byte the response —
          // headers, mode label and all — sits unsent. A leading newline is invisible to
          // the markdown renderer and trimmed by the client.
          controller.enqueue(encoder.encode("\n"));
          for await (const chunk of draft.chunks) {
            controller.enqueue(encoder.encode(chunk));
          }
        } finally {
          controller.close();
        }
      }
    });

    return new Response(body, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Draft-Mode": draft.mode,
        "X-Draft-Provider": draft.provider
      }
    });
  } catch (error) {
    return serverError(error);
  }
}
