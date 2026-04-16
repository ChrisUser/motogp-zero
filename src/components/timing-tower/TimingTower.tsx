"use client";

import { useRaceStore } from "@/stores/raceStore";
import { useSessionStore } from "@/stores/sessionStore";
import { useUiStore } from "@/stores/uiStore";
import { useReplayStore } from "@/stores/replayStore";
import { useLiveTiming } from "@/hooks/useLiveTiming";
import { computeReplayState } from "@/hooks/useReplay";
import RiderRow from "./RiderRow";

function SkeletonRow() {
  return (
    <div className="flex items-center w-full h-9 px-1.5 gap-1.5 animate-pulse">
      <div className="w-[3px] self-stretch bg-surface-elevated rounded-full" />
      <div className="w-5 h-3 bg-surface-elevated rounded" />
      <div className="w-7 h-7 bg-surface-elevated rounded-full" />
      <div className="w-9 h-3 bg-surface-elevated rounded" />
      <div className="flex-1" />
      <div className="w-[72px] h-3 bg-surface-elevated rounded" />
      <div className="w-[72px] h-3 bg-surface-elevated rounded" />
    </div>
  );
}

export default function TimingTower() {
  const { isLive, currentSession } = useSessionStore();
  const { liveTimingEntries, classification } = useRaceStore();
  const { gapMode, toggleGapMode } = useUiStore();
  const { active: replayActive, elapsedMs, totalMs } = useReplayStore();
  const { isPolling, isStale } = useLiveTiming();

  const hasLiveData = liveTimingEntries.size > 0;
  const hasClassification = classification.length > 0;
  const hasData = hasLiveData || hasClassification;

  // Compute replay state to show current lap in headers
  const replayStates = replayActive
    ? computeReplayState(classification, elapsedMs, totalMs)
    : null;
  const replayLap = replayStates?.[0]?.currentLap;

  // Find best lap time for purple highlighting
  const bestLapTime = hasLiveData
    ? [...liveTimingEntries.values()]
        .map((e) => e.last_lap_time)
        .filter(Boolean)
        .sort()[0]
    : undefined;

  // Sort classification by replay position if replay is active
  const sortedClassification = replayStates
    ? [...classification].sort((a, b) => {
        const aState = replayStates.find((rs) => rs.riderNumber === a.rider.number);
        const bState = replayStates.find((rs) => rs.riderNumber === b.rider.number);
        if (!aState || !bState) return a.position - b.position;
        // Sort by how far through the race they are (lap + fraction)
        const aProgress = (aState.currentLap - 1) + aState.lapFraction;
        const bProgress = (bState.currentLap - 1) + bState.lapFraction;
        return bProgress - aProgress; // Higher progress = better position
      })
    : classification;

  if (!currentSession) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-6 text-center">
        <p className="text-text-secondary text-sm">Select a session to view timing data</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-border-subtle">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-text-secondary">
            Timing
          </h2>
          {isPolling && (
            <span className="w-1.5 h-1.5 rounded-full bg-lap-green animate-pulse" />
          )}
          {isStale && (
            <span className="text-[10px] text-lap-red font-bold">STALE</span>
          )}
          {replayActive && replayLap != null && (
            <span className="text-[10px] font-mono text-accent font-bold">
              LAP {replayLap}/{classification[0]?.total_laps ?? "?"}
            </span>
          )}
        </div>
        <button
          onClick={toggleGapMode}
          className="text-[10px] px-2 py-0.5 rounded bg-surface-elevated text-text-secondary hover:text-text-primary transition-colors uppercase font-bold"
        >
          {gapMode === "gap" ? "Gap" : "Int"}
        </button>
      </div>

      {/* Column headers */}
      <div className="flex items-center px-1.5 py-1 gap-1.5 text-[9px] text-text-secondary uppercase font-bold border-b border-border-subtle">
        <span className="w-[3px]" />
        <span className="w-5 text-center">P</span>
        <span className="w-7" />
        <span className="w-9">Name</span>
        <span className="flex-1" />
        <span className="w-[72px] text-right">{gapMode === "gap" ? "Gap" : "Int"}</span>
        <span className="w-[72px] text-right">Time</span>
      </div>

      {/* Rows */}
      <div className="flex-1 overflow-y-auto">
        {!hasData &&
          Array.from({ length: 25 }, (_, i) => <SkeletonRow key={i} />)}

        {hasLiveData &&
          [...liveTimingEntries.values()]
            .sort((a, b) => a.pos - b.pos)
            .map((entry) => (
              <RiderRow
                key={entry.rider_number}
                entry={entry}
                isLive={true}
                bestLapTime={bestLapTime}
              />
            ))}

        {!hasLiveData &&
          hasClassification &&
          sortedClassification.map((entry, idx) => (
            <RiderRow
              key={entry.rider.number}
              entry={entry}
              isLive={false}
              replayPosition={replayActive ? idx + 1 : undefined}
              replayLap={replayStates?.find((rs) => rs.riderNumber === entry.rider.number)?.currentLap}
            />
          ))}
      </div>
    </div>
  );
}
