"use client";

import type { CSSProperties } from "react";
import { useReplayTime } from "@/hooks/useTimingRows";
import { toggleReplay } from "@/hooks/useShortcuts";
import { REPLAY_SPEEDS, type ReplaySpeed } from "@/lib/constants";
import { leaderLapAt } from "@/lib/replay";
import { formatClock } from "@/lib/time";
import { useReplayStore } from "@/stores/replayStore";
import { useSessionStore } from "@/stores/sessionStore";
import { Icon } from "./icons";

export function ReplayBar() {
  const model = useSessionStore((s) => s.data?.model);
  const lapsStatus = useSessionStore((s) => s.data?.lapsStatus);
  const live = useSessionStore((s) => s.live !== null);
  const classified = useSessionStore((s) => s.data?.classification.length ?? 0);
  const { active, playing, speed, setSpeed, seek, start, exit } = useReplayStore();
  const elapsedMs = useReplayTime();
  if (live || classified === 0) return null;

  if (!model) {
    return lapsStatus === "loading" ? (
      <p className="border-t border-border-subtle px-3 py-3 text-xs text-text-secondary">Loading replay…</p>
    ) : null;
  }

  // Before the replay starts the scrubber already works: dragging it starts one
  const time = elapsedMs ?? model.totalMs;
  const percent = (time / model.totalMs) * 100;
  const lap = leaderLapAt(model, time);

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-border-subtle bg-surface px-3 py-2">
      <button
        type="button"
        onClick={toggleReplay}
        className="flex h-9 items-center gap-2 rounded bg-accent-fill px-3 text-sm font-semibold text-white transition-colors hover:bg-[#b80000] lg:h-8"
      >
        <Icon name={playing ? "pause" : "play"} size={14} />
        {active ? (playing ? "Pause" : "Play") : model.source === "recorded" ? "Replay race" : "Play estimate"}
      </button>
      {active && (
        <button
          type="button"
          onClick={exit}
          className="h-9 rounded bg-surface-elevated px-3 text-sm text-text-secondary transition-colors hover:text-text-primary lg:h-8"
        >
          Show result
        </button>
      )}
      <div role="group" aria-label="Replay speed" className="ml-auto flex lg:order-last lg:ml-0">
        {REPLAY_SPEEDS.map((s: ReplaySpeed) => (
          <button
            key={s}
            type="button"
            aria-pressed={s === speed}
            aria-label={`${s} times speed`}
            onClick={() => setSpeed(s)}
            className={`h-9 min-w-8 rounded px-1 font-mono text-xs transition-colors lg:h-8 ${
              s === speed ? "bg-surface-elevated font-bold text-text-primary" : "text-text-secondary hover:text-text-primary"
            }`}
          >
            {s}×
          </button>
        ))}
      </div>
      <div className="flex w-full items-center gap-3 lg:w-auto lg:flex-1">
        {model.source === "estimated" && (
          <span title="No laps were recorded for this race" className="shrink-0 rounded border border-lap-yellow/50 px-1.5 py-0.5 text-[11px] text-lap-yellow">
            Estimate
          </span>
        )}
        <span className="shrink-0 font-mono text-xs tabular-nums">
          Lap {lap}/{model.totalLaps}
        </span>
        <div className="relative h-6 flex-1">
          <input
            type="range"
            min={0}
            max={Math.round(model.totalMs)}
            step={100}
            value={Math.round(time)}
            onChange={(e) => {
              const ms = Number(e.target.value);
              if (active) seek(ms);
              else {
                start(model.totalMs, ms);
                useReplayStore.setState({ playing: false });
              }
            }}
            aria-label="Race time"
            aria-valuetext={`Lap ${lap} of ${model.totalLaps}, ${formatClock(time)}`}
            className="scrubber absolute inset-0 w-full"
            style={{ "--progress": `${percent}%` } as CSSProperties}
          />
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-[7px] bottom-0 h-1">
            {model.leaderLapEnds.slice(0, -1).map((end, i) => (
              <span
                key={end}
                className={`absolute bottom-0 w-px bg-text-secondary ${(i + 1) % 5 === 0 ? "h-1.5" : "h-[3px] opacity-50"}`}
                style={{ left: `${(end / model.totalMs) * 100}%` }}
              />
            ))}
          </div>
        </div>
        <span className="shrink-0 font-mono text-xs tabular-nums text-text-secondary">
          {formatClock(time)} / {formatClock(model.totalMs)}
        </span>
      </div>
    </div>
  );
}
