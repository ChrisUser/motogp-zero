import type { RecordedRider, Recording } from "./laps";
import { parseTime } from "./time";

/** What the replay needs to know about each rider */
export interface ReplayEntry {
  number: number;
  /** Final classification, null when not classified */
  position: number | null;
  totalLaps: number;
  time: string | null;
  gapFirst: string | null;
  /** Grid slot, when known */
  grid: number | null;
}

/** The one lap time published for every race */
export interface FastestLap {
  number: number;
  lap: number;
  timeMs: number;
}

interface Track {
  number: number;
  /** Order used while nobody has moved yet */
  gridOrder: number;
  classified: boolean;
  /** Strictly increasing timing points: elapsed ms ↔ laps covered */
  times: number[];
  laps: number[];
}

export interface RaceModel {
  /** "recorded": laps measured during the race. "estimated": average pace. */
  source: "recorded" | "estimated";
  /** Some laps were missed while recording and are placed approximately */
  partial: boolean;
  totalMs: number;
  totalLaps: number;
  tracks: Track[];
  /** Elapsed ms at which the leader completes each lap (index 0 = lap 1) */
  leaderLapEnds: number[];
}

export interface RiderState {
  number: number;
  position: number;
  /** Laps covered, fraction included */
  progress: number;
  /** 1-based lap in progress */
  lap: number;
  /** 0–1 around the current lap */
  fraction: number;
  status: "running" | "finished" | "out";
  /** To the leader; whole laps when lapped */
  gapMs: number | null;
  intervalMs: number | null;
  lapsDown: number;
  lastLapMs: number | null;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function officialTime(entry: ReplayEntry, winner: ReplayEntry | undefined): number | null {
  const own = parseTime(entry.time);
  const total = parseTime(winner?.time);
  // The winner's gap is zero, a lapped or retired rider's says nothing
  if (own !== null && (entry.position === null || entry.totalLaps !== winner?.totalLaps)) return own;
  if (entry.position === null || total === null) return own;
  return total + (parseTime(entry.gapFirst) ?? 0);
}

/**
 * Wall clock of the start of the race, as the recorder would have seen it.
 * The feed is read every few seconds, so each lap is seen a little late;
 * the median delay is included here and cancels out when placing a lap.
 */
function startOnClock(riders: Map<number, RecordedRider>, entries: ReplayEntry[], winner?: ReplayEntry): number | null {
  const starts: number[] = [];
  for (const { laps } of riders.values()) {
    let elapsed = 0;
    for (const lap of laps) {
      if (lap.timeMs === null) break;
      elapsed += lap.timeMs;
      if (lap.seenAt !== null) starts.push(lap.seenAt - elapsed);
    }
  }
  if (starts.length === 0) {
    // Recording began with the race under way: work back from the finish
    for (const entry of entries) {
      const seen = riders.get(entry.number)?.laps[entry.totalLaps - 1]?.seenAt;
      const total = officialTime(entry, winner);
      if (seen && total && entry.position !== null) starts.push(seen - total);
    }
  }
  return starts.length > 0 ? median(starts) : null;
}

/** Elapsed time at the end of each lap; null where it cannot be told */
function lapEnds(laps: RecordedRider["laps"], startAt: number | null): (number | null)[] {
  let elapsed: number | null = 0;
  return laps.map((lap) => {
    if (elapsed !== null && lap.timeMs !== null) elapsed += lap.timeMs;
    // After a missed lap, pick up from the moment this one was seen
    else elapsed = lap.seenAt !== null && startAt !== null ? lap.seenAt - startAt : null;
    return elapsed;
  });
}

const isMeasured = (rider: RecordedRider | undefined, laps: number) =>
  rider !== undefined && rider.laps.length >= laps && rider.laps.slice(0, laps).every((l) => l.timeMs !== null);

function makeTrack(entry: ReplayEntry, index: number, points: [ms: number, lap: number][], classified: boolean): Track {
  const times = [0];
  const laps = [0];
  for (const [ms, lap] of points) {
    if (ms > times[times.length - 1] && lap > laps[laps.length - 1]) {
      times.push(ms);
      laps.push(lap);
    }
  }
  return { number: entry.number, gridOrder: entry.grid ?? 1000 + index, classified, times, laps };
}

function makeModel(tracks: Track[], totalLaps: number, source: RaceModel["source"], partial: boolean): RaceModel | null {
  const leaderLapEnds: number[] = [];
  for (let lap = 1; lap <= totalLaps; lap++) {
    const ends = tracks.map((t) => timeAt(t, lap)).filter((t) => t !== null);
    if (ends.length === 0) break;
    leaderLapEnds.push(Math.min(...ends));
  }
  const timed = tracks.filter((t) => t.classified);
  if (leaderLapEnds.length === 0 || timed.length === 0) return null;
  const totalMs = Math.max(...timed.map((t) => t.times[t.times.length - 1]));
  return { source, partial, totalMs, totalLaps, tracks, leaderLapEnds };
}

function recordedModel(entries: ReplayEntry[], recording: Recording, final: boolean): RaceModel | null {
  const riders = new Map(recording.riders.map((r) => [r.number, r]));
  const winner = entries.find((e) => e.position === 1);
  const startAt = startOnClock(riders, entries, winner);
  let partial = false;

  const tracks = entries.map((entry, index) => {
    // Laps after the flag are not part of the race
    const rider = riders.get(entry.number);
    const laps = rider?.laps.slice(0, entry.totalLaps) ?? [];
    if (!isMeasured(rider, entry.totalLaps)) partial = true;
    const points = lapEnds(laps, startAt).flatMap((ms, i): [number, number][] => (ms === null ? [] : [[ms, i + 1]]));
    // The end is published: use it if the recording stops short of it
    const total = final ? officialTime(entry, winner) : null;
    if (total !== null && laps.length < entry.totalLaps) points.push([total, entry.totalLaps]);
    return makeTrack(entry, index, points, final ? entry.position !== null : true);
  });
  const totalLaps = final ? winner!.totalLaps : (recording.distance ?? Math.max(...entries.map((e) => e.totalLaps)));
  return makeModel(tracks, totalLaps, "recorded", partial);
}

/** Enough of the race was recorded for its order to mean something */
function covers(recording: Recording, entries: ReplayEntry[]): boolean {
  const expected = entries.reduce((sum, e) => sum + e.totalLaps, 0);
  const riders = new Map(recording.riders.map((r) => [r.number, r]));
  const measured = entries.reduce(
    (sum, e) => sum + (riders.get(e.number)?.laps.slice(0, e.totalLaps).filter((l) => l.timeMs !== null).length ?? 0),
    0,
  );
  return expected > 0 && measured / expected >= 0.8;
}

function estimatedModel(entries: ReplayEntry[], winner: ReplayEntry, fastest: FastestLap | null): RaceModel | null {
  const tracks = entries.map((entry, index) => {
    const total = officialTime(entry, winner);
    if (total === null || entry.totalLaps < 1) return makeTrack(entry, index, [], entry.position !== null);
    const points: [number, number][] = [];
    if (fastest?.number === entry.number && fastest.lap <= entry.totalLaps && entry.totalLaps > 1) {
      // One lap is known: spread the rest of the time over the others
      const pace = (total - fastest.timeMs) / (entry.totalLaps - 1);
      const before = pace * (fastest.lap - 1);
      points.push([before, fastest.lap - 1], [before + fastest.timeMs, fastest.lap]);
    }
    points.push([total, entry.totalLaps]);
    return makeTrack(entry, index, points, entry.position !== null);
  });
  return makeModel(tracks, winner.totalLaps, "estimated", false);
}

export function buildRaceModel(
  entries: ReplayEntry[],
  recording: Recording | null,
  fastest: FastestLap | null = null,
): RaceModel | null {
  const winner = entries.find((e) => e.position === 1);
  if (!winner || !parseTime(winner.time) || winner.totalLaps < 1) return null;
  const recorded = recording && covers(recording, entries) ? recordedModel(entries, recording, true) : null;
  return recorded ?? estimatedModel(entries, winner, fastest);
}

/** The race so far, while it is running and has no results yet */
export function buildLiveModel(recording: Recording, grid: Map<number, number>) {
  const limit = recording.distance ?? Infinity;
  const entries = [...recording.riders]
    .sort((a, b) => (a.position ?? 99) - (b.position ?? 99))
    .map((r): ReplayEntry => ({
      number: r.number,
      position: r.position,
      totalLaps: Math.min(r.laps.length, limit),
      time: null,
      gapFirst: null,
      grid: grid.get(r.number) ?? null,
    }));
  return { entries, model: entries.length > 0 ? recordedModel(entries, recording, false) : null };
}

/** Index of the last element ≤ value (arrays are increasing) */
function lastAtOrBelow(values: number[], value: number): number {
  let low = 0;
  let high = values.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (values[middle] <= value) low = middle;
    else high = middle - 1;
  }
  return low;
}

