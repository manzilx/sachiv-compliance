import { db } from "@/lib/db";
import { ok, serverError } from "@/lib/api-utils";

export const dynamic = "force-dynamic";

/** Fly HTTP checks. Opens SQLite so a broken volume fails the check. */
export async function GET() {
  try {
    db.pragma("quick_check");
    return ok({ ok: true });
  } catch (error) {
    return serverError(error);
  }
}
