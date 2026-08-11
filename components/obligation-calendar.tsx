"use client";

/**
 * Interactive statutory calendar — month / week / agenda over computed obligations.
 * Pure presentation: due dates and state come from the engine; this never recomputes them.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useCopilotOptional } from "@/components/copilot-provider";
import { ObligationRow } from "@/components/obligation-row";
import { formatInr } from "@/lib/companies-act/classification";
import { addDays, toIso, toUtc, todayIso } from "@/lib/companies-act/dates";
import type { CompanyContext } from "@/lib/repository";
import type { ObligationState, ObligationStatus } from "@/lib/types";

type ViewMode = "month" | "week" | "agenda";
type StateFilter = "all" | ObligationState;

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December"
] as const;

const STATE_ORDER: ObligationState[] = ["overdue", "due-soon", "upcoming", "completed", "not-applicable"];

const STATE_LABEL: Record<ObligationState, string> = {
  overdue: "Overdue",
  "due-soon": "Due soon",
  upcoming: "Upcoming",
  completed: "Filed",
  "not-applicable": "N/A"
};

function pad2(n: number) {
  return n < 10 ? `0${n}` : String(n);
}

function isoFromParts(y: number, m0: number, d: number): string {
  return `${y}-${pad2(m0 + 1)}-${pad2(d)}`;
}

/** Monday-based weekday index: Mon=0 … Sun=6. */
function mondayIndex(iso: string): number {
  const wd = toUtc(iso).getUTCDay(); // Sun=0
  return wd === 0 ? 6 : wd - 1;
}

function startOfWeek(iso: string): string {
  return addDays(iso, -mondayIndex(iso));
}

function monthLabel(y: number, m0: number): string {
  return `${MONTHS[m0]} ${y}`;
}

function formatDayLong(iso: string): string {
  const d = toUtc(iso);
  return `${WEEKDAYS[mondayIndex(iso)]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function formatDayShort(iso: string): string {
  const d = toUtc(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()].slice(0, 3)}`;
}

function worstState(items: ObligationStatus[]): ObligationState | null {
  if (!items.length) return null;
  for (const s of STATE_ORDER) {
    if (items.some((o) => o.state === s)) return s;
  }
  return items[0].state;
}

function sortObligations(a: ObligationStatus, b: ObligationStatus): number {
  const si = STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state);
  if (si !== 0) return si;
  const dd = a.dueDate.localeCompare(b.dueDate);
  if (dd !== 0) return dd;
  return a.title.localeCompare(b.title);
}

/** Open e-forms carry a printable replica; governance duties and closed items do not. */
function hasPrintableForm(o: ObligationStatus): boolean {
  return o.formCode !== null && o.state !== "completed" && o.state !== "not-applicable";
}

function PrintFormButton({ companyId, obligation }: { companyId: string; obligation: ObligationStatus }) {
  return (
    <button
      type="button"
      className="ocal-print"
      title={`Printable ${obligation.formCode} replica pre-filled from the company file — not the MCA e-form`}
      onClick={() =>
        window.open(
          `/api/companies/${companyId}/filing-packs/${encodeURIComponent(obligation.id)}?format=html`,
          "_blank",
          "noopener"
        )
      }
    >
      🖨 Form
    </button>
  );
}

interface Props {
  companyId: string;
  statuses: ObligationStatus[];
  asOf?: string;
  onUpdate: (context: CompanyContext) => void;
  evidenceCounts: Map<string, number>;
  playbookProgress: Record<string, number[]>;
  /** Jump to this obligation's due date when set (e.g. from Start here). */
  focusObligationId?: string | null;
  onFocusConsumed?: () => void;
}

