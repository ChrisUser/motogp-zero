import { create } from "zustand";
import type { ReplaySpeed } from "@/lib/constants";

interface ReplayState {
  active: boolean;
  playing: boolean;
  speed: ReplaySpeed;
  elapsedMs: number;
  totalMs: number;

  start: (totalMs: number, fromMs?: number) => void;
  exit: () => void;
  togglePlaying: () => void;
  setSpeed: (speed: ReplaySpeed) => void;
  seek: (ms: number) => void;
  tick: (deltaMs: number) => void;
}

export const useReplayStore = create<ReplayState>()((set) => ({
  active: false,
  playing: false,
  speed: 10,
  elapsedMs: 0,
  totalMs: 0,

  start: (totalMs, fromMs = 0) => set({ active: true, playing: true, elapsedMs: fromMs, totalMs }),
  exit: () => set({ active: false, playing: false, elapsedMs: 0, totalMs: 0 }),
  togglePlaying: () =>
    set((s) =>
      // Playing again from the end restarts the race
      s.elapsedMs >= s.totalMs ? { playing: true, elapsedMs: 0 } : { playing: !s.playing },
    ),
  setSpeed: (speed) => set({ speed }),
  seek: (ms) => set((s) => ({ elapsedMs: Math.max(0, Math.min(ms, s.totalMs)) })),
  tick: (deltaMs) =>
    set((s) => {
      if (!s.playing) return s;
      const elapsedMs = Math.min(s.totalMs, s.elapsedMs + deltaMs * s.speed);
      return { elapsedMs, playing: elapsedMs < s.totalMs };
    }),
}));
