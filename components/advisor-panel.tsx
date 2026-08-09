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
  mode: "live" | "offline";
  provider: string;
  model: string;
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
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "The advisor could not answer.");
      setAnswers((prev) => [{ question: trimmed, ...payload }, ...prev]);
      setQuestion("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The advisor could not answer.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="card section">
        <h2>Ask about {companyName}</h2>
        <p className="subtitle" style={{ marginBottom: 12 }}>
          Every answer is grounded in this company&apos;s file — the same computed due dates, exposure figures and
          applicability conclusions you see on the other tabs. The advisor is instructed never to recompute them.
        </p>

        <div className="field">
          <textarea
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g. The charge was created on 20 May. What are our options now and what will it cost?"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) ask(question);
            }}
          />
        </div>

        <div className="inline">
          <button className="primary" onClick={() => ask(question)} disabled={busy || question.trim().length < 3}>
            {busy ? <span className="spinner" /> : "Ask"}
          </button>
          <span className="faint" style={{ fontSize: 11.5 }}>⌘/Ctrl + Enter</span>
        </div>

        <div className="inline" style={{ marginTop: 12 }}>
          {SUGGESTIONS.map((s) => (
            <button key={s} onClick={() => ask(s)} disabled={busy} style={{ fontWeight: 500 }}>
              {s}
            </button>
          ))}
        </div>

        {error ? <div className="err">{error}</div> : null}
      </div>

      {answers.map((answer, i) => (
        <div key={i} className="card section">
          <div className="inline" style={{ justifyContent: "space-between", marginBottom: 10 }}>
            <strong style={{ fontSize: 13.5 }}>{answer.question}</strong>
            <span className={answer.mode === "live" ? "badge badge-accent" : "badge badge-neutral"}>
              {answer.mode === "live" ? answer.provider : "rule engine"}
            </span>
          </div>
          <Markdown text={answer.text} />
        </div>
      ))}
    </>
  );
}
