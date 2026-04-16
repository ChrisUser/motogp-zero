import type {
  Season,
  Event,
  Category,
  Session,
  Classification,
  LiveTimingEntry,
  Rider,
  Standing,
} from "@/types/motogp";
import { API_BASE, REQUEST_SPACING_MS } from "./constants";

// ── Request queue (serial with spacing) ────────────────────────────────────

let lastRequestTime = 0;

async function queued<T>(url: string): Promise<T> {
  const now = Date.now();
  const elapsed = now - lastRequestTime;
  if (elapsed < REQUEST_SPACING_MS) {
    await new Promise((r) => setTimeout(r, REQUEST_SPACING_MS - elapsed));
  }
  lastRequestTime = Date.now();

  const res = await fetch(url);
  if (!res.ok) {
    throw new ApiError(res.status, `API error: ${res.status} ${res.statusText}`);
  }
  return res.json();
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

// ── API Functions ──────────────────────────────────────────────────────────

export async function fetchSeasons(): Promise<Season[]> {
  return queued(`${API_BASE}/results/seasons`);
}

export async function fetchEvents(seasonUuid: string): Promise<Event[]> {
  return queued(`${API_BASE}/results/events?seasonUuid=${seasonUuid}`);
}

export async function fetchCategories(seasonUuid: string): Promise<Category[]> {
  return queued(`${API_BASE}/results/categories?seasonUuid=${seasonUuid}`);
}

export async function fetchSessions(
  eventUuid: string,
  categoryUuid: string,
): Promise<Session[]> {
  return queued(
    `${API_BASE}/results/sessions?eventUuid=${eventUuid}&categoryUuid=${categoryUuid}`,
  );
}

/** Classification endpoint returns { classification: [...] } */
export async function fetchClassification(
  sessionId: string,
): Promise<Classification[]> {
  const data = await queued<{ classification: Classification[] }>(
    `${API_BASE}/results/session/${sessionId}/classification?test=false`,
  );
  return data.classification ?? [];
}

export async function fetchLiveTiming(): Promise<LiveTimingEntry[]> {
  return queued(`${API_BASE}/timing-gateway/livetiming-lite`);
}

/** Fetches all riders, filters to category, and fills missing photos from career history */
export async function fetchRiders(categoryName: string): Promise<Rider[]> {
  const all = await queued<Rider[]>(`${API_BASE}/riders`);
  const filtered = all.filter(
    (r) =>
      r.current_career_step?.category?.name === categoryName &&
      r.current_career_step?.in_grid,
  );

  // For riders missing a profile photo, fetch detail and backfill from career
  const needPhoto = filtered.filter(
    (r) => !r.current_career_step?.pictures?.profile?.main,
  );

  await Promise.all(
    needPhoto.map(async (r) => {
      try {
        const detail = await queued<{
          career: Array<{
            pictures?: { profile?: { main?: string | null } };
            season: number;
          }>;
        }>(`${API_BASE}/riders/${r.id}`);

        // Find the most recent career step with a photo
        const withPhoto = (detail.career ?? [])
          .filter((s) => s.pictures?.profile?.main)
          .sort((a, b) => b.season - a.season);

        if (withPhoto[0]?.pictures?.profile?.main) {
          r.current_career_step.pictures.profile.main =
            withPhoto[0].pictures.profile.main!;
        }
      } catch {
        // Ignore — rider will just show number fallback
      }
    }),
  );

  return filtered;
}

/** Standings endpoint returns { classification: [...] } */
export async function fetchStandings(
  seasonUuid: string,
  categoryUuid: string,
): Promise<Standing[]> {
  const data = await queued<{ classification: Standing[] }>(
    `${API_BASE}/results/standings?seasonUuid=${seasonUuid}&categoryUuid=${categoryUuid}`,
  );
  return data.classification ?? [];
}

export async function fetchGrid(
  eventId: string,
  categoryId: string,
): Promise<unknown> {
  return queued(
    `${API_BASE}/results/event/${eventId}/category/${categoryId}/grid`,
  );
}
