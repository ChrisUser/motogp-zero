import { create } from "zustand";
import type { Season, Event, Session, Category } from "@/types/motogp";

interface SessionState {
  currentSeason: Season | null;
  currentEvent: Event | null;
  currentSession: Session | null;
  currentCategory: Category | null;
  seasons: Season[];
  events: Event[];
  sessions: Session[];
  categories: Category[];
  isLive: boolean;

  setSeasons: (seasons: Season[]) => void;
  setCurrentSeason: (season: Season) => void;
  setEvents: (events: Event[]) => void;
  setCurrentEvent: (event: Event) => void;
  setSessions: (sessions: Session[]) => void;
  setCurrentSession: (session: Session) => void;
  setCategories: (categories: Category[]) => void;
  setCurrentCategory: (category: Category) => void;
  setIsLive: (isLive: boolean) => void;
  reset: () => void;
}

const initialState = {
  currentSeason: null,
  currentEvent: null,
  currentSession: null,
  currentCategory: null,
  seasons: [],
  events: [],
  sessions: [],
  categories: [],
  isLive: false,
};

export const useSessionStore = create<SessionState>()((set) => ({
  ...initialState,

  setSeasons: (seasons) => set({ seasons }),
  setCurrentSeason: (season) =>
    set({ currentSeason: season, events: [], sessions: [], currentEvent: null, currentSession: null }),
  setEvents: (events) => set({ events }),
  setCurrentEvent: (event) =>
    set({ currentEvent: event, sessions: [], currentSession: null }),
  setSessions: (sessions) => set({ sessions }),
  setCurrentSession: (session) => set({ currentSession: session }),
  setCategories: (categories) => set({ categories }),
  setCurrentCategory: (category) =>
    set({ currentCategory: category, sessions: [], currentSession: null }),
  setIsLive: (isLive) => set({ isLive }),
  reset: () => set(initialState),
}));
