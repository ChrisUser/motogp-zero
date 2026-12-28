import { describe, expect, it } from "vitest";
import { fastestLap, raceFacts } from "@/lib/facts";
import { bestLapMs, disambiguate, lastColumn, liveRows, resultRows, splitName, type RowContext } from "@/lib/rows";
import { isLiveFeedFor, matchesFeed, mayBeLive, sentenceCase, sessionLabel } from "@/lib/session";
import { readableOn, teamColor } from "@/lib/teams";
import { formatDelta, formatMs, parseTime } from "@/lib/time";
import type { Classification, LiveHead, LiveTiming, SessionDetail } from "@/types/motogp";

describe("times", () => {
  it.each([
    ["40:46.900", 2_446_900], ["08:30.404", 510_404], ["1:02:03.456", 3_723_456],
    ["1'29.271", 89_271], ["2.200", 2200], ["0.000", 0], ["+1.5", 1500],
  ])("parses %s", (text, ms) => expect(parseTime(text)).toBe(ms));

  it("rejects what is not a time", () => {
    for (const text of ["", null, "1 LAP", "abc"]) expect(parseTime(text)).toBeNull();
  });

  it("formats", () => {
    expect(formatMs(89_458)).toBe("1:29.458");
    expect(formatMs(59_999.6)).toBe("1:00.000");
    expect(formatMs(null)).toBe("–");
    expect(formatDelta(-412)).toBe("−0.412");
  });
});

const result = (number: number, position: number | null, first: string, lap: string, total_laps = 27): Classification => ({
  id: String(number), position, rider: { id: `r${number}`, full_name: `Test Rider${number}`, number },
  team: { id: "t", name: "Aprilia Racing" }, constructor: null, total_laps,
  time: "40:46.900", gap: { first, lap }, status: position ? "INSTND" : "OUTSTND",
});

describe("result rows", () => {
  const context: RowContext = {
    classification: [
      result(1, 1, "0.000", "0"), result(2, 2, "2.200", "0"), result(3, 3, "2.700", "0"),
      result(4, 4, "0.000", "1", 26), result(5, null, "0.000", "22", 5),
    ],
    grid: new Map([[1, 4], [2, 1]]), laps: new Map(), isRace: true,
  };
  const rows = resultRows(context);

  it("shows gaps, intervals and laps down", () => {
    expect(rows.map((r) => r.gap)).toEqual(["Winner", "+2.200", "+2.700", "+1 lap", "Out, lap 5"]);
    expect(rows.map((r) => r.interval)).toEqual(["Winner", "+2.200", "+0.500", "+1 lap", "Out, lap 5"]);
  });

  it("never prints null for a rider who retired", () => {
    expect(rows[4]).toMatchObject({ position: null, status: "out", gained: null, gapMs: null });
  });

  it("counts places from the grid", () => {
    expect(rows.slice(0, 3).map((r) => r.gained)).toEqual([3, -1, null]);
  });
});

it("splits compound surnames", () => {
  expect(splitName("Fabio Di Giannantonio")).toEqual({ name: "Fabio", surname: "Di Giannantonio" });
});

describe("team colours", () => {
  it("survives title sponsor changes", () => {
    expect(teamColor("SuperFile Trackhouse MotoGP Team").color).toBe("#0086d6");
    expect(teamColor("CASTROL Honda LCR").color).toBe("#fafafa");
    expect(teamColor("Unknown").color).toBe("#5b5b70");
  });
  it("accepts feed colours without # and keeps numbers readable", () => {
    expect(teamColor("x", "e1ff00")).toEqual({ color: "#e1ff00", textColor: "#1c1c24" });
    expect(teamColor("Aprilia Racing", "javascript:alert(1)").color).toBe("#5f259f");
    expect(readableOn("#0a2d82")).toBe("#ffffff");
  });
});

