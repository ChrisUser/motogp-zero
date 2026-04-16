import { create } from "zustand";
import type {
  Classification,
  LiveTimingEntry,
  Rider,
  Standing,
  RaceControlMessage,
  SessionCondition,
} from "@/types/motogp";

interface RaceState {
  riders: Map<number, Rider>;
  liveTimingEntries: Map<number, LiveTimingEntry>;
  classification: Classification[];
  standings: Standing[];
  raceControlMessages: RaceControlMessage[];
  weather: SessionCondition | null;

  setRiders: (riders: Rider[]) => void;
  setLiveTimingEntries: (entries: LiveTimingEntry[]) => void;
  setClassification: (classification: Classification[]) => void;
  setStandings: (standings: Standing[]) => void;
  addRaceControlMessage: (message: RaceControlMessage) => void;
  setWeather: (weather: SessionCondition | null) => void;
  reset: () => void;
}

export const useRaceStore = create<RaceState>()((set) => ({
  riders: new Map(),
  liveTimingEntries: new Map(),
  classification: [],
  standings: [],
  raceControlMessages: [],
  weather: null,

  setRiders: (riders) =>
    set({
      riders: new Map(riders.map((r) => [r.current_career_step.number, r])),
    }),

  setLiveTimingEntries: (entries) =>
    set({
      liveTimingEntries: new Map(entries.map((e) => [e.rider_number, e])),
    }),

  setClassification: (classification) => set({ classification }),
  setStandings: (standings) => set({ standings }),

  addRaceControlMessage: (message) =>
    set((state) => ({
      raceControlMessages: [...state.raceControlMessages, message],
    })),

  setWeather: (weather) => set({ weather }),

  reset: () =>
    set({
      riders: new Map(),
      liveTimingEntries: new Map(),
      classification: [],
      standings: [],
      raceControlMessages: [],
      weather: null,
    }),
}));
