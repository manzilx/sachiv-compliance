"use client";

import { useMemo, useState, type ReactNode } from "react";

import {
  DAY_HOURS,
  WEEKDAYS,
  calendarTitle,
  hourLabel,
  monthCells,
  sameMonth,
  shiftAnchor,
  weekCells,
  type CalendarMode
} from "@/lib/calendar-grid";
import { todayIso } from "@/lib/companies-act/dates";
import type { ObligationStatus } from "@/lib/types";

export function OutlookCalendar({
  statuses,
  selectedId,
  onSelect,
  onOpenDay,
  icsCompanyHref,
  renderSelected
}: {
  statuses: ObligationStatus[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onOpenDay?: (iso: string) => void;
  icsCompanyHref: string;
  renderSelected: (obligation: ObligationStatus) => ReactNode;
}) {
  const today = todayIso();
  const [mode, setMode] = useState<CalendarMode>("month");
  const [anchor, setAnchor] = useState(today);

  const events = useMemo(() => {
    const map = new Map<string, ObligationStatus[]>();
    for (const status of statuses) {
      if (status.state === "not-applicable") continue;
      const list = map.get(status.dueDate) ?? [];
      list.push(status);
      map.set(status.dueDate, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title));
    }
    return map;
  }, [statuses]);

  const selected = statuses.find((s) => s.id === selectedId);

  function goToday() {
    setAnchor(today);
  }

  return (
    <div className="ol-cal">
      <div className="ol-toolbar">
        <div className="ol-toolbar-left">
          <button onClick={goToday}>Today</button>
          <button aria-label="Previous" onClick={() => setAnchor((a) => shiftAnchor(a, mode, -1))}>
            ←
          </button>
          <button aria-label="Next" onClick={() => setAnchor((a) => shiftAnchor(a, mode, 1))}>
            →
          </button>
          <h2 className="ol-title">{calendarTitle(anchor, mode)}</h2>
        </div>
        <div className="ol-toolbar-right">
          <div className="ol-modes" role="tablist" aria-label="Calendar view">
            {(["day", "week", "month"] as const).map((item) => (
              <button key={item} role="tab" aria-selected={mode === item} data-active={mode === item} onClick={() => setMode(item)}>
                {item[0].toUpperCase() + item.slice(1)}
              </button>
            ))}
          </div>
          <a className="linklike" href={icsCompanyHref} title="Every open due date as an all-day event with a 7-day reminder">
            Export (.ics)
          </a>
          <a className="linklike" href="/api/calendar.ics">
            Whole practice
          </a>
        </div>
      </div>

      {mode === "month" ? (
        <MonthGrid
          anchor={anchor}
          today={today}
          events={events}
          selectedId={selectedId}
          onSelect={onSelect}
          onOpenDay={(iso) => {
            setAnchor(iso);
            setMode("day");
            onOpenDay?.(iso);
          }}
        />
      ) : (
        <TimeGrid
          days={mode === "week" ? weekCells(anchor) : [anchor]}
          today={today}
          events={events}
          selectedId={selectedId}
          onSelect={onSelect}
          onOpenDay={(iso) => {
            setAnchor(iso);
            setMode("day");
          }}
        />
      )}

      {selected ? <div className="ol-selected">{renderSelected(selected)}</div> : null}
    </div>
  );
}

function MonthGrid({
  anchor,
  today,
  events,
  selectedId,
  onSelect,
  onOpenDay
}: {
  anchor: string;
  today: string;
  events: Map<string, ObligationStatus[]>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onOpenDay: (iso: string) => void;
}) {
  const cells = monthCells(anchor);
  return (
    <div className="ol-month">
      <div className="ol-weekdays">
        {WEEKDAYS.map((d) => (
          <div key={d} className="ol-weekday">
            {d}
          </div>
        ))}
      </div>
      <div className="ol-month-grid">
        {cells.map((iso) => {
          const items = events.get(iso) ?? [];
          const shown = items.length > 3 ? items.slice(0, 2) : items;
          const overflow = items.length - shown.length;
          return (
            <div
              key={iso}
              className="ol-cell"
              data-today={iso === today}
              data-muted={!sameMonth(iso, anchor)}
            >
              <button className="ol-date" onClick={() => onOpenDay(iso)}>
                {Number(iso.slice(8))}
              </button>
              <div className="ol-pills">
                {shown.map((item) => (
                  <button
                    key={item.id}
                    className="ol-pill"
                    data-state={item.state}
                    data-selected={item.id === selectedId}
                    onClick={() => onSelect(item.id)}
                    title={item.title}
                  >
                    {item.formCode ?? item.title}
                  </button>
                ))}
                {overflow ? (
                  <button className="ol-more" onClick={() => onOpenDay(iso)}>
                    +{overflow} more
                  </button>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TimeGrid({
  days,
  today,
  events,
  selectedId,
  onSelect,
  onOpenDay
}: {
  days: string[];
  today: string;
  events: Map<string, ObligationStatus[]>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onOpenDay: (iso: string) => void;
}) {
  return (
    <div className="ol-time" data-days={days.length}>
      <div className="ol-time-head">
        <div className="ol-gutter" />
        {days.map((iso) => {
          const d = Number(iso.slice(8));
          const label = WEEKDAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()];
          return (
            <button key={iso} className="ol-dayhead" data-today={iso === today} onClick={() => onOpenDay(iso)}>
              <span className="ol-dayhead-wd">{label}</span>
              <span className="ol-dayhead-num">{d}</span>
            </button>
          );
        })}
      </div>
      <div className="ol-allday">
        <div className="ol-gutter">
          <span className="faint">All day</span>
        </div>
        {days.map((iso) => (
          <div key={iso} className="ol-allday-cell" data-today={iso === today}>
            {(events.get(iso) ?? []).map((item) => (
              <button
                key={item.id}
                className="ol-pill"
                data-state={item.state}
                data-selected={item.id === selectedId}
                onClick={() => onSelect(item.id)}
                title={item.title}
              >
                {item.formCode ?? item.title}
              </button>
            ))}
          </div>
        ))}
      </div>
      <div className="ol-hours">
        {DAY_HOURS.map((hour) => (
          <div key={hour} className="ol-hour-row">
            <div className="ol-gutter">{hourLabel(hour)}</div>
            {days.map((iso) => (
              <div key={iso} className="ol-hour-cell" data-today={iso === today} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function rank(status: ObligationStatus): number {
  if (status.state === "overdue") return 0;
  if (status.state === "due-soon") return 1;
  if (status.state === "upcoming") return 2;
  return 3;
}
