"use client";

/**
 * Company-scoped copilot state: rail open, selection context, draft prefill, tab jumps.
 * Presentational consumers call useCopilot(); the rail owns streaming.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

import type { CopilotContext as Selection } from "@/lib/ai/copilot-types";
import { defaultPromptForContext } from "@/lib/ai/copilot-types";
import type { DocumentType } from "@/lib/document-types";

export type WorkspaceTab =
  | "journey"
  | "calendar"
  | "findings"
  | "applicability"
  | "meetings"
  | "board"
  | "registers"
  | "events"
  | "documents"
  | "drafting";

export interface DraftPrefill {
  documentType?: DocumentType;
  subject?: string;
  facts?: string;
  meetingDate?: string;
  /** Bumps so DraftingPanel can re-apply the same prefill. */
  nonce: number;
}

interface CopilotApi {
  open: boolean;
  setOpen: (open: boolean) => void;
  toggle: () => void;
  selection: Selection | null;
  setSelection: (ctx: Selection | null) => void;
  /** Focus rail input; optionally seed the composer and auto-send. */
  askAbout: (ctx: Selection, options?: { prompt?: string; autoSend?: boolean }) => void;
  pendingPrompt: string | null;
  consumePendingPrompt: () => string | null;
  autoSend: boolean;
  clearAutoSend: () => void;
  focusInputToken: number;
  setTab: (tab: WorkspaceTab) => void;
  focusObligationId: string | null;
  setFocusObligationId: (id: string | null) => void;
  draftPrefill: DraftPrefill | null;
  openDraft: (prefill: Omit<DraftPrefill, "nonce">) => void;
  companyId: string;
  companyName: string;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
}

const CopilotCtx = createContext<CopilotApi | null>(null);

const STORAGE_KEY = "sachiv.copilot.open";

export function CopilotProvider({
  companyId,
  companyName,
  setTab,
  children
}: {
  companyId: string;
  companyName: string;
  setTab: (tab: WorkspaceTab) => void;
  children: React.ReactNode;
}) {
  const [open, setOpenState] = useState(true);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [autoSend, setAutoSend] = useState(false);
  const [focusInputToken, setFocusInputToken] = useState(0);
  const [focusObligationId, setFocusObligationId] = useState<string | null>(null);
  const [draftPrefill, setDraftPrefill] = useState<DraftPrefill | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw === "0") setOpenState(false);
      if (raw === "1") setOpenState(true);
    } catch {
      /* ignore */
    }
  }, []);

  const setOpen = useCallback((value: boolean) => {
    setOpenState(value);
    try {
      localStorage.setItem(STORAGE_KEY, value ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, []);

  const toggle = useCallback(() => setOpen(!open), [open, setOpen]);

  const askAbout = useCallback(
    (ctx: Selection, options?: { prompt?: string; autoSend?: boolean }) => {
      setSelection(ctx);
      setOpen(true);
      setPendingPrompt(options?.prompt ?? defaultPromptForContext(ctx));
      setAutoSend(Boolean(options?.autoSend));
      setFocusInputToken((n) => n + 1);
      if (ctx.kind === "obligation") setFocusObligationId(ctx.obligationId);
    },
    [setOpen]
  );

  const consumePendingPrompt = useCallback(() => {
    const p = pendingPrompt;
    setPendingPrompt(null);
    return p;
  }, [pendingPrompt]);

  const clearAutoSend = useCallback(() => setAutoSend(false), []);

  const openDraft = useCallback(
    (prefill: Omit<DraftPrefill, "nonce">) => {
      setDraftPrefill({ ...prefill, nonce: Date.now() });
      setTab("drafting");
      setOpen(true);
    },
    [setTab, setOpen]
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        toggle();
        setFocusInputToken((n) => n + 1);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  const api = useMemo<CopilotApi>(
    () => ({
      open,
      setOpen,
      toggle,
      selection,
      setSelection,
      askAbout,
      pendingPrompt,
      consumePendingPrompt,
      autoSend,
      clearAutoSend,
      focusInputToken,
      setTab,
      focusObligationId,
      setFocusObligationId,
      draftPrefill,
      openDraft,
      companyId,
      companyName,
      inputRef
    }),
    [
      open,
      setOpen,
      toggle,
      selection,
      askAbout,
      pendingPrompt,
      consumePendingPrompt,
      autoSend,
      clearAutoSend,
      focusInputToken,
      setTab,
      focusObligationId,
      draftPrefill,
      openDraft,
      companyId,
      companyName
    ]
  );

  return <CopilotCtx.Provider value={api}>{children}</CopilotCtx.Provider>;
}

export function useCopilot(): CopilotApi {
  const ctx = useContext(CopilotCtx);
  if (!ctx) throw new Error("useCopilot must be used within CopilotProvider");
  return ctx;
}

/** Safe optional hook for surfaces that may render outside the provider. */
export function useCopilotOptional(): CopilotApi | null {
  return useContext(CopilotCtx);
}
