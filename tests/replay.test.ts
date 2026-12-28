import { describe, expect, it } from "vitest";
import type { RecordedRider, Recording } from "@/lib/laps";
import { buildLiveModel, buildRaceModel, lapChart, leaderLapAt, raceEvents, raceStateAt, type ReplayEntry } from "@/lib/replay";

const START = 5_000_000;
/** The feed is read every few seconds: laps are seen late */
const DELAY = 1500;

const laps = (number: number, times: (number | null)[], pitOn?: number): RecordedRider => {
  let elapsed = 0;
  return {
    number, name: `Rider ${number}`, position: null, pitSince: false,
    laps: times.map((timeMs, i) => {
      elapsed += timeMs ?? 100_000;
      return { n: i + 1, timeMs, seenAt: timeMs === null ? null : START + elapsed + DELAY, pit: pitOn === i + 1 };
    }),
  };
};
const recording = (riders: RecordedRider[]): Recording => ({
  version: 1, sessionId: "x", updatedAt: 1, complete: true, restarts: 0, distance: null, riders,
});

const entry = (number: number, position: number | null, totalLaps: number, time: string, gap: string, grid: number): ReplayEntry => ({
  number, position, totalLaps, time, gapFirst: gap, grid,
});

// 1 leads lap 1, 2 passes on lap 2 and wins; 3 retires after lap 1; 4 is lapped
const entries = [
  entry(2, 1, 3, "05:02.000", "0.000", 2),
  entry(1, 2, 3, "05:20.000", "18.000", 1),
  entry(4, 3, 2, "05:10.000", "0.000", 4),
  entry(3, null, 1, "01:50.000", "0.000", 3),
];
const race = recording([
  laps(1, [100_000, 104_000, 100_000, 130_000]), // 304 s measured, 320 s official: +16 s penalty; the slow-down lap is not racing
  laps(2, [102_000, 101_000, 99_000]),
  laps(3, [110_000]),
  laps(4, [155_000, 155_000]),
]);

describe("race model from recorded laps", () => {
  const model = buildRaceModel(entries, race)!;
  const at = (ms: number) => raceStateAt(model, ms);
  const find = (ms: number, number: number) => at(ms).find((r) => r.number === number)!;

  it("is marked recorded and lasts until the last classified rider", () => {
    expect(model.source).toBe("recorded");
    expect(model.totalMs).toBe(310_000);
    expect(model.leaderLapEnds).toEqual([100_000, 203_000, 302_000]);
  });

  it("starts in grid order", () => {
    expect(at(0).map((r) => r.number)).toEqual([1, 2, 3, 4]);
  });

  it("shows overtakes and measured gaps at the line", () => {
    expect(at(102_000)[0].number).toBe(1);
    expect(find(102_000, 2).gapMs).toBeCloseTo(2000, 6);
    expect(at(204_000).slice(0, 2).map((r) => r.number)).toEqual([2, 1]);
    expect(find(204_000, 1).gapMs).toBeCloseTo(1000, 6);
    expect(find(204_000, 1).lastLapMs).toBe(104_000);
  });

  it("stops a rider who retires and puts them last", () => {
    const retired = find(200_000, 3);
    expect(retired).toMatchObject({ status: "out", progress: 1, position: 4, gapMs: null });
  });

  it("counts laps down and finishes everybody", () => {
    expect(find(301_000, 4).lapsDown).toBe(1);
    expect(at(310_000).filter((r) => r.status === "finished")).toHaveLength(3);
    expect(at(310_000).map((r) => r.number)).toEqual([2, 1, 4, 3]);
  });

  it("never goes backwards", () => {
    let last = 0;
    for (let ms = 0; ms <= 310_000; ms += 1000) {
      const { progress } = find(ms, 1);
      expect(progress).toBeGreaterThanOrEqual(last);
      last = progress;
    }
  });

  it("reports the leader's lap", () => {
    expect([0, 100_000, 310_000].map((ms) => leaderLapAt(model, ms))).toEqual([1, 2, 3]);
  });

  it("builds the lap chart, grid included", () => {
    const chart = lapChart(model, entries);
    expect(chart.get(1)).toEqual([1, 1, 2, 2]);
    expect(chart.get(2)).toEqual([2, 2, 1, 1]);
    expect(chart.get(3)).toEqual([3, 3, null, null]);
  });

  it("tells the race story", () => {
    const story = raceEvents(model, entries, race, true).map((e) => [e.type, e.number, e.lap]);
    expect(story).toContainEqual(["lead", 2, 2]);
    expect(story).toContainEqual(["out", 3, 1]);
    expect(story).toContainEqual(["finish", 2, 3]);
    expect(raceEvents(model, entries, race, true).find((e) => e.type === "penalty")).toMatchObject({ number: 1, valueMs: 16_000 });
    expect(story.filter(([type]) => type === "lead")).toHaveLength(1);
  });
});

