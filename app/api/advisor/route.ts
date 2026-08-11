import { runAdvisorStream } from "@/lib/ai/advisor";
import type { CopilotContext } from "@/lib/ai/copilot-types";
import { getCompanyContext } from "@/lib/repository";
import { advisorSchema } from "@/lib/schemas";
import { notFound, parseBody, serverError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Streams the answer as plain text; mode and provider ride in headers. Same contract as /api/draft. */
export async function POST(request: Request) {
  const parsed = await parseBody(request, advisorSchema);
  if ("response" in parsed) return parsed.response;
  try {
    const context = getCompanyContext(parsed.data.companyId);
    if (!context) return notFound("No company with that id.");

    const advisor = await runAdvisorStream({
      context,
      mode: parsed.data.mode,
      question: parsed.data.question,
      messages: parsed.data.messages,
      selection: parsed.data.context as CopilotContext | undefined
    });
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          // Flush the headers before the model's first token — see /api/draft.
          controller.enqueue(encoder.encode("\n"));
          for await (const chunk of advisor.chunks) {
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
        "X-Advisor-Mode": advisor.mode,
        "X-Advisor-Provider": advisor.provider
      }
    });
  } catch (error) {
    return serverError(error);
  }
}
