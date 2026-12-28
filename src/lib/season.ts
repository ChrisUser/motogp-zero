import type { GrandPrix, Season, Session } from "@/types/motogp";

const raced = (event: GrandPrix) => !event.test && event.status !== "NOT-STARTED";

export interface SeasonChoice {
  seasons: Season[];
  /** Announced seasons whose first Grand Prix has not started yet */
  upcoming: Set<number>;
  /** The latest season with something to watch */
  initial: Season | undefined;
}

/**
 * Next year's calendar is published in winter, long before its first race.
 * The calendar itself decides when a season opens, so nothing needs changing by hand.
 */
export async function seasonChoice(
  seasons: Season[],
  events: (seasonId: string) => Promise<GrandPrix[]>,
  now = new Date(),
): Promise<SeasonChoice> {
  const sorted = [...seasons].sort((a, b) => b.year - a.year);
  const thisYear = now.getUTCFullYear();
  const upcoming = new Set<number>();
  await Promise.all(
    sorted.filter((s) => s.year >= thisYear).map(async (s) => {
      // If the calendar cannot be read, only a future year is assumed closed.
      const started = await events(s.id).then((list) => list.some(raced), () => s.year <= thisYear);
      if (!started) upcoming.add(s.year);
    }),
  );
  return { seasons: sorted, upcoming, initial: sorted.find((s) => !upcoming.has(s.year)) };
}

/** The most recent Grand Prix that has started */
export const latestEvent = (events: GrandPrix[]): GrandPrix | undefined =>
  events.filter(raced).sort((a, b) => b.date_start.localeCompare(a.date_start))[0];

/** What is missing at an event, for one category; events in order are not listed */
export type Gap = "absent" | "race-cancelled";
export type Gaps = Record<string, Gap>;

export const isCancelled = (session: Pick<Session, "status">) => session.status === "CANCELLED";

export function gapOf(sessions: Pick<Session, "type" | "status">[]): Gap | null {
  if (sessions.length === 0) return "absent";
  const races = sessions.filter((s) => /^RAC/.test(s.type));
  return races.length > 0 && races.every(isCancelled) ? "race-cancelled" : null;
}