describe("recordings with holes", () => {
  it("places a missed lap by the clock and flags it", () => {
    const holed = recording(race.riders.map((r) => (r.number === 2 ? laps(2, [102_000, null, 99_000]) : r)));
    const model = buildRaceModel(entries, holed)!;
    expect(model).toMatchObject({ source: "recorded", partial: true });
    // 102 + 100 (unknown, seen on the clock) + 99
    const winner = raceStateAt(model, 400_000).find((r) => r.number === 2)!;
    expect(winner.progress).toBe(3);
    expect(model.tracks.find((t) => t.number === 2)!.times.at(-1)).toBeCloseTo(301_000, -1);
    expect(raceStateAt(model, 302_000).find((r) => r.number === 2)!.lastLapMs).toBeNull();
  });

  it("works back from the finish when recording began late", () => {
    const long = [entry(1, 1, 10, "16:40.000", "0.000", 1), entry(2, 2, 10, "16:50.000", "10.000", 2)];
    const late = (number: number, lap: number): RecordedRider => {
      const rider = laps(number, Array.from({ length: 10 }, () => lap));
      rider.laps[0] = { n: 1, timeMs: null, seenAt: null, pit: false };
      return rider;
    };
    const model = buildRaceModel(long, recording([late(1, 100_000), late(2, 101_000)]))!;
    expect(model).toMatchObject({ source: "recorded", partial: true });
    expect(model.totalMs).toBeCloseTo(1_010_000, -1);
  });

  it("falls back to the estimate when too little was recorded", () => {
    expect(buildRaceModel(entries, recording([laps(2, [102_000])]))!.source).toBe("estimated");
  });
});

describe("race under way", () => {
  it("follows the recorded laps without results", () => {
    const partial: Recording = { ...recording([laps(1, [100_000, 104_000]), laps(2, [102_000, 101_000])]), complete: false, distance: 20 };
    const { entries: running, model } = buildLiveModel(partial, new Map([[1, 1], [2, 2]]));
    expect(model).toMatchObject({ source: "recorded", totalLaps: 20 });
    expect(lapChart(model!, running).get(2)).toEqual([2, 2, 1]);
    const story = raceEvents(model!, running, partial, false).map((e) => e.type);
    expect(story).toContain("lead");
    expect(story).not.toContain("out");
    expect(story).not.toContain("finish");
  });

  it("has nothing to show before the first lap", () => {
    expect(buildLiveModel(recording([laps(1, [])]), new Map()).model).toBeNull();
  });
});

describe("race model without recorded laps", () => {
  it("uses average pace and says so", () => {
    const model = buildRaceModel(entries, null)!;
    expect(model.source).toBe("estimated");
    expect(raceStateAt(model, 151_000).find((r) => r.number === 2)!.progress).toBeCloseTo(1.5, 5);
    expect(raceStateAt(model, 200_000).find((r) => r.number === 3)!.status).toBe("out");
    expect(raceEvents(model, entries, recording([]), true)).toEqual([]);
  });

  it("honours the published fastest lap", () => {
    const model = buildRaceModel(entries, null, { number: 2, lap: 2, timeMs: 90_000 })!;
    expect(raceStateAt(model, 250_000).find((r) => r.number === 2)!.lastLapMs).toBe(90_000);
    expect(model.tracks.find((t) => t.number === 2)!.times.at(-1)).toBe(302_000);
  });

  it("gives up when nobody won", () => {
    expect(buildRaceModel([], null)).toBeNull();
  });
});
