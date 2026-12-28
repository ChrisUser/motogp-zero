"use client";

import { useMemo } from "react";
import { raceStateAt, type RiderState } from "@/lib/replay";
import { disambiguate, lastColumn, liveRows, recordedRows, replayRows, resultRows, type LastColumn, type TimingRow } from "@/lib/rows";
import { isRace } from "@/lib/session";
import { useReplayStore } from "@/stores/replayStore";
import { useSessionStore } from "@/stores/sessionStore";

/** Panels refresh five times per second; only the map runs at frame rate */
const STEP_MS = 200;

export function useReplayTime(): number | null {
  return useReplayStore((s) => {
    if (!s.active) return null;
    if (s.elapsedMs >= s.totalMs) return s.totalMs;
    const step = STEP_MS * s.speed;
    return s.playing ? Math.floor(s.elapsedMs / step) * step : s.elapsedMs;
  });
}

/** The replay has not reached the finish: results would be spoilers */
export function useSpoilerGuard(): boolean {
  return useReplayStore((s) => s.active && s.elapsedMs < s.totalMs);
}

export interface Timing {
  mode: "live" | "replay" | "results";
  rows: TimingRow[];
  states: Map<number, RiderState>;
  column: LastColumn;
}

export function useTiming(): Timing {
  const data = useSessionStore((s) => s.data);
  const live = useSessionStore((s) => s.live);
  const elapsedMs = useReplayTime();

  return useMemo(() => {
    const none = new Map<number, RiderState>();
    if (!data) return { mode: "results", rows: [], states: none, column: "Best lap" };
    const race = isRace(data.session);
    const recorded = data.laps.size > 0;
    if (live) return { mode: "live", rows: disambiguate(liveRows(live, data.grid, race)), states: none, column: lastColumn("live", race, recorded) };
    if (data.classification.length === 0) {
      return { mode: "results", rows: disambiguate(recordedRows(data.laps.values(), data.grid)), states: none, column: "Best lap" };
    }
    const context = { classification: data.classification, grid: data.grid, laps: data.laps, isRace: race };
    if (elapsedMs === null || !data.model) {
      return { mode: "results", rows: disambiguate(resultRows(context)), states: none, column: lastColumn("results", race, recorded) };
    }
    const states = raceStateAt(data.model, elapsedMs);
    return {
      mode: "replay",
      rows: disambiguate(replayRows(context, data.model, states)),
      states: new Map(states.map((s) => [s.number, s])),
      column: lastColumn("replay", race, recorded),
    };
  }, [data, live, elapsedMs]);
}
