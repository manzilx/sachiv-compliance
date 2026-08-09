/**
 * Filesystem layout, in one place. A separate module — not part of db.ts — so the
 * directories exist at import time before any route runs, and seeders or scripts can
 * import paths without opening the database.
 *
 * `SACHIV_DATA_DIR` relocates the database and the uploads together; `SACHIV_DB_PATH`
 * still overrides the database file alone for compatibility.
 */

import { mkdirSync } from "node:fs";
import { isAbsolute, join } from "node:path";

const configuredDataDir = process.env.SACHIV_DATA_DIR?.trim() || "./data";
export const dataDir = isAbsolute(configuredDataDir) ? configuredDataDir : join(process.cwd(), configuredDataDir);

export const uploadsDir = join(dataDir, "uploads");

mkdirSync(uploadsDir, { recursive: true });

/**
 * Flat naming: `<rowId>_<sanitised original name>`. The id prefix makes collisions
 * impossible, the sanitiser makes traversal impossible, and the extension survives so
 * the extractor can dispatch on it. The row id is minted BEFORE the write so the path
 * and the row always agree — no two-phase "pending" dance.
 */
export function documentStoragePath(documentId: string, originalName: string): string {
  const sanitised = originalName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120);
  return join(uploadsDir, `${documentId}_${sanitised}`);
}
