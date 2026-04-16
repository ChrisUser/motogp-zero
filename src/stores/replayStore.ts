import { create } from "zustand";

export type ReplaySpeed = 1 | 2 | 5 | 10;

interface ReplayState {
  /** Whether replay mode is active */
  active: boolean;
  /** Playing or paused */
  playing: boolean;
  /** Current playback speed */
  speed: ReplaySpeed;
  /** Elapsed race time in ms (from race start) */
  elapsedMs: number;
  /** Total race duration in ms (winner's time) */
  totalMs: number;

  start: (totalMs: number) => void;
  stop: () => void;
  play: () => void;
  pause: () => void;
  setSpeed: (speed: ReplaySpeed) => void;
  setElapsed: (ms: number) => void;
  tick: (deltaMs: number) => void;
}

export const useReplayStore = create<ReplayState>()((set, get) => ({
  active: false,
  playing: false,
  speed: 1,
  elapsedMs: 0,
  totalMs: 0,

  start: (totalMs) =>
    set({ active: true, playing: true, speed: 1, elapsedMs: 0, totalMs }),

  stop: () =>
    set({ active: false, playing: false, elapsedMs: 0 }),

  play: () => set({ playing: true }),

  pause: () => set({ playing: false }),

  setSpeed: (speed) => set({ speed }),

  setElapsed: (ms) => set({ elapsedMs: Math.max(0, Math.min(ms, get().totalMs)) }),

  tick: (deltaMs) => {
    const { playing, speed, elapsedMs, totalMs } = get();
    if (!playing) return;
    const next = elapsedMs + deltaMs * speed;
    if (next >= totalMs) {
      set({ elapsedMs: totalMs, playing: false });
    } else {
      set({ elapsedMs: next });
    }
  },
}));
