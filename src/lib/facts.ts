import type { Classification, LapRecord } from "@/types/motogp";
import type { FastestLap } from "./replay";
import { formatMs, parseTime } from "./time";

/** Fastest lap of this session, from the published records */
export function fastestLap(records: LapRecord[], classification: Classification[]): FastestLap | null {
  const record = records.find((r) => r.type === "fastestLap");
  const timeMs = parseTime(record?.bestLap?.time);
  const entry = classification.find((e) => e.rider.full_name === record?.rider?.full_name);
  if (!entry || !timeMs || !record?.bestLap?.number) return null;
  return { number: entry.rider.number, lap: record.bestLap.number, timeMs };
}

export interface RaceFact {
  label: string;
  /** Race number, to select the rider */
  number: number;
  name: string;
  detail: string;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** What the published results say about a race, without any lap times */
export function raceFacts(classification: Classification[], grid: Map<number, number>, fastest: FastestLap | null): RaceFact[] {
  const facts: RaceFact[] = [];
  const add = (label: string, entry: Classification | undefined, detail: string) =>
    entry && facts.push({ label, number: entry.rider.number, name: entry.rider.full_name, detail });

  const winner = classification.find((e) => e.position === 1);
  const second = classification.find((e) => e.position === 2);
  const margin = parseTime(second?.gap?.first);
  add("Winner", winner, margin ? `by ${formatMs(margin)} s` : "");
  if (fastest) {
    const holder = classification.find((e) => e.rider.number === fastest.number);
    add("Fastest lap", holder, `${formatMs(fastest.timeMs)} on lap ${fastest.lap}`);
  }
  add("Pole position", classification.find((e) => grid.get(e.rider.number) === 1), "");

  const moved = classification.flatMap((e) => {
    const start = grid.get(e.rider.number);
    return start && e.position ? [{ e, start, gained: start - e.position }] : [];
  });
  const [up] = [...moved].sort((a, b) => b.gained - a.gained);
  const [down] = [...moved].sort((a, b) => a.gained - b.gained);
  if (up?.gained > 0) add("Most places gained", up.e, `${up.start} to ${up.e.position}`);
  if (down?.gained < 0) add("Most places lost", down.e, `${down.start} to ${down.e.position}`);

  for (const entry of classification) {
    const down = Number(entry.gap?.lap) || 0;
    if (entry.position === null) {
      add("Retired", entry, entry.total_laps > 0 ? `after ${plural(entry.total_laps, "lap")}` : "on the first lap");
    } else if (down > 0) add("Lapped", entry, plural(down, "lap"));
  }
  return facts;
}
