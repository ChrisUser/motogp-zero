"use client";

import { useEffect, useState, useCallback } from "react";
import { useSessionStore } from "@/stores/sessionStore";
import { useRaceStore } from "@/stores/raceStore";
import { useUiStore } from "@/stores/uiStore";
import {
  fetchSeasons,
  fetchEvents,
  fetchCategories,
  fetchSessions,
  fetchClassification,
  fetchStandings,
  fetchRiders,
} from "@/lib/motogp";
import { MIN_SEASON_YEAR } from "@/lib/constants";
import { getSessionLabel } from "@/types/motogp";
import type { Season, Event, Category, Session } from "@/types/motogp";
import { formatDate } from "@/lib/formatters";

type Step = "season" | "event" | "session";

export default function SessionPickerModal() {
  const store = useSessionStore();
  const raceStore = useRaceStore();
  const setSessionPickerOpen = useUiStore((s) => s.setSessionPickerOpen);

  const [step, setStep] = useState<Step>("season");
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<Season | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingSession, setLoadingSession] = useState(false);

  // Load seasons on mount
  useEffect(() => {
    setLoading(true);
    fetchSeasons()
      .then((data) => {
        const filtered = data
          .filter((s) => s.year >= MIN_SEASON_YEAR)
          .sort((a, b) => b.year - a.year);
        setSeasons(filtered);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleSeasonSelect = useCallback(async (season: Season) => {
    setSelectedSeason(season);
    setLoading(true);
    try {
      const [evts, cats] = await Promise.all([
        fetchEvents(season.id),
        fetchCategories(season.id),
      ]);
      setEvents(evts);
      setCategories(cats);
      // Default to MotoGP category
      const motogp = cats.find((c) => c.name === "MotoGP") ?? cats[0];
      setSelectedCategory(motogp ?? null);
      setStep("event");
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleEventSelect = useCallback(
    async (event: Event) => {
      if (!selectedCategory) return;
      setSelectedEvent(event);
      setLoading(true);
      try {
        const sess = await fetchSessions(event.id, selectedCategory.id);
        setSessions(sess);
        setStep("session");
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    },
    [selectedCategory],
  );

  const handleCategoryChange = useCallback(
    async (cat: Category) => {
      setSelectedCategory(cat);
      if (selectedEvent) {
        setLoading(true);
        try {
          const sess = await fetchSessions(selectedEvent.id, cat.id);
          setSessions(sess);
        } catch (e) {
          console.error(e);
        } finally {
          setLoading(false);
        }
      }
    },
    [selectedEvent],
  );

  const handleSessionLoad = useCallback(
    async (session: Session) => {
      if (!selectedSeason || !selectedEvent || !selectedCategory) return;
      setLoadingSession(true);
      try {
        const [classification, standings, riders] = await Promise.all([
          fetchClassification(session.id),
          fetchStandings(selectedSeason.id, selectedCategory.id),
          fetchRiders(selectedCategory.name),
        ]);

        store.setCurrentSeason(selectedSeason);
        store.setCurrentEvent(selectedEvent);
        store.setCurrentCategory(selectedCategory);
        store.setCurrentSession(session);
        store.setIsLive(session.status === "LIVE");

        raceStore.setClassification(classification);
        raceStore.setStandings(standings);
        raceStore.setRiders(riders);
        if (session.condition) {
          raceStore.setWeather(session.condition);
        }

        setSessionPickerOpen(false);
      } catch (e) {
        console.error(e);
      } finally {
        setLoadingSession(false);
      }
    },
    [selectedSeason, selectedEvent, selectedCategory, store, raceStore, setSessionPickerOpen],
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
      <div className="bg-surface rounded-lg border border-border-subtle w-full max-w-2xl max-h-[80vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border-subtle">
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold">Select Session</h2>
            {step !== "season" && (
              <button
                onClick={() => setStep(step === "session" ? "event" : "season")}
                className="text-sm text-text-secondary hover:text-text-primary transition-colors"
              >
                &larr; Back
              </button>
            )}
          </div>
          {store.currentSession && (
            <button
              onClick={() => setSessionPickerOpen(false)}
              className="text-text-secondary hover:text-text-primary text-xl leading-none"
            >
              &times;
            </button>
          )}
        </div>

        {/* Category tabs (shown on event/session step) */}
        {step !== "season" && categories.length > 0 && (
          <div className="flex px-6 pt-3 gap-1">
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => handleCategoryChange(cat)}
                className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
                  selectedCategory?.id === cat.id
                    ? "bg-accent text-white"
                    : "bg-surface-elevated text-text-secondary hover:text-text-primary"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading && (
            <div className="flex items-center justify-center py-12">
              <div className="w-6 h-6 border-2 border-accent border-t-transparent rounded-full animate-spin" />
            </div>
          )}

          {!loading && step === "season" && (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
              {seasons.map((season) => (
                <button
                  key={season.id}
                  onClick={() => handleSeasonSelect(season)}
                  className={`px-4 py-3 rounded text-center font-mono font-bold transition-colors ${
                    season.current
                      ? "bg-accent text-white"
                      : "bg-surface-elevated hover:bg-border-subtle text-text-primary"
                  }`}
                >
                  {season.year}
                </button>
              ))}
            </div>
          )}

          {!loading && step === "event" && (
            <div className="space-y-2">
              {events.map((event) => {
                const isPast = event.status === "FINISHED";
                const isDisabled = !isPast && event.status !== "LIVE";
                return (
                  <button
                    key={event.id}
                    onClick={() => !isDisabled && handleEventSelect(event)}
                    disabled={isDisabled}
                    className={`w-full flex items-center justify-between px-4 py-3 rounded transition-colors text-left ${
                      isDisabled
                        ? "opacity-40 cursor-not-allowed bg-surface"
                        : "bg-surface-elevated hover:bg-border-subtle"
                    }`}
                  >
                    <div>
                      <div className="font-medium text-text-primary">
                        {event.additional_name || event.short_name}
                      </div>
                      <div className="text-xs text-text-secondary">
                        {event.circuit.name} — {event.country.name}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-text-secondary font-mono">
                        {formatDate(event.date_start)}
                      </div>
                      {event.status === "LIVE" && (
                        <span className="text-xs text-accent font-bold">LIVE</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {!loading && step === "session" && (
            <div className="space-y-2">
              {sessions.map((session) => (
                <button
                  key={session.id}
                  onClick={() => handleSessionLoad(session)}
                  disabled={loadingSession}
                  className="w-full flex items-center justify-between px-4 py-3 rounded bg-surface-elevated hover:bg-border-subtle transition-colors text-left disabled:opacity-50"
                >
                  <div>
                    <div className="font-medium text-text-primary">
                      {getSessionLabel(session.type)}
                    </div>
                    <div className="text-xs text-text-secondary">
                      {formatDate(session.date)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {session.condition && (
                      <span className="text-xs text-text-secondary font-mono">
                        {session.condition.weather} · {session.condition.track}
                      </span>
                    )}
                    {session.status === "LIVE" && (
                      <span className="text-xs text-accent font-bold">LIVE</span>
                    )}
                    <span className="text-xs text-text-secondary uppercase">
                      {session.status}
                    </span>
                  </div>
                </button>
              ))}

              {loadingSession && (
                <div className="flex items-center justify-center py-6 gap-3">
                  <div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
                  <span className="text-sm text-text-secondary">Loading session data...</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
