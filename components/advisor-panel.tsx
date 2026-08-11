"use client";

import { useState } from "react";

import { Markdown } from "@/components/markdown";

const SUGGESTIONS = [
  "What needs attention right now, in priority order?",
  "What is the late-filing exposure and how is it made up?",
  "When is the AGM due and by when must the notice go out?",
  "Are we compliant on board meetings this year?",
  "Do we need a whole-time company secretary and a secretarial audit?",
  "What are the consequences if the charge is not registered in time?"
];

interface Answer {
  question: string;
  text: string;
  mode: string;
  provider: string;
}

export function AdvisorPanel({ companyId, companyName }: { companyId: string; companyName: string }) {
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);

  async function ask(text: string) {
    const trimmed = text.trim();
    if (trimmed.length < 3) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/advisor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId, question: trimmed })
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error ?? "The advisor could not answer.");
      }

      const mode = response.headers.get("X-Advisor-Mode") ?? "offline";
      const provider = response.headers.get("X-Advisor-Provider") ?? "";

      // The newest answer streams in at the top of the list as the model writes it.
      setAnswers((prev) => [{ question: trimmed, text: "", mode, provider }, ...prev]);
      setQuestion("");

      const reader = response.body?.getReader();
      if (!reader) throw new Error("The browser could not read the response stream.");
      const decoder = new TextDecoder();
      let streamed = "";
      const update = (value: string) =>
        setAnswers((prev) => prev.map((a, i) => (i === 0 ? { ...a, text: value } : a)));
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        streamed += decoder.decode(value, { stream: true });
        update(streamed);
      }
      streamed = (streamed + decoder.decode()).trim();
      if (!streamed) throw new Error("The answer came back empty.");
      update(streamed);
    } catch (e) {
      setError(e instanceof Error ? e.message : "The advisor could not answer.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="card section">
        <div className="section-head" style={{ marginBottom: 4 }}>
          <h2 style={{ margin: 0 }}>Ask about {companyName}</h2>
        </div>
        <p className="subtitle" style={{ marginBottom: 14 }}>
          Every answer is grounded in this company&apos;s file — the same computed due dates, exposure figures and
          applicability conclusions you see on the other tabs. The advisor is instructed never to recompute them.
        </p>

        <div className="field">
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g. The charge was created on 20 May. What are our options now and what will it cost?"
            rows={3}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void ask(question);
            }}
          />
        </div>

        <div className="inline">
          <button
            type="button"
            className="primary"
            onClick={() => void ask(question)}
            disabled={busy || question.trim().length < 3}
          >
            {busy ? <span className="spinner" /> : "Ask"}
          </button>
          <span className="faint" style={{ fontSize: 11.5 }}>
            ⌘/Ctrl + Enter
          </span>
        </div>

        <div style={{ marginTop: 14 }}>
          <div className="eyebrow" style={{ marginBottom: 8 }}>
            Suggested questions
          </div>
          <div className="chip-row">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" className="chip" onClick={() => void ask(s)} disabled={busy}>
                {s}
              </button>
            ))}
          </div>
        </div>

        {error ? <div className="err">{error}</div> : null}
      </div>

      {answers.map((answer, i) => (
        <div key={i} className="card section">
          <div className="inline" style={{ justifyContent: "space-between", marginBottom: 12, gap: 12 }}>
            <strong style={{ fontSize: 14, letterSpacing: "-0.01em" }}>{answer.question}</strong>
            <span className={answer.mode === "live" ? "badge badge-accent" : "badge badge-neutral"}>
              {answer.mode === "live" ? answer.provider : "rule engine"}
            </span>
          </div>
          {answer.text ? <Markdown text={answer.text} /> : <span className="spinner" />}
        </div>
      ))}
    </>
  );
}
