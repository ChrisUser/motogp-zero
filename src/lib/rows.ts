import type { Classification, LiveTiming, Rider } from "@/types/motogp";
import { liveRiderName, type RecordedRider } from "./laps";
import type { RaceModel, RiderState } from "./replay";
import { teamColor } from "./teams";
import { formatMs, parseTime } from "./time";

/** One line of the timing tower, whatever the data comes from */
export interface TimingRow {
  number: number;
  name: string;
  surname: string;
  /** Surname, with the initial when it is not unique */
  label: string;
  team: string;
  color: string;
  textColor: string;
  position: number | null;
  /** Behind the leader / behind the rider ahead, ready to display */
  gap: string;
  interval: string;
  /** Milliseconds behind the leader, when on the same basis as the map */
  gapMs: number | null;
  /** Last column: see `lastColumn` */
  time: string;
  isBestTime: boolean;
  status: "ok" | "pit" | "out";
  /** Places gained from the grid */
  gained: number | null;
  lap: number | null;
}

export function splitName(fullName: string): { name: string; surname: string } {
  const [name, ...rest] = fullName.trim().split(/\s+/);
  return rest.length > 0 ? { name, surname: rest.join(" ") } : { name: "", surname: name };
}

/** Best measured lap; the standing start and laps through the pits do not count */
export function bestLapMs(rider: RecordedRider | undefined): number | null {
  const valid = (rider?.laps ?? []).flatMap((l) => (l.n > 1 && !l.pit && l.timeMs !== null ? [l.timeMs] : []));
  return valid.length > 0 ? Math.min(...valid) : null;
}

/** Two riders can share a surname: add the initial, as on the broadcast */
export function disambiguate(rows: TimingRow[]): TimingRow[] {
  const count = new Map<string, number>();
  for (const { surname } of rows) count.set(surname, (count.get(surname) ?? 0) + 1);
  return rows.map((row) =>
    count.get(row.surname)! > 1 && row.name ? { ...row, label: `${row.name[0]}. ${row.surname}` } : row,
  );
}

const plus = (ms: number) => `+${formatMs(ms)}`;
const lapsText = (laps: number) => `+${laps} ${laps === 1 ? "lap" : "laps"}`;

export interface RowContext {
  classification: Classification[];
  grid: Map<number, number>;
  laps: Map<number, RecordedRider>;
  isRace: boolean;
}

export type LastColumn = "Best lap" | "Last lap" | "Points" | "Lap";

/** Never a lap time that was not measured */
export function lastColumn(mode: "live" | "replay" | "results", isRace: boolean, recorded: boolean): LastColumn {
  if (!isRace) return "Best lap";
  if (mode === "live") return "Last lap";
  if (recorded) return mode === "replay" ? "Last lap" : "Best lap";
  return mode === "replay" ? "Lap" : "Points";
}

function identity(entry: Classification) {
  const team = entry.team?.name ?? "";
  const names = splitName(entry.rider.full_name);
  return { number: entry.rider.number, ...names, label: names.surname, team, ...teamColor(team) };
}

const gainedFrom = (grid: number | undefined, position: number | null) =>
  grid !== undefined && position !== null ? grid - position : null;

export function resultRows({ classification, grid, laps, isRace }: RowContext): TimingRow[] {
  const bests = classification.map((e) =>
    isRace ? bestLapMs(laps.get(e.rider.number)) : parseTime(e.best_lap?.time ?? e.time),
  );
  const best = Math.min(...bests.filter((b) => b !== null));
  let previous: { gapMs: number; lapsDown: number } | null = null;

  return classification.map((entry, i) => {
    const out = isRace && entry.position === null;
    const gapMs = parseTime(entry.gap?.first) ?? 0;
    const lapsDown = isRace ? Number(entry.gap?.lap) || 0 : 0;
    const leader = entry.position === 1;
    let gap = "–";
    let interval = "–";
    if (out) gap = interval = entry.total_laps > 0 ? `Out, lap ${entry.total_laps}` : "Out, lap 1";
    else if (leader) gap = interval = isRace ? "Winner" : "Fastest";
    else if (lapsDown > 0) {
      gap = lapsText(lapsDown);
      interval = previous && previous.lapsDown === lapsDown ? gap : lapsText(lapsDown - (previous?.lapsDown ?? 0));
    } else if (gapMs > 0) {
      gap = plus(gapMs);
      interval = plus(gapMs - (previous?.gapMs ?? 0));
    }
    if (!out) previous = { gapMs, lapsDown };
    return {
      ...identity(entry),
      position: entry.position,
      gap,
      interval,
      gapMs: out || lapsDown > 0 ? null : gapMs,
      time: isRace && laps.size === 0 ? String(entry.points || "–") : formatMs(bests[i]),
      isBestTime: bests[i] !== null && bests[i] === best,
      status: out ? "out" : "ok",
      gained: isRace ? gainedFrom(grid.get(entry.rider.number), entry.position) : null,
      lap: null,
    };
  });
}

