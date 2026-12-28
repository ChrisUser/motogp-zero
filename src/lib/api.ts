import type {
  Category, Classification, GrandPrix, GridEntry, GroupStanding, LapRecord, LiveTiming,
  Rider, RiderStanding, Season, Session, SessionDetail,
} from "@/types/motogp";
import type { Recording } from "./laps";

import type { Gaps } from "./season";

export class ApiError extends Error {
  constructor(public status: number) {
    super(`Request failed (${status})`);
  }
}

async function get<T>(path: string): Promise<T> {
  const response = await fetch(path);
  if (!response.ok) throw new ApiError(response.status);
  return response.json();
}

const motogp = <T>(path: string) => get<T>(`/api/motogp/${path}`);

export const fetchSeasons = () => motogp<Season[]>("results/seasons");

export const fetchEvents = (seasonId: string) => motogp<GrandPrix[]>(`results/events?seasonUuid=${seasonId}`);

export const fetchCategories = (seasonId: string) =>
  motogp<Category[]>(`results/categories?seasonUuid=${seasonId}`);

export const fetchSessions = (eventId: string, categoryId: string) =>
  motogp<Session[]>(`results/sessions?eventUuid=${eventId}&categoryUuid=${categoryId}`);

export const fetchGaps = (seasonId: string, categoryId: string) => get<Gaps>(`/api/gaps/${seasonId}/${categoryId}`);

export const fetchSession = (id: string) => motogp<SessionDetail>(`results/sessions/${id}`);

export async function fetchClassification(id: string, test: boolean) {
  const data = await motogp<{ classification?: Classification[] | null; records?: LapRecord[] | null }>(
    `results/session/${id}/classification?test=${test}`,
  );
  return { classification: data.classification ?? [], records: data.records ?? [] };
}

export const fetchGrid = (eventId: string, categoryId: string) =>
  motogp<GridEntry[]>(`results/event/${eventId}/category/${categoryId}/grid`);

export type StandingType = "rider" | "team" | "constructor";

export async function fetchStandings<T extends StandingType>(
  seasonId: string,
  categoryId: string,
  type: T,
): Promise<(T extends "rider" ? RiderStanding : GroupStanding)[]> {
  const data = await motogp<{ classification: Record<string, never[] | null> }>(
    `results/world-standings?season=${seasonId}&category=${categoryId}&type=${type}`,
  );
  return data.classification?.[type] ?? [];
}

export const fetchRiders = () => motogp<Rider[]>("riders");

export const fetchLiveTiming = () => motogp<LiveTiming>("timing-gateway/livetiming-lite");

/** Laps recorded while the session was running; null when there are none */
export const fetchLaps = (id: string) => get<Recording | null>(`/api/laps/${id}`);
