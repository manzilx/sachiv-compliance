"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

import {
  companyIdFromPath,
  DESK_NAV,
  FILE_NAV,
  PHASE_TITLES,
  PHASES,
  parseView,
  playbookHref,
  type ViewId
} from "@/components/playbook-nav";
import type { JourneyPhase } from "@/lib/companies-act/journey";
import type { NextAction } from "@/lib/guidance";

export interface PlaybookCompany {
  id: string;
  name: string;
  healthScore: number;
  healthGrade: string;
  overdueCount: number;
  nextTitle: string | null;
}

interface Frame {
  companyId: string;
  journey: JourneyPhase[];
  action: NextAction | null;
  fileCounts: { calendar: number; findings: number; documents: number };
}

const FrameCtx = createContext<{
  frame: Frame | null;
  setFrame: (frame: Frame | null) => void;
}>({ frame: null, setFrame: () => undefined });

export function useRegisterPlaybook(frame: Frame) {
  const { setFrame } = useContext(FrameCtx);
  useEffect(() => {
    setFrame(frame);
    // Keep the last file in the rail when the workspace unmounts (Reference, new company).
  }, [
    setFrame,
    frame.companyId,
    frame.action?.title,
    frame.fileCounts.calendar,
    frame.fileCounts.findings,
    frame.fileCounts.documents,
    frame.journey.map((p) => `${p.key}:${p.pct}:${p.doneCount}:${p.blockers.length}`).join(",")
  ]);
}

export function PlaybookProvider({ children }: { children: ReactNode }) {
  const [frame, setFrame] = useState<Frame | null>(null);
  const value = useMemo(() => ({ frame, setFrame }), [frame]);
  return <FrameCtx.Provider value={value}>{children}</FrameCtx.Provider>;
}