/** Order kept by the recorder, for the minutes before results come out */
export function recordedRows(riders: Iterable<RecordedRider>, grid: Map<number, number>): TimingRow[] {
  const list = [...riders].sort((a, b) => (a.position ?? 99) - (b.position ?? 99));
  const bests = list.map(bestLapMs);
  const best = Math.min(...bests.filter((b) => b !== null));
  return list.map((rider, i) => {
    const names = splitName(rider.name);
    return {
      number: rider.number, ...names, label: names.surname, team: "", ...teamColor(null),
      position: rider.position, gap: "–", interval: "–", gapMs: null,
      time: formatMs(bests[i]), isBestTime: bests[i] !== null && bests[i] === best,
      status: "ok", gained: gainedFrom(grid.get(rider.number), rider.position), lap: null,
    };
  });
}

export function replayRows(context: RowContext, model: RaceModel, states: RiderState[]): TimingRow[] {
  const entries = new Map(context.classification.map((e) => [e.rider.number, e]));
  const started = states.some((s) => s.progress > 0);
  const estimated = model.source === "estimated";
  return states.flatMap((state) => {
    const entry = entries.get(state.number);
    if (!entry) return [];
    const out = state.status === "out";
    const leader = state.position === 1;
    const show = (ms: number | null) => {
      if (out) return "Out";
      if (leader) return "Leader";
      if (!started) return "–";
      if (ms === null) return "–";
      // Thousandths would suggest a measurement
      return estimated ? `~${(ms / 1000).toFixed(1)}` : plus(ms);
    };
    const recordedLap = context.laps.get(state.number)?.laps[Math.floor(state.progress) - 1];
    return [
      {
        ...identity(entry),
        position: out ? null : state.position,
        gap: state.lapsDown > 0 && !out ? lapsText(state.lapsDown) : show(state.gapMs),
        interval: show(state.intervalMs),
        gapMs: state.gapMs,
        time: estimated ? String(state.lap) : formatMs(recordedLap?.timeMs),
        isBestTime: false,
        status: out ? "out" : "ok",
        gained: started && !out ? gainedFrom(context.grid.get(state.number), state.position) : null,
        lap: state.lap,
      } satisfies TimingRow,
    ];
  });
}

export function liveRows(live: LiveTiming, grid: Map<number, number>, isRace: boolean): TimingRow[] {
  const riders = Object.values(live.rider).sort((a, b) => a.pos - b.pos);
  const times = riders.map((r) => parseTime(isRace ? r.last_lap_time : r.lap_time));
  const best = Math.min(...riders.flatMap((r) => parseTime(r.lap_time) || []));
  const gapText = (value: string) => {
    const ms = parseTime(value);
    if (ms === null) return value || "–";
    return ms > 0 ? plus(ms) : "–";
  };
  return riders.map((rider, i) => {
    const number = Number(rider.rider_number);
    const leader = i === 0;
    const { name, surname } = liveRiderName(rider);
    return {
      number,
      name,
      surname,
      label: surname,
      team: rider.team_name,
      ...teamColor(rider.team_name, rider.color),
      position: rider.pos > 0 ? rider.pos : null,
      gap: leader ? "Leader" : gapText(rider.gap_first),
      interval: leader ? "Leader" : gapText(rider.gap_prev),
      gapMs: parseTime(rider.gap_first),
      time: times[i] ? formatMs(times[i]) : "–",
      isBestTime: times[i] !== null && times[i] === best,
      status: rider.on_pit ? "pit" : "ok",
      gained: isRace ? gainedFrom(grid.get(number), rider.pos) : null,
      lap: rider.last_lap ?? null,
    };
  });
}

/** The riders list describes next season's grid: use it for photos only */
export function riderPhoto(rider: Rider | undefined): string | null {
  const url = rider?.current_career_step?.pictures?.profile?.main;
  return url?.startsWith("https://photos.motogp.com/") ? url : null;
}