export function ObligationCalendar({
  companyId,
  statuses,
  asOf = todayIso(),
  onUpdate,
  evidenceCounts,
  playbookProgress,
  focusObligationId,
  onFocusConsumed
}: Props) {
  const [view, setView] = useState<ViewMode>("month");
  const [cursor, setCursor] = useState(() => asOf.slice(0, 7) + "-01"); // any day in visible month/week
  const [selectedDay, setSelectedDay] = useState<string>(asOf);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [stateFilter, setStateFilter] = useState<StateFilter>("all");
  const [query, setQuery] = useState("");
  const [showCompleted, setShowCompleted] = useState(false);
  const detailRef = useRef<HTMLDivElement>(null);
  const copilot = useCopilotOptional();

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return statuses
      .filter((o) => {
        if (!showCompleted && o.state === "completed") return false;
        if (o.state === "not-applicable") return false;
        if (stateFilter !== "all" && o.state !== stateFilter) return false;
        if (!q) return true;
        return (
          o.title.toLowerCase().includes(q) ||
          (o.formCode?.toLowerCase().includes(q) ?? false) ||
          o.description.toLowerCase().includes(q)
        );
      })
      .sort(sortObligations);
  }, [statuses, stateFilter, query, showCompleted]);

  const byDate = useMemo(() => {
    const map = new Map<string, ObligationStatus[]>();
    for (const o of filtered) {
      const list = map.get(o.dueDate) ?? [];
      list.push(o);
      map.set(o.dueDate, list);
    }
    return map;
  }, [filtered]);

  const counts = useMemo(() => {
    const c = { overdue: 0, dueSoon: 0, upcoming: 0, completed: 0, open: 0 };
    for (const o of statuses) {
      if (o.state === "overdue") c.overdue++;
      else if (o.state === "due-soon") c.dueSoon++;
      else if (o.state === "upcoming") c.upcoming++;
      else if (o.state === "completed") c.completed++;
      if (o.state !== "completed" && o.state !== "not-applicable") c.open++;
    }
    return c;
  }, [statuses]);

  const cursorDate = toUtc(cursor);
  const year = cursorDate.getUTCFullYear();
  const month0 = cursorDate.getUTCMonth();

  const monthGrid = useMemo(() => {
    const first = isoFromParts(year, month0, 1);
    const start = startOfWeek(first);
    const days: string[] = [];
    for (let i = 0; i < 42; i++) days.push(addDays(start, i));
    return days;
  }, [year, month0]);

  const weekDays = useMemo(() => {
    const start = startOfWeek(cursor);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [cursor]);

  const dayItems = byDate.get(selectedDay) ?? [];

  const hiddenOverdue = useMemo(() => {
    if (view !== "month") return [];
    const first = monthGrid[0];
    const last = monthGrid[41];
    return filtered.filter((o) => o.state === "overdue" && (o.dueDate < first || o.dueDate > last));
  }, [filtered, monthGrid, view]);

  const goToday = useCallback(() => {
    setCursor(asOf);
    setSelectedDay(asOf);
  }, [asOf]);

  const shiftMonth = (delta: number) => {
    const d = toUtc(cursor);
    const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + delta, 1));
    setCursor(toIso(next));
  };

  const shiftWeek = (delta: number) => {
    setCursor(addDays(cursor, delta * 7));
  };

  const shift = (delta: number) => {
    if (view === "week") shiftWeek(delta);
    else shiftMonth(delta);
  };

  // Focus from Start here / deep link
  useEffect(() => {
    if (!focusObligationId) return;
    const target = statuses.find((o) => o.id === focusObligationId);
    if (!target) {
      onFocusConsumed?.();
      return;
    }
    setCursor(target.dueDate);
    setSelectedDay(target.dueDate);
    setExpandedId(target.id);
    setView("month");
    if (target.state === "completed") setShowCompleted(true);
    onFocusConsumed?.();
    requestAnimationFrame(() => detailRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  }, [focusObligationId, statuses, onFocusConsumed]);

  // Keyboard: ← → months/weeks, T today, 1/2/3 views
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowLeft" && (e.metaKey || e.altKey || e.ctrlKey)) {
        e.preventDefault();
        shift(-1);
      } else if (e.key === "ArrowRight" && (e.metaKey || e.altKey || e.ctrlKey)) {
        e.preventDefault();
        shift(1);
      } else if (e.key === "t" || e.key === "T") {
        goToday();
      } else if (e.key === "1") setView("month");
      else if (e.key === "2") setView("week");
      else if (e.key === "3") setView("agenda");
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, cursor, goToday]);

  const selectDay = (iso: string) => {
    setSelectedDay(iso);
    setCursor(iso);
    setExpandedId(null);
  };

  const headerTitle =
    view === "week"
      ? `${formatDayShort(weekDays[0])} – ${formatDayShort(weekDays[6])}`
      : view === "agenda"
        ? "Agenda"
        : monthLabel(year, month0);

  const maxDayCount = useMemo(() => {
    let max = 1;
    for (const list of byDate.values()) max = Math.max(max, list.length);
    return max;
  }, [byDate]);

  return (
    <div className="ocal">
      {/* Toolbar */}
      <div className="ocal-toolbar">
        <div className="ocal-toolbar-left">
          <div className="ocal-nav">
            <button type="button" className="ocal-icon-btn" onClick={() => shift(-1)} aria-label="Previous">
              ‹
            </button>
            <button type="button" className="ocal-today-btn" onClick={goToday}>
              Today
            </button>
            <button type="button" className="ocal-icon-btn" onClick={() => shift(1)} aria-label="Next">
              ›
            </button>
          </div>
          <h2 className="ocal-title">{headerTitle}</h2>
        </div>

        <div className="ocal-toolbar-right">
          <div className="view-toggle ocal-view-toggle" role="group" aria-label="Calendar view">
            {(
              [
                ["month", "Month"],
                ["week", "Week"],
                ["agenda", "Agenda"]
              ] as const
            ).map(([id, label]) => (
              <button key={id} type="button" data-active={view === id} onClick={() => setView(id)}>
                {label}
              </button>
            ))}
          </div>
          <a
            className="button-link button-link-secondary ocal-export"
            href={`/api/companies/${companyId}/calendar.ics`}
            title="Every open due date as an all-day event with a 7-day reminder"
          >
            .ics
          </a>
        </div>
      </div>

      {/* Stats + filters */}
      <div className="ocal-filters">
        <div className="ocal-stat-pills" role="group" aria-label="Filter by state">
          <button
            type="button"
            className="ocal-pill"
            data-active={stateFilter === "all"}
            onClick={() => setStateFilter("all")}
          >
            Open <strong>{counts.open}</strong>
          </button>
          <button
            type="button"
            className="ocal-pill"
            data-state="overdue"
            data-active={stateFilter === "overdue"}
            onClick={() => setStateFilter(stateFilter === "overdue" ? "all" : "overdue")}
          >
            Overdue <strong>{counts.overdue}</strong>
          </button>
          <button
            type="button"
            className="ocal-pill"
            data-state="due-soon"
            data-active={stateFilter === "due-soon"}
            onClick={() => setStateFilter(stateFilter === "due-soon" ? "all" : "due-soon")}
          >
            Due soon <strong>{counts.dueSoon}</strong>
          </button>
          <button
            type="button"
            className="ocal-pill"
            data-state="upcoming"
            data-active={stateFilter === "upcoming"}
            onClick={() => setStateFilter(stateFilter === "upcoming" ? "all" : "upcoming")}
          >
            Upcoming <strong>{counts.upcoming}</strong>
          </button>
        </div>

        <div className="ocal-filter-tools">
          <label className="ocal-check">
            <input
              type="checkbox"
              checked={showCompleted}
              onChange={(e) => setShowCompleted(e.target.checked)}
            />
            Show filed ({counts.completed})
          </label>
          <input
            className="ocal-search"
            type="search"
            placeholder="Search forms, titles…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search obligations"
          />
        </div>
      </div>

      {hiddenOverdue.length > 0 && view === "month" ? (
        <button
          type="button"
          className="ocal-overdue-banner"
          onClick={() => {
            const earliest = [...hiddenOverdue].sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
            setCursor(earliest.dueDate);
            setSelectedDay(earliest.dueDate);
            setExpandedId(earliest.id);
          }}
        >
          <span className="badge badge-critical">{hiddenOverdue.length}</span>
          overdue item{hiddenOverdue.length === 1 ? "" : "s"} outside this month — jump to earliest
        </button>
      ) : null}

      <div className="ocal-body" data-view={view}>
        {view === "month" ? (
          <MonthGrid
            days={monthGrid}
            month0={month0}
            year={year}
            asOf={asOf}
            selectedDay={selectedDay}
            byDate={byDate}
            maxDayCount={maxDayCount}
            onSelect={selectDay}
          />
        ) : null}

        {view === "week" ? (
          <WeekGrid days={weekDays} asOf={asOf} selectedDay={selectedDay} byDate={byDate} onSelect={selectDay} />
        ) : null}

        {view === "agenda" ? (
          <AgendaList
            items={filtered}
            asOf={asOf}
            selectedDay={selectedDay}
            expandedId={expandedId}
            onSelectDay={selectDay}
            onExpand={setExpandedId}
            companyId={companyId}
            onUpdate={onUpdate}
            evidenceCounts={evidenceCounts}
            playbookProgress={playbookProgress}
          />
        ) : null}

        {view !== "agenda" ? (
          <aside className="ocal-detail" ref={detailRef} aria-label="Day detail">
            <div className="ocal-detail-head">
              <div>
                <div className="ocal-detail-eyebrow">Selected day</div>
                <div className="ocal-detail-title">{formatDayLong(selectedDay)}</div>
              </div>
              <div className="inline">
                {selectedDay === asOf ? <span className="badge badge-accent">Today</span> : null}
                {copilot ? (
                  <button
                    type="button"
                    className="ask-sachiv"
                    onClick={() =>
                      copilot.askAbout(
                        {
                          kind: "day",
                          date: selectedDay,
                          obligationIds: dayItems.map((o) => o.id)
                        },
                        { autoSend: true }
                      )
                    }
                  >
                    Ask about this day
                  </button>
                ) : null}
              </div>
            </div>

            {dayItems.length === 0 ? (
              <div className="ocal-detail-empty">
                <strong>Nothing due</strong>
                No obligations fall on this date
                {stateFilter !== "all" || query ? " with the current filters" : ""}.
              </div>
            ) : (
              <ul className="ocal-detail-list">
                {dayItems.map((o) => {
                  const open = expandedId === o.id;
                  return (
                    <li key={o.id} className="ocal-detail-item" data-state={o.state} data-open={open}>
                      <div className="ocal-item-row">
                      <button
                        type="button"
                        className="ocal-detail-item-btn"
                        onClick={() => setExpandedId(open ? null : o.id)}
                        aria-expanded={open}
                      >
                        <span className="ocal-detail-dot" data-state={o.state} />
                        <span className="ocal-detail-item-body">
                          <span className="ocal-detail-item-title">
                            {o.formCode ? <span className="mono ocal-form">{o.formCode}</span> : null}
                            {o.title}
                          </span>
                          <span className="ocal-detail-item-meta">
                            <span className={`badge badge-${stateBadge(o.state)}`}>{STATE_LABEL[o.state]}</span>
                            {o.state === "overdue" ? (
                              <span className="faint">{Math.abs(o.daysRemaining)}d late</span>
                            ) : o.state !== "completed" ? (
                              <span className="faint">{o.daysRemaining}d left</span>
                            ) : null}
                            {o.exposure && o.exposure.additionalFeeInr + o.exposure.companyPenaltyInr > 0 ? (
                              <span className="ocal-exposure-chip">
                                {formatInr(o.exposure.additionalFeeInr + o.exposure.companyPenaltyInr)}
                              </span>
                            ) : null}
                          </span>
                        </span>
                        <span className="ocal-detail-chevron" aria-hidden>
                          {open ? "▾" : "▸"}
                        </span>
                      </button>
                      {hasPrintableForm(o) ? <PrintFormButton companyId={companyId} obligation={o} /> : null}
                      </div>
                      {open ? (
                        <div className="ocal-detail-expand">
                          <ObligationRow
                            obligation={o}
                            companyId={companyId}
                            onUpdate={onUpdate}
                            evidenceCount={evidenceCounts.get(o.id) ?? 0}
                            completedSteps={playbookProgress[o.id] ?? []}
                          />
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="ocal-legend">
              <span>
                <i data-state="overdue" /> Overdue
              </span>
              <span>
                <i data-state="due-soon" /> Due soon
              </span>
              <span>
                <i data-state="upcoming" /> Upcoming
              </span>
              <span>
                <i data-state="completed" /> Filed
              </span>
            </div>
            <p className="ocal-hint faint">
              ⌥← ⌥→ navigate · T today · 1 month · 2 week · 3 agenda
            </p>
          </aside>
        ) : null}
      </div>
    </div>
  );
}

function stateBadge(state: ObligationState): string {
  if (state === "overdue") return "critical";
  if (state === "due-soon") return "high";
  if (state === "completed") return "good";
  if (state === "upcoming") return "medium";
  return "neutral";
}

function MonthGrid({
  days,
  month0,
  year,
  asOf,
  selectedDay,
  byDate,
  maxDayCount,
  onSelect
}: {
  days: string[];
  month0: number;
  year: number;
  asOf: string;
  selectedDay: string;
  byDate: Map<string, ObligationStatus[]>;
  maxDayCount: number;
  onSelect: (iso: string) => void;
}) {
  return (
    <div className="ocal-month" role="grid" aria-label="Month calendar">
      <div className="ocal-weekdays" role="row">
        {WEEKDAYS.map((d) => (
          <div key={d} className="ocal-weekday" role="columnheader">
            {d}
          </div>
        ))}
      </div>
      <div className="ocal-days">
        {days.map((iso) => {
          const d = toUtc(iso);
          const inMonth = d.getUTCMonth() === month0 && d.getUTCFullYear() === year;
          const items = byDate.get(iso) ?? [];
          const worst = worstState(items);
          const heat = items.length ? Math.min(1, items.length / Math.max(3, maxDayCount)) : 0;
          const isToday = iso === asOf;
          const isSelected = iso === selectedDay;
          const visible = items.slice(0, 3);
          const more = items.length - visible.length;

          return (
            <button
              key={iso}
              type="button"
              role="gridcell"
              className="ocal-day"
              data-outside={!inMonth}
              data-today={isToday}
              data-selected={isSelected}
              data-has={items.length > 0}
              data-worst={worst ?? undefined}
              style={{ "--heat": heat } as React.CSSProperties}
              onClick={() => onSelect(iso)}
              aria-label={`${formatDayLong(iso)}${items.length ? `, ${items.length} obligation${items.length === 1 ? "" : "s"}` : ""}`}
              aria-selected={isSelected}
            >
              <span className="ocal-day-num">{d.getUTCDate()}</span>
              {items.length > 0 ? (
                <span className="ocal-day-chips">
                  {visible.map((o) => (
                    <span key={o.id} className="ocal-chip" data-state={o.state} title={o.title}>
                      {o.formCode ?? o.title.slice(0, 10)}
                    </span>
                  ))}
                  {more > 0 ? <span className="ocal-chip ocal-chip-more">+{more}</span> : null}
                </span>
              ) : (
                <span className="ocal-day-dots" aria-hidden />
              )}
              {items.length > 0 ? (
                <span className="ocal-day-count" data-state={worst ?? undefined}>
                  {items.length}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function WeekGrid({
  days,
  asOf,
  selectedDay,
  byDate,
  onSelect
}: {
  days: string[];
  asOf: string;
  selectedDay: string;
  byDate: Map<string, ObligationStatus[]>;
  onSelect: (iso: string) => void;
}) {
  return (
    <div className="ocal-week" role="list">
      {days.map((iso) => {
        const items = byDate.get(iso) ?? [];
        const worst = worstState(items);
        const isToday = iso === asOf;
        const isSelected = iso === selectedDay;
        return (
          <button
            key={iso}
            type="button"
            className="ocal-week-col"
            data-today={isToday}
            data-selected={isSelected}
            data-worst={worst ?? undefined}
            onClick={() => onSelect(iso)}
            role="listitem"
          >
            <div className="ocal-week-col-head">
              <span className="ocal-week-wd">{WEEKDAYS[mondayIndex(iso)]}</span>
              <span className="ocal-week-num">{toUtc(iso).getUTCDate()}</span>
            </div>
            <div className="ocal-week-items">
              {items.length === 0 ? (
                <span className="ocal-week-empty">—</span>
              ) : (
                items.map((o) => (
                  <span key={o.id} className="ocal-week-item" data-state={o.state}>
                    <span className="mono">{o.formCode ?? "·"}</span>
                    <span className="ocal-week-item-title">{o.title}</span>
                  </span>
                ))
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}

function AgendaList({
  items,
  asOf,
  selectedDay,
  expandedId,
  onSelectDay,
  onExpand,
  companyId,
  onUpdate,
  evidenceCounts,
  playbookProgress
}: {
  items: ObligationStatus[];
  asOf: string;
  selectedDay: string;
  expandedId: string | null;
  onSelectDay: (iso: string) => void;
  onExpand: (id: string | null) => void;
  companyId: string;
  onUpdate: (context: CompanyContext) => void;
  evidenceCounts: Map<string, number>;
  playbookProgress: Record<string, number[]>;
}) {
  const groups = useMemo(() => {
    const map = new Map<string, ObligationStatus[]>();
    for (const o of items) {
      const list = map.get(o.dueDate) ?? [];
      list.push(o);
      map.set(o.dueDate, list);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [items]);

  if (groups.length === 0) {
    return (
      <div className="ocal-agenda ocal-agenda-empty">
        <div className="empty">
          <strong>No obligations match</strong>
          Adjust filters or show filed items.
        </div>
      </div>
    );
  }

  return (
    <div className="ocal-agenda">
      {groups.map(([date, list]) => {
        const isPast = date < asOf;
        const isToday = date === asOf;
        return (
          <section
            key={date}
            className="ocal-agenda-group"
            data-today={isToday}
            data-past={isPast}
            data-selected={date === selectedDay}
          >
            <button type="button" className="ocal-agenda-date" onClick={() => onSelectDay(date)}>
              <span className="ocal-agenda-date-main">{formatDayLong(date)}</span>
              <span className="ocal-agenda-date-count">
                {list.length} item{list.length === 1 ? "" : "s"}
                {isToday ? " · today" : isPast ? " · past" : ""}
              </span>
            </button>
            <div className="ocal-agenda-items">
              {list.map((o) => {
                const open = expandedId === o.id;
                return (
                  <div key={o.id} className="ocal-agenda-item" data-state={o.state} data-open={open}>
                    <div className="ocal-item-row">
                    <button
                      type="button"
                      className="ocal-agenda-item-btn"
                      onClick={() => {
                        onSelectDay(date);
                        onExpand(open ? null : o.id);
                      }}
                    >
                      <span className="ocal-detail-dot" data-state={o.state} />
                      <span className="ocal-agenda-item-text">
                        {o.formCode ? <span className="badge badge-accent mono">{o.formCode}</span> : null}
                        <strong>{o.title}</strong>
                        <span className={`badge badge-${stateBadge(o.state)}`}>{STATE_LABEL[o.state]}</span>
                      </span>
                    </button>
                    {hasPrintableForm(o) ? <PrintFormButton companyId={companyId} obligation={o} /> : null}
                    </div>
                    {open ? (
                      <div className="ocal-detail-expand">
                        <ObligationRow
                          obligation={o}
                          companyId={companyId}
                          onUpdate={onUpdate}
                          evidenceCount={evidenceCounts.get(o.id) ?? 0}
                          completedSteps={playbookProgress[o.id] ?? []}
                        />
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