describe("live feed", () => {
  const head: LiveHead = {
    category: "MotoGP", event_shortname: "VAL", datet: 20261127, session_shortname: "FP2", session_name: "", session_status_id: "S", num_laps: 0, remaining: "0",
  };
  const session = {
    type: "FP", number: 2, status: "NOT-STARTED", date: "2026-11-27T10:00:00Z",
    category: { id: "c", name: "MotoGP™" }, event: { short_name: "VAL" },
  } as SessionDetail;

  it("belongs to a session only when everything matches and it is running", () => {
    expect(isLiveFeedFor(head, session)).toBe(true);
    expect(isLiveFeedFor({ ...head, category: "Moto2" }, session)).toBe(false);
    expect(isLiveFeedFor({ ...head, session_shortname: "RAC" }, session)).toBe(false);
    expect(isLiveFeedFor({ ...head, session_status_id: "F" }, session)).toBe(false);
  });

  it("is polled only around the session", () => {
    const start = Date.parse(session.date);
    expect(mayBeLive(session, start + 60_000)).toBe(true);
    expect(mayBeLive(session, start - 3_600_000)).toBe(false);
    expect(mayBeLive({ ...session, status: "FINISHED" }, start + 60_000)).toBe(false);
  });

  it("turns riders into rows", () => {
    const rider = (n: string, pos: number, gap: string) => ({
      rider_number: n, color: "e50000", text_color: "ffffff", pos, rider_name: "Fabio", rider_surname: "DI GIANNANTONIO",
      lap_time: "1'29.271", last_lap_time: "1'39.010", last_lap: 33, team_name: "T", gap_first: gap, gap_prev: gap, on_pit: pos === 2, status_name: "CL",
    });
    const live: LiveTiming = { head, rider: { "1": rider("20", 2, "0.125"), "2": rider("49", 1, "0.000") } };
    const rows = liveRows(live, new Map(), false);
    expect(rows.map((r) => [r.number, r.surname, r.gap, r.time, r.status])).toEqual([
      [49, "Di Giannantonio", "Leader", "1:29.271", "ok"],
      [20, "Di Giannantonio", "+0.125", "1:29.271", "pit"],
    ]);
  });

  it("labels sessions", () => {
    expect([["FP", 1], ["Q", 2], ["RAC", null], ["SPR", null]].map(([type, number]) => sessionLabel({ type: type as string, number: number as number | null })))
      .toEqual(["Free Practice 1", "Qualifying 2", "Race", "Sprint"]);
  });
});

describe("names", () => {
  it("adds the initial only to shared surnames", () => {
    const rows = resultRows({
      classification: ["Raul Fernandez", "Pedro Acosta", "Augusto Fernandez"].map((full_name, i) => {
        const entry = result(i + 1, i + 1, "1.000", "0");
        return { ...entry, rider: { ...entry.rider, full_name } };
      }),
      grid: new Map(), laps: new Map(), isRace: true,
    });
    expect(disambiguate(rows).map((r) => r.label)).toEqual(["R. Fernandez", "Acosta", "A. Fernandez"]);
  });

  it("writes event names in title case", () => {
    expect(["GRAND PRIX OF VALENCIA", "USA", "GREAT BRITAIN "].map(sentenceCase)).toEqual(["Grand Prix of Valencia", "USA", "Great Britain"]);
  });
});

describe("columns and bests", () => {
  it("never names a column after times nobody measured", () => {
    expect(lastColumn("results", true, false)).toBe("Points");
    expect(lastColumn("replay", true, false)).toBe("Lap");
    expect(lastColumn("results", true, true)).toBe("Best lap");
    expect(lastColumn("replay", true, true)).toBe("Last lap");
  });

  it("ignores the first lap, pit laps and missed laps", () => {
    const lap = (n: number, timeMs: number | null, pit = false) => ({ n, timeMs, seenAt: 1, pit });
    expect(bestLapMs({ number: 1, name: "", position: 1, pitSince: false, laps: [lap(1, 80_000), lap(2, 91_000), lap(3, null), lap(4, 85_000, true)] })).toBe(91_000);
    expect(bestLapMs(undefined)).toBeNull();
  });
});

describe("race facts", () => {
  it("uses published results only", () => {
    const classification = [result(1, 1, "0.000", "0"), result(2, 2, "2.200", "0"), result(4, 3, "0.000", "1", 26), result(5, null, "0.000", "22", 5)];
    const fastest = fastestLap([{ type: "fastestLap", rider: { full_name: "Test Rider2" }, bestLap: { number: 3, time: "01:29.458" }, speed: null, year: null, isNewRecord: false }], classification);
    expect(fastest).toEqual({ number: 2, lap: 3, timeMs: 89_458 });
    const facts = raceFacts(classification, new Map([[1, 4], [2, 1], [4, 2]]), fastest).map((f) => [f.label, f.number, f.detail]);
    expect(facts).toEqual([
      ["Winner", 1, "by 2.200 s"], ["Fastest lap", 2, "1:29.458 on lap 3"], ["Pole position", 2, ""],
      ["Most places gained", 1, "4 to 1"], ["Most places lost", 2, "1 to 2"], ["Lapped", 4, "1 lap"], ["Retired", 5, "after 5 laps"],
    ]);
  });
});

it("recognises feed session names", () => {
  expect(matchesFeed("RAC", { type: "RAC", number: null })).toBe(true);
  expect(matchesFeed("Sprint", { type: "SPR", number: null })).toBe(true);
  expect(matchesFeed("FP1", { type: "FP", number: 2 })).toBe(false);
});
