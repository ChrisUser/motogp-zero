"use client";

import { useReplay } from "@/hooks/useReplay";
import { useSessionStore } from "@/stores/sessionStore";
import type { ReplaySpeed } from "@/stores/replayStore";

const SPEEDS: ReplaySpeed[] = [1, 2, 5, 10];

function formatTime(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, "0")}`;
}

export default function ReplayControls() {
  const { isLive } = useSessionStore();
  const {
    active,
    playing,
    speed,
    elapsedMs,
    totalMs,
    progress,
    startReplay,
    stop,
    play,
    pause,
    setSpeed,
    setElapsed,
  } = useReplay();

  // Don't show for live sessions
  if (isLive) return null;

  if (!active) {
    return (
      <button
        onClick={startReplay}
        className="flex items-center gap-1.5 px-3 py-1 rounded bg-accent/10 border border-accent/30 text-accent text-xs font-semibold hover:bg-accent/20 transition-colors"
      >
        <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor">
          <path d="M2 1.5v9l8-4.5z" />
        </svg>
        Replay
      </button>
    );
  }

  return (
    <div className="flex items-center gap-2">
      {/* Play/Pause */}
      <button
        onClick={playing ? pause : play}
        className="w-7 h-7 flex items-center justify-center rounded bg-surface-elevated text-text-primary hover:bg-border-subtle transition-colors"
      >
        {playing ? (
          <svg width="10" height="12" viewBox="0 0 10 12" fill="currentColor">
            <rect x="0" y="0" width="3" height="12" />
            <rect x="7" y="0" width="3" height="12" />
          </svg>
        ) : (
          <svg width="10" height="12" viewBox="0 0 10 12" fill="currentColor">
            <path d="M0 0v12l10-6z" />
          </svg>
        )}
      </button>

      {/* Stop */}
      <button
        onClick={stop}
        className="w-7 h-7 flex items-center justify-center rounded bg-surface-elevated text-text-primary hover:bg-border-subtle transition-colors"
      >
        <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor">
          <rect width="10" height="10" />
        </svg>
      </button>

      {/* Speed */}
      <div className="flex gap-0.5">
        {SPEEDS.map((s) => (
          <button
            key={s}
            onClick={() => setSpeed(s)}
            className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold transition-colors ${
              speed === s
                ? "bg-accent text-white"
                : "bg-surface-elevated text-text-secondary hover:text-text-primary"
            }`}
          >
            {s}x
          </button>
        ))}
      </div>

      {/* Timeline */}
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <span className="text-[10px] font-mono text-text-secondary w-10 text-right shrink-0">
          {formatTime(elapsedMs)}
        </span>
        <input
          type="range"
          min={0}
          max={totalMs}
          value={elapsedMs}
          onChange={(e) => setElapsed(Number(e.target.value))}
          className="flex-1 h-1 accent-accent cursor-pointer"
        />
        <span className="text-[10px] font-mono text-text-secondary w-10 shrink-0">
          {formatTime(totalMs)}
        </span>
      </div>
    </div>
  );
}
