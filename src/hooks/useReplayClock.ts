"use client";

import { useEffect } from "react";
import { useReplayStore } from "@/stores/replayStore";

/** Drives the replay. Mount once. */
export function useReplayClock() {
  const running = useReplayStore((s) => s.active && s.playing);

  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      // A background tab stops the frames: do not jump ahead on return
      useReplayStore.getState().tick(Math.min(now - last, 250));
      last = now;
      frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [running]);
}