export function PlaybookChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const view = parseView(searchParams.get("view"));
  const { frame } = useContext(FrameCtx);
  const [companies, setCompanies] = useState<PlaybookCompany[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/companies")
      .then((r) => r.json())
      .then((payload) => {
        if (cancelled || !payload?.companies) return;
        const rows: PlaybookCompany[] = payload.companies.map(
          (row: {
            company: { id: string; name: string };
            healthScore: number;
            healthGrade: string;
            overdueCount: number;
            nextAction: { title: string } | null;
          }) => ({
            id: row.company.id,
            name: row.company.name,
            healthScore: row.healthScore,
            healthGrade: row.healthGrade,
            overdueCount: row.overdueCount,
            nextTitle: row.nextAction?.title ?? null
          })
        );
        rows.sort((a, b) => a.healthScore - b.healthScore);
        setCompanies(rows);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  const pathCompany = companyIdFromPath(pathname);
  const activeId = pathCompany ?? frame?.companyId ?? companies[0]?.id ?? null;
  const onFile = Boolean(pathCompany);
  const chapters = PHASES.map((key) => frame?.journey.find((p) => p.key === key) ?? null);

  function go(companyId: string, next: ViewId) {
    router.push(playbookHref(companyId, next));
  }

  return (
    <div className="playbook-chrome">
      <nav className="playbook-toc" aria-label="Playbook">
        <div className="toc-group">
          <div className="toc-label">The playbook</div>
          <TocButton
            active={onFile && view === "today"}
            disabled={!activeId}
            onClick={() => activeId && go(activeId, "today")}
          >
            <span className="toc-index">●</span>
            <span className="toc-copy">
              <span className="toc-title">Today</span>
              <span className="toc-meta">{frame?.action ? "one filing, one beat" : "across the practice"}</span>
            </span>
          </TocButton>
          <TocButton
            active={onFile && view === "calendar"}
            disabled={!activeId}
            onClick={() => activeId && go(activeId, "calendar")}
          >
            <span className="toc-index">▦</span>
            <span className="toc-copy">
              <span className="toc-title">Calendar</span>
              <span className="toc-meta">the diary for this file</span>
            </span>
            {frame && frame.fileCounts.calendar > 0 ? <span className="tab-count">{frame.fileCounts.calendar}</span> : null}
          </TocButton>
          <TocButton
            active={onFile && view === "forms"}
            disabled={!activeId}
            onClick={() => activeId && go(activeId, "forms")}
          >
            <span className="toc-index">▤</span>
            <span className="toc-copy">
              <span className="toc-title">Forms</span>
              <span className="toc-meta">samples and e-forms</span>
            </span>
          </TocButton>
          {chapters.map((phase, index) => {
            const key = PHASES[index];
            return (
              <TocButton
                key={key}
                active={onFile && view === key}
                disabled={!activeId}
                dataState={
                  !phase
                    ? "idle"
                    : phase.applicableCount === 0
                      ? "idle"
                      : phase.blockers.length
                        ? "blocked"
                        : phase.pct === 100
                          ? "complete"
                          : "open"
                }
                onClick={() => activeId && go(activeId, key)}
              >
                <span className="toc-index">{String(index + 1).padStart(2, "0")}</span>
                <span className="toc-copy">
                  <span className="toc-title">{phase?.title ?? PHASE_TITLES[key]}</span>
                  <span className="toc-meta">
                    {!phase
                      ? "this file"
                      : phase.applicableCount === 0
                        ? "nothing applicable"
                        : `${phase.doneCount}/${phase.applicableCount}`}
                  </span>
                </span>
                {phase ? <span className="toc-pct">{phase.pct}%</span> : null}
              </TocButton>
            );
          })}
        </div>

        <div className="toc-group">
          <div className="toc-label">Companies</div>
          {companies.map((c) => (
            <Link
              key={c.id}
              href={playbookHref(c.id, pathCompany === c.id ? view : "today")}
              className="toc-item toc-item-plain"
              data-active={activeId === c.id}
            >
              <span className="toc-copy">
                <span className="toc-title">{c.name}</span>
                <span className="toc-meta">
                  {c.overdueCount ? `${c.overdueCount} overdue` : c.nextTitle ?? "all clear"}
                </span>
              </span>
              <span className={`grade grade-${c.healthGrade}`} style={{ width: 22, height: 22, fontSize: 12 }}>
                {c.healthGrade}
              </span>
            </Link>
          ))}
          <Link href="/companies/new" className="toc-item toc-item-plain" data-active={pathname === "/companies/new"}>
            <span className="toc-title">New company</span>
          </Link>
        </div>

        <div className="toc-group">
          <div className="toc-label">The file</div>
          {FILE_NAV.map((item) => (
            <TocButton
              key={item.id}
              active={onFile && view === item.id}
              disabled={!activeId}
              onClick={() => activeId && go(activeId, item.id)}
            >
              <span className="toc-title">{item.label}</span>
              {item.id === "findings" && frame && frame.fileCounts.findings > 0 ? (
                <span className="tab-count">{frame.fileCounts.findings}</span>
              ) : null}
              {item.id === "documents" && frame && frame.fileCounts.documents > 0 ? (
                <span className="tab-count">{frame.fileCounts.documents}</span>
              ) : null}
            </TocButton>
          ))}
        </div>
        <div className="toc-group">
          <div className="toc-label">The desk</div>
          {DESK_NAV.map((item) => (
            <TocButton
              key={item.id}
              active={onFile && view === item.id}
              disabled={!activeId}
              onClick={() => activeId && go(activeId, item.id)}
            >
              <span className="toc-title">{item.label}</span>
            </TocButton>
          ))}
        </div>

        <div className="toc-group">
          <div className="toc-label">The statute</div>
          <Link href="/reference" className="toc-item toc-item-plain" data-active={pathname === "/reference"}>
            <span className="toc-title">Reference</span>
          </Link>
        </div>
      </nav>
      <div className="playbook-stage">{children}</div>
    </div>
  );
}

function TocButton({
  active,
  disabled,
  onClick,
  children,
  dataState
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
  dataState?: string;
}) {
  return (
    <button className="toc-item" data-active={active} data-state={dataState} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
}