function interpolate(from: number[], to: number[], value: number): number {
  const i = lastAtOrBelow(from, value);
  if (i >= from.length - 1) return to[to.length - 1];
  return to[i] + ((value - from[i]) / (from[i + 1] - from[i])) * (to[i + 1] - to[i]);
}

function timeAt(track: Track, laps: number): number | null {
  return laps > track.laps[track.laps.length - 1] ? null : interpolate(track.laps, track.times, laps);
}

/** Elapsed time at which a rider ended a lap, null if they did not */
export function lapEndOf(model: RaceModel, number: number, lap: number): number | null {
  const track = model.tracks.find((t) => t.number === number);
  return track ? timeAt(track, lap) : null;
}

/** Order, gaps and position on track of every rider at a given race time */
export function raceStateAt(model: RaceModel, elapsedMs: number): RiderState[] {
  const states = model.tracks.map((track) => {
    const end = track.times[track.times.length - 1];
    const done = elapsedMs >= end;
    const progress = interpolate(track.times, track.laps, elapsedMs);
    const status = !done ? "running" : track.classified ? "finished" : "out";
    return { track, end, progress, status } as const;
  });

  states.sort((a, b) => {
    if ((a.status === "out") !== (b.status === "out")) return a.status === "out" ? 1 : -1;
    if (a.progress !== b.progress) return b.progress - a.progress;
    // Same distance: whoever got there first, or the grid before the start
    return (elapsedMs > 0 ? a.end - b.end : 0) || a.track.gridOrder - b.track.gridOrder;
  });

  const leader = states[0];
  const behind = (state: (typeof states)[number], ahead: (typeof states)[number]) => {
    const passed = timeAt(ahead.track, state.progress);
    if (passed === null) return null;
    return Math.max(0, Math.min(elapsedMs, state.end) - passed);
  };

  return states.map((state, index) => {
    const out = state.status === "out";
    const covered = Math.floor(state.progress);
    const onTrack = state.status === "running";
    const { times, laps } = state.track;
    const last = lastAtOrBelow(times, elapsedMs);
    return {
      number: state.track.number,
      position: index + 1,
      progress: state.progress,
      lap: onTrack ? covered + 1 : covered,
      fraction: onTrack ? state.progress - covered : 0,
      status: state.status,
      gapMs: out || index === 0 ? null : behind(state, leader),
      intervalMs: out || index === 0 ? null : behind(state, states[index - 1]),
      lapsDown: out ? 0 : Math.floor(leader.progress - state.progress),
      // Only between two consecutive crossings of the line
      lastLapMs: last > 0 && laps[last] - laps[last - 1] === 1 ? times[last] - times[last - 1] : null,
    };
  });
}

