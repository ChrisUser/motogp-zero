"use client";

import { useUiStore } from "@/stores/uiStore";
import { useRaceStore } from "@/stores/raceStore";
import type { Classification, LiveTimingEntry } from "@/types/motogp";
import { riderPhoto } from "@/types/motogp";
import { resolveTeamColor } from "@/lib/constants";
import { formatGap, formatLapTime } from "@/lib/formatters";
import Image from "next/image";

interface RiderRowProps {
  entry: Classification | LiveTimingEntry;
  isLive: boolean;
  bestLapTime?: string;
  replayPosition?: number;
  replayLap?: number;
}

function isLiveEntry(entry: Classification | LiveTimingEntry): entry is LiveTimingEntry {
  return "rider_number" in entry;
}

/** First 3 letters of surname, uppercased */
function shortName(entry: Classification | LiveTimingEntry): string {
  const surname = isLiveEntry(entry)
    ? entry.rider_surname
    : (entry.rider.full_name.split(" ").pop() ?? "");
  return surname.slice(0, 3).toUpperCase();
}

export default function RiderRow({ entry, isLive, bestLapTime, replayPosition, replayLap }: RiderRowProps) {
  const { selectedRiderNumber, selectRider, gapMode } = useUiStore();
  const riders = useRaceStore((s) => s.riders);

  const riderNum = isLiveEntry(entry) ? entry.rider_number : entry.rider.number;
  const position = replayPosition ?? (isLiveEntry(entry) ? entry.pos : entry.position);
  const gap = isLiveEntry(entry)
    ? gapMode === "gap" ? entry.gap_first : entry.gap_prev
    : entry.gap?.first;
  const lapTime = isLiveEntry(entry) ? entry.last_lap_time : entry.best_lap?.time;
  const onPit = isLiveEntry(entry) ? entry.on_pit : false;

  const isSelected = selectedRiderNumber === riderNum;

  // Rider store for photo + team color (broadcast colors)
  const rider = riders.get(riderNum);
  const photoUrl = rider ? riderPhoto(rider) : null;
  const teamName = isLiveEntry(entry)
    ? entry.team_name
    : (entry as Classification).team?.name ?? rider?.current_career_step.team.name;
  const { color: teamColor, textColor } = resolveTeamColor(teamName);

  // Lap time color
  let lapTimeColor = "text-lap-yellow";
  if (bestLapTime && lapTime === bestLapTime) {
    lapTimeColor = "text-lap-purple";
  }

  const abbrev = shortName(entry);

  return (
    <button
      onClick={() => selectRider(isSelected ? null : riderNum)}
      className={`flex items-center w-full h-9 px-1.5 gap-1.5 text-left transition-all duration-300 ${
        isSelected
          ? "bg-surface-elevated"
          : "hover:bg-surface-elevated/50"
      }`}
    >
      {/* Team color bar */}
      <div
        className="w-[3px] self-stretch rounded-full shrink-0"
        style={{ backgroundColor: teamColor }}
      />

      {/* Position */}
      <span className="w-5 text-center font-mono text-xs font-bold text-text-secondary tabular-nums">
        {position}
      </span>

      {/* Rider photo with number overlay */}
      <div
        className="w-7 h-7 rounded-full overflow-hidden shrink-0 flex items-center justify-center relative"
        style={{ backgroundColor: teamColor }}
      >
        {photoUrl ? (
          <Image
            src={photoUrl}
            alt={abbrev}
            width={28}
            height={28}
            className="w-full h-full object-cover"
            unoptimized
          />
        ) : (
          <span
            className="text-[10px] font-mono font-bold"
            style={{ color: textColor }}
          >
            {riderNum}
          </span>
        )}
      </div>

      {/* 3-letter name */}
      <span
        className="w-9 text-xs font-bold tracking-wide shrink-0"
        style={{ color: teamColor }}
      >
        {abbrev}
      </span>

      {/* Pit badge */}
      {onPit && (
        <span className="text-[8px] px-1 py-0.5 rounded bg-accent-secondary/20 text-accent-secondary font-bold shrink-0">
          PIT
        </span>
      )}

      {/* Replay lap */}
      {replayLap != null && (
        <span className="w-6 text-center font-mono text-[10px] text-text-secondary shrink-0 tabular-nums">
          L{replayLap}
        </span>
      )}

      {/* Spacer */}
      <div className="flex-1" />

      {/* Gap */}
      <span className="w-[72px] text-right font-mono text-[11px] text-text-secondary tabular-nums">
        {position === 1
          ? (isLive ? formatLapTime(lapTime) : "LEADER")
          : formatGap(gap)}
      </span>

      {/* Lap time */}
      <span className={`w-[72px] text-right font-mono text-[11px] tabular-nums ${lapTimeColor}`}>
        {formatLapTime(lapTime)}
      </span>
    </button>
  );
}
