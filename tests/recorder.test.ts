import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Recording } from "@/lib/laps";
import { ACTIVE_MS, IDLE_MS, Recorder, type RecorderDeps } from "@/lib/server/recorder";
import { readRecording, writeRecording } from "@/lib/server/recordings";
import type { LiveTiming } from "@/types/motogp";
import { feed, ID } from "./laps.test";

function setup(over: Partial<RecorderDeps> = {}) {
  const disk = new Map<string, Recording>();
  let clock = 1_000_000;
  let next: LiveTiming | Error = new Error("offline");
  const deps: RecorderDeps = {
    fetchLive: async () => {
      if (next instanceof Error) throw next;
      return next;
    },
    resolveSession: async () => ID,
    read: async (id) => disk.get(id) ?? null,
    write: async (r) => void disk.set(r.sessionId, r),
    now: () => clock,
    log: () => {},
    ...over,
  };
  let recorder = new Recorder(deps);
  return {
    disk,
    restart: () => (recorder = new Recorder(deps)),
    tick: async (value: LiveTiming | Error, after = 3000) => {
      next = value;
      clock += after;
      return recorder.tick();
    },
    times: () => disk.get(ID)?.riders[0].laps.map((l) => l.timeMs),
  };
}

const finished = { session_status_id: "F" };

describe("Recorder", () => {
  it("stays idle on a session that is already over", async () => {
    const t = setup();
    expect(await t.tick(feed([[1, 9, "1'31.000"]], finished))).toBe(IDLE_MS);
    expect(t.disk.size).toBe(0);
  });

  it("polls fast while a session runs and saves up to the flag", async () => {
    const t = setup();
    expect(await t.tick(feed([[1, 0, undefined]]))).toBe(ACTIVE_MS);
    expect(t.disk.size).toBe(0);
    await t.tick(feed([[1, 1, "1'35.000"]]));
    expect(await t.tick(feed([[1, 2, "1'31.000"]], finished))).toBe(IDLE_MS);
    expect(t.times()).toEqual([95_000, 91_000]);
    expect(t.disk.get(ID)!.complete).toBe(true);
  });

  it("backs off on errors and recovers without losing what it has", async () => {
    const t = setup();
    await t.tick(feed([[1, 1, "1'35.000"]]));
    const waits = [];
    for (let i = 0; i < 5; i++) waits.push(await t.tick(new Error("ENOTFOUND")));
    expect(waits).toEqual([6000, 12_000, 24_000, 30_000, 30_000]);
    expect(await t.tick(feed([[1, 2, "1'31.000"]]))).toBe(ACTIVE_MS);
    expect(t.times()).toEqual([95_000, 91_000]);
  });

  it("carries on after the app restarts", async () => {
    const t = setup();
    await t.tick(feed([[1, 1, "1'35.000"]]));
    await t.tick(feed([[1, 2, "1'31.000"]]));
    t.restart();
    await t.tick(feed([[1, 4, "1'30.000"]]));
    expect(t.times()).toEqual([95_000, 91_000, null, 90_000]);
  });

  it("keeps laps read before the session could be identified", async () => {
    let online = false;
    const t = setup({ resolveSession: async () => { if (!online) throw new Error("offline"); return ID; } });
    await t.tick(feed([[1, 1, "1'35.000"]]));
    online = true;
    await t.tick(feed([[1, 2, "1'31.000"]]));
    expect(t.times()).toEqual([95_000, 91_000]);
  });

  it("slows down when a feed left running stops moving", async () => {
    const t = setup();
    const still = feed([[1, 1, "1'35.000"]]);
    await t.tick(still);
    expect(await t.tick(still, 91 * 60_000)).toBe(IDLE_MS);
  });
});

describe("recordings directory", () => {
  let dir: string;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "laps-"));
    process.env.DATA_DIR = dir;
  });
  afterEach(async () => {
    delete process.env.DATA_DIR;
    await rm(dir, { recursive: true });
  });

  it("writes whole files and reads them back", async () => {
    const t = setup({ write: writeRecording, read: readRecording });
    await t.tick(feed([[1, 1, "1'35.000"]]));
    expect(await readdir(path.join(dir, "laps"))).toEqual([`${ID}.json`]);
    expect((await readRecording(ID))!.riders[0].laps[0].timeMs).toBe(95_000);
    await writeFile(path.join(dir, "laps", `${ID}.json`), "{ broken");
    expect(await readRecording(ID)).toBeNull();
    expect(await readFile(path.join(dir, "laps", `${ID}.json`), "utf8")).toContain("broken");
  });

  it("refuses ids that are not UUIDs", async () => {
    await expect(readRecording("../../etc/passwd")).rejects.toThrow();
  });
});
