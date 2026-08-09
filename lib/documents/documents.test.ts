import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { parseJsonObject } from "@/lib/ai-json";
import { rejectFile, acceptedKind, MAX_UPLOAD_BYTES } from "@/lib/documents/accepted-files";
import { coerceProposal } from "@/lib/documents/classify";
import { extractText } from "@/lib/documents/extract-text";
import type { CompanyContext } from "@/lib/repository";
import type { ObligationStatus } from "@/lib/types";

describe("accepted-files — the one allow-list", () => {
  it("accepts the formats the extractor can actually read", () => {
    for (const name of ["a.pdf", "b.docx", "c.xlsx", "d.csv", "e.txt", "F.PDF"]) {
      expect(rejectFile(name, 1000), name).toBeNull();
      expect(acceptedKind(name), name).not.toBeNull();
    }
  });

  it("rejects .doc with the actionable re-save message", () => {
    expect(rejectFile("resolution.doc", 1000)).toContain("re-save the document as .docx");
  });

  it("rejects unknown extensions and oversize files", () => {
    expect(rejectFile("archive.zip", 1000)).toContain("Unsupported file type");
    expect(rejectFile("big.pdf", MAX_UPLOAD_BYTES + 1)).toContain("limit is 15 MB");
  });
});

describe("parseJsonObject", () => {
  it("parses fenced and preambled JSON", () => {
    expect(parseJsonObject('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseJsonObject('Here is the result: {"a":{"b":2}} hope that helps')).toEqual({ a: { b: 2 } });
  });

  it("returns null for garbage, arrays and non-objects", () => {
    expect(parseJsonObject("no json here")).toBeNull();
    expect(parseJsonObject("[1,2,3]")).toBeNull();
    expect(parseJsonObject('"just a string"')).toBeNull();
    expect(parseJsonObject("{broken")).toBeNull();
  });
});

describe("extractText", () => {
  const dir = mkdtempSync(join(tmpdir(), "sachiv-test-"));

  it("reads a text file and reports no truncation", async () => {
    const path = join(dir, "note.txt");
    writeFileSync(path, "Board resolution passed on 2026-06-01.");
    const result = await extractText(path, "note.txt");
    expect(result.text).toBe("Board resolution passed on 2026-06-01.");
    expect(result.wasTruncated).toBe(false);
    expect(result.lowTextWarning).toBeUndefined();
  });

  it("truncates at 120k characters with an in-band marker", async () => {
    const path = join(dir, "huge.txt");
    writeFileSync(path, "x".repeat(150_000));
    const result = await extractText(path, "huge.txt");
    expect(result.wasTruncated).toBe(true);
    expect(result.text).toContain("[TRUNCATED");
    expect(result.text.length).toBeLessThan(130_000);
  });

  it("throws for a file the allow-list would never have admitted", async () => {
    await expect(extractText(join(dir, "x.zip"), "x.zip")).rejects.toThrow("unsupported");
  });
});

describe("coerceProposal — the trust rules", () => {
  const openObligation = { id: "co-1:annual:aoc-4:2025-03-31", state: "overdue" } as ObligationStatus;
  const closedObligation = { id: "co-1:annual:mgt-7:2025-03-31", state: "completed" } as ObligationStatus;
  const context = { snapshot: { statuses: [openObligation, closedObligation] } } as unknown as CompanyContext;

  it("degrades a filing proposal naming an unknown or closed obligation to none", () => {
    for (const target of ["ghost-id", closedObligation.id]) {
      const proposal = coerceProposal(
        { kind: "mark-filing-filed", obligationId: target, srn: "AA1234567", reason: "" },
        context,
        "SRN AA1234567"
      );
      expect(proposal.kind).toBe("none");
    }
  });

  it("nulls an SRN that does not appear verbatim in the document text", () => {
    const proposal = coerceProposal(
      { kind: "mark-filing-filed", obligationId: openObligation.id, srn: "AA9999999", filedDate: "2026-07-01", reason: "" },
      context,
      "Challan for AOC-4, SRN AA1234567, dated 01/07/2026"
    );
    expect(proposal.kind).toBe("mark-filing-filed");
    if (proposal.kind === "mark-filing-filed") {
      expect(proposal.srn).toBeNull(); // the model hallucinated a number not in the document
      expect(proposal.filedDate).toBe("2026-07-01");
    }
  });

  it("keeps an SRN that is genuinely in the document", () => {
    const proposal = coerceProposal(
      { kind: "mark-filing-filed", obligationId: openObligation.id, srn: "AA1234567", reason: "" },
      context,
      "Acknowledgement — SRN AA1234567"
    );
    if (proposal.kind === "mark-filing-filed") expect(proposal.srn).toBe("AA1234567");
  });

  it("degrades an invented event type to none, and coerces spacing/case on a real one", () => {
    expect(coerceProposal({ kind: "record-event", eventType: "merger-completed", reason: "" }, context, "").kind).toBe("none");
    const coerced = coerceProposal(
      { kind: "record-event", eventType: "Charge Created", eventDate: "2026-05-20", description: "Term loan charge", amountInr: 80000000.4, reason: "" },
      context,
      ""
    );
    expect(coerced.kind).toBe("record-event");
    if (coerced.kind === "record-event") {
      expect(coerced.eventType).toBe("charge-created");
      expect(coerced.amountInr).toBe(80000000);
    }
  });

  it("never invents a date — a malformed date becomes null", () => {
    const proposal = coerceProposal(
      { kind: "record-meeting", meetingType: "board", meetingDate: "around June 2026", attendeeCount: 4, reason: "" },
      context,
      ""
    );
    expect(proposal.kind).toBe("record-meeting");
    if (proposal.kind === "record-meeting") expect(proposal.meetingDate).toBeNull();
  });

  it("unknown kind falls through to none", () => {
    expect(coerceProposal({ kind: "delete-company", reason: "" }, context, "").kind).toBe("none");
    expect(coerceProposal(undefined, context, "").kind).toBe("none");
  });
});
