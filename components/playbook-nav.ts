import type { JourneyPhaseKey } from "@/lib/companies-act/journey";

export type FileView = "calendar" | "findings" | "applicability" | "meetings" | "board" | "events" | "documents";
export type DeskView = "advisor" | "drafting";
export type ViewId = "today" | JourneyPhaseKey | FileView | DeskView;

export const PHASES: JourneyPhaseKey[] = ["incorporation", "board", "annual", "periodic", "events", "registers"];

export const PHASE_TITLES: Record<JourneyPhaseKey, string> = {
  incorporation: "Incorporation & setup",
  board: "Board governance",
  annual: "Annual cycle",
  periodic: "Periodic returns",
  events: "Event compliance",
  registers: "Registers & records"
};

export const FILE_NAV: { id: FileView; label: string }[] = [
  { id: "calendar", label: "Calendar" },
  { id: "findings", label: "Findings" },
  { id: "applicability", label: "Applicability" },
  { id: "meetings", label: "Meetings" },
  { id: "board", label: "Board & KMP" },
  { id: "events", label: "Events" },
  { id: "documents", label: "Documents" }
];

export const DESK_NAV: { id: DeskView; label: string }[] = [
  { id: "advisor", label: "Advisor" },
  { id: "drafting", label: "Drafting" }
];

const VIEWS = new Set<string>(["today", ...PHASES, ...FILE_NAV.map((i) => i.id), ...DESK_NAV.map((i) => i.id)]);

export function isPhase(view: ViewId): view is JourneyPhaseKey {
  return (PHASES as string[]).includes(view);
}

export function parseView(raw: string | null): ViewId {
  if (raw && VIEWS.has(raw)) return raw as ViewId;
  return "today";
}

export function playbookHref(companyId: string, view: ViewId = "today"): string {
  if (view === "today") return `/companies/${companyId}`;
  return `/companies/${companyId}?view=${view}`;
}

/** Company file id from a path. `/companies/new` is onboarding, not a file. */
export function companyIdFromPath(pathname: string): string | null {
  const matched = pathname.match(/^\/companies\/([^/]+)$/)?.[1] ?? null;
  if (!matched || matched === "new") return null;
  return matched;
}
