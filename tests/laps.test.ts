import { describe, expect, it } from "vitest";
import { applySnapshot, emptyRecording, mergeRecordings, parseRecording, type Recording } from "@/lib/laps";
import type { LiveRider, LiveTiming } from "@/types/motogp";

export const ID = "64959be5-20eb-4477-8a6d-ae6cad3463f8";

type Reading = [number: number, lastLap: number, time: string | undefined, extra?: Partial<LiveRider>];

export function feed(readings: Reading[], head: Partial<LiveTiming["head"]> = {}): LiveTiming {
  return {
    head: {
      category: "MotoGP", event_shortname: "TST", datet: 20260301, session_shortname: "RAC", session_name: "Race",
      session_status_id: "S", num_laps: 0, remaining: "0", ...head,
    },
    rider: Object.fromEntries(
      readings.map(([number, last_lap, last_lap_time, extra], i) => [
        String(i + 1),
        {
          rider_number: String(number), color: "e50000", text_color: "ffffff", pos: i + 1, rider_name: "Ada", rider_surname: `RIDER${number}`,
          // The best lap must never be taken for the latest one
          lap_time: "0'01.000", num_lap: 1,
          last_lap, last_lap_time, team_name: "T", gap_first: "0.000", gap_prev: "0.000", on_pit: false, status_name: "CL", ...extra,
        } satisfies LiveRider,
      ]),
    ),
  };
}

const play = (steps: LiveTiming[], start: Recording = emptyRecording(ID), at = 1000) =>
  steps.reduce((recording, step, i) => applySnapshot(recording, step, at + i * 3000), start);
const laps = (recording: Recording, number: number) =>
  recording.riders.find((r) => r.number === number)!.laps.map((l) => l.timeMs);

describe("recording laps from the live feed", () => {
  it("measures a lap when the last lap changes", () => {
    const r = play([
      feed([[1, 0, undefined], [2, 0, undefined]]),
      feed([[1, 1, "1'35.000"], [2, 0, undefined]]),
      feed([[1, 1, "1'35.000"], [2, 1, "1'35.500"]]),
      feed([[1, 2, "1'30.250"], [2, 1, "1'35.500"]]),
    ]);
    expect(laps(r, 1)).toEqual([95_000, 90_250]);
    expect(laps(r, 2)).toEqual([95_500]);
    expect(r.riders[0].laps[1]).toMatchObject({ n: 2, seenAt: 10_000 });
    expect(r.riders[0].name).toBe("Ada Rider1");
  });

  it("changes nothing when the feed repeats itself", () => {
    const step = feed([[1, 1, "1'35.000"]]);
    const r = play([step]);
    expect(applySnapshot(r, step, 99_000)).toBe(r);
  });

  it("leaves missed laps unknown", () => {
    const r = play([feed([[1, 1, "1'35.000"]]), feed([[1, 4, "1'31.000"]])]);
    expect(laps(r, 1)).toEqual([95_000, null, null, 91_000]);
    expect(r.riders[0].laps[1].seenAt).toBeNull();
  });

  it("starts late without inventing the beginning", () => {
    expect(laps(play([feed([[1, 3, "1'31.000"]])]), 1)).toEqual([null, null, 91_000]);
  });

  it("marks the laps in and out of the pits", () => {
    const r = play([
      feed([[1, 1, "1'35.000"]]),
      feed([[1, 1, "1'35.000", { on_pit: true }]]),
      feed([[1, 2, "1'50.000", { on_pit: true }]]),
      feed([[1, 2, "1'50.000"]]),
      feed([[1, 3, "2'10.000"]]),
      feed([[1, 4, "1'31.000"]]),
    ]);
    expect(r.riders[0].laps.map((l) => l.pit)).toEqual([false, true, true, false]);
  });

  it("does not move a pit stop past a gap in the recording", () => {
    const r = play([
      feed([[1, 1, "1'35.000", { on_pit: true }]]),
      feed([[1, 4, "1'31.000"]]),
    ]);
    expect(r.riders[0].laps.map((l) => l.pit)).toEqual([true, true, false, false]);
  });

  it("takes corrections of the last lap", () => {
    expect(laps(play([feed([[1, 1, "1'35.000"]]), feed([[1, 1, "1'35.100"]])]), 1)).toEqual([95_100]);
    const back = play([feed([[1, 2, "1'31.000"], [2, 2, "1'31.0"], [3, 2, "1'32.0"]]), feed([[1, 1, "1'35.000"], [2, 2, "1'31.0"], [3, 2, "1'32.0"]])]);
    expect(laps(back, 1)).toHaveLength(1);
    expect(back.restarts).toBe(0);
  });

  it("starts over when the whole race does", () => {
    const r = play([
      feed([[1, 5, "1'31.000"], [2, 5, "1'31.000"]]),
      feed([[1, 0, undefined], [2, 0, undefined]]),
      feed([[1, 1, "1'36.000"], [2, 1, "1'37.000"]]),
    ]);
    expect(r.restarts).toBe(1);
    expect(laps(r, 1)).toEqual([96_000]);
  });

  it("ignores malformed riders and absurd counts", () => {
    const r = play([feed([[1, 9999, "x"], [2, 1, "nonsense"]])]);
    expect(laps(r, 1)).toEqual([]);
    expect(laps(r, 2)).toEqual([null]);
    const broken = feed([[3, 1, "1'35.000"]]);
    broken.rider["1"].rider_number = "../../etc";
    expect(play([broken]).riders).toEqual([]);
  });

  it("notes the end and the race distance", () => {
    const r = play([feed([[1, 1, "1'35.000"]], { num_laps: 20 }), feed([[1, 1, "1'35.000"]], { num_laps: 20, session_status_id: "F" })]);
    expect(r).toMatchObject({ complete: true, distance: 20 });
  });
});

describe("recordings on disk", () => {
  const stored = play([feed([[1, 1, "1'35.000"]]), feed([[1, 2, "1'31.000"]])]);

  it("fills what a restarted recorder does not know", () => {
    const recent = play([feed([[1, 4, "1'30.000"]])]);
    expect(laps(mergeRecordings(stored, recent), 1)).toEqual([95_000, 91_000, null, 90_000]);
  });

  it("round-trips and refuses anything else", () => {
    expect(parseRecording(JSON.parse(JSON.stringify(stored)), ID)).toEqual(stored);
    expect(parseRecording({ ...stored, sessionId: "other" }, ID)).toBeNull();
    expect(parseRecording({ ...stored, riders: [{ number: 1, name: "x", laps: [{ n: 7 }] }] }, ID)).toBeNull();
    expect(parseRecording("[]", ID)).toBeNull();
    expect(parseRecording(null, ID)).toBeNull();
  });
});
