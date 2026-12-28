import { create } from "zustand";
import {
  ApiError, fetchClassification, fetchEvents, fetchCategories, fetchGrid,
  fetchLaps, fetchRiders, fetchSeasons, fetchSession, fetchSessions, fetchStandings,
} from "@/lib/api";
import { MIN_SEASON_YEAR } from "@/lib/constants";
import { fastestLap } from "@/lib/facts";
import type { RecordedRider, Recording } from "@/lib/laps";
import { buildLiveModel, buildRaceModel, raceEvents, type FastestLap, type RaceEvent, type RaceModel, type ReplayEntry } from "@/lib/replay";
import { isRace, preferredCategory } from "@/lib/session";
import type { Classification, GridEntry, LapRecord, LiveTiming, Rider, RiderStanding, SessionDetail } from "@/types/motogp";
import { useReplayStore } from "./replayStore";
import { useUiStore } from "./uiStore";

export interface SessionData {
  session: SessionDetail;
  classification: Classification[];
  records: LapRecord[];
  gridEntries: GridEntry[];
  /** Grid slot by race number */
  grid: Map<number, number>;
  recording: Recording | null;
  /** Recorded laps by race number; empty when they are not used */
  laps: Map<number, RecordedRider>;
  lapsStatus: "loading" | "ready" | "missing";
  fastest: FastestLap | null;
  names: Map<number, string>;
  entries: ReplayEntry[];
  model: RaceModel | null;
  events: RaceEvent[];
}

interface SessionState {
  status: "idle" | "loading" | "ready" | "error";
  error: string | null;
  /** The error is an outage: worth trying again without being asked */
  outage: boolean;
  data: SessionData | null;
  seasonId: string | null;
  standings: RiderStanding[] | null;
  /** Keyed by the riders-service id; reflects the newest grid, not the session's */
  riders: Map<string, Rider>;
  live: LiveTiming | null;
  liveStale: boolean;

  /** `quiet` keeps the current screen and selection until the new data is in */
  load: (sessionId: string, quiet?: boolean) => Promise<void>;
  /** Refetch results in place, e.g. once a live session ends */
  refresh: () => Promise<void>;
  loadLatestRace: () => Promise<void>;
  setLive: (live: LiveTiming | null, stale?: boolean) => void;
  setRecording: (sessionId: string, recording: Recording | null) => void;
}

function failure(error: unknown) {
  const outage = !(error instanceof ApiError && error.status < 500);
  return {
    status: "error" as const,
    outage,
    error: outage
      ? "MotoGP data is unreachable. Trying again every few seconds."
      : "This session does not exist or has no results.",
  };
}

/** Guards against an older, slower load overwriting a newer one */
let loadToken = 0;

const plain = (name: string) => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** The grid lists riders by id and name only; before the results, use names */
function gridByNumber({ gridEntries, classification, recording }: SessionData): Map<number, number> {
  const byId = new Map(classification.map((e) => [e.rider.id, e.rider.number]));
  const byName = new Map(recording?.riders.map((r) => [plain(r.name), r.number]));
  return new Map(
    gridEntries.flatMap(({ rider, qualifying_position }) => {
      const number = byId.get(rider.id) ?? byName.get(plain(rider.full_name));
      return number !== undefined && qualifying_position ? [[number, qualifying_position] as const] : [];
    }),
  );
}

function analyse(input: SessionData): SessionData {
  const data = { ...input, grid: gridByNumber(input) };
  const entries: ReplayEntry[] = data.classification.map((e) => ({
    number: e.rider.number,
    position: e.position,
    totalLaps: e.total_laps,
    time: e.time ?? null,
    gapFirst: e.gap?.first ?? null,
    grid: data.grid.get(e.rider.number) ?? null,
  }));
  const { recording } = data;
  const recorded = new Map((recording?.riders ?? []).map((r) => [r.number, r]));
  const common = {
    fastest: fastestLap(data.records, data.classification),
    names: new Map([
      ...(recording?.riders ?? []).map((r) => [r.number, r.name] as const),
      ...data.classification.map((e) => [e.rider.number, e.rider.full_name] as const),
    ]),
  };
  if (!isRace(data.session)) return { ...data, ...common, laps: recorded, entries, model: null, events: [] };
  if (entries.length === 0 && recording) {
    // Under way: the story so far, from the laps recorded up to now
    const live = buildLiveModel(recording, data.grid);
    return {
      ...data, ...common, laps: recorded, ...live,
      events: live.model ? raceEvents(live.model, live.entries, recording, false) : [],
    };
  }
  const model = buildRaceModel(entries, recording, common.fastest);
  // Too few laps to follow the race: the screen treats it as not recorded
  const used = model?.source === "recorded" && recording !== null;
  return {
    ...data, ...common, entries, model,
    laps: used ? recorded : new Map(),
    events: used ? raceEvents(model, entries, recording, true) : [],
  };
}

