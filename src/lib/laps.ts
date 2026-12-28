import type { LiveRider, LiveTiming } from "@/types/motogp";
import { parseTime } from "./time";

export interface RecordedLap {
  n: number;
  /** null when the lap went by between two readings of the feed */
  timeMs: number | null;
  /** Wall clock when the end of the lap was first seen, null if it was missed */
  seenAt: number | null;
  /** The rider was in the pits at some point of the lap */
  pit: boolean;
}

export interface RecordedRider {
  number: number;
  name: string;
  /** Latest place in the feed */
  position: number | null;
  /** Contiguous from lap 1; missed laps are there with a null time */
  laps: RecordedLap[];
  /** Seen in the pits since the last crossing of the line */
  pitSince: boolean;
}

export interface Recording {
  version: 1;
  sessionId: string;
  updatedAt: number;
  /** The feed declared the session finished while we were recording */
  complete: boolean;
  /** Times the lap count started over, as after a red flag */
  restarts: number;
  /** Race distance announced by the feed, null when it gives none */
  distance: number | null;
  riders: RecordedRider[];
}

const MAX_RIDERS = 60;
const MAX_LAPS = 300;

export function emptyRecording(sessionId: string): Recording {
  return { version: 1, sessionId, updatedAt: 0, complete: false, restarts: 0, distance: null, riders: [] };
}

const titleCase = (name: string) =>
  name.trim().toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (c) => c.toUpperCase());

export const liveRiderName = (r: Pick<LiveRider, "rider_name" | "rider_surname">) =>
  ({ name: r.rider_name?.trim() ?? "", surname: titleCase(r.rider_surname ?? "") });

function completedLaps(rider: LiveRider): number {
  const laps = Number(rider.last_lap ?? 0);
  return Number.isInteger(laps) && laps > 0 && laps <= MAX_LAPS ? laps : 0;
}

/**
 * Fold one reading of the live feed into the recording.
 * `last_lap` / `last_lap_time` are the latest completed lap; `num_lap` and
 * `lap_time` are the best one and are not used here.
 * Returns the same object when nothing changed.
 */
export function applySnapshot(recording: Recording, live: LiveTiming, now: number): Recording {
  const feed = Object.values(live.rider ?? {})
    .filter((r) => /^\d{1,3}$/.test(r.rider_number ?? ""))
    .slice(0, MAX_RIDERS);
  const known = new Map(recording.riders.map((r) => [r.number, r]));

  // Everybody's count dropping means the race was started again
  const compared = feed.flatMap((r) => {
    const before = known.get(Number(r.rider_number))?.laps.length ?? 0;
    return before > 0 ? [completedLaps(r) < before] : [];
  });
  const restarted = compared.length > 0 && compared.filter(Boolean).length > compared.length / 2;
  if (restarted) known.clear();

  let changed = restarted;
  for (const entry of feed) {
    const number = Number(entry.rider_number);
    const before = known.get(number);
    const { name, surname } = liveRiderName(entry);
    const next: RecordedRider = before
      ? { ...before, laps: before.laps }
      : { number, name: `${name} ${surname}`.trim(), position: null, laps: [], pitSince: false };

    next.position = entry.pos > 0 ? entry.pos : null;
    const inPit = entry.on_pit === true;
    const count = completedLaps(entry);
    const timeMs = parseTime(entry.last_lap_time) || null;

    if (count < next.laps.length) {
      // A correction for this rider only
      next.laps = next.laps.slice(0, count);
    } else if (count > next.laps.length) {
      const missed = Array.from({ length: count - next.laps.length - 1 }, (_, i): RecordedLap => ({
        n: next.laps.length + i + 1, timeMs: null, seenAt: null,
        // A pit stop seen before the gap belongs to the lap under way at the time
        pit: i === 0 && next.pitSince,
      }));
      next.laps = [...next.laps, ...missed, { n: count, timeMs, seenAt: now, pit: inPit || (missed.length === 0 && next.pitSince) }];
      next.pitSince = inPit;
    } else if (count > 0) {
      const last = next.laps[count - 1];
      if (timeMs !== null && last.timeMs !== timeMs) next.laps = [...next.laps.slice(0, -1), { ...last, timeMs }];
    }
    next.pitSince ||= inPit;

    if (
      !before || before.laps !== next.laps || before.position !== next.position || before.pitSince !== next.pitSince
    ) {
      known.set(number, next);
      changed = true;
    }
  }

  const complete = live.head.session_status_id === "F";
  const distance = live.head.num_laps > 0 ? live.head.num_laps : recording.distance;
  if (!changed && complete === recording.complete && distance === recording.distance) return recording;
  return {
    ...recording,
    updatedAt: now,
    complete,
    distance,
    restarts: recording.restarts + (restarted ? 1 : 0),
    riders: [...known.values()],
  };
}

/** Join what is on disk with what was read before its id was known */
export function mergeRecordings(stored: Recording, recent: Recording): Recording {
  const riders = new Map(stored.riders.map((r) => [r.number, r]));
  for (const rider of recent.riders) {
    const before = riders.get(rider.number);
    // Fewer laps than on disk: the race has started again since
    if (!before || before.laps.length > rider.laps.length) riders.set(rider.number, rider);
    else {
      const laps = rider.laps.map((lap, i) => (lap.timeMs === null ? (before.laps[i] ?? lap) : lap));
      riders.set(rider.number, { ...rider, laps });
    }
  }
  return { ...recent, restarts: stored.restarts + recent.restarts, riders: [...riders.values()] };
}

export const hasLaps = (recording: Recording): boolean =>
  recording.riders.some((r) => r.laps.some((l) => l.timeMs !== null));

/** Check a recording read back from disk; null when it is not one of ours */
export function parseRecording(value: unknown, sessionId: string): Recording | null {
  const r = value as Partial<Recording> | null;
  const valid =
    r?.version === 1 &&
    r.sessionId === sessionId &&
    typeof r.updatedAt === "number" &&
    Array.isArray(r.riders) &&
    r.riders.length <= MAX_RIDERS &&
    r.riders.every(
      (rider) =>
        Number.isInteger(rider?.number) &&
        typeof rider.name === "string" &&
        Array.isArray(rider.laps) &&
        rider.laps.length <= MAX_LAPS &&
        rider.laps.every(
          (lap, i) =>
            lap?.n === i + 1 &&
            (lap.timeMs === null || typeof lap.timeMs === "number") &&
            (lap.seenAt === null || typeof lap.seenAt === "number"),
        ),
    );
  if (!valid) return null;
  return { ...(r as Recording), complete: r.complete === true, restarts: Number(r.restarts) || 0, distance: Number(r.distance) || null };
}
