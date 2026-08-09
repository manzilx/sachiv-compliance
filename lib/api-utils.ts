import { NextResponse } from "next/server";
import type { ZodType } from "zod";

export function ok<T>(data: T) {
  return NextResponse.json(data);
}

export function badRequest(message: string, detail?: unknown) {
  return NextResponse.json({ error: message, detail }, { status: 400 });
}

export function notFound(message = "Not found") {
  return NextResponse.json({ error: message }, { status: 404 });
}

export function serverError(error: unknown) {
  const message = error instanceof Error ? error.message : "Unexpected error";
  return NextResponse.json({ error: message }, { status: 500 });
}

/** Parse and validate a JSON body, returning either the value or a 400 response. */
export async function parseBody<T>(request: Request, schema: ZodType<T>): Promise<{ data: T } | { response: Response }> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return { response: badRequest("Request body must be valid JSON.") };
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    return { response: badRequest("Request body failed validation.", result.error.issues) };
  }
  return { data: result.data };
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string): boolean {
  return ISO_DATE.test(value);
}
