/**
 * The drafting catalogue, kept in its own module with no server imports so a client
 * component can list the document types without pulling the AI SDK into the browser bundle.
 */

export type DocumentType =
  | "board-meeting-notice"
  | "board-resolution"
  | "agm-notice"
  | "board-minutes"
  | "compliance-status-letter"
  | "condonation-brief";

export const DOCUMENT_TYPES: { value: DocumentType; label: string; hint: string }[] = [
  { value: "board-meeting-notice", label: "Notice of board meeting", hint: "7 days' notice with agenda, s.173(3)" },
  { value: "board-resolution", label: "Board resolution", hint: "Certified true copy format" },
  { value: "agm-notice", label: "Notice of AGM", hint: "21 clear days with ordinary and special business" },
  { value: "board-minutes", label: "Minutes of board meeting", hint: "SS-1 compliant skeleton" },
  { value: "compliance-status-letter", label: "Compliance status letter to the Board", hint: "What is overdue, what it costs" },
  { value: "condonation-brief", label: "Condonation of delay brief", hint: "s.87 / s.460 application background" }
];

export function documentLabel(type: DocumentType): string {
  return DOCUMENT_TYPES.find((d) => d.value === type)?.label ?? type;
}