export const useSessionStore = create<SessionState>()((set, get) => ({
  status: "idle",
  error: null,
  outage: false,
  data: null,
  seasonId: null,
  standings: null,
  riders: new Map(),
  live: null,
  liveStale: false,

  load: async (sessionId, quiet = false) => {
    const token = ++loadToken;
    const current = () => token === loadToken;
    if (!quiet) {
      useReplayStore.getState().exit();
      set({ status: "loading", error: null, live: null, liveStale: false });
    }

    try {
      const session = await fetchSession(sessionId);
      // A session that has not started yet simply has no classification
      const results = await fetchClassification(sessionId, session.event.test).catch((error) => {
        if (error instanceof ApiError && error.status === 404) return { classification: [], records: [] };
        throw error;
      });
      if (!current()) return;
      const base: SessionData = {
        session, ...results, gridEntries: [], grid: new Map(), recording: null, laps: new Map(), lapsStatus: "loading",
        fastest: null, names: new Map(), entries: [], model: null, events: [],
      };
      if (!quiet) {
        useUiStore.setState({ selectedRider: results.classification[0]?.rider.number ?? null, comparedRider: null });
        set({ status: "ready", data: base, standings: null, seasonId: null });
      }
      window.history.replaceState(null, "", `?session=${sessionId}`);

      // Everything below is optional: a failure only leaves its panel empty.
      const optional = <T,>(request: Promise<T>, apply: (value: T) => void) =>
        request.then((value) => { if (current()) apply(value); }).catch((error) => console.warn(error));

      if (get().riders.size === 0) {
        void optional(fetchRiders(), (riders) => set({ riders: new Map(riders.map((r) => [r.id, r])) }));
      }
      void optional(
        fetchSeasons().then(async (seasons) => {
          const id = seasons.find((s) => String(s.year) === session.event.season)?.id;
          if (!id) return null;
          if (current()) set({ seasonId: id });
          return fetchStandings(id, session.category.id, "rider");
        }),
        (standings) => set({ standings: standings ?? [] }),
      ).then(() => { if (current() && get().standings === null) set({ standings: [] }); });

      const [grid, laps] = await Promise.allSettled([
        isRace(session) ? fetchGrid(session.event.id, session.category.id) : Promise.resolve([]),
        fetchLaps(sessionId),
      ]);
      if (!current()) return;
      const recording = laps.status === "fulfilled" ? laps.value : null;
      set({
        data: analyse({
          ...base,
          gridEntries: grid.status === "fulfilled" ? grid.value : [],
          recording,
          lapsStatus: recording ? "ready" : "missing",
        }),
      });
    } catch (error) {
      if (current() && !quiet) set(failure(error));
    }
  },

  refresh: async () => {
    const id = get().data?.session.id;
    if (id) await get().load(id, true);
  },

  loadLatestRace: async () => {
    const token = ++loadToken;
    set({ status: "loading", error: null });
    try {
      const seasons = (await fetchSeasons())
        .filter((s) => s.year >= MIN_SEASON_YEAR)
        .sort((a, b) => b.year - a.year);
      // In winter the newest season has no finished race yet
      for (const season of seasons.slice(0, 2)) {
        const event = (await fetchEvents(season.id))
          .filter((e) => !e.test && e.status === "FINISHED")
          .sort((a, b) => b.date_start.localeCompare(a.date_start))[0];
        if (!event) continue;
        const category = preferredCategory(await fetchCategories(season.id));
        if (!category) continue;
        const sessions = (await fetchSessions(event.id, category.id)).filter((s) => s.status !== "CANCELLED");
        // A cancelled race leaves the sprint as the latest one run
        const race = sessions.find((s) => s.type === "RAC") ?? sessions.find((s) => s.type === "SPR");
        if (token !== loadToken) return;
        if (race) return get().load(race.id);
      }
      throw new Error("No finished race found");
    } catch (error) {
      if (token === loadToken) set(failure(error));
    }
  },

  setLive: (live, liveStale = false) => set({ live, liveStale }),

  setRecording: (sessionId, recording) => {
    const { data } = get();
    if (!data || data.session.id !== sessionId || data.lapsStatus === "loading") return;
    if (!recording || recording.updatedAt === data.recording?.updatedAt) return;
    set({ data: analyse({ ...data, recording, lapsStatus: "ready" }) });
  },
}));
