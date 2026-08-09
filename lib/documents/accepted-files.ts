/**
 * THE allow-list — one, not two. The claims app ended up with a storage allow-list that
 * promised formats its extractor rejected; here the same table drives client-side
 * validation, server-side validation and extractor dispatch, so they cannot drift.
 *
 * Client-safe: no server imports.
 */

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export type AcceptedKind = "pdf" | "docx" | "xlsx" | "csv" | "txt";

const BY_EXTENSION: Record<string, AcceptedKind> = {
  ".pdf": "pdf",
  ".docx": "docx",
  ".xlsx": "xlsx",
  ".xls": "xlsx",
  ".csv": "csv",
  ".txt": "txt"
};

/** The value for an <input accept="...">. */
export const ACCEPT_ATTRIBUTE = Object.keys(BY_EXTENSION).join(",");

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot).toLowerCase();
}

/**
 * Null when the file is acceptable; otherwise the message to show. `.doc` gets its own
 * actionable message rather than a generic rejection.
 */
export function rejectFile(name: string, sizeBytes: number): string | null {
  const extension = extensionOf(name);
  if (extension === ".doc") {
    return "Legacy .doc files cannot be read — re-save the document as .docx in Word and upload that.";
  }
  if (!BY_EXTENSION[extension]) {
    return `Unsupported file type "${extension || "none"}". Accepted: ${Object.keys(BY_EXTENSION).join(", ")}.`;
  }
  if (sizeBytes > MAX_UPLOAD_BYTES) {
    return `File is ${(sizeBytes / (1024 * 1024)).toFixed(1)} MB — the limit is ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB.`;
  }
  return null;
}

export function acceptedKind(name: string): AcceptedKind | null {
  return BY_EXTENSION[extensionOf(name)] ?? null;
}
