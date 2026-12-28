"use client";

import { useReplayTime } from "@/hooks/useTimingRows";
import type { RaceEvent } from "@/lib/replay";
import { formatMs } from "@/lib/time";
import { useReplayStore } from "@/stores/replayStore";
import { useSessionStore } from "@/stores/sessionStore";
import { useUiStore } from "@/stores/uiStore";
import { Icon, type IconName } from "./icons";
import { ListSkeleton } from "./Skeleton";
import { Empty } from "./ui";

const ICONS: Record<RaceEvent["type"], IconName> = {
  lead: "lead", fastest: "clock", pit: "pit", out: "out", penalty: "penalty", finish: "flag",
};

function describe({ type, valueMs = 0, lap }: RaceEvent): string {
  switch (type) {
    case "lead": return "takes the lead";
    case "fastest": return `sets the fastest lap, ${formatMs(valueMs)}`;
    case "pit": return "enters the pits";
    case "out": return lap > 0 ? "is out of the race" : "is out on the first lap";
    case "penalty": return `gets ${valueMs / 1000} s added to the race time`;
    case "finish": return "crosses the line first";
  }
}

/** Key moments worked out from the recorded laps. Selecting one replays it. */
export function RaceStory() {
  const data = useSessionStore((s) => s.data);
  const live = useSessionStore((s) => s.live !== null);
  const time = useReplayTime();
  const { start, seek } = useReplayStore();
  const selectRider = useUiStore((s) => s.selectRider);
  if (!data?.model) return <ListSkeleton label="Loading key moments" />;

  const totalMs = data.model.totalMs;
  const events = data.events.filter((e) => time === null || e.timeMs <= time);
  if (events.length === 0) return <Empty>{live ? "Lead changes, fastest laps and pit entries show up here as they happen." : "Key moments show up here as the replay reaches them."}</Empty>;

  const jump = (event: RaceEvent) => {
    selectRider(event.number);
    if (live) return;
    // Start a few seconds early, to see it happen
    const from = Math.max(0, event.timeMs - 5000);
    if (time === null) start(totalMs, from);
    else seek(from);
  };

  return (
    <ol>
      {(time === null && !live ? events : [...events].reverse()).map((event) => (
        <li key={`${event.type}-${event.number}-${event.timeMs}`}>
          <button
            type="button"
            onClick={() => jump(event)}
            title={live ? "Select this rider" : "Replay from here"}
            className="focus-inset flex w-full items-center gap-3 border-b border-border-subtle px-3 py-2 text-left text-[13px] transition-colors hover:bg-surface"
          >
            <Icon name={ICONS[event.type]} className="text-text-secondary" />
            <span className="flex-1">
              <span className="font-semibold">{data.names.get(event.number)}</span>{" "}
              <span className="text-text-secondary">{describe(event)}</span>
            </span>
            <span className="shrink-0 font-mono text-xs tabular-nums text-text-secondary">Lap {Math.max(1, event.lap)}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}
