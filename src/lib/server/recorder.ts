import { applySnapshot, emptyRecording, hasLaps, mergeRecordings, type Recording } from "@/lib/laps";
import { categoryName, matchesFeed } from "@/lib/session";
import type { Category, GrandPrix, LiveTiming, Season, Session } from "@/types/motogp";
import { readRecording, writeRecording } from "./recordings";
import { fetchUpstreamJson, LIVE_PATH } from "./upstream";

export const IDLE_MS = 60_000;
export const ACTIVE_MS = 3_000;
/** A feed left "running" with nothing moving is not worth fast polling */
const STALLED_MS = 90 * 60_000;

export interface RecorderDeps {
  fetchLive: () => Promise<LiveTiming>;
  resolveSession: (live: LiveTiming) => Promise<string | null>;
  read: (sessionId: string) => Promise<Recording | null>;
  write: (recording: Recording) => Promise<void>;
  now: () => number;
  log: (message: string) => void;
}

const feedKey = ({ head }: LiveTiming) =>
  [head.event_shortname, head.category, head.session_shortname, head.datet].join("/");

/** Follows the live feed and keeps one recording per session */
export class Recorder {
  /** Readings are kept from the start, even before the session id is known */
  private current: { key: string; id: string | null; recording: Recording; saved: Recording | null } | null = null;
  private failures = 0;
  private lastChange = 0;

  constructor(private deps: RecorderDeps) {}

  recordingOf(sessionId: string): Recording | null {
    return this.current?.id === sessionId ? this.current.recording : null;
  }

  /** One reading; returns how long to wait before the next */
  async tick(): Promise<number> {
    let live: LiveTiming;
    try {
      live = await this.deps.fetchLive();
      this.failures = 0;
    } catch {
      this.failures++;
      const base = this.current ? ACTIVE_MS : IDLE_MS;
      return Math.min(base * 2 ** Math.min(this.failures, 4), this.current ? 30_000 : 5 * 60_000);
    }

    const { now } = this.deps;
    const finished = live.head?.session_status_id === "F";
    if (!live.head || !live.rider) return IDLE_MS;

    const key = feedKey(live);
    if (this.current?.key !== key) {
      if (this.current) await this.save();
      // The feed keeps showing the last session until the next one: nothing to record
      if (finished) {
        this.current = null;
        return IDLE_MS;
      }
      this.current = { key, id: null, recording: emptyRecording(""), saved: null };
      this.lastChange = now();
      this.deps.log(`following ${key}`);
    }

    const current = this.current;
    if (current.id === null) await this.identify(live);

    const next = applySnapshot(current.recording, live, now());
    if (next !== current.recording) {
      current.recording = next;
      this.lastChange = now();
    }
    await this.save();

    if (finished) {
      if (current.saved === current.recording) {
        this.deps.log(`finished ${key}`);
        this.current = null;
      }
      return IDLE_MS;
    }
    return now() - this.lastChange > STALLED_MS ? IDLE_MS : ACTIVE_MS;
  }

  private async identify(live: LiveTiming) {
    const current = this.current!;
    try {
      const id = await this.deps.resolveSession(live);
      if (!id) return;
      // After a restart of the app, carry on from what is on disk
      const stored = await this.deps.read(id);
      if (stored) current.recording = mergeRecordings(stored, current.recording);
      current.recording = { ...current.recording, sessionId: id };
      current.id = id;
      this.deps.log(`recording ${current.key} as ${id}`);
    } catch {
      // The calendar is unreachable: try again at the next reading
    }
  }

  private async save() {
    const { current } = this;
    if (!current?.id || current.saved === current.recording) return;
    if (!hasLaps(current.recording)) {
      // Nothing worth a file yet
      if (current.recording.complete) current.saved = current.recording;
      return;
    }
    try {
      await this.deps.write(current.recording);
      current.saved = current.recording;
    } catch (error) {
      this.deps.log(`cannot save: ${error instanceof Error ? error.message : error}`);
    }
  }
}

const get = <T>(path: string, ttl: number) => fetchUpstreamJson("v1", path, ttl) as Promise<T>;

/** The feed has its own ids: find the results session with the same names */
export async function resolveSession(live: LiveTiming): Promise<string | null> {
  const { head } = live;
  const seasons = await get<Season[]>("results/seasons", 3600);
  const year = Number(live.event?.season ?? String(head.datet).slice(0, 4));
  const season = seasons.find((s) => s.year === year);
  if (!season) return null;
  const [events, categories] = await Promise.all([
    get<GrandPrix[]>(`results/events?seasonUuid=${season.id}`, 300),
    get<Category[]>(`results/categories?seasonUuid=${season.id}`, 3600),
  ]);
  const event = events.find((e) => e.short_name === head.event_shortname);
  const category = categories.find(
    (c) => categoryName(c.name).toLowerCase() === categoryName(head.category).toLowerCase(),
  );
  if (!event || !category) return null;
  const sessions = await get<Session[]>(`results/sessions?eventUuid=${event.id}&categoryUuid=${category.id}`, 30);
  return sessions.find((s) => matchesFeed(head.session_shortname, s))?.id ?? null;
}

// Route handlers and instrumentation may be bundled apart: share through the process
const shared = globalThis as typeof globalThis & { __motogpRecorder?: Recorder };

export function startRecorder() {
  if (shared.__motogpRecorder) return;
  const recorder = new Recorder({
    fetchLive: () => fetchUpstreamJson("v1", LIVE_PATH, 2) as Promise<LiveTiming>,
    resolveSession,
    read: readRecording,
    write: writeRecording,
    now: Date.now,
    log: (message) => console.log(`[recorder] ${message}`),
  });
  shared.__motogpRecorder = recorder;
  const loop = async () => {
    let wait = IDLE_MS;
    try {
      wait = await recorder.tick();
    } catch (error) {
      console.error("[recorder]", error);
    }
    setTimeout(loop, wait);
  };
  void loop();
}

export async function getRecording(sessionId: string): Promise<{ recording: Recording; active: boolean } | null> {
  const active = shared.__motogpRecorder?.recordingOf(sessionId);
  if (active) return { recording: active, active: true };
  const stored = await readRecording(sessionId);
  return stored && { recording: stored, active: false };
}
