"use client";

import { useEffect, useRef } from "react";
import { useReplayStore, type ReplaySpeed } from "@/stores/replayStore";
import { useRaceStore } from "@/stores/raceStore";
import type { Classification } from "@/types/motogp";

/** Parse race time string like "39:36.270" to milliseconds */
function parseRaceTime(time: string | null): number {
  if (!time) return 0;
  // Format: "M:SS.mmm" or "MM:SS.mmm"
  const match = time.match(/^(\d+):(\d{2})\.(\d{3})$/);
  if (match) {
    const [, min, sec, ms] = match;
    return Number(min) * 60_000 + Number(sec) * 1000 + Number(ms);
  }
  // Try "H:MM:SS.mmm"
  const match2 = time.match(/^(\d+):(\d{2}):(\d{2})\.(\d{3})$/);
  if (match2) {
    const [, hr, min, sec, ms] = match2;
    return Number(hr) * 3_600_000 + Number(min) * 60_000 + Number(sec) * 1000 + Number(ms);
  }
  return 0;
}

/** Parse gap string like "5.543" to milliseconds */
function parseGap(gap: string | null | undefined): number {
  if (!gap || gap === "0.000" || gap === "0") return 0;
  const num = parseFloat(gap);
  if (isNaN(num)) return 0;
  return num * 1000;
}

export interface ReplayRiderState {
  riderNumber: number;
  name: string;
  position: number;
  /** 0-1 fraction of lap completed at current replay time */
  lapFraction: number;
  /** Current lap number */
  currentLap: number;
  totalLaps: number;
  gapToLeaderMs: number;
}

/** Compute each rider's position on track at the current replay time */
export function computeReplayState(
  classification: Classification[],
  elapsedMs: number,
  totalMs: number,
): ReplayRiderState[] {
  if (classification.length === 0 || totalMs === 0) return [];

  return classification.map((c) => {
    const gapMs = parseGap(c.gap.first);
    // This rider's total race time = leader time + gap
    const riderTotalMs = totalMs + gapMs;
    // Average lap time for this rider
    const avgLapMs = c.total_laps > 0 ? riderTotalMs / c.total_laps : riderTotalMs;

    // How far into the race is this rider at current elapsed time?
    // Each rider starts at elapsed=0 and finishes at their total time
    const riderElapsed = Math.min(elapsedMs, riderTotalMs);
    const lapProgress = avgLapMs > 0 ? riderElapsed / avgLapMs : 0;
    const currentLap = Math.floor(lapProgress) + 1;
    const lapFraction = lapProgress - Math.floor(lapProgress);

    return {
      riderNumber: c.rider.number,
      name: c.rider.full_name,
      position: c.position,
      lapFraction,
      currentLap: Math.min(currentLap, c.total_laps),
      totalLaps: c.total_laps,
      gapToLeaderMs: gapMs,
    };
  });
}

/** Main replay hook — drives the animation loop */
export function useReplay() {
  const { active, playing, speed, elapsedMs, totalMs, tick, start, stop, play, pause, setSpeed, setElapsed } =
    useReplayStore();
  const classification = useRaceStore((s) => s.classification);
  const rafRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);

  // Animation loop
  useEffect(() => {
    if (!active || !playing) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    lastTimeRef.current = performance.now();

    const loop = (now: number) => {
      const delta = now - lastTimeRef.current;
      lastTimeRef.current = now;
      tick(delta);
      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [active, playing, tick]);

  const startReplay = () => {
    if (classification.length === 0) return;
    // Leader's total time
    const leaderTime = parseRaceTime(classification[0]?.time ?? null);
    if (leaderTime === 0) return;
    start(leaderTime);
  };

  const riderStates = active
    ? computeReplayState(classification, elapsedMs, totalMs)
    : [];

  const progress = totalMs > 0 ? elapsedMs / totalMs : 0;

  return {
    active,
    playing,
    speed,
    elapsedMs,
    totalMs,
    progress,
    riderStates,
    startReplay,
    stop,
    play,
    pause,
    setSpeed: setSpeed as (s: ReplaySpeed) => void,
    setElapsed,
  };
}
