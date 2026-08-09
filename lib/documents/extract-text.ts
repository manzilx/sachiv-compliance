/**
 * Text extraction, dispatched on the file's extension via the shared allow-list.
 *
 * Extraction failure is a WARNING, not an error: the upload has already been accepted and
 * the evidence value of the file does not depend on us being able to read it. The one
 * heuristic worth its weight: a large PDF yielding almost no text is almost certainly a
 * scan, and saying so beats a silent empty extraction.
 */

import { readFile } from "node:fs/promises";

import * as XLSX from "xlsx";

import { acceptedKind } from "@/lib/documents/accepted-files";

/** Beyond this the tail is dropped, with an in-band marker so the model can see the cut. */
const MAX_TEXT_CHARS = 120_000;
const TRUNCATION_MARKER = "\n\n[TRUNCATED — the document continues beyond this point but was cut at 120,000 characters]";

/** A PDF this big yielding this little text is almost certainly scanned images. */
const SCAN_SIZE_BYTES = 50_000;
const SCAN_TEXT_CHARS = 500;

const XLSX_MAX_ROWS_PER_SHEET = 500;

export interface ExtractionResult {
  text: string;
  /** Set when the file stored fine but its content deserves a caveat. */
  lowTextWarning?: string;
  wasTruncated: boolean;
}

function truncate(text: string): { text: string; wasTruncated: boolean } {
  const trimmed = text.trim();
  if (trimmed.length <= MAX_TEXT_CHARS) return { text: trimmed, wasTruncated: false };
  return { text: trimmed.slice(0, MAX_TEXT_CHARS) + TRUNCATION_MARKER, wasTruncated: true };
}

async function extractPdf(buffer: Buffer): Promise<{ text: string; lowTextWarning?: string }> {
  // pdf-parse v2 API: class instance, and destroy() in a finally — v2 leaks worker handles otherwise.
  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({ data: new Uint8Array(buffer) });
  try {
    const result = await parser.getText();
    const text = result.text ?? "";
    if (buffer.length > SCAN_SIZE_BYTES && text.trim().length < SCAN_TEXT_CHARS) {
      return {
        text,
        lowTextWarning:
          "This PDF is large but yielded almost no text — it is probably a scanned image. The file is stored and attached, but its contents cannot be read or classified without OCR."
      };
    }
    return { text };
  } finally {
    await parser.destroy();
  }
}

async function extractDocx(buffer: Buffer): Promise<string> {
  const mammoth = await import("mammoth");
  const result = await mammoth.extractRawText({ buffer });
  return result.value;
}

function extractSpreadsheet(buffer: Buffer): string {
  const workbook = XLSX.read(buffer, { type: "buffer" });
  const parts: string[] = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, blankrows: false });
    const capped = rows.slice(0, XLSX_MAX_ROWS_PER_SHEET);
    parts.push(
      `# Sheet: ${sheetName}${rows.length > XLSX_MAX_ROWS_PER_SHEET ? ` (first ${XLSX_MAX_ROWS_PER_SHEET} of ${rows.length} rows)` : ""}`,
      ...capped.map((row) => (Array.isArray(row) ? row.join("\t") : String(row)))
    );
  }
  return parts.join("\n");
}

export async function extractText(filePath: string, originalName: string): Promise<ExtractionResult> {
  const kind = acceptedKind(originalName);
  if (!kind) {
    // The allow-list ran before the write, so this is a programmer error, not a user one.
    throw new Error(`extractText called for an unsupported file: ${originalName}`);
  }

  const buffer = await readFile(filePath);

  let raw: { text: string; lowTextWarning?: string };
  switch (kind) {
    case "pdf":
      raw = await extractPdf(buffer);
      break;
    case "docx":
      raw = { text: await extractDocx(buffer) };
      break;
    case "xlsx":
    case "csv":
      raw = { text: kind === "csv" ? buffer.toString("utf-8") : extractSpreadsheet(buffer) };
      break;
    case "txt":
      raw = { text: buffer.toString("utf-8") };
      break;
  }

  const { text, wasTruncated } = truncate(raw.text);
  return { text, lowTextWarning: raw.lowTextWarning, wasTruncated };
}