/** Leader's lap at a given time, 1-based */
export function leaderLapAt(model: RaceModel, elapsedMs: number): number {
  const done = model.leaderLapEnds.filter((t) => t <= elapsedMs).length;
  return Math.min(done + 1, model.totalLaps);
}

/** Position of each rider at the end of every completed lap; index 0 is the grid */
export function lapChart(model: RaceModel, entries: ReplayEntry[]): Map<number, (number | null)[]> {
  const chart = new Map<number, (number | null)[]>(entries.map((e) => [e.number, [e.grid]]));
  for (let lap = 1; lap <= model.leaderLapEnds.length; lap++) {
    const order = model.tracks
      .map((track) => ({ number: track.number, time: timeAt(track, lap) }))
      .filter((r): r is { number: number; time: number } => r.time !== null)
      .sort((a, b) => a.time - b.time);
    const positions = new Map(order.map((r, i) => [r.number, i + 1]));
    for (const [number, row] of chart) row.push(positions.get(number) ?? null);
  }
  return chart;
}

export type RaceEventType = "lead" | "fastest" | "pit" | "out" | "penalty" | "finish";

export interface RaceEvent {
  timeMs: number;
  lap: number;
  type: RaceEventType;
  number: number;
  /** Lap time for "fastest", time added for "penalty" */
  valueMs?: number;
}

