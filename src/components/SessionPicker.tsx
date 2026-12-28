"use client";

import { useEffect, useState } from "react";
import { fetchCategories, fetchEvents, fetchGaps, fetchSeasons, fetchSessions } from "@/lib/api";
import { MIN_SEASON_YEAR } from "@/lib/constants";
import { isCancelled, latestEvent, seasonChoice } from "@/lib/season";
import { categoryName, preferredCategory, sentenceCase, sessionLabel } from "@/lib/session";
import { formatDate } from "@/lib/time";
import { useSessionStore } from "@/stores/sessionStore";
import { useUiStore } from "@/stores/uiStore";
import type { Category, GrandPrix, Season, Session } from "@/types/motogp";
import { ListSkeleton } from "./Skeleton";
import { Dialog, Empty } from "./ui";

/** Loads whenever `key` changes; ignores answers that arrive too late */
function useLoad<T>(key: string | null, load: () => Promise<T>) {
  const [result, setResult] = useState<{ key: string; value?: T; failed?: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (key === null) return;
    let stale = false;
    load().then(
      (value) => !stale && setResult({ key, value }),
      () => !stale && setResult({ key, failed: true }),
    );
    return () => {
      stale = true;
    };
    // `load` is fully described by `key`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);
  const current = result?.key === key ? result : null;
  return {
    value: current?.value,
    failed: current?.failed ?? false,
    retry: () => {
      setResult(null);
      setAttempt((a) => a + 1);
    },
  };
}

const RETRY_MS = 6_000;

function Failed({ retry }: { retry: () => void }) {
  // Outages are usually short: keep trying while the message is on screen
  useEffect(() => {
    const timer = setTimeout(retry, RETRY_MS);
    return () => clearTimeout(timer);
  });
  return (
    <div className="p-6 text-center text-sm">
      <p className="mb-3 text-text-secondary">MotoGP data is unreachable. Trying again shortly.</p>
      <button type="button" onClick={retry} className="h-9 rounded bg-surface-elevated px-4 font-semibold hover:bg-border-subtle">Try now</button>
    </div>
  );
}

const item = "focus-inset flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm transition-colors disabled:text-text-secondary";

export function SessionPicker() {
  const setPickerOpen = useUiStore((s) => s.setPickerOpen);
  const load = useSessionStore((s) => s.load);
  const open = useSessionStore((s) => s.data?.session);
  const [yearChoice, setYear] = useState<number | null>(null);
  const [eventChoice, setEvent] = useState<GrandPrix | null>(null);
  const [categoryChoice, setCategory] = useState<string | null>(open ? categoryName(open.category.name) : null);
  const [showTests, setShowTests] = useState(open?.event.test ?? false);

  const seasons = useLoad("seasons", async () =>
    seasonChoice((await fetchSeasons()).filter((s: Season) => s.year >= MIN_SEASON_YEAR), fetchEvents),
  );
  const year = yearChoice ?? (open ? Number(open.event.season) : seasons.value?.initial?.year);
  const season = seasons.value?.seasons.find((s) => s.year === year);

  const calendar = useLoad(season?.id ?? null, async () => {
    const [events, categories] = await Promise.all([fetchEvents(season!.id), fetchCategories(season!.id)]);
    return { events: events.sort((a, b) => a.date_start.localeCompare(b.date_start)), categories };
  });
  const categories = calendar.value?.categories ?? [];
  const category: Category | undefined =
    categories.find((c) => categoryName(c.name) === categoryChoice) ?? preferredCategory(categories);

  // Optional: without it every event stays listed, and empty ones say so when opened
  const gaps = useLoad(season && category ? `gaps/${season.id}/${category.id}` : null, () => fetchGaps(season!.id, category!.id)).value;
  const all = calendar.value?.events ?? [];
  const events = all.filter((e) => gaps?.[e.id] !== "absent");
  const hidden = all.filter((e) => e.test === showTests && gaps?.[e.id] === "absent").length;
  const event = events.find((e) => e.id === (eventChoice?.id ?? open?.event.id))
    ?? (showTests ? null : (latestEvent(events) ?? null));
  const sessions = useLoad(event && category ? `${event.id}/${category.id}` : null, () => fetchSessions(event!.id, category!.id));

  const visible = events.filter((e) => e.test === showTests);
  const choose = (session: Session) => {
    setPickerOpen(false);
    void load(session.id);
  };

  return (
    <Dialog title="Choose a session" onClose={() => setPickerOpen(false)} wide>
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-border-subtle px-3 py-3 text-sm">
        <label>
          <span className="sr-only">Season</span>
          <select
            value={year ?? ""}
            onChange={(e) => { setYear(Number(e.target.value)); setEvent(null); }}
            disabled={!seasons.value}
            className="h-9 rounded border border-border-subtle bg-surface-elevated px-2 font-semibold"
          >
            {seasons.value?.seasons.map((s) => {
              const soon = seasons.value!.upcoming.has(s.year);
              return <option key={s.id} value={s.year} disabled={soon}>{soon ? `${s.year}, coming soon` : s.year}</option>;
            })}
          </select>
        </label>
        <div role="group" aria-label="Category" className="flex">
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={c.id === category?.id}
              onClick={() => setCategory(categoryName(c.name))}
              className={`h-9 rounded px-3 transition-colors ${
                c.id === category?.id ? "bg-surface-elevated font-semibold" : "text-text-secondary hover:text-text-primary"
              }`}
            >
              {categoryName(c.name)}
            </button>
          ))}
        </div>
        <label className="ml-auto flex h-9 items-center gap-2 text-text-secondary">
          <input type="checkbox" checked={showTests} onChange={(e) => { setShowTests(e.target.checked); setEvent(null); }} className="size-4 accent-accent-fill" />
          Tests
        </label>
      </div>

      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] sm:h-[60dvh] sm:grid-cols-[3fr_2fr] sm:grid-rows-1">
        <div className="max-h-[36dvh] overflow-y-auto border-b border-border-subtle sm:max-h-none sm:border-r sm:border-b-0">
          {seasons.failed || calendar.failed ? (
            <Failed retry={seasons.failed ? seasons.retry : calendar.retry} />
          ) : !calendar.value ? (
            <ListSkeleton label="Loading the calendar" />
          ) : visible.length === 0 ? (
            <Empty>{showTests ? "No tests listed for this season." : "The calendar for this season is not out yet. Pick an earlier season."}</Empty>
          ) : (
            <ul>
              {visible.map((e) => {
                const upcoming = e.status === "NOT-STARTED";
                return (
                  <li key={e.id}>
                    <button
                      type="button"
                      disabled={upcoming}
                      aria-current={e.id === event?.id}
                      onClick={() => setEvent(e)}
                      className={`${item} ${e.id === event?.id ? "bg-surface-elevated" : "enabled:hover:bg-background"}`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{sentenceCase(e.additional_name || e.name)}</span>
                        <span className="block truncate text-xs text-text-secondary">{e.circuit.name}</span>
                      </span>
                      <span className="shrink-0 text-right text-xs text-text-secondary">
                        {formatDate(e.date_end)}
                        {upcoming && <span className="block">Upcoming</span>}
                        {gaps?.[e.id] === "race-cancelled" && <span className="block text-warning">Race cancelled</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
              {hidden > 0 && (
                <li className="border-t border-border-subtle px-3 py-3 text-xs text-text-secondary">
                  {hidden} {hidden === 1 ? "event" : "events"} without {category && categoryName(category.name)} sessions not shown.
                </li>
              )}
            </ul>
          )}
        </div>
        <div className="max-h-[36dvh] overflow-y-auto sm:max-h-none">
          {!event && !calendar.value ? (
            calendar.failed || seasons.failed ? null : <ListSkeleton label="Loading sessions" />
          ) : !event ? (
            <Empty>Pick a Grand Prix to see its sessions.</Empty>
          ) : sessions.failed ? (
            <Failed retry={sessions.retry} />
          ) : !sessions.value ? (
            <ListSkeleton label="Loading sessions" />
          ) : sessions.value.length === 0 ? (
            <Empty>No {category && categoryName(category.name)} sessions at this event.</Empty>
          ) : (
            <ul>
              {[...sessions.value].reverse().map((s) => (
                <li key={s.id}>
                  <button type="button" disabled={isCancelled(s)} onClick={() => choose(s)} aria-current={s.id === open?.id} className={`${item} ${s.id === open?.id ? "bg-surface-elevated" : "enabled:hover:bg-background"}`}>
                    <span className="font-medium">{sessionLabel(s)}</span>
                    <span className="text-xs text-text-secondary">{isCancelled(s) ? "Cancelled" : [s.condition?.track, /\d/.test(s.condition?.air ?? "") && s.condition?.air].filter(Boolean).join(", ")}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Dialog>
  );
}
