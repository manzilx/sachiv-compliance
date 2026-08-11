"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useCopilot } from "@/components/copilot-provider";
import { CopilotProposals } from "@/components/copilot-proposal";
import { Markdown } from "@/components/markdown";
import {
  contextLabel,
  parseAdvisorResponse,
  resolveGuidedSend,
  suggestionChipsForContext,
  truncateChipLabel,
  type ChatMessage,
  type CopilotAction
} from "@/lib/ai/copilot-types";
import type { CompanyContext } from "@/lib/repository";
import type { ObligationStatus } from "@/lib/types";

interface Turn {
  role: "user" | "assistant";
  content: string;
  mode?: string;
  provider?: string;
  actions?: CopilotAction[];
  streaming?: boolean;
}

const briefCache = new Map<string, { text: string; mode: string; provider: string }>();

export function CopilotRail({
  statuses,
  asOf,
  onUpdate
}: {
  statuses: ObligationStatus[];
  asOf: string;
  onUpdate?: (context: CompanyContext) => void;
}) {
  const copilot = useCopilot();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [brief, setBrief] = useState<{ text: string; mode: string; provider: string } | null>(null);
  const [briefLoading, setBriefLoading] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);
  const autoSentRef = useRef(false);
  /** Guided prompt waiting to send once the rail is not busy. */
  const deferredSendRef = useRef<string | null>(null);

  const scrollThread = () => {
    requestAnimationFrame(() => {
      if (threadRef.current) threadRef.current.scrollTop = threadRef.current.scrollHeight;
    });
  };

  const streamAdvisor = useCallback(
    async (body: Record<string, unknown>, onChunk: (full: string, mode: string, provider: string) => void) => {
      const response = await fetch("/api/advisor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error ?? "The copilot could not answer.");
      }
      const mode = response.headers.get("X-Advisor-Mode") ?? "offline";
      const provider = response.headers.get("X-Advisor-Provider") ?? "";
      const reader = response.body?.getReader();
      if (!reader) throw new Error("Could not read the response stream.");
      const decoder = new TextDecoder();
      let text = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
        onChunk(text.trimStart(), mode, provider);
      }
      text = (text + decoder.decode()).trim();
      if (!text) throw new Error("The answer came back empty.");
      onChunk(text, mode, provider);
      return { text, mode, provider };
    },
    []
  );

  // Morning brief once per company/asOf
  useEffect(() => {
    const key = `${copilot.companyId}:${asOf}`;
    const cached = briefCache.get(key);
    if (cached) {
      setBrief(cached);
      return;
    }
    let cancelled = false;
    setBriefLoading(true);
    void (async () => {
      try {
        const result = await streamAdvisor({ companyId: copilot.companyId, mode: "brief" }, () => {});
        if (cancelled) return;
        const parsed = parseAdvisorResponse(result.text);
        const entry = { text: parsed.markdown, mode: result.mode, provider: result.provider };
        briefCache.set(key, entry);
        setBrief(entry);
      } catch {
        if (!cancelled) setBrief(null);
      } finally {
        if (!cancelled) setBriefLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [copilot.companyId, asOf, streamAdvisor]);

  // One path for askAbout seeding + autoSend: never let a stale composer draft win.
  useEffect(() => {
    if (copilot.focusInputToken <= 0) return;

    const pending = copilot.consumePendingPrompt();
    const auto = copilot.autoSend;
    if (auto) copilot.clearAutoSend();

    const resolved = resolveGuidedSend({
      pendingPrompt: pending,
      autoSend: auto,
      // Draft is irrelevant when autoSend — helper ignores it for sendText.
      composerDraft: input
    });

    setInput(resolved.composerText);
    autoSentRef.current = false;

    if (auto && resolved.sendText) {
      if (busy) {
        deferredSendRef.current = resolved.sendText;
      } else {
        autoSentRef.current = true;
        deferredSendRef.current = null;
        void ask(resolved.sendText);
      }
    }

    requestAnimationFrame(() => copilot.inputRef.current?.focus());
    // Only react to a new askAbout focus token — not to input/busy churn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [copilot.focusInputToken]);

  // Flush deferred guided send once the previous stream finishes.
  useEffect(() => {
    if (busy || !deferredSendRef.current) return;
    const text = deferredSendRef.current;
    deferredSendRef.current = null;
    autoSentRef.current = true;
    void ask(text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busy]);

  async function ask(text: string) {
    const trimmed = text.trim();
    if (trimmed.length < 3 || busy) return;
    setBusy(true);
    setError(null);
    setInput("");

    const history: ChatMessage[] = turns
      .filter((t) => !t.streaming)
      .map((t) => ({ role: t.role, content: t.content }));

    setTurns((prev) => [
      ...prev,
      { role: "user", content: trimmed },
      { role: "assistant", content: "", streaming: true }
    ]);
    scrollThread();

    try {
      const result = await streamAdvisor(
        {
          companyId: copilot.companyId,
          mode: "ask",
          question: trimmed,
          messages: history,
          context: copilot.selection ?? { kind: "company" }
        },
        (full, mode, provider) => {
          const parsed = parseAdvisorResponse(full);
          setTurns((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            if (last?.role === "assistant") {
              next[next.length - 1] = {
                role: "assistant",
                content: parsed.markdown,
                mode,
                provider,
                actions: parsed.actions,
                streaming: true
              };
            }
            return next;
          });
          scrollThread();
        }
      );
      const parsed = parseAdvisorResponse(result.text);
      setTurns((prev) => {
        const next = [...prev];
        const last = next[next.length - 1];
        if (last?.role === "assistant") {
          next[next.length - 1] = {
            role: "assistant",
            content: parsed.markdown,
            mode: result.mode,
            provider: result.provider,
            actions: parsed.actions,
            streaming: false
          };
        }
        return next;
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "The copilot could not answer.");
      setTurns((prev) => prev.filter((t) => !(t.role === "assistant" && t.streaming && !t.content)));
    } finally {
      setBusy(false);
      scrollThread();
    }
  }

  const selectionChip = contextLabel(copilot.selection);
  const suggestions = suggestionChipsForContext(copilot.selection);

  if (!copilot.open) {
    return (
      <button type="button" className="copilot-fab" onClick={() => copilot.setOpen(true)} aria-label="Open Sachiv copilot">
        <span className="copilot-fab-mark">स</span>
        <span>Ask Sachiv</span>
        <kbd>⌘J</kbd>
      </button>
    );
  }

  return (
    <aside className="copilot-rail" aria-label="Sachiv copilot">
      <header className="copilot-head">
        <div className="copilot-head-title">
          <span className="copilot-mark" aria-hidden>
            स
          </span>
          <div>
            <div className="copilot-name">Sachiv</div>
            <div className="copilot-sub">Grounded in this company’s file</div>
          </div>
        </div>
        <div className="inline" style={{ gap: 6 }}>
          {brief?.mode ? (
            <span className={brief.mode === "live" ? "badge badge-accent" : "badge badge-neutral"}>
              {brief.mode === "live" ? brief.provider || "live" : "offline"}
            </span>
          ) : null}
          <button type="button" className="ghost copilot-collapse" onClick={() => copilot.setOpen(false)} title="Collapse (⌘J)">
            ✕
          </button>
        </div>
      </header>

      {/* Brief */}
      <section className="copilot-brief">
        <div className="copilot-section-label">Morning brief</div>
        {briefLoading && !brief ? (
          <div className="copilot-brief-loading">
            <span className="skeleton-line" style={{ width: "90%" }} />
            <span className="skeleton-line" style={{ width: "70%" }} />
            <span className="skeleton-line" style={{ width: "55%" }} />
          </div>
        ) : brief ? (
          <div className="copilot-brief-body md">
            <Markdown text={brief.text} />
          </div>
        ) : (
          <div className="faint" style={{ fontSize: 12.5 }}>
            Brief unavailable — ask a question below.
          </div>
        )}
      </section>

      {/* Context chip */}
      {copilot.selection && copilot.selection.kind !== "company" ? (
        <div className="copilot-context-chip">
          <span className="copilot-context-text" title={selectionChip}>
            About: {selectionChip}
          </span>
          <button type="button" className="ghost" onClick={() => copilot.setSelection(null)} aria-label="Clear context">
            ×
          </button>
        </div>
      ) : null}

      {/* Thread */}
      <div className="copilot-thread" ref={threadRef}>
        {turns.length === 0 ? (
          <div className="copilot-empty">
            <p>
              {copilot.selection && copilot.selection.kind !== "company"
                ? "Context is set — ask for a method, exposure, or draft hand-off."
                : "Ask about filings, exposure, meetings, or select something to guide."}
            </p>
            <div className="chip-row">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  className="chip"
                  disabled={busy}
                  title={s}
                  onClick={() => void ask(s)}
                >
                  {truncateChipLabel(s)}
                </button>
              ))}
            </div>
          </div>
        ) : (
          turns.map((t, i) => (
            <div key={i} className="copilot-turn" data-role={t.role}>
              {t.role === "user" ? (
                <div className="copilot-user">{t.content}</div>
              ) : (
                <div className="copilot-assistant">
                  <div className="inline" style={{ justifyContent: "space-between", marginBottom: 6 }}>
                    <span className="copilot-assistant-label">Sachiv</span>
                    {t.mode ? (
                      <span className={t.mode === "live" ? "badge badge-accent" : "badge badge-neutral"}>
                        {t.mode === "live" ? t.provider || "live" : "rule engine"}
                      </span>
                    ) : null}
                  </div>
                  {t.content ? <Markdown text={t.content} /> : <span className="spinner" />}
                  {!t.streaming && t.actions && t.actions.length > 0 ? (
                    <CopilotProposals actions={t.actions} statuses={statuses} onUpdate={onUpdate} />
                  ) : null}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {error ? <div className="err copilot-error">{error}</div> : null}

      {/* Composer */}
      <div className="copilot-composer">
        <textarea
          ref={copilot.inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={`Ask about ${copilot.companyName}…`}
          rows={2}
          disabled={busy}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              void ask(input);
            }
          }}
        />
        <div className="copilot-composer-bar">
          <span className="faint" style={{ fontSize: 10.5 }}>
            ⌘↵ send · ⌘J toggle
          </span>
          <button
            type="button"
            className="primary"
            disabled={busy || input.trim().length < 3}
            onClick={() => void ask(input)}
          >
            {busy ? <span className="spinner" /> : "Ask"}
          </button>
        </div>
      </div>
    </aside>
  );
}

export { defaultPromptForContext, obligationSelection } from "@/lib/ai/copilot-types";