/** The race story, derived from recorded laps only (never from the estimate) */
export function raceEvents(model: RaceModel, entries: ReplayEntry[], recording: Recording, final: boolean): RaceEvent[] {
  if (model.source !== "recorded") return [];
  const events: RaceEvent[] = [];
  const trackOf = new Map(model.tracks.map((t) => [t.number, t]));
  const riderOf = new Map(recording.riders.map((r) => [r.number, r]));

  let leader = entries.find((e) => e.grid === 1)?.number ?? null;
  model.leaderLapEnds.forEach((timeMs, i) => {
    const first = model.tracks.find((t) => timeAt(t, i + 1) === timeMs);
    if (first && first.number !== leader) {
      events.push({ timeMs, lap: i + 1, type: "lead", number: first.number });
      leader = first.number;
    }
  });

  const crossings = entries.flatMap((entry) => {
    const track = trackOf.get(entry.number)!;
    return (riderOf.get(entry.number)?.laps.slice(0, entry.totalLaps) ?? []).flatMap((lap) => {
      const timeMs = timeAt(track, lap.n);
      return timeMs === null ? [] : [{ entry, lap, timeMs }];
    });
  });
  crossings.sort((a, b) => a.timeMs - b.timeMs);
  const inPit = new Set<number>();
  let best = Infinity;
  for (const { entry, lap, timeMs } of crossings) {
    if (lap.pit && !inPit.has(entry.number)) events.push({ timeMs, lap: lap.n, type: "pit", number: entry.number });
    if (lap.pit) inPit.add(entry.number);
    else inPit.delete(entry.number);
    // The first lap is from a standing start and never counts
    if (lap.n > 1 && !lap.pit && lap.timeMs !== null && lap.timeMs < best) {
      best = lap.timeMs;
      if (lap.n > 2) events.push({ timeMs, lap: lap.n, type: "fastest", number: entry.number, valueMs: best });
    }
  }

  if (final) {
    for (const entry of entries) {
      const track = trackOf.get(entry.number)!;
      const end = track.times[track.times.length - 1];
      if (entry.position === null) {
        events.push({ timeMs: end, lap: entry.totalLaps, type: "out", number: entry.number });
        continue;
      }
      if (entry.position === 1) events.push({ timeMs: end, lap: entry.totalLaps, type: "finish", number: entry.number });
      // Post-race penalties are whole seconds on top of the measured race time
      const official = officialTime(entry, entries.find((e) => e.position === 1));
      if (official === null || !isMeasured(riderOf.get(entry.number), entry.totalLaps)) continue;
      const added = official - end;
      const seconds = Math.round(added / 1000);
      if (seconds >= 1 && Math.abs(added - seconds * 1000) <= 5) {
        events.push({ timeMs: end, lap: entry.totalLaps, type: "penalty", number: entry.number, valueMs: seconds * 1000 });
      }
    }
  }
  return events.sort((a, b) => a.timeMs - b.timeMs);
}
